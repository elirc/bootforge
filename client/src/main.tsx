import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import { createBrowserRouter, RouterProvider, Link, Navigate, isRouteErrorResponse, useLocation, useRouteError } from 'react-router-dom';
import { Layout } from './App';
import { Dashboard } from './pages/Dashboard';
import { CoursePage } from './pages/CoursePage';
import { LearningPage } from './pages/LearningPage';
import { StatsPage } from './pages/StatsPage';
import { NotesPage } from './pages/NotesPage';
import { TodayPage } from './pages/TodayPage';
import { KeyIdeasPage, MasteryMapPage, WeekPage } from './pages/ProgressPage';
import { ThemeProvider } from './theme';
import { useTitle } from './title';
import './styles.css';

// These routes pull in CodeMirror; lazy-loading them keeps it out of the main chunk.
const LessonPage = lazy(() => import('./pages/LessonPage').then((m) => ({ default: m.LessonPage })));
const PracticePage = lazy(() => import('./pages/PracticePage').then((m) => ({ default: m.PracticePage })));
const CheckpointPage = lazy(() => import('./pages/CheckpointPage').then((m) => ({ default: m.CheckpointPage })));
const Playground = lazy(() => import('./pages/Playground').then((m) => ({ default: m.Playground })));
// Project workspace (wave 17): CodeMirror too.
const WorkspacesPage = lazy(() => import('./pages/WorkspacePage').then((m) => ({ default: m.WorkspacesPage })));
const WorkspacePage = lazy(() => import('./pages/WorkspacePage').then((m) => ({ default: m.WorkspacePage })));
// Rarely visited, so it stays out of the main chunk too.
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const loading =<p className="muted" role="status">Loading…</p>;

// A lazy route chunk that 404s because a rebuild replaced its hashed filename.
const CHUNK_LOAD_ERROR = /dynamically imported module|preload CSS|Importing a module script/i;

function RouteError() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const message = error instanceof Error ? error.message : String(error);
  const staleBuild = !notFound && CHUNK_LOAD_ERROR.test(message);
  useTitle(notFound ? 'Page not found' : staleBuild ? 'Update available' : 'Something went wrong');
  if (staleBuild) {
    return <div className="route-error">
      <h1>BootForge was updated</h1>
      <p className="muted">A newer version is available. Reload to pick it up — your submitted work is saved on the server.</p>
      <p><button className="btn primary" type="button" onClick={() => location.reload()}>Reload</button></p>
    </div>;
  }
  return <div className="route-error">
    <h1>{notFound ? 'Page not found' : 'Something went wrong'}</h1>
    <p className="muted">{notFound ? 'This page does not exist. It may have moved after a content update.' : 'This page hit an unexpected error. Your submitted work is saved on the server.'}</p>
    {!notFound && <p className="muted small">{message}</p>}
    <p><Link className="btn primary inline-button" to="/courses">Browse courses</Link></p>
  </div>;
}

/** Old addresses keep working (C2): /stats, /learning and /study moved into Progress and Practice. Query and hash are kept. */
function Moved({ to }: { to: string }) {
  const { search, hash } = useLocation();
  return <Navigate to={`${to}${search}${hash}`} replace />;
}

function NotFound() {
  useTitle('Page not found');
  return <div className="route-error">
    <h1>Page not found</h1>
    <p className="muted">Check the address, or head back to the course list.</p>
    <p><Link className="btn primary inline-button" to="/courses">Browse courses</Link></p>
  </div>;
}

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    // Last resort if the shell itself throws; page errors are caught by the pathless route below.
    errorElement: <RouteError />,
    children: [
      {
        // Pathless wrapper: a page error (or a failed lazy chunk) renders inside the shell, so the header and nav survive.
        errorElement: <RouteError />,
        children: [
          { index: true, element: <TodayPage /> },
          { path: 'courses', element: <Dashboard /> },
          { path: 'course/:courseId', element: <CoursePage /> },
          { path: 'lesson/:courseId/:moduleId/:lessonId', element: <Suspense fallback={loading}><LessonPage /></Suspense> },
          { path: 'playground', element: <Suspense fallback={loading}><Playground /></Suspense> },
          { path: 'projects', element: <Suspense fallback={loading}><WorkspacesPage /></Suspense> },
          { path: 'projects/:id', element: <Suspense fallback={loading}><WorkspacePage /></Suspense> },
          { path: 'practice', element: <Suspense fallback={loading}><PracticePage /></Suspense> },
          { path: 'progress', element: <StatsPage /> },
          { path: 'progress/learning', element: <LearningPage /> },
          { path: 'progress/map', element: <MasteryMapPage /> },
          { path: 'progress/week', element: <WeekPage /> },
          { path: 'progress/key-ideas', element: <KeyIdeasPage /> },
          { path: 'checkpoint/:track', element: <Suspense fallback={loading}><CheckpointPage /></Suspense> },
          { path: 'stats', element: <Moved to="/progress" /> },
          { path: 'learning', element: <Moved to="/progress/learning" /> },
          { path: 'study', element: <Moved to="/practice" /> },
          { path: 'notes', element: <NotesPage /> },
          { path: 'settings', element: <Suspense fallback={loading}><SettingsPage /></Suspense> },
          { path: '*', element: <NotFound /> },
        ],
      },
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
