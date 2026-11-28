import { useEffect, useState, type CSSProperties } from 'react';
import { useBoardStore } from '../store/boardStore';

// Estilos en línea: el componente se usa también fuera del modal y no depende de su CSS.
const placeholder: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minWidth: 32,
  minHeight: 32,
  padding: 4,
  overflow: 'hidden',
  background: 'var(--surface-2)',
  color: 'var(--muted)',
  fontSize: 12,
  textAlign: 'center',
};

interface Loaded {
  path: string;
  attempt: number;
  url: string | null; // null = falló
}

export function AttachmentImage({ path, alt, className }: { path: string; alt: string; className?: string }) {
  const repo = useBoardStore(s => s.repo);
  const [retry, setRetry] = useState({ path, attempt: 0 });
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const attempt = retry.path === path ? retry.attempt : 0;

  useEffect(() => {
    if (!repo) return;
    let cancelled = false;
    repo.getImageUrl(path).then(
      url => {
        if (!cancelled) setLoaded({ path, attempt, url });
      },
      () => {
        if (!cancelled) setLoaded({ path, attempt, url: null });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [repo, path, attempt]);

  const current = loaded && loaded.path === path && loaded.attempt === attempt ? loaded : null;

  if (!current?.url) {
    const failed = current !== null;
    return (
      <span
        className={className}
        style={placeholder}
        role="img"
        aria-label={failed ? `No se pudo cargar la imagen: ${alt}` : `Cargando imagen: ${alt}`}
        aria-busy={!failed}
      >
        {failed ? '⚠ Sin imagen' : '…'}
      </span>
    );
  }

  return (
    <img
      className={className}
      src={current.url}
      alt={alt}
      draggable={false}
      decoding="async"
      onError={() => {
        // Un reintento por si la URL firmada caducó.
        if (attempt === 0) setRetry({ path, attempt: 1 });
        else setLoaded({ path, attempt, url: null });
      }}
    />
  );
}
