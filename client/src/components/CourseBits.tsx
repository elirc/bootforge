import type { ReactNode } from 'react';
import { METHODS } from '../../../shared/tracks';
import { MethodIcon } from '../icons';

/** Compact row of icons for the teaching methods a course or lesson uses. */
export function MethodIcons({ types }: { types?: string[] }) {
  const methods = METHODS.filter((m) => types?.includes(m.type));
  if (!methods.length) return null;
  return <span className="method-icons" role="img" aria-label={`Formats: ${methods.map((m) => m.label).join(', ')}`}>
    {methods.map((m) => <span key={m.type} title={m.label} aria-hidden="true"><MethodIcon type={m.type} size={15} /></span>)}
  </span>;
}

/** Small circular progress meter. Decorative unless a label is given. */
export function ProgressRing({ value, max, size = 36, stroke = 4, label, children }: {
  value: number; max: number; size?: number; stroke?: number; label?: string; children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return <span className={`progress-ring${ratio >= 1 ? ' is-full' : ''}`} style={{ width: size, height: size }}
    {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle className="ring-track" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} />
      <circle className="ring-fill" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - ratio)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
    {children && <span className="ring-label">{children}</span>}
  </span>;
}

/** "about 3 h left" / "about 40 min left" from an estimate in minutes. */
export function timeLeft(minutes: number): string {
  if (minutes <= 0) return 'nothing left';
  if (minutes < 60) return `about ${Math.max(5, Math.round(minutes / 5) * 5)} min left`;
  return `about ${Math.round(minutes / 60)} h left`;
}
