// Reads the environment once, at startup, and turns it into a typed, frozen config object.
// Every rule lives here, so a bad deploy fails in the first second with a message that says what to
// fix, instead of an hour later with a confusing error deep inside a request.

export class ConfigError extends Error {
  constructor(problems) {
    super(`Invalid configuration:\n${problems.map((problem) => `  - ${problem}`).join('\n')}`);
    this.name = 'ConfigError';
    this.problems = problems;
  }
}

const LOG_LEVELS = ['debug', 'info', 'warn', 'error'];
const NODE_ENVS = ['development', 'test', 'production'];

export function loadConfig(env = process.env) {
  const problems = [];
  // An empty variable (PORT=) counts as not set.
  const read = (name) => (env[name] === undefined || env[name] === '' ? undefined : env[name]);

  const integer = (name, fallback, min, max) => {
    const text = read(name);
    if (text === undefined) return fallback;
    // Number('0x10') is 16 and parseInt('3000abc') is 3000, so neither is strict enough.
    if (!/^\d+$/.test(text) || Number(text) < min || Number(text) > max) {
      problems.push(`${name} must be a whole number from ${min} to ${max}, but is "${text}".`);
      return fallback;
    }
    return Number(text);
  };

  const oneOf = (name, fallback, allowed) => {
    const text = read(name);
    if (text === undefined) return fallback;
    if (!allowed.includes(text)) {
      problems.push(`${name} must be one of ${allowed.join(', ')}, but is "${text}".`);
      return fallback;
    }
    return text;
  };

  const boolean = (name, fallback) => {
    const text = read(name);
    if (text === undefined) return fallback;
    // Boolean('false') is true: any non-empty string is truthy. Spell out both sides instead.
    if (/^(true|1)$/i.test(text)) return true;
    if (/^(false|0)$/i.test(text)) return false;
    problems.push(`${name} must be true, false, 1 or 0, but is "${text}".`);
    return fallback;
  };

  const config = {
    port: integer('PORT', 3000, 0, 65535),
    host: read('HOST') ?? '127.0.0.1',
    databaseFile: read('DATABASE_FILE') ?? 'notes.db',
    logLevel: oneOf('LOG_LEVEL', 'info', LOG_LEVELS),
    readOnly: boolean('NOTES_READ_ONLY', false),
    shutdownTimeoutMs: integer('SHUTDOWN_TIMEOUT_MS', 10000, 0, 600000),
    nodeEnv: oneOf('NODE_ENV', 'development', NODE_ENVS),
  };
  if (problems.length) throw new ConfigError(problems);
  return Object.freeze(config);
}
