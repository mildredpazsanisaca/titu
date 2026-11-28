import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useBoardStore } from '../store/boardStore';
import type { ID } from '../types';
import { searchCards } from './search';
import './SearchPalette.css';

const MAX_RESULTS = 50;

function isEditable(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || target.matches('input, textarea, select'));
}

export function SearchPalette() {
  const open = useBoardStore(s => s.searchOpen);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== 'k') return;
      const { searchOpen, openCardId, setSearchOpen } = useBoardStore.getState();
      if (searchOpen) {
        event.preventDefault(); // no abrir la búsqueda del navegador
        return;
      }
      if (openCardId !== null || isEditable(event.target)) return;
      event.preventDefault();
      setSearchOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return open ? <Palette /> : null;
}

function Palette() {
  const data = useBoardStore(s => s.data);
  const setSearchOpen = useBoardStore(s => s.setSearchOpen);
  const openCard = useBoardStore(s => s.openCard);
  const focusCard = useBoardStore(s => s.focusCard);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [previousFocus] = useState(() => document.activeElement);
  const baseId = useId();

  const cards = data?.cards;
  const matches = useMemo(() => searchCards(cards ?? [], query), [cards, query]);
  const results = matches.slice(0, MAX_RESULTS);
  const active = Math.max(0, Math.min(selected, results.length - 1));
  const optionId = (index: number) => `${baseId}-option-${index}`;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    inputRef.current?.focus();
    return () => {
      dialog.close();
      // Si otro diálogo (el de la tarjeta) ya tomó el foco, no se le quita.
      const current = document.activeElement;
      const lost = !current || current === document.body || dialog.contains(current);
      if (lost && previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [previousFocus]);

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active, query]);

  // El foco se devuelve antes de actualizar el store, para que el modal de tarjeta parta de él.
  const close = () => {
    dialogRef.current?.close();
    if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    setSearchOpen(false);
  };

  const choose = (id: ID, onCanvas: boolean) => {
    close();
    if (onCanvas) focusCard(id);
    else openCard(id);
  };

  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (results.length === 0) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setSelected((active + step + results.length) % results.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const card = results[active];
      if (card) choose(card.id, event.ctrlKey || event.metaKey || event.shiftKey);
    }
  };

  const plural = matches.length === 1 ? 'tarjeta' : 'tarjetas';
  const shown = matches.length > MAX_RESULTS ? `, se muestran ${MAX_RESULTS}` : '';
  const emptyText = query.trim() ? 'Sin resultados' : 'Aún no hay tarjetas';

  return (
    <dialog
      ref={dialogRef}
      className="search-palette"
      aria-label="Buscar tarjetas"
      onCancel={event => {
        event.preventDefault();
        close();
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
      onClick={event => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="search-panel">
        <div className="search-top">
          <input
            ref={inputRef}
            className="input"
            type="text"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls={`${baseId}-list`}
            aria-activedescendant={results.length > 0 ? optionId(active) : undefined}
            aria-autocomplete="list"
            aria-label="Buscar por título, descripción, etiqueta o persona"
            placeholder="Buscar tarjetas…"
            autoComplete="off"
            value={query}
            onChange={event => {
              setQuery(event.target.value);
              setSelected(0);
            }}
            onKeyDown={onInputKeyDown}
          />
          <button type="button" className="btn btn-icon" aria-label="Cerrar búsqueda" onClick={close}>✕</button>
        </div>
        <p className="search-status" role="status">
          {matches.length === 0 ? emptyText : `${matches.length} ${plural}${shown}`}
        </p>
        <ul ref={listRef} id={`${baseId}-list`} className="search-results" role="listbox" aria-label="Resultados">
          {results.map((card, index) => {
            const title = card.title.trim() || 'Sin título';
            const list = data?.lists.find(item => item.id === card.list_id);
            const meta = [list?.title ?? 'Sin columna', ...card.tags.map(tag => `#${tag.name}`), ...card.assignees];
            return (
              <li key={card.id} className="search-row" role="presentation">
                <div
                  id={optionId(index)}
                  className="search-option"
                  role="option"
                  aria-selected={index === active}
                  onMouseMove={() => setSelected(index)}
                  onClick={() => choose(card.id, false)}
                >
                  <span className="search-swatch" style={{ background: `var(--c-${card.color})` }} aria-hidden="true" />
                  <span className="search-text">
                    <span className="search-title">{title}</span>
                    <span className="search-meta">{meta.join(' · ')}</span>
                  </span>
                </div>
                <button
                  type="button"
                  className="btn search-canvas"
                  aria-label={`Ver en el lienzo: ${title}`}
                  onClick={() => choose(card.id, true)}
                >
                  Ver en el lienzo
                </button>
              </li>
            );
          })}
        </ul>
        <p className="search-hint">↑↓ elegir · Intro abrir · Ctrl/⌘+Intro ver en el lienzo · Esc cerrar</p>
      </div>
    </dialog>
  );
}
