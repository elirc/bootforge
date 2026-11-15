import { lesson, quiz, outputEx, variants, code } from '../_lib.mjs';
import { tsFnEx, tsCodeEx, tsPureFnEx, TS_CONVENTION } from './_shared.mjs';

export default lesson(
  'api-data-types',
  'API Data: DTOs, Page<T>, and Normalization',
  `
${TS_CONVENTION}

## The wire shape is not your shape

What the API sends (the **DTO** — data transfer object) is optimized for the server: snake_case, nullable everything, nested envelopes. Components deserve a **view model**: the fields the UI needs, in UI shapes, with nulls resolved. A **mapper** converts at the boundary:

\`\`\`ts
interface UserDto {
  id: number;
  first_name: string;
  last_name: string | null;
  avatar_url: string | null;
}

interface UserVM {
  id: number;
  fullName: string;        // built, trimmed
  avatarUrl: string;       // null resolved to a default
}

function toUserVM(dto: UserDto): UserVM {
  return {
    id: dto.id,
    fullName: (dto.first_name + ' ' + (dto.last_name ?? '')).trim(),
    avatarUrl: dto.avatar_url ?? '/img/default-avatar.png',
  };
}
\`\`\`

Every \`??\` is a decision made ONCE, at the boundary — no component ever writes \`user.avatar_url ?? default\` again.

## Envelopes and normalization

Paginated APIs wrap data: \`Page<T> = { items: T[]; page: number; totalPages: number }\`. Generic helpers (\`mapPage\`, \`emptyPage\`) work for every T.

Lists keyed by id beat arrays for lookup-heavy state. The **normalized** shape is:

\`\`\`ts
{ byId: Record<string, T>, allIds: string[] }   // allIds preserves order
\`\`\`

### Common mistakes

- Spreading DTO fields into state "for later" — snake_case leaks everywhere, and nobody knows which fields are trusted.
- \`||\` instead of \`??\` (a 0 or '' from the API becomes your default).
- Normalizing but forgetting \`allIds\` — objects don't promise ordering; the array does.
`,
  [
    quiz({
      slug: 'quiz-why-map',
      prompt: 'Why map DTOs to view models at the fetch boundary instead of using API objects directly in components?',
      options: [
        'JSON objects are read-only',
        'Nulls and renames are handled once; an API change touches one mapper',
        'DTOs are slower to render',
        'React cannot render snake_case fields, so every field has to be renamed before use',
      ],
      answer: 1,
      explanation:
        'The mapper is a firewall: on one side, whatever the server sends (nullable, snake_case, versioned); on the other, exactly what the UI consumes. When the API renames a field, the compiler flags ONE function. Components full of `data.user_profile?.avatar_url ?? ...` mean the firewall is missing.',
    }),
    quiz({
      slug: 'quiz-optional-chain',
      prompt: 'The DTO has `company: { name: string } | null`. Which expression safely produces a display string with fallback?',
      options: [
        '`dto.company.name || "—"`',
        '`dto.company?.name ?? "—"`',
        '`dto.company && dto.company.name`',
        '`dto.company!.name`',
      ],
      answer: 1,
      explanation:
        '`?.` short-circuits to undefined when company is null; `??` then supplies the fallback. Option 1 crashes on null; option 3 evaluates to null (not a string) with no fallback; option 4 (`!`) ASSERTS non-null — lying to the compiler and keeping the runtime crash.',
    }),
    outputEx({
      slug: 'output-mapper-boundary',
      title: 'Predict the output: nulls die at the boundary',
      language: 'ts',
      code: code`
        interface Dto { nick: string | null; score: number | null }
        interface VM { nick: string; score: number }
        function toVM(d: Dto): VM {
          return { nick: d.nick ?? 'anon', score: d.score ?? 0 };
        }
        const raw: Dto[] = [
          { nick: 'ada', score: 10 },
          { nick: null, score: null },
          { nick: '', score: 0 },
        ];
        for (const vm of raw.map(toVM)) {
          console.log(vm.nick + ':' + vm.score);
        }
      `,
      difficulty: 2,
      hints: ['?? replaces only null/undefined — the empty string and 0 survive.'],
      explanation:
        "ada:10, anon:0, :0. The third line is the point: `''` and `0` are REAL API values and `??` respects them — `||` would have turned them into 'anon' and 0-as-default indistinguishably. After the mapper, no VM field can be null, so components never check.",
    }),
    tsFnEx({
      slug: 'user-dto-mapper',
      title: 'toUserVM',
      prompt: code`
        Export \`toUserVM(dto)\` mapping
        \`UserDto = { id: number; first_name: string; last_name: string | null; avatar_url: string | null; followers: number | null }\` to
        \`UserVM = { id: number; fullName: string; avatarUrl: string; followers: number }\`:
        - fullName: first_name + ' ' + last_name, trimmed (null last_name → just first_name, no stray space)
        - avatarUrl: avatar_url ?? '/img/default.png'
        - followers: followers ?? 0
      `,
      fn: 'toUserVM',
      cases: [
        {
          args: [{ id: 1, first_name: 'Ada', last_name: 'Lovelace', avatar_url: '/a.png', followers: 42 }],
          expect: { id: 1, fullName: 'Ada Lovelace', avatarUrl: '/a.png', followers: 42 },
        },
        {
          args: [{ id: 2, first_name: 'Bo', last_name: null, avatar_url: null, followers: null }],
          expect: { id: 2, fullName: 'Bo', avatarUrl: '/img/default.png', followers: 0 },
        },
        {
          args: [{ id: 3, first_name: 'Cy', last_name: null, avatar_url: null, followers: 0 }],
          expect: { id: 3, fullName: 'Cy', avatarUrl: '/img/default.png', followers: 0 },
        },
      ],
      difficulty: 2,
      starter: code`
        interface UserDto {
          id: number;
          first_name: string;
          last_name: string | null;
          avatar_url: string | null;
          followers: number | null;
        }

        interface UserVM {
          id: number;
          fullName: string;
          avatarUrl: string;
          followers: number;
        }

        export function toUserVM(dto: UserDto): UserVM {
          // your code here
        }
      `,
      solution: code`
        interface UserDto {
          id: number;
          first_name: string;
          last_name: string | null;
          avatar_url: string | null;
          followers: number | null;
        }

        interface UserVM {
          id: number;
          fullName: string;
          avatarUrl: string;
          followers: number;
        }

        export function toUserVM(dto: UserDto): UserVM {
          return {
            id: dto.id,
            fullName: (dto.first_name + ' ' + (dto.last_name ?? '')).trim(),
            avatarUrl: dto.avatar_url ?? '/img/default.png',
            followers: dto.followers ?? 0,
          };
        }
      `,
      hints: ["Every nullable DTO field needs a decision; the view model has no nulls.", 'Three ?? decisions and one trim; the VM type makes every field non-null.'],
      explanation:
        'Each nullable wire field gets exactly one resolution rule, encoded in the mapper and in the VM type (no `| null` anywhere). The trim handles the composed-name edge: `"Bo " → "Bo"`. Downstream code reads `user.fullName` with zero defensiveness.',
    }),
    tsCodeEx({
      slug: 'page-helpers',
      title: 'Page<T> helpers: mapPage and emptyPage',
      prompt: code`
        The API envelope is \`Page<T> = { items: T[]; page: number; totalPages: number; totalItems: number }\`.
        Export TWO functions:
        - \`mapPage<T, U>(page: Page<T>, fn: (item: T) => U): Page<U>\` — same envelope, items mapped.
        - \`emptyPage<T>(): Page<T>\` — \`{ items: [], page: 1, totalPages: 1, totalItems: 0 }\` (a safe initial state).
      `,
      difficulty: 2,
      starter: code`
        interface Page<T> {
          items: T[];
          page: number;
          totalPages: number;
          totalItems: number;
        }

        export function mapPage<T, U>(page: Page<T>, fn: (item: T) => U): Page<U> {
          // your code here
        }

        export function emptyPage<T>(): Page<T> {
          // your code here
        }
      `,
      solution: code`
        interface Page<T> {
          items: T[];
          page: number;
          totalPages: number;
          totalItems: number;
        }

        export function mapPage<T, U>(page: Page<T>, fn: (item: T) => U): Page<U> {
          return { ...page, items: page.items.map(fn) };
        }

        export function emptyPage<T>(): Page<T> {
          return { items: [], page: 1, totalPages: 1, totalItems: 0 };
        }
      `,
      tests: [
        {
          name: 'mapPage transforms items, keeps envelope',
          code: `
            assert.equal(typeof mod.mapPage, 'function', 'export mapPage');
            const page = { items: [{ n: 1 }, { n: 2 }], page: 3, totalPages: 9, totalItems: 17 };
            const out = mod.mapPage(page, (x) => x.n * 10);
            assert.deepStrictEqual(out, { items: [10, 20], page: 3, totalPages: 9, totalItems: 17 });
          `,
        },
        {
          name: 'mapPage does not mutate the input',
          code: `
            const page = { items: [1], page: 1, totalPages: 1, totalItems: 1 };
            mod.mapPage(page, (x) => x + 1);
            assert.deepStrictEqual(page, { items: [1], page: 1, totalPages: 1, totalItems: 1 });
          `,
        },
        {
          name: 'emptyPage is the safe zero state',
          code: `
            assert.equal(typeof mod.emptyPage, 'function', 'export emptyPage');
            assert.deepStrictEqual(mod.emptyPage(), { items: [], page: 1, totalPages: 1, totalItems: 0 });
          `,
        },
        {
          name: 'each emptyPage call returns a FRESH object',
          code: `
            const a = mod.emptyPage();
            const b = mod.emptyPage();
            assert.notStrictEqual(a, b, 'a shared singleton would let one consumer corrupt another');
            assert.notStrictEqual(a.items, b.items);
          `,
        },
      ],
      hints: [
        'mapPage: spread the envelope, replace items with the mapped array.',
        'emptyPage: return a NEW literal every call — never a module-level constant.',
      ],
      explanation:
        'Combining mapPage with a DTO mapper gives `mapPage(dtoPage, toUserVM)` — the entire API response converted in one expression with full type flow (`Page<UserDto>` → `Page<UserVM>`). The fresh-object test on emptyPage guards a real footgun: a shared mutable `[]` singleton becomes cross-component shared state the first time someone pushes into it.',
    }),
    tsPureFnEx({
      slug: 'normalize-list',
      title: 'Normalize: array → byId + allIds',
      prompt: code`
        Export \`normalize(items)\` for \`items: { id: string; [k: string]: unknown }[]\` returning
        \`{ byId: Record<string, item>, allIds: string[] }\` — allIds in input order. A later duplicate id
        OVERWRITES the earlier item in byId but allIds keeps ONE entry (the first position). No input mutation.
      `,
      fn: 'normalize',
      cases: [
        {
          args: [[{ id: 'a', v: 1 }, { id: 'b', v: 2 }]],
          expect: { byId: { a: { id: 'a', v: 1 }, b: { id: 'b', v: 2 } }, allIds: ['a', 'b'] },
        },
        {
          args: [[{ id: 'a', v: 1 }, { id: 'a', v: 9 }]],
          expect: { byId: { a: { id: 'a', v: 9 } }, allIds: ['a'] },
        },
        { args: [[]], expect: { byId: {}, allIds: [] } },
      ],
      difficulty: 2,
      starter: code`
        interface Entity { id: string }

        export function normalize<T extends Entity>(items: T[]): { byId: Record<string, T>; allIds: string[] } {
          // your code here
        }
      `,
      solution: code`
        interface Entity { id: string }

        export function normalize<T extends Entity>(items: T[]): { byId: Record<string, T>; allIds: string[] } {
          const byId: Record<string, T> = {};
          const allIds: string[] = [];
          for (const item of items) {
            if (!(item.id in byId)) allIds.push(item.id);
            byId[item.id] = item;
          }
          return { byId, allIds };
        }
      `,
      hints: [
        'One pass: push the id to allIds only when unseen; always write byId (last wins).',
        'The `in` operator checks key presence.',
      ],
      explanation:
        'The normalized shape serves both access patterns: O(1) lookup through byId, stable render order through allIds. The duplicate rule (byId last-wins, allIds first-position) makes re-normalizing a refreshed response deterministic. `T extends { id: string }` is the generic constraint from the components lesson, reused for data.',
    }),
    tsFnEx({
      slug: 'denormalize-list',
      title: 'Denormalize for rendering',
      prompt: code`
        Export \`denormalize(store)\` for \`{ byId: Record<string, T>, allIds: string[] }\`, returning the items
        as an array in allIds order. Ids missing from byId are SKIPPED (a dangling id must not produce undefined holes).
      `,
      fn: 'denormalize',
      cases: [
        {
          args: [{ byId: { a: { id: 'a', v: 1 }, b: { id: 'b', v: 2 } }, allIds: ['b', 'a'] }],
          expect: [{ id: 'b', v: 2 }, { id: 'a', v: 1 }],
        },
        {
          args: [{ byId: { a: { id: 'a' } }, allIds: ['a', 'ghost'] }],
          expect: [{ id: 'a' }],
        },
        { args: [{ byId: {}, allIds: [] }], expect: [] },
      ],
      difficulty: 2,
      starter: code`
        export function denormalize<T>(store: { byId: Record<string, T>; allIds: string[] }): T[] {
          // your code here
        }
      `,
      solution: code`
        export function denormalize<T>(store: { byId: Record<string, T>; allIds: string[] }): T[] {
          return store.allIds
            .map((id) => store.byId[id])
            .filter((item): item is T => item !== undefined);
        }
      `,
      hints: [
        'map ids to items, then filter out undefined.',
        'The `item is T` predicate tells TypeScript the filter removed undefined from the type.',
      ],
      explanation:
        'The inverse mapping, with defensive handling of dangling ids (deletion raced ordering, partial updates). `(item): item is T` is a TYPE GUARD signature — it teaches the compiler that the filtered array has no undefined, so the return type is a clean T[] rather than (T | undefined)[].',
    }),
    ...variants(
      [
        {
          slug: 'product-dto-mapper',
          fn: 'toProductVM',
          desc: code`
            maps \`ProductDto = { sku: string; name: string; price_cents: number; sale_price_cents: number | null; tags: string[] | null }\` to
            \`ProductVM = { sku: string; name: string; displayPrice: string; onSale: boolean; tags: string[] }\`:
            - effective cents = sale_price_cents ?? price_cents; displayPrice = '$' + (cents / 100).toFixed(2)
            - onSale = sale_price_cents !== null AND sale_price_cents < price_cents
            - tags = tags ?? []
          `,
          cases: [
            {
              args: [{ sku: 'A1', name: 'Mug', price_cents: 1500, sale_price_cents: 999, tags: ['kitchen'] }],
              expect: { sku: 'A1', name: 'Mug', displayPrice: '$9.99', onSale: true, tags: ['kitchen'] },
            },
            {
              args: [{ sku: 'B2', name: 'Pen', price_cents: 300, sale_price_cents: null, tags: null }],
              expect: { sku: 'B2', name: 'Pen', displayPrice: '$3.00', onSale: false, tags: [] },
            },
            {
              args: [{ sku: 'C3', name: 'Hat', price_cents: 1000, sale_price_cents: 1000, tags: null }],
              expect: { sku: 'C3', name: 'Hat', displayPrice: '$10.00', onSale: false, tags: [] },
            },
          ],
          sol: code`
            interface ProductDto {
              sku: string;
              name: string;
              price_cents: number;
              sale_price_cents: number | null;
              tags: string[] | null;
            }

            interface ProductVM {
              sku: string;
              name: string;
              displayPrice: string;
              onSale: boolean;
              tags: string[];
            }

            export function toProductVM(dto: ProductDto): ProductVM {
              const cents = dto.sale_price_cents ?? dto.price_cents;
              return {
                sku: dto.sku,
                name: dto.name,
                displayPrice: '$' + (cents / 100).toFixed(2),
                onSale: dto.sale_price_cents !== null && dto.sale_price_cents < dto.price_cents,
                tags: dto.tags ?? [],
              };
            }
          `,
          hint: 'Resolve the effective cents first; onSale needs BOTH conditions (a "sale" at full price is not on sale).',
          hint2: "const cents = dto.sale_price_cents ?? dto.price_cents; const onSale = dto.sale_price_cents !== null && dto.sale_price_cents < dto.price_cents;",
          why: 'The mapper computes PRESENTATION facts (displayPrice, onSale) the server never sent — deriving them here, once, means product cards, carts, and search hits all agree on what "on sale" means. The equal-price case is the detail reviewers catch.',
        },
        {
          slug: 'order-dto-mapper',
          fn: 'toOrderVM',
          desc: code`
            maps \`OrderDto = { order_id: string; lines: Array<{ sku: string; qty: number; unit_cents: number }>; shipped_at: string | null }\` to
            \`OrderVM = { id: string; itemCount: number; totalCents: number; status: 'shipped' | 'processing' }\`:
            itemCount = sum of qty; totalCents = sum of qty * unit_cents; status = 'shipped' when shipped_at is non-null.
          `,
          cases: [
            {
              args: [{ order_id: 'o1', lines: [{ sku: 'a', qty: 2, unit_cents: 500 }, { sku: 'b', qty: 1, unit_cents: 250 }], shipped_at: '2026-01-01' }],
              expect: { id: 'o1', itemCount: 3, totalCents: 1250, status: 'shipped' },
            },
            {
              args: [{ order_id: 'o2', lines: [], shipped_at: null }],
              expect: { id: 'o2', itemCount: 0, totalCents: 0, status: 'processing' },
            },
            { args: [{ order_id: 'o2', lines: [], shipped_at: null }], expect: {"id":"o2","itemCount":0,"totalCents":0,"status":"processing"}, label: "no lines, not shipped" },
          ],
          sol: code`
            interface OrderDto {
              order_id: string;
              lines: Array<{ sku: string; qty: number; unit_cents: number }>;
              shipped_at: string | null;
            }

            interface OrderVM {
              id: string;
              itemCount: number;
              totalCents: number;
              status: 'shipped' | 'processing';
            }

            export function toOrderVM(dto: OrderDto): OrderVM {
              let itemCount = 0;
              let totalCents = 0;
              for (const line of dto.lines) {
                itemCount += line.qty;
                totalCents += line.qty * line.unit_cents;
              }
              return {
                id: dto.order_id,
                itemCount,
                totalCents,
                status: dto.shipped_at !== null ? 'shipped' : 'processing',
              };
            }
          `,
          hint: 'One loop accumulates both sums; the status is a null-check turned into a literal union.',
          hint2: "itemCount = sum of qty, totalCents = sum of qty * unit_cents, status = dto.shipped_at !== null ? 'shipped' : 'processing'.",
          why: 'Aggregating nested lines into VM scalars is the most common mapper job after null-resolution. Converting `shipped_at: string | null` into a two-member status union upgrades a "stringly" nullable into a type the UI can switch on exhaustively.',
        },
        {
          slug: 'comment-dto-mapper',
          fn: 'toCommentVM',
          desc: code`
            maps \`CommentDto = { id: number; body: string; author_name: string | null; edited: boolean | null }\` to
            \`CommentVM = { id: number; body: string; byline: string }\` where byline is
            (author_name ?? 'Anonymous') plus the suffix ' (edited)' only when edited is exactly true.
          `,
          cases: [
            { args: [{ id: 1, body: 'hi', author_name: 'Ada', edited: true }], expect: { id: 1, body: 'hi', byline: 'Ada (edited)' } },
            { args: [{ id: 2, body: 'yo', author_name: null, edited: null }], expect: { id: 2, body: 'yo', byline: 'Anonymous' } },
            { args: [{ id: 3, body: 'ok', author_name: 'Bo', edited: false }], expect: { id: 3, body: 'ok', byline: 'Bo' } },
          ],
          sol: code`
            interface CommentDto { id: number; body: string; author_name: string | null; edited: boolean | null }

            interface CommentVM { id: number; body: string; byline: string }

            export function toCommentVM(dto: CommentDto): CommentVM {
              const name = dto.author_name ?? 'Anonymous';
              return {
                id: dto.id,
                body: dto.body,
                byline: dto.edited === true ? name + ' (edited)' : name,
              };
            }
          `,
          nudge: "author_name and edited can both be null; decide what the view shows in each case.",
          hint: "`edited === true` — a nullable boolean has THREE states, and null must not count as edited.",
          why: '`boolean | null` is a three-state trap: `if (dto.edited)` and `if (!dto.edited)` both lie about null. The explicit `=== true` encodes the decision "unknown means not edited" visibly, which is exactly the kind of call that belongs at the mapping boundary.',
        },
      ],
      (p) =>
        tsFnEx({
          slug: p.slug,
          title: `DTO mapper: ${p.fn}`,
          prompt: `Export \`${p.fn}(dto)\` that ${p.desc}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(dto) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    tsPureFnEx({
      slug: 'upsert-entity',
      title: 'Normalized store: upsert',
      prompt: code`
        Export \`upsertEntity(store, entity)\` over \`{ byId: Record<string, T>, allIds: string[] }\` with \`entity: { id: string }\`:
        return a NEW store where byId gains/replaces the entity under its id, and allIds appends the id ONLY when new. No mutation.
      `,
      fn: 'upsertEntity',
      cases: [
        {
          args: [{ byId: { a: { id: 'a', v: 1 } }, allIds: ['a'] }, { id: 'b', v: 2 }],
          expect: { byId: { a: { id: 'a', v: 1 }, b: { id: 'b', v: 2 } }, allIds: ['a', 'b'] },
          freshRef: 0,
        },
        {
          args: [{ byId: { a: { id: 'a', v: 1 } }, allIds: ['a'] }, { id: 'a', v: 9 }],
          expect: { byId: { a: { id: 'a', v: 9 } }, allIds: ['a'] },
          freshRef: 0,
        },
        { args: [{ byId: { a: { id: 'a', v: 1 }, b: { id: 'b', v: 2 } }, allIds: ['a', 'b'] }, { id: 'a', v: 9 }], expect: {"byId":{"a":{"id":"a","v":9},"b":{"id":"b","v":2}},"allIds":["a","b"]}, label: "an existing id is replaced, not appended" },
      ],
      difficulty: 2,
      starter: code`
        interface Entity { id: string }

        export function upsertEntity<T extends Entity>(
          store: { byId: Record<string, T>; allIds: string[] },
          entity: T
        ): { byId: Record<string, T>; allIds: string[] } {
          // your code here
        }
      `,
      solution: code`
        interface Entity { id: string }

        export function upsertEntity<T extends Entity>(
          store: { byId: Record<string, T>; allIds: string[] },
          entity: T
        ): { byId: Record<string, T>; allIds: string[] } {
          const isNew = !(entity.id in store.byId);
          return {
            byId: { ...store.byId, [entity.id]: entity },
            allIds: isNew ? [...store.allIds, entity.id] : store.allIds,
          };
        }
      `,
      hints: [
        'byId: spread + computed key, always. allIds: append only when the id was absent.',
        'Reusing the SAME allIds array when nothing was added is correct and cheap.',
      ],
      explanation:
        'The normalized twin of the cart upsert: one spread updates the lookup, and order only changes for genuinely new entities (note allIds is REUSED untouched on replace — reference stability for free). This is the function a websocket "entity updated" handler calls.',
    }),
    tsPureFnEx({
      slug: 'remove-entity',
      title: 'Normalized store: remove',
      prompt: code`
        Export \`removeEntity(store, id)\`: return a NEW store without that entity — byId loses the key, allIds loses the id.
        Removing an absent id returns an equal store (new object is fine). No mutation.
      `,
      fn: 'removeEntity',
      cases: [
        {
          args: [{ byId: { a: { id: 'a' }, b: { id: 'b' } }, allIds: ['a', 'b'] }, 'a'],
          expect: { byId: { b: { id: 'b' } }, allIds: ['b'] },
          freshRef: 0,
        },
        {
          args: [{ byId: { a: { id: 'a' } }, allIds: ['a'] }, 'ghost'],
          expect: { byId: { a: { id: 'a' } }, allIds: ['a'] },
        },
        { args: [{ byId: { a: { id: 'a' } }, allIds: ['a'] }, 'zzz'], expect: {"byId":{"a":{"id":"a"}},"allIds":["a"]}, label: "absent id leaves an equal store" },
      ],
      difficulty: 2,
      starter: code`
        export function removeEntity<T>(
          store: { byId: Record<string, T>; allIds: string[] },
          id: string
        ): { byId: Record<string, T>; allIds: string[] } {
          // your code here
        }
      `,
      solution: code`
        export function removeEntity<T>(
          store: { byId: Record<string, T>; allIds: string[] },
          id: string
        ): { byId: Record<string, T>; allIds: string[] } {
          const { [id]: _removed, ...rest } = store.byId;
          return { byId: rest, allIds: store.allIds.filter((x) => x !== id) };
        }
      `,
      hints: ['Computed destructuring drops the key; filter drops the id.', "const { [id]: _removed, ...byId } = store.byId; return { byId, allIds: store.allIds.filter((x) => x !== id) };"],
      explanation:
        'Both halves of the normalized shape must change together — forget allIds and denormalize resurrects a ghost (or your defensive filter hides the bug). Pairing the two removals in one named function is how you make that impossible to forget.',
    }),
    tsFnEx({
      slug: 'select-by-ids',
      title: 'Normalized store: pick many',
      prompt: code`
        Export \`selectByIds(store, ids)\`: return the entities for the given ids, in the IDS' order, skipping missing ones.
        (This is how a "favorites" id list renders from the entity store.)
      `,
      fn: 'selectByIds',
      cases: [
        {
          args: [{ byId: { a: { id: 'a', v: 1 }, b: { id: 'b', v: 2 } }, allIds: ['a', 'b'] }, ['b', 'a']],
          expect: [{ id: 'b', v: 2 }, { id: 'a', v: 1 }],
        },
        {
          args: [{ byId: { a: { id: 'a' } }, allIds: ['a'] }, ['a', 'missing']],
          expect: [{ id: 'a' }],
        },
        { args: [{ byId: {}, allIds: [] }, []], expect: [] },
      ],
      difficulty: 2,
      starter: code`
        export function selectByIds<T>(
          store: { byId: Record<string, T>; allIds: string[] },
          ids: string[]
        ): T[] {
          // your code here
        }
      `,
      solution: code`
        export function selectByIds<T>(
          store: { byId: Record<string, T>; allIds: string[] },
          ids: string[]
        ): T[] {
          return ids
            .map((id) => store.byId[id])
            .filter((e): e is T => e !== undefined);
        }
      `,
      hints: ['Same map+type-guard-filter shape as denormalize, over an arbitrary id list.'],
      explanation:
        'Normalization’s payoff: any FEATURE list (favorites, selection, search hits) is just an id array joined against the single entity store — no duplicated entities to keep in sync. One source of entity truth, many cheap orderings.',
    }),
    quiz({
      slug: 'quiz-when-normalize',
      prompt: 'When does normalizing (byId/allIds) beat keeping a plain array in state?',
      options: [
        'Always — arrays are legacy',
        'When items are often looked up or updated by id',
        'Only for more than 1000 items, since smaller arrays are always faster to scan',
        'When the API returns XML',
      ],
      answer: 1,
      explanation:
        'A chat with incoming edits-by-id, entities referenced from several lists, or frequent single-item patches: byId turns each `find` into a key lookup and each update into `{ ...byId, [id]: next }`. For a small read-only list, the plain array is simpler and just fine — normalize when access patterns demand it.',
    }),
    tsPureFnEx({
      slug: 'merge-pages',
      title: 'Infinite scroll: merge pages',
      prompt: code`
        Export \`appendPage(acc, page)\` over \`Page<T> = { items: T[]; page: number; totalPages: number; totalItems: number }\`:
        return a NEW Page whose items are \`acc.items\` followed by \`page.items\`, with page/totalPages/totalItems taken
        from the NEWER page (the envelope reflects the latest response). No mutation.
      `,
      fn: 'appendPage',
      cases: [
        {
          args: [
            { items: [1, 2], page: 1, totalPages: 3, totalItems: 5 },
            { items: [3, 4], page: 2, totalPages: 3, totalItems: 5 },
          ],
          expect: { items: [1, 2, 3, 4], page: 2, totalPages: 3, totalItems: 5 },
          freshRef: 0,
        },
        {
          args: [
            { items: [], page: 1, totalPages: 1, totalItems: 0 },
            { items: ['a'], page: 1, totalPages: 1, totalItems: 1 },
          ],
          expect: { items: ['a'], page: 1, totalPages: 1, totalItems: 1 },
        },
        { args: [{ items: [], page: 0, totalPages: 2, totalItems: 3 }, { items: ['a', 'b'], page: 1, totalPages: 2, totalItems: 4 }], expect: {"items":["a","b"],"page":1,"totalPages":2,"totalItems":4}, label: "envelope comes from the newer page" },
      ],
      difficulty: 2,
      starter: code`
        interface Page<T> { items: T[]; page: number; totalPages: number; totalItems: number }

        export function appendPage<T>(acc: Page<T>, page: Page<T>): Page<T> {
          // your code here
        }
      `,
      solution: code`
        interface Page<T> { items: T[]; page: number; totalPages: number; totalItems: number }

        export function appendPage<T>(acc: Page<T>, page: Page<T>): Page<T> {
          return { ...page, items: [...acc.items, ...page.items] };
        }
      `,
      hints: ['Spread the NEW page for the envelope, concatenate the item arrays.', "return { ...page, items: [...acc.items, ...page.items] };"],
      explanation:
        'Infinite scroll is a fold over appendPage: each response extends items while the envelope tracks the frontier. Spreading the NEWER page first makes the metadata rule (latest wins) fall out of spread order. Pair with uniqueBy when the server may resend boundary rows.',
    }),
    tsFnEx({
      slug: 'has-next-page',
      title: 'hasNextPage',
      prompt:
        'Export `hasNextPage(page)` over the same Page shape: true when `page.page < page.totalPages`. (The "Load more" button’s visibility, derived from the envelope.)',
      fn: 'hasNextPage',
      cases: [
        { args: [{ items: [], page: 1, totalPages: 3, totalItems: 30 }], expect: true },
        { args: [{ items: [], page: 3, totalPages: 3, totalItems: 30 }], expect: false },
        { args: [{ items: [], page: 1, totalPages: 1, totalItems: 0 }], expect: false },
      ],
      difficulty: 1,
      starter: code`
        interface Page<T> { items: T[]; page: number; totalPages: number; totalItems: number }

        export function hasNextPage<T>(page: Page<T>): boolean {
          // your code here
        }
      `,
      solution: code`
        interface Page<T> { items: T[]; page: number; totalPages: number; totalItems: number }

        export function hasNextPage<T>(page: Page<T>): boolean {
          return page.page < page.totalPages;
        }
      `,
      hints: ['One comparison on the envelope.'],
      explanation:
        'One-line selectors over envelopes are still worth exporting: "can I load more?" asked identically by the button, the scroll listener, and the prefetcher. When the API later adds cursors, this is the one function that changes.',
    }),
    quiz({
      slug: 'quiz-unknown-boundary',
      prompt: 'Some teams type raw fetch results as `unknown` (not the DTO interface) and validate before mapping. What does `unknown` buy over trusting the DTO type?',
      options: [
        'Nothing — they are equivalent',
        'The compiler forces a runtime check before any property is read',
        'unknown is faster to parse',
        'It enables optional chaining on every property that the response might be missing',
      ],
      answer: 1,
      explanation:
        'A DTO interface is a compile-time assumption; the server can still send anything. Typing the response `unknown` makes property access illegal until you narrow (schema validation à la zod, or hand-written guards) — turning "trust" into "verify". For graded exercises we trust the declared DTO; production boundaries increasingly verify.',
    }),
    tsCodeEx({
      slug: 'api-payload-challenge',
      title: 'Challenge: the full response pipeline',
      prompt: code`
        The server returns this DTO envelope:
        \`\`\`ts
        interface ApiResponse {
          data: {
            posts: Array<{
              post_id: string;
              title: string | null;
              author: { user_id: string; display_name: string | null } | null;
              like_count: number | null;
            }>;
          };
          meta: { page: number; total_pages: number } | null;
        }
        \`\`\`
        Export \`toFeedVM(res: ApiResponse)\` returning:
        \`\`\`ts
        {
          posts: { byId: Record<string, PostVM>; allIds: string[] };
          page: number;          // meta?.page ?? 1
          totalPages: number;    // meta?.total_pages ?? 1
        }
        // PostVM = { id: string; title: string;            // null → '(untitled)'
        //            authorName: string;                   // missing author or name → 'unknown'
        //            likes: number }                       // null → 0
        \`\`\`
        posts normalized in input order (duplicate post_ids: last wins in byId, first position in allIds).
      `,
      difficulty: 3,
      starter: code`
        interface ApiResponse {
          data: {
            posts: Array<{
              post_id: string;
              title: string | null;
              author: { user_id: string; display_name: string | null } | null;
              like_count: number | null;
            }>;
          };
          meta: { page: number; total_pages: number } | null;
        }

        interface PostVM { id: string; title: string; authorName: string; likes: number }

        export function toFeedVM(res: ApiResponse) {
          // your code here
        }
      `,
      solution: code`
        interface ApiResponse {
          data: {
            posts: Array<{
              post_id: string;
              title: string | null;
              author: { user_id: string; display_name: string | null } | null;
              like_count: number | null;
            }>;
          };
          meta: { page: number; total_pages: number } | null;
        }

        interface PostVM { id: string; title: string; authorName: string; likes: number }

        export function toFeedVM(res: ApiResponse) {
          const byId: Record<string, PostVM> = {};
          const allIds: string[] = [];
          for (const p of res.data.posts) {
            const vm: PostVM = {
              id: p.post_id,
              title: p.title ?? '(untitled)',
              authorName: p.author?.display_name ?? 'unknown',
              likes: p.like_count ?? 0,
            };
            if (!(vm.id in byId)) allIds.push(vm.id);
            byId[vm.id] = vm;
          }
          return {
            posts: { byId, allIds },
            page: res.meta?.page ?? 1,
            totalPages: res.meta?.total_pages ?? 1,
          };
        }
      `,
      tests: [
        {
          name: 'happy path maps and normalizes',
          code: `
            assert.equal(typeof mod.toFeedVM, 'function', 'export toFeedVM');
            const res = {
              data: { posts: [
                { post_id: 'p1', title: 'Hello', author: { user_id: 'u1', display_name: 'Ada' }, like_count: 3 },
                { post_id: 'p2', title: 'World', author: { user_id: 'u2', display_name: 'Bo' }, like_count: 1 },
              ] },
              meta: { page: 2, total_pages: 7 },
            };
            const vm = mod.toFeedVM(res);
            assert.deepStrictEqual(vm.posts.allIds, ['p1', 'p2']);
            assert.deepStrictEqual(vm.posts.byId.p1, { id: 'p1', title: 'Hello', authorName: 'Ada', likes: 3 });
            assert.equal(vm.page, 2);
            assert.equal(vm.totalPages, 7);
          `,
        },
        {
          name: 'every null gets its default',
          code: `
            const res = {
              data: { posts: [
                { post_id: 'p1', title: null, author: null, like_count: null },
                { post_id: 'p2', title: 'T', author: { user_id: 'u', display_name: null }, like_count: 0 },
              ] },
              meta: null,
            };
            const vm = mod.toFeedVM(res);
            assert.deepStrictEqual(vm.posts.byId.p1, { id: 'p1', title: '(untitled)', authorName: 'unknown', likes: 0 });
            assert.deepStrictEqual(vm.posts.byId.p2, { id: 'p2', title: 'T', authorName: 'unknown', likes: 0 });
            assert.equal(vm.page, 1);
            assert.equal(vm.totalPages, 1);
          `,
        },
        {
          name: 'duplicate ids: byId last wins, allIds first position',
          code: `
            const res = {
              data: { posts: [
                { post_id: 'p1', title: 'old', author: null, like_count: null },
                { post_id: 'p1', title: 'new', author: null, like_count: null },
              ] },
              meta: null,
            };
            const vm = mod.toFeedVM(res);
            assert.deepStrictEqual(vm.posts.allIds, ['p1']);
            assert.equal(vm.posts.byId.p1.title, 'new');
          `,
        },
        {
          name: 'empty posts',
          code: `
            const vm = mod.toFeedVM({ data: { posts: [] }, meta: null });
            assert.deepStrictEqual(vm.posts, { byId: {}, allIds: [] });
          `,
        },
      ],
      hints: [
        'Map each post to its VM first (four ?? / ?. decisions), then do the normalize loop.',
        'authorName needs a two-level resolution: author may be null AND display_name may be null — `p.author?.display_name ?? "unknown"` handles both.',
        'The meta envelope is nullable too: res.meta?.page ?? 1.',
      ],
      explanation:
        'A production-shaped pipeline: mapper (nulls and renames die), normalizer (render-ready shape), envelope defaults (nullable meta) — all in one boundary function with one output type. Note how `p.author?.display_name ?? "unknown"` collapses two independent nullables into one expression; that is optional chaining and nullish coalescing doing exactly the jobs they were designed for.',
    }),
  ]
);
