import { afterEach, describe, expect, it, vi } from 'vitest';
import { readDraft, saveDraft } from '../client/src/drafts.ts';

afterEach(() => vi.unstubAllGlobals());

describe('browser draft recovery', () => {
  it('preserves separate exercise answers and written rubric selections across reads', () => {
    const data = new Map();
    vi.stubGlobal('localStorage', { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) });
    expect(saveDraft('lesson/a', { answer: 'my unfinished implementation', criteria: [] })).toBe(true);
    expect(saveDraft('lesson/b', { answer: 'my incident evidence', criteria: ['cause'] })).toBe(true);
    expect(readDraft('lesson/a')).toEqual({ answer: 'my unfinished implementation', criteria: [] });
    expect(readDraft('lesson/b')).toEqual({ answer: 'my incident evidence', criteria: ['cause'] });
    expect(readDraft('lesson/new')).toBeNull();
  });
  it('reports unavailable storage without throwing or inventing a saved draft', () => {
    vi.stubGlobal('localStorage', { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('quota'); } });
    expect(readDraft('a')).toBeNull();
    expect(saveDraft('a', { answer: 'keep this', criteria: [] })).toBe(false);
  });
  it('ignores damaged storage and filters malformed rubric selections', () => {
    vi.stubGlobal('localStorage', { getItem: () => '{broken' });
    expect(readDraft('a')).toBeNull();
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ answer: 'notes', criteria: ['cause', null, 42] }) });
    expect(readDraft('a')).toEqual({ answer: 'notes', criteria: ['cause'] });
  });
});
