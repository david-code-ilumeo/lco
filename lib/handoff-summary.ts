// lib/handoff-summary.ts
// Builds a handoff summary from Conversation DNA for the "Start Fresh" flow.
// No DOM refs, no chrome APIs. Pure function.
//
// The summary is a prompt the user pastes into a new chat. When DNA is available,
// it includes the actual topics discussed (extracted from first lines of user prompts).
// When DNA is empty (legacy records), it falls back to metadata-only output.

import type { ConversationRecord, ConversationDNA } from './conversation-store';
import type { HealthScore } from './health-score';
import { formatTokens, formatModel } from './format';

export interface HandoffContext {
    conversation: ConversationRecord;
    health: HealthScore;
}

/**
 * Build a continuation prompt from Conversation DNA + metadata.
 * Returns a string ready to paste into a new chat.
 */
export function buildHandoffSummary(ctx: HandoffContext): string {
    const { conversation, health } = ctx;
    const { turnCount, totalInputTokens, totalOutputTokens, model, dna } = conversation;
    const totalTokens = totalInputTokens + totalOutputTokens;
    const hasDNA = dna && dna.hints.length > 0;

    const lines: string[] = [];

    lines.push('[Continuando de uma conversa anterior]');
    lines.push('');

    // Session metadata line.
    lines.push(`Sessão anterior: ${turnCount} turno${turnCount === 1 ? '' : 's'}, ~${formatTokens(totalTokens)} tokens no ${formatModel(model)}.`);

    // Why the user started fresh.
    if (health.level === 'critical') {
        lines.push('Iniciei um novo chat porque a janela de contexto estava quase cheia e as respostas estavam degradando.');
    } else if (health.level === 'degrading') {
        lines.push('Iniciei um novo chat porque a conversa estava ficando longa e os detalhes anteriores estavam se perdendo.');
    } else {
        lines.push('Iniciei um novo chat para manter o foco.');
    }

    // DNA-powered content: what was actually discussed.
    if (hasDNA) {
        lines.push('');

        // Subject: what started the conversation.
        if (dna.subject) {
            lines.push(`Começamos com: ${dna.subject}`);
        }

        // Last context: where we left off.
        if (dna.lastContext && dna.lastContext !== dna.subject) {
            lines.push(`Último assunto trabalhado: ${dna.lastContext}`);
        }

        // Topic progression: deduplicated, chronological (oldest first for readability).
        const uniqueHints = deduplicateHints(dna.hints);
        if (uniqueHints.length > 0) {
            lines.push('');
            lines.push('O que abordamos:');
            // hints are stored newest-first; reverse for chronological order.
            const chronological = [...uniqueHints].reverse();
            for (const hint of chronological) {
                lines.push(`- ${hint}`);
            }
        }
    }

    lines.push('');
    lines.push('Por favor, continue de onde paramos. Aqui está o que preciso fazer a seguir:');
    lines.push('');

    return lines.join('\n');
}

/**
 * Remove near-duplicate hints (same first 40 chars = same topic).
 * Preserves order (newest first as stored).
 */
function deduplicateHints(hints: string[]): string[] {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const hint of hints) {
        // 30 chars captures the core topic while ignoring trailing variations.
        // "Debug the token refresh endpoi..." matches both "...returning 401" and "...with cookies"
        const key = hint.slice(0, 30).toLowerCase();
        if (!seen.has(key)) {
            seen.add(key);
            result.push(hint);
        }
    }
    return result;
}

export { deduplicateHints };
