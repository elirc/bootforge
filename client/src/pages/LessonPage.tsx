import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type LessonPayload, type PublicExercise } from '../api';
import { Markdown } from '../md';
import { ExercisePanel } from '../components/ExercisePanel';

export function LessonPage() {
  const { courseId, moduleId, lessonId } = useParams();
  const [data, setData] = useState<LessonPayload | null>(null);
  const [error, setError] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (!courseId || !moduleId || !lessonId) return;
    setData(null);
    setActiveIdx(0);
    api
      .lesson(courseId, moduleId, lessonId)
      .then((d) => {
        setData(d);
        const firstUnsolved = d.lesson.exercises.findIndex((e) => e.status !== 'solved');
        setActiveIdx(firstUnsolved === -1 ? 0 : firstUnsolved);
      })
      .catch((e) => setError(String(e)));
  }, [courseId, moduleId, lessonId]);

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading…</p>;

  const { lesson } = data;
  const active: PublicExercise | undefined = lesson.exercises[activeIdx];

  const markSolved = (id: string) => {
    setData((prev) =>
      prev
        ? {
            ...prev,
            lesson: {
              ...prev.lesson,
              exercises: prev.lesson.exercises.map((e) =>
                e.id === id ? { ...e, status: 'solved' } : e
              ),
            },
          }
        : prev
    );
  };

  return (
    <div className="lesson-layout">
      <div className="lesson-left">
        <p className="breadcrumb">
          <Link to="/">Courses</Link> / <Link to={`/course/${courseId}`}>{data.courseTitle}</Link> /{' '}
          {data.moduleTitle}
        </p>
        <h1>{lesson.title}</h1>
        <Markdown source={lesson.explanation} className="lesson-md" />
      </div>
      <div className="lesson-right">
        <div className="exercise-tabs">
          {lesson.exercises.map((e, i) => (
            <button
              key={e.id}
              className={`ex-tab ${i === activeIdx ? 'active' : ''} ${e.status === 'solved' ? 'solved' : ''}`}
              onClick={() => setActiveIdx(i)}
              title={e.title}
            >
              {e.status === 'solved' ? '✓' : i + 1}
            </button>
          ))}
        </div>
        {active && (
          <ExercisePanel
            key={active.id}
            exercise={active}
            onSolved={() => {
              markSolved(active.id);
            }}
            onNext={
              activeIdx < lesson.exercises.length - 1
                ? () => setActiveIdx(activeIdx + 1)
                : undefined
            }
          />
        )}
      </div>
    </div>
  );
}
