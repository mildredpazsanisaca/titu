import {
  closestCenter,
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  pointerWithin,
  TouchSensor,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CardPreview } from '../cards/CardPreview';
import { CARD_SIZE } from '../lib/layout';
import { useBoardStore } from '../store/boardStore';
import type { ID } from '../types';
import { AddList } from './AddList';
import { buildColumns, columnOf, NO_LIST, type Columns } from './columns';
import { KanbanColumn } from './KanbanColumn';
import { MousePenSensor } from './sensors';
import './KanbanView.css';

interface Drag {
  id: ID;
  columns: Columns;
}

export function KanbanView() {
  const data = useBoardStore(s => s.data);
  const moveCardToList = useBoardStore(s => s.moveCardToList);
  const [drag, setDrag] = useState<Drag | null>(null);
  // Evita un bucle de colisiones mientras se recoloca el DOM tras cambiar de columna.
  const justMoved = useRef(false);
  const lastOver = useRef<string | null>(null);

  const lists = data?.lists;
  const cards = data?.cards;
  const saved = useMemo(() => buildColumns(lists ?? [], cards ?? []), [lists, cards]);
  const cardsById = useMemo(() => new Map((cards ?? []).map(card => [card.id, card])), [cards]);
  const listsById = useMemo(() => new Map((lists ?? []).map(list => [list.id, list])), [lists]);
  const columns = drag?.columns ?? saved;

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      justMoved.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [drag]);

  const sensors = useSensors(
    useSensor(MousePenSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] },
    }),
  );

  const collision = useCallback<CollisionDetection>(
    args => {
      if (justMoved.current && lastOver.current) return [{ id: lastOver.current }];
      const within = args.pointerCoordinates ? pointerWithin(args) : [];
      // Con puntero se prefiere la tarjeta bajo el cursor; sin él (teclado), la más cercana.
      const card = within.find(hit => !(String(hit.id) in columns));
      let target = card ?? within[0] ?? closestCorners(args)[0];
      if (!target) return [];
      const ids = columns[String(target.id)];
      // Sobre el hueco de una columna con tarjetas, se afina a la más cercana.
      if (args.pointerCoordinates && ids?.length) {
        const inner = closestCenter({
          ...args,
          droppableContainers: args.droppableContainers.filter(c => ids.includes(String(c.id))),
        });
        if (inner[0]) target = inner[0];
      }
      lastOver.current = String(target.id);
      return [target];
    },
    [columns],
  );

  const onDragStart = ({ active }: DragStartEvent) => {
    justMoved.current = false;
    lastOver.current = null;
    setDrag({ id: String(active.id), columns: saved });
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const id = String(active.id);
    const overId = String(over.id);
    setDrag(current => {
      if (!current) return current;
      const from = columnOf(current.columns, id);
      const to = columnOf(current.columns, overId);
      if (!from || !to || from === to) return current;
      const target = current.columns[to];
      const overIndex = target.indexOf(overId);
      const rect = active.rect.current.translated;
      const after = rect !== null && rect.top + rect.height / 2 > over.rect.top + over.rect.height / 2;
      const index = overIndex < 0 ? target.length : overIndex + (after ? 1 : 0);
      justMoved.current = true;
      return {
        id: current.id,
        columns: {
          ...current.columns,
          [from]: current.columns[from].filter(item => item !== id),
          [to]: [...target.slice(0, index), id, ...target.slice(index)],
        },
      };
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const current = drag;
    setDrag(null);
    if (!current || !over) return;
    const id = String(active.id);
    const to = columnOf(current.columns, id);
    if (!to) return;
    let ids = current.columns[to];
    const overIndex = ids.indexOf(String(over.id));
    if (overIndex >= 0) ids = arrayMove(ids, ids.indexOf(id), overIndex);
    const index = ids.indexOf(id);
    if (columnOf(saved, id) === to && saved[to].indexOf(id) === index) return;
    moveCardToList(id, to === NO_LIST ? null : to, index);
  };

  if (!data) return null;

  const activeCard = drag ? cardsById.get(drag.id) : undefined;
  const activeColumn = drag ? columnOf(columns, drag.id) : null;
  const describe = (id: string | number) => {
    const key = String(id);
    const column = columnOf(columns, key);
    const columnName = (column && listsById.get(column)?.title) || 'Sin columna';
    const card = cardsById.get(key);
    return card ? `la tarjeta ${card.title || 'sin título'} en ${columnName}` : `la columna ${columnName}`;
  };
  const keys = Object.keys(columns);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDrag(null)}
      accessibility={{
        screenReaderInstructions: {
          draggable:
            'Pulsa Intro para abrir la tarjeta. Pulsa Espacio para cogerla, muévela con las flechas, ' +
            'suéltala con Espacio o cancela con Escape.',
        },
        announcements: {
          onDragStart: ({ active }) => `Has cogido ${describe(active.id)}.`,
          onDragOver: ({ over }) => (over ? `Sobre ${describe(over.id)}.` : 'Fuera de las columnas.'),
          onDragEnd: ({ over }) => (over ? `Soltada sobre ${describe(over.id)}.` : 'Tarjeta soltada.'),
          onDragCancel: () => 'Movimiento cancelado.',
        },
      }}
    >
      <div className={`kanban${drag ? ' is-dragging' : ''}`}>
        {keys.length === 0 && (
          <div className="kanban-empty">
            <h2>Este tablero está vacío</h2>
            <p>Crea tu primera lista para empezar a organizar tarjetas.</p>
          </div>
        )}
        {keys.map(key => (
          <KanbanColumn
            key={key}
            columnId={key}
            list={listsById.get(key) ?? null}
            cardIds={columns[key]}
            cardsById={cardsById}
          />
        ))}
        <AddList />
      </div>
      <DragOverlay>
        {activeCard ? (
          <div
            className={`kanban-overlay shape-${activeCard.shape}`}
            style={{ width: CARD_SIZE[activeCard.shape].width, height: CARD_SIZE[activeCard.shape].height }}
          >
            <CardPreview
              card={activeCard}
              done={(activeColumn ? listsById.get(activeColumn)?.is_done : false) ?? false}
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
