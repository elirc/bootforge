// A small Dockerfile reader for the ship-it Dockerfile check. Not a check itself.
// It understands comments, parser directives, `\` line continuations, flags such as --chown=,
// the JSON (exec) form and the shell form, and splits the file into build stages. Docker itself is
// not needed: the check reads the file the way `docker build` would, and judges its structure.

const KNOWN = new Set(['FROM', 'RUN', 'CMD', 'LABEL', 'MAINTAINER', 'EXPOSE', 'ENV', 'ADD', 'COPY', 'ENTRYPOINT', 'VOLUME', 'USER', 'WORKDIR', 'ARG', 'ONBUILD', 'STOPSIGNAL', 'HEALTHCHECK', 'SHELL']);

export class DockerfileError extends Error {
  constructor(message, line) {
    super(`line ${line}: ${message}`);
    this.line = line;
  }
}

/** Splits shell-like words, keeping quoted parts together and removing the quotes. */
export function words(text) {
  const out = [];
  let current = '';
  let quote = null;
  let started = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === '\\' && quote === '"' && i + 1 < text.length) current += text[++i];
      else current += ch;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; started = true; continue; }
    if (/\s/.test(ch)) { if (started) { out.push(current); current = ''; started = false; } continue; }
    if (ch === '\\' && i + 1 < text.length) { current += text[++i]; started = true; continue; }
    current += ch;
    started = true;
  }
  if (started) out.push(current);
  return out;
}

/** ENV and ARG pairs: `KEY=value KEY2="two words"`, or the old `ENV KEY value` form. */
function pairs(keyword, args) {
  const parts = words(args);
  if (keyword === 'ENV' && parts.length >= 2 && !parts[0].includes('=')) return [{ name: parts[0], value: args.trim().slice(parts[0].length).trim() }];
  return parts.map((part) => {
    const eq = part.indexOf('=');
    return eq < 0 ? { name: part, value: null } : { name: part.slice(0, eq), value: part.slice(eq + 1) };
  });
}

/**
 * Returns { instructions, stages }. Each instruction is
 * { line, keyword, args, flags: { chown: 'node:node', ... }, json: string[] | null, words, pairs }.
 * Each stage is { from: { image, tag, digest, name }, instructions }.
 */
export function parseDockerfile(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const instructions = [];
  let pending = null;
  let directives = true;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const trimmed = line.trim();
    if (!pending) {
      if (!trimmed) { directives = false; continue; }
      if (trimmed.startsWith('#')) {
        if (!(directives && /^#\s*\w+\s*=/.test(trimmed))) directives = false;
        continue;
      }
      directives = false;
      pending = { line: index + 1, text: '' };
    } else if (trimmed.startsWith('#')) {
      continue; // Comment lines inside a continued instruction are dropped, as Docker does.
    }
    const continues = /\\\s*$/.test(line);
    pending.text += `${continues ? line.replace(/\\\s*$/, '') : line} `;
    if (!continues) { instructions.push(pending); pending = null; }
  }
  if (pending) instructions.push(pending);

  const parsed = instructions.map(({ line, text: full }) => {
    const match = /^\s*([A-Za-z]+)\s*(.*)$/s.exec(full);
    if (!match) throw new DockerfileError(`cannot read this instruction: ${full.trim()}`, line);
    const keyword = match[1].toUpperCase();
    if (!KNOWN.has(keyword)) throw new DockerfileError(`unknown instruction ${match[1]}`, line);
    let args = match[2].trim();
    const flags = {};
    if (['COPY', 'ADD', 'RUN', 'FROM', 'HEALTHCHECK'].includes(keyword)) {
      for (let flag = /^--([\w-]+)(?:=(\S*))?\s*/.exec(args); flag; flag = /^--([\w-]+)(?:=(\S*))?\s*/.exec(args)) {
        flags[flag[1]] = flag[2] ?? true;
        args = args.slice(flag[0].length);
      }
    }
    let json = null;
    if (args.startsWith('[')) {
      try {
        const value = JSON.parse(args);
        if (Array.isArray(value) && value.every((item) => typeof item === 'string')) json = value;
      } catch { /* Not valid JSON: Docker treats it as the shell form. */ }
    }
    return { line, keyword, args, flags, json, words: json ?? words(args), pairs: keyword === 'ENV' || keyword === 'ARG' ? pairs(keyword, args) : [] };
  });

  const stages = [];
  for (const instruction of parsed) {
    if (instruction.keyword === 'FROM') {
      const [ref, as, name] = instruction.words;
      const at = ref.indexOf('@');
      const base = at >= 0 ? ref.slice(0, at) : ref;
      const colon = base.lastIndexOf(':');
      const slash = base.lastIndexOf('/');
      stages.push({
        from: {
          ref,
          image: colon > slash ? base.slice(0, colon) : base,
          tag: colon > slash ? base.slice(colon + 1) : null,
          digest: at >= 0 ? ref.slice(at + 1) : null,
          name: as?.toUpperCase() === 'AS' ? name : null,
          line: instruction.line,
        },
        instructions: [],
      });
    } else if (!stages.length) {
      if (instruction.keyword !== 'ARG') throw new DockerfileError(`${instruction.keyword} comes before the first FROM`, instruction.line);
    } else {
      stages[stages.length - 1].instructions.push(instruction);
    }
  }
  if (!stages.length) throw new DockerfileError('there is no FROM instruction', 1);
  return { instructions: parsed, stages };
}

/** COPY/ADD sources (every word but the last), without flags. */
export const copySources = (instruction) => instruction.words.slice(0, -1);
