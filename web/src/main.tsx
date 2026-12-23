import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import { Toaster } from '@/components/ui/sonner';
import { AssistantPage } from '@/features/assistant/assistant-page';
import { Join } from '@/features/entry/join';
import { Projects } from '@/features/entry/projects';
import { SignIn } from '@/features/entry/sign-in';
import { IssuePage } from '@/features/issues/issue-page';
import { IssuesPage } from '@/features/issues/issues-page';
import { Shell } from '@/features/shell/shell';
import { Failed } from '@/lib/api';
import '@/styles/app.css';

const client = new QueryClient({
  defaultOptions: {
    // The server says when an issue changes, so nothing is asked for again just because time passed.
    queries: { staleTime: 60_000, retry: (times, error) => times < 2 && !(error instanceof Failed && error.status >= 400) },
  },
});
const router = createBrowserRouter([
  { path: '/', element: <Projects /> },
  { path: '/sign-in', element: <SignIn /> },
  { path: '/join/:token', element: <Join /> },
  { path: '/p/:project', element: <Shell />, children: [{ index: true, element: <IssuesPage /> }, { path: 'issues/:number', element: <IssuePage /> }, { path: 'assistant', element: <AssistantPage /> }] },
  { path: '*', element: <Navigate to="/" replace /> },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode><QueryClientProvider client={client}><RouterProvider router={router} /><Toaster /></QueryClientProvider></StrictMode>,
);
