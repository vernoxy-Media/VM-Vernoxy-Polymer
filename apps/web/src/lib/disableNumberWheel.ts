// ---------------------------------------------------------------------------
// Number boxes must not change when the mouse wheel is turned over them while scrolling.
// The browser only changes the value of a FOCUSED number box, so the box loses focus as the wheel turns;
// the page or popup then scrolls as normal. One listener covers every number box, including ones added later.
// The keyboard Up / Down arrows do not change the value either. Typing keeps working.
// ---------------------------------------------------------------------------

const blurNumberBoxOnWheel = (e: Event) => {
  const el = e.target;
  if (el instanceof HTMLInputElement && el.type === 'number' && el === el.ownerDocument.activeElement) el.blur();
};

const blockNumberBoxArrowKeys = (e: KeyboardEvent) => {
  const el = e.target;
  if (el instanceof HTMLInputElement && el.type === 'number' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) e.preventDefault();
};

export const disableNumberWheel = (doc: Document = document): (() => void) => {
  doc.addEventListener('keydown', blockNumberBoxArrowKeys, { capture: true });
  // capture: runs before anything inside the page can stop the event; passive: scrolling is never delayed
  doc.addEventListener('wheel', blurNumberBoxOnWheel, { capture: true, passive: true });
  return () => {
    doc.removeEventListener('wheel', blurNumberBoxOnWheel, { capture: true });
    doc.removeEventListener('keydown', blockNumberBoxArrowKeys, { capture: true });
  };
};
