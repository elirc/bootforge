import handlers from './10-express-api/handlers.mjs';
import middlewareAndRouting from './10-express-api/middleware-and-routing.mjs';
import warmupBridge from './10-express-api/warmup-bridge.mjs';
import systemsView from './10-express-api/systems-view.mjs';
import practiceLab from './10-express-api/practice-lab.mjs';
import asyncExpress from './10-express-api/async-express.mjs';
import { applyMeta, tags, reviews } from './10-express-api/_meta.mjs';

export default applyMeta(
  {
    id: 'express-api',
    order: 10,
    strict: true,
    title: 'Building APIs (Express Patterns)',
    description:
      'Handlers, middleware, and routing — the mechanics of Express as pure, testable functions: CRUD over injected stores, auth chains, a hand-built router, and a full /todos API.',
    modules: [{ ...handlers, lessons: [warmupBridge, ...handlers.lessons] }, { ...middlewareAndRouting, lessons: [...middlewareAndRouting.lessons, systemsView] }, asyncExpress, practiceLab],
  },
  { tags, reviews }
);
