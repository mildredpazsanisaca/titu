import type { Card } from '../types';
import { useUnsentText } from './hooks';
import { LIMITS, patchCard } from './shared';

const dateFormat = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' });

function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : dateFormat.format(date);
}

export function CommentsSection({ card }: { card: Card }) {
  const [text, setText] = useUnsentText(`${card.id}:comment`);
  const full = card.comments.length >= LIMITS.comments;

  const send = () => {
    const clean = text.trim();
    if (!clean || full) return;
    patchCard(card.id, c => ({
      comments: [...c.comments, { id: crypto.randomUUID(), text: clean, created_at: new Date().toISOString() }],
    }));
    setText('');
  };

  return (
    <section className="cm-section">
      <h3>
        Comentarios
        {card.comments.length > 0 && <span className="cm-count">{card.comments.length}</span>}
      </h3>
      <ul className="cm-list">
        {card.comments.map(comment => (
          <li key={comment.id} className="cm-comment">
            <div className="cm-comment-head">
              <time dateTime={comment.created_at}>{formatDate(comment.created_at)}</time>
              <button
                type="button"
                className="cm-remove"
                aria-label={`Eliminar comentario: ${comment.text.slice(0, 40)}`}
                onClick={() => patchCard(card.id, c => ({ comments: c.comments.filter(x => x.id !== comment.id) }))}
              >
                ×
              </button>
            </div>
            <p>{comment.text}</p>
          </li>
        ))}
      </ul>
      <form
        className="cm-comment-form"
        onSubmit={e => {
          e.preventDefault();
          send();
        }}
      >
        <textarea
          className="input"
          rows={2}
          aria-label="Nuevo comentario"
          placeholder={full ? 'Límite alcanzado' : 'Escribe un comentario (Ctrl+Enter para enviar)'}
          maxLength={LIMITS.comment}
          value={text}
          disabled={full}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              send();
            }
          }}
        />
        <button type="submit" className="btn" disabled={full || !text.trim()}>
          Comentar
        </button>
      </form>
    </section>
  );
}
