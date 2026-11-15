import domainModel from './47-project-task-api/domain-model.mjs';
import persistence from './47-project-task-api/persistence.mjs';
import handlers from './47-project-task-api/handlers.mjs';
import authOwnership from './47-project-task-api/auth-ownership.mjs';
import listsTests from './47-project-task-api/lists-tests.mjs';
import practiceLab from './47-project-task-api/practice-lab.mjs';

export default {
  id: 'project-task-api',
  order: 47,
  strict: true,
  track: 'projects',
  title: 'Project: Task Tracker API',
  description:
    'Build a task tracker backend one layer at a time: a validated domain model, a real SQLite schema and repository, route handlers, authentication and ownership, filtering, sorting and cursor pagination, and tests for all of it. Each lesson builds on the code from the last. Persistence exercises run real in-memory SQLite (node:sqlite); route handlers run against a fake req/res recorder, a plain-JS simulation of Express with no server or network.',
  modules: [domainModel, persistence, handlers, authOwnership, listsTests, practiceLab],
};
