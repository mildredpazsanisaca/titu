// Persistencia por diff de un tablero cargado.
import type { BoardData, ID, Repo, TableName, TableRows } from '../types';
import { diffSnapshots, isEmptyDiff, noUncertain, type Snapshot, type Uncertain } from './diff';

export const SAVE_DELAY_MS = 600;

export interface SyncSession {
  repo: Repo;
  data: BoardData; // estado local más reciente
  synced: Snapshot; // última instantánea confirmada por el servidor
  syncedName: string | null; // null = desconocido (envío en curso o fallido)
  uncertain: Uncertain;
  chain: Promise<void>; // serializa los guardados
  timer: ReturnType<typeof setTimeout> | null;
  failed: boolean;
  onState: (state: 'saved' | 'saving' | 'error', error: string | null) => void;
}

export function toSnapshot(data: Snapshot): Snapshot {
  const { lists, cards, connectors, strokes } = data;
  return { lists, cards, connectors, strokes };
}

export function createSession(repo: Repo, data: BoardData, onState: SyncSession['onState']): SyncSession {
  return {
    repo,
    data,
    synced: toSnapshot(data),
    syncedName: data.board.name,
    uncertain: noUncertain(),
    chain: Promise.resolve(),
    timer: null,
    failed: false,
    onState,
  };
}

function namePending(session: SyncSession): boolean {
  const name = session.data.board.name;
  // Un nombre vacío (a medio escribir) no se envía.
  return name.trim() !== '' && name !== session.syncedName;
}

export function hasPending(session: SyncSession): boolean {
  return namePending(session) || !isEmptyDiff(diffSnapshots(session.synced, session.data, session.uncertain));
}

function cancelTimer(session: SyncSession): void {
  if (session.timer !== null) clearTimeout(session.timer);
  session.timer = null;
}

export function scheduleSave(session: SyncSession): void {
  cancelTimer(session);
  if (!session.failed) session.onState('saving', null);
  session.timer = setTimeout(() => void saveNow(session), SAVE_DELAY_MS);
}

// Guarda ya. Nunca rechaza: el fallo queda en `failed` y los cambios siguen pendientes.
export function saveNow(session: SyncSession): Promise<void> {
  cancelTimer(session);
  session.chain = session.chain.then(() => persist(session));
  return session.chain;
}

function withRows<T extends { id: ID }>(rows: T[], upserted: T[], removed: Set<ID>): T[] {
  const byId = new Map(rows.filter(r => !removed.has(r.id)).map(r => [r.id, r]));
  for (const row of upserted) byId.set(row.id, row);
  return [...byId.values()];
}

async function upsertRows<T extends TableName>(session: SyncSession, table: T, rows: TableRows[T][]): Promise<void> {
  if (rows.length === 0) return;
  const pending = session.uncertain[table];
  for (const row of rows) pending.add(row.id);
  await session.repo.upsert(table, rows);
  session.synced = { ...session.synced, [table]: withRows<TableRows[T]>(session.synced[table], rows, new Set()) };
  for (const row of rows) pending.delete(row.id);
}

async function removeRows<T extends TableName>(session: SyncSession, table: T, ids: ID[]): Promise<void> {
  if (ids.length === 0) return;
  const pending = session.uncertain[table];
  for (const id of ids) pending.add(id);
  await session.repo.remove(table, ids);
  session.synced = { ...session.synced, [table]: withRows<TableRows[T]>(session.synced[table], [], new Set(ids)) };
  for (const id of ids) pending.delete(id);
}

async function persist(session: SyncSession): Promise<void> {
  if (!hasPending(session)) {
    session.failed = false;
    session.onState('saved', null);
    return;
  }
  session.onState('saving', null);
  // Lo que cambie mientras se guarda queda para la siguiente pasada.
  const data = session.data;
  const rename = namePending(session);
  const diff = diffSnapshots(session.synced, data, session.uncertain);
  try {
    if (rename) {
      session.syncedName = null;
      await session.repo.renameBoard(data.board.id, data.board.name);
      session.syncedName = data.board.name;
    }
    await upsertRows(session, 'lists', diff.lists.upsert);
    await upsertRows(session, 'cards', diff.cards.upsert);
    await upsertRows(session, 'connectors', diff.connectors.upsert);
    await upsertRows(session, 'strokes', diff.strokes.upsert);
    await removeRows(session, 'connectors', diff.connectors.remove);
    await removeRows(session, 'strokes', diff.strokes.remove);
    await removeRows(session, 'cards', diff.cards.remove);
    await removeRows(session, 'lists', diff.lists.remove);
    session.failed = false;
    session.onState(hasPending(session) ? 'saving' : 'saved', null);
  } catch (error) {
    session.failed = true;
    session.onState('error', errorMessage(error, 'No se pudieron guardar los cambios.'));
  }
}

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
