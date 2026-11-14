// Authoring helper for diagram exercises (graded by server/diagram-core.mjs through interactive-core.mjs).
//
// Two tasks:
//   build    — the learner draws boxes and arrows; every constraint is a named check (all must pass).
//   critique — the learner sees a drawn design with planted flaws, flags the flawed boxes/arrows and tags each.
//
// Shorthand accepted everywhere a graph is expected:
//   boxes:  ['id', 'kind', 'Label']            or { id, kind, label, replicas? }
//   arrows: ['from', 'to', 'sync', 'label?']   or { id?, from, to, mode, label? }   (ids default to f1, f2, …)
// Kinds: client, cdn, service, worker, queue, cache, db, third-party. Modes: sync, async.
//
// Example (build):
//   diagramEx({
//     slug: 'diagram-checkout', title: 'Draw checkout', prompt: '…requirements in prose…',
//     parts: [['web', 'client', 'Web app'], ['checkout', 'service', 'Checkout API'], ['orders', 'db', 'Orders DB'],
//             ['outbox', 'queue', 'Order events'], ['mailer', 'worker', 'Email worker'], ['email', 'third-party', 'Email provider']],
//     constraints: [
//       { rule: 'edge', from: 'checkout', to: 'orders', mode: 'sync', label: 'Checkout saves the order' },
//       { rule: 'before', from: 'checkout', first: 'orders', then: 'outbox', label: 'The order is saved before the event is published' },
//       { rule: 'noPath', from: 'checkout', to: 'email', mode: 'sync', label: 'No sync call chain from checkout to the email provider' },
//       { rule: 'acyclicSync' },
//     ],
//     reference: { elements: [...same parts...], flows: [['web', 'checkout', 'sync', 'POST /orders'], ['checkout', 'orders', 'sync', 'insert order + outbox row'],
//                  ['orders', 'outbox', 'async', 'relay publishes'], ['outbox', 'mailer', 'async'], ['mailer', 'email', 'sync', 'send receipt']] },
//     explanation: '…',
//   })
import { diagramErrors } from '../../server/diagram-core.mjs';

const XP = { 1: 10, 2: 20, 3: 35 };
const TIERS = ['core', 'extra', 'challenge'];

const box = (b) => (Array.isArray(b) ? { id: b[0], kind: b[1], label: b[2] ?? '', ...(b[3] ? { replicas: b[3] } : {}) } : { ...b });
const arrow = (a, i) => (Array.isArray(a)
  ? { id: `f${i + 1}`, from: a[0], to: a[1], mode: a[2] ?? 'sync', ...(a[3] ? { label: a[3] } : {}) }
  : { id: a.id ?? `f${i + 1}`, from: a.from, to: a.to, mode: a.mode ?? 'sync', ...(a.label ? { label: a.label } : {}) });

/** Expand a shorthand graph. `parts` are merged in by id when `elements` is omitted or lists bare ids. */
export function graph(g, parts = []) {
  const byId = new Map(parts.map((p) => [p.id, p]));
  const elements = (g.elements ?? parts).map((e) => (typeof e === 'string' ? { ...byId.get(e) } : box(e)));
  return { elements, flows: (g.flows ?? []).map(arrow) };
}

/**
 * A diagram exercise. Build: `parts` (palette of named components, decoys allowed), optional `start` graph,
 * `constraints` (2+), and a `reference` graph that must pass them. Critique: `given` graph, `flaws`
 * ([{ target, tag, why }]) and optional `tags` (the tag menu; defaults to every CRITIQUE_TAGS id).
 * Throws at build time when the exercise fails `diagramErrors`, so a broken item never reaches the validator.
 */
export function diagramEx({ slug, title, prompt, task = 'build', parts, start, constraints, reference, given, flaws, tags,
  difficulty = 2, hints = [], explanation, xp, tier, skills, format, reviewOf }) {
  for (const [v, n] of [[slug, 'slug'], [prompt, 'prompt'], [explanation, 'explanation']]) if (!v) throw new Error(`diagramEx ${slug ?? '?'} is missing ${n}`);
  if (tier !== undefined && !TIERS.includes(tier)) throw new Error(`unknown tier: ${tier}`);
  const ex = {
    id: slug, type: 'diagram', task, title: title ?? (task === 'critique' ? 'Critique this design' : 'Draw the design'), prompt, difficulty,
    xp: xp ?? XP[difficulty], hints, explanation,
    ...(tier ? { tier } : {}), ...(skills ? { skills } : {}), ...(format ? { format } : {}), ...(reviewOf ? { reviewOf } : {}),
  };
  if (task === 'critique') {
    Object.assign(ex, { given: graph(given), flaws, ...(tags ? { tags } : {}) });
  } else {
    const partList = (parts ?? []).map(box);
    Object.assign(ex, {
      parts: partList, ...(start ? { start: graph(start) } : {}), constraints,
      reference: graph(reference ?? {}, partList),
    });
  }
  const errs = diagramErrors(ex);
  if (errs.length) throw new Error(`diagramEx ${slug}: ${errs.join('; ')}`);
  return ex;
}
