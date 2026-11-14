/**
 * Parses CSV text (RFC 4180): fields separated by commas, records by LF or CRLF, and fields in double
 * quotes may contain commas, line breaks and doubled quotes (""). Returns [{ line, fields }], where
 * `line` is the line the record starts on (the header is line 1), which is what a spreadsheet shows.
 * Blank lines are skipped. Throws an Error for an unclosed quote.
 */
export function parseCsv(text) {
  const records = [];
  let fields = [];
  let field = '';
  let quoted = false;
  let line = 1;
  let start = 1;
  let touched = false;
  const endRecord = () => {
    fields.push(field);
    if (fields.length > 1 || fields[0] !== '' || touched) records.push({ line: start, fields });
    fields = [];
    field = '';
    touched = false;
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; } else if (ch === '"') quoted = false;
      else { if (ch === '\n') line++; field += ch; }
      continue;
    }
    if (ch === '"' && field === '') { quoted = true; touched = true; continue; }
    if (ch === ',') { fields.push(field); field = ''; touched = true; continue; }
    if (ch === '\r' && text[i + 1] === '\n') continue;
    if (ch === '\n') { endRecord(); line++; start = line; continue; }
    field += ch;
  }
  if (quoted) throw new Error(`A quoted field that starts on line ${start} is never closed.`);
  if (field !== '' || fields.length || touched) endRecord();
  return records;
}
