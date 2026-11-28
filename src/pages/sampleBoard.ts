// Plantillas de tienda hard discount: un tablero por puesto.
import { FRAME, stackInList, today } from '../lib/layout';
import type { Board, Card, CardColor, Connector, List, Priority, Repo } from '../types';

interface Task {
  title: string;
  steps: string[];
  tag: string;
  color: CardColor;
  priority?: Priority;
  due?: string;
  description?: string;
}

interface Column {
  title: string;
  color: CardColor;
  is_done?: boolean;
  tasks: Task[];
}

function addDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

// Próxima fecha (hoy incluido) que cae en ese día. 0 = domingo.
function nextWeekday(weekday: number): string {
  const now = today();
  const current = new Date(`${now}T00:00:00Z`).getUTCDay();
  return addDays(now, (weekday - current + 7) % 7);
}

// --- Asistente polivalente: una columna por día -----------------------------

const SECTION_STEPS = [
  'Limpiar anaqueles y piso',
  'Revisar caducidades y retirar producto dañado',
  'Frentear y rotar (primero en caducar, primero en salir)',
  'Reponer y verificar etiquetas de precio',
];

const DAILY_STEPS = [
  'Barrer y trapear pasillos',
  'Retirar cartón y basura',
  'Frentear zonas de alta rotación',
  'Apoyar en caja cuando haya fila',
];

const WEEK: { day: string; weekday: number; color: CardColor; section: string; extra: [string, string[]] }[] = [
  { day: 'Lunes', weekday: 1, color: 'blue', section: 'cereales y desayuno',
    extra: ['Limpiar fachada', ['Barrer banqueta', 'Lavar cristales y puertas', 'Revisar carteles exteriores']] },
  { day: 'Martes', weekday: 2, color: 'purple', section: 'vinos y licores',
    extra: ['Limpiar carritos y canastillas', ['Desinfectar asas', 'Revisar ruedas', 'Ordenar en la entrada']] },
  { day: 'Miércoles', weekday: 3, color: 'blue', section: 'lácteos y refrigerados',
    extra: ['Limpiar refrigeradores', ['Registrar temperatura', 'Limpiar puertas y rejillas', 'Reportar fallas']] },
  { day: 'Jueves', weekday: 4, color: 'yellow', section: 'abarrotes y enlatados',
    extra: ['Ordenar almacén', ['Compactar cartón', 'Despejar pasillos', 'Acomodar tarimas por categoría']] },
  { day: 'Viernes', weekday: 5, color: 'pink', section: 'limpieza del hogar y cuidado personal',
    extra: ['Limpiar fachada', ['Barrer banqueta', 'Lavar cristales y puertas', 'Colocar carteles de fin de semana']] },
  { day: 'Sábado', weekday: 6, color: 'orange', section: 'bebidas y botanas',
    extra: ['Resurtir isla de ofertas', ['Rellenar producto', 'Revisar precios visibles', 'Retirar cajas vacías']] },
  { day: 'Domingo', weekday: 0, color: 'green', section: 'congelados',
    extra: ['Limpiar cajas y baños', ['Desinfectar bandas y terminales', 'Limpiar baños', 'Surtir insumos de limpieza']] },
];

function assistantColumns(): Column[] {
  const days: Column[] = WEEK.map(({ day, weekday, color, section, extra: [title, steps] }) => {
    const due = nextWeekday(weekday);
    return {
      title: day,
      color,
      tasks: [
        { title: `Sección: ${section}`, steps: SECTION_STEPS, tag: 'Sección', color, priority: 'high', due },
        { title, steps, tag: 'Limpieza', color: 'white', priority: 'medium', due },
        { title: 'Rutina diaria', steps: DAILY_STEPS, tag: 'Rutina', color: 'white', due },
      ],
    };
  });
  return [...days, { title: 'Terminado', color: 'green', is_done: true, tasks: [] }];
}

// --- Administrador de tienda: una columna por frecuencia --------------------

function managerColumns(): Column[] {
  const daily = today();
  const weekly = addDays(daily, 7);
  const monthly = addDays(daily, 30);
  return [
    {
      title: 'Diario', color: 'yellow', tasks: [
        { title: 'Recibir camión de CEDIS', tag: 'Recibo', color: 'blue', priority: 'high', due: daily,
          description: 'Abre la tarjeta para ver los pasos y las fechas.',
          steps: ['Cotejar tarimas contra la remisión', 'Revisar daños y temperatura', 'Reportar faltantes y sobrantes'] },
        { title: 'Revisión de facturas', tag: 'Administración', color: 'white', priority: 'high', due: daily,
          steps: ['Cotejar factura contra lo recibido', 'Revisar precios y cantidades', 'Registrar diferencias'] },
        { title: 'Arqueos de caja', tag: 'Caja', color: 'yellow', priority: 'high', due: daily,
          steps: ['Contar fondo de apertura', 'Arqueo sorpresa por turno', 'Documentar sobrantes y faltantes'] },
        { title: 'Depósito y corte del día', tag: 'Caja', color: 'white', due: daily,
          steps: ['Cuadrar ventas con el sistema', 'Preparar depósito', 'Resguardar comprobantes'] },
        { title: 'Pedido de resurtido', tag: 'Abasto', color: 'white', due: daily,
          steps: ['Revisar agotados', 'Ajustar pedido sugerido', 'Enviar antes del horario límite'] },
      ],
    },
    {
      title: 'Semanal', color: 'blue', tasks: [
        { title: 'Inventarios cíclicos', tag: 'Inventario', color: 'blue', priority: 'high', due: weekly,
          steps: ['Elegir categorías de la semana', 'Contar y comparar con sistema', 'Justificar y ajustar diferencias'] },
        { title: 'Análisis de merma', tag: 'Merma', color: 'orange', priority: 'medium', due: weekly,
          steps: ['Revisar caducados y dañados', 'Identificar causas', 'Definir acciones'] },
        { title: 'Rol de turnos y tareas', tag: 'Personal', color: 'purple', priority: 'medium', due: weekly,
          steps: ['Asignar horarios', 'Repartir secciones por día', 'Comunicar al equipo'] },
      ],
    },
    {
      title: 'Mensual', color: 'purple', tasks: [
        { title: 'Inventario general', tag: 'Inventario', color: 'blue', priority: 'high', due: monthly,
          steps: ['Preparar almacén y piso', 'Contar por zonas', 'Conciliar resultados'] },
        { title: 'Resultados de la tienda', tag: 'Indicadores', color: 'yellow', due: monthly,
          steps: ['Ventas contra meta', 'Merma y gastos', 'Plan del siguiente mes'] },
        { title: 'Seguridad y mantenimiento', tag: 'Seguridad', color: 'white', due: monthly,
          steps: ['Revisar extintores', 'Probar alarmas', 'Reportar equipos con falla'] },
      ],
    },
    { title: 'Terminado', color: 'green', is_done: true, tasks: [] },
  ];
}

// --- Construcción -----------------------------------------------------------

async function fillBoard(repo: Repo, boardId: string, columns: Column[], assignee: string): Promise<void> {
  // createBoard ya creó tres listas; se reutilizan sus ids y se añaden las que falten.
  const existing = [...(await repo.loadBoard(boardId)).lists].sort((a, b) => a.position - b.position);

  const lists: List[] = [];
  const cards: Card[] = [];
  columns.forEach((column, position) => {
    const list: List = {
      id: existing[position]?.id ?? crypto.randomUUID(),
      board_id: boardId,
      title: column.title,
      color: column.color,
      is_done: column.is_done ?? false,
      position,
      x: position * (FRAME.width + FRAME.gap),
      y: 0,
      width: FRAME.width,
      height: FRAME.height,
    };
    const stack = stackInList(list, column.tasks.map((task, order): Card => ({
      id: crypto.randomUUID(),
      board_id: boardId,
      list_id: list.id,
      title: task.title,
      description: task.description ?? '',
      shape: 'rect',
      color: task.color,
      priority: task.priority ?? 'none',
      start_date: null,
      due_date: task.due ?? null,
      tags: [{ name: task.tag, color: task.color }],
      assignees: [assignee],
      checklist: task.steps.map(text => ({ id: crypto.randomUUID(), text, done: false })),
      comments: [],
      attachments: [],
      cover_path: null,
      position: order,
      x: 0,
      y: 0,
    })));
    lists.push({ ...list, height: stack.height });
    cards.push(...stack.cards);
  });

  // El orden respeta las claves foráneas: listas antes que tarjetas.
  await repo.upsert('lists', lists);
  await repo.upsert('cards', cards);

  const receive = cards.find(card => card.title === 'Recibir camión de CEDIS');
  const invoices = cards.find(card => card.title === 'Revisión de facturas');
  if (receive && invoices) {
    const connector: Connector = {
      id: crypto.randomUUID(),
      board_id: boardId,
      source_id: receive.id,
      target_id: invoices.id,
      source_handle: 'bottom',
      target_handle: 'top',
      kind: 'blocks',
      label: 'antes de',
    };
    await repo.upsert('connectors', [connector]);
  }
}

async function createTemplate(repo: Repo, name: string, columns: Column[], assignee: string): Promise<Board> {
  const board = await repo.createBoard(name);
  try {
    await fillBoard(repo, board.id, columns, assignee);
  } catch (error) {
    // No dejar un tablero a medias; se informa el error original.
    await repo.deleteBoard(board.id).catch((cleanup: unknown) => console.error(cleanup));
    throw error;
  }
  return board;
}

export const createAssistantBoard = (repo: Repo): Promise<Board> =>
  createTemplate(repo, 'Asistente polivalente · Semana', assistantColumns(), 'Asistente polivalente');

export const createManagerBoard = (repo: Repo): Promise<Board> =>
  createTemplate(repo, 'Administrador de tienda', managerColumns(), 'Administrador de tienda');
