// Wave 15 round 2 (agent c08, rv-reinforce-a gap 14): "File inputs on the client": checks, previews, progress, abort.
// Graded on a real DOM (jsdom). Object URLs and the upload transport are injected: jsdom has no
// URL.createObjectURL, and the course never touches the network.
import { lesson, quiz, outputEx, spotEx, writtenEx, fnEx, code } from '../_lib.mjs';
import { domEx } from '../_dom.mjs';

const PREVIEW = '<label>Avatar <input type="file" name="avatar" accept="image/png,image/jpeg"></label>\n<p id="file-status" role="status"></p>\n<img id="preview" alt="Avatar preview" hidden>';
const UPLOAD = '<form id="upload">\n  <label>File <input type="file" name="file"></label>\n  <button type="submit">Upload</button>\n  <button type="button" id="cancel" hidden>Cancel</button>\n</form>\n<progress id="bar" max="100" value="0" hidden></progress>\n<p id="upload-status" role="status"></p>';

const PICK = `
const urls = [];
const revoked = [];
let made = 0;
const createURL = (file) => { const u = 'blob:test/' + (++made); urls.push([u, file.name]); return u; };
const revokeURL = (u) => { revoked.push(u); };
const pick = (...files) => {
  const input = getByLabelText('Avatar');
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  fireEvent.change(input);
};
const png = (name, bytes) => new File([new Uint8Array(bytes)], name, { type: 'image/png' });
const img = () => document.querySelector('#preview');
const status = () => getByRole('status').textContent;
`;

const filePreview = domEx({
  slug: 'dom-file-preview', title: 'Check and preview an avatar', tier: 'core',
  html: PREVIEW,
  prompt: [
    'Real DOM. The page:',
    '```html\n' + PREVIEW + '\n```',
    'Export `mount({ createURL, revokeURL })`. They stand in for `URL.createObjectURL` and `URL.revokeObjectURL` (jsdom has neither). On every `change` of the file input, look at the first chosen file and:',
    '1. **Always** revoke the URL of the preview currently shown, if any, before doing anything else.',
    '2. No file: hide the image, remove its `src`, and empty the status.',
    '3. Check the file in this order, show the message in the status and hide the image on the first failure: type not `image/png` or `image/jpeg` → `Choose a PNG or JPEG image.`; size 0 → `That file is empty.`; size over 1 MB (1,048,576 bytes) → `The image must be 1 MB or smaller.`',
    '4. Otherwise set the image `src` to `createURL(file)`, show it, and set the status to `<name> (<n> KB)` with `n = Math.max(1, Math.round(size / 1024))`.',
    'The `accept` attribute only filters the picker: users can still choose any file, so the checks are yours.',
  ].join('\n\n'),
  starter: code`
    export function mount({ createURL, revokeURL }) {
      const input = document.querySelector('input[type="file"]');
      const img = document.querySelector('#preview');
      const status = document.querySelector('#file-status');
      input.addEventListener('change', () => {
        const file = input.files[0];
        img.src = createURL(file);
        img.hidden = false;
      });
    }
  `,
  solution: code`
    const TYPES = ['image/png', 'image/jpeg'];
    const MAX = 1024 * 1024;

    function problem(file) {
      if (!TYPES.includes(file.type)) return 'Choose a PNG or JPEG image.';
      if (file.size === 0) return 'That file is empty.';
      if (file.size > MAX) return 'The image must be 1 MB or smaller.';
      return null;
    }

    export function mount({ createURL, revokeURL }) {
      const input = document.querySelector('input[type="file"]');
      const img = document.querySelector('#preview');
      const status = document.querySelector('#file-status');
      let current = null;

      const hide = (message) => {
        img.hidden = true;
        img.removeAttribute('src');
        status.textContent = message;
      };

      input.addEventListener('change', () => {
        if (current) { revokeURL(current); current = null; }
        const file = input.files[0];
        if (!file) return hide('');
        const message = problem(file);
        if (message) return hide(message);
        current = createURL(file);
        img.src = current;
        img.hidden = false;
        status.textContent = file.name + ' (' + Math.max(1, Math.round(file.size / 1024)) + ' KB)';
      });
    }
  `,
  tests: [
    { name: 'a PNG is previewed and described', code: PICK + `assert.equal(typeof mod.mount, 'function', 'export a function named mount');
mod.mount({ createURL, revokeURL });
pick(png('me.png', 2048));
assert.equal(img().getAttribute('src'), 'blob:test/1');
assert.equal(img().hidden, false);
assert.ok(getByRole('img', { name: 'Avatar preview' }));
assert.equal(status(), 'me.png (2 KB)');` },
    { name: 'choosing another image revokes the previous URL', code: PICK + `mod.mount({ createURL, revokeURL });
pick(png('a.png', 500));
pick(new File([new Uint8Array(10)], 'b.jpg', { type: 'image/jpeg' }));
assert.deepStrictEqual(revoked, ['blob:test/1']);
assert.equal(img().getAttribute('src'), 'blob:test/2');
assert.equal(status(), 'b.jpg (1 KB)');` },
    { name: 'a GIF is refused, and the old preview is revoked and hidden', code: PICK + `mod.mount({ createURL, revokeURL });
pick(png('a.png', 500));
pick(new File(['GIF89a'], 'cat.gif', { type: 'image/gif' }));
assert.equal(status(), 'Choose a PNG or JPEG image.');
assert.equal(img().hidden, true);
assert.equal(img().hasAttribute('src'), false);
assert.deepStrictEqual(revoked, ['blob:test/1']);
assert.equal(urls.length, 1, 'never create a URL for a refused file');` },
    { name: 'exactly 1 MB is fine, one byte more is not', code: PICK + `mod.mount({ createURL, revokeURL });
pick(png('big.png', 1048576));
assert.equal(status(), 'big.png (1024 KB)');
pick(png('bigger.png', 1048577));
assert.equal(status(), 'The image must be 1 MB or smaller.');
assert.equal(img().hidden, true);` },
    { name: 'an empty file and a wrong-type empty file get the right message', code: PICK + `mod.mount({ createURL, revokeURL });
pick(png('blank.png', 0));
assert.equal(status(), 'That file is empty.');
pick(new File([], 'x.txt', { type: 'text/plain' }));
assert.equal(status(), 'Choose a PNG or JPEG image.', 'the type is checked first');` },
    { name: 'clearing the selection removes the preview', code: PICK + `mod.mount({ createURL, revokeURL });
pick(png('a.png', 500));
pick();
assert.equal(img().hidden, true);
assert.equal(img().hasAttribute('src'), false);
assert.equal(status(), '');
assert.deepStrictEqual(revoked, ['blob:test/1']);
pick();
assert.deepStrictEqual(revoked, ['blob:test/1'], 'revoke each URL once');` },
  ],
  hints: ['Keep the current object URL in a variable outside the listener, and revoke it at the top of every change.', 'Hidden images are not in the accessibility tree; tests find the preview by role only once it is shown.'],
  explanation: 'An object URL keeps the whole file in memory until it is revoked, so a preview that is replaced without `revokeObjectURL` leaks one file per pick. The checks run on the `File` object the browser hands you (`type` comes from the file name, `size` is in bytes), and they exist to give the user a fast, specific message. The server still checks the real bytes.',
  skills: ['dom-events'],
});

const UP = `
const calls = [];
const upload = (file, opts) => new Promise((resolve, reject) => {
  const call = { file, opts, resolve, reject };
  calls.push(call);
  opts.signal.addEventListener('abort', () => reject(new DOMException('The operation was aborted.', 'AbortError')));
});
const flush = () => new Promise((r) => setTimeout(r, 0));
const choose = (file) => {
  const input = getByLabelText('File');
  Object.defineProperty(input, 'files', { value: file ? [file] : [], configurable: true });
};
const send = () => fireEvent.submit(document.querySelector('#upload'));
const notes = () => new File(['x'.repeat(2048)], 'notes.txt', { type: 'text/plain' });
const status = () => getByRole('status').textContent;
const bar = () => document.querySelector('#bar');
const cancel = () => document.querySelector('#cancel');
const uploadButton = () => document.querySelector('button[type="submit"]');
`;

const uploadProgress = domEx({
  slug: 'dom-upload-progress', title: 'Upload with progress and Cancel', tier: 'core',
  html: UPLOAD,
  prompt: [
    'Real DOM. The page:',
    '```html\n' + UPLOAD + '\n```',
    '`fetch` reports no upload progress, so the app uses an XHR-based helper. Export `mount({ upload })`, where `upload(file, { signal, onProgress })` returns a promise for `{ id }`, calls `onProgress(loaded, total)` as bytes go out, and rejects with an `AbortError` when the signal aborts. On submit (no page reload):',
    '1. No file chosen: status `Choose a file first.` and no upload.',
    '2. Otherwise: create an `AbortController`, disable the Upload button, show Cancel and the progress bar (value 0), set the status to `Uploading…` and call `upload` with the signal and a progress callback.',
    '3. Each progress call: set the bar to `Math.round(loaded / total * 100)` and the status to `Uploading… <pct>%`.',
    '4. Cancel aborts the upload. When the upload settles, hide Cancel and the bar, re-enable Upload, and set the status: success `Uploaded <name>.`, abort `Upload cancelled.`, any other failure `Upload failed. Try again.`',
  ].join('\n\n'),
  starter: code`
    export function mount({ upload }) {
      const form = document.querySelector('#upload');
      const status = document.querySelector('#upload-status');
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const file = form.elements.file.files[0];
        await upload(file, {});
        status.textContent = 'Uploaded ' + file.name + '.';
      });
    }
  `,
  solution: code`
    export function mount({ upload }) {
      const form = document.querySelector('#upload');
      const submit = form.querySelector('button[type="submit"]');
      const cancel = document.querySelector('#cancel');
      const bar = document.querySelector('#bar');
      const status = document.querySelector('#upload-status');
      let controller = null;

      cancel.addEventListener('click', () => controller?.abort());

      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const file = form.elements.file.files[0];
        if (!file) { status.textContent = 'Choose a file first.'; return; }
        controller = new AbortController();
        submit.disabled = true;
        cancel.hidden = false;
        bar.hidden = false;
        bar.value = 0;
        status.textContent = 'Uploading…';
        const onProgress = (loaded, total) => {
          const pct = Math.round((loaded / total) * 100);
          bar.value = pct;
          status.textContent = 'Uploading… ' + pct + '%';
        };
        try {
          await upload(file, { signal: controller.signal, onProgress });
          status.textContent = 'Uploaded ' + file.name + '.';
        } catch (err) {
          status.textContent = err.name === 'AbortError' ? 'Upload cancelled.' : 'Upload failed. Try again.';
        } finally {
          controller = null;
          submit.disabled = false;
          cancel.hidden = true;
          bar.hidden = true;
        }
      });
    }
  `,
  tests: [
    { name: 'no file: a message and no upload', code: UP + `assert.equal(typeof mod.mount, 'function', 'export a function named mount');
mod.mount({ upload });
choose(null);
send();
await flush();
assert.equal(status(), 'Choose a file first.');
assert.equal(calls.length, 0);` },
    { name: 'starting an upload disables Upload and shows Cancel and the bar', code: UP + `mod.mount({ upload });
choose(notes());
send();
assert.equal(calls.length, 1);
assert.equal(calls[0].file.name, 'notes.txt');
assert.equal(typeof calls[0].opts.signal?.aborted, "boolean", "pass an AbortSignal");
assert.equal(uploadButton().disabled, true);
assert.equal(cancel().hidden, false);
assert.equal(bar().hidden, false);
assert.equal(status(), 'Uploading…');` },
    { name: 'progress updates the bar and the status', code: UP + `mod.mount({ upload });
choose(notes());
send();
calls[0].opts.onProgress(512, 2048);
assert.equal(Number(bar().value), 25);
assert.equal(status(), 'Uploading… 25%');
calls[0].opts.onProgress(2047, 2048);
assert.equal(status(), 'Uploading… 100%');` },
    { name: 'success resets the form', code: UP + `mod.mount({ upload });
choose(notes());
send();
calls[0].resolve({ id: 7 });
await waitFor(() => assert.equal(status(), 'Uploaded notes.txt.'));
assert.equal(uploadButton().disabled, false);
assert.equal(cancel().hidden, true);
assert.equal(bar().hidden, true);` },
    { name: 'Cancel aborts the upload and says so', code: UP + `mod.mount({ upload });
choose(notes());
send();
fireEvent.click(cancel());
assert.equal(calls[0].opts.signal.aborted, true);
await waitFor(() => assert.equal(status(), 'Upload cancelled.'));
assert.equal(uploadButton().disabled, false);
assert.equal(cancel().hidden, true);` },
    { name: 'a failed upload is not reported as cancelled', code: UP + `mod.mount({ upload });
choose(notes());
send();
calls[0].reject(new Error('HTTP 500'));
await waitFor(() => assert.equal(status(), 'Upload failed. Try again.'));
assert.equal(uploadButton().disabled, false);
assert.equal(bar().hidden, true);` },
  ],
  hints: ['Keep the `AbortController` where the Cancel listener can reach it.', 'One `finally` block resets the buttons and the bar for all three outcomes; only the status differs.', 'Tell an abort from a failure by `err.name === "AbortError"`.'],
  explanation: 'Upload progress is an XHR feature (`xhr.upload.onprogress`); `fetch` streams responses, not request bodies, so helpers wrap XHR and accept an `AbortSignal` like `fetch` does. Passing the signal down is the async-js cancellation pattern applied to a form: the Cancel button and the request share one controller, and an abort is reported as the user\'s choice, never as an error.',
  skills: ['async-control-flow', 'dom-events'],
});

export const fileInputs = lesson('file-inputs', 'File Inputs on the Client', `
## A file input hands you a File, not a promise of safety

\`<input type="file">\` gives your script a \`FileList\` of \`File\` objects (\`input.files[0]\`). A \`File\` knows its \`name\`, its \`size\` in bytes, and a \`type\` the browser **guessed from the file name** (it can be \`""\`). Nothing has been uploaded yet, so this is the moment to help the user:

- **Check before you upload.** Type, size and "not empty" checks give an instant, specific message instead of a slow upload that fails. They are a courtesy: \`accept="image/png,image/jpeg"\` only filters the picker, and anyone can send any bytes to your API, so the server checks again.
- **Preview with an object URL.** \`URL.createObjectURL(file)\` returns a \`blob:\` URL you can put in \`img.src\` without reading the file. The browser keeps the file in memory until you call \`URL.revokeObjectURL(url)\`, so revoke the old URL whenever the preview changes or goes away.
- **Show progress and allow Cancel.** \`fetch\` cannot report upload progress; \`XMLHttpRequest\` can (\`xhr.upload.onprogress\` gives \`loaded\` and \`total\`). Wrap it in a helper that takes an \`AbortSignal\`, as you did for fetch in [Async JavaScript: cancellation](/lesson/async-js/patterns/cancellation).

### Worked example: the preview listener

\`\`\`js
let current = null;
input.addEventListener('change', () => {
  if (current) { URL.revokeObjectURL(current); current = null; }   // 1. free the old preview
  const file = input.files[0];
  if (!file || !['image/png', 'image/jpeg'].includes(file.type)) return hide('Choose a PNG or JPEG image.'); // 2
  current = URL.createObjectURL(file);                                  // 3. no read, no upload
  img.src = current;
  img.hidden = false;
});
\`\`\`

1. Revoking first means every path (new file, bad file, no file) frees the previous preview exactly once.
2. The check uses what the browser reports; it is about the user's experience, not security.
3. The object URL points at the file on the user's disk-backed memory; nothing leaves the machine.

### Common mistakes

- Treating \`accept\` or a client-side type check as validation the server can skip.
- Creating an object URL on every change and never revoking one (a leak per photo).
- Reporting a cancelled upload as "Upload failed", or leaving the Upload button disabled after an error.
- Reading the whole file with \`FileReader.readAsDataURL\` just to preview it (slow, and doubles the memory).
`, [
  quiz({
    slug: 'quiz-accept-not-validation',
    title: 'What does accept guarantee?',
    prompt: 'An avatar field is `<input type="file" accept="image/png,image/jpeg">`. What does the `accept` attribute guarantee?',
    options: [
      'The browser refuses to send any file whose bytes are not really a PNG or a JPEG image',
      "Only the picker's default filter: any file can still be chosen, so check it yourself",
      'The browser converts other image formats to PNG on the client before the form is submitted',
      'The server can skip its type check, because browsers only ever send files that match accept',
    ],
    answer: 1,
    skills: ['dom-events'],
    explanation: 'Users can switch the picker to "All files", drag a file in, or skip the browser entirely with curl. `accept` improves the picker; your script checks `file.type` and `file.size` for a quick message, and the server checks the real bytes because it is the only check an attacker cannot skip.',
  }),
  outputEx({
    slug: 'output-file-facts',
    title: 'What a File knows',
    code: code`
      const files = [
        new File(['hello'], 'notes.txt', { type: 'text/plain' }),
        new File([new Uint8Array(3000)], 'photo.PNG', { type: '' }),
        new File([], 'empty.png', { type: 'image/png' }),
      ];
      for (const f of files) console.log(f.name, f.size, JSON.stringify(f.type));
    `,
    hints: ['`size` counts bytes; `type` is whatever the browser (or this constructor) was told.'],
    explanation: '`size` is bytes, so five characters of ASCII are 5. `type` is a guess from the file name and can be empty, which is why a check that trusts it is a convenience, not a guarantee. An empty file has size 0 and still a perfectly good type.',
    skills: ['dom-events'],
  }),
  fnEx({
    slug: 'file-problem',
    title: 'One function for the file checks',
    fn: 'fileProblem',
    tier: 'extra',
    prompt: code`
      Export \`fileProblem(file, { maxBytes, types })\` for a plain \`{ name, size, type }\` object. Return the first problem, or \`null\`:

      1. \`'empty'\` when \`size\` is 0;
      2. \`'type'\` when the type is not in \`types\`. When \`file.type\` is \`""\`, use the type for the lower-cased extension instead:
         \`png\` → \`image/png\`, \`jpg\`/\`jpeg\` → \`image/jpeg\`, \`pdf\` → \`application/pdf\` (no extension, or another one, counts as \`""\`);
      3. \`'too-large'\` when \`size\` is over \`maxBytes\`.
    `,
    cases: [
      { args: [{ name: 'a.png', size: 10, type: 'image/png' }, { maxBytes: 100, types: ['image/png'] }], expect: null },
      { args: [{ name: 'a.png', size: 0, type: 'image/png' }, { maxBytes: 100, types: ['image/png'] }], expect: 'empty' },
      { args: [{ name: 'a.gif', size: 10, type: 'image/gif' }, { maxBytes: 100, types: ['image/png'] }], expect: 'type' },
      { args: [{ name: 'a.png', size: 101, type: 'image/png' }, { maxBytes: 100, types: ['image/png'] }], expect: 'too-large' },
      { args: [{ name: 'a.png', size: 100, type: 'image/png' }, { maxBytes: 100, types: ['image/png'] }], expect: null },
      { args: [{ name: 'Scan.JPEG', size: 5, type: '' }, { maxBytes: 100, types: ['image/jpeg'] }], expect: null },
      { args: [{ name: 'report.pdf', size: 5, type: '' }, { maxBytes: 100, types: ['image/png', 'application/pdf'] }], expect: null },
      { args: [{ name: 'README', size: 5, type: '' }, { maxBytes: 100, types: ['image/png'] }], expect: 'type' },
      { args: [{ name: 'x.gif', size: 0, type: 'image/gif' }, { maxBytes: 100, types: ['image/png'] }], expect: 'empty' },
      { args: [{ name: 'x.gif', size: 500, type: 'image/gif' }, { maxBytes: 100, types: ['image/png'] }], expect: 'type' },
      { args: [{ name: '.png', size: 5, type: '' }, { maxBytes: 100, types: ['image/png'] }], expect: null },
    ],
    starter: 'export function fileProblem(file, { maxBytes, types }) {\n  // empty, then type (with the extension fallback), then size\n}\n',
    solution: code`
      const BY_EXTENSION = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', pdf: 'application/pdf' };

      export function fileProblem(file, { maxBytes, types }) {
        if (file.size === 0) return 'empty';
        const dot = file.name.lastIndexOf('.');
        const ext = dot >= 0 ? file.name.slice(dot + 1).toLowerCase() : '';
        const type = file.type || (Object.hasOwn(BY_EXTENSION, ext) ? BY_EXTENSION[ext] : '');
        if (!types.includes(type)) return 'type';
        if (file.size > maxBytes) return 'too-large';
        return null;
      }
    `,
    hints: ['`file.type || fallback` covers the empty-type case.', 'The limit is inclusive: exactly `maxBytes` passes.'],
    explanation: 'Codes rather than sentences let the UI pick its own wording (and language) while the rules stay in one tested function. The extension fallback copes with browsers and operating systems that report no type, which is common for files dragged in from some apps.',
    skills: ['dom-events'],
  }),
  filePreview,
  spotEx({
    slug: 'spot-object-url-leak',
    title: 'The tab that grows with every photo',
    prompt: 'A photo uploader previews each chosen file. After a user picks 200 photos in one session, the tab uses 1.5 GB of memory. Click the line that has to change.',
    code: code`
      export function mount({ createURL }) {
        const input = document.querySelector('input[type="file"]');
        const img = document.querySelector('#preview');
        input.addEventListener('change', () => {
          const file = input.files[0];
          if (!file) return;
          img.src = createURL(file);
          img.hidden = false;
        });
      }`,
    bugLines: [7],
    hints: ['What keeps each file in memory after the preview moves on?'],
    explanation: 'Every `createObjectURL` pins its file in memory until `revokeObjectURL` is called, and line 7 makes a new one per pick without revoking the previous one. Keep the current URL in a variable and revoke it before creating the next (and when the selection is cleared).',
    skills: ['debugging', 'dom-events'],
  }),
  quiz({
    slug: 'quiz-upload-progress-api',
    title: 'Where upload progress comes from',
    prompt: 'You want a progress bar while a 40 MB video uploads. Which browser API gives you upload progress events?',
    options: [
      '`fetch` with a `ReadableStream` response body, read chunk by chunk as the request is sent',
      '`XMLHttpRequest`, through `xhr.upload.onprogress` with `loaded` and `total`',
      'The `progress` event on the `<input type="file">` element itself, fired while the file is read',
      '`navigator.sendBeacon`, which reports how many bytes have been queued for sending so far',
    ],
    answer: 1,
    skills: ['async-control-flow'],
    explanation: '`fetch` exposes download progress through the response stream but nothing for the request body, so upload helpers still use XHR. Wrap it in a promise that accepts an `AbortSignal` (call `xhr.abort()` on abort) and the rest of your code treats it like `fetch`.',
  }),
  uploadProgress,
  writtenEx({
    slug: 'explain-file-inputs', title: 'Explain it back: checks, previews and object URLs', tier: 'core', difficulty: 2,
    prompt: 'In 2–3 sentences, explain what client-side checks on a file input (`accept`, type, size) are for and what the server must still do, and why a preview made with `URL.createObjectURL` must be revoked.',
    solution: 'Client-side checks give the user a fast, specific message before a slow upload, but accept only filters the picker and the type is a guess from the name, so the server must check the real bytes, size and type again. An object URL keeps the file in memory until it is revoked, so revoke the old one whenever the preview changes.',
    rubric: [
      { id: 'courtesy', label: 'Says the client checks are for the user (fast feedback), not security, because accept and file.type can be bypassed.' },
      { id: 'server-checks', label: 'Says the server re-checks the uploaded bytes, size and type.' },
      { id: 'revoke', label: 'Says an object URL pins the file in memory until revokeObjectURL, so the previous URL is revoked when the preview changes.' },
    ],
    explanation: 'Client checks and server checks have different jobs: one is about the experience, the other is the rule.',
    skills: ['dom-events'],
  }),
]);
