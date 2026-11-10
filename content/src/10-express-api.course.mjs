import handlers from './10-express-api/handlers.mjs';
import middlewareAndRouting from './10-express-api/middleware-and-routing.mjs';
import warmupBridge from './10-express-api/warmup-bridge.mjs';
import systemsView from './10-express-api/systems-view.mjs';
import practiceLab from './10-express-api/practice-lab.mjs';
import { applyMeta, tags, reviews } from './10-express-api/_meta.mjs';
import { withHttpLabs } from './10-express-api/http-labs.mjs';

export default applyMeta(
  {
    id: 'express-api',
    order: 10,
    title: 'Building APIs (Express Patterns)',
    description:
      'Handlers, middleware, and routing: the mechanics of Express as pure, testable functions (CRUD over injected stores, auth chains, a hand-built router, a full /todos API), plus two real-HTTP exercises per lesson that run your Express app on loopback against SQLite.',
    modules: [withHttpLabs({ ...handlers, lessons: [warmupBridge, ...handlers.lessons] }), withHttpLabs({ ...middlewareAndRouting, lessons: [...middlewareAndRouting.lessons, systemsView] }), practiceLab],
  },
  { tags, reviews }
);
