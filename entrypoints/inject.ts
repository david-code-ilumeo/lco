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
                attachments?: string;
                attachmentContent?: string;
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

        // Organization ID & Conversation ID extraction (inlined; inject.ts cannot import from lib/).
        // Mirrors extractOrganizationId in lib/conversation-store.ts.
        function extractOrgId(url: string): string | null {
            const m = url.match(/\/organizations\/([0-9a-f-]+)\//i);
            return m ? m[1].toLowerCase() : null;
        }

        function extractConvIdFromUrl(url: string): string | null {
            const m = url.match(/\/chat_conversations\/([0-9a-f-]+)/i);
            return m ? m[1].toLowerCase() : null;
        }

        // Model detection & normalization helpers (inlined; inject.ts cannot import from lib/).
        const MODEL_ID_RE = /^claude-(opus|sonnet|haiku|fable|[0-9])[a-z0-9._-]*$/i;
        let _lastKnownModel: string | null = null;
        const _convModelMap = new Map<string, string>();

        function normalizeModelId(raw: string): string {
            const trimmed = raw.trim();
            if (!trimmed) return '';
            // Normalize dot-separated versions e.g. "claude-opus-5.5" -> "claude-opus-5-5"
            return trimmed.replace(
                /^(claude-(?:opus|sonnet|haiku|fable)-)(\d+)\.(\d+)/i,
                (_, prefix: string, major: string, minor: string) => `${prefix.toLowerCase()}${major}-${minor}`,
            );
        }

        function parseModelFromLabel(label: string): string | null {
            const m = label.match(/\b(opus|sonnet|haiku|fable)\s+(\d+)(?:[.\s-](\d+))?\b/i);
            if (!m) return null;
            const family = m[1].toLowerCase();
            const major = m[2];
            const minor = m[3] ?? '0';
            return `claude-${family}-${major}-${minor}`;
        }

        function detectModelFromDom(): string | null {
            if (typeof document === 'undefined') return null;
            try {
                const selectors = [
                    '[data-testid="model-selector-dropdown"]',
                    '[data-testid*="model-selector"]',
                    'button[aria-label*="model" i]',
                    'button[aria-label*="modelo" i]',
                ];
                for (const sel of selectors) {
                    const el = document.querySelector(sel);
                    const text = el?.textContent?.trim();
                    if (text) {
                        const parsed = parseModelFromLabel(text);
                        if (parsed) return parsed;
                    }
                }
                // Fallback: scan menu trigger buttons near the composer
                const buttons = document.querySelectorAll('button[aria-haspopup="menu"], form button');
                for (const btn of buttons) {
                    const text = btn.textContent?.trim();
                    if (!text || text.length > 60) continue;
                    const parsed = parseModelFromLabel(text);
                    if (parsed) return parsed;
                }
            } catch {
                // ignore DOM inspection errors
            }
            return null;
        }

        function rememberModel(model: string | null | undefined, convId?: string | null): void {
            if (!model || model === 'unknown') return;
            const normalized = normalizeModelId(model);
            if (!normalized) return;
            _lastKnownModel = normalized;
            if (convId) _convModelMap.set(convId.toLowerCase(), normalized);
        }

        function resolveModel(explicitModel?: string | null, convId?: string | null): string {
            if (explicitModel && explicitModel !== 'unknown') {
                const normalized = normalizeModelId(explicitModel);
                rememberModel(normalized, convId);
                return normalized;
            }
            const domModel = detectModelFromDom();
            if (domModel) {
                rememberModel(domModel, convId);
                return domModel;
            }
            if (convId) {
                const mapped = _convModelMap.get(convId.toLowerCase());
                if (mapped) return mapped;
            }
            if (_lastKnownModel) return _lastKnownModel;
            return 'unknown';
        }

        // In-memory DOM prompt fallback: captures composer text on user submit so
        // input tokens are still counted if a request payload format changes or
        // StreamTimeline opens before PerformAction. Never persisted or sent raw.
        let _lastSubmittedPrompt: { text: string; ts: number } | null = null;

        function readComposerText(): string {
            if (typeof document === 'undefined') return '';
            try {
                const el =
                    document.querySelector('div.ProseMirror[contenteditable="true"]') ??
                    document.querySelector('[contenteditable="true"][role="textbox"]') ??
                    document.querySelector('fieldset textarea') ??
                    document.querySelector('form textarea');
                if (!el) return '';
                if (el instanceof HTMLTextAreaElement) return el.value.trim();
                return ((el as HTMLElement).innerText ?? el.textContent ?? '').trim();
            } catch {
                return '';
            }
        }

        function captureComposerSnapshot(): void {
            const text = readComposerText();
            if (text.length > 0) {
                _lastSubmittedPrompt = { text, ts: Date.now() };
            }
        }

        if (typeof document !== 'undefined') {
            document.addEventListener(
                'keydown',
                (ev) => {
                    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
                        captureComposerSnapshot();
                    }
                },
                true,
            );
            document.addEventListener(
                'click',
                (ev) => {
                    const target = ev.target as HTMLElement | null;
                    if (target?.closest?.('button[type="submit"], button[aria-label*="Send" i], button[aria-label*="Enviar" i]')) {
                        captureComposerSnapshot();
                    }
                },
                true,
            );
        }

        function consumeSubmittedPrompt(): string {
            if (_lastSubmittedPrompt && Date.now() - _lastSubmittedPrompt.ts < 10_000 && _lastSubmittedPrompt.text.length > 0) {
                const text = _lastSubmittedPrompt.text;
                _lastSubmittedPrompt = null;
                return text;
            }
            return '';
        }

        function getCompletionFallbackPromptText(): string {
            const submitted = consumeSubmittedPrompt();
            if (submitted) return submitted;
            return readComposerText();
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
            toolResultTokens?: number;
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
            toolResultTokens: number;
            cacheCreationInputTokens: number;
            cacheReadInputTokens: number;
            model: string;
            hasRealInputTokens: boolean;
            hasRealOutputTokens: boolean;
            messageStartCount: number;
            completedStepOutputTokens: number;
            currentStepOutputTokens: number;
        }

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        function handleProviderEvent(
            evt: any,
            config: InjectConfig,
            health: HealthState,
            summary: StreamSummary,
            promptText: string,
            attachmentText: string,
        ) {
            const { events, paths } = config;
            const type = evt.type;

            if (type === events.streamStart) {
                health.sawMessageStart = true;

                // Multi-step tool-use loops emit multiple message_start events inside
                // one /completion stream. Preserve output tokens from completed steps.
                if (summary.messageStartCount > 0 && summary.currentStepOutputTokens > 0) {
                    summary.completedStepOutputTokens += summary.currentStepOutputTokens;
                    summary.currentStepOutputTokens = 0;
                }
                summary.messageStartCount++;

                // Capture authoritative model from message_start (server-confirmed model always wins).
                const sseModel = paths.messageModel ? getPath(evt, paths.messageModel) : undefined;
                if (typeof sseModel === 'string' && sseModel.length > 0) {
                    summary.model = normalizeModelId(sseModel);
                    rememberModel(summary.model);
                }

                // Prefer the exact input_tokens from the SSE stream over any estimate.
                // message_start carries message.usage.input_tokens, plus optional cache fields.
                // Note: input_tokens === 0 is valid when 100% of the prompt hits cache.
                const realInputTokens = paths.contextInputTokens
                    ? getPath(evt, paths.contextInputTokens)
                    : undefined;
                const cacheCreation = paths.cacheCreationInputTokens
                    ? getPath(evt, paths.cacheCreationInputTokens)
                    : undefined;
                const cacheRead = paths.cacheReadInputTokens
                    ? getPath(evt, paths.cacheReadInputTokens)
                    : undefined;

                const hasValidCacheCreation = typeof cacheCreation === 'number' && Number.isFinite(cacheCreation) && cacheCreation >= 0;
                const hasValidCacheRead = typeof cacheRead === 'number' && Number.isFinite(cacheRead) && cacheRead >= 0;
                const hasValidInput = typeof realInputTokens === 'number' && Number.isFinite(realInputTokens) && realInputTokens >= 0;

                if (hasValidCacheCreation) {
                    summary.cacheCreationInputTokens = cacheCreation;
                }
                if (hasValidCacheRead) {
                    summary.cacheReadInputTokens = cacheRead;
                }

                if (hasValidInput && (realInputTokens > 0 || (hasValidCacheCreation && cacheCreation > 0) || (hasValidCacheRead && cacheRead > 0))) {
                    summary.inputTokens = realInputTokens;
                    summary.hasRealInputTokens = true;
                    console.log(
                        `[LCO] ${events.streamStart} : input: ${realInputTokens} tokens` +
                        (summary.cacheCreationInputTokens > 0 ? ` | cache_write: ${summary.cacheCreationInputTokens}` : '') +
                        (summary.cacheReadInputTokens > 0 ? ` | cache_read: ${summary.cacheReadInputTokens}` : '') +
                        ' (exact from SSE)',
                    );
                } else if (!summary.hasRealInputTokens) {
                    const combinedChars = promptText.length + attachmentText.length;
                    summary.inputTokens = combinedChars > 0 ? Math.round(combinedChars / 4) : 0;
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
                    summary.currentStepOutputTokens = realOutputTokens;
                    summary.outputTokens = summary.completedStepOutputTokens + realOutputTokens;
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
            attachmentText: string,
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
                toolResultTokens: 0,
                cacheCreationInputTokens: 0,
                cacheReadInputTokens: 0,
                model: requestModel,
                // Set to true when message_start / message_delta yields exact token values from SSE.
                hasRealInputTokens: false,
                hasRealOutputTokens: false,
                messageStartCount: 0,
                completedStepOutputTokens: 0,
                currentStepOutputTokens: 0,
            };

            // Accumulates all output channels synchronously; BPE counted once on stream end
            // if the stream did not supply an authoritative usage.output_tokens.
            let outputTextBuffer = '';
            let thinkingTextBuffer = '';
            let toolJsonBuffer = '';
            // Accumulates server-injected tool_result / web_search_tool_result payloads
            // that enter the conversation context for subsequent turns.
            let toolResultTextBuffer = '';

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            function accumulateContentBlockStart(evt: any): void {
                if (evt.type !== INJECT_CONFIG.events.contentBlockStart) return;
                const block = evt.content_block;
                if (!block || typeof block !== 'object') return;
                const blockType = typeof block.type === 'string' ? block.type : '';
                if (blockType === 'tool_use' && typeof block.name === 'string') {
                    toolJsonBuffer += block.name;
                    if (block.input && typeof block.input === 'object') {
                        try {
                            const serialized = JSON.stringify(block.input);
                            if (serialized && serialized !== '{}') toolJsonBuffer += serialized;
                        } catch {
                            // ignore non-serializable
                        }
                    }
                } else if (blockType.includes('tool_result') && block.content !== undefined) {
                    if (typeof block.content === 'string') {
                        toolResultTextBuffer += block.content + '\n';
                    } else if (Array.isArray(block.content)) {
                        for (const item of block.content) {
                            if (typeof item === 'string') {
                                toolResultTextBuffer += item + '\n';
                            } else if (item && typeof item === 'object') {
                                const text = item.text ?? item.snippet ?? item.title ?? item.content;
                                if (typeof text === 'string' && text.length > 0) {
                                    toolResultTextBuffer += text + '\n';
                                }
                            }
                        }
                    } else if (typeof block.content === 'object' && block.content !== null) {
                        try {
                            toolResultTextBuffer += JSON.stringify(block.content) + '\n';
                        } catch {
                            // ignore
                        }
                    }
                }
            }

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
                        hasExactInputTokens: summary.hasRealInputTokens,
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
                            handleProviderEvent(evt, INJECT_CONFIG, health, summary, promptText, attachmentText);
                            accumulateContentBlockStart(evt);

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
                            handleProviderEvent(evt, INJECT_CONFIG, health, summary, promptText, attachmentText);
                            accumulateContentBlockStart(evt);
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
                const [textCount, thinkingCount, toolCount, toolResultCount] = await Promise.all([
                    countTokens(outputTextBuffer),
                    countTokens(thinkingTextBuffer),
                    countTokens(toolJsonBuffer),
                    countTokens(toolResultTextBuffer),
                ]);
                if (!summary.hasRealInputTokens) {
                    const effectivePrompt = promptText || getCompletionFallbackPromptText();
                    const combinedInputText = attachmentText
                        ? (effectivePrompt ? `${effectivePrompt}\n${attachmentText}` : attachmentText)
                        : effectivePrompt;
                    if (combinedInputText.length > 0) {
                        const inputCount = await countTokens(combinedInputText);
                        summary.inputTokens = inputCount > 0 ? inputCount : Math.max(1, Math.round(combinedInputText.length / 4));
                    }
                }
                if (summary.model === 'unknown' || !summary.model) {
                    summary.model = resolveModel(null);
                }
                if (thinkingCount > 0) summary.thinkingTokens = thinkingCount;
                if (toolCount > 0) summary.toolTokens = toolCount;
                if (toolResultCount > 0) summary.toolResultTokens = toolResultCount;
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
                    ...(summary.toolResultTokens > 0 ? { toolResultTokens: summary.toolResultTokens } : {}),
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
        ): Promise<{ model: string; prompt: string; attachmentText: string }> {
            const result = { model: 'unknown', prompt: '', attachmentText: '' };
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
                } else if (typeof Blob !== 'undefined' && body instanceof Blob) {
                    const buf = await body.arrayBuffer();
                    const bytes = new Uint8Array(buf);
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
                const attachmentsField = INJECT_CONFIG.body.attachments || 'attachments';
                const attachmentContentField = INJECT_CONFIG.body.attachmentContent || 'extracted_content';
                if (typeof parsed[modelField] === 'string' && parsed[modelField]) {
                    result.model = normalizeModelId(parsed[modelField]);
                }
                if (typeof parsed[promptField] === 'string' && parsed[promptField]) {
                    result.prompt = parsed[promptField];
                } else if (typeof parsed.text === 'string' && parsed.text) {
                    result.prompt = parsed.text;
                } else if (typeof parsed.message === 'string' && parsed.message) {
                    result.prompt = parsed.message;
                } else if (Array.isArray(parsed.content)) {
                    const textParts: string[] = [];
                    for (const part of parsed.content) {
                        if (typeof part === 'string') textParts.push(part);
                        else if (part && typeof part === 'object' && typeof part.text === 'string') textParts.push(part.text);
                    }
                    if (textParts.length > 0) result.prompt = textParts.join('\n');
                }
                if (Array.isArray(parsed[attachmentsField])) {
                    const chunks: string[] = [];
                    for (const att of parsed[attachmentsField]) {
                        if (att && typeof att === 'object') {
                            const content = att[attachmentContentField] ?? att.content;
                            if (typeof content === 'string' && content.length > 0) {
                                chunks.push(content);
                            }
                        }
                    }
                    if (chunks.length > 0) {
                        result.attachmentText = chunks.join('\n');
                    }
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
                const extracted = await extractModelAndPromptFromRequest(input, init);
                const convId = extractConvIdFromUrl(url);
                const model = resolveModel(extracted.model, convId);
                const prompt = extracted.prompt || (!extracted.attachmentText ? getCompletionFallbackPromptText() : '');
                const attachmentText = extracted.attachmentText;
                const organizationId = extractOrgId(url);
                console.log(`[LCO] Intercepted completion request: ${url.slice(-80)} | model: ${model}`);

                // Pre-send fallback: post the draft char count right before the
                // request fires. This guarantees the content script gets a cost
                // estimate even if the compose box DOM observer failed to attach
                // (e.g., claude.ai changed their DOM structure).
                const combinedDraftChars = prompt.length + attachmentText.length;
                if (combinedDraftChars > 0) {
                    postSecureBatch({
                        type: 'DRAFT_ESTIMATE',
                        draftCharCount: combinedDraftChars,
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

                    decodeSSEStream(monitorStream, model, prompt, attachmentText, organizationId).catch((err) => {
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
            // Protobuf varints are up to 10 bytes (64-bit, including negative int32/int64).
            // Consume all continuation bytes so 64-bit varints never abort walkProtobuf.
            for (let i = 0; i < 10 && pos < bytes.length; i++) {
                const b = bytes[pos++];
                if (shift <= 49) {
                    result += (b & 0x7f) * Math.pow(2, shift);
                }
                if ((b & 0x80) === 0) return { value: result, next: pos };
                shift += 7;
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

        async function unwrapConnectPayloads(bytes: Uint8Array): Promise<Uint8Array[]> {
            if (bytes.length === 0) return [];
            let data = bytes;
            if (isGzipMagicBytes(data)) {
                try {
                    data = await gunzipBytes(data);
                } catch {
                    return [];
                }
            }
            // Check for 5-byte Connect-RPC envelope(s): [flags (0x00|0x01), 4-byte BE length, payload...]
            if (data.length >= 5 && (data[0] === 0x00 || data[0] === 0x01)) {
                const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
                const firstLen = view.getUint32(1, false);
                if (firstLen > 0 && 5 + firstLen <= data.length) {
                    const frames: Uint8Array[] = [];
                    let offset = 0;
                    while (offset + 5 <= data.length) {
                        const flags = data[offset];
                        if (flags !== 0x00 && flags !== 0x01 && flags !== 0x02) break;
                        const len = view.getUint32(offset + 1, false);
                        if (offset + 5 + len > data.length) break;
                        let framePayload = data.subarray(offset + 5, offset + 5 + len);
                        offset += 5 + len;
                        if (flags === 0x02) continue;
                        if (flags === 0x01) {
                            try {
                                framePayload = await gunzipBytes(framePayload);
                            } catch {
                                continue;
                            }
                        }
                        if (framePayload.length > 0) frames.push(framePayload);
                    }
                    if (frames.length > 0) return frames;
                }
            }
            return [data];
        }

        function extractFromJsonValue(
            value: unknown,
            out: { model: string | null; prompt: string; fallbackStrings: string[] },
            depth = 0,
        ): void {
            if (depth > 15 || value === null || value === undefined) return;
            if (typeof value === 'string') {
                const s = value.trim();
                if (!s) return;
                if (MODEL_ID_RE.test(s)) {
                    out.model = normalizeModelId(s);
                } else if (!isRpcNoiseString(s, '')) {
                    out.fallbackStrings.push(s);
                }
                return;
            }
            if (Array.isArray(value)) {
                for (const item of value) extractFromJsonValue(item, out, depth + 1);
                return;
            }
            if (typeof value === 'object') {
                for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
                    const kl = k.toLowerCase();
                    if (typeof v === 'string' && v.trim().length > 0) {
                        if ((kl === 'model' || kl === 'modelid' || kl === 'model_id') && MODEL_ID_RE.test(v.trim())) {
                            out.model = normalizeModelId(v.trim());
                            continue;
                        }
                        if (
                            (kl === 'prompt' || kl === 'text' || kl === 'message' || kl === 'query' || kl === 'extracted_content') &&
                            !isRpcNoiseString(v, '') &&
                            v.length > out.prompt.length
                        ) {
                            out.prompt = v;
                            continue;
                        }
                    }
                    extractFromJsonValue(v, out, depth + 1);
                }
            }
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
            if (/^claude-(opus|sonnet|haiku|fable|[0-9])/i.test(s)) return true;
            if (/^v\d+;lane=/i.test(s)) return true;
            if (/^[0-9a-f]{8}-.*:[a-z0-9_]+-[0-9a-f]{16,}$/i.test(s)) return true;
            if (/^[a-z]{2}-[A-Z]{2}$/.test(s)) return true;
            if (/^(America|Europe|Asia|Africa|Australia|Pacific|UTC)\//.test(s)) return true;
            if (/^(out_of_credits|five_hour|seven_day|5h|7d|cadence|web_claude_ai|SandboxFileActivity|WorkspaceUpgradeState|WorkspaceUnsupportedActions|default|auto|low|medium|high|max|enabled|disabled|true|false|assistant|user|thinking|text)$/.test(s)) return true;
            return false;
        }

        async function extractRpcPromptAndModel(
            bodyBytes: Uint8Array,
        ): Promise<{ model: string | null; prompt: string }> {
            const payloads = await unwrapConnectPayloads(bodyBytes);
            let model: string | null = null;
            let prompt = '';

            for (const payload of payloads) {
                // First try JSON (Connect unary JSON or JSON-framed payload)
                const asText = isPrintableUtf8(payload)?.trim();
                if (asText && (asText.startsWith('{') || asText.startsWith('['))) {
                    try {
                        const parsed = JSON.parse(asText);
                        const jsonOut: { model: string | null; prompt: string; fallbackStrings: string[] } = {
                            model: null,
                            prompt: '',
                            fallbackStrings: [],
                        };
                        extractFromJsonValue(parsed, jsonOut);
                        if (jsonOut.model) model = jsonOut.model;
                        if (jsonOut.prompt.length > prompt.length) {
                            prompt = jsonOut.prompt;
                        } else if (!prompt) {
                            for (const fs of jsonOut.fallbackStrings) {
                                if (fs.length > prompt.length) prompt = fs;
                            }
                        }
                        continue;
                    } catch {
                        // not valid JSON; fall through to protobuf walk
                    }
                }

                const strings: string[] = [];
                const doubles: number[] = [];
                walkProtobuf(payload, strings, doubles);
                for (const s of strings) {
                    if (MODEL_ID_RE.test(s)) {
                        model = normalizeModelId(s);
                    } else if (!isRpcNoiseString(s, '') && s.length > prompt.length) {
                        prompt = s;
                    }
                }
            }
            return { model, prompt };
        }

        let activeRpcStream: {
            convId: string | null;
            attachAction: (action: PendingRpcAction) => void;
        } | null = null;

        async function decodeConnectRpcStream(
            stream: ReadableStream<Uint8Array>,
            action: PendingRpcAction | null,
            streamOrgId: string | null,
            streamConvId: string | null,
        ) {
            const reader = stream.getReader();
            const decoder = new TextDecoder();
            let sseBuffer = '';
            let orgId = action?.orgId ?? streamOrgId ?? null;
            let convId = action?.convId ?? streamConvId ?? null;
            let model = resolveModel(action?.model, convId);
            let promptText = action?.prompt || '';
            let textBuffer = '';
            let turnActive = promptText.length > 0;
            let completed = !turnActive;
            let inputTokensEstimate = promptText.length > 0 ? Math.max(1, Math.round(promptText.length / 4)) : 0;

            function refreshInputEstimate(text: string): void {
                if (!text) return;
                inputTokensEstimate = Math.max(1, Math.round(text.length / 4));
                countTokens(text).then((c) => {
                    if (c > 0) inputTokensEstimate = c;
                }).catch(() => {});
            }

            if (promptText) {
                refreshInputEstimate(promptText);
            }

            const streamHandle = {
                convId,
                attachAction(nextAction: PendingRpcAction) {
                    if (nextAction.orgId && !orgId) orgId = nextAction.orgId;
                    if (nextAction.convId && !convId) {
                        convId = nextAction.convId;
                        streamHandle.convId = convId;
                    }
                    if (nextAction.model && nextAction.model !== 'unknown') {
                        model = normalizeModelId(nextAction.model);
                        rememberModel(model, convId);
                    }
                    // Only activate a new turn when a real user prompt was submitted.
                    if (!nextAction.prompt) return;
                    turnActive = true;
                    completed = false;
                    textBuffer = '';
                    promptText = nextAction.prompt;
                    refreshInputEstimate(promptText);
                },
            };
            activeRpcStream = streamHandle;

            const batchInterval = setInterval(() => {
                if (!turnActive || completed || textBuffer.length === 0) return;
                countTokens(textBuffer).then((outCount) => {
                    if (!turnActive || completed) return;
                    const resolvedOut = outCount > 0 ? outCount : Math.max(1, Math.round(textBuffer.length / 4));
                    postSecureBatch({
                        type: 'TOKEN_BATCH',
                        inputTokens: inputTokensEstimate,
                        outputTokens: resolvedOut,
                        model,
                        ...(orgId ? { organizationId: orgId } : {}),
                        ...(convId ? { conversationId: convId } : {}),
                    });
                }).catch(() => {});
            }, 200);

            async function finalizeRpcTurn() {
                if (!turnActive || completed) return;
                completed = true;
                turnActive = false;

                // Never emit a phantom turn if no assistant output was received
                // (e.g. model switch, settings update, or empty stream recycle).
                if (!textBuffer) return;

                if (!model || model === 'unknown') {
                    model = resolveModel(null, convId);
                }

                const [rawInCount, rawOutCount] = await Promise.all([
                    promptText ? countTokens(promptText) : Promise.resolve(0),
                    textBuffer ? countTokens(textBuffer) : Promise.resolve(0),
                ]);
                const inCount = rawInCount > 0
                    ? rawInCount
                    : (promptText.length > 0 ? Math.max(1, Math.round(promptText.length / 4)) : 0);
                const outCount = rawOutCount > 0
                    ? rawOutCount
                    : (textBuffer.length > 0 ? Math.max(1, Math.round(textBuffer.length / 4)) : 0);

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
                            if (MODEL_ID_RE.test(s)) {
                                model = normalizeModelId(s);
                                rememberModel(model, convId);
                            }
                        }

                        // Rate-limit frame: contains "5h" / "7d" and utilization doubles in [0, 1]
                        const has5h = strings.includes('5h');
                        const has7d = strings.includes('7d');
                        if (has5h || has7d) {
                            const fractions = doubles.filter((d) => d >= 0 && d <= 1);
                            if (fractions.length > 0) {
                                let util5h: number | undefined;
                                let util7d: number | undefined;
                                if (has5h && has7d) {
                                    const idx5h = strings.indexOf('5h');
                                    const idx7d = strings.indexOf('7d');
                                    if (idx7d < idx5h && fractions.length > 1) {
                                        util7d = fractions[0];
                                        util5h = fractions[1];
                                    } else {
                                        util5h = fractions[0];
                                        util7d = fractions.length > 1 ? fractions[1] : undefined;
                                    }
                                } else if (has5h) {
                                    util5h = fractions[0];
                                } else if (has7d) {
                                    util7d = fractions[0];
                                }

                                if (typeof util5h === 'number' || typeof util7d === 'number') {
                                    postSecureBatch({
                                        type: 'MESSAGE_LIMIT_UPDATE',
                                        ...(typeof util5h === 'number' ? { messageLimitUtilization: util5h, fiveHourUtilization: util5h * 100 } : {}),
                                        ...(typeof util7d === 'number' ? { sevenDayUtilization: util7d * 100 } : {}),
                                    });
                                }
                            }
                        }

                        // Extract assistant text chunks only while a user turn is active
                        // (ignore model-switch/settings frames, metadata & echoed prompt)
                        if (turnActive && !has5h && !has7d && !strings.includes('out_of_credits')) {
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
                if (activeRpcStream === streamHandle) {
                    activeRpcStream = null;
                }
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
                    let extractedModel: string | null = null;
                    let prompt = '';
                    try {
                        let bytes: Uint8Array | null = null;
                        const body = init?.body;
                        if (typeof body === 'string') {
                            bytes = new TextEncoder().encode(body);
                        } else if (body instanceof Uint8Array) {
                            bytes = body;
                        } else if (body instanceof ArrayBuffer) {
                            bytes = new Uint8Array(body);
                        } else if (ArrayBuffer.isView(body)) {
                            bytes = new Uint8Array(body.buffer, body.byteOffset, body.byteLength);
                        } else if (typeof Blob !== 'undefined' && body instanceof Blob) {
                            bytes = new Uint8Array(await body.arrayBuffer());
                        } else if (input instanceof Request && input.body) {
                            bytes = new Uint8Array(await input.clone().arrayBuffer());
                        }
                        if (bytes) {
                            const extracted = await extractRpcPromptAndModel(bytes);
                            extractedModel = extracted.model;
                            prompt = extracted.prompt;
                        }
                    } catch {
                        // non-critical
                    }
                    const normalizedConvId = rpcConvId ? rpcConvId.toLowerCase() : null;
                    if (extractedModel) {
                        rememberModel(extractedModel, normalizedConvId);
                    }
                    const model = resolveModel(extractedModel, normalizedConvId);
                    if (!prompt) {
                        // Only fall back to a prompt the user actively submitted in the composer
                        // (never re-read past messages from chat history on model switches).
                        prompt = consumeSubmittedPrompt();
                    }
                    if (!prompt) {
                        // Non-message PerformAction (e.g., switching model or toggling settings):
                        // remember the selected model for the next turn, but do NOT trigger a turn.
                        console.log(`[LCO] [RPC] PerformAction (non-message) | model: ${model}`);
                    } else {
                        console.log(`[LCO] [RPC] PerformAction | model: ${model} | promptLen: ${prompt.length}`);
                        const action: PendingRpcAction = {
                            orgId: rpcOrgId ? rpcOrgId.toLowerCase() : null,
                            convId: normalizedConvId,
                            model,
                            prompt,
                            timestamp: Date.now(),
                        };
                        if (activeRpcStream && (!activeRpcStream.convId || !normalizedConvId || activeRpcStream.convId === normalizedConvId)) {
                            activeRpcStream.attachAction(action);
                        } else {
                            pendingRpcAction = action;
                        }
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
                        decodeConnectRpcStream(
                            monitorStream,
                            action,
                            rpcOrgId ? rpcOrgId.toLowerCase() : null,
                            rpcConvId ? rpcConvId.toLowerCase() : null,
                        ).catch((err) => {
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
