import commitsSnapshots from './43-git-workflow/commits-snapshots.mjs';
import branchesRefs from './43-git-workflow/branches-refs.mjs';
import merging from './43-git-workflow/merging.mjs';
import rewritingHistory from './43-git-workflow/rewriting-history.mjs';
import collaboration from './43-git-workflow/collaboration.mjs';
import practiceLab from './43-git-workflow/practice-lab.mjs';

export default {
  id: 'git-workflow',
  order: 43,
  strict: true,
  track: 'tooling',
  title: 'Git & Collaboration',
  description:
    'Understand git from the inside: commits as content-addressed snapshots, the commit graph, branches and HEAD as movable refs, merge bases, fast-forward and three-way merges, conflict markers, rebase and interactive rebase, remotes and pull requests, commit message conventions, and bisect. Git is simulated: code exercises never run real git or touch the file system. Commits, refs, merges, and bisect sessions are modeled as plain JS data, and real git command syntax is practiced in the recall, Parsons, fill-in, and matching exercises.',
  modules: [commitsSnapshots, branchesRefs, merging, rewritingHistory, collaboration, practiceLab],
};
