// One scroller per screen (update v9, file 08).
//   - Desktop and tablet: the page scrolls inside .app-main; the document itself never scrolls.
//   - 720px and below: the document is the scroller. While a popup, the drawer, a sheet or the
//     phone menu is open, the page behind it is locked here, so only the open layer scrolls and no
//     second scrollbar shows beside it. The lock ends however the layer closes (its button, Esc,
//     a click outside, or leaving the page), because it follows what is in the DOM.
import { useEffect } from 'react';

const OPEN_LAYER = 'dialog[open], .sidebar[data-open="true"]';

export function usePageLock() {
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia || typeof MutationObserver === 'undefined') return undefined;
    const narrow = window.matchMedia('(max-width: 720px)');
    const root = document.documentElement;
    let locked = false;
    const sync = () => {
      const want = narrow.matches && Boolean(document.querySelector(OPEN_LAYER));
      if (want === locked) return;
      locked = want;
      if (want) {
        // keep the page from jumping sideways when its scrollbar goes (classic scrollbars only)
        const bar = window.innerWidth - root.clientWidth;
        document.body.style.paddingRight = bar > 0 ? `${bar}px` : '';
        root.classList.add('page-locked');
      } else {
        root.classList.remove('page-locked');
        document.body.style.paddingRight = '';
      }
    };
    const watch = new MutationObserver(sync);
    watch.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open', 'data-open'] });
    narrow.addEventListener('change', sync);
    sync();
    return () => {
      watch.disconnect();
      narrow.removeEventListener('change', sync);
      root.classList.remove('page-locked');
      document.body.style.paddingRight = '';
    };
  }, []);
}
