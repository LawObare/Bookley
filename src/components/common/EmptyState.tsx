import type { ReactNode } from 'react';

interface EmptyStateProps {
  illustration: string;
  illustrationAlt: string;
  title: string;
  description: string;
  actionLabel?: string;
  actionIcon?: ReactNode;
  onAction?: () => void;
}

export function EmptyState({
  illustration,
  illustrationAlt,
  title,
  description,
  actionLabel,
  actionIcon,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <img
        src={illustration}
        alt={illustrationAlt}
        className="mb-6 h-auto w-[220px] max-w-full select-none"
        draggable={false}
      />
      <h2 className="font-display text-[length:var(--text-3xl)] font-bold leading-tight tracking-[-0.02em] text-[var(--ink)]">
        {title}
      </h2>
      <p className="mt-3 max-w-[380px] text-[length:var(--text-base)] leading-relaxed text-[var(--ink-muted)]">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-[7px] bg-[var(--primary)] px-5 py-2.5 text-[14px] font-semibold text-[var(--primary-ink)] transition-colors hover:bg-[var(--primary-hover)] active:bg-[var(--primary-pressed)]"
        >
          {actionIcon}
          <span>{actionLabel}</span>
        </button>
      )}
    </div>
  );
}
