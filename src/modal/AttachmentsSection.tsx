import { useEffect, useRef, useState } from 'react';
import { AttachmentImage } from '../cards/AttachmentImage';
import type { Attachment, Card, ID } from '../types';
import { useModalDialog } from './hooks';
import { patchCard } from './shared';
import { IMAGE_TYPES, dismissUpload, uploadImages, useUploads } from './uploads';

function formatSize(bytes: number): string {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function Lightbox({ image, onClose }: { image: Attachment; onClose: () => void }) {
  const dialog = useModalDialog(onClose);
  return (
    <dialog {...dialog} className="cm-lightbox" aria-label={`Imagen: ${image.name}`}>
      <div className="cm-lightbox-body">
        <div className="cm-lightbox-head">
          <span>{image.name}</span>
          <button type="button" className="btn btn-icon" aria-label="Cerrar imagen" onClick={onClose}>
            ×
          </button>
        </div>
        <AttachmentImage path={image.path} alt={image.name} className="cm-lightbox-img" />
      </div>
    </dialog>
  );
}

// Pegar y arrastrar funcionan en todo el modal mientras está abierto.
function useImageDropAndPaste(cardId: ID): boolean {
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false;

    const onPaste = (e: ClipboardEvent) => {
      const clipboard = e.clipboardData;
      if (!clipboard) return;
      const images = Array.from(clipboard.files).filter(f => f.type.startsWith('image/'));
      if (images.length === 0) return;
      const inText = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      // Al copiar texto con formato, el portapapeles puede incluir también una imagen: gana el texto.
      if (inText && clipboard.types.includes('text/plain')) return;
      e.preventDefault();
      uploadImages(cardId, images);
    };
    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); // evita que el navegador abra el archivo
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      setDragging(true);
    };
    const onDragLeave = (e: DragEvent) => {
      if (e.relatedTarget === null) setDragging(false);
    };
    const onDrop = (e: DragEvent) => {
      setDragging(false);
      if (!hasFiles(e)) return;
      e.preventDefault();
      uploadImages(cardId, Array.from(e.dataTransfer?.files ?? []));
    };
    const onDragEnd = () => setDragging(false);

    document.addEventListener('paste', onPaste);
    document.addEventListener('dragover', onDragOver);
    document.addEventListener('dragleave', onDragLeave);
    document.addEventListener('drop', onDrop);
    document.addEventListener('dragend', onDragEnd);
    return () => {
      document.removeEventListener('paste', onPaste);
      document.removeEventListener('dragover', onDragOver);
      document.removeEventListener('dragleave', onDragLeave);
      document.removeEventListener('drop', onDrop);
      document.removeEventListener('dragend', onDragEnd);
    };
  }, [cardId]);

  return dragging;
}

export function AttachmentsSection({ card }: { card: Card }) {
  const allTasks = useUploads(s => s.tasks);
  const tasks = allTasks.filter(t => t.cardId === card.id);
  const [viewing, setViewing] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const dragging = useImageDropAndPaste(card.id);
  const viewed = card.attachments.find(a => a.path === viewing);

  return (
    <section className={dragging ? 'cm-section cm-drop cm-drop-active' : 'cm-section cm-drop'}>
      <h3>
        Imágenes
        {card.attachments.length > 0 && <span className="cm-count">{card.attachments.length}</span>}
      </h3>

      {card.attachments.length > 0 && (
        <ul className="cm-gallery">
          {card.attachments.map(image => {
            const isCover = card.cover_path === image.path;
            return (
              <li key={image.path} className="cm-thumb">
                <button
                  type="button"
                  className="cm-thumb-view"
                  aria-label={`Ver en grande ${image.name}`}
                  onClick={() => setViewing(image.path)}
                >
                  <AttachmentImage path={image.path} alt={image.name} className="cm-thumb-img" />
                </button>
                <span className="cm-thumb-name" title={image.name}>
                  {image.name}
                </span>
                <span className="cm-muted">{formatSize(image.size)}</span>
                <div className="cm-thumb-actions">
                  <button
                    type="button"
                    className="btn cm-small"
                    aria-pressed={isCover}
                    aria-label={`Usar ${image.name} como portada`}
                    onClick={() => patchCard(card.id, () => ({ cover_path: isCover ? null : image.path }))}
                  >
                    {isCover ? '★ Portada' : '☆ Portada'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger cm-small"
                    aria-label={`Quitar ${image.name}`}
                    onClick={() =>
                      patchCard(card.id, c => ({
                        attachments: c.attachments.filter(a => a.path !== image.path),
                        cover_path: c.cover_path === image.path ? null : c.cover_path,
                      }))
                    }
                  >
                    Quitar
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ul className="cm-list" aria-live="polite">
        {tasks.map(task => (
          <li key={task.id} className={task.error ? 'cm-upload cm-upload-error' : 'cm-upload'}>
            {task.error ? (
              <>
                <span>
                  ⚠ {task.name}: {task.error}
                </span>
                <button
                  type="button"
                  className="cm-remove"
                  aria-label={`Descartar error de ${task.name}`}
                  onClick={() => dismissUpload(task.id)}
                >
                  ×
                </button>
              </>
            ) : (
              <>
                <span className="cm-spinner" aria-hidden="true" />
                <span>Subiendo {task.name}…</span>
              </>
            )}
          </li>
        ))}
      </ul>

      <div className="cm-dropzone">
        <button type="button" className="btn" onClick={() => input.current?.click()}>
          ＋ Subir imágenes
        </button>
        <span className="cm-muted">
          {dragging ? 'Suelta para subir' : 'o arrástralas aquí, o pégalas (Ctrl/Cmd+V). Máximo 5 MB.'}
        </span>
        <input
          ref={input}
          type="file"
          accept={IMAGE_TYPES.join(',')}
          multiple
          hidden
          onChange={e => {
            uploadImages(card.id, Array.from(e.target.files ?? []));
            e.target.value = ''; // permite volver a elegir el mismo archivo
          }}
        />
      </div>

      {viewed && <Lightbox image={viewed} onClose={() => setViewing(null)} />}
    </section>
  );
}
