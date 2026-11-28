import { useBoardStore } from '../store/boardStore';
import type { Card } from '../types';
import { useDraft } from './hooks';
import { COLORS, PRIORITIES, SHAPES, colorVar, keysOf, patchCard } from './shared';

export function DetailsSection({ card }: { card: Card }) {
  const lists = useBoardStore(s => s.data?.lists);
  const updateCard = useBoardStore(s => s.updateCard);
  const moveCardToList = useBoardStore(s => s.moveCardToList);
  const start = useDraft(card.start_date ?? '', v => patchCard(card.id, () => ({ start_date: v || null })));
  const due = useDraft(card.due_date ?? '', v => patchCard(card.id, () => ({ due_date: v || null })));
  const badDates = Boolean(start.draft && due.draft && due.draft < start.draft);
  const sorted = [...(lists ?? [])].sort((a, b) => a.position - b.position);

  return (
    <section className="cm-section" aria-label="Detalles">
      <label className="cm-field">
        <span className="cm-label">Columna</span>
        <select
          className="input"
          value={card.list_id ?? ''}
          onChange={e => moveCardToList(card.id, e.target.value || null)}
        >
          <option value="">Sin columna</option>
          {sorted.map(list => (
            <option key={list.id} value={list.id}>
              {list.title}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="cm-field">
        <legend className="cm-label">Forma</legend>
        <div className="cm-options">
          {keysOf(SHAPES).map(shape => (
            <button
              key={shape}
              type="button"
              className="btn cm-shape"
              aria-pressed={card.shape === shape}
              onClick={() => card.shape !== shape && updateCard(card.id, { shape })}
            >
              <span className={`cm-shape-icon cm-shape-${shape}`} aria-hidden="true" />
              {SHAPES[shape]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="cm-field">
        <legend className="cm-label">Color: {COLORS[card.color]}</legend>
        <div className="cm-options">
          {keysOf(COLORS).map(color => (
            <button
              key={color}
              type="button"
              className="cm-swatch"
              style={{ background: colorVar(color) }}
              aria-label={COLORS[color]}
              title={COLORS[color]}
              aria-pressed={card.color === color}
              onClick={() => card.color !== color && updateCard(card.id, { color })}
            >
              {card.color === color ? '✓' : ''}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="cm-field">
        <legend className="cm-label">Prioridad</legend>
        <div className="cm-options">
          {keysOf(PRIORITIES).map(priority => (
            <button
              key={priority}
              type="button"
              className="btn cm-small"
              aria-pressed={card.priority === priority}
              onClick={() => card.priority !== priority && updateCard(card.id, { priority })}
            >
              {PRIORITIES[priority]}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="cm-dates">
        <label className="cm-field">
          <span className="cm-label">Fecha de inicio</span>
          <input
            type="date"
            className="input"
            max="9999-12-31"
            value={start.draft}
            onChange={e => start.onChange(e.target.value)}
            onBlur={start.onBlur}
          />
        </label>
        <label className="cm-field">
          <span className="cm-label">Fecha de fin</span>
          <input
            type="date"
            className="input"
            max="9999-12-31"
            value={due.draft}
            aria-invalid={badDates}
            onChange={e => due.onChange(e.target.value)}
            onBlur={due.onBlur}
          />
        </label>
      </div>
      {badDates && (
        <p className="cm-warning" role="alert">
          ⚠ La fecha de fin es anterior a la de inicio.
        </p>
      )}
    </section>
  );
}
