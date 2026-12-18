// entrypoints/sidepanel/components/ActiveConversation.tsx
// Shows the active conversation with model badge, unit pricing ($/1M), context bar, and token breakdown.

import React, { useState, useEffect, useRef } from 'react';
import type { ConversationRecord } from '../../../lib/conversation-store';
import type { HealthScore } from '../../../lib/health-score';
import type { UsageBudgetResult } from '../../../lib/message-types';
import { formatTokens, formatApiRateCost, formatModel } from '../../../lib/format';
import { getContextWindowSize, lookupModel } from '../../../lib/pricing';
import TurnTicker from './TurnTicker';

interface Props {
    conv: ConversationRecord | null;
    health: HealthScore | null;
    budget: UsageBudgetResult | null;
}

function formatModelShort(model: string): string {
    if (!model || model === 'unknown') return 'Modelo desconhecido';
    const formatted = formatModel(model);
    if (formatted !== model) return formatted;
    return model
        .replace(/^claude-/, '')
        .replace(/-\d{8}$/, '')
        .replace(/-/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatPerMillion(rate: number): string {
    const perM = rate * 1_000_000;
    return perM < 1 ? `$${perM.toFixed(2)}` : `$${Number(perM.toFixed(2))}`;
}

export default function ActiveConversation({ conv, health, budget }: Props) {
    const [visible, setVisible] = useState(false);
    const prevConvId = useRef<string | null>(null);

    useEffect(() => {
        if (conv?.id !== prevConvId.current) {
            const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (reducedMotion) {
                prevConvId.current = conv?.id ?? null;
                setVisible(true);
                return;
            }
            setVisible(false);
            const timer = setTimeout(() => {
                prevConvId.current = conv?.id ?? null;
                setVisible(true);
            }, 250);
            return () => clearTimeout(timer);
        }
        setVisible(true);
    }, [conv?.id]);

    if (!conv) {
        return (
            <div className="lco-dash-active lco-dash-active--empty">
                <p className="lco-dash-placeholder">Nenhuma conversa ativa</p>
            </div>
        );
    }

    const subject = conv.dna?.subject || 'Nova conversa';
    const ctxWindow = getContextWindowSize(conv.model);
    const pricing = lookupModel(conv.model);
    const totalThinking = conv.totalThinkingTokens ?? conv.turns.reduce((sum, t) => sum + (t.thinkingTokens ?? 0), 0);
    const totalCacheRead = conv.totalCacheReadTokens ?? conv.turns.reduce((sum, t) => sum + (t.cacheReadInputTokens ?? 0), 0);
    const totalCacheWrite = conv.totalCacheCreationTokens ?? conv.turns.reduce((sum, t) => sum + (t.cacheCreationInputTokens ?? 0), 0);
    const totalCache = totalCacheRead + totalCacheWrite;
    const totalProcessedTokens = conv.totalInputTokens + conv.totalOutputTokens + totalCache;

    // Context window occupancy is the size of the latest turn (not cumulative sum across all turns).
    const lastTurn = conv.turns.length > 0 ? conv.turns[conv.turns.length - 1] : null;
    const lastTurnTokens = lastTurn
        ? lastTurn.inputTokens +
          (lastTurn.cacheCreationInputTokens ?? 0) +
          (lastTurn.cacheReadInputTokens ?? 0) +
          lastTurn.outputTokens
        : conv.totalInputTokens + conv.totalOutputTokens;
    const computedPct = conv.lastContextPct > 0
        ? conv.lastContextPct
        : (lastTurnTokens / ctxWindow) * 100;
    const safePct = Number.isFinite(computedPct) ? Math.min(Math.max(computedPct, 0), 100) : 0;

    const healthLevel = health?.level ?? 'healthy';
    const healthLabel = health?.label ?? 'Saudável';

    const totalDelta = conv.turns.reduce((sum, t) => sum + (t.deltaUtilization ?? 0), 0);
    const showDelta = totalDelta > 0.01;

    return (
        <div className={`lco-dash-active ilumeo-active ${visible ? 'lco-dash-active--visible' : 'lco-dash-active--hidden'}`}>
            <div className="ilumeo-active-top">
                <div className="lco-dash-active-header">
                    <span className={`lco-dash-health-dot lco-dash-health-dot--${healthLevel}`} />
                    <span className="lco-dash-health-label">{healthLabel}</span>
                </div>
                <span className="ilumeo-model-pill">{formatModelShort(conv.model)}</span>
            </div>

            {pricing && (
                <div className="ilumeo-rate-strip">
                    <span>Ent {formatPerMillion(pricing.inputCostPerToken)}/M</span>
                    <span>·</span>
                    <span>Saí {formatPerMillion(pricing.outputCostPerToken)}/M</span>
                    {pricing.cacheReadCostPerToken !== undefined && (
                        <>
                            <span>·</span>
                            <span>Cache {formatPerMillion(pricing.cacheReadCostPerToken)}/M</span>
                        </>
                    )}
                </div>
            )}

            <p className="lco-dash-active-subject">{subject}</p>

            <div className="lco-dash-context-bar-container">
                <div className="lco-dash-context-bar">
                    <div
                        className={`lco-dash-context-fill lco-dash-context-fill--${healthLevel}`}
                        style={{ transform: `scaleX(${safePct / 100})` }}
                    />
                </div>
                <span className="lco-dash-context-label">{Math.round(safePct)}% contexto</span>
            </div>

            <div className="ilumeo-mini-grid">
                <div className="ilumeo-mini-cell">
                    <span>Entrada</span>
                    <strong>{formatTokens(conv.totalInputTokens)}</strong>
                </div>
                <div className="ilumeo-mini-cell">
                    <span>Saída</span>
                    <strong>{formatTokens(conv.totalOutputTokens)}</strong>
                    {totalThinking > 0 && <small>{formatTokens(totalThinking)} rac.</small>}
                </div>
                <div className="ilumeo-mini-cell">
                    <span>Cache</span>
                    <strong>{formatTokens(totalCache)}</strong>
                </div>
                <div className="ilumeo-mini-cell">
                    <span>Custo</span>
                    <strong>{formatApiRateCost(conv.estimatedCost, budget)}</strong>
                </div>
            </div>

            <TurnTicker turns={conv.turns} />

            <div className="lco-dash-active-stats">
                <span>{conv.turnCount} turno{conv.turnCount === 1 ? '' : 's'}</span>
                <span>{formatTokens(totalProcessedTokens)} tok</span>
                {showDelta
                    ? <span>{totalDelta.toFixed(1)}% da sessão</span>
                    : <span>{formatApiRateCost(conv.estimatedCost, budget)}</span>
                }
            </div>
        </div>
    );
}
