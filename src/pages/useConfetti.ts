import confetti from 'canvas-confetti';
import { useEffect } from 'react';
import { useBoardStore } from '../store/boardStore';

// Lanza confeti cada vez que celebration aumenta.
export function useConfetti(): void {
  useEffect(
    () =>
      useBoardStore.subscribe((state, previous) => {
        if (state.celebration <= previous.celebration) return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        void confetti({ particleCount: 120, spread: 80, origin: { y: 0.7 }, disableForReducedMotion: true, colors: ['#0047ff', '#ffd500', '#ffffff'] });
      }),
    [],
  );
}
