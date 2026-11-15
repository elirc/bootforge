// Authoring helpers for the newer teaching formats: Fermi estimates, design diagrams, scripted
// interviews, rubric calibration, diff review, and typed-recall flashcards.
// Graded by server/interactive-core.mjs; each helper runs the same schema check the validator runs,
// so a broken spec fails at build time with the slug in the message. See content/CONTENT_GUIDE.md.

import { EXERCISE_FORMATS, flashcard } from './_lib.mjs';
import { DIAGRAM_KINDS, INTERVIEW_TAGS, interactiveErrors } from '../../server/interactive-core.mjs';

const XP = { 1: 10, 2: 20, 3: 35 };

function req(v, name, ctx) {
  if (v === undefined || v === null || v === '') throw new Error(`missing ${name} in ${ctx}`);
  return v;
}

function metadata({ format, skills, reviewOf }) {
  if (format !== undefined && !EXERCISE_FORMATS.includes(format)) throw new Error(`unknown exercise format: ${format}`);
  if (skills !== undefined && (!Array.isArray(skills) || skills.length === 0 || skills.some((s) => typeof s !== 'string' || !/^[a-z0-9]+(?:[/-][a-z0-9]+)*$/.test(s)) || new Set(skills).size !== skills.length))
    throw new Error('skills must be unique stable lowercase ids');
  if (reviewOf !== undefined && (typeof reviewOf !== 'string' || !reviewOf.trim())) throw new Error('reviewOf must be an exercise id');
  return { ...(format === undefined ? {} : { format }), ...(skills === undefined ? {} : { skills }), ...(reviewOf === undefined ? {} : { reviewOf }) };
}

/** Common fields, then the format's own fields, then a schema check (throws with every problem listed). */
function build(type, rest, defaults, own) {
  const { slug, title, prompt, difficulty, hints = [], explanation, xp, format, skills, reviewOf, ...unknown } = rest;
  req(slug, 'slug', `${type}Ex`);
  req(prompt ?? defaults.prompt, 'prompt', slug);
  req(explanation, 'explanation', slug);
  const extra = Object.keys(unknown);
  if (extra.length) throw new Error(`${type} ${slug}: unknown field${extra.length === 1 ? '' : 's'} ${extra.join(', ')}`);
  const d = difficulty ?? defaults.difficulty;
  const ex = { id: slug, type, title: title ?? defaults.title, prompt: prompt ?? defaults.prompt, difficulty: d, xp: xp ?? XP[d], hints, explanation,
    ...own, ...metadata({ format, skills, reviewOf }) };
  const errs = interactiveErrors(ex);
  if (errs.length) throw new Error(`${type} ${slug}: ${errs.join('; ')}`);
  return ex;
}

/**
 * Fermi estimate. The learner writes assumptions (stored, not graded), then a number and a unit.
 * Passes within `tolerance`x (default 2) in exactly `answer.unit`; within 10x is reported as the right
 * order of magnitude. `suggestedSeconds` shows a countdown that is recorded but never blocks.
 * `answer` is { value, unit } or [value, unit]; `solution` is the worked estimate (markdown).
 */
export function estimateEx({ givens, units, answer, tolerance, suggestedSeconds, assumptionsPrompt, solution, ...rest }) {
  const ans = Array.isArray(answer) ? { value: answer[0], unit: answer[1] } : answer;
  return build('estimate', rest, { title: 'Estimate it', difficulty: 2 }, {
    ...(givens ? { givens } : {}), units, answer: ans, ...(tolerance === undefined ? {} : { tolerance }),
    ...(suggestedSeconds === undefined ? {} : { suggestedSeconds }), ...(assumptionsPrompt ? { assumptionsPrompt } : {}), solution,
  });
}

const EDGE = /^\s*(\S+)\s*->\s*(\S+)\s+(sync|async)\s+(read|write|both)\s*$/;

/** Graph shorthand: nodes as 'app' or 'app#2' (id; the kind is the part before #), edges as 'lb -> app sync both'. */
export function graph({ nodes = [], edges = [] }, ctx = 'graph') {
  return {
    nodes: nodes.map((n) => (typeof n === 'string' ? { id: n, kind: n.split('#')[0] } : n)),
    edges: edges.map((e) => {
      if (typeof e !== 'string') return e;
      const m = EDGE.exec(e);
      if (!m) throw new Error(`${ctx}: edge "${e}" must read "from -> to sync|async read|write|both"`);
      return { from: m[1], to: m[2], mode: m[3], op: m[4] };
    }),
  };
}

/**
 * Design canvas graded by assertions over the learner's graph. `palette` lists the node kinds on offer:
 * a kind name from DIAGRAM_KINDS ('client', 'cdn', 'lb', 'app', 'cache', 'primary', 'replica', 'queue',
 * 'worker', 'object-store', 'search', 'external') or { kind, label?, availability?, latencyMs? }.
 * Numbers, when given, drive the ungraded "your design" availability and latency readout.
 * `assertions`: { kind: 'path' | 'noPath' | 'pathPasses' | 'onlyAsync' | 'redundant' | 'maxNodes', ..., message }
 * (`edgeMode` is accepted as an alias of `mode`). `reference` (and the optional pre-placed `starter`)
 * use the graph() shorthand or full objects.
 * Grading also allows at most DIAGRAM_EDGES_PER_NODE (2) connections per component. The schema check
 * rejects assertions that a complete graph satisfies, and any exercise passed by a knowledge-free
 * strategy (empty, starter, complete graph, chain in palette order: see diagramStrategies).
 */
export function diagramEx({ palette, assertions, reference, starter, nodeLimit, ...rest }) {
  const slug = rest.slug;
  const kinds = (palette ?? []).map((p) => {
    const entry = typeof p === 'string' ? { kind: p } : { ...p };
    const label = entry.label ?? DIAGRAM_KINDS[entry.kind];
    if (!label) throw new Error(`diagram ${slug}: palette kind "${entry.kind}" needs a label`);
    return { ...entry, label };
  });
  const list = (assertions ?? []).map(({ edgeMode, ...a }) => (edgeMode === undefined ? a : { ...a, mode: edgeMode }));
  return build('diagram', rest, { title: 'Design it', difficulty: 2 }, {
    palette: kinds, assertions: list, reference: graph(reference ?? {}, `diagram ${slug} reference`),
    ...(starter ? { starterGraph: graph(starter, `diagram ${slug} starter`) } : {}), ...(nodeLimit === undefined ? {} : { nodeLimit }),
  });
}

/**
 * Scripted interviewer. `dimensions`: [{ id, label, floor? }] or [id, label, floor?] tuples.
 * `clarify` (optional): { maxQuestions, dimension?, questions: [{ id, text, answer, tag, scores? }] }; a
 * question without scores gets +1 (useful), 0 (neutral) or -1 (costly) on `clarify.dimension`
 * (default: the first dimension). `nodes`: { [id]: { text, responses?: [{ text, next?, scores? }] } };
 * a node without responses ends the interview, as does a response without `next`. `start` defaults to
 * the first node. Pass: total >= `threshold` and every dimension >= its floor.
 */
export function interviewEx({ dimensions, threshold, clarify, nodes, start, ...rest }) {
  const dims = (dimensions ?? []).map((d) => (Array.isArray(d) ? { id: d[0], label: d[1], ...(d[2] === undefined ? {} : { floor: d[2] }) } : d));
  const tagScore = { useful: 1, neutral: 0, costly: -1 };
  let clarifyOut;
  if (clarify) {
    const dim = clarify.dimension ?? dims[0]?.id;
    clarifyOut = { maxQuestions: clarify.maxQuestions, questions: (clarify.questions ?? []).map((q) => {
      if (!INTERVIEW_TAGS.includes(q.tag)) throw new Error(`interview ${rest.slug}: question ${q.id} tag must be ${INTERVIEW_TAGS.join('/')}`);
      return { ...q, scores: q.scores ?? (tagScore[q.tag] ? { [dim]: tagScore[q.tag] } : {}) };
    }) };
  }
  const list = Array.isArray(nodes) ? nodes : Object.entries(nodes ?? {}).map(([id, n]) => ({ id, ...n }));
  const nodeList = list.map((n) => ({ id: n.id, text: n.text, ...(n.responses ? { responses: n.responses.map((r) => ({ text: r.text, next: r.next ?? null, scores: r.scores ?? {} })) } : {}) }));
  return build('interview', rest, { title: 'Mock interview', difficulty: 3 }, {
    dimensions: dims, threshold, ...(clarifyOut ? { clarify: clarifyOut } : {}), start: start ?? nodeList[0]?.id, nodes: nodeList,
  });
}

/**
 * Rubric calibration: the learner scores each pre-written sample 0-3 on every dimension. Passes when every
 * score is within 1 of the reference, the mean absolute error is at most `maxMeanError` (default 0.5), and
 * samples whose reference totals differ by 2+ keep that order in the learner's totals. The schema check
 * rejects (3+ samples) totals that rise or fall strictly with position or with text length, and any
 * exercise passed by a knowledge-free strategy (one score everywhere, scores ranked by length or position:
 * see calibrateStrategies).
 * `dimensions`: [{ id, label, anchors? }] (anchors: 4 strings describing scores 0-3). Each sample:
 * { title, text, scores, rationale? }, scores as { [dimId]: n } or an array in dimension order.
 */
export function calibrateEx({ dimensions, samples, maxMeanError, ...rest }) {
  const dims = dimensions ?? [];
  const list = (samples ?? []).map((s) => ({ ...s, scores: Array.isArray(s.scores) ? Object.fromEntries(dims.map((d, i) => [d.id, s.scores[i]])) : s.scores }));
  return build('calibrate', rest, { title: 'Score the samples', difficulty: 2 }, {
    dimensions: dims, samples: list, ...(maxMeanError === undefined ? {} : { maxMeanError }),
  });
}

/**
 * Code review of a unified diff. `issues`: [{ line, category, note? }] where `line` is the 1-based line
 * of the diff text, or { find: 'unique substring', category, note? } to locate it. Category 'ok-nit'
 * marks an optional nit (never required, never an extra). Pass: every other issue flagged with its
 * category, and at most `allowedExtra` (default 1) flagged lines that are fine.
 * `categories` defaults to bug, security, performance, naming, test-gap, ok-nit.
 * The schema check requires more than `allowedExtra` fine lines of the kind the issues are on (usually
 * added lines), and rejects any exercise passed by a knowledge-free strategy (every added, changed or
 * selectable line, or the first or last k added lines, in one category: see reviewStrategies).
 */
export function reviewEx({ diff, issues, categories, allowedExtra, ...rest }) {
  const lines = String(diff ?? '').split('\n');
  const list = (issues ?? []).map((issue) => {
    if (issue.find === undefined) return issue;
    const { find, ...restIssue } = issue;
    const at = lines.flatMap((text, i) => (/^[+\- ]/.test(text) && !/^(\+\+\+|---) /.test(text) && text.includes(find) ? [i + 1] : []));
    if (at.length !== 1) throw new Error(`review ${rest.slug}: find "${find}" matches ${at.length} diff lines; it must match exactly one`);
    return { line: at[0], ...restIssue };
  });
  return build('review', rest, { title: 'Review the diff', difficulty: 2 }, {
    diff, issues: list, ...(categories ? { categories } : {}), ...(allowedExtra === undefined ? {} : { allowedExtra }),
  });
}

/**
 * Typed-recall flashcard: the learner types the answer before the flip, graded like a prose blank
 * (whitespace- and, unless caseSensitive, case-insensitive). A typed pass is verified work and earns XP.
 * Without `accept`, use _lib.mjs `flashcard` (self-rated).
 */
export function typedFlashcard({ accept, caseSensitive, ...rest }) {
  const list = Array.isArray(accept) ? accept : [accept];
  if (!list.length || list.some((a) => typeof a !== 'string' || !a.trim())) throw new Error(`typed flashcard ${rest.slug} needs accept: one or more accepted answers`);
  const card = { ...flashcard(rest), accept: list, ...(caseSensitive === undefined ? {} : { caseSensitive }) };
  const errs = interactiveErrors(card);
  if (errs.length) throw new Error(`flashcard ${rest.slug}: ${errs.join('; ')}`);
  return card;
}
