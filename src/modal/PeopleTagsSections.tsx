import { useId, useMemo, useState } from 'react';
import { useBoardStore } from '../store/boardStore';
import type { Card, CardColor, Tag } from '../types';
import { useUnsentText } from './hooks';
import { COLORS, LIMITS, colorVar, keysOf, patchCard } from './shared';

const same = (a: string, b: string) => a.toLocaleLowerCase('es') === b.toLocaleLowerCase('es');

export function TagsSection({ card }: { card: Card }) {
  const cards = useBoardStore(s => s.data?.cards);
  const [name, setName] = useUnsentText(`${card.id}:tag`);
  const [color, setColor] = useState<CardColor>('blue');
  const listId = useId();

  // Etiquetas ya usadas en el tablero que esta tarjeta no tiene.
  const suggestions = useMemo(() => {
    const found = new Map<string, Tag>();
    for (const c of cards ?? []) for (const tag of c.tags) found.set(tag.name.toLocaleLowerCase('es'), tag);
    for (const tag of card.tags) found.delete(tag.name.toLocaleLowerCase('es'));
    return [...found.values()];
  }, [cards, card.tags]);

  const full = card.tags.length >= LIMITS.tags;

  // Añadir un nombre existente actualiza su color.
  const add = (tag: Tag) =>
    patchCard(card.id, c => {
      if (c.tags.some(t => same(t.name, tag.name)))
        return { tags: c.tags.map(t => (same(t.name, tag.name) ? { ...t, color: tag.color } : t)) };
      return c.tags.length < LIMITS.tags ? { tags: [...c.tags, tag] } : null;
    });

  return (
    <section className="cm-section">
      <h3>Etiquetas</h3>
      {card.tags.length > 0 && (
        <ul className="cm-chips">
          {card.tags.map(tag => (
            <li key={tag.name} className="cm-chip" style={{ background: colorVar(tag.color) }}>
              <span>{tag.name}</span>
              <button
                type="button"
                aria-label={`Quitar etiqueta ${tag.name}`}
                onClick={() => patchCard(card.id, c => ({ tags: c.tags.filter(t => t.name !== tag.name) }))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="cm-add"
        onSubmit={e => {
          e.preventDefault();
          const clean = name.trim();
          if (!clean) return;
          add({ name: clean, color });
          setName('');
        }}
      >
        <input
          className="input"
          aria-label="Nombre de la etiqueta"
          placeholder="Nueva etiqueta"
          maxLength={LIMITS.tagName}
          list={listId}
          value={name}
          onChange={e => setName(e.target.value)}
        />
        <datalist id={listId}>
          {suggestions.map(tag => (
            <option key={tag.name} value={tag.name} />
          ))}
        </datalist>
        <button
          type="submit"
          className="btn"
          disabled={!name.trim() || (full && !card.tags.some(t => same(t.name, name.trim())))}
        >
          Añadir
        </button>
      </form>
      <div className="cm-options" role="group" aria-label="Color de la etiqueta">
        {keysOf(COLORS).map(option => (
          <button
            key={option}
            type="button"
            className="cm-swatch cm-swatch-small"
            style={{ background: colorVar(option) }}
            aria-label={COLORS[option]}
            title={COLORS[option]}
            aria-pressed={color === option}
            onClick={() => setColor(option)}
          >
            {color === option ? '✓' : ''}
          </button>
        ))}
      </div>
      {suggestions.length > 0 && !full && (
        <div className="cm-options" role="group" aria-label="Etiquetas usadas en el tablero">
          {suggestions.slice(0, 10).map(tag => (
            <button
              key={tag.name}
              type="button"
              className="cm-suggestion"
              style={{ borderColor: colorVar(tag.color), background: colorVar(tag.color) }}
              onClick={() => add(tag)}
            >
              + {tag.name}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

export function AssigneesSection({ card }: { card: Card }) {
  const cards = useBoardStore(s => s.data?.cards);
  const [name, setName] = useUnsentText(`${card.id}:assignee`);
  const listId = useId();

  const suggestions = useMemo(() => {
    const found = new Map<string, string>();
    for (const c of cards ?? []) for (const person of c.assignees) found.set(person.toLocaleLowerCase('es'), person);
    for (const person of card.assignees) found.delete(person.toLocaleLowerCase('es'));
    return [...found.values()].sort((a, b) => a.localeCompare(b, 'es'));
  }, [cards, card.assignees]);

  const full = card.assignees.length >= LIMITS.assignees;

  const add = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    patchCard(card.id, c =>
      c.assignees.length >= LIMITS.assignees || c.assignees.some(a => same(a, clean))
        ? null
        : { assignees: [...c.assignees, clean] },
    );
  };

  return (
    <section className="cm-section">
      <h3>Asignados</h3>
      {card.assignees.length > 0 && (
        <ul className="cm-chips">
          {card.assignees.map(person => (
            <li key={person} className="cm-chip">
              <span className="cm-avatar" aria-hidden="true">
                {Array.from(person)[0]?.toLocaleUpperCase('es')}
              </span>
              <span>{person}</span>
              <button
                type="button"
                aria-label={`Quitar a ${person}`}
                onClick={() => patchCard(card.id, c => ({ assignees: c.assignees.filter(a => a !== person) }))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="cm-add"
        onSubmit={e => {
          e.preventDefault();
          add(name);
          setName('');
        }}
      >
        <input
          className="input"
          aria-label="Nombre de la persona"
          placeholder={full ? 'Límite alcanzado' : 'Añadir persona'}
          maxLength={LIMITS.assigneeName}
          list={listId}
          value={name}
          disabled={full}
          onChange={e => setName(e.target.value)}
        />
        <datalist id={listId}>
          {suggestions.map(person => (
            <option key={person} value={person} />
          ))}
        </datalist>
        <button type="submit" className="btn" disabled={full || !name.trim()}>
          Añadir
        </button>
      </form>
      {suggestions.length > 0 && !full && (
        <div className="cm-options" role="group" aria-label="Personas sugeridas">
          {suggestions.slice(0, 8).map(person => (
            <button key={person} type="button" className="cm-suggestion" onClick={() => add(person)}>
              + {person}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
