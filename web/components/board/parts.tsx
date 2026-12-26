'use client';
import { pieces } from './pages.ts';

const marks = {
  back: 'M20 12H5M11 6l-6 6 6 6',
  next: 'M4 12h15M13 6l6 6-6 6',
  again: 'M19.5 12a7.5 7.5 0 1 1-2.4-5.5M19.5 3.5v4h-4',
  yes: 'M5 12.5l4.5 4.5L19 7',
  no: 'M6 6l12 12M18 6L6 18',
};
/** A small sign, drawn in the color of the words beside it. */
export function Mark({ name, size = 20 }: { name: keyof typeof marks; size?: number }) {
  return (
    <svg className="board-mark" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d={marks[name]} />
    </svg>
  );
}
/** Text with its *marked* terms. */
export function Marked({ text }: { text: string }) {
  return pieces(text).map((piece, i) =>
    piece.term ? <em key={i} className="board-term">{piece.text}</em> : piece.text,
  );
}
