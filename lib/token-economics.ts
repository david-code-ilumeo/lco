// lib/token-economics.ts
// Pure agent: derives median token-to-session-% ratios, grouped by model.
//
// Architecture position: lib/ agent layer. Pure functions only; no DOM, no chrome.*, no storage.
// Input:  UsageDelta[] from getUsageDeltas() in lib/conversation-store.ts
// Output: TokenEconomicsResult (three Maps keyed by model string)
// Called by: entrypoints/sidepanel/hooks/useDashboardData.ts (loadTokenEconomics)
//            entrypoints/background.ts (GET_TOKEN_ECONOMICS handler)
//
// Why this exists: each model consumes session limit at a different rate. Knowing the
// median tokens-per-1% lets us flag conversations burning limit faster than expected.
// Knowing the median session-% per input token lets us predict what a draft message
// will cost before the user sends it (pre-submit intelligence, LCO-35).

import type { UsageDelta, WindowLedgerEntry, WindowTokenLedger } from './conversation-store';
import { lookupModel } from './pricing';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Output of computeTokenEconomics.
 * Both Maps are keyed by model name (e.g. "claude-sonnet-4-6").
 * A model is only present when it has at least MIN_SAMPLES valid delta records.
 */
export interface TokenEconomicsResult {
    /**
     * Median total tokens (input + output) consumed per 1% of session limit,
     * per model. Higher = less efficient per session percentage point.
     */
    medianTokensPer1Pct: Map<string, number>;
    /**
     * Median session % consumed per input token, per model.
     * Derived from: deltaUtilization / inputTokens for each delta record.
     * This implicitly accounts for the typical response size because
     * deltaUtilization captures the full round-trip cost (input + output + overhead).
     * Used by the Pre-Submit Agent (LCO-35) to predict draft cost from char count.
     */
    medianPctPerInputToken: Map<string, number>;
    /** Number of delta records used to compute the median for each model. */
    sampleSize: Map<string, number>;
}

// ── Constants ─────────────────────────────────────────────────────────────────

/**
 * Minimum number of valid delta records required before reporting a median.
 * Below this threshold, the sample is too small to be representative.
 * 5 is the minimum for a meaningful median with odd-count middle selection.
 */
export const MIN_SAMPLES = 5;

// ── Pure utility ──────────────────────────────────────────────────────────────

/**
 * Compute the median of an array of numbers.
 * For an odd count, returns the middle value.
 * For an even count, returns the average of the two middle values.
 * The array must be non-empty; callers are responsible for the MIN_SAMPLES gate.
 */
function median(sorted: number[]): number {
    const mid = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 1) {
        return sorted[mid];
    }
    return (sorted[mid - 1] + sorted[mid]) / 2;
}

// ── Main export ───────────────────────────────────────────────────────────────

/**
 * Derive the median tokens-per-1% of session limit for each model.
 *
 * Algorithm:
 *   1. Exclude records where deltaUtilization === 0 (no session consumed; division
 *      would produce Infinity and skew the median).
 *   2. Group by model. For each record, compute:
 *        tokensPerPct = (inputTokens + outputTokens) / deltaUtilization
 *   3. Skip models with fewer than MIN_SAMPLES valid records.
 *   4. Sort each model's values ascending and take the median.
 *
 * @param deltas - Array of UsageDelta records, typically from getUsageDeltas().
 *                 Only records with deltaUtilization > 0 contribute to the result.
 * @returns TokenEconomicsResult with Maps keyed by model string.
 *          Models below MIN_SAMPLES are absent from both Maps.
 */
export function computeTokenEconomics(deltas: UsageDelta[]): TokenEconomicsResult {
    // Group values by model, excluding zero-delta and zero-input records.
    const tokensPerPctByModel = new Map<string, number[]>();
    const pctPerInputByModel = new Map<string, number[]>();

    for (const delta of deltas) {
        if (delta.deltaUtilization === 0) continue;

        const totalTokens =
            delta.inputTokens +
            delta.outputTokens +
            (delta.cacheCreationInputTokens ?? 0) +
            (delta.cacheReadInputTokens ?? 0);
        const tokensPerPct = totalTokens / delta.deltaUtilization;
        const tppBucket = tokensPerPctByModel.get(delta.model) ?? [];
        tppBucket.push(tokensPerPct);
        tokensPerPctByModel.set(delta.model, tppBucket);

        // pctPerInputToken: how much session % does each input-equivalent token cost?
        // Weight cache creation (1.25x) and cache read (0.1x) into the denominator so
        // short follow-ups ("ok") on long cached threads do not produce absurd rates.
        const effectiveInputTokens =
            delta.inputTokens +
            (delta.cacheCreationInputTokens ?? 0) * 1.25 +
            (delta.cacheReadInputTokens ?? 0) * 0.1;
        if (effectiveInputTokens > 0) {
            const pctPerInput = delta.deltaUtilization / effectiveInputTokens;
            const ppiBucket = pctPerInputByModel.get(delta.model) ?? [];
            ppiBucket.push(pctPerInput);
            pctPerInputByModel.set(delta.model, ppiBucket);
        }
    }

    const medianTokensPer1Pct = new Map<string, number>();
    const medianPctPerInputToken = new Map<string, number>();
    const sampleSize = new Map<string, number>();

    for (const [model, values] of tokensPerPctByModel) {
        if (values.length < MIN_SAMPLES) continue;
        values.sort((a, b) => a - b);
        medianTokensPer1Pct.set(model, median(values));
        sampleSize.set(model, values.length);
    }

    for (const [model, values] of pctPerInputByModel) {
        if (values.length < MIN_SAMPLES) continue;
        values.sort((a, b) => a - b);
        medianPctPerInputToken.set(model, median(values));
    }

    return { medianTokensPer1Pct, medianPctPerInputToken, sampleSize };
}

// ── Window Token Capacity Estimator (5h & 7d) ────────────────────────────────

export type CalibrationConfidence = 'calibrating' | 'low' | 'medium' | 'high';

export interface ModelRemainingEstimate {
    label: string;
    model: string;
    inputEqTokens: number;
    outputEqTokens: number;
}

export interface WindowCapEstimate {
    /** Current window utilization % (0-100). */
    currentPct: number;
    /** Observed % delta covered by our monitored ledger in the active cycle. */
    observedDeltaPct: number;
    /** Utilization % jump observed outside this extension (e.g. Claude Code / mobile). */
    externalDeltaPct: number;
    /** Total tokens recorded in the active cycle (input + cache + output). */
    measuredTokensInWindow: number;
    measuredInputTokens: number;
    measuredOutputTokens: number;
    measuredThinkingTokens: number;
    measuredCacheReadTokens: number;
    measuredCacheCreationTokens: number;
    turnCountInWindow: number;
    /** Calibrated tokens per 1% of this window (in activeModel mix), or null if still calibrating. */
    tokensPer1Pct: number | null;
    /** Calibrated API-equivalent USD per 1% of this window, invariant across models. */
    usdPer1Pct: number | null;
    /** Estimated tokens representing 100% of this window (in observed mix), or null if calibrating. */
    estimatedCapTokens: number | null;
    /** Estimated tokens consumed so far in this window. */
    estimatedUsedTokens: number | null;
    /** Estimated tokens remaining before hitting 100% (in observed mix). */
    estimatedRemainingTokens: number | null;
    /** Estimated pure 1x input-equivalent tokens for 100% of this window (no cache inflation). */
    estimatedCapInputEqTokens: number | null;
    /** Estimated pure 1x input-equivalent tokens remaining in this window. */
    estimatedRemainingInputEqTokens: number | null;
    /** Estimated pure output-equivalent tokens remaining in this window. */
    estimatedRemainingOutputEqTokens: number | null;
    /** Estimated API-equivalent USD representing 100% of this window. */
    estimatedCapUsd: number | null;
    /** Estimated API-equivalent USD remaining before hitting 100%. */
    estimatedRemainingUsd: number | null;
    /** Remaining capacity expressed per reference model tier (Opus / Sonnet / Haiku). */
    modelRemainingEstimates: ModelRemainingEstimate[];
    /** Model used to normalize token estimates, if any. */
    activeModel: string | null;
    /** Number of cycles (active + archived) contributing to calibration. */
    cyclesUsed: number;
    confidence: CalibrationConfidence;
}

export interface DualWindowCapEstimate {
    fiveHour: WindowCapEstimate;
    sevenDay: WindowCapEstimate;
}

/** Minimum % movement required in a window cycle before using it for rate calibration. */
export const MIN_WINDOW_DELTA_PCT = 1;

const REFERENCE_TIERS: ReadonlyArray<{ label: string; model: string }> = [
    { label: 'Opus', model: 'claude-opus-4-7' },
    { label: 'Sonnet', model: 'claude-sonnet-4-6' },
    { label: 'Haiku', model: 'claude-haiku-4-5' },
];

function totalTokensInEntry(entry: WindowLedgerEntry): number {
    return (
        entry.totalInputTokens +
        entry.totalOutputTokens +
        entry.totalCacheCreationTokens +
        entry.totalCacheReadTokens
    );
}

function getCycleMonitoredDelta(entry: WindowLedgerEntry): number {
    if (typeof entry.monitoredDeltaPct === 'number' && Number.isFinite(entry.monitoredDeltaPct)) {
        return Math.max(0, entry.monitoredDeltaPct);
    }
    return Math.max(0, entry.latestUtilization - entry.initialUtilization);
}

function getCycleCalibratedTokens(entry: WindowLedgerEntry): number {
    if (typeof entry.monitoredDeltaPct === 'number' && typeof entry.confirmedTokens === 'number') {
        return entry.confirmedTokens;
    }
    return totalTokensInEntry(entry);
}

function getCycleCalibratedCost(entry: WindowLedgerEntry): number {
    if (typeof entry.monitoredDeltaPct === 'number' && typeof entry.confirmedCostUsd === 'number') {
        return entry.confirmedCostUsd;
    }
    return entry.totalEstimatedCostUsd;
}

function pickDominantModel(cycles: WindowLedgerEntry[]): string | null {
    const costByModel = new Map<string, number>();
    for (const c of cycles) {
        for (const [model, stats] of Object.entries(c.byModel)) {
            costByModel.set(model, (costByModel.get(model) ?? 0) + (stats.costUsd || stats.turns));
        }
    }
    let best: string | null = null;
    let bestScore = -1;
    for (const [model, score] of costByModel) {
        if (score > bestScore) {
            bestScore = score;
            best = model;
        }
    }
    return best;
}

function estimateSingleWindow(
    current: WindowLedgerEntry | null,
    history: WindowLedgerEntry[],
    currentPct: number,
    fallbackDeltas: Array<{ tokens: number; deltaPct: number; costUsd: number }>,
    activeModel?: string,
): WindowCapEstimate {
    const safePct = Math.min(Math.max(Number.isFinite(currentPct) ? currentPct : 0, 0), 100);

    const measuredInputTokens = current?.totalInputTokens ?? 0;
    const measuredOutputTokens = current?.totalOutputTokens ?? 0;
    const measuredThinkingTokens = current?.totalThinkingTokens ?? 0;
    const measuredCacheReadTokens = current?.totalCacheReadTokens ?? 0;
    const measuredCacheCreationTokens = current?.totalCacheCreationTokens ?? 0;
    const measuredTokensInWindow = current ? totalTokensInEntry(current) : 0;
    const turnCountInWindow = current?.turnCount ?? 0;
    const observedDeltaPct = current ? getCycleMonitoredDelta(current) : 0;
    const externalDeltaPct = current?.externalDeltaPct ?? 0;

    // Aggregate across active + archived cycles that moved by at least MIN_WINDOW_DELTA_PCT.
    const allCycles = current ? [...history, current] : [...history];
    let sumTokens = 0;
    let sumCostUsd = 0;
    let sumDeltaPct = 0;
    let sumTurns = 0;
    let cyclesUsed = 0;
    let hasSubstantialArchivedCycle = false;

    // Observed token-type mix across contributing cycles for model-normalized conversion.
    let mixIn = 0;
    let mixOut = 0;
    let mixCacheW = 0;
    let mixCacheR = 0;

    for (const cycle of allCycles) {
        const deltaPct = getCycleMonitoredDelta(cycle);
        const tokens = getCycleCalibratedTokens(cycle);
        const costUsd = getCycleCalibratedCost(cycle);
        if (deltaPct >= MIN_WINDOW_DELTA_PCT && tokens > 0) {
            sumTokens += tokens;
            sumCostUsd += costUsd;
            sumDeltaPct += deltaPct;
            sumTurns += cycle.turnCount;
            cyclesUsed++;
            mixIn += cycle.totalInputTokens;
            mixOut += cycle.totalOutputTokens;
            mixCacheW += cycle.totalCacheCreationTokens;
            mixCacheR += cycle.totalCacheReadTokens;
            if (cycle !== current && deltaPct >= 10) {
                hasSubstantialArchivedCycle = true;
            }
        }
    }

    // Fallback to turn-by-turn deltas when the window ledger hasn't moved enough yet.
    if (sumDeltaPct < MIN_WINDOW_DELTA_PCT && fallbackDeltas.length > 0) {
        for (const d of fallbackDeltas) {
            if (d.deltaPct > 0 && d.tokens > 0) {
                sumTokens += d.tokens;
                sumCostUsd += d.costUsd;
                sumDeltaPct += d.deltaPct;
                sumTurns++;
            }
        }
    }

    const resolvedModel = activeModel || pickDominantModel(allCycles);

    if (sumDeltaPct <= 0 || sumTokens <= 0) {
        return {
            currentPct: safePct,
            observedDeltaPct,
            externalDeltaPct,
            measuredTokensInWindow,
            measuredInputTokens,
            measuredOutputTokens,
            measuredThinkingTokens,
            measuredCacheReadTokens,
            measuredCacheCreationTokens,
            turnCountInWindow,
            tokensPer1Pct: null,
            usdPer1Pct: null,
            estimatedCapTokens: null,
            estimatedUsedTokens: measuredTokensInWindow > 0 ? measuredTokensInWindow : null,
            estimatedRemainingTokens: null,
            estimatedCapInputEqTokens: null,
            estimatedRemainingInputEqTokens: null,
            estimatedRemainingOutputEqTokens: null,
            estimatedCapUsd: null,
            estimatedRemainingUsd: null,
            modelRemainingEstimates: [],
            activeModel: resolvedModel,
            cyclesUsed,
            confidence: 'calibrating',
        };
    }

    const usdPer1Pct = sumCostUsd > 0 ? sumCostUsd / sumDeltaPct : null;
    const estimatedCapUsd = usdPer1Pct !== null ? usdPer1Pct * 100 : null;
    const estimatedRemainingUsd = usdPer1Pct !== null ? Math.max(0, (100 - safePct) * usdPer1Pct) : null;

    // Model-normalized tokensPer1Pct: when activeModel is specified and we have
    // calibrated USD/1%, price the user's observed token-type mix (in/out/cacheW/cacheR)
    // at activeModel's rates. For a single-model ledger this equals sumTokens / sumDeltaPct
    // exactly; across mixed models (Opus + Haiku) it accurately reflects activeModel.
    let tokensPer1Pct = sumTokens / sumDeltaPct;
    const mixTotal = mixIn + mixOut + mixCacheW + mixCacheR;
    const activePricing = activeModel ? lookupModel(activeModel) : null;
    if (usdPer1Pct !== null && activePricing && mixTotal > 0) {
        const cwRate = activePricing.cacheWriteCostPerToken ?? activePricing.inputCostPerToken * 1.25;
        const crRate = activePricing.cacheReadCostPerToken ?? activePricing.inputCostPerToken * 0.1;
        const blendedRate =
            (mixIn * activePricing.inputCostPerToken +
                mixOut * activePricing.outputCostPerToken +
                mixCacheW * cwRate +
                mixCacheR * crRate) /
            mixTotal;
        if (blendedRate > 0) {
            tokensPer1Pct = usdPer1Pct / blendedRate;
        }
    }

    const estimatedCapTokens = Math.round(tokensPer1Pct * 100);
    // If we started tracking mid-window (initialUtilization > 0), estimate used from currentPct;
    // otherwise prefer max(measuredTokensInWindow, pct * rate) so displayed used never drops below observed.
    const projectedUsed = Math.round(tokensPer1Pct * safePct);
    const estimatedUsedTokens = Math.max(measuredTokensInWindow, projectedUsed);
    const estimatedRemainingTokens = Math.max(0, Math.round((100 - safePct) * tokensPer1Pct));

    // Pure 1x input-equivalent and output-equivalent tokens (no cache inflation).
    const refPricing = resolvedModel ? lookupModel(resolvedModel) : null;
    const estimatedCapInputEqTokens =
        estimatedCapUsd !== null && refPricing && refPricing.inputCostPerToken > 0
            ? Math.round(estimatedCapUsd / refPricing.inputCostPerToken)
            : null;
    const estimatedRemainingInputEqTokens =
        estimatedRemainingUsd !== null && refPricing && refPricing.inputCostPerToken > 0
            ? Math.round(estimatedRemainingUsd / refPricing.inputCostPerToken)
            : null;
    const estimatedRemainingOutputEqTokens =
        estimatedRemainingUsd !== null && refPricing && refPricing.outputCostPerToken > 0
            ? Math.round(estimatedRemainingUsd / refPricing.outputCostPerToken)
            : null;

    const modelRemainingEstimates: ModelRemainingEstimate[] = [];
    if (estimatedRemainingUsd !== null) {
        for (const tier of REFERENCE_TIERS) {
            const p = lookupModel(tier.model);
            if (!p || p.inputCostPerToken <= 0 || p.outputCostPerToken <= 0) continue;
            modelRemainingEstimates.push({
                label: tier.label,
                model: tier.model,
                inputEqTokens: Math.round(estimatedRemainingUsd / p.inputCostPerToken),
                outputEqTokens: Math.round(estimatedRemainingUsd / p.outputCostPerToken),
            });
        }
    }

    let confidence: CalibrationConfidence = 'low';
    if ((sumDeltaPct >= 15 && sumTurns >= 10) || hasSubstantialArchivedCycle) {
        confidence = 'high';
    } else if (sumDeltaPct >= 3 && sumTurns >= 3) {
        confidence = 'medium';
    }

    return {
        currentPct: safePct,
        observedDeltaPct,
        externalDeltaPct,
        measuredTokensInWindow,
        measuredInputTokens,
        measuredOutputTokens,
        measuredThinkingTokens,
        measuredCacheReadTokens,
        measuredCacheCreationTokens,
        turnCountInWindow,
        tokensPer1Pct,
        usdPer1Pct,
        estimatedCapTokens,
        estimatedUsedTokens,
        estimatedRemainingTokens,
        estimatedCapInputEqTokens,
        estimatedRemainingInputEqTokens,
        estimatedRemainingOutputEqTokens,
        estimatedCapUsd,
        estimatedRemainingUsd,
        modelRemainingEstimates,
        activeModel: resolvedModel,
        cyclesUsed,
        confidence,
    };
}

/**
 * Estimate how many tokens correspond to 100% of both the 5-hour session cap
 * and the 7-day weekly cap, combining cumulative window ledgers with turn deltas.
 */
export function estimateWindowTokenCapacity(
    ledger: WindowTokenLedger,
    currentFiveHourPct: number,
    currentSevenDayPct: number,
    deltas: UsageDelta[] = [],
    activeModel?: string,
): DualWindowCapEstimate {
    const fiveHourFallbacks = deltas
        .filter((d) => d.deltaUtilization > 0)
        .map((d) => ({
            tokens:
                d.inputTokens +
                d.outputTokens +
                (d.cacheCreationInputTokens ?? 0) +
                (d.cacheReadInputTokens ?? 0),
            deltaPct: d.deltaUtilization,
            costUsd: d.cost ?? 0,
        }));

    const sevenDayFallbacks = deltas
        .filter((d) => typeof d.deltaWeeklyUtilization === 'number' && d.deltaWeeklyUtilization > 0)
        .map((d) => ({
            tokens:
                d.inputTokens +
                d.outputTokens +
                (d.cacheCreationInputTokens ?? 0) +
                (d.cacheReadInputTokens ?? 0),
            deltaPct: d.deltaWeeklyUtilization as number,
            costUsd: d.cost ?? 0,
        }));

    return {
        fiveHour: estimateSingleWindow(
            ledger.fiveHour,
            ledger.fiveHourHistory,
            currentFiveHourPct,
            fiveHourFallbacks,
            activeModel,
        ),
        sevenDay: estimateSingleWindow(
            ledger.sevenDay,
            ledger.sevenDayHistory,
            currentSevenDayPct,
            sevenDayFallbacks,
            activeModel,
        ),
    };
}
