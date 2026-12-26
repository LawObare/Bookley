import { useEffect, useState } from 'react';
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  Eraser,
  HandPointing,
  HighlighterCircle,
  NotePencil,
  PenNib,
  ScribbleLoop,
} from '@phosphor-icons/react';
import {
  FOUNTAIN_INKS,
  HIGHLIGHTER_TINTS,
  type HighlighterGroup,
  type MarkupSubtool,
  type ReaderTool,
} from './annotationUtils';

interface WritingDockProps {
  activeTool: ReaderTool;
  markupSubtool: MarkupSubtool;
  activeInkColor: string;
  activeHighlightColor: string;
  canUndo: boolean;
  canRedo: boolean;
  onSelectTool: (tool: ReaderTool) => void;
  onSelectMarkupSubtool: (sub: MarkupSubtool) => void;
  onSelectInkColor: (color: string) => void;
  onSelectHighlightColor: (color: string) => void;
  onUndo: () => void;
  onRedo: () => void;
}

const TOOL_ITEMS: Array<{ id: ReaderTool; label: string; icon: typeof HandPointing }> = [
  { id: 'read', label: 'Read', icon: HandPointing },
  { id: 'note', label: 'Note', icon: NotePencil },
  { id: 'highlight', label: 'Highlight', icon: HighlighterCircle },
  { id: 'markup', label: 'Markup', icon: ScribbleLoop },
  { id: 'pen', label: 'Pen', icon: PenNib },
  { id: 'eraser', label: 'Eraser', icon: Eraser },
];

const HIGHLIGHTER_GROUPS: Array<{ id: HighlighterGroup; label: string }> = [
  { id: 'standard', label: 'Standard' },
  { id: 'pastel', label: 'Pastel' },
  { id: 'vibrant', label: 'Vibrant' },
];

export function WritingDock({
  activeTool,
  markupSubtool,
  activeInkColor,
  activeHighlightColor,
  canUndo,
  canRedo,
  onSelectTool,
  onSelectMarkupSubtool,
  onSelectInkColor,
  onSelectHighlightColor,
  onUndo,
  onRedo,
}: WritingDockProps) {
  const showInkSwatches = activeTool === 'note' || activeTool === 'markup' || activeTool === 'pen';
  const showHighlightSwatches = activeTool === 'highlight';

  const [highlightGroup, setHighlightGroup] = useState<HighlighterGroup>(() => {
    const match = HIGHLIGHTER_TINTS.find(
      (s) => s.color.toLowerCase() === activeHighlightColor.toLowerCase(),
    );
    return match?.group ?? 'standard';
  });

  useEffect(() => {
    const match = HIGHLIGHTER_TINTS.find(
      (s) => s.color.toLowerCase() === activeHighlightColor.toLowerCase(),
    );
    if (match) setHighlightGroup(match.group);
  }, [activeHighlightColor]);

  const groupSwatches = HIGHLIGHTER_TINTS.filter((s) => s.group === highlightGroup);

  return (
    <div className="pointer-events-auto flex flex-col items-center gap-1.5">
      {/* Contextual sub-bar (only visible for active writing tools) */}
      {(activeTool === 'markup' || showInkSwatches || showHighlightSwatches) && (
        <div className="flex flex-wrap items-center justify-center gap-2.5 rounded-[8px] border border-[var(--border)] bg-[var(--paper)] px-2.5 py-1.5 shadow-[var(--shadow-soft)]">
          {activeTool === 'markup' && (
            <div className="flex items-center gap-1 border-r border-[var(--border)] pr-2.5">
              {(
                [
                  { id: 'strike', label: 'Strike' },
                  { id: 'underline', label: 'Underline' },
                  { id: 'circle', label: 'Circle' },
                ] as Array<{ id: MarkupSubtool; label: string }>
              ).map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => onSelectMarkupSubtool(sub.id)}
                  className={`rounded-[5px] px-2 py-1 text-[11.5px] font-medium transition-colors ${
                    markupSubtool === sub.id
                      ? 'bg-[var(--primary-tint)] text-[var(--primary)]'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--desk)]'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>
          )}

          {showHighlightSwatches && (
            <div className="flex flex-wrap items-center gap-2.5">
              <div
                className="flex items-center gap-1 border-r border-[var(--border)] pr-2.5"
                role="tablist"
                aria-label="Highlighter palette"
              >
                {HIGHLIGHTER_GROUPS.map((grp) => (
                  <button
                    key={grp.id}
                    type="button"
                    role="tab"
                    aria-selected={highlightGroup === grp.id}
                    onClick={() => setHighlightGroup(grp.id)}
                    className={`rounded-[5px] px-2 py-1 text-[11.5px] font-medium transition-colors ${
                      highlightGroup === grp.id
                        ? 'bg-[var(--primary-tint)] text-[var(--primary)]'
                        : 'text-[var(--ink-muted)] hover:bg-[var(--desk)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {grp.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2" role="group" aria-label="Highlighter color">
                {groupSwatches.map((swatch) => {
                  const isActive =
                    activeHighlightColor.toLowerCase() === swatch.color.toLowerCase();
                  return (
                    <button
                      key={swatch.id}
                      type="button"
                      title={`${swatch.label} (${swatch.color})`}
                      aria-label={swatch.label}
                      onClick={() => onSelectHighlightColor(swatch.color)}
                      className={`h-[22px] w-[22px] rounded-full border-2 transition-transform ${
                        isActive
                          ? 'scale-110 border-[var(--ink)] shadow-sm'
                          : 'border-black/20 hover:scale-105'
                      }`}
                      style={{ backgroundColor: swatch.color }}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {showInkSwatches && (
            <div className="flex items-center gap-2" role="group" aria-label="Pen ink color">
              {FOUNTAIN_INKS.map((ink) => {
                const isActive = activeInkColor.toLowerCase() === ink.color.toLowerCase();
                return (
                  <button
                    key={ink.id}
                    type="button"
                    title={`${ink.label} (${ink.color})`}
                    aria-label={ink.label}
                    onClick={() => onSelectInkColor(ink.color)}
                    className={`h-[20px] w-[20px] rounded-full border-2 transition-transform ${
                      isActive ? 'scale-110 border-[var(--ink)]' : 'border-black/20 hover:scale-105'
                    }`}
                    style={{ backgroundColor: ink.color }}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Main Dock */}
      <div
        role="toolbar"
        aria-label="Reading and annotation tools"
        className="inline-flex items-center gap-0.5 rounded-[10px] border border-[var(--border)] bg-[var(--paper)] px-1.5 py-1 shadow-[0_8px_24px_rgba(35,26,29,0.12)] sm:gap-1"
      >
        {TOOL_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTool === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTool(id)}
              aria-label={label}
              aria-pressed={isActive}
              title={label}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] px-2.5 text-[12.5px] font-medium transition-colors sm:px-3 ${
                isActive
                  ? 'bg-[var(--primary)] text-[var(--primary-ink)]'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--desk)] hover:text-[var(--ink)]'
              }`}
            >
              <Icon size={17} />
              <span className="hidden sm:inline">{label}</span>
            </button>
          );
        })}

        <span aria-hidden="true" className="mx-1 h-[20px] w-[1px] bg-[var(--border)]" />

        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Undo annotation"
          title="Undo (Ctrl+Z)"
          className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[6px] text-[var(--ink-secondary)] hover:bg-[var(--desk)] disabled:opacity-35"
        >
          <ArrowCounterClockwise size={16} />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label="Redo annotation"
          title="Redo (Ctrl+Shift+Z)"
          className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[6px] text-[var(--ink-secondary)] hover:bg-[var(--desk)] disabled:opacity-35"
        >
          <ArrowClockwise size={16} />
        </button>
      </div>
    </div>
  );
}
