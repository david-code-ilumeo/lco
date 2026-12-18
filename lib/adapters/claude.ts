// lib/adapters/claude.ts
// Claude adapter: single source of truth for all Claude-specific constants.
//
// Previously these values were hardcoded in entrypoints/inject.ts. They now
// live here and are serialized into dataset.injectConfig by the content script
// before inject.ts is injected into the page.

import type { ProviderAdapter } from './types';

export const ClaudeAdapter: ProviderAdapter = {
    name: 'claude',
    hostPattern: 'https://claude.ai/*',
    injectConfig: {
        endpointIncludes: '/chat_conversations/',
        endpointSuffix: '/completion',
        endpointSuffixes: ['/completion', '/retry_completion'],
        events: {
            streamStart: 'message_start',
            contentBlockStart: 'content_block_start',
            contentDelta: 'content_block_delta',
            streamEnd: 'message_stop',
            messageLimit: 'message_limit',
            stopReason: 'message_delta',
        },
        paths: {
            messageLimitUtilization: 'message_limit.windows.overage.utilization',
            stopReason: 'delta.stop_reason',
            contentDeltaType: 'delta.type',
            contentDeltaTypeValue: 'text_delta',
            contentDeltaText: 'delta.text',
            thinkingDeltaTypeValue: 'thinking_delta',
            thinkingDeltaText: 'delta.thinking',
            toolDeltaTypeValue: 'input_json_delta',
            toolDeltaText: 'delta.partial_json',
            // message_start event shape: { type: 'message_start', message: { model, usage: { input_tokens, cache_creation_input_tokens, cache_read_input_tokens } } }
            contextInputTokens: 'message.usage.input_tokens',
            messageModel: 'message.model',
            cacheCreationInputTokens: 'message.usage.cache_creation_input_tokens',
            cacheReadInputTokens: 'message.usage.cache_read_input_tokens',
            // message_delta event shape: { type: 'message_delta', delta: { stop_reason }, usage: { output_tokens } }
            outputTokens: 'usage.output_tokens',
        },
        body: {
            model: 'model',
            prompt: 'prompt',
            attachments: 'attachments',
            attachmentContent: 'extracted_content',
        },
    },
};
