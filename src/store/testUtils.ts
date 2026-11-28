// Datos y repositorio falsos para las pruebas del store.
import { FRAME } from '../lib/layout';
import type { BoardData, Card, ID, List, Repo, TableName } from '../types';

export function makeList(id: ID, extra: Partial<List> = {}): List {
  return {
    id,
    board_id: 'b1',
    title: id,
    color: 'white',
    is_done: false,
    position: 0,
    x: 0,
    y: 0,
    width: FRAME.width,
    height: FRAME.height,
    ...extra,
  };
}

export function makeCard(id: ID, extra: Partial<Card> = {}): Card {
  return {
    id,
    board_id: 'b1',
    list_id: null,
    title: id,
    description: '',
    shape: 'rect',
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
    position: 0,
    x: 1000,
    y: 0,
    ...extra,
  };
}

// Dos columnas ("todo" y "done") con las tarjetas a y b apiladas en la primera.
export function makeBoard(boardId: ID = 'b1'): BoardData {
  return {
    board: { id: boardId, name: 'Tablero', created_at: '2026-01-01T00:00:00Z' },
    lists: [makeList('todo'), makeList('done', { is_done: true, position: 1, x: 340 })],
    cards: [
      makeCard('a', { list_id: 'todo', position: 0, x: 30, y: 56 }),
      makeCard('b', { list_id: 'todo', position: 1, x: 30, y: 220 }),
    ],
    connectors: [
      {
        id: 'k1',
        board_id: boardId,
        source_id: 'a',
        target_id: 'b',
        source_handle: 'bottom',
        target_handle: 'top',
        kind: 'relates',
        label: '',
      },
    ],
    strokes: [{ id: 's1', board_id: boardId, card_id: 'a', points: [[1, 1, 0.5]], color: '#000000', width: 4 }],
  };
}

export class FakeRepo implements Repo {
  calls: string[] = [];
  failOn: string | null = null; // p. ej. "upsert cards"
  gate: Promise<void> | null = null; // retiene las escrituras
  active = 0;
  maxActive = 0;
  data: BoardData;

  constructor(data: BoardData = makeBoard()) {
    this.data = data;
  }

  private async write(call: string, ids: ID[]): Promise<void> {
    this.active++;
    this.maxActive = Math.max(this.maxActive, this.active);
    try {
      await this.gate;
      if (this.failOn === call) throw new Error('sin red');
      this.calls.push(`${call} ${[...ids].sort().join(',')}`);
    } finally {
      this.active--;
    }
  }

  listBoards = async () => [this.data.board];
  createBoard = async () => this.data.board;
  deleteBoard = async () => {};
  renameBoard = (_id: ID, name: string) => this.write('rename', [name]);
  loadBoard = async () => structuredClone(this.data);
  upsert = (table: TableName, rows: { id: ID }[]) => this.write(`upsert ${table}`, rows.map(r => r.id));
  remove = (table: TableName, ids: ID[]) => this.write(`remove ${table}`, ids);
  uploadImage = async () => ({ path: 'p', name: 'n', size: 1, type: 'image/png' });
  getImageUrl = async (path: string) => path;
}
