// Keyset pagination: a cursor says "continue after this row" by carrying the sort key of the last row
// the client saw. It is encoded so clients treat it as an opaque token instead of building their own.
import { validationFailed } from './errors.js';

export const encodeCursor = (key) => Buffer.from(JSON.stringify({ k: key })).toString('base64url');

/** Returns the key inside a cursor, or throws a 400 when the text is not a cursor this API made. */
export function decodeCursor(text, isKey) {
  try {
    const { k } = JSON.parse(Buffer.from(String(text), 'base64url').toString('utf8'));
    if (isKey(k)) return k;
  } catch { /* Falls through to the error below. */ }
  throw validationFailed([{ field: 'cursor', message: 'cursor is not valid. Pass back the nextCursor value from the previous page unchanged.' }]);
}

/** Reads ?limit= (default 20, at most 100) and ?cursor=. */
export function pageParams(query, isKey) {
  let limit = 20;
  if (query.limit !== undefined) {
    if (typeof query.limit !== 'string' || !/^\d+$/.test(query.limit) || Number(query.limit) < 1 || Number(query.limit) > 100) {
      throw validationFailed([{ field: 'limit', message: 'limit must be a whole number from 1 to 100.' }]);
    }
    limit = Number(query.limit);
  }
  const after = query.cursor === undefined || query.cursor === '' ? null : decodeCursor(query.cursor, isKey);
  return { limit, after };
}

/** Fetches limit + 1 rows to learn whether another page exists, without a COUNT query. */
export function page(rows, limit, keyOf) {
  const items = rows.slice(0, limit);
  return { items, nextCursor: rows.length > limit ? encodeCursor(keyOf(items[items.length - 1])) : null };
}
