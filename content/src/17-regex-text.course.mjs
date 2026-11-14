import reference from './17-regex-text/reference.mjs';

// Wave 15 trim (c13b): one four-lesson reference module. The earlier module files in 17-regex-text/ are the item
// source that reference.mjs picks from; they are no longer part of the course.
export default {
  id: 'regex-text',
  order: 17,
  track: 'electives',
  title: 'Regex Reference',
  description:
    'A short reference for the regular expressions CRUD code actually uses: anchored validators, extracting fields with named groups and matchAll, replacer functions, and a review of the three production failures (no anchors, a stateful g flag, catastrophic backtracking).',
  modules: [reference],
};
