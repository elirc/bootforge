import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copySources, parseDockerfile } from './_dockerfile.mjs';
import { readFile } from './_helpers.mjs';

let parsed;
function dockerfile() {
  if (parsed) return parsed;
  const text = readFile('Dockerfile');
  assert.ok(text !== null, 'There is no Dockerfile in the project folder.');
  try { parsed = parseDockerfile(text); } catch (error) { assert.fail(`The Dockerfile cannot be read: ${error.message}`); }
  return parsed;
}
const finalStage = () => dockerfile().stages.at(-1);
const at = (instruction) => `(line ${instruction.line})`;
const SECRET = /(TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|PRIVATE_?KEY|CREDENTIAL)/i;

/** The stage that installs dependencies, and the positions of its COPY package files, npm ci, and COPY source. */
function installStage() {
  for (const stage of dockerfile().stages) {
    const list = stage.instructions;
    const install = list.findIndex((i) => i.keyword === 'RUN' && /\bnpm\s+(ci|install|i)\b/.test(i.args));
    if (install < 0) continue;
    const copiesPackage = (i) => (i.keyword === 'COPY' || i.keyword === 'ADD') && !i.flags.from && copySources(i).some((source) => /^(\.\/)?package(\*|-lock)?\.json$/.test(source) || source === 'package*.json');
    const copiesSource = (i) => (i.keyword === 'COPY' || i.keyword === 'ADD') && !i.flags.from && copySources(i).some((source) => ['.', './', 'src', 'src/', './src', './src/'].includes(source));
    return { stage, list, install, pkg: list.findIndex(copiesPackage), source: list.findIndex(copiesSource) };
  }
  return null;
}

test('the Dockerfile parses, and the base image is a pinned Node 22 or newer', () => {
  const { from } = finalStage();
  assert.ok(['node', 'library/node', 'docker.io/library/node'].includes(from.image), `The final stage starts FROM ${from.ref}. Use the official node image.`);
  assert.ok(from.tag && !/^(latest|current|lts)$/i.test(from.tag), `FROM ${from.ref} ${at(from)} floats: every build may get a different Node. Pin the major version and a variant, for example node:22-bookworm-slim or node:22-alpine.`);
  assert.match(from.tag, /^(2[2-9]|[3-9]\d)(\.|-|$)/, `FROM ${from.ref} ${at(from)}: package.json says Node 22 or newer, so the image should too.`);
});

test('package files are copied and npm ci runs before the source is copied, so the install layer is cached', () => {
  const found = installStage();
  assert.ok(found, 'No RUN instruction installs the dependencies. Add RUN npm ci.');
  const { list, install, pkg, source } = found;
  assert.match(list[install].args, /\bnpm\s+ci\b/, `RUN ${list[install].args} ${at(list[install])} uses npm install, which may change the lockfile and resolve new versions. In an image, npm ci installs exactly what package-lock.json says.`);
  assert.ok(pkg >= 0 && pkg < install, `Copy package.json and package-lock.json (COPY package*.json ./) before RUN npm ci ${at(list[install])}.`);
  assert.ok(source > install, `The source code is copied before npm ci ${at(list[source >= 0 ? source : install])}. Then every code change invalidates the npm ci layer and the build reinstalls everything. Copy the package files, run npm ci, and only then COPY the rest.`);
});

test('the image is a production install: NODE_ENV=production and no dev dependencies', () => {
  const stage = finalStage();
  const env = stage.instructions.filter((i) => i.keyword === 'ENV').flatMap((i) => i.pairs.map((pair) => ({ ...pair, instruction: i })));
  const nodeEnv = env.findLast((pair) => pair.name === 'NODE_ENV');
  assert.ok(nodeEnv?.value === 'production', 'Set ENV NODE_ENV=production in the final stage: Express and many libraries skip debug work in production.');
  const found = installStage();
  if (found?.stage === stage) {
    const ci = found.list[found.install];
    const envBefore = found.list.slice(0, found.install).some((i) => i.keyword === 'ENV' && i.pairs.some((pair) => pair.name === 'NODE_ENV' && pair.value === 'production'));
    assert.ok(/--omit=dev|--only=prod(uction)?|--production/.test(ci.args) || envBefore, `npm ci ${at(ci)} installs devDependencies into the image. Add --omit=dev, or set NODE_ENV=production before it.`);
  }
});

test('the container runs as a non-root user', () => {
  const user = finalStage().instructions.filter((i) => i.keyword === 'USER').at(-1);
  assert.ok(user, 'The container runs as root. Add USER node (the official image has that user) before CMD.');
  assert.ok(!/^(root|0)(:|$)/.test(user.args.trim()), `USER ${user.args} ${at(user)} is still root.`);
});

test('CMD starts node directly, in exec form, so SIGTERM reaches the server', () => {
  const stage = finalStage();
  const cmd = stage.instructions.filter((i) => i.keyword === 'CMD').at(-1);
  const entry = stage.instructions.filter((i) => i.keyword === 'ENTRYPOINT').at(-1);
  assert.ok(cmd || entry, 'Add CMD ["node", "src/server.js"].');
  const command = [...(entry?.json ?? []), ...(cmd?.json ?? [])];
  assert.ok((cmd ? cmd.json : true) && (entry ? entry.json : true), `${at(cmd ?? entry)} uses the shell form. Then /bin/sh is process 1 and does not pass SIGTERM on to Node, so the graceful shutdown never runs. Use the exec form: CMD ["node", "src/server.js"].`);
  assert.equal(command[0], 'node', `The container runs ${command.join(' ')}. npm start adds an npm process between the platform and your server, which does not forward signals reliably. Run node itself.`);
  assert.ok(command.some((arg) => /src\/server\.js$/.test(arg)), 'The command should start src/server.js.');
});

test('the server listens on every interface inside the container, on the exposed port 3000', () => {
  const exposed = dockerfile().instructions.filter((i) => i.keyword === 'EXPOSE').flatMap((i) => i.words.map((word) => word.split('/')[0]));
  assert.ok(exposed.includes('3000'), 'Add EXPOSE 3000, the port src/server.js listens on by default.');
  const host = finalStage().instructions.filter((i) => i.keyword === 'ENV').flatMap((i) => i.pairs).findLast((pair) => pair.name === 'HOST');
  assert.ok(host?.value === '0.0.0.0', 'Set ENV HOST=0.0.0.0. The default 127.0.0.1 is right on your laptop, but inside a container it is the container itself, so a published port could never reach the server.');
});

test('no secret is baked into the image', () => {
  for (const instruction of dockerfile().instructions) {
    for (const pair of instruction.pairs) {
      assert.ok(!SECRET.test(pair.name), `${instruction.keyword} ${pair.name} ${at(instruction)}: anything in ENV or ARG is stored in the image and its history, where anyone who can pull the image can read it. Pass secrets at run time (docker run -e, or the platform's secret store) and delete this line.`);
    }
    if (instruction.keyword === 'COPY' || instruction.keyword === 'ADD') {
      assert.ok(!copySources(instruction).some((source) => /(^|\/)\.env$/.test(source)), `${at(instruction)} copies a .env file into the image.`);
    }
    if (instruction.keyword === 'ADD') assert.ok(!copySources(instruction).some((source) => /^https?:\/\//.test(source)), `ADD with a URL ${at(instruction)} downloads at build time without a checksum. Use COPY for local files.`);
  }
});

test('.dockerignore keeps node_modules, .git, secrets, databases and the scenarios out of the build', () => {
  const text = readFile('.dockerignore');
  assert.ok(text !== null, 'Add a .dockerignore file. Without it, COPY . . sends everything to the build, including node_modules, .git and .env.');
  const entries = text.split('\n').map((line) => line.trim()).filter((line) => line && !line.startsWith('#')).map((line) => line.replace(/^(\.\/|\/)/, '').replace(/^\*\*\//, '').replace(/\/(\*\*?)?$/, ''));
  for (const [needed, why] of [['node_modules', 'the image installs its own with npm ci'], ['.git', 'history does not belong in an image'], ['.env', 'local secrets'], ['scenarios', 'the git practice repositories']]) {
    assert.ok(entries.includes(needed), `.dockerignore should list ${needed} (${why}).`);
  }
  assert.ok(entries.some((entry) => entry === '*.db' || entry === 'notes.db'), '.dockerignore should list *.db: a local database must not be copied into the image.');
});
