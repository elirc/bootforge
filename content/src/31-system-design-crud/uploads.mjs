import { lesson, codeEx, quiz, outputEx, writtenEx, reviewEx, code } from '../_lib.mjs';
import { diagramEx } from '../_diagram.mjs';
import { t, withSchema, S } from './_crud.mjs';

// ---------- Lesson 3 of side-effects: direct-to-storage uploads (c15, wave 15) ----------

const UPLOADS_SQL =
  "CREATE TABLE uploads (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, owner_id TEXT NOT NULL, storage_key TEXT NOT NULL UNIQUE, filename TEXT NOT NULL, " +
  "content_type TEXT NOT NULL, size INTEGER NOT NULL, status TEXT NOT NULL CHECK (status IN ('pending', 'uploaded', 'ready', 'rejected')), " +
  'expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL);';
const HMAC_REF = "const { createHmac } = await import('node:crypto'); const ref = (secret, g) => createHmac('sha256', secret).update(['PUT', g.key, g.contentType, g.maxBytes, g.expiresAt].join('\\n')).digest('hex');";
const BUCKET = 'const makeBucket = (keys) => { const s = new Set(keys); return { s, list: () => [...s], delete: (k) => { s.delete(k); } }; };';
const ROW = "const row = (id, status, expires, key = 'uploads/t1/' + id) => db.prepare(\"INSERT INTO uploads VALUES (?, 't1', 'u1', ?, 'f.png', 'image/png', 10, ?, ?, 0)\").run(id, key, status, expires);";

const directUploads = lesson(
  'direct-uploads',
  'Direct-to-storage uploads',
  `
## Do not stream big files through the API

A 200 MB video sent through your Node API holds a connection and buffers for minutes, doubles your bandwidth bill (in to the API, out to storage) and dies with every deploy. The usual design keeps the bytes off the app servers: the browser uploads **straight to object storage** (S3, GCS, R2) with a short-lived **presigned URL**, and the API only handles small JSON requests about the file.

**Recap.** A presigned URL is the same idea as a signed webhook earlier in this module ([Webhooks, background jobs and the outbox](/lesson/system-design-crud/side-effects/webhooks-jobs)): an HMAC over the request's important parts with a secret the storage service also holds, plus an expiry.

### The flow

1. **Ask.** \`POST /uploads { filename, size, contentType }\`. The API checks the session, the tenant's quota, the size and an allowlist of types, then **inserts a metadata row first** (\`status 'pending'\`, owner, tenant, \`expires_at\`) and returns a presigned PUT for one **server-chosen key** such as \`uploads/<tenant>/<id>\`, valid for about 10 minutes.
2. **Upload.** The browser PUTs the bytes to storage. Storage checks the signature, the expiry, the key, the content type and the size limit.
3. **Scan.** Storage emits "object created" (or the client calls \`POST /uploads/:id/complete\`), the row becomes \`uploaded\`, and a **scan job** checks the real bytes (magic numbers, not the declared type; antivirus; image dimensions) and marks the row \`ready\` or \`rejected\`.
4. **Serve.** Only \`ready\` files are served, through a short-lived presigned GET or a CDN with signed URLs, from a different origin than your app.
5. **Clean up.** A scheduled **orphan sweep** deletes \`pending\` rows past \`expires_at\` and any object that has no row (abandoned or half-finished multipart uploads).

### Why the row comes first

The row gives every object an owner, a tenant and a state before a single byte arrives. Quotas count rows, authorization checks rows, the scanner updates rows, and the sweeper can tell an abandoned upload from a real one. An object without a row is garbage by definition.

### What the server must decide, never the client

- **The key.** A client-chosen key invites overwrites (\`uploads/t2/avatar.png\`) and path tricks (\`../\`). Generate it.
- **The limits.** Content type and maximum size are part of the signature, so a grant for a 5 MB PNG cannot carry a 2 GB executable.
- **When it is safe.** "Uploaded" is not "safe": nobody else may download a file before the scan marks it \`ready\`.

### Common mistakes

- Streaming uploads through the API "for now" and discovering memory and timeout limits at the first large file.
- Long-lived upload URLs, or URLs that let the client pick the key.
- Serving files the moment they land, before the scan, or from your app's own origin (an uploaded HTML file becomes stored XSS).
- No sweeper: storage fills with orphans nobody pays attention to until the bill arrives.
`,
  [
    quiz({
      slug: 'quiz-why-direct',
      prompt: 'Why do many apps upload files straight from the browser to object storage instead of through the API?',
      options: [
        'The app servers never hold the bytes, so big uploads cost them nothing',
        'Object storage validates the file contents, so no scan is needed afterwards',
        'Browsers cannot send files larger than a few megabytes to an API server',
        'It removes the need for a metadata row in the database',
      ],
      answer: 0,
      hints: ['What does a 200 MB upload hold on the API server while it runs?'],
      explanation: 'With a presigned URL the API handles only a small JSON request; storage takes the bytes, the bandwidth and the slow clients. Storage checks the signature and the limits in the grant, but not whether the file is what it claims to be: that is the scan job. The metadata row is still needed, and it comes first.',
      skills: ['system-design', 'file-handling'],
    }),
    quiz({
      slug: 'quiz-who-picks-key',
      prompt: 'Who should choose the storage key of an upload?',
      options: [
        'The client, using the original filename so URLs stay readable',
        'The server, for example `uploads/<tenant>/<random id>`',
        'The storage service, which returns a key after the upload finishes',
        'Whoever uploads first; later uploads with the same name overwrite it',
      ],
      answer: 1,
      hints: ['What could a client do with `uploads/other-tenant/avatar.png`?'],
      explanation: 'A server-chosen key cannot collide with another tenant\'s file, cannot contain `../`, and is known before the upload starts, so the metadata row can record it. Keep the original filename as a column for display and for the download header.',
      skills: ['security', 'file-handling'],
    }),
    quiz({
      slug: 'quiz-serve-before-scan',
      prompt: 'A user uploads a file; storage reports "object created" and the row becomes `uploaded`. When may other users download it?',
      options: [
        'Immediately: the presigned PUT already checked the content type',
        'After the scan job marks the row `ready`',
        'After the uploader refreshes the page, which confirms the upload',
        'Once the CDN has cached it, since the CDN strips unsafe content',
      ],
      answer: 1,
      hints: ['What did storage check, and what did it not check?'],
      explanation: 'The PUT signature only proves the client sent what it was allowed to send: a declared type and a size. The scan looks at the real bytes. Until it marks the file `ready`, only the uploader (or nobody) may fetch it.',
      skills: ['security', 'file-handling'],
    }),
    outputEx({
      slug: 'output-grant-checks',
      code: code`
        const grant = { key: 'uploads/t1/01J', contentType: 'image/png', maxBytes: 5000000, expiresAt: 1000 };
        const check = (req, now) => {
          if (now >= grant.expiresAt) return 'expired';
          if (req.key !== grant.key) return 'wrong-key';
          if (req.contentType !== grant.contentType) return 'wrong-type';
          if (req.bytes > grant.maxBytes) return 'too-large';
          return 'ok';
        };
        console.log(check({ key: 'uploads/t1/01J', contentType: 'image/png', bytes: 5000000 }, 999));
        console.log(check({ key: 'uploads/t1/01J', contentType: 'image/png', bytes: 10 }, 1000));
        console.log(check({ key: 'uploads/t2/01J', contentType: 'text/html', bytes: 10 }, 5));
        console.log(check({ key: 'uploads/t1/01J', contentType: 'text/html', bytes: 9e9 }, 5));
      `,
      hints: ['The checks run in order and the first failure wins.', 'Is a size equal to the limit too large?'],
      explanation: 'Exactly the limit is allowed, and expiry is inclusive (at 1000 the grant is gone). The third request fails on the key before anyone looks at its type, and the fourth fails on its type before its size: the first failed check is the one reported.',
      skills: ['file-handling'],
    }),
    codeEx({
      slug: 'presign-url',
      title: 'Sign and verify an upload grant',
      tier: 'core',
      prompt: code`
        Simulate what object storage does with a presigned PUT, using real \`node:crypto\`.

        Export \`presignPut(secret, { key, contentType, maxBytes, expiresAt })\` returning the same fields plus \`sig\`: the hex HMAC-SHA256, with \`secret\`, of the five values \`'PUT'\`, \`key\`, \`contentType\`, \`maxBytes\` and \`expiresAt\` joined by \`'\\n'\`.

        Export \`verifyPut(secret, grant, req, nowSec)\` where \`req\` is \`{ key, contentType, bytes }\`. Return the **first** failure, in this order, or \`'ok'\`:
        1. \`'bad-signature'\` when \`grant.sig\` does not match the grant's other fields (compare with \`timingSafeEqual\`; a sig of the wrong length or not hex is simply bad);
        2. \`'expired'\` when \`nowSec >= grant.expiresAt\`;
        3. \`'wrong-key'\`, 4. \`'wrong-type'\` when the request differs from the grant;
        5. \`'too-large'\` when \`req.bytes > grant.maxBytes\`.
      `,
      starter: "import { createHmac, timingSafeEqual } from 'node:crypto';\n\nexport function presignPut(secret, { key, contentType, maxBytes, expiresAt }) {\n  // your code here\n}\n\nexport function verifyPut(secret, grant, req, nowSec) {\n  // your code here\n}\n",
      solution: code`
        import { createHmac, timingSafeEqual } from 'node:crypto';

        const sign = (secret, g) => createHmac('sha256', secret).update(['PUT', g.key, g.contentType, g.maxBytes, g.expiresAt].join('\\n')).digest('hex');

        export function presignPut(secret, { key, contentType, maxBytes, expiresAt }) {
          return { key, contentType, maxBytes, expiresAt, sig: sign(secret, { key, contentType, maxBytes, expiresAt }) };
        }

        export function verifyPut(secret, grant, req, nowSec) {
          const expected = Buffer.from(sign(secret, grant), 'hex');
          const given = Buffer.from(/^[0-9a-f]+$/i.test(String(grant.sig)) ? String(grant.sig) : '', 'hex');
          if (given.length !== expected.length || !timingSafeEqual(given, expected)) return 'bad-signature';
          if (nowSec >= grant.expiresAt) return 'expired';
          if (req.key !== grant.key) return 'wrong-key';
          if (req.contentType !== grant.contentType) return 'wrong-type';
          if (req.bytes > grant.maxBytes) return 'too-large';
          return 'ok';
        }
      `,
      tests: [
        t('signs the five fields', `${HMAC_REF} assert.equal(typeof mod.presignPut, 'function', 'export presignPut'); const fields = { key: 'uploads/t1/01J', contentType: 'image/png', maxBytes: 5000000, expiresAt: 1000 }; const g = mod.presignPut('s3cret', fields); assert.deepStrictEqual(g, { ...fields, sig: ref('s3cret', fields) }); assert.notEqual(mod.presignPut('other', fields).sig, g.sig);`),
        t('accepts a matching upload until it expires', "assert.equal(typeof mod.verifyPut, 'function', 'export verifyPut'); const g = mod.presignPut('s3cret', { key: 'k1', contentType: 'image/png', maxBytes: 5000000, expiresAt: 1000 }); const ok = { key: 'k1', contentType: 'image/png', bytes: 5000000 }; assert.equal(mod.verifyPut('s3cret', g, ok, 999), 'ok'); assert.equal(mod.verifyPut('s3cret', g, ok, 1000), 'expired');"),
        t('rejects a tampered or foreign grant', "const g = mod.presignPut('s3cret', { key: 'k1', contentType: 'image/png', maxBytes: 100, expiresAt: 1000 }); const req = { key: 'k1', contentType: 'image/png', bytes: 50 }; assert.equal(mod.verifyPut('s3cret', { ...g, maxBytes: 9000000000 }, req, 5), 'bad-signature'); assert.equal(mod.verifyPut('s3cret', { ...g, expiresAt: 99999 }, req, 5), 'bad-signature'); assert.equal(mod.verifyPut('wrong', g, req, 5), 'bad-signature'); assert.equal(mod.verifyPut('s3cret', { ...g, sig: 'zz' }, req, 5), 'bad-signature'); assert.equal(mod.verifyPut('s3cret', { ...g, sig: g.sig.slice(0, 10) }, req, 5), 'bad-signature');"),
        t('checks the request against the grant, in order', "const g = mod.presignPut('s3cret', { key: 'k1', contentType: 'image/png', maxBytes: 100, expiresAt: 1000 }); assert.equal(mod.verifyPut('s3cret', g, { key: 'k2', contentType: 'image/png', bytes: 1 }, 5), 'wrong-key'); assert.equal(mod.verifyPut('s3cret', g, { key: 'k1', contentType: 'text/html', bytes: 1 }, 5), 'wrong-type'); assert.equal(mod.verifyPut('s3cret', g, { key: 'k1', contentType: 'image/png', bytes: 101 }, 5), 'too-large'); assert.equal(mod.verifyPut('s3cret', g, { key: 'k2', contentType: 'text/html', bytes: 101 }, 5), 'wrong-key'); assert.equal(mod.verifyPut('s3cret', g, { key: 'k1', contentType: 'text/html', bytes: 101 }, 5), 'wrong-type'); assert.equal(mod.verifyPut('s3cret', g, { key: 'k2', contentType: 'image/png', bytes: 1 }, 1000), 'expired'); assert.equal(mod.verifyPut('x', g, { key: 'k2', contentType: 'image/png', bytes: 1 }, 1000), 'bad-signature');"),
      ],
      hints: ['Sign the grant fields, not the request fields: the request is what you check against the grant.', 'Check the lengths before `timingSafeEqual`, which throws on buffers of different length.'],
      explanation: 'Storage never asks your API whether an upload is allowed: everything it needs is in the signed grant. That is why the limits (key, type, size, expiry) must be inside the signature, and why changing any of them breaks it. The order matters for honest error messages and for safety: a bad signature is reported before anything the attacker controls is compared.',
      skills: ['security', 'tokens', 'file-handling'],
    }),
    codeEx({
      slug: 'create-upload',
      title: 'The metadata row comes first',
      prompt: code`
        Export \`createUpload(db, user, file, { now, newId })\` for the table below (real SQLite). \`user\` is \`{ tenantId, id }\`, \`file\` is \`{ filename, size, contentType }\`, \`now\` is in seconds and \`newId()\` returns a fresh id.

        - Allowed types: \`image/png\`, \`image/jpeg\`, \`application/pdf\`; otherwise throw \`Error('unsupported type')\`.
        - \`size\` must be an integer from 1 to 10,000,000 bytes; otherwise throw \`Error('bad size')\`.
        - Insert one row: \`id = newId()\`, \`storage_key = 'uploads/' + tenantId + '/' + id\` (never built from the filename), \`status 'pending'\`, \`expires_at = now + 600\`, \`created_at = now\`, plus the owner, tenant, filename, type and size.
        - Return \`{ id, key, expiresAt }\`.

        \`${UPLOADS_SQL}\`
      `,
      starter: S('createUpload(db, user, file, { now, newId })'),
      solution: code`
        const TYPES = new Set(['image/png', 'image/jpeg', 'application/pdf']);
        const MAX = 10000000;

        export function createUpload(db, user, file, { now, newId }) {
          if (!TYPES.has(file.contentType)) throw new Error('unsupported type');
          if (!Number.isInteger(file.size) || file.size < 1 || file.size > MAX) throw new Error('bad size');
          const id = newId();
          const key = 'uploads/' + user.tenantId + '/' + id;
          db.prepare("INSERT INTO uploads (id, tenant_id, owner_id, storage_key, filename, content_type, size, status, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)")
            .run(id, user.tenantId, user.id, key, file.filename, file.contentType, file.size, now + 600, now);
          return { id, key, expiresAt: now + 600 };
        }
      `,
      tests: [
        t('inserts a pending row with a server key', `${withSchema(UPLOADS_SQL)} assert.equal(typeof mod.createUpload, 'function', 'export createUpload'); const r = mod.createUpload(db, { tenantId: 't1', id: 'u1' }, { filename: 'cat.png', size: 2048, contentType: 'image/png' }, { now: 100, newId: () => '01J' }); assert.deepStrictEqual(r, { id: '01J', key: 'uploads/t1/01J', expiresAt: 700 }); assert.deepStrictEqual(plain(db.prepare('SELECT * FROM uploads').all()), [{ id: '01J', tenant_id: 't1', owner_id: 'u1', storage_key: 'uploads/t1/01J', filename: 'cat.png', content_type: 'image/png', size: 2048, status: 'pending', expires_at: 700, created_at: 100 }]);`),
        t('the filename never reaches the key', `${withSchema(UPLOADS_SQL)} let n = 0; const ids = { now: 5, newId: () => 'id' + ++n }; const a = mod.createUpload(db, { tenantId: 't1', id: 'u1' }, { filename: '../../t2/avatar.png', size: 10, contentType: 'image/png' }, ids); const b = mod.createUpload(db, { tenantId: 't1', id: 'u1' }, { filename: '../../t2/avatar.png', size: 10, contentType: 'image/png' }, ids); assert.equal(a.key, 'uploads/t1/id1'); assert.equal(b.key, 'uploads/t1/id2'); assert.equal(db.prepare('SELECT filename FROM uploads WHERE id = ?').get('id1').filename, '../../t2/avatar.png');`),
        t('rejects types and sizes, writing nothing', `${withSchema(UPLOADS_SQL)} const u = { tenantId: 't1', id: 'u1' }; const o = { now: 1, newId: () => 'x' }; assert.throws(() => mod.createUpload(db, u, { filename: 'a.html', size: 10, contentType: 'text/html' }, o), /unsupported type/); assert.throws(() => mod.createUpload(db, u, { filename: 'a.png', size: 0, contentType: 'image/png' }, o), /bad size/); assert.throws(() => mod.createUpload(db, u, { filename: 'a.png', size: 10000001, contentType: 'image/png' }, o), /bad size/); assert.throws(() => mod.createUpload(db, u, { filename: 'a.png', size: 1.5, contentType: 'image/png' }, o), /bad size/); assert.throws(() => mod.createUpload(db, u, { filename: 'a.exe', size: 0, contentType: 'application/x-msdownload' }, o), /unsupported type/, 'the type is checked first'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM uploads').get().n, 0);`),
        t('the size limits are inclusive', `${withSchema(UPLOADS_SQL)} let n = 0; const o = { now: 1, newId: () => 'k' + ++n }; mod.createUpload(db, { tenantId: 't1', id: 'u1' }, { filename: 'big.pdf', size: 10000000, contentType: 'application/pdf' }, o); mod.createUpload(db, { tenantId: 't1', id: 'u1' }, { filename: 'tiny.jpg', size: 1, contentType: 'image/jpeg' }, o); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM uploads').get().n, 2);`),
      ],
      hints: ['Validate before you call newId or touch the database.', 'Build the key from the tenant and the generated id only.'],
      explanation: 'The row is the upload\'s identity: tenant, owner, state and expiry exist before the bytes do, so quotas, authorization, the scanner and the sweeper all have something to work with. The filename is data to display, never part of a storage path.',
      skills: ['file-handling', 'crud-validation'],
    }),
    codeEx({
      slug: 'orphan-sweep',
      title: 'Sweep orphaned uploads',
      prompt: code`
        Export \`sweepOrphans(db, bucket, now)\` (same \`uploads\` table as before, real SQLite). \`bucket\` is a simulated object store with \`list()\` (all keys) and \`delete(key)\`.

        1. Delete every row whose \`status\` is \`'pending'\` and whose \`expires_at <= now\`. Rows in any other state, and pending rows that have not expired, stay.
        2. Then delete every object in the bucket whose key no longer has a row (this includes the objects of the rows from step 1, and leftovers that never had a row).

        Return \`{ rows, objects }\`: the deleted row ids and the deleted keys, each sorted.
      `,
      starter: S('sweepOrphans(db, bucket, now)'),
      solution: code`
        export function sweepOrphans(db, bucket, now) {
          const rows = db.prepare("DELETE FROM uploads WHERE status = 'pending' AND expires_at <= ? RETURNING id").all(now).map((r) => r.id).sort();
          const known = new Set(db.prepare('SELECT storage_key FROM uploads').all().map((r) => r.storage_key));
          const objects = [];
          for (const key of bucket.list()) {
            if (known.has(key)) continue;
            bucket.delete(key);
            objects.push(key);
          }
          return { rows, objects: objects.sort() };
        }
      `,
      tests: [
        t('removes expired pending rows and their objects', `${withSchema(UPLOADS_SQL)} ${BUCKET} ${ROW} assert.equal(typeof mod.sweepOrphans, 'function', 'export sweepOrphans'); row('b', 'pending', 50); row('a', 'pending', 100); row('live', 'pending', 101); row('done', 'ready', 10); const bucket = makeBucket(['uploads/t1/a', 'uploads/t1/done', 'uploads/t1/live']); assert.deepStrictEqual(mod.sweepOrphans(db, bucket, 100), { rows: ['a', 'b'], objects: ['uploads/t1/a'] }); assert.deepStrictEqual(db.prepare('SELECT id FROM uploads ORDER BY id').all().map((r) => r.id), ['done', 'live']); assert.deepStrictEqual([...bucket.s].sort(), ['uploads/t1/done', 'uploads/t1/live']);`),
        t('deletes objects that never had a row', `${withSchema(UPLOADS_SQL)} ${BUCKET} ${ROW} row('r1', 'uploaded', 1); const bucket = makeBucket(['uploads/t1/zz-leftover', 'uploads/t1/r1', 'uploads/t9/aa']); assert.deepStrictEqual(mod.sweepOrphans(db, bucket, 500), { rows: [], objects: ['uploads/t1/zz-leftover', 'uploads/t9/aa'] }); assert.deepStrictEqual([...bucket.s], ['uploads/t1/r1']);`),
        t('keeps rejected and ready rows however old', `${withSchema(UPLOADS_SQL)} ${BUCKET} ${ROW} row('x', 'rejected', 1); row('y', 'ready', 1); row('z', 'uploaded', 1); assert.deepStrictEqual(mod.sweepOrphans(db, makeBucket([]), 1000), { rows: [], objects: [] }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM uploads').get().n, 3);`),
      ],
      hints: ['`DELETE ... RETURNING id` deletes and tells you what it deleted in one statement.', 'Read the remaining keys after the delete, then compare the bucket against them.'],
      explanation: 'Deleting rows before objects is the safe order: if the sweep crashes in between, the leftover objects have no row and the next sweep removes them. The opposite order could leave rows pointing at missing files. Rejected rows are kept on purpose: they are the audit trail of what the scanner refused.',
      skills: ['file-handling', 'background-jobs'],
    }),
    diagramEx({
      slug: 'diagram-direct-upload', title: 'Draw direct-to-storage uploads', tier: 'core',
      prompt: 'Users attach files of up to 200 MB to tasks. **Draw the upload design:** the browser asks the API for an upload grant, the API saves a metadata row before granting, the bytes go straight from the browser to storage (never through the API), a worker scans each new object and marks its row, and a sweeper removes expired pending rows and orphaned objects. One part does not belong.',
      parts: [['web', 'client', 'Browser'], ['api', 'service', 'Uploads API', 2], ['meta', 'db', 'Uploads DB (metadata rows)'], ['bucket', 'db', 'Object storage bucket'],
        ['events', 'queue', 'Scan jobs'], ['scanner', 'worker', 'Scan worker'], ['sweeper', 'worker', 'Orphan sweeper'], ['proxy', 'service', 'Upload proxy that streams bytes through the API']],
      constraints: [
        { rule: 'edge', from: 'web', to: 'api', label: 'The browser asks the API for an upload grant' },
        { rule: 'edge', from: 'api', to: 'meta', mode: 'sync', label: 'The API saves the metadata row before granting' },
        { rule: 'edge', from: 'web', to: 'bucket', label: 'The browser sends the bytes straight to storage' },
        { rule: 'noEdge', from: 'api', to: 'bucket', label: 'The API never carries the bytes' },
        { rule: 'edge', from: 'events', to: 'scanner', mode: 'async', label: 'A worker picks up each new upload' },
        { rule: 'edge', from: 'scanner', to: 'bucket', label: 'The scanner reads the stored bytes' },
        { rule: 'edge', from: 'scanner', to: 'meta', label: 'The scanner marks the row ready or rejected' },
        { rule: 'edge', from: 'sweeper', to: 'bucket', label: 'The sweeper deletes orphaned objects' },
        { rule: 'absent', node: 'proxy', label: 'No upload proxy in front of storage' },
        { rule: 'acyclicSync' },
      ],
      reference: { elements: ['web', 'api', 'meta', 'bucket', 'events', 'scanner', 'sweeper'], flows: [
        ['web', 'api', 'sync', 'POST /uploads'], ['api', 'meta', 'sync', 'insert pending row'], ['web', 'bucket', 'sync', 'PUT bytes (presigned)'],
        ['bucket', 'events', 'async', 'object created'], ['events', 'scanner', 'async', 'scan job'], ['scanner', 'bucket', 'sync', 'read object'],
        ['scanner', 'meta', 'sync', 'mark ready / rejected'], ['sweeper', 'meta', 'sync', 'delete expired pending'], ['sweeper', 'bucket', 'sync', 'delete orphans']] },
      hints: ['Two arrows leave the browser.', 'Which boxes ever touch the bytes?'],
      explanation: 'The API sits on the control path (who may upload what, where, until when) and storage on the data path. The scan and the sweep are what make that split safe: nothing is served before it is scanned, and nothing is stored without a row for long.',
      skills: ['system-design', 'file-handling'],
    }),
    reviewEx({
      slug: 'review-upload-pr',
      title: 'Review: an "upload avatars" PR',
      prompt: 'A teammate added avatar uploads. Flag each line that is a bug or a security problem and pick its category.',
      before: "app.post('/avatars', requireUser, async (req, res) => {\n  res.status(501).end();\n});",
      after: "app.post('/avatars', requireUser, async (req, res) => {\n  const key = 'avatars/' + req.body.filename;\n  const url = await storage.presignPut({ key, expiresIn: 7 * 24 * 3600 });\n  res.json({ url, publicUrl: 'https://app.example.com/files/' + key });\n});\napp.post('/avatars/complete', requireUser, async (req, res) => {\n  await db.run('UPDATE users SET avatar = ? WHERE id = ?', req.body.key, req.user.id);\n  res.status(204).end();\n});",
      issues: [
        { match: "'avatars/' + req.body.filename", category: 'security', note: 'The client picks the key: one user can overwrite another\'s avatar or use `../`. Generate `avatars/<userId>/<random id>`.' },
        { match: 'expiresIn: 7 * 24 * 3600', category: 'security', note: 'A grant valid for a week, with no type or size limit in it, lets anyone holding the URL upload anything for days. Use minutes, and sign the content type and the maximum size.' },
        { match: "publicUrl: 'https://app.example.com/files/'", category: 'security', note: 'Files are served from the app\'s own origin before any scan: an uploaded HTML file becomes stored XSS. Serve scanned files from a separate domain or with signed GETs.' },
        { match: "UPDATE users SET avatar = ? WHERE id = ?", category: 'bug', note: 'Any key the client sends becomes their avatar, including someone else\'s file, and there is no metadata row to check it against. Record the upload first and accept only the id of the user\'s own scanned upload.' },
      ],
      explanation: 'Every flaw is the client deciding something the server must decide: the key, the limits, when a file is safe, and which file belongs to whom.',
      skills: ['security', 'file-handling'],
    }),
    writtenEx({
      slug: 'explain-direct-upload',
      title: 'Explain: direct-to-storage uploads',
      tier: 'core',
      difficulty: 2,
      starter: '',
      prompt: 'In 2–3 sentences, explain how a direct-to-storage upload works, why the metadata row is written before the URL is handed out, and what the scan and the sweeper are for.',
      solution: 'The API checks the user and limits, inserts a pending row, and returns a short-lived presigned URL for a server-chosen key; the browser sends the bytes straight to storage. The row gives every object an owner and a state first, so the scan can mark it ready before anyone downloads it, and a sweeper can delete expired rows and orphaned objects.',
      rubric: [
        { id: 'flow', label: 'Describes the grant (presigned URL, server-chosen key, short expiry) and the browser uploading directly to storage.' },
        { id: 'row-first', label: 'Says the row comes first so every object has an owner, tenant and state.' },
        { id: 'why-scan-sweep', label: 'Says the scan gates serving (uploaded is not safe) and the sweeper removes orphans, so storage stays clean and safe.' },
      ],
      hints: ['What would the sweeper compare against if there were no rows?'],
      explanation: 'Direct uploads split the control path from the data path. The row, the scan and the sweep are the parts that keep that split honest.',
      skills: ['system-design', 'file-handling'],
    }),
  ]
);

export default directUploads;
