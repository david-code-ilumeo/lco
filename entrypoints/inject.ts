// entrypoints/inject.ts - Main world fetch interceptor and SSE decoder (Room 1)
// Runs in the page's JavaScript context (Room 1).
// Entirely self-contained: no imports from lib/ to prevent chrome.* API
// references from bleeding into the unprivileged page context.
// Injected via WXT injectScript() from the content script. Session token,
// platform, and provider config are passed via dataset attributes.

export default defineUnlistedScript(() => {
    (function () {
        // Provider config is serialized by the content script and passed via
        // dataset.injectConfig. All provider-specific strings live in
        // lib/adapters/claude.ts (or the relevant adapter) — not here.
        //
        // InjectConfig is defined inline to avoid importing from lib/.
        // The shape must stay in sync with lib/adapters/types.ts.
        interface InjectConfig {
            endpointIncludes: string;
            endpointSuffix: string;
            endpointSuffixes?: string[];
            events: {
                streamStart: string;
                contentBlockStart: string;
                contentDelta: string;
                streamEnd: string;
                messageLimit: string;
                stopReason: string;
            };
            paths: {
                messageLimitUtilization: string;
                stopReason: string;
                contentDeltaType: string;
                contentDeltaTypeValue: string;
                contentDeltaText: string;
                thinkingDeltaTypeValue?: string;
                thinkingDeltaText?: string;
                toolDeltaTypeValue?: string;
                toolDeltaText?: string;
                // mirrors contextInputTokens in lib/adapters/types.ts
                contextInputTokens?: string;
                messageModel?: string;
                cacheCreationInputTokens?: string;
                cacheReadInputTokens?: string;
                outputTokens?: string;
            };
            body: {
                model: string;
                prompt: string;
            };
        }

        // LCO_V1 Bridge Security Constants (Inlined)
        // Session token, platform, and inject config are all set by the content
        // script at injection time via dataset attributes.
        const LCO_NAMESPACE = 'LCO_V1';
        const SESSION_TOKEN = document.currentScript?.dataset.sessionToken ?? '';
        const PLATFORM = document.currentScript?.dataset.platform ?? '';
        const INJECT_CONFIG: InjectConfig = JSON.parse(
            document.currentScript?.dataset.injectConfig ?? '{}',
        );

        // Capture the original fetch function before it is modified by platform wrappers
        const originalFetch = window.fetch;

        // Dot-path accessor used to extract values from SSE event objects.
        // Example: getPath(evt, 'delta.stop_reason') returns evt.delta?.stop_reason.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        function getPath(obj: any, dotPath: string): any {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            return dotPath.split('.').reduce((o: any, k: string) => o?.[k], obj);
        }

        // Organization ID extraction (inlined; inject.ts cannot import from lib/).
        // Mirrors extractOrganizationId in lib/conversation-store.ts.
        function extractOrgId(url: string): string | null {
            const m = url.match(/\/organizations\/([0-9a-f-]+)\//i);
            return m ? m[1].toLowerCase() : null;
        }

        // Endpoint Detection
        function isCompletionEndpoint(url: string): boolean {
            if (!url.includes(INJECT_CONFIG.endpointIncludes)) return false;
            const suffixes = (Array.isArray(INJECT_CONFIG.endpointSuffixes) && INJECT_CONFIG.endpointSuffixes.length > 0)
                ? INJECT_CONFIG.endpointSuffixes
                : [INJECT_CONFIG.endpointSuffix];
            for (const suffix of suffixes) {
                if (!suffix) continue;
                // Use indexOf rather than endsWith so query-string variants still match.
                const idx = url.indexOf(suffix);
                if (idx === -1) continue;
                const after = url[idx + suffix.length];
                if (after === undefined || after === '?' || after === '#') {
                    return true;
                }
            }
            return false;
        }

        // Tracks whether the most recent stream ended with a health failure.
        // Persists across stream calls in this page load so HEALTH_RECOVERED
        // can be fired the next time a stream completes cleanly.
        let _lastStreamFailed = false;

        // Tracks whether we have already posted the ORGANIZATION_DETECTED message.
        // Fires once per page load on the first fetch to /api/organizations/.
        let _orgDetected = false;

        // Secure Bridge: postMessage with LCO_V1 namespace + session token
        // Messages are batched every 200ms to avoid saturating the bridge.
        // Never uses '*' as targetOrigin; always scoped to the current origin.
        function postSecureBatch(payload: {
            type: 'TOKEN_BATCH' | 'STREAM_COMPLETE' | 'HEALTH_BROKEN' | 'HEALTH_RECOVERED' | 'MESSAGE_LIMIT_UPDATE' | 'ORGANIZATION_DETECTED' | 'DRAFT_ESTIMATE';
            inputTokens?: number;
            outputTokens?: number;
            thinkingTokens?: number;
            toolTokens?: number;
            cacheCreationInputTokens?: number;
            cacheReadInputTokens?: number;
            hasExactInputTokens?: boolean;
            hasExactOutputTokens?: boolean;
            model?: string;
            stopReason?: string | null;
            reason?: string;
            message?: string;
            recoveredAt?: number;
            messageLimitUtilization?: number;
            fiveHourUtilization?: number;
            fiveHourResetsAt?: string;
            sevenDayUtilization?: number;
            sevenDayResetsAt?: string;
            topicHint?: string;
            promptLength?: number;
            hasCodeBlock?: boolean;
            isShortFollowUp?: boolean;
            isDetailHeavy?: boolean;
            organizationId?: string;
            conversationId?: string;
            draftCharCount?: number;
        }) {
            window.postMessage(
                {
                    namespace: LCO_NAMESPACE,
                    token: SESSION_TOKEN,
                    platform: PLATFORM,
                    ...payload,
                },
                window.location.origin,
            );
        }

        // Token Counting Bridge (internal, for BPE estimation via background worker)
        let _tokenIdCounter = 0;
        const _pendingTokenRequests = new Map<number, (count: number) => void>();

        window.addEventListener('message', (event) => {
            // Only accept responses from our own BPE counter bridge
            if (event.source !== window || !event.data || event.data.type !== 'LCO_TOKEN_RES') return;
            const { id, count } = event.data;
            const resolve = _pendingTokenRequests.get(id);
            if (resolve) {
                _pendingTokenRequests.delete(id);
                resolve(count);
            }
        });

        async function countTokens(text: string): Promise<number> {
            if (!text) return 0;
            return new Promise((resolve) => {
                const id = ++_tokenIdCounter;
                _pendingTokenRequests.set(id, resolve);
                window.postMessage({ type: 'LCO_TOKEN_REQ', id, text }, window.location.origin);

                // Fallback timeout to prevent memory leaks if the bridge is unavailable
                setTimeout(() => {
                    if (_pendingTokenRequests.has(id)) {
                        _pendingTokenRequests.delete(id);
                        resolve(0);
                    }
                }, 5000);
            });
        }

        // SSE Event Handler
        // HealthState is defined inline because inject.ts cannot import from lib/.
        interface HealthState {
            chunksProcessed: number;
            sawMessageStart: boolean;
            sawContentBlock: boolean;
            sawStreamEnd: boolean;
            stopReason: string | null;
        }

        interface StreamSummary {
            inputTokens: number;
            outputTokens: number;
            thinkingTokens: number;
            toolTokens: number;
            cacheCreationInputTokens: number;
            cacheReadInputTokens: number;
            model: string;
            hasRealInputTokens: boolean;
            hasRealOutputTokens: boolean;
        }

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        function handleProviderEvent(
            evt: any,
            config: InjectConfig,
            health: HealthState,
            summary: StreamSummary,
            promptText: string,
        ) {
            const { events, paths } = config;
            const type = evt.type;

            if (type === events.streamStart) {
                health.sawMessageStart = true;

                // Capture authoritative model from message_start if request body missed it.
                const sseModel = paths.messageModel ? getPath(evt, paths.messageModel) : undefined;
                if (typeof sseModel === 'string' && sseModel.length > 0 && (summary.model === 'unknown' || !summary.model)) {
                    summary.model = sseModel;
                }

                // Prefer the exact input_tokens from the SSE stream over any estimate.
                // message_start carries message.usage.input_tokens, plus optional cache fields.
                const realInputTokens = paths.contextInputTokens
                    ? getPath(evt, paths.contextInputTokens)
                    : undefined;
                const cacheCreation = paths.cacheCreationInputTokens
                    ? getPath(evt, paths.cacheCreationInputTokens)
                    : undefined;
                const cacheRead = paths.cacheReadInputTokens
                    ? getPath(evt, paths.cacheReadInputTokens)
                    : undefined;

                if (typeof cacheCreation === 'number' && cacheCreation > 0) {
                    summary.cacheCreationInputTokens = cacheCreation;
                }
                if (typeof cacheRead === 'number' && cacheRead > 0) {
                    summary.cacheReadInputTokens = cacheRead;
                }

                if (typeof realInputTokens === 'number' && realInputTokens > 0) {
                    summary.inputTokens = realInputTokens;
                    summary.hasRealInputTokens = true;
                    console.log(
                        `[LCO] ${events.streamStart} : input: ${realInputTokens} tokens` +
                        (summary.cacheCreationInputTokens > 0 ? ` | cache_write: ${summary.cacheCreationInputTokens}` : '') +
                        (summary.cacheReadInputTokens > 0 ? ` | cache_read: ${summary.cacheReadInputTokens}` : '') +
                        ' (exact from SSE)',
                    );
                } else {
                    summary.inputTokens = promptText ? Math.round(promptText.length / 4) : 0;
                    console.log(`[LCO] ${events.streamStart} : input: ~${summary.inputTokens} tokens (chars/4 estimate)`);
                }
            }

            if (type === events.messageLimit) {
                // Support both legacy shape (windows.overage.utilization) and current claude.ai shape:
                // windows['5h'].utilization (0..1), windows['7d'].utilization (0..1), resolved.limit.percent (0..100)
                const toIsoReset = (val: unknown): string | undefined => {
                    if (typeof val === 'string' && val.length > 0) return val;
                    if (typeof val === 'number' && Number.isFinite(val)) {
                        const ms = val < 1e12 ? val * 1000 : val;
                        return new Date(ms).toISOString();
                    }
                    return undefined;
                };

                const legacyUtil = getPath(evt, paths.messageLimitUtilization);
                const win5hUtil = getPath(evt, 'message_limit.windows.5h.utilization');
                const win5hReset = toIsoReset(getPath(evt, 'message_limit.windows.5h.resets_at'));
                const win7dUtil = getPath(evt, 'message_limit.windows.7d.utilization');
                const win7dReset = toIsoReset(getPath(evt, 'message_limit.windows.7d.resets_at'));
                const resolvedPct = getPath(evt, 'message_limit.resolved.limit.percent');
                const resolvedReset = toIsoReset(getPath(evt, 'message_limit.resolved.limit.resets_at'));

                const fiveHourPct =
                    typeof win5hUtil === 'number'
                        ? win5hUtil * 100
                        : typeof resolvedPct === 'number'
                            ? resolvedPct
                            : typeof legacyUtil === 'number'
                                ? legacyUtil * 100
                                : undefined;

                const sevenDayPct =
                    typeof win7dUtil === 'number' ? win7dUtil * 100 : undefined;

                const utilizationFraction =
                    typeof win5hUtil === 'number'
                        ? win5hUtil
                        : typeof legacyUtil === 'number'
                            ? legacyUtil
                            : typeof resolvedPct === 'number'
                                ? resolvedPct / 100
                                : undefined;

                if (typeof utilizationFraction === 'number') {
                    console.log(
                        `[LCO] ${events.messageLimit} : 5h=${(utilizationFraction * 100).toFixed(1)}%` +
                        (typeof sevenDayPct === 'number' ? ` | 7d=${sevenDayPct.toFixed(1)}%` : ''),
                    );
                    postSecureBatch({
                        type: 'MESSAGE_LIMIT_UPDATE',
                        messageLimitUtilization: utilizationFraction,
                        ...(typeof fiveHourPct === 'number' ? { fiveHourUtilization: fiveHourPct } : {}),
                        ...(win5hReset || resolvedReset ? { fiveHourResetsAt: win5hReset ?? resolvedReset } : {}),
                        ...(typeof sevenDayPct === 'number' ? { sevenDayUtilization: sevenDayPct } : {}),
                        ...(win7dReset ? { sevenDayResetsAt: win7dReset } : {}),
                    });
                }
            }

            if (type === events.contentBlockStart) {
                health.sawContentBlock = true;
            }

            if (type === events.stopReason) {
                health.stopReason = getPath(evt, paths.stopReason) ?? null;
                const realOutputTokens = paths.outputTokens
                    ? getPath(evt, paths.outputTokens)
                    : undefined;
                if (typeof realOutputTokens === 'number' && realOutputTokens > 0) {
                    summary.outputTokens = realOutputTokens;
                    summary.hasRealOutputTokens = true;
                }
                console.log(
                    `[LCO] ${events.stopReason} : stop_reason: ${health.stopReason}` +
                    (summary.hasRealOutputTokens ? ` | output: ${summary.outputTokens} (exact from SSE)` : ''),
                );
            }

            if (type === events.streamEnd) {
                health.sawStreamEnd = true;
                console.log(`[LCO] ${events.streamEnd} : stream confirmed complete`);
            }

            if (type === 'error') {
                console.error('[LCO-ERROR] Stream error event:', evt.error);
            }
        }

        // SSE Stream Decoder with 200ms Batch Flushing
        async function decodeSSEStream(
            stream: ReadableStream<Uint8Array>,
            requestModel: string,
            promptText: string,
            orgId: string | null,
        ) {
            const reader = stream.getReader();
            const decoder = new TextDecoder('utf-8');
            let buffer = '';

            const health: HealthState = {
                chunksProcessed: 0,
                sawMessageStart: false,
                sawContentBlock: false,
                sawStreamEnd: false,
                stopReason: null,
            };

            // Guards against firing multiple HEALTH_BROKEN events for a single stream.
            let healthBrokenFired = false;

            const summary: StreamSummary = {
                inputTokens: 0,
                outputTokens: 0,
                thinkingTokens: 0,
                toolTokens: 0,
                cacheCreationInputTokens: 0,
                cacheReadInputTokens: 0,
                model: requestModel,
                // Set to true when message_start / message_delta yields exact token values from SSE.
                hasRealInputTokens: false,
                hasRealOutputTokens: false,
            };

            // Accumulates all output channels synchronously; BPE counted once on stream end
            // if the stream did not supply an authoritative usage.output_tokens.
            let outputTextBuffer = '';
            let thinkingTextBuffer = '';
            let toolJsonBuffer = '';

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            function accumulateContentDelta(evt: any, updateLiveEstimate: boolean): void {
                if (evt.type !== INJECT_CONFIG.events.contentDelta) return;
                const deltaType = getPath(evt, INJECT_CONFIG.paths.contentDeltaType);
                if (deltaType === INJECT_CONFIG.paths.contentDeltaTypeValue) {
                    const text = getPath(evt, INJECT_CONFIG.paths.contentDeltaText);
                    if (typeof text === 'string' && text.length > 0) {
                        outputTextBuffer += text;
                    }
                } else if (
                    INJECT_CONFIG.paths.thinkingDeltaTypeValue &&
                    INJECT_CONFIG.paths.thinkingDeltaText &&
                    deltaType === INJECT_CONFIG.paths.thinkingDeltaTypeValue
                ) {
                    const thinking = getPath(evt, INJECT_CONFIG.paths.thinkingDeltaText);
                    if (typeof thinking === 'string' && thinking.length > 0) {
                        thinkingTextBuffer += thinking;
                    }
                } else if (
                    INJECT_CONFIG.paths.toolDeltaTypeValue &&
                    INJECT_CONFIG.paths.toolDeltaText &&
                    deltaType === INJECT_CONFIG.paths.toolDeltaTypeValue
                ) {
                    const partialJson = getPath(evt, INJECT_CONFIG.paths.toolDeltaText);
                    if (typeof partialJson === 'string' && partialJson.length > 0) {
                        toolJsonBuffer += partialJson;
                    }
                }

                if (updateLiveEstimate) {
                    summary.thinkingTokens = Math.round(thinkingTextBuffer.length / 4);
                    summary.toolTokens = Math.round(toolJsonBuffer.length / 4);
                    if (!summary.hasRealOutputTokens) {
                        summary.outputTokens =
                            Math.round(outputTextBuffer.length / 4) +
                            summary.thinkingTokens +
                            summary.toolTokens;
                    }
                }
            }

            let lastDataTime = Date.now();

            // 200ms batch flush timer: groups token data into single postMessage bursts
            let flushTimer: ReturnType<typeof setTimeout> | null = null;

            function scheduleBatchFlush() {
                if (flushTimer !== null) return; // already scheduled
                flushTimer = setTimeout(() => {
                    flushTimer = null;
                    postSecureBatch({
                        type: 'TOKEN_BATCH',
                        inputTokens: summary.inputTokens,
                        outputTokens: summary.outputTokens,
                        ...(summary.thinkingTokens > 0 ? { thinkingTokens: summary.thinkingTokens } : {}),
                        ...(summary.toolTokens > 0 ? { toolTokens: summary.toolTokens } : {}),
                        ...(summary.cacheCreationInputTokens > 0 ? { cacheCreationInputTokens: summary.cacheCreationInputTokens } : {}),
                        ...(summary.cacheReadInputTokens > 0 ? { cacheReadInputTokens: summary.cacheReadInputTokens } : {}),
                        model: summary.model,
                        ...(orgId ? { organizationId: orgId } : {}),
                    });
                }, 200);
            }

            // Watchdog interval to detect and close stalled connections
            const watchdog = setInterval(() => {
                if (Date.now() - lastDataTime > 120_000) {
                    clearInterval(watchdog);
                    if (!healthBrokenFired) {
                        healthBrokenFired = true;
                        postSecureBatch({
                            type: 'HEALTH_BROKEN',
                            reason: 'stream_timeout',
                            message: 'Stream sem resposta há 120s — a conexão pode ter caído.',
                        });
                    }
                    reader.cancel();
                    console.error('[LCO-ERROR] Watchdog: stream silent for 120s - cancelled');
                }
            }, 10_000);

            try {
                while (true) {
                    let readResult;
                    try {
                        readResult = await reader.read();
                    } catch (err) {
                        if (err instanceof DOMException && err.name === 'AbortError') {
                            console.log('[LCO] Stream aborted by user via interface');
                        } else {
                            console.error('[LCO-ERROR] Stream read error:', err);
                        }
                        break;
                    }

                    const { done, value } = readResult;
                    if (done) break;

                    lastDataTime = Date.now();
                    buffer += decoder.decode(value, { stream: true });

                    const lines = buffer.split('\n');
                    buffer = lines.pop() ?? '';

                    for (const line of lines) {
                        if (!line.startsWith('data:')) continue;
                        const raw = line.slice(5).trim();
                        if (!raw || raw === '[DONE]') continue;

                        try {
                            const evt = JSON.parse(raw);
                            health.chunksProcessed++;
                            handleProviderEvent(evt, INJECT_CONFIG, health, summary, promptText);

                            // Accumulate text, thinking, and tool JSON deltas synchronously.
                            accumulateContentDelta(evt, true);

                            // Schedule a batch flush after processing each event with token data
                            if (
                                evt.type === INJECT_CONFIG.events.streamStart ||
                                evt.type === INJECT_CONFIG.events.contentDelta
                            ) {
                                scheduleBatchFlush();
                            }
                        } catch {
                            console.debug('[LCO] Skipped malformed JSON payload in SSE stream');
                        }
                    }
                }
            } finally {
                clearInterval(watchdog);

                // Flush the TextDecoder's internal state and process any line that was
                // not terminated by '\n' in the final chunk (rare but possible).
                buffer += decoder.decode(); // no {stream:true} -> final flush
                if (buffer.trim()) {
                    for (const line of buffer.split('\n')) {
                        if (!line.startsWith('data:')) continue;
                        const raw = line.slice(5).trim();
                        if (!raw || raw === '[DONE]') continue;
                        try {
                            const evt = JSON.parse(raw);
                            health.chunksProcessed++;
                            handleProviderEvent(evt, INJECT_CONFIG, health, summary, promptText);
                            accumulateContentDelta(evt, false);
                        } catch {
                            console.debug('[LCO] Skipped malformed JSON in final buffer flush');
                        }
                    }
                }

                // Cancel any pending flush and fire a final authoritative STREAM_COMPLETE
                if (flushTimer !== null) {
                    clearTimeout(flushTimer);
                    flushTimer = null;
                }

                reader.releaseLock();

                // Compute accurate BPE counts once on the full accumulated text.
                // Input: skip if we already have the exact value from the SSE stream's
                // message_start event.
                // Output: if message_delta provided exact usage.output_tokens, keep it as
                // total outputTokens while still counting thinking/tool breakdown via BPE.
                const [textCount, thinkingCount, toolCount] = await Promise.all([
                    countTokens(outputTextBuffer),
                    countTokens(thinkingTextBuffer),
                    countTokens(toolJsonBuffer),
                ]);
                if (!summary.hasRealInputTokens) {
                    const inputCount = await countTokens(promptText);
                    if (inputCount > 0) summary.inputTokens = inputCount;
                }
                if (thinkingCount > 0) summary.thinkingTokens = thinkingCount;
                if (toolCount > 0) summary.toolTokens = toolCount;
                if (!summary.hasRealOutputTokens) {
                    const bpeTotalOutput = textCount + thinkingCount + toolCount;
                    if (bpeTotalOutput > 0) summary.outputTokens = bpeTotalOutput;
                }

                const topicHint = extractTopicHint(promptText);

                // Prompt characteristics for the Prompt Agent (inlined; inject.ts cannot import from lib/).
                // Thresholds here must stay in sync with lib/prompt-analysis.ts constants.
                const promptLength = promptText.length;
                const hasCodeBlock = promptText.includes('```');
                const isShortFollowUp = promptText.length > 0 && promptText.length < 50; // mirrors SHORT_FOLLOWUP_MAX_CHARS

                // Detail-heavy detection. Mirrors lib/prompt-analysis.ts isDetailHeavy()
                // and DETAIL_HEAVY_KEYWORDS. Inject.ts cannot import from lib/, so the
                // keyword list is duplicated here. If you change either side, change both.
                // Code fences are treated as detail-heavy without a keyword scan.
                const detailHeavyKeywords = [
                    'exact', 'exactly', 'precise', 'precisely', 'verbatim',
                    'exhaustive',
                    'complete list', 'full list', 'list every', 'list all',
                    'every detail', 'all details',
                ];
                let isDetailHeavy = hasCodeBlock;
                if (!isDetailHeavy && promptText.length > 0) {
                    const lowered = promptText.toLowerCase();
                    for (const keyword of detailHeavyKeywords) {
                        if (lowered.includes(keyword)) { isDetailHeavy = true; break; }
                    }
                }

                // Send final complete event to the content script bridge
                postSecureBatch({
                    type: 'STREAM_COMPLETE',
                    inputTokens: summary.inputTokens,
                    outputTokens: summary.outputTokens,
                    ...(summary.thinkingTokens > 0 ? { thinkingTokens: summary.thinkingTokens } : {}),
                    ...(summary.toolTokens > 0 ? { toolTokens: summary.toolTokens } : {}),
                    ...(summary.cacheCreationInputTokens > 0 ? { cacheCreationInputTokens: summary.cacheCreationInputTokens } : {}),
                    ...(summary.cacheReadInputTokens > 0 ? { cacheReadInputTokens: summary.cacheReadInputTokens } : {}),
                    hasExactInputTokens: summary.hasRealInputTokens,
                    hasExactOutputTokens: summary.hasRealOutputTokens,
                    model: summary.model,
                    stopReason: health.stopReason,
                    topicHint,
                    promptLength,
                    hasCodeBlock,
                    isShortFollowUp,
                    isDetailHeavy,
                    ...(orgId ? { organizationId: orgId } : {}),
                });

                console.log(
                    `%c[LCO] [Complete] model: ${summary.model}` +
                    (summary.inputTokens > 0 ? ` | ${summary.hasRealInputTokens ? '' : '~'}${summary.inputTokens} in` : '') +
                    (summary.outputTokens > 0 ? ` | ${summary.hasRealOutputTokens ? '' : '~'}${summary.outputTokens} out` : '') +
                    (summary.thinkingTokens > 0 ? ` (thinking: ~${summary.thinkingTokens})` : '') +
                    (summary.toolTokens > 0 ? ` (tool: ~${summary.toolTokens})` : '') +
                    (health.stopReason ? ` | stop: ${health.stopReason}` : ''),
                    'color: #4CAF50; font-weight: bold;',
                );

                if (!healthBrokenFired) {
                    if (!health.sawMessageStart && health.chunksProcessed >= 10) {
                        healthBrokenFired = true;
                        postSecureBatch({
                            type: 'HEALTH_BROKEN',
                            reason: 'missing_sentinel',
                            message: `${health.chunksProcessed} blocos processados, mas o evento stream_start não chegou.`,
                        });
                        console.warn(
                            '[LCO-ERROR] Health check failed: ' +
                            `${health.chunksProcessed} chunks processed but stream_start event never arrived.`,
                        );
                    } else if (health.sawMessageStart && !health.sawStreamEnd) {
                        healthBrokenFired = true;
                        postSecureBatch({
                            type: 'HEALTH_BROKEN',
                            reason: 'incomplete_lifecycle',
                            message: 'O stream iniciou, mas o evento stream_end não chegou.',
                        });
                        console.warn('[LCO-ERROR] Health check failed: stream started but stream_end event never arrived.');
                    }
                }

                if (healthBrokenFired) {
                    _lastStreamFailed = true;
                } else if (_lastStreamFailed) {
                    _lastStreamFailed = false;
                    postSecureBatch({
                        type: 'HEALTH_RECOVERED',
                        recoveredAt: Date.now(),
                    });
                    console.log('[LCO] Stream health recovered.');
                }
            }
        }

        // Request Body Data Extraction (supports string, ArrayBuffer, Uint8Array/TypedArray, Request, and gzip)
        async function decompressGzipBytes(bytes: Uint8Array): Promise<string | null> {
            if (typeof DecompressionStream === 'undefined') return null;
            const ds = new DecompressionStream('gzip');
            const stream = new Response(new Uint8Array(bytes)).body?.pipeThrough(ds);
            if (!stream) return null;
            return await new Response(stream).text();
        }

        function hasGzipEncoding(input: RequestInfo | URL, init?: RequestInit): boolean {
            try {
                const headers = init?.headers ?? (typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined);
                if (!headers) return false;
                if (headers instanceof Headers) {
                    return (headers.get('content-encoding') ?? '').toLowerCase().includes('gzip');
                }
                if (Array.isArray(headers)) {
                    return headers.some(([k, v]) => k.toLowerCase() === 'content-encoding' && v.toLowerCase().includes('gzip'));
                }
                for (const [k, v] of Object.entries(headers)) {
                    if (k.toLowerCase() === 'content-encoding' && String(v).toLowerCase().includes('gzip')) {
                        return true;
                    }
                }
            } catch {
                // ignore header inspection errors
            }
            return false;
        }

        function isGzipMagicBytes(bytes: Uint8Array): boolean {
            return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
        }

        async function extractModelAndPromptFromRequest(
            input: RequestInfo | URL,
            init?: RequestInit,
        ): Promise<{ model: string; prompt: string }> {
            const result = { model: 'unknown', prompt: '' };
            try {
                let bodyStr: string | null = null;
                const body = init?.body;
                const gzipHeader = hasGzipEncoding(input, init);

                if (typeof body === 'string') {
                    bodyStr = body;
                } else if (body instanceof ArrayBuffer) {
                    const bytes = new Uint8Array(body);
                    bodyStr = (gzipHeader || isGzipMagicBytes(bytes))
                        ? await decompressGzipBytes(bytes)
                        : new TextDecoder().decode(bytes);
                } else if (ArrayBuffer.isView(body)) {
                    const bytes = new Uint8Array(body.buffer, body.byteOffset, body.byteLength);
                    bodyStr = (gzipHeader || isGzipMagicBytes(bytes))
                        ? await decompressGzipBytes(bytes)
                        : new TextDecoder().decode(bytes);
                } else if (!body && typeof Request !== 'undefined' && input instanceof Request) {
                    // Clone before reading so the original Request body remains unconsumed for nativeFetch.
                    const cloned = input.clone();
                    const buf = await cloned.arrayBuffer();
                    const bytes = new Uint8Array(buf);
                    bodyStr = (gzipHeader || isGzipMagicBytes(bytes))
                        ? await decompressGzipBytes(bytes)
                        : new TextDecoder().decode(bytes);
                }

                if (!bodyStr) return result;
                const parsed = JSON.parse(bodyStr);
                const modelField = INJECT_CONFIG.body.model;
                const promptField = INJECT_CONFIG.body.prompt;
                if (typeof parsed[modelField] === 'string' && parsed[modelField]) {
                    result.model = parsed[modelField];
                }
                if (typeof parsed[promptField] === 'string' && parsed[promptField]) {
                    result.prompt = parsed[promptField];
                }
                return result;
            } catch {
                return result;
            }
        }

        // Intercept API Requests
        const nativeFetch = originalFetch;
        window.fetch = async function (
            input: RequestInfo | URL,
            init?: RequestInit,
        ): Promise<Response> {
            // Normalise all three overload shapes: string | URL | Request
            const url =
                typeof input === 'string'
                    ? input
                    : input instanceof URL
                        ? input.href
                        : (input as Request)?.url ?? '';

            // Detect the org ID from any API call (not just completions).
            // Claude.ai makes dozens of fetches on page load (conversations list,
            // settings, etc.) that all go through /api/organizations/{orgId}/.
            // Posting ORGANIZATION_DETECTED immediately gives the content script
            // the account scope before the user sends their first message.
            if (!_orgDetected && url.includes('/api/organizations/')) {
                const earlyOrgId = extractOrgId(url);
                if (earlyOrgId) {
                    _orgDetected = true;
                    postSecureBatch({
                        type: 'ORGANIZATION_DETECTED',
                        organizationId: earlyOrgId,
                    });
                }
            }

            if (isCompletionEndpoint(url)) {
                const { model, prompt } = await extractModelAndPromptFromRequest(input, init);
                const organizationId = extractOrgId(url);
                console.log(`[LCO] Intercepted completion request: ${url.slice(-80)} | model: ${model}`);

                // Pre-send fallback: post the draft char count right before the
                // request fires. This guarantees the content script gets a cost
                // estimate even if the compose box DOM observer failed to attach
                // (e.g., claude.ai changed their DOM structure).
                if (prompt.length > 0) {
                    postSecureBatch({
                        type: 'DRAFT_ESTIMATE',
                        draftCharCount: prompt.length,
                    });
                }

                const response = await nativeFetch.call(this, input, init);

                // SSE gate: see lib/sse-gate.ts for the canonical predicate
                // and rationale. inject.ts cannot import from lib/ (no chrome.*
                // in MAIN world), so we mirror the predicate inline here.
                // tests/unit/inject-non-sse.test.ts has a source-text fingerprint
                // guard that fails if this block drifts from the canonical one.
                //
                // startsWith — not includes — because hostile or malformed types
                // like 'application/x-no-event-stream' would otherwise match.
                // toLowerCase because HTTP header VALUES are not auto-normalized
                // by the Headers API (only header NAMES are), so an upstream
                // capitalising 'TEXT/EVENT-STREAM' is still a legal SSE response.
                const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
                const isSseStream = response.status === 200 && contentType.startsWith('text/event-stream');

                if (response.body && isSseStream) {
                    const [pageStream, monitorStream] = response.body.tee();
                    const cleanResponse = new Response(pageStream, {
                        status: response.status,
                        statusText: response.statusText,
                        headers: response.headers,
                    });

                    decodeSSEStream(monitorStream, model, prompt, organizationId).catch((err) => {
                        console.error('[LCO-ERROR] SSE decoder failed:', err);
                    });

                    return cleanResponse;
                }

                return response;
            }

            return nativeFetch.call(this, input, init);
        };

        // ── Connect-RPC (Incognito / Bard v1alpha) support ─────────────────────
        // Claude's incognito mode uses Connect-RPC protobuf endpoints:
        //   - PerformAction: sends prompt + headers (x-organization-uuid, anthropic-chat-conversation-uuid)
        //   - StreamTimeline: streams base64-framed protobuf/gzip SSE events
        interface PendingRpcAction {
            orgId: string | null;
            convId: string | null;
            model: string;
            prompt: string;
            timestamp: number;
        }
        let pendingRpcAction: PendingRpcAction | null = null;

        function getHeaderValue(
            input: RequestInfo | URL,
            init: RequestInit | undefined,
            headerName: string,
        ): string | null {
            const target = headerName.toLowerCase();
            const readFrom = (headers: HeadersInit | undefined): string | null => {
                if (!headers) return null;
                if (headers instanceof Headers) return headers.get(headerName);
                if (Array.isArray(headers)) {
                    for (const [k, v] of headers) {
                        if (k.toLowerCase() === target) return v;
                    }
                    return null;
                }
                for (const [k, v] of Object.entries(headers)) {
                    if (k.toLowerCase() === target && typeof v === 'string') return v;
                }
                return null;
            };
            return readFrom(init?.headers) ?? (input instanceof Request ? input.headers.get(headerName) : null);
        }

        function decodeBase64Bytes(b64: string): Uint8Array {
            const bin = atob(b64);
            const out = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
            return out;
        }

        async function gunzipBytes(bytes: Uint8Array): Promise<Uint8Array> {
            const ds = new DecompressionStream('gzip');
            const writer = ds.writable.getWriter();
            const copy = new Uint8Array(bytes.byteLength);
            copy.set(bytes);
            void writer.write(copy);
            void writer.close();
            const buf = await new Response(ds.readable).arrayBuffer();
            return new Uint8Array(buf);
        }

        function readVarint(bytes: Uint8Array, offset: number): { value: number; next: number } | null {
            let result = 0;
            let shift = 0;
            let pos = offset;
            while (pos < bytes.length) {
                const b = bytes[pos++];
                result += (b & 0x7f) * Math.pow(2, shift);
                if ((b & 0x80) === 0) return { value: result, next: pos };
                shift += 7;
                if (shift > 53) return null;
            }
            return null;
        }

        function isPrintableUtf8(bytes: Uint8Array): string | null {
            if (bytes.length === 0) return null;
            try {
                const str = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
                for (let i = 0; i < str.length; i++) {
                    const code = str.charCodeAt(i);
                    if (code < 32 && code !== 9 && code !== 10 && code !== 13) return null;
                    if (code === 0xfffd) return null;
                }
                return str;
            } catch {
                return null;
            }
        }

        function walkProtobuf(
            bytes: Uint8Array,
            strings: string[],
            doubles: number[],
            depth = 0,
        ): boolean {
            if (depth > 20 || bytes.length === 0) return false;
            const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
            let pos = 0;
            let parsedFields = 0;

            while (pos < bytes.length) {
                const tag = readVarint(bytes, pos);
                if (!tag || tag.value === 0) return false;
                const wireType = tag.value & 0x07;
                const fieldNum = tag.value >>> 3;
                if (fieldNum === 0) return false;
                pos = tag.next;

                if (wireType === 0) {
                    const v = readVarint(bytes, pos);
                    if (!v) return false;
                    pos = v.next;
                } else if (wireType === 1) {
                    if (pos + 8 > bytes.length) return false;
                    const dbl = view.getFloat64(pos, true);
                    if (Number.isFinite(dbl)) doubles.push(dbl);
                    pos += 8;
                } else if (wireType === 2) {
                    const len = readVarint(bytes, pos);
                    if (!len || len.value < 0 || len.next + len.value > bytes.length) return false;
                    const slice = bytes.subarray(len.next, len.next + len.value);
                    pos = len.next + len.value;

                    const subStrings: string[] = [];
                    const subDoubles: number[] = [];
                    const isSubmsg = slice.length >= 2 && walkProtobuf(slice, subStrings, subDoubles, depth + 1);
                    if (isSubmsg && (subStrings.length > 0 || subDoubles.length > 0)) {
                        strings.push(...subStrings);
                        doubles.push(...subDoubles);
                    } else {
                        const str = isPrintableUtf8(slice);
                        if (str !== null) strings.push(str);
                    }
                } else if (wireType === 5) {
                    if (pos + 4 > bytes.length) return false;
                    pos += 4;
                } else {
                    return false;
                }
                parsedFields++;
            }

            return parsedFields > 0 && pos === bytes.length;
        }

        function extractTopicHint(text: string): string {
            if (!text) return '';
            const MAX = 120;
            const SKIP = /^(hey|hi|hello|thanks|thank you|ok|okay|sure|yes|no|great|awesome|perfect|cool|nice|got it|sounds good|oi|olá|ola|bom dia|boa tarde|boa noite|obrigado|obrigada|valeu)\b/i;
            const lines = text.split('\n');
            let inCode = false;
            for (const raw of lines) {
                const ln = raw.trim();
                if (ln.startsWith('```')) { inCode = !inCode; continue; }
                if (inCode) continue;
                if (ln.length < 10) continue;
                if (SKIP.test(ln)) continue;
                return ln.length > MAX ? ln.slice(0, MAX) + '...' : ln;
            }
            for (const raw of lines) {
                const ln = raw.trim();
                if (ln.length > 0 && !ln.startsWith('```')) return ln.length > MAX ? ln.slice(0, MAX) + '...' : ln;
            }
            return '';
        }

        function isRpcNoiseString(str: string, promptText: string): boolean {
            const s = str.trim();
            if (!s) return true;
            if (promptText && s === promptText.trim()) return true;
            if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return true;
            if (/^(sess_|dgrp_|cblk_|cse_|msg_|org_|usr_)/i.test(s)) return true;
            if (/^type\.googleapis\.com\//i.test(s)) return true;
            if (/^claude-(opus|sonnet|haiku|[0-9])/i.test(s)) return true;
            if (/^v\d+;lane=/i.test(s)) return true;
            if (/^[0-9a-f]{8}-.*:[a-z0-9_]+-[0-9a-f]{16,}$/i.test(s)) return true;
            if (/^[a-z]{2}-[A-Z]{2}$/.test(s)) return true;
            if (/^(America|Europe|Asia|Africa|Australia|Pacific|UTC)\//.test(s)) return true;
            if (/^(out_of_credits|five_hour|seven_day|5h|7d|cadence|web_claude_ai|SandboxFileActivity|WorkspaceUpgradeState|WorkspaceUnsupportedActions)$/.test(s)) return true;
            return false;
        }

        function extractRpcPromptAndModel(bodyBytes: Uint8Array): { model: string; prompt: string } {
            const strings: string[] = [];
            const doubles: number[] = [];
            walkProtobuf(bodyBytes, strings, doubles);
            let model = 'claude-sonnet-4-6';
            let prompt = '';
            for (const s of strings) {
                if (/^claude-(opus|sonnet|haiku|[0-9])[a-z0-9.-]*$/i.test(s)) {
                    model = s;
                } else if (!isRpcNoiseString(s, '') && s.length > prompt.length) {
                    prompt = s;
                }
            }
            return { model, prompt };
        }

        async function decodeConnectRpcStream(
            stream: ReadableStream<Uint8Array>,
            action: PendingRpcAction | null,
        ) {
            const reader = stream.getReader();
            const decoder = new TextDecoder();
            let sseBuffer = '';
            let model = action?.model || 'claude-sonnet-4-6';
            const promptText = action?.prompt || '';
            const orgId = action?.orgId ?? null;
            const convId = action?.convId ?? null;
            let textBuffer = '';
            let completed = false;
            let inputTokensEstimate = 0;

            if (promptText) {
                countTokens(promptText).then((c) => {
                    if (c > 0) inputTokensEstimate = c;
                }).catch(() => {});
            }

            const batchInterval = setInterval(() => {
                if (textBuffer.length === 0) return;
                countTokens(textBuffer).then((outCount) => {
                    if (completed) return;
                    postSecureBatch({
                        type: 'TOKEN_BATCH',
                        inputTokens: inputTokensEstimate,
                        outputTokens: outCount,
                        model,
                        ...(orgId ? { organizationId: orgId } : {}),
                        ...(convId ? { conversationId: convId } : {}),
                    });
                }).catch(() => {});
            }, 200);

            async function finalizeRpcTurn() {
                if (completed) return;
                completed = true;
                clearInterval(batchInterval);
                if (!textBuffer && !promptText) return;

                const [inCount, outCount] = await Promise.all([
                    promptText ? countTokens(promptText) : Promise.resolve(0),
                    textBuffer ? countTokens(textBuffer) : Promise.resolve(0),
                ]);

                const promptLength = promptText.length;
                const hasCodeBlock = promptText.includes('```');
                const isShortFollowUp = promptLength > 0 && promptLength < 50;

                const topicHint = extractTopicHint(promptText);

                postSecureBatch({
                    type: 'STREAM_COMPLETE',
                    inputTokens: inCount,
                    outputTokens: outCount,
                    hasExactInputTokens: false,
                    hasExactOutputTokens: false,
                    model,
                    stopReason: 'end_turn',
                    topicHint,
                    promptLength,
                    hasCodeBlock,
                    isShortFollowUp,
                    isDetailHeavy: hasCodeBlock,
                    ...(orgId ? { organizationId: orgId } : {}),
                    ...(convId ? { conversationId: convId } : {}),
                });
            }

            try {
                while (true) {
                    let readResult: ReadableStreamReadResult<Uint8Array>;
                    try {
                        readResult = await reader.read();
                    } catch {
                        // claude.ai aborts StreamTimeline with e.g. Error("own") when closing/recycling the stream
                        break;
                    }
                    const { done, value } = readResult;
                    if (done) break;
                    sseBuffer += decoder.decode(value, { stream: true });
                    const lines = sseBuffer.split(/\r?\n/);
                    sseBuffer = lines.pop() ?? '';

                    for (const line of lines) {
                        if (!line.startsWith('data:')) continue;
                        const b64 = line.slice(5).trim();
                        if (!b64) continue;

                        let frame: Uint8Array;
                        try {
                            frame = decodeBase64Bytes(b64);
                        } catch {
                            continue;
                        }
                        if (frame.length < 5) continue;
                        const flags = frame[0];
                        let payload = frame.subarray(5);

                        if (flags === 0x02) {
                            await finalizeRpcTurn();
                            continue;
                        }

                        if (flags === 0x01) {
                            try {
                                payload = await gunzipBytes(payload);
                            } catch {
                                continue;
                            }
                        }

                        const strings: string[] = [];
                        const doubles: number[] = [];
                        walkProtobuf(payload, strings, doubles);

                        for (const s of strings) {
                            if (/^claude-(opus|sonnet|haiku|[0-9])[a-z0-9.-]*$/i.test(s)) {
                                model = s;
                            }
                        }

                        // Rate-limit frame: contains "5h" / "7d" and utilization doubles in [0, 1]
                        const has5h = strings.includes('5h');
                        const has7d = strings.includes('7d');
                        if (has5h || has7d) {
                            const fractions = doubles.filter((d) => d >= 0 && d <= 1);
                            if (fractions.length > 0) {
                                const util5h = fractions[0];
                                const util7d = fractions.length > 1 ? fractions[1] : undefined;
                                postSecureBatch({
                                    type: 'MESSAGE_LIMIT_UPDATE',
                                    messageLimitUtilization: util5h,
                                    fiveHourUtilization: util5h * 100,
                                    ...(typeof util7d === 'number' ? { sevenDayUtilization: util7d * 100 } : {}),
                                });
                            }
                        }

                        // Extract assistant text chunks (ignore frame metadata & echoed prompt)
                        if (!has5h && !has7d && !strings.includes('out_of_credits')) {
                            for (const s of strings) {
                                if (!isRpcNoiseString(s, promptText)) {
                                    textBuffer += s;
                                }
                            }
                        }
                    }
                }
            } finally {
                clearInterval(batchInterval);
                await finalizeRpcTurn();
            }
        }

        // Patch window.fetch again? No — hook Connect-RPC inside the existing fetch wrapper below.
        const wrappedFetch = window.fetch;
        window.fetch = async function (
            this: Window,
            input: RequestInfo | URL,
            init?: RequestInit,
        ): Promise<Response> {
            const url =
                typeof input === 'string'
                    ? input
                    : input instanceof URL
                        ? input.href
                        : (input as Request)?.url ?? '';

            if (url.includes('/claudeai-rpc/')) {
                const rpcOrgId = getHeaderValue(input, init, 'x-organization-uuid');
                const rpcConvId = getHeaderValue(input, init, 'anthropic-chat-conversation-uuid');
                if (!_orgDetected && rpcOrgId) {
                    _orgDetected = true;
                    postSecureBatch({
                        type: 'ORGANIZATION_DETECTED',
                        organizationId: rpcOrgId.toLowerCase(),
                    });
                }

                if (url.includes('/PerformAction')) {
                    let model = 'claude-sonnet-4-6';
                    let prompt = '';
                    try {
                        let bytes: Uint8Array | null = null;
                        const body = init?.body;
                        if (body instanceof Uint8Array) {
                            bytes = body;
                        } else if (body instanceof ArrayBuffer) {
                            bytes = new Uint8Array(body);
                        } else if (ArrayBuffer.isView(body)) {
                            bytes = new Uint8Array(body.buffer, body.byteOffset, body.byteLength);
                        } else if (input instanceof Request && input.body) {
                            bytes = new Uint8Array(await input.clone().arrayBuffer());
                        }
                        if (bytes) {
                            const extracted = extractRpcPromptAndModel(bytes);
                            model = extracted.model;
                            prompt = extracted.prompt;
                        }
                    } catch {
                        // non-critical
                    }
                    console.log(`[LCO] [RPC] PerformAction | model: ${model} | promptLen: ${prompt.length}`);
                    pendingRpcAction = {
                        orgId: rpcOrgId ? rpcOrgId.toLowerCase() : null,
                        convId: rpcConvId ? rpcConvId.toLowerCase() : null,
                        model,
                        prompt,
                        timestamp: Date.now(),
                    };
                    if (prompt.length > 0) {
                        postSecureBatch({
                            type: 'DRAFT_ESTIMATE',
                            draftCharCount: prompt.length,
                        });
                    }
                }

                const response = await wrappedFetch.call(this, input, init);

                if (url.includes('/StreamTimeline')) {
                    const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
                    if (response.body && response.status === 200 && contentType.startsWith('text/event-stream')) {
                        const [pageStream, monitorStream] = response.body.tee();
                        const cleanResponse = new Response(pageStream, {
                            status: response.status,
                            statusText: response.statusText,
                            headers: response.headers,
                        });
                        const action = pendingRpcAction;
                        pendingRpcAction = null;
                        decodeConnectRpcStream(monitorStream, action).catch((err) => {
                            console.error('[LCO-ERROR] Connect-RPC decoder failed:', err);
                        });
                        return cleanResponse;
                    }
                }

                return response;
            }

            return wrappedFetch.call(this, input, init);
        };

        console.log('[LCO] Fetch interceptor initialized successfully.');
    })();
});
