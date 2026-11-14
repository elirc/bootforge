import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { compileQuiz } from '../_ts.mjs';
import { pureFnEx } from '../_crud.mjs';
import { withExplain } from './explain.mjs';
import unknownLesson from './unknown-and-any.mjs';

// Core items (wave 15, A-04): untyped starter, `typeTests` (Expect<Equal> + @ts-expect-error) and forbid any/as.
// `pure: true` deep-freezes every case's inputs.
const tsFn = (p) =>
  (p.pure ? pureFnEx : fnEx)({
    slug: p.slug,
    skills: p.skills,
    reviewOf: p.reviewOf,
    title: p.title ?? p.fn,
    prompt: p.prompt ?? `Export a function \`${p.sig}\` that ${p.desc}.`,
    fn: p.fn,
    cases: p.cases,
    difficulty: p.difficulty ?? 2,
    language: 'ts',
    starter: p.starter,
    solution: p.sol,
    hints: p.hints,
    explanation: p.why,
    tier: p.tier,
    typeTests: p.typeTests,
    forbid: p.forbid,
  });

const NO_ESCAPE = ['any', 'as'];

// ---------- Lesson: union-types ----------

const unionsLesson = lesson(
  'union-types',
  'Union Types',
  `
## Either this or that

A **union type** says a value is one of several possibilities: \`string | number\` is "a string OR a number". Unions model reality — ids that arrive as either kind, fields that may be null, statuses from a fixed menu:

\`\`\`ts
function formatId(id: string | number): string {
  return '#' + id;              // ok: both sides support string concatenation
}

type Status = 'pending' | 'active' | 'done';   // a LITERAL union
function isFinished(s: Status): boolean {
  return s === 'done';
}
isFinished('done');     // ✓
isFinished('finished'); // ✗ compile error — not one of the three words
\`\`\`

Line by line: with \`id: string | number\`, you may only do things valid for **every** member of the union — concatenation works for both, but \`id.toUpperCase()\` is an error (numbers can't). The literal union \`Status\` is even stricter: not "any string" but exactly those three spellings. This is the single highest-value TypeScript feature for CRUD apps — status fields, roles, and sort orders stop being stringly-typed guesswork, and a typo like \`'finished'\` dies at compile time.

To use member-specific operations you must **narrow** the union first (next lesson) — check which member you actually have.

### Common mistakes

- Typing a status as \`string\` when the real values are a known menu — you throw away the checking.
- Expecting \`string | number\` to let you call string methods — only common operations are allowed before narrowing.
- Writing \`'pending' || 'active'\` in a type position (that's value syntax; unions use \`|\`).
`,
  [
    compileQuiz({
      slug: 'compile-string-into-union',
      title: 'Will it compile? A string from the URL',
      code: code`
        type Status = 'pending' | 'active' | 'done';
        function setStatus(s: Status): Status { return s; }
        const fromUrl: string = 'active';
        export const next = setStatus(fromUrl);
      `,
      answer: 2345,
      line: 4,
      choices: [
        { code: 2345, text: 'Line 4: `string` does not fit `Status`.' },
        { code: 2322, text: "Line 3: `'active'` cannot be stored in a `string`." },
        { code: 2366, text: "Line 2: `setStatus` lacks a return for `'done'`." },
      ],
      explanation:
        "Assignability runs from specific to general: `'active'` fits in a `string`, but a value typed `string` could be anything, so it cannot be passed where only three literals are allowed. A value from a URL or a form has to be checked against the menu (narrowed) before it can be treated as a `Status`.",
    }),
    quiz({
      slug: 'quiz-union-syntax',
      prompt: 'Which annotation accepts either a string or a number?',
      options: ['`id: string | number`', '`id: string || number`', '`id: string & number`', '`id: [string, number]`'],
      answer: 0,
      explanation:
        'The single pipe `|` builds union types. `||` is runtime-or (value syntax), `&` is an intersection ("both at once" — for primitives, an impossible type), and the bracket form is a tuple containing one of each.',
    }),
    quiz({
      slug: 'quiz-union-operations',
      skills: ['type-narrowing'],
      prompt: 'Given `x: string | number`, why is `x.toUpperCase()` a compile error?',
      options: [
        'A union value allows no method calls at all',
        'A number has no `toUpperCase` method',
        '`toUpperCase` is deprecated in strict mode',
        'It is not an error: the call compiles',
      ],
      answer: 1,
      explanation:
        'The compiler must assume x could be either member at this point, so only the intersection of their capabilities is safe. To use string-only methods you first prove x is a string (`typeof x === "string"`) — which is exactly what narrowing means.',
    }),
    quiz({
      slug: 'quiz-literal-union',
      prompt: "What is the difference between `role: string` and `role: 'admin' | 'editor' | 'viewer'`?",
      options: [
        'Only speed: literal unions compile to faster code',
        "A typo like `'admni'` no longer compiles",
        'The literal union stores the value as an enum number',
        'The literal union requires a cast at every assignment',
      ],
      answer: 1,
      explanation:
        'Each string literal is its own type, and the union enumerates the legal menu. Every assignment, comparison, and function argument is checked against it — the typo\'d role, the status nobody handles, the sort order "ascending" vs "asc" mismatch: all caught before running.',
    }),
    quiz({
      slug: 'quiz-null-union',
      skills: ['type-narrowing'],
      prompt: 'What does `user: User | null` communicate that `user: User` does not?',
      options: [
        'The user object may be frozen and cannot change',
        'The lookup may find nothing, and callers must check',
        'The user column is nullable in the database schema',
        'Nothing: every type already includes `null`',
      ],
      answer: 1,
      explanation:
        'With strict null checking, `User` means "definitely a user" and `User | null` means "maybe not found" — the single most valuable distinction in CRUD code. `findUser(id).name` is a compile error until you handle the null branch; the billion-dollar null crash becomes a red squiggle.',
    }),
    quiz({
      slug: 'quiz-union-assignability',
      prompt: "With `type Status = 'pending' | 'active' | 'done'`, is `const s: Status = 'done'` legal? Is `const t: string = s`? Is `const u: Status = someString` (where someString: string)?",
      difficulty: 2,
      options: [
        'Yes, yes, yes: all three are strings',
        'Yes, yes, no',
        'Yes, no, no: only the first is legal',
        'Yes, no, yes: `string` and `Status` are the same type',
      ],
      answer: 1,
      explanation:
        "Assignability flows from specific to general: the literal 'done' is a Status; every Status is a string. The reverse — any string into Status — is exactly the unsafe direction, because the string might be 'bananas'. That is why values entering from outside must be validated (checked against the menu) before being treated as Status.",
    }),
    outputEx({
      slug: 'output-union-null-chain',
      skills: ['type-narrowing'],
      language: 'ts',
      difficulty: 2,
      code: code`
        function label(nickname: string | null, username: string): string {
          return nickname ?? username;
        }
        console.log(label('Ace', 'ada42'));
        console.log(label(null, 'ada42'));
        console.log(label('', 'ada42') + '!');
      `,
      hints: ['?? only replaces null/undefined — look closely at the third call.'],
      explanation:
        "'Ace' passes through, null falls back to 'ada42', and the empty string — being neither null nor undefined — is KEPT, so the last line prints just '!'. `??` applied to `string | null` collapses the type to string, and its value behavior matches: only the null member is replaced.",
    }),
    outputEx({
      slug: 'output-union-format',
      skills: ['type-narrowing'],
      language: 'ts',
      code: code`
        function formatId(id: string | number): string {
          return '#' + id;
        }
        console.log(formatId(42));
        console.log(formatId('a7f'));
        type Status = 'pending' | 'done';
        const current: Status = 'pending';
        console.log(current === 'done' ? 'finished' : 'in progress');
      `,
      explanation:
        "Concatenation stringifies either member: '#42' and '#a7f'. The literal-union variable holds 'pending', so the ternary prints 'in progress'. At runtime nothing remains of the union — just strings and a comparison.",
    }),
    outputEx({
      slug: 'output-union-map',
      language: 'ts',
      difficulty: 2,
      code: code`
        type Level = 'low' | 'medium' | 'high';
        function rank(level: Level): number {
          if (level === 'low') return 1;
          if (level === 'medium') return 2;
          return 3;
        }
        const levels: Level[] = ['high', 'low', 'medium'];
        console.log(levels.map(rank).join(','));
        console.log(rank('high') + rank('high'));
      `,
      hints: ['map each level through rank, then join.'],
      explanation:
        "Each literal maps to its rank: high→3, low→1, medium→2, joining to '3,1,2'; then 3 + 3 = 6. Inside `rank`, after the first two ifs eliminate 'low' and 'medium', the compiler knows only 'high' remains — the bare `return 3` needs no condition.",
    }),
    ...variants(
      [
        {
          slug: 'ts-format-id',
          skills: ['type-narrowing'],
          fn: 'formatId',
          sig: "formatId(id: string | number): string",
          desc: "returns the id prefixed with `'#'` — works for both union members since concatenation stringifies",
          cases: [{ args: [42], expect: '#42' }, { args: ['a7f'], expect: '#a7f' }],
          difficulty: 1,
          starter: 'export function formatId(id: string | number): string {\n  // your code here\n}\n',
          sol: "export function formatId(id: string | number): string {\n  return '#' + id;\n}",
          hints: ['No narrowing needed — + with a string works for both members.'],
          why: 'This is the no-narrowing case: concatenation is valid for every member of the union, so the compiler allows it directly. Unions only force branching when you need member-specific behavior.',
        },
        {
          slug: 'ts-status-label',
          fn: 'statusLabel',
          tier: 'core',
          forbid: NO_ESCAPE,
          prompt:
            "A task is `'pending'`, `'active'` or `'done'`, and nothing else. Export a type `Status` for exactly those three values, and export `statusLabel(s)` mapping each one to its display label: `'pending'` → `'Waiting'`, `'active'` → `'In progress'`, `'done'` → `'Complete'`. The starter has no types; a misspelled status must not compile. No `any`, no `as`.",
          cases: [
            { args: ['pending'], expect: 'Waiting' },
            { args: ['active'], expect: 'In progress' },
            { args: ['done'], expect: 'Complete' },
          ],
          starter: 'export type Status = unknown; // replace with the three statuses\n\nexport function statusLabel(s) {\n  // your code here\n}\n',
          typeTests: code`
            // test: Status is exactly the three literals
            const status: Expect<Equal<mod.Status, 'pending' | 'active' | 'done'>> = true;
            // test: statusLabel takes a Status and returns a string
            const params: Expect<Equal<Parameters<typeof mod.statusLabel>, [s: mod.Status]>> = true;
            const result: Expect<Equal<ReturnType<typeof mod.statusLabel>, string>> = true;
            // test: a misspelled status does not compile
            // @ts-expect-error
            mod.statusLabel('actve');
          `,
          sol: code`
            export type Status = 'pending' | 'active' | 'done';

            export function statusLabel(s: Status): string {
              if (s === 'pending') return 'Waiting';
              if (s === 'active') return 'In progress';
              return 'Complete';
            }
          `,
          hints: ['Three branches; after eliminating two literals, the third is certain.'],
          why: 'The parameter type IS the spec: no status outside the three can arrive, so the final `return` safely handles the only remaining literal. When a fourth status is added to the union later, this function keeps compiling but silently mislabels it — which is why the next lessons introduce exhaustive mappings.',
        },
        {
          slug: 'ts-priority-rank',
          fn: 'priorityRank',
          sig: "priorityRank(p: 'low' | 'medium' | 'high'): number",
          desc: 'returns 1 for low, 2 for medium, 3 for high',
          cases: [
            { args: ['low'], expect: 1 },
            { args: ['medium'], expect: 2 },
            { args: ['high'], expect: 3 },
          ],
          starter: "export function priorityRank(p: 'low' | 'medium' | 'high'): number {\n  // your code here\n}\n",
          sol: code`
            export function priorityRank(p: 'low' | 'medium' | 'high'): number {
              const ranks = { low: 1, medium: 2, high: 3 };
              return ranks[p];
            }
          `,
          hints: ['A lookup object indexed by the literal is cleaner than an if-chain.'],
          why: 'The lookup-object version has a hidden safety property: because `p` can only be one of the three literals, `ranks[p]` can never be undefined — the compiler verifies the object covers the union. Converting labels to sortable numbers like this is how "order tasks by priority" is implemented.',
        },
        {
          slug: 'ts-to-cents',
          reviewOf: 'ts-basics/unions-narrowing/union-types/ts-format-cell-challenge',
          skills: ['type-narrowing'],
          fn: 'toCents',
          tier: 'core',
          forbid: NO_ESCAPE,
          prompt:
            'A price arrives either as a number of cents (from JSON) or as a numeric string (from a form). Export `toCents(v)` that parses strings with `Number.parseInt(v, 10)` and passes numbers through. The starter has no types: type `v` as exactly those two possibilities and the result as a number. No `any`, no `as`.',
          cases: [
            { args: [1999], expect: 1999 },
            { args: ['1999'], expect: 1999 },
            { args: ['0'], expect: 0 },
            { args: ['250'], expect: 250 },
          ],
          starter: 'export function toCents(v) {\n  // your code here\n}\n',
          typeTests: code`
            // test: v is string | number and the result is a number
            const params: Expect<Equal<Parameters<typeof mod.toCents>, [v: string | number]>> = true;
            const result: Expect<Equal<ReturnType<typeof mod.toCents>, number>> = true;
            // test: null and booleans do not compile
            // @ts-expect-error
            mod.toCents(null);
            // @ts-expect-error
            mod.toCents(true);
          `,
          sol: code`
            export function toCents(v: string | number): number {
              if (typeof v === 'string') {
                return Number.parseInt(v, 10);
              }
              return v;
            }
          `,
          hints: ['typeof v === "string" narrows; in the other branch v is already a number.'],
          why: 'A taste of the next lesson: inside the `if`, TypeScript knows `v` is a string (parseInt accepts it); after it, only number remains (returned as-is). Normalizer functions like this sit at boundaries so the rest of the codebase deals in one type, not the union.',
        },
        {
          slug: 'ts-http-label',
          fn: 'httpLabel',
          sig: 'httpLabel(status: 200 | 404 | 500): string',
          desc: "maps the NUMERIC literal union to text: 200 → `'OK'`, 404 → `'Not Found'`, 500 → `'Server Error'`",
          cases: [
            { args: [200], expect: 'OK' },
            { args: [404], expect: 'Not Found' },
            { args: [500], expect: 'Server Error' },
          ],
          starter: 'export function httpLabel(status: 200 | 404 | 500): string {\n  // your code here\n}\n',
          sol: code`
            export function httpLabel(status: 200 | 404 | 500): string {
              if (status === 200) return 'OK';
              if (status === 404) return 'Not Found';
              return 'Server Error';
            }
          `,
          hints: ['Literal unions work with numbers too.'],
          why: 'Literal types aren’t just for strings: `200 | 404 | 500` restricts a number to a menu the same way. An API layer typed with its actual status codes documents itself and rejects `httpLabel(418)` at compile time.',
        },
        {
          slug: 'ts-yes-no-unknown',
          skills: ['type-narrowing'],
          fn: 'triState',
          sig: "triState(v: boolean | 'unknown'): string",
          desc: "returns `'yes'` for `true`, `'no'` for `false`, and `'unknown'` for the literal `'unknown'`",
          cases: [
            { args: [true], expect: 'yes' },
            { args: [false], expect: 'no' },
            { args: ['unknown'], expect: 'unknown' },
          ],
          starter: "export function triState(v: boolean | 'unknown'): string {\n  // your code here\n}\n",
          sol: code`
            export function triState(v: boolean | 'unknown'): string {
              if (v === 'unknown') return 'unknown';
              return v ? 'yes' : 'no';
            }
          `,
          hints: ['Eliminate the string literal first; what remains is a plain boolean.'],
          why: 'Unions can mix kinds — a boolean and a string literal — to model tri-state data honestly, instead of the lying alternatives (null meaning "unknown", or a magic string "false"). Peel off the literal, and the leftover type is a clean boolean.',
        },
        {
          slug: 'ts-first-defined',
          skills: ['type-narrowing'],
          fn: 'firstDefined',
          sig: 'firstDefined(primary: string | null, fallback: string): string',
          desc: 'returns `primary` unless it is `null`, in which case return `fallback`',
          cases: [
            { args: ['hello', 'default'], expect: 'hello' },
            { args: [null, 'default'], expect: 'default' },
            { args: ['', 'default'], expect: '' },
          ],
          starter: 'export function firstDefined(primary: string | null, fallback: string): string {\n  // your code here\n}\n',
          sol: 'export function firstDefined(primary: string | null, fallback: string): string {\n  return primary ?? fallback;\n}',
          hints: ['?? collapses the null member of the union.'],
          why: '`??` is union-aware: applied to `string | null` it produces plain `string`, because the null member is consumed by the fallback. The empty-string test pins why `||` is wrong here — `\'\'` is a real value the caller chose, and only `??` preserves it.',
        },
        {
          slug: 'ts-sort-dir',
          skills: ['immutability'],
          fn: 'applySort',
          sig: "applySort(nums: number[], dir: 'asc' | 'desc'): number[]",
          desc: 'returns a NEW sorted copy — ascending or descending per the literal',
          cases: [
            { args: [[3, 1, 2], 'asc'], expect: [1, 2, 3] },
            { args: [[3, 1, 2], 'desc'], expect: [3, 2, 1] },
          ],
          starter: "export function applySort(nums: number[], dir: 'asc' | 'desc'): number[] {\n  // your code here\n}\n",
          sol: code`
            export function applySort(nums: number[], dir: 'asc' | 'desc'): number[] {
              const copy = [...nums];
              return dir === 'asc' ? copy.sort((a, b) => a - b) : copy.sort((a, b) => b - a);
            }
          `,
          hints: ['Copy first; pick the comparator by comparing dir to one literal.'],
          why: "The `'asc' | 'desc'` parameter is the typed version of the sanitize-sort allowlist from the JavaScript course: instead of validating at runtime that dir is one of two strings, the compiler guarantees it. Runtime validation is still needed where the value ENTERS the system (a query string) — but nowhere after.",
        },
        {
          slug: 'ts-currency-symbol',
          fn: 'currencySymbol',
          sig: "currencySymbol(code: 'usd' | 'eur' | 'gbp'): string",
          desc: "maps the currency literal to its symbol: `'usd'` → `'$'`, `'eur'` → `'€'`, `'gbp'` → `'£'`",
          cases: [
            { args: ['usd'], expect: '$' },
            { args: ['eur'], expect: '€' },
            { args: ['gbp'], expect: '£' },
          ],
          difficulty: 1,
          starter: "export function currencySymbol(code: 'usd' | 'eur' | 'gbp'): string {\n  // your code here\n}\n",
          sol: code`
            export function currencySymbol(code: 'usd' | 'eur' | 'gbp'): string {
              const symbols = { usd: '$', eur: '€', gbp: '£' };
              return symbols[code];
            }
          `,
          hints: ['A three-entry lookup object indexed by the literal.'],
          why: 'Compare with priceLabel from the previous module, which accepted `currency: string` and needed an else-branch for unknowns: the literal union deletes the unknown case entirely. Tightening a string parameter into a menu simplifies the body — fewer possible inputs, less handling.',
        },
        {
          slug: 'ts-byte-multiplier',
          fn: 'toBytes',
          sig: "toBytes(value: number, unit: 'kb' | 'mb' | 'gb'): number",
          desc: 'converts to bytes: kb × 1024, mb × 1024², gb × 1024³',
          cases: [
            { args: [2, 'kb'], expect: 2048 },
            { args: [1, 'mb'], expect: 1048576 },
            { args: [1, 'gb'], expect: 1073741824 },
          ],
          starter: "export function toBytes(value: number, unit: 'kb' | 'mb' | 'gb'): number {\n  // your code here\n}\n",
          sol: code`
            export function toBytes(value: number, unit: 'kb' | 'mb' | 'gb'): number {
              const factors = { kb: 1024, mb: 1024 * 1024, gb: 1024 * 1024 * 1024 };
              return value * factors[unit];
            }
          `,
          hints: ['Lookup the factor, multiply.'],
          why: 'Unit parameters are classic literal-union territory: `unit: string` would accept "KB", "kib", "kilobytes" and silently miss them all in a lookup. The three-literal menu makes the contract exact, and the factors table keeps the magic numbers in one labeled place.',
        },
        {
          slug: 'ts-greet-maybe',
          skills: ['type-narrowing'],
          fn: 'greetUser',
          sig: 'greetUser(name: string | null): string',
          desc: "greets by name, or greets `'guest'` when name is null: `null` → `'Welcome, guest!'`, `'Ada'` → `'Welcome, Ada!'`",
          cases: [
            { args: ['Ada'], expect: 'Welcome, Ada!' },
            { args: [null], expect: 'Welcome, guest!' },
          ],
          difficulty: 1,
          starter: 'export function greetUser(name: string | null): string {\n  // your code here\n}\n',
          sol: "export function greetUser(name: string | null): string {\n  return `Welcome, ${name ?? 'guest'}!`;\n}",
          hints: ['?? inside the template interpolation.'],
          why: 'The `| null` member models "not signed in" honestly, and `??` resolves it inline at the display point. Anonymous-user fallbacks are the most frequent null-union you’ll meet in app code.',
        },
        {
          slug: 'ts-size-label',
          fn: 'sizeLabel',
          sig: "sizeLabel(size: 's' | 'm' | 'l' | 'xl'): string",
          desc: "expands the size code: `'s'` → `'Small'`, `'m'` → `'Medium'`, `'l'` → `'Large'`, `'xl'` → `'Extra Large'`",
          cases: [
            { args: ['s'], expect: 'Small' },
            { args: ['m'], expect: 'Medium' },
            { args: ['l'], expect: 'Large' },
            { args: ['xl'], expect: 'Extra Large' },
          ],
          difficulty: 1,
          starter: "export function sizeLabel(size: 's' | 'm' | 'l' | 'xl'): string {\n  // your code here\n}\n",
          sol: code`
            export function sizeLabel(size: 's' | 'm' | 'l' | 'xl'): string {
              const labels = { s: 'Small', m: 'Medium', l: 'Large', xl: 'Extra Large' };
              return labels[size];
            }
          `,
          hints: ['Lookup object again — four entries this time.'],
          why: 'Code-to-label mappings are everywhere (sizes, countries, locales), and the pattern scales linearly: one table row per literal. Store the short code in the database, expand to the label at the display edge — the union type guards both ends of that journey.',
        },
      ],
      (p) => tsFn(p)
    ),
    codeEx({
      slug: 'ts-union-array',
      skills: ['type-narrowing', 'data-transformation'],
      title: 'Mixed-id lookup',
      language: 'ts',
      prompt:
        "Export `normalizeIds(ids: (string | number)[]): number[]` converting every id to a number (`Number(id)` handles both members), skipping any that produce `NaN`.",
      starter: 'export function normalizeIds(ids: (string | number)[]): number[] {\n  // your code here\n}\n',
      solution: code`
        export function normalizeIds(ids: (string | number)[]): number[] {
          const out: number[] = [];
          for (const id of ids) {
            const n = Number(id);
            if (!Number.isNaN(n)) out.push(n);
          }
          return out;
        }
      `,
      tests: [
        { name: 'exports normalizeIds', code: "assert.equal(typeof mod.normalizeIds, 'function', 'export normalizeIds');" },
        { name: 'mixed input', code: "assert.deepStrictEqual(mod.normalizeIds([1, '2', 3, '4']), [1, 2, 3, 4]);" },
        { name: 'skips unparseable', code: "assert.deepStrictEqual(mod.normalizeIds(['7', 'abc', 9]), [7, 9]);" },
        { name: 'empty', code: 'assert.deepStrictEqual(mod.normalizeIds([]), []);' },
      ],
      hints: [
        'The parentheses matter: (string | number)[] is an array of either; string | number[] would be "a string, or an array of numbers".',
        'Number() converts both members; validate with Number.isNaN before keeping.',
      ],
      explanation:
        'Note the precedence trap called out in the hint — `(string | number)[]` vs `string | number[]` are wildly different types, and the parentheses are load-bearing. The body is a normalize-and-validate pipeline: convert each member uniformly, then filter out failures, producing the clean `number[]` the rest of the app wants.',
    }),
    codeEx({
      slug: 'ts-format-cell-challenge',
      skills: ['type-narrowing'],
      title: 'Challenge: spreadsheet cell',
      language: 'ts',
      difficulty: 3,
      prompt: code`
        Export \`formatCell(value: string | number | boolean | null): string\` for rendering a table cell:
        - \`null\` → \`'—'\` (an em dash)
        - booleans → \`'yes'\` / \`'no'\`
        - numbers → the number with \`toFixed(2)\`
        - strings → unchanged
        Check the cases in an order that narrows correctly (null first!).
      `,
      starter: 'export function formatCell(value: string | number | boolean | null): string {\n  // your code here\n}\n',
      solution: code`
        export function formatCell(value: string | number | boolean | null): string {
          if (value === null) return '—';
          if (typeof value === 'boolean') return value ? 'yes' : 'no';
          if (typeof value === 'number') return value.toFixed(2);
          return value;
        }
      `,
      tests: [
        { name: 'exports formatCell', code: "assert.equal(typeof mod.formatCell, 'function', 'export formatCell');" },
        { name: 'null → em dash', code: "assert.equal(mod.formatCell(null), '—');" },
        { name: 'booleans', code: "assert.equal(mod.formatCell(true), 'yes'); assert.equal(mod.formatCell(false), 'no');" },
        { name: 'numbers get two decimals', code: "assert.equal(mod.formatCell(3.14159), '3.14'); assert.equal(mod.formatCell(5), '5.00');" },
        { name: 'strings pass through', code: "assert.equal(mod.formatCell('hello'), 'hello'); assert.equal(mod.formatCell(''), '');" },
        { name: 'zero and falsy handled by type, not truthiness', code: "assert.equal(mod.formatCell(0), '0.00');" },
      ],
      hints: [
        'Four branches, one per union member; each check eliminates a member from the remaining type.',
        'null must be checked with === null (typeof null is "object", useless here).',
        'After the first three returns, only string remains — return it bare.',
      ],
      explanation:
        'A four-member union handled by successive elimination: each branch returns for one member, and the compiler tracks what’s left, so the final `return value` is provably a string. The zero test is the design lesson: branching on TYPE (`typeof value === "number"`) treats 0 as a number to format, where truthiness-based code (`value ? ... : "—"`) would wrongly render 0, false, and "" all as the dash.',
    }),
  ]
);

// ---------- Lesson: narrowing ----------

const narrowingLesson = lesson(
  'narrowing',
  'Narrowing',
  `
## Proving which one you have

**Narrowing** is how you unlock member-specific operations on a union: write a runtime check the compiler understands, and inside that branch the type shrinks:

\`\`\`ts
function describe(v: string | number[] | { count: number }): string {
  if (typeof v === 'string') {
    return v.toUpperCase();          // v: string here
  }
  if (Array.isArray(v)) {
    return v.length + ' items';      // v: number[] here
  }
  return v.count + ' counted';       // v: { count: number } — the only one left
}
\`\`\`

Line by line: \`typeof v === 'string'\` is an ordinary runtime check, but TypeScript *understands* it — inside the branch, \`v\` is a plain \`string\`. \`Array.isArray\` narrows to the array member. And after both returns, the compiler has eliminated two of three members, so the last line can use \`.count\` with no check at all. The main narrowing tools:

- \`typeof x === 'string' | 'number' | 'boolean'\` — primitives
- \`Array.isArray(x)\` — arrays
- \`x === null\`, \`x === undefined\` — the empty members
- \`'count' in x\` — discriminating object shapes by property
- Truthiness \`if (x)\` — convenient but dangerous: it also eliminates \`''\` and \`0\`!

### Common mistakes

- \`typeof x === 'object'\` to detect your object member — \`null\` and arrays are also \`'object'\`.
- Truthiness-narrowing \`string | null\` with \`if (s)\` when the empty string is a legitimate value — use \`s !== null\`.
- Narrowing in one statement and using it in another where the compiler can't connect them.
`,
  [
    compileQuiz({
      slug: 'compile-typeof-object-null',
      title: "Will it compile? typeof 'object'",
      code: code`
        export function lengthOf(v: string | string[] | null): number {
          if (typeof v === 'object') return v.length;
          return v.length;
        }
      `,
      answer: 18047,
      line: 2,
      choices: [
        { code: 18047, text: 'Line 2: `v` is possibly `null`.' },
        { code: 2339, text: 'Line 3: `length` does not exist on `string | null`.' },
        { code: 2367, text: "Line 2: `typeof` cannot be compared with `'object'`." },
      ],
      explanation:
        "`typeof null` is `'object'`, so inside the first branch `v` is `string[] | null`, and reading `.length` on a possible `null` is rejected. After that branch only `string` is left, so line 3 is fine. Check `v === null` first (or use `Array.isArray(v)`), and the compiler follows along.",
    }),
    quiz({
      slug: 'quiz-typeof-narrow',
      skills: ['type-narrowing'],
      prompt: "Inside `if (typeof v === 'string') { ... }` where `v: string | number`, what is the type of `v` in the branch — and after the if-block (given the branch returns)?",
      options: [
        '`string | number` in both places',
        '`string` inside; `number` after',
        '`string` inside; `string | number` after',
        '`any` inside, since `typeof` is a runtime check',
      ],
      answer: 1,
      explanation:
        'Narrowing works by elimination along control flow: the branch proves string, and because that branch returns, code after it can only be reached with a number. The compiler performs this flow analysis statement by statement — it is reading your ifs as proofs.',
    }),
    quiz({
      slug: 'quiz-in-operator',
      skills: ['type-narrowing'],
      prompt: "For `v: { radius: number } | { width: number; height: number }`, which check narrows to the circle shape?",
      options: [
        "`typeof v === 'circle'`",
        "`'radius' in v`",
        '`v.radius !== undefined` — allowed before narrowing',
        '`v instanceof Circle`',
      ],
      answer: 1,
      explanation:
        "Both members are plain objects, so `typeof` says 'object' for either; `instanceof` needs classes. The `in` operator asks which properties exist — `'radius' in v` proves the circle member. (Reading `v.radius` before narrowing is itself a compile error: the property doesn't exist on the other member.)",
    }),
    quiz({
      slug: 'quiz-truthiness-trap',
      skills: ['type-narrowing'],
      prompt: 'Narrowing `s: string | null` with `if (s) { ... }` — what is the trap?',
      difficulty: 2,
      options: [
        'None: truthiness removes exactly `null`',
        "`''` is falsy, so it takes the `null` path",
        'The check throws a `TypeError` when `s` is `null`',
        'Inside the branch, `s` is widened to `any`',
      ],
      answer: 1,
      explanation:
        "`if (s)` eliminates null AND `''` (and for numbers, 0 and NaN). Often that’s fine; when the falsy values are real data — an empty draft, a zero quantity — it silently misroutes them. The explicit `!== null` narrows exactly one member and nothing else.",
    }),
    quiz({
      slug: 'quiz-typeof-object-trap',
      skills: ['type-narrowing'],
      prompt: "Why does `typeof v === 'object'` fail to cleanly narrow `v: { id: number } | null | number[]` to the object member?",
      difficulty: 2,
      options: [
        "It narrows perfectly: `'object'` means plain objects only",
        "`null` and arrays also report `'object'`",
        '`typeof` cannot be used on a union-typed value',
        "Objects report `'Object'`, with a capital O",
      ],
      answer: 1,
      explanation:
        "JavaScript's oldest wart carries into narrowing: `typeof null` and `typeof []` are both 'object', so the check leaves `{ id: number } | null | number[]` barely narrowed. Order the checks by distinctiveness: `=== null` first, `Array.isArray` second — the plain object falls out as the remainder.",
    }),
    quiz({
      slug: 'quiz-early-return-narrow',
      skills: ['type-narrowing'],
      prompt: 'How does an early return narrow the rest of a function?\n```ts\nfunction f(s: string | null) {\n  if (s === null) return "none";\n  // what is s here?\n}\n```',
      options: [
        '`s` is still `string | null`: narrowing ends with the if-block',
        '`s` is `string` for the rest of the function',
        '`s` is `null`, because the check compared it with `null`',
        '`s` is `never`, since every path has already returned',
      ],
      answer: 1,
      explanation:
        'Control-flow analysis follows returns: any code after the guard can only execute when `s !== null`, so the type narrows for the whole remainder. Guard clauses at the top of a function — the style you used for validation in JavaScript — are also the cleanest *narrowing* style.',
    }),
    outputEx({
      slug: 'output-in-narrow',
      skills: ['type-narrowing'],
      language: 'ts',
      difficulty: 2,
      code: code`
        type Dog = { bark: string };
        type Car = { horn: string; wheels: number };
        function noise(thing: Dog | Car): string {
          if ('bark' in thing) {
            return thing.bark;
          }
          return thing.horn + ' x' + thing.wheels;
        }
        console.log(noise({ bark: 'woof' }));
        console.log(noise({ horn: 'beep', wheels: 4 }));
      `,
      hints: ["'bark' in thing picks the Dog branch."],
      explanation:
        "The `in` check routes by structure: the dog prints 'woof', the car prints 'beep x4'. After the dog branch returns, `thing` is narrowed to Car, so `.horn` and `.wheels` are both safely available without any further check.",
    }),
    outputEx({
      slug: 'output-narrow-branches',
      skills: ['type-narrowing'],
      language: 'ts',
      code: code`
        function sizeOf(v: string | number[] | { count: number }): number {
          if (typeof v === 'string') return v.length;
          if (Array.isArray(v)) return v.length * 10;
          return v.count;
        }
        console.log(sizeOf('hello'));
        console.log(sizeOf([1, 2, 3]));
        console.log(sizeOf({ count: 42 }));
      `,
      explanation:
        "Three members, three routes: the string's length (5), the array's length times ten (30), and the object's count (42). Each check both decides at runtime AND narrows at compile time — one mechanism serving both worlds.",
    }),
    outputEx({
      slug: 'output-null-narrow',
      skills: ['type-narrowing'],
      language: 'ts',
      difficulty: 2,
      code: code`
        function describe(s: string | null): string {
          if (s === null) return 'missing';
          if (s === '') return 'empty';
          return 'has ' + s.length + ' chars';
        }
        console.log(describe(null));
        console.log(describe(''));
        console.log(describe('hi'));
      `,
      hints: ['null and the empty string take different paths — that is the point.'],
      explanation:
        "Explicit `=== null` separates 'missing' from 'empty' — two states a truthiness check would merge. After the null check, `s.length` is safe (s: string), and the `''` case gets its own honest label. CRUD apps live on this distinction: no bio vs blank bio.",
    }),
    ...variants(
      [
        {
          slug: 'ts-double-either',
          skills: ['type-narrowing'],
          fn: 'double',
          tier: 'core',
          forbid: NO_ESCAPE,
          prompt:
            'Export `double(v)` that doubles a string or a number: numbers → `v * 2`, strings → the string concatenated with itself. The starter has no types: accept exactly `string | number`, return `string | number`, and narrow with `typeof` before using `*` (no `any`, no `as`).',
          cases: [
            { args: [21], expect: 42 },
            { args: ['ab'], expect: 'abab' },
            { args: [0], expect: 0 },
            { args: [''], expect: '' },
          ],
          starter: 'export function double(v) {\n  // your code here\n}\n',
          typeTests: code`
            // test: takes string | number and returns string | number
            const params: Expect<Equal<Parameters<typeof mod.double>, [v: string | number]>> = true;
            const result: Expect<Equal<ReturnType<typeof mod.double>, string | number>> = true;
            // test: an array does not compile
            // @ts-expect-error
            mod.double([1, 2]);
          `,
          sol: code`
            export function double(v: string | number): string | number {
              if (typeof v === 'number') {
                return v * 2;
              }
              return v + v;
            }
          `,
          hints: ['typeof narrows; in the second branch v is certainly a string, so + concatenates.'],
          why: 'The same expression `v + v` means arithmetic in one branch and concatenation in the other — narrowing is what lets each branch use its member’s semantics safely. Without the check, `v * 2` would be a compile error on the string member.',
        },
        {
          slug: 'ts-len-of',
          skills: ['type-narrowing'],
          fn: 'lengthOf',
          sig: 'lengthOf(v: string | string[]): number',
          desc: 'returns the character count of a string or the element count of an array',
          cases: [
            { args: ['hello'], expect: 5 },
            { args: [['a', 'b']], expect: 2 },
            { args: [''], expect: 0 },
          ],
          starter: 'export function lengthOf(v: string | string[]): number {\n  // your code here\n}\n',
          sol: code`
            export function lengthOf(v: string | string[]): number {
              return Array.isArray(v) ? v.length : v.length;
            }
          `,
          hints: ['Both members happen to have .length — but write the narrowing anyway (Array.isArray) to see it work; or note .length is common to both and allowed directly.'],
          why: 'A deliberately sneaky case: `.length` exists on BOTH members, so `return v.length` compiles without narrowing — the union rule is "common operations allowed". The ternary with Array.isArray is shown for the pattern; recognizing when you don’t need it is equally valuable.',
        },
        {
          slug: 'ts-sum-flexible',
          reviewOf: 'ts-basics/unions-narrowing/narrowing/ts-total-mixed-challenge',
          skills: ['type-narrowing'],
          fn: 'sumFlexible',
          tier: 'core',
          forbid: NO_ESCAPE,
          prompt:
            'A quantity field accepts either one number or a list of numbers. Export `sumFlexible(v)` returning the number itself, or the sum of the list (`0` for an empty list). The starter has no types: type `v` as one number or an array of numbers and narrow with `Array.isArray`. No `any`, no `as`.',
          cases: [
            { args: [5], expect: 5 },
            { args: [[1, 2, 3]], expect: 6 },
            { args: [[]], expect: 0 },
            { args: [0], expect: 0 },
          ],
          starter: 'export function sumFlexible(v) {\n  // your code here\n}\n',
          typeTests: code`
            // test: takes number | number[] and returns a number
            const params: Expect<Equal<Parameters<typeof mod.sumFlexible>, [v: number | number[]]>> = true;
            const result: Expect<Equal<ReturnType<typeof mod.sumFlexible>, number>> = true;
            // test: a list of strings does not compile
            // @ts-expect-error
            mod.sumFlexible(['1', '2']);
          `,
          sol: code`
            export function sumFlexible(v: number | number[]): number {
              if (Array.isArray(v)) {
                return v.reduce((sum, n) => sum + n, 0);
              }
              return v;
            }
          `,
          hints: ['Array.isArray narrows to number[]; the other branch is already the answer.'],
          why: '"One or many" parameters are a common API kindness, and `Array.isArray` is the canonical way to split them. After the array branch returns, `v` is narrowed to plain `number` — the compiler knows reduce’s result and the bare `v` are both numbers.',
        },
        {
          slug: 'ts-upper-maybe',
          skills: ['type-narrowing'],
          fn: 'upperOrDefault',
          sig: 'upperOrDefault(s: string | null, fallback: string): string',
          desc: 'returns the upper-cased string, or the fallback (unchanged) when `s` is null. The empty string is a valid input and upper-cases to itself',
          cases: [
            { args: ['hi', 'X'], expect: 'HI' },
            { args: [null, 'X'], expect: 'X' },
            { args: ['', 'X'], expect: '' },
          ],
          starter: 'export function upperOrDefault(s: string | null, fallback: string): string {\n  // your code here\n}\n',
          sol: code`
            export function upperOrDefault(s: string | null, fallback: string): string {
              if (s === null) return fallback;
              return s.toUpperCase();
            }
          `,
          hints: ['Narrow with === null, NOT truthiness — the empty-string test will catch you.'],
          why: "The third test is the whole lesson: `if (!s)` would send `''` to the fallback, but `''.toUpperCase()` is a perfectly good empty string. Narrow by the member you mean (`=== null`), not by falsiness, whenever falsy values are legitimate data.",
        },
        {
          slug: 'ts-shape-area',
          skills: ['type-narrowing'],
          fn: 'area',
          sig: 'area(shape: { radius: number } | { width: number; height: number }): number',
          desc: "computes the area: circles (`radius`) → `Math.round(Math.PI * r * r)`, rectangles → `width * height`. Use the `in` operator to tell them apart",
          cases: [
            { args: [{ radius: 10 }], expect: 314 },
            { args: [{ width: 3, height: 4 }], expect: 12 },
          ],
          starter: 'export function area(shape: { radius: number } | { width: number; height: number }): number {\n  // your code here\n}\n',
          sol: code`
            export function area(shape: { radius: number } | { width: number; height: number }): number {
              if ('radius' in shape) {
                return Math.round(Math.PI * shape.radius * shape.radius);
              }
              return shape.width * shape.height;
            }
          `,
          hints: ["'radius' in shape — the property name in quotes, then the in keyword."],
          why: 'Two object shapes can’t be split by `typeof` (both say "object"), so you discriminate by what they contain: `\'radius\' in shape` proves the circle. Inside the branch `shape.radius` is legal; outside it, only the rectangle remains. This is shape-based dispatch without any class hierarchy.',
        },
        {
          slug: 'ts-id-of',
          skills: ['type-narrowing'],
          fn: 'idOf',
          sig: 'idOf(v: number | { id: number }): number',
          desc: 'accepts a raw id or an entity carrying one, returning the number either way',
          cases: [
            { args: [7], expect: 7 },
            { args: [{ id: 42 }], expect: 42 },
          ],
          starter: 'export function idOf(v: number | { id: number }): number {\n  // your code here\n}\n',
          sol: code`
            export function idOf(v: number | { id: number }): number {
              if (typeof v === 'number') return v;
              return v.id;
            }
          `,
          hints: ['typeof handles the primitive member; the leftover must be the object.'],
          why: 'APIs often accept "the thing or its id" — this narrowing makes that ergonomic without sacrificing safety. One typeof check splits primitive from object, and each branch extracts the number its own way. (deleteUser(user) and deleteUser(user.id) both just work.)',
        },
        {
          slug: 'ts-join-flexible',
          skills: ['type-narrowing'],
          fn: 'joinFlexible',
          sig: 'joinFlexible(v: string | string[]): string',
          desc: "returns the string unchanged, or the array joined with `', '`",
          cases: [
            { args: ['solo'], expect: 'solo' },
            { args: [['a', 'b', 'c']], expect: 'a, b, c' },
            { args: [[]], expect: '' },
          ],
          starter: 'export function joinFlexible(v: string | string[]): string {\n  // your code here\n}\n',
          sol: "export function joinFlexible(v: string | string[]): string {\n  return Array.isArray(v) ? v.join(', ') : v;\n}",
          hints: ['Array.isArray in a ternary is enough.'],
          why: 'Narrowing works in ternaries too — the true arm sees `string[]`, the false arm `string`. Normalizing one-or-many inputs to a single display string is a UI chore this pattern dispatches in one line.',
        },
        {
          slug: 'ts-first-element',
          skills: ['type-narrowing'],
          fn: 'firstOrSelf',
          sig: 'firstOrSelf(v: string | string[]): string | null',
          desc: 'returns the string itself, the first element of a non-empty array, or `null` for an empty array',
          cases: [
            { args: ['direct'], expect: 'direct' },
            { args: [['a', 'b']], expect: 'a' },
            { args: [['only']], expect: 'only' },
            { args: [[]], expect: null },
          ],
          starter: 'export function firstOrSelf(v: string | string[]): string | null {\n  // your code here\n}\n',
          sol: code`
            export function firstOrSelf(v: string | string[]): string | null {
              if (Array.isArray(v)) {
                return v.length > 0 ? v[0] : null;
              }
              return v;
            }
          `,
          hints: ['Narrow to the array first, then handle its empty case explicitly.'],
          why: 'Two layers of care: the type-level narrowing (array vs string) and the value-level guard (empty vs not). The `string | null` return type then tells callers the truth — this function can come up empty, and they must handle it. Honest signatures propagate safety outward.',
        },
        {
          slug: 'ts-name-of',
          skills: ['type-narrowing'],
          fn: 'nameOf',
          sig: 'nameOf(v: string | { name: string }): string',
          desc: 'accepts a bare name or an object carrying one; returns the name either way',
          cases: [
            { args: ['ada'], expect: 'ada' },
            { args: [{ name: 'grace' }], expect: 'grace' },
          ],
          starter: 'export function nameOf(v: string | { name: string }): string {\n  // your code here\n}\n',
          sol: code`
            export function nameOf(v: string | { name: string }): string {
              if (typeof v === 'string') return v;
              return v.name;
            }
          `,
          hints: ['typeof splits primitive from object.'],
          why: 'Twin of idOf from earlier, with a string payload: accept the value or its wrapper, normalize immediately. Functions this small are still worth writing — they concentrate the union handling so callers and deeper code never repeat it.',
        },
        {
          slug: 'ts-safe-trim',
          skills: ['type-narrowing'],
          fn: 'safeTrim',
          sig: 'safeTrim(s: string | null | undefined): string',
          desc: "trims the string, or returns `''` for null/undefined",
          cases: [
            { args: ['  hi  '], expect: 'hi' },
            { args: [null], expect: '' },
            { args: ['   '], expect: '' },
          ],
          starter: 'export function safeTrim(s: string | null | undefined): string {\n  // your code here\n}\n',
          sol: "export function safeTrim(s: string | null | undefined): string {\n  return (s ?? '').trim();\n}",
          hints: ['Collapse both empty members with ?? first, then trim the guaranteed string.'],
          why: "`(s ?? '')` narrows the three-member union to plain string in one expression — then `.trim()` is unconditionally safe. Collapse-then-operate often beats branch-per-member when all the empty members deserve identical treatment.",
        },
        {
          slug: 'ts-points-of',
          skills: ['type-narrowing'],
          fn: 'totalPoints',
          sig: 'totalPoints(v: number | [number, number]): number',
          desc: 'returns the number itself, or the SUM of a `[base, bonus]` pair',
          cases: [
            { args: [10], expect: 10 },
            { args: [[10, 5]], expect: 15 },
          ],
          starter: 'export function totalPoints(v: number | [number, number]): number {\n  // your code here\n}\n',
          sol: code`
            export function totalPoints(v: number | [number, number]): number {
              if (Array.isArray(v)) {
                return v[0] + v[1];
              }
              return v;
            }
          `,
          hints: ['Array.isArray narrows to the tuple member.'],
          why: '`Array.isArray` narrows to the tuple, where indexes 0 and 1 are typed numbers. Unions of "simple value or richer structure" let APIs start simple and grow — old callers pass a number, new ones pass the pair, one function serves both.',
        },
        {
          slug: 'ts-optional-param-narrow',
          skills: ['type-narrowing'],
          fn: 'repeatText',
          sig: 'repeatText(text: string, times?: number): string',
          desc: "repeats the text `times` times (no separator), defaulting to 2 when the parameter is omitted: `('ab')` → `'abab'`, `('ab', 3)` → `'ababab'`",
          cases: [
            { args: ['ab'], expect: 'abab' },
            { args: ['ab', 3], expect: 'ababab' },
            { args: ['x', 1], expect: 'x' },
          ],
          starter: 'export function repeatText(text: string, times?: number): string {\n  // your code here\n}\n',
          sol: code`
            export function repeatText(text: string, times?: number): string {
              const n = times ?? 2;
              return text.repeat(n);
            }
          `,
          hints: ['times is number | undefined inside — ?? gives it a value before use.'],
          why: 'An optional parameter IS a union (`number | undefined`), and resolving it to a definite local (`const n = times ?? 2`) right at the top is tidier than checking undefined at each use. (A default parameter `times = 2` would express this even better — both are idiomatic.)',
        },
      ],
      (p) => tsFn(p)
    ),
    codeEx({
      slug: 'ts-describe-any-input',
      skills: ['type-narrowing'],
      title: 'Full classification',
      language: 'ts',
      prompt:
        "Export `classify(v: string | number | boolean | null | string[]): string` returning: `'null'`, `'boolean'`, `'number'`, `'list of N'` (N = array length), or `'text of N'` (N = string length) — narrowing in a safe order.",
      starter: 'export function classify(v: string | number | boolean | null | string[]): string {\n  // your code here\n}\n',
      solution: code`
        export function classify(v: string | number | boolean | null | string[]): string {
          if (v === null) return 'null';
          if (typeof v === 'boolean') return 'boolean';
          if (typeof v === 'number') return 'number';
          if (Array.isArray(v)) return \`list of \${v.length}\`;
          return \`text of \${v.length}\`;
        }
      `,
      tests: [
        { name: 'exports classify', code: "assert.equal(typeof mod.classify, 'function', 'export classify');" },
        { name: 'null', code: "assert.equal(mod.classify(null), 'null');" },
        { name: 'boolean and number', code: "assert.equal(mod.classify(false), 'boolean'); assert.equal(mod.classify(0), 'number');" },
        { name: 'array with count', code: "assert.equal(mod.classify(['a', 'b']), 'list of 2');" },
        { name: 'string with count', code: "assert.equal(mod.classify('hello'), 'text of 5'); assert.equal(mod.classify(''), 'text of 0');" },
      ],
      hints: [
        'null first (it would pollute typeof object checks), then the primitives, then Array.isArray, leaving string as the remainder.',
        'false and 0 must classify by TYPE — any truthiness shortcut fails those tests.',
      ],
      explanation:
        'A five-member union dispatched entirely by elimination, with the checks ordered so each is unambiguous: null before anything (its typeof lies), primitives by typeof, arrays by isArray, and the string earns the no-check remainder slot. The falsy probes (false, 0, "") in the tests would each break a truthiness-based version — type-driven branching is the robust default.',
    }),
    codeEx({
      slug: 'ts-total-mixed-challenge',
      skills: ['type-narrowing', 'data-transformation'],
      title: 'Challenge: total a messy column',
      language: 'ts',
      difficulty: 3,
      prompt: code`
        Spreadsheet data arrives messy. Export \`totalColumn(cells: (number | string | null)[]): number\` summing the column:
        - numbers count as themselves
        - strings are parsed with \`Number.parseFloat\`; unparseable strings (NaN) are skipped
        - \`null\` cells are skipped
        E.g. \`[10, '5.5', null, 'n/a', 4]\` → \`19.5\`.
      `,
      starter: 'export function totalColumn(cells: (number | string | null)[]): number {\n  // your code here\n}\n',
      solution: code`
        export function totalColumn(cells: (number | string | null)[]): number {
          let total = 0;
          for (const cell of cells) {
            if (cell === null) continue;
            if (typeof cell === 'number') {
              total += cell;
              continue;
            }
            const parsed = Number.parseFloat(cell);
            if (!Number.isNaN(parsed)) total += parsed;
          }
          return total;
        }
      `,
      tests: [
        { name: 'exports totalColumn', code: "assert.equal(typeof mod.totalColumn, 'function', 'export totalColumn');" },
        { name: 'mixed column', code: "assert.equal(mod.totalColumn([10, '5.5', null, 'n/a', 4]), 19.5);" },
        { name: 'all null', code: 'assert.equal(mod.totalColumn([null, null]), 0);' },
        { name: 'zero values count', code: "assert.equal(mod.totalColumn([0, '0']), 0);" },
        { name: 'empty', code: 'assert.equal(mod.totalColumn([]), 0);' },
        { name: 'negative strings parse', code: "assert.equal(mod.totalColumn(['-2.5', 5]), 2.5);" },
      ],
      hints: [
        'Narrow per element inside the loop: null first, then typeof number, leaving string.',
        'After parsing, validate with Number.isNaN before adding — "n/a" must not poison the total.',
        'continue keeps the branches flat.',
      ],
      explanation:
        'Real import pipelines look exactly like this: per-element narrowing (null / number / string each handled on their own terms) plus per-value validation (the NaN check) — types route the members, guards judge the values. One unguarded `total += Number.parseFloat("n/a")` would turn the entire sum into NaN silently; the skip-invalid policy keeps the aggregate meaningful, which is a deliberate business decision the tests document.',
    }),
  ]
);

// ---------- Lesson: literal-types-and-enums ----------

const literalsLesson = lesson(
  'literal-types-and-enums',
  'Literal Types & Enum Patterns',
  `
## Menus, not strings

When a value comes from a fixed menu, encode the menu in the type. The modern TypeScript idiom is a **const object + literal union** rather than the \`enum\` keyword:

\`\`\`ts
const STATUSES = ['draft', 'review', 'published'] as const;
type Status = (typeof STATUSES)[number];   // 'draft' | 'review' | 'published'

const TRANSITIONS = {
  draft: 'review',
  review: 'published',
  published: 'published',   // terminal state stays put
} as const;

function nextStatus(s: Status): Status {
  return TRANSITIONS[s];
}
nextStatus('draft');     // 'review'
nextStatus('deleted');   // ✗ compile error — not on the menu
\`\`\`

Line by line: \`as const\` tells TypeScript to keep the *exact* literals (\`'draft'\`) instead of widening to \`string\`. The \`TRANSITIONS\` object is a **state machine as data**: each status maps to its successor, and the lookup \`TRANSITIONS[s]\` replaces an if-chain. Because \`s\` can only be one of the three keys, the lookup never misses — the compiler checks the table covers the union.

The same pattern builds enums of numbers (\`const ROLES = { viewer: 1, editor: 2, admin: 3 } as const\`), lookup tables of labels, and transition rules. Data-driven beats branch-driven: adding a status means editing a table, not hunting through conditionals.

### \`as const\` or \`enum\`?

TypeScript also has an \`enum\` keyword. It works, but it is not just a type: \`enum Role { Viewer = 'viewer', Admin = 'admin' }\` compiles to a JavaScript object, so tools that run TypeScript by **stripping the types** (Node's built-in \`.ts\` support, many bundlers) reject it or need an extra transform step. A string enum also refuses the plain string \`'admin'\`, which is exactly what arrives in JSON. The const object gives you the same autocompletion with nothing to compile:

\`\`\`ts
const ROLES = { viewer: 'viewer', editor: 'editor', admin: 'admin' } as const;
type Role = (typeof ROLES)[keyof typeof ROLES];   // 'viewer' | 'editor' | 'admin'
\`\`\`

### \`satisfies\`: check the table, keep its exact type

An annotation (\`const LABELS: Record<Status, string> = ...\`) checks the object but then *replaces* its type with the annotation. \`satisfies\` checks the same thing and keeps what was inferred:

\`\`\`ts
const NEXT = {
  draft: 'review',
  review: 'published',
  published: 'published',
} as const satisfies Record<Status, Status>;
// a missing or misspelled key is a compile error, and NEXT.draft is still the literal 'review'
\`\`\`

Use \`satisfies\` for config objects and lookup tables, where you want both the completeness check and the precise literal types.

### Common mistakes

- Typing status fields as \`string\` "for flexibility" — flexibility here means bugs.
- Scattering transition rules across if-statements in five files instead of one table.
- Forgetting \`as const\`: without it, \`{ draft: 'review' }\` has type \`{ draft: string }\`, losing the literal.
- Annotating a lookup table when you meant \`satisfies\`: the check passes, but the literal types are gone.
`,
  [
    compileQuiz({
      slug: 'compile-string-enum',
      title: 'Will it compile? A string into an enum',
      code: code`
        enum Role { Viewer = 'viewer', Admin = 'admin' }
        function isAdmin(role: Role): boolean { return role === Role.Admin; }
        export const fromJson = isAdmin('admin');
      `,
      answer: 2345,
      line: 3,
      choices: [
        { code: 2345, text: "Line 3: `'admin'` is not assignable to `Role`." },
        { code: 2367, text: 'Line 2: a `Role` cannot be compared with `Role.Admin`.' },
        { code: 2550, text: 'Line 1: enum members must be numbers, not strings.' },
      ],
      explanation:
        "A string enum is nominal: only `Role.Admin` has type `Role`, so the plain string `'admin'` (exactly what JSON gives you) is rejected even though its runtime value is identical. With `const ROLES = { admin: 'admin', ... } as const` and a derived union type, `isAdmin('admin')` compiles.",
    }),
    compileQuiz({
      slug: 'compile-satisfies-typo',
      title: 'Will it compile? A typo in a satisfies table',
      code: code`
        type Status = 'draft' | 'review' | 'published';
        export const LABELS = {
          draft: 'Draft',
          reveiw: 'In review',
          published: 'Live',
        } satisfies Record<Status, string>;
      `,
      answer: 2561,
      line: 4,
      choices: [
        { code: 2561, text: 'Line 4: `reveiw` is not a known key of `Record<Status, string>`.' },
        { code: 2304, text: 'Line 6: `satisfies` needs a type annotation on `LABELS` first.' },
        { code: 2322, text: "Line 4: `'In review'` is not assignable to the type `Status`." },
      ],
      difficulty: 2,
      explanation:
        "`satisfies` checks the whole object against `Record<Status, string>`: the misspelled key `reveiw` is not a known property (the compiler even suggests `review`), so the build fails at that line of the table. An annotation would catch it too, but then `LABELS.draft` would be a plain `string`; with `satisfies` it stays the literal `'Draft'`.",
    }),
    quiz({
      slug: 'quiz-as-const',
      prompt: "What does `as const` change about `const config = { mode: 'dark' }`?",
      options: [
        'It freezes the object at runtime',
        "`mode` is typed `'dark'` and readonly",
        'It turns the object into an `enum` named `config`',
        'Nothing: a `const` declaration already does all this',
      ],
      answer: 1,
      explanation:
        "TypeScript normally widens property values to their general type (string), assuming you might reassign. `as const` opts into exact literal types plus readonly — which is what lets a lookup table's values satisfy a literal-union type. (Runtime freezing still requires Object.freeze.)",
    }),
    quiz({
      slug: 'quiz-why-literal-state',
      skills: ['reducers'],
      prompt: "A ticket status is typed `'open' | 'in-progress' | 'closed'` instead of `string`. Which bug class disappears?",
      options: [
        'Race conditions between two concurrent updates',
        "Typos such as `ticket.status = 'closd'`",
        'Database constraint violations on insert',
        'Null pointer exceptions when reading status',
      ],
      answer: 1,
      explanation:
        "Every assignment and comparison is checked against the menu: the typo'd write, the `if (status === 'done')` against a state that doesn't exist in this app, the API handler missing a case — all surface at compile time. Runtime values from outside still need validation once, at the boundary.",
    }),
    quiz({
      slug: 'quiz-table-vs-ifchain',
      prompt: 'Why prefer a transition TABLE (`{ draft: "review", ... }`) over an if/else chain for a state machine?',
      difficulty: 2,
      options: [
        'A table lookup runs faster than an if/else chain',
        'The compiler can check the table covers every state',
        'An if/else chain cannot return literal types',
        'A table needs no tests, because it has no logic',
      ],
      answer: 1,
      explanation:
        'With `Record<Status, Status>`, forgetting a row is a compile error — an if-chain just silently falls through. The table is also readable as a specification and testable as data. Branch logic for *decisions*, lookup tables for *mappings* is a good division.',
    }),
    quiz({
      slug: 'quiz-enum-keyword',
      prompt: 'How does the const-object pattern (`const ROLES = {...} as const`) relate to TypeScript’s `enum` keyword?',
      difficulty: 2,
      options: [
        'They are unrelated features with different uses',
        'Same job, but the object is plain JavaScript',
        '`enum` is required whenever the values are strings',
        'The const object exists only at compile time',
      ],
      answer: 1,
      explanation:
        '`enum` generates extra JavaScript and has quirks (numeric enums accept any number in older versions). The const object + literal union achieves the same modeling with zero runtime surprise — the values are just strings/numbers you can see. Know both; reach for the object first.',
    }),
    quiz({
      slug: 'quiz-record-cover',
      skills: ['discriminated-unions'],
      prompt: 'A table is typed `Record<Status, string>` where Status has four members. You add a fifth member to Status. What happens to the table?',
      difficulty: 2,
      options: [
        'Nothing: a `Record` accepts missing keys',
        'It stops compiling until you add the row',
        'The new status silently maps to `undefined`',
        'The table quietly becomes a `Partial<Record>`',
      ],
      answer: 1,
      explanation:
        'Exhaustiveness is the superpower of `Record<UnionType, V>`: the type demands a value for EVERY member. Growing the union breaks every incomplete table at compile time — turning "find all the places that handle statuses" from a grep-and-pray exercise into a checklist of compiler errors.',
    }),
    outputEx({
      slug: 'output-lookup-label',
      language: 'ts',
      difficulty: 2,
      code: code`
        type Severity = 'info' | 'warn' | 'error';
        const ICONS: Record<Severity, string> = { info: 'i', warn: '!', error: 'X' };
        const COUNTS: Record<Severity, number> = { info: 4, warn: 2, error: 1 };
        const levels: Severity[] = ['error', 'info', 'warn'];
        for (const level of levels) {
          console.log(ICONS[level] + '=' + COUNTS[level]);
        }
      `,
      hints: ['Walk the levels array in its given order.'],
      explanation:
        'Two parallel Records share the same key union, so they can never disagree about which severities exist. Iteration follows the array: X=1, i=4, !=2. Keeping related lookups keyed by one union is how dashboards keep icons, colors, and counts in sync.',
    }),
    outputEx({
      slug: 'output-state-machine',
      skills: ['reducers'],
      language: 'ts',
      code: code`
        type Status = 'draft' | 'review' | 'published';
        const NEXT: Record<Status, Status> = {
          draft: 'review',
          review: 'published',
          published: 'published',
        };
        let s: Status = 'draft';
        s = NEXT[s];
        console.log(s);
        s = NEXT[s];
        console.log(s);
        s = NEXT[s];
        console.log(s);
      `,
      explanation:
        'Each lookup advances the state: draft → review → published, and the terminal state maps to itself, so the third step prints published again. A self-loop on terminal states is the standard trick for making "advance" total — it never needs an error case.',
    }),
    outputEx({
      slug: 'output-const-enum-obj',
      language: 'ts',
      difficulty: 2,
      code: code`
        const ROLES = { viewer: 1, editor: 2, admin: 3 } as const;
        type Role = keyof typeof ROLES;
        function canEdit(role: Role): boolean {
          return ROLES[role] >= ROLES.editor;
        }
        console.log(canEdit('viewer'));
        console.log(canEdit('editor'));
        console.log(canEdit('admin'));
        console.log(ROLES.admin - ROLES.viewer);
      `,
      hints: ['Compare the numeric levels: editing needs level >= 2.'],
      explanation:
        'The const object doubles as data and type source: `keyof typeof ROLES` derives the union ‘viewer’ | ‘editor’ | ‘admin’ from the object itself, so the menu lives in ONE place. Viewer (1) can’t edit, editor (2) and admin (3) can, and 3 − 1 = 2.',
    }),
    ...variants(
      [
        {
          slug: 'ts-next-status',
          skills: ['reducers'],
          fn: 'nextStatus',
          tier: 'core',
          forbid: NO_ESCAPE,
          prompt:
            "A post moves `'draft'` → `'review'` → `'published'`, and `'published'` stays put. Export a type `Status` for the three states, an exported lookup table `NEXT` that maps every status to the next one (checked so that a missing row cannot compile), and `nextStatus(s)` that reads the table. The starter has no types. No `any`, no `as` (`as const` is fine).",
          cases: [
            { args: ['draft'], expect: 'review' },
            { args: ['review'], expect: 'published' },
            { args: ['published'], expect: 'published' },
          ],
          starter: "export type Status = unknown; // the three publishing states\n\nexport const NEXT = {}; // one row per status\n\nexport function nextStatus(s) {\n  // your code here\n}\n",
          typeTests: code`
            // test: Status is exactly the three states
            const status: Expect<Equal<mod.Status, 'draft' | 'review' | 'published'>> = true;
            // test: NEXT has a Status for every Status
            const table: Record<mod.Status, mod.Status> = mod.NEXT;
            const keys: Expect<Equal<keyof typeof mod.NEXT, mod.Status>> = true;
            // test: nextStatus takes and returns a Status
            const params: Expect<Equal<Parameters<typeof mod.nextStatus>, [s: mod.Status]>> = true;
            const result: Expect<Equal<ReturnType<typeof mod.nextStatus>, mod.Status>> = true;
            // test: a status that is not on the menu does not compile
            // @ts-expect-error
            mod.nextStatus('deleted');
          `,
          sol: code`
            export type Status = 'draft' | 'review' | 'published';

            export const NEXT = {
              draft: 'review',
              review: 'published',
              published: 'published',
            } as const satisfies Record<Status, Status>;

            export function nextStatus(s: Status): Status {
              return NEXT[s];
            }
          `,
          hints: [
            'Annotate the table as `Record<Status, Status>`, or write `{ ... } satisfies Record<Status, Status>` to keep the literal values.',
            'Either way, a missing row is a compile error.',
          ],
          why: 'The assignment in the prompt — publish buttons, review queues — is a state machine, and the table is its entire definition. `Record<Status, Status>` makes omitting a row a compile error, so the machine can never be asked to advance from a state it doesn’t know.',
        },
        {
          slug: 'ts-can-edit',
          reviewOf: 'ts-basics/unions-narrowing/literal-types-and-enums/ts-order-machine-challenge',
          skills: ['reducers'],
          fn: 'canTransition',
          sig: "canTransition(from: 'todo' | 'doing' | 'done', to: 'todo' | 'doing' | 'done'): boolean",
          desc: "allows only forward moves and no-ops: todo→doing, doing→done, plus any state to itself. Everything else (including backwards) is false",
          cases: [
            { args: ['todo', 'doing'], expect: true },
            { args: ['doing', 'done'], expect: true },
            { args: ['done', 'done'], expect: true },
            { args: ['done', 'doing'], expect: false },
            { args: ['todo', 'done'], expect: false },
          ],
          starter: "type Col = 'todo' | 'doing' | 'done';\n\nexport function canTransition(from: Col, to: Col): boolean {\n  // your code here\n}\n",
          sol: code`
            type Col = 'todo' | 'doing' | 'done';

            const ORDER: Record<Col, number> = { todo: 0, doing: 1, done: 2 };

            export function canTransition(from: Col, to: Col): boolean {
              return ORDER[to] - ORDER[from] === 0 || ORDER[to] - ORDER[from] === 1;
            }
          `,
          hints: ['Map each column to a number; legal moves advance by exactly 0 or 1.'],
          why: 'Mapping the literals onto numbers turns transition rules into arithmetic: forward-by-one or stay. The kanban no-skipping, no-backsliding policy compresses to one expression — and changing the policy later means changing math, not re-enumerating pairs.',
        },
        {
          slug: 'ts-traffic-light',
          skills: ['reducers'],
          fn: 'nextLight',
          sig: "nextLight(light: 'red' | 'green' | 'yellow'): 'red' | 'green' | 'yellow'",
          desc: 'cycles the traffic light: red → green → yellow → red',
          cases: [
            { args: ['red'], expect: 'green' },
            { args: ['green'], expect: 'yellow' },
            { args: ['yellow'], expect: 'red' },
          ],
          starter: "type Light = 'red' | 'green' | 'yellow';\n\nexport function nextLight(light: Light): Light {\n  // your code here\n}\n",
          sol: code`
            type Light = 'red' | 'green' | 'yellow';

            const CYCLE: Record<Light, Light> = {
              red: 'green',
              green: 'yellow',
              yellow: 'red',
            };

            export function nextLight(light: Light): Light {
              return CYCLE[light];
            }
          `,
          hints: ['Same table shape as nextStatus, but the last state wraps around.'],
          why: 'Unlike the publishing machine (which parks at a terminal state), this one cycles — the table expresses either topology with equal ease, which is the advantage of rules-as-data. The type system guarantees the cycle is total: every light has a successor.',
        },
        {
          slug: 'ts-has-at-least',
          fn: 'hasAtLeast',
          sig: "hasAtLeast(role: 'viewer' | 'editor' | 'admin', required: 'viewer' | 'editor' | 'admin'): boolean",
          desc: 'returns whether `role` meets or exceeds `required`, with viewer < editor < admin',
          cases: [
            { args: ['admin', 'editor'], expect: true },
            { args: ['editor', 'editor'], expect: true },
            { args: ['viewer', 'editor'], expect: false },
          ],
          starter: "type Role = 'viewer' | 'editor' | 'admin';\n\nexport function hasAtLeast(role: Role, required: Role): boolean {\n  // your code here\n}\n",
          sol: code`
            type Role = 'viewer' | 'editor' | 'admin';

            const LEVEL: Record<Role, number> = { viewer: 1, editor: 2, admin: 3 };

            export function hasAtLeast(role: Role, required: Role): boolean {
              return LEVEL[role] >= LEVEL[required];
            }
          `,
          hints: ['Map roles to numeric levels; compare with >=.'],
          why: 'Role hierarchies are ordered menus, and the numeric mapping makes "at least editor" one comparison instead of enumerating allowed pairs. Every authorization middleware you will ever write contains this exact function under some name.',
        },
        {
          slug: 'ts-direction-delta',
          fn: 'directionDelta',
          sig: "directionDelta(dir: 'north' | 'south' | 'east' | 'west'): [number, number]",
          desc: 'returns the `[dx, dy]` movement tuple: north `[0, 1]`, south `[0, -1]`, east `[1, 0]`, west `[-1, 0]`',
          cases: [
            { args: ['north'], expect: [0, 1] },
            { args: ['south'], expect: [0, -1] },
            { args: ['east'], expect: [1, 0] },
            { args: ['west'], expect: [-1, 0] },
          ],
          starter: "type Direction = 'north' | 'south' | 'east' | 'west';\n\nexport function directionDelta(dir: Direction): [number, number] {\n  // your code here\n}\n",
          sol: code`
            type Direction = 'north' | 'south' | 'east' | 'west';

            const DELTAS: Record<Direction, [number, number]> = {
              north: [0, 1],
              south: [0, -1],
              east: [1, 0],
              west: [-1, 0],
            };

            export function directionDelta(dir: Direction): [number, number] {
              return DELTAS[dir];
            }
          `,
          hints: ['A Record mapping each literal to its tuple.'],
          why: 'Literals, tuples, and Records compose: the table’s value type `[number, number]` keeps each delta a proper coordinate pair. Game movement, grid navigation, and cursor logic all reduce to look-up-the-delta — and the compiler insists all four directions exist.',
        },
        {
          slug: 'ts-plan-price',
          fn: 'planPriceCents',
          sig: "planPriceCents(plan: 'free' | 'pro' | 'team'): number",
          desc: 'returns the monthly price in cents: free 0, pro 900, team 2900',
          cases: [
            { args: ['free'], expect: 0 },
            { args: ['pro'], expect: 900 },
            { args: ['team'], expect: 2900 },
          ],
          difficulty: 1,
          starter: "type Plan = 'free' | 'pro' | 'team';\n\nexport function planPriceCents(plan: Plan): number {\n  // your code here\n}\n",
          sol: code`
            type Plan = 'free' | 'pro' | 'team';

            const PRICES: Record<Plan, number> = { free: 0, pro: 900, team: 2900 };

            export function planPriceCents(plan: Plan): number {
              return PRICES[plan];
            }
          `,
          hints: ['Record<Plan, number> — the compiler demands a price for every plan.'],
          why: 'Pricing tables are the friendliest introduction to Record types: when marketing adds a `business` plan to the union, every `Record<Plan, ...>` in the codebase fails to compile until it has a row — the compiler walks you to each place needing a decision.',
        },
        {
          slug: 'ts-toggle-literal',
          skills: ['reducers'],
          fn: 'toggleArchive',
          sig: "toggleArchive(state: 'active' | 'archived'): 'active' | 'archived'",
          desc: 'flips between the two states',
          cases: [
            { args: ['active'], expect: 'archived' },
            { args: ['archived'], expect: 'active' },
          ],
          difficulty: 1,
          starter: "export function toggleArchive(state: 'active' | 'archived'): 'active' | 'archived' {\n  // your code here\n}\n",
          sol: "export function toggleArchive(state: 'active' | 'archived'): 'active' | 'archived' {\n  return state === 'active' ? 'archived' : 'active';\n}",
          hints: ['One ternary — a two-state machine is just a toggle.'],
          why: 'A two-literal union is the typed boolean-with-names: `\'active\' | \'archived\'` reads better in data and logs than true/false, and the toggle stays one expression. Archive/unarchive endpoints are literally this.',
        },
        {
          slug: 'ts-grade-points',
          fn: 'gradePoints',
          sig: "gradePoints(grade: 'A' | 'B' | 'C' | 'D' | 'F'): number",
          desc: 'returns the GPA points: A 4, B 3, C 2, D 1, F 0',
          cases: [
            { args: ['A'], expect: 4 },
            { args: ['C'], expect: 2 },
            { args: ['F'], expect: 0 },
          ],
          difficulty: 1,
          starter: "export function gradePoints(grade: 'A' | 'B' | 'C' | 'D' | 'F'): number {\n  // your code here\n}\n",
          sol: code`
            export function gradePoints(grade: 'A' | 'B' | 'C' | 'D' | 'F'): number {
              const points = { A: 4, B: 3, C: 2, D: 1, F: 0 };
              return points[grade];
            }
          `,
          hints: ['Five-row lookup table.'],
          why: 'Another code-to-number mapping — notice how mechanical these have become: union for the menu, object for the mapping, one indexed return. That sameness is the point; a new fixed-menu requirement should take two minutes, not a design meeting.',
        },
        {
          slug: 'ts-opposite-direction',
          fn: 'opposite',
          sig: "opposite(dir: 'north' | 'south' | 'east' | 'west'): 'north' | 'south' | 'east' | 'west'",
          desc: 'returns the opposite compass direction',
          cases: [
            { args: ['north'], expect: 'south' },
            { args: ['south'], expect: 'north' },
            { args: ['east'], expect: 'west' },
            { args: ['west'], expect: 'east' },
          ],
          starter: "type Direction = 'north' | 'south' | 'east' | 'west';\n\nexport function opposite(dir: Direction): Direction {\n  // your code here\n}\n",
          sol: code`
            type Direction = 'north' | 'south' | 'east' | 'west';

            const OPPOSITE: Record<Direction, Direction> = {
              north: 'south',
              south: 'north',
              east: 'west',
              west: 'east',
            };

            export function opposite(dir: Direction): Direction {
              return OPPOSITE[dir];
            }
          `,
          hints: ['A Record<Direction, Direction> that pairs each with its inverse.'],
          why: 'A self-inverse mapping (apply it twice and you’re back) expressed as data — easy to verify by reading, impossible to leave incomplete thanks to the Record type. "Undo a move" and "go back" features live on functions like this.',
        },
        {
          slug: 'ts-status-color',
          fn: 'statusColor',
          sig: "statusColor(s: 'ok' | 'degraded' | 'down'): string",
          desc: "maps a service status to a display color: `'ok'` → `'green'`, `'degraded'` → `'yellow'`, `'down'` → `'red'`",
          cases: [
            { args: ['ok'], expect: 'green' },
            { args: ['degraded'], expect: 'yellow' },
            { args: ['down'], expect: 'red' },
          ],
          difficulty: 1,
          starter: "export function statusColor(s: 'ok' | 'degraded' | 'down'): string {\n  // your code here\n}\n",
          sol: code`
            export function statusColor(s: 'ok' | 'degraded' | 'down'): string {
              const colors = { ok: 'green', degraded: 'yellow', down: 'red' };
              return colors[s];
            }
          `,
          hints: ['Three-row lookup.'],
          why: 'Status pages, health dashboards, uptime monitors: the status-to-color map is their beating heart, and centralizing it means the whole UI repaints consistently when design changes yellow to orange. One table, one truth.',
        },
        {
          slug: 'ts-move-point-dir',
          skills: ['immutability'],
          fn: 'movePoint',
          sig: "movePoint(p: [number, number], dir: 'north' | 'south' | 'east' | 'west'): [number, number]",
          desc: 'moves the `[x, y]` point one step: north `y+1`, south `y-1`, east `x+1`, west `x-1`, returning a NEW tuple',
          cases: [
            { args: [[0, 0], 'north'], expect: [0, 1] },
            { args: [[2, 3], 'west'], expect: [1, 3] },
            { args: [[5, 5], 'south'], expect: [5, 4] },
          ],
          starter: "type Direction = 'north' | 'south' | 'east' | 'west';\n\nexport function movePoint(p: [number, number], dir: Direction): [number, number] {\n  // your code here\n}\n",
          sol: code`
            type Direction = 'north' | 'south' | 'east' | 'west';

            const DELTAS: Record<Direction, [number, number]> = {
              north: [0, 1],
              south: [0, -1],
              east: [1, 0],
              west: [-1, 0],
            };

            export function movePoint(p: [number, number], dir: Direction): [number, number] {
              const [dx, dy] = DELTAS[dir];
              return [p[0] + dx, p[1] + dy];
            }
          `,
          hints: ['Reuse the delta-table idea, destructure the delta, add component-wise.'],
          why: 'Composition of two earlier exercises: look up the delta (literal union → tuple), then apply it (tuple arithmetic into a fresh tuple). Larger features are mostly this — previously-built small pieces snapped together, with types verifying the joints.',
        },
      ],
      (p) => tsFn(p)
    ),
    fnEx({
      slug: 'ts-is-terminal',
      skills: ['reducers'],
      title: 'Terminal states',
      language: 'ts',
      prompt:
        "Export `isTerminal(s: 'open' | 'resolved' | 'closed' | 'wontfix'): boolean` — `true` for the states where work is finished: `'closed'` and `'wontfix'`.",
      fn: 'isTerminal',
      cases: [
        { args: ['open'], expect: false },
        { args: ['resolved'], expect: false },
        { args: ['closed'], expect: true },
        { args: ['wontfix'], expect: true },
      ],
      starter: "type IssueState = 'open' | 'resolved' | 'closed' | 'wontfix';\n\nexport function isTerminal(s: IssueState): boolean {\n  // your code here\n}\n",
      solution: code`
        type IssueState = 'open' | 'resolved' | 'closed' | 'wontfix';

        const TERMINAL: IssueState[] = ['closed', 'wontfix'];

        export function isTerminal(s: IssueState): boolean {
          return TERMINAL.includes(s);
        }
      `,
      hints: ['An array of the terminal literals plus .includes — or two === comparisons.'],
      explanation:
        'Classifying a subset of the menu (terminal vs active states) as a named array keeps the policy in one place and typed: only real IssueStates can appear in TERMINAL. Issue trackers branch on exactly this predicate for "can comment?", "show reopen button?", and archival sweeps.',
    }),
    codeEx({
      slug: 'plan-prices-as-const',
      title: 'A price table with as const',
      language: 'ts',
      tier: 'core',
      forbid: NO_ESCAPE,
      prompt: code`
        Billing has three plans: \`free\` costs 0, \`pro\` 900 and \`team\` 2900 cents a month. Export:
        - \`PLAN_PRICES\`, a const object (\`as const\`) holding those prices, so each price keeps its literal type and nobody can overwrite one;
        - a type \`Plan\` **derived** from the object's keys (do not retype the three names);
        - \`priceOf(plan)\` returning the plan's price as a \`number\`.

        The starter has no types. No \`any\`, no \`as\` casts (\`as const\` is allowed), no \`enum\`.
      `,
      starter: 'export const PLAN_PRICES = {};\n\nexport type Plan = unknown; // derive it from PLAN_PRICES\n\nexport function priceOf(plan) {\n  // your code here\n}\n',
      solution: code`
        export const PLAN_PRICES = { free: 0, pro: 900, team: 2900 } as const;

        export type Plan = keyof typeof PLAN_PRICES;

        export function priceOf(plan: Plan): number {
          return PLAN_PRICES[plan];
        }
      `,
      tests: [
        { name: 'exports priceOf', code: "assert.equal(typeof mod.priceOf, 'function', 'export priceOf');" },
        { name: "priceOf('free') → 0", code: "assert.equal(mod.priceOf('free'), 0);" },
        { name: "priceOf('pro') → 900", code: "assert.equal(mod.priceOf('pro'), 900);" },
        { name: "priceOf('team') → 2900", code: "assert.equal(mod.priceOf('team'), 2900);" },
        { name: 'PLAN_PRICES holds the three prices', code: "assert.deepStrictEqual({ ...mod.PLAN_PRICES }, { free: 0, pro: 900, team: 2900 });" },
      ],
      typeTests: code`
        // test: Plan is derived from the object's keys
        const plan: Expect<Equal<mod.Plan, 'free' | 'pro' | 'team'>> = true;
        // test: as const keeps each price as its literal
        const pro: Expect<Equal<typeof mod.PLAN_PRICES.pro, 900>> = true;
        // test: priceOf takes a Plan and returns a number
        const params: Expect<Equal<Parameters<typeof mod.priceOf>, [plan: mod.Plan]>> = true;
        const result: Expect<Equal<ReturnType<typeof mod.priceOf>, number>> = true;
        // test: an unknown plan does not compile
        // @ts-expect-error
        mod.priceOf('enterprise');
        // test: prices are readonly
        // @ts-expect-error
        mod.PLAN_PRICES.pro = 1000;
      `,
      hints: [
        '`as const` after the object literal keeps `900` as the type `900` and makes every property readonly.',
        '`keyof typeof PLAN_PRICES` turns the object\'s keys into the union `\'free\' | \'pro\' | \'team\'`.',
      ],
      explanation:
        'The object is the single source of truth: the runtime prices and the `Plan` type come from the same place, so adding an `enterprise` row extends the union automatically, and no `enum` is needed. `as const` gives readonly literal properties (a compile-time rule; `Object.freeze` would add runtime protection). Returning `number` rather than `0 | 900 | 2900` keeps callers free to do arithmetic on the result.',
    }),
    codeEx({
      slug: 'ts-order-machine-challenge',
      skills: ['reducers'],
      title: 'Challenge: order state machine',
      language: 'ts',
      difficulty: 3,
      prompt: code`
        Model an order lifecycle. With \`type OrderStatus = 'cart' | 'placed' | 'paid' | 'shipped' | 'cancelled'\`, export \`applyEvent(status: OrderStatus, event: 'checkout' | 'pay' | 'ship' | 'cancel'): OrderStatus\`:
        - \`checkout\`: cart → placed
        - \`pay\`: placed → paid
        - \`ship\`: paid → shipped
        - \`cancel\`: allowed from cart, placed, or paid → cancelled
        - any event not valid for the current status returns the status UNCHANGED (shipped and cancelled accept nothing)
      `,
      starter: code`
        type OrderStatus = 'cart' | 'placed' | 'paid' | 'shipped' | 'cancelled';
        type OrderEvent = 'checkout' | 'pay' | 'ship' | 'cancel';

        export function applyEvent(status: OrderStatus, event: OrderEvent): OrderStatus {
          // your code here
        }
      `,
      solution: code`
        type OrderStatus = 'cart' | 'placed' | 'paid' | 'shipped' | 'cancelled';
        type OrderEvent = 'checkout' | 'pay' | 'ship' | 'cancel';

        const TRANSITIONS: Record<OrderStatus, Partial<Record<OrderEvent, OrderStatus>>> = {
          cart: { checkout: 'placed', cancel: 'cancelled' },
          placed: { pay: 'paid', cancel: 'cancelled' },
          paid: { ship: 'shipped', cancel: 'cancelled' },
          shipped: {},
          cancelled: {},
        };

        export function applyEvent(status: OrderStatus, event: OrderEvent): OrderStatus {
          return TRANSITIONS[status][event] ?? status;
        }
      `,
      tests: [
        { name: 'exports applyEvent', code: "assert.equal(typeof mod.applyEvent, 'function', 'export applyEvent');" },
        { name: 'happy path', code: "let s = mod.applyEvent('cart', 'checkout'); assert.equal(s, 'placed'); s = mod.applyEvent(s, 'pay'); assert.equal(s, 'paid'); s = mod.applyEvent(s, 'ship'); assert.equal(s, 'shipped');" },
        { name: 'cancel from each early state', code: "assert.equal(mod.applyEvent('cart', 'cancel'), 'cancelled'); assert.equal(mod.applyEvent('placed', 'cancel'), 'cancelled'); assert.equal(mod.applyEvent('paid', 'cancel'), 'cancelled');" },
        { name: 'invalid events are no-ops', code: "assert.equal(mod.applyEvent('cart', 'ship'), 'cart'); assert.equal(mod.applyEvent('placed', 'checkout'), 'placed');" },
        { name: 'terminal states accept nothing', code: "assert.equal(mod.applyEvent('shipped', 'cancel'), 'shipped'); assert.equal(mod.applyEvent('cancelled', 'pay'), 'cancelled');" },
      ],
      hints: [
        'A nested table: per status, a map of allowed events to the resulting status.',
        'Partial<Record<OrderEvent, OrderStatus>> lets each status list only ITS legal events.',
        'The no-op rule falls out of `lookup ?? status` — a missing entry means stay put.',
      ],
      explanation:
        "The two-level table IS the business specification — you can read the entire order policy (can't cancel after shipping, can't pay twice) from the data without tracing a single branch. `Partial<...>` is the key type tool: inner maps list only legal events, and the `?? status` fallback converts every gap into a safe no-op. When product adds a 'refund' event, the type of TRANSITIONS forces a conscious decision for each status. This table-driven state machine is the single most transferable pattern in this course — orders, tickets, documents, deployments all want it.",
    }),
  ]
);

// ---------- Lesson: type-aliases-vs-interfaces ----------

const aliasesLesson = lesson(
  'type-aliases-vs-interfaces',
  'type vs interface (and a Blog Model)',
  `
## Two ways to name a type

You've seen \`interface\` for object shapes. The \`type\` keyword also names types — including ones interfaces can't express:

\`\`\`ts
type PostStatus = 'draft' | 'published';          // a union — interface can't do this
type ID = number;                                  // a simple alias

interface User { id: ID; username: string; }       // object shape — either works
type Post = {                                      // same thing with type
  id: ID;
  authorId: ID;
  title: string;
  body: string;
  status: PostStatus;
};

interface Comment extends User { }                 // interfaces extend...
type PostWithAuthor = Post & { author: User };     // ...type uses & (intersection)
\`\`\`

The practical rules: **unions, tuples, and aliases of primitives need \`type\`** — \`interface\` only describes object/function shapes. For plain object shapes, both work and teams split on preference (interfaces give slightly better error messages and can be extended/merged; type aliases are more uniform). Pick one style per codebase and be consistent.

\`extends\` (interfaces) and \`&\` intersection (types) both compose shapes: "everything from A plus these fields".

The rest of this lesson models a tiny blog — \`User\`, \`Post\`, \`Comment\` — the way a real CRUD app would, and builds typed functions over it.

### Common mistakes

- Trying \`interface Status = 'a' | 'b'\` — unions require \`type\`.
- Redeclaring a shared shape in five files instead of exporting one named type.
- Mixing \`extends\` and \`&\` arbitrarily — fine semantically, confusing stylistically.
`,
  [
    compileQuiz({
      slug: 'compile-intersection-missing',
      title: 'Will it compile? An intersection type',
      code: code`
        interface User { id: number; name: string }
        type Admin = User & { level: number };
        export const root: Admin = { id: 1, name: 'root' };
      `,
      answer: 2322,
      line: 3,
      choices: [
        { code: 2322, text: 'Line 3: `level` is missing from the object.' },
        { code: 2312, text: 'Line 2: an alias cannot combine an `interface`.' },
        { code: 2300, text: 'Line 1: `User` must be a `type` to be combined.' },
      ],
      explanation:
        '`type` aliases and interfaces mix freely: `User & { level: number }` means "every `User` field plus `level`", the same as `interface Admin extends User { level: number }`. An `Admin` therefore needs all three fields, and the object on line 3 has no `level`.',
    }),
    quiz({
      slug: 'quiz-type-for-unions',
      prompt: "You need to name the union `'draft' | 'published'`. Which declaration works?",
      options: [
        "type PostStatus = 'draft' | 'published';",
        "interface PostStatus { 'draft' | 'published' }",
        "interface PostStatus extends 'draft', 'published' {}",
        'enum is the only option for unions',
      ],
      answer: 0,
      explanation:
        '`type` can name ANY type: unions, tuples, primitives, functions, objects. `interface` describes only object/function shapes — there is no interface syntax for a union. This is the clearest rule in the type-vs-interface debate: unions always mean `type`.',
    }),
    quiz({
      slug: 'quiz-extends-vs-intersection',
      prompt: 'How do `interface Admin extends User { level: number }` and `type Admin = User & { level: number }` relate?',
      difficulty: 2,
      options: [
        'They are unrelated: one is a class, one a shape',
        'Both mean every `User` field plus `level`',
        'Only `extends` copies the fields; `&` links them lazily',
        '`&` keeps only the fields both sides share',
      ],
      answer: 1,
      explanation:
        'For everyday shape composition they are interchangeable: an Admin has every User field plus `level`. (Edge cases differ — extends errors earlier on conflicting members, interfaces can merge declarations — but the mental model "combine these shapes" covers both.)',
    }),
    quiz({
      slug: 'quiz-object-shape-choice',
      prompt: 'For a plain object shape like `User { id: number; name: string }`, which should you use?',
      options: [
        'Always `interface`: a `type` cannot describe objects',
        'Always `type`: `interface` is deprecated',
        'Either; pick one convention and keep to it',
        'Neither: use a `class` so the shape exists at runtime',
      ],
      answer: 2,
      explanation:
        'Both declare the shape identically for everyday purposes. The genuine differences (declaration merging, extends ergonomics vs union capability) rarely matter for app code — but a codebase that mixes them randomly is harder to read than one that chose either.',
    }),
    quiz({
      slug: 'quiz-shared-types-module',
      prompt: 'Where should the `Post` type used by five modules of a blog app live?',
      options: [
        'Copied into each of the five files, to keep them independent',
        'Exported once from a shared `types.ts`',
        'Declared in a global `.d.ts` so no file imports it',
        'Inside the module that creates posts, copied out as needed',
      ],
      answer: 1,
      explanation:
        'Types export and import exactly like values (`export type Post = ...` / `import type { Post }`). Five copies WILL drift — someone adds `updatedAt` to three of them — and the compiler can’t warn because each copy is internally consistent. One exported definition makes the shape an actual contract.',
    }),
    quiz({
      slug: 'quiz-import-type',
      prompt: 'What does `import type { Post } from "./types.js"` do differently from a normal import?',
      difficulty: 2,
      options: [
        'Nothing: the `type` keyword is optional decoration',
        'It is erased completely from the compiled output',
        'It imports the type and freezes it against changes',
        'It loads the module lazily, the first time it is used',
      ],
      answer: 1,
      explanation:
        '`import type` promises the import exists only for the checker: compiled JavaScript contains no trace of it, which avoids loading a module (and its side effects) purely for its shapes. For plain type sharing either form works, but `import type` states intent and keeps the module graph lean.',
    }),
    outputEx({
      slug: 'output-blog-model',
      language: 'ts',
      code: code`
        type PostStatus = 'draft' | 'published';
        type Post = { id: number; title: string; status: PostStatus };
        const posts: Post[] = [
          { id: 1, title: 'Hello', status: 'published' },
          { id: 2, title: 'WIP', status: 'draft' },
          { id: 3, title: 'Types', status: 'published' },
        ];
        const live = posts.filter((p) => p.status === 'published');
        console.log(live.length);
        console.log(live.map((p) => p.title).join(' & '));
      `,
      explanation:
        'A typed collection filtered by a literal-union field: two published posts survive, and their titles join to "Hello & Types". The `p.status === "published"` comparison is checked against the union — compare against "live" (not a member) and the compiler flags it.',
    }),
    ...variants(
      [
        {
          slug: 'ts-create-post',
          fn: 'createPost',
          tier: 'core',
          forbid: NO_ESCAPE,
          prompt:
            "A blog post has a numeric `id` and `authorId`, a text `title` and `body`, and a `status` that is either `'draft'` or `'published'`. Export a `type Post` alias for it, and export `createPost(id, authorId, title)` returning a new post with an empty body and status `'draft'`. The starter has no types. No `any`, no `as`.",
          cases: [
            { args: [1, 10, 'Hello'], expect: { id: 1, authorId: 10, title: 'Hello', body: '', status: 'draft' } },
            { args: [2, 11, 'Again'], expect: { id: 2, authorId: 11, title: 'Again', body: '', status: 'draft' } },
          ],
          starter: 'export type Post = unknown; // describe the post\n\nexport function createPost(id, authorId, title) {\n  // your code here\n}\n',
          typeTests: code`
            // test: Post has the five fields, with status as a literal union
            const shape: Expect<Equal<mod.Post, { id: number; authorId: number; title: string; body: string; status: 'draft' | 'published' }>> = true;
            // test: createPost takes (number, number, string) and returns a Post
            const params: Expect<Equal<Parameters<typeof mod.createPost>, [id: number, authorId: number, title: string]>> = true;
            const result: Expect<Equal<ReturnType<typeof mod.createPost>, mod.Post>> = true;
            // test: an unknown status cannot be stored in a Post
            // @ts-expect-error
            const bad: mod.Post = { id: 1, authorId: 1, title: 't', body: '', status: 'archived' };
          `,
          sol: code`
            export type Post = { id: number; authorId: number; title: string; body: string; status: 'draft' | 'published' };

            export function createPost(id: number, authorId: number, title: string): Post {
              return { id, authorId, title, body: '', status: 'draft' };
            }
          `,
          hints: ['Return a literal with the defaults filled in; the return type checks completeness.'],
          why: 'The factory encodes creation policy (drafts, empty body) in one checked place — the `: Post` return type means forgetting a field or typo’ing a status won’t compile. Every entity in a CRUD app deserves exactly one such factory.',
        },
        {
          slug: 'ts-publish-post',
          pure: true,
          skills: ['immutability'],
          fn: 'publishPost',
          prompt: "With the same `Post` type (status `'draft' | 'published'`), export `publishPost(post: Post): Post` returning a NEW post object with status `'published'` (input unmutated).",
          cases: [
            { args: [{ id: 1, authorId: 10, title: 'Hi', body: 'text', status: 'draft' }], expect: { id: 1, authorId: 10, title: 'Hi', body: 'text', status: 'published' } },
            { args: [{ id: 2, authorId: 11, title: 'Again', body: '', status: 'published' }], expect: { id: 2, authorId: 11, title: 'Again', body: '', status: 'published' } },
          ],
          starter: "type Post = { id: number; authorId: number; title: string; body: string; status: 'draft' | 'published' };\n\nexport function publishPost(post: Post): Post {\n  // your code here\n}\n",
          sol: code`
            type Post = { id: number; authorId: number; title: string; body: string; status: 'draft' | 'published' };

            export function publishPost(post: Post): Post {
              return { ...post, status: 'published' };
            }
          `,
          hints: ['Spread and override status.'],
          why: 'Status changes as pure functions — old object in, new object out — make audit trails and undo trivially possible, and the literal-union status means the override can only be a legal state. Publishing an already-published post is a harmless no-op by design here.',
        },
        {
          slug: 'ts-posts-by-author',
          skills: ['data-transformation'],
          fn: 'postsByAuthor',
          prompt: "With `type Post = { id: number; authorId: number; title: string }` (trimmed for this exercise), export `postsByAuthor(posts: Post[], authorId: number): Post[]` returning that author's posts in order.",
          cases: [
            {
              args: [[{ id: 1, authorId: 10, title: 'A' }, { id: 2, authorId: 20, title: 'B' }, { id: 3, authorId: 10, title: 'C' }], 10],
              expect: [{ id: 1, authorId: 10, title: 'A' }, { id: 3, authorId: 10, title: 'C' }],
            },
            { args: [[], 10], expect: [] },
          ],
          starter: 'type Post = { id: number; authorId: number; title: string };\n\nexport function postsByAuthor(posts: Post[], authorId: number): Post[] {\n  // your code here\n}\n',
          sol: code`
            type Post = { id: number; authorId: number; title: string };

            export function postsByAuthor(posts: Post[], authorId: number): Post[] {
              return posts.filter((p) => p.authorId === authorId);
            }
          `,
          hints: ['One filter on the foreign key.'],
          why: '`authorId` is a foreign key in miniature — the filter is the in-memory version of `WHERE author_id = ?`. Typing both sides as number prevents the classic bug where one side is the string "10" and the comparison silently never matches.',
        },
        {
          slug: 'ts-find-user',
          fn: 'findUser',
          prompt: 'With `type User = { id: number; username: string }`, export `findUser(users: User[], id: number): User | null` — the user, or `null` when absent (not undefined).',
          cases: [
            { args: [[{ id: 1, username: 'ada' }], 1], expect: { id: 1, username: 'ada' } },
            { args: [[{ id: 1, username: 'ada' }], 2], expect: null },
            { args: [[], 1], expect: null },
          ],
          starter: 'type User = { id: number; username: string };\n\nexport function findUser(users: User[], id: number): User | null {\n  // your code here\n}\n',
          sol: code`
            type User = { id: number; username: string };

            export function findUser(users: User[], id: number): User | null {
              return users.find((u) => u.id === id) ?? null;
            }
          `,
          hints: ['Array.find yields undefined on miss — convert with ?? null.'],
          why: 'The `User | null` return is the honest lookup signature: callers are forced to handle the miss. Normalizing `find`’s undefined to null (`?? null`) keeps one consistent "absent" value across the API — mixing null and undefined in return types breeds subtle bugs.',
        },
        {
          slug: 'ts-add-comment',
          pure: true,
          skills: ['immutability'],
          fn: 'addComment',
          prompt: "With `type Comment = { id: number; postId: number; author: string; text: string }`, export `addComment(comments: Comment[], comment: Comment): Comment[]` returning a NEW array with the comment appended (input unmutated).",
          cases: [
            {
              args: [[{ id: 1, postId: 5, author: 'ada', text: 'First!' }], { id: 2, postId: 5, author: 'bob', text: 'Nice' }],
              expect: [{ id: 1, postId: 5, author: 'ada', text: 'First!' }, { id: 2, postId: 5, author: 'bob', text: 'Nice' }],
            },
            { args: [[], { id: 9, postId: 2, author: 'cy', text: 'Hi' }], expect: [{ id: 9, postId: 2, author: 'cy', text: 'Hi' }] },
          ],
          starter: 'type Comment = { id: number; postId: number; author: string; text: string };\n\nexport function addComment(comments: Comment[], comment: Comment): Comment[] {\n  // your code here\n}\n',
          sol: code`
            type Comment = { id: number; postId: number; author: string; text: string };

            export function addComment(comments: Comment[], comment: Comment): Comment[] {
              return [...comments, comment];
            }
          `,
          hints: ['Spread the old array, append the new element.'],
          why: 'The immutable-append one-liner, now typed: only complete `Comment` objects can enter the array, so a comment missing its postId never gets stored. `[...old, item]` over `push` is the default in state-managed UIs where object identity signals change.',
        },
        {
          slug: 'ts-comment-counts',
          reviewOf: 'ts-basics/unions-narrowing/type-aliases-vs-interfaces/ts-blog-stats-challenge',
          skills: ['data-transformation'],
          fn: 'commentCountByPost',
          tier: 'core',
          forbid: NO_ESCAPE,
          pure: true,
          prompt:
            'With the `Comment` type in the starter, export `commentCountByPost(comments)` mapping each `postId` to its comment count: `[{ postId: 5, … }, { postId: 5, … }, { postId: 7, … }]` → `{ 5: 2, 7: 1 }`. The function has no types yet: annotate the parameter as an array of comments and the result as a `Record` from post id to count. Do not modify the input. No `any`, no `as`.',
          typeTests: code`
            // test: takes Comment[] and returns Record<number, number>
            const asDeclared: (comments: mod.Comment[]) => Record<number, number> = mod.commentCountByPost;
            const result: Expect<Equal<ReturnType<typeof mod.commentCountByPost>, Record<number, number>>> = true;
            const notAny: Expect<Equal<IsAny<Parameters<typeof mod.commentCountByPost>[0]>, false>> = true;
            // test: a comment without a postId does not compile
            // @ts-expect-error
            mod.commentCountByPost([{ id: 1, author: 'a', text: 'x' }]);
          `,
          cases: [
            {
              args: [[{ id: 1, postId: 5, author: 'a', text: 'x' }, { id: 2, postId: 5, author: 'b', text: 'y' }, { id: 3, postId: 7, author: 'c', text: 'z' }]],
              expect: { 5: 2, 7: 1 },
            },
            { args: [[]], expect: {} },
          ],
          starter: 'export type Comment = { id: number; postId: number; author: string; text: string };\n\nexport function commentCountByPost(comments) {\n  // your code here\n}\n',
          sol: code`
            export type Comment = { id: number; postId: number; author: string; text: string };

            export function commentCountByPost(comments: Comment[]): Record<number, number> {
              const counts: Record<number, number> = {};
              for (const c of comments) {
                counts[c.postId] = (counts[c.postId] ?? 0) + 1;
              }
              return counts;
            }
          `,
          hints: ['The counting pattern, typed: Record<number, number> and ?? 0.'],
          why: 'The familiar count-into-an-object pattern gains a typed container: `Record<number, number>` documents that keys are post ids and values are counts. This is `GROUP BY post_id, COUNT(*)` in memory — the aggregation every post list page needs for its "N comments" badges.',
        },
        {
          slug: 'ts-excerpt',
          fn: 'excerpt',
          prompt: "With `type Post = { id: number; title: string; body: string }`, export `excerpt(post: Post, maxLen: number): string` — the body unchanged when within `maxLen`, else the first `maxLen` characters plus `'…'`.",
          cases: [
            { args: [{ id: 1, title: 'T', body: 'short' }, 10], expect: 'short' },
            { args: [{ id: 2, title: 'T', body: 'a very long body indeed' }, 6], expect: 'a very…' },
            { args: [{ id: 3, title: 'T', body: 'exact' }, 5], expect: 'exact' },
          ],
          starter: 'type Post = { id: number; title: string; body: string };\n\nexport function excerpt(post: Post, maxLen: number): string {\n  // your code here\n}\n',
          sol: code`
            type Post = { id: number; title: string; body: string };

            export function excerpt(post: Post, maxLen: number): string {
              if (post.body.length <= maxLen) return post.body;
              return post.body.slice(0, maxLen) + '…';
            }
          `,
          hints: ['Compare length to maxLen (inclusive passes), slice + ellipsis otherwise.'],
          why: 'Truncation for list views — the boundary test (exactly maxLen passes untouched) is the detail that separates a correct implementation from one that appends a pointless ellipsis to content that already fits. Types ensure a Post arrives; the logic handles the rest.',
        },
        {
          slug: 'ts-rename-user',
          skills: ['immutability'],
          fn: 'renameUser',
          prompt: 'With `type User = { id: number; username: string }`, export `renameUser(user: User, username: string): User` returning a NEW user with the updated username.',
          cases: [
            { args: [{ id: 1, username: 'old' }, 'new'], expect: { id: 1, username: 'new' } },
          ],
          starter: 'type User = { id: number; username: string };\n\nexport function renameUser(user: User, username: string): User {\n  // your code here\n}\n',
          sol: code`
            type User = { id: number; username: string };

            export function renameUser(user: User, username: string): User {
              return { ...user, username };
            }
          `,
          hints: ['Spread and override.'],
          why: 'The spread-override update yet again — by now it should be muscle memory, and that’s deliberate: update functions in real apps (PATCH handlers, form submissions) are 90% this exact shape, differing only in which typed field changes.',
        },
        {
          slug: 'ts-is-published',
          fn: 'isPublished',
          prompt: "With `type Post = { id: number; title: string; status: 'draft' | 'published' }`, export `isPublished(post: Post): boolean`.",
          cases: [
            { args: [{ id: 1, title: 'A', status: 'published' }], expect: true },
            { args: [{ id: 2, title: 'B', status: 'draft' }], expect: false },
          ],
          difficulty: 1,
          starter: "type Post = { id: number; title: string; status: 'draft' | 'published' };\n\nexport function isPublished(post: Post): boolean {\n  // your code here\n}\n",
          sol: code`
            type Post = { id: number; title: string; status: 'draft' | 'published' };

            export function isPublished(post: Post): boolean {
              return post.status === 'published';
            }
          `,
          hints: ['Compare against the literal.'],
          why: 'A one-line predicate still earns its name: `posts.filter(isPublished)` reads like the requirement, and when "published" someday splits into "published | scheduled", there is ONE comparison to revisit instead of a dozen inline ones.',
        },
        {
          slug: 'ts-to-summary',
          skills: ['data-transformation'],
          fn: 'toSummary',
          prompt: "With `type Post = { id: number; authorId: number; title: string; body: string }`, export `toSummary(post: Post): { id: number; title: string }` — a trimmed-down shape for list endpoints, containing ONLY id and title.",
          cases: [
            { args: [{ id: 1, authorId: 9, title: 'Hello', body: 'long text...' }], expect: { id: 1, title: 'Hello' } },
          ],
          starter: 'type Post = { id: number; authorId: number; title: string; body: string };\n\nexport function toSummary(post: Post): { id: number; title: string } {\n  // your code here\n}\n',
          sol: code`
            type Post = { id: number; authorId: number; title: string; body: string };

            export function toSummary(post: Post): { id: number; title: string } {
              return { id: post.id, title: post.title };
            }
          `,
          hints: ['Build a fresh object with just the two fields — spreading would carry everything along.'],
          why: 'Projection functions shrink entities for transport — a list endpoint shipping full bodies wastes bandwidth and can leak fields. The explicit two-field literal (NOT `{ ...post }`) is essential: the return type would not catch extra properties riding along, since structural typing permits them.',
        },
        {
          slug: 'ts-user-index',
          skills: ['data-transformation'],
          fn: 'indexUsernames',
          prompt: 'With `type User = { id: number; username: string }`, export `indexUsernames(users: User[]): Record<number, string>` mapping each id to its username.',
          cases: [
            { args: [[{ id: 1, username: 'ada' }, { id: 2, username: 'bob' }]], expect: { 1: 'ada', 2: 'bob' } },
            { args: [[]], expect: {} },
          ],
          starter: 'type User = { id: number; username: string };\n\nexport function indexUsernames(users: User[]): Record<number, string> {\n  // your code here\n}\n',
          sol: code`
            type User = { id: number; username: string };

            export function indexUsernames(users: User[]): Record<number, string> {
              const index: Record<number, string> = {};
              for (const u of users) {
                index[u.id] = u.username;
              }
              return index;
            }
          `,
          hints: ['Loop and assign index[u.id] = u.username.'],
          why: 'Building an index turns O(n) lookups into O(1): resolve a thousand authorIds against this Record instead of calling users.find a thousand times. The blog-stats challenge ahead is cleaner with exactly this helper — recognize when to precompute a lookup.',
        },
        {
          slug: 'ts-comments-for-post',
          skills: ['data-transformation'],
          fn: 'commentsForPost',
          prompt: 'With `type Comment = { id: number; postId: number; text: string }`, export `commentsForPost(comments: Comment[], postId: number): string[]` returning just the TEXT of each comment on that post, in order.',
          cases: [
            {
              args: [[{ id: 1, postId: 5, text: 'First' }, { id: 2, postId: 6, text: 'Other' }, { id: 3, postId: 5, text: 'Second' }], 5],
              expect: ['First', 'Second'],
            },
            { args: [[], 1], expect: [] },
          ],
          starter: 'type Comment = { id: number; postId: number; text: string };\n\nexport function commentsForPost(comments: Comment[], postId: number): string[] {\n  // your code here\n}\n',
          sol: code`
            type Comment = { id: number; postId: number; text: string };

            export function commentsForPost(comments: Comment[], postId: number): string[] {
              return comments.filter((c) => c.postId === postId).map((c) => c.text);
            }
          `,
          hints: ['filter by the foreign key, then map to the text field.'],
          why: 'filter-then-map with the types flowing through: Comment[] → Comment[] → string[]. This is the in-memory equivalent of `SELECT text FROM comments WHERE post_id = ?` — the filter is the WHERE, the map is the SELECT column list.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          language: 'ts',
          prompt: p.prompt,
          starter: p.starter,
          solution: p.sol,
          tests: [
            { name: `${p.fn} is exported`, code: `assert.equal(typeof mod.${p.fn}, 'function', 'export a function named ${p.fn}');` },
            ...p.cases.map((c, i) => ({
              name: `${p.fn}(…) case ${i + 1}${p.pure ? ' (inputs frozen)' : ''}`,
              code: p.pure
                ? `const freeze = (v) => { if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(freeze); } return v; };
                   const args = freeze(${JSON.stringify(c.args)});
                   let got;
                   try { got = mod.${p.fn}(...args); } catch (error) { if (error instanceof TypeError) assert.fail('${p.fn} must not modify its input (' + error.message + ')'); throw error; }
                   assert.deepStrictEqual(got, ${JSON.stringify(c.expect)});`
                : `assert.deepStrictEqual(mod.${p.fn}(...${JSON.stringify(c.args)}), ${JSON.stringify(c.expect)});`,
            })),
          ],
          hints: p.hints,
          explanation: p.why,
          tier: p.tier,
          typeTests: p.typeTests,
          forbid: p.forbid,
        })
    ),
    codeEx({
      slug: 'ts-no-mutate-append',
      skills: ['immutability'],
      title: 'Prove the append is pure',
      language: 'ts',
      prompt:
        "With `type Tag = { id: number; name: string }`, export `addTag(tags: Tag[], name: string): Tag[]` appending `{ id: tags.length + 1, name }` WITHOUT mutating the input (the test holds a reference and checks).",
      starter: 'type Tag = { id: number; name: string };\n\nexport function addTag(tags: Tag[], name: string): Tag[] {\n  // your code here\n}\n',
      solution: code`
        type Tag = { id: number; name: string };

        export function addTag(tags: Tag[], name: string): Tag[] {
          return [...tags, { id: tags.length + 1, name }];
        }
      `,
      tests: [
        { name: 'exports addTag', code: "assert.equal(typeof mod.addTag, 'function', 'export addTag');" },
        { name: 'appends with next id', code: "assert.deepStrictEqual(mod.addTag([{ id: 1, name: 'js' }], 'ts'), [{ id: 1, name: 'js' }, { id: 2, name: 'ts' }]);" },
        { name: 'input not mutated', code: "const before = [{ id: 1, name: 'js' }]; mod.addTag(before, 'ts'); assert.equal(before.length, 1, 'input array must be unchanged');" },
        { name: 'from empty', code: "assert.deepStrictEqual(mod.addTag([], 'first'), [{ id: 1, name: 'first' }]);" },
      ],
      hints: ['Spread into a new array; derive the id from the current length.'],
      explanation:
        'Deriving the id from `tags.length + 1` works for an append-only in-memory store (ids 1..n), and the purity requirement — verified by the held-reference test — is what makes the function safe to use in reducers and React state. Note what types did NOT catch here: `push` would compile fine; immutability remains a tested convention.',
    }),
    codeEx({
      slug: 'ts-blog-stats-challenge',
      skills: ['data-transformation'],
      title: 'Challenge: blog dashboard stats',
      language: 'ts',
      difficulty: 3,
      prompt: code`
        Define \`User { id: number; username: string }\`, \`Post { id: number; authorId: number; title: string; status: 'draft' | 'published' }\`, and \`Comment { id: number; postId: number; text: string }\` (type or interface — your choice). Export \`blogStats(users: User[], posts: Post[], comments: Comment[]): { userCount: number; publishedCount: number; draftCount: number; commentsPerPost: number; topAuthor: string | null }\`:
        - counts as named
        - \`commentsPerPost\`: comments.length / published count, \`Math.round\`ed — \`0\` when there are no published posts
        - \`topAuthor\`: username of the author with the most PUBLISHED posts (first on ties, by order of first appearance in posts); \`null\` when there are no published posts. Assume every authorId has a matching user.
      `,
      starter: code`
        type User = { id: number; username: string };
        type Post = { id: number; authorId: number; title: string; status: 'draft' | 'published' };
        type Comment = { id: number; postId: number; text: string };

        export function blogStats(users: User[], posts: Post[], comments: Comment[]): { userCount: number; publishedCount: number; draftCount: number; commentsPerPost: number; topAuthor: string | null } {
          // your code here
        }
      `,
      solution: code`
        type User = { id: number; username: string };
        type Post = { id: number; authorId: number; title: string; status: 'draft' | 'published' };
        type Comment = { id: number; postId: number; text: string };

        export function blogStats(users: User[], posts: Post[], comments: Comment[]): { userCount: number; publishedCount: number; draftCount: number; commentsPerPost: number; topAuthor: string | null } {
          const published = posts.filter((p) => p.status === 'published');
          const draftCount = posts.length - published.length;

          const byAuthor: Record<number, number> = {};
          let topAuthorId: number | null = null;
          let best = 0;
          for (const p of published) {
            byAuthor[p.authorId] = (byAuthor[p.authorId] ?? 0) + 1;
            if (byAuthor[p.authorId] > best) {
              best = byAuthor[p.authorId];
              topAuthorId = p.authorId;
            }
          }

          const topUser = topAuthorId === null ? null : users.find((u) => u.id === topAuthorId) ?? null;

          return {
            userCount: users.length,
            publishedCount: published.length,
            draftCount,
            commentsPerPost: published.length === 0 ? 0 : Math.round(comments.length / published.length),
            topAuthor: topUser === null ? null : topUser.username,
          };
        }
      `,
      tests: [
        { name: 'exports blogStats', code: "assert.equal(typeof mod.blogStats, 'function', 'export blogStats');" },
        {
          name: 'full dashboard',
          code: "const users = [{ id: 10, username: 'ada' }, { id: 20, username: 'bob' }]; const posts = [{ id: 1, authorId: 10, title: 'A', status: 'published' }, { id: 2, authorId: 20, title: 'B', status: 'published' }, { id: 3, authorId: 10, title: 'C', status: 'published' }, { id: 4, authorId: 20, title: 'D', status: 'draft' }]; const comments = [{ id: 1, postId: 1, text: 'x' }, { id: 2, postId: 1, text: 'y' }, { id: 3, postId: 2, text: 'z' }]; assert.deepStrictEqual(mod.blogStats(users, posts, comments), { userCount: 2, publishedCount: 3, draftCount: 1, commentsPerPost: 1, topAuthor: 'ada' });",
        },
        { name: 'no published posts', code: "assert.deepStrictEqual(mod.blogStats([{ id: 1, username: 'solo' }], [{ id: 1, authorId: 1, title: 'X', status: 'draft' }], []), { userCount: 1, publishedCount: 0, draftCount: 1, commentsPerPost: 0, topAuthor: null });" },
        { name: 'tie goes to first appearing author', code: "const r = mod.blogStats([{ id: 1, username: 'first' }, { id: 2, username: 'second' }], [{ id: 1, authorId: 1, title: 'A', status: 'published' }, { id: 2, authorId: 2, title: 'B', status: 'published' }], []); assert.equal(r.topAuthor, 'first');" },
        { name: 'empty everything', code: 'assert.deepStrictEqual(mod.blogStats([], [], []), { userCount: 0, publishedCount: 0, draftCount: 0, commentsPerPost: 0, topAuthor: null });' },
      ],
      hints: [
        'Filter published once and reuse it for three of the five stats.',
        'Count published posts per author in a Record<number, number>, tracking the best as you go — strictly-greater keeps the first on ties.',
        'Guard the division (no published posts → 0) and resolve topAuthorId to a username at the end, returning string | null honestly.',
      ],
      explanation:
        'This is a real dashboard endpoint in miniature: three related collections, filtered, aggregated, joined (authorId → username), with divide-by-zero and empty-data edges all handled. The typed seams did quiet work throughout — the status filter is checked against the literal union, the Record tally is numerically typed, and `topAuthor: string | null` forces the UI to design its empty state. The strictly-greater tie rule and the single-pass best-tracking both echo earlier exercises; challenges at this level are compositions of patterns you already own.',
    }),
  ]
);

export default module_('unions-narrowing', 'Unions & Narrowing', [
  unionsLesson,
  narrowingLesson,
  unknownLesson,
  literalsLesson,
  aliasesLesson,
].map(withExplain));
