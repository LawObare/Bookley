import { Export, MagnifyingGlassMinus, MagnifyingGlassPlus } from '@phosphor-icons/react';
import type { DarkPaperMode, PageLayoutMode, PageTurnMode } from '@/db/schema';
import type { ThemeMode } from '@/hooks/useTheme';

interface ReaderSettingsPopoverProps {
  theme: ThemeMode;
  darkPaperMode: DarkPaperMode;
  pageLayout: PageLayoutMode;
  pageTurnMode: PageTurnMode;
  pageTurnSound: boolean;
  isMobile: boolean;
  zoom?: number;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onResetZoom?: () => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onChangeDarkPaperMode: (mode: DarkPaperMode) => void;
  onChangePageLayout: (layout: PageLayoutMode) => void;
  onChangePageTurnMode: (mode: PageTurnMode) => void;
  onChangePageTurnSound: (enabled: boolean) => void;
  onExportNotes: () => void;
}

export function ReaderSettingsPopover({
  theme,
  darkPaperMode,
  pageLayout,
  pageTurnMode,
  pageTurnSound,
  isMobile,
  zoom,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onChangeTheme,
  onChangeDarkPaperMode,
  onChangePageLayout,
  onChangePageTurnMode,
  onChangePageTurnSound,
  onExportNotes,
}: ReaderSettingsPopoverProps) {
  const segClass = (active: boolean) =>
    `rounded-[5px] border px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
      active
        ? 'border-[var(--primary)] bg-[var(--primary-tint)] text-[var(--primary)]'
        : 'border-[var(--border)] text-[var(--ink-secondary)] hover:bg-[var(--desk)]'
    }`;

  return (
    <div
      role="dialog"
      aria-label="Reading settings"
      className="absolute top-[calc(52px+env(safe-area-inset-top,0px))] right-3 z-40 flex max-h-[calc(100dvh-72px)] w-[min(276px,calc(100vw-24px))] flex-col gap-3 overflow-y-auto rounded-[8px] border border-[var(--border)] bg-[var(--paper)] p-4 shadow-[0_16px_36px_rgba(0,0,0,0.2)] sm:right-5"
    >
      <div className="flex flex-col gap-1.5 border-b border-[var(--border)] pb-3">
        <span className="text-[12px] font-medium text-[var(--ink-muted)]">Theme</span>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onChangeTheme('light')}
            className={segClass(theme === 'light')}
          >
            Light
          </button>
          <button
            type="button"
            onClick={() => onChangeTheme('dark')}
            className={segClass(theme === 'dark')}
          >
            Dark
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-1.5 border-b border-[var(--border)] pb-3">
        <span className="text-[12px] font-medium text-[var(--ink-muted)]">Dark Paper Mode</span>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'original', label: 'Original' },
              { id: 'sepia', label: 'Sepia' },
              { id: 'smart', label: 'Smart' },
            ] as Array<{ id: DarkPaperMode; label: string }>
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeDarkPaperMode(opt.id)}
              className={segClass(darkPaperMode === opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {isMobile && zoom !== undefined && onZoomIn && onZoomOut && onResetZoom && (
        <div className="flex flex-col gap-1.5 border-b border-[var(--border)] pb-3">
          <span className="text-[12px] font-medium text-[var(--ink-muted)]">Zoom</span>
          <div className="grid grid-cols-[40px_1fr_40px] gap-1.5">
            <button
              type="button"
              onClick={onZoomOut}
              disabled={zoom <= 1}
              aria-label="Zoom out"
              className="inline-flex h-[34px] items-center justify-center rounded-[5px] border border-[var(--border)] text-[var(--ink-secondary)] hover:bg-[var(--desk)] disabled:opacity-40"
            >
              <MagnifyingGlassMinus size={16} />
            </button>
            <button
              type="button"
              onClick={onResetZoom}
              className="h-[34px] rounded-[5px] border border-[var(--border)] text-[12.5px] font-medium tabular-nums text-[var(--ink)] hover:bg-[var(--desk)]"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={onZoomIn}
              disabled={zoom >= 3}
              aria-label="Zoom in"
              className="inline-flex h-[34px] items-center justify-center rounded-[5px] border border-[var(--border)] text-[var(--ink-secondary)] hover:bg-[var(--desk)] disabled:opacity-40"
            >
              <MagnifyingGlassPlus size={16} />
            </button>
          </div>
        </div>
      )}

      {!isMobile && (
        <div className="flex flex-col gap-1.5 border-b border-[var(--border)] pb-3">
          <span className="text-[12px] font-medium text-[var(--ink-muted)]">
            Page Layout (Desktop)
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onChangePageLayout('spread')}
              className={segClass(pageLayout === 'spread')}
            >
              Two-Page
            </button>
            <button
              type="button"
              onClick={() => onChangePageLayout('single')}
              className={segClass(pageLayout === 'single')}
            >
              Single
            </button>
          </div>
        </div>
      )}

      {!isMobile && (
        <div className="flex flex-col gap-1.5 border-b border-[var(--border)] pb-3">
          <span className="text-[12px] font-medium text-[var(--ink-muted)]">Page Turn</span>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onChangePageTurnMode('fold')}
              className={segClass(pageTurnMode === 'fold')}
            >
              Soft Fold
            </button>
            <button
              type="button"
              onClick={() => onChangePageTurnMode('curl')}
              className={segClass(pageTurnMode === 'curl')}
            >
              3D Curl
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-1.5 border-b border-[var(--border)] pb-3">
        <span className="text-[12px] font-medium text-[var(--ink-muted)]">Page-Turn Sound</span>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onChangePageTurnSound(false)}
            className={segClass(!pageTurnSound)}
          >
            Off
          </button>
          <button
            type="button"
            onClick={() => onChangePageTurnSound(true)}
            className={segClass(pageTurnSound)}
          >
            Rustle
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-[var(--ink-muted)]">Notes Backup</span>
        <button
          type="button"
          onClick={onExportNotes}
          className="inline-flex items-center justify-center gap-1.5 rounded-[5px] border border-[var(--border)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--desk)] hover:text-[var(--ink)]"
        >
          <Export size={14} />
          <span>Export .bookley.json</span>
        </button>
      </div>
    </div>
  );
}
