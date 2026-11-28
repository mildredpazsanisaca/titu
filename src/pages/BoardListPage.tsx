import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Board, Repo } from '../types';
import { errorMessage } from './errorMessage';
import { createAssistantBoard, createManagerBoard } from './sampleBoard';
import './pages.css';

interface Props {
  repo: Repo;
  account?: ReactNode;
}

export function BoardListPage({ repo, account }: Props) {
  const [boards, setBoards] = useState<Board[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoadError(null);
    try {
      setBoards(await repo.listBoards());
    } catch (error) {
      setLoadError(errorMessage(error));
    }
  }, [repo]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const create = async (make: () => Promise<Board>) => {
    setBusy(true);
    setActionError(null);
    try {
      const board = await make();
      window.location.hash = `#/board/${board.id}`;
    } catch (error) {
      setActionError(`No se pudo crear el tablero. ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    void create(() => repo.createBoard(name.trim() || 'Tablero sin título'));
  };

  const remove = async (id: string) => {
    setDeletingId(id);
    setActionError(null);
    try {
      await repo.deleteBoard(id);
      setBoards(current => current?.filter(board => board.id !== id) ?? null);
      setConfirmId(null);
    } catch (error) {
      setActionError(`No se pudo eliminar el tablero. ${errorMessage(error)}`);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <main className="list-page">
      <header className="list-header">
        <h1>TiTu · Mis tableros</h1>
        {account}
      </header>

      <form className="list-create" onSubmit={submit}>
        <input
          className="input"
          value={name}
          onChange={event => setName(event.target.value)}
          placeholder="Nombre del nuevo tablero"
          aria-label="Nombre del nuevo tablero"
          maxLength={120}
        />
        <button type="submit" className="btn btn-primary" disabled={busy}>Crear tablero</button>
        <button type="button" className="btn" disabled={busy} onClick={() => void create(() => createAssistantBoard(repo))}>
          Plantilla: asistente polivalente
        </button>
        <button type="button" className="btn" disabled={busy} onClick={() => void create(() => createManagerBoard(repo))}>
          Plantilla: administrador de tienda
        </button>
      </form>

      {busy && <p role="status">Creando tablero…</p>}
      {actionError && <p className="page-error" role="alert">{actionError}</p>}

      {loadError ? (
        <div className="page-state" role="alert">
          <p>No se pudieron cargar tus tableros. {loadError}</p>
          <button type="button" className="btn" onClick={() => void refresh()}>Reintentar</button>
        </div>
      ) : boards === null ? (
        <div className="page-state" role="status">Cargando tableros…</div>
      ) : boards.length === 0 ? (
        <div className="page-state">
          <p className="page-state-emoji" aria-hidden="true">🗒️</p>
          <h2>Aún no tienes tableros</h2>
          <p>Crea el primero o empieza con la plantilla de tu puesto.</p>
        </div>
      ) : (
        <ul className="board-grid">
          {boards.map(board => (
            <li key={board.id} className="board-item">
              <a className="board-link" href={`#/board/${board.id}`}>
                <span className="board-name">{board.name}</span>
                <span className="board-date">Creado el {new Date(board.created_at).toLocaleDateString('es-ES')}</span>
              </a>
              {confirmId === board.id ? (
                <div className="board-confirm" role="group" aria-label={`Confirmar eliminación de ${board.name}`}>
                  <span>¿Eliminar para siempre?</span>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={deletingId !== null}
                    onClick={() => void remove(board.id)}
                  >
                    {deletingId === board.id ? 'Eliminando…' : 'Sí, eliminar'}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    autoFocus
                    disabled={deletingId === board.id}
                    onClick={() => setConfirmId(null)}
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-danger board-delete"
                  aria-label={`Eliminar tablero ${board.name}`}
                  onClick={() => setConfirmId(board.id)}
                >
                  Eliminar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
