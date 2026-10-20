import { useEffect } from 'react';

/** Sets the document title to "<title> · BootForge" (or just "BootForge") while the caller is mounted. */
export function useTitle(title?: string): void {
  useEffect(() => {
    document.title = title ? `${title} · BootForge` : 'BootForge';
  }, [title]);
  useEffect(() => () => { document.title = 'BootForge'; }, []);
}
