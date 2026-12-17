// entrypoints/sidepanel/components/TodayCard.tsx
// Clear 2x2 KPI dashboard for today's token breakdown: Input, Output (+Thinking), Cache, and Cost.

import React from 'react';
import type { DailySummary, TurnUsageLogEntry } from '../../../lib/conversation-store';
import { todayDateString } from '../../../lib/conversation-store';
import type { UsageBudgetResult } from '../../../lib/message-types';
import { formatTokens, formatApiRateCost } from '../../../lib/format';

interface Props {
    summary: DailySummary | null;
    budget: UsageBudgetResult | null;
    turnLog?: TurnUsageLogEntry[];
}

export default function TodayCard({ summary, budget, turnLog = [] }: Props) {
    const todayKey = todayDateString();
    const todayTurns = turnLog.filter((t) => todayDateString(t.timestamp) === todayKey);

    const conversations = summary?.conversationCount ?? 0;
    const turns = summary?.totalTurns ?? todayTurns.length;
    const inputTokens = summary?.totalInputTokens ?? todayTurns.reduce((s, t) => s + t.inputTokens, 0);
    const outputTokens = summary?.totalOutputTokens ?? todayTurns.reduce((s, t) => s + t.outputTokens, 0);
    const thinkingTokens = summary?.totalThinkingTokens ?? todayTurns.reduce((s, t) => s + t.thinkingTokens, 0);
    const cacheReadTokens = summary?.totalCacheReadTokens ?? todayTurns.reduce((s, t) => s + t.cacheReadInputTokens, 0);
    const cacheWriteTokens = summary?.totalCacheCreationTokens ?? todayTurns.reduce((s, t) => s + t.cacheCreationInputTokens, 0);
    const totalCacheTokens = cacheReadTokens + cacheWriteTokens;
    const totalTokens = inputTokens + outputTokens + totalCacheTokens;
    const cost = summary?.estimatedCost ?? 0;
    const isEmpty = !summary && todayTurns.length === 0;

    return (
        <div className={`lco-dash-today ilumeo-today ${isEmpty ? 'lco-dash-today--empty' : ''}`}>
            <div className="ilumeo-today-hero">
                <div>
                    <div className="ilumeo-hero-label">Total Hoje</div>
                    <div className="ilumeo-hero-value">{formatTokens(totalTokens)} <span>tokens</span></div>
                </div>
                <div className="ilumeo-hero-right">
                    <div className="ilumeo-hero-cost">{formatApiRateCost(cost, budget)}</div>
                    <div className="ilumeo-hero-meta">
                        {conversations} conv · {turns} turno{turns !== 1 ? 's' : ''}
                    </div>
                </div>
            </div>

            <div className="ilumeo-kpi-grid">
                <div className="ilumeo-kpi-tile">
                    <span className="ilumeo-kpi-label">Entrada</span>
                    <strong className="ilumeo-kpi-val">{formatTokens(inputTokens)}</strong>
                </div>
                <div className="ilumeo-kpi-tile">
                    <span className="ilumeo-kpi-label">Saída</span>
                    <strong className="ilumeo-kpi-val">{formatTokens(outputTokens)}</strong>
                    {thinkingTokens > 0 && (
                        <span className="ilumeo-kpi-sub">incl. {formatTokens(thinkingTokens)} raciocínio</span>
                    )}
                </div>
                <div className="ilumeo-kpi-tile">
                    <span className="ilumeo-kpi-label">Cache</span>
                    <strong className="ilumeo-kpi-val">{formatTokens(totalCacheTokens)}</strong>
                    <span className="ilumeo-kpi-sub">
                        {formatTokens(cacheReadTokens)} leitura · {formatTokens(cacheWriteTokens)} escrita
                    </span>
                </div>
                <div className="ilumeo-kpi-tile ilumeo-kpi-tile--accent">
                    <span className="ilumeo-kpi-label">Custo Estimado</span>
                    <strong className="ilumeo-kpi-val">{formatApiRateCost(cost, budget)}</strong>
                    <span className="ilumeo-kpi-sub">{turns} req{turns !== 1 ? 's' : ''}</span>
                </div>
            </div>
        </div>
    );
}
