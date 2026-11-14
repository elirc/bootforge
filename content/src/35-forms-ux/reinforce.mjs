// Wave 15 round 2 (agent c08): retrieval opener for the validation pipeline (owned by fullstack-crud) and stronger
// tests for mutation survivors and "never mutate" prompts.
import { retrieve, quiz } from '../_lib.mjs';

const L = (path, label) => `[${label}](/lesson/${path})`;

export const PREPEND = {
  'form-state/form-reducer': `> **Retrieve first (courses 2 and 13).** A reducer is a pure \`(state, action) => next\` that names what happened (${L('react-state/state-mechanics/reducers', 'React State: reducers')}), and replaying a list of events is \`events.reduce(reducer, initial)\` (${L('arrays-objects/arrays/reduce-and-sort', 'Arrays & Objects: reduce')}); the first two items check both. This lesson adds what a form needs on top: field meta (touched, dirty, errors) and when to show an error.\n\n`,
  'validation/schemas': `> **Retrieve first (course 15).** One validation step at the edge sanitizes, coerces and validates a body against one spec and collects every field error: ${L('fullstack-crud/integration/validation-pipeline', 'Full-Stack CRUD: the validation pipeline')} owns it, and the first item checks it. This lesson takes the client's view of the same idea: a schema parses form input into typed values or field errors, and the server runs the same rules again.\n\n`,
};

export const RETRIEVE = {
  'form-state/form-reducer': {
    'rows-reducer': 'react-state/state-mechanics/reducers-describe-events',
    'replay-form': 'arrays-objects/arrays/reduce-with-initial',
  },
  'validation/schemas': { 'issues-to-fields': 'fullstack-crud/integration/validate-at-the-edge' },
};

export const ADDED = {
  'validation/schemas': [quiz({
    slug: 'quiz-server-validates-again',
    title: 'The form already validated it',
    tier: 'extra',
    skills: ['crud-validation'],
    prompt: 'The signup form validates every field with the same schema the API uses and disables Submit until it passes. Does the API still need to run the schema on each request?',
    options: [
      'No: the shared schema guarantees the body is valid, so a second run only adds latency',
      'Yes: anyone can send any body with curl or a modified page; the server check is the rule',
      'Only for fields the browser cannot check natively, such as uniqueness of the email',
      'Only in development builds, to catch drift between the client and the server copies of the schema',
    ],
    answer: 1,
    explanation: 'Client validation is a courtesy: fast feedback for honest users. The request can come from anywhere, so the server validates every body again and is the authority; sharing one schema just guarantees both sides apply the same rules.',
  })],
};

const deepFreeze = `const deepFreeze = (o) => { if (o && typeof o === 'object') { Object.values(o).forEach(deepFreeze); Object.freeze(o); } return o; };`;

export const EXTRA_TESTS = {
  'form-state/state-shape/handle-input': [{
    name: 'select-multiple stores a copy and never touches frozen inputs',
    code: `${deepFreeze}
const values = deepFreeze({ name: 'Ada', colors: ['green'] });
const event = deepFreeze({ name: 'colors', type: 'select-multiple', value: ['red', 'blue'] });
const got = mod.handleInput(values, event);
assert.deepStrictEqual(got, { name: 'Ada', colors: ['red', 'blue'] });
assert.notStrictEqual(got.colors, event.value, 'store a copy of the selected values');
assert.deepStrictEqual(values, { name: 'Ada', colors: ['green'] });`,
  }],
  'form-state/form-reducer/form-store': [{
    name: 'every change makes a new state; earlier states stay unchanged',
    code: `const store = mod.createFormStore({ initialValues: { name: '' }, validate: (v) => (v.name ? {} : { name: 'Required' }) });
const first = store.getState();
const before = JSON.stringify(first);
store.blur('name');
const second = store.getState();
store.change('name', 'Ada');
store.submit();
assert.equal(JSON.stringify(first), before, 'the first state object is unchanged');
assert.deepStrictEqual(second.errors, { name: 'Required' });
assert.deepStrictEqual(second.values, { name: '' });
assert.notStrictEqual(store.getState(), second);
assert.deepStrictEqual(store.getState().errors, {});`,
  }],
  'async-validation/server-errors/fresh-server-errors': [{
    name: 'leaves frozen inputs untouched and returns a new object',
    code: `${deepFreeze}
const errors = deepFreeze({ email: 'Taken', _form: 'Try again' });
const got = mod.freshServerErrors(errors, deepFreeze({ email: 'a@x.io' }), deepFreeze({ email: 'b@x.io' }));
assert.deepStrictEqual(got, { _form: 'Try again' });
assert.notStrictEqual(got, errors);
assert.deepStrictEqual(errors, { email: 'Taken', _form: 'Try again' });`,
  }],
  'async-validation/async-checks/async-field-status': [{
    name: 'a stale result counts as pending even when it was a failure',
    code: `assert.deepStrictEqual(mod.asyncFieldStatus({ value: 'ada', syncError: null, pending: false, inFlight: false, result: null, resultFor: 'ad', failed: true }), { status: 'pending', message: null });`,
  }],
  'validation/native-validation/dom-validity-messages': [{
    name: 'a pattern mismatch is reported before a custom error',
    code: `const field = getByLabelText('Code');
field.value = 'abc';
field.setCustomValidity('That code is already used');
assert.equal(field.validity.patternMismatch, true);
assert.equal(mod.messageFor(field), field.title, 'patternMismatch comes before customError');`,
  }],
};

export function applyReinforcement(course) {
  const touched = new Set();
  const used = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    const key = `${m.id}/${l.id}`;
    if (PREPEND[key]) { l.explanation = PREPEND[key] + l.explanation.replace(/^\s*\n/, ''); touched.add(`p:${key}`); }
    if (ADDED[key]) { l.exercises = [...l.exercises, ...ADDED[key]]; touched.add(`a:${key}`); }
    const wraps = RETRIEVE[key];
    if (wraps) {
      for (const slug of Object.keys(wraps)) if (!l.exercises.some((e) => e.id === slug)) throw new Error(`forms-ux: no exercise ${key}/${slug} to wrap`);
      l.exercises = l.exercises.map((e) => (wraps[e.id] ? retrieve(wraps[e.id], { ...e, tier: undefined }) : e));
      touched.add(`r:${key}`);
    }
    for (const ex of l.exercises) {
      const extra = EXTRA_TESTS[`${key}/${ex.id}`];
      if (extra) { ex.tests = [...ex.tests, ...extra]; used.add(`${key}/${ex.id}`); }
    }
    if (l.exercises.some((e) => e.retrieves)) l.exercises = [...l.exercises.filter((e) => e.retrieves), ...l.exercises.filter((e) => !e.retrieves)];
  }
  const unused = Object.keys(EXTRA_TESTS).filter((k) => !used.has(k));
  if (unused.length) throw new Error(`forms-ux: EXTRA_TESTS for unknown exercises: ${unused.join(', ')}`);
  for (const [tag, table] of [['p', PREPEND], ['a', ADDED], ['r', RETRIEVE]])
    for (const key of Object.keys(table)) if (!touched.has(`${tag}:${key}`)) throw new Error(`forms-ux: no lesson ${key}`);
  return course;
}
