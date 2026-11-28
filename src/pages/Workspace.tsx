import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { createRepo } from '../data/repo';
import { BoardListPage } from './BoardListPage';
import { BoardPage } from './BoardPage';
import { closeBoard } from './boardSession';
import { ErrorBoundary } from './ErrorBoundary';
import { useHashRoute } from './useHashRoute';
import './pages.css';

interface Props {
  userId: string;
  getToken: () => Promise<string | null>;
  account?: ReactNode;
  notice?: ReactNode;
}

export function Workspace({ userId, getToken, account, notice }: Props) {
  const route = useHashRoute();

  // El repo es estable por usuario aunque cambie la identidad de getToken.
  const tokenRef = useRef(getToken);
  useEffect(() => {
    tokenRef.current = getToken;
  });
  const repo = useMemo(() => createRepo({ userId, getToken: () => tokenRef.current() }), [userId]);

  // Limpia el store al cambiar de usuario o cerrar sesión.
  useEffect(() => closeBoard, [userId]);

  return (
    <div className="app-shell">
      {notice && <div className="app-notice" role="note">{notice}</div>}
      <div className="app-main">
        <ErrorBoundary key={route.page === 'board' ? route.boardId : 'list'}>
          {route.page === 'board' ? (
            <BoardPage repo={repo} boardId={route.boardId} account={account} />
          ) : (
            <BoardListPage repo={repo} account={account} />
          )}
        </ErrorBoundary>
      </div>
    </div>
  );
}
