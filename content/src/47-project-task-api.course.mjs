import domainModel from './47-project-task-api/domain-model.mjs';
import persistence from './47-project-task-api/persistence.mjs';
import handlers from './47-project-task-api/handlers.mjs';
import authOwnership from './47-project-task-api/auth-ownership.mjs';
import listsTests from './47-project-task-api/lists-tests.mjs';
import { applyCoreShape, projectsOrdering } from './47-project-task-api/shape.mjs';

// Wave 15 (c18): the lesson pack for the real `bf` task-api project (/projects/task-api). The practice lab is cut
// (practice-lab.mjs stays on disk, unused); a lesson for step 11 (projects and ordered tasks) closes lists-tests; every
// lesson ends with the project step it prepares; core shape, retrievals and stronger tests come from shape.mjs.
listsTests.lessons.push(projectsOrdering);

const course = {
  id: 'project-task-api',
  order: 47,
  track: 'projects',
  title: 'Task API: lesson pack',
  description:
    'The lessons behind the real task-api project (/projects/task-api), one lesson per piece you build: a validated domain model and status rules, a SQLite schema with constraints and a repository, create, read, update and delete handlers with the house status codes, one error-mapping layer, token authentication and owner-scoped queries, filtered and cursor-paginated lists, API tests, and projects with ordered tasks. Each lesson ends with a link to its project step. Persistence exercises run real in-memory SQLite (node:sqlite); handlers run against a fake req/res recorder, a plain-JS simulation of Express with no server; the project itself runs on real Express.',
  modules: [domainModel, persistence, handlers, authOwnership, listsTests],
};

applyCoreShape(course);
export default course;
