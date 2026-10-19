import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import { createBrowserRouter, RouterProvider, Link, isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { Layout } from './App';
import { Dashboard } from './pages/Dashboard';
import { CoursePage } from './pages/CoursePage';
import { LearningPage } from './pages/LearningPage';
import { StatsPage } from './pages/StatsPage';
import { StudyPage } from './pages/StudyPage';
import { ThemeProvider } from './theme';
import './styles.css';

// These routes pull in CodeMirror; lazy-loading them keeps it out of the main chunk.
const LessonPage = lazy(() => import('./pages/LessonPage').then((m) => ({ default: m.LessonPage })));
const PracticePage = lazy(() => import('./pages/PracticePage').then((m) => ({ default: m.PracticePage })));
const Playground = lazy(() => import('./pages/Playground').then((m) => ({ default: m.Playground })));
const loading = <p className="muted" role="status">Loading…</p>;

function RouteError() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return <div className="route-error">
    <h1>{notFound ? 'Page not found' : 'Something went wrong'}</h1>
    <p className="muted">{notFound ? 'This page does not exist. It may have moved after a content update.' : 'This page hit an unexpected error. Your submitted work is saved on the server.'}</p>
    {!notFound && <p className="muted small">{error instanceof Error ? error.message : String(error)}</p>}
    <p><Link className="btn primary inline-button" to="/">Browse courses</Link></p>
  </div>;
}

function NotFound() {
  return <div className="route-error">
    <h1>Page not found</h1>
    <p className="muted">Check the address, or head back to the course list.</p>
    <p><Link className="btn primary inline-button" to="/">Browse courses</Link></p>
  </div>;
}

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'course/:courseId', element: <CoursePage /> },
      { path: 'lesson/:courseId/:moduleId/:lessonId', element: <Suspense fallback={loading}><LessonPage /></Suspense> },
      { path: 'playground', element: <Suspense fallback={loading}><Playground /></Suspense> },
      { path: 'learning', element: <LearningPage /> },
      { path: 'practice', element: <Suspense fallback={loading}><PracticePage /></Suspense> },
      { path: 'stats', element: <StatsPage /> },
      { path: 'study', element: <StudyPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider>
      <RouterProvider router={router} />
    </ThemeProvider>
  </React.StrictMode>
);
