import { lesson, quiz, variants } from '../_lib.mjs';
import { queryEx, EMP_SEED, EMP_MD, SALES_SEED, SALES_MD } from './_sql.mjs';

export default lesson(
  'ranking-windows',
  'ROW_NUMBER, RANK & Top-N per Group',
  `
## Aggregating without collapsing

GROUP BY folds rows away; a **window function** computes across a set of rows while **keeping every row**. The OVER clause defines which rows each row gets to see:

\`\`\`sql
SELECT name, department, salary,
       ROW_NUMBER() OVER (PARTITION BY department
                          ORDER BY salary DESC, id) AS rn
FROM employees
ORDER BY department, rn;
\`\`\`

Line by line: \`PARTITION BY department\` splits the rows into per-department windows (like GROUP BY, but nothing collapses). \`ORDER BY salary DESC, id\` sorts **within each window** — the \`id\` tie-break makes numbering deterministic when salaries tie. \`ROW_NUMBER()\` then stamps 1, 2, 3… down each window. The final \`ORDER BY\` outside is separate: it orders the *output*; the one inside OVER orders the *computation*.

The three ranking functions differ only at ties: with salaries 9500, 7600, 7600, 6400 — **ROW_NUMBER** says 1,2,3,4 (arbitrary within the tie unless you add a tie-break), **RANK** says 1,2,2,4 (skips after ties), **DENSE_RANK** says 1,2,2,3 (no gaps).

Window functions are computed **after** WHERE/GROUP BY/HAVING, so you cannot filter on them directly — \`WHERE rn = 1\` is an error. Wrap the query and filter outside; that wrapper is the universal **top-N per group** recipe.

### Common mistakes

- \`WHERE ROW_NUMBER() OVER (...) <= 3\` — window results do not exist yet at WHERE time. Subquery (or CTE), then filter.
- Ranking without a deterministic ORDER BY inside OVER: ties get arbitrary row numbers that can change run to run.
- Confusing the two ORDER BYs — inside OVER shapes the window; outside shapes the output.
`,
  [
    quiz({
      slug: 'quiz-window-vs-groupby',
      prompt: 'What is the fundamental difference between a window function and GROUP BY aggregation?',
      options: [
        'GROUP BY collapses each group to one output row; a window function computes over related rows but every input row stays in the output, carrying the result alongside its own columns',
        'Window functions are faster versions of GROUP BY',
        'GROUP BY works on numbers, window functions on any type',
        'There is none — OVER () is syntactic sugar for GROUP BY',
      ],
      answer: 0,
      skills: ['sql-window'],
      explanation:
        'With GROUP BY department you get one row per department and lose the individuals. With AVG(salary) OVER (PARTITION BY department) every employee row survives, each annotated with its department\'s average — detail and summary side by side, which is exactly what reports like "salary vs team average" need.',
    }),
    quiz({
      slug: 'quiz-rank-vs-dense',
      prompt: 'Salaries in one window: 9500, 7600, 7600, 6400. What do RANK and DENSE_RANK assign (ordering by salary DESC)?',
      options: [
        'RANK: 1, 2, 2, 4 — the position after a tie skips; DENSE_RANK: 1, 2, 2, 3 — no gaps',
        'Both: 1, 2, 2, 3',
        'Both: 1, 2, 3, 4',
        'RANK: 1, 2, 2, 3 — no gap after the tie; DENSE_RANK: 1, 2, 2, 4 — the position after a tie skips',
      ],
      answer: 0,
      skills: ['sql-window'],
      explanation:
        'RANK counts rows: two rows share rank 2, so the next row is fourth (rank 4). DENSE_RANK counts distinct values: the next distinct salary is simply third. ROW_NUMBER would give the tied pair 2 and 3 in whatever order the tie-break (or chance) dictates. Pick by what the report means: "4th best salary" vs "3rd distinct salary level".',
    }),
    quiz({
      slug: 'quiz-window-in-where',
      prompt: 'Why does `SELECT ..., ROW_NUMBER() OVER (...) AS rn FROM t WHERE rn = 1` fail?',
      options: [
        'WHERE runs before window functions are computed, so rn does not exist yet; filter in an outer query or CTE instead',
        'rn is a reserved word',
        'ROW_NUMBER can only appear in ORDER BY',
        'It works in SQLite, which computes window functions first; only stricter databases such as PostgreSQL and MySQL reject it',
      ],
      answer: 0,
      skills: ['sql-window'],
      explanation:
        'Logical evaluation order is FROM → WHERE → GROUP BY → HAVING → window functions → SELECT output → ORDER BY. The filter stage simply predates the window stage. The idiom is mechanical: compute rn in an inner query, filter rn in the outer one — that two-layer shape is the top-N-per-group recipe.',
    }),
    ...variants(
      [
        {
          slug: 'overall-row-number',
          title: 'Company salary ranking',
          seed: 'emp',
          task: 'Export `query` returning every employee\'s `name`, `salary`, and `rn` — `ROW_NUMBER()` ordered by `salary` **descending**, ties broken by `id` — with the output ordered by `rn`.',
          sql: 'SELECT name, salary, ROW_NUMBER() OVER (ORDER BY salary DESC, id) AS rn FROM employees ORDER BY rn',
          hint: 'ROW_NUMBER() OVER (ORDER BY salary DESC, id) — no PARTITION BY means one window of all rows.',
          nudge: "A window function numbers rows in the order given inside OVER, without grouping them.",
          extra: [
            { name: "a new top salary takes number 1", sql: "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Hedy', 'Sales', 9999, 1);" },
            { name: "a tie on salary is broken by id", sql: "UPDATE employees SET salary = 9500 WHERE id = 10;" },
          ],
          why: 'Without PARTITION BY the whole table is one window, so rn is a company-wide leaderboard position. The id tie-break matters: three employees share 7600, and without it their 5-6-7 numbering would be arbitrary.',
        },
        {
          slug: 'rank-vs-dense-rank',
          title: 'RANK vs DENSE_RANK, live',
          seed: 'emp',
          task: 'Export `query` returning `name`, `salary`, `r` (`RANK()` by salary descending) and `d` (`DENSE_RANK()` by salary descending), ordered by `salary` descending then `name`.',
          sql: 'SELECT name, salary, RANK() OVER (ORDER BY salary DESC) AS r, DENSE_RANK() OVER (ORDER BY salary DESC) AS d FROM employees ORDER BY salary DESC, name',
          hint: 'Two window functions can share a query — each gets its own OVER clause.',
          nudge: "Both functions sort by salary; they differ only in what number follows a tie.",
          extra: [
            { name: "a three-way tie at the top", sql: "UPDATE employees SET salary = 9500 WHERE id IN (2, 3);" },
            { name: "breaking the 7600 tie removes the gap after it", sql: "UPDATE employees SET salary = 7700 WHERE id = 10;" },
          ],
          why: 'The data has real ties, so the two functions visibly diverge: the 7600 trio all take r=5, d=5, after which Edsger lands at r=8 but d=6. Ties need no tie-break here because tied rows receive equal ranks either way.',
        },
        {
          slug: 'dept-rank',
          title: 'Rank within department',
          seed: 'emp',
          task: 'Export `query` returning `name`, `department`, `salary`, and `dept_rank` — `DENSE_RANK()` by salary descending **within each department** — ordered by `department`, then `dept_rank`, then `name`.',
          sql: 'SELECT name, department, salary, DENSE_RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS dept_rank FROM employees ORDER BY department, dept_rank, name',
          hint: 'PARTITION BY department restarts the ranking per department.',
          nudge: "The ranking must start again at 1 for every department.",
          extra: [
            { name: "a transfer joins the ranking of the new department", sql: "UPDATE employees SET department = 'Sales' WHERE id = 10;" },
            { name: "a new Data top earner pushes the others down one rank", sql: "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Hedy', 'Data', 9000, 1);" },
          ],
          why: 'PARTITION BY is the per-group restart: each department gets its own 1, 2, 3…, so Barbara and Alan tie at Data\'s rank 2 while Engineering runs Ada, Linus, Grace, Ken. One query ranks every group simultaneously — no per-department loop in application code.',
        },
        {
          slug: 'top-earner-per-dept-window',
          title: 'Top earner per department, windowed',
          seed: 'emp',
          task: 'Export `query` returning `department`, `name`, `salary` of each department\'s **highest-paid** employee, via `ROW_NUMBER()` partitioned by department (ordered by salary descending, ties by `id`) wrapped in a subquery filtered to `rn = 1`, ordered by `department`.',
          sql: 'SELECT department, name, salary FROM (SELECT department, name, salary, ROW_NUMBER() OVER (PARTITION BY department ORDER BY salary DESC, id) AS rn FROM employees) ranked WHERE rn = 1 ORDER BY department',
          hint: 'Inner query stamps rn per department; outer query keeps rn = 1.',
          why: 'The same answer the correlated-MAX subquery gave (Margaret, Ada, Edsger), restated as the standard modern idiom: stamp, wrap, filter. Unlike the MAX trick it extends for free — rn = 2 for runners-up, rn <= 3 for podiums — which is why it is the shape to memorize.',
        },
        {
          slug: 'top-two-per-dept',
          reviewOf: 'sql-advanced/window-functions/ranking-windows/challenge-second-highest-per-dept',
          title: 'Top two per department',
          seed: 'emp',
          task: 'Export `query` returning `department`, `name`, `salary`, and `rn` for the **two** highest-paid employees of each department (`ROW_NUMBER()` by salary descending, ties by `id`), ordered by `department`, then `rn`.',
          sql: 'SELECT department, name, salary, rn FROM (SELECT department, name, salary, ROW_NUMBER() OVER (PARTITION BY department ORDER BY salary DESC, id) AS rn FROM employees) ranked WHERE rn <= 2 ORDER BY department, rn',
          hint: 'Same wrapper as top-1 — the filter becomes rn <= 2.',
          nudge: "Number the rows per department in an inner query, then keep the first two numbers outside it.",
          extra: [
            { name: "a new Sales top earner pushes one of the old top two out", sql: "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Hedy', 'Sales', 9999, 1);" },
            { name: "a department with one employee shows one row", sql: "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Hedy', 'Marketing', 5000, 1);" },
          ],
          why: 'Changing one comparison turns "best per group" into "top N per group": Data sends Margaret and Barbara (id beats Alan\'s tie), Engineering Ada and Linus, Sales Edsger and Donald. Try expressing this with plain GROUP BY — you cannot; this wrapper is the tool.',
        },
        {
          slug: 'best-month-per-rep',
          title: 'Best month per rep',
          seed: 'sales',
          task: 'Export `query` returning each `rep`, their best `month`, and its `amount` — the month with the highest amount per rep via `ROW_NUMBER()` (order by `amount` descending, ties by `month`) — ordered by `rep`.',
          sql: 'SELECT rep, month, amount FROM (SELECT rep, month, amount, ROW_NUMBER() OVER (PARTITION BY rep ORDER BY amount DESC, month) AS rn FROM sales) ranked WHERE rn = 1 ORDER BY rep',
          hint: 'Partition by rep, order by amount DESC inside OVER, keep rn = 1.',
          why: 'Top-1-per-group on a different schema: ada peaks in 2024-02 (800), grace in 2024-03 (1000), linus in 2024-04 (950). The month tie-break is cheap insurance — deterministic output even if two months ever tie.',
        },
        {
          slug: 'month-rank-within-rep',
          title: 'Every month, ranked',
          seed: 'sales',
          task: 'Export `query` returning `rep`, `month`, `amount`, and `rnk` — `RANK()` of that month\'s amount within the rep\'s months, best = 1 — ordered by `rep`, then `rnk`.',
          sql: 'SELECT rep, month, amount, RANK() OVER (PARTITION BY rep ORDER BY amount DESC) AS rnk FROM sales ORDER BY rep, rnk',
          hint: 'No outer filter this time — show all rows with their rank attached.',
          why: 'Keeping every row with its rank is the "league table" view: each rep\'s four months labeled 1 through 4. Compare with the previous exercise — same window, no wrapper — to feel the difference between annotating rows and selecting by annotation.',
        },
        {
          slug: 'salary-percentile-band',
          title: 'Quartile bands',
          seed: 'emp',
          task: 'Export `query` returning `name`, `salary`, and `quartile` — `NTILE(4)` over salary **descending** (ties by `id`) across the whole company — ordered by `quartile`, then `salary` descending, then `id`.',
          sql: 'SELECT name, salary, NTILE(4) OVER (ORDER BY salary DESC, id) AS quartile FROM employees ORDER BY quartile, salary DESC, id',
          hint: 'NTILE(4) deals the ordered rows into 4 evenly-sized buckets.',
          nudge: "NTILE splits the ordered rows into buckets of nearly equal size; the earlier buckets get the extra rows.",
          extra: [
            { name: "twelve employees make three per quartile", sql: "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Hedy', 'Sales', 5000, 7); INSERT INTO employees (id, name, department, salary, manager_id) VALUES (12, 'Ivan', 'Data', 9900, 4);" },
            { name: "eight employees make two per quartile", sql: "DELETE FROM employees WHERE id IN (9, 10);" },
          ],
          why: 'NTILE deals rows into k buckets as evenly as possible — ten employees become groups of 3, 3, 2, 2 (earlier buckets take the remainder). Pay bands, cohort quartiles, and A/B splits over ordered data are all NTILE.',
        },
      ],
      (p) =>
        queryEx({
          slug: p.slug,
          title: p.title,
          prompt: `${p.task}\n\n${p.seed === 'sales' ? SALES_MD : EMP_MD}`,
          seed: p.seed === 'sales' ? SALES_SEED : EMP_SEED,
          sql: p.sql,
          difficulty: 2,
          hints: [p.nudge, p.hint].filter(Boolean),
          extra: p.extra,
          explanation: p.why,
          reviewOf: p.reviewOf,
          skills: ['sql-window'],
        })
    ),
    queryEx({
      slug: 'param-nth-salary',
      title: 'Parameterized leaderboard position',
      prompt: `Export \`query\` returning the \`name\` and \`salary\` of the employee at company-wide salary position \`?\` (1 = highest; \`ROW_NUMBER()\` by salary descending, ties by \`id\`). Tests run it with \`[1]\` and \`[5]\`.\n\n${EMP_MD}`,
      seed: EMP_SEED,
      sql: 'SELECT name, salary FROM (SELECT name, salary, ROW_NUMBER() OVER (ORDER BY salary DESC, id) AS rn FROM employees) ranked WHERE rn = ?',
      paramSets: [[1], [5]],
      difficulty: 2,
      extra: [
        { name: "query with params [10] returns the lowest position", sql: "", params: [10] },
      ],
      hints: ["Give every employee a position number first; the parameter then picks one position.", 'Stamp rn in the inner query; bind the parameter in the outer WHERE.'],
      explanation:
        'The wrapper pattern takes parameters like any other query — the outer WHERE compares rn to the binding. Position 1 is Ada; position 5 is Barbara, and only because the id tie-break deterministically ordered the three-way 7600 tie. Unordered ranking plus a parameter would be a lottery.',
      skills: ['sql-window', 'injection-defense', 'sql-data/queries'],
    }),
    queryEx({
      slug: 'challenge-second-highest-per-dept',
      title: 'Challenge: the runner-up',
      prompt: `Export \`query\` returning \`department\`, \`name\`, and \`salary\` of each department's **second-highest-paid** employee (\`ROW_NUMBER()\` by salary descending, ties broken by \`id\`), ordered by \`department\`.\n\n${EMP_MD}`,
      seed: EMP_SEED,
      sql: 'SELECT department, name, salary FROM (SELECT department, name, salary, ROW_NUMBER() OVER (PARTITION BY department ORDER BY salary DESC, id) AS rn FROM employees) ranked WHERE rn = 2 ORDER BY department',
      difficulty: 3,
      extra: [
        { name: "a raise changes who is second", sql: "UPDATE employees SET salary = 9300 WHERE id = 2;" },
        { name: "a tie for second goes to the lower id", sql: "UPDATE employees SET salary = 6900 WHERE id = 9;" },
      ],
      hints: [
        'This is the top-1-per-group recipe with a different filter.',
        'Partition by department, order by salary DESC with the id tie-break, keep rn = 2.',
        'Check the Data department: Barbara and Alan tie at 7600 — who is rank 2 and why?',
      ],
      explanation:
        'The interview classic dissolves under the wrapper idiom: rn = 2 selects Barbara (the 7600 tie resolved by id 5 < 6), Linus, and Donald. Notice what the correlated-MAX approach from the subquery lesson would need for this — a MAX-excluding-the-MAX contortion — while the window version changes a single integer. That generality is why window ranking became the default tool.',
      skills: ['sql-window'],
    }),
  ]
);
