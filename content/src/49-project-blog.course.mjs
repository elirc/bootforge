import posts from './49-project-blog/posts.mjs';
import markdown from './49-project-blog/markdown.mjs';
import tagsSearch from './49-project-blog/tags-search.mjs';
import comments from './49-project-blog/comments.mjs';
import rolesFeeds from './49-project-blog/roles-feeds.mjs';
import practiceLab from './49-project-blog/practice-lab.mjs';

export default {
  id: 'project-blog',
  order: 49,
  strict: true,
  track: 'projects',
  title: 'Project: Blog & CMS',
  description:
    'Build the core of a blog and CMS one layer at a time: posts with a draft, review and scheduled-publishing workflow, stable slugs with redirects, a small safe markdown renderer, tags and search, threaded comments with a moderation queue, author/editor/admin roles, and RSS and sitemap generation. Each lesson builds on the last. Database exercises run real in-memory SQLite (node:sqlite); rendering and feeds are plain JavaScript that produces HTML and XML strings, with no browser, server, or network.',
  modules: [posts, markdown, tagsSearch, comments, rolesFeeds, practiceLab],
};
