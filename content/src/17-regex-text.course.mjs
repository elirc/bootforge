import basics from './17-regex-text/basics.mjs';
import groups from './17-regex-text/groups.mjs';
import stringMethods from './17-regex-text/string-methods.mjs';
import parsing from './17-regex-text/parsing.mjs';
import algorithms from './17-regex-text/algorithms.mjs';
import practiceLab from './17-regex-text/practice-lab.mjs';

export default {
  id: 'regex-text',
  strict: true,
  order: 17,
  title: 'Regex & Text Processing',
  description:
    'JavaScript regular expressions from first match to real text pipelines — validation, extraction, replacement, and the parsing patterns behind slugs, logs, CSV lines, and templates.',
  modules: [basics, groups, stringMethods, parsing, algorithms, practiceLab],
};
