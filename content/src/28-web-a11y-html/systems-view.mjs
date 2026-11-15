import { lesson, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { h, J, TREE, drill } from './_kit.mjs';

// ---------- Lesson: systems-view (final lesson of the auditing module) ----------

const C = 'web-a11y-html/auditing/systems-view';
const SD = 'system-design';

const EXPLANATION = `
## Accessible HTML when the site is big

This course worked on one page at a time: one outline, one form, one audit. A large site serves the same templates to millions of people through caches, on networks that fail, and is checked by audit jobs that cannot afford to crawl everything every night. Three systems ideas build directly on what you have done:

1. **Server-rendered HTML is cacheable HTML.** A page rendered once and stored at a CDN reaches users faster than any client-side app, and it works before (or without) JavaScript. The catch is that anything personal (a name, a cart count) must never be baked into a shared copy. Teams either mark those pages \`private\`, or cache a public **shell** and fill per-user **holes** at request time. The escaping rules from \`escape-text\` matter even more here: an unescaped fragment in a cached page is served to *everyone* until it expires.
2. **Progressive enhancement is graceful degradation.** A link with a real \`href\` and a form with a real \`action\` keep working when the JavaScript bundle times out at the CDN. A section whose backend fails should render an honest status message with a retry link (announced with \`role="status"\`, as in \`queue-announcements\`), not an empty \`div\`.
3. **Audits become pipelines.** \`lint-page-challenge\` and \`audit-page-capstone\` linted one tree. Across 2 million pages built from 40 templates, the useful questions are: which templates are broken (sample a few pages per template), which issue is the same bug repeated 50,000 times (group by template and path), and did this deploy make things worse (compare against a baseline).

> The caches, crawlers and failing services in this lesson are **simulations**: plain strings, trees and objects. There is no real CDN or browser, but the logic is what production pipelines run.

### Worked example: a cached shell with per-request holes

\`\`\`js
const shell = '<header><a href="/account">Hi, <!--hole:name--></a></header><main>...</main>';
function fill(html, values) {
  return html.replace(/<!--hole:([a-z0-9-]+)-->/g, (_, name) =>
    String(values[name] ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;'));
}
fill(shell, { name: 'Ada <3' });
// '<header><a href="/account">Hi, Ada &lt;3</a></header><main>...</main>'
\`\`\`

Line by line: the shell (everything except the greeting) is identical for every visitor, so the CDN can cache it with \`s-maxage\`. At request time the edge (or the server) finds each \`<!--hole:...-->\` marker and replaces it with this user's value, **escaped**, because the name is untrusted text. A missing value becomes an empty string instead of the literal \`undefined\`. This is the idea behind edge-side includes and "hole punching" in page caches.

### Common mistakes

- **Caching a personalized page publicly.** The next visitor sees someone else's name, which is both a privacy leak and a confusing experience for screen-reader users who hear it announced.
- **JavaScript-only controls.** A "Load more" link with no \`href\`, or a \`div\` with a click handler, does nothing when the bundle fails to load. Use real links, buttons and form actions first, then enhance.
- **Flooding live regions.** A real-time feed (as in Events, Queues & Real-Time Apps) that announces every message makes a screen reader unusable. Coalesce updates.
- **Treating every audit finding as distinct.** 50,000 findings from one template bug are a single fix. Group them, or the report is ignored.
- **Failing CI on any existing issue.** Gate on *regressions* against a baseline, otherwise the gate is switched off the first week.
`;

const ESC = 'escape `&` as `&amp;`, `<` as `&lt;` and `>` as `&gt;` (the `escape-text` rules from Escaping and Safe Rendering)';

const drillsList = [
  drill({
    slug: 'render-with-holes',
    title: 'Fill the holes in a cached shell',
    fn: 'renderWithHoles',
    params: 'shell, values',
    prompt: code`
      Export \`renderWithHoles(shell, values)\`. \`shell\` is cached HTML containing markers like \`<!--hole:cart-count-->\` (hole names use lower-case letters, digits and hyphens). Replace every marker with \`values[name]\` converted to a string, where you ${ESC}. A missing (\`undefined\` or \`null\`) value becomes \`''\`. Leave other comments and the rest of the shell untouched.
    `,
    sol: code`
      export function renderWithHoles(shell, values) {
        return shell.replace(/<!--hole:([a-z0-9-]+)-->/g, (_, name) =>
          String(values[name] ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
        );
      }
    `,
    tests: [
      ['fills and escapes', "assert.equal(mod.renderWithHoles('<p>Hi, <!--hole:name-->!</p>', { name: 'Ada <3 & co' }), '<p>Hi, Ada &lt;3 &amp; co!</p>');"],
      ['several holes, numbers, missing values', "assert.equal(mod.renderWithHoles('<a href=\"/cart\">Cart (<!--hole:cart-count-->)</a><!--hole:banner-->', { 'cart-count': 3 }), '<a href=\"/cart\">Cart (3)</a>');"],
      ['other comments untouched; same hole twice', "assert.equal(mod.renderWithHoles('<!-- build 42 --><b><!--hole:n--></b><i><!--hole:n--></i>', { n: 'x' }), '<!-- build 42 --><b>x</b><i>x</i>');"],
      ['a script tag in a value stays inert', "assert.equal(mod.renderWithHoles('<span><!--hole:q--></span>', { q: '<script>steal()</script>' }), '<span>&lt;script&gt;steal()&lt;/script&gt;</span>');"],
    ],
    hints: ['One global regex with a capture group for the name, and a replacer function.', 'Escape `&` first so you do not double-escape the entities you add.'],
    why: 'Splitting a page into a public, cacheable shell and small per-request holes lets the expensive part be cached for everyone while keeping personal data out of the shared copy. Escaping at the moment of filling is essential: the shell is trusted, but the values are not, and an injection in a cached page would reach every visitor until the cache expired.',
    skills: [SD, 'caching'],
  }),
  drill({
    slug: 'cache-headers-for',
    title: 'Cache-Control for HTML versus assets',
    fn: 'cacheHeadersFor',
    params: 'path, { signedIn }',
    prompt: code`
      Building on \`choose-cache-control\` from Performance & Caching, decide the \`Cache-Control\` value for a server-rendered site. Export \`cacheHeadersFor(path, { signedIn })\`:
      - A **fingerprinted asset** (path ends in \`.<8 lower-case hex chars>.<ext>\`, where ext is js, css, woff2, png or svg, for example \`/assets/app.4f9f2cab.js\`) returns \`'public, max-age=31536000, immutable'\`.
      - A **page** (the last path segment has no \`.\`, or ends in \`.html\`) returns \`'private, no-store'\` when \`signedIn\`, and otherwise \`'public, max-age=0, s-maxage=60, stale-while-revalidate=300'\`.
      - Anything else (for example \`/favicon.ico\`) returns \`'public, max-age=3600'\`.
    `,
    sol: code`
      export function cacheHeadersFor(path, { signedIn }) {
        if (/\\.[0-9a-f]{8}\\.(js|css|woff2|png|svg)$/.test(path)) return 'public, max-age=31536000, immutable';
        const last = path.split('/').pop();
        if (!last.includes('.') || last.endsWith('.html')) {
          return signedIn ? 'private, no-store' : 'public, max-age=0, s-maxage=60, stale-while-revalidate=300';
        }
        return 'public, max-age=3600';
      }
    `,
    tests: [
      ['fingerprinted assets are immutable', "assert.equal(mod.cacheHeadersFor('/assets/app.4f9f2cab.js', { signedIn: true }), 'public, max-age=31536000, immutable'); assert.equal(mod.cacheHeadersFor('/fonts/inter.0a1b2c3d.woff2', { signedIn: false }), 'public, max-age=31536000, immutable');"],
      ['pages depend on sign-in', "assert.equal(mod.cacheHeadersFor('/products/42', { signedIn: false }), 'public, max-age=0, s-maxage=60, stale-while-revalidate=300'); assert.equal(mod.cacheHeadersFor('/products/42', { signedIn: true }), 'private, no-store'); assert.equal(mod.cacheHeadersFor('/', { signedIn: false }), 'public, max-age=0, s-maxage=60, stale-while-revalidate=300'); assert.equal(mod.cacheHeadersFor('/help/faq.html', { signedIn: true }), 'private, no-store');"],
      ['other files', "assert.equal(mod.cacheHeadersFor('/favicon.ico', { signedIn: false }), 'public, max-age=3600'); assert.equal(mod.cacheHeadersFor('/assets/app.js', { signedIn: false }), 'public, max-age=3600', 'not fingerprinted'); assert.equal(mod.cacheHeadersFor('/assets/app.4F9F2CAB.js', { signedIn: false }), 'public, max-age=3600', 'upper-case hex is not our fingerprint');"],
    ],
    hints: ['Check for a fingerprint first with a regex anchored at the end.', 'For pages, look only at the last path segment: `path.split("/").pop()`.'],
    why: 'Fingerprinted assets never change under the same name, so they can be cached for a year and the HTML points at new names on each deploy. Public pages get `max-age=0` for browsers but a short `s-maxage` with stale-while-revalidate at the CDN, so the origin renders each page about once a minute however many people visit. Signed-in pages are personal and must stay out of shared caches entirely.',
    skills: [SD, 'caching'],
  }),
  drill({
    slug: 'negotiate-lang',
    title: 'Negotiate the page language (and the cache key)',
    fn: 'negotiateLang',
    params: 'header, supported, fallback',
    prompt: code`
      The \`lang\` attribute on \`<html>\` tells screen readers which pronunciation rules to use, and a CDN caching localized pages must vary on the *negotiated* language, not the raw header (which has thousands of spellings).

      Export \`negotiateLang(header, supported, fallback)\`. \`header\` is an \`Accept-Language\` value such as \`'fr-CA;q=0.8, en;q=0.9'\`, or \`undefined\`. \`supported\` is a list of lower-case tags.
      - Split on commas. Each entry is a tag (trimmed and lower-cased) with an optional \`;q=<number>\` (the default is 1). Ignore entries with q = 0 and the \`*\` entry.
      - Consider entries by q from high to low, keeping header order on ties. For each, return the tag if \`supported\` includes it exactly, or else its primary subtag (before the first \`-\`) if that is supported.
      - If nothing matches, return \`fallback\`.
    `,
    sol: code`
      export function negotiateLang(header, supported, fallback) {
        if (!header) return fallback;
        const entries = header
          .split(',')
          .map((part, i) => {
            const [tag, ...params] = part.split(';').map((s) => s.trim());
            const qp = params.find((p) => p.startsWith('q='));
            return { tag: tag.toLowerCase(), q: qp ? Number(qp.slice(2)) : 1, i };
          })
          .filter((e) => e.tag && e.tag !== '*' && e.q > 0)
          .sort((a, b) => b.q - a.q || a.i - b.i);
        for (const { tag } of entries) {
          if (supported.includes(tag)) return tag;
          const primary = tag.split('-')[0];
          if (supported.includes(primary)) return primary;
        }
        return fallback;
      }
    `,
    tests: [
      ['q values decide', "assert.equal(mod.negotiateLang('fr-CA;q=0.8, en;q=0.9', ['en', 'fr'], 'en'), 'en'); assert.equal(mod.negotiateLang('fr-CA, en;q=0.9', ['en', 'fr'], 'en'), 'fr');"],
      ['exact regional match beats primary', "assert.equal(mod.negotiateLang('pt-BR,pt;q=0.9', ['pt-br', 'pt', 'en'], 'en'), 'pt-br'); assert.equal(mod.negotiateLang('PT-PT', ['pt-br', 'pt'], 'en'), 'pt');"],
      ['q=0, star and missing header', "assert.equal(mod.negotiateLang('de;q=0, ja, *;q=0.5', ['de', 'en'], 'en'), 'en'); assert.equal(mod.negotiateLang(undefined, ['en'], 'en'), 'en'); assert.equal(mod.negotiateLang('', ['en', 'fr'], 'fr'), 'fr');"],
      ['ties keep header order', "assert.equal(mod.negotiateLang('es;q=0.5, fr;q=0.5', ['fr', 'es'], 'en'), 'es');"],
    ],
    hints: ['Parse each entry into `{ tag, q, i }`, filter, then sort by q descending and index ascending.', 'Try the exact tag first, then the part before the first hyphen.'],
    why: 'Negotiating to a small supported set does two jobs at once: it sets a correct `lang` for assistive technology, and it collapses thousands of raw header spellings into a handful of cache variants. That is the cache-key fragmentation lesson from HTTP Caching (`normalize-encoding`), applied to language.',
    skills: [SD, 'caching'],
  }),
  drill({
    slug: 'degraded-section',
    title: 'Render a section that survives a failing backend',
    fn: 'renderRecommendations',
    params: 'result, retryHref',
    prompt:
      code`
        A product page calls a recommendations service. When the service fails, the page should still be complete and honest. Export \`renderRecommendations(result, retryHref)\` returning a tree. \`result\` is \`{ status: 'ok', items: [{ name, href }] }\`, \`{ status: 'error' }\` or \`{ status: 'timeout' }\`.

        Every case returns \`section\` with \`{ 'aria-labelledby': 'recs-h' }\`, whose first child is \`h2\` with \`{ id: 'recs-h' }\` and the text \`'Recommended'\`. The second child is:
        - ok with items: \`ul\` containing one \`li\` per item, each holding an \`a\` with \`{ href }\` and the name as text.
        - ok with no items: \`p\` with the text \`'No recommendations yet.'\`.
        - error or timeout: \`p\` with \`{ role: 'status' }\` and two children: the text \`'Recommendations are unavailable right now. '\` and an \`a\` with \`{ href: retryHref }\` and the text \`'Try again'\`.
      ` + TREE,
    sol: code`
      export function renderRecommendations(result, retryHref) {
        const el = (tag, attrs, ...children) => ({ tag, attrs, children });
        const heading = el('h2', { id: 'recs-h' }, 'Recommended');
        let body;
        if (result.status === 'ok') {
          body = result.items.length
            ? el('ul', {}, ...result.items.map((i) => el('li', {}, el('a', { href: i.href }, i.name))))
            : el('p', {}, 'No recommendations yet.');
        } else {
          body = el('p', { role: 'status' }, 'Recommendations are unavailable right now. ', el('a', { href: retryHref }, 'Try again'));
        }
        return el('section', { 'aria-labelledby': 'recs-h' }, heading, body);
      }
    `,
    tests: [
      ['ok with items', `assert.deepStrictEqual(mod.renderRecommendations({ status: 'ok', items: [{ name: 'Mug', href: '/p/1' }, { name: 'Tea', href: '/p/2' }] }, '/p/9'), ${J(h('section', { 'aria-labelledby': 'recs-h' }, h('h2', { id: 'recs-h' }, 'Recommended'), h('ul', {}, h('li', {}, h('a', { href: '/p/1' }, 'Mug')), h('li', {}, h('a', { href: '/p/2' }, 'Tea')))))});`],
      ['ok but empty', `assert.deepStrictEqual(mod.renderRecommendations({ status: 'ok', items: [] }, '/x'), ${J(h('section', { 'aria-labelledby': 'recs-h' }, h('h2', { id: 'recs-h' }, 'Recommended'), h('p', {}, 'No recommendations yet.')))});`],
      ['error and timeout degrade with a status and a real link', `const want = ${J(h('section', { 'aria-labelledby': 'recs-h' }, h('h2', { id: 'recs-h' }, 'Recommended'), h('p', { role: 'status' }, 'Recommendations are unavailable right now. ', h('a', { href: '/p/9?retry=1' }, 'Try again'))))}; assert.deepStrictEqual(mod.renderRecommendations({ status: 'error' }, '/p/9?retry=1'), want); assert.deepStrictEqual(mod.renderRecommendations({ status: 'timeout' }, '/p/9?retry=1'), want);`],
    ],
    hints: ['Build the heading once and choose only the second child per case.', 'The retry control is a real link with an href, so it works without JavaScript.'],
    why: 'Graceful degradation at the page level means a failing dependency costs one section, not the page. The heading stays, so the outline and landmarks are stable for screen-reader users. `role="status"` announces the problem politely, and the retry is a plain link that reloads the page server-side and works even if the JavaScript bundle is what failed.',
    skills: [SD, 'reliability'],
  }),
  drill({
    slug: 'js-only-controls',
    title: 'Find controls that only work with JavaScript',
    fn: 'jsOnlyControls',
    params: 'tree',
    prompt:
      code`
        When the JavaScript bundle fails to load (a CDN outage, a corporate proxy, a slow phone), any control that depends on it is dead. Export \`jsOnlyControls(tree)\` returning \`{ tag, text }\` for every element, in document order (pre-order), that is:
        - an \`a\` without an \`href\` attribute,
        - a \`form\` without an \`action\` attribute, or
        - any element other than \`a\` or \`button\` that has an \`onclick\` attribute (the clickable divs from \`fix-clickable-divs\`).

        \`text\` is the element's text content (all descendant strings concatenated, then trimmed).
      ` + TREE,
    sol: code`
      export function jsOnlyControls(tree) {
        const out = [];
        const text = (n) => (typeof n === 'string' ? n : n.children.map(text).join(''));
        const walk = (n) => {
          if (typeof n === 'string') return;
          const a = n.attrs;
          const dead =
            (n.tag === 'a' && !('href' in a)) ||
            (n.tag === 'form' && !('action' in a)) ||
            (n.tag !== 'a' && n.tag !== 'button' && 'onclick' in a);
          if (dead) out.push({ tag: n.tag, text: text(n).trim() });
          n.children.forEach(walk);
        };
        walk(tree);
        return out;
      }
    `,
    tests: [
      ['finds each kind in document order', `const t = ${J(h('main', {}, h('a', {}, ' Load more '), h('form', { method: 'get' }, h('button', { onclick: 'go()' }, 'Search')), h('div', { onclick: 'buy()' }, 'Buy ', h('b', {}, 'now')), h('a', { href: '/help' }, 'Help')))}; assert.deepStrictEqual(mod.jsOnlyControls(t), [{ tag: 'a', text: 'Load more' }, { tag: 'form', text: 'Search' }, { tag: 'div', text: 'Buy now' }]);`],
      ['healthy markup', `assert.deepStrictEqual(mod.jsOnlyControls(${J(h('form', { action: '/search' }, h('a', { href: '#main' }, 'Skip'), h('button', { onclick: 'x()' }, 'Go'), 'text'))}), []);`],
      ['nested dead controls are all reported', `assert.deepStrictEqual(mod.jsOnlyControls(${J(h('span', { onclick: 'a()' }, h('a', {}, 'inner')))}), [{ tag: 'span', text: 'inner' }, { tag: 'a', text: 'inner' }]);`],
    ],
    hints: ['Check the element before visiting its children to get pre-order.', 'Use `"href" in attrs`, because an empty href is still an href.'],
    why: 'Progressive enhancement is a reliability strategy: real links and form actions are handled by the browser and the server, so they survive the failure of the newest, most fragile layer. A button with onclick is fine because it is focusable and keyboard-operable, though a submit inside a real form is better still. This rule is cheap to add to the audit pipeline and catches regressions before an outage does.',
    skills: [SD, 'reliability'],
  }),
  drill({
    slug: 'coalesce-announcements',
    title: 'Coalesce live-region announcements from a real-time feed',
    fn: 'coalesceAnnouncements',
    params: 'events, windowMs',
    prompt: code`
      \`queue-announcements\` ordered messages for one live region. A busy real-time feed (the kind built in Events, Queues & Real-Time Apps) can push dozens of updates a second, and announcing each one makes a screen reader unusable.

      Export \`coalesceAnnouncements(events, windowMs)\`, where \`events\` are \`{ at, text }\` sorted by \`at\`. Group them into windows: a window starts at the first event not yet grouped and contains every event with \`at < start + windowMs\`. Each window becomes one announcement \`{ at: start + windowMs, text }\`. The text is the event's text if the window has one event, and otherwise \`n + ' updates. Latest: ' + lastText\`.
    `,
    sol: code`
      export function coalesceAnnouncements(events, windowMs) {
        const out = [];
        let i = 0;
        while (i < events.length) {
          const start = events[i].at;
          let j = i;
          while (j < events.length && events[j].at < start + windowMs) j++;
          const group = events.slice(i, j);
          const text = group.length === 1 ? group[0].text : group.length + ' updates. Latest: ' + group[group.length - 1].text;
          out.push({ at: start + windowMs, text });
          i = j;
        }
        return out;
      }
    `,
    tests: [
      ['bursts collapse', "assert.deepStrictEqual(mod.coalesceAnnouncements([{ at: 0, text: 'Ann: hi' }, { at: 300, text: 'Bob: yo' }, { at: 900, text: 'Cy: hey' }, { at: 1500, text: 'Dee: sup' }], 1000), [{ at: 1000, text: '3 updates. Latest: Cy: hey' }, { at: 2500, text: 'Dee: sup' }]);"],
      ['window boundary is exclusive', "assert.deepStrictEqual(mod.coalesceAnnouncements([{ at: 0, text: 'a' }, { at: 500, text: 'b' }], 500), [{ at: 500, text: 'a' }, { at: 1000, text: 'b' }]);"],
      ['empty', 'assert.deepStrictEqual(mod.coalesceAnnouncements([], 1000), []);'],
    ],
    hints: ['Use two indexes: `i` starts a window and `j` scans forward while events are inside it.'],
    why: 'This is the coalescing idea from the realtime course (`coalesce-buffer`) applied to people: a screen reader can only speak one thing at a time, so throughput has to be shaped for the listener. Announcing at the end of the window bounds the announcement rate at one per window however fast the feed is, and the count tells the user how much they missed without reading all of it.',
    skills: [SD, 'rate-limiting'],
  }),
  drill({
    slug: 'sample-pages',
    title: 'Sample pages per template for a nightly audit',
    fn: 'samplePages',
    params: 'urls, perTemplate, templateOf',
    prompt: 'Crawling 2 million pages nightly is expensive, but most pages are rendered by a few dozen templates. Export `samplePages(urls, perTemplate, templateOf)` returning `{ sample, templates }`: `sample` keeps, in input order, the first `perTemplate` URLs of each template (`templateOf(url)` returns a template name), and `templates` is the number of distinct templates seen.',
    sol: code`
      export function samplePages(urls, perTemplate, templateOf) {
        const counts = new Map();
        const sample = [];
        for (const url of urls) {
          const t = templateOf(url);
          const n = counts.get(t) ?? 0;
          if (n < perTemplate) sample.push(url);
          counts.set(t, n + 1);
        }
        return { sample, templates: counts.size };
      }
    `,
    tests: [
      ['first N per template', "const tpl = (u) => u.split('/')[1]; assert.deepStrictEqual(mod.samplePages(['/p/1', '/p/2', '/blog/a', '/p/3', '/blog/b', '/blog/c', '/'], 2, tpl), { sample: ['/p/1', '/p/2', '/blog/a', '/blog/b', '/'], templates: 3 });"],
      ['scale: 10,000 product pages become 3 audits', "const urls = Array.from({ length: 10000 }, (_, i) => '/p/' + i).concat(['/about']); const r = mod.samplePages(urls, 3, (u) => (u.startsWith('/p/') ? 'product' : 'static')); assert.deepStrictEqual(r.sample, ['/p/0', '/p/1', '/p/2', '/about']); assert.equal(r.templates, 2);"],
      ['empty', 'assert.deepStrictEqual(mod.samplePages([], 5, () => "x"), { sample: [], templates: 0 });'],
    ],
    hints: ['Count URLs per template in a Map as you go.'],
    why: 'Structural accessibility bugs (a missing label, a skipped heading) live in templates, so a few pages per template find almost all of them at a tiny fraction of the cost. A full crawl can then run weekly to catch content-level issues such as alt text. Choosing what to measure, and how often, is the capacity side of an audit pipeline.',
    skills: [SD, 'a11y-audit'],
  }),
  drill({
    slug: 'aggregate-issues',
    title: 'Aggregate audit findings by rule',
    fn: 'aggregateIssues',
    params: 'pages',
    prompt: 'Export `aggregateIssues(pages)`, where `pages` is `[{ url, issues: [{ rule, path }] }]`. Return one entry per rule, `{ rule, pages, occurrences }`, where `pages` counts the distinct URLs with at least one issue for the rule and `occurrences` counts all of its issues. Sort by `pages` descending, then `occurrences` descending, then rule name ascending.',
    sol: code`
      export function aggregateIssues(pages) {
        const byRule = new Map();
        for (const { url, issues } of pages) {
          for (const { rule } of issues) {
            if (!byRule.has(rule)) byRule.set(rule, { urls: new Set(), occurrences: 0 });
            const r = byRule.get(rule);
            r.urls.add(url);
            r.occurrences++;
          }
        }
        return [...byRule]
          .map(([rule, r]) => ({ rule, pages: r.urls.size, occurrences: r.occurrences }))
          .sort((a, b) => b.pages - a.pages || b.occurrences - a.occurrences || (a.rule < b.rule ? -1 : a.rule > b.rule ? 1 : 0));
      }
    `,
    tests: [
      ['counts pages and occurrences', "const pages = [{ url: '/a', issues: [{ rule: 'img-alt', path: 'img[0]' }, { rule: 'img-alt', path: 'img[1]' }, { rule: 'label', path: 'input[0]' }] }, { url: '/b', issues: [{ rule: 'img-alt', path: 'img[0]' }] }, { url: '/c', issues: [] }]; assert.deepStrictEqual(mod.aggregateIssues(pages), [{ rule: 'img-alt', pages: 2, occurrences: 3 }, { rule: 'label', pages: 1, occurrences: 1 }]);"],
      ['tie-breakers', "const pages = [{ url: '/a', issues: [{ rule: 'z', path: '1' }, { rule: 'y', path: '1' }, { rule: 'y', path: '2' }, { rule: 'x', path: '1' }] }]; assert.deepStrictEqual(mod.aggregateIssues(pages).map((r) => r.rule), ['y', 'x', 'z']);"],
      ['empty', 'assert.deepStrictEqual(mod.aggregateIssues([]), []);'],
    ],
    hints: ['Keep a Set of URLs and a counter per rule.'],
    why: 'At scale, the report people read is the aggregate. "img-alt on 41,000 pages" ranks work far better than 41,000 separate lines, and counting pages separately from occurrences distinguishes a widespread template bug from one very broken page. The same summarize-then-sort habit appears in every observability dashboard.',
    skills: [SD, 'observability'],
  }),
  drill({
    slug: 'gate-audit',
    title: 'A regression gate for CI',
    fn: 'gateAudit',
    params: 'baseline, current',
    prompt: 'Export `gateAudit(baseline, current)`. Both are objects mapping a rule to an issue count, and a missing rule counts as 0. Return `{ pass, regressions, improvements }`: `regressions` lists `{ rule, before, after }` for every rule whose count went up, `improvements` lists the names of rules whose count went down, and both are sorted by rule name. `pass` is true when there are no regressions.',
    sol: code`
      export function gateAudit(baseline, current) {
        const rules = [...new Set([...Object.keys(baseline), ...Object.keys(current)])].sort();
        const regressions = [];
        const improvements = [];
        for (const rule of rules) {
          const before = baseline[rule] ?? 0;
          const after = current[rule] ?? 0;
          if (after > before) regressions.push({ rule, before, after });
          else if (after < before) improvements.push(rule);
        }
        return { pass: regressions.length === 0, regressions, improvements };
      }
    `,
    tests: [
      ['regressions fail, improvements are reported', "assert.deepStrictEqual(mod.gateAudit({ 'img-alt': 40, label: 3, contrast: 10 }, { 'img-alt': 38, label: 5, contrast: 10, 'heading-skip': 1 }), { pass: false, regressions: [{ rule: 'heading-skip', before: 0, after: 1 }, { rule: 'label', before: 3, after: 5 }], improvements: ['img-alt'] });"],
      ['existing debt does not fail', "assert.deepStrictEqual(mod.gateAudit({ 'img-alt': 40 }, { 'img-alt': 40 }), { pass: true, regressions: [], improvements: [] }); assert.deepStrictEqual(mod.gateAudit({ label: 2 }, {}), { pass: true, regressions: [], improvements: ['label'] });"],
    ],
    hints: ['Union the keys of both objects, sort them, then compare counts with `?? 0` defaults.'],
    why: 'A gate that fails on any existing issue blocks every deploy on day one and gets disabled. Gating on regressions against a baseline ratchets quality upward: debt can only shrink, and each improvement can be committed as the new baseline. It is the same idea as an error budget: tolerate the known level, alert on the change.',
    skills: [SD, 'a11y-audit'],
  }),
  drill({
    slug: 'comments-fragment',
    title: 'A cacheable comments fragment, escaped once',
    fn: 'renderCommentsFragment',
    params: 'comments',
    prompt: code`
      Page caches often store fragments (one rendered section) and reuse them across many pages. Export \`renderCommentsFragment(comments)\`, where \`comments\` are \`{ author, body }\`, returning this HTML string with no extra whitespace:
      - \`<section aria-labelledby="comments-h"><h2 id="comments-h">Comments (N)</h2>\`, followed by
      - \`<ul>\` containing one \`<li><b>AUTHOR</b>: BODY</li>\` per comment, then \`</ul>\`, or, when there are none, \`<p>No comments yet.</p>\`, and then
      - \`</section>\`.

      In author and body, ${ESC}.
    `,
    sol: code`
      export function renderCommentsFragment(comments) {
        const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const body = comments.length
          ? '<ul>' + comments.map((c) => '<li><b>' + esc(c.author) + '</b>: ' + esc(c.body) + '</li>').join('') + '</ul>'
          : '<p>No comments yet.</p>';
        return '<section aria-labelledby="comments-h"><h2 id="comments-h">Comments (' + comments.length + ')</h2>' + body + '</section>';
      }
    `,
    tests: [
      ['renders and escapes', "assert.equal(mod.renderCommentsFragment([{ author: 'Ann', body: 'a < b & c' }, { author: '<i>Bob</i>', body: 'ok' }]), '<section aria-labelledby=\"comments-h\"><h2 id=\"comments-h\">Comments (2)</h2><ul><li><b>Ann</b>: a &lt; b &amp; c</li><li><b>&lt;i&gt;Bob&lt;/i&gt;</b>: ok</li></ul></section>');"],
      ['empty state', "assert.equal(mod.renderCommentsFragment([]), '<section aria-labelledby=\"comments-h\"><h2 id=\"comments-h\">Comments (0)</h2><p>No comments yet.</p></section>');"],
      ['no double escaping', "assert.equal(mod.renderCommentsFragment([{ author: 'x', body: '&amp;' }]).includes('&amp;amp;'), true, 'user text is escaped exactly once');"],
    ],
    hints: ["Every piece of user text goes through one escape function before it is placed in the HTML.", 'Write one `esc` helper that replaces `&` first.'],
    why: 'A cached fragment multiplies whatever it contains: correct escaping is served to everyone, and so is an injection. Escaping exactly once, when rendering the fragment, keeps it safe wherever it is reused, and the visible count in the heading tells screen-reader users how long the list is before they enter it.',
    skills: [SD, 'injection-defense'],
  }),
];

const pipelineChallenge = drill({
  slug: 'audit-pipeline-challenge',
  title: 'Challenge: a site-wide audit pipeline',
  difficulty: 3,
  fn: 'runAuditPipeline',
  params: 'pages, rules, { baseline, templateOf }',
  prompt: code`
    Scale \`lint-page-challenge\` from one page to a whole site. Export \`runAuditPipeline(pages, rules, { baseline, templateOf })\`:
    - \`pages\` is \`[{ url, tree }]\`. \`rules\` is an ordered array of \`{ id, check(tree) }\`, where \`check\` returns an array of path strings, one per finding.
    - Run every rule on every page. If a \`check\` throws, record \`{ url, rule: id }\` in \`errors\` and continue, as \`run-rules\` did.
    - **issues**: group findings by template (\`templateOf(url)\`), rule and path into \`{ template, rule, path, pages }\`, where \`pages\` counts the distinct URLs with that finding. Sort by \`pages\` descending, then rule, template and path ascending.
    - **ruleCounts**: an object with a key for every rule, in \`rules\` order, holding its total number of findings (0 if none).
    - **gate**: compare \`ruleCounts\` with \`baseline\` (rule to count, missing means 0). \`regressions\` lists \`{ rule, before, after }\` for increases, in \`rules\` order. \`pass\` is true only if there are no regressions **and** no rule errors, because a crashed rule must not let a deploy through silently.

    Return \`{ issues, ruleCounts, errors, gate: { pass, regressions } }\`.
  `,
  sol: code`
    export function runAuditPipeline(pages, rules, { baseline, templateOf }) {
      const groups = new Map();
      const ruleCounts = Object.fromEntries(rules.map((r) => [r.id, 0]));
      const errors = [];
      for (const { url, tree } of pages) {
        const template = templateOf(url);
        for (const rule of rules) {
          let paths;
          try {
            paths = rule.check(tree);
          } catch {
            errors.push({ url, rule: rule.id });
            continue;
          }
          for (const path of paths) {
            ruleCounts[rule.id]++;
            const key = JSON.stringify([template, rule.id, path]);
            if (!groups.has(key)) groups.set(key, { template, rule: rule.id, path, urls: new Set() });
            groups.get(key).urls.add(url);
          }
        }
      }
      const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
      const issues = [...groups.values()]
        .map((g) => ({ template: g.template, rule: g.rule, path: g.path, pages: g.urls.size }))
        .sort((a, b) => b.pages - a.pages || cmp(a.rule, b.rule) || cmp(a.template, b.template) || cmp(a.path, b.path));
      const regressions = rules
        .map((r) => ({ rule: r.id, before: baseline[r.id] ?? 0, after: ruleCounts[r.id] }))
        .filter((r) => r.after > r.before);
      return { issues, ruleCounts, errors, gate: { pass: regressions.length === 0 && errors.length === 0, regressions } };
    }
  `,
  tests: [
    [
      'groups template bugs and counts findings',
      `const imgAlt = { id: 'img-alt', check: (t) => { const out = []; const walk = (n, p) => { if (typeof n === 'string') return; if (n.tag === 'img' && !('alt' in n.attrs)) out.push(p); n.children.forEach((c, i) => walk(c, p + '>' + i)); }; walk(t, 'root'); return out; } };
      const pageA = ${J(h('main', {}, h('img', { src: 'logo.png' }), h('p', {}, 'a')))};
      const pageB = ${J(h('main', {}, h('img', { src: 'logo.png' }), h('img', { src: 'x.png', alt: '' })))};
      const pageC = ${J(h('main', {}, h('p', {}, 'about'), h('img', { src: 'team.png' })))};
      const r = mod.runAuditPipeline([{ url: '/p/1', tree: pageA }, { url: '/p/2', tree: pageB }, { url: '/about', tree: pageC }], [imgAlt], { baseline: { 'img-alt': 5 }, templateOf: (u) => (u.startsWith('/p/') ? 'product' : 'static') });
      assert.deepStrictEqual(r.issues, [{ template: 'product', rule: 'img-alt', path: 'root>0', pages: 2 }, { template: 'static', rule: 'img-alt', path: 'root>1', pages: 1 }]);
      assert.deepStrictEqual(r.ruleCounts, { 'img-alt': 3 });
      assert.deepStrictEqual(r.errors, []);
      assert.deepStrictEqual(r.gate, { pass: true, regressions: [] });`,
    ],
    [
      'ruleCounts include clean rules, in rules order',
      "const rules = [{ id: 'zeta', check: () => [] }, { id: 'alpha', check: () => ['x', 'y'] }]; const r = mod.runAuditPipeline([{ url: '/a', tree: {} }], rules, { baseline: {}, templateOf: () => 't' }); assert.deepStrictEqual(Object.keys(r.ruleCounts), ['zeta', 'alpha']); assert.deepStrictEqual(r.ruleCounts, { zeta: 0, alpha: 2 }); assert.deepStrictEqual(r.gate.regressions, [{ rule: 'alpha', before: 0, after: 2 }]); assert.equal(r.gate.pass, false);",
    ],
    [
      'a crashing rule is recorded and fails the gate',
      "const rules = [{ id: 'flaky', check: (t) => { if (t.boom) throw new Error('bad tree'); return []; } }, { id: 'ok', check: () => ['p'] }]; const r = mod.runAuditPipeline([{ url: '/1', tree: { boom: true } }, { url: '/2', tree: {} }], rules, { baseline: { ok: 10 }, templateOf: () => 't' }); assert.deepStrictEqual(r.errors, [{ url: '/1', rule: 'flaky' }]); assert.deepStrictEqual(r.ruleCounts, { flaky: 0, ok: 2 }); assert.deepStrictEqual(r.issues, [{ template: 't', rule: 'ok', path: 'p', pages: 2 }]); assert.deepStrictEqual(r.gate, { pass: false, regressions: [] });",
    ],
    [
      'sorting and duplicate findings on one page',
      "const rules = [{ id: 'b-rule', check: (t) => t.f }, { id: 'a-rule', check: (t) => t.g }]; const pages = [{ url: '/x/1', tree: { f: ['p2', 'p1'], g: ['q'] } }, { url: '/y/1', tree: { f: ['p1', 'p1'], g: ['q'] } }, { url: '/x/2', tree: { f: [], g: ['q'] } }]; const r = mod.runAuditPipeline(pages, rules, { baseline: { 'b-rule': 4, 'a-rule': 3 }, templateOf: (u) => u.split('/')[1] }); assert.deepStrictEqual(r.issues, [{ template: 'x', rule: 'a-rule', path: 'q', pages: 2 }, { template: 'y', rule: 'a-rule', path: 'q', pages: 1 }, { template: 'x', rule: 'b-rule', path: 'p1', pages: 1 }, { template: 'x', rule: 'b-rule', path: 'p2', pages: 1 }, { template: 'y', rule: 'b-rule', path: 'p1', pages: 1 }]); assert.deepStrictEqual(r.ruleCounts, { 'b-rule': 4, 'a-rule': 3 }); assert.deepStrictEqual(r.gate, { pass: true, regressions: [] });",
    ],
  ],
  hints: [
    'Group with a Map keyed by `JSON.stringify([template, rule, path])`, storing a Set of URLs per group.',
    'Initialize `ruleCounts` from `rules` before the loop so clean rules appear with 0 and keys keep rule order.',
    'Build regressions by mapping over `rules`, so they come out in rule order.',
  ],
  why: 'This is what turns a linter into an operational tool. Grouping by template and path collapses thousands of identical findings into the handful of fixes engineers actually make. Per-rule totals feed trend dashboards, and the baseline gate ratchets quality without blocking on existing debt. Treating a crashed rule as a failure matters: an audit that silently skips a check reports "no issues" exactly when it is broken.',
  skills: [SD, 'a11y-audit'],
});

const newAndFixed = drill({
  slug: 'new-and-fixed',
  title: 'Diff two nightly audit runs',
  fn: 'newAndFixed',
  params: 'previous, current',
  reviewOf: `${C}/audit-pipeline-challenge`,
  prompt: code`
    The pipeline challenge compared *counts* with a baseline. A dashboard also needs to show *which* findings appeared or disappeared since last night, so a team can see that their fix landed and that nobody else's change broke something.

    Export \`newAndFixed(previous, current)\`. Each argument is an array of findings \`{ url, rule, path }\` (duplicates possible). Return \`{ introduced, fixed }\`: \`introduced\` holds the findings present now but not in the previous run, and \`fixed\` holds those present before but not now. Two findings are the same when \`url\`, \`rule\` and \`path\` all match. List each distinct finding once, sorted by rule, then url, then path.
  `,
  sol: code`
    export function newAndFixed(previous, current) {
      const key = (f) => JSON.stringify([f.rule, f.url, f.path]);
      const toMap = (list) => new Map(list.map((f) => [key(f), { url: f.url, rule: f.rule, path: f.path }]));
      const prev = toMap(previous);
      const cur = toMap(current);
      const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
      const order = (a, b) => cmp(a.rule, b.rule) || cmp(a.url, b.url) || cmp(a.path, b.path);
      return {
        introduced: [...cur].filter(([k]) => !prev.has(k)).map(([, f]) => f).sort(order),
        fixed: [...prev].filter(([k]) => !cur.has(k)).map(([, f]) => f).sort(order),
      };
    }
  `,
  tests: [
    ['introduced and fixed', "const prev = [{ url: '/a', rule: 'img-alt', path: 'img[0]' }, { url: '/a', rule: 'label', path: 'input[1]' }]; const cur = [{ url: '/a', rule: 'img-alt', path: 'img[0]' }, { url: '/b', rule: 'contrast', path: 'p[2]' }, { url: '/a', rule: 'contrast', path: 'h1' }]; assert.deepStrictEqual(mod.newAndFixed(prev, cur), { introduced: [{ url: '/a', rule: 'contrast', path: 'h1' }, { url: '/b', rule: 'contrast', path: 'p[2]' }], fixed: [{ url: '/a', rule: 'label', path: 'input[1]' }] });"],
    ['duplicates collapse; identical runs', "const f = { url: '/x', rule: 'r', path: 'p' }; assert.deepStrictEqual(mod.newAndFixed([], [f, { ...f }]), { introduced: [f], fixed: [] }); assert.deepStrictEqual(mod.newAndFixed([f], [f]), { introduced: [], fixed: [] });"],
    ['all three fields matter', "assert.deepStrictEqual(mod.newAndFixed([{ url: '/x', rule: 'r', path: 'p' }], [{ url: '/x', rule: 'r', path: 'q' }]), { introduced: [{ url: '/x', rule: 'r', path: 'q' }], fixed: [{ url: '/x', rule: 'r', path: 'p' }] });"],
  ],
  hints: ["A finding is identified by all of its fields together. Compare the two runs as sets of those identities.", 'Build a Map from a composite key to the finding for each run, then compare the key sets in both directions.'],
  why: 'Counts say whether things got better, and diffs say what changed and who to ask. A composite key over url, rule and path is the identity of a finding, the same composite-key grouping the pipeline challenge used. Collapsing duplicates keeps the diff about distinct problems, not about how many times a crawler happened to see them.',
  skills: [SD, 'a11y-audit'],
});

const review = writtenEx({
  slug: 'review-ssr-a11y-plan',
  title: 'Design review: server rendering, caching and audits for a large store',
  difficulty: 2,
  format: 'pr-review',
  skills: [SD, 'reliability'],
  prompt: code`
    A retailer with about 2 million product pages (built from roughly 30 templates) proposes:

    1. Server-render every page and cache the full HTML at the CDN for 1 hour, including the header that says "Hi, <first name>" and the cart count for signed-in users.
    2. The "Add to cart" control becomes \`<div class="btn" onclick="addToCart(42)">\`, and "Load more reviews" becomes \`<a onclick="loadMore()">\`, both handled by a 600 KB JavaScript bundle served from a separate asset CDN.
    3. If the reviews service fails, the reviews section renders nothing.
    4. A nightly job runs an accessibility crawler over all 2 million pages (about 9 hours), and the deploy pipeline fails if the crawl reports any issue at all.
    5. The live order-status widget announces every status update from the realtime feed in an \`aria-live="assertive"\` region.

    Review the plan. For each point, name the failure (for users, for accessibility, or for operations) and propose a concrete change.
  `,
  starter: 'Caching:\n\nProgressive enhancement:\n\nDegradation:\n\nAudit pipeline:\n\nLive updates:\n',
  rubric: [
    { id: 'personal-cache', label: 'Identifies that caching personalized HTML publicly leaks one user\'s name and cart to others, and proposes private/no-store for signed-in pages or a public shell with per-request holes.' },
    { id: 'js-only-controls', label: 'Explains that div-onclick and href-less links fail without JavaScript (and are not keyboard or screen-reader accessible), and proposes a real form button and a real link that work server-side.' },
    { id: 'degrade-honestly', label: 'Proposes rendering the reviews heading with a status message and a retry link instead of an empty section.' },
    { id: 'audit-scale', label: 'Proposes sampling pages per template (with a periodic full crawl), grouping findings by template, and gating on regressions against a baseline instead of any issue.' },
    { id: 'live-region-rate', label: 'Flags that assertive announcements of every update interrupt users, and proposes polite announcements coalesced over a time window.' },
  ],
  solution:
    'Caching: caching full HTML for an hour with the user\'s name and cart count means the next visitor served from that CDN entry sees someone else\'s personal data, which is a privacy incident. Signed-in pages should be private, no-store, or the site should cache a public shell and fill the greeting and cart count as escaped per-request holes (or fetch them client-side). Public pages can use s-maxage with stale-while-revalidate, and fingerprinted assets can be immutable. Progressive enhancement: a div with onclick is not focusable, has no role, and does nothing if the 600 KB bundle fails or is slow on the separate CDN. Use a real form (POST /cart with a button), so adding to the cart works without JavaScript and JavaScript only enhances it. "Load more reviews" should be a link with an href to page 2 (server-rendered pagination), enhanced to fetch inline. An audit rule for JS-only controls catches regressions. Degradation: an empty reviews section silently removes content and confuses screen-reader users. Keep the heading and render a role="status" message ("Reviews are unavailable right now") with a plain retry link. Audit pipeline: a 9-hour crawl of 2 million pages is slow and, with any-issue gating, will block every deploy on existing debt until someone disables it. Sample a few pages per template nightly (30 templates times 3 pages), run a full crawl weekly, group findings by template and path so that one template bug is one item, and gate on regressions against a stored baseline, failing the gate if a rule crashes. Live updates: aria-live="assertive" interrupts whatever the user is doing on every update. Use a polite status region and coalesce updates in a window (for example "3 updates. Latest: Out for delivery"), and announce only meaningful state changes.',
  hints: ['For each point, ask what happens to the second visitor, to a keyboard user, and when one dependency is down.', 'Estimate the audit\'s cost and what a team does with 40,000 findings.'],
  explanation:
    'Accessibility and system design meet at the edges: caches decide who sees which HTML, enhancement decides what still works when JavaScript fails, and pipelines decide whether audit findings become fixes. Each recommendation here reuses a drill from this lesson (holes and cache headers, JS-only control detection, degraded sections, sampling, grouping and regression gates, coalesced announcements), applied to one realistic plan.',
});

export default lesson('systems-view', 'Systems view: accessible HTML at scale', EXPLANATION, [
  quiz({
    slug: 'quiz-js-failure',
    prompt: 'The asset CDN serving your JavaScript bundle times out for 10 minutes. Which checkout design still lets people buy?',
    options: [
      'A server-rendered <form method="post" action="/checkout"> with a real submit button, enhanced by JavaScript when it loads',
      'A <div onclick="checkout()"> styled as a button',
      'An <a onclick="checkout()"> without an href',
      'A client-rendered page that shows a spinner until the JavaScript bundle loads, then renders the full checkout form in the browser',
    ],
    answer: 0,
    hints: ['Which of these does the browser know how to operate on its own?'],
    skills: [SD, 'reliability'],
    explanation:
      'A real form with a submit button is handled entirely by the browser and the server, so it works with no JavaScript at all and is keyboard and screen-reader accessible by default. The other options depend on the bundle that just failed. Progressive enhancement is a reliability strategy as much as an accessibility one.',
  }),
  quiz({
    slug: 'quiz-personal-cache',
    prompt: 'A server-rendered page says "Hi, Ada" in the header. The CDN caches it with `Cache-Control: public, s-maxage=600`. What happens, and what is a standard fix?',
    options: [
      'Other visitors may receive Ada\'s greeting for up to 10 minutes. Mark signed-in pages private, or cache a public shell and fill the greeting per request.',
      'Nothing. CDNs never share cached pages between users.',
      'The page loads slower but is otherwise fine.',
      'Screen readers skip cached content, so only sighted users are affected.',
    ],
    answer: 0,
    hints: ['Who else requests the same URL from that edge?'],
    skills: [SD, 'caching'],
    explanation:
      'A public cache stores one copy per cache key and serves it to every visitor with that key, so personalized HTML leaks. The fixes are `private`/`no-store` for personalized pages, or splitting the page into a public, cacheable shell and small per-request holes filled with escaped values, as in `render-with-holes`.',
  }),
  quiz({
    slug: 'quiz-audit-sampling',
    prompt: 'Your site has 2 million pages generated from 30 templates. Which nightly audit strategy finds most structural accessibility bugs cheaply?',
    options: [
      'Audit a few pages per template every night, group findings by template, and run a full crawl less often',
      'Crawl all 2 million pages every night and email every single finding to every team that owns any page',
      'Audit only the home page',
      'Skip automated audits, because manual testing finds everything',
    ],
    answer: 0,
    hints: ['Where do structural bugs like missing labels come from?'],
    skills: [SD, 'a11y-audit'],
    explanation:
      'Structural issues are produced by templates, so a handful of pages per template catches nearly all of them for a tiny fraction of the cost. Grouping by template turns findings into fixes. A periodic full crawl still catches content issues such as alt text. Automated audits complement manual testing; they do not replace it.',
  }),
  quiz({
    slug: 'quiz-live-flood',
    prompt: 'A real-time dashboard pushes 20 updates per second into an `aria-live="assertive"` region. What is the problem and the fix?',
    options: [
      'Every update interrupts the screen reader, making the page unusable. Use a polite region and coalesce updates into one announcement per window.',
      'There is no problem. Screen readers queue all announcements.',
      'Switch to aria-live="off" for everything',
      'Increase the update rate so announcements finish faster',
    ],
    answer: 0,
    hints: ['A person can listen to one thing at a time.'],
    skills: [SD, 'rate-limiting'],
    explanation:
      'Assertive announcements interrupt the current speech, and a stream of them drowns out everything else. Coalescing (as in `coalesce-announcements`) shapes the announcement rate to what a listener can follow, and a polite region waits for a pause. Turning announcements off entirely hides important changes.',
  }),
  outputEx({
    slug: 'output-cache-decisions',
    difficulty: 2,
    code: code`
      function cacheFor(path, signedIn) {
        if (/\\.[0-9a-f]{8}\\.(js|css)$/.test(path)) return 'immutable';
        const last = path.split('/').pop();
        if (!last.includes('.')) return signedIn ? 'private' : 'edge-60s';
        return 'browser-1h';
      }
      console.log(cacheFor('/assets/app.4f9f2cab.js', true));
      console.log(cacheFor('/products/42', false));
      console.log(cacheFor('/products/42', true));
      console.log(cacheFor('/assets/app.js', false));
      console.log(cacheFor('/', false));
    `,
    hints: ['`"/".split("/")` gives `["", ""]`, so the last segment is the empty string.'],
    skills: [SD, 'caching'],
    explanation:
      'The fingerprinted bundle is immutable whoever asks. A product page is cached at the edge for anonymous users but private for signed-in ones. The unfingerprinted /assets/app.js gets a short browser cache, because its contents can change under the same name. The root path has an empty last segment with no dot, so it is treated as a page.',
  }),
  outputEx({
    slug: 'output-template-amplification',
    difficulty: 2,
    code: code`
      const pages = [];
      for (let i = 0; i < 5000; i++) pages.push({ url: '/p/' + i, findings: ['img-alt@header>img'] });
      pages.push({ url: '/about', findings: ['label@form>input', 'img-alt@main>img'] });
      const total = pages.reduce((n, p) => n + p.findings.length, 0);
      const distinct = new Set(pages.flatMap((p) => p.findings.map((f) => (p.url.startsWith('/p/') ? 'product' : 'static') + '|' + f)));
      console.log(total);
      console.log(distinct.size);
      console.log([...distinct].join('\\n'));
    `,
    hints: ['Grouping keys combine template and finding, so 5,000 identical product findings become one key.'],
    skills: [SD, 'a11y-audit'],
    explanation:
      'The crawl reports 5,002 findings, but grouped by template there are only 3 distinct problems: one header image in the product template, and a label and an image on the static page. Fixing the product template removes 5,000 findings at once. This is why audit pipelines group by template and path before anyone reads the report.',
  }),
  ...drillsList,
  pipelineChallenge,
  newAndFixed,
  review,
]);
