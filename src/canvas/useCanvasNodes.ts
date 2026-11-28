// Estado controlado de nodos: derivado del store, local durante el arrastre y guardado al soltar.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { OnNodeDrag, OnNodesChange } from '@xyflow/react';
import { useBoardStore } from '../store/boardStore';
import type { Card, ID, List } from '../types';
import { deriveNodes, type CanvasNode } from './model';

const NO_LISTS: List[] = [];
const NO_CARDS: Card[] = [];
const BOUNCE_MS = 450;

interface Drag {
  dragged: Set<ID>;
  // Tarjetas que siguen a un marco arrastrado, con su desplazamiento respecto a él.
  followers: Map<ID, { frameId: ID; dx: number; dy: number }>;
}

function follow(nodes: CanvasNode[], drag: Drag): CanvasNode[] {
  if (drag.followers.size === 0) return nodes;
  const byId = new Map(nodes.map(node => [node.id, node]));
  return nodes.map(node => {
    const link = drag.followers.get(node.id);
    const frame = link && byId.get(link.frameId);
    if (!link || !frame) return node;
    const x = frame.position.x + link.dx;
    const y = frame.position.y + link.dy;
    return x === node.position.x && y === node.position.y ? node : { ...node, position: { x, y } };
  });
}

// Escribe en el store las posiciones nuevas. Los marcos primero: mueven también sus tarjetas.
function commitPositions(moved: CanvasNode[]) {
  const ordered = [...moved].sort((a, b) => Number(a.type === 'card') - Number(b.type === 'card'));
  for (const node of ordered) {
    const { data, moveCardOnCanvas, moveListOnCanvas } = useBoardStore.getState();
    const rows = node.type === 'frame' ? data?.lists : data?.cards;
    const row = rows?.find(r => r.id === node.id);
    if (!row || (row.x === node.position.x && row.y === node.position.y)) continue;
    const x = Math.round(node.position.x);
    const y = Math.round(node.position.y);
    if (node.type === 'frame') moveListOnCanvas(node.id, x, y);
    else moveCardOnCanvas(node.id, x, y);
  }
}

export function useCanvasNodes() {
  const lists = useBoardStore(s => s.data?.lists ?? NO_LISTS);
  const cards = useBoardStore(s => s.data?.cards ?? NO_CARDS);
  const [nodes, setNodes] = useState<CanvasNode[]>(() => deriveNodes(lists, cards, []));
  const [revision, setRevision] = useState(0);
  const [dropped, setDropped] = useState<ReadonlySet<ID>>(() => new Set());
  const nodesRef = useRef(nodes);
  const dragRef = useRef<Drag | null>(null);

  useLayoutEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  useLayoutEffect(() => {
    setNodes(previous => {
      const next = deriveNodes(lists, cards, previous);
      const drag = dragRef.current;
      if (!drag) return next;
      // Un cambio del store a mitad de arrastre no debe devolver los nodos a su sitio.
      const before = new Map(previous.map(node => [node.id, node]));
      return next.map(node => {
        const old = before.get(node.id);
        return old && (drag.dragged.has(node.id) || drag.followers.has(node.id))
          ? { ...node, position: old.position }
          : node;
      });
    });
  }, [lists, cards, revision]);

  useEffect(() => {
    if (dropped.size === 0) return;
    const timer = window.setTimeout(() => setDropped(new Set()), BOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [dropped]);

  const finishDrag = useCallback((final?: CanvasNode[]) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    const moved = final ?? nodesRef.current.filter(node => drag.dragged.has(node.id));
    commitPositions(moved);
    setDropped(new Set(drag.dragged));
    setRevision(r => r + 1);
  }, []);

  const onNodesChange = useCallback<OnNodesChange<CanvasNode>>(changes => {
    setNodes(previous => {
      const next = changes.applyTo(previous);
      return dragRef.current ? follow(next, dragRef.current) : next;
    });
    // Si el gesto se cancela (p. ej. al pellizcar), React Flow no llama a onNodeDragStop.
    const ended = changes.getByType('position').some(
      change => change.dragging === false && dragRef.current?.dragged.has(change.id),
    );
    if (ended) window.setTimeout(() => finishDrag(), 0);
  }, [finishDrag]);

  const onNodeDragStart = useCallback<OnNodeDrag<CanvasNode>>((_event, _node, draggedNodes) => {
    const dragged = new Set(draggedNodes.map(node => node.id));
    const followers: Drag['followers'] = new Map();
    for (const frame of nodesRef.current) {
      if (frame.type !== 'frame' || !dragged.has(frame.id)) continue;
      for (const node of nodesRef.current) {
        if (node.type !== 'card' || dragged.has(node.id) || node.data.card.list_id !== frame.id) continue;
        followers.set(node.id, {
          frameId: frame.id,
          dx: node.position.x - frame.position.x,
          dy: node.position.y - frame.position.y,
        });
      }
    }
    dragRef.current = { dragged, followers };
  }, []);

  const onNodeDragStop = useCallback<OnNodeDrag<CanvasNode>>(
    (_event, _node, draggedNodes) => finishDrag(draggedNodes),
    [finishDrag],
  );

  // Mover con las flechas del teclado no pasa por los eventos de arrastre.
  const commitSelected = useCallback(() => {
    if (dragRef.current) return;
    commitPositions(nodesRef.current.filter(node => node.selected));
    setRevision(r => r + 1);
  }, []);

  return {
    nodes, setNodes, nodesRef, dropped,
    onNodesChange, onNodeDragStart, onNodeDragStop, commitSelected,
  };
}
