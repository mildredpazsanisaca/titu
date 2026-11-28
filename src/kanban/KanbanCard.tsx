import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CardPreview } from '../cards/CardPreview';
import { CARD_SIZE } from '../lib/layout';
import type { Card } from '../types';

export function KanbanCard({ card, done, onOpen }: { card: Card; done: boolean; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: card.id });
  const size = CARD_SIZE[card.shape];

  return (
    <li className="kanban-item">
      <div
        ref={setNodeRef}
        className={`kanban-card shape-${card.shape}${isDragging ? ' is-dragging' : ''}`}
        style={{
          width: size.width,
          height: size.height,
          transform: CSS.Translate.toString(transform),
          transition,
        }}
        {...attributes}
        {...listeners}
        aria-label={`Tarjeta ${card.title.trim() || 'sin título'}${done ? ', terminada' : ''}`}
        onClick={onOpen}
        onKeyDown={event => {
          // Intro abre; Espacio arrastra (lo gestiona el sensor de teclado).
          if (event.key === 'Enter' && !isDragging) {
            event.preventDefault();
            onOpen();
          } else {
            listeners?.onKeyDown?.(event);
          }
        }}
      >
        <CardPreview card={card} done={done} />
      </div>
    </li>
  );
}
