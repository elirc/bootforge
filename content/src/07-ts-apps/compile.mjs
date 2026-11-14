import { code } from '../_lib.mjs';
import { compileQuiz } from '../_ts.mjs';

// ---------- "Will it compile?" quizzes, one per core lesson (wave 15) ----------
// Each claim is checked by the real compiler when the course is built (content/src/_ts.mjs compileQuiz).

export const COMPILE = {
  'generic-functions': [
    compileQuiz({
      slug: 'compile-generic-keeps-type',
      title: 'Will it compile? A generic result',
      code: code`
        function firstOrNull<T>(items: T[]): T | null {
          return items.length ? items[0] : null;
        }
        const first = firstOrNull([3, 5, 8]);
        export const doubled: number = first * 2;
      `,
      answer: 18047,
      line: 5,
      compilesText: 'It compiles: `T` is inferred as `number`.',
      choices: [
        { code: 2322, text: 'Line 5: type `T` is not assignable to `number`.' },
        { code: 2558, text: 'Line 4: expected 1 type argument, but got 0.' },
        { code: 18047, text: 'Line 5: `first` is possibly `null`.' },
      ],
      explanation:
        'Inference fills in `T = number` from the argument, so `first` is `number | null`: the generic kept the element type and the `| null` in the signature. The compiler therefore insists on the empty case before arithmetic. No type argument is needed; inference supplies it.',
    }),
  ],
  'generic-constraints': [
    compileQuiz({
      slug: 'compile-keyof-typo',
      title: 'Will it compile? A misspelled key',
      code: code`
        function getProp<T, K extends keyof T>(obj: T, key: K): T[K] {
          return obj[key];
        }
        const user = { id: 7, name: 'Ada' };
        export const label = getProp(user, 'nmae');
      `,
      answer: 2345,
      line: 5,
      compilesText: 'It compiles; `label` is `undefined` at runtime.',
      choices: [
        { code: 2536, text: 'Line 2: type `K` cannot be used to index type `T`.' },
        { code: 2345, text: "Line 5: `'nmae'` is not assignable to `'id' | 'name'`." },
        { code: 2339, text: "Line 5: property `'nmae'` does not exist on type `{ id; name }`." },
      ],
      explanation:
        '`K extends keyof T` turns the second argument into the union of the object’s real keys, `"id" | "name"`, so the typo is rejected at the call. Inside the function, `obj[key]` is legal precisely because `K` is constrained to the keys of `T`.',
    }),
  ],
  'generic-data-structures': [
    compileQuiz({
      slug: 'compile-no-type-argument',
      title: 'Will it compile? A factory with no type argument',
      code: code`
        function createStack<T>() {
          const items: T[] = [];
          return { push(item: T) { items.push(item); }, size: () => items.length };
        }
        const stack = createStack();
        stack.push(1);
        stack.push('two');
        export const n: number = stack.size();
      `,
      answer: 'compiles',
      compilesText: 'It compiles: `T` falls back to `unknown`.',
      choices: [
        { code: 2558, text: 'Line 5: expected 1 type argument, but got 0.' },
        { code: 2345, text: "Line 7: `'two'` is not assignable to `number`." },
        { code: 2322, text: 'Line 8: `unknown` is not assignable to `number`.' },
      ],
      explanation:
        'With no argument to infer from and no explicit `<number>`, `T` falls back to `unknown`, and anything can be pushed: the stack silently accepts a number and a string. That is why factories like this are called with an explicit type argument, `createStack<number>()`, which would reject line 7.',
    }),
  ],
  'built-in-utility-types': [
    compileQuiz({
      slug: 'compile-omit-id',
      title: 'Will it compile? A create body with an id',
      code: code`
        type Task = { id: number; title: string; done: boolean };
        type NewTask = Omit<Task, 'id'>;
        export const draft: NewTask = { id: 1, title: 'Ship it', done: false };
      `,
      answer: 2353,
      line: 3,
      compilesText: 'It compiles: extra fields are allowed.',
      choices: [
        { code: 2353, text: "Line 3: `id` does not exist in type `NewTask`." },
        { code: 2741, text: 'Line 3: property `id` is missing in `NewTask`.' },
        { code: 2344, text: "Line 2: `'id'` does not satisfy the constraint." },
      ],
      explanation:
        '`Omit<Task, "id">` is `{ title: string; done: boolean }`, so a fresh object literal with an `id` fails the excess-property check. That is the point of a create DTO: the client cannot choose the id, and the type says so without a second hand-written shape.',
    }),
  ],
  'discriminated-unions': [
    compileQuiz({
      slug: 'compile-missing-case',
      title: 'Will it compile? A switch that misses a member',
      code: code`
        type Shape = { kind: 'square'; size: number } | { kind: 'circle'; radius: number };
        export function area(shape: Shape): number {
          switch (shape.kind) {
            case 'square':
              return shape.size * shape.size;
          }
        }
      `,
      answer: 2366,
      line: 2,
      compilesText: 'It compiles; circles get `undefined` at runtime.',
      choices: [
        { code: 2339, text: 'Line 5: property `size` does not exist on `Shape`.' },
        { code: 2322, text: 'Line 6: `undefined` is not assignable to return type `number`.' },
        { code: 2366, text: 'Line 2: the function lacks an ending return statement.' },
      ],
      explanation:
        'Inside `case "square"` the union is narrowed, so `shape.size` is fine. But the circle member has no case, so the function can fall off the end and return `undefined`, which the `number` return type does not allow. The compiler points at every switch that misses a member.',
    }),
  ],
  'type-safe-state': [
    compileQuiz({
      slug: 'compile-record-missing-state',
      title: 'Will it compile? A transition table',
      code: code`
        type Status = 'pending' | 'paid' | 'shipped';
        export const NEXT: Record<Status, Status[]> = {
          pending: ['paid'],
          paid: ['shipped'],
        };
      `,
      answer: 2741,
      line: 2,
      compilesText: 'It compiles; `NEXT.shipped` is `undefined`.',
      choices: [
        { code: 2322, text: "Line 4: `'shipped'` is not assignable to `never`." },
        { code: 2741, text: "Line 2: property `shipped` is missing in the table." },
        { code: 2353, text: "Line 3: `pending` does not exist in `Record<Status>`." },
      ],
      explanation:
        '`Record<Status, Status[]>` requires a key for every member of `Status`. Leaving out `shipped` (a terminal state, which should map to `[]`) is a compile error, so a status added later cannot slip through without its transitions being written down.',
    }),
  ],
  'runtime-validation': [
    compileQuiz({
      slug: 'compile-boolean-guard',
      title: 'Will it compile? A guard that returns boolean',
      code: code`
        function isUser(value: unknown): boolean {
          return typeof value === 'object' && value !== null && 'name' in value && typeof value.name === 'string';
        }
        export function greet(input: unknown): string {
          if (isUser(input)) return 'Hi ' + input.name;
          return 'Hi stranger';
        }
      `,
      answer: 18046,
      line: 5,
      compilesText: 'It compiles: `isUser` narrows `input`.',
      choices: [
        { code: 18046, text: 'Line 5: `input` is of type `unknown`.' },
        { code: 2339, text: 'Line 2: property `name` does not exist on `object`.' },
        { code: 2355, text: 'Line 1: a guard must return `value is User`.' },
      ],
      explanation:
        'The checks inside `isUser` are fine, but a plain `boolean` return tells the caller nothing, so `input` is still `unknown` on line 5. Declaring the return type `value is { name: string }` (a type predicate) is what carries the proof out of the function.',
    }),
  ],
  'schema-first-types': [
    compileQuiz({
      slug: 'compile-inferred-user',
      title: 'Will it compile? A type taken from a parser',
      code: code`
        const userSchema = {
          parse(value: unknown) {
            if (typeof value !== 'object' || value === null) throw new Error('not an object');
            const id = 'id' in value ? value.id : undefined;
            const name = 'name' in value ? value.name : undefined;
            if (typeof id !== 'number' || typeof name !== 'string') throw new Error('bad user');
            return { id, name };
          },
        };
        type User = ReturnType<typeof userSchema.parse>;
        export const ada: User = { id: 1 };
      `,
      answer: 2741,
      line: 11,
      compilesText: 'It compiles: `User` is inferred as `object`.',
      choices: [
        { code: 2322, text: 'Line 11: `{ id: number }` is not assignable to `never`.' },
        { code: 2339, text: 'Line 4: property `id` does not exist on the narrowed type `object`.' },
        { code: 2741, text: 'Line 11: property `name` is missing in `{ id: number }`.' },
      ],
      explanation:
        'After the checks, `id` is a `number` and `name` a `string`, so `parse` returns `{ id: number; name: string }` and `User` is exactly that. Nobody wrote the type by hand: it comes from the parser, so it cannot disagree with what the parser checks.',
    }),
  ],
  'api-types': [
    compileQuiz({
      slug: 'compile-dto-leak',
      title: 'Will it compile? Returning the row',
      code: code`
        type UserRow = { id: number; email: string; password_hash: string };
        type UserDto = { id: number; email: string };
        export function toDto(row: UserRow): UserDto {
          return row;
        }
      `,
      answer: 'compiles',
      compilesText: 'It compiles, and the response leaks `password_hash`.',
      choices: [
        { code: 2322, text: 'Line 4: type `UserRow` is not assignable to `UserDto`.' },
        { code: 2353, text: 'Line 4: `password_hash` does not exist in `UserDto`.' },
        { code: 2739, text: 'Line 3: `UserDto` is missing properties of `UserRow`.' },
      ],
      explanation:
        'Types are structural: a `UserRow` has everything a `UserDto` needs, so returning it is allowed, extra fields and all. The excess-property check only applies to fresh object literals. The compiler cannot stop this leak; an explicit field-by-field mapper does.',
    }),
  ],
};
