// Build-time visualizations (content/src/_viz.mjs) and the reading-track helpers (content/src/_reading.mjs).
import { describe, it, expect } from 'vitest';
import { trace, annotateViz, diffViz, stripViz } from '../content/src/_viz.mjs';
import { spotFix, checkedQuiz } from '../content/src/_reading.mjs';

const parse = (md) => JSON.parse(md.match(/~~~viz\n([^\n]*)\n~~~/)[1]);

describe('trace', () => {
  it('records probes before each line with values, stack and output', async () => {
    const r = await trace({
      title: 't',
      code: 'function add(a, b) {\n  const s = a + b;\n  return s;\n}\nconsole.log(add(2, 3));',
      probes: { 3: ['a', 's'] },
      notes: { 3: 'about to return' },
    });
    expect(r.output).toEqual(['5']);
    expect(r.steps[0]).toMatchObject({ line: 3, vars: [['a', '2'], ['s', '5']], stack: ['add', '(top level)'], out: 0, note: 'about to return' });
    expect(r.steps.at(-1)).toMatchObject({ line: null, out: 1 });
    expect(parse(r.md).kind).toBe('trace');
  });

  it('runs timers on a virtual clock and lists pending ones', async () => {
    const r = await trace({
      title: 't',
      code: "setTimeout(function late() { console.log('late'); }, 500);\nsetTimeout(() => console.log('soon'), 10);\nconsole.log('sync');",
      probes: { 3: [] },
    });
    expect(r.output).toEqual(['sync', 'soon', 'late']);
    expect(r.steps[0].timers).toEqual(['callback (line 2) → t=10ms', 'late (line 1) → t=500ms']);
    expect(r.steps.at(-1).clock).toBe(500);
  });

  it('maps TypeScript errors back to the source line', async () => {
    const r = await trace({ title: 't', lang: 'ts', code: 'type U = { n: string };\nconst m = new Map<number, U>();\nconst a: number = 1;\nconsole.log(m.get(a)!.n);', probes: { 3: [] } });
    expect(r.error).toBeTruthy();
    expect(r.steps.at(-1)).toMatchObject({ line: 4, error: true });
  });

  it('rejects probes that do not start a statement', async () => {
    await expect(trace({ title: 't', code: 'if (1) {\n  1;\n} else {\n  2;\n}', probes: { 3: [] } })).rejects.toThrow(/must start a statement/);
  });

  it('fails loudly on intervals that never stop', async () => {
    await expect(trace({ title: 't', code: 'setInterval(() => {}, 10);\nconsole.log(1);', probes: { 2: [] } })).rejects.toThrow(/500 timer callbacks/);
  });
});

describe('React simulator', () => {
  const run = (code, probes = {}) => trace({ title: 'r', lang: 'jsx', react: true, code, probes, minSteps: 0 });

  it('batches updates in a handler and bails out on identical state', async () => {
    const r = await run(`import { useState } from 'react';
let renders = 0;
function C() {
  renders++;
  const [n, setN] = useState(0);
  return <button onClick={() => { setN(n + 1); setN(n + 1); setN((x) => x + 1); }}>n={n}</button>;
}
sim.render(<C />);
sim.click('n=');
const before = renders;
sim.click('n=');
console.log(sim.text(), before, renders);`);
    expect(r.output).toEqual(['n=4 2 3']);
  });

  it('runs cleanups before effects, children before parents, and skips unchanged children', async () => {
    const r = await run(`import { useState, useEffect, memo } from 'react';
const Child = memo(function Child({ v }) { useEffect(() => { console.log('child effect', v); return () => console.log('child cleanup', v); }, [v]); return <i>{v}</i>; });
function Parent() {
  const [a, setA] = useState(1);
  const [b, setB] = useState(0);
  useEffect(() => { console.log('parent effect', a); }, [a]);
  return <div><button onClick={() => setA(a + 1)}>a</button><button onClick={() => setB(b + 1)}>b</button><Child v={a} /></div>;
}
sim.render(<Parent />);
sim.click('b');
sim.click('a');
sim.render(null);`);
    expect(r.output).toEqual(['child effect 1', 'parent effect 1', 'child cleanup 1', 'child effect 2', 'parent effect 2', 'child cleanup 2']);
  });

  it('keeps state by key and position', async () => {
    const r = await run(`import { useState } from 'react';
function Row({ label }) { const [x] = useState(label); return <li>{x}</li>; }
function L() {
  const [items, setItems] = useState(['a', 'b']);
  return <ul><button onClick={() => setItems(['b'])}>drop</button>{items.map((t, i) => <Row key={KEY} label={t} />)}</ul>;
}
sim.render(<L />);
sim.click('drop');
console.log(sim.text());`.replace('KEY', 'i'));
    expect(r.output).toEqual(['dropa']);
  });

  it('a changed key remounts a lone child, like React', async () => {
    const r = await run(`import { useState } from 'react';
function Editor({ name }) { const [draft] = useState(name); return <p>Editing: {draft}</p>; }
function App() {
  const [doc, setDoc] = useState({ id: 1, name: 'A' });
  return <div><button onClick={() => setDoc({ id: 2, name: 'B' })}>next</button><Editor key={doc.id} name={doc.name} /></div>;
}
sim.render(<App />);
sim.click('next');
console.log(sim.text());`);
    expect(r.output).toEqual(['nextEditing: B']);
  });

  it('refuses useLayoutEffect instead of diverging from React', async () => {
    await expect(run(`import { useLayoutEffect } from 'react';
function C() { useLayoutEffect(() => {}, []); return <p>x</p>; }
sim.render(<C />);`)).rejects.toThrow(/useLayoutEffect is not simulated/);
  });

  it('refuses setState during render instead of showing stale state', async () => {
    await expect(run(`import { useState } from 'react';
function C({ v }) { const [prev, setPrev] = useState(v); if (prev !== v) setPrev(v); return <p>{prev}</p>; }
sim.render(<C v={1} />);
sim.render(<C v={2} />);`)).rejects.toThrow(/setState was called while C renders/);
  });

  it('still allows setState from effects and handlers', async () => {
    const r = await run(`import { useState, useEffect } from 'react';
function C() { const [n, setN] = useState(0); useEffect(() => { if (n === 0) setN(1); }, [n]); return <button onClick={() => setN(n + 1)}>n={n}</button>; }
sim.render(<C />);
sim.click('n=');
console.log(sim.text());`);
    expect(r.output).toEqual(['n=2']);
  });
});

describe('static vizzes', () => {
  it('annotate validates regions', () => {
    expect(parse(annotateViz({ title: 'x', code: 'a\nb\nc', regions: [{ lines: [1, 2], label: 'L' }] })).regions[0]).toEqual({ from: 1, to: 2, kind: 'note', label: 'L' });
    expect(() => annotateViz({ title: 'x', code: 'a', regions: [{ lines: [1, 3], label: 'L' }] })).toThrow(/out of range/);
  });
  it('diff marks removed and added lines', () => {
    expect(parse(diffViz({ title: 'd', before: 'a\nb\nc', after: 'a\nB\nc' })).rows).toEqual([[' ', 'a'], ['-', 'b'], ['+', 'B'], [' ', 'c']]);
    expect(() => diffViz({ title: 'd', before: 'x', after: 'x' })).toThrow(/identical/);
  });
  it('stripViz removes fences for search', () => {
    expect(stripViz('before\n~~~viz\n{"kind":"diff"}\n~~~\nafter')).toBe('before\n \nafter');
  });
});

describe('reading helpers', () => {
  it('spotFix derives bug lines from the fix and checks the symptom', async () => {
    const ex = await spotFix({ slug: 's', prompt: 'p', explanation: 'e', code: 'const a = 1;\nconsole.log(a + 1);', fixed: 'const a = 2;\nconsole.log(a + 1);', check: { driver: '', buggy: '2', fixed: '3' } });
    expect(ex.bugLines).toEqual([1]);
    expect(ex.explanation).toContain('~~~viz');
    await expect(spotFix({ slug: 's', prompt: 'p', explanation: 'e', code: 'x;\ny;', fixed: 'x;\nz;', bugLines: [1] })).rejects.toThrow(/do not match/);
    await expect(spotFix({ slug: 's', prompt: 'p', explanation: 'e', code: 'console.log(1);', fixed: 'console.log(2);', check: { driver: '', buggy: '9', fixed: '2' } })).rejects.toThrow(/buggy version printed/);
  });
  it('checkedQuiz refuses an answer the code does not print', async () => {
    await expect(checkedQuiz({ slug: 'q', prompt: 'p', explanation: 'e', options: ['1', '2'], answer: '1', run: { title: 'r', code: 'const x = 2;\nconsole.log(x);', probes: { 2: ['x'] } } })).rejects.toThrow(/printed "2"/);
  });
});
