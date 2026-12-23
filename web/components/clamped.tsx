'use client';
import { useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';

/** Text that small screens shorten to a few lines, with a button for the rest and any extra detail. */
export function Clamped({
  text,
  lines,
  children,
}: {
  text: string;
  lines: number;
  children?: ReactNode;
}) {
  const paragraph = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    const element = paragraph.current;
    if (!element || open) return;
    const measure = () => setCut(element.scrollHeight > element.clientHeight + 2);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [text, open]);
  return (
    <>
      <p
        ref={paragraph}
        className={`clamped ${open ? 'is-open' : ''}`}
        style={{ '--lines': lines } as CSSProperties}
      >
        {text}
      </p>
      {open && children}
      {(cut || open || children) && (
        <button
          type="button"
          className="text-button clamp-more"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? 'Show less' : cut || !children ? 'Read more' : 'What the parts are'}
        </button>
      )}
    </>
  );
}
