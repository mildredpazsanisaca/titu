import { useEffect, type ReactNode } from 'react';
import { CanvasView } from '../canvas/CanvasView';
import { KanbanView } from '../kanban/KanbanView';
import { CardModal } from '../modal/CardModal';
import { SearchPalette } from '../search/SearchPalette';
import { useBoardStore } from '../store/boardStore';
import type { Repo } from '../types';
import { BoardHeader } from './BoardHeader';
import { closeBoard, whenClosed } from './boardSession';
import { useConfetti } from './useConfetti';
import { useUndoShortcuts } from './useUndoShortcuts';
import './pages.css';

interface Props {
  repo: Repo;
  boardId: string;
  account?: ReactNode;
}

export function BoardPage({ repo, boardId, account }: Props) {
  const status = useBoardStore(state => state.status);
  const error = useBoardStore(state => state.error);
  const loadedId = useBoardStore(state => state.data?.board.id ?? null);
  const view = useBoardStore(state => state.view);
  const load = useBoardStore(state => state.load);

  useEffect(() => {
    let cancelled = false;
    void whenClosed().then(() => {
      if (!cancelled) return load(repo, boardId);
    });
    return () => {
      cancelled = true;
      closeBoard();
    };
  }, [repo, boardId, load]);

  // Avisa antes de abandonar la página con cambios sin guardar.
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      const { saveState, flush } = useBoardStore.getState();
      if (saveState === 'saved') return;
      void flush().catch((reason: unknown) => console.error(reason));
      event.preventDefault();
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, []);

  useConfetti();
  useUndoShortcuts();

  if (status === 'error') {
    return (
      <div className="page-state" role="alert">
        <h1>No se pudo abrir el tablero</h1>
        {error && <p>{error}</p>}
        <div className="page-state-actions">
          <button type="button" className="btn btn-primary" onClick={() => void load(repo, boardId)}>
            Reintentar
          </button>
          <a className="btn" href="#/">Volver a mis tableros</a>
        </div>
      </div>
    );
  }

  if (status !== 'ready' || loadedId !== boardId) {
    return (
      <div className="page-state" role="status">
        <p>Cargando tablero…</p>
        <a className="btn" href="#/">Volver a mis tableros</a>
      </div>
    );
  }

  return (
    <div className="board-page">
      <BoardHeader account={account} />
      <main className="board-content">{view === 'canvas' ? <CanvasView /> : <KanbanView />}</main>
      <CardModal />
      <SearchPalette />
    </div>
  );
}
