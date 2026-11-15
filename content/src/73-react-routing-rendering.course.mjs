import routeMatching from './73-react-routing-rendering/route-matching.mjs';
import nestedRoutes from './73-react-routing-rendering/nested-routes.mjs';
import loadersActions from './73-react-routing-rendering/loaders-actions.mjs';
import guards from './73-react-routing-rendering/guards.mjs';
import serverRendering from './73-react-routing-rendering/server-rendering.mjs';
import boundaryDelivery from './73-react-routing-rendering/boundary-delivery.mjs';
import practiceLab from './73-react-routing-rendering/practice-lab.mjs';

export default {
  id: 'react-routing-rendering',
  order: 73,
  track: 'frontend',
  title: 'Routing, Data Loading & Rendering Modes',
  description:
    'The part of a modern frontend that sits between the URL and the screen: route matching and ranking, nested layouts and error boundaries, loaders and actions with race-safe navigation, auth-aware routing, server rendering and hydration, and the server/client boundary. Every mechanism is a simplified pure-function model that runs in Node (no browser, no framework), with callouts that map it to the real React Router, Next.js App Router and TanStack Query vocabulary.',
  modules: [routeMatching, nestedRoutes, loadersActions, guards, serverRendering, boundaryDelivery, practiceLab],
};
