// The DOM test environment for jsx/tsx grading: jsdom + Testing Library, bundled once into a single
// CommonJS file under <repo>/.tmp/grade-env. jsdom 29 alone is ~940 module files; loading them one by one
// costs seconds on Windows (and over a minute on a busy machine), while one bundle loads in a fraction.
// React and react-dom stay external so the learner's `import 'react'` and Testing Library share one copy.
// Modules inside the bundle run lazily (esbuild's CommonJS wrappers), so the runner can create the
// window first and only then load Testing Library, which binds `screen` to document.body on load.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENV_DIR = path.join(REPO, '.tmp', 'grade-env');
const BUNDLE_FORMAT = 3; // bump when the entry or plugin below changes

const ENTRY = `
module.exports = {
  jsdom: () => require('jsdom'),
  testingLibrary: () => ({ rtl: require('@testing-library/react'), userEvent: require('@testing-library/user-event') }),
  // Plain-DOM exercises (env: 'dom'): Testing Library without React.
  testingDom: () => ({ dom: require('@testing-library/dom'), userEvent: require('@testing-library/user-event') }),
};
`;

const EXTERNAL = ['react', 'react/*', 'react-dom', 'react-dom/*', 'canvas', 'bufferutil', 'utf-8-validate'];

function versionKey() {
  const version = (name) => {
    // Read node_modules directly: some packages do not export ./package.json.
    try { return JSON.parse(fs.readFileSync(path.join(REPO, 'node_modules', name, 'package.json'), 'utf8')).version; } catch { return '0'; }
  };
  const parts = ['jsdom', '@testing-library/react', '@testing-library/dom', '@testing-library/user-event', 'esbuild'].map(version);
  // The bundle pins absolute paths into node_modules, so a moved repo needs a fresh one.
  let where = 0;
  for (const char of REPO) where = (where * 31 + char.charCodeAt(0)) >>> 0;
  return `${BUNDLE_FORMAT}-${parts.join('-')}-${where.toString(36)}`.replace(/[^\w.-]/g, '_');
}

/** Bundled files may locate assets relative to themselves: pin those paths to the original files. */
const pinPaths = {
  name: 'pin-paths',
  setup(build) {
    build.onLoad({ filter: /node_modules[\\/].*\.[cm]?js$/ }, async (args) => {
      const source = await fs.promises.readFile(args.path, 'utf8');
      if (!/__dirname|__filename|require\.resolve\(|import\.meta\.url/.test(source)) return undefined;
      const local = createRequire(args.path);
      const contents = source
        .replace(/require\.resolve\(\s*(['"])([^'"]+)\1\s*\)/g, (whole, _q, spec) => {
          try { return JSON.stringify(local.resolve(spec)); } catch { return whole; }
        })
        .replace(/\b__dirname\b/g, JSON.stringify(path.dirname(args.path)))
        .replace(/\b__filename\b/g, JSON.stringify(args.path))
        // ESM files (css-tree) use createRequire(import.meta.url) to load JSON data at run time.
        .replace(/\bimport\.meta\.url\b/g, JSON.stringify(pathToFileURL(args.path).href));
      return { contents, loader: 'js', resolveDir: path.dirname(args.path) };
    });
  },
};

let pending = null;

/** Path of the bundled DOM environment, building it on first use (atomic: temp file + rename). */
export function ensureDomBundle() {
  if (pending) return pending;
  pending = (async () => {
    const file = path.join(ENV_DIR, `dom-env-${versionKey()}.cjs`);
    if (fs.existsSync(file)) return file;
    fs.mkdirSync(ENV_DIR, { recursive: true });
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    try {
      await esbuild.build({
        stdin: { contents: ENTRY, resolveDir: REPO, sourcefile: 'dom-env-entry.cjs', loader: 'js' },
        bundle: true, platform: 'node', format: 'cjs', target: 'node22', outfile: tmp,
        external: EXTERNAL, plugins: [pinPaths], logLevel: 'silent', legalComments: 'none',
        mainFields: ['main', 'module'], conditions: ['require', 'node'],
      });
      if (!fs.existsSync(file)) fs.renameSync(tmp, file);
      return file;
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  })();
  // A failed build is retried on the next grade instead of being cached.
  pending.catch(() => { pending = null; });
  return pending;
}
