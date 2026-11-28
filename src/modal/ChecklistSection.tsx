import type { Card, ChecklistItem, ID } from '../types';
import { useDraft, useUnsentText } from './hooks';
import { LIMITS, patchCard } from './shared';

function patchItem(cardId: ID, itemId: ID, patch: Partial<ChecklistItem>) {
  patchCard(cardId, card =>
    card.checklist.some(i => i.id === itemId)
      ? { checklist: card.checklist.map(i => (i.id === itemId ? { ...i, ...patch } : i)) }
      : null,
  );
}

function Row({ cardId, item }: { cardId: ID; item: ChecklistItem }) {
  const text = useDraft(
    item.text,
    next => patchItem(cardId, item.id, { text: next }),
    raw => raw.trim() || null,
  );
  return (
    <li className="cm-check">
      <input
        type="checkbox"
        checked={item.done}
        aria-label={`Completado: ${item.text}`}
        onChange={e => patchItem(cardId, item.id, { done: e.target.checked })}
      />
      <input
        className={item.done ? 'cm-check-text cm-done' : 'cm-check-text'}
        aria-label="Texto del elemento"
        maxLength={LIMITS.checklistText}
        value={text.draft}
        onChange={e => text.onChange(e.target.value)}
        onBlur={text.onBlur}
        onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}
      />
      <button
        type="button"
        className="cm-remove"
        aria-label={`Eliminar elemento: ${item.text}`}
        onClick={() => patchCard(cardId, c => ({ checklist: c.checklist.filter(i => i.id !== item.id) }))}
      >
        ×
      </button>
    </li>
  );
}

export function ChecklistSection({ card }: { card: Card }) {
  const [text, setText] = useUnsentText(`${card.id}:check`);
  const total = card.checklist.length;
  const done = card.checklist.filter(i => i.done).length;
  const full = total >= LIMITS.checklist;

  return (
    <section className="cm-section">
      <h3>
        Checklist
        {total > 0 && (
          <span className="cm-count">
            {done}/{total} · {Math.round((done / total) * 100)} %
          </span>
        )}
      </h3>
      {total > 0 && (
        <progress className="cm-progress" max={total} value={done} aria-label="Progreso del checklist" />
      )}
      <ul className="cm-list">
        {card.checklist.map(item => (
          <Row key={item.id} cardId={card.id} item={item} />
        ))}
      </ul>
      <form
        className="cm-add"
        onSubmit={e => {
          e.preventDefault();
          const clean = text.trim();
          if (!clean || full) return;
          patchCard(card.id, c => ({
            checklist: [...c.checklist, { id: crypto.randomUUID(), text: clean, done: false }],
          }));
          setText('');
        }}
      >
        <input
          className="input"
          aria-label="Nuevo elemento del checklist"
          placeholder={full ? 'Límite alcanzado' : 'Añadir elemento'}
          maxLength={LIMITS.checklistText}
          value={text}
          disabled={full}
          onChange={e => setText(e.target.value)}
        />
        <button type="submit" className="btn" disabled={full || !text.trim()}>
          Añadir
        </button>
      </form>
    </section>
  );
}
