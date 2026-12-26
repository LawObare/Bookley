import { useEffect, useState } from 'react';
import { Check, X } from '@phosphor-icons/react';
import type { ShelfDecorId, ShelfLabelStyle, ShelfWoodFinish } from '@/db/schema';
import type { ShelfStylePreferences } from '@/hooks/useShelfCustomization';
import { SHELF_DECOR_CATALOG, SHELF_WOOD_THEMES, ShelfDecorItem } from './ShelfDecor';

interface ShelfCustomizeModalProps {
  title: string;
  categoryName?: string;
  shelfStyle: ShelfStylePreferences;
  selectedDecor: ShelfDecorId[];
  onRenameCategory?: (name: string) => void;
  onChangeStyle: (patch: Partial<ShelfStylePreferences>) => void;
  onChangeDecor: (decor: ShelfDecorId[]) => void;
  onClose: () => void;
}

const WOOD_LIST: ShelfWoodFinish[] = ['mahogany', 'oak', 'walnut', 'chalk', 'charcoal'];

export function ShelfCustomizeModal({
  title,
  categoryName,
  shelfStyle,
  selectedDecor,
  onRenameCategory,
  onChangeStyle,
  onChangeDecor,
  onClose,
}: ShelfCustomizeModalProps) {
  const [nameDraft, setNameDraft] = useState(categoryName ?? '');

  useEffect(() => {
    setNameDraft(categoryName ?? '');
  }, [categoryName]);

  const commitName = () => {
    if (!onRenameCategory) return;
    const trimmed = nameDraft.trim();
    if (trimmed && trimmed !== categoryName) {
      onRenameCategory(trimmed);
    } else {
      setNameDraft(categoryName ?? '');
    }
  };

  const toggleDecor = (id: ShelfDecorId) => {
    if (selectedDecor.includes(id)) {
      onChangeDecor(selectedDecor.filter((d) => d !== id));
    } else if (selectedDecor.length < 3) {
      onChangeDecor([...selectedDecor, id]);
    } else {
      onChangeDecor([...selectedDecor.slice(1), id]);
    }
  };

  const plants = SHELF_DECOR_CATALOG.filter((item) => item.group === 'Plants');
  const objects = SHELF_DECOR_CATALOG.filter((item) => item.group === 'Reading Objects');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-[540px] flex-col overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--paper)] shadow-[var(--shadow-soft)]"
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
          <h2 className="font-display text-[length:var(--text-xl)] font-semibold text-[var(--ink)]">
            {title}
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

        <div className="flex flex-col gap-6 overflow-y-auto px-6 py-5">
          {/* Shelf Name (when editing a named category shelf) */}
          {categoryName !== undefined && onRenameCategory && (
            <div>
              <label
                htmlFor="shelf-rename-input"
                className="mb-2 block text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]"
              >
                Shelf Name
              </label>
              <input
                id="shelf-rename-input"
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={commitName}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    commitName();
                    e.currentTarget.blur();
                  }
                }}
                className="w-full rounded-[7px] border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-[14px] text-[var(--ink)] focus:border-[var(--primary)] focus:outline-none"
              />
            </div>
          )}

          {/* Wood Finish */}
          <div>
            <p className="mb-2.5 text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              Wood Finish
            </p>
            <div className="grid grid-cols-5 gap-2.5">
              {WOOD_LIST.map((finish) => {
                const theme = SHELF_WOOD_THEMES[finish];
                const isActive = shelfStyle.wood === finish;
                return (
                  <button
                    key={finish}
                    type="button"
                    onClick={() => onChangeStyle({ wood: finish })}
                    className={`flex flex-col items-center gap-1.5 rounded-[8px] border p-2 text-center transition-colors ${
                      isActive
                        ? 'border-[var(--primary)] bg-[var(--primary-tint)]'
                        : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <span
                      className="flex h-9 w-full items-end overflow-hidden rounded-[4px] border border-black/15"
                      style={{ backgroundColor: theme.back }}
                    >
                      <span className="h-3 w-full" style={{ backgroundColor: theme.wood }} />
                    </span>
                    <span className="text-[11px] font-medium leading-tight text-[var(--ink)]">
                      {theme.label.split(' ').slice(-1)[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Label Style & Evening Glow */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Shelf Label Style
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'plaque', label: 'Brass Plaque' },
                    { id: 'clean', label: 'Clean Heading' },
                  ] as Array<{ id: ShelfLabelStyle; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeStyle({ labelStyle: opt.id })}
                    className={`rounded-[7px] border px-3 py-2 text-[13px] font-medium transition-colors ${
                      shelfStyle.labelStyle === opt.id
                        ? 'border-[var(--primary)] bg-[var(--primary-tint)] text-[var(--primary)]'
                        : 'border-[var(--border)] text-[var(--ink-secondary)] hover:bg-[var(--desk)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Dark Mode Lamp Glow
              </p>
              <button
                type="button"
                onClick={() => onChangeStyle({ eveningGlow: !shelfStyle.eveningGlow })}
                className={`flex w-full items-center justify-between rounded-[7px] border px-3 py-2 text-[13px] font-medium transition-colors ${
                  shelfStyle.eveningGlow
                    ? 'border-[var(--primary)] bg-[var(--primary-tint)] text-[var(--primary)]'
                    : 'border-[var(--border)] text-[var(--ink-secondary)] hover:bg-[var(--desk)]'
                }`}
              >
                <span>Evening Shelf Glow</span>
                <span>{shelfStyle.eveningGlow ? 'On' : 'Off'}</span>
              </button>
            </div>
          </div>

          {/* Decor Picker */}
          <div>
            <div className="mb-2.5 flex items-baseline justify-between">
              <p className="text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Plants (up to 3 items per shelf)
              </p>
              <span className="text-[12px] text-[var(--ink-muted)]">
                {selectedDecor.length} / 3 selected
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {plants.map((item) => {
                const active = selectedDecor.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleDecor(item.id)}
                    className={`relative flex flex-col items-center justify-end gap-1.5 rounded-[8px] border p-2.5 transition-colors ${
                      active
                        ? 'border-[var(--primary)] bg-[var(--primary-tint)]'
                        : 'border-[var(--border)] bg-[var(--shelf-back)]/90 hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {active && (
                      <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--primary)] text-[var(--primary-ink)]">
                        <Check size={10} weight="bold" />
                      </span>
                    )}
                    <div className="flex h-[56px] items-end justify-center overflow-hidden">
                      <ShelfDecorItem id={item.id} />
                    </div>
                    <span
                      className={`text-[11px] font-medium leading-tight ${
                        active ? 'text-[var(--primary)]' : 'text-[#FAF8F7]'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2.5 text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              Reading Objects
            </p>
            <div className="grid grid-cols-4 gap-2">
              {objects.map((item) => {
                const active = selectedDecor.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleDecor(item.id)}
                    className={`relative flex flex-col items-center justify-end gap-1.5 rounded-[8px] border p-2.5 transition-colors ${
                      active
                        ? 'border-[var(--primary)] bg-[var(--primary-tint)]'
                        : 'border-[var(--border)] bg-[var(--shelf-back)]/90 hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {active && (
                      <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--primary)] text-[var(--primary-ink)]">
                        <Check size={10} weight="bold" />
                      </span>
                    )}
                    <div className="flex h-[56px] items-end justify-center overflow-hidden">
                      <ShelfDecorItem id={item.id} />
                    </div>
                    <span
                      className={`text-[11px] font-medium leading-tight ${
                        active ? 'text-[var(--primary)]' : 'text-[#FAF8F7]'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex justify-end border-t border-[var(--border)] px-6 py-3.5">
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
