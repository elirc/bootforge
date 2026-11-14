import { module_ } from './_lib.mjs';
import warmupBridge from './12-react-fundamentals/warmup-bridge.mjs';
import elementsAndJsx from './12-react-fundamentals/elements-and-jsx.mjs';
import componentsAndProps from './12-react-fundamentals/components-and-props.mjs';
import compositionAndChildren from './12-react-fundamentals/composition-and-children.mjs';
import conditionalRendering from './12-react-fundamentals/conditional-rendering.mjs';
import renderingLists from './12-react-fundamentals/rendering-lists.mjs';
import stateThinking from './12-react-fundamentals/state-thinking.mjs';
import eventsAndUpdates from './12-react-fundamentals/events-and-updates.mjs';
import controlledFormsLogic from './12-react-fundamentals/controlled-forms-logic.mjs';
import systemsView from './12-react-fundamentals/systems-view.mjs';
import practiceLab from './12-react-fundamentals/practice-lab.mjs';
import { applyMeta, tags, reviews } from './12-react-fundamentals/_meta.mjs';
import components from './12-react-fundamentals/components.mjs';
import explain from './12-react-fundamentals/explain.mjs';
import { applyR2 } from './12-react-fundamentals/r2.mjs';

/** Appends each lesson's real-component exercises (components.mjs), then its explain-back item (explain.mjs). */
function withComponents(spec, maps = [components, explain]) {
  const used = new Set();
  const modules = spec.modules.map((m) => ({
    ...m,
    lessons: m.lessons.map((l) => {
      const extra = maps.flatMap((map) => map[l.id] ?? []);
      if (!extra.length) return l;
      used.add(l.id);
      for (const ex of extra) if (l.exercises.some((e) => e.id === ex.id)) throw new Error(`components.mjs: duplicate slug ${l.id}/${ex.id}`);
      return { ...l, exercises: [...l.exercises, ...extra] };
    }),
  }));
  for (const map of maps) for (const id of Object.keys(map)) if (!used.has(id)) throw new Error(`unknown lesson ${id} in a per-lesson exercise map`);
  return { ...spec, modules };
}

export default applyR2(applyMeta(
  withComponents({
    id: 'react-fundamentals',
    order: 12,
    title: 'React Fundamentals',
    description:
      'Thinking in components: element trees as plain data, pure components and props, composition, lists and keys, minimal state, immutable updates, and controlled-form logic.',
    modules: [
      module_('components', 'Components', [
        warmupBridge,
        elementsAndJsx,
        componentsAndProps,
        compositionAndChildren,
        conditionalRendering,
      ]),
      module_('lists-and-state-concepts', 'Lists & State Concepts', [
        renderingLists,
        stateThinking,
        eventsAndUpdates,
        controlledFormsLogic,
        systemsView,
      ]),
      practiceLab,
    ],
  }),
  { tags, reviews }
));
