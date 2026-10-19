export interface Draft { answer: string; criteria: string[] }
const prefix = 'bootforge:draft:v1:';

export function readDraft(id: string): Draft | null {
  try {
    const value = JSON.parse(localStorage.getItem(prefix + id) ?? 'null');
    return value && typeof value.answer === 'string' && Array.isArray(value.criteria)
      ? { answer: value.answer, criteria: value.criteria.filter((x: unknown) => typeof x === 'string') } : null;
  } catch { return null; }
}

export function saveDraft(id: string, draft: Draft): boolean {
  try { localStorage.setItem(prefix + id, JSON.stringify(draft)); return true; }
  catch { return false; }
}

export function removeDraft(id: string): void {
  try { localStorage.removeItem(prefix + id); }
  catch { /* Storage unavailable; nothing to remove. */ }
}
