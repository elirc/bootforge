// npm run scenario -- <name> [--reset]
// Creates scenarios/<name>/, a small git repository for one of the git steps, exactly as the
// step's check expects it. --reset deletes your copy first and seeds it again.
//
// The repositories are built by BootForge (content/projects/ship-it/checks/_scenarios.mjs), so this
// script finds BootForge through the .bootforge.json file that `bf init` wrote into this folder.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const name = args.find((arg) => !arg.startsWith('--'));

function bootforge() {
  if (process.env.BOOTFORGE_REPO) return process.env.BOOTFORGE_REPO;
  try {
    return JSON.parse(fs.readFileSync(path.join(root, '.bootforge.json'), 'utf8')).repo;
  } catch {
    return null;
  }
}

const repo = bootforge();
const source = repo && path.join(repo, 'content', 'projects', 'ship-it', 'checks', '_scenarios.mjs');
if (!source || !fs.existsSync(source)) {
  console.error('Cannot find BootForge. Run this from a folder made by `bf init ship-it`, or set BOOTFORGE_REPO to the BootForge folder.');
  process.exit(2);
}
const { SCENARIOS, seedScenario } = await import(pathToFileURL(source).href);

if (!name || !SCENARIOS.includes(name)) {
  console.error(`Usage: npm run scenario -- <name> [--reset]\nScenarios: ${SCENARIOS.join(', ')}`);
  process.exit(2);
}

const dir = path.join(root, 'scenarios', name);
if (fs.existsSync(dir)) {
  if (!args.includes('--reset')) {
    console.error(`scenarios/${name} already exists. To throw your work away and start again: npm run scenario -- ${name} --reset`);
    process.exit(1);
  }
  fs.rmSync(dir, { recursive: true, force: true });
}
seedScenario(name, dir);
console.log(`Created scenarios/${name}. Work in it with: cd scenarios/${name}`);
