import handlers from './10-express-api/handlers.mjs';
import middlewareAndRouting from './10-express-api/middleware-and-routing.mjs';
import warmupBridge from './10-express-api/warmup-bridge.mjs';
import systemsView from './10-express-api/systems-view.mjs';
import practiceLab from './10-express-api/practice-lab.mjs';
import { applyMeta, tags, reviews } from './10-express-api/_meta.mjs';
import { withHttpLabs } from './10-express-api/http-labs.mjs';
import { structuredLogs, productionMiddleware } from './10-express-api/production.mjs';

export default applyMeta(
  {
    id: 'express-api',
    order: 10,
    title: 'Building APIs (Express Patterns)',
    description:
      'Handlers, middleware, routing and error handling in real Express: each lesson\'s core runs your app on loopback against SQLite. You write the HTTP tests yourself, then make the API production-ready: structured logs with request ids, body limits, CORS and security headers. Pure-function drills (fake req/res, a hand-built router) stay as extra practice.',
    modules: [withHttpLabs({ ...handlers, lessons: [warmupBridge, ...handlers.lessons] }), withHttpLabs({ ...middlewareAndRouting, lessons: [...middlewareAndRouting.lessons, structuredLogs, productionMiddleware, systemsView] }), practiceLab],
  },
  { tags, reviews }
);
