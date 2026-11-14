import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import { createBrowserRouter, RouterProvider, Link, Navigate, isRouteErrorResponse, useLocation, useRouteError } from 'react-router-dom';
import { Layout } from './App';
import { TodayPage } from './pages/TodayPage';
import { CoursesPage, ArchivePage } from './pages/CoursesPage';
import { ProgressPage } from './pages/ProgressPage';
import { ProjectsPage, ProjectPage } from './pages/ProjectsPage';
import { CoursePage } from './pages/CoursePage';
import { ThemeProvider } from './theme';
import { useTitle } from './title';
import './styles.css';

// These routes pull in CodeMirror; lazy-loading them keeps it out of the main chunk.
const LessonPage = lazy(() => import('./pages/LessonPage').then((m) => ({ default: m.LessonPage })));
const PracticePage = lazy(() => import('./pages/PracticePage').then((m) => ({ default: m.PracticePage })));
const Playground = lazy(() => import('./pages/Playground').then((m) => ({ default: m.Playground })));
const MockPage = lazy(() => import('./pages/MockPage').then((m) => ({ default: m.MockPage }))); // m-mock
const KeySkillsPage = lazy(() => import('./pages/KeySkillsPage').then((m) => ({ default: m.KeySkillsPage }))); // k3
const loading = <p className="muted" role="status">Loading…</p>;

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
    <p><Link className="btn primary inline-button" to="/courses">Browse the path</Link></p>
  </div>;
}

/** /learning#bookmarks style links keep their hash; the hash decides the Progress tab. */
function LearningRedirect() {
  const { hash } = useLocation();
  const tab = hash === '#bookmarks' || hash === '#project-evidence' ? 'library' : 'skills';
  return <Navigate to={{ pathname: '/progress', search: '?tab=' + tab, hash }} replace />;
}

function NotFound() {
  useTitle('Page not found');
  return <div className="route-error">
    <h1>Page not found</h1>
    <p className="muted">Check the address, or head back to the course list.</p>
    <p><Link className="btn primary inline-button" to="/courses">Browse the path</Link></p>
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
          { path: 'courses', element: <CoursesPage /> },
          { path: 'archive', element: <ArchivePage /> },
          { path: 'progress', element: <ProgressPage /> },
          { path: 'projects', element: <ProjectsPage /> },
          { path: 'projects/:projectId', element: <ProjectPage /> },
          { path: 'course/:courseId', element: <CoursePage /> },
          { path: 'lesson/:courseId/:moduleId/:lessonId', element: <Suspense fallback={loading}><LessonPage /></Suspense> },
          { path: 'playground', element: <Suspense fallback={loading}><Playground /></Suspense> },
          { path: 'mock', element: <Suspense fallback={loading}><MockPage /></Suspense> },
          { path: 'skills', element: <Suspense fallback={loading}><KeySkillsPage /></Suspense> }, // k3
          // Old addresses keep working: each lands on the matching Progress tab.
          { path: 'learning', element: <LearningRedirect /> },
          { path: 'practice', element: <Suspense fallback={loading}><PracticePage /></Suspense> },
          { path: 'stats', element: <Navigate to="/progress" replace /> },
          { path: 'study', element: <Navigate to="/practice" replace /> },
          { path: 'notes', element: <Navigate to="/progress?tab=library" replace /> },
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
