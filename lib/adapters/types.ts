// lib/adapters/types.ts
// Shared interfaces for the provider abstraction layer.
//
// InjectConfig is the serializable subset passed to inject.ts via dataset
// attributes. It contains only plain data (no functions) so it can survive
// JSON.stringify / JSON.parse across the MAIN world boundary.
//
// ProviderAdapter is the full interface used in lib/ and content scripts.
// inject.ts cannot import this file directly; it receives InjectConfig via
// document.currentScript.dataset.injectConfig at injection time.

/** Serializable config passed to inject.ts via dataset.injectConfig. */
export interface InjectConfig {
    /** Substring the URL must contain to be a completion endpoint. */
    endpointIncludes: string;
    /** Suffix the URL must end with (before any query string) to match. */
    endpointSuffix: string;
    /**
     * Optional list of endpoint suffixes (e.g. ['/completion', '/retry_completion']).
     * When provided, inject.ts matches any suffix in this list instead of only endpointSuffix.
     */
    endpointSuffixes?: string[];

    /** Provider-specific SSE event type names mapped to canonical roles. */
    events: {
        streamStart: string;
        contentBlockStart: string;
        contentDelta: string;
        streamEnd: string;
        messageLimit: string;
        stopReason: string;
    };

    /**
     * Dot-notation paths used to extract values from SSE event objects.
     * Example: 'delta.stop_reason' resolves evt.delta.stop_reason.
     */
    paths: {
        messageLimitUtilization: string;
        stopReason: string;
        contentDeltaType: string;
        contentDeltaTypeValue: string;
        contentDeltaText: string;
        /** Delta type value for extended thinking blocks (e.g. 'thinking_delta'). */
        thinkingDeltaTypeValue?: string;
        /** Dot-path to thinking text inside a thinking delta event (e.g. 'delta.thinking'). */
        thinkingDeltaText?: string;
        /** Delta type value for tool_use / artifact JSON deltas (e.g. 'input_json_delta'). */
        toolDeltaTypeValue?: string;
        /** Dot-path to partial JSON text inside a tool delta event (e.g. 'delta.partial_json'). */
        toolDeltaText?: string;
        /**
         * Path to the exact input token count in the stream-start event.
         * When present, this value reflects the full context sent to the model:
         * system prompt + entire conversation history + current user message.
         * Providers that do not expose this field omit the key; inject.ts falls
         * back to the chars/4 estimate when the key is absent or the value is
         * not a positive number.
         * Claude: 'message.usage.input_tokens' (in the message_start event)
         */
        contextInputTokens?: string;
        /** Path to model ID in stream-start event (e.g. 'message.model'). */
        messageModel?: string;
        /** Path to cache_creation_input_tokens in stream-start event. */
        cacheCreationInputTokens?: string;
        /** Path to cache_read_input_tokens in stream-start event. */
        cacheReadInputTokens?: string;
        /** Path to exact output_tokens in message_delta (stopReason) event. */
        outputTokens?: string;
    };

    /** Field names to read from the request body JSON. */
    body: {
        model: string;
        prompt: string;
        /** Optional array field carrying pasted/attached text documents (e.g. 'attachments'). */
        attachments?: string;
        /** Field name inside each attachment item holding extracted text (e.g. 'extracted_content'). */
        attachmentContent?: string;
    };
}

/** Full provider descriptor used in lib/ and content scripts. */
export interface ProviderAdapter {
    /** Short identifier: 'claude', 'chatgpt', etc. */
    name: string;
    /** Host pattern for wxt.config.ts matches and optional_host_permissions. */
    hostPattern: string;
    /** Config serialized into dataset.injectConfig at script injection time. */
    injectConfig: InjectConfig;
}
