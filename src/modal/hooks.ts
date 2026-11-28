import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type SyntheticEvent,
} from 'react';

const COMMIT_DELAY = 600;

// Borrador local de un campo de texto. Se guarda tras una pausa, al perder el foco y al desmontar.
// `normalize` devuelve null si el valor no es válido (se conserva el anterior).
export function useDraft(
  value: string,
  commit: (next: string) => void,
  normalize: (raw: string) => string | null = raw => raw,
) {
  const [draft, setDraft] = useState(value);
  const draftRef = useRef(value);
  const known = useRef(value); // último valor visto en el store o enviado a él
  const dirty = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const fns = useRef({ commit, normalize });

  useLayoutEffect(() => {
    fns.current = { commit, normalize };
  });

  // Cambio externo (deshacer, etc.): manda el store.
  useEffect(() => {
    if (value === known.current) return;
    window.clearTimeout(timer.current);
    known.current = value;
    draftRef.current = value;
    dirty.current = false;
    setDraft(value);
  }, [value]);

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    const next = fns.current.normalize(draftRef.current);
    if (next === null || next === known.current) return;
    known.current = next;
    fns.current.commit(next);
  }, []);

  useEffect(() => {
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);

  const onChange = useCallback(
    (next: string) => {
      draftRef.current = next;
      dirty.current = true;
      setDraft(next);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, COMMIT_DELAY);
    },
    [flush],
  );

  const onBlur = useCallback(() => {
    flush();
    draftRef.current = known.current;
    setDraft(known.current);
  }, [flush]);

  return { draft, onChange, onBlur };
}

// Texto aún no enviado (comentario nuevo, elemento nuevo...): sobrevive a cerrar el modal.
const unsent = new Map<string, string>();

export function useUnsentText(key: string) {
  const [text, setText] = useState(() => unsent.get(key) ?? '');
  const set = useCallback(
    (next: string) => {
      if (next) unsent.set(key, next);
      else unsent.delete(key);
      setText(next);
    },
    [key],
  );
  return [text, set] as const;
}

// <dialog> modal: Escape y clic en el fondo cierran; al desmontar se devuelve el foco.
export function useModalDialog(requestClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);
  const [opener] = useState(() => document.activeElement);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      dialog.close();
      if ((opener instanceof HTMLElement || opener instanceof SVGElement) && opener.isConnected) opener.focus();
    };
  }, [opener]);

  return {
    ref,
    onCancel(e: SyntheticEvent<HTMLDialogElement>) {
      if (e.target !== e.currentTarget) return; // diálogo anidado u otro control
      e.preventDefault();
      requestClose();
    },
    onClose(e: SyntheticEvent<HTMLDialogElement>) {
      // El navegador puede cerrar sin permitir cancelar (Escape repetido).
      if (e.target === e.currentTarget && !e.currentTarget.open) requestClose();
    },
    onMouseDown(e: MouseEvent<HTMLDialogElement>) {
      pressedBackdrop.current = e.target === e.currentTarget;
    },
    onClick(e: MouseEvent<HTMLDialogElement>) {
      // Exige pulsar y soltar en el fondo: seleccionar texto y soltar fuera no cierra.
      if (e.target === e.currentTarget && pressedBackdrop.current) requestClose();
      pressedBackdrop.current = false;
    },
  };
}
