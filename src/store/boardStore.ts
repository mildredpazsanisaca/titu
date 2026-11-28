import { create } from 'zustand';
import { FRAME, listAt } from '../lib/layout';
import type { BoardData, BoardStore, Card, ID, List, Repo } from '../types';
import { reconcile, type Snapshot } from './diff';
import { emptyHistory, record, stepBack, stepForward } from './history';
import {
  cardsIn,
  entersDone,
  freeSpot,
  moveOnCanvas,
  moveToList,
  orderByHeight,
  placeList,
  removeListRow,
  renumber,
  reorder,
  restack,
  updateCardRow,
} from './operations';
import {
  createSession,
  errorMessage,
  hasPending,
  saveNow,
  scheduleSave,
  toSnapshot,
  type SyncSession,
} from './sync';

const DUPLICATE_OFFSET = 32;

let current: SyncSession | null = null; // tablero abierto
const detached = new Set<SyncSession>(); // cerrados con cambios aún sin guardar
let history = emptyHistory();
let loadToken = 0;
let focusNonce = 0;

const newId = (): ID => crypto.randomUUID();

// Quita las claves con valor undefined para que no pisen valores por defecto.
function defined<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;
}

const closedState = {
  status: 'idle',
  saveState: 'saved',
  error: null,
  data: null,
  repo: null,
  view: 'canvas',
  tool: 'select',
  openCardId: null,
  searchOpen: false,
  focusRequest: null,
  canUndo: false,
  canRedo: false,
} satisfies Partial<BoardStore>;

async function saveDetached(session: SyncSession): Promise<void> {
  await saveNow(session);
  if (!hasPending(session)) detached.delete(session);
}

// Separa el tablero abierto de la interfaz y guarda lo que le quede pendiente.
function release(): Promise<void> {
  const session = current;
  current = null;
  history = emptyHistory();
  if (!session) return Promise.resolve();
  detached.add(session);
  return saveDetached(session);
}

export const useBoardStore = create<BoardStore>()((set, get) => {
  function open(session: SyncSession): void {
    current = session;
    history = emptyHistory();
    set({ status: 'ready', data: session.data, repo: session.repo });
  }

  function newSession(repo: Repo, data: BoardData): SyncSession {
    const session: SyncSession = createSession(repo, data, (saveState, error) => {
      if (current === session) set({ saveState, error });
    });
    return session;
  }

  // Publica unas filas nuevas y programa su guardado.
  function apply(session: SyncSession, snapshot: Snapshot, celebrate = false): void {
    session.data = { ...session.data, ...snapshot };
    const { openCardId, celebration } = get();
    set({
      data: session.data,
      canUndo: history.past.length > 0,
      canRedo: history.future.length > 0,
      openCardId: snapshot.cards.some(c => c.id === openCardId) ? openCardId : null,
      celebration: celebrate ? celebration + 1 : celebration,
    });
    scheduleSave(session);
  }

  // Un cambio del usuario: entra en el historial salvo que no modifique nada.
  function commit(
    change: (snapshot: Snapshot) => Snapshot,
    options: { mergeKey?: string; movedCard?: ID } = {},
  ): void {
    if (!current) return;
    const before = toSnapshot(current.data);
    const after = reconcile(before, change(before));
    if (after === before) return;
    history = record(history, before, options.mergeKey ?? null, Date.now());
    const celebrate = options.movedCard !== undefined && entersDone(before, after, options.movedCard);
    apply(current, after, celebrate);
  }

  function travel(step: typeof stepBack): void {
    if (!current) return;
    const result = step(history, toSnapshot(current.data));
    if (!result) return;
    history = result.history;
    apply(current, result.snapshot);
  }

  const boardId = (): ID => current?.data.board.id ?? '';

  return {
    ...closedState,
    penColor: '#1e1e1e',
    penWidth: 4,
    celebration: 0,

    async load(repo, id) {
      const token = ++loadToken;
      void release();
      set({ ...closedState, status: 'loading', repo });
      const sameBoard = () => [...detached].filter(s => s.data.board.id === id);
      await Promise.all(sameBoard().map(saveDetached));
      if (token !== loadToken) return;
      // Si no se pudo guardar, se recupera el estado local en vez de pisarlo con el del servidor.
      const unsaved = sameBoard()[0];
      if (unsaved) {
        detached.delete(unsaved);
        unsaved.repo = repo;
        open(unsaved);
        set({ saveState: 'error', error: 'Hay cambios sin guardar.' });
        return;
      }
      try {
        const data = await repo.loadBoard(id);
        if (token !== loadToken) return;
        open(newSession(repo, data));
      } catch (error) {
        if (token !== loadToken) return;
        set({ status: 'error', error: errorMessage(error, 'No se pudo cargar el tablero.') });
      }
    },

    close() {
      loadToken++;
      const saved = release();
      set(closedState);
      return saved;
    },

    async flush() {
      const saves = [...detached].map(saveDetached);
      if (current) saves.push(saveNow(current));
      await Promise.all(saves);
    },

    renameBoard(name) {
      if (!current || current.data.board.name === name) return;
      current.data = { ...current.data, board: { ...current.data.board, name } };
      set({ data: current.data });
      scheduleSave(current);
    },

    addList(partial = {}) {
      const id = newId();
      commit(snap => {
        const boxes = [
          ...snap.lists,
          ...snap.cards.map(c => ({ x: c.x, y: c.y, width: FRAME.width })),
        ];
        const list: List = {
          title: 'Nueva lista',
          color: 'white',
          is_done: false,
          position: snap.lists.length,
          x: boxes.length ? Math.max(...boxes.map(b => b.x + b.width)) + FRAME.gap : 0,
          y: boxes.length ? Math.min(...boxes.map(b => b.y)) : 0,
          width: FRAME.width,
          height: FRAME.height,
          ...defined(partial),
          id,
          board_id: boardId(),
        };
        return { ...snap, lists: placeList(snap.lists, list, list.position) };
      });
      return id;
    },

    updateList(id, patch) {
      const changes = defined(patch);
      commit(
        snap => {
          const list = snap.lists.find(l => l.id === id);
          if (!list) return snap;
          const next: List = { ...list, ...changes, id, board_id: list.board_id };
          const lists =
            changes.position === undefined
              ? snap.lists.map(l => (l.id === id ? next : l))
              : placeList(snap.lists, next, changes.position);
          return { ...snap, lists };
        },
        { mergeKey: `list:${id}:${Object.keys(changes).sort().join()}` },
      );
    },

    removeList(id) {
      commit(snap => removeListRow(snap, id));
    },

    moveListOnCanvas(id, x, y) {
      commit(snap => {
        const list = snap.lists.find(l => l.id === id);
        if (!list) return snap;
        const dx = x - list.x;
        const dy = y - list.y;
        return {
          ...snap,
          lists: snap.lists.map(l => (l.id === id ? { ...l, x, y } : l)),
          cards: snap.cards.map(c => (c.list_id === id ? { ...c, x: c.x + dx, y: c.y + dy } : c)),
        };
      });
    },

    addCard(partial = {}) {
      const id = newId();
      commit(snap => {
        const given = defined(partial);
        const shape = given.shape ?? 'rect';
        const placed = given.x !== undefined && given.y !== undefined;
        // Sin lista explícita, la decide el marco bajo el punto pedido.
        const wanted =
          given.list_id !== undefined
            ? given.list_id
            : given.x !== undefined && given.y !== undefined
              ? (listAt(snap.lists, { x: given.x, y: given.y, shape })?.id ?? null)
              : null;
        const list = snap.lists.find(l => l.id === wanted);
        const spot = placed ? { x: 0, y: 0 } : list ? { x: list.x, y: list.y } : freeSpot(snap, shape);
        const card: Card = {
          title: '',
          description: '',
          shape,
          color: 'white',
          priority: 'none',
          start_date: null,
          due_date: null,
          tags: [],
          assignees: [],
          checklist: [],
          comments: [],
          attachments: [],
          cover_path: null,
          ...spot,
          ...given,
          list_id: list?.id ?? null,
          position: snap.cards.filter(c => c.list_id === (list?.id ?? null)).length,
          id,
          board_id: boardId(),
        };
        const next = { ...snap, cards: [...snap.cards, card] };
        if (list && placed && given.position === undefined) return orderByHeight(next, id);
        const ordered = reorder(next, id, given.position);
        return list && !placed ? restack(ordered, list.id) : ordered;
      });
      return id;
    },

    updateCard(id, patch) {
      const changes = defined(patch);
      commit(snap => updateCardRow(snap, id, changes), {
        mergeKey: `card:${id}:${Object.keys(changes).sort().join()}`,
        movedCard: id,
      });
    },

    removeCard(id) {
      commit(snap => {
        const card = snap.cards.find(c => c.id === id);
        if (!card) return snap;
        const next: Snapshot = {
          lists: snap.lists,
          cards: snap.cards.filter(c => c.id !== id),
          connectors: snap.connectors.filter(c => c.source_id !== id && c.target_id !== id),
          strokes: snap.strokes.filter(s => s.card_id !== id),
        };
        return renumber(next, card.list_id);
      });
    },

    duplicateCard(id) {
      if (!current?.data.cards.some(c => c.id === id)) return null;
      const copyId = newId();
      commit(snap => {
        const card = snap.cards.find(c => c.id === id);
        if (!card) return snap;
        const clone = structuredClone(card);
        let copy: Card = {
          ...clone,
          id: copyId,
          title: card.title ? `${card.title} (copia)` : '',
          checklist: clone.checklist.map(item => ({ ...item, id: newId() })),
          comments: clone.comments.map(comment => ({ ...comment, id: newId() })),
          x: card.x + DUPLICATE_OFFSET,
          y: card.y + DUPLICATE_OFFSET,
        };
        if (copy.list_id === null && listAt(snap.lists, copy)) {
          copy = { ...copy, ...freeSpot(snap, copy.shape) };
        }
        const strokes = snap.strokes
          .filter(s => s.card_id === id)
          .map(s => ({ ...structuredClone(s), id: newId(), card_id: copyId }));
        const next = { ...snap, cards: [...snap.cards, copy], strokes: [...snap.strokes, ...strokes] };
        // La copia va justo detrás del original.
        const index = cardsIn(snap.cards, card.list_id).findIndex(c => c.id === id) + 1;
        return restack(reorder(next, copyId, index), copy.list_id);
      });
      return copyId;
    },

    moveCardToList(id, listId, index) {
      commit(snap => moveToList(snap, id, listId, index), { movedCard: id });
    },

    moveCardOnCanvas(id, x, y) {
      commit(snap => moveOnCanvas(snap, id, x, y), { movedCard: id });
    },

    addConnector(c) {
      commit(snap => {
        const exists = (cardId: ID) => snap.cards.some(card => card.id === cardId);
        const repeated = snap.connectors.some(o => o.source_id === c.source_id && o.target_id === c.target_id);
        if (c.source_id === c.target_id || repeated || !exists(c.source_id) || !exists(c.target_id)) return snap;
        const connector = { ...c, kind: 'relates' as const, label: '', id: newId(), board_id: boardId() };
        return { ...snap, connectors: [...snap.connectors, connector] };
      });
    },

    updateConnector(id, patch) {
      commit(snap => ({
        ...snap,
        connectors: snap.connectors.map(c => (c.id === id ? { ...c, ...defined(patch) } : c)),
      }));
    },

    removeConnector(id) {
      commit(snap => ({ ...snap, connectors: snap.connectors.filter(c => c.id !== id) }));
    },

    addStroke(s) {
      commit(snap => {
        if (s.points.length === 0) return snap;
        if (s.card_id !== null && !snap.cards.some(c => c.id === s.card_id)) return snap;
        return { ...snap, strokes: [...snap.strokes, { ...s, id: newId(), board_id: boardId() }] };
      });
    },

    removeStroke(id) {
      commit(snap => ({ ...snap, strokes: snap.strokes.filter(s => s.id !== id) }));
    },

    undo() {
      travel(stepBack);
    },

    redo() {
      travel(stepForward);
    },

    setView(view) {
      set({ view });
    },

    setTool(tool) {
      set({ tool });
    },

    setPen({ color, width }) {
      set({ penColor: color ?? get().penColor, penWidth: width ?? get().penWidth });
    },

    openCard(id) {
      set({ openCardId: id });
    },

    setSearchOpen(searchOpen) {
      set({ searchOpen });
    },

    focusCard(id) {
      set({ view: 'canvas', focusRequest: { cardId: id, nonce: ++focusNonce } });
    },
  };
});

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', event => {
    const sessions = current ? [current, ...detached] : [...detached];
    if (!sessions.some(hasPending)) return;
    event.preventDefault();
    event.returnValue = '';
    void useBoardStore.getState().flush();
  });
}
