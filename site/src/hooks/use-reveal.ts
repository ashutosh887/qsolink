// Adds a class once an element scrolls into view, for the fade-up reveals defined in index.css.
import { useEffect, useRef, useState } from "react";

export function useReveal<T extends HTMLElement>(): { ref: React.RefObject<T | null>; className: string } {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => {
      if (e?.isIntersecting) { setSeen(true); io.disconnect(); }
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, className: seen ? "reveal in" : "reveal" };
}
