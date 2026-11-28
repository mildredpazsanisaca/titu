import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useState, type FormEvent } from 'react';
import { useBoardStore } from '../store/boardStore';
import type { Card, ID, List } from '../types';
import { KanbanCard } from './KanbanCard';
import { ListHeader } from './ListHeader';

interface Props {
  columnId: string;
  list: List | null; // null = "Sin columna"
  cardIds: ID[];
  cardsById: Map<ID, Card>;
}

export function KanbanColumn({ columnId, list, cardIds, cardsById }: Props) {
  const { setNodeRef, isOver } = useDroppable({ id: columnId });
  const openCard = useBoardStore(s => s.openCard);
  const title = list ? list.title : 'Sin columna';

  return (
    <section
      ref={setNodeRef}
      className={`kanban-column color-${list?.color ?? 'white'}${isOver ? ' is-over' : ''}`}
      aria-label={`Columna ${title}`}
    >
      {list ? (
        <ListHeader list={list} count={cardIds.length} />
      ) : (
        <header className="kanban-header">
          <h2 className="kanban-heading">Sin columna</h2>
          <span className="kanban-count">{cardIds.length}</span>
        </header>
      )}
      <SortableContext id={columnId} items={cardIds} strategy={verticalListSortingStrategy}>
        <ul className="kanban-cards">
          {cardIds.map(id => {
            const card = cardsById.get(id);
            return card ? (
              <KanbanCard key={id} card={card} done={list?.is_done ?? false} onOpen={() => openCard(id)} />
            ) : null;
          })}
          {cardIds.length === 0 && <li className="kanban-placeholder">Arrastra aquí una tarjeta</li>}
        </ul>
      </SortableContext>
      <AddCard listId={list?.id ?? null} columnTitle={title} />
    </section>
  );
}

function AddCard({ listId, columnTitle }: { listId: ID | null; columnTitle: string }) {
  const addCard = useBoardStore(s => s.addCard);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');

  const close = () => {
    setEditing(false);
    setTitle('');
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    addCard({ list_id: listId, title: title.trim() });
    setTitle('');
  };

  if (!editing) {
    return (
      <button
        type="button"
        className="btn kanban-add-card"
        aria-label={`Añadir tarjeta en ${columnTitle}`}
        onClick={() => setEditing(true)}
      >
        + Añadir tarjeta
      </button>
    );
  }

  return (
    <form
      className="kanban-form"
      onSubmit={submit}
      onKeyDown={event => {
        if (event.key === 'Escape') close();
      }}
    >
      <input
        className="input"
        autoFocus
        value={title}
        placeholder="Título de la tarjeta"
        aria-label={`Título de la nueva tarjeta en ${columnTitle}`}
        onChange={event => setTitle(event.target.value)}
      />
      <div className="kanban-form-actions">
        <button type="submit" className="btn btn-primary" disabled={!title.trim()}>Añadir</button>
        <button type="button" className="btn" onClick={close}>Cancelar</button>
      </div>
    </form>
  );
}
