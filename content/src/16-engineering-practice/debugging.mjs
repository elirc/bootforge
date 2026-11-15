import { codeEx, quiz, code } from '../_lib.mjs';
import { ref } from './_shared.mjs';

export const scenarios = `
### More tickets in other domains

After the two warm tickets, four more reports come from different systems: a billing calculator that charges tax on the wrong base, an auth session check with boundary and mutation bugs, an upload validator that trusts a double extension, and a notification digest that deduplicates by the wrong identity. Each one has a different failure mode, so a fix copied from an earlier ticket will not pass. For every ticket, write down the reproduction (input, observed, expected) before you edit anything.
`;

export const warmup = quiz({
  slug: 'quiz-reproduction-first',
  title: 'What closes a ticket?',
  prompt: 'Ticket: "Setting stock to 0 does nothing." You change one line and the reporter\'s exact request now works. What is the strongest evidence that the ticket is fixed?',
  options: [
    'The reporter\'s exact request now returns the right result, and the change is so small that no neighbouring case could have been affected',
    'A test reproducing the report now passes, AND tests for neighbouring cases (omitted fields, invalid values, unchanged inputs) still pass',
    'The code coverage percentage went up',
    'The function is shorter than before',
  ],
  answer: 1,
  skills: ['testing'],
  hints: ['A one-line change can fix the report and break a sibling case.'],
  explanation: 'A repaired symptom is necessary but not sufficient. The reproduction proves the reported path, and the neighbouring cases prove you did not trade one bug for another, such as accepting negative stock or mutating the cached item. Coverage and line count do not say whether wrong outcomes would be noticed.',
});

export const exercises = [
  codeEx({
    slug: 'invoice-total', title: 'Ticket: discounted invoices are over-taxed', format: 'debugging', skills: ['data-transformation', 'data-integrity'], reviewOf: ref('debugging', 'zero-stock'),
    prompt: code`
      Ticket #231: invoices with a discount charge tax on the full subtotal. A second report: a one-line invoice renders its subtotal as "[object Object]".
      Repair exported totalInvoice(lines, rates). lines is an array of { sku, unitCents, qty }; rates is { discountBps, taxBps } (basis points: 100 bps = 1%).
      All money is integer cents. subtotal = sum of unitCents * qty (an empty array is a valid zero invoice).
      discount = Math.round(subtotal * discountBps / 10000). tax = Math.round((subtotal - discount) * taxBps / 10000).
      total = subtotal - discount + tax. Return { subtotal, discount, tax, total }.
      Validation: unitCents is a nonnegative safe integer, qty is a positive safe integer, and both rates are safe integers from 0 to 10000. Anything else throws Error.
      Never mutate the inputs.
    `,
    starter: code`
      export function totalInvoice(lines, rates) {
        const subtotal = lines.reduce((sum, line) => sum + line.unitCents * line.qty);
        const tax = Math.round(subtotal * rates.taxBps / 10000);
        const discount = Math.round(subtotal * rates.discountBps / 10000);
        return { subtotal, discount, tax, total: subtotal - discount + tax };
      }
    `,
    solution: code`
      const isInt = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;

      export function totalInvoice(lines, rates) {
        if (!Array.isArray(lines)) throw new Error('lines must be an array');
        if (!rates || !isInt(rates.discountBps, 0, 10000) || !isInt(rates.taxBps, 0, 10000)) throw new Error('invalid rates');
        let subtotal = 0;
        for (const line of lines) {
          if (!line || !isInt(line.unitCents, 0) || !isInt(line.qty, 1)) throw new Error('invalid line');
          subtotal += line.unitCents * line.qty;
        }
        const discount = Math.round(subtotal * rates.discountBps / 10000);
        const tax = Math.round((subtotal - discount) * rates.taxBps / 10000);
        return { subtotal, discount, tax, total: subtotal - discount + tax };
      }
    `,
    tests: [
      { name: 'tax is charged after the discount', input: {"lines":[{"sku":"a","unitCents":1999,"qty":3},{"sku":"b","unitCents":500,"qty":1}],"rates":{"discountBps":1000,"taxBps":825}}, code: `assert.equal(typeof mod.totalInvoice, 'function', 'export totalInvoice'); const lines=[{sku:'a',unitCents:1999,qty:3},{sku:'b',unitCents:500,qty:1}]; const rates={discountBps:1000,taxBps:825}; const before=structuredClone([lines,rates]); assert.deepStrictEqual(mod.totalInvoice(lines,rates),{subtotal:6497,discount:650,tax:482,total:6329}); assert.deepStrictEqual([lines,rates],before);` },
      { name: 'one-line and empty invoices are numbers', input: {"cases":[{"lines":[{"sku":"x","unitCents":1000,"qty":2}],"rates":{"discountBps":0,"taxBps":0}},{"lines":[],"rates":{"discountBps":500,"taxBps":2000}}]}, code: `assert.deepStrictEqual(mod.totalInvoice([{sku:'x',unitCents:1000,qty:2}],{discountBps:0,taxBps:0}),{subtotal:2000,discount:0,tax:0,total:2000}); assert.deepStrictEqual(mod.totalInvoice([],{discountBps:500,taxBps:2000}),{subtotal:0,discount:0,tax:0,total:0}); assert.deepStrictEqual(mod.totalInvoice([{sku:'y',unitCents:333,qty:1}],{discountBps:10000,taxBps:1000}),{subtotal:333,discount:333,tax:0,total:0});` },
      { name: 'invalid lines and rates throw', input: {"invalid":["qty 0","qty 1.5","unitCents -1","unitCents string","discountBps 10001","taxBps -1","taxBps 7.5","rates missing"]}, code: `const ok={discountBps:0,taxBps:0}; const line=(o)=>[{sku:'a',unitCents:100,qty:1,...o}]; for (const [l,r] of [[line({qty:0}),ok],[line({qty:1.5}),ok],[line({unitCents:-1}),ok],[line({unitCents:'100'}),ok],[line({}),{discountBps:10001,taxBps:0}],[line({}),{discountBps:0,taxBps:-1}],[line({}),{discountBps:0,taxBps:7.5}],[line({}),undefined]]) assert.throws(()=>mod.totalInvoice(l,r), Error);` },
    ],
    hints: ['reduce without an initial value starts from the first ELEMENT, which is an object here.', 'Compute the discount first; the tax base is subtotal minus discount.', 'Validate each line with Number.isSafeInteger plus a range check before summing.'],
    explanation: 'Two independent defects produced the two reports: reduce started from a line object instead of 0, and the tax base ignored the discount. Integer cents and a single rounding per amount keep the totals reproducible. The validation tests protect the contract so a later "fix" cannot quietly accept fractional quantities.',
  }),
  codeEx({
    slug: 'session-expiry', title: 'Ticket: expired and revoked sessions still work', format: 'debugging', skills: ['tokens', 'data-integrity'], reviewOf: ref('debugging', 'reopen-task'),
    prompt: code`
      Ticket #245: a session revoked at timestamp 0 (a test fixture) still authenticates, a session works for 1 ms past its expiry,
      and idle sessions never time out. A third report: every request extends the absolute expiry, so sessions never end.
      Repair exported checkSession(session, now). now is an injected millisecond clock value; never read the real clock.
      session is { id, userId, expiresAt, lastSeenAt, idleMs, revokedAt }. revokedAt null or undefined means active; any number (including 0) means revoked.
      Check in this order and return the first failure: revoked -> { ok: false, reason: 'revoked' };
      now >= expiresAt -> { ok: false, reason: 'expired' }; now - lastSeenAt >= idleMs -> { ok: false, reason: 'idle' }.
      Otherwise return { ok: true, session: next } where next is a NEW object equal to session with lastSeenAt = now. expiresAt never changes.
      Never mutate the input session.
    `,
    starter: code`
      export function checkSession(session, now) {
        if (session.revokedAt) return { ok: false, reason: 'revoked' };
        if (now > session.expiresAt) return { ok: false, reason: 'expired' };
        session.lastSeenAt = now;
        session.expiresAt = now + session.idleMs;
        return { ok: true, session };
      }
    `,
    solution: code`
      export function checkSession(session, now) {
        if (session.revokedAt !== null && session.revokedAt !== undefined) return { ok: false, reason: 'revoked' };
        if (now >= session.expiresAt) return { ok: false, reason: 'expired' };
        if (now - session.lastSeenAt >= session.idleMs) return { ok: false, reason: 'idle' };
        return { ok: true, session: { ...session, lastSeenAt: now } };
      }
    `,
    tests: [
      { name: 'an active session is touched without mutation or extension', input: {"session":{"id":"s1","userId":7,"expiresAt":10000,"lastSeenAt":1000,"idleMs":3000,"revokedAt":null},"now":2500}, code: `assert.equal(typeof mod.checkSession, 'function', 'export checkSession'); const s={id:'s1',userId:7,expiresAt:10000,lastSeenAt:1000,idleMs:3000,revokedAt:null}; const before=structuredClone(s); const r=mod.checkSession(s,2500); assert.deepStrictEqual(r,{ok:true,session:{...before,lastSeenAt:2500}}); assert.notStrictEqual(r.session,s); assert.deepStrictEqual(s,before);` },
      { name: 'boundaries: expiry and idle are exclusive', input: {"session":{"expiresAt":10000,"lastSeenAt":8000,"idleMs":3000},"nows":[9999,10000,10999]}, code: `const s={id:'s',userId:1,expiresAt:10000,lastSeenAt:8000,idleMs:3000}; assert.equal(mod.checkSession(s,9999).ok,true); assert.deepStrictEqual(mod.checkSession(s,10000),{ok:false,reason:'expired'}); const idle={id:'i',userId:1,expiresAt:99999,lastSeenAt:1000,idleMs:3000,revokedAt:null}; assert.equal(mod.checkSession(idle,3999).ok,true); assert.deepStrictEqual(mod.checkSession(idle,4000),{ok:false,reason:'idle'});` },
      { name: 'revocation at 0 counts and takes precedence', input: {"session":{"expiresAt":5,"lastSeenAt":0,"idleMs":1,"revokedAt":0},"now":100}, code: `const s={id:'r',userId:2,expiresAt:5,lastSeenAt:0,idleMs:1,revokedAt:0}; const before=structuredClone(s); assert.deepStrictEqual(mod.checkSession(s,100),{ok:false,reason:'revoked'}); assert.deepStrictEqual(mod.checkSession({...s,revokedAt:undefined},100),{ok:false,reason:'expired'}); assert.deepStrictEqual(mod.checkSession({...s,revokedAt:null,expiresAt:1000},100),{ok:false,reason:'idle'}); assert.deepStrictEqual(s,before);` },
      { name: 'repeated touches never extend the absolute expiry', input: {"session":{"expiresAt":5000,"lastSeenAt":0,"idleMs":2000},"touches":[1500,3000,4500,5000]}, code: `let s={id:'t',userId:3,expiresAt:5000,lastSeenAt:0,idleMs:2000,revokedAt:null}; for (const now of [1500,3000,4500]) { const r=mod.checkSession(s,now); assert.equal(r.ok,true); assert.equal(r.session.expiresAt,5000); s=r.session; } assert.deepStrictEqual(mod.checkSession(s,5000),{ok:false,reason:'expired'});` },
    ],
    hints: ['A truthiness check treats 0 as "not revoked". Compare against null and undefined instead.', 'The ticket names two boundaries; decide whether equality means expired.', 'Return a spread copy with only lastSeenAt changed.'],
    explanation: 'Session checks fail open when absence is confused with falsiness, when boundaries are inclusive in the wrong direction, or when an idle refresh also slides the absolute lifetime. An injected clock makes every boundary testable to the millisecond. Returning a new session object keeps a shared cache from being rewritten by a read path.',
  }),
  codeEx({
    slug: 'upload-metadata', title: 'Ticket: "invoice.pdf.exe" passed the upload check', format: 'debugging', skills: ['crud-validation', 'injection-defense'], reviewOf: ref('debugging', 'reopen-task'),
    prompt: code`
      Ticket #262: an attachment named "invoice.pdf.exe" was accepted, a client-supplied path "../../avatar.png" was stored as the name,
      and "Q3.PDF" was rejected. Repair exported sanitizeUpload(meta), where meta is { filename, mime, size } from an untrusted client.
      - filename must be a string. name = the part after the last "/" or "\\", trimmed. It must be nonempty and must not start with ".".
      - ext = the text after the LAST "." in name, lowercased. A name without a dot (or only a leading dot) is invalid.
      - Allowed: png -> image/png, jpg and jpeg -> image/jpeg, pdf -> application/pdf.
      - meta.mime, trimmed and lowercased, must equal the type for ext. Return that canonical lowercase type.
      - size must be a safe integer from 1 to 5000000 inclusive.
      Return { name, ext, mime, size } (name keeps its original letter case). Anything invalid throws Error.
    `,
    starter: code`
      const ALLOWED = ['.png', '.jpg', '.jpeg', '.pdf'];

      export function sanitizeUpload(meta) {
        if (!ALLOWED.some((e) => meta.filename.includes(e))) throw new Error('bad type');
        if (meta.size > 5000000) throw new Error('too large');
        const ext = meta.filename.split('.')[1];
        return { name: meta.filename, ext, mime: meta.mime, size: meta.size };
      }
    `,
    solution: code`
      const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', pdf: 'application/pdf' };

      export function sanitizeUpload(meta) {
        if (!meta || typeof meta.filename !== 'string') throw new Error('filename required');
        const name = meta.filename.split(/[\\\\/]/).pop().trim();
        if (!name || name.startsWith('.')) throw new Error('invalid filename');
        const dot = name.lastIndexOf('.');
        if (dot <= 0) throw new Error('missing extension');
        const ext = name.slice(dot + 1).toLowerCase();
        if (!Object.hasOwn(TYPES, ext)) throw new Error('unsupported type');
        if (typeof meta.mime !== 'string' || meta.mime.trim().toLowerCase() !== TYPES[ext]) throw new Error('mime mismatch');
        if (!Number.isSafeInteger(meta.size) || meta.size < 1 || meta.size > 5000000) throw new Error('invalid size');
        return { name, ext, mime: TYPES[ext], size: meta.size };
      }
    `,
    tests: [
      { name: 'uppercase extensions and paths are normalized', input: {"uploads":[{"filename":"reports/Q3 Summary.PDF","mime":"Application/PDF ","size":1200},{"filename":"..\\..\\avatar.png","mime":"image/png","size":5000000},{"filename":"photo.v2.jpeg","mime":"image/jpeg","size":1}]}, code: `assert.equal(typeof mod.sanitizeUpload, 'function', 'export sanitizeUpload'); assert.deepStrictEqual(mod.sanitizeUpload({filename:'reports/Q3 Summary.PDF',mime:'Application/PDF ',size:1200}),{name:'Q3 Summary.PDF',ext:'pdf',mime:'application/pdf',size:1200}); assert.deepStrictEqual(mod.sanitizeUpload({filename:'..\\\\..\\\\avatar.png',mime:'image/png',size:5000000}),{name:'avatar.png',ext:'png',mime:'image/png',size:5000000}); assert.deepStrictEqual(mod.sanitizeUpload({filename:'photo.v2.jpeg',mime:'image/jpeg',size:1}),{name:'photo.v2.jpeg',ext:'jpeg',mime:'image/jpeg',size:1});` },
      { name: 'double extensions, hidden files, and missing names are rejected', input: {"filenames":["invoice.pdf.exe",".png","noext","dir/","   ",42]}, code: `for (const filename of ['invoice.pdf.exe','.png','noext','dir/','   ',42]) assert.throws(()=>mod.sanitizeUpload({filename,mime:'application/pdf',size:10}), Error, String(filename));` },
      { name: 'mime mismatches and bad sizes are rejected', input: {"cases":["png declared image/jpeg","pdf size 0","pdf size 5000001","pdf size 1.5","pdf size string","jpg mime missing"]}, code: `for (const meta of [{filename:'a.png',mime:'image/jpeg',size:10},{filename:'a.pdf',mime:'application/pdf',size:0},{filename:'a.pdf',mime:'application/pdf',size:5000001},{filename:'a.pdf',mime:'application/pdf',size:1.5},{filename:'a.pdf',mime:'application/pdf',size:'10'},{filename:'a.jpg',size:10}]) assert.throws(()=>mod.sanitizeUpload(meta), Error, JSON.stringify(meta));` },
    ],
    hints: ['includes(".pdf") is true for "invoice.pdf.exe". Which dot actually decides the type?', 'Strip directories first (both slash styles), then take the text after lastIndexOf(".").', 'Check the declared mime against a lookup from the extension, and range-check size with Number.isSafeInteger.'],
    explanation: 'Substring checks answer "does this text appear anywhere", not "what type is this file". Taking the basename removes client-controlled directories, the last extension decides the type, and the declared mime must agree with it. The tests cover the reported double extension plus siblings, such as hidden files and size boundaries, that a narrow fix would miss.',
  }),
  codeEx({
    slug: 'notification-digest', title: 'Ticket: the daily digest drops and leaks notifications', format: 'debugging', skills: ['data-transformation', 'data-integrity'], reviewOf: ref('debugging', 'invoice-total'),
    prompt: code`
      Ticket #279: the daily digest shows other users' notifications, hides a second "New comment" from a different thread,
      and the event log is reordered after a digest is built. Ties also appear in random-looking order.
      Repair exported buildDigest(events, userId, prefs, limit). Each event is { id, userId, kind, at, text }; prefs is { muted: [kinds] }.
      Keep events whose userId === userId and whose kind is not muted. The queue delivers at least once, so the same id may appear twice:
      keep only the first occurrence of each id. Different ids with identical text are DIFFERENT notifications.
      Sort by at ascending, ties by id ascending (string comparison). Return at most limit events in a NEW array; never mutate events.
    `,
    starter: code`
      export function buildDigest(events, userId, prefs, limit) {
        const seen = new Set();
        return events
          .sort((a, b) => a.at - b.at)
          .filter((e) => !prefs.muted.includes(e.kind))
          .filter((e) => (seen.has(e.text) ? false : seen.add(e.text)))
          .slice(0, limit);
      }
    `,
    solution: code`
      export function buildDigest(events, userId, prefs, limit) {
        const muted = new Set(prefs.muted);
        const seen = new Set();
        const mine = [];
        for (const e of events) {
          if (e.userId !== userId || muted.has(e.kind) || seen.has(e.id)) continue;
          seen.add(e.id);
          mine.push(e);
        }
        mine.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
        return mine.slice(0, limit);
      }
    `,
    tests: [
      { name: 'filters, dedupes by id, and sorts with a tie-break', input: {"userId":"u1","muted":["marketing"],"limit":10}, code: `assert.equal(typeof mod.buildDigest, 'function', 'export buildDigest'); const events=[{id:'n3',userId:'u1',kind:'comment',at:20,text:'New comment'},{id:'n1',userId:'u1',kind:'mention',at:10,text:'You were mentioned'},{id:'n9',userId:'u2',kind:'comment',at:5,text:'Other user'},{id:'n3',userId:'u1',kind:'comment',at:20,text:'New comment'},{id:'n2',userId:'u1',kind:'comment',at:20,text:'New comment'},{id:'n4',userId:'u1',kind:'marketing',at:1,text:'Sale'}]; const before=structuredClone(events); assert.deepStrictEqual(mod.buildDigest(events,'u1',{muted:['marketing']},10).map(e=>e.id),['n1','n2','n3']); assert.deepStrictEqual(events,before); assert.deepStrictEqual(mod.buildDigest(events,'u1',{muted:['marketing']},2).map(e=>e.id),['n1','n2']); assert.deepStrictEqual(mod.buildDigest(events,'u2',{muted:[]},10).map(e=>e.id),['n9']);` },
      { name: 'muting nothing, empty input, and a fresh array', input: {"cases":["no mutes","empty events"]}, code: `const events=[{id:'b',userId:'u',kind:'marketing',at:3,text:'x'},{id:'a',userId:'u',kind:'comment',at:3,text:'x'}]; const out=mod.buildDigest(events,'u',{muted:[]},5); assert.deepStrictEqual(out.map(e=>e.id),['a','b']); assert.notStrictEqual(out,events); assert.deepStrictEqual(events.map(e=>e.id),['b','a']); assert.deepStrictEqual(mod.buildDigest([],'u',{muted:[]},5),[]);` },
      { name: 'a redelivered id keeps its first copy, and limit 0 returns nothing', input: {"cases":["same id, different text","limit 0"]}, code: `const ev=[{id:'x',userId:'u',kind:'comment',at:2,text:'first copy'},{id:'y',userId:'u',kind:'comment',at:3,text:'other'},{id:'x',userId:'u',kind:'comment',at:1,text:'second copy'}]; assert.deepStrictEqual(mod.buildDigest(ev,'u',{muted:[]},5).map(e=>e.text),['first copy','other']); assert.deepStrictEqual(mod.buildDigest(ev,'u',{muted:[]},0),[]);` },
    ],
    hints: ['Array.prototype.sort sorts in place; filter into a new array first.', 'The duplicate-delivery identity is the event id, not its text.', 'Add a secondary comparison on id when at is equal, and filter by userId.'],
    explanation: 'Four defects hid behind one function: sorting the caller\'s array in place, missing the user filter, deduplicating by display text, and relying on input order for ties. Building a new list first and then sorting it keeps the event log intact. A deterministic tie-break makes the digest reproducible, which is what lets a regression test pin it down.',
  }),
];
