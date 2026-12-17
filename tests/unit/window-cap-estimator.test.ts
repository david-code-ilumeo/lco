// tests/unit/window-cap-estimator.test.ts
// Verifies 5-hour and 7-day cumulative window token ledger + cap capacity estimator.

import { describe, it, expect, beforeEach } from 'vitest';
import {
    setStorage,
    recordWindowLedgerTurn,
    getWindowTokenLedger,
    appendUsageTurnLog,
    getUsageTurnLog,
    type StorageArea,
} from '../../lib/conversation-store';
import { estimateWindowTokenCapacity } from '../../lib/token-economics';
import { buildUsageCsv, buildUsageJson } from '../../lib/usage-export';

function createMemoryStorage(): StorageArea {
    const map = new Map<string, unknown>();
    return {
        async get(keys) {
            if (keys === null) return Object.fromEntries(map.entries());
            const list = Array.isArray(keys) ? keys : [keys];
            const out: Record<string, unknown> = {};
            for (const k of list) {
                if (map.has(k)) out[k] = map.get(k);
            }
            return out;
        },
        async set(items) {
            for (const [k, v] of Object.entries(items)) map.set(k, v);
        },
        async remove(keys) {
            const list = Array.isArray(keys) ? keys : [keys];
            for (const k of list) map.delete(k);
        },
    };
}

describe('WindowTokenLedger + estimateWindowTokenCapacity', () => {
    const ORG = 'org-test-123';

    beforeEach(() => {
        setStorage(createMemoryStorage());
    });

    it('accumulates tokens across turns and estimates 5h and 7d 100% token caps', async () => {
        // Turn 1: 5h moves 0 -> 5% (delta 5), 7d moves 0 -> 1% (delta 1)
        await recordWindowLedgerTurn(ORG, {
            model: 'claude-sonnet-4-6',
            inputTokens: 40_000,
            outputTokens: 10_000,
            thinkingTokens: 4_000,
            cacheReadInputTokens: 10_000,
            costUsd: 0.273,
            fiveHourResetsAt: '2026-12-16T20:00:00Z',
            fiveHourUtilization: 5,
            fiveHourDelta: 5,
            sevenDayResetsAt: '2026-12-23T00:00:00Z',
            sevenDayUtilization: 1,
            sevenDayDelta: 1,
        });

        // Turn 2: 5h moves 5 -> 10% (delta 5), 7d moves 1 -> 2% (delta 1)
        await recordWindowLedgerTurn(ORG, {
            model: 'claude-sonnet-4-6',
            inputTokens: 40_000,
            outputTokens: 10_000,
            thinkingTokens: 3_000,
            cacheReadInputTokens: 10_000,
            costUsd: 0.273,
            fiveHourResetsAt: '2026-12-16T20:00:00Z',
            fiveHourUtilization: 10,
            fiveHourDelta: 5,
            sevenDayResetsAt: '2026-12-23T00:00:00Z',
            sevenDayUtilization: 2,
            sevenDayDelta: 1,
        });

        const ledger = await getWindowTokenLedger(ORG);
        expect(ledger.fiveHour?.turnCount).toBe(2);
        expect(ledger.fiveHour?.totalThinkingTokens).toBe(7_000);
        expect(ledger.fiveHour?.totalCacheReadTokens).toBe(20_000);

        // Total tokens per turn = 40k in + 10k out + 10k cacheRead = 60k -> 120k across 2 turns.
        // 5h moved 10% -> 12k tokens / 1% -> 1,200,000 tokens cap, 1,080,000 remaining.
        // 7d moved 2% -> 60k tokens / 1% -> 6,000,000 tokens cap, 5,880,000 remaining.
        const est = estimateWindowTokenCapacity(ledger, 10, 2);

        expect(est.fiveHour.measuredTokensInWindow).toBe(120_000);
        expect(est.fiveHour.tokensPer1Pct).toBeCloseTo(12_000, 2);
        expect(est.fiveHour.estimatedCapTokens).toBe(1_200_000);
        expect(est.fiveHour.estimatedRemainingTokens).toBe(1_080_000);
        expect(est.fiveHour.estimatedCapUsd).toBeCloseTo(5.46, 2);

        expect(est.sevenDay.measuredTokensInWindow).toBe(120_000);
        expect(est.sevenDay.tokensPer1Pct).toBeCloseTo(60_000, 2);
        expect(est.sevenDay.estimatedCapTokens).toBe(6_000_000);
        expect(est.sevenDay.estimatedRemainingTokens).toBe(5_880_000);
    });

    it('archives completed cycle on resetsAt rollover and keeps high confidence calibration', async () => {
        // Cycle 1: 12% movement in 5h
        await recordWindowLedgerTurn(ORG, {
            model: 'claude-opus-4-7',
            inputTokens: 100_000,
            outputTokens: 20_000,
            costUsd: 1.0,
            fiveHourResetsAt: '2026-12-16T15:00:00Z',
            fiveHourUtilization: 12,
            fiveHourDelta: 12,
        });

        // Cycle 2: new resetsAt, 0% delta so far
        await recordWindowLedgerTurn(ORG, {
            model: 'claude-opus-4-7',
            inputTokens: 5_000,
            outputTokens: 1_000,
            costUsd: 0.05,
            fiveHourResetsAt: '2026-12-16T20:00:00Z',
            fiveHourUtilization: 0,
            fiveHourDelta: null,
        });

        const ledger = await getWindowTokenLedger(ORG);
        expect(ledger.fiveHourHistory).toHaveLength(1);
        expect(ledger.fiveHour?.resetsAt).toBe('2026-12-16T20:00:00Z');

        const est = estimateWindowTokenCapacity(ledger, 0, 0);
        // Should still know the 100% cap from archived Cycle 1 (120k / 12% = 10k per 1% -> 1M cap).
        expect(est.fiveHour.estimatedCapTokens).toBe(1_000_000);
        expect(est.fiveHour.confidence).toBe('high');
    });

    it('reports calibrating when no measurable % delta has occurred yet', async () => {
        await recordWindowLedgerTurn(ORG, {
            model: 'claude-haiku-4-5',
            inputTokens: 2_000,
            outputTokens: 500,
            costUsd: 0.0045,
            sevenDayResetsAt: '2026-12-23T00:00:00Z',
            sevenDayUtilization: 15,
            sevenDayDelta: null,
        });

        const ledger = await getWindowTokenLedger(ORG);
        const est = estimateWindowTokenCapacity(ledger, 0, 15);
        expect(est.sevenDay.confidence).toBe('calibrating');
        expect(est.sevenDay.estimatedCapTokens).toBeNull();
        expect(est.sevenDay.measuredTokensInWindow).toBe(2_500);
    });

    it('stores per-turn usage snapshots and exports valid CSV and JSON', async () => {
        await appendUsageTurnLog(ORG, {
            timestamp: 1797500000000,
            conversationId: 'conv-1',
            model: 'claude-sonnet-5-5',
            inputTokens: 12_000,
            outputTokens: 3_000,
            thinkingTokens: 800,
            toolTokens: 200,
            cacheCreationInputTokens: 1_000,
            cacheReadInputTokens: 4_000,
            hasExactInputTokens: false,
            hasExactOutputTokens: false,
            costUsd: 0.0569,
            fiveHourPctBefore: 5,
            fiveHourPctAfter: 7,
            fiveHourDeltaPct: 2,
            fiveHourResetsAt: '2026-12-17T15:50:00Z',
            sevenDayPctBefore: 10,
            sevenDayPctAfter: 10,
            sevenDayDeltaPct: null,
            sevenDayResetsAt: '2026-12-24T00:00:00Z',
        });

        const log = await getUsageTurnLog(ORG);
        expect(log).toHaveLength(1);

        const csv = buildUsageCsv(log);
        const lines = csv.split('\n');
        expect(lines).toHaveLength(2);
        expect(lines[0]).toContain('five_hour_pct_before,five_hour_pct_after,five_hour_delta_pct');
        expect(lines[1]).toContain('claude-sonnet-5-5,12000,3000,800,200,1000,4000,20000');

        const ledger = await getWindowTokenLedger(ORG);
        const json = JSON.parse(buildUsageJson(ledger, log, 1797500000000));
        expect(json.turns).toHaveLength(1);
        expect(json.turns[0].fiveHourPctAfter).toBe(7);
        expect(json.windows).toBeDefined();
    });
});
