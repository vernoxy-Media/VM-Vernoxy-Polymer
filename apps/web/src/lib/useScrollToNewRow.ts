import { useEffect, useRef } from 'react';

/**
 * "Add Row" behaviour shared by the forms with a list of rows: the list scrolls inside its own box to the new row,
 * while the title line with the Add Row button (just above the box) stays in view for the next click.
 * Call `markAdded()` only from the Add Row button, so loading a record never moves the form.
 */
export const useScrollToNewRow = (rowCount: number) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const justAdded = useRef(false);

  useEffect(() => {
    if (!justAdded.current) return;
    justAdded.current = false;
    const box = boxRef.current;
    if (box) box.scrollTop = box.scrollHeight;
    headRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [rowCount]);

  return {
    boxRef,
    headRef,
    markAdded: () => {
      justAdded.current = true;
    }
  };
};
