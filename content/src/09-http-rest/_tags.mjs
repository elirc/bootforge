// Course-local metadata table helper: attaches concept skills and review alternates
// to exercises by path, so lesson files stay focused on teaching content.
// Throws on unknown paths or more than two concept skills, so typos fail the build.

/**
 * @param {object} course   the course object (mutated in place and returned)
 * @param {object} tags     { 'moduleId/lessonId': { skillId: [slug, ...] } }
 * @param {object} reviews  { 'moduleId/lessonId/alternateSlug': 'moduleId/lessonId/challengeSlug' }
 */
export function applyMeta(course, tags, reviews) {
  const index = new Map();
  for (const m of course.modules)
    for (const l of m.lessons)
      for (const ex of l.exercises) index.set(`${m.id}/${l.id}/${ex.id}`, ex);
  const get = (path) => {
    const ex = index.get(path);
    if (!ex) throw new Error(`${course.id}: no exercise at ${path}`);
    return ex;
  };
  for (const [lessonPath, bySkill] of Object.entries(tags))
    for (const [skill, slugs] of Object.entries(bySkill))
      for (const slug of slugs) {
        const ex = get(`${lessonPath}/${slug}`);
        const skills = ex.skills ?? [];
        if (skills.includes(skill)) throw new Error(`${course.id}: ${lessonPath}/${slug} tagged ${skill} twice`);
        ex.skills = [...skills, skill];
        if (ex.skills.length > 2) throw new Error(`${course.id}: ${lessonPath}/${slug} has more than two concept skills`);
      }
  for (const [altPath, targetPath] of Object.entries(reviews)) {
    const alt = get(altPath);
    const target = get(targetPath);
    if (alt === target) throw new Error(`${course.id}: ${altPath} cannot review itself`);
    if (alt.reviewOf) throw new Error(`${course.id}: ${altPath} already has a reviewOf`);
    if (target.difficulty !== 3) throw new Error(`${course.id}: review target ${targetPath} is not a difficulty-3 challenge`);
    alt.reviewOf = `${course.id}/${targetPath}`;
  }
  return course;
}
