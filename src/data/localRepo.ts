// Repositorio del modo demo: todo se guarda en localStorage.
import type { Board, BoardData, ID, Repo, TableName, TableRows } from '../types';
import { boardName, byPosition, defaultLists } from './common';
import { imagePath, validateImage } from './images';

const PREFIX = 'tablero-demo';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    throw new Error('No se puede acceder al almacenamiento local del navegador.');
  }
}

function readJson<T>(key: string): T | null {
  const raw = read(key);
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error('Los datos guardados en el navegador están dañados.');
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    const full =
      error instanceof DOMException &&
      (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    throw new Error(
      full
        ? 'El almacenamiento local está lleno. Elimina imágenes o tableros para liberar espacio.'
        : 'No se pudo guardar en el almacenamiento local del navegador.',
    );
  }
}

function erase(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    throw new Error('No se puede acceder al almacenamiento local del navegador.');
  }
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error('No se pudo leer la imagen.'));
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else fail();
    };
    reader.onerror = fail;
    reader.readAsDataURL(file);
  });
}

function upsertRows<T extends { id: ID }>(current: T[], incoming: T[]): T[] {
  const byId = new Map(current.map(row => [row.id, row]));
  for (const row of incoming) byId.set(row.id, row);
  return [...byId.values()];
}

export function createLocalRepo(userId: string): Repo {
  const indexKey = `${PREFIX}:${userId}:boards`;
  const boardKey = (id: ID) => `${PREFIX}:${userId}:board:${id}`;
  const imageKey = (path: string) => `${PREFIX}:image:${path}`;

  // El índice guarda primero los tableros más recientes.
  const readIndex = (): Board[] => readJson<Board[]>(indexKey) ?? [];
  const writeIndex = (boards: Board[]) => write(indexKey, JSON.stringify(boards));
  const readBoard = (id: ID): BoardData => {
    const data = readJson<BoardData>(boardKey(id));
    if (!data) throw new Error('No se encontró el tablero.');
    return data;
  };
  const writeBoard = (data: BoardData) => write(boardKey(data.board.id), JSON.stringify(data));

  return {
    async listBoards() {
      return readIndex();
    },

    async createBoard(name) {
      const board: Board = { id: crypto.randomUUID(), name: boardName(name), created_at: new Date().toISOString() };
      const boards = readIndex();
      writeBoard({ board, lists: defaultLists(board.id), cards: [], connectors: [], strokes: [] });
      try {
        writeIndex([board, ...boards]);
      } catch (error) {
        erase(boardKey(board.id));
        throw error;
      }
      return board;
    },

    async deleteBoard(boardId) {
      const boards = readIndex();
      const prefix = imageKey(`${userId}/${boardId}/`);
      const imageKeys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith(prefix)) imageKeys.push(key);
      }
      imageKeys.forEach(erase);
      erase(boardKey(boardId));
      writeIndex(boards.filter(board => board.id !== boardId));
    },

    async renameBoard(boardId, name) {
      const data = readBoard(boardId);
      const board = { ...data.board, name: boardName(name) };
      writeBoard({ ...data, board });
      writeIndex(readIndex().map(item => (item.id === boardId ? board : item)));
    },

    async loadBoard(boardId) {
      const data = readBoard(boardId);
      return { ...data, lists: byPosition(data.lists), cards: byPosition(data.cards) };
    },

    async upsert<T extends TableName>(table: T, rows: TableRows[T][]) {
      const groups = new Map<ID, TableRows[T][]>();
      for (const row of rows) {
        const group = groups.get(row.board_id);
        if (group) group.push(row);
        else groups.set(row.board_id, [row]);
      }
      for (const [boardId, group] of groups) {
        const data = readBoard(boardId);
        const current = data[table] as TableRows[T][];
        writeBoard({ ...data, [table]: upsertRows<TableRows[T]>(current, group) });
      }
    },

    async remove(table, ids) {
      if (ids.length === 0) return;
      const gone = new Set(ids);
      const keep = <R extends { id: ID }>(rows: R[]) => rows.filter(row => !gone.has(row.id));
      for (const { id: boardId } of readIndex()) {
        const data = readBoard(boardId);
        if (!data[table].some(row => gone.has(row.id))) continue;
        // Imita las reglas de la base de datos (cascada y "set null").
        if (table === 'lists') {
          data.lists = keep(data.lists);
          data.cards = data.cards.map(card =>
            card.list_id !== null && gone.has(card.list_id) ? { ...card, list_id: null } : card,
          );
        } else if (table === 'cards') {
          data.cards = keep(data.cards);
          data.connectors = data.connectors.filter(c => !gone.has(c.source_id) && !gone.has(c.target_id));
          data.strokes = data.strokes.filter(s => s.card_id === null || !gone.has(s.card_id));
        } else if (table === 'connectors') {
          data.connectors = keep(data.connectors);
        } else {
          data.strokes = keep(data.strokes);
        }
        writeBoard(data);
      }
    },

    async uploadImage(boardId, cardId, file) {
      const ext = validateImage(file);
      const dataUrl = await readAsDataUrl(file);
      readBoard(boardId); // el tablero pudo borrarse mientras se leía el archivo
      const path = imagePath(userId, boardId, cardId, ext);
      write(imageKey(path), dataUrl);
      return { path, name: file.name, size: file.size, type: file.type };
    },

    async getImageUrl(path) {
      const url = read(imageKey(path));
      if (url === null) throw new Error('No se encontró la imagen.');
      return url;
    },
  };
}
