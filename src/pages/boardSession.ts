import { useBoardStore } from '../store/boardStore';

let closing: Promise<unknown> = Promise.resolve();

// Cierra el tablero abierto (guarda pendientes y limpia el store).
export function closeBoard(): void {
  const current = useBoardStore.getState().close().catch((error: unknown) => console.error(error));
  closing = Promise.all([closing, current]);
}

// Permite esperar a que terminen los cierres antes de cargar otro tablero.
export function whenClosed(): Promise<unknown> {
  return closing;
}
