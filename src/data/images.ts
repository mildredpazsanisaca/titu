// Validación y rutas de imágenes adjuntas (sin dependencias del entorno).
import type { ID } from '../types';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const EXTENSIONS: ReadonlyMap<string, string> = new Map([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/gif', 'gif'],
  ['image/webp', 'webp'],
]);

// Lanza un Error si la imagen no es válida; devuelve la extensión según el tipo MIME.
export function validateImage(file: Pick<File, 'type' | 'size'>): string {
  const ext = EXTENSIONS.get(file.type);
  if (!ext) throw new Error('Formato no permitido. Usa una imagen PNG, JPG, GIF o WEBP.');
  if (file.size === 0) throw new Error('El archivo está vacío.');
  if (file.size > MAX_IMAGE_BYTES) throw new Error('La imagen supera el máximo de 5 MB.');
  return ext;
}

export function imagePath(userId: string, boardId: ID, cardId: ID, ext: string): string {
  return `${userId}/${boardId}/${cardId}/${crypto.randomUUID()}.${ext}`;
}
