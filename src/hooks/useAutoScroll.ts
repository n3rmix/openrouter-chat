import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Keeps the view pinned to the bottom while streaming, but stops following
 * as soon as the user scrolls up.
 */
export function useAutoScroll<T extends HTMLElement>(deps: unknown[]) {
  const ref = useRef<T>(null);
  const [pinned, setPinned] = useState(true);

  const scrollToBottom = useCallback((smooth = false) => {
    const element = ref.current;
    if (!element) return;
    element.scrollTo({ top: element.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    setPinned(true);
  }, []);

  useEffect(() => {
    if (!pinned) return;
    const element = ref.current;
    if (!element) return;
    element.scrollTop = element.scrollHeight;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const onScroll = useCallback(() => {
    const element = ref.current;
    if (!element) return;
    const distance = element.scrollHeight - element.scrollTop - element.clientHeight;
    setPinned(distance < 96);
  }, []);

  return { ref, pinned, scrollToBottom, onScroll };
}
