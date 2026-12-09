import { Navigate, createBrowserRouter } from 'react-router-dom';
import { DashboardPage } from '../pages/DashboardPage';
import { InterviewPage } from '../pages/InterviewPage';
import { LessonPage } from '../pages/LessonPage';
import { ModulePage } from '../pages/ModulePage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { ProgressPage } from '../pages/ProgressPage';
import { QuizPage } from '../pages/QuizPage';
import { RoadmapPage } from '../pages/RoadmapPage';
import { SearchPage } from '../pages/SearchPage';
import { AppShell } from './AppShell';

/** Strip trailing slash; empty means site root (local Vite). GitHub Pages uses a project base path. */
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || undefined;

/** One persistent AppShell. The static host must serve index.html for unknown paths (SPA fallback). */
export const router = createBrowserRouter(
  [
    {
      element: <AppShell />,
      children: [
        { path: '/', element: <Navigate to="/dashboard" replace /> },
        { path: '/dashboard', element: <DashboardPage /> },
        { path: '/roadmap', element: <RoadmapPage /> },
        { path: '/modules/:moduleId', element: <ModulePage /> },
        { path: '/modules/:moduleId/quiz', element: <QuizPage /> },
        { path: '/lessons/:slug', element: <LessonPage /> },
        { path: '/interview', element: <InterviewPage /> },
        { path: '/progress', element: <ProgressPage /> },
        { path: '/search', element: <SearchPage /> },
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ],
  { basename },
);
