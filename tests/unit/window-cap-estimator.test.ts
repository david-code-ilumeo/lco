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

    it('accumulates sub-1% turns until utilization ticks so quantization does not skew calibration', async () => {
        // 4 identical turns of 4k tokens ($0.02 each); /usage stays at 10% for 3 turns then ticks to 11%.
        for (let i = 0; i < 4; i++) {
            const after = i === 3 ? 11 : 10;
            await recordWindowLedgerTurn(ORG, {
                model: 'claude-sonnet-4-6',
                inputTokens: 3_000,
                outputTokens: 1_000,
                costUsd: 0.024,
                fiveHourResetsAt: '2026-12-18T15:00:00Z',
                fiveHourUtilizationBefore: 10,
                fiveHourUtilization: after,
                fiveHourDelta: after > 10 ? 1 : null,
            });
        }

        const ledger = await getWindowTokenLedger(ORG);
        expect(ledger.fiveHour?.monitoredDeltaPct).toBeCloseTo(1, 5);
        expect(ledger.fiveHour?.confirmedTokens).toBe(16_000);
        expect(ledger.fiveHour?.confirmedCostUsd).toBeCloseTo(0.096, 6);

        const est = estimateWindowTokenCapacity(ledger, 11, 0, [], 'claude-sonnet-4-6');
        expect(est.fiveHour.tokensPer1Pct).toBeCloseTo(16_000, 0);
        expect(est.fiveHour.estimatedCapTokens).toBe(1_600_000);
        expect(est.fiveHour.estimatedCapUsd).toBeCloseTo(9.6, 2);
    });

    it('ignores external usage jumps (e.g. Claude Code / mobile) when calibrating capacity', async () => {
        // Turn 1: 10% -> 12% (+2%) with 20k tokens ($0.10)
        await recordWindowLedgerTurn(ORG, {
            model: 'claude-sonnet-4-6',
            inputTokens: 15_000,
            outputTokens: 5_000,
            costUsd: 0.12,
            fiveHourResetsAt: '2026-12-18T15:00:00Z',
            fiveHourUtilizationBefore: 10,
            fiveHourUtilization: 12,
            fiveHourDelta: 2,
        });

        // External Claude Code consumes +30% (12% -> 42%).
        // Turn 2 in Chrome: 42% -> 44% (+2%) with 20k tokens ($0.12)
        await recordWindowLedgerTurn(ORG, {
            model: 'claude-sonnet-4-6',
            inputTokens: 15_000,
            outputTokens: 5_000,
            costUsd: 0.12,
            fiveHourResetsAt: '2026-12-18T15:00:00Z',
            fiveHourUtilizationBefore: 42,
            fiveHourUtilization: 44,
            fiveHourDelta: 2,
        });

        const ledger = await getWindowTokenLedger(ORG);
        expect(ledger.fiveHour?.externalDeltaPct).toBeCloseTo(30, 5);
        expect(ledger.fiveHour?.monitoredDeltaPct).toBeCloseTo(4, 5);

        const est = estimateWindowTokenCapacity(ledger, 44, 0, [], 'claude-sonnet-4-6');
        expect(est.fiveHour.externalDeltaPct).toBeCloseTo(30, 5);
        // 40k tokens / 4% = 10k tok/1% (NOT 40k / 34% = 1.17k tok/1%)
        expect(est.fiveHour.tokensPer1Pct).toBeCloseTo(10_000, 0);
        expect(est.fiveHour.estimatedCapTokens).toBe(1_000_000);
    });

    it('tracks 7-day rolling window decay without losing subsequent monitored deltas', async () => {
        // Day 1: 30% -> 40% (+10%) with 500k tokens ($2.50)
        await recordWindowLedgerTurn(ORG, {
            model: 'claude-sonnet-4-6',
            inputTokens: 400_000,
            outputTokens: 100_000,
            costUsd: 2.7,
            sevenDayResetsAt: '2026-12-25T00:00:00Z',
            sevenDayUtilizationBefore: 30,
            sevenDayUtilization: 40,
            sevenDayDelta: 10,
        });

        // Day 3: old rolling usage expired so 7d dropped 40% -> 32%, then user spends 32% -> 35% (+3%)
        await recordWindowLedgerTurn(ORG, {
            model: 'claude-sonnet-4-6',
            inputTokens: 120_000,
            outputTokens: 30_000,
            costUsd: 0.81,
            sevenDayResetsAt: '2026-12-25T00:00:00Z',
            sevenDayUtilizationBefore: 32,
            sevenDayUtilization: 35,
            sevenDayDelta: 3,
        });

        const ledger = await getWindowTokenLedger(ORG);
        expect(ledger.sevenDay?.monitoredDeltaPct).toBeCloseTo(13, 5);

        const est = estimateWindowTokenCapacity(ledger, 0, 35, [], 'claude-sonnet-4-6');
        // 650k tokens / 13% = 50k tok/1% -> 5M cap
        expect(est.sevenDay.tokensPer1Pct).toBeCloseTo(50_000, 0);
        expect(est.sevenDay.estimatedCapTokens).toBe(5_000_000);
    });

    it('normalizes mixed Opus + Haiku usage via USD/1% into activeModel capacity and pure no-cache equivalents', async () => {
        // Opus 4.7 ($5/M in, $25/M out): 50k in + 10k out = $0.50 -> moves 5% ($0.10 per 1%)
        await recordWindowLedgerTurn(ORG, {
            model: 'claude-opus-4-7',
            inputTokens: 50_000,
            outputTokens: 10_000,
            costUsd: 0.5,
            fiveHourResetsAt: '2026-12-18T15:00:00Z',
            fiveHourUtilizationBefore: 0,
            fiveHourUtilization: 5,
            fiveHourDelta: 5,
        });

        // Haiku 4.5 ($1/M in, $5/M out): 50k in + 10k out = $0.10 -> moves 1% ($0.10 per 1%)
        await recordWindowLedgerTurn(ORG, {
            model: 'claude-haiku-4-5',
            inputTokens: 50_000,
            outputTokens: 10_000,
            costUsd: 0.1,
            fiveHourResetsAt: '2026-12-18T15:00:00Z',
            fiveHourUtilizationBefore: 5,
            fiveHourUtilization: 6,
            fiveHourDelta: 1,
        });

        const ledger = await getWindowTokenLedger(ORG);
        // Calibrated rate is $0.60 / 6% = $0.10 per 1% -> $10.00 full 5h cap, $9.40 remaining at 6%.
        const estOnHaiku = estimateWindowTokenCapacity(ledger, 6, 0, [], 'claude-haiku-4-5');
        const estOnOpus = estimateWindowTokenCapacity(ledger, 6, 0, [], 'claude-opus-4-7');

        expect(estOnHaiku.fiveHour.usdPer1Pct).toBeCloseTo(0.1, 4);
        expect(estOnOpus.fiveHour.usdPer1Pct).toBeCloseTo(0.1, 4);
        // Haiku is 5x cheaper than Opus, so remaining capacity in tokens on Haiku is 5x Opus.
        expect(estOnHaiku.fiveHour.estimatedRemainingTokens!).toBeCloseTo(estOnOpus.fiveHour.estimatedRemainingTokens! * 5, -2);
        // Pure input-eq remaining at $9.40: Opus ($5/M) = 1.88M, Haiku ($1/M) = 9.4M.
        expect(estOnOpus.fiveHour.estimatedRemainingInputEqTokens).toBe(1_880_000);
        expect(estOnHaiku.fiveHour.estimatedRemainingInputEqTokens).toBe(9_400_000);
        expect(estOnOpus.fiveHour.modelRemainingEstimates).toHaveLength(3);
    });
});
