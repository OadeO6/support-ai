import { useCallback } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { OutOfDate } from '@/components/states';
import { useProject } from '@/features/project';
import { IssueFrame } from './issue-frame';
import { useView } from './use-view';

/** One issue in full, at an address of its own. */
export function IssuePage() {
  const { id, connected } = useProject();
  const number = Number(useParams().number);
  const navigate = useNavigate();
  const { search } = useView();
  const back = `/p/${id}${search()}`;
  const after = search();
  const linkTo = useCallback((other: number) => `/p/${id}/issues/${other}${after}`, [id, after]);
  if (!Number.isSafeInteger(number) || number < 1) return <Navigate to={back} replace />;
  return <div className="flex h-full min-h-0 flex-col">{!connected && <OutOfDate />}<div className="min-h-0 flex-1"><IssueFrame key={number} number={number} beside={false} linkTo={linkTo} onClose={() => void navigate(back)} /></div></div>;
}
