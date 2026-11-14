import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api, errMsg, type Profile, type ProfileInput } from '../api';
import { useStats } from '../App';
import { PATHS } from '../../../shared/tracks';
import './onboarding.css';

const LEVELS: { id: ProfileInput['level']; title: string; help: string }[] = [
  { id: 'new', title: 'New to JavaScript', help: 'Start at the beginning and take every lesson.' },
  { id: 'working', title: 'I write JS/TS at work', help: 'Skip what you know with a 15-minute placement check per course.' },
  { id: 'senior', title: 'Senior, filling gaps', help: 'Test out fast and go straight to the gaps.' },
];

const TIMES: { id: ProfileInput['minutes']; title: string; help: string }[] = [
  { id: 10, title: '10 minutes', help: 'Sessions of about 10 min · goal 20 XP' },
  { id: 20, title: '20 minutes', help: 'Sessions of about 20 min · goal 50 XP' },
  { id: 40, title: '40 minutes', help: 'Sessions of about 40 min · goal 100 XP' },
];

/**
 * The three profile questions with one Save button. Used by the first-run card on Today and by Settings.
 * Saving also sets the daily XP goal from the time per day (the server does this).
 */
export function ProfileForm({ current, onSaved, submitLabel = 'Save', children }: {
  current?: ProfileInput | Profile | null;
  onSaved?: (profile: Profile) => void;
  submitLabel?: string;
  /** Extra controls rendered next to the Save button (the Skip link on first run). */
  children?: ReactNode;
}) {
  const { refresh } = useStats();
  const [goal, setGoal] = useState<ProfileInput['goal'] | ''>(current?.goal ?? '');
  const [level, setLevel] = useState<ProfileInput['level'] | ''>(current?.level ?? '');
  const [minutes, setMinutes] = useState<ProfileInput['minutes']>(current?.minutes ?? 20);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!current) return;
    setGoal(current.goal); setLevel(current.level); setMinutes(current.minutes);
  }, [current?.goal, current?.level, current?.minutes]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!goal || !level) {
      setError(!goal && !level ? 'Pick a goal and your experience.' : !goal ? 'Pick a goal.' : 'Pick your experience.');
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    setSaving(true); setError(''); setSaved(false);
    try {
      const { profile } = await api.saveProfile({ goal, level, minutes });
      refresh();
      setSaved(true);
      onSaved?.(profile);
    } catch (err) {
      setError(errMsg(err));
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally { setSaving(false); }
  };

  return <form className="profile-form" onSubmit={submit} noValidate>
    <fieldset>
      <legend>What do you want from BootForge?</legend>
      <div className="profile-options">
        {PATHS.map((p) => <label key={p.id} className={`profile-option${goal === p.id ? ' picked' : ''}`}>
          <input type="radio" name="profile-goal" value={p.id} checked={goal === p.id} onChange={() => setGoal(p.id)} />
          <span><strong>{p.title}</strong><span className="muted small">{p.help}</span></span>
        </label>)}
      </div>
    </fieldset>
    <fieldset>
      <legend>How much JavaScript do you already know?</legend>
      <div className="profile-options is-row">
        {LEVELS.map((l) => <label key={l.id} className={`profile-option${level === l.id ? ' picked' : ''}`}>
          <input type="radio" name="profile-level" value={l.id} checked={level === l.id} onChange={() => setLevel(l.id)} />
          <span><strong>{l.title}</strong><span className="muted small">{l.help}</span></span>
        </label>)}
      </div>
    </fieldset>
    <fieldset>
      <legend>Time per day</legend>
      <div className="profile-options is-row">
        {TIMES.map((t) => <label key={t.id} className={`profile-option${minutes === t.id ? ' picked' : ''}`}>
          <input type="radio" name="profile-minutes" value={t.id} checked={minutes === t.id} onChange={() => setMinutes(t.id)} />
          <span><strong>{t.title}</strong><span className="muted small">{t.help}</span></span>
        </label>)}
      </div>
    </fieldset>
    {error && <p ref={errorRef} tabIndex={-1} className="error small" role="alert">{error}</p>}
    <div className="profile-actions">
      <button type="submit" className="btn primary" aria-disabled={saving || undefined}>{saving ? 'Saving…' : submitLabel}</button>
      {children}
      {saved && !saving && <span className="muted small" role="status">Saved.</span>}
    </div>
  </form>;
}

/** First-run card on Today. Skippable; the parent decides what skipping means. */
export function Onboarding({ onSaved, onSkip }: { onSaved: (profile: Profile) => void; onSkip: () => void }) {
  return <section className="onboarding surface-card" aria-labelledby="onboarding-title">
    <h2 id="onboarding-title">Set up your path</h2>
    <p className="muted">Three quick questions so Today can size your daily session and suggest the right next lesson. You can change them later in Settings.</p>
    <ProfileForm onSaved={onSaved} submitLabel="Save and start">
      <button type="button" className="btn ghost onboarding-skip" onClick={onSkip}>Skip for now</button>
    </ProfileForm>
  </section>;
}
