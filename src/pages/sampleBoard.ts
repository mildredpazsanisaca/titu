import { stackInList, today } from '../lib/layout';
import type { Board, Card, Connector, List, Repo } from '../types';

function addDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function makeCard(boardId: string, partial: Partial<Card> & Pick<Card, 'title'>): Card {
  return {
    id: crypto.randomUUID(),
    board_id: boardId,
    list_id: null,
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
    x: 0,
    y: 0,
    ...partial,
  };
}

async function fillBoard(repo: Repo, boardId: string): Promise<void> {
  const { lists } = await repo.loadBoard(boardId);
  const ordered = [...lists].sort((a, b) => a.position - b.position);
  const done = ordered.find(list => list.is_done);
  const open = ordered.filter(list => !list.is_done);
  const todo = open[0];
  const doing = open[1] ?? todo;
  const now = today();

  const design = makeCard(boardId, {
    title: 'Diseñar la portada',
    description: 'Abre la tarjeta para editar fechas, etiquetas y la lista de tareas.',
    list_id: todo?.id ?? null,
    color: 'purple',
    priority: 'high',
    start_date: now,
    due_date: addDays(now, 5),
    tags: [{ name: 'Diseño', color: 'pink' }],
    assignees: ['Ana'],
    checklist: [
      { id: crypto.randomUUID(), text: 'Bocetos', done: true },
      { id: crypto.randomUUID(), text: 'Versión final', done: false },
    ],
    position: 0,
  });
  const idea = makeCard(boardId, {
    title: 'Lluvia de ideas 💡',
    list_id: todo?.id ?? null,
    shape: 'sticky',
    color: 'yellow',
    tags: [{ name: 'Ideas', color: 'orange' }],
    position: 1,
  });
  const build = makeCard(boardId, {
    title: 'Construir el prototipo',
    list_id: doing?.id ?? null,
    shape: 'square',
    color: 'blue',
    priority: 'medium',
    due_date: addDays(now, 10),
    tags: [{ name: 'Desarrollo', color: 'blue' }],
    position: 2,
  });
  const kickoff = makeCard(boardId, {
    title: '¡Arrancar!',
    list_id: done?.id ?? null,
    shape: 'circle',
    color: 'green',
    tags: [{ name: 'Equipo', color: 'green' }],
  });
  const loose = makeCard(boardId, {
    title: 'Nota suelta: arrástrame a una columna',
    shape: 'sticky',
    color: 'pink',
    x: Math.min(0, ...ordered.map(list => list.x)) - 280,
    y: Math.min(0, ...ordered.map(list => list.y)) + 80,
  });

  const cards = [design, idea, build, kickoff, loose];
  const placed: Card[] = cards.filter(card => card.list_id === null);
  // stackInList recoloca las tarjetas dentro de cada marco y renumera position.
  const resized: List[] = ordered.map(list => {
    const stack = stackInList(list, cards.filter(card => card.list_id === list.id));
    placed.push(...stack.cards);
    return { ...list, height: stack.height };
  });

  const connector: Connector = {
    id: crypto.randomUUID(),
    board_id: boardId,
    source_id: design.id,
    target_id: build.id,
    source_handle: 'right',
    target_handle: 'left',
    kind: 'blocks',
    label: 'antes de',
  };

  // El orden respeta las claves foráneas: listas, tarjetas y por último conectores.
  await repo.upsert('lists', resized);
  await repo.upsert('cards', placed);
  await repo.upsert('connectors', [connector]);
}

export async function createSampleBoard(repo: Repo): Promise<Board> {
  const board = await repo.createBoard('Tablero de ejemplo');
  try {
    await fillBoard(repo, board.id);
  } catch (error) {
    // No dejar un tablero a medias; se informa el error original.
    await repo.deleteBoard(board.id).catch((cleanup: unknown) => console.error(cleanup));
    throw error;
  }
  return board;
}
