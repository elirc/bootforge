// Course-level metadata pass: concept-skill tags and designated review alternates.
// Keeping the tags in one table (instead of scattered through ~170 exercise literals)
// makes the course's concept coverage auditable at a glance. Unknown lessons/slugs throw,
// so a renamed exercise can never silently lose its tags.
//
// skills:  { lessonId: { conceptId: [slug, ...] } }   — at most 2 concepts per exercise
// reviews: { lessonId: { alternateSlug: challengeSlug } } — both in the same lesson;
//          sets alternate.reviewOf to the challenge's full id.
export function applyMeta(course, { skills = {}, reviews = {} }) {
  const lessons = new Map();
  for (const m of course.modules) for (const l of m.lessons) lessons.set(l.id, { m, l });
  const find = (lessonId, slug) => {
    const hit = lessons.get(lessonId);
    if (!hit) throw new Error(`applyMeta: unknown lesson ${lessonId}`);
    const ex = hit.l.exercises.find((e) => e.id === slug);
    if (!ex) throw new Error(`applyMeta: unknown exercise ${lessonId}/${slug}`);
    return { ex, fullId: `${course.id}/${hit.m.id}/${lessonId}/${slug}` };
  };
  const out = { ...course, modules: course.modules.map((m) => ({ ...m, lessons: m.lessons.map((l) => ({ ...l, exercises: l.exercises.map((e) => ({ ...e })) })) })) };
  lessons.clear();
  for (const m of out.modules) for (const l of m.lessons) lessons.set(l.id, { m, l });
  for (const [lessonId, byConcept] of Object.entries(skills)) {
    for (const [concept, slugs] of Object.entries(byConcept)) {
      for (const slug of slugs) {
        const { ex } = find(lessonId, slug);
        const next = [...new Set([...(ex.skills ?? []), concept])];
        if (next.length > 2) throw new Error(`applyMeta: more than 2 concept skills on ${lessonId}/${slug}`);
        ex.skills = next;
      }
    }
  }
  for (const [lessonId, pairs] of Object.entries(reviews)) {
    for (const [alt, target] of Object.entries(pairs)) {
      const { ex } = find(lessonId, alt);
      const { fullId } = find(lessonId, target);
      if (ex.reviewOf && ex.reviewOf !== fullId) throw new Error(`applyMeta: ${lessonId}/${alt} already reviews ${ex.reviewOf}`);
      ex.reviewOf = fullId;
    }
  }
  return out;
}
