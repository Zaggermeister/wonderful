import { useEffect, useRef } from 'react';
import { DOCUMENTS, FIELDS } from '../review/data.mjs';
import { sameSource } from '../format.js';

const isLinked = (docId, paragraphId) =>
  FIELDS.some(field => field.sources.some(src => src.document === docId && src.paragraph === paragraphId));

export default function DocumentPane({ activeDoc, target, revealTick, onSelectDoc, onClauseClick }) {
  const scrollRef = useRef(null);
  const doc = DOCUMENTS.find(d => d.id === activeDoc);

  // Only scroll when asked to (revealTick), not on every render.
  useEffect(() => {
    const pane = scrollRef.current;
    const hit = pane?.querySelector('.clause.hit');
    if (hit) pane.scrollTo({ top: Math.max(0, hit.offsetTop - pane.offsetTop - 80), behavior: 'smooth' });
  }, [revealTick]);

  function selectDoc(id) {
    onSelectDoc(id);
    scrollRef.current?.scrollTo({ top: 0 });
  }

  return (
    <section className="doc-pane" aria-label="Source documents">
      <div className="doc-tabs" role="tablist">
        {DOCUMENTS.map(d => (
          <button key={d.id} role="tab" aria-selected={d.id === activeDoc} onClick={() => selectDoc(d.id)}>
            {d.title}<span>{d.date}</span>
          </button>
        ))}
      </div>
      <div className="doc-scroll" ref={scrollRef}>
        {doc.pages.map(page => (
          <article key={page.number} className="page" aria-label={`${doc.title}, page ${page.number}`}>
            <h3>{page.heading}</h3>
            <p className="page-section">{page.section}</p>
            {page.paragraphs.map(paragraph => {
              const hit = sameSource(target, { document: doc.id, page: page.number, paragraph: paragraph.id });
              const linked = isLinked(doc.id, paragraph.id);
              const classes = ['clause', hit && 'hit', linked && 'linked'].filter(Boolean).join(' ');
              return (
                <div key={paragraph.id} className={classes} onClick={linked ? () => onClauseClick(paragraph.id) : undefined}>
                  <p className="clause-label">{paragraph.label}</p>
                  <p>{paragraph.text}</p>
                </div>
              );
            })}
            <p className="page-foot">{doc.title} · page {page.number} of {doc.pages.length}</p>
          </article>
        ))}
        <p className="doc-note">Fictional excerpts standing in for the PDFs.</p>
      </div>
    </section>
  );
}
