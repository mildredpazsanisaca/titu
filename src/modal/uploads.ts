import { create } from 'zustand';
import { useBoardStore } from '../store/boardStore';
import type { Attachment, ID } from '../types';
import { LIMITS, patchCard } from './shared';

export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

export interface UploadTask {
  id: ID;
  cardId: ID;
  name: string;
  error: string | null; // null = subiendo
}

// Vive fuera del modal: las subidas continúan y su estado se conserva al cerrarlo.
export const useUploads = create<{ tasks: UploadTask[] }>(() => ({ tasks: [] }));

export function dismissUpload(taskId: ID): void {
  useUploads.setState(s => ({ tasks: s.tasks.filter(t => t.id !== taskId) }));
}

function failUpload(taskId: ID, error: string): void {
  useUploads.setState(s => ({ tasks: s.tasks.map(t => (t.id === taskId ? { ...t, error } : t)) }));
}

function attach(cardId: ID, attachment: Attachment): boolean {
  let found = false;
  // Lectura y escritura síncronas: varias subidas simultáneas no se pisan.
  patchCard(cardId, card => {
    found = true;
    return { attachments: [...card.attachments, attachment] };
  });
  return found;
}

export function uploadImages(cardId: ID, files: File[]): void {
  for (const file of files) {
    const { repo, data } = useBoardStore.getState();
    const card = data?.cards.find(c => c.id === cardId);
    if (!repo || !card) return;

    const pending = useUploads.getState().tasks.filter(t => t.cardId === cardId && t.error === null).length;
    let error: string | null = null;
    if (!IMAGE_TYPES.includes(file.type)) error = 'Formato no admitido. Usa PNG, JPEG, GIF o WebP.';
    else if (file.size > MAX_BYTES) error = 'La imagen supera los 5 MB.';
    else if (card.attachments.length + pending >= LIMITS.attachments)
      error = `Máximo ${LIMITS.attachments} imágenes por tarjeta.`;

    const task: UploadTask = { id: crypto.randomUUID(), cardId, name: file.name || 'imagen', error };
    useUploads.setState(s => ({ tasks: [...s.tasks, task] }));
    if (error) continue;

    repo.uploadImage(card.board_id, cardId, file).then(
      attachment => {
        if (attach(cardId, attachment)) dismissUpload(task.id);
        else failUpload(task.id, 'La tarjeta ya no estaba disponible al terminar la subida.');
      },
      (reason: unknown) => {
        failUpload(task.id, reason instanceof Error && reason.message ? reason.message : 'No se pudo subir la imagen.');
      },
    );
  }
}
