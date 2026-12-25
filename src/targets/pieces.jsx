// Small things the day list and the details of a person share (update v10, file 07).
import { useEffect } from 'react';
import { useAppData } from '../data/AppDataProvider.jsx';
import { BrandMark } from '../backoffice/bits.jsx';

/** Opens the piece in its tracker */
export const pieceLink = (item) => `/t/${item.role_id}?item=${item.id}`;

/** The brand's logo in front of a piece; its name for screen readers and as a tooltip */
export function PieceBrand({ id }) {
  const name = useAppData().brandsById[id]?.name;
  return (
    <span className="tb-piece-brand" title={name}>
      <BrandMark id={id} name={name} box={[34, 20]} />
      <span className="sr-only">{name}:</span>
    </span>
  );
}

/**
 * Moves the focus into a panel that was opened with the keyboard, each time `on` becomes another value. One moment
 * later, because a Popover is invisible until it has found its place, and what is invisible can't get the focus.
 */
export function useFocusInside(ref, on) {
  useEffect(() => {
    if (!on) return undefined;
    const timer = setTimeout(() => (ref.current?.querySelector('a, button') ?? ref.current)?.focus({ preventScroll: true }), 0);
    return () => clearTimeout(timer);
  }, [ref, on]);
}
