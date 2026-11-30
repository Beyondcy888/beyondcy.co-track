// TEMPORARY (30 Nov 2026): restored from update v5 for the temporary sign-in pages in the tracker.
// The maintenance page's background (update v5, file 03 §2): the slowly morphing purple →
// magenta → pink → soft-orange shapes glowing on the dark page. The SAME markup and styles as
// the shared maintenance module (../maintenance/page/maintenance.css: .bym-bg and .bym-blob--a…g,
// including its reduced-motion rule), so the two always match. The module files themselves are
// not touched: they must stay byte-identical with the dashboard's copy.
import '../../maintenance/page/maintenance.css';

const BLOBS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

/** A fixed layer behind the page; the content scrolls above it. */
export function FluidBackground() {
  return (
    <div className="bym fluid-bg" aria-hidden="true">
      <div className="bym-bg">
        {BLOBS.map((k) => (
          <span key={k} className={`bym-blob bym-blob--${k}`} />
        ))}
      </div>
    </div>
  );
}
