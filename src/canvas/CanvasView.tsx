import {
  useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import {
  Background, BackgroundVariant, ConnectionMode, Controls, MiniMap, ReactFlow, ReactFlowProvider,
  useReactFlow, useViewportStore,
  type Connection, type EdgeTypes, type IsValidConnection, type NodeMouseHandler, type NodeTypes,
  type OnEdgesChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { DrawingLayer } from '../drawing/DrawingLayer';
import { Toolbar } from '../drawing/Toolbar';
import { CARD_SIZE, FRAME, listAt } from '../lib/layout';
import { useBoardStore } from '../store/boardStore';
import type { BoardStore, Connector, ID } from '../types';
import { CardNode } from './CardNode';
import { ConnectorEdge } from './ConnectorEdge';
import { FrameNode } from './FrameNode';
import { deriveEdges, isHandleSide, type CanvasNode, type ConnectorEdgeType } from './model';
import { useCanvasNodes } from './useCanvasNodes';
import './canvas.css';

const nodeTypes: NodeTypes = { card: CardNode, frame: FrameNode };
const edgeTypes: EdgeTypes = { connector: ConnectorEdge };
const NO_CONNECTORS: Connector[] = [];

const FAR_ZOOM = 0.45;
const DOUBLE_TAP_MS = 350;
const DOUBLE_TAP_DISTANCE = 30;
const HIGHLIGHT_MS = 2000;

// Peticiones de centrado ya atendidas: sobreviven al cambiar entre Lienzo y Tablero.
const handledFocus = new WeakSet<NonNullable<BoardStore['focusRequest']>>();

const ARIA_LABELS = {
  'controls.ariaLabel': 'Controles del lienzo',
  'controls.zoomIn.ariaLabel': 'Acercar',
  'controls.zoomOut.ariaLabel': 'Alejar',
  'controls.fitView.ariaLabel': 'Ajustar a la vista',
  'minimap.ariaLabel': 'Minimapa',
};

function isTyping(target: EventTarget | null): boolean {
  return target instanceof Element &&
    target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])') !== null;
}

function createCardAt(x: number, y: number) {
  const { data, addCard } = useBoardStore.getState();
  if (!data) return;
  const size = CARD_SIZE.rect;
  const spot = { x: Math.round(x - size.width / 2), y: Math.round(y - size.height / 2), shape: 'rect' as const };
  addCard({ ...spot, list_id: listAt(data.lists, spot)?.id ?? null });
}

function createFrameAt(x: number, y: number) {
  useBoardStore.getState().addList({
    x: Math.round(x - FRAME.width / 2),
    y: Math.round(y - FRAME.header / 2),
    width: FRAME.width,
    height: FRAME.height,
  });
}

function Flow() {
  const tool = useBoardStore(s => s.tool);
  const connectors = useBoardStore(s => s.data?.connectors ?? NO_CONNECTORS);
  const focusRequest = useBoardStore(s => s.focusRequest);
  const far = useViewportStore(s => s.transform[2] < FAR_ZOOM);
  const { screenToFlowPosition, setCenter, getZoom } = useReactFlow<CanvasNode, ConnectorEdgeType>();
  const {
    nodes, setNodes, nodesRef, dropped,
    onNodesChange, onNodeDragStart, onNodeDragStop, commitSelected,
  } = useCanvasNodes();
  const editable = tool !== 'draw' && tool !== 'erase';

  const [edges, setEdges] = useState<ConnectorEdgeType[]>(() => deriveEdges(connectors, []));
  const edgesRef = useRef(edges);
  useLayoutEffect(() => {
    edgesRef.current = edges;
  }, [edges]);
  useLayoutEffect(() => {
    setEdges(previous => deriveEdges(connectors, previous));
  }, [connectors]);

  const onEdgesChange = useCallback<OnEdgesChange<ConnectorEdgeType>>(
    changes => setEdges(previous => changes.applyTo(previous)),
    [],
  );

  const onConnect = useCallback((c: Connection) => {
    if (c.source === c.target || !isHandleSide(c.sourceHandle) || !isHandleSide(c.targetHandle)) return;
    useBoardStore.getState().addConnector({
      source_id: c.source,
      target_id: c.target,
      source_handle: c.sourceHandle,
      target_handle: c.targetHandle,
    });
  }, []);

  const isValidConnection = useCallback<IsValidConnection<ConnectorEdgeType>>(c => {
    if (c.source === c.target) return false;
    // El store admite un solo conector por par origen-destino.
    return !useBoardStore.getState().data?.connectors.some(
      existing => existing.source_id === c.source && existing.target_id === c.target,
    );
  }, []);

  const onNodeClick = useCallback<NodeMouseHandler<CanvasNode>>((event, node) => {
    if (node.type !== 'card' || !editable) return;
    if (event.shiftKey || event.ctrlKey || event.metaKey) return; // selección múltiple
    if (event.target instanceof Element && event.target.closest('.react-flow__handle')) return;
    useBoardStore.getState().openCard(node.id);
  }, [editable]);

  // El doble clic se detecta aquí para que funcione igual con ratón y con doble toque.
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null);

  const onPaneClick = useCallback((event: ReactMouseEvent) => {
    // Confirma el título o la etiqueta que se estuviera editando.
    if (isTyping(document.activeElement) && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (!editable) return;
    const point = screenToFlowPosition({ x: event.clientX, y: event.clientY });

    if (tool === 'card' || tool === 'frame') {
      if (tool === 'card') createCardAt(point.x, point.y);
      else createFrameAt(point.x, point.y);
      lastTap.current = null;
      useBoardStore.getState().setTool('select');
      return;
    }

    const now = Date.now();
    const previous = lastTap.current;
    if (
      previous && now - previous.time <= DOUBLE_TAP_MS &&
      Math.hypot(event.clientX - previous.x, event.clientY - previous.y) <= DOUBLE_TAP_DISTANCE
    ) {
      lastTap.current = null;
      createCardAt(point.x, point.y);
      return;
    }
    lastTap.current = { time: now, x: event.clientX, y: event.clientY };
  }, [editable, tool, screenToFlowPosition]);

  // Supr borra la selección; Intro abre la tarjeta enfocada.
  useEffect(() => {
    if (!editable) return;
    const blocked = (event: KeyboardEvent) => {
      const { openCardId, searchOpen } = useBoardStore.getState();
      return openCardId !== null || searchOpen || event.defaultPrevented || isTyping(event.target);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (blocked(event) || event.repeat) return;

      if (event.key === 'Enter') {
        const target = event.target;
        if (target instanceof HTMLElement && target.classList.contains('react-flow__node-card') && target.dataset.id) {
          event.preventDefault();
          useBoardStore.getState().openCard(target.dataset.id);
        }
        return;
      }

      if (event.key !== 'Delete' && event.key !== 'Backspace') return;
      const selected = nodesRef.current.filter(node => node.selected);
      const selectedEdges = edgesRef.current.filter(edge => edge.selected);
      if (selected.length === 0 && selectedEdges.length === 0) return;
      event.preventDefault();

      const cardIds = new Set<ID>(selected.filter(n => n.type === 'card').map(n => n.id));
      const listIds = selected.filter(n => n.type === 'frame').map(n => n.id);
      if (selected.length > 0) {
        const parts: string[] = [];
        if (cardIds.size > 0) parts.push(cardIds.size === 1 ? '1 tarjeta' : `${cardIds.size} tarjetas`);
        if (listIds.length > 0) {
          parts.push(listIds.length === 1 ? '1 lista (sus tarjetas quedarán sueltas)' : `${listIds.length} listas (sus tarjetas quedarán sueltas)`);
        }
        if (!window.confirm(`¿Eliminar ${parts.join(' y ')}?`)) return;
      }

      const { removeConnector, removeCard, removeList } = useBoardStore.getState();
      // Los conectores de una tarjeta borrada ya los elimina removeCard.
      for (const edge of selectedEdges) {
        if (!cardIds.has(edge.source) && !cardIds.has(edge.target)) removeConnector(edge.id);
      }
      cardIds.forEach(id => removeCard(id));
      listIds.forEach(id => removeList(id));
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (!event.key.startsWith('Arrow') || blocked(event)) return;
      if (event.target instanceof Element && event.target.closest('.react-flow__node, .react-flow__nodesselection')) {
        commitSelected();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [editable, nodesRef, commitSelected]);

  // Centrar y resaltar la tarjeta pedida (búsqueda, modal...).
  const [ready, setReady] = useState(false);
  const [highlight, setHighlight] = useState<ID | null>(null);
  const [fitOnMount] = useState(() => {
    const request = useBoardStore.getState().focusRequest;
    return !request || handledFocus.has(request);
  });

  useEffect(() => {
    if (!ready || !focusRequest || handledFocus.has(focusRequest)) return;
    const card = useBoardStore.getState().data?.cards.find(c => c.id === focusRequest.cardId);
    if (!card) return;
    handledFocus.add(focusRequest);
    const size = CARD_SIZE[card.shape];
    void setCenter(card.x + size.width / 2, card.y + size.height / 2, {
      zoom: Math.max(getZoom(), 1),
      duration: 600,
    });
    setNodes(previous => previous.map(node => ({ ...node, selected: node.id === card.id })));
    setHighlight(card.id);
  }, [ready, focusRequest, setCenter, getZoom, setNodes]);

  useEffect(() => {
    if (!highlight) return;
    const timer = window.setTimeout(() => setHighlight(null), HIGHLIGHT_MS);
    return () => window.clearTimeout(timer);
  }, [highlight, focusRequest]);

  const shownNodes = useMemo(() => nodes.map((node): CanvasNode => {
    const bounce = dropped.has(node.id);
    const marked = highlight === node.id;
    const lifted = node.type === 'card' && node.dragging === true;
    if (!bounce && !marked && !lifted) return node;
    const className = [bounce ? 'cv-dropped' : '', marked ? 'cv-highlight' : ''].join(' ').trim();
    return { ...node, className, zIndex: lifted ? 1000 : node.zIndex };
  }), [nodes, dropped, highlight]);

  return (
    <ReactFlow<CanvasNode, ConnectorEdgeType>
      className={`cv cv--tool-${tool}${far ? ' cv--far' : ''}`}
      nodes={shownNodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      onInit={() => setReady(true)}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onNodeDragStart={onNodeDragStart}
      onNodeDragStop={onNodeDragStop}
      onNodeClick={onNodeClick}
      onPaneClick={onPaneClick}
      onConnect={onConnect}
      isValidConnection={isValidConnection}
      connectionMode={ConnectionMode.Loose}
      connectionRadius={32}
      connectionLineStyle={{ stroke: 'var(--accent)', strokeWidth: 2 }}
      edgesReconnectable={false}
      deleteKeyCode={null}
      selectionKeyCode={editable ? 'Shift' : null}
      panOnDrag={editable}
      nodesDraggable={editable}
      nodesConnectable={editable}
      elementsSelectable={editable}
      nodesFocusable={editable}
      edgesFocusable={editable}
      elevateNodesOnSelect={false}
      nodeDragThreshold={5}
      paneDragThreshold={5}
      zoomOnDoubleClick={false}
      minZoom={0.08}
      maxZoom={4}
      fitView={fitOnMount}
      fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
      forceColorMode="light"
      ariaLabelConfig={ARIA_LABELS}
    >
      <Background variant={BackgroundVariant.Dots} gap={20} size={1.5} color="var(--dot)" bgColor="var(--bg)" />
      <MiniMap<CanvasNode>
        position="bottom-right"
        pannable
        zoomable
        style={{ width: 180, height: 120 }}
        nodeColor={node => node.type === 'frame'
          ? 'rgb(0 0 0 / 8%)'
          : node.type === 'card' ? `var(--c-${node.data.card.color})` : 'var(--surface-2)'}
        nodeStrokeColor={node => node.type === 'card' ? 'var(--muted)' : 'transparent'}
      />
      <Controls position="bottom-left" showInteractive={false} fitViewOptions={{ padding: 0.15, duration: 400 }} />
      <DrawingLayer />
      <Toolbar />
    </ReactFlow>
  );
}

export function CanvasView() {
  return (
    <div className="cv-root">
      <ReactFlowProvider>
        <Flow />
      </ReactFlowProvider>
    </div>
  );
}
