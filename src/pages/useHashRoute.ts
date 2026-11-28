import { useSyncExternalStore } from 'react';

export type Route = { page: 'list' } | { page: 'board'; boardId: string };

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export function useHashRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  const boardId = /^#\/board\/([\w-]+)$/.exec(hash)?.[1];
  return boardId ? { page: 'board', boardId } : { page: 'list' };
}
