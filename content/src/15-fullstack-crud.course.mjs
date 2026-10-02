import apiPatterns from './15-fullstack-crud/api-patterns.mjs';
import dataLayer from './15-fullstack-crud/data-layer.mjs';
import integration from './15-fullstack-crud/integration.mjs';

export default {
  id: 'fullstack-crud',
  order: 15,
  title: 'Full-Stack CRUD Patterns',
  description:
    'The capstone: assemble the patterns every production CRUD app ships — pagination, filtering, auth, caching, repositories, SQL, transactions, migrations, validation, services, and optimistic UI — into working request-to-database flows.',
  modules: [apiPatterns, dataLayer, integration],
};
