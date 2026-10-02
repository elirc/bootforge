import handlers from './10-express-api/handlers.mjs';
import middlewareAndRouting from './10-express-api/middleware-and-routing.mjs';

export default {
  id: 'express-api',
  order: 10,
  title: 'Building APIs (Express Patterns)',
  description:
    'Handlers, middleware, and routing — the mechanics of Express as pure, testable functions: CRUD over injected stores, auth chains, a hand-built router, and a full /todos API.',
  modules: [handlers, middlewareAndRouting],
};
