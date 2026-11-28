// Repositorio sobre Supabase. La seguridad la imponen las políticas RLS.
import { createClient } from '@supabase/supabase-js';
import { supabaseKey, supabaseUrl } from '../config';
import type { Board, Card, Connector, ID, List, Repo, Stroke, TableName, TableRows } from '../types';
import { boardName, defaultLists } from './common';
import { imagePath, validateImage } from './images';

const BUCKET = 'attachments';
const PAGE_SIZE = 1000;
const WRITE_CHUNK = 500;
const ID_CHUNK = 100; // los ids viajan en la URL
const SIGNED_URL_SECONDS = 3600;
const URL_CACHE_MS = (SIGNED_URL_SECONDS - 300) * 1000; // caduca 5 min antes que la URL

const BOARD_COLUMNS = 'id,name,created_at';

// Solo estas columnas se leen y se envían; así owner_id nunca sale del cliente.
// El tipo obliga a que no falte ninguna columna del contrato.
const COLUMNS: { [T in TableName]: Record<keyof TableRows[T], true> } = {
  lists: {
    id: true, board_id: true, title: true, color: true, is_done: true,
    position: true, x: true, y: true, width: true, height: true,
  },
  cards: {
    id: true, board_id: true, list_id: true, title: true, description: true, shape: true,
    color: true, priority: true, start_date: true, due_date: true, tags: true, assignees: true,
    checklist: true, comments: true, attachments: true, cover_path: true, position: true,
    x: true, y: true,
  },
  connectors: {
    id: true, board_id: true, source_id: true, target_id: true, source_handle: true,
    target_handle: true, kind: true, label: true,
  },
  strokes: { id: true, board_id: true, card_id: true, points: true, color: true, width: true },
};

function fail(message: string, error: { message: string }): Error {
  return new Error(`${message} Detalle: ${error.message}`);
}

function chunks<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
  return result;
}

function pick<T extends TableName>(table: T, row: TableRows[T]): Record<string, unknown> {
  const keys = Object.keys(COLUMNS[table]) as (keyof TableRows[T] & string)[];
  return Object.fromEntries(keys.map(key => [key, row[key]]));
}

export function createSupabaseRepo(userId: string, getToken: () => Promise<string | null>): Repo {
  const client = createClient(supabaseUrl, supabaseKey, { accessToken: () => getToken() });
  const urls = new Map<string, { url: Promise<string>; expires: number }>();

  async function fetchRows<R>(table: TableName, boardId: ID, sortByPosition: boolean): Promise<R[]> {
    const rows: R[] = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      let query = client.from(table).select(Object.keys(COLUMNS[table]).join(',')).eq('board_id', boardId);
      if (sortByPosition) query = query.order('position');
      // El orden por id desempata y mantiene estable la paginación.
      const { data, error } = await query.order('id').range(from, from + PAGE_SIZE - 1);
      if (error) throw fail('No se pudo cargar el tablero.', error);
      const page = data as unknown as R[];
      rows.push(...page);
      if (page.length < PAGE_SIZE) return rows;
    }
  }

  // Devuelve las rutas de todos los archivos bajo una carpeta, incluidas las subcarpetas.
  async function listFiles(folder: string): Promise<string[]> {
    const files: string[] = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await client.storage.from(BUCKET).list(folder, { limit: PAGE_SIZE, offset });
      if (error) throw fail('No se pudieron listar las imágenes del tablero.', error);
      for (const entry of data) {
        const path = `${folder}/${entry.name}`;
        // Las carpetas no tienen id.
        if (entry.id === null) files.push(...(await listFiles(path)));
        else files.push(path);
      }
      if (data.length < PAGE_SIZE) return files;
    }
  }

  return {
    async listBoards() {
      const boards: Board[] = [];
      for (let from = 0; ; from += PAGE_SIZE) {
        const { data, error } = await client
          .from('boards')
          .select(BOARD_COLUMNS)
          .order('created_at', { ascending: false })
          .order('id')
          .range(from, from + PAGE_SIZE - 1);
        if (error) throw fail('No se pudieron cargar los tableros.', error);
        const page = data as unknown as Board[];
        boards.push(...page);
        if (page.length < PAGE_SIZE) return boards;
      }
    },

    async createBoard(name) {
      const { data, error } = await client
        .from('boards')
        .insert({ id: crypto.randomUUID(), name: boardName(name) })
        .select(BOARD_COLUMNS)
        .single();
      if (error) throw fail('No se pudo crear el tablero.', error);
      const board = data as unknown as Board;
      const { error: listsError } = await client.from('lists').insert(defaultLists(board.id));
      if (listsError) {
        // No dejar un tablero a medias.
        await client.from('boards').delete().eq('id', board.id);
        throw fail('No se pudo crear el tablero.', listsError);
      }
      return board;
    },

    async deleteBoard(boardId) {
      // Primero se listan todas: borrar mientras se pagina desplazaría los resultados.
      const files = await listFiles(`${userId}/${boardId}`);
      for (const batch of chunks(files, PAGE_SIZE)) {
        const { error } = await client.storage.from(BUCKET).remove(batch);
        if (error) throw fail('No se pudieron eliminar las imágenes del tablero.', error);
        for (const path of batch) urls.delete(path);
      }
      const { error } = await client.from('boards').delete().eq('id', boardId);
      if (error) throw fail('No se pudo eliminar el tablero.', error);
    },

    async renameBoard(boardId, name) {
      const { data, error } = await client
        .from('boards')
        .update({ name: boardName(name) })
        .eq('id', boardId)
        .select('id');
      if (error) throw fail('No se pudo cambiar el nombre del tablero.', error);
      if (data.length === 0) throw new Error('No se encontró el tablero.');
    },

    async loadBoard(boardId) {
      const { data, error } = await client.from('boards').select(BOARD_COLUMNS).eq('id', boardId).maybeSingle();
      if (error) throw fail('No se pudo cargar el tablero.', error);
      if (!data) throw new Error('No se encontró el tablero.');
      const [lists, cards, connectors, strokes] = await Promise.all([
        fetchRows<List>('lists', boardId, true),
        fetchRows<Card>('cards', boardId, true),
        fetchRows<Connector>('connectors', boardId, false),
        fetchRows<Stroke>('strokes', boardId, false),
      ]);
      return { board: data as unknown as Board, lists, cards, connectors, strokes };
    },

    async upsert<T extends TableName>(table: T, rows: TableRows[T][]) {
      for (const batch of chunks(rows, WRITE_CHUNK)) {
        const { error } = await client.from(table).upsert(batch.map(row => pick(table, row)));
        if (error) throw fail('No se pudieron guardar los cambios.', error);
      }
    },

    async remove(table, ids) {
      for (const batch of chunks(ids, ID_CHUNK)) {
        const { error } = await client.from(table).delete().in('id', batch);
        if (error) throw fail('No se pudieron eliminar los elementos.', error);
      }
    },

    async uploadImage(boardId, cardId, file) {
      const ext = validateImage(file);
      const path = imagePath(userId, boardId, cardId, ext);
      const { error } = await client.storage.from(BUCKET).upload(path, file, { contentType: file.type });
      if (error) throw fail('No se pudo subir la imagen.', error);
      return { path, name: file.name, size: file.size, type: file.type };
    },

    getImageUrl(path) {
      const cached = urls.get(path);
      if (cached && cached.expires > Date.now()) return cached.url;
      const url = (async () => {
        const { data, error } = await client.storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
        if (error) throw fail('No se pudo obtener la imagen.', error);
        return data.signedUrl;
      })();
      urls.set(path, { url, expires: Date.now() + URL_CACHE_MS });
      // Un fallo no se guarda en caché.
      url.catch(() => {
        if (urls.get(path)?.url === url) urls.delete(path);
      });
      return url;
    },
  };
}
