import { code } from '../_lib.mjs';

// Raw-string variant of `code`: backslashes stay as written, so regexes and '\n' in
// solution source need no doubling. Never put backticks or ${ inside R`...` except
// for interpolating helper source. Interpolated values are inserted after dedenting,
// so a multi-line helper placed alone on its own line lines up with the rest.
export const R = (s, ...v) => code(s.raw, ...v.map((_, i) => `@@${i}@@`)).replace(/@@(\d+)@@/g, (_, i) => v[i]);

// Full exercise id helper for reviewOf.
export const fullId = (moduleId) => (lessonId, slug) => `css-layout/${moduleId}/${lessonId}/${slug}`;
