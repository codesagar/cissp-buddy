'use client';
/* eslint-disable jsx-a11y/prefer-tag-over-role -- A combobox with rich, linked results needs ARIA listbox roles; datalist and select cannot hold them. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { CourseManifest } from '../lib/course/types';
import { searchCourse } from '../lib/course/search';
import { UnitGlyph } from './diagram-glyph';

/** Jump to any unit or concept from anywhere with ⌘K, Ctrl+K or /. */
export function ConceptFinder({ manifest }: { manifest: CourseManifest | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const results = useMemo(
    () => (manifest ? searchCourse(manifest, query) : []),
    [manifest, query],
  );
  const open = () => {
    if (dialog.current?.open) return;
    setQuery('');
    setActive(0);
    dialog.current?.showModal();
  };
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.isContentEditable ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName || '');
      if (
        (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) ||
        (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey)
      ) {
        event.preventDefault();
        open();
      }
    };
    // Escape and the close button serve the keyboard; this adds clicking outside.
    const element = dialog.current;
    const outside = (event: MouseEvent) => {
      if (event.target === element) element?.close();
    };
    window.addEventListener('keydown', shortcut);
    element?.addEventListener('click', outside);
    return () => {
      window.removeEventListener('keydown', shortcut);
      element?.removeEventListener('click', outside);
    };
  }, []);
  const go = (href: string) => {
    dialog.current?.close();
    window.location.hash = href.slice(1);
  };
  const current = Math.min(active, results.length - 1);
  return (
    <>
      <button type="button" className="finder-open" onClick={open}>
        <Search size={17} aria-hidden="true" /> <span>Find a concept</span>
        <kbd aria-hidden="true">/</kbd>
      </button>
      <dialog
        ref={dialog}
        className="finder"
        aria-label="Find a unit or concept"
      >
        <div className="finder-body">
          <div className="finder-field">
            <Search size={20} aria-hidden="true" />
            <input
              role="combobox"
              aria-label="Search units and concepts"
              aria-expanded={results.length > 0}
              aria-controls="finder-results"
              aria-activedescendant={results[current] ? `finder-${current}` : undefined}
              placeholder="Try “1.6”, “least privilege” or “RTO”"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                  event.preventDefault();
                  const next = current + (event.key === 'ArrowDown' ? 1 : -1);
                  if (next >= 0 && next < results.length) {
                    setActive(next);
                    document.getElementById(`finder-${next}`)?.scrollIntoView({ block: 'nearest' });
                  }
                } else if (event.key === 'Enter' && results[current]) {
                  event.preventDefault();
                  go(results[current].href);
                }
              }}
            />
            <button type="button" aria-label="Close search" onClick={() => dialog.current?.close()}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <div id="finder-results" role="listbox" aria-label="Results" className="finder-results">
            {results.map((r, i) => (
              <a
                key={r.href}
                id={`finder-${i}`}
                role="option"
                tabIndex={-1}
                aria-selected={i === current}
                href={r.href}
                className={`line-${r.domainId}`}
                onMouseMove={() => setActive(i)}
                onClick={(event) => {
                  event.preventDefault();
                  go(r.href);
                }}
              >
                <UnitGlyph id={r.unitId} />
                <span>
                  <strong>{r.label}</strong>
                  <small>{r.context}</small>
                </span>
              </a>
            ))}
          </div>
          {!results.length && (
            <p className="finder-empty">
              {query.trim()
                ? 'No match. Try a broader term.'
                : 'Search every unit and all of the course’s concepts.'}
            </p>
          )}
        </div>
      </dialog>
    </>
  );
}
