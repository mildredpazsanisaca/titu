import { useRef, useState } from 'react';
import { useBoardStore } from '../store/boardStore';
import type { CardColor, List } from '../types';

const COLORS: Record<CardColor, string> = {
  white: 'Blanco',
  yellow: 'Amarillo',
  pink: 'Rosa',
  purple: 'Morado',
  blue: 'Azul',
  green: 'Verde',
  orange: 'Naranja',
};

export function ListHeader({ list, count }: { list: List; count: number }) {
  const updateList = useBoardStore(s => s.updateList);
  const removeList = useBoardStore(s => s.removeList);
  const [menuOpen, setMenuOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  const remove = () => {
    const message = `¿Eliminar la lista "${list.title}"? Sus tarjetas pasarán a "Sin columna".`;
    if (window.confirm(message)) removeList(list.id);
  };

  return (
    <div
      className="kanban-header-wrap"
      onKeyDown={event => {
        if (event.key === 'Escape' && menuOpen) {
          event.stopPropagation();
          setMenuOpen(false);
          toggleRef.current?.focus();
        }
      }}
    >
      <header className="kanban-header">
        <input
          key={list.title}
          className="kanban-title-input"
          defaultValue={list.title}
          aria-label="Nombre de la lista"
          onBlur={event => {
            const title = event.target.value.trim();
            if (title && title !== list.title) updateList(list.id, { title });
            else event.target.value = list.title;
          }}
          onKeyDown={event => {
            if (event.key === 'Enter') event.currentTarget.blur();
            if (event.key === 'Escape') {
              event.currentTarget.value = list.title;
              event.currentTarget.blur();
            }
          }}
        />
        {list.is_done && (
          <span className="kanban-done-badge" role="img" aria-label="Lista de terminadas" title="Lista de terminadas">✓</span>
        )}
        <span className="kanban-count" title="Número de tarjetas">{count}</span>
        <button
          ref={toggleRef}
          type="button"
          className="btn btn-icon"
          aria-label={`Opciones de la lista ${list.title}`}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(open => !open)}
        >
          ⋯
        </button>
      </header>
      {menuOpen && (
        <div className="kanban-menu">
          <fieldset className="kanban-colors">
            <legend>Color</legend>
            {(Object.keys(COLORS) as CardColor[]).map(color => (
              <button
                key={color}
                type="button"
                className={`kanban-swatch color-${color}`}
                aria-label={COLORS[color]}
                title={COLORS[color]}
                aria-pressed={list.color === color}
                onClick={() => updateList(list.id, { color })}
              >
                {list.color === color ? '✓' : ''}
              </button>
            ))}
          </fieldset>
          <label className="kanban-check">
            <input
              type="checkbox"
              checked={list.is_done}
              onChange={event => updateList(list.id, { is_done: event.target.checked })}
            />
            Marcar como lista de terminadas
          </label>
          <button type="button" className="btn btn-danger" onClick={remove}>Eliminar lista</button>
        </div>
      )}
    </div>
  );
}
