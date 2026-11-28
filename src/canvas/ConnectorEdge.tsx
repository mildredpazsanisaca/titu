import { memo, useEffect, useRef, useState } from 'react';
import { BaseEdge, EdgeLabelRenderer, getBezierPath, useViewportStore, type EdgeProps } from '@xyflow/react';
import { useBoardStore } from '../store/boardStore';
import type { Connector, ConnectorKind } from '../types';
import { BLOCKS_COLOR, type ConnectorEdgeType } from './model';

const KINDS: { value: ConnectorKind; name: string }[] = [
  { value: 'relates', name: 'Relaciona' },
  { value: 'blocks', name: 'Bloquea' },
];

function ConnectorEditor({ connector, x, y }: { connector: Connector; x: number; y: number }) {
  // Tamaño legible aunque el lienzo esté alejado.
  const scale = useViewportStore(s => 1 / Math.min(1, Math.max(s.transform[2], 0.1)));
  const updateConnector = useBoardStore(s => s.updateConnector);
  const removeConnector = useBoardStore(s => s.removeConnector);
  const [draft, setDraft] = useState<string | null>(null);
  const draftRef = useRef<string | null>(null);

  const change = (value: string | null) => {
    draftRef.current = value;
    setDraft(value);
  };

  const commit = () => {
    const value = draftRef.current?.trim();
    change(null);
    if (value === undefined) return;
    const current = useBoardStore.getState().data?.connectors.find(c => c.id === connector.id);
    if (current && current.label !== value) updateConnector(connector.id, { label: value });
  };

  // Al deseleccionar, el editor se desmonta sin disparar blur: guardar aquí.
  const commitRef = useRef(commit);
  commitRef.current = commit;
  useEffect(() => () => commitRef.current(), []);

  return (
    <div
      className="cv-edge-editor nodrag nopan nowheel nokey"
      role="group"
      aria-label="Editar conector"
      style={{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${scale})` }}
      onClick={event => event.stopPropagation()}
      onKeyDown={event => event.stopPropagation()}
    >
      <input
        className="input"
        aria-label="Etiqueta del conector"
        placeholder="Etiqueta"
        maxLength={80}
        value={draft ?? connector.label}
        onChange={event => change(event.target.value)}
        onBlur={commit}
        onKeyDown={event => {
          event.stopPropagation();
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'Escape') {
            change(null);
            event.currentTarget.blur();
          }
        }}
      />
      <div className="cv-edge-editor__row">
        {KINDS.map(kind => (
          <button
            key={kind.value}
            type="button"
            className="btn"
            aria-pressed={connector.kind === kind.value}
            onClick={() => updateConnector(connector.id, { kind: kind.value })}
          >
            {kind.name}
          </button>
        ))}
        <button
          type="button"
          className="btn btn-danger btn-icon"
          aria-label="Eliminar conector"
          title="Eliminar conector (Supr)"
          onClick={() => {
            change(null);
            removeConnector(connector.id);
          }}
        >
          ✕
        </button>
      </div>
    </div>
  );
}

function ConnectorEdgeComponent({
  id, data, selected, markerEnd, interactionWidth,
  sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition,
}: EdgeProps<ConnectorEdgeType>) {
  const tool = useBoardStore(s => s.tool);
  const [path, labelX, labelY] = getBezierPath({
    sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition,
  });
  if (!data) return null;
  const { connector } = data;
  const blocks = connector.kind === 'blocks';
  const text = blocks
    ? connector.label ? `bloquea: ${connector.label}` : 'bloquea'
    : connector.label;
  const editing = selected && tool !== 'draw' && tool !== 'erase';

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        interactionWidth={interactionWidth}
        style={{
          stroke: blocks ? BLOCKS_COLOR : selected ? 'var(--accent)' : 'var(--muted)',
          strokeWidth: selected ? 3.5 : 2,
          strokeDasharray: blocks ? '8 6' : undefined,
        }}
      />
      <EdgeLabelRenderer>
        {editing ? (
          <ConnectorEditor connector={connector} x={labelX} y={labelY} />
        ) : text ? (
          <div
            className={`cv-edge-label nopan${blocks ? ' cv-edge-label--blocks' : ''}`}
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          >
            {text}
          </div>
        ) : null}
      </EdgeLabelRenderer>
    </>
  );
}

export const ConnectorEdge = memo(ConnectorEdgeComponent);
