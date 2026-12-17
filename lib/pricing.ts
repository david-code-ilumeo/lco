// lib/pricing.ts
// Model pricing lookup and cost calculation.
// All costs are in USD, per individual token (not per million).

import pricingData from '../assets/pricing.json';

export interface ModelPricing {
    inputCostPerToken: number;
    outputCostPerToken: number;
    contextWindow: number;
    /** Prompt caching write rate (typically 1.25x inputCostPerToken). */
    cacheWriteCostPerToken?: number;
    /** Prompt caching read rate (typically 0.1x inputCostPerToken). */
    cacheReadCostPerToken?: number;
    /** Input token threshold above which long-context pricing applies (e.g. 200,000). */
    longContextThreshold?: number;
    /** Input rate above longContextThreshold (typically 2x inputCostPerToken). */
    longContextInputCostPerToken?: number;
    /** Output rate above longContextThreshold (typically 1.5x outputCostPerToken). */
    longContextOutputCostPerToken?: number;
}

export interface CostTokenBreakdown {
    cacheCreationInputTokens?: number;
    cacheReadInputTokens?: number;
    /**
     * When true (default whenever a breakdown object is provided), applies the
     * model's longContextInputCostPerToken / longContextOutputCostPerToken if
     * total input tokens exceed longContextThreshold.
     */
    applyLongContextTier?: boolean;
}

const PRICING_MAP = pricingData as Record<string, ModelPricing>;

let _customPricing: Record<string, ModelPricing> = {};

const DEFAULT_CONTEXT_WINDOW = 200_000;

/**
 * Storage key used in chrome.storage.local for user-defined model pricing overrides.
 */
export const CUSTOM_PRICING_STORAGE_KEY = 'lco_custom_pricing';

/**
 * Replace the in-memory custom pricing overrides table (normalized to lowercase keys).
 * Callers in background, content script, and sidepanel sync this from chrome.storage.local.
 */
export function setCustomPricing(overrides: Record<string, ModelPricing>): void {
    const normalized: Record<string, ModelPricing> = {};
    for (const [key, value] of Object.entries(overrides)) {
        const trimmed = key.trim().toLowerCase();
        if (!trimmed) continue;
        if (
            typeof value?.inputCostPerToken !== 'number' ||
            typeof value?.outputCostPerToken !== 'number' ||
            typeof value?.contextWindow !== 'number' ||
            value.inputCostPerToken < 0 ||
            value.outputCostPerToken < 0 ||
            value.contextWindow <= 0
        ) {
            continue;
        }
        normalized[trimmed] = { ...value };
    }
    _customPricing = normalized;
}

/** Returns a shallow copy of the active custom pricing overrides. */
export function getCustomPricing(): Record<string, ModelPricing> {
    return { ..._customPricing };
}

/**
 * Returns pricing data for the given model name, or null if the model is unknown.
 * Precedence:
 *   1. Exact / case-insensitive match in custom overrides
 *   2. Exact / case-insensitive match in built-in catalog
 *   3. Longest prefix match for versioned snapshots (e.g. "claude-opus-4-7-20260901" -> "claude-opus-4-7")
 */
export function lookupModel(modelName: string): ModelPricing | null {
    if (!modelName) return null;
    const lower = modelName.toLowerCase();

    if (_customPricing[lower]) return _customPricing[lower];
    if (PRICING_MAP[modelName]) return PRICING_MAP[modelName];
    if (PRICING_MAP[lower]) return PRICING_MAP[lower];

    // Prefix fallback for dated snapshot suffixes: "<known-alias>-YYYYMMDD"
    let bestKey = '';
    let bestPricing: ModelPricing | null = null;
    for (const [key, pricing] of Object.entries(_customPricing)) {
        if (lower.startsWith(`${key}-`) && key.length > bestKey.length) {
            bestKey = key;
            bestPricing = pricing;
        }
    }
    if (bestPricing) return bestPricing;

    for (const [key, pricing] of Object.entries(PRICING_MAP)) {
        const kLower = key.toLowerCase();
        if (lower.startsWith(`${kLower}-`) && kLower.length > bestKey.length) {
            bestKey = kLower;
            bestPricing = pricing;
        }
    }
    return bestPricing;
}

/**
 * Calculates the estimated USD cost for a request.
 * Supports optional prompt-caching breakdown and >200K long-context tiering.
 * Returns null if the model is not in the pricing table or any token count is negative.
 */
export function calculateCost(
    inputTokens: number,
    outputTokens: number,
    model: string,
    breakdown?: CostTokenBreakdown,
): number | null {
    if (inputTokens < 0 || outputTokens < 0) return null;
    const cacheWrite = breakdown?.cacheCreationInputTokens ?? 0;
    const cacheRead = breakdown?.cacheReadInputTokens ?? 0;
    if (cacheWrite < 0 || cacheRead < 0) return null;

    const pricing = lookupModel(model);
    if (!pricing) return null;

    const totalInputForTier = inputTokens + cacheWrite + cacheRead;
    const useLongContext =
        breakdown !== undefined &&
        breakdown.applyLongContextTier !== false &&
        typeof pricing.longContextThreshold === 'number' &&
        totalInputForTier > pricing.longContextThreshold;

    const inputRate =
        useLongContext && typeof pricing.longContextInputCostPerToken === 'number'
            ? pricing.longContextInputCostPerToken
            : pricing.inputCostPerToken;

    const outputRate =
        useLongContext && typeof pricing.longContextOutputCostPerToken === 'number'
            ? pricing.longContextOutputCostPerToken
            : pricing.outputCostPerToken;

    // Scale cache rates proportionally if long-context tier applies.
    const tierScale =
        useLongContext && pricing.inputCostPerToken > 0
            ? inputRate / pricing.inputCostPerToken
            : 1;

    const cacheWriteRate =
        (pricing.cacheWriteCostPerToken ?? pricing.inputCostPerToken * 1.25) * tierScale;
    const cacheReadRate =
        (pricing.cacheReadCostPerToken ?? pricing.inputCostPerToken * 0.1) * tierScale;

    return (
        inputTokens * inputRate +
        outputTokens * outputRate +
        cacheWrite * cacheWriteRate +
        cacheRead * cacheReadRate
    );
}

/**
 * Returns the context window size for the given model.
 * Falls back to 200,000 for unknown models.
 */
export function getContextWindowSize(model: string): number {
    return lookupModel(model)?.contextWindow ?? DEFAULT_CONTEXT_WINDOW;
}

/**
 * Returns true if the model exists in the pricing table (built-in or custom).
 */
export function isKnownModel(model: string): boolean {
    return lookupModel(model) !== null;
}
