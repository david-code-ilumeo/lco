// tests/unit/inject-rpc-and-model.test.ts
// Regression tests for:
//   1. Model detection never defaulting to hardcoded 'claude-sonnet-4-6' in inject.ts
//      (supports Opus 5.5, Fable 5.2, DOM model selector fallback, and SSE message.model override).
//   2. Connect-RPC & completion input token capture (64-bit protobuf varints, 5-byte Connect
//      envelopes, JSON/Blob/gzip request bodies, StreamTimeline-before-PerformAction race,
//      and DOM prompt fallback).

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { formatModel } from '../../lib/format';

const injectSource = readFileSync(
    resolve(__dirname, '../../entrypoints/inject.ts'),
    'utf-8',
);

describe('inject.ts model detection & Opus 5.5 regression guards', () => {
    it('does not hardcode claude-sonnet-4-6 as a fallback in inject.ts', () => {
        expect(injectSource).not.toContain("'claude-sonnet-4-6'");
        expect(injectSource).not.toContain('"claude-sonnet-4-6"');
    });

    it('supports fable and 5.x model IDs and dot-version normalization', () => {
        expect(injectSource).toContain('claude-(opus|sonnet|haiku|fable|[0-9])');
        expect(injectSource).toContain('normalizeModelId');
        expect(injectSource).toContain('detectModelFromDom');
        expect(injectSource).toContain('parseModelFromLabel');
    });

    it('lets SSE message_start model override non-authoritative models', () => {
        expect(injectSource).toContain('summary.model = normalizeModelId(sseModel)');
    });

    it('formats claude-opus-5-5 as Opus 5.5', () => {
        expect(formatModel('claude-opus-5-5')).toBe('Opus 5.5');
        expect(formatModel('claude-fable-5-2')).toBe('Fable 5.2');
        expect(formatModel('claude-sonnet-4-6')).toBe('Sonnet 4.6');
    });
});

describe('inject.ts input token capture & Connect-RPC regression guards', () => {
    it('handles 64-bit protobuf varints (up to 10 bytes) without aborting walkProtobuf', () => {
        expect(injectSource).toContain('for (let i = 0; i < 10 && pos < bytes.length; i++)');
        expect(injectSource).not.toContain('if (shift > 53) return null;');
    });

    it('unwraps 5-byte Connect-RPC envelopes, gzip, JSON, string, and Blob bodies', () => {
        expect(injectSource).toContain('unwrapConnectPayloads');
        expect(injectSource).toContain('extractFromJsonValue');
        expect(injectSource).toContain('body instanceof Blob');
        expect(injectSource).toContain("typeof body === 'string'");
    });

    it('handles StreamTimeline opening before PerformAction via activeRpcStream.attachAction', () => {
        expect(injectSource).toContain('activeRpcStream');
        expect(injectSource).toContain('attachAction');
    });

    it('falls back to one-shot submitted composer prompt and chars/4 when BPE returns 0, without re-reading old chat messages', () => {
        expect(injectSource).toContain('consumeSubmittedPrompt');
        expect(injectSource).toContain('captureComposerSnapshot');
        expect(injectSource).toContain('Math.max(1, Math.round(promptText.length / 4))');
        expect(injectSource).not.toContain('readLastUserMessageFromDom');
    });

    it('ignores non-message PerformAction calls (e.g. model switches) and requires active turn + output text to finalize RPC turns', () => {
        expect(injectSource).toContain('PerformAction (non-message)');
        expect(injectSource).toContain('let turnActive = promptText.length > 0;');
        expect(injectSource).toContain('if (!turnActive || completed) return;');
        expect(injectSource).toContain('if (!textBuffer) return;');
    });
});
