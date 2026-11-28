import type { MouseEvent, ReactNode } from 'react';
import { useBoardStore } from '../store/boardStore';
import type { SaveState, ViewMode } from '../types';
import './pages.css';

const SAVE_LABEL: Record<SaveState, string> = {
  saved: '✓ Guardado',
  saving: '… Guardando',
  error: '⚠ Error al guardar',
};

const VIEWS: { id: ViewMode; label: string }[] = [
  { id: 'canvas', label: 'Lienzo' },
  { id: 'board', label: 'Tablero' },
];

function confirmLeave(event: MouseEvent) {
  if (useBoardStore.getState().saveState !== 'error') return;
  if (!window.confirm('Hay cambios sin guardar que podrían perderse. ¿Salir de todos modos?')) event.preventDefault();
}

export function BoardHeader({ account }: { account?: ReactNode }) {
  const name = useBoardStore(state => state.data?.board.name ?? '');
  const view = useBoardStore(state => state.view);
  const saveState = useBoardStore(state => state.saveState);
  const error = useBoardStore(state => state.error);
  const canUndo = useBoardStore(state => state.canUndo);
  const canRedo = useBoardStore(state => state.canRedo);
  const renameBoard = useBoardStore(state => state.renameBoard);
  const setView = useBoardStore(state => state.setView);
  const undo = useBoardStore(state => state.undo);
  const redo = useBoardStore(state => state.redo);
  const flush = useBoardStore(state => state.flush);
  const setSearchOpen = useBoardStore(state => state.setSearchOpen);

  return (
    <header className="board-header">
      <div className="board-header-title">
        <a className="btn btn-icon" href="#/" aria-label="Volver a mis tableros" onClick={confirmLeave}>←</a>
        <input
          key={name}
          className="input board-title-input"
          defaultValue={name}
          aria-label="Nombre del tablero"
          maxLength={120}
          onBlur={event => {
            const next = event.target.value.trim();
            if (next && next !== name) renameBoard(next);
            else event.target.value = name;
          }}
          onKeyDown={event => {
            if (event.key === 'Escape') event.currentTarget.value = name;
            if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
          }}
        />
      </div>

      <div className="view-switch" role="group" aria-label="Vista">
        {VIEWS.map(option => (
          <button
            key={option.id}
            type="button"
            className="btn"
            aria-pressed={view === option.id}
            onClick={() => setView(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="board-header-actions">
        <span className={`save-state save-state-${saveState}`} role="status" title={error ?? undefined}>
          {SAVE_LABEL[saveState]}
        </span>
        {saveState === 'error' && (
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => void flush().catch((reason: unknown) => console.error(reason))}
          >
            Reintentar guardado
          </button>
        )}
        <button
          type="button"
          className="btn btn-icon"
          aria-label="Deshacer"
          title="Deshacer (Ctrl+Z)"
          disabled={!canUndo}
          onClick={undo}
        >
          ↶
        </button>
        <button
          type="button"
          className="btn btn-icon"
          aria-label="Rehacer"
          title="Rehacer (Ctrl+Shift+Z)"
          disabled={!canRedo}
          onClick={redo}
        >
          ↷
        </button>
        <button
          type="button"
          className="btn"
          aria-label="Buscar tarjetas"
          title="Buscar (Ctrl+K)"
          onClick={() => setSearchOpen(true)}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m21 21-4.5-4.5" />
          </svg>
          <span className="search-label">Buscar</span>
        </button>
        {account}
      </div>
    </header>
  );
}
