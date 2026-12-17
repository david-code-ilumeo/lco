// lib/usage-export.ts
// Pure formatters for exporting per-turn usage logs and 5h/7d window ledgers to CSV or JSON.

import type { TurnUsageLogEntry, WindowTokenLedger } from './conversation-store';

function csvCell(value: string | number | boolean | null | undefined): string {
    if (value === null || value === undefined) return '';
    const str = String(value);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

const CSV_HEADERS = [
    'timestamp',
    'iso_time',
    'conversation_id',
    'model',
    'input_tokens',
    'output_tokens',
    'thinking_tokens',
    'tool_tokens',
    'cache_write_tokens',
    'cache_read_tokens',
    'total_tokens',
    'exact_input',
    'exact_output',
    'cost_usd',
    'five_hour_pct_before',
    'five_hour_pct_after',
    'five_hour_delta_pct',
    'five_hour_resets_at',
    'seven_day_pct_before',
    'seven_day_pct_after',
    'seven_day_delta_pct',
    'seven_day_resets_at',
];

/** Build an RFC-4180 CSV string with one row per recorded turn. */
export function buildUsageCsv(turns: TurnUsageLogEntry[]): string {
    const lines = [CSV_HEADERS.join(',')];
    for (const t of turns) {
        const totalTokens =
            t.inputTokens +
            t.outputTokens +
            t.cacheCreationInputTokens +
            t.cacheReadInputTokens;
        lines.push([
            t.timestamp,
            new Date(t.timestamp).toISOString(),
            t.conversationId,
            t.model,
            t.inputTokens,
            t.outputTokens,
            t.thinkingTokens,
            t.toolTokens,
            t.cacheCreationInputTokens,
            t.cacheReadInputTokens,
            totalTokens,
            t.hasExactInputTokens,
            t.hasExactOutputTokens,
            t.costUsd !== null ? Number(t.costUsd.toFixed(6)) : '',
            t.fiveHourPctBefore,
            t.fiveHourPctAfter,
            t.fiveHourDeltaPct,
            t.fiveHourResetsAt,
            t.sevenDayPctBefore,
            t.sevenDayPctAfter,
            t.sevenDayDeltaPct,
            t.sevenDayResetsAt,
        ].map(csvCell).join(','));
    }
    return lines.join('\n');
}

/** Build a structured JSON export combining 5h/7d window ledgers and per-turn logs. */
export function buildUsageJson(
    ledger: WindowTokenLedger | null,
    turns: TurnUsageLogEntry[],
    exportedAt: number = Date.now(),
): string {
    return JSON.stringify(
        {
            exportedAt: new Date(exportedAt).toISOString(),
            windows: ledger ?? {
                fiveHour: null,
                sevenDay: null,
                fiveHourHistory: [],
                sevenDayHistory: [],
            },
            turns,
        },
        null,
        2,
    );
}
