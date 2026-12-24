import { useEffect, useRef, type KeyboardEvent } from "react";

/**
 * Shared behaviour for a horizontally scrolling tab strip:
 * - the selected tab is scrolled into view (on a phone it may start off-screen);
 * - ←/→, Home and End move between tabs, as the ARIA tabs pattern expects.
 *
 * Put `ref` on the scrolling element and `onKeyDown` on the tablist.
 */
export function useTabStrip<T>(activeValue: T, values: T[], onChange: (value: T) => void) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const strip = ref.current;
    const tab = strip?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (!strip || !tab || strip.scrollWidth <= strip.clientWidth) return;
    const stripBox = strip.getBoundingClientRect();
    const tabBox = tab.getBoundingClientRect();
    const left = tabBox.left - stripBox.left + strip.scrollLeft;
    const right = left + tabBox.width;
    if (left < strip.scrollLeft) strip.scrollTo({ left: Math.max(0, left - 16) });
    else if (right > strip.scrollLeft + strip.clientWidth) strip.scrollTo({ left: right - strip.clientWidth + 16 });
  }, [activeValue]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const index = values.indexOf(activeValue);
    let next = -1;
    if (event.key === "ArrowRight") next = (index + 1) % values.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + values.length) % values.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = values.length - 1;
    if (next < 0) return;
    event.preventDefault();
    onChange(values[next]);
    requestAnimationFrame(() => {
      ref.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
    });
  };

  return { ref, onKeyDown };
}
