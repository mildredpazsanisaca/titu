import { memo, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ViewportPortal, useInternalNodes, useOptionsStore } from '@xyflow/react';
import { useBoardStore } from '../store/boardStore';
import type { Card, Stroke } from '../types';
import { DrawingOverlay } from './DrawingOverlay';
import type { LiveStroke } from './DrawingOverlay';
import { strokePath } from './geometry';
import './drawing.css';

const NO_STROKES: Stroke[] = [];
const NO_CARDS: Card[] = [];

const StrokeShape = memo(function StrokeShape({
  points,
  width,
  color,
  x,
  y,
  complete,
}: Pick<Stroke, 'points' | 'width' | 'color'> & { x: number; y: number; complete: boolean }) {
  const d = useMemo(() => strokePath(points, width, complete), [points, width, complete]);
  return <path d={d} fill={color} transform={x || y ? `translate(${x} ${y})` : undefined} />;
});

export function DrawingLayer() {
  const tool = useBoardStore((s) => s.tool);
  const strokes = useBoardStore((s) => s.data?.strokes ?? NO_STROKES);
  const cards = useBoardStore((s) => s.data?.cards ?? NO_CARDS);
  const domNode = useOptionsStore((s) => s.domNode);
  const [live, setLive] = useState<LiveStroke | null>(null);

  // Solo se observan los nodos con trazos: así siguen a la tarjeta durante el arrastre.
  const cardIds = useMemo(
    () => [...new Set(strokes.flatMap((s) => (s.card_id ? [s.card_id] : [])))],
    [strokes],
  );
  const nodes = useInternalNodes(cardIds);
  const positions = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    for (const card of cards) map.set(card.id, card);
    for (const node of nodes) {
      if (map.has(node.id)) map.set(node.id, node.internals.positionAbsolute);
    }
    return map;
  }, [cards, nodes]);

  // Dentro del renderer la rueda sigue llegando al zoom y los paneles quedan por encima.
  const renderer = domNode?.querySelector('.react-flow__renderer');

  return (
    <>
      <ViewportPortal>
        <svg className="drawing-svg" width="1" height="1" aria-hidden="true">
          {strokes.map((stroke) => {
            const origin = stroke.card_id ? positions.get(stroke.card_id) : { x: 0, y: 0 };
            if (!origin) return null;
            return (
              <StrokeShape
                key={stroke.id}
                points={stroke.points}
                width={stroke.width}
                color={stroke.color}
                x={origin.x}
                y={origin.y}
                complete
              />
            );
          })}
          {live && <StrokeShape {...live} x={0} y={0} complete={false} />}
        </svg>
      </ViewportPortal>
      {renderer &&
        (tool === 'draw' || tool === 'erase') &&
        createPortal(<DrawingOverlay mode={tool} onLive={setLive} />, renderer)}
    </>
  );
}
