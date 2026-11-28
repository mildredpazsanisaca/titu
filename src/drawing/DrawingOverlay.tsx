// Superficie que captura el puntero en las herramientas "draw" y "erase".
import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useReactFlow, useReactFlowStoreApi } from '@xyflow/react';
import { useBoardStore } from '../store/boardStore';
import { CARD_SIZE } from '../lib/layout';
import type { ID, StrokePoint } from '../types';
import { simplify, strokeHit, toStored } from './geometry';

export interface LiveStroke {
  points: StrokePoint[];
  color: string;
  width: number;
}

interface CardOrigin {
  id: ID;
  x: number;
  y: number;
}

type Gesture =
  | { kind: 'draw'; pointerId: number; pen: boolean; card: CardOrigin | null; stroke: LiveStroke }
  | { kind: 'erase'; pointerId: number; last: { x: number; y: number }; removed: Set<ID> }
  | { kind: 'navigate' };

const ERASER_RADIUS_PX = 10;

export function DrawingOverlay({
  mode,
  onLive,
}: {
  mode: 'draw' | 'erase';
  onLive: (stroke: LiveStroke | null) => void;
}) {
  const { screenToFlowPosition, getViewport, setViewport } = useReactFlow();
  const { optionsStore, nodesStore } = useReactFlowStoreApi();
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());

  // d3-zoom escucha de forma nativa en el contenedor padre: se cortan aquí los
  // eventos que arrastrarían el lienzo. La rueda y el botón central sí pasan.
  useEffect(() => {
    if (!element) return;
    const stop = (event: Event) => {
      if (event instanceof MouseEvent && event.type === 'mousedown' && event.button === 1) return;
      event.stopPropagation();
      if (event.type === 'touchstart') event.preventDefault();
    };
    const types = ['mousedown', 'touchstart', 'click', 'dblclick'];
    for (const type of types) element.addEventListener(type, stop, { passive: false });
    return () => {
      for (const type of types) element.removeEventListener(type, stop);
    };
  }, [element]);

  // Al cambiar de herramienta se descarta el trazo a medias.
  useEffect(
    () => () => {
      gesture.current = null;
      pointers.current.clear();
      onLive(null);
    },
    [mode, onLive],
  );

  const toFlow = (x: number, y: number) => screenToFlowPosition({ x, y }, { snapToGrid: false });

  /** Tarjeta visible más alta bajo un punto del flujo. */
  function cardAt(x: number, y: number): CardOrigin | null {
    const cards = useBoardStore.getState().data?.cards ?? [];
    const { nodeLookup } = nodesStore.getState();
    let found: CardOrigin | null = null;
    let foundZ = -Infinity;
    for (const card of cards) {
      const node = nodeLookup.get(card.id);
      if (node?.hidden) continue;
      const position = node?.internals.positionAbsolute ?? card;
      const width = node?.measured.width ?? CARD_SIZE[card.shape].width;
      const height = node?.measured.height ?? CARD_SIZE[card.shape].height;
      const inside =
        card.shape === 'circle'
          ? ((x - position.x) / (width / 2) - 1) ** 2 + ((y - position.y) / (height / 2) - 1) ** 2 <= 1
          : x >= position.x && x <= position.x + width && y >= position.y && y <= position.y + height;
      const z = node?.internals.z ?? 0;
      if (inside && z >= foundZ) {
        found = { id: card.id, x: position.x, y: position.y };
        foundZ = z;
      }
    }
    return found;
  }

  function erase(from: { x: number; y: number }, to: { x: number; y: number }, removed: Set<ID>) {
    const { data, removeStroke } = useBoardStore.getState();
    if (!data) return;
    const { nodeLookup } = nodesStore.getState();
    const radius = ERASER_RADIUS_PX / getViewport().zoom;
    for (const stroke of data.strokes) {
      if (removed.has(stroke.id)) continue;
      let offset = { x: 0, y: 0 };
      if (stroke.card_id) {
        const position =
          nodeLookup.get(stroke.card_id)?.internals.positionAbsolute ??
          data.cards.find((card) => card.id === stroke.card_id);
        if (!position) continue;
        offset = { x: position.x, y: position.y };
      }
      if (strokeHit(stroke.points, offset, from, to, radius + stroke.width / 2)) {
        removed.add(stroke.id);
        removeStroke(stroke.id);
      }
    }
  }

  /** Desplaza y amplía el lienzo con dos dedos. */
  function pinch(pointerId: number, next: { x: number; y: number }) {
    const entries = [...pointers.current.entries()].slice(0, 2);
    const domNode = optionsStore.getState().domNode;
    if (entries.length < 2 || !domNode || !entries.some(([id]) => id === pointerId)) return;
    const before = entries.map(([, p]) => p);
    const after = entries.map(([id, p]) => (id === pointerId ? next : p));
    const middle = (p: { x: number; y: number }[]) => ({ x: (p[0]!.x + p[1]!.x) / 2, y: (p[0]!.y + p[1]!.y) / 2 });
    const spread = (p: { x: number; y: number }[]) => Math.hypot(p[0]!.x - p[1]!.x, p[0]!.y - p[1]!.y);
    const rect = domNode.getBoundingClientRect();
    const from = middle(before);
    const to = middle(after);
    const view = getViewport();
    const { minZoom, maxZoom } = optionsStore.getState();
    const scale = spread(before) > 0 ? spread(after) / spread(before) : 1;
    const zoom = Math.min(maxZoom, Math.max(minZoom, view.zoom * scale));
    const ratio = zoom / view.zoom;
    void setViewport({
      x: to.x - rect.left - (from.x - rect.left - view.x) * ratio,
      y: to.y - rect.top - (from.y - rect.top - view.y) * ratio,
      zoom,
    });
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    event.stopPropagation();
    if (event.button !== 0) return;
    event.preventDefault();
    const current = gesture.current;
    // Con el lápiz apoyado se ignora la palma.
    if (current?.kind === 'draw' && current.pen && event.pointerType === 'touch') return;
    event.currentTarget.setPointerCapture(event.pointerId);

    if (event.pointerType === 'touch') {
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.current.size > 1) {
        gesture.current = { kind: 'navigate' };
        onLive(null);
        return;
      }
    }
    if (current && current.kind !== 'navigate' && event.pointerType !== 'pen') return;

    const point = toFlow(event.clientX, event.clientY);
    if (mode === 'erase') {
      const removed = new Set<ID>();
      gesture.current = { kind: 'erase', pointerId: event.pointerId, last: point, removed };
      erase(point, point, removed);
      return;
    }
    const { penColor, penWidth } = useBoardStore.getState();
    const pen = event.pointerType === 'pen';
    const stroke: LiveStroke = {
      points: [[point.x, point.y, pen ? event.pressure : 0.5]],
      color: penColor,
      width: penWidth,
    };
    gesture.current = { kind: 'draw', pointerId: event.pointerId, pen, card: cardAt(point.x, point.y), stroke };
    onLive({ ...stroke });
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    event.stopPropagation();
    const current = gesture.current;
    if (!current) return;
    if (current.kind === 'navigate') {
      if (!pointers.current.has(event.pointerId)) return;
      const next = { x: event.clientX, y: event.clientY };
      pinch(event.pointerId, next);
      pointers.current.set(event.pointerId, next);
      return;
    }
    if (current.pointerId !== event.pointerId) return;

    if (current.kind === 'erase') {
      const point = toFlow(event.clientX, event.clientY);
      erase(current.last, point, current.removed);
      current.last = point;
      return;
    }
    const coalesced = event.nativeEvent.getCoalescedEvents?.() ?? [];
    const added = (coalesced.length ? coalesced : [event.nativeEvent]).map((e): StrokePoint => {
      const point = toFlow(e.clientX, e.clientY);
      return [point.x, point.y, current.pen ? e.pressure : 0.5];
    });
    let points = current.stroke.points.concat(added);
    if (points.length > 4000) points = simplify(points, 1 / getViewport().zoom);
    current.stroke = { ...current.stroke, points };
    onLive(current.stroke);
  }

  function finish(event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) {
    event.stopPropagation();
    pointers.current.delete(event.pointerId);
    const current = gesture.current;
    if (!current) return;
    if (current.kind === 'navigate') {
      if (pointers.current.size === 0) gesture.current = null;
      return;
    }
    if (current.pointerId !== event.pointerId) return;
    gesture.current = null;
    if (current.kind !== 'draw') return;
    onLive(null);
    if (cancelled) return;

    const { addStroke, data } = useBoardStore.getState();
    // La tarjeta pudo borrarse mientras se dibujaba.
    const card = data?.cards.some((c) => c.id === current.card?.id) ? current.card : null;
    const points = simplify(current.stroke.points, 1 / getViewport().zoom);
    addStroke({
      card_id: card?.id ?? null,
      points: toStored(points, card?.x ?? 0, card?.y ?? 0),
      color: current.stroke.color,
      width: current.stroke.width,
    });
  }

  return (
    <div
      ref={setElement}
      className={`drawing-overlay drawing-overlay--${mode}`}
      aria-label={mode === 'draw' ? 'Área de dibujo' : 'Área de borrado'}
      role="application"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => finish(event, false)}
      onPointerCancel={(event) => finish(event, true)}
    />
  );
}
