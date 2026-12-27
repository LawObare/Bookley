import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  BookOpenText,
  CaretDown,
  CaretRight,
  Copy,
  MagnifyingGlass,
  NotePencil,
  SpeakerHigh,
  WifiSlash,
  X,
} from '@phosphor-icons/react';
import {
  fetchWikipediaSummary,
  performWebLookup,
  rankDictionaryForContext,
  type LookupContext,
  type WebLookupResult,
  type WikiSummary,
} from './webLookup';

export interface SelectionRect {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

interface SelectionLookupButtonProps {
  anchorRect: SelectionRect;
  text: string;
  isMobile?: boolean;
  chromeHidden?: boolean;
  onLookup: () => void;
  onCopy?: () => void;
}

/**
 * Floating lookup trigger shown in Read mode:
 * - On mobile: calm pill clear of both Android selection handles and WritingDock, with optional Copy button.
 * - On desktop: compact magnifying-glass icon floating above the selected text.
 */
export function SelectionLookupButton({
  anchorRect,
  text,
  isMobile = false,
  chromeHidden = false,
  onLookup,
  onCopy,
}: SelectionLookupButtonProps) {
  const pos = useMemo(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
    const size = 32;
    const centerX = (anchorRect.left + anchorRect.right) / 2;
    const left = Math.max(8, Math.min(centerX - size / 2, vw - size - 8));
    const top =
      anchorRect.top >= size + 16
        ? anchorRect.top - size - 8
        : Math.min(vh - size - 12, anchorRect.bottom + 8);
    return { left, top };
  }, [anchorRect]);

  const preview = text.length > 28 ? `${text.slice(0, 28).trim()}…` : text;

  if (isMobile) {
    const placeTop = anchorRect.top >= 115;
    return createPortal(
      <div
        data-note-editor="true"
        style={
          placeTop
            ? { top: 'calc(58px + env(safe-area-inset-top, 0px))' }
            : {
                bottom: chromeHidden
                  ? 'calc(20px + env(safe-area-inset-bottom, 0px))'
                  : 'calc(112px + env(safe-area-inset-bottom, 0px))',
              }
        }
        className="fixed left-1/2 z-[64] inline-flex h-[38px] max-w-[calc(100vw-32px)] -translate-x-1/2 items-center overflow-hidden rounded-full border border-[var(--border-strong)] bg-[var(--paper)] shadow-[0_8px_22px_rgba(35,26,29,0.22)]"
      >
        <button
          type="button"
          aria-label={`Look up “${preview}”`}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            onLookup();
          }}
          className={`inline-flex h-full min-w-0 items-center gap-2 pl-4 text-[13px] font-semibold text-[var(--primary)] transition-colors active:bg-[var(--primary)] active:text-[var(--primary-ink)] ${
            onCopy ? 'pr-3' : 'pr-4'
          }`}
        >
          <MagnifyingGlass size={15} weight="bold" className="shrink-0" aria-hidden="true" />
          <span className="truncate">Look up “{preview}”</span>
        </button>
        {onCopy && (
          <button
            type="button"
            aria-label="Copy selection"
            title="Copy"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={(e) => {
              e.stopPropagation();
              onCopy();
            }}
            className="inline-flex h-full w-[40px] shrink-0 items-center justify-center border-l border-[var(--border)] text-[var(--ink-secondary)] transition-colors active:bg-[var(--desk)]"
          >
            <Copy size={15} aria-hidden="true" />
          </button>
        )}
      </div>,
      document.body,
    );
  }

  return createPortal(
    <button
      type="button"
      data-note-editor="true"
      aria-label={`Look up “${preview}”`}
      title={`Look up “${preview}”`}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onClick={(e) => {
        e.stopPropagation();
        onLookup();
      }}
      style={{ position: 'fixed', top: pos.top, left: pos.left }}
      className="z-[64] inline-flex h-[32px] w-[32px] items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--paper)] text-[var(--primary)] shadow-[0_6px_18px_rgba(35,26,29,0.18)] transition-colors hover:bg-[var(--primary)] hover:text-[var(--primary-ink)]"
    >
      <MagnifyingGlass size={16} weight="bold" aria-hidden="true" />
    </button>,
    document.body,
  );
}

interface SelectionContextMenuProps {
  text: string;
  clientX: number;
  clientY: number;
  onLookup: () => void;
  onFindInBook: () => void;
  onCopy: () => void;
  onClose: () => void;
}

const MENU_WIDTH = 204;
const MENU_HEIGHT_EST = 132;

export function SelectionContextMenu({
  text,
  clientX,
  clientY,
  onLookup,
  onFindInBook,
  onCopy,
  onClose,
}: SelectionContextMenuProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const pos = useMemo(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
    const left = Math.max(8, Math.min(clientX, vw - MENU_WIDTH - 8));
    const top = Math.max(8, Math.min(clientY, vh - MENU_HEIGHT_EST - 8));
    return { left, top };
  }, [clientX, clientY]);

  const preview = text.length > 26 ? `${text.slice(0, 26).trim()}…` : text;

  return createPortal(
    <>
      <div
        aria-hidden="true"
        data-note-editor="true"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={onClose}
        onContextMenu={(e) => {
          e.preventDefault();
          onClose();
        }}
        className="fixed inset-0 z-[64]"
      />
      <div
        role="menu"
        aria-label="Selection actions"
        data-note-editor="true"
        onPointerDown={(e) => e.stopPropagation()}
        style={{ position: 'fixed', top: pos.top, left: pos.left, width: MENU_WIDTH }}
        className="z-[65] overflow-hidden rounded-[9px] border border-[var(--border-strong)] bg-[var(--paper)] py-1 shadow-[0_14px_32px_rgba(35,26,29,0.2),0_2px_6px_rgba(35,26,29,0.08)]"
      >
        <button
          type="button"
          role="menuitem"
          onClick={onLookup}
          className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] font-medium text-[var(--ink)] transition-colors hover:bg-[var(--primary-tint)] hover:text-[var(--primary)]"
        >
          <BookOpenText size={16} className="shrink-0" aria-hidden="true" />
          <span className="min-w-0 truncate">
            Look up <span className="font-normal text-[var(--ink-muted)]">“{preview}”</span>
          </span>
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={onFindInBook}
          className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] font-medium text-[var(--ink)] transition-colors hover:bg-[var(--desk)]"
        >
          <MagnifyingGlass size={16} className="shrink-0 text-[var(--ink-secondary)]" aria-hidden="true" />
          <span>Find in book</span>
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={onCopy}
          className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] font-medium text-[var(--ink)] transition-colors hover:bg-[var(--desk)]"
        >
          <Copy size={16} className="shrink-0 text-[var(--ink-secondary)]" aria-hidden="true" />
          <span>Copy</span>
        </button>
      </div>
    </>,
    document.body,
  );
}

interface SelectionLookupPopoverProps {
  query: string;
  anchorRect: SelectionRect;
  context?: LookupContext;
  canInsertNote: boolean;
  isMobile?: boolean;
  onInsertNote?: (shortText: string) => void;
  onClose: () => void;
}

const POPOVER_WIDTH = 376;
const POPOVER_MAX_HEIGHT = 430;

function formatNoteText(text: string, firstSentenceOnly = false): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!firstSentenceOnly || cleaned.length <= 220) {
    return cleaned;
  }
  const firstSentence = cleaned.split(/(?<=[.!?])\s+/)[0] ?? cleaned;
  return firstSentence.trim();
}

export function SelectionLookupPopover({
  query,
  anchorRect,
  context,
  canInsertNote,
  isMobile = false,
  onInsertNote,
  onClose,
}: SelectionLookupPopoverProps) {
  const openedAtRef = useRef(performance.now());
  const [history, setHistory] = useState<string[]>([query]);
  const [retryToken, setRetryToken] = useState(0);
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<WebLookupResult | null>(null);
  const [detailWiki, setDetailWiki] = useState<WikiSummary | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [showOtherMeanings, setShowOtherMeanings] = useState(false);

  const activeQuery = history[history.length - 1] ?? query;

  useEffect(() => {
    openedAtRef.current = performance.now();
    setHistory([query]);
    setDetailWiki(null);
    setShowOtherMeanings(false);
  }, [query]);

  useEffect(() => {
    setShowOtherMeanings(false);
  }, [activeQuery]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setDetailWiki(null);

    performWebLookup(activeQuery, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setResult(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!controller.signal.aborted) {
          setResult({
            query: activeQuery,
            status: 'error',
            dictionary: null,
            wikiSummary: null,
            wikiHits: [],
            errorMessage: 'Could not reach lookup services right now.',
          });
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [activeQuery, retryToken]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const isSheet =
    isMobile || (typeof window !== 'undefined' && window.innerWidth < 640);

  const layoutStyle = useMemo(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
    if (isSheet) {
      return {
        position: 'fixed' as const,
        left: 12,
        right: 12,
        bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
        maxHeight: Math.min(POPOVER_MAX_HEIGHT, vh - 80),
      };
    }
    const width = Math.min(POPOVER_WIDTH, vw - 24);
    const left = Math.max(12, Math.min(anchorRect.left, vw - width - 12));
    const spaceBelow = vh - anchorRect.bottom - 20;
    const spaceAbove = anchorRect.top - 20;
    const openBelow = spaceBelow >= 280 || spaceBelow >= spaceAbove;
    const maxHeight = Math.max(
      220,
      Math.min(POPOVER_MAX_HEIGHT, openBelow ? spaceBelow : spaceAbove),
    );
    const top = openBelow
      ? Math.max(12, anchorRect.bottom + 8)
      : Math.max(12, anchorRect.top - maxHeight - 8);
    return { position: 'fixed' as const, top, left, width, maxHeight };
  }, [anchorRect, isSheet]);

  const handleOpenWikiHit = (title: string) => {
    setDetailLoading(true);
    fetchWikipediaSummary(title)
      .then((summary) => {
        if (summary) setDetailWiki(summary);
      })
      .finally(() => setDetailLoading(false));
  };

  const handlePlayAudio = (url: string) => {
    try {
      const audio = new Audio(url);
      void audio.play().catch(() => {
        // Ignore playback restrictions silently
      });
    } catch {
      // Ignore Audio errors silently
    }
  };

  const canGoBack = detailWiki !== null || history.length > 1;
  const handleBack = () => {
    if (detailWiki) {
      setDetailWiki(null);
      return;
    }
    if (history.length > 1) {
      setHistory((prev) => prev.slice(0, -1));
    }
  };

  const rankedDict = useMemo(() => {
    if (!result?.dictionary) return null;
    return rankDictionaryForContext(
      result.dictionary,
      history.length === 1 ? context : undefined,
    );
  }, [result, history.length, context]);

  const displayedWiki = detailWiki ?? result?.wikiSummary ?? null;
  const remainingWikiHits =
    result && !detailWiki
      ? result.wikiHits.filter(
          (h) => h.title.toLowerCase() !== result.wikiSummary?.title.toLowerCase(),
        )
      : [];

  return createPortal(
    <>
      <div
        aria-hidden="true"
        data-note-editor="true"
        onPointerDown={(e) => {
          e.stopPropagation();
          if (performance.now() - openedAtRef.current < 320) return;
          onClose();
        }}
        onClick={(e) => e.stopPropagation()}
        className={`fixed inset-0 z-[64] ${isSheet ? 'bg-black/25' : ''}`}
      />

      <div
        role="dialog"
        aria-label="Word and passage lookup"
        data-note-editor="true"
        onPointerDown={(e) => e.stopPropagation()}
        style={layoutStyle}
        className="z-[65] flex flex-col overflow-hidden rounded-[11px] border border-[var(--border-strong)] bg-[var(--paper)] shadow-[0_18px_42px_rgba(35,26,29,0.24),0_2px_8px_rgba(35,26,29,0.08)]"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--canvas)] px-3 py-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {canGoBack && (
              <button
                type="button"
                onClick={handleBack}
                aria-label="Back"
                className="inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[5px] text-[var(--ink-secondary)] hover:bg-[var(--desk)] hover:text-[var(--ink)]"
              >
                <ArrowLeft size={15} />
              </button>
            )}
            <BookOpenText size={15} className="shrink-0 text-[var(--primary)]" aria-hidden="true" />
            <span className="truncate text-[13px] font-semibold text-[var(--ink)]">
              {detailWiki ? detailWiki.title : activeQuery}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close lookup"
            className="inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[5px] text-[var(--ink-muted)] hover:bg-[var(--desk)] hover:text-[var(--ink)]"
          >
            <X size={15} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3 text-[13px] text-[var(--ink)]">
          {loading || detailLoading ? (
            <div className="space-y-2.5" aria-live="polite" aria-label="Loading lookup">
              <div className="h-3.5 w-2/5 animate-pulse rounded bg-[var(--desk)]" />
              <div className="h-3 w-full animate-pulse rounded bg-[var(--desk)]" />
              <div className="h-3 w-5/6 animate-pulse rounded bg-[var(--desk)]" />
              <div className="h-3 w-2/3 animate-pulse rounded bg-[var(--desk)]" />
            </div>
          ) : result?.status === 'offline' ? (
            <div className="flex flex-col items-center gap-2 py-5 text-center">
              <WifiSlash size={24} className="text-[var(--ink-muted)]" aria-hidden="true" />
              <p className="font-medium text-[var(--ink)]">You appear to be offline</p>
              <p className="max-w-[260px] text-[12px] text-[var(--ink-muted)]">
                Reconnect to look up words and Wikipedia summaries. Your book stays available offline.
              </p>
              <button
                type="button"
                onClick={() => setRetryToken((t) => t + 1)}
                className="mt-1 rounded-[6px] border border-[var(--border-strong)] bg-[var(--canvas)] px-3 py-1.5 text-[12px] font-medium text-[var(--ink)] hover:bg-[var(--desk)]"
              >
                Retry
              </button>
            </div>
          ) : result?.status === 'error' ? (
            <div className="flex flex-col items-center gap-2 py-5 text-center">
              <p className="font-medium text-[var(--ink)]">Lookup unavailable</p>
              <p className="max-w-[260px] text-[12px] text-[var(--ink-muted)]">
                {result.errorMessage ?? 'Could not fetch definitions right now.'}
              </p>
              <button
                type="button"
                onClick={() => setRetryToken((t) => t + 1)}
                className="mt-1 rounded-[6px] border border-[var(--border-strong)] bg-[var(--canvas)] px-3 py-1.5 text-[12px] font-medium text-[var(--ink)] hover:bg-[var(--desk)]"
              >
                Retry
              </button>
            </div>
          ) : result?.status === 'empty' ? (
            <div className="py-6 text-center">
              <p className="font-medium text-[var(--ink)]">No matches found</p>
              <p className="mt-1 text-[12px] text-[var(--ink-muted)]">
                Try selecting a single word or shorter phrase.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Dictionary / Wiktionary Section */}
              {!detailWiki && result?.dictionary && (
                <section aria-label="Dictionary definition">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-display text-[17px] font-semibold text-[var(--ink)]">
                        {result.dictionary.word}
                      </span>
                      {result.dictionary.phonetic && (
                        <span className="text-[12px] text-[var(--ink-muted)]">
                          {result.dictionary.phonetic}
                        </span>
                      )}
                      {result.dictionary.audioUrl && (
                        <button
                          type="button"
                          onClick={() => handlePlayAudio(result.dictionary!.audioUrl!)}
                          aria-label="Play pronunciation"
                          title="Play pronunciation"
                          className="inline-flex h-[24px] w-[24px] items-center justify-center rounded-full text-[var(--primary)] hover:bg-[var(--primary-tint)]"
                        >
                          <SpeakerHigh size={14} />
                        </button>
                      )}
                    </div>
                    <span className="shrink-0 text-[10.5px] font-medium uppercase tracking-wide text-[var(--ink-muted)]">
                      {result.dictionary.source === 'wiktionary' ? 'Wiktionary' : 'Dictionary'}
                    </span>
                  </div>

                  <div className="mt-2.5 space-y-3">
                    {rankedDict?.bestMatch ? (
                      <>
                        <div className="border-l-2 border-[var(--primary)] pl-2.5">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--primary)]">
                            {rankedDict.bestMatch.partOfSpeech}
                            <span className="font-normal normal-case tracking-normal text-[var(--ink-muted)]">
                              {' '}· {rankedDict.bestMatch.reason ?? 'In this context'}
                            </span>
                          </p>
                          <div className="mt-1 flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1 leading-snug">
                              <p className="text-[13.5px] font-medium text-[var(--ink)]">
                                {rankedDict.bestMatch.definition}
                              </p>
                              {rankedDict.bestMatch.example && (
                                <p className="mt-0.5 text-[12px] italic text-[var(--ink-muted)]">
                                  “{rankedDict.bestMatch.example}”
                                </p>
                              )}
                            </div>
                            {canInsertNote && onInsertNote && (
                              <button
                                type="button"
                                title="Add as note above selection"
                                aria-label="Add definition as note"
                                onClick={() =>
                                  onInsertNote(formatNoteText(rankedDict.bestMatch!.definition))
                                }
                                className="inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-[5px] text-[var(--ink-muted)] hover:bg-[var(--primary-tint)] hover:text-[var(--primary)]"
                              >
                                <NotePencil size={14} />
                              </button>
                            )}
                          </div>
                          {rankedDict.bestMatch.synonyms.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1">
                              <span className="text-[11px] text-[var(--ink-muted)]">Similar:</span>
                              {rankedDict.bestMatch.synonyms.map((syn) => (
                                <button
                                  key={syn}
                                  type="button"
                                  onClick={() => setHistory((prev) => [...prev, syn])}
                                  className="rounded-[4px] border border-[var(--border)] bg-[var(--canvas)] px-1.5 py-0.5 text-[11px] text-[var(--ink-secondary)] hover:border-[var(--primary)] hover:text-[var(--primary)]"
                                >
                                  {syn}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {rankedDict.otherCount > 0 && (
                          <div>
                            <button
                              type="button"
                              onClick={() => setShowOtherMeanings((open) => !open)}
                              aria-expanded={showOtherMeanings}
                              className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
                            >
                              {showOtherMeanings ? (
                                <CaretDown size={13} aria-hidden="true" />
                              ) : (
                                <CaretRight size={13} aria-hidden="true" />
                              )}
                              <span>
                                {showOtherMeanings
                                  ? 'Hide other meanings'
                                  : `Show ${rankedDict.otherCount} other ${rankedDict.otherCount === 1 ? 'meaning' : 'meanings'}`}
                              </span>
                            </button>

                            {showOtherMeanings && (
                              <div className="mt-2.5 space-y-3 border-t border-[var(--border)] pt-2.5">
                                {rankedDict.otherMeanings.map((meaning) => (
                                  <div key={meaning.partOfSpeech}>
                                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                                      {meaning.partOfSpeech}
                                    </p>
                                    <ol className="mt-1 space-y-2">
                                      {meaning.definitions.map((def, idx) => (
                                        <li
                                          key={`${meaning.partOfSpeech}-${idx}`}
                                          className="flex items-start justify-between gap-2"
                                        >
                                          <div className="min-w-0 flex-1 leading-snug">
                                            <p className="text-[12.5px] text-[var(--ink-secondary)]">
                                              {def.definition}
                                            </p>
                                            {def.example && (
                                              <p className="mt-0.5 text-[11.5px] italic text-[var(--ink-muted)]">
                                                “{def.example}”
                                              </p>
                                            )}
                                          </div>
                                          {canInsertNote && onInsertNote && (
                                            <button
                                              type="button"
                                              title="Add as note above selection"
                                              aria-label="Add definition as note"
                                              onClick={() =>
                                                onInsertNote(formatNoteText(def.definition))
                                              }
                                              className="inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-[5px] text-[var(--ink-muted)] hover:bg-[var(--primary-tint)] hover:text-[var(--primary)]"
                                            >
                                              <NotePencil size={14} />
                                            </button>
                                          )}
                                        </li>
                                      ))}
                                    </ol>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    ) : (
                      result.dictionary.meanings.map((meaning) => (
                        <div key={meaning.partOfSpeech}>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--primary)]">
                            {meaning.partOfSpeech}
                          </p>
                          <ol className="mt-1 space-y-2">
                            {meaning.definitions.map((def, idx) => (
                              <li
                                key={`${meaning.partOfSpeech}-${idx}`}
                                className="flex items-start justify-between gap-2"
                              >
                                <div className="min-w-0 flex-1 leading-snug">
                                  <p className="text-[13px] text-[var(--ink)]">{def.definition}</p>
                                  {def.example && (
                                    <p className="mt-0.5 text-[12px] italic text-[var(--ink-muted)]">
                                      “{def.example}”
                                    </p>
                                  )}
                                </div>
                                {canInsertNote && onInsertNote && (
                                  <button
                                    type="button"
                                    title="Add as note above selection"
                                    aria-label="Add definition as note"
                                    onClick={() => onInsertNote(formatNoteText(def.definition))}
                                    className="inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-[5px] text-[var(--ink-muted)] hover:bg-[var(--primary-tint)] hover:text-[var(--primary)]"
                                  >
                                    <NotePencil size={14} />
                                  </button>
                                )}
                              </li>
                            ))}
                          </ol>

                          {meaning.synonyms.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1">
                              <span className="text-[11px] text-[var(--ink-muted)]">Similar:</span>
                              {meaning.synonyms.map((syn) => (
                                <button
                                  key={syn}
                                  type="button"
                                  onClick={() => setHistory((prev) => [...prev, syn])}
                                  className="rounded-[4px] border border-[var(--border)] bg-[var(--canvas)] px-1.5 py-0.5 text-[11px] text-[var(--ink-secondary)] hover:border-[var(--primary)] hover:text-[var(--primary)]"
                                >
                                  {syn}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </section>
              )}

              {/* Wikipedia Summary Section */}
              {displayedWiki && (
                <section
                  aria-label="Wikipedia summary"
                  className={
                    !detailWiki && result?.dictionary
                      ? 'border-t border-[var(--border)] pt-3'
                      : undefined
                  }
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10.5px] font-medium uppercase tracking-wide text-[var(--ink-muted)]">
                        Wikipedia
                      </span>
                      <h3 className="font-display text-[15px] font-semibold leading-tight text-[var(--ink)]">
                        {displayedWiki.title}
                      </h3>
                      {displayedWiki.description && (
                        <p className="mt-0.5 text-[11.5px] text-[var(--ink-muted)]">
                          {displayedWiki.description}
                        </p>
                      )}
                    </div>
                    {canInsertNote && onInsertNote && (
                      <button
                        type="button"
                        title="Add summary as note above selection"
                        aria-label="Add summary as note"
                        onClick={() => onInsertNote(formatNoteText(displayedWiki.extract, true))}
                        className="inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-[5px] text-[var(--ink-muted)] hover:bg-[var(--primary-tint)] hover:text-[var(--primary)]"
                      >
                        <NotePencil size={14} />
                      </button>
                    )}
                  </div>

                  <p className="mt-2 text-[12.5px] leading-relaxed text-[var(--ink-secondary)]">
                    {displayedWiki.extract}
                  </p>
                </section>
              )}

              {/* Related Wikipedia Articles (drill down right inside the card) */}
              {remainingWikiHits.length > 0 && (
                <section
                  aria-label="Related Wikipedia articles"
                  className="border-t border-[var(--border)] pt-3"
                >
                  <p className="mb-1.5 text-[10.5px] font-medium uppercase tracking-wide text-[var(--ink-muted)]">
                    More on Wikipedia
                  </p>
                  <ul className="space-y-1.5">
                    {remainingWikiHits.map((hit) => (
                      <li key={hit.pageid}>
                        <button
                          type="button"
                          onClick={() => handleOpenWikiHit(hit.title)}
                          className="block w-full rounded-[6px] px-2 py-1.5 text-left transition-colors hover:bg-[var(--desk)]"
                        >
                          <span className="block text-[12.5px] font-semibold text-[var(--ink)]">
                            {hit.title}
                          </span>
                          {hit.snippet && (
                            <span className="line-clamp-2 block text-[11.5px] leading-snug text-[var(--ink-muted)]">
                              {hit.snippet}
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {(displayedWiki || result?.dictionary?.source === 'wiktionary') && (
                <p className="border-t border-[var(--border)] pt-2 text-[10.5px] text-[var(--ink-muted)]">
                  Content from{' '}
                  {displayedWiki && result?.dictionary?.source === 'wiktionary'
                    ? 'Wikipedia & Wiktionary'
                    : displayedWiki
                      ? 'Wikipedia'
                      : 'Wiktionary'}{' '}
                  (CC BY-SA 4.0)
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </>,
    document.body,
  );
}
