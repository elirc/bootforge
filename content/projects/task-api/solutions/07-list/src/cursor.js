// A cursor says "continue after this row". It holds the sort value and id of the last row the client saw.
// It is encoded so clients treat it as an opaque token instead of building their own.

export function encodeCursor(value, id) {
  return Buffer.from(JSON.stringify([value, id])).toString('base64url');
}

/** Returns { value, id }, or null when the text is not a cursor this API produced. */
export function decodeCursor(text) {
  try {
    const [value, id] = JSON.parse(Buffer.from(String(text), 'base64url').toString('utf8'));
    if (!Number.isInteger(id) || !['string', 'number'].includes(typeof value)) return null;
    return { value, id };
  } catch {
    return null;
  }
}
