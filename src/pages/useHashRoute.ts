import { useSyncExternalStore } from 'react';

export type Route = { page: 'list' } | { page: 'inventory' } | { page: 'board'; boardId: string };

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export function useHashRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  const boardId = /^#\/board\/([\w-]+)$/.exec(hash)?.[1];
  if (hash === '#/inventario') return { page: 'inventory' };
  return boardId ? { page: 'board', boardId } : { page: 'list' };
}
