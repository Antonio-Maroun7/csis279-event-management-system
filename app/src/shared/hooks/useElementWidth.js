import { useEffect, useRef, useState } from "react";

/**
 * The current width of an element, updated when it is resized (window
 * resize, sidebar, phone rotation). Charts draw at the real size with it, so
 * their text keeps its size on a phone and on a wide screen.
 *
 *   const [ref, width] = useElementWidth(640);
 *   <div ref={ref}><svg width={width} ... /></div>
 *
 * @param {number} [initialWidth] the width used before the first measure
 * @returns {[React.RefObject<HTMLElement>, number]} the ref to attach, and the width in px
 */
const useElementWidth = (initialWidth = 600) => {
  const ref = useRef(null);
  const [width, setWidth] = useState(initialWidth);

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const measure = () =>
      setWidth(Math.max(1, Math.round(element.clientWidth)));
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return [ref, width];
};

export default useElementWidth;
