import { describe, it, expect, beforeEach } from 'vitest';
import { applyRestoredConversation, applyTokenBatch, INITIAL_STATE } from '../../lib/overlay-state';
import { getRotProfile } from '../../lib/context-rot-thresholds';
import { estimateWindowTokenCapacity, computeTokenEconomics } from '../../lib/token-economics';
import { recordWindowLedgerTurn, recordTurn, getConversation, setStorage, type ConversationRecord } from '../../lib/conversation-store';
import { computePreSubmitEstimate } from '../../lib/pre-submit';
import { calculateCost } from '../../lib/pricing';

function createMemoryStorage(): Parameters<typeof setStorage>[0] {
    const store = new Map<string, unknown>();
    return {
        async get(keys: string | string[]) {
            if (typeof keys === 'string') return { [keys]: store.get(keys) };
            const out: Record<string, unknown> = {};
            for (const k of keys) out[k] = store.get(k);
            return out;
        },
        async set(items: Record<string, unknown>) {
            for (const [k, v] of Object.entries(items)) store.set(k, v);
        },
        async remove(keys: string | string[]) {
            const list = typeof keys === 'string' ? [keys] : keys;
            for (const k of list) store.delete(k);
        },
    };
}

describe('Calculation & Calibration Fixes', () => {
    beforeEach(() => {
        setStorage(createMemoryStorage());
    });

    it('applyRestoredConversation uses lastContextPct / last turn instead of O(N^2) cumulative sum', () => {
        const record: ConversationRecord = {
            id: 'conv-1',
            startedAt: 1000,
            lastActiveAt: 2000,
            finalized: false,
            turnCount: 10,
            totalInputTokens: 500_000,
            totalOutputTokens: 50_000,
            peakContextPct: 10,
            lastContextPct: 10,
            model: 'claude-opus-5-5',
            estimatedCost: 1.5,
            turns: [
                {
                    turnNumber: 10,
                    inputTokens: 5_000,
                    cacheReadInputTokens: 90_000,
                    outputTokens: 5_000,
                    model: 'claude-opus-5-5',
                    contextPct: 10,
                    cost: 0.14,
                    completedAt: 2000,
                },
            ],
            dna: { subject: 'Test', lastContext: 'Test', hints: [] },
            _v: 1,
        };

        const next = applyRestoredConversation({ ...INITIAL_STATE }, record, null);
        expect(next.contextPct).toBe(10);
    });

    it('applyTokenBatch includes cacheReadInputTokens in overlay cost', () => {
        const state = applyTokenBatch(
            { ...INITIAL_STATE },
            {
                inputTokens: 1_000,
                outputTokens: 500,
                cacheReadInputTokens: 50_000,
                model: 'claude-opus-5-5',
            },
        );
        const expected = calculateCost(1_000, 500, 'claude-opus-5-5', {
            cacheReadInputTokens: 50_000,
            applyLongContextTier: true,
        });
        expect(state.lastRequest?.cost).toBeCloseTo(expected!, 8);
    });

    it('getRotProfile recognizes claude-opus-5-5 as 1M with compaction', () => {
        const profile = getRotProfile('claude-opus-5-5');
        expect(profile.contextWindow).toBe(1_000_000);
        expect(profile.hasServerSideCompaction).toBe(true);
        expect(profile.label).toBe('Opus 5.5');
    });

    it('recordWindowLedgerTurn tolerates ±120s resetsAt jitter without archiving cycle', async () => {
        await recordWindowLedgerTurn('org-1', {
            model: 'claude-opus-5-5',
            inputTokens: 1000,
            outputTokens: 500,
            costUsd: 0.01,
            fiveHourResetsAt: '2026-12-17T15:00:00.000Z',
            fiveHourUtilization: 10,
            fiveHourDelta: 2,
        });

        const ledger = await recordWindowLedgerTurn('org-1', {
            model: 'claude-opus-5-5',
            inputTokens: 1000,
            outputTokens: 500,
            costUsd: 0.01,
            fiveHourResetsAt: '2026-12-17T15:00:04.000Z',
            fiveHourUtilization: 12,
            fiveHourDelta: 2,
        });

        expect(ledger.fiveHourHistory).toHaveLength(0);
        expect(ledger.fiveHour?.turnCount).toBe(2);
    });

    it('estimateWindowTokenCapacity never reports estimatedUsedTokens below measuredTokensInWindow', () => {
        const cap = estimateWindowTokenCapacity(
            {
                fiveHour: {
                    resetsAt: '2026-12-17T15:00:00.000Z',
                    initialUtilization: 20,
                    latestUtilization: 25,
                    totalInputTokens: 80_000,
                    totalOutputTokens: 20_000,
                    totalThinkingTokens: 0,
                    totalToolTokens: 0,
                    totalCacheCreationTokens: 0,
                    totalCacheReadTokens: 0,
                    totalEstimatedCostUsd: 1,
                    turnCount: 4,
                    byModel: {},
                    updatedAt: Date.now(),
                },
                sevenDay: null,
                fiveHourHistory: [
                    {
                        resetsAt: '2026-12-17T10:00:00.000Z',
                        initialUtilization: 0,
                        latestUtilization: 50,
                        totalInputTokens: 50_000,
                        totalOutputTokens: 0,
                        totalThinkingTokens: 0,
                        totalToolTokens: 0,
                        totalCacheCreationTokens: 0,
                        totalCacheReadTokens: 0,
                        totalEstimatedCostUsd: 0.5,
                        turnCount: 5,
                        byModel: {},
                        updatedAt: Date.now() - 10_000,
                    },
                ],
                sevenDayHistory: [],
            },
            25,
            10,
        );
        expect(cap.fiveHour.estimatedUsedTokens).toBeGreaterThanOrEqual(100_000);
    });

    it('computeTokenEconomics weights cacheRead into pctPerInputToken so short cached follow-ups do not explode', () => {
        // 5 turns with tiny new prompt (10 tokens) + 80k cacheRead (weight 0.1x = 8000 eq) consuming 1% each.
        const deltas = Array.from({ length: 5 }, (_, i) => ({
            conversationId: 'c1',
            model: 'claude-sonnet-4-6',
            inputTokens: 10,
            outputTokens: 500,
            cacheReadInputTokens: 80_000,
            deltaUtilization: 1,
            cost: 0.03,
            timestamp: 1000 + i * 1000,
        }));
        const econ = computeTokenEconomics(deltas);
        const rate = econ.medianPctPerInputToken.get('claude-sonnet-4-6')!;
        // Without cache weighting, rate would be 1 / 10 = 0.1% per token (400 tokens -> 40%!).
        // With 0.1x cacheRead weighting, effectiveInput = 10 + 8000 = 8010 -> rate ~ 0.0001248% per token.
        expect(rate).toBeLessThan(0.001);
        expect(rate).toBeCloseTo(1 / 8010, 6);
    });

    it('computePreSubmitEstimate matches dated model snapshots via prefix fallback', () => {
        const est = computePreSubmitEstimate({
            draftCharCount: 400,
            model: 'claude-sonnet-4-6-20250514',
            pctPerInputToken: { 'claude-sonnet-4-6': 0.005 },
            currentSessionPct: 10,
        });
        expect(est).not.toBeNull();
        expect(est!.estimatedSessionPct).toBeCloseTo(0.5, 4);
    });

    it('recordTurn preserves cumulative cache and thinking totals even after MAX_TURNS_PER_RECORD truncation', async () => {
        for (let i = 0; i < 55; i++) {
            await recordTurn('org-1', 'conv-long', {
                inputTokens: 100,
                outputTokens: 50,
                thinkingTokens: 20,
                cacheReadInputTokens: 1000,
                cacheCreationInputTokens: 100,
                model: 'claude-sonnet-4-6',
                contextPct: 1,
                cost: 0.01,
                completedAt: 1000 + i * 1000,
                deltaUtilization: null,
            });
        }
        const rec = await getConversation('org-1', 'conv-long');
        expect(rec).not.toBeNull();
        expect(rec!.turns.length).toBe(50);
        expect(rec!.totalCacheReadTokens).toBe(55_000);
        expect(rec!.totalCacheCreationTokens).toBe(5_500);
        expect(rec!.totalThinkingTokens).toBe(1_100);
    });
});
