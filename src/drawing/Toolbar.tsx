import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { Panel } from '@xyflow/react';
import { useBoardStore } from '../store/boardStore';
import type { Tool } from '../types';
import './drawing.css';

const TOOLS: { tool: Tool; label: string; key: string; icon: ReactNode }[] = [
  { tool: 'select', label: 'Seleccionar', key: 'V', icon: <path d="M5 3l14 8-6 1.5L10 19z" /> },
  {
    tool: 'card',
    label: 'Tarjeta',
    key: 'N',
    icon: <path d="M5 4h14a1 1 0 011 1v10l-5 5H5a1 1 0 01-1-1V5a1 1 0 011-1zM20 15h-5v5" />,
  },
  { tool: 'frame', label: 'Marco', key: 'F', icon: <path d="M8 3v18M16 3v18M3 8h18M3 16h18" /> },
  {
    tool: 'draw',
    label: 'Dibujar',
    key: 'D',
    icon: <path d="M4 20l1-5L16 4a2 2 0 013 0l1 1a2 2 0 010 3L9 19zM14 6l4 4" />,
  },
  {
    tool: 'erase',
    label: 'Borrar trazos',
    key: 'E',
    icon: <path d="M9 20l-5-5a2 2 0 010-3l8-8a2 2 0 013 0l5 5a2 2 0 010 3l-8 8zM9 20h11M8 8l8 8" />,
  },
];

const COLORS = [
  { value: '#1e1e1e', name: 'Negro' },
  { value: '#d92d20', name: 'Rojo' },
  { value: '#f97316', name: 'Naranja' },
  { value: '#eab308', name: 'Amarillo' },
  { value: '#16a34a', name: 'Verde' },
  { value: '#2563eb', name: 'Azul' },
  { value: '#9747ff', name: 'Morado' },
  { value: '#ffffff', name: 'Blanco' },
];

const WIDTHS = [
  { value: 2, name: 'Fino' },
  { value: 4, name: 'Medio' },
  { value: 8, name: 'Grueso' },
  { value: 16, name: 'Muy grueso' },
];

function isEditing(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest('input, textarea, select, [contenteditable="true"]') !== null)
  );
}

export function Toolbar() {
  const tool = useBoardStore((s) => s.tool);
  const penColor = useBoardStore((s) => s.penColor);
  const penWidth = useBoardStore((s) => s.penWidth);
  const setTool = useBoardStore((s) => s.setTool);
  const setPen = useBoardStore((s) => s.setPen);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isEditing(event.target)) return;
      const state = useBoardStore.getState();
      if (state.openCardId !== null || state.searchOpen) return;
      const key = event.key.toUpperCase();
      const next = event.key === 'Escape' ? 'select' : TOOLS.find((t) => t.key === key)?.tool;
      if (!next) return;
      event.preventDefault();
      state.setTool(next);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <Panel
      position="bottom-center"
      className="drawing-toolbar nodrag nopan nowheel"
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {tool === 'draw' && (
        <div className="drawing-toolbar__bar drawing-toolbar__pen" role="group" aria-label="Opciones del lápiz">
          <div className="drawing-toolbar__set" role="group" aria-label="Color">
            {COLORS.map((color) => (
              <button
                key={color.value}
                type="button"
                className="drawing-toolbar__option"
                aria-label={color.name}
                aria-pressed={penColor === color.value}
                data-tip={color.name}
                onClick={() => setPen({ color: color.value })}
              >
                <span className="drawing-toolbar__swatch" style={{ background: color.value }}>
                  {penColor === color.value && (
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M5 13l4 4 10-10" />
                    </svg>
                  )}
                </span>
              </button>
            ))}
          </div>
          <div className="drawing-toolbar__set" role="group" aria-label="Grosor">
            {WIDTHS.map((width) => (
              <button
                key={width.value}
                type="button"
                className="drawing-toolbar__option"
                aria-label={`Grosor: ${width.name.toLowerCase()}`}
                aria-pressed={penWidth === width.value}
                data-tip={width.name}
                onClick={() => setPen({ width: width.value })}
              >
                <span
                  className="drawing-toolbar__dot"
                  style={{ width: width.value + 2, height: width.value + 2 }}
                />
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="drawing-toolbar__bar" role="toolbar" aria-label="Herramientas del lienzo">
        {TOOLS.map((item) => (
          <button
            key={item.tool}
            type="button"
            className="btn btn-icon drawing-toolbar__tool"
            aria-label={item.label}
            aria-pressed={tool === item.tool}
            aria-keyshortcuts={item.tool === 'select' ? `${item.key} Escape` : item.key}
            data-tip={`${item.label} (${item.key})`}
            onClick={() => setTool(item.tool)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {item.icon}
            </svg>
          </button>
        ))}
      </div>
    </Panel>
  );
}
