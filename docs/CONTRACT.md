# Contrato entre módulos

App Kanban estilo Figma/FigJam: React 19 + Vite + TypeScript estricto. Idioma de la interfaz: español.
Tipos: `src/types.ts`. Geometría: `src/lib/layout.ts`. Config: `src/config.ts`. Tema: `src/styles/theme.css`.
Esos archivos ya existen y **no se modifican**.

## Reglas para quien escribe código
- Escribe SOLO los archivos de tu área (tabla de abajo). No instales paquetes, no ejecutes git,
  no ejecutes build/test/servidores: el orquestador compila y prueba al final.
- Dependencias disponibles: react, react-dom, @clerk/react, @supabase/supabase-js, @xyflow/react,
  perfect-freehand, zustand, @dnd-kit/{core,sortable,utilities}, canvas-confetti, vitest.
  Las versiones son recientes: antes de usar una API, confírmala en los `.d.ts` de `node_modules`.
- Exports con nombre. Cada módulo importa su propio CSS. Sin `any`, sin `dangerouslySetInnerHTML`,
  sin librerías de iconos (usa SVG inline o caracteres).
- Accesible: botones reales, `aria-label`, teclado, no depender solo del color.

## Propietarios y exports obligatorios
| Área | Archivos | Exporta |
|---|---|---|
| base de datos | `supabase/**`, `docs/SETUP.md` | SQL y guía |
| datos | `src/data/**` | `createRepo(opts: { userId: string; getToken: () => Promise<string \| null> }): Repo` en `src/data/repo.ts` |
| store | `src/store/**` | `useBoardStore` (hook zustand de tipo `BoardStore`) en `src/store/boardStore.ts` |
| app | `src/main.tsx`, `src/App.tsx`, `src/auth/**`, `src/pages/**` | arranque, login, lista de tableros, página de tablero |
| lienzo | `src/canvas/**` | `CanvasView` en `src/canvas/CanvasView.tsx` (sin props) |
| dibujo | `src/drawing/**` | `DrawingLayer` en `DrawingLayer.tsx` y `Toolbar` en `Toolbar.tsx` (sin props) |
| tarjetas/kanban | `src/cards/CardPreview.tsx` (+css), `src/kanban/**`, `src/search/**` | `CardPreview({ card, done }: { card: Card; done: boolean })`, `KanbanView`, `SearchPalette` (sin props) |
| modal | `src/modal/**`, `src/cards/AttachmentImage.tsx` | `CardModal` (sin props), `AttachmentImage({ path, alt, className }: { path: string; alt: string; className?: string })` |
| despliegue | `netlify.toml`, `.github/**`, `README.md` | CI, seguridad, Netlify |

## Integración
- Todo componente lee y escribe con `useBoardStore` (selectores). Nadie llama al repo para datos del
  tablero; excepciones: imágenes (`repo.uploadImage`, `repo.getImageUrl`) y la lista de tableros.
- `BoardPage` renderiza: cabecera (nombre, cambio Lienzo/Tablero, estado de guardado, deshacer/rehacer,
  buscar), `CanvasView` o `KanbanView` según `view`, y siempre `CardModal` y `SearchPalette`
  (ambos devuelven null si están cerrados). Lanza confeti cuando `celebration` aumenta.
- `SearchPalette` registra Ctrl/Cmd+K. `BoardPage` registra Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y.
  `Toolbar` registra V (select), N (card), F (frame), D (draw), E (erase), Escape (select).
  Todos los atajos se ignoran si el foco está en input/textarea/select/contenteditable o hay un modal abierto
  (`openCardId` o `searchOpen`).
- `CanvasView` ocupa el 100% de su contenedor, envuelve en `ReactFlowProvider`, y renderiza
  `<DrawingLayer />` y `<Toolbar />` como hijos de `<ReactFlow>` (pueden usar hooks de React Flow).
  Mapeo tool: `card` = clic en el fondo crea tarjeta (y vuelve a select); `frame` = clic crea marco;
  doble clic en el fondo crea tarjeta. `draw`/`erase` los gestiona `DrawingLayer`.
- Handles de tarjeta con ids `top|right|bottom|left`, `connectionMode` loose.
- Imágenes: ruta `${userId}/${boardId}/${cardId}/${uuid}.${ext}`, bucket privado `attachments`,
  solo image/png, jpeg, gif, webp, máximo 5 MB. Quitar un adjunto no borra el archivo (permite deshacer);
  se borra al eliminar el tablero.
