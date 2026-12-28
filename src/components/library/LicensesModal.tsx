import { X } from '@phosphor-icons/react';

interface LicensesModalProps {
  onClose: () => void;
}

const linkClass =
  'text-[var(--primary)] underline decoration-[var(--primary)]/40 underline-offset-2 hover:decoration-[var(--primary)]';

export function LicensesModal({ onClose }: LicensesModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="About and licenses"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-[520px] flex-col overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--paper)] shadow-[var(--shadow-soft)]"
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5 sm:px-6">
          <h2 className="font-display text-[length:var(--text-xl)] font-semibold text-[var(--ink)]">
            About &amp; Licenses
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[6px] text-[var(--ink-muted)] hover:bg-[var(--desk)] hover:text-[var(--ink)]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-col gap-5 overflow-y-auto px-5 py-4 text-[13px] leading-relaxed text-[var(--ink-secondary)] sm:px-6 sm:py-5">
          <section>
            <h3 className="font-display text-[14px] font-semibold text-[var(--ink)]">
              Bookley v{typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.1.3'}
            </h3>
            <p className="mt-1">
              Offline-first personal PDF reader. Source code licensed under the{' '}
              <a
                href="https://www.gnu.org/licenses/gpl-3.0.en.html"
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                GNU General Public License v3.0 (GPL-3.0-only)
              </a>
              .
            </p>
          </section>

          <section className="border-t border-[var(--border)] pt-4">
            <h3 className="font-display text-[14px] font-semibold text-[var(--ink)]">
              Illustrations &amp; Bookshelf Props
            </h3>
            <ul className="mt-1.5 space-y-1.5">
              <li>
                Empty and error state artwork:{' '}
                <a
                  href="https://storyset.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={linkClass}
                >
                  Illustrations by Storyset
                </a>
                .
              </li>
              <li>
                Fluent Emoji Flat (35 props) and WithIcons Pastel (2 props) — MIT License.
              </li>
              <li>Noto Emoji (4 props) — Apache License 2.0.</li>
              <li>
                <a
                  href="https://github.com/jdecked/twemoji"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={linkClass}
                >
                  Twemoji
                </a>{' '}
                (<code>fern.svg</code>) — CC-BY 4.0.
              </li>
              <li>
                Vectors and icons from{' '}
                <a
                  href="https://www.svgrepo.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={linkClass}
                >
                  SVG Repo
                </a>{' '}
                (10 props): <code>bonsai</code> by maxicons (CC-BY 4.0),{' '}
                <code>candle</code> by anlieve (CC-BY 4.0), <code>globe</code> by Ahmad Fawaid
                (Public Domain), and 7 icons under the SVG Repo License.
              </li>
            </ul>
          </section>

          <section className="border-t border-[var(--border)] pt-4">
            <h3 className="font-display text-[14px] font-semibold text-[var(--ink)]">
              Typography
            </h3>
            <ul className="mt-1.5 space-y-1.5">
              <li>
                UI and handwriting fonts (Bricolage Grotesque, Nunito, Caveat Brush, Kalam,
                Marck Script, Mynerve, Patrick Hand, Reenie Beanie) — SIL Open Font License 1.1
                via Fontsource.
              </li>
              <li>
                Wordmark font: <em>Mustard Comics</em> © 2021 Allea Sweet /{' '}
                <a
                  href="https://www.glyphstyle.net"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={linkClass}
                >
                  GlyphStyle
                </a>
                . Excluded from GPL-3.0; personal use only unless licensed commercially.
              </li>
            </ul>
          </section>

          <section className="border-t border-[var(--border)] pt-4">
            <h3 className="font-display text-[14px] font-semibold text-[var(--ink)]">
              Lookup &amp; Open-Source Libraries
            </h3>
            <ul className="mt-1.5 space-y-1.5">
              <li>
                Online lookup content from Wikipedia and Wiktionary is licensed under{' '}
                <a
                  href="https://creativecommons.org/licenses/by-sa/4.0/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={linkClass}
                >
                  CC BY-SA 4.0
                </a>
                ; dictionary lookups use Free Dictionary API.
              </li>
              <li>
                MIT: React, Framer Motion, Grabfold, Perfect Freehand, Phosphor Icons, Capacitor.
              </li>
              <li>Apache-2.0: PDF.js (pdfjs-dist), Dexie.</li>
              <li>MIT OR Apache-2.0: Tauri, Serde.</li>
            </ul>
          </section>
        </div>

        <div className="safe-pb flex justify-end border-t border-[var(--border)] px-5 py-3 sm:px-6 sm:py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-[7px] bg-[var(--primary)] px-5 py-2 text-[14px] font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
