// CONTRATO COMPARTIDO. No cambiar sin coordinar: todos los módulos dependen de él.
// Los nombres en snake_case coinciden 1:1 con las columnas de Supabase.

export type ID = string; // UUID (crypto.randomUUID())

export type CardShape = 'rect' | 'square' | 'sticky' | 'circle';
export type CardColor = 'white' | 'yellow' | 'pink' | 'purple' | 'blue' | 'green' | 'orange';
export type Priority = 'none' | 'low' | 'medium' | 'high';

export interface Tag { name: string; color: CardColor }
export interface ChecklistItem { id: ID; text: string; done: boolean }
export interface Comment { id: ID; text: string; created_at: string }
export interface Attachment { path: string; name: string; size: number; type: string }

export interface Board {
  id: ID;
  name: string;
  created_at: string;
  // owner_id lo rellena la base de datos desde el JWT; el cliente nunca lo envía.
}

export interface List {
  id: ID;
  board_id: ID;
  title: string;
  color: CardColor;
  is_done: boolean;
  position: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Card {
  id: ID;
  board_id: ID;
  list_id: ID | null; // null = suelta en el lienzo ("Sin columna")
  title: string;
  description: string;
  shape: CardShape;
  color: CardColor;
  priority: Priority;
  start_date: string | null; // YYYY-MM-DD
  due_date: string | null; // YYYY-MM-DD
  tags: Tag[];
  assignees: string[]; // nombres libres
  checklist: ChecklistItem[];
  comments: Comment[];
  attachments: Attachment[];
  cover_path: string | null; // path de un adjunto de imagen
  position: number; // orden dentro de la lista (0,1,2...)
  x: number; // posición absoluta en el lienzo
  y: number;
}

export type ConnectorKind = 'relates' | 'blocks';
export type HandleSide = 'top' | 'right' | 'bottom' | 'left';

export interface Connector {
  id: ID;
  board_id: ID;
  source_id: ID; // card
  target_id: ID; // card
  source_handle: HandleSide;
  target_handle: HandleSide;
  kind: ConnectorKind;
  label: string;
}

export type StrokePoint = [x: number, y: number, pressure: number];

export interface Stroke {
  id: ID;
  board_id: ID;
  card_id: ID | null; // si no es null, los puntos son relativos a la esquina de la tarjeta
  points: StrokePoint[];
  color: string; // #rrggbb
  width: number;
}

export interface BoardData {
  board: Board;
  lists: List[];
  cards: Card[];
  connectors: Connector[];
  strokes: Stroke[];
}

export type TableName = 'lists' | 'cards' | 'connectors' | 'strokes';
export interface TableRows {
  lists: List;
  cards: Card;
  connectors: Connector;
  strokes: Stroke;
}

// Persistencia. Todos los métodos rechazan la promesa si fallan.
export interface Repo {
  listBoards(): Promise<Board[]>; // más recientes primero
  createBoard(name: string): Promise<Board>; // crea además listas "Pendiente", "En ejecución", "En piso de venta" (is_done)
  deleteBoard(boardId: ID): Promise<void>; // borra también sus imágenes
  renameBoard(boardId: ID, name: string): Promise<void>;
  loadBoard(boardId: ID): Promise<BoardData>;
  upsert<T extends TableName>(table: T, rows: TableRows[T][]): Promise<void>;
  remove(table: TableName, ids: ID[]): Promise<void>;
  uploadImage(boardId: ID, cardId: ID, file: File): Promise<Attachment>; // valida tipo y <= 5 MB
  getImageUrl(path: string): Promise<string>;
}

export type ViewMode = 'canvas' | 'board';
export type Tool = 'select' | 'card' | 'frame' | 'draw' | 'erase';
export type SaveState = 'saved' | 'saving' | 'error';

export interface BoardStore {
  status: 'idle' | 'loading' | 'ready' | 'error';
  saveState: SaveState;
  error: string | null;
  data: BoardData | null;
  repo: Repo | null;

  view: ViewMode;
  tool: Tool;
  penColor: string;
  penWidth: number;
  openCardId: ID | null;
  searchOpen: boolean;
  focusRequest: { cardId: ID; nonce: number } | null; // el lienzo centra esa tarjeta
  celebration: number; // aumenta cuando una tarjeta entra en una lista is_done
  canUndo: boolean;
  canRedo: boolean;

  load(repo: Repo, boardId: ID): Promise<void>;
  close(): Promise<void>; // guarda pendientes y limpia
  flush(): Promise<void>; // guarda ya; sirve también para reintentar
  renameBoard(name: string): void;

  addList(partial?: Partial<Omit<List, 'id' | 'board_id'>>): ID;
  updateList(id: ID, patch: Partial<Omit<List, 'id' | 'board_id'>>): void;
  removeList(id: ID): void; // sus tarjetas quedan con list_id null
  moveListOnCanvas(id: ID, x: number, y: number): void; // arrastra también sus tarjetas

  addCard(partial?: Partial<Omit<Card, 'id' | 'board_id'>>): ID; // con list_id y sin x/y, se coloca dentro del marco
  updateCard(id: ID, patch: Partial<Omit<Card, 'id' | 'board_id'>>): void;
  removeCard(id: ID): void; // borra sus conectores y trazos
  duplicateCard(id: ID): ID | null;
  moveCardToList(id: ID, listId: ID | null, index?: number): void; // usado por la vista Tablero y el modal
  moveCardOnCanvas(id: ID, x: number, y: number): void; // la lista se decide por el marco bajo el centro

  addConnector(c: Pick<Connector, 'source_id' | 'target_id' | 'source_handle' | 'target_handle'>): void;
  updateConnector(id: ID, patch: Partial<Pick<Connector, 'kind' | 'label'>>): void;
  removeConnector(id: ID): void;

  addStroke(s: Omit<Stroke, 'id' | 'board_id'>): void;
  removeStroke(id: ID): void;

  undo(): void;
  redo(): void;

  setView(view: ViewMode): void;
  setTool(tool: Tool): void;
  setPen(pen: { color?: string; width?: number }): void;
  openCard(id: ID | null): void;
  setSearchOpen(open: boolean): void;
  focusCard(id: ID): void; // cambia a vista lienzo y pide centrar
}
