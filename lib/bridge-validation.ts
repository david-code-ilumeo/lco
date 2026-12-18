// lib/bridge-validation.ts
// Layer 5 schema validator for the 5-layer postMessage bridge.
// Called by the content script after origin, source, namespace, and token checks pass.
// Returns true only when the message shape matches a known LcoBridgeMessage type.

import { LCO_NAMESPACE } from './message-types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isValidBridgeSchema(data: any): boolean {
    if (typeof data !== 'object' || data === null) return false;
    if (data.namespace !== LCO_NAMESPACE) return false;
    if (typeof data.token !== 'string' || data.token.length === 0) return false;
    if (!['TOKEN_BATCH', 'STREAM_COMPLETE', 'HEALTH_BROKEN', 'HEALTH_RECOVERED', 'MESSAGE_LIMIT_UPDATE', 'ORGANIZATION_DETECTED', 'DRAFT_ESTIMATE'].includes(data.type)) return false;

    if (data.type === 'DRAFT_ESTIMATE') {
        if (!Number.isFinite(data.draftCharCount) || !Number.isInteger(data.draftCharCount) || data.draftCharCount < 0) return false;
    } else if (data.type === 'ORGANIZATION_DETECTED') {
        if (typeof data.organizationId !== 'string' || data.organizationId.length === 0) return false;
    } else if (data.type === 'MESSAGE_LIMIT_UPDATE') {
        const hasUtil = typeof data.messageLimitUtilization === 'number';
        const hasSevenDay = typeof data.sevenDayUtilization === 'number';
        if (!hasUtil && !hasSevenDay) return false;
        if (data.messageLimitUtilization !== undefined && typeof data.messageLimitUtilization !== 'number') return false;
        if (data.fiveHourUtilization !== undefined && typeof data.fiveHourUtilization !== 'number') return false;
        if (data.fiveHourResetsAt !== undefined && typeof data.fiveHourResetsAt !== 'string') return false;
        if (data.sevenDayUtilization !== undefined && typeof data.sevenDayUtilization !== 'number') return false;
        if (data.sevenDayResetsAt !== undefined && typeof data.sevenDayResetsAt !== 'string') return false;
    } else if (data.type === 'HEALTH_BROKEN') {
        if (typeof data.message !== 'string') return false;
    } else if (data.type === 'HEALTH_RECOVERED') {
        if (typeof data.recoveredAt !== 'number') return false;
    } else {
        // TOKEN_BATCH and STREAM_COMPLETE
        if (typeof data.inputTokens !== 'number') return false;
        if (typeof data.outputTokens !== 'number') return false;
        if (typeof data.model !== 'string') return false;
        if (data.organizationId !== undefined && typeof data.organizationId !== 'string') return false;
        if (data.conversationId !== undefined && typeof data.conversationId !== 'string') return false;
        if (data.thinkingTokens !== undefined && (typeof data.thinkingTokens !== 'number' || !Number.isFinite(data.thinkingTokens) || data.thinkingTokens < 0)) return false;
        if (data.toolTokens !== undefined && (typeof data.toolTokens !== 'number' || !Number.isFinite(data.toolTokens) || data.toolTokens < 0)) return false;
        if (data.toolResultTokens !== undefined && (typeof data.toolResultTokens !== 'number' || !Number.isFinite(data.toolResultTokens) || data.toolResultTokens < 0)) return false;
        if (data.cacheCreationInputTokens !== undefined && (typeof data.cacheCreationInputTokens !== 'number' || !Number.isFinite(data.cacheCreationInputTokens) || data.cacheCreationInputTokens < 0)) return false;
        if (data.cacheReadInputTokens !== undefined && (typeof data.cacheReadInputTokens !== 'number' || !Number.isFinite(data.cacheReadInputTokens) || data.cacheReadInputTokens < 0)) return false;
        if (data.hasExactInputTokens !== undefined && typeof data.hasExactInputTokens !== 'boolean') return false;

        if (data.type === 'STREAM_COMPLETE') {
            if (data.hasExactOutputTokens !== undefined && typeof data.hasExactOutputTokens !== 'boolean') return false;
            if (data.promptLength !== undefined && typeof data.promptLength !== 'number') return false;
            if (data.hasCodeBlock !== undefined && typeof data.hasCodeBlock !== 'boolean') return false;
            if (data.isShortFollowUp !== undefined && typeof data.isShortFollowUp !== 'boolean') return false;
            if (data.isDetailHeavy !== undefined && typeof data.isDetailHeavy !== 'boolean') return false;
        }
    }

    return true;
}
