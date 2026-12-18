// entrypoints/sidepanel/components/UsageBudgetCard.tsx
// Displays real-time Anthropic usage limits in the side panel dashboard.
//
// Data source: /api/organizations/{orgId}/usage (fetched by content script on
// page load and after each response, stored as usageLimits:{accountId}).
// The numbers here match claude.ai/settings/limits exactly -- no estimation.
//
// Tier dispatch:
//   - session     → original Pro/Personal/Max layout: session bar + weekly bar
//   - credit      → Enterprise: a single monthly spend bar in dollars
//   - unsupported → explicit "we can't read this account type" empty state
//
// Empty states:
//   - !isClaudeTab && !budget → prompt the user to open claude.ai
//   - isClaudeTab but no usable budget → tell them this account isn't supported
//
// Props: typed budget result from lib/usage-budget.ts plus the tab-awareness
// flag from useDashboardData.ts. Components further down receive pre-computed
// state and never touch chrome.* directly.

import React from 'react';
import type { UsageBudgetResult, UsageBudgetSession, UsageBudgetCredit, BudgetZone } from '../../../lib/message-types';
import { classifyZone } from '../../../lib/usage-budget';
import { formatEtaLabel, type WeeklyEta } from '../../../lib/weekly-cap-eta';
import { formatCurrencyCents, formatTokens, formatCost } from '../../../lib/format';
import type { SpendTrajectory, TopSpender } from '../../../lib/spend-trajectory';
import type { DualWindowCapEstimate, WindowCapEstimate, CalibrationConfidence } from '../../../lib/token-economics';
import type { WindowLedgerEntry, WindowTokenLedger, TurnUsageLogEntry } from '../../../lib/conversation-store';
import { buildUsageCsv, buildUsageJson } from '../../../lib/usage-export';

interface Props {
    budget: UsageBudgetResult | null;
    /**
     * True when the active tab is on claude.ai. Drives the empty-state copy:
     * off-tab users get a prompt to open claude.ai; on-tab users with no usable
     * data get the "account type not supported" message.
     */
    isClaudeTab: boolean;
    /**
     * Weekly-cap ETA from the weekly-cap ETA agent. Null until enough snapshots
     * have accumulated, or when usage is flat/declining, or post-reset.
     * Session tier only; credit/unsupported cards never receive this.
     */
    weeklyEta?: WeeklyEta | null;
    /**
     * Calibrated token capacity estimates for the 5-hour session and 7-day weekly windows.
     */
    windowCapEstimate?: DualWindowCapEstimate | null;
    /** Full 5h/7d window ledger (active + archived cycles) for history & export. */
    windowLedger?: WindowTokenLedger | null;
    /** Per-turn usage log with before/after 5h & 7d % for CSV/JSON export. */
    usageTurnLog?: TurnUsageLogEntry[];
    /**
     * Month-end spend projection. Credit-tier only; null on session/unsupported
     * tiers and until at least 7 distinct cost-bearing days have accumulated
     * in the current month.
     */
    spendTrajectory?: SpendTrajectory | null;
    /**
     * Top conversations of the current month, ranked descending by total cost,
     * with subjects already resolved by the dashboard hook.
     * Credit-tier only; empty array everywhere else.
     */
    topSpendConversations?: TopSpender[];
}

// Zone-to-label mapping for the dot and fills. Mirrors the health dot
// pattern in ActiveConversation.tsx. The credit variant replaces the zone
// name with a tier label ("Enterprise") because the four-zone vocabulary
// does not translate cleanly to a single monthly bar.
const ZONE_LABELS: Record<BudgetZone, string> = {
    comfortable: 'Confortável',
    moderate: 'Moderado',
    tight: 'Apertado',
    critical: 'Crítico',
};

export default function UsageBudgetCard({
    budget,
    isClaudeTab,
    windowCapEstimate,
    windowLedger,
    usageTurnLog = [],
    weeklyEta,
    spendTrajectory,
    topSpendConversations,
}: Props) {
    // No data at all + the user is on a tab where we cannot fetch any.
    // Surface the obvious next action rather than a silent empty card.
    if (!budget && !isClaudeTab) {
        return (
            <div className="lco-dash-budget lco-dash-budget--empty">
                <p className="lco-dash-placeholder">Abra o claude.ai para carregar os dados de uso</p>
            </div>
        );
    }

    // We are on claude.ai but the response did not match either tier shape we
    // know about. This is the honest state for Teams accounts (and possibly
    // future tiers): we fetched, parsed, and found nothing actionable. Better
    // than silently rendering empty bars that look like a fresh session.
    if (!budget || budget.kind === 'unsupported') {
        return (
            <div className="lco-dash-budget lco-dash-budget--empty">
                <p className="lco-dash-placeholder">Ainda não é possível ler o uso neste tipo de conta</p>
            </div>
        );
    }

    // Session and credit each get their own render path; the discriminator on
    // `budget.kind` lets TypeScript narrow into the right field set.
    return budget.kind === 'session'
        ? <SessionBudget
            budget={budget}
            eta={weeklyEta ?? null}
            capEstimate={windowCapEstimate ?? null}
            ledger={windowLedger ?? null}
            turnLog={usageTurnLog}
        />
        : <CreditBudget
            budget={budget}
            trajectory={spendTrajectory ?? null}
            topSpenders={topSpendConversations ?? []}
        />;
}

// ── Session variant (Pro / Personal / Max) ───────────────────────────────────

const CONFIDENCE_LABELS: Record<CalibrationConfidence, string> = {
    calibrating: 'calibrando',
    low: 'conf. baixa',
    medium: 'conf. média',
    high: 'calibrado',
};

function formatCapSummary(est: WindowCapEstimate | null): string | null {
    if (!est) return null;
    if (est.estimatedCapTokens !== null && est.estimatedRemainingTokens !== null) {
        const used = est.estimatedUsedTokens !== null ? formatTokens(est.estimatedUsedTokens) : formatTokens(est.measuredTokensInWindow);
        return `~${used} / ~${formatTokens(est.estimatedCapTokens)} tok · ~${formatTokens(est.estimatedRemainingTokens)} restantes`;
    }
    if (est.measuredTokensInWindow > 0) {
        return `${formatTokens(est.measuredTokensInWindow)} tok medidos (calibrando limite…)`;
    }
    return null;
}

function triggerDownload(content: string, filename: string, mimeType: string): void {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

function formatCycleDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat('pt-BR', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(d);
}

function cycleTokens(entry: WindowLedgerEntry): number {
    return (
        entry.totalInputTokens +
        entry.totalOutputTokens +
        entry.totalCacheCreationTokens +
        entry.totalCacheReadTokens
    );
}

function SessionBudget({
    budget,
    eta,
    capEstimate,
    ledger,
    turnLog,
}: {
    budget: UsageBudgetSession;
    eta: WeeklyEta | null;
    capEstimate: DualWindowCapEstimate | null;
    ledger: WindowTokenLedger | null;
    turnLog: TurnUsageLogEntry[];
}) {
    const { sessionPct, weeklyPct, sessionMinutesUntilReset, weeklyResetLabel, zone, statusLabel } = budget;

    // Clamp to [0, 100] for the bar fill. The API returns 0-100 already, but
    // defensive clamping prevents scaleX values outside [0, 1].
    const safeSessionPct = Math.min(Math.max(sessionPct, 0), 100);
    const safeWeeklyPct = Math.min(Math.max(weeklyPct, 0), 100);

    // Format session reset: "53 min" | "1h 12m" | "now"
    const resetText = formatSessionReset(sessionMinutesUntilReset);
    const sessionCapLine = formatCapSummary(capEstimate?.fiveHour ?? null);
    const weeklyCapLine = formatCapSummary(capEstimate?.sevenDay ?? null);
    const hasAnyMeasuredTokens =
        (capEstimate?.fiveHour.measuredTokensInWindow ?? 0) > 0 ||
        (capEstimate?.sevenDay.measuredTokensInWindow ?? 0) > 0 ||
        capEstimate?.fiveHour.estimatedCapTokens !== null ||
        capEstimate?.sevenDay.estimatedCapTokens !== null;

    return (
        <div className="lco-dash-budget">
            {/* Header: zone dot + zone label */}
            <div className="lco-dash-budget-header">
                <span className={`lco-dash-budget-dot lco-dash-budget-dot--${zone}`} />
                <span className="lco-dash-budget-zone-label">{ZONE_LABELS[zone]}</span>
            </div>

            {/* Primary status line */}
            <p className="lco-dash-budget-status">{statusLabel}</p>

            {/* Session bar */}
            <div className="lco-dash-budget-row">
                <span className="lco-dash-budget-row-label">Sessão</span>
                <div className="lco-dash-budget-bar">
                    <div
                        className={`lco-dash-budget-fill lco-dash-budget-fill--${zone}`}
                        style={{ transform: `scaleX(${safeSessionPct / 100})` }}
                    />
                </div>
                <span className="lco-dash-budget-row-pct">{Math.round(safeSessionPct)}%</span>
            </div>
            {sessionCapLine && (
                <p className="lco-dash-budget-cap-line">
                    <span>{sessionCapLine}</span>
                    {capEstimate && (
                        <span className={`lco-dash-cap-badge lco-dash-cap-badge--${capEstimate.fiveHour.confidence}`}>
                            {CONFIDENCE_LABELS[capEstimate.fiveHour.confidence]}
                        </span>
                    )}
                </p>
            )}

            {/* Weekly bar uses its own zone based on weeklyPct alone. */}
            <div className="lco-dash-budget-row">
                <span className="lco-dash-budget-row-label">Semanal</span>
                <div className="lco-dash-budget-bar">
                    <div
                        className={`lco-dash-budget-fill lco-dash-budget-fill--${classifyZone(weeklyPct)}`}
                        style={{ transform: `scaleX(${safeWeeklyPct / 100})` }}
                    />
                </div>
                <span className="lco-dash-budget-row-pct">{Math.round(safeWeeklyPct)}%</span>
            </div>
            {weeklyCapLine && (
                <p className="lco-dash-budget-cap-line">
                    <span>{weeklyCapLine}</span>
                    {capEstimate && (
                        <span className={`lco-dash-cap-badge lco-dash-cap-badge--${capEstimate.sevenDay.confidence}`}>
                            {CONFIDENCE_LABELS[capEstimate.sevenDay.confidence]}
                        </span>
                    )}
                </p>
            )}

            {/* ETA projection */}
            {eta !== null && (
                <p className="lco-dash-budget-eta">{formatEtaLine(eta)}</p>
            )}

            {/* Reset times */}
            <div className="lco-dash-budget-resets">
                <span>Sessão reinicia em {resetText}</span>
                <span>Semanal reinicia {weeklyResetLabel}</span>
            </div>

            {/* Expandable Token Cap Breakdown + Cycle History + Export */}
            {capEstimate && (hasAnyMeasuredTokens || turnLog.length > 0) && (
                <details className="lco-dash-budget-spenders lco-dash-cap-details">
                    <summary className="lco-dash-budget-spenders-summary">
                        Detalhamento e histórico de limites (5h e 7d)
                    </summary>
                    <div className="lco-dash-cap-grid">
                        <CapBreakdownBlock title="Janela de 5 horas" est={capEstimate.fiveHour} />
                        <CapBreakdownBlock title="Semanal (7 dias)" est={capEstimate.sevenDay} />
                    </div>
                    {ledger && (
                        <CycleHistorySection ledger={ledger} />
                    )}
                    <div className="lco-dash-export-row">
                        <button
                            type="button"
                            className="lco-dash-export-btn"
                            onClick={() => {
                                const dateTag = new Date().toISOString().slice(0, 10);
                                triggerDownload(
                                    buildUsageCsv(turnLog),
                                    `saar-usage-turns-${dateTag}.csv`,
                                    'text/csv;charset=utf-8',
                                );
                            }}
                        >
                            Exportar CSV ({turnLog.length})
                        </button>
                        <button
                            type="button"
                            className="lco-dash-export-btn"
                            onClick={() => {
                                const dateTag = new Date().toISOString().slice(0, 10);
                                triggerDownload(
                                    buildUsageJson(ledger, turnLog),
                                    `saar-usage-windows-${dateTag}.json`,
                                    'application/json;charset=utf-8',
                                );
                            }}
                        >
                            Exportar JSON
                        </button>
                    </div>
                </details>
            )}
        </div>
    );
}

function CycleHistorySection({ ledger }: { ledger: WindowTokenLedger }) {
    const fiveHourCycles = [
        ...(ledger.fiveHour ? [{ entry: ledger.fiveHour, active: true }] : []),
        ...[...ledger.fiveHourHistory].reverse().slice(0, 5).map((entry) => ({ entry, active: false })),
    ];
    const sevenDayCycles = [
        ...(ledger.sevenDay ? [{ entry: ledger.sevenDay, active: true }] : []),
        ...[...ledger.sevenDayHistory].reverse().slice(0, 4).map((entry) => ({ entry, active: false })),
    ];

    if (fiveHourCycles.length === 0 && sevenDayCycles.length === 0) return null;

    const renderList = (label: string, items: Array<{ entry: WindowLedgerEntry; active: boolean }>) => {
        if (items.length === 0) return null;
        return (
            <div className="lco-dash-cycle-group">
                <div className="lco-dash-cycle-title">{label}</div>
                {items.map(({ entry, active }) => {
                    const tokens = cycleTokens(entry);
                    const deltaPct = typeof entry.monitoredDeltaPct === 'number'
                        ? Math.max(0, entry.monitoredDeltaPct)
                        : Math.max(0, entry.latestUtilization - entry.initialUtilization);
                    const per1Pct = deltaPct >= 1 ? Math.round(tokens / deltaPct) : null;
                    const modelKeys = Object.keys(entry.byModel);
                    return (
                        <div key={`${label}-${entry.resetsAt}`} className="lco-dash-cycle-row">
                            <div className="lco-dash-cycle-top">
                                <span>{active ? 'Atual' : `Reinício ${formatCycleDate(entry.resetsAt)}`}</span>
                                <span>
                                    {Math.round(entry.initialUtilization)}%→{Math.round(entry.latestUtilization)}% (Δ{deltaPct.toFixed(1)}%)
                                </span>
                            </div>
                            <div className="lco-dash-cycle-sub">
                                {formatTokens(tokens)} tok · {entry.turnCount} turno{entry.turnCount === 1 ? '' : 's'}
                                {per1Pct !== null ? ` · 1%≈${formatTokens(per1Pct)}` : ' · calibrando'}
                                {modelKeys.length > 0 ? ` · ${modelKeys.map((m) => m.replace(/^claude-/, '')).join(', ')}` : ''}
                            </div>
                        </div>
                    );
                })}
            </div>
        );
    };

    return (
        <div className="lco-dash-cycle-history">
            {renderList('Ciclos de 5h', fiveHourCycles)}
            {renderList('Ciclos de 7d', sevenDayCycles)}
        </div>
    );
}

function CapBreakdownBlock({ title, est }: { title: string; est: WindowCapEstimate }) {
    return (
        <div className="lco-dash-cap-block">
            <div className="lco-dash-cap-block-head">
                <span>{title}</span>
                <span>{est.turnCountInWindow} turno{est.turnCountInWindow === 1 ? '' : 's'}</span>
            </div>
            <div className="lco-dash-cap-metrics">
                <span>1% ≈ {est.tokensPer1Pct !== null ? `${formatTokens(Math.round(est.tokensPer1Pct))} tok` : '—'}</span>
                <span>100% ≈ {est.estimatedCapTokens !== null ? `${formatTokens(est.estimatedCapTokens)} tok` : '—'}</span>
                {est.estimatedCapUsd !== null && (
                    <span>Eq. API ≈ {formatCost(est.estimatedCapUsd)}</span>
                )}
            </div>
            {est.estimatedRemainingInputEqTokens !== null && est.estimatedRemainingOutputEqTokens !== null && (
                <div className="lco-dash-cap-sub">
                    Restante s/ cache: ~{formatTokens(est.estimatedRemainingInputEqTokens)} ent · ~{formatTokens(est.estimatedRemainingOutputEqTokens)} saí
                </div>
            )}
            {est.modelRemainingEstimates.length > 0 && (
                <div className="lco-dash-cap-sub">
                    {est.modelRemainingEstimates
                        .map((m) => `${m.label} ~${formatTokens(m.inputEqTokens)}`)
                        .join(' · ')}{' '}
                    (ent. pura)
                </div>
            )}
            <div className="lco-dash-cap-sub">
                Ent {formatTokens(est.measuredInputTokens)} · Saí {formatTokens(est.measuredOutputTokens)}
                {est.measuredThinkingTokens > 0 && ` · Rac ${formatTokens(est.measuredThinkingTokens)}`}
                {est.measuredCacheReadTokens > 0 && ` · CacheL ${formatTokens(est.measuredCacheReadTokens)}`}
                {est.measuredCacheCreationTokens > 0 && ` · CacheE ${formatTokens(est.measuredCacheCreationTokens)}`}
            </div>
            {est.externalDeltaPct >= 0.5 && (
                <div className="lco-dash-cap-sub">
                    +{est.externalDeltaPct.toFixed(1)}% fora desta extensão (ignorado na calibração)
                </div>
            )}
        </div>
    );
}

// ── Credit variant (Enterprise) ──────────────────────────────────────────────

function CreditBudget({
    budget,
    trajectory,
    topSpenders,
}: {
    budget: UsageBudgetCredit;
    trajectory: SpendTrajectory | null;
    topSpenders: TopSpender[];
}) {
    const { utilizationPct, zone, statusLabel, resetLabel, currency, monthlyLimitCents } = budget;
    const safePct = Math.min(Math.max(utilizationPct, 0), 100);

    return (
        <div className="lco-dash-budget">
            {/* Header: zone dot drives the bar color, but the label is the tier
                name. "Comfortable / Moderate / Tight / Critical" applies to a
                rolling window — for a monthly credit pool, the user just wants
                to know what tier they're on. */}
            <div className="lco-dash-budget-header">
                <span className={`lco-dash-budget-dot lco-dash-budget-dot--${zone}`} />
                <span className="lco-dash-budget-zone-label">Enterprise</span>
            </div>

            {/* Primary status line: "$304.91 of $500.00 spent" */}
            <p className="lco-dash-budget-status">{statusLabel}</p>

            {/* Trajectory line: confidence-tiered projection, or a "need more data"
                placeholder when fewer than 7 cost-bearing days have accumulated this
                month. Hidden in the empty-state when there is nothing to say. */}
            <p className="lco-dash-budget-trajectory">
                {formatTrajectoryLine(trajectory, currency, monthlyLimitCents)}
            </p>

            {/* Single monthly spend bar */}
            <div className="lco-dash-budget-row">
                <span className="lco-dash-budget-row-label">Mensal</span>
                <div className="lco-dash-budget-bar">
                    <div
                        className={`lco-dash-budget-fill lco-dash-budget-fill--${zone}`}
                        style={{ transform: `scaleX(${safePct / 100})` }}
                    />
                </div>
                <span className="lco-dash-budget-row-pct">{Math.round(safePct)}%</span>
            </div>

            {/* Reset line: "Resets May 1" */}
            <div className="lco-dash-budget-resets">
                <span>{resetLabel}</span>
            </div>

            {/* Top spenders: native <details> for native expand/collapse without
                extra state. Hidden when there is nothing to rank yet. */}
            {topSpenders.length > 0 && (
                <details className="lco-dash-budget-spenders">
                    <summary className="lco-dash-budget-spenders-summary">
                        Principais conversas neste mês
                    </summary>
                    <div className="lco-dash-budget-spenders-list">
                        {topSpenders.map((spender) => (
                            <SpenderRow
                                key={spender.conversationId}
                                spender={spender}
                                currency={currency}
                            />
                        ))}
                    </div>
                </details>
            )}
        </div>
    );
}

function SpenderRow({
    spender,
    currency,
}: {
    spender: TopSpender;
    currency: string;
}) {
    return (
        <div className="lco-dash-budget-spender">
            <span className="lco-dash-budget-spender-subject">{spender.subject}</span>
            <span className="lco-dash-budget-spender-cost">
                {formatCurrencyCents(spender.totalCostCents, currency)}
            </span>
            <span className="lco-dash-budget-spender-turns">
                {spender.turnCount} turno{spender.turnCount === 1 ? '' : 's'}
            </span>
        </div>
    );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatSessionReset(minutes: number): string {
    if (minutes <= 0) return 'agora';
    if (minutes < 60) return `${minutes} min`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/**
 * Build the one-liner ETA coaching copy for the side-panel card.
 * Copy varies by confidence to calibrate the user's expectation of accuracy.
 */
function formatEtaLine(eta: WeeklyEta): string {
    const label = formatEtaLabel(eta.etaTimestamp);
    switch (eta.confidence) {
        case 'high':
            return `Neste ritmo, você atingirá o limite semanal em ${label}.`;
        case 'medium':
            return `Limite estimado: ${label}. A estimativa melhora ao longo do dia.`;
        case 'low':
            return `Estimando: limite em ${label}. Precisamos de mais dados para maior precisão.`;
    }
}

/**
 * Build the credit-tier trajectory line. Copy varies by confidence to set the
 * user's expectation; a null trajectory becomes the "need more data" placeholder
 * so the layout never collapses while the agent waits for enough samples.
 */
function formatTrajectoryLine(
    trajectory: SpendTrajectory | null,
    currency: string,
    monthlyLimitCents: number,
): string {
    if (!trajectory) {
        return 'Precisamos de 7+ dias de uso para projetar o fim do mês.';
    }
    const projected = formatCurrencyCents(trajectory.projectedSpentCents, currency);
    const limit = formatCurrencyCents(monthlyLimitCents, currency);
    const monthEnd = formatMonthEndLabel(trajectory.daysRemaining);
    switch (trajectory.confidence) {
        case 'high':
            return `Projeção de ${projected} de ${limit} até ${monthEnd}.`;
        case 'medium':
            return `Fim do mês estimado: ${projected} de ${limit}. A estimativa melhora na próxima semana.`;
        case 'low':
            return `Estimando: ${projected} de ${limit} até ${monthEnd}. Precisamos de mais dados para maior precisão.`;
    }
}

/** "Apr 30" / "May 1": the user-facing label for the projection target. */
function formatMonthEndLabel(daysRemaining: number): string {
    const target = new Date();
    target.setDate(target.getDate() + daysRemaining);
    return new Intl.DateTimeFormat('pt-BR', {
        month: 'short',
        day: 'numeric',
    }).format(target);
}
