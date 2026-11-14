// Structured logs: one JSON object per line on stdout. A log platform (or `grep` and `jq`) can then
// filter by level, count by status, or follow one request, without parsing free-form sentences.

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

/** Turns values JSON cannot show (Error objects) into plain data. */
function plain(fields) {
  const out = {};
  for (const [key, value] of Object.entries(fields)) {
    out[key] = value instanceof Error ? { name: value.name, message: value.message } : value;
  }
  return out;
}

export function createLogger({ level = 'info', stream = process.stdout, now = () => Date.now() } = {}) {
  const threshold = LEVELS[level] ?? LEVELS.info;
  const write = (name) => (msg, fields = {}) => {
    if (LEVELS[name] < threshold) return;
    // time, level and msg go last, so a field with the same name cannot replace them.
    const { time, level: ignoredLevel, msg: ignoredMsg, ...rest } = plain(fields);
    stream.write(`${JSON.stringify({ time: new Date(now()).toISOString(), level: name, msg, ...rest })}\n`);
  };
  return { debug: write('debug'), info: write('info'), warn: write('warn'), error: write('error') };
}

/** A logger that drops everything: the default when an app is built without one (tests). */
export const silentLogger = { debug() {}, info() {}, warn() {}, error() {} };
