import { useEffect, useRef, useState } from 'react';
import { useBoardStore } from '../store/boardStore';
import type { Card } from '../types';
import { AttachmentsSection } from './AttachmentsSection';
import { ChecklistSection } from './ChecklistSection';
import { CommentsSection } from './CommentsSection';
import { ConnectionsSection } from './ConnectionsSection';
import { DetailsSection } from './DetailsSection';
import { useDraft, useModalDialog } from './hooks';
import { AssigneesSection, TagsSection } from './PeopleTagsSections';
import { LIMITS, blurActive, colorVar, patchCard } from './shared';
import './modal.css';

function close() {
  blurActive(); // confirma el texto pendiente antes de desmontar
  useBoardStore.getState().openCard(null);
}

function CardEditor({ card }: { card: Card }) {
  const duplicateCard = useBoardStore(s => s.duplicateCard);
  const removeCard = useBoardStore(s => s.removeCard);
  const openCard = useBoardStore(s => s.openCard);
  const [confirming, setConfirming] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  const title = useDraft(
    card.title,
    next => patchCard(card.id, () => ({ title: next })),
    raw => raw.trim() || null,
  );
  const description = useDraft(card.description, next => patchCard(card.id, () => ({ description: next })));

  // Al cambiar de tarjeta con el modal abierto (duplicar, seguir una conexión) el foco no se pierde.
  useEffect(() => {
    const input = titleRef.current;
    if (input && !input.closest('dialog')?.contains(document.activeElement)) input.focus();
  }, []);

  return (
    <div className="cm-panel">
      <header className="cm-header" style={{ background: colorVar(card.color) }}>
        <input
          ref={titleRef}
          className="cm-title"
          aria-label="Título de la tarjeta"
          placeholder="El título no puede quedar vacío"
          maxLength={LIMITS.title}
          value={title.draft}
          onChange={e => title.onChange(e.target.value)}
          onBlur={title.onBlur}
          onKeyDown={e => e.key === 'Enter' && !e.nativeEvent.isComposing && e.currentTarget.blur()}
        />
        <button type="button" className="btn btn-icon" aria-label="Cerrar" onClick={close}>
          ×
        </button>
      </header>

      <div className="cm-body">
        <div className="cm-column">
          <section className="cm-section">
            <h3>Descripción</h3>
            <textarea
              className="input cm-description"
              rows={5}
              aria-label="Descripción"
              placeholder="Añade más detalles…"
              maxLength={LIMITS.description}
              value={description.draft}
              onChange={e => description.onChange(e.target.value)}
              onBlur={description.onBlur}
            />
          </section>
          <ChecklistSection card={card} />
          <AttachmentsSection card={card} />
          <CommentsSection card={card} />
        </div>
        <div className="cm-column cm-side">
          <DetailsSection card={card} />
          <TagsSection card={card} />
          <AssigneesSection card={card} />
          <ConnectionsSection card={card} />
        </div>
      </div>

      <footer className="cm-footer">
        {confirming ? (
          <div className="cm-confirm" role="group" aria-label="Confirmar eliminación">
            <span role="alert">¿Eliminar esta tarjeta y sus conexiones?</span>
            <button type="button" className="btn" autoFocus onClick={() => setConfirming(false)}>
              Cancelar
            </button>
            <button
              type="button"
              className="btn cm-delete"
              onClick={() => {
                removeCard(card.id);
                openCard(null);
              }}
            >
              Sí, eliminar
            </button>
          </div>
        ) : (
          <>
            <button type="button" className="btn btn-danger" onClick={() => setConfirming(true)}>
              Eliminar
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                blurActive(); // la copia incluye el texto más reciente
                const copy = duplicateCard(card.id);
                if (copy) openCard(copy);
              }}
            >
              Duplicar
            </button>
            <button type="button" className="btn btn-primary cm-finish" onClick={close}>
              Listo
            </button>
          </>
        )}
      </footer>
    </div>
  );
}

function CardDialog({ card }: { card: Card }) {
  const dialog = useModalDialog(close);
  return (
    <dialog {...dialog} className="cm-dialog" aria-label={`Editar tarjeta: ${card.title}`}>
      {/* key: cada tarjeta tiene sus propios borradores */}
      <CardEditor key={card.id} card={card} />
    </dialog>
  );
}

export function CardModal() {
  const openCardId = useBoardStore(s => s.openCardId);
  const card = useBoardStore(s => s.data?.cards.find(c => c.id === s.openCardId));
  const missing = useBoardStore(
    s => s.openCardId !== null && s.data !== null && !s.data.cards.some(c => c.id === s.openCardId),
  );
  const openCard = useBoardStore(s => s.openCard);

  // Un id que ya no existe dejaría los atajos bloqueados.
  useEffect(() => {
    if (missing) openCard(null);
  }, [missing, openCard]);

  if (openCardId === null || !card) return null;
  return <CardDialog card={card} />;
}
