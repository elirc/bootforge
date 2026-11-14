import type { ReactNode } from 'react';

/**
 * A small hand-written set of 24px stroke icons. They draw with `currentColor`, so they follow the text
 * colour of whatever contains them, and they are always decorative (aria-hidden): the surrounding control
 * carries the accessible name.
 */
const PATHS = {
  // Navigation
  today: <><rect x="3" y="4.5" width="18" height="16.5" rx="2" /><path d="M8 2.5v4M16 2.5v4M3 10h18M9 15.5l2 2 4-4" /></>,
  path: <><circle cx="6" cy="19" r="2.5" /><circle cx="18" cy="5" r="2.5" /><path d="M8.5 19H17a3.5 3.5 0 0 0 0-7H7a3.5 3.5 0 0 1 0-7h8.5" /></>,
  practice: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" /></>,
  projects: <><path d="M21 8 12 3 3 8v8l9 5 9-5z" /><path d="m3 8 9 5 9-5M12 13v8" /></>,
  progress: <path d="M3 3v18h18M8 17v-5M13 17V8M18 17v-7" />,
  playground: <path d="M9 3h6M10 3v6l-5.2 9.1A2 2 0 0 0 6.5 21h11a2 2 0 0 0 1.7-2.9L14 9V3M7.2 15h9.6" />,
  // Exercise methods
  code: <path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.5 4l-3 16" />,
  quiz: <><circle cx="12" cy="12" r="9" /><path d="M9.3 9.2a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.6-2.7 2.6M12 17h.01" /></>,
  output: <><rect x="2.5" y="4" width="19" height="16" rx="2" /><path d="m6.5 9 3 3-3 3M12 15h5" /></>,
  flashcard: <><rect x="8" y="3" width="13" height="15" rx="2" /><path d="M5 6.5v11.5a3 3 0 0 0 3 3h8.5" /></>,
  parsons: <path d="m3 7 3-3 3 3M6 4v16M3 17l3 3 3-3M13 6h8M13 12h8M13 18h8" />,
  fill: <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4zM14.5 5.5l3 3" />,
  spot: <><rect x="8" y="7" width="8" height="13" rx="4" /><path d="M12 11v9M9.5 7V5.5a2.5 2.5 0 0 1 5 0V7M8 12H4M20 12h-4M8.5 8.5 5.5 6M15.5 8.5l3-2.5M8 16.5l-3 2.5M16 16.5l3 2.5" /></>,
  match: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  steps: <path d="M3 20h5v-5h5v-5h5V5h3" />,
  written: <><path d="M14 3H6.5A2.5 2.5 0 0 0 4 5.5v13A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5V9z" /><path d="M14 3v6h6M8 13h8M8 17h5" /></>,
  // Chrome and generic
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  moon: <path d="M20.5 13.2A8.5 8.5 0 1 1 10.8 3.5a6.6 6.6 0 0 0 9.7 9.7z" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20.5 20.5-4.6-4.6" /></>,
  badge: <><circle cx="12" cy="9" r="6" /><path d="m8.6 14-1.6 8 5-3 5 3-1.6-8" /></>,
  flame: <path d="M12 21.5c3.9 0 6.5-2.7 6.5-6.4 0-3.6-2.4-5.6-3.6-8.6-.9 1.8-1.9 2.7-2.9 3 0-2.4-.9-4.9-3-7 .1 4.3-4.5 6.5-4.5 12.3 0 4 3 6.7 7.5 6.7z" />,
  logo: <path d="M13.5 3.5 20.5 10.5 17.5 13.5 10.5 6.5zM12.5 9.5 4 18a2.1 2.1 0 0 0 3 3l8.5-8.5" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>,
  settings: <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1.5 14h5M9.5 8h5M17.5 16h5" />,
  check: <path d="M20 6 9 17l-5-5" />,
  close: <path d="M18 6 6 18M6 6l12 12" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  up: <path d="M12 20V5M6 11l6-6 6 6" />,
  bookmark: <path d="M6.5 3h11a1 1 0 0 1 1 1v17l-6.5-4.5L5.5 21V4a1 1 0 0 1 1-1z" />,
  more: <><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></>,
  undo: <path d="M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" />,
  book: <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" />,
  download: <path d="M12 3v12M7 10l5 5 5-5M4 20h16" />,
  upload: <path d="M12 21V9M7 14l5-5 5 5M4 4h16" />,
  library: <path d="M5 3v18M10 3v18M15 4l5 16.5M3 21h18" />,
  skills: <path d="M12 3 3 8l9 5 9-5zM3 13l9 5 9-5" />,
  review: <><path d="M3 12a9 9 0 0 1 15.4-6.4L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.4 6.4L3 16M3 21v-5h5" /></>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return <svg className={className ? `icon ${className}` : 'icon'} width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {PATHS[name]}
  </svg>;
}

/** Exercise type -> icon. `shared/tracks.ts` METHODS[].icon stays an emoji for other screens; chrome uses these. */
const METHOD_ICONS: Record<string, IconName> = {
  code: 'code', quiz: 'quiz', output: 'output', flashcard: 'flashcard', parsons: 'parsons',
  fill: 'fill', spot: 'spot', match: 'match', steps: 'steps', written: 'written',
  trace: 'output', estimate: 'progress', review: 'written', branch: 'path', diagram: 'projects',
};

export function MethodIcon({ type, size = 18, className }: { type: string; size?: number; className?: string }) {
  return <Icon name={METHOD_ICONS[type] ?? 'practice'} size={size} className={className} />;
}
