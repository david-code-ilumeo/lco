// tests/unit/inject-upgrades.test.ts
// Verifies adapter support for /retry_completion, thinking_delta, input_json_delta,
// cache tokens, usage.output_tokens, bridge schema validation, and Request/Uint8Array parsing.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ClaudeAdapter } from '../../lib/adapters/claude';
import { isValidBridgeSchema } from '../../lib/bridge-validation';
import { LCO_NAMESPACE } from '../../lib/message-types';
import {
    calculateCost,
    lookupModel,
    setCustomPricing,
    getCustomPricing,
} from '../../lib/pricing';

describe('ClaudeAdapter SSE upgrades', () => {
    it('supports both /completion and /retry_completion endpoints', () => {
        expect(ClaudeAdapter.injectConfig.endpointSuffixes).toEqual([
            '/completion',
            '/retry_completion',
        ]);
    });

    it('maps thinking_delta, input_json_delta, cache tokens, and usage.output_tokens', () => {
        const { paths } = ClaudeAdapter.injectConfig;
        expect(paths.thinkingDeltaTypeValue).toBe('thinking_delta');
        expect(paths.thinkingDeltaText).toBe('delta.thinking');
        expect(paths.toolDeltaTypeValue).toBe('input_json_delta');
        expect(paths.toolDeltaText).toBe('delta.partial_json');
        expect(paths.cacheCreationInputTokens).toBe('message.usage.cache_creation_input_tokens');
        expect(paths.cacheReadInputTokens).toBe('message.usage.cache_read_input_tokens');
        expect(paths.outputTokens).toBe('usage.output_tokens');
    });
});

describe('inject.ts source invariants for Request / Uint8Array / SSE deltas', () => {
    const injectSource = readFileSync(
        resolve(__dirname, '../../entrypoints/inject.ts'),
        'utf-8',
    );

    it('handles Request objects via input.clone() + arrayBuffer()', () => {
        expect(injectSource).toContain('input instanceof Request');
        expect(injectSource).toContain('input.clone()');
        expect(injectSource).toContain('cloned.arrayBuffer()');
    });

    it('handles Uint8Array / TypedArray request bodies via ArrayBuffer.isView', () => {
        expect(injectSource).toContain('ArrayBuffer.isView(body)');
    });

    it('accumulates thinkingTextBuffer and toolJsonBuffer', () => {
        expect(injectSource).toContain('thinkingTextBuffer');
        expect(injectSource).toContain('toolJsonBuffer');
    });

    it('decompresses gzip request bodies and reads message_start model + 5h/7d message_limit', () => {
        expect(injectSource).toContain('DecompressionStream');
        expect(injectSource).toContain('isGzipMagicBytes');
        expect(injectSource).toContain('paths.messageModel');
        expect(injectSource).toContain('message_limit.windows.5h.utilization');
        expect(injectSource).toContain('message_limit.windows.7d.utilization');
    });

    it('extracts attachment text, accumulates multi-step tool outputs/results, and separates 5h/7d RPC frames', () => {
        expect(injectSource).toContain('attachmentText');
        expect(injectSource).toContain('toolResultTextBuffer');
        expect(injectSource).toContain('completedStepOutputTokens');
        expect(injectSource).toContain('hasExactInputTokens: summary.hasRealInputTokens');
    });
});

describe('Bridge validation for extended token fields', () => {
    const base = {
        namespace: LCO_NAMESPACE,
        token: 'tok-123',
        platform: 'claude',
        model: 'claude-sonnet-4-6',
        inputTokens: 1000,
        outputTokens: 500,
    };

    it('accepts valid thinking, tool, cache, and exact flags on STREAM_COMPLETE', () => {
        expect(
            isValidBridgeSchema({
                ...base,
                type: 'STREAM_COMPLETE',
                thinkingTokens: 300,
                toolTokens: 120,
                cacheCreationInputTokens: 400,
                cacheReadInputTokens: 5000,
                hasExactInputTokens: true,
                hasExactOutputTokens: true,
            }),
        ).toBe(true);
    });

    it('rejects negative thinkingTokens or cacheReadInputTokens', () => {
        expect(
            isValidBridgeSchema({
                ...base,
                type: 'TOKEN_BATCH',
                thinkingTokens: -1,
            }),
        ).toBe(false);

        expect(
            isValidBridgeSchema({
                ...base,
                type: 'STREAM_COMPLETE',
                cacheReadInputTokens: -10,
            }),
        ).toBe(false);
    });
});

describe('Pricing upgrades: cache, >200K long-context tier, prefix fallback, custom overrides', () => {
    it('calculates cache write and cache read costs accurately', () => {
        // claude-sonnet-4-6: input $3/M, output $15/M, cacheWrite $3.75/M, cacheRead $0.30/M
        const cost = calculateCost(100_000, 10_000, 'claude-sonnet-4-6', {
            cacheCreationInputTokens: 20_000,
            cacheReadInputTokens: 50_000,
        });
        // 0.30 + 0.15 + 0.075 + 0.015 = 0.54
        expect(cost).toBeCloseTo(0.54, 6);
    });

    it('applies >200K long-context tier when total input exceeds 200K on 1M models', () => {
        // claude-sonnet-4-6 >200K: input $6/M, output $22.50/M
        const cost = calculateCost(250_000, 10_000, 'claude-sonnet-4-6', {
            applyLongContextTier: true,
        });
        // 250k * 6/1M = 1.50; 10k * 22.5/1M = 0.225 -> 1.725
        expect(cost).toBeCloseTo(1.725, 6);
    });

    it('matches dated snapshots via longest-prefix fallback', () => {
        const p = lookupModel('claude-opus-4-7-20261101');
        expect(p).not.toBeNull();
        expect(p!.inputCostPerToken).toBe(0.000005);
        expect(p!.contextWindow).toBe(1_000_000);
    });

    it('supports Fable 5.2, Opus 5.5, Sonnet 5.5, and Haiku 5.5 (including 100K tier)', () => {
        expect(lookupModel('claude-fable-5-2')?.contextWindow).toBe(1_000_000);
        expect(calculateCost(1_000_000, 1_000_000, 'claude-fable-5-2')).toBeCloseTo(48, 5);

        expect(lookupModel('claude-opus-5-5')?.contextWindow).toBe(1_000_000);
        expect(calculateCost(1_000_000, 1_000_000, 'claude-opus-5-5')).toBeCloseTo(24, 5);

        expect(lookupModel('claude-sonnet-5-5')?.contextWindow).toBe(1_000_000);
        expect(calculateCost(1_000_000, 1_000_000, 'claude-sonnet-5-5')).toBeCloseTo(12, 5);

        // Dated snapshot fallback
        expect(lookupModel('claude-sonnet-5-5-20261115')?.inputCostPerToken).toBe(0.000002);

        // Haiku 5.5: <=100K tier ($0.10/$0.50 per M) vs >100K tier ($0.50/$2.50 per M)
        expect(lookupModel('claude-haiku-5-5')?.contextWindow).toBe(1_000_000);
        expect(
            calculateCost(50_000, 10_000, 'claude-haiku-5-5', { applyLongContextTier: true }),
        ).toBeCloseTo(0.01, 6);
        expect(
            calculateCost(200_000, 10_000, 'claude-haiku-5-5', {
                cacheReadInputTokens: 100_000,
                applyLongContextTier: true,
            }),
        ).toBeCloseTo(0.13, 6); // 200k*0.5/M (0.10) + 10k*2.5/M (0.025) + 100k*0.05/M (0.005)
    });

    it('supports custom model pricing overrides and clears cleanly', () => {
        setCustomPricing({
            'claude-opus-5-0': {
                inputCostPerToken: 0.000008,
                outputCostPerToken: 0.00004,
                contextWindow: 2_000_000,
            },
        });
        expect(getCustomPricing()['claude-opus-5-0']).toBeDefined();
        const cost = calculateCost(1_000_000, 0, 'claude-opus-5-0');
        expect(cost).toBeCloseTo(8, 5);

        // Clean up global override so other tests are unaffected
        setCustomPricing({});
        expect(lookupModel('claude-opus-5-0')).toBeNull();
    });
});
