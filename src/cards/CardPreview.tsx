import { today } from '../lib/layout';
import type { Card, Priority } from '../types';
import { AttachmentImage } from './AttachmentImage';
import './CardPreview.css';

const PRIORITY_LABEL: Record<Exclude<Priority, 'none'>, string> = {
  low: 'baja',
  medium: 'media',
  high: 'alta',
};

const MAX_AVATARS = 3;

function formatDate(value: string): string {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('es', {
    day: 'numeric',
    month: 'short',
    ...(year === new Date().getFullYear() ? {} : { year: 'numeric' }),
  });
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(word => Array.from(word)[0] ?? '')
    .join('')
    .toUpperCase();
}

export function CardPreview({ card, done }: { card: Card; done: boolean }) {
  const { tags, checklist, assignees, attachments, comments, priority, start_date, due_date } = card;
  const checked = checklist.filter(item => item.done).length;
  const overdue = !done && due_date !== null && due_date < today();
  const title = card.title.trim() || 'Sin título';
  const hasFooter = checklist.length + assignees.length + attachments.length + comments.length > 0;

  return (
    <div
      className={`card-preview shape-${card.shape} color-${card.color}${done ? ' is-done' : ''}`}
      data-shape={card.shape}
    >
      {card.cover_path && (
        <div className="card-preview-cover">
          <AttachmentImage path={card.cover_path} alt="" className="card-preview-cover-img" />
        </div>
      )}
      <div className="card-preview-body">
        <div className="card-preview-title" title={title}>
          {done && <span className="card-preview-check" role="img" aria-label="Terminada">✓ </span>}
          {title}
        </div>
        {(priority !== 'none' || start_date || due_date) && (
          <div className="card-preview-row">
            {priority !== 'none' && (
              <span className={`card-preview-priority priority-${priority}`}>
                Prioridad {PRIORITY_LABEL[priority]}
              </span>
            )}
            {start_date && <span className="card-preview-date">Inicio {formatDate(start_date)}</span>}
            {due_date && (
              <span className={`card-preview-date${overdue ? ' is-overdue' : ''}`}>
                {overdue ? 'Vencida' : 'Fin'} {formatDate(due_date)}
              </span>
            )}
          </div>
        )}
        {tags.length > 0 && (
          <div className="card-preview-row">
            {tags.map((tag, i) => (
              <span key={`${tag.name}-${i}`} className={`card-preview-tag color-${tag.color}`}>
                {tag.name}
              </span>
            ))}
          </div>
        )}
      </div>
      {hasFooter && (
        <div className="card-preview-footer">
          {checklist.length > 0 && (
            <span className="card-preview-stat" title="Checklist">
              <progress
                className="card-preview-progress"
                max={checklist.length}
                value={checked}
                aria-label={`Checklist: ${checked} de ${checklist.length}`}
              />
              {checked}/{checklist.length}
            </span>
          )}
          {attachments.length > 0 && (
            <span className="card-preview-stat" role="img" title="Adjuntos" aria-label={`Adjuntos: ${attachments.length}`}>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M11.5 7 7 11.5a2.5 2.5 0 0 1-3.5-3.5l5-5a1.7 1.7 0 0 1 2.4 2.4l-5 5a.8.8 0 0 1-1.2-1.2L9 5" />
              </svg>
              {attachments.length}
            </span>
          )}
          {comments.length > 0 && (
            <span className="card-preview-stat" role="img" title="Comentarios" aria-label={`Comentarios: ${comments.length}`}>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M2.5 3h11v8H7l-3 2.5V11H2.5z" />
              </svg>
              {comments.length}
            </span>
          )}
          {assignees.length > 0 && (
            <span className="card-preview-avatars" role="img" aria-label={`Asignados: ${assignees.join(', ')}`}>
              {assignees.slice(0, MAX_AVATARS).map((name, i) => (
                <span key={`${name}-${i}`} className="card-preview-avatar" title={name}>
                  {initials(name)}
                </span>
              ))}
              {assignees.length > MAX_AVATARS && (
                <span className="card-preview-avatar">+{assignees.length - MAX_AVATARS}</span>
              )}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
