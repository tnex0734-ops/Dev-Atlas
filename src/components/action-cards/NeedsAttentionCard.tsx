import React from 'react';
import { ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { NavSection } from '../../types';
import { RoleActionCardModel } from '../../services/actionCenterService';
import { ActionCardVisual } from './ActionCardVisual';

interface NeedsAttentionCardProps {
  model: RoleActionCardModel;
  onNavigate: (section: NavSection) => void;
  isLoading?: boolean;
  errorMessage?: string | null;
}

const SEVERITY_BADGE: Record<'critical' | 'high' | 'medium' | 'low', { label: string; classes: string }> = {
  critical: { label: 'Critical', classes: 'bg-rose-50 text-rose-800 border-rose-200' },
  high: { label: 'High', classes: 'bg-brand-orange-subtle text-brand-orange-text border-brand-orange-border' },
  medium: { label: 'Medium', classes: 'bg-amber-50 text-amber-900 border-amber-200' },
  low: { label: 'Low', classes: 'bg-surface-page text-ink-secondary border-surface-border' },
};

export const NeedsAttentionCard: React.FC<NeedsAttentionCardProps> = ({
  model,
  onNavigate,
  isLoading = false,
  errorMessage = null,
}) => {
  return (
    <section
      aria-labelledby={`needs-attention-title-${model.role}`}
      className="rounded-xl border border-surface-border bg-surface-card overflow-hidden"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] items-stretch">
        {/* Left: Primary Hierarchy — Title, Explanation, CTA, Prioritized Action Queue */}
        <div className="p-5 sm:p-6 space-y-5 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <h2
                id={`needs-attention-title-${model.role}`}
                className="type-editorial-card-title"
              >
                {model.title}
              </h2>
              <p className="text-sm sm:text-base text-ink-secondary leading-relaxed text-pretty max-w-2xl">
                {model.explanation}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate(model.primaryCtaSection)}
              className="btn-primary-orange shrink-0 self-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange-text focus-visible:ring-offset-2 active:scale-[0.98] disabled:opacity-50"
            >
              <span>{model.primaryCtaLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* State Handling: Loading / Error / Empty / Real Action List */}
          {isLoading ? (
            <div
              role="status"
              aria-busy="true"
              className="space-y-2.5 pt-2 border-t border-surface-subtle"
            >
              <span className="sr-only">Loading action items</span>
              <div className="h-10 rounded-lg bg-surface-page" />
              <div className="h-10 rounded-lg bg-surface-page" />
            </div>
          ) : errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-900"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          ) : model.items.length === 0 ? (
            <div className="pt-4 border-t border-surface-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h3 className="text-base font-semibold text-ink-primary">{model.emptyHeadline}</h3>
                  <p className="text-sm text-ink-muted mt-0.5">{model.emptyDescription}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(model.emptyActionSection)}
                className="btn-secondary-dark text-xs shrink-0 self-start sm:self-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange-text focus-visible:ring-offset-2 active:scale-[0.98]"
              >
                <span>{model.emptyActionLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-surface-subtle border-t border-surface-subtle">
              {model.items.map((item) => {
                const sevStyle = item.severity ? SEVERITY_BADGE[item.severity] : null;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onNavigate(item.targetSection)}
                      className="group w-full text-left py-3 px-2 -mx-2 rounded-lg hover:bg-surface-page focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange-text focus-visible:ring-offset-1 active:scale-[0.99] transition-colors flex items-start justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {item.code && (
                            <span className="font-mono text-xs font-bold text-ink-primary bg-surface-page border border-surface-border px-1.5 py-0.5 rounded tabular-nums">
                              {item.code}
                            </span>
                          )}
                          <span className="text-sm sm:text-base font-semibold text-ink-primary group-hover:text-brand-orange-text transition-colors break-words">
                            {item.title}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-ink-muted leading-snug">{item.reason}</p>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0 text-right">
                        <div className="flex items-center gap-1.5">
                          {sevStyle && (
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${sevStyle.classes}`}
                            >
                              {sevStyle.label}
                            </span>
                          )}
                          {!sevStyle && item.statusLabel && (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded border border-surface-border bg-surface-page text-ink-secondary">
                              {item.statusLabel}
                            </span>
                          )}
                          <ArrowRight
                            className="h-3.5 w-3.5 text-ink-muted group-hover:text-brand-orange-text transition-colors"
                            aria-hidden="true"
                          />
                        </div>
                        {(item.owner || item.date) && (
                          <span className="text-[11px] text-ink-muted font-mono tabular-nums">
                            {[item.owner, item.date].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Right: Role-Specific Vector Visual Motif (subordinate, crisp paper canvas) */}
        <div
          className="border-t lg:border-t-0 lg:border-l border-surface-subtle bg-surface-page p-4 sm:p-5 flex items-center justify-center"
          aria-hidden="true"
        >
          <div className="w-full max-w-[300px]">
            <ActionCardVisual asset={model.visualAsset} />
          </div>
        </div>
      </div>
    </section>
  );
};
