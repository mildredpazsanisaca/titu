import { memo, useEffect, useRef, useState } from 'react';
import { NodeResizer, type NodeProps } from '@xyflow/react';
import { useBoardStore } from '../store/boardStore';
import type { CardColor, ID } from '../types';
import { MIN_FRAME, type FrameNodeType } from './model';

const COLORS: { value: CardColor; name: string }[] = [
  { value: 'white', name: 'blanco' },
  { value: 'yellow', name: 'amarillo' },
  { value: 'pink', name: 'rosa' },
  { value: 'purple', name: 'morado' },
  { value: 'blue', name: 'azul' },
  { value: 'green', name: 'verde' },
  { value: 'orange', name: 'naranja' },
];

function FrameTitle({ id, title }: { id: ID; title: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const draftRef = useRef<string | null>(null);

  const change = (value: string | null) => {
    draftRef.current = value;
    setDraft(value);
  };

  const commit = () => {
    const value = draftRef.current?.trim();
    change(null);
    if (!value) return;
    const { data, updateList } = useBoardStore.getState();
    const list = data?.lists.find(l => l.id === id);
    if (list && list.title !== value) updateList(id, { title: value });
  };

  // Si el lienzo se desmonta mientras se edita, no se pierde el texto.
  const commitRef = useRef(commit);
  commitRef.current = commit;
  useEffect(() => () => commitRef.current(), []);

  return (
    <input
      className="cv-frame__title nodrag nopan"
      aria-label="Título de la lista"
      value={draft ?? title}
      maxLength={120}
      onChange={event => change(event.target.value)}
      onBlur={commit}
      onKeyDown={event => {
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') {
          change(null);
          const input = event.currentTarget;
          // El valor se descarta antes de que blur intente guardarlo.
          input.blur();
        }
      }}
    />
  );
}

function FrameNodeComponent({ data, selected }: NodeProps<FrameNodeType>) {
  const { list, count } = data;
  const [paletteOpen, setPaletteOpen] = useState(false);
  const tool = useBoardStore(s => s.tool);
  const updateList = useBoardStore(s => s.updateList);
  const removeList = useBoardStore(s => s.removeList);
  const editable = tool !== 'draw' && tool !== 'erase';

  useEffect(() => {
    if (!selected) setPaletteOpen(false);
  }, [selected]);

  const remove = () => {
    if (window.confirm(`¿Eliminar la lista «${list.title}»? Sus tarjetas quedarán sueltas en el lienzo.`)) {
      removeList(list.id);
    }
  };

  return (
    <>
      <NodeResizer
        isVisible={selected && editable}
        minWidth={MIN_FRAME.width}
        minHeight={MIN_FRAME.height}
        color="var(--accent)"
        handleClassName="cv-resize-handle"
        lineClassName="cv-resize-line"
        onResizeEnd={(_event, { x, y, width, height }) => {
          if (x !== list.x || y !== list.y || width !== list.width || height !== list.height) {
            updateList(list.id, { x, y, width, height });
          }
        }}
      />
      <section className={`cv-frame${list.is_done ? ' cv-frame--done' : ''}${selected ? ' cv-frame--selected' : ''}`}>
        <div className="cv-frame__bg" style={{ background: `var(--c-${list.color})` }} />
        <header className="cv-frame__header" style={{ background: `var(--c-${list.color})` }}>
          <span className="cv-frame__grip" aria-hidden="true">⠿</span>
          <FrameTitle id={list.id} title={list.title} />
          <span className="cv-frame__count" aria-label={`${count} tarjetas`}>{count}</span>
          <button
            type="button"
            className="cv-frame__btn nodrag nopan"
            aria-label="Color de la lista"
            title="Color"
            aria-expanded={paletteOpen}
            onClick={() => setPaletteOpen(open => !open)}
          >
            <span className="cv-swatch" style={{ background: `var(--c-${list.color})` }} />
          </button>
          <button
            type="button"
            className="cv-frame__btn nodrag nopan"
            aria-label="Marcar como terminada"
            title={list.is_done ? 'Lista terminada' : 'Marcar como «terminada»'}
            aria-pressed={list.is_done}
            onClick={() => updateList(list.id, { is_done: !list.is_done })}
          >
            ✓
          </button>
          <button
            type="button"
            className="cv-frame__btn cv-frame__btn--danger nodrag nopan"
            aria-label="Eliminar lista"
            title="Eliminar lista"
            onClick={remove}
          >
            ✕
          </button>
          {paletteOpen && (
            <div
              className="cv-palette nodrag nopan"
              role="group"
              aria-label="Elegir color"
              onKeyDown={event => {
                if (event.key === 'Escape') {
                  event.stopPropagation();
                  setPaletteOpen(false);
                }
              }}
            >
              {COLORS.map(color => (
                <button
                  key={color.value}
                  type="button"
                  className="cv-palette__color"
                  style={{ background: `var(--c-${color.value})` }}
                  aria-label={`Color ${color.name}`}
                  title={color.name}
                  aria-pressed={list.color === color.value}
                  onClick={() => {
                    updateList(list.id, { color: color.value });
                    setPaletteOpen(false);
                  }}
                >
                  {list.color === color.value ? '✓' : ''}
                </button>
              ))}
            </div>
          )}
        </header>
        {list.is_done && <span className="cv-frame__done-label">✓ Terminada</span>}
      </section>
    </>
  );
}

export const FrameNode = memo(FrameNodeComponent);
