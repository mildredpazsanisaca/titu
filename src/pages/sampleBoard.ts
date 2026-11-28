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

  const check = (...items: [text: string, done: boolean][]) =>
    items.map(([text, done]) => ({ id: crypto.randomUUID(), text, done }));

  const receive = makeCard(boardId, {
    title: 'Recibir camión de CEDIS',
    description: 'Abre la tarjeta para ver los pasos, el turno responsable y las fechas.',
    list_id: todo?.id ?? null,
    color: 'blue',
    priority: 'high',
    start_date: now,
    due_date: now,
    tags: [{ name: 'Almacén', color: 'blue' }],
    assignees: ['Almacenista'],
    checklist: check(
      ['Cotejar tarimas contra la remisión', false],
      ['Revisar daños y temperatura', false],
      ['Reportar faltantes y sobrantes', false],
    ),
    position: 0,
  });
  const prices = makeCard(boardId, {
    title: 'Cambiar etiquetas de precio',
    list_id: todo?.id ?? null,
    color: 'yellow',
    priority: 'high',
    due_date: addDays(now, 1),
    tags: [{ name: 'Precios', color: 'yellow' }],
    assignees: ['Jefe de turno'],
    checklist: check(['Imprimir etiquetas', true], ['Colocar en anaquel', false], ['Verificar en caja', false]),
    position: 1,
  });
  const expiry = makeCard(boardId, {
    title: 'Revisar caducidades en lácteos 🥛',
    list_id: todo?.id ?? null,
    shape: 'sticky',
    color: 'orange',
    priority: 'medium',
    due_date: now,
    tags: [{ name: 'Merma', color: 'orange' }],
    assignees: ['Auxiliar de piso'],
    position: 2,
  });
  const restock = makeCard(boardId, {
    title: 'Reponer básicos en caja abierta',
    list_id: doing?.id ?? null,
    color: 'white',
    priority: 'high',
    tags: [{ name: 'Reposición', color: 'purple' }],
    assignees: ['Reponedor'],
    checklist: check(['Aceite y arroz', true], ['Leche y huevo', false], ['Rotar: primero en caducar, primero en salir', false]),
    position: 0,
  });
  const island = makeCard(boardId, {
    title: 'Armar isla de ofertas',
    list_id: doing?.id ?? null,
    shape: 'square',
    color: 'yellow',
    priority: 'medium',
    due_date: addDays(now, 2),
    tags: [{ name: 'Exhibición', color: 'orange' }],
    assignees: ['Auxiliar de piso'],
    position: 1,
  });
  const cash = makeCard(boardId, {
    title: 'Arqueo de caja de apertura',
    list_id: done?.id ?? null,
    color: 'green',
    tags: [{ name: 'Caja', color: 'green' }],
    assignees: ['Cajero'],
    checklist: check(['Contar fondo', true], ['Firmar corte', true]),
    position: 0,
  });
  const opening = makeCard(boardId, {
    title: 'Apertura de tienda lista',
    list_id: done?.id ?? null,
    shape: 'circle',
    color: 'green',
    tags: [{ name: 'Apertura', color: 'green' }],
    assignees: ['Encargado de tienda'],
    position: 1,
  });
  const cleaning = makeCard(boardId, {
    title: 'Limpiar pasillos y retirar cartón',
    shape: 'sticky',
    color: 'pink',
    tags: [{ name: 'Limpieza', color: 'pink' }],
    x: Math.min(0, ...ordered.map(list => list.x)) - 280,
    y: Math.min(0, ...ordered.map(list => list.y)) + 80,
  });

  const cards = [receive, prices, expiry, restock, island, cash, opening, cleaning];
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
    source_id: receive.id,
    target_id: restock.id,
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
  const board = await repo.createBoard('Operación diaria de tienda');
  try {
    await fillBoard(repo, board.id);
  } catch (error) {
    // No dejar un tablero a medias; se informa el error original.
    await repo.deleteBoard(board.id).catch((cleanup: unknown) => console.error(cleanup));
    throw error;
  }
  return board;
}
