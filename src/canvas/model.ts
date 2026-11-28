// Nodos y conectores de React Flow derivados de las filas del store.
import { MarkerType, type Edge, type Node } from '@xyflow/react';
import { CARD_SIZE, FRAME } from '../lib/layout';
import type { Card, Connector, HandleSide, ID, List } from '../types';

export type CardNodeType = Node<{ card: Card; done: boolean }, 'card'>;
export type FrameNodeType = Node<{ list: List; count: number }, 'frame'>;
export type CanvasNode = CardNodeType | FrameNodeType;
export type ConnectorEdgeType = Edge<{ connector: Connector }, 'connector'>;

export const BLOCKS_COLOR = '#d92d20';

export function isHandleSide(value: string | null | undefined): value is HandleSide {
  return value === 'top' || value === 'right' || value === 'bottom' || value === 'left';
}

// Reutiliza el nodo anterior si nada cambió y conserva selección y medidas.
export function deriveNodes(lists: List[], cards: Card[], previous: CanvasNode[]): CanvasNode[] {
  const before = new Map(previous.map(node => [node.id, node]));
  const counts = new Map<ID, number>();
  for (const card of cards) {
    if (card.list_id) counts.set(card.list_id, (counts.get(card.list_id) ?? 0) + 1);
  }
  const doneLists = new Set(lists.filter(l => l.is_done).map(l => l.id));

  const frames = [...lists].sort((a, b) => a.position - b.position).map((list): FrameNodeType => {
    const old = before.get(list.id);
    const prev = old?.type === 'frame' ? old : undefined;
    const count = counts.get(list.id) ?? 0;
    if (
      prev && prev.data.list === list && prev.data.count === count &&
      prev.position.x === list.x && prev.position.y === list.y &&
      prev.width === list.width && prev.height === list.height
    ) return prev;
    return {
      ...prev,
      id: list.id,
      type: 'frame',
      position: { x: list.x, y: list.y },
      width: list.width,
      height: list.height,
      measured: prev?.measured && prev.width === list.width && prev.height === list.height
        ? prev.measured
        : { width: list.width, height: list.height },
      data: { list, count },
      zIndex: -1,
      // El cuerpo del marco deja pasar los gestos al lienzo: se arrastra por la cabecera.
      dragHandle: '.cv-frame__header',
      style: { pointerEvents: 'none' },
      ariaLabel: `Lista ${list.title || 'sin título'}, ${count} tarjetas${list.is_done ? ', terminada' : ''}`,
    };
  });

  const cardNodes = cards.map((card): CardNodeType => {
    const old = before.get(card.id);
    const prev = old?.type === 'card' ? old : undefined;
    const done = card.list_id !== null && doneLists.has(card.list_id);
    if (
      prev && prev.data.card === card && prev.data.done === done &&
      prev.position.x === card.x && prev.position.y === card.y
    ) return prev;
    const size = CARD_SIZE[card.shape];
    return {
      ...prev,
      id: card.id,
      type: 'card',
      position: { x: card.x, y: card.y },
      width: size.width,
      height: size.height,
      measured: prev?.measured && prev.width === size.width && prev.height === size.height
        ? prev.measured
        : { ...size },
      data: { card, done },
      zIndex: 1,
      ariaLabel: `Tarjeta ${card.title || 'sin título'}${done ? ', terminada' : ''}. Intro para abrir`,
    };
  });

  return [...frames, ...cardNodes];
}

export function deriveEdges(connectors: Connector[], previous: ConnectorEdgeType[]): ConnectorEdgeType[] {
  const before = new Map(previous.map(edge => [edge.id, edge]));
  return connectors.map(connector => {
    const prev = before.get(connector.id);
    if (prev?.data?.connector === connector) return prev;
    const blocks = connector.kind === 'blocks';
    return {
      id: connector.id,
      type: 'connector',
      source: connector.source_id,
      target: connector.target_id,
      sourceHandle: connector.source_handle,
      targetHandle: connector.target_handle,
      selected: prev?.selected ?? false,
      data: { connector },
      markerEnd: blocks ? { type: MarkerType.ArrowClosed, color: BLOCKS_COLOR, width: 20, height: 20 } : undefined,
      interactionWidth: 28,
      ariaLabel: `Conector: ${blocks ? 'bloquea' : 'relaciona'}${connector.label ? `, ${connector.label}` : ''}`,
    };
  });
}

export const MIN_FRAME = { width: 260, height: Math.max(200, FRAME.header * 3) };
