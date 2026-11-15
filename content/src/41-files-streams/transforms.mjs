import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx } from '../_lib.mjs';
import { t, has, ref, S, R, PRE } from './_fs.mjs';

const M = 'transforms';

// Shared CSV state machine, used by several solutions.
const CSV_CORE = R`
  function createCsvState() {
    return { field: '', row: [], inQuotes: false, pendingQuote: false, touched: false };
  }

  function endRow(s, out) {
    if (s.touched || s.row.length > 0 || s.field !== '') out.push([...s.row, s.field]);
    s.field = '';
    s.row = [];
    s.touched = false;
  }

  function feed(s, str, out) {
    for (const c of str) {
      if (s.inQuotes) {
        if (s.pendingQuote) {
          s.pendingQuote = false;
          if (c === '"') { s.field += '"'; continue; }
          s.inQuotes = false;
        } else if (c === '"') {
          s.pendingQuote = true;
          continue;
        } else {
          s.field += c;
          continue;
        }
      }
      if (c === '"' && s.field === '') { s.inQuotes = true; s.touched = true; }
      else if (c === ',') { s.row.push(s.field); s.field = ''; s.touched = true; }
      else if (c === '\r') continue;
      else if (c === '\n') endRow(s, out);
      else { s.field += c; s.touched = true; }
    }
  }

  function finish(s, out) {
    if (s.inQuotes && !s.pendingQuote) throw new Error('unterminated quoted field');
    s.inQuotes = false;
    s.pendingQuote = false;
    endRow(s, out);
  }
`;

// ---------- Lesson 1: Transform streams ----------

const transformBasics = lesson('transform-basics', 'Writing Transform Streams', `
## A stream in the middle

A **Transform** is both writable and readable: chunks go in, possibly different chunks come out. Compression, encryption, parsing, and filtering are all transforms. You implement two methods:

- \`transform(chunk, encoding, callback)\` runs once per incoming chunk. Call \`this.push(out)\` zero or more times, then \`callback()\`. As a shortcut, \`callback(null, out)\` pushes one value.
- \`flush(callback)\` runs once after the last chunk, before the readable side ends. Use it to emit whatever you were still holding.

Each side has its own mode. \`readableObjectMode: true\` lets you push objects (parsed records) while still accepting raw bytes on the writable side.

### Worked example: a line splitter

\`\`\`js
import { Transform } from 'node:stream';
import { StringDecoder } from 'node:string_decoder';

function createLineSplitter() {
  const decoder = new StringDecoder('utf8');
  let partial = '';
  return new Transform({
    readableObjectMode: true,
    transform(chunk, encoding, callback) {
      const lines = (partial + decoder.write(chunk)).split('\\n');
      partial = lines.pop();
      for (const line of lines) this.push(line);
      callback();
    },
    flush(callback) {
      const rest = partial + decoder.end();
      if (rest !== '') this.push(rest);
      callback();
    },
  });
}
\`\`\`

Walk through it. \`decoder.write(chunk)\` turns bytes into text but **holds back** an incomplete multi-byte character until the next chunk completes it. Prepending \`partial\` restores the half line left over from the previous chunk. After \`split\`, the last piece may be incomplete, so it goes back into \`partial\`; every other piece is a full line and is pushed. In \`flush\`, the final piece is pushed if it is not empty. Without \`flush\`, a file that does not end with a newline would silently lose its last line.

### Common mistakes

- Decoding each chunk with \`chunk.toString()\`. A character split across chunks turns into garbage.
- Forgetting \`flush\`, so held-back data is lost at the end.
- Pushing objects without \`readableObjectMode\`, which throws a type error.
- Calling \`callback\` twice for one chunk.
`, [
  quiz({
    slug: 'quiz-flush',
    prompt: 'When does a Transform\'s `flush(callback)` run?',
    options: ['Once, after the last chunk was transformed and before the readable side ends', 'After every chunk', 'Whenever the highWaterMark is reached, so the buffered output can be drained early', 'Only when the stream errors'],
    answer: 0,
    hints: ['It is the last chance to emit buffered data.'],
    explanation: '`flush` runs once when the writable side has ended and every chunk has gone through `transform`. It is where you emit anything you were holding back, such as a final partial line.',
  }),
  outputEx({
    slug: 'output-transform-flush',
    title: 'transform and flush in order',
    code: R`
      import { Readable, Transform } from 'node:stream';

      const shout = new Transform({
        readableObjectMode: true,
        transform(chunk, encoding, callback) {
          callback(null, chunk.toString().toUpperCase());
        },
        flush(callback) {
          this.push('!');
          callback();
        },
      });
      const out = [];
      for await (const c of Readable.from(['hi ', 'there']).pipe(shout)) out.push(c);
      console.log(out.join('|'));
      console.log(out.length);
    `,
    hints: ['One output chunk per input chunk, plus whatever flush pushes.'],
    explanation: 'Each input chunk produces one uppercased output chunk through `callback(null, value)`. After the last one, `flush` pushes `!`. That gives three chunks in total. `readableObjectMode` keeps them as separate strings; a byte-mode output could merge buffered chunks into one read.',
  }),
  stepsEx({
    slug: 'worked-line-splitter',
    title: 'Splitting lines across chunks',
    prompt: 'Trace the line splitter from the lesson on the chunks `"red\\ngr"`, `"een\\nblu"`, `"e"`.',
    steps: [
      { text: 'Chunk 1: `partial` is `""`. `"red\\ngr".split("\\n")` gives `["red", "gr"]`. The last piece goes back into `partial`.',
        question: 'What is pushed, and what is `partial` now?', options: ['Pushes "red"; partial is "gr"', 'Pushes "red" and "gr"; partial is ""', 'Pushes nothing; partial is "red\\ngr"'], answer: 0 },
      { text: '`red` is pushed and `partial = "gr"`. Chunk 2: `"gr" + "een\\nblu"` is `"green\\nblu"`, which splits into `["green", "blu"]`.',
        question: 'After chunk 3 (`"e"`) is processed by transform, what has been pushed in total?', options: ['"red", "green"', '"red", "green", "blue"', '"red", "green", "e"'], answer: 0 },
      { text: 'Chunk 3: `"blu" + "e"` is `"blue"`, and splitting a string with no newline gives `["blue"]`. It is popped back into `partial`, so nothing new is pushed.',
        question: 'What makes "blue" come out?', options: ['flush pushes the non-empty partial', 'The next transform call, when more data arrives', 'Nothing; it is lost'], answer: 0 },
      { text: '`flush` runs after the last chunk and pushes `"blue"`. The output is `red`, `green`, `blue`. If the input had ended with `"\\n"`, `partial` would be `""` and flush would push nothing.' },
    ],
    hints: ['The last piece of every split is held back.'],
    explanation: 'Holding back the last piece of every split is what makes the splitter correct for any chunk boundary, and flush releases the final piece. The same carry-over pattern appears in every streaming parser.',
  }),
  codeEx({
    slug: 'upper-case-transform',
    title: 'Uppercase without breaking characters',
    prompt: 'Export `createUpperCase()` returning a Transform that uppercases UTF-8 text. Multi-byte characters can be split across chunks, so decode with a `StringDecoder` from `node:string_decoder` and emit any remaining text in `flush`.',
    starter: S('createUpperCase()', "import { Transform } from 'node:stream';\nimport { StringDecoder } from 'node:string_decoder';"),
    solution: R`
      import { Transform } from 'node:stream';
      import { StringDecoder } from 'node:string_decoder';

      export function createUpperCase() {
        const decoder = new StringDecoder('utf8');
        return new Transform({
          transform(chunk, encoding, callback) {
            callback(null, decoder.write(chunk).toUpperCase());
          },
          flush(callback) {
            const rest = decoder.end();
            if (rest) this.push(rest.toUpperCase());
            callback();
          },
        });
      }
    `,
    tests: [
      t('uppercases plain text', R`${has('createUpperCase')}${PRE}
        assert.equal(await text(Readable.from([Buffer.from('hello '), Buffer.from('world')]).pipe(mod.createUpperCase())), 'HELLO WORLD');`),
      t('handles a character split across chunks', R`${has('createUpperCase')}${PRE}
        const b = Buffer.from('café olé');
        const parts = [b.subarray(0, 4), b.subarray(4, 9), b.subarray(9)];
        assert.equal(await text(Readable.from(parts).pipe(mod.createUpperCase())), 'CAFÉ OLÉ');`),
      t('a 3-byte character split byte by byte; leftovers are flushed', R`${has('createUpperCase')}${PRE}
        const euro = Buffer.from('€uro');
        const parts = [...euro].map((b) => Buffer.from([b]));
        assert.equal(await text(Readable.from(parts).pipe(mod.createUpperCase())), '€URO');
        assert.equal(await text(Readable.from([Buffer.from('ok'), Buffer.from([0xe2, 0x82])]).pipe(mod.createUpperCase())), 'OK\ufffd', 'an incomplete character at the end comes out of flush');`),
    ],
    hints: ['`decoder.write(chunk)` returns only complete characters.', 'In `flush`, call `decoder.end()` for anything left over.'],
    explanation: 'The decoder keeps the first byte of `é` until the second byte arrives in the next chunk, so the character is decoded once, correctly. Calling `chunk.toString()` per chunk would produce two replacement characters that cannot be uppercased.',
    skills: ['streams'],
  }),
  codeEx({
    slug: 'line-splitter-transform',
    title: 'A line-splitting Transform',
    prompt: 'Export `createLineSplitter()` returning a Transform that accepts bytes and emits one **string per line** in object mode (`readableObjectMode: true`). Lines end with `\\n`; a `\\r` right before the `\\n` is removed too. Empty lines in the middle are emitted as `""`, but a final empty piece after a trailing newline is not. Use a `StringDecoder` so multi-byte characters survive chunk splits.',
    starter: S('createLineSplitter()', "import { Transform } from 'node:stream';\nimport { StringDecoder } from 'node:string_decoder';"),
    solution: R`
      import { Transform } from 'node:stream';
      import { StringDecoder } from 'node:string_decoder';

      export function createLineSplitter() {
        const decoder = new StringDecoder('utf8');
        let partial = '';
        const clean = (line) => (line.endsWith('\r') ? line.slice(0, -1) : line);
        return new Transform({
          readableObjectMode: true,
          transform(chunk, encoding, callback) {
            const pieces = (partial + decoder.write(chunk)).split('\n');
            partial = pieces.pop();
            for (const line of pieces) this.push(clean(line));
            callback();
          },
          flush(callback) {
            const rest = partial + decoder.end();
            if (rest !== '') this.push(clean(rest));
            callback();
          },
        });
      }
    `,
    tests: [
      t('splits across chunk boundaries', R`${has('createLineSplitter')}${PRE}
        const out = await collect(Readable.from([Buffer.from('INFO a\nWA'), Buffer.from('RN b\n\nER'), Buffer.from('R c')]).pipe(mod.createLineSplitter()));
        assert.deepStrictEqual(out, ['INFO a', 'WARN b', '', 'ERR c']);`),
      t('CRLF and trailing newline', R`${has('createLineSplitter')}${PRE}
        const out = await collect(Readable.from([Buffer.from('a\r'), Buffer.from('\nb\r\n')]).pipe(mod.createLineSplitter()));
        assert.deepStrictEqual(out, ['a', 'b']);`),
      t('multi-byte split', R`${has('createLineSplitter')}${PRE}
        const b = Buffer.from('naïve\nok');
        const out = await collect(Readable.from([b.subarray(0, 3), b.subarray(3)]).pipe(mod.createLineSplitter()));
        assert.deepStrictEqual(out, ['naïve', 'ok']);`),
    ],
    hints: ['Keep the last piece of each split in `partial`.', 'A `\\r` may arrive in one chunk and its `\\n` in the next, so strip `\\r` only when a line is complete.'],
    explanation: 'Stripping `\\r` at the moment a line is emitted handles CRLF even when the two bytes land in different chunks. The flush step emits the last line of input that has no trailing newline and skips the empty piece after one that does.',
    skills: ['streams'],
  }),
  parsonsEx({
    slug: 'parsons-batcher',
    title: 'Assemble a batching Transform',
    prompt: 'Arrange the lines into `createBatcher(size)`, an object-mode Transform that groups items into arrays of `size` and emits the leftover group at the end.',
    lines: [
      'function createBatcher(size) {',
      '  let batch = [];',
      '  return new Transform({',
      '    objectMode: true,',
      '    transform(item, encoding, callback) {',
      '      batch.push(item);',
      '      if (batch.length === size) { this.push(batch); batch = []; }',
      '      callback();',
      '    },',
      '    flush(callback) {',
      '      if (batch.length > 0) this.push(batch);',
      '      callback();',
      '    },',
      '  });',
      '}',
    ],
    distractors: ['      if (batch.length === size) { this.push(batch); batch.length = 0; }'],
    hints: ['The batch you push must not be changed afterwards.'],
    explanation: 'Each full batch is pushed and replaced by a new array, and `flush` emits the remainder. The distractor empties the same array it just pushed, so the consumer would receive an array that later becomes empty.',
    skills: ['streams', 'immutability'],
  }),
  codeEx({
    slug: 'batcher-transform',
    title: 'Batch records for bulk inserts',
    prompt: 'Export `createBatcher(size)` returning an object-mode Transform that groups incoming items into arrays of `size` items and emits each full array. Any leftover items are emitted as a final, shorter array. Each emitted array must be a new array.',
    starter: S('createBatcher(size)', "import { Transform } from 'node:stream';"),
    solution: R`
      import { Transform } from 'node:stream';

      export function createBatcher(size) {
        let batch = [];
        return new Transform({
          objectMode: true,
          transform(item, encoding, callback) {
            batch.push(item);
            if (batch.length === size) {
              this.push(batch);
              batch = [];
            }
            callback();
          },
          flush(callback) {
            if (batch.length > 0) this.push(batch);
            callback();
          },
        });
      }
    `,
    tests: [
      t('groups with a remainder', R`${has('createBatcher')}${PRE}
        assert.deepStrictEqual(await collect(Readable.from([1, 2, 3, 4, 5]).pipe(mod.createBatcher(2))), [[1, 2], [3, 4], [5]]);`),
      t('exact multiple and empty', R`${has('createBatcher')}${PRE}
        assert.deepStrictEqual(await collect(Readable.from(['a', 'b', 'c']).pipe(mod.createBatcher(3))), [['a', 'b', 'c']]);
        assert.deepStrictEqual(await collect(Readable.from([]).pipe(mod.createBatcher(3))), []);`),
      t('emitted arrays stay intact', R`${has('createBatcher')}${PRE}
        const got = await collect(Readable.from([{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }]).pipe(mod.createBatcher(2)));
        assert.notStrictEqual(got[0], got[1]);
        assert.deepStrictEqual(got.map((b) => b.map((r) => r.id)), [[1, 2], [3, 4]]);`),
    ],
    hints: ['`objectMode: true` sets both sides to object mode.', 'Replace the array after pushing it.'],
    explanation: 'Batching turns 10,000 single-row inserts into 100 bulk inserts. The flush step is what saves the last partial batch, and replacing the array (instead of clearing it) keeps already-emitted batches intact.',
    skills: ['streams', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-lost-last-line',
    title: 'The missing last record',
    prompt: 'An import of `"id=1\\nid=2\\nid=3"` (no trailing newline) produces only two records. Files that end with a newline import fine. Click the buggy line.',
    code: R`
      function createRecordSplitter() {
        let partial = '';
        return new Transform({
          readableObjectMode: true,
          transform(chunk, encoding, callback) {
            const lines = (partial + chunk.toString()).split('\n');
            partial = lines.pop();
            for (const line of lines) this.push(line);
            callback();
          },
          flush(callback) {
            callback();
          },
        });
      }
    `,
    bugLines: [12],
    hints: ['Where does the text after the last newline go?'],
    explanation: 'The last line, `id=3`, sits in `partial` when the input ends, and `flush` on line 12 calls back without pushing it. It should do `if (partial !== "") this.push(partial);` first. (Decoding each chunk with `toString()` is a separate risk for multi-byte text, but it is not what drops the record here.)',
    skills: ['debugging', 'streams'],
  }),
  codeEx({
    slug: 'ndjson-parser',
    title: 'Parse newline-delimited JSON',
    prompt: 'Export `createNdjsonParser()` returning a Transform that accepts bytes and emits one parsed value per non-blank line (object mode output). Blank or whitespace-only lines are skipped. If a line is not valid JSON, fail the stream with an `Error` whose message is `"line N: invalid JSON"`, where N counts every line from 1 (blank lines included).',
    starter: S('createNdjsonParser()', "import { Transform } from 'node:stream';\nimport { StringDecoder } from 'node:string_decoder';"),
    solution: R`
      import { Transform } from 'node:stream';
      import { StringDecoder } from 'node:string_decoder';

      export function createNdjsonParser() {
        const decoder = new StringDecoder('utf8');
        let partial = '';
        let lineNo = 0;
        function handle(stream, line) {
          lineNo++;
          if (line.trim() === '') return;
          try {
            stream.push(JSON.parse(line));
          } catch {
            throw new Error('line ' + lineNo + ': invalid JSON');
          }
        }
        return new Transform({
          readableObjectMode: true,
          transform(chunk, encoding, callback) {
            const lines = (partial + decoder.write(chunk)).split('\n');
            partial = lines.pop();
            try {
              for (const line of lines) handle(this, line);
              callback();
            } catch (err) {
              callback(err);
            }
          },
          flush(callback) {
            const rest = partial + decoder.end();
            try {
              if (rest !== '') handle(this, rest);
              callback();
            } catch (err) {
              callback(err);
            }
          },
        });
      }
    `,
    tests: [
      t('parses values across chunks', R`${has('createNdjsonParser')}${PRE}
        const src = Readable.from([Buffer.from('{"id":1}\n{"id"'), Buffer.from(':2}\n\n  \n[3]\n"x"')]);
        assert.deepStrictEqual(await collect(src.pipe(mod.createNdjsonParser())), [{ id: 1 }, { id: 2 }, [3], 'x']);`),
      t('reports the bad line number', R`${has('createNdjsonParser')}${PRE}
        const src = Readable.from([Buffer.from('{"ok":true}\n\n{oops}\n{"never":1}\n')]);
        await assert.rejects(pipeline(src, mod.createNdjsonParser(), sink({ objectMode: true })), /line 3: invalid JSON/);`),
      t('bad last line without newline', R`${has('createNdjsonParser')}${PRE}
        await assert.rejects(collect(Readable.from([Buffer.from('1\n2\n{')]).pipe(mod.createNdjsonParser())), /line 3: invalid JSON/);`),
    ],
    hints: ['Reuse the line-splitter structure and count every line.', 'Wrap `JSON.parse` in try/catch and pass the error to `callback(err)`.'],
    explanation: 'NDJSON is the streaming-friendly JSON format: each line is a full document, so you can parse a 5 GB export with constant memory. Passing an error to `callback(err)` destroys the stream, and the line number turns "import failed" into something a user can fix.',
    skills: ['streams', 'error-handling'],
  }),
  codeEx({
    slug: 'ndjson-writer',
    title: 'Write newline-delimited JSON',
    prompt: 'Export `createNdjsonWriter()` returning a Transform whose **writable** side takes objects (`writableObjectMode: true`) and whose readable side emits bytes: `JSON.stringify(value) + "\\n"` for each value. Writing `undefined` or a function (which `JSON.stringify` cannot represent) must fail the stream with `Error("value is not serializable")`.',
    starter: S('createNdjsonWriter()', "import { Transform } from 'node:stream';"),
    solution: R`
      import { Transform } from 'node:stream';

      export function createNdjsonWriter() {
        return new Transform({
          writableObjectMode: true,
          transform(value, encoding, callback) {
            const json = JSON.stringify(value);
            if (json === undefined) return callback(new Error('value is not serializable'));
            callback(null, json + '\n');
          },
        });
      }
    `,
    tests: [
      t('one JSON document per line', R`${has('createNdjsonWriter')}${PRE}
        const out = await text(Readable.from([{ id: 1, tags: ['a'] }, 'text', 42, false]).pipe(mod.createNdjsonWriter()));
        assert.equal(out, '{"id":1,"tags":["a"]}\n"text"\n42\nfalse\n');`),
      t('output side is bytes', R`${has('createNdjsonWriter')}${PRE}
        const w = mod.createNdjsonWriter();
        assert.equal(w.writableObjectMode, true);
        assert.equal(w.readableObjectMode, false);`),
      t('rejects unserializable values', R`${has('createNdjsonWriter')}${PRE}
        await assert.rejects(pipeline(Readable.from([{ ok: 1 }, () => 1]), mod.createNdjsonWriter(), sink()), /value is not serializable/);`),
    ],
    hints: ['Only the writable side is in object mode.', '`JSON.stringify` returns `undefined` for values it cannot represent.'],
    explanation: 'This is the mirror of the NDJSON parser: objects in, bytes out. Streaming an export this way keeps memory flat for millions of rows, and the trailing newline after every record means a consumer can split lines without special-casing the last one.',
    skills: ['streams'],
  }),
  fillEx({
    slug: 'fill-transform',
    title: 'Transform plumbing',
    prompt: 'Complete the Transform that emits parsed numbers from text chunks.',
    template: "new Transform({\n  ___: true,\n  transform(chunk, encoding, callback) {\n    callback(___, Number(chunk.toString()));\n  },\n  ___(callback) { callback(); },\n});",
    blanks: [['readableObjectMode'], ['null'], ['flush']],
    hints: ['Only the output side holds numbers.', 'The first argument of the callback is the error.'],
    explanation: '`readableObjectMode` lets the output side carry numbers while the input stays bytes. `callback(null, value)` means "no error, push this value", and `flush` runs once at the end.',
  }),
  matchEx({
    slug: 'match-transform-parts',
    title: 'Transform building blocks',
    prompt: 'Match each piece with its job.',
    pairs: [
      ['`transform(chunk, enc, cb)`', 'handles one incoming chunk'],
      ['`flush(cb)`', 'emits held-back data at the end'],
      ['`readableObjectMode`', 'lets the output side carry objects'],
      ['`StringDecoder`', 'keeps split multi-byte characters intact'],
      ['`callback(err)`', 'fails and destroys the stream'],
    ],
    hints: ['Think about which part runs per chunk and which runs once.'],
    explanation: 'Every parser you write in this course uses these five pieces: decode safely, process per chunk, carry state, flush at the end, and report errors through the callback.',
  }),
  codeEx({
    slug: 'search-replace-challenge',
    title: 'Challenge: replace text across chunk boundaries',
    difficulty: 3,
    prompt: 'Export `createReplacer(search, replacement)` returning a Transform over UTF-8 text that replaces **every** occurrence of `search` (a non-empty string) with `replacement`, even when an occurrence is split across chunks. Output must equal `input.replaceAll(search, replacement)` for any chunking. Emit as soon as it is safe: never hold back more than `search.length - 1` characters between chunks.',
    starter: S('createReplacer(search, replacement)', "import { Transform } from 'node:stream';\nimport { StringDecoder } from 'node:string_decoder';"),
    solution: R`
      import { Transform } from 'node:stream';
      import { StringDecoder } from 'node:string_decoder';

      export function createReplacer(search, replacement) {
        const decoder = new StringDecoder('utf8');
        let pending = '';
        const keep = search.length - 1;
        return new Transform({
          transform(chunk, encoding, callback) {
            pending += decoder.write(chunk);
            let out = '';
            let idx;
            while ((idx = pending.indexOf(search)) !== -1) {
              out += pending.slice(0, idx) + replacement;
              pending = pending.slice(idx + search.length);
            }
            if (pending.length > keep) {
              out += pending.slice(0, pending.length - keep);
              pending = pending.slice(pending.length - keep);
            }
            callback(null, out);
          },
          flush(callback) {
            const rest = (pending + decoder.end()).replaceAll(search, replacement);
            callback(null, rest);
          },
        });
      }
    `,
    tests: [
      t('every chunking gives the same output', R`${has('createReplacer')}${PRE}
        const input = 'the cat sat; concatenate cats, CAT, cat';
        const expected = input.replaceAll('cat', 'dog');
        const bytes = Buffer.from(input);
        for (let size = 1; size <= 7; size++) {
          const parts = [];
          for (let i = 0; i < bytes.length; i += size) parts.push(bytes.subarray(i, i + size));
          assert.equal(await text(Readable.from(parts).pipe(mod.createReplacer('cat', 'dog'))), expected, 'chunk size ' + size);
        }`),
      t('multi-byte text and overlapping-looking patterns', R`${has('createReplacer')}${PRE}
        const input = 'ééaaab éaab';
        const b = Buffer.from(input);
        const parts = [b.subarray(0, 1), b.subarray(1, 5), b.subarray(5, 6), b.subarray(6)];
        assert.equal(await text(Readable.from(parts).pipe(mod.createReplacer('aab', 'X'))), input.replaceAll('aab', 'X'));`),
      t('holds back at most search.length - 1 characters', R`${has('createReplacer')}${PRE}
        const r = mod.createReplacer('secret', '******');
        const seen = [];
        r.on('data', (c) => seen.push(c.toString()));
        r.write('hello world, the secr');
        await new Promise((res) => setImmediate(res));
        assert.equal(seen.join(''), 'hello world, the', 'emit everything except the last 5 characters');
        r.end('et is out');
        await once(r, 'end');
        assert.equal(seen.join(''), 'hello world, the ****** is out');`),
    ],
    hints: ['Replace every complete match in the pending text first.', 'After that, any match that is still incomplete can only start within the last `search.length - 1` characters. Emit everything before that.', 'In flush, replace in whatever is left and emit it.'],
    explanation: 'An occurrence split across chunks can only begin within the last `search.length - 1` characters of what you have seen, so everything before that tail is safe to emit. Doing full replacements first, then keeping only that tail, gives correct output for any chunking with bounded memory. Real tools such as streaming redactors and template engines use the same carry-over rule.',
    skills: ['streams'],
  }),
  codeEx({
    slug: 'needle-counter',
    title: 'Count a byte pattern in passing',
    reviewOf: ref(M, 'transform-basics', 'search-replace-challenge'),
    prompt: 'Export `createNeedleCounter(needle)` returning a Transform that passes bytes through **unchanged** and counts non-overlapping occurrences of the Buffer `needle`, including occurrences split across chunks. Expose the running total as a `count` property on the returned stream.',
    starter: S('createNeedleCounter(needle)', "import { Transform } from 'node:stream';"),
    solution: R`
      import { Transform } from 'node:stream';

      export function createNeedleCounter(needle) {
        let tail = Buffer.alloc(0);
        const stream = new Transform({
          transform(chunk, encoding, callback) {
            let data = Buffer.concat([tail, chunk]);
            let idx;
            let from = 0;
            while ((idx = data.indexOf(needle, from)) !== -1) {
              stream.count++;
              from = idx + needle.length;
            }
            const keepFrom = Math.max(from, data.length - (needle.length - 1));
            tail = data.subarray(keepFrom);
            callback(null, chunk);
          },
        });
        stream.count = 0;
        return stream;
      }
    `,
    tests: [
      t('counts across boundaries, data unchanged', R`${has('createNeedleCounter')}${PRE}
        const input = Buffer.from('--XX--X|X--XXXX');
        for (let size = 1; size <= 5; size++) {
          const parts = [];
          for (let i = 0; i < input.length; i += size) parts.push(input.subarray(i, i + size));
          const c = mod.createNeedleCounter(Buffer.from('XX'));
          const out = await collect(Readable.from(parts).pipe(c));
          assert.ok(Buffer.concat(out).equals(input), 'bytes must pass through unchanged');
          assert.equal(c.count, 3, 'chunk size ' + size);
        }`),
      t('multipart-style boundary', R`${has('createNeedleCounter')}${PRE}
        const c = mod.createNeedleCounter(Buffer.from('\r\n--b0undary'));
        await collect(Readable.from([Buffer.from('a\r\n--b0un'), Buffer.from('dary\r\nhi\r'), Buffer.from('\n--b0undary--')]).pipe(c));
        assert.equal(c.count, 2);`),
      t('matches do not overlap and count starts at 0', R`${has('createNeedleCounter')}${PRE}
        const c = mod.createNeedleCounter(Buffer.from('XX'));
        assert.equal(c.count, 0);
        await collect(Readable.from([Buffer.from('X'), Buffer.from('X'), Buffer.from('X')]).pipe(c));
        assert.equal(c.count, 1, 'XXX holds one non-overlapping XX');
        const d = mod.createNeedleCounter(Buffer.from('XX'));
        await collect(Readable.from([Buffer.from('aXXXXb')]).pipe(d));
        assert.equal(d.count, 2);`),
    ],
    hints: ['Keep the tail of the previous data, at most `needle.length - 1` bytes, and search in `tail + chunk`.', 'Do not keep bytes that were already part of a counted match, or you will count them twice.'],
    explanation: 'The same carry-over rule as the replacer, on bytes: a split occurrence can only start in the last `needle.length - 1` bytes. Starting the kept tail after the last match prevents double counting. Multipart parsers use exactly this to find boundaries in a byte stream.',
    skills: ['streams'],
  }),
]);

// ---------- Lesson 2: a streaming CSV parser ----------

const csvParsing = lesson('csv-parsing', 'A Streaming CSV Parser', `
## Why split(",") is not a CSV parser

CSV looks simple until real data arrives. The common rules (RFC 4180):

- Fields are separated by commas and rows by newlines (\`\\n\` or \`\\r\\n\`).
- A field that contains a comma, a quote, or a newline is wrapped in double quotes.
- Inside a quoted field, a literal quote is written as two quotes: \`""\`.

So the row \`"Smith, Jr.","He said ""hi""",42\` has **three** fields: \`Smith, Jr.\`, \`He said "hi"\`, and \`42\`. \`line.split(",")\` gives four broken pieces, and \`text.split("\\n")\` breaks rows that contain quoted newlines.

## A state machine

Read one character at a time and remember a little state: the current field, the current row, whether you are inside quotes, and whether the last character inside quotes was a quote (it might be the first half of \`""\`). Because all of that lives in an object, you can stop at the end of one chunk and continue with the next. That is what makes the parser streamable.

### Worked example: tracing \`a,"b ""c""",d\`

\`\`\`text
a        -> field "a"
,        -> end field: row ["a"]
"        -> at field start: enter quotes
b, space -> field "b "
"        -> inside quotes: maybe the end, remember it
"        -> second quote: it was an escaped quote, field "b \\""
c        -> field 'b "c'
" "      -> escaped quote again, field 'b "c"'
"        -> remember it...
,        -> ...the next char is not a quote, so the quoted field ended; end field
d        -> field "d", then end of input: row ["a", 'b "c"', "d"]
\`\`\`

The tricky part is the quote inside quotes: you cannot decide what it means until you see the **next** character, which may be in the next chunk.

### Common mistakes

- Splitting on commas or newlines before handling quotes.
- Treating \`""\` as an empty field and closing quotes.
- Losing the "maybe closing quote" state at a chunk boundary.
- Emitting an extra empty row for the trailing newline at the end of the file.
- Writing CSV without escaping, so a comma in a name shifts every following column.
`, [
  quiz({
    slug: 'quiz-split-commas',
    prompt: 'How many fields does `"Smith, Jr.",42,"a ""quoted"" word"` contain under CSV rules?',
    options: ['3', '4', '5', '6'],
    answer: 0,
    hints: ['Commas inside quotes do not separate fields.'],
    explanation: 'The first field is the quoted `Smith, Jr.`, the second is `42`, and the third is `a "quoted" word`. A naive `split(",")` would return 4 pieces with stray quotes.',
  }),
  fnEx({
    slug: 'csv-field',
    title: 'Escape one CSV field',
    prompt: 'Export `toCsvField(value)`. Convert the value to a string (`null` and `undefined` become `""`). If the string contains a comma, a double quote, `\\n`, or `\\r`, wrap it in double quotes and double every quote inside. Otherwise return it unchanged.',
    fn: 'toCsvField',
    cases: [
      { args: ['plain'], expect: 'plain' },
      { args: ['Smith, Jr.'], expect: '"Smith, Jr."' },
      { args: ['He said "hi"'], expect: '"He said ""hi"""' },
      { args: ['two\nlines'], expect: '"two\nlines"' },
      { args: [42], expect: '42' },
      { args: [null], expect: '' },
      { args: [''], expect: '' },
    ],
    starter: S('toCsvField(value)'),
    solution: R`
      export function toCsvField(value) {
        const s = value === null || value === undefined ? '' : String(value);
        return /[",\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
      }
    `,
    hints: ['Test with a character class: `/[",\\r\\n]/`.', 'Double the quotes first, then wrap.'],
    explanation: 'Quoting only when needed keeps output readable, and doubling quotes is the one escaping rule CSV has. Without it, a comma in a name would shift every later column.',
  }),
  fnEx({
    slug: 'to-csv',
    title: 'Write rows as CSV',
    prompt: 'Export `toCsv(records, columns)` that returns CSV text: a header row of the column names, then one row per record with the values for those columns in order. Escape every field with the rules from the previous exercise (include your helper). Join rows with `\\n` and end the text with a final `\\n`. Missing properties become empty fields.',
    fn: 'toCsv',
    cases: [
      { args: [[{ sku: 'A1', name: 'Bolt, steel', qty: 10 }, { sku: 'B2', name: '2" nail', qty: 0 }], ['sku', 'name', 'qty']], expect: 'sku,name,qty\nA1,"Bolt, steel",10\nB2,"2"" nail",0\n' },
      { args: [[{ a: 1 }], ['a', 'b']], expect: 'a,b\n1,\n' },
      { args: [[], ['id']], expect: 'id\n' },
    ],
    starter: S('toCsv(records, columns)'),
    solution: R`
      function toCsvField(value) {
        const s = value === null || value === undefined ? '' : String(value);
        return /[",\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
      }

      export function toCsv(records, columns) {
        const lines = [columns.map(toCsvField).join(',')];
        for (const r of records) lines.push(columns.map((c) => toCsvField(r[c])).join(','));
        return lines.join('\n') + '\n';
      }
    `,
    hints: ['Build an array of lines and join once.', 'Escape the header too; column names can contain commas.'],
    explanation: 'Writing CSV is the mirror image of parsing it: every field goes through one escaping function, so the output round-trips through any compliant parser. Note that `0` must stay `0`, not become empty.',
    skills: ['data-transformation'],
  }),
  stepsEx({
    slug: 'worked-csv-state',
    title: 'The quote inside quotes',
    prompt: 'A streaming CSV parser receives the row `"x""y",z` in two chunks: `"x"` and `"y",z`. Follow its state.',
    steps: [
      { text: 'Chunk 1 is the three characters `"`, `x`, `"`. The first quote is at the start of a field, so the parser enters quotes. `x` is added to the field. Then another quote arrives while inside quotes.',
        question: 'What should the parser do with that quote?', options: ['Remember it as a possible closing quote and wait for the next character', 'Close the quoted field immediately and start reading the next field after it', 'Add a quote to the field'], answer: 0 },
      { text: 'It sets `pendingQuote = true`. The chunk ends here. Because the state lives in an object, nothing is lost. Chunk 2 starts with `"`.',
        question: 'What does the next quote mean?', options: ['It was an escaped quote: add one `"` to the field and stay inside quotes', 'The field ended, and a new quoted field starts right after it with no separator', 'It is a syntax error'], answer: 0 },
      { text: 'Two quotes in a row inside a quoted field is an escaped quote, so the field becomes `x"`. Then `y` is added, giving `x"y`. Then `"` arrives inside quotes: pending again.',
        question: 'The next character is a comma. What happens?', options: ['The pending quote closed the field; the comma ends the field `x"y`', 'The comma is added to the field, because the quote is still pending', 'The comma is ignored'], answer: 0 },
      { text: 'A pending quote followed by anything other than a quote means the quoted field ended. The parser leaves quote mode and handles the comma normally: the row so far is `[\'x"y\']`. Then `z` starts the next field, and the end of input finishes the row as `[\'x"y\', "z"]`.' },
    ],
    hints: ['A quote inside quotes needs one character of lookahead.'],
    explanation: 'Keeping `pendingQuote` in the parser state is what lets the decision span a chunk boundary. A parser that peeks at `str[i + 1]` instead fails whenever the boundary falls between the two quotes.',
  }),
  fnEx({
    slug: 'parse-csv-line',
    title: 'Parse one CSV line',
    prompt: 'Export `parseCsvLine(line)` returning the array of fields in a single CSV line (no newlines in it). Handle quoted fields, commas inside quotes, and `""` as an escaped quote. An empty line returns `[""]`.',
    fn: 'parseCsvLine',
    cases: [
      { args: ['a,b,c'], expect: ['a', 'b', 'c'] },
      { args: ['"Smith, Jr.",42'], expect: ['Smith, Jr.', '42'] },
      { args: ['"He said ""hi""",x'], expect: ['He said "hi"', 'x'] },
      { args: ['a,,c,'], expect: ['a', '', 'c', ''] },
      { args: ['""'], expect: [''] },
      { args: [''], expect: [''] },
    ],
    starter: S('parseCsvLine(line)'),
    solution: R`
      export function parseCsvLine(line) {
        const fields = [];
        let field = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
          const c = line[i];
          if (inQuotes) {
            if (c === '"' && line[i + 1] === '"') { field += '"'; i++; }
            else if (c === '"') inQuotes = false;
            else field += c;
          } else if (c === '"' && field === '') inQuotes = true;
          else if (c === ',') { fields.push(field); field = ''; }
          else field += c;
        }
        fields.push(field);
        return fields;
      }
    `,
    hints: ['Track `inQuotes` and the current field.', 'Inside quotes, a quote followed by another quote is a literal quote; a single quote ends the quoted part.'],
    explanation: 'For one complete line, peeking at `line[i + 1]` is fine because the whole line is in memory. The streaming parser later in this lesson replaces that peek with stored state, since the next character may not have arrived yet.',
  }),
  fnEx({
    slug: 'parse-csv',
    title: 'Parse a whole CSV document',
    prompt: 'Export `parseCsv(text)` returning an array of rows (arrays of strings). Rows end at `\\n`; outside quotes, `\\r` is ignored. Quoted fields may contain commas, `""`, and newlines. Lines that are completely empty are skipped (so a trailing newline adds no row). Throw `Error("unterminated quoted field")` if the text ends inside quotes.',
    fn: 'parseCsv',
    cases: [
      { args: ['id,name\r\n1,Ada\r\n2,"Hopper, Grace"\r\n'], expect: [['id', 'name'], ['1', 'Ada'], ['2', 'Hopper, Grace']] },
      { args: ['note\n"line one\nline two"\nlast'], expect: [['note'], ['line one\nline two'], ['last']] },
      { args: ['a\n\n\nb\n'], expect: [['a'], ['b']] },
      { args: ['x,""\n""'], expect: [['x', ''], ['']] },
      { args: [''], expect: [] },
    ],
    starter: S('parseCsv(text)'),
    solution: CSV_CORE + '\n\n' + R`
      export function parseCsv(text) {
        const s = createCsvState();
        const out = [];
        feed(s, text, out);
        finish(s, out);
        return out;
      }
    `,
    hints: ['Process character by character with explicit state, as in the worked example.', 'Track whether the current row has seen any character, so a quoted empty field `""` still counts as a row.', 'At the end, flush the last row if it has content.'],
    explanation: 'A state object with `field`, `row`, `inQuotes`, and `pendingQuote` handles every case, including newlines inside quotes, which line-based parsing cannot. Separating `feed` from `finish` is the step that makes the same code usable from a stream.',
    skills: ['streams'],
  }),
  codeEx({
    slug: 'parse-csv-errors',
    title: 'Unterminated quotes',
    prompt: 'Export `safeParseCsv(text)` returning `{ ok: true, rows }` on success or `{ ok: false, error }` when the text ends inside a quoted field (`error` is `"unterminated quoted field"`). Same parsing rules as `parseCsv` (include the parser in your file).',
    starter: S('safeParseCsv(text)'),
    solution: CSV_CORE + '\n\n' + R`
      export function safeParseCsv(text) {
        const s = createCsvState();
        const rows = [];
        try {
          feed(s, text, rows);
          finish(s, rows);
          return { ok: true, rows };
        } catch (err) {
          return { ok: false, error: err.message };
        }
      }
    `,
    tests: [
      t('good input', R`${has('safeParseCsv')}
        assert.deepStrictEqual(mod.safeParseCsv('a,"b ""c"""\n1,2'), { ok: true, rows: [['a', 'b "c"'], ['1', '2']] });`),
      t('unterminated quote', R`${has('safeParseCsv')}
        assert.deepStrictEqual(mod.safeParseCsv('a,"open field\n1,2'), { ok: false, error: 'unterminated quoted field' });`),
      t('closing quote at the very end is fine', R`${has('safeParseCsv')}
        assert.deepStrictEqual(mod.safeParseCsv('"done"'), { ok: true, rows: [['done']] });`),
    ],
    hints: ['At the end of input, being inside quotes is only an error if the last quote was not a closing one.'],
    explanation: 'An unterminated quote usually means a truncated upload or a stray quote character. Reporting it as a result instead of throwing lets an import screen show a clear message rather than a 500 error.',
    skills: ['error-handling'],
  }),
  spotEx({
    slug: 'spot-escaped-quote',
    title: 'Names with quotes come out wrong',
    prompt: 'For the line `"The ""Best"" Shop",NY` this parser returns `[\'The "Best"" Shop"\', "NY"]` instead of `[\'The "Best" Shop\', "NY"]`. Click the buggy line.',
    code: R`
      function parseCsvLine(line) {
        const fields = [];
        let field = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
          const c = line[i];
          if (inQuotes) {
            if (c === '"') inQuotes = false;
            else field += c;
          } else if (c === '"' && field === '') inQuotes = true;
          else if (c === ',') { fields.push(field); field = ''; }
          else field += c;
        }
        fields.push(field);
        return fields;
      }
    `,
    bugLines: [8],
    hints: ['What should happen when a quote inside quotes is followed by another quote?'],
    explanation: 'Line 8 closes the quoted section on every quote, so the first half of `""` ends the field and everything after is parsed as unquoted text. It must check `line[i + 1] === \'"\'` first, add one quote to the field, and skip the second one.',
    skills: ['debugging'],
  }),
  parsonsEx({
    slug: 'parsons-quote-branch',
    title: 'The inside-quotes branch',
    prompt: 'Arrange the lines into the part of a streaming parser that handles a character `c` while inside quotes. `s.pendingQuote` means the previous character was a quote. Lines after the branch handle a character outside quotes.',
    lines: [
      'if (s.inQuotes) {',
      '  if (s.pendingQuote) {',
      '    s.pendingQuote = false;',
      "    if (c === '\"') { s.field += '\"'; continue; }",
      '    s.inQuotes = false;',
      "  } else if (c === '\"') {",
      '    s.pendingQuote = true;',
      '    continue;',
      '  } else {',
      '    s.field += c;',
      '    continue;',
      '  }',
      '}',
    ],
    distractors: ["    if (c === '\"') { s.inQuotes = false; continue; }"],
    hints: ['First resolve a pending quote, then look at the current character.', 'When a pending quote is followed by a non-quote, the quoted field is over and the character is handled by the outside-quotes code.'],
    explanation: 'A pending quote followed by another quote is an escaped quote. Followed by anything else, it was the closing quote, so the parser leaves quote mode and lets the normal code handle the current character (a comma or newline). The distractor treats `""` as a close.',
    skills: ['streams'],
  }),
  codeEx({
    slug: 'csv-parser-challenge',
    title: 'Challenge: a streaming CSV Transform',
    difficulty: 3,
    prompt: 'Export `createCsvParser()` returning a Transform that accepts bytes and emits one **array of strings per row** (object-mode output). Use the same rules as `parseCsv`: quoted fields with commas, `""`, and newlines; `\\r` ignored outside quotes; empty lines skipped. The output must be identical for **any** chunking, including chunks that split a `""`, a CRLF, or a multi-byte character. If the input ends inside quotes, fail the stream with `Error("unterminated quoted field")`.',
    starter: S('createCsvParser()', "import { Transform } from 'node:stream';\nimport { StringDecoder } from 'node:string_decoder';"),
    solution: R`
      import { Transform } from 'node:stream';
      import { StringDecoder } from 'node:string_decoder';

      ${CSV_CORE}

      export function createCsvParser() {
        const decoder = new StringDecoder('utf8');
        const state = createCsvState();
        return new Transform({
          readableObjectMode: true,
          transform(chunk, encoding, callback) {
            const rows = [];
            feed(state, decoder.write(chunk), rows);
            for (const row of rows) this.push(row);
            callback();
          },
          flush(callback) {
            const rows = [];
            try {
              feed(state, decoder.end(), rows);
              finish(state, rows);
            } catch (err) {
              return callback(err);
            }
            for (const row of rows) this.push(row);
            callback();
          },
        });
      }
    `,
    tests: [
      t('identical output for every chunk size', R`${has('createCsvParser')}${PRE}
        const input = 'sku,name,note\r\nA1,"Bolt, steel","said ""ok"""\r\nB2,Café,"two\nlines"\r\n\r\nC3,,\r\n';
        const expected = [['sku', 'name', 'note'], ['A1', 'Bolt, steel', 'said "ok"'], ['B2', 'Café', 'two\nlines'], ['C3', '', '']];
        const bytes = Buffer.from(input);
        for (let size = 1; size <= 9; size++) {
          const parts = [];
          for (let i = 0; i < bytes.length; i += size) parts.push(bytes.subarray(i, i + size));
          assert.deepStrictEqual(await collect(Readable.from(parts).pipe(mod.createCsvParser())), expected, 'chunk size ' + size);
        }`),
      t('rows are emitted before the input ends', R`${has('createCsvParser')}${PRE}
        const p = mod.createCsvParser();
        const rows = [];
        p.on('data', (r) => rows.push(r));
        p.write(Buffer.from('a,b\nc,'));
        await new Promise((res) => setImmediate(res));
        assert.deepStrictEqual(rows, [['a', 'b']]);
        p.end(Buffer.from('d'));
        await once(p, 'end');
        assert.deepStrictEqual(rows, [['a', 'b'], ['c', 'd']]);`),
      t('unterminated quote fails the stream', R`${has('createCsvParser')}${PRE}
        await assert.rejects(pipeline(Readable.from([Buffer.from('a,"b\n')]), mod.createCsvParser(), sink({ objectMode: true })), /unterminated quoted field/);`),
    ],
    hints: ['Keep one parser state object for the life of the stream and feed each decoded chunk into it.', 'Push complete rows from `transform`; finish the last row in `flush`.', 'Pass errors from `flush` to `callback(err)`.'],
    explanation: 'Because every decision is driven by stored state rather than lookahead, the parser does not care where chunks split. The decoder handles split characters, `pendingQuote` handles split `""`, and ignoring `\\r` handles split CRLF. Memory stays at one row, so a 10 GB CSV import runs in constant space.',
    skills: ['streams'],
  }),
  codeEx({
    slug: 'csv-to-objects',
    title: 'Rows to validated records',
    reviewOf: ref(M, 'csv-parsing', 'csv-parser-challenge'),
    prompt: 'A CSV parser emits rows as arrays. Export `createRecordMapper()` returning an object-mode Transform: the **first** row is the header; every later row becomes an object keyed by the header names. If a row has a different number of fields than the header, fail the stream with `Error("row N: expected X fields, got Y")`, where N is the 1-based row number counting the header as row 1.',
    starter: S('createRecordMapper()', "import { Transform } from 'node:stream';"),
    solution: R`
      import { Transform } from 'node:stream';

      export function createRecordMapper() {
        let header = null;
        let rowNo = 0;
        return new Transform({
          objectMode: true,
          transform(row, encoding, callback) {
            rowNo++;
            if (header === null) {
              header = row;
              return callback();
            }
            if (row.length !== header.length) {
              return callback(new Error('row ' + rowNo + ': expected ' + header.length + ' fields, got ' + row.length));
            }
            const record = {};
            header.forEach((name, i) => { record[name] = row[i]; });
            callback(null, record);
          },
        });
      }
    `,
    tests: [
      t('maps rows to objects', R`${has('createRecordMapper')}${PRE}
        const rows = [['sku', 'qty'], ['A1', '3'], ['B2', '0']];
        assert.deepStrictEqual(await collect(Readable.from(rows).pipe(mod.createRecordMapper())), [{ sku: 'A1', qty: '3' }, { sku: 'B2', qty: '0' }]);`),
      t('header only', R`${has('createRecordMapper')}${PRE}
        assert.deepStrictEqual(await collect(Readable.from([['a']]).pipe(mod.createRecordMapper())), []);`),
      t('wrong field count names the row', R`${has('createRecordMapper')}${PRE}
        const rows = [['sku', 'qty'], ['A1', '3'], ['B2', '0', 'extra']];
        await assert.rejects(pipeline(Readable.from(rows), mod.createRecordMapper(), sink({ objectMode: true })), /row 3: expected 2 fields, got 3/);`),
    ],
    hints: ['Store the first row as the header and push nothing for it.', 'Count rows yourself, starting with the header.'],
    explanation: 'Splitting parsing (bytes to rows) from mapping (rows to records) keeps each stage small and testable, and `pipeline` connects them. A row count in the error message lets someone fix line 4,812 of a spreadsheet instead of guessing.',
    skills: ['streams', 'crud-validation'],
  }),
  fnEx({
    slug: 'coerce-row',
    title: 'Coerce and validate a record',
    prompt: 'CSV gives you strings. Export `coerceProduct(record)` for records `{ sku, qty, price }` (all strings). Return `{ ok: true, value: { sku, qty, priceCents } }` where `sku` is trimmed and non-empty, `qty` is a whole number of at least 0, and `price` is a decimal with at most 2 decimal places, converted to integer cents. Otherwise return `{ ok: false, errors }` listing, in this order, any of: `"sku is required"`, `"qty must be a whole number"`, `"price must look like 12.34"`.',
    fn: 'coerceProduct',
    cases: [
      { args: [{ sku: ' A1 ', qty: '3', price: '4.50' }], expect: { ok: true, value: { sku: 'A1', qty: 3, priceCents: 450 } } },
      { args: [{ sku: 'B2', qty: '0', price: '12' }], expect: { ok: true, value: { sku: 'B2', qty: 0, priceCents: 1200 } } },
      { args: [{ sku: 'C3', qty: '1', price: '0.1' }], expect: { ok: true, value: { sku: 'C3', qty: 1, priceCents: 10 } } },
      { args: [{ sku: '  ', qty: '2.5', price: '1.999' }], expect: { ok: false, errors: ['sku is required', 'qty must be a whole number', 'price must look like 12.34'] } },
      { args: [{ sku: 'D4', qty: '-1', price: 'abc' }], expect: { ok: false, errors: ['qty must be a whole number', 'price must look like 12.34'] } },
      { args: [{ sku: 'E5', qty: '', price: '19.99' }], expect: { ok: false, errors: ['qty must be a whole number'] } },
    ],
    starter: S('coerceProduct(record)'),
    solution: R`
      export function coerceProduct(record) {
        const errors = [];
        const sku = (record.sku ?? '').trim();
        if (sku === '') errors.push('sku is required');
        const qtyText = (record.qty ?? '').trim();
        if (!/^\d+$/.test(qtyText)) errors.push('qty must be a whole number');
        const priceText = (record.price ?? '').trim();
        const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(priceText);
        if (!m) errors.push('price must look like 12.34');
        if (errors.length) return { ok: false, errors };
        const cents = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
        return { ok: true, value: { sku, qty: Number(qtyText), priceCents: cents } };
      }
    `,
    hints: ['Use regular expressions: `/^\\d+$/` for qty and `/^(\\d+)(?:\\.(\\d{1,2}))?$/` for price.', 'Build cents from the two captured parts instead of multiplying a float by 100.'],
    explanation: 'Validating with patterns rejects `"2.5"`, `"-1"`, and `""` that `Number()` would quietly accept or turn into 0. Building cents from the integer and fraction strings avoids floating-point surprises like `0.29 * 100 = 28.999999999999996`. Collecting every error helps a user fix a row in one pass.',
    skills: ['crud-validation', 'regex-basics'],
  }),
  fillEx({
    slug: 'fill-csv-escape',
    title: 'CSV escaping rules',
    mode: 'text',
    prompt: 'Complete the rules for writing a CSV field.',
    template: 'A field that contains a comma, a newline, or a ___ must be wrapped in double quotes. Inside it, each double quote is written ___. A field with none of those characters is written ___.',
    blanks: [['quote', 'double quote', '"'], ['twice', 'doubled', 'as two quotes', '""'], ['unchanged', 'as is', 'as-is', 'plainly', 'without quotes']],
    hints: ['CSV has no backslash escapes.'],
    explanation: 'Those three characters are the only ones that change how a field is read, so only they force quoting. Doubling the quote is the single escape rule.',
  }),
  matchEx({
    slug: 'match-csv-inputs',
    title: 'What does the parser return?',
    prompt: 'Match each CSV line with its parsed fields.',
    pairs: [
      ['`a,b`', 'two fields: a and b'],
      ['`"a,b"`', 'one field containing a comma'],
      ['`a,`', 'two fields, the second empty'],
      ['`"a ""b"""`', 'one field: a "b"'],
      ['`""`', 'one empty field'],
    ],
    hints: ['Commas inside quotes are data.'],
    explanation: 'Quoting changes what commas and quotes mean. A trailing comma always adds one more (empty) field, and `""` alone is a quoted empty string.',
  }),
]);

export default module_(M, 'Transform Streams & CSV', [transformBasics, csvParsing]);
