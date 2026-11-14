// A small YAML reader for the ship-it CI check. Not a check itself.
//
// It reads the subset of YAML that GitHub Actions workflows use: block mappings and sequences,
// plain, single- and double-quoted scalars, `|` and `>` block scalars (with - and + chomping),
// one-line flow collections ([a, b] and { a: b }), and comments. Anchors, aliases, tags,
// multi-line quoted or plain scalars and multiple documents are reported as errors, with the
// line number, instead of being guessed at.

export class YamlError extends Error {
  constructor(message, line) {
    super(line ? `line ${line}: ${message}` : message);
    this.line = line;
  }
}

/** The line without its comment. A # starts a comment at the start or after a space, outside quotes. */
function stripComment(text, number) {
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (quote === "'" && ch === "'" && text[i + 1] === "'") { i++; continue; }
      if (quote === '"' && ch === '\\') { i++; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if ((ch === '"' || ch === "'") && (i === 0 || /[\s:[{,-]/.test(text[i - 1]))) { quote = ch; continue; }
    if (ch === '#' && (i === 0 || /\s/.test(text[i - 1]))) return text.slice(0, i).trimEnd();
  }
  if (quote) throw new YamlError('a quoted string is not closed on this line (multi-line quoted strings are not supported; use a | block)', number);
  return text.trimEnd();
}

function plainScalar(text, number) {
  const value = text.trim();
  if (/^[&*!]/.test(value)) throw new YamlError(`anchors, aliases and tags are not supported ("${value.slice(0, 20)}")`, number);
  if (value === '' || value === '~' || /^null$/i.test(value)) return null;
  if (/^(true|false)$/i.test(value)) return value.toLowerCase() === 'true';
  if (/^[-+]?\d+$/.test(value)) return Number(value);
  if (/^[-+]?\d*\.\d+$/.test(value)) return Number(value);
  return value;
}

/** Parses a scalar or a one-line flow collection that fills `text` completely. */
function inline(text, number) {
  let pos = 0;
  const fail = (message) => { throw new YamlError(message, number); };
  const space = () => { while (pos < text.length && /\s/.test(text[pos])) pos++; };
  const quoted = () => {
    const quote = text[pos++];
    let out = '';
    while (pos < text.length) {
      const ch = text[pos++];
      if (quote === "'" && ch === "'") {
        if (text[pos] === "'") { out += "'"; pos++; continue; }
        return out;
      }
      if (quote === '"' && ch === '"') return out;
      if (quote === '"' && ch === '\\') {
        const esc = text[pos++];
        const map = { n: '\n', t: '\t', r: '\r', '"': '"', '\\': '\\', '/': '/', 0: '\0', ' ': ' ' };
        if (esc in map) out += map[esc];
        else if (esc === 'u') { out += String.fromCharCode(parseInt(text.slice(pos, pos + 4), 16)); pos += 4; } else fail(`unknown escape \\${esc}`);
        continue;
      }
      out += ch;
    }
    return fail('a quoted string is not closed');
  };
  const value = (inFlow) => {
    space();
    const ch = text[pos];
    if (ch === '[') {
      pos++;
      const list = [];
      space();
      if (text[pos] === ']') { pos++; return list; }
      for (;;) {
        list.push(value(true));
        space();
        if (text[pos] === ',') { pos++; continue; }
        if (text[pos] === ']') { pos++; return list; }
        return fail('expected , or ] in a [ ] list (flow collections must fit on one line)');
      }
    }
    if (ch === '{') {
      pos++;
      const map = {};
      space();
      if (text[pos] === '}') { pos++; return map; }
      for (;;) {
        space();
        const key = text[pos] === '"' || text[pos] === "'" ? quoted() : (() => { const start = pos; while (pos < text.length && !/[:,}]/.test(text[pos])) pos++; return text.slice(start, pos).trim(); })();
        space();
        if (text[pos] !== ':') fail('expected : in a { } mapping');
        pos++;
        map[key] = value(true);
        space();
        if (text[pos] === ',') { pos++; continue; }
        if (text[pos] === '}') { pos++; return map; }
        return fail('expected , or } in a { } mapping (flow collections must fit on one line)');
      }
    }
    if (ch === '"' || ch === "'") return quoted();
    const start = pos;
    while (pos < text.length && !(inFlow && /[,\]}]/.test(text[pos]))) pos++;
    return plainScalar(text.slice(start, pos), number);
  };
  const result = value(false);
  space();
  if (pos < text.length) fail(`unexpected text after the value: "${text.slice(pos)}"`);
  return result;
}

/** Splits "key: rest" at the first ": " (or a final ":") outside quotes. Returns null for a non-key line. */
function splitKey(content) {
  let i = 0;
  let key;
  if (content[0] === '"' || content[0] === "'") {
    const quote = content[0];
    i = 1;
    while (i < content.length && !(content[i] === quote && content[i + 1] !== quote)) i += content[i] === quote ? 2 : 1;
    key = content.slice(1, i).replaceAll(quote + quote, quote);
    i++;
    if (content[i] !== ':') return null;
  } else {
    const match = /^([^#:]*?[^\s:])?:(\s|$)/.exec(content);
    if (!match || match[1] === undefined) return null;
    if (/^[[{]/.test(match[1])) return null;
    key = match[1];
    i = match[1].length;
  }
  return { key, rest: content.slice(i + 1).trim() };
}

export function parseYaml(source) {
  const raw = source.replace(/\r\n?/g, '\n').split('\n');
  const lines = raw.map((text, index) => {
    const number = index + 1;
    const indentText = /^[ \t]*/.exec(text)[0];
    if (indentText.includes('\t') && text.trim()) throw new YamlError('a tab is used for indentation; YAML only allows spaces', number);
    const content = stripCommentSafe(text.slice(indentText.length), number);
    return { number, indent: indentText.length, content, raw: text };
  });
  // Document markers.
  let first = lines.findIndex((line) => line.content);
  if (first >= 0 && lines[first].content === '---') { lines[first].content = ''; first = lines.findIndex((line) => line.content); }
  for (const line of lines) if (line.content === '---' || line.content === '...') throw new YamlError('only one YAML document is supported', line.number);

  const next = (i) => { while (i < lines.length && !lines[i].content) i++; return i; };

  function block(i, parentIndent, indicator) {
    const chomp = indicator.includes('-') ? 'strip' : indicator.includes('+') ? 'keep' : 'clip';
    const body = [];
    let indent = null;
    let j = i + 1;
    for (; j < lines.length; j++) {
      const line = lines[j];
      if (!line.raw.trim()) { body.push(''); continue; }
      const lead = /^ */.exec(line.raw)[0].length;
      if (lead <= parentIndent) break;
      indent ??= lead;
      if (lead < indent) throw new YamlError('a line in this block is indented less than the first line of the block', line.number);
      body.push(line.raw.slice(indent));
    }
    let text = indicator.startsWith('>')
      ? body.reduce((out, line, index) => (index === 0 ? line : line === '' ? `${out}\n` : out.endsWith('\n') || /^\s/.test(line) ? `${out}${line}` : `${out} ${line}`), '')
      : body.join('\n');
    if (chomp === 'clip') text = text ? `${text.replace(/\n+$/, '')}\n` : '';
    else if (chomp === 'strip') text = text.replace(/\n+$/, '');
    else text = `${text}\n`;
    return [text, j];
  }

  function node(i, indent) {
    const line = lines[i];
    if (line.content === '-' || line.content.startsWith('- ')) return sequence(i, line.indent);
    if (splitKey(line.content)) return mapping(i, line.indent);
    const following = next(i + 1);
    if (following < lines.length && lines[following].indent > indent && lines[following].indent >= line.indent && !splitKey(lines[following].content)) {
      throw new YamlError('a plain value continues on the next line; multi-line plain values are not supported', lines[following].number);
    }
    return [inline(line.content, line.number), i + 1];
  }

  function valueAfter(i, ownIndent, rest, number) {
    if (/^[|>][-+]?$/.test(rest)) return block(i, ownIndent, rest);
    if (rest) return [inline(rest, number), i + 1];
    const j = next(i + 1);
    if (j < lines.length && lines[j].indent > ownIndent) return node(j, ownIndent);
    if (j < lines.length && lines[j].indent === ownIndent && (lines[j].content === '-' || lines[j].content.startsWith('- '))) return sequence(j, ownIndent);
    return [null, i + 1];
  }

  function mapping(i, indent) {
    const map = {};
    i = next(i);
    while (i < lines.length && lines[i].indent === indent) {
      const line = lines[i];
      if (line.content.startsWith('- ') || line.content === '-') break;
      const pair = splitKey(line.content);
      if (!pair) throw new YamlError(`expected "key: value" but found "${line.content}"`, line.number);
      if (Object.hasOwn(map, pair.key)) throw new YamlError(`the key "${pair.key}" appears twice in the same mapping`, line.number);
      const [value, after] = valueAfter(i, indent, pair.rest, line.number);
      map[pair.key] = value;
      i = next(after);
    }
    if (i < lines.length && lines[i].indent > indent) throw new YamlError('this line is indented more than the lines around it, but nothing above it opens a nested block', lines[i].number);
    return [map, i];
  }

  function sequence(i, indent) {
    const list = [];
    i = next(i);
    while (i < lines.length && lines[i].indent === indent && (lines[i].content === '-' || lines[i].content.startsWith('- '))) {
      const line = lines[i];
      const after = line.content.slice(1).replace(/^ +/, '');
      if (!after) {
        const [value, j] = valueAfter(i, indent, '', line.number);
        list.push(value);
        i = next(j);
        continue;
      }
      if (/^[|>][-+]?$/.test(after)) {
        const [value, j] = block(i, indent, after);
        list.push(value);
        i = next(j);
        continue;
      }
      const column = indent + (line.content.length - after.length);
      if (after.startsWith('- ') || after === '-' || splitKey(after)) {
        // "- key: value" opens a mapping (or a nested list) whose first line starts at the item's column.
        lines[i] = { ...line, indent: column, content: after };
        const [value, j] = node(i, column);
        list.push(value);
        i = next(j);
        continue;
      }
      list.push(inline(after, line.number));
      i = next(i + 1);
    }
    return [list, i];
  }

  const start = next(0);
  if (start >= lines.length) return null;
  const [value, end] = node(start, -1);
  const rest = next(end);
  if (rest < lines.length) throw new YamlError(`unexpected line "${lines[rest].content}" (check its indentation)`, lines[rest].number);
  return value;

  function stripCommentSafe(text, number) {
    // Block scalar bodies are read from `raw`, so a # or an odd quote in a script never matters there.
    try { return stripComment(text, number); } catch { return text.trimEnd(); }
  }
}
