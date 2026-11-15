import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx } from '../_lib.mjs';
import { t, has, ref, S, SA, R, PRE, MP } from './_fs.mjs';

const M = 'multipart-uploads';

// Shared solution helpers.
const BOUNDARY_FN = R`
  function getBoundary(contentType) {
    if (typeof contentType !== 'string') return null;
    const [type] = contentType.split(';');
    if (type.trim().toLowerCase() !== 'multipart/form-data') return null;
    const m = /;\s*boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType);
    return m ? (m[1] ?? m[2]) : null;
  }
`;

const DISPOSITION_FN = R`
  function parseContentDisposition(value) {
    const type = value.split(';')[0].trim().toLowerCase();
    const params = {};
    const re = /;\s*([A-Za-z*]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^;]*))/g;
    let m;
    while ((m = re.exec(value)) !== null) {
      const raw = m[2] !== undefined ? m[2].replace(/\\(["\\])/g, '$1') : m[3].trim();
      params[m[1].toLowerCase()] = raw;
    }
    return { type, name: params.name ?? null, filename: params.filename ?? null };
  }
`;

const SPLIT_FN = R`
  function splitParts(body, boundary) {
    const delim = Buffer.from('--' + boundary);
    const next = Buffer.from('\r\n--' + boundary);
    let pos = body.indexOf(delim);
    if (pos === -1) throw new Error('malformed body');
    pos += delim.length;
    const parts = [];
    while (true) {
      if (body[pos] === 0x2d && body[pos + 1] === 0x2d) return parts;
      if (body[pos] !== 0x0d || body[pos + 1] !== 0x0a) throw new Error('malformed body');
      const start = pos + 2;
      const end = body.indexOf(next, start);
      if (end === -1) throw new Error('malformed body');
      parts.push(body.subarray(start, end));
      pos = end + next.length;
    }
  }
`;

const PARSE_FN = R`
  function parsePart(part) {
    const sep = part.indexOf('\r\n\r\n');
    if (sep === -1) throw new Error('malformed part');
    const headers = {};
    for (const line of part.subarray(0, sep).toString('utf8').split('\r\n')) {
      const i = line.indexOf(':');
      if (i > 0) headers[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
    }
    const cd = parseContentDisposition(headers['content-disposition'] ?? '');
    if (!cd.name) throw new Error('malformed part');
    return { name: cd.name, filename: cd.filename, contentType: headers['content-type'] ?? null, data: part.subarray(sep + 4) };
  }
`;

// ---------- Lesson 1: multipart/form-data ----------

const multipart = lesson('multipart', 'Parsing multipart/form-data', `
## What a file upload looks like on the wire

When a form with \`enctype="multipart/form-data"\` is submitted, the browser sends one body containing every field and file, separated by a **boundary** string it chose. The boundary is announced in the request header:

\`\`\`text
Content-Type: multipart/form-data; boundary=XyZ
\`\`\`

And the body looks like this (every line break is \`\\r\\n\`):

\`\`\`text
--XyZ
Content-Disposition: form-data; name="title"

Holiday
--XyZ
Content-Disposition: form-data; name="photo"; filename="beach.png"
Content-Type: image/png

<raw PNG bytes>
--XyZ--
\`\`\`

### Worked example: reading it line by line

1. Each part starts with a delimiter line: \`--\` plus the boundary. The very last delimiter has two extra dashes: \`--XyZ--\`.
2. Then come the part's headers, one per line. \`Content-Disposition\` carries the field \`name\`, and for files a \`filename\`. Files usually add a \`Content-Type\`.
3. An empty line (\`\\r\\n\\r\\n\` in total) separates headers from content.
4. The content runs until \`\\r\\n--XyZ\`. That leading \`\\r\\n\` belongs to the delimiter, not to the content.

So the parser searches for the byte sequence \`\\r\\n--\` + boundary, which is why the browser picks a boundary that does not appear in the file.

### Work in bytes

The content of a file part is binary. If you convert the whole body to a UTF-8 string, any byte sequence that is not valid UTF-8 is replaced with \`EF BF BD\` and the file is corrupted. Search with \`buf.indexOf(Buffer)\` and slice with \`subarray\`; decode only the header text and text fields.

### Common mistakes

- Decoding the whole body as UTF-8 before splitting it.
- Keeping the trailing \`\\r\\n\` as part of the file content, which adds two bytes to every file.
- Using the client's \`filename\` as a storage path. It can be \`../../etc/passwd\` or \`C:\\fakepath\\x.png\`.
- Ignoring a quoted boundary such as \`boundary="a b"\`.
`, [
  quiz({
    slug: 'quiz-delimiter',
    prompt: 'The request header says `boundary=abc123`. Which line marks the end of the whole multipart body?',
    options: ['`--abc123--`', '`abc123`', '`--abc123`', '`abc123--`'],
    answer: 0,
    hints: ['Every delimiter starts with two dashes; the final one also ends with two.'],
    explanation: 'Each part begins with `--abc123`, and the closing delimiter is `--abc123--`. The two leading dashes are not part of the boundary value in the header.',
  }),
  flashcard({
    slug: 'card-crlf-belongs',
    front: 'In a multipart body, does the `\\r\\n` just before a delimiter belong to the part content?',
    back: 'No. The delimiter is `\\r\\n--boundary`, so the content ends right before that `\\r\\n`. Keeping it would add two bytes to every file.',
    explanation: 'This is the most common off-by-two bug in hand-written multipart parsers: uploaded files grow by two bytes and checksums stop matching.',
  }),
  fnEx({
    slug: 'get-boundary',
    title: 'Read the boundary from Content-Type',
    prompt: 'Export `getBoundary(contentType)`. Return the boundary string when the media type is `multipart/form-data` (case-insensitive) and a `boundary` parameter is present. The value may be quoted (`boundary="a b"`, return without quotes) or a plain token. Return `null` for any other media type, a missing boundary, or a non-string input.',
    fn: 'getBoundary',
    cases: [
      { args: ['multipart/form-data; boundary=----WebKitFormBoundary7MA4'], expect: '----WebKitFormBoundary7MA4' },
      { args: ['Multipart/Form-Data; charset=utf-8; BOUNDARY="a b c"'], expect: 'a b c' },
      { args: ['multipart/form-data;boundary=xyz; charset=utf-8'], expect: 'xyz' },
      { args: ['application/json; boundary=xyz'], expect: null },
      { args: ['multipart/form-data'], expect: null },
      { args: [undefined], expect: null },
    ],
    starter: S('getBoundary(contentType)'),
    solution: BOUNDARY_FN.replace('function getBoundary', 'export function getBoundary'),
    hints: ['Check the part before the first `;` first.', 'A regex with two alternatives handles quoted and plain values: `/;\\s*boundary=(?:"([^"]+)"|([^;\\s]+))/i`.'],
    explanation: 'Parameter names are case-insensitive and values may be quoted, so a plain `split("boundary=")` breaks on real headers. Returning `null` for other media types lets the route reply 415 Unsupported Media Type instead of trying to parse JSON as multipart.',
    skills: ['http-semantics', 'regex-basics'],
  }),
  fnEx({
    slug: 'content-disposition',
    title: 'Parse Content-Disposition',
    prompt: 'Export `parseContentDisposition(value)` returning `{ type, name, filename }`. `type` is the lowercase value before the first `;`. Parameters look like `; key=value` or `; key="quoted value"`. Quoted values may contain `;` and backslash escapes: `\\"` means `"` and `\\\\` means `\\`; any other backslash is kept as is (Windows paths such as `C:\\temp\\a.txt` must survive). Parameter names are case-insensitive. Missing `name` or `filename` is `null`.',
    fn: 'parseContentDisposition',
    cases: [
      { args: ['form-data; name="title"'], expect: { type: 'form-data', name: 'title', filename: null } },
      { args: ['form-data; name="photo"; filename="beach.png"'], expect: { type: 'form-data', name: 'photo', filename: 'beach.png' } },
      { args: ['Form-Data; NAME=doc; filename="a;b \\"final\\".pdf"'], expect: { type: 'form-data', name: 'doc', filename: 'a;b "final".pdf' } },
      { args: ['form-data; name="f"; filename="C:\\temp\\a.txt"'], expect: { type: 'form-data', name: 'f', filename: 'C:\\temp\\a.txt' } },
      { args: ['form-data; name=""; filename=""'],expect: { type: 'form-data', name: '', filename: '' } },
      { args: ['attachment'], expect: { type: 'attachment', name: null, filename: null } },
    ],
    starter: S('parseContentDisposition(value)'),
    solution: DISPOSITION_FN.replace('function parseContentDisposition', 'export function parseContentDisposition'),
    hints: ['Splitting on `;` breaks quoted values that contain `;`. Use a global regex instead.', 'Pattern: `/;\\s*([A-Za-z*]+)\\s*=\\s*(?:"((?:[^"\\\\]|\\\\.)*)"|([^;]*))/g`, then unescape with `/\\\\(["\\\\])/g` replaced by `$1`.'],
    explanation: 'Real filenames contain semicolons, spaces, and quotes. A regex that understands quoted strings with escapes handles them, while splitting on `;` would cut `a;b "final".pdf` in half. Note the difference between an empty name (`""`) and a missing one (`null`).',
    skills: ['regex-basics'],
  }),
  stepsEx({
    slug: 'worked-parse-body',
    title: 'Walking a multipart body',
    prompt: 'Parse a body with boundary `B` containing one text field and one file. The body is a Buffer.',
    steps: [
      { text: 'Find the first delimiter: `body.indexOf(Buffer.from("--B"))`. Bytes before it (a preamble) are ignored. Move past the delimiter.',
        question: 'Right after a delimiter, what tells you the body is finished?', options: ['The next two bytes are `--`', 'The next two bytes are `\\r\\n`', 'There are no more bytes'], answer: 0 },
      { text: '`--` after the delimiter means `--B--`, the closing delimiter. Otherwise the next two bytes must be `\\r\\n`, and the part starts after them.',
        question: 'What do you search for to find where this part ends?', options: ['`\\r\\n--B`', '`--B`', '`\\r\\n\\r\\n`'], answer: 0 },
      { text: 'Search for `\\r\\n--B` from the part start. Everything before it is the part: headers, a blank line, then content. Searching for `--B` alone would keep a trailing `\\r\\n` in the content.',
        question: 'How do you separate the part headers from the content?', options: ['Find the first `\\r\\n\\r\\n` in the part', 'Split the part on `\\r\\n`', 'Take the first 100 bytes'], answer: 0 },
      { text: 'The first `\\r\\n\\r\\n` ends the headers. Decode only the header bytes as text and parse `Content-Disposition`. The content is `part.subarray(sep + 4)`, still a Buffer, so the PNG bytes are untouched.' },
    ],
    hints: ['Delimiters, then headers, then content, all found by byte searches.'],
    explanation: 'Every step is a byte search on the Buffer, and only small header slices are decoded. That keeps binary content exact and makes the parser independent of what the file contains.',
  }),
  codeEx({
    slug: 'split-parts',
    title: 'Split a body into parts',
    prompt: 'Export `splitParts(body, boundary)` that takes a multipart body **Buffer** and returns an array of Buffers, one per part (headers + blank line + content, without the delimiter and without the `\\r\\n` that precedes the next delimiter). Ignore any preamble before the first delimiter. Throw `Error("malformed body")` if there is no first delimiter, if a delimiter is not followed by `\\r\\n` or `--`, or if the closing delimiter is missing.',
    starter: S('splitParts(body, boundary)'),
    solution: SPLIT_FN.replace('function splitParts', 'export function splitParts'),
    tests: [
      t('splits text and binary parts exactly', R`${has('splitParts')}${MP}
        const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x00, 0xff, 0x2d, 0x2d]);
        const body = mp('B0', [{ name: 'title', data: 'Hi' }, { name: 'photo', filename: 'p.png', type: 'image/png', data: png }]);
        const parts = mod.splitParts(body, 'B0');
        assert.equal(parts.length, 2);
        assert.ok(Buffer.isBuffer(parts[0]), 'parts must be Buffers');
        assert.equal(parts[0].toString(), 'Content-Disposition: form-data; name="title"\r\n\r\nHi');
        assert.ok(parts[1].subarray(parts[1].length - png.length).equals(png), 'binary content must be exact');
        assert.ok(parts[1].toString('latin1').startsWith('Content-Disposition: form-data; name="photo"; filename="p.png"\r\nContent-Type: image/png\r\n\r\n'));`),
      t('preamble, empty content, and no parts', R`${has('splitParts')}${MP}
        const body = mp('xx', [{ name: 'a', data: '' }], { preamble: 'ignore me\r\n' });
        assert.deepStrictEqual(mod.splitParts(body, 'xx').map(String), ['Content-Disposition: form-data; name="a"\r\n\r\n']);
        assert.deepStrictEqual(mod.splitParts(Buffer.from('--xx--\r\n'), 'xx'), []);`),
      t('malformed bodies', R`${has('splitParts')}
        assert.throws(() => mod.splitParts(Buffer.from('no delimiter here'), 'xx'), /malformed body/);
        assert.throws(() => mod.splitParts(Buffer.from('--xx\r\nContent-Disposition: form-data; name="a"\r\n\r\ntruncated'), 'xx'), /malformed body/);
        assert.throws(() => mod.splitParts(Buffer.from('--xxGARBAGE'), 'xx'), /malformed body/);`),
    ],
    hints: ['Search for `Buffer.from("\\r\\n--" + boundary)` to find each part end.', 'After each delimiter, look at the next two bytes: `--` (0x2d 0x2d) ends the body, `\\r\\n` (0x0d 0x0a) starts another part.'],
    explanation: 'All searching happens on bytes with `indexOf(Buffer)`, so a PNG containing `0x00` or `0xff` passes through untouched. Treating the `\\r\\n` before each delimiter as part of the delimiter keeps file sizes exact. Rejecting truncated bodies matters: a cut-off upload must not be saved as if it were complete.',
    skills: ['streams'],
  }),
  codeEx({
    slug: 'parse-multipart',
    title: 'Parse parts into fields and files',
    prompt: 'Export `parseMultipart(body, boundary)` returning an array of `{ name, filename, contentType, data }` for each part. Split the body as in the previous exercise. In each part, the headers end at the first `\\r\\n\\r\\n`; header names are case-insensitive. Take `name` and `filename` from `Content-Disposition` (`filename` is `null` for plain fields), `contentType` from `Content-Type` (or `null`), and `data` is the content as a Buffer. Throw `Error("malformed part")` if a part has no blank line or no `name`. Include your helpers in the file.',
    starter: S('parseMultipart(body, boundary)'),
    solution: [SPLIT_FN, DISPOSITION_FN, PARSE_FN, R`
      export function parseMultipart(body, boundary) {
        return splitParts(body, boundary).map(parsePart);
      }
    `].join('\n\n'),
    tests: [
      t('fields and files', R`${has('parseMultipart')}${MP}
        const img = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x0d, 0x0a, 0x0d, 0x0a, 0x00]);
        const body = mp('---b', [{ name: 'caption', data: 'Café at noon' }, { name: 'photo', filename: 'café.jpg', type: 'image/jpeg', data: img }]);
        const parts = mod.parseMultipart(body, '---b');
        assert.equal(parts.length, 2);
        assert.deepStrictEqual({ ...parts[0], data: parts[0].data.toString('utf8') }, { name: 'caption', filename: null, contentType: null, data: 'Café at noon' });
        assert.equal(parts[1].name, 'photo');
        assert.equal(parts[1].filename, 'café.jpg');
        assert.equal(parts[1].contentType, 'image/jpeg');
        assert.ok(Buffer.isBuffer(parts[1].data) && parts[1].data.equals(img), 'file bytes must be exact, even with CRLF CRLF inside');`),
      t('header names are case-insensitive', R`${has('parseMultipart')}
        const body = Buffer.from('--z\r\ncontent-disposition: form-data; name="n"\r\nCONTENT-TYPE: text/csv\r\n\r\na,b\r\n--z--\r\n');
        const [p] = mod.parseMultipart(body, 'z');
        assert.equal(p.name, 'n');
        assert.equal(p.contentType, 'text/csv');
        assert.equal(p.data.toString(), 'a,b');`),
      t('malformed parts', R`${has('parseMultipart')}
        assert.throws(() => mod.parseMultipart(Buffer.from('--z\r\nContent-Disposition: form-data\r\n\r\nx\r\n--z--'), 'z'), /malformed part/);
        assert.throws(() => mod.parseMultipart(Buffer.from('--z\r\nContent-Disposition: form-data; name="a"\r\nx\r\n--z--'), 'z'), /malformed/);`),
    ],
    hints: ['Use the **first** `\\r\\n\\r\\n` in each part; the file content may contain that sequence too.', 'Decode only the header bytes: `part.subarray(0, sep).toString("utf8")`.'],
    explanation: 'Only the first blank line ends the headers, which matters because binary content can contain `\\r\\n\\r\\n`, as the JPEG bytes in the test do. Decoding headers as UTF-8 handles non-ASCII filenames, and keeping `data` as a Buffer keeps files exact.',
    skills: ['streams'],
  }),
  parsonsEx({
    slug: 'parsons-part-headers',
    title: 'Separate headers from content',
    prompt: 'Arrange the lines into `splitHead(part)`, which returns the header text and the content Buffer of one multipart part.',
    lines: [
      'function splitHead(part) {',
      "  const sep = part.indexOf('\\r\\n\\r\\n');",
      "  if (sep === -1) throw new Error('malformed part');",
      "  const head = part.subarray(0, sep).toString('utf8');",
      '  const data = part.subarray(sep + 4);',
      '  return { head, data };',
      '}',
    ],
    distractors: ["  const data = Buffer.from(part.toString('utf8').slice(sep + 4));"],
    hints: ['Find the separator before slicing on either side of it.', 'Which version of `data` never decodes the bytes?'],
    explanation: 'Locate the blank line, guard against a missing one, decode only the header slice, and keep the content as a Buffer slice. The distractor round-trips binary content through a UTF-8 string, which corrupts it, and its offsets are character counts rather than byte counts.',
    skills: ['streams'],
  }),
  spotEx({
    slug: 'spot-utf8-body',
    title: 'Corrupted images, fine text',
    prompt: 'Text fields arrive correctly, but every uploaded PNG is corrupted and slightly larger than the original. Click the line that causes it.',
    code: R`
      function parseUpload(body, boundary) {
        const text = body.toString('utf8');
        const pieces = text.split('\r\n--' + boundary);
        return pieces.slice(0, -1).map((piece) => {
          const sep = piece.indexOf('\r\n\r\n');
          return { head: piece.slice(0, sep), data: Buffer.from(piece.slice(sep + 4), 'utf8') };
        });
      }
    `,
    bugLines: [2],
    hints: ['What happens to the byte 0x89 when decoded as UTF-8?'],
    explanation: 'Line 2 decodes the entire body as UTF-8. Bytes that are not valid UTF-8, such as the `0x89` that starts every PNG, become the 3-byte replacement character `EF BF BD`, so files grow and break. Line 6 cannot undo the damage. Split the Buffer with `indexOf(Buffer)` and decode only the headers.',
    skills: ['debugging', 'streams'],
  }),
  codeEx({
    slug: 'build-multipart',
    title: 'Build a multipart body',
    prompt: 'Export `buildMultipart(parts, boundary)` returning a Buffer in `multipart/form-data` format. Each part is either `{ name, value }` (a text field) or `{ name, filename, contentType, data }` (a file, `data` is a Buffer). For each part write `--boundary\\r\\n`, the `Content-Disposition: form-data; name="..."` header (plus `; filename="..."` for files), a `Content-Type: ...` header for files, a blank line, the content, and `\\r\\n`. Finish with `--boundary--\\r\\n`. Escape `"` in names and filenames as `\\"`.',
    starter: S('buildMultipart(parts, boundary)'),
    solution: R`
      export function buildMultipart(parts, boundary) {
        const q = (s) => '"' + String(s).replaceAll('"', '\\"') + '"';
        const out = [];
        for (const p of parts) {
          let head = '--' + boundary + '\r\nContent-Disposition: form-data; name=' + q(p.name);
          if (p.filename !== undefined) head += '; filename=' + q(p.filename) + '\r\nContent-Type: ' + p.contentType;
          out.push(Buffer.from(head + '\r\n\r\n', 'utf8'));
          out.push(p.filename !== undefined ? p.data : Buffer.from(String(p.value), 'utf8'));
          out.push(Buffer.from('\r\n'));
        }
        out.push(Buffer.from('--' + boundary + '--\r\n'));
        return Buffer.concat(out);
      }
    `,
    tests: [
      t('exact bytes for a field and a file', R`${has('buildMultipart')}
        const data = Buffer.from([0x00, 0xff, 0x0a]);
        const got = mod.buildMultipart([{ name: 'title', value: 'Hi' }, { name: 'f', filename: 'a.bin', contentType: 'application/octet-stream', data }], 'XX');
        const expected = Buffer.concat([
          Buffer.from('--XX\r\nContent-Disposition: form-data; name="title"\r\n\r\nHi\r\n'),
          Buffer.from('--XX\r\nContent-Disposition: form-data; name="f"; filename="a.bin"\r\nContent-Type: application/octet-stream\r\n\r\n'),
          data,
          Buffer.from('\r\n--XX--\r\n'),
        ]);
        assert.ok(Buffer.isBuffer(got));
        assert.equal(got.toString('latin1'), expected.toString('latin1'));`),
      t('escapes quotes, empty form', R`${has('buildMultipart')}
        const got = mod.buildMultipart([{ name: 'q', value: 'x' }, { name: 'f', filename: 'say "hi".txt', contentType: 'text/plain', data: Buffer.from('') }], 'b');
        assert.ok(got.toString().includes('filename="say \\"hi\\".txt"'));
        assert.equal(mod.buildMultipart([], 'b').toString(), '--b--\r\n');`),
      t('text values are stringified and UTF-8 encoded', R`${has('buildMultipart')}
        const got = mod.buildMultipart([{ name: 'n', value: 42 }, { name: 'city', value: 'Zürich' }], 'zz');
        const expected = Buffer.from('--zz\r\nContent-Disposition: form-data; name="n"\r\n\r\n42\r\n--zz\r\nContent-Disposition: form-data; name="city"\r\n\r\nZürich\r\n--zz--\r\n', 'utf8');
        assert.ok(got.equals(expected), got.toString('latin1'));`),
    ],
    hints: ['Build header text as a string, but keep file content as a Buffer, and `Buffer.concat` at the end.', 'Every part ends with `\\r\\n` before the next delimiter.'],
    explanation: 'Writing the format is the best way to understand parsing it, and it gives you test fixtures for your parser. The `\\r\\n` after each content block is the first half of the next delimiter, which is why the parser must strip it.',
    skills: ['streams'],
  }),
  matchEx({
    slug: 'match-multipart-pieces',
    title: 'Pieces of a multipart body',
    prompt: 'Match each piece of a multipart request with its role.',
    pairs: [
      ['`boundary=XyZ` in Content-Type', 'announces the separator string'],
      ['`--XyZ`', 'starts a part'],
      ['`--XyZ--`', 'ends the whole body'],
      ['`name="photo"`', 'the form field the part belongs to'],
      ['`filename="beach.png"`', 'marks the part as an uploaded file'],
      ['the first empty line in a part', 'separates part headers from content'],
    ],
    hints: ['Delimiters, headers, and content each have a marker.'],
    explanation: 'A multipart body is just these markers around raw content. Once you can name each one, the parser is a sequence of byte searches.',
  }),
  codeEx({
    slug: 'parse-form-challenge',
    title: 'Challenge: a guarded form parser',
    difficulty: 3,
    prompt: 'Export `parseForm(body, contentType, { maxParts, maxFileBytes })` returning `{ fields, files }`:\n\n' +
      '- Read the boundary from `contentType`; if there is none, throw `Error("missing boundary")`.\n' +
      '- Split and parse parts (throw `"malformed body"` / `"malformed part"` as before). More than `maxParts` parts throws `Error("too many parts")`.\n' +
      '- Text fields (no filename) go into `fields` as UTF-8 strings. If the same field name appears more than once, its value becomes an array of all values in order.\n' +
      '- File parts become `{ field, filename, contentType, size }` entries in `files`, with `contentType` defaulting to `"application/octet-stream"`. A file larger than `maxFileBytes` throws `Error("file too large: <filename>")`.\n\n' +
      'Include every helper you need in the file.',
    starter: S('parseForm(body, contentType, { maxParts, maxFileBytes })'),
    solution: [BOUNDARY_FN, SPLIT_FN, DISPOSITION_FN, PARSE_FN, R`
      export function parseForm(body, contentType, { maxParts, maxFileBytes }) {
        const boundary = getBoundary(contentType);
        if (!boundary) throw new Error('missing boundary');
        const raw = splitParts(body, boundary);
        if (raw.length > maxParts) throw new Error('too many parts');
        const fields = {};
        const files = [];
        for (const part of raw.map(parsePart)) {
          if (part.filename !== null) {
            if (part.data.length > maxFileBytes) throw new Error('file too large: ' + part.filename);
            files.push({ field: part.name, filename: part.filename, contentType: part.contentType ?? 'application/octet-stream', size: part.data.length });
          } else {
            const value = part.data.toString('utf8');
            if (!(part.name in fields)) fields[part.name] = value;
            else if (Array.isArray(fields[part.name])) fields[part.name].push(value);
            else fields[part.name] = [fields[part.name], value];
          }
        }
        return { fields, files };
      }
    `].join('\n\n'),
    tests: [
      t('fields, repeated fields, and files', R`${has('parseForm')}${MP}
        const body = mp('fb', [
          { name: 'title', data: 'Trip' },
          { name: 'tag', data: 'sea' },
          { name: 'tag', data: 'sun' },
          { name: 'tag', data: 'sand' },
          { name: 'photo', filename: 'a.png', type: 'image/png', data: Buffer.alloc(10, 1) },
          { name: 'raw', filename: 'b.dat', data: Buffer.alloc(3) },
        ]);
        assert.deepStrictEqual(mod.parseForm(body, 'multipart/form-data; boundary=fb', { maxParts: 10, maxFileBytes: 100 }), {
          fields: { title: 'Trip', tag: ['sea', 'sun', 'sand'] },
          files: [{ field: 'photo', filename: 'a.png', contentType: 'image/png', size: 10 }, { field: 'raw', filename: 'b.dat', contentType: 'application/octet-stream', size: 3 }],
        });`),
      t('limits', R`${has('parseForm')}${MP}
        const body = mp('fb', [{ name: 'a', data: '1' }, { name: 'big', filename: 'big.bin', data: Buffer.alloc(11) }]);
        assert.throws(() => mod.parseForm(body, 'multipart/form-data; boundary=fb', { maxParts: 1, maxFileBytes: 100 }), /too many parts/);
        assert.throws(() => mod.parseForm(body, 'multipart/form-data; boundary=fb', { maxParts: 5, maxFileBytes: 10 }), /file too large: big.bin/);
        assert.deepStrictEqual(mod.parseForm(body, 'multipart/form-data; boundary=fb', { maxParts: 2, maxFileBytes: 11 }).files[0].size, 11);`),
      t('bad requests', R`${has('parseForm')}
        assert.throws(() => mod.parseForm(Buffer.from('{}'), 'application/json', { maxParts: 5, maxFileBytes: 5 }), /missing boundary/);
        assert.throws(() => mod.parseForm(Buffer.from('--q\r\nhello'), 'multipart/form-data; boundary=q', { maxParts: 5, maxFileBytes: 5 }), /malformed/);`),
    ],
    hints: ['Compose the helpers from this lesson: boundary, split, parse each part.', 'Check `maxParts` before parsing parts, so a body with 10,000 tiny parts is rejected early.', 'For repeated names: first value is a string, second turns it into an array, later ones push.'],
    explanation: 'A real upload endpoint needs limits on everything an attacker controls: number of parts, file size, and the presence of a boundary. Busboy and Multer expose the same limits (`parts`, `fileSize`). Turning repeated fields into arrays matches how most frameworks treat checkbox groups.',
    skills: ['crud-validation', 'streams'],
  }),
  codeEx({
    slug: 'extract-file',
    title: 'Extract one uploaded file safely',
    reviewOf: ref(M, 'multipart', 'parse-form-challenge'),
    prompt: 'Export `extractFile(body, contentType, fieldName)` returning `{ filename, contentType, data }` for the **first** file part (a part with a filename) whose field name is `fieldName`, or `null` if there is none. `filename` must be only the base name: strip everything up to the last `/` or `\\` (browsers and attackers send `C:\\fakepath\\x.png` or `../../x.png`), and use `"upload"` if nothing is left. `contentType` defaults to `"application/octet-stream"`. Throw `Error("missing boundary")` when there is no boundary. Include your helpers.',
    starter: S('extractFile(body, contentType, fieldName)'),
    solution: [BOUNDARY_FN, SPLIT_FN, DISPOSITION_FN, PARSE_FN, R`
      export function extractFile(body, contentType, fieldName) {
        const boundary = getBoundary(contentType);
        if (!boundary) throw new Error('missing boundary');
        for (const part of splitParts(body, boundary).map(parsePart)) {
          if (part.name !== fieldName || part.filename === null) continue;
          const base = part.filename.split(/[\\/]/).pop();
          return { filename: base || 'upload', contentType: part.contentType ?? 'application/octet-stream', data: part.data };
        }
        return null;
      }
    `].join('\n\n'),
    tests: [
      t('finds the first matching file, strips paths', R`${has('extractFile')}${MP}
        const body = mp('e', [
          { name: 'avatar', data: 'not a file' },
          { name: 'avatar', filename: 'C:\\fakepath\\me.png', type: 'image/png', data: Buffer.from([1, 2, 3]) },
          { name: 'avatar', filename: 'second.png', type: 'image/png', data: Buffer.from([9]) },
        ]);
        const got = mod.extractFile(body, 'multipart/form-data; boundary=e', 'avatar');
        assert.equal(got.filename, 'me.png');
        assert.equal(got.contentType, 'image/png');
        assert.ok(got.data.equals(Buffer.from([1, 2, 3])));`),
      t('path traversal, empty names, defaults, missing', R`${has('extractFile')}${MP}
        const body = mp('e', [{ name: 'doc', filename: '../../etc/passwd', data: 'x' }, { name: 'blank', filename: 'dir/', data: 'y' }]);
        const ct = 'multipart/form-data; boundary=e';
        assert.deepStrictEqual({ ...mod.extractFile(body, ct, 'doc'), data: null }, { filename: 'passwd', contentType: 'application/octet-stream', data: null });
        assert.equal(mod.extractFile(body, ct, 'blank').filename, 'upload');
        assert.equal(mod.extractFile(body, ct, 'nope'), null);
        assert.throws(() => mod.extractFile(body, 'text/plain', 'doc'), /missing boundary/);`),
      t('quoted boundary, backslash paths, field name must match', R`${has('extractFile')}${MP}
        const body = mp('q1', [
          { name: 'other', filename: 'x.png', type: 'image/png', data: 'z' },
          { name: 'up', filename: '..\\..\\win.ini', type: 'text/plain', data: 'w' },
        ]);
        const got = mod.extractFile(body, 'multipart/form-data; boundary="q1"', 'up');
        assert.equal(got.filename, 'win.ini');
        assert.equal(got.contentType, 'text/plain');
        assert.equal(got.data.toString(), 'w');`),
    ],
    hints: ['Reuse the parser, then filter by name and by `filename !== null`.', '`name.split(/[\\\\/]/).pop()` keeps the part after the last slash of either kind.'],
    explanation: 'The client controls `filename` completely, so it is display data, never a path. Taking only the base name blocks `../` traversal, and a fallback covers names that end in a slash. In production you would also generate your own storage key, which the next module does with content hashes.',
    skills: ['crud-validation', 'injection-defense'],
  }),
]);

// ---------- Lesson 2: validating uploads ----------

const DETECT_FN = R`
  const SIGNATURES = [
    ['png', 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
    ['jpeg', 0, [0xff, 0xd8, 0xff]],
    ['gif', 0, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]],
    ['gif', 0, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]],
    ['pdf', 0, [0x25, 0x50, 0x44, 0x46, 0x2d]],
    ['zip', 0, [0x50, 0x4b, 0x03, 0x04]],
  ];

  function detectType(buf) {
    for (const [type, offset, bytes] of SIGNATURES) {
      if (buf.length >= offset + bytes.length && bytes.every((b, i) => buf[offset + i] === b)) return type;
    }
    if (buf.length >= 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
    return null;
  }
`;

const SIG_MD = `| type | first bytes (hex) | as text |
|---|---|---|
| png | \`89 50 4E 47 0D 0A 1A 0A\` | \`\\x89PNG\\r\\n\\x1a\\n\` |
| jpeg | \`FF D8 FF\` | |
| gif | \`47 49 46 38 37 61\` or \`47 49 46 38 39 61\` | \`GIF87a\` / \`GIF89a\` |
| pdf | \`25 50 44 46 2D\` | \`%PDF-\` |
| zip | \`50 4B 03 04\` | \`PK\\x03\\x04\` |
| webp | \`52 49 46 46 ?? ?? ?? ?? 57 45 42 50\` | \`RIFF\` + 4 size bytes + \`WEBP\` |`;

const FIXTURES = `
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const JPEG = Buffer.from('ffd8ffe000104a464946', 'hex');
const GIF = Buffer.from('474946383961010001', 'hex');
const PDF = Buffer.from('%PDF-1.7\\n%', 'latin1');
const ZIP = Buffer.from('504b0304140000000800', 'hex');
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x24, 0, 0, 0]), Buffer.from('WEBPVP8 ')]);
const TEXT = Buffer.from('<?php echo 1; ?>');
`;

const uploadValidation = lesson('upload-validation', 'Validating Uploads', `
## Never trust what the client says

An upload arrives with three claims you do not control: the **filename** (\`cat.png\`), the **declared type** (\`Content-Type: image/png\`), and often a **Content-Length**. All three can be anything. A PHP script named \`cat.png\` and labeled \`image/png\` is still a PHP script. Validation therefore checks the **bytes**.

### Magic bytes

Most binary formats start with a fixed signature, the "magic bytes". Reading the first dozen bytes identifies the real type:

${SIG_MD}

### Worked example: sniffing a type

\`\`\`js
function isPng(buf) {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  return buf.length >= sig.length && sig.every((b, i) => buf[i] === b);
}
\`\`\`

\`buf[i]\` reads one byte as a number from 0 to 255, so you compare numbers, never decoded text. The length check comes first: an empty or 3-byte upload must not pass just because there was nothing to compare. A PNG's signature even includes \`\\r\\n\` and \`\\n\` on purpose, so a file mangled by line-ending conversion fails the check.

### The validation checklist

1. **Size**, counted while the bytes stream in. Stop reading as soon as the limit is passed; Content-Length can lie.
2. **Type**, sniffed from the bytes and checked against an **allowlist** (\`png\`, \`jpeg\`), never a denylist.
3. **Consistency**: the extension and declared type should agree with the sniffed type. A mismatch is a reason to reject or to rename.
4. **Name**: sanitize it for display, and store the file under a name you generate.

### Common mistakes

- Checking only the extension or the \`Content-Type\` header.
- Comparing bytes by decoding them as UTF-8 text; \`0xFF\` becomes a replacement character.
- Buffering the whole upload and only then checking its size.
- Treating magic bytes as proof of safety. They identify a format; a valid PNG can still be huge or malformed, so keep limits and decode carefully.
`, [
  quiz({
    slug: 'quiz-trust',
    prompt: 'An upload has `filename="photo.png"` and `Content-Type: image/png`. What should decide whether it is accepted as a PNG?',
    options: ['Its first bytes match the PNG signature', 'The `.png` extension', 'The `Content-Type` header', 'Both the extension and the header agreeing'],
    answer: 0,
    hints: ['Which of these does the client not control?'],
    explanation: 'The filename and the header are both written by the client and can say anything. The content itself is the only evidence. The extension and header are still useful for consistency checks, but they do not prove anything.',
  }),
  outputEx({
    slug: 'output-magic-bytes',
    title: 'Reading magic bytes',
    code: R`
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      console.log(png.toString('latin1', 1, 4));
      console.log(png[0], png[0].toString(16));
      console.log(png.subarray(0, 4).toString('hex'));
      console.log(Buffer.from(png.toString('utf8')).length);
    `,
    hints: ['`latin1` maps each byte to one character.', 'UTF-8 decoding replaces invalid bytes with a 3-byte character.'],
    explanation: 'Bytes 1 to 3 spell `PNG` in ASCII. Byte 0 is 137 (`0x89`). The last line shows why text decoding is dangerous: `0x89` is not valid UTF-8 on its own, so it becomes the replacement character (3 bytes), and the round trip grows from 8 to 10 bytes.',
  }),
  flashcard({
    slug: 'card-magic-bytes',
    front: 'What are "magic bytes"?',
    back: 'A fixed byte sequence at the start of a file that identifies its format, such as `89 50 4E 47` for PNG or `25 50 44 46` (`%PDF`) for PDF.',
    explanation: 'Sniffing magic bytes is how servers detect the real type of an upload without trusting the client.',
  }),
  codeEx({
    slug: 'detect-type',
    title: 'Sniff the file type',
    prompt: 'Export `detectType(buf)` returning `"png"`, `"jpeg"`, `"gif"`, `"pdf"`, `"zip"`, `"webp"`, or `null`, using these signatures:\n\n' + SIG_MD + '\n\nA Buffer that is too short for a signature does not match it.',
    starter: S('detectType(buf)'),
    solution: DETECT_FN.replace('function detectType', 'export function detectType'),
    tests: [
      t('known types', R`${has('detectType')}${FIXTURES}
        assert.equal(mod.detectType(PNG), 'png');
        assert.equal(mod.detectType(JPEG), 'jpeg');
        assert.equal(mod.detectType(GIF), 'gif');
        assert.equal(mod.detectType(Buffer.from('GIF87a....')), 'gif');
        assert.equal(mod.detectType(PDF), 'pdf');
        assert.equal(mod.detectType(ZIP), 'zip');
        assert.equal(mod.detectType(WEBP), 'webp');`),
      t('unknown, short, and near misses', R`${has('detectType')}${FIXTURES}
        assert.equal(mod.detectType(TEXT), null);
        assert.equal(mod.detectType(Buffer.alloc(0)), null);
        assert.equal(mod.detectType(PNG.subarray(0, 4)), null, 'a truncated PNG signature is not a PNG');
        assert.equal(mod.detectType(Buffer.from('GIF88a')), null);
        assert.equal(mod.detectType(Buffer.from('RIFF\x00\x00\x00\x00WAVE')), null, 'RIFF alone is not WebP');
        assert.equal(mod.detectType(Buffer.from([0xff, 0xd8])), null);`),
      t('signatures must sit at offset 0 and match in full', R`${has('detectType')}${FIXTURES}
        assert.equal(mod.detectType(Buffer.concat([Buffer.from([0]), PNG])), null, 'a PNG signature at offset 1 is not a PNG');
        assert.equal(mod.detectType(Buffer.from('%PDF')), null, 'the dash is part of the PDF signature');
        assert.equal(mod.detectType(Buffer.from('xxxxxxxxWEBP')), null, 'WebP also needs RIFF');
        assert.equal(mod.detectType(Buffer.from('PK\x03\x04')), 'zip');
        assert.equal(mod.detectType(Buffer.from([0xff, 0xd8, 0xff])), 'jpeg');`),
    ],
    hints: ['Store signatures as arrays of numbers and compare with `buf[i] === byte`.', 'WebP needs two checks: `RIFF` at offset 0 and `WEBP` at offset 8.', 'Check the length before comparing.'],
    explanation: 'A table of signatures keeps detection data-driven and easy to extend. Comparing numbers byte by byte avoids decoding, and the length guard prevents a truncated or empty file from slipping through. WebP shows that some formats need a check at an offset, not just a prefix.',
    skills: ['crud-validation'],
  }),
  fnEx({
    slug: 'extension-of',
    title: 'Get the extension of a filename',
    prompt: 'Export `extensionOf(filename)` returning the lowercase text after the last `.` of the base name (the part after the last `/` or `\\`). Return `""` when there is no dot, or when the only dot is the first character (`.env`, `.gitignore`).',
    fn: 'extensionOf',
    cases: [
      { args: ['photo.PNG'], expect: 'png' },
      { args: ['archive.tar.gz'], expect: 'gz' },
      { args: ['README'], expect: '' },
      { args: ['.env'], expect: '' },
      { args: ['folder.v2/notes'], expect: '' },
      { args: ['C:\\Users\\me\\scan.Jpeg'], expect: 'jpeg' },
      { args: ['trailing.'], expect: '' },
    ],
    starter: S('extensionOf(filename)'),
    solution: R`
      export function extensionOf(filename) {
        const base = filename.split(/[\\/]/).pop();
        const dot = base.lastIndexOf('.');
        if (dot <= 0) return '';
        return base.slice(dot + 1).toLowerCase();
      }
    `,
    hints: ['Take the base name first, so a dot in a folder name does not count.', '`lastIndexOf(".")` returning 0 or -1 means no extension.'],
    explanation: 'Looking only at the base name avoids reading `v2/notes` as an extension, and treating a leading dot as part of the name handles dotfiles. The extension is a hint for consistency checks, never proof of type.',
    skills: ['crud-validation'],
  }),
  fnEx({
    slug: 'sanitize-filename',
    title: 'Sanitize a filename for display',
    prompt: 'Export `sanitizeFilename(name)`:\n\n1. keep only the base name (after the last `/` or `\\`);\n2. replace every character that is not a letter, digit, `.`, `-`, or `_` with `_`;\n3. collapse runs of `_` into one;\n4. remove leading dots;\n5. if the result is longer than 50 characters, keep the extension (text after the last dot, if any) and cut the stem so the total is exactly 50;\n6. if nothing is left, return `"file"`.',
    fn: 'sanitizeFilename',
    cases: [
      { args: ['My Holiday Photo (1).png'], expect: 'My_Holiday_Photo_1_.png' },
      { args: ['../../etc/passwd'], expect: 'passwd' },
      { args: ['C:\\fakepath\\..hidden.txt'], expect: 'hidden.txt' },
      { args: ['résumé final!!.pdf'], expect: 'r_sum_final_.pdf' },
      { args: ['...'], expect: 'file' },
      { args: ['a'.repeat(60) + '.jpeg'], expect: 'a'.repeat(45) + '.jpeg' },
      { args: ['b'.repeat(70)], expect: 'b'.repeat(50) },
    ],
    starter: S('sanitizeFilename(name)'),
    solution: R`
      export function sanitizeFilename(name) {
        let s = name.split(/[\\/]/).pop();
        s = s.replace(/[^A-Za-z0-9._-]/g, '_').replace(/_+/g, '_').replace(/^\.+/, '');
        if (s.length > 50) {
          const dot = s.lastIndexOf('.');
          const ext = dot > 0 ? s.slice(dot) : '';
          s = s.slice(0, 50 - ext.length) + ext;
        }
        return s === '' ? 'file' : s;
      }
    `,
    hints: ['Do the steps in the listed order; each one is a single `replace` or `slice`.', 'For step 5, compute the extension including its dot, and keep `50 - ext.length` characters of the rest.'],
    explanation: 'An allowlist of characters is simpler and safer than trying to strip every dangerous one. Removing leading dots prevents hidden files and `..`. Even a sanitized name should only be shown to users or used in a `Content-Disposition` header; the stored object gets a generated key.',
    skills: ['crud-validation', 'regex-basics'],
  }),
  stepsEx({
    slug: 'worked-validate-upload',
    title: 'Validating one upload',
    prompt: 'An upload arrives: `filename="invoice.pdf"`, `Content-Type: application/pdf`, 2.4 MB. The policy allows `pdf` and `png` up to 5 MB.',
    steps: [
      { text: 'Size first: 2.4 MB is under 5 MB. Because the size was counted while streaming, a client claiming 1 KB and sending 3 GB would have been cut off at 5 MB.',
        question: 'What do you check next?', options: ['The first bytes against the signature table', 'The filename extension', 'The Content-Type header the browser sent with it'], answer: 0 },
      { text: 'The first bytes are `50 4B 03 04`, the ZIP signature, not `%PDF-`. So the sniffed type is `zip`.',
        question: 'Is `zip` in the allowlist?', options: ['No, so the upload is rejected', 'Yes, because the extension says pdf', 'It depends on the Content-Type'], answer: 0 },
      { text: 'The allowlist is `pdf` and `png`; `zip` is not on it. Reject with a clear message such as "unsupported file type". (Office documents are ZIP files too, so a renamed `.docx` would land here.)',
        question: 'If the bytes had been `%PDF-` but the filename `invoice.png`, what then?', options: ['Type is allowed, but the extension mismatch should be reported', 'Accept silently', 'Reject the whole upload, because the Content-Type header said pdf'], answer: 0 },
      { text: 'The real type wins. `pdf` is allowed, but the `.png` extension disagrees with it. A strict policy rejects; a lenient one accepts and stores it with the correct `.pdf` extension. Either way the decision is based on the bytes, and the filename is only used to report the inconsistency.' },
    ],
    hints: ['Size, then sniffed type, then consistency.'],
    explanation: 'The order matters: size limits protect memory, the sniffed type protects the system, and consistency checks catch confused or malicious clients. None of the steps trusts a client claim.',
    skills: ['crud-validation'],
  }),
  codeEx({
    slug: 'validate-upload',
    title: 'Validate an upload against a policy',
    prompt: 'Export `validateUpload(file, policy)`. `file` is `{ filename, declaredType, data }` (`data` is a Buffer); `policy` is `{ maxBytes, allowed }` where `allowed` lists types from `detectType` (include your `detectType`). Return `{ ok: true, type }` or `{ ok: false, errors }` with these messages, in this order:\n\n' +
      '- `"empty file"` if `data` is empty (then stop: return only this error);\n' +
      '- `"too large"` if `data.length > maxBytes`;\n' +
      '- `"unsupported type"` if the sniffed type is `null` or not allowed;\n' +
      '- `"extension mismatch"` if the type is allowed but the extension disagrees (`jpg` and `jpeg` both mean `jpeg`; others must equal the type);\n' +
      '- `"declared type mismatch"` if the type is allowed but `declaredType` is not `image/png`, `image/jpeg`, `image/gif`, `application/pdf`, `application/zip`, or `image/webp` respectively.',
    starter: S('validateUpload(file, policy)'),
    solution: DETECT_FN + '\n\n' + R`
      const MIME = { png: 'image/png', jpeg: 'image/jpeg', gif: 'image/gif', pdf: 'application/pdf', zip: 'application/zip', webp: 'image/webp' };

      function extensionOf(filename) {
        const base = filename.split(/[\\/]/).pop();
        const dot = base.lastIndexOf('.');
        return dot <= 0 ? '' : base.slice(dot + 1).toLowerCase();
      }

      export function validateUpload(file, policy) {
        if (file.data.length === 0) return { ok: false, errors: ['empty file'] };
        const errors = [];
        if (file.data.length > policy.maxBytes) errors.push('too large');
        const type = detectType(file.data);
        if (type === null || !policy.allowed.includes(type)) {
          errors.push('unsupported type');
        } else {
          const ext = extensionOf(file.filename);
          const normalized = ext === 'jpg' ? 'jpeg' : ext;
          if (normalized !== type) errors.push('extension mismatch');
          if (file.declaredType !== MIME[type]) errors.push('declared type mismatch');
        }
        return errors.length ? { ok: false, errors } : { ok: true, type };
      }
    `,
    tests: [
      t('accepts consistent files', R`${has('validateUpload')}${FIXTURES}
        const policy = { maxBytes: 100, allowed: ['png', 'jpeg'] };
        assert.deepStrictEqual(mod.validateUpload({ filename: 'a.png', declaredType: 'image/png', data: PNG }, policy), { ok: true, type: 'png' });
        assert.deepStrictEqual(mod.validateUpload({ filename: 'b.JPG', declaredType: 'image/jpeg', data: JPEG }, policy), { ok: true, type: 'jpeg' });`),
      t('rejects lies and limits', R`${has('validateUpload')}${FIXTURES}
        const policy = { maxBytes: 12, allowed: ['png', 'jpeg'] };
        assert.deepStrictEqual(mod.validateUpload({ filename: 'shell.png', declaredType: 'image/png', data: TEXT }, policy), { ok: false, errors: ['too large', 'unsupported type'] });
        assert.deepStrictEqual(mod.validateUpload({ filename: 'doc.png', declaredType: 'image/png', data: PDF }, policy), { ok: false, errors: ['unsupported type'] });
        assert.deepStrictEqual(mod.validateUpload({ filename: 'pic.gif', declaredType: 'image/gif', data: JPEG }, policy), { ok: false, errors: ['extension mismatch', 'declared type mismatch'] });
        assert.deepStrictEqual(mod.validateUpload({ filename: 'big.png', declaredType: 'image/png', data: PNG }, policy), { ok: false, errors: ['too large'] });
        assert.deepStrictEqual(mod.validateUpload({ filename: 'e.png', declaredType: 'image/png', data: Buffer.alloc(0) }, policy), { ok: false, errors: ['empty file'] });`),
      t('extension comes from the last dot of the base name, any case', R`${has('validateUpload')}${FIXTURES}
        const policy = { maxBytes: 100, allowed: ['png', 'jpeg'] };
        assert.deepStrictEqual(mod.validateUpload({ filename: 'x.tar.PNG', declaredType: 'image/png', data: PNG }, policy), { ok: true, type: 'png' });
        assert.deepStrictEqual(mod.validateUpload({ filename: 'dir.v2/photo', declaredType: 'image/png', data: PNG }, policy), { ok: false, errors: ['extension mismatch'] });
        assert.deepStrictEqual(mod.validateUpload({ filename: 'a.jpeg', declaredType: 'image/jpg', data: JPEG }, policy), { ok: false, errors: ['declared type mismatch'] });
        assert.deepStrictEqual(mod.validateUpload({ filename: 'g.gif', declaredType: 'image/gif', data: GIF }, policy), { ok: false, errors: ['unsupported type'] });`),
    ],
    hints: ['Sniff once and branch on whether the type is allowed.', 'Map types to MIME strings with an object.', 'Normalize `jpg` to `jpeg` before comparing the extension.'],
    explanation: 'All decisions flow from the sniffed type; the filename and header only feed consistency checks. Returning every applicable error helps an API client fix the request in one round, while the early return for an empty file avoids confusing follow-up errors.',
    skills: ['crud-validation'],
  }),
  spotEx({
    slug: 'spot-utf8-sniff',
    title: 'Every JPEG is rejected',
    prompt: 'This check rejects every real JPEG upload, even though the files start with the bytes `FF D8 FF`. PNG detection elsewhere works. Click the buggy line.',
    code: R`
      function isJpeg(buf) {
        if (buf.length < 3) return false;
        const head = buf.toString('utf8', 0, 3);
        return head === '\xff\xd8\xff';
      }
    `,
    bugLines: [3],
    hints: ['Is `FF D8 FF` valid UTF-8?'],
    explanation: 'Line 3 decodes the bytes as UTF-8. `0xFF` and the lone `0xD8` are not valid UTF-8, so they decode to replacement characters and never equal the expected string. Compare numbers instead: `buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff` (or decode with `latin1`, which maps bytes one to one).',
    skills: ['debugging'],
  }),
  codeEx({
    slug: 'size-limiter',
    title: 'A size-limiting Transform',
    prompt: 'Export `createSizeLimiter(maxBytes)` returning a Transform that passes bytes through unchanged while counting them. As soon as the total exceeds `maxBytes`, fail the stream with an `Error("file too large")` whose `code` property is `"LIMIT_FILE_SIZE"`, without passing on the chunk that crossed the limit. Expose the running count as a `bytes` property on the stream.',
    starter: S('createSizeLimiter(maxBytes)', "import { Transform } from 'node:stream';"),
    solution: R`
      import { Transform } from 'node:stream';

      export function createSizeLimiter(maxBytes) {
        const stream = new Transform({
          transform(chunk, encoding, callback) {
            stream.bytes += chunk.length;
            if (stream.bytes > maxBytes) {
              const err = new Error('file too large');
              err.code = 'LIMIT_FILE_SIZE';
              return callback(err);
            }
            callback(null, chunk);
          },
        });
        stream.bytes = 0;
        return stream;
      }
    `,
    tests: [
      t('passes small uploads through', R`${has('createSizeLimiter')}${PRE}
        const lim = mod.createSizeLimiter(10);
        const w = sink();
        await pipeline(Readable.from([Buffer.from('abcde'), Buffer.from('fghij')]), lim, w);
        assert.equal(Buffer.concat(w.chunks).toString(), 'abcdefghij');
        assert.equal(lim.bytes, 10);`),
      t('fails fast on large uploads', R`${has('createSizeLimiter')}${PRE}
        let produced = 0;
        async function* big() { while (true) { produced++; yield Buffer.alloc(4, 7); } }
        const w = sink();
        const lim = mod.createSizeLimiter(10);
        await assert.rejects(pipeline(Readable.from(big()), lim, w), (err) => err.message === 'file too large' && err.code === 'LIMIT_FILE_SIZE');
        assert.ok(Buffer.concat(w.chunks).length <= 10, 'never pass on more than maxBytes');
        assert.ok(produced < 10, 'stop reading quickly, read ' + produced + ' chunks');`),
      t('exactly maxBytes passes; the crossing chunk is not forwarded', R`${has('createSizeLimiter')}${PRE}
        const lim = mod.createSizeLimiter(6);
        await pipeline(Readable.from([Buffer.from('abc'), Buffer.from('def')]), lim, sink());
        assert.equal(lim.bytes, 6);
        const w = sink();
        await assert.rejects(pipeline(Readable.from([Buffer.from('abc'), Buffer.from('def')]), mod.createSizeLimiter(5), w), /file too large/);
        assert.ok(Buffer.concat(w.chunks).length <= 5, 'the chunk that crossed the limit must not reach the destination');`),
    ],
    hints: ['Add to the count before deciding whether to pass the chunk on.', 'Attach `code` to the error object before passing it to `callback`.'],
    explanation: 'Counting inside the pipeline enforces the limit on the bytes actually received, whatever Content-Length claimed. Failing the stream makes `pipeline` destroy the source, so the server stops reading instead of buffering gigabytes. Multer uses the same `LIMIT_FILE_SIZE` code, which a route can map to 413 Payload Too Large.',
    skills: ['streams', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-trust-length',
    title: 'Out of memory on a "small" upload',
    prompt: 'A client sends `Content-Length: 100` and then streams 3 GB. The server runs out of memory. Click the line that must change to enforce the 5 MB limit.',
    code: R`
      async function readAvatar(req) {
        const declared = Number(req.headers['content-length']);
        if (declared > 5_000_000) throw new HttpError(413, 'too large');
        const body = await collectBuffer(req);
        return parseMultipart(body, getBoundary(req.headers['content-type']));
      }
    `,
    bugLines: [4],
    hints: ['The header check is fine as an early reject, but what actually stops reading?'],
    explanation: 'Line 4 collects the entire body with no limit, so the only protection is the client-supplied header on line 3, which can lie. Keep the early header check if you like, but line 4 must count bytes while reading and stop at 5 MB, for example with `collectLimited(req, 5_000_000)` or a size-limiting Transform.',
    skills: ['debugging', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-upload-checks',
    title: 'Order the upload checks',
    prompt: 'Arrange the lines into `checkUpload(data, allowed, maxBytes)`, which returns an error message or `null`.',
    lines: [
      'function checkUpload(data, allowed, maxBytes) {',
      "  if (data.length === 0) return 'empty file';",
      "  if (data.length > maxBytes) return 'too large';",
      '  const type = detectType(data);',
      "  if (!allowed.includes(type)) return 'unsupported type';",
      '  return null;',
      '}',
    ],
    distractors: ["  const type = extensionOf(data.filename);"],
    hints: ['Cheap checks first, and the type comes from the bytes.'],
    explanation: 'Emptiness and size are cheap and protect everything after them. The type is sniffed from the content and checked against an allowlist. The distractor takes the type from the filename, which the client controls.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-signatures',
    title: 'Signature bytes',
    prompt: 'Complete the signature table with the right first bytes (hex numbers like `0x89`).',
    template: "const SIGS = {\n  png: [___, 0x50, 0x4e, 0x47],\n  jpeg: [0xff, ___, 0xff],\n  pdf: [0x25, 0x50, 0x44, ___],  // '%PDF'\n};",
    blanks: [['0x89', '0X89'], ['0xd8', '0xD8', '0XD8'], ['0x46', '0X46']],
    hints: ['`F` in ASCII is 0x46.'],
    explanation: 'PNG starts with `0x89` followed by `PNG`, JPEG with `FF D8 FF`, and PDF with the ASCII text `%PDF` (`25 50 44 46`). Knowing a few signatures by heart helps when reading hex dumps.',
  }),
  matchEx({
    slug: 'match-signatures',
    title: 'Which format starts like this?',
    prompt: 'Match each starting byte sequence with its file format.',
    pairs: [
      ['`89 50 4E 47 0D 0A 1A 0A`', 'PNG image'],
      ['`FF D8 FF`', 'JPEG image'],
      ['`47 49 46 38 39 61`', 'GIF image'],
      ['`25 50 44 46 2D`', 'PDF document'],
      ['`50 4B 03 04`', 'ZIP archive (also .docx and .xlsx)'],
    ],
    hints: ['Several of these spell ASCII text: PNG, GIF89a, %PDF-, PK.'],
    explanation: 'Many signatures are readable as ASCII, which makes hex dumps easier to scan. Note that Office documents are ZIP files, so a ZIP signature alone does not tell you which kind of document you have.',
  }),
  codeEx({
    slug: 'type-guard-challenge',
    title: 'Challenge: sniff the type while streaming',
    difficulty: 3,
    prompt: 'Export `createTypeGuard(allowed)` returning a Transform for upload pipelines. It must hold back incoming bytes until it has at least **12 bytes** (or the input ends), then run `detectType` on them (include it):\n\n' +
      '- If the type is not in `allowed` (or is `null`), fail the stream with `Error("unsupported file type")` and pass on **no** bytes at all.\n' +
      '- Otherwise set a `detectedType` property on the stream, pass on the held bytes, and from then on pass every chunk straight through.\n' +
      '- The output bytes must equal the input bytes exactly, for any chunking.',
    starter: S('createTypeGuard(allowed)', "import { Transform } from 'node:stream';"),
    solution: R`
      import { Transform } from 'node:stream';

      ${DETECT_FN}

      export function createTypeGuard(allowed) {
        let held = [];
        let heldBytes = 0;
        let decided = false;
        const stream = new Transform({
          transform(chunk, encoding, callback) {
            if (decided) return callback(null, chunk);
            held.push(chunk);
            heldBytes += chunk.length;
            if (heldBytes < 12) return callback();
            decide(callback);
          },
          flush(callback) {
            if (!decided) return decide(callback);
            callback();
          },
        });
        function decide(callback) {
          const head = Buffer.concat(held);
          const type = detectType(head);
          if (type === null || !allowed.includes(type)) return callback(new Error('unsupported file type'));
          decided = true;
          stream.detectedType = type;
          held = [];
          callback(null, head);
        }
        stream.detectedType = null;
        return stream;
      }
    `,
    tests: [
      t('passes allowed files through byte for byte', R`${has('createTypeGuard')}${PRE}${FIXTURES}
        const file = Buffer.concat([PNG, Buffer.alloc(40, 3)]);
        for (const size of [1, 3, 5, 12, 100]) {
          const parts = [];
          for (let i = 0; i < file.length; i += size) parts.push(file.subarray(i, i + size));
          const guard = mod.createTypeGuard(['png', 'jpeg']);
          const w = sink();
          await pipeline(Readable.from(parts), guard, w);
          assert.ok(Buffer.concat(w.chunks).equals(file), 'bytes changed at chunk size ' + size);
          assert.equal(guard.detectedType, 'png');
        }`),
      t('rejects disallowed types without leaking bytes', R`${has('createTypeGuard')}${PRE}${FIXTURES}
        const w = sink();
        const parts = [PDF.subarray(0, 3), PDF.subarray(3), Buffer.alloc(30, 1)];
        await assert.rejects(pipeline(Readable.from(parts), mod.createTypeGuard(['png']), w), /unsupported file type/);
        assert.equal(w.chunks.length, 0, 'no bytes may reach the destination');`),
      t('short inputs are decided at the end', R`${has('createTypeGuard')}${PRE}${FIXTURES}
        const g = mod.createTypeGuard(['jpeg']);
        const w = sink();
        await pipeline(Readable.from([JPEG.subarray(0, 4)]), g, w);
        assert.equal(g.detectedType, 'jpeg');
        assert.equal(Buffer.concat(w.chunks).length, 4);
        await assert.rejects(pipeline(Readable.from([Buffer.from('ab')]), mod.createTypeGuard(['jpeg']), sink()), /unsupported/);`),
    ],
    hints: ['Keep an array of held chunks and a byte count until you have 12 bytes.', 'Make the decision in one helper, called from `transform` (enough bytes) or `flush` (input ended early).', 'After deciding, push the held bytes once, then pass chunks through unchanged.'],
    explanation: 'Holding back only the first few bytes lets you reject a disguised file before any of it reaches storage, while large uploads still stream with constant memory. Deciding in `flush` covers files shorter than the sniff window. This is how streaming upload libraries combine type checks with direct-to-storage writes.',
    skills: ['streams', 'crud-validation'],
  }),
  codeEx({
    slug: 'check-upload-stream',
    title: 'Check an upload stream',
    reviewOf: ref(M, 'upload-validation', 'type-guard-challenge'),
    prompt: 'Export `async function inspectUpload(readable, { allowed, maxBytes })` that consumes the stream and resolves to `{ type, size }`. Sniff the type from the first 12 bytes (or all bytes, if fewer) using `detectType` (include it). Reject with `Error("unsupported file type")` as soon as enough bytes have arrived to decide that the type is not allowed, and with `Error("file too large")` as soon as the size passes `maxBytes`. In both cases, destroy the readable and stop reading.',
    starter: SA('inspectUpload(readable, { allowed, maxBytes })'),
    solution: DETECT_FN + '\n\n' + R`
      export async function inspectUpload(readable, { allowed, maxBytes }) {
        const head = [];
        let headBytes = 0;
        let size = 0;
        let type;
        const fail = (msg) => { readable.destroy(); throw new Error(msg); };
        for await (const chunk of readable) {
          size += chunk.length;
          if (size > maxBytes) fail('file too large');
          if (type === undefined) {
            head.push(chunk);
            headBytes += chunk.length;
            if (headBytes >= 12) {
              type = detectType(Buffer.concat(head));
              if (type === null || !allowed.includes(type)) fail('unsupported file type');
            }
          }
        }
        if (type === undefined) {
          type = detectType(Buffer.concat(head));
          if (type === null || !allowed.includes(type)) throw new Error('unsupported file type');
        }
        return { type, size };
      }
    `,
    tests: [
      t('reports type and size', R`${has('inspectUpload')}${PRE}${FIXTURES}
        const file = Buffer.concat([GIF, Buffer.alloc(20)]);
        const parts = [file.subarray(0, 2), file.subarray(2, 7), file.subarray(7)];
        assert.deepStrictEqual(await mod.inspectUpload(Readable.from(parts), { allowed: ['gif'], maxBytes: 100 }), { type: 'gif', size: file.length });
        assert.deepStrictEqual(await mod.inspectUpload(Readable.from([JPEG.subarray(0, 3)]), { allowed: ['jpeg'], maxBytes: 100 }), { type: 'jpeg', size: 3 });`),
      t('stops early on a bad type', R`${has('inspectUpload')}${PRE}${FIXTURES}
        let produced = 0;
        async function* fake() { yield ZIP; yield Buffer.alloc(4); while (true) { produced++; yield Buffer.alloc(100); } }
        const r = Readable.from(fake());
        await assert.rejects(mod.inspectUpload(r, { allowed: ['png'], maxBytes: 1e9 }), /unsupported file type/);
        assert.ok(produced <= 2, 'kept reading after the type was known');
        assert.ok(r.destroyed);`),
      t('stops early when too large', R`${has('inspectUpload')}${PRE}${FIXTURES}
        let produced = 0;
        async function* huge() { yield PNG; while (true) { produced++; yield Buffer.alloc(10); } }
        await assert.rejects(mod.inspectUpload(Readable.from(huge()), { allowed: ['png'], maxBytes: 50 }), /file too large/);
        assert.ok(produced <= 6);`),
    ],
    hints: ['Collect head chunks until you have 12 bytes, decide once, then only count.', 'Short files are decided after the loop ends.'],
    explanation: 'This is the consumer-side version of the type guard: one pass that sniffs early, counts continuously, and quits the moment either rule fails. It suits endpoints that validate before handing the bytes to storage.',
    skills: ['streams', 'crud-validation'],
  }),
]);

export default module_(M, 'Multipart Uploads & Validation', [multipart, uploadValidation]);
