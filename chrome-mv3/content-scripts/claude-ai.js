var claudeAi=(function(){var e=(e,t)=>()=>(t||(e((t={exports:{}}).exports,t,t.exports),e=null),t.exports),t=globalThis.browser?.runtime?.id?globalThis.browser:globalThis.chrome;async function n(e,n){let i=t.runtime.getURL(e),a=document.createElement(`script`),o=t.runtime.getManifest().manifest_version===2;o?a.text=await fetch(i).then(e=>e.text()):a.src=i;let s=o?void 0:r(a);return await n?.modifyScript?.(a),(document.head??document.documentElement).append(a),n?.keepInDom||a.remove(),await s,{script:a}}function r(e){return new Promise((t,n)=>{let r=()=>{t(),a()},i=()=>{n(Error(`Failed to load script: ${e.src}`)),a()},a=()=>{e.removeEventListener(`load`,r),e.removeEventListener(`error`,i)};e.addEventListener(`load`,r),e.addEventListener(`error`,i)})}function i(e){if(typeof e!=`object`||!e||e.namespace!==`LCO_V1`||typeof e.token!=`string`||e.token.length===0||![`TOKEN_BATCH`,`STREAM_COMPLETE`,`HEALTH_BROKEN`,`HEALTH_RECOVERED`,`MESSAGE_LIMIT_UPDATE`,`ORGANIZATION_DETECTED`,`DRAFT_ESTIMATE`].includes(e.type))return!1;if(e.type===`DRAFT_ESTIMATE`){if(!Number.isFinite(e.draftCharCount)||!Number.isInteger(e.draftCharCount)||e.draftCharCount<0)return!1}else if(e.type===`ORGANIZATION_DETECTED`){if(typeof e.organizationId!=`string`||e.organizationId.length===0)return!1}else if(e.type===`MESSAGE_LIMIT_UPDATE`){let t=typeof e.messageLimitUtilization==`number`,n=typeof e.sevenDayUtilization==`number`;if(!t&&!n||e.messageLimitUtilization!==void 0&&typeof e.messageLimitUtilization!=`number`||e.fiveHourUtilization!==void 0&&typeof e.fiveHourUtilization!=`number`||e.fiveHourResetsAt!==void 0&&typeof e.fiveHourResetsAt!=`string`||e.sevenDayUtilization!==void 0&&typeof e.sevenDayUtilization!=`number`||e.sevenDayResetsAt!==void 0&&typeof e.sevenDayResetsAt!=`string`)return!1}else if(e.type===`HEALTH_BROKEN`){if(typeof e.message!=`string`)return!1}else if(e.type===`HEALTH_RECOVERED`){if(typeof e.recoveredAt!=`number`)return!1}else if(typeof e.inputTokens!=`number`||typeof e.outputTokens!=`number`||typeof e.model!=`string`||e.organizationId!==void 0&&typeof e.organizationId!=`string`||e.conversationId!==void 0&&typeof e.conversationId!=`string`||e.thinkingTokens!==void 0&&(typeof e.thinkingTokens!=`number`||!Number.isFinite(e.thinkingTokens)||e.thinkingTokens<0)||e.toolTokens!==void 0&&(typeof e.toolTokens!=`number`||!Number.isFinite(e.toolTokens)||e.toolTokens<0)||e.toolResultTokens!==void 0&&(typeof e.toolResultTokens!=`number`||!Number.isFinite(e.toolResultTokens)||e.toolResultTokens<0)||e.cacheCreationInputTokens!==void 0&&(typeof e.cacheCreationInputTokens!=`number`||!Number.isFinite(e.cacheCreationInputTokens)||e.cacheCreationInputTokens<0)||e.cacheReadInputTokens!==void 0&&(typeof e.cacheReadInputTokens!=`number`||!Number.isFinite(e.cacheReadInputTokens)||e.cacheReadInputTokens<0)||e.hasExactInputTokens!==void 0&&typeof e.hasExactInputTokens!=`boolean`||e.type===`STREAM_COMPLETE`&&(e.hasExactOutputTokens!==void 0&&typeof e.hasExactOutputTokens!=`boolean`||e.promptLength!==void 0&&typeof e.promptLength!=`number`||e.hasCodeBlock!==void 0&&typeof e.hasCodeBlock!=`boolean`||e.isShortFollowUp!==void 0&&typeof e.isShortFollowUp!=`boolean`||e.isDetailHeavy!==void 0&&typeof e.isDetailHeavy!=`boolean`))return!1;return!0}var a={"claude-fable-5-2":{inputCostPerToken:8e-6,outputCostPerToken:4e-5,cacheWriteCostPerToken:1e-5,cacheReadCostPerToken:2e-7,contextWindow:1e6},"claude-fable-5-1":{inputCostPerToken:1e-5,outputCostPerToken:5e-5,cacheWriteCostPerToken:125e-7,cacheReadCostPerToken:25e-8,contextWindow:1e6},"claude-opus-5-5":{inputCostPerToken:4e-6,outputCostPerToken:2e-5,cacheWriteCostPerToken:5e-6,cacheReadCostPerToken:2e-7,contextWindow:1e6},"claude-sonnet-5-5":{inputCostPerToken:2e-6,outputCostPerToken:1e-5,cacheWriteCostPerToken:25e-7,cacheReadCostPerToken:1e-7,contextWindow:1e6},"claude-haiku-5-5":{inputCostPerToken:1e-7,outputCostPerToken:5e-7,cacheWriteCostPerToken:125e-9,cacheReadCostPerToken:1e-8,longContextThreshold:1e5,longContextInputCostPerToken:5e-7,longContextOutputCostPerToken:25e-7,contextWindow:1e6},"claude-opus-4-7":{inputCostPerToken:5e-6,outputCostPerToken:25e-6,cacheWriteCostPerToken:625e-8,cacheReadCostPerToken:5e-7,longContextThreshold:2e5,longContextInputCostPerToken:1e-5,longContextOutputCostPerToken:375e-7,contextWindow:1e6},"claude-sonnet-4-6-20250514":{inputCostPerToken:3e-6,outputCostPerToken:15e-6,cacheWriteCostPerToken:375e-8,cacheReadCostPerToken:3e-7,longContextThreshold:2e5,longContextInputCostPerToken:6e-6,longContextOutputCostPerToken:225e-7,contextWindow:1e6},"claude-sonnet-4-6":{inputCostPerToken:3e-6,outputCostPerToken:15e-6,cacheWriteCostPerToken:375e-8,cacheReadCostPerToken:3e-7,longContextThreshold:2e5,longContextInputCostPerToken:6e-6,longContextOutputCostPerToken:225e-7,contextWindow:1e6},"claude-opus-4-6-20250514":{inputCostPerToken:5e-6,outputCostPerToken:25e-6,cacheWriteCostPerToken:625e-8,cacheReadCostPerToken:5e-7,longContextThreshold:2e5,longContextInputCostPerToken:1e-5,longContextOutputCostPerToken:375e-7,contextWindow:1e6},"claude-opus-4-6":{inputCostPerToken:5e-6,outputCostPerToken:25e-6,cacheWriteCostPerToken:625e-8,cacheReadCostPerToken:5e-7,longContextThreshold:2e5,longContextInputCostPerToken:1e-5,longContextOutputCostPerToken:375e-7,contextWindow:1e6},"claude-haiku-4-5-20251001":{inputCostPerToken:1e-6,outputCostPerToken:5e-6,cacheWriteCostPerToken:125e-8,cacheReadCostPerToken:1e-7,contextWindow:2e5},"claude-haiku-4-5":{inputCostPerToken:1e-6,outputCostPerToken:5e-6,cacheWriteCostPerToken:125e-8,cacheReadCostPerToken:1e-7,contextWindow:2e5},"claude-sonnet-4-5-20250929":{inputCostPerToken:3e-6,outputCostPerToken:15e-6,cacheWriteCostPerToken:375e-8,cacheReadCostPerToken:3e-7,contextWindow:2e5},"claude-sonnet-4-5":{inputCostPerToken:3e-6,outputCostPerToken:15e-6,cacheWriteCostPerToken:375e-8,cacheReadCostPerToken:3e-7,contextWindow:2e5},"claude-opus-4-5-20251101":{inputCostPerToken:5e-6,outputCostPerToken:25e-6,cacheWriteCostPerToken:625e-8,cacheReadCostPerToken:5e-7,contextWindow:2e5},"claude-opus-4-5":{inputCostPerToken:5e-6,outputCostPerToken:25e-6,cacheWriteCostPerToken:625e-8,cacheReadCostPerToken:5e-7,contextWindow:2e5},"claude-opus-4-1-20250805":{inputCostPerToken:15e-6,outputCostPerToken:75e-6,cacheWriteCostPerToken:1875e-8,cacheReadCostPerToken:15e-7,contextWindow:2e5},"claude-opus-4-1":{inputCostPerToken:15e-6,outputCostPerToken:75e-6,cacheWriteCostPerToken:1875e-8,cacheReadCostPerToken:15e-7,contextWindow:2e5},"claude-sonnet-4-20250514":{inputCostPerToken:3e-6,outputCostPerToken:15e-6,cacheWriteCostPerToken:375e-8,cacheReadCostPerToken:3e-7,contextWindow:2e5},"claude-sonnet-4-0":{inputCostPerToken:3e-6,outputCostPerToken:15e-6,cacheWriteCostPerToken:375e-8,cacheReadCostPerToken:3e-7,contextWindow:2e5},"claude-opus-4-20250514":{inputCostPerToken:15e-6,outputCostPerToken:75e-6,cacheWriteCostPerToken:1875e-8,cacheReadCostPerToken:15e-7,contextWindow:2e5},"claude-opus-4-0":{inputCostPerToken:15e-6,outputCostPerToken:75e-6,cacheWriteCostPerToken:1875e-8,cacheReadCostPerToken:15e-7,contextWindow:2e5},"claude-3-haiku-20240307":{inputCostPerToken:25e-8,outputCostPerToken:125e-8,cacheWriteCostPerToken:3.125e-7,cacheReadCostPerToken:25e-9,contextWindow:2e5}},o={},s=2e5,c=`lco_custom_pricing`;function l(e){let t={};for(let[n,r]of Object.entries(e)){let e=n.trim().toLowerCase();e&&(typeof r?.inputCostPerToken!=`number`||typeof r?.outputCostPerToken!=`number`||typeof r?.contextWindow!=`number`||r.inputCostPerToken<0||r.outputCostPerToken<0||r.contextWindow<=0||(t[e]={...r}))}o=t}function u(e){if(!e)return null;let t=e.toLowerCase();if(o[t])return o[t];if(a[e])return a[e];if(a[t])return a[t];let n=``,r=null;for(let[e,i]of Object.entries(o))t.startsWith(`${e}-`)&&e.length>n.length&&(n=e,r=i);if(r)return r;for(let[e,i]of Object.entries(a)){let a=e.toLowerCase();t.startsWith(`${a}-`)&&a.length>n.length&&(n=a,r=i)}return r}function d(e,t,n,r){if(e<0||t<0)return null;let i=r?.cacheCreationInputTokens??0,a=r?.cacheReadInputTokens??0;if(i<0||a<0)return null;let o=u(n);if(!o)return null;let s=e+i+a,c=r!==void 0&&r.applyLongContextTier!==!1&&typeof o.longContextThreshold==`number`&&s>o.longContextThreshold,l=c&&typeof o.longContextInputCostPerToken==`number`?o.longContextInputCostPerToken:o.inputCostPerToken,d=c&&typeof o.longContextOutputCostPerToken==`number`?o.longContextOutputCostPerToken:o.outputCostPerToken,f=c&&o.inputCostPerToken>0?l/o.inputCostPerToken:1,p=(o.cacheWriteCostPerToken??o.inputCostPerToken*1.25)*f,m=(o.cacheReadCostPerToken??o.inputCostPerToken*.1)*f;return e*l+t*d+i*p+a*m}function f(e){return u(e)?.contextWindow??s}function p(e){return u(e)!==null}var m={lastRequest:null,session:{requestCount:0,totalInputTokens:0,totalOutputTokens:0,totalCost:null},messageLimitUtilization:null,contextPct:null,healthBroken:null,streaming:!1,health:null,lastDeltaUtilization:null,draftEstimate:null,usageBudget:null,weeklyEta:null},h={applyLongContextTier:!0};function g(e,t,n,r,i){return!r&&!i?d(e,t,n,h):d(e,t,n,{cacheCreationInputTokens:r??0,cacheReadInputTokens:i??0,applyLongContextTier:!0})}function _(e,t,n,r,i){let a={inputTokens:e,outputTokens:t,model:n,cost:g(e,t,n,r,i)};return r&&(a.cacheCreationInputTokens=r),i&&(a.cacheReadInputTokens=i),a}function v(e,t){return{...e,lastRequest:_(t.inputTokens,t.outputTokens,t.model,t.cacheCreationInputTokens,t.cacheReadInputTokens),healthBroken:null,streaming:!0}}function y(e,t){return{...e,lastRequest:_(t.inputTokens,t.outputTokens,t.model,t.cacheCreationInputTokens,t.cacheReadInputTokens),streaming:!1}}function b(e,t){return{...e,lastRequest:{inputTokens:t.inputTokens,outputTokens:t.outputTokens,...t.cacheCreationInputTokens?{cacheCreationInputTokens:t.cacheCreationInputTokens}:{},...t.cacheReadInputTokens?{cacheReadInputTokens:t.cacheReadInputTokens}:{},model:t.model,cost:d(t.inputTokens,t.outputTokens,t.model,{cacheCreationInputTokens:t.cacheCreationInputTokens??0,cacheReadInputTokens:t.cacheReadInputTokens??0,applyLongContextTier:!0})},messageLimitUtilization:t.messageLimitUtilization??e.messageLimitUtilization}}function x(e,t){return{...e,healthBroken:t}}function S(e){return{...e,healthBroken:null}}function C(e,t){return{...e,messageLimitUtilization:t}}function w(e,t,n){let r=f(t.model)||2e5,i=t.turns.length>0?t.turns[t.turns.length-1]:null,a=i?i.inputTokens+(i.cacheCreationInputTokens??0)+(i.cacheReadInputTokens??0)+i.outputTokens:t.totalInputTokens+t.totalOutputTokens,o=t.lastContextPct>0?t.lastContextPct:r>0?a/r*100:0;return{...e,contextPct:o,session:{requestCount:t.turnCount,totalInputTokens:t.totalInputTokens,totalOutputTokens:t.totalOutputTokens,totalCost:t.estimatedCost},health:n}}function T(e,t){return{...e,draftEstimate:t}}function E(e){return{...e,draftEstimate:null}}function ee(e,t){return{...e,usageBudget:t}}function te(e,t){return{...e,weeklyEta:t}}function D(e){return e>=1e6?`${(e/1e6).toFixed(1)}M`:e>=1e3?`${(e/1e3).toFixed(1)}k`:String(e)}var O=new Map;function k(e){if(O.has(e))return O.get(e)??null;try{let t=new Intl.NumberFormat(void 0,{style:`currency`,currency:e,currencyDisplay:`symbol`});return O.set(e,t),t}catch{return O.set(e,null),null}}function A(e,t){let n=e/100,r=k(t);return r?r.format(n):`${t} ${n.toFixed(2)}`}function j(e){let t=e.match(/claude-(\w+)-(\d+)-(\d+)/i);return t?`${t[1].charAt(0).toUpperCase()+t[1].slice(1)} ${t[2]}.${t[3]}`:e}var M=50,N=75,P=90;function F(e){return e>=P?`critical`:e>=N?`tight`:e>=M?`moderate`:`comfortable`}function I(e,t){let n=new Date(e).getTime()-t;return Math.max(0,Math.floor(n/6e4))}function L(e){if(e<=0)return`agora`;if(e<60)return`${e} min`;let t=Math.floor(e/60),n=e%60;return n===0?`${t}h`:`${t}h ${n}m`}function R(e){let t=new Date(e);return new Intl.DateTimeFormat(`pt-BR`,{weekday:`short`,hour:`numeric`,minute:`2-digit`}).format(t)}function ne(e,t,n){let r=`${Math.round(e)}% usado`;return n===`critical`?`${r}; sessão quase esgotada`:`${r}; reinicia em ${L(t)}`}function z(e){let t=new Date(e),n=new Date(t.getFullYear(),t.getMonth()+1,1);return`Reinicia em ${new Intl.DateTimeFormat(`pt-BR`,{month:`short`,day:`numeric`}).format(n)}`}function B(e,t){if(e.kind===`session`){let n=e.fiveHour.utilization,r=e.sevenDay.utilization,i=F(Math.max(n,r)),a=I(e.fiveHour.resetsAt,t);return{kind:`session`,sessionPct:n,weeklyPct:r,sessionMinutesUntilReset:a,weeklyResetLabel:R(e.sevenDay.resetsAt),zone:i,statusLabel:ne(n,a,i)}}if(e.kind===`credit`){let n=F(e.utilizationPct),r=A(e.usedCents,e.currency),i=A(e.monthlyLimitCents,e.currency);return{kind:`credit`,monthlyLimitCents:e.monthlyLimitCents,usedCents:e.usedCents,utilizationPct:e.utilizationPct,currency:e.currency,resetLabel:z(t),zone:n,statusLabel:`${r} de ${i} gastos`}}return{kind:`unsupported`}}function re(e){return e.kind===`session`?e.sessionPct:e.utilizationPct}function V(e){return typeof e==`object`&&!!e&&!Array.isArray(e)}function H(e){let t=e.five_hour,n=e.seven_day;return V(t)&&typeof t.utilization==`number`&&typeof t.resets_at==`string`&&V(n)&&typeof n.utilization==`number`&&typeof n.resets_at==`string`}function U(e){let t=e.extra_usage;return V(t)&&t.is_enabled===!0&&typeof t.monthly_limit==`number`&&typeof t.used_credits==`number`&&typeof t.utilization==`number`&&typeof t.currency==`string`}function W(e){if(!V(e))return null;let t=e,n=Date.now();if(H(t)){let e=t.five_hour,r=t.seven_day;return{kind:`session`,fiveHour:{utilization:e.utilization,resetsAt:e.resets_at},sevenDay:{utilization:r.utilization,resetsAt:r.resets_at},capturedAt:n}}if(U(t)){let e=t.extra_usage;return{kind:`credit`,monthlyLimitCents:e.monthly_limit,usedCents:e.used_credits,utilizationPct:e.utilization,currency:e.currency,capturedAt:n}}return{kind:`unsupported`,capturedAt:n}}var G={"claude-opus":{tier:`opus`,label:`Opus`},"claude-sonnet":{tier:`sonnet`,label:`Sonnet`},"claude-haiku":{tier:`haiku`,label:`Haiku`}};function K(e){for(let t of Object.keys(G))if(e.startsWith(t))return G[t];return null}function ie(e,t,n,r){let i=[],a=K(t),o=r?.currentDelta!==null&&r?.currentDelta!==void 0&&r?.haikuMedianDelta!==null&&r?.haikuMedianDelta!==void 0;if(a!==null&&(a.tier===`opus`||a.tier===`sonnet`&&o)&&e.promptLength<200&&!e.hasCodeBlock&&(o?i.push({type:`model_suggestion`,severity:`info`,message:`Essa resposta custou ${r.currentDelta.toFixed(1)}% no ${a.label}. No Haiku: ~${r.haikuMedianDelta.toFixed(1)}%.`,dismissible:!0}):a.tier===`opus`&&i.push({type:`model_suggestion`,severity:`info`,message:`Pergunta simples detectada no ${a.label}. O Haiku resolveria isso por um custo ~5x menor.`,dismissible:!0})),e.hasCodeBlock&&e.promptLength>=500){let t=Math.round(e.promptLength/4);i.push({type:`large_paste`,severity:`info`,message:`Bloco de código grande detectado (~${t} tokens). Compartilhe apenas o trecho relevante para economizar contexto.`,dismissible:!0})}return n>=3&&i.push({type:`follow_up_chain`,severity:`info`,message:`${n} mensagens curtas seguidas. Combiná-las em uma só reduz o consumo de contexto.`,dismissible:!0}),i}function ae(e){let{draftCharCount:t,model:n,pctPerInputToken:r,currentSessionPct:i}=e,a=e.attachmentTokensLow??0,o=e.attachmentTokensHigh??0,s=e.attachmentBreakdown??[],c=e.attachmentWarnings??[],l=e.hasUnknownImage??!1,u=e.hasPdf??!1,d=s.length>0;if(t<20&&!d)return null;let p=Math.round(t/4),m=p+a,h=p+o,g=null,_=null;if(r!==null){let e=function(e,t){if(e[t]!==void 0)return e[t];let n=t.toLowerCase();for(let[t,r]of Object.entries(e))if(t.toLowerCase()===n)return r;let r=0,i;for(let[t,a]of Object.entries(e)){let e=t.toLowerCase();(n.startsWith(`${e}-`)||e.startsWith(`${n}-`))&&e.length>r&&(r=e.length,i=a)}return i}(r,n);e!==void 0&&e>0&&(g=m*e,_=h*e)}let v=g===null?null:i+g,y=[],b=Math.max(m,h);if(_!==null&&_>5&&r!==null){for(let[e,t]of Object.entries(r)){if(t<=0)continue;let n=K(e);n&&y.push({model:e,label:n.label,estimatedPct:b*t})}y.sort((e,t)=>e.estimatedPct-t.estimatedPct)}let x=null;v!==null&&v>=90&&(x=`Enviar isso levará sua sessão a ~${Math.round(v)}%. Considere iniciar um novo chat ou trocar de modelo.`);let S=e.currentContextPct??0,C=f(n),w=null,T=null,E=null;if(C>0&&(w=S+m/C*100,(T=S+h/C*100)>=90)){let e=Math.round(C/1e3),t=Math.round(T);E=T>=100?`Este turno provavelmente excede a janela de contexto de ${e}k (~${t}%). Divida o documento ou use um modelo com contexto maior.`:`Este turno preencheria ~${t}% da janela de contexto de ${e}k. Considere dividir o documento.`}return{estimatedTokens:m,estimatedTokensHigh:h,textTokens:p,estimatedSessionPct:g,estimatedSessionPctHigh:_,projectedTotalPct:v,modelComparisons:y,warning:x,attachmentBreakdown:s,attachmentWarnings:c,hasUnknownImage:l,hasPdf:u,projectedContextPctLow:w,projectedContextPctHigh:T,contextWindowSize:C,contextOverrunWarning:E}}var q={maxLongPx:2576,maxTokens:4784},oe={maxLongPx:1568,maxTokens:1568},J=750;function se(e){return e.startsWith(`claude-opus-4-7`)||e.startsWith(`claude-opus-5`)||e.startsWith(`claude-fable-5`)?q:oe}var Y=1500,X=3e3,ce=100,le=600,ue=33554432,de=31457280;function et(e){return f(e)>=5e5?le:ce}function tt(e,t,n){if(e<=0||t<=0)return 0;if(!p(n))return null;let r=se(n),i=Math.max(e,t),a=e,o=t;if(i>r.maxLongPx){let n=r.maxLongPx/i;a=Math.round(e*n),o=Math.round(t*n)}let s=Math.round(a*o/J);return Math.min(s,r.maxTokens)}function nt(e){return e<=0?{low:0,high:0}:{low:e*Y,high:e*X}}function rt(e,t){let n=0,r=0,i=[],a=[],o=!1,s=!1,c=0;for(let a of e)if(a.kind===`image`){let e=tt(a.width,a.height,t),s=`${a.width}x${a.height}`;e===null?(o=!0,i.push({kind:`image`,tokens:0,label:`imagem ${s}`,unknown:!0})):(n+=e,r+=e,i.push({kind:`image`,tokens:e,label:`imagem ${s}`}))}else{if(s=!0,a.pageCount===null){i.push({kind:`pdf`,tokens:0,label:`PDF (contagem de páginas indisponível)`,unknown:!0});continue}c+=a.pageCount;let e=nt(a.pageCount);n+=e.low,r+=e.high;let t=a.pageCount===1?`1 página`:`${a.pageCount} páginas`;i.push({kind:`pdf`,tokens:e.low,tokensHigh:e.high,label:`PDF ${t}`})}if(c>0){let e=et(t);c>e&&a.push(`${c} páginas de PDF excedem o limite de ${e} páginas neste modelo. Divida em partes.`)}let l=0;for(let t of e)l+=t.fileSize;if(l>de){let e=(l/1048576).toFixed(1),t=l>ue?`excede`:`está próximo do`;a.push(`Os anexos somam ${e} MB; isso ${t} limite de 32 MB da Anthropic. Envie menos arquivos ou arquivos menores.`)}return{totalTokensLow:n,totalTokensHigh:r,breakdown:i,warnings:a,hasUnknownImage:o,hasPdf:s}}var it=/\/Type\s*\/Pages\b[\s\S]{0,8192}?\/Count\s+(\d+)/g,Z=/\/Count\s+(\d+)[\s\S]{0,8192}?\/Type\s*\/Pages\b/g,at=/\/Type\s*\/Page(?!s)\b/g,ot=1e5,st=1048576,ct=65536,lt=new TextDecoder(`latin1`,{fatal:!1});function ut(e){if(e.length===0)return null;let t=Math.min(e.length,st),n=Math.max(t,e.length-ct),r=lt.decode(e.subarray(0,t))+(n<e.length?lt.decode(e.subarray(n)):``),i=0;for(let e of[it,Z]){e.lastIndex=0;let t;for(;(t=e.exec(r))!==null;){let e=Number.parseInt(t[1],10);Number.isFinite(e)&&e>i&&e<=ot&&(i=e)}}if(i>0)return i;let a=r.match(at);return a&&a.length>0&&a.length<=ot?a.length:null}var dt=`
:host {
  /* Workshop palette (mirrors dashboard.css). Terra cotta is the only
     accent; brass replaces Material amber for warn surfaces so the overlay
     reads as one product with the side panel. */
  --lco-accent:       #f97316;             /* ILUMEO orange */
  --lco-bar-fill:     #f97316;
  --lco-bar-glow:     rgba(249, 115, 22, 0.28);
  --lco-bar-bg:       rgba(249, 115, 22, 0.12);
  --lco-warn-fill:    #b08858;             /* brass */
  --lco-warn-glow:    rgba(176, 136, 88, 0.22);
  --lco-warn-bg:      rgba(176, 136, 88, 0.10);

  /* Dark mode (default on claude.ai) */
  --lco-bg:           rgba(30, 30, 28, 0.92);   /* was .82; prevents muted text failing on light page content bleedthrough */
  --lco-bg-hover:     rgba(38, 38, 36, 0.95);
  --lco-text:         #d4d4d8;
  --lco-muted:        #8a8a93;                  /* was #71717a; bumped for WCAG AA headroom (~5.8:1 on dark surface) */
  --lco-border:       rgba(255, 255, 255, 0.12); /* was .06; invisible on claude.ai dark panels */
  --lco-border-hover: rgba(255, 255, 255, 0.18);

  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

@media (prefers-color-scheme: light) {
  :host {
    --lco-bg:           rgba(244, 243, 238, 0.92); /* matched to dark mode .92 floor */
    --lco-bg-hover:     rgba(238, 236, 230, 0.95);
    --lco-text:         #27272a;
    --lco-muted:        #6b7280;                  /* was #a1a1aa (~3.2:1 fail on warm cream); gray-500 gives ~4.8:1 AA */
    --lco-accent:       #b35a34;
    --lco-bar-fill:     #b35a34;
    --lco-bar-glow:     rgba(179, 90, 52, 0.20);
    --lco-bar-bg:       rgba(179, 90, 52, 0.10);
    /* Brass holds well in light mode without needing a darker variant; the
       fill already reads warm against the bone surface. */
    --lco-warn-fill:    #9b7448;
    --lco-warn-glow:    rgba(155, 116, 72, 0.20);
    --lco-warn-bg:      rgba(155, 116, 72, 0.08);
    --lco-border:       rgba(0, 0, 0, 0.08);      /* was .06; widget edge was missing in light mode */
    --lco-border-hover: rgba(0, 0, 0, 0.14);
  }
}

/* ── Animations ── */

@keyframes lco-enter {
  from { opacity: 0; transform: translateY(10px) scale(0.96); }
  to   { opacity: 1; transform: translateY(0)    scale(1);    }
}

@keyframes lco-bar-pulse {
  0%, 100% { opacity: 1; }
  50%       { opacity: 0.5; }
}

@keyframes lco-dot-pulse {
  /* Critical-state pulse uses the on-dark rust tint (#c46948). */
  0%, 100% { box-shadow: 0 0 4px rgba(196, 105, 72, 0.4); }
  50%      { box-shadow: 0 0 10px rgba(196, 105, 72, 0.7); }
}

@keyframes lco-nudge-in {
  from { opacity: 0; transform: translateY(-4px); }
  to   { opacity: 1; transform: translateY(0);    }
}

@keyframes lco-nudge-out {
  from { opacity: 1; transform: translateY(0);    }
  to   { opacity: 0; transform: translateY(-4px); }
}

/* ── Widget container ── */

.lco-widget {
  position: fixed;
  /* 88px sat at the level of claude.ai's composer textarea; 16px puts the
     widget in the empty viewport corner below the composer footer text.
     The "two surfaces showing the same data" overlap is handled separately
     by setSuppressed() in ui/overlay.ts (driven by side panel state). */
  bottom: 16px;
  right: 16px;
  z-index: 2147483647;
  min-width: 210px;
  max-width: 300px;
  padding: 8px 12px;
  background: var(--lco-bg);
  backdrop-filter: blur(16px) saturate(1.4);
  -webkit-backdrop-filter: blur(16px) saturate(1.4);
  color: var(--lco-text);
  border-radius: 12px;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
  font-size: 11px;
  line-height: 1.5;
  box-shadow:
    0 0 0 1px var(--lco-border),
    0 4px 12px rgba(0, 0, 0, 0.08),
    0 20px 60px rgba(0, 0, 0, 0.18);
  animation: lco-enter 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  transition: box-shadow 0.2s ease, background 0.2s ease;
  cursor: default;
  user-select: none;
}

.lco-widget:hover {
  background: var(--lco-bg-hover);
  box-shadow:
    0 0 0 1px var(--lco-border-hover),
    0 8px 20px rgba(0, 0, 0, 0.12),
    0 24px 64px rgba(0, 0, 0, 0.22);
}

.lco-widget.lco-collapsed {
  min-width: 0;
  padding: 6px 10px;
}

/* ── Header ── */

.lco-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
}

.lco-title {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--lco-accent);
  opacity: 0.75;
}

.lco-cost-mini {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--lco-accent);
}

/* ── Body (collapsible) ── */

.lco-body {
  margin-top: 5px;
  overflow: hidden;
  max-height: 600px;
  opacity: 1;
  transition: max-height 0.25s ease, opacity 0.2s ease;
}

.lco-body--collapsed {
  max-height: 0;
  opacity: 0;
  margin-top: 0;
  pointer-events: none;
}

/* ── Data rows ── */

.lco-row {
  display: flex;
  align-items: baseline;
  gap: 5px;
  white-space: nowrap;
  overflow: hidden;
}

.lco-label {
  font-size: 10px;
  line-height: 1.4;
  color: var(--lco-muted);
  flex-shrink: 0;
}

.lco-value {
  color: var(--lco-text);
  overflow: hidden;
  text-overflow: ellipsis;
  font-variant-numeric: tabular-nums;
}

.lco-accent { color: var(--lco-accent); }

.lco-divider {
  height: 1px;
  background: var(--lco-border);
  margin: 5px 0;
}

/* ── Draft estimate (pre-submit) ── */

.lco-draft-row {
  display: flex;
  align-items: baseline;
  gap: 5px;
  white-space: nowrap;
  overflow: hidden;
  opacity: 0.7;
}

.lco-draft-row .lco-label {
  font-style: italic;
}

.lco-draft-compare {
  font-size: 9px;
  line-height: 1.3;
  color: var(--lco-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lco-draft-context {
  font-size: 10px;
  line-height: 1.4;
  color: var(--lco-text);
  font-variant-numeric: tabular-nums;
  margin-top: 1px;
  opacity: 0.85;
}

.lco-draft-breakdown {
  font-size: 9px;
  line-height: 1.4;
  color: var(--lco-muted);
  white-space: normal;
  word-break: break-word;
  margin-top: 1px;
}

.lco-draft-disclosure {
  font-size: 9px;
  line-height: 1.3;
  color: var(--lco-muted);
  font-style: italic;
  opacity: 0.85;
  margin-top: 1px;
}

.lco-draft-warning {
  font-size: 9px;
  line-height: 1.3;
  color: var(--lco-warn-fill);
}

.lco-draft-hard-warning {
  font-size: 10px;
  line-height: 1.35;
  color: var(--lco-accent);
  font-weight: 600;
  margin-top: 2px;
}

/* ── Health indicator ── */

.lco-health-row {
  display: flex;
  align-items: center;
  gap: 5px;
  margin: 4px 0 2px;
}

.lco-health-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  /* No transition: health state changes are rare (once per conversation).
     Instant swap avoids a paint-layer transition on the main thread. */
}

/* Workshop earth tones: patina (operational), brass (degrading), rust (critical).
   Mint green and Material amber/red were generic; the new palette reads as one
   product across the overlay and side panel. */
.lco-health-dot--healthy   { background: #6e957a; box-shadow: 0 0 4px rgba(110, 149, 122, 0.45); }
.lco-health-dot--degrading { background: #b08858; box-shadow: 0 0 4px rgba(176, 136, 88, 0.45); }
.lco-health-dot--critical  { background: #c46948; animation: lco-dot-pulse 2s ease-in-out infinite; }

.lco-health-label {
  font-size: 10px;
  font-weight: 600;
  line-height: 1.4;
  /* No transition: color is a paint property; health state changes snap instantly. */
}

.lco-health-label--healthy   { color: #6e957a; }
.lco-health-label--degrading { color: #b08858; }
.lco-health-label--critical  { color: #c46948; }

.lco-coaching {
  font-size: 10px;
  line-height: 1.4;
  color: var(--lco-muted);
  margin: 2px 0 3px;
}

/* ── Start fresh button ── */

.lco-start-fresh {
  display: block;
  width: 100%;
  margin: 5px 0 3px;
  padding: 5px 0;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.04);
  color: var(--lco-accent);
  font-family: inherit;
  font-size: 10px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease, transform 0.1s ease;
}

.lco-start-fresh:hover {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.14);
}

.lco-start-fresh:active {
  background: rgba(255, 255, 255, 0.12);
  transform: scale(0.97);
}

.lco-start-fresh:focus-visible {
  outline: 2px solid var(--lco-accent);
  outline-offset: 2px;
}

/* Critical state: filled button, more urgent than the outline used at degrading */
.lco-start-fresh--critical {
  background: #c15f3c;
  color: rgba(255, 255, 255, 0.92);
  border-color: transparent;
  box-shadow: 0 2px 10px rgba(193, 95, 60, 0.35);
}

.lco-start-fresh--critical:hover {
  background: #a8522f;
  box-shadow: 0 4px 14px rgba(193, 95, 60, 0.45);
}

.lco-start-fresh--critical:active {
  background: #944829;
  transform: scale(0.97);
  box-shadow: 0 1px 6px rgba(193, 95, 60, 0.3);
}

.lco-start-fresh--critical:focus-visible {
  outline: 2px solid #c15f3c;
  outline-offset: 2px;
}

/* ── Progress bars ── */

.lco-bar-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 2px 0;
}

.lco-bar-track {
  flex: 1;
  height: 3px;
  background: var(--lco-bar-bg);
  border-radius: 99px;
  overflow: hidden;
}

.lco-bar-track--warn {
  background: var(--lco-warn-bg);
}

.lco-bar-fill {
  width: 100%;
  height: 100%;
  background: var(--lco-bar-fill);
  border-radius: 99px;
  box-shadow: 0 0 6px var(--lco-bar-glow);
  transform-origin: left center;
  transform: scaleX(0);
  will-change: transform;
  /* scaleX is compositor-only: no layout, no paint, native 120fps. */
  transition: transform 0.35s cubic-bezier(0.4, 0, 0.2, 1);
}

.lco-bar-fill--warn {
  background: var(--lco-warn-fill);
  box-shadow: 0 0 6px var(--lco-warn-glow);
}

/* Bar fills mirror the dot palette. Tight uses ember (#cc6b3d) which sits
   between brass and rust on the warm scale. */
.lco-bar-fill--healthy,
.lco-bar-fill--comfortable { background: #6e957a; box-shadow: 0 0 6px rgba(110, 149, 122, 0.3); }
.lco-bar-fill--degrading,
.lco-bar-fill--moderate    { background: #b08858; box-shadow: 0 0 6px rgba(176, 136, 88, 0.3); }
.lco-bar-fill--tight       { background: #cc6b3d; box-shadow: 0 0 6px rgba(204, 107, 61, 0.3); }
.lco-bar-fill--critical    { background: #c46948; box-shadow: 0 0 6px rgba(196, 105, 72, 0.3); }

.lco-bar-fill.lco-streaming {
  animation: lco-bar-pulse 1.2s ease-in-out infinite;
}

.lco-bar-label {
  font-size: 9px;
  line-height: 1.4;
  color: var(--lco-muted);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
  min-width: 46px;
  text-align: right;
}

/* ── Nudge ── */

.lco-nudge {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-top: 6px;
  padding: 5px 7px;
  border-radius: 6px;
  font-size: 10px;
  line-height: 1.4;
  animation: lco-nudge-in 0.2s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

.lco-nudge--info     { background: rgba(107, 140, 174, 0.09); border-left: 2px solid #6b8cae; } /* desaturated steel from terracotta undertones; no pure blue in palette */
.lco-nudge--warning  { background: rgba(176, 136, 88, 0.12); border-left: 2px solid #b08858; }
.lco-nudge--critical { background: rgba(196, 105, 72, 0.12); border-left: 2px solid #c46948; }

.lco-nudge--exiting {
  animation: lco-nudge-out 0.2s ease forwards;
}

.lco-nudge-msg {
  flex: 1;
  color: var(--lco-text);
}

.lco-nudge-dismiss {
  flex-shrink: 0;
  background: none;
  border: none;
  color: var(--lco-muted);
  cursor: pointer;
  font-size: 11px;
  padding: 0 2px;
  line-height: 1;
  transition: color 0.15s ease;
}

.lco-nudge-dismiss:hover { color: var(--lco-text); }

.lco-nudge-dismiss:focus-visible {
  outline: 2px solid var(--lco-accent);
  outline-offset: 2px;
}

/* ── Health warning ── */

.lco-health {
  margin-top: 4px;
  font-size: 10px;
  color: #fbbf24;
  white-space: pre-wrap;
  word-break: break-word;
}

/* ── Motion-safe fallbacks ── */

@media (prefers-reduced-motion: reduce) {
  .lco-widget                 { animation: none; transition: none; }
  .lco-widget:hover           { transform: none; }
  .lco-body                   { transition: none; }
  .lco-bar-fill               { transition: none; }
  .lco-bar-fill.lco-streaming { animation: none; }
  .lco-health-dot--critical   { animation: none; }
  .lco-start-fresh,
  .lco-start-fresh--critical  { transition: none; }
  .lco-nudge,
  .lco-nudge--exiting         { animation: none; }
  .lco-nudge-dismiss          { transition: none; }
}
`,en=10,tn=864e5,nn=6048e5;function rn(e,t){return e>=10&&t>=.9?`high`:e>=7&&t>=.7?`medium`:`low`}function an(e){return new Intl.DateTimeFormat(`pt-BR`,{weekday:`short`,hour:`numeric`,minute:`2-digit`}).format(new Date(e))}function on(e,t){if(e.length<5)return null;let n=[...e].sort((e,t)=>e.timestamp-t.timestamp),r=n.length,i=n[0],a=n[r-1].timestamp-i.timestamp,o=Math.min(...n.map(e=>e.weeklyPct)),s=Math.max(...n.map(e=>e.weeklyPct));if(a>=tn&&s-o<en)return null;let c=0,l=0,u=0,d=0;for(let e of n)c+=e.timestamp,l+=e.weeklyPct,u+=e.timestamp*e.weeklyPct,d+=e.timestamp*e.timestamp;let f=r*d-c*c;if(f===0)return null;let p=(r*u-c*l)/f;if(p<=0)return null;let m=(l-p*c)/r,h=(100-m)/p,g=h-t;if(g<=0||g>nn)return null;let _=g/36e5,v=l/r,y=0,b=0;for(let e of n){let t=p*e.timestamp+m;y+=(e.weeklyPct-t)**2,b+=(e.weeklyPct-v)**2}return{etaTimestamp:h,hoursRemaining:_,confidence:rn(r,b>0?Math.max(0,1-y/b):0)}}function Q(e){return e.toLocaleString(`pt-BR`)}function sn(e){return e===null?`—`:e<1e-5?`$0.00*`:`$${e.toFixed(4)}`}function cn(e){return e>=1e6?`${(e/1e6).toFixed(1)}M`:e>=1e3?`${(e/1e3).toFixed(1)}k`:String(e)}function ln(e){let t=e.estimatedTokens,n=e.estimatedTokensHigh,r=t===n?`~${cn(t)} tokens`:`~${cn(t)} a ${cn(n)} tokens`;if(e.estimatedSessionPct===null)return r;let i=e.estimatedSessionPct,a=e.estimatedSessionPctHigh??i;return`${r}  ${Math.abs(a-i)<.05?`~${i.toFixed(1)}% da sessão`:`~${i.toFixed(1)}% a ${a.toFixed(1)}% da sessão`}`}function un(e){return e.unknown?`${e.label} (?)`:e.tokensHigh!==void 0&&e.tokensHigh!==e.tokens?`+${cn(e.tokens)} a ${cn(e.tokensHigh)} de ${e.label}`:`+${cn(e.tokens)} de ${e.label}`}function dn(e,t,n){if(e===null||t===null)return``;let r=n>=1e6?`${(n/1e6).toFixed(0)}M`:`${Math.round(n/1e3)}k`,i=Math.round(e),a=Math.round(t);return i===a?`~${i}% do contexto de ${r}`:`~${i}% a ${a}% do contexto de ${r}`}function er(){let e=null,t=null,n=null,r=null,i=null,a=null,o=null,s=null,c=null,l=null,u=null,d=null,f=null,p=null,m=null,h=null,g=null,_=null,v=null,y=null,b=null,x=null,S=null,C=null,w=null,T=null,E=null,ee=null,te=null,D=null,O=null,k=null,A=null,j=null,M=null,N=null,P=!1,I=!1;function L(){e&&(e.style.display=P&&!I?``:`none`)}function R(){_&&(_.classList.add(`lco-nudge--exiting`),C=setTimeout(()=>{_&&(_.style.display=`none`,_.classList.remove(`lco-nudge--exiting`)),C=null},200))}return{mount:function(C){let P=document.createElement(`style`);P.textContent=dt,C.appendChild(P);let F=document.createElement(`div`);F.className=`lco-widget`,F.style.display=`none`,e=F;let I=document.createElement(`div`);I.className=`lco-header`;let L=document.createElement(`span`);L.className=`lco-title`,L.innerHTML=`<svg width="16" height="14" viewBox="0 0 18 16" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align:middle;margin-right:6px" aria-hidden="true"><rect y="0" width="9" height="1.8" rx="0.9" fill="#F97316"/><rect y="2.8" width="11" height="1.8" rx="0.9" fill="#F97316"/><rect y="5.6" width="16" height="1.8" rx="0.9" fill="#F97316"/><rect y="8.4" width="12" height="1.8" rx="0.9" fill="#F97316"/><rect y="11.2" width="7" height="1.8" rx="0.9" fill="#F97316"/><rect y="14" width="13" height="1.8" rx="0.9" fill="#F97316"/></svg><span>ILUMEO</span>`;let R=document.createElement(`span`);R.className=`lco-cost-mini`,R.style.display=`none`,x=R;let ne=document.createElement(`span`);ne.className=`lco-health-dot`,ne.style.display=`none`,S=ne,I.appendChild(L),I.appendChild(R),I.appendChild(ne),F.appendChild(I);let z=document.createElement(`div`);z.className=`lco-body`;let B=document.createElement(`div`);B.className=`lco-draft-row`,B.style.display=`none`,w=B;let re=document.createElement(`span`);re.className=`lco-label`,re.textContent=`rascunho`;let V=document.createElement(`span`);V.className=`lco-value`,T=V,B.appendChild(re),B.appendChild(V),z.appendChild(B);let H=document.createElement(`div`);H.className=`lco-draft-context`,H.style.display=`none`,E=H,z.appendChild(H);let U=document.createElement(`div`);U.className=`lco-draft-breakdown`,U.style.display=`none`,ee=U,z.appendChild(U);let W=document.createElement(`div`);W.className=`lco-draft-disclosure`,W.style.display=`none`,W.textContent=`PDFs com gráficos ou imagens podem custar mais.`,te=W,z.appendChild(W);let G=document.createElement(`div`);G.className=`lco-draft-compare`,G.style.display=`none`,D=G,z.appendChild(G);let K=document.createElement(`div`);K.className=`lco-draft-warning`,K.style.display=`none`,O=K,z.appendChild(K);let ie=document.createElement(`div`);ie.className=`lco-draft-hard-warning`,ie.style.display=`none`,k=ie,z.appendChild(ie);let ae=document.createElement(`div`);ae.className=`lco-row`;let q=document.createElement(`span`);q.className=`lco-label`,q.textContent=`esta resposta`;let oe=document.createElement(`span`);oe.className=`lco-value lco-accent`,oe.textContent=`—`,t=oe,ae.appendChild(q),ae.appendChild(oe),z.appendChild(ae);let J=document.createElement(`div`);J.className=`lco-health-row`,J.style.display=`none`,n=J;let se=document.createElement(`span`);se.className=`lco-health-dot`,r=se;let Y=document.createElement(`span`);Y.className=`lco-health-label`,i=Y,J.appendChild(se),J.appendChild(Y),z.appendChild(J);let X=document.createElement(`div`);X.className=`lco-bar-row`,X.style.display=`none`,a=X;let ce=document.createElement(`div`);ce.className=`lco-bar-track`;let le=document.createElement(`div`);le.className=`lco-bar-fill`,le.style.transform=`scaleX(0)`,o=le,ce.appendChild(le);let ue=document.createElement(`span`);ue.className=`lco-bar-label`,ue.textContent=`—% ctx`,s=ue,X.appendChild(ce),X.appendChild(ue),z.appendChild(X);let de=document.createElement(`div`);de.className=`lco-coaching`,de.style.display=`none`,c=de,z.appendChild(de);let et=document.createElement(`button`);et.className=`lco-start-fresh`,et.textContent=`Nova conversa`,et.style.display=`none`,et.addEventListener(`click`,()=>{u&&u()}),l=et,z.appendChild(et);let tt=document.createElement(`div`);tt.className=`lco-bar-row`,tt.style.display=`none`,d=tt;let nt=document.createElement(`div`);nt.className=`lco-bar-track lco-bar-track--warn`;let rt=document.createElement(`div`);rt.className=`lco-bar-fill lco-bar-fill--warn`,rt.style.transform=`scaleX(0)`,f=rt,nt.appendChild(rt);let it=document.createElement(`span`);it.className=`lco-bar-label`,it.textContent=`—% limite`,p=it,tt.appendChild(nt),tt.appendChild(it),z.appendChild(tt);let Z=document.createElement(`div`);Z.className=`lco-bar-row lco-weekly-row`,Z.style.display=`none`,A=Z;let at=document.createElement(`div`);at.className=`lco-bar-track`;let ot=document.createElement(`div`);ot.className=`lco-bar-fill`,ot.style.transform=`scaleX(0)`,j=ot,at.appendChild(ot);let st=document.createElement(`span`);st.className=`lco-bar-label`,st.textContent=`—% semanal`,M=st,Z.appendChild(at),Z.appendChild(st),z.appendChild(Z);let ct=document.createElement(`div`);ct.className=`lco-weekly-eta`,ct.style.display=`none`,N=ct,z.appendChild(ct);let lt=document.createElement(`div`);lt.className=`lco-divider`,lt.style.display=`none`,m=lt,z.appendChild(lt);let ut=document.createElement(`div`);ut.className=`lco-row`,ut.style.display=`none`,h=ut;let en=document.createElement(`span`);en.className=`lco-label`,en.textContent=`total`;let tn=document.createElement(`span`);tn.className=`lco-value`,tn.textContent=`—`,g=tn,ut.appendChild(en),ut.appendChild(tn),z.appendChild(ut);let nn=document.createElement(`div`);nn.className=`lco-nudge`,nn.style.display=`none`,_=nn;let rn=document.createElement(`span`);rn.className=`lco-nudge-msg`,v=rn;let an=document.createElement(`button`);an.className=`lco-nudge-dismiss`,an.setAttribute(`aria-label`,`Dispensar`),an.textContent=`×`,y=an,nn.appendChild(rn),nn.appendChild(an),z.appendChild(nn);let on=document.createElement(`div`);on.className=`lco-health`,on.style.display=`none`,b=on,z.appendChild(on),F.appendChild(z),C.appendChild(F);let Q=!1;I.addEventListener(`click`,()=>{Q=!Q,z.classList.toggle(`lco-body--collapsed`,Q),R.style.display=Q?``:`none`,ne.style.display=Q?``:`none`,F.classList.toggle(`lco-collapsed`,Q)})},render:function(u){if(!e)return;if((u.lastRequest!==null||u.draftEstimate!==null)&&(P=!0,L()),w&&T){let e=u.draftEstimate;e?(w.style.display=``,T.textContent=ln(e)):(w.style.display=`none`,T.textContent=``)}if(ee){let e=u.draftEstimate?.attachmentBreakdown??[];e.length===0?(ee.style.display=`none`,ee.textContent=``):(ee.style.display=``,ee.textContent=e.map(un).join(`  `))}if(te){let e=u.draftEstimate?.hasPdf??!1;te.style.display=e?``:`none`}if(D){let e=u.draftEstimate?.modelComparisons??[];e.length>0?(D.textContent=e.map(e=>`${e.label}: ~${e.estimatedPct.toFixed(1)}%`).join(`  `),D.style.display=``):D.style.display=`none`}if(O){let e=u.draftEstimate?.warning??null;e?(O.textContent=e,O.style.display=``):O.style.display=`none`}if(k){let e=u.draftEstimate,t=[];e?.contextOverrunWarning&&t.push(e.contextOverrunWarning),e?.attachmentWarnings&&t.push(...e.attachmentWarnings),t.length>0?(k.textContent=t.join(` `),k.style.display=``):k.style.display=`none`}if(E){let e=u.draftEstimate,t=e?.projectedContextPctLow??null,n=e?.projectedContextPctHigh??null,r=n!==null&&n>=1;E.style.display=r?``:`none`,r&&(E.textContent=dn(t,n,e.contextWindowSize))}if(t&&u.lastRequest){let{inputTokens:e,outputTokens:n,cacheCreationInputTokens:r,cacheReadInputTokens:i,cost:a}=u.lastRequest,o=(r??0)+(i??0);if(u.lastDeltaUtilization!==null){let e=u.usageBudget?.kind===`credit`?`do mês`:`da sessão`;t.textContent=`${u.lastDeltaUtilization.toFixed(1)}% ${e} · ${sn(a)}`}else o>0?t.textContent=`~${Q(e)} ent · ~${cn(o)} cache · ~${Q(n)} saí · ${sn(a)}`:t.textContent=`~${Q(e)} ent · ~${Q(n)} saí · ${sn(a)}`}if(n&&r&&i){let e=u.health!==null;if(n.style.display=e?``:`none`,e){let{level:e,label:t}=u.health;r.className=`lco-health-dot lco-health-dot--${e}`,i.textContent=t,i.className=`lco-health-label lco-health-label--${e}`}}if(a&&o&&s){let e=u.contextPct!==null&&u.contextPct>.1;if(a.style.display=e?``:`none`,e){let e=Math.min(u.contextPct,100);o.style.transform=`scaleX(${e/100})`,s.textContent=`${e.toFixed(0)}%`;let t=u.health?.level??`healthy`;o.className=`lco-bar-fill lco-bar-fill--${t}`,o.classList.toggle(`lco-streaming`,u.streaming)}}if(c&&(u.health&&u.health.level!==`healthy`?(c.textContent=u.health.coaching,c.style.display=``):c.style.display=`none`),l){let e=u.health!==null&&u.health.level!==`healthy`;l.style.display=e?``:`none`,l.classList.toggle(`lco-start-fresh--critical`,u.health?.level===`critical`)}if(d&&f&&p){let e=u.messageLimitUtilization!==null;if(d.style.display=e?``:`none`,e){let e=Math.min(u.messageLimitUtilization*100,100);f.style.transform=`scaleX(${e/100})`,p.textContent=`${e.toFixed(0)}% limite`}}if(A&&j&&M){let e=u.usageBudget,t=e!==null&&e.kind===`session`;if(A.style.display=t?``:`none`,t){let t=Math.min(Math.max(e.weeklyPct,0),100);j.style.transform=`scaleX(${t/100})`,j.className=`lco-bar-fill lco-bar-fill--${F(t)}`,M.textContent=`${Math.round(t)}% semanal`}}if(N){let e=u.weeklyEta,t=u.usageBudget?.kind===`session`;e!==null&&t?(N.textContent=`~${an(e.etaTimestamp)} neste ritmo`,N.style.display=``):N.style.display=`none`}let _=u.session.requestCount>0;if(m&&(m.style.display=_?``:`none`),h&&(h.style.display=_?``:`none`),g&&_){let{requestCount:e,totalInputTokens:t,totalOutputTokens:n,totalCost:r}=u.session,i=t+n;g.textContent=`${e} ${e===1?`turno`:`turnos`} · ~${Q(i)} tok · ${sn(r)}`}if(b&&(u.healthBroken?(b.textContent=`⚠ ${u.healthBroken}`,b.style.display=``):b.style.display=`none`),x&&u.session.requestCount>0&&(x.textContent=sn(u.session.totalCost)),S){let e=u.health?.level??`healthy`;S.className=`lco-health-dot lco-health-dot--${e}`}},showNudge:function(e,t){if(!_||!v||!y)return;C!==null&&(clearTimeout(C),C=null),_.className=`lco-nudge lco-nudge--${e.severity}`,v.textContent=e.message,y.style.display=e.dismissible?``:`none`;let n=y.cloneNode(!0);y.replaceWith(n),y=n,y.addEventListener(`click`,()=>{t(),R()},{once:!0}),_.style.display=``},hideNudge:R,onStartFresh:function(e){u=e},setSuppressed:function(e){I=e,L()}}}async function tr(){document.body||await new Promise(e=>{document.readyState===`loading`?document.addEventListener(`DOMContentLoaded`,()=>e(),{once:!0}):e()});let e=document.createElement(`style`);e.textContent=`
        @keyframes lco-banner-enter {
            from { opacity: 0; transform: translateY(20px); }
            to   { opacity: 1; transform: translateY(0);    }
        }
        @media (prefers-reduced-motion: reduce) {
            #lco-enable-banner { animation: none !important; transition: none !important; }
            #lco-enable-banner button { transition: none !important; transform: none !important; }
        }

        /* Default (dark) palette: matches claude.ai's dark chrome. */
        #lco-enable-banner {
            background: rgba(24, 24, 27, 0.88);
            color: #e4e4e7;
            border: 1px solid rgba(255, 255, 255, 0.10);
            box-shadow:
                0 0 0 1px rgba(255, 255, 255, 0.06),
                0 4px 12px rgba(0, 0, 0, 0.08),
                0 20px 60px rgba(0, 0, 0, 0.18);
        }
        #lco-enable-banner .lco-banner-title    { color: #e4e4e7; font-weight: 600; }
        #lco-enable-banner .lco-banner-subtitle { color: #a1a1aa; font-weight: 400; font-size: 11px; }
        #lco-enable-banner .lco-banner-enable   { background: #c15f3c; color: #ffffff; }
        #lco-enable-banner .lco-banner-enable:hover  { background: #a84f2f; }
        #lco-enable-banner .lco-banner-dismiss       { color: #71717a; }
        #lco-enable-banner .lco-banner-dismiss:hover { color: #d4d4d8; }

        /* Light-mode override. claude.ai itself is dark by default but does
           respect this media query, so when a user is on light OS the banner
           is readable rather than a dark blob on a light page. */
        @media (prefers-color-scheme: light) {
            #lco-enable-banner {
                background: rgba(255, 255, 255, 0.92);
                color: #18181b;
                border: 1px solid rgba(0, 0, 0, 0.10);
                box-shadow:
                    0 0 0 1px rgba(0, 0, 0, 0.04),
                    0 4px 12px rgba(0, 0, 0, 0.06),
                    0 20px 60px rgba(0, 0, 0, 0.12);
            }
            #lco-enable-banner .lco-banner-title    { color: #18181b; }
            #lco-enable-banner .lco-banner-subtitle { color: #6b6b6b; }
            #lco-enable-banner .lco-banner-dismiss  { color: #6b6b6b; }
            #lco-enable-banner .lco-banner-dismiss:hover { color: #18181b; }
        }

        /* Keyboard focus rings. Hover-only feedback was the audit finding (L4):
           a tab-only user had no signal that either button was focused. */
        #lco-enable-banner button:focus-visible {
            outline: 2px solid #c15f3c;
            outline-offset: 2px;
        }
    `,document.documentElement.appendChild(e);let n=document.createElement(`div`);n.id=`lco-enable-banner`,n.style.cssText=`position:fixed;bottom:80px;right:16px;z-index:2147483647;display:flex;align-items:center;gap:12px;padding:12px 16px;backdrop-filter:blur(16px) saturate(1.4);-webkit-backdrop-filter:blur(16px) saturate(1.4);border-radius:12px;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,system-ui,sans-serif;font-size:13px;pointer-events:all;-webkit-font-smoothing:antialiased;animation:lco-banner-enter 0.3s cubic-bezier(0.16,1,0.3,1) forwards`;let r=document.createElement(`div`);r.style.cssText=`display:flex;flex-direction:column;gap:1px;line-height:1.3`;let i=document.createElement(`span`);i.className=`lco-banner-title`,i.textContent=`Ativar Monitor ILUMEO no Claude?`;let a=document.createElement(`span`);a.className=`lco-banner-subtitle`,a.textContent=`Toda a contagem acontece no seu navegador.`,r.appendChild(i),r.appendChild(a);let o=document.createElement(`button`);o.className=`lco-banner-enable`,o.textContent=`Ativar`,o.style.cssText=`border:none;border-radius:6px;padding:5px 14px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;flex-shrink:0;transition:background 0.15s ease,transform 0.1s ease`;let s=document.createElement(`button`);s.className=`lco-banner-dismiss`,s.textContent=`Dispensar`,s.style.cssText=`background:transparent;border:none;padding:5px 8px;font:inherit;font-size:12px;cursor:pointer;flex-shrink:0;transition:color 0.15s ease,transform 0.1s ease`,n.appendChild(r),n.appendChild(o),n.appendChild(s),document.documentElement.appendChild(n),window.matchMedia(`(prefers-reduced-motion: reduce)`).matches||(o.addEventListener(`mousedown`,()=>{o.style.transform=`scale(0.97)`}),o.addEventListener(`mouseup`,()=>{o.style.transform=``}),o.addEventListener(`mouseleave`,()=>{o.style.transform=``}),s.addEventListener(`mousedown`,()=>{s.style.transform=`scale(0.97)`}),s.addEventListener(`mouseup`,()=>{s.style.transform=``}),s.addEventListener(`mouseleave`,()=>{s.style.transform=``})),o.addEventListener(`click`,async()=>{try{await t.storage.local.set({lco_enabled_claude:!0}),n.remove(),e.remove(),window.location.reload()}catch(e){console.warn(`[LCO] Failed to persist enable flag:`,e)}}),s.addEventListener(`click`,()=>{n.remove(),e.remove()})}var nr={name:`claude`,hostPattern:`https://claude.ai/*`,injectConfig:{endpointIncludes:`/chat_conversations/`,endpointSuffix:`/completion`,endpointSuffixes:[`/completion`,`/retry_completion`],events:{streamStart:`message_start`,contentBlockStart:`content_block_start`,contentDelta:`content_block_delta`,streamEnd:`message_stop`,messageLimit:`message_limit`,stopReason:`message_delta`},paths:{messageLimitUtilization:`message_limit.windows.overage.utilization`,stopReason:`delta.stop_reason`,contentDeltaType:`delta.type`,contentDeltaTypeValue:`text_delta`,contentDeltaText:`delta.text`,thinkingDeltaTypeValue:`thinking_delta`,thinkingDeltaText:`delta.thinking`,toolDeltaTypeValue:`input_json_delta`,toolDeltaText:`delta.partial_json`,contextInputTokens:`message.usage.input_tokens`,messageModel:`message.model`,cacheCreationInputTokens:`message.usage.cache_creation_input_tokens`,cacheReadInputTokens:`message.usage.cache_read_input_tokens`,outputTokens:`usage.output_tokens`},body:{model:`model`,prompt:`prompt`,attachments:`attachments`,attachmentContent:`extracted_content`}}};function rr(e){return`${e.type}:${e.severity}`}function ir(e){if(e.length<2)return null;let t=0,n=0;for(let r=1;r<e.length;r++){let i=e[r]-e[r-1];i>0&&(t+=i,n++)}return n===0?null:t/n}function ar(e){let t=[],{contextPct:n,turnCount:r,contextHistory:i}=e;n>=90?t.push({type:`threshold`,severity:`critical`,message:`O contexto está quase cheio. Inicie um novo chat para evitar respostas degradadas.`,dismissible:!1}):n>=75?t.push({type:`threshold`,severity:`warning`,message:`O contexto está 75% cheio. Considere iniciar uma nova conversa.`,dismissible:!0}):n>=60&&t.push({type:`threshold`,severity:`info`,message:`O contexto está 60% cheio. As respostas podem começar a perder detalhes anteriores.`,dismissible:!0});let a=ir(i);if(a!==null&&a>10){let e=Math.max(0,Math.round((100-n)/a));t.push({type:`growth_warning`,severity:`warning`,message:`O contexto está enchendo rápido. Você deve atingir o limite em ~${e} mensage${e===1?`m`:`ns`}.`,dismissible:!0})}return r>15&&n>50&&t.push({type:`stale_conversation`,severity:`info`,message:`Conversa longa detectada. Começar do zero costuma gerar melhores resultados.`,dismissible:!0}),r>8&&n>=20&&(i.length>=2?i[i.length-1]-i[0]:n)>0&&t.push({type:`project_hint`,severity:`info`,message:`Trabalhando em algo contínuo? Um Projeto do Claude mantém seu contexto organizado entre sessões.`,dismissible:!0}),t}function or(e,t){return t.has(rr(e))}var sr={critical:3,warning:2,info:1};function cr(e){return e.length===0?null:e.reduce((e,t)=>(sr[t.severity]??0)>(sr[e.severity]??0)?t:e)}function lr(e){e.sort((e,t)=>e-t);let t=Math.floor(e.length/2);return e.length%2==1?e[t]:(e[t-1]+e[t])/2}function ur(e){let t=[],{currentDelta:n,recentDeltas:r,sessionPct:i,firstTurnDelta:a,turnCount:o}=e;if(r.length>=3&&i>50){let e=lr([...r]);if(e>0){let n=Math.floor((100-i)/e);n<5?t.push({type:`burn_rate`,severity:`critical`,message:`No seu ritmo atual, faltam ~${n} mensage${n===1?`m`:`ns`} para o limite da sessão.`,dismissible:!1}):n<15&&t.push({type:`burn_rate`,severity:`warning`,message:`No seu ritmo atual, faltam ~${n} mensagens para o limite da sessão.`,dismissible:!0})}}if(n!==null&&r.length>=3){let e=lr([...r]);e>0&&n>2*e&&t.push({type:`expensive_message`,severity:`info`,message:`Essa mensagem consumiu ${n.toFixed(1)}% da sua sessão (sua média é ${e.toFixed(1)}%). Prompts longos ou anexos consomem mais.`,dismissible:!0})}return o>5&&a!==null&&a>0&&n!==null&&n>2*a&&t.push({type:`cost_trajectory`,severity:`warning`,message:`As mensagens neste chat agora custam ~${n.toFixed(1)}% cada (vs ~${a.toFixed(1)}% no início). Cada mensagem reenvia todo o histórico. Iniciar um novo chat zera o custo.`,dismissible:!0}),t}var dr=e(((e,t)=>{var n=class{constructor(e){this.data=e}};t.exports=class{constructor(){this.length=0}enqueue(e){let t=new n(e);return t.prev=this.tail,this.tail?this.tail.next=t:this.head=t,this.tail=t,this.length++,t}prepend(e){let t=new n(e);return t.next=this.head,this.head?this.head.prev=t:this.tail=t,this.head=t,this.length++,t}insertAfter(e,t){if(!e)return this.prepend(t);let r=new n(t);return r.prev=e,r.next=e.next,e.next?e.next.prev=r:this.tail=r,e.next=r,this.length++,r}moveToTail(e){e!==this.tail&&(e.prev?e.prev.next=e.next:this.head=e.next,e.next.prev=e.prev,e.prev=this.tail,e.next=void 0,this.tail.next=e,this.tail=e)}dequeue(){if(!this.head)return;let{data:e}=this.head;return this.remove(this.head),e}remove(e){e.prev?e.prev.next=e.next:this.head=e.next,e.next?e.next.prev=e.prev:this.tail=e.prev,this.length--}size(){return this.length}}})),ei=e(((e,t)=>{var n=dr(),r=Symbol(`shared`);t.exports=(e=1)=>{let t=new Map,i=new n,a,o=0,s=0,c=0,l=e=>{let r=t.get(e);return r||(r={key:e,queue:new n,holders:0},r.turnNode=i.insertAfter(a,r),a=r.turnNode,t.set(e,r)),r},u=e=>{e.turnNode===a&&(a=e.turnNode.prev),i.remove(e.turnNode)},d=e=>{e.turnNode===a&&(a=e.turnNode.prev),i.moveToTail(e.turnNode)},f=e=>{e.holders>0||e.queue.size()>0||(u(e),t.delete(e.key))},p=e=>e.queue.head.data.joinSeq<=c,m=()=>{let e;for(let t=i.head;t;t=t.next){let n=t.data;if(n.queue.size()!==0&&p(n)){if(n.holders===0)return n;e||=n}}return e},h=()=>m()||(c=s,m()),g=t=>{--e,t.holders++,d(t);let n=!1;return()=>{n||(n=!0,t.holders--,d(t),f(t),++e,_())}},_=()=>{if(o===0)return;let e=h(),t=e.queue.dequeue();o--,t.acquire(g(e))},v=(e,t)=>new Promise(n=>{if(e!=null&&(typeof e.addEventListener!=`function`||typeof e.removeEventListener!=`function`||typeof e.aborted!=`boolean`))throw TypeError("`signal` needs to be an AbortSignal.");if(e?.aborted)return n(null);let i=l(t===void 0?r:t);if(!v.isLocked())return n(g(i));let a={joinSeq:++s,acquire:n};if(a.node=i.queue.enqueue(a),o++,e!=null){let t=()=>{i.queue.remove(a.node),o--,f(i),n(null)};a.acquire=r=>{e.removeEventListener(`abort`,t),n(r)},e.addEventListener(`abort`,t,{once:!0})}});return v.isLocked=()=>e===0,v.awaiting=()=>o,v}})),ti=e(((e,t)=>{var n=dr();t.exports=(e=1)=>{let t=new n,r=()=>{++e;let n=t.dequeue();n&&n.acquire()},i=()=>{let e=!1;return()=>{e||(e=!0,r())}},a=t=>{--e,t(i())},o=n=>n==null&&e!==0?(--e,Promise.resolve(i())):new Promise(r=>{if(n!=null&&typeof n.addEventListener!=`function`)throw TypeError("`signal` needs to be an AbortSignal.");if(n!=null&&n.aborted)return r(null);if(e!==0)return a(r);let i={acquire:()=>a(r)},o=t.enqueue(i);if(n!=null){let e=()=>{t.remove(o),r(null)};i.acquire=()=>{n.removeEventListener(`abort`,e),a(r)},n.addEventListener(`abort`,e,{once:!0})}});return o.isLocked=()=>e===0,o.awaiting=()=>t.size(),o}}));e(((e,t)=>{var n=ei(),r=ti();t.exports={withLock:e=>{let t=r(e),n=async(e,n)=>{let r=await t(n);if(r)try{return await e()}finally{r()}};return n.isLocked=t.isLocked,n.awaiting=t.awaiting,n},createLock:r,withFairQueue:e=>{let t=n(e),r=async(e,n,r)=>{let i=await t(r,n);if(i)try{return await e()}finally{i()}};return r.isLocked=t.isLocked,r.awaiting=t.awaiting,r},createFairQueue:n,createFairLock:n}}))();function ni(e){if(!e)throw Error(`[LCO] accountId required for scoped storage key`)}function ri(e){return ni(e),`usageBudgetSnapshots:${e}`}var ii=[/\/chat\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i,/\/chat_conversations\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i];function ai(e){for(let t of ii){let n=e.match(t);if(n)return n[1].toLowerCase()}return null}var oi=`https://www.anthropic.com/news/claude-opus-4-6`,si=`on the 8-needle 1M variant of MRCR v2, a needle-in-a-haystack benchmark that tests a model's ability to retrieve information "hidden" in vast amounts of text, Opus 4.6 scores 76%, whereas Sonnet 4.5 scores just 18.5%.`,ci=[{modelPrefix:`claude-fable-5-2`,label:`Fable 5.2`,contextWindow:1e6,warnAtPct:65,criticalAtPct:85,hasServerSideCompaction:!0},{modelPrefix:`claude-fable-5-1`,label:`Fable 5.1`,contextWindow:1e6,warnAtPct:65,criticalAtPct:85,hasServerSideCompaction:!0},{modelPrefix:`claude-opus-5-5`,label:`Opus 5.5`,contextWindow:1e6,warnAtPct:65,criticalAtPct:85,hasServerSideCompaction:!0},{modelPrefix:`claude-sonnet-5-5`,label:`Sonnet 5.5`,contextWindow:1e6,warnAtPct:60,criticalAtPct:80,hasServerSideCompaction:!0},{modelPrefix:`claude-haiku-5-5`,label:`Haiku 5.5`,contextWindow:1e6,warnAtPct:60,criticalAtPct:80,hasServerSideCompaction:!0},{modelPrefix:`claude-opus-4-7`,label:`Opus 4.7`,contextWindow:1e6,warnAtPct:65,criticalAtPct:85,hasServerSideCompaction:!0},{modelPrefix:`claude-opus-4-6`,label:`Opus 4.6`,contextWindow:1e6,warnAtPct:65,criticalAtPct:85,mrcrAt1MPct:76,sourceUrl:oi,sourceQuote:si,hasServerSideCompaction:!0},{modelPrefix:`claude-sonnet-4-6`,label:`Sonnet 4.6`,contextWindow:1e6,warnAtPct:60,criticalAtPct:80,hasServerSideCompaction:!0},{modelPrefix:`claude-sonnet-4-5`,label:`Sonnet 4.5`,contextWindow:2e5,warnAtPct:50,criticalAtPct:75,mrcrAt1MPct:18.5,sourceUrl:oi,sourceQuote:si,hasServerSideCompaction:!1},{modelPrefix:`claude-haiku-4`,label:`Haiku 4.5`,contextWindow:2e5,warnAtPct:50,criticalAtPct:75,hasServerSideCompaction:!1},{modelPrefix:`claude-opus-4-5`,label:`Opus 4.5`,contextWindow:2e5,warnAtPct:50,criticalAtPct:75,hasServerSideCompaction:!1},{modelPrefix:`claude-opus-4-1`,label:`Opus 4.1`,contextWindow:2e5,warnAtPct:50,criticalAtPct:75,hasServerSideCompaction:!1}],li={modelPrefix:``,label:`este modelo`,contextWindow:2e5,warnAtPct:50,criticalAtPct:75,hasServerSideCompaction:!1};function ui(e){if(!e)return li;let t=e.toLowerCase(),n=null;for(let e of ci){if(!t.startsWith(e.modelPrefix))continue;let r=t.charAt(e.modelPrefix.length);(r===``||r<`0`||r>`9`)&&(n===null||e.modelPrefix.length>n.modelPrefix.length)&&(n=e)}return n??li}function di(e,t){let n=ui(e);return{warnAtPct:ea(n.warnAtPct,t),criticalAtPct:ea(n.criticalAtPct,t)}}function ea(e,t){return t?Math.max(30,e-15):e}function ta(e,t,n){if(t>=90)return`in-rot`;let{warnAtPct:r,criticalAtPct:i}=di(e,n);return t>=i?`in-rot`:t>=r?`approaching`:`healthy`}function na(e,t,n){let r=ui(e),i=ta(e,t,n),a=ra(r.contextWindow),o=Math.round(t);return i===`healthy`?t<30?`Conversa recente e responsiva.`:`${o}% da janela de ${a} do ${r.label} usada. Bastante espaço disponível.`:i===`approaching`?`Aproximando-se da zona em que a recuperação de contexto cai.${r.mrcrAt1MPct===void 0?``:` No benchmark MRCR 1M (8 agulhas) da Anthropic, o ${r.label} recupera ${r.mrcrAt1MPct}% na janela cheia.`} ${r.hasServerSideCompaction?`A compactação no servidor da Anthropic ajuda em sessões longas, mas para tarefas que exigem precisão considere iniciar um novo chat.`:`Para tarefas que exigem precisão, inicie um novo chat agora.`}`:r.hasServerSideCompaction?`${o}% usado. Mesmo com compactação, detalhes anteriores podem se perder. Inicie um novo chat para novas frentes de trabalho.`:`${o}% usado. A recuperação de contexto fica instável aqui. Inicie um novo chat e use Projetos para organizar trabalhos contínuos.`}function ra(e){if(e>=1e6){let t=e/1e6;return t===Math.floor(t)?`${t}M`:`${t.toFixed(1)}M`}return`${Math.round(e/1e3)}k`}function ia(e){let{contextPct:t,turnCount:n,growthRate:r,model:i,isDetailHeavy:a}=e;if(n<=2&&t<30)return{level:`healthy`,label:`Saudável`,coaching:na(i,t,a),contextPct:t};let o=ui(i),s=di(i,a),c=ta(i,t,a);if(c===`in-rot`)return{level:`critical`,label:`Crítico`,coaching:na(i,t,a),contextPct:t};if(c===`approaching`&&n>20)return{level:`critical`,label:`Crítico`,coaching:`${n} turnos no ${o.label}. Detalhes anteriores provavelmente já foram perdidos. Inicie um novo chat.`,contextPct:t};if(c===`approaching`)return{level:`degrading`,label:`Degradando`,coaching:na(i,t,a),contextPct:t};if(r!==null&&r>8&&t>30){let e=Math.max(0,s.warnAtPct-t),n=Math.round(e/r),i=Math.max(1,n),a=i===1?`mensagem`:`mensagens`;return{level:`degrading`,label:`Degradando`,coaching:`Enchendo rápido no ${o.label}. Cerca de ${i} ${a} até a zona de degradação.`,contextPct:t}}return n>30?{level:`degrading`,label:`Degradando`,coaching:`Conversa longa. Começar uma nova conversa costuma dar respostas mais precisas.`,contextPct:t}:t>=s.warnAtPct-10&&n>10&&t>30?{level:`degrading`,label:`Degradando`,coaching:`${n} turnos no ${o.label}. Detalhes anteriores podem estar se perdendo; considere iniciar um novo chat em breve.`,contextPct:t}:{level:`healthy`,label:`Saudável`,coaching:na(i,t,a),contextPct:t}}function aa(e){if(e.length<2)return null;let t=0,n=0;for(let r=1;r<e.length;r++){let i=e[r]-e[r-1];i>0&&(t+=i,n++)}return n===0?null:t/n}function oa(e){let{conversation:t,health:n}=e,{turnCount:r,totalInputTokens:i,totalOutputTokens:a,model:o,dna:s}=t,c=i+a,l=s&&s.hints.length>0,u=[];if(u.push(`[Continuando de uma conversa anterior]`),u.push(``),u.push(`Sessão anterior: ${r} turno${r===1?``:`s`}, ~${D(c)} tokens no ${j(o)}.`),n.level===`critical`?u.push(`Iniciei um novo chat porque a janela de contexto estava quase cheia e as respostas estavam degradando.`):n.level===`degrading`?u.push(`Iniciei um novo chat porque a conversa estava ficando longa e os detalhes anteriores estavam se perdendo.`):u.push(`Iniciei um novo chat para manter o foco.`),l){u.push(``),s.subject&&u.push(`Começamos com: ${s.subject}`),s.lastContext&&s.lastContext!==s.subject&&u.push(`Último assunto trabalhado: ${s.lastContext}`);let e=sa(s.hints);if(e.length>0){u.push(``),u.push(`O que abordamos:`);let t=[...e].reverse();for(let e of t)u.push(`- ${e}`)}}return u.push(``),u.push(`Por favor, continue de onde paramos. Aqui está o que preciso fazer a seguir:`),u.push(``),u.join(`
`)}function sa(e){let t=new Set,n=[];for(let r of e){let e=r.slice(0,30).toLowerCase();t.has(e)||(t.add(e),n.push(r))}return n}var ca={matches:[`https://claude.ai/*`],runAt:`document_start`,async main(){window===window.top&&((await t.storage.local.get(`lco_enabled_claude`)).lco_enabled_claude?await lo():await tr())}},la=3e5,ua=6e4,da=900,eo=12e4;function to(){return{turnCount:0,contextPct:0,contextHistory:[],model:``,contextWindow:2e5}}function no(e){return e?e.inputTokens+(e.cacheCreationInputTokens??0)+(e.cacheReadInputTokens??0)+e.outputTokens:0}function ro(e,t,n){if(!e)return!1;let r=Date.parse(e);if(Number.isFinite(r)&&r<=n)return!0;if(!t)return!1;let i=Date.parse(t);return!Number.isFinite(r)||!Number.isFinite(i)?e!==t:Math.abs(i-r)>eo}function io(e,t){return Number.isInteger(e)&&!Number.isInteger(t)&&Math.abs(t-e)<=1?t:e}function $(e){try{return t.runtime?.id?t.runtime.sendMessage(e):Promise.resolve(void 0)}catch{return Promise.resolve(void 0)}}async function ao(e,t){if(!e)return null;try{let n=await $({type:`GET_CONVERSATION`,organizationId:e,conversationId:t});return n&&n.turnCount>0?n:null}catch{return null}}async function oo(e,t){try{let n=await fetch(`/api/organizations/${e}/usage`,{credentials:`same-origin`});if(!n.ok)return t?{budget:B(t,t.capturedAt),limits:t}:null;let r=W(await n.json());return r?(r.kind===`unsupported`&&t?r=t:r.kind===`session`&&t&&Date.now()-t.capturedAt<=3e4&&(r={...r,fiveHour:{...r.fiveHour,utilization:io(r.fiveHour.utilization,t.fiveHour.utilization)},sevenDay:{...r.sevenDay,utilization:io(r.sevenDay.utilization,t.sevenDay.utilization)}}),$(r.kind===`session`?{type:`STORE_USAGE_LIMITS`,kind:`session`,organizationId:e,fiveHourUtilization:r.fiveHour.utilization,fiveHourResetsAt:r.fiveHour.resetsAt,sevenDayUtilization:r.sevenDay.utilization,sevenDayResetsAt:r.sevenDay.resetsAt}:r.kind===`credit`?{type:`STORE_USAGE_LIMITS`,kind:`credit`,organizationId:e,monthlyLimitCents:r.monthlyLimitCents,usedCents:r.usedCents,utilizationPct:r.utilizationPct,currency:r.currency}:{type:`STORE_USAGE_LIMITS`,kind:`unsupported`,organizationId:e}).catch(()=>{}),{budget:B(r,r.kind===`unsupported`?Date.now():r.capturedAt),limits:r}):t?{budget:B(t,t.capturedAt),limits:t}:null}catch{return null}}async function so(e){try{let n=ri(e),r=(await t.storage.local.get(n))[n];return on(Array.isArray(r)?r:[],Date.now())}catch{return null}}function co(e,t){let n=e.turns.length>0&&e.turns.some(e=>e.contextPct>0),r=n?e.turns[e.turns.length-1].contextPct:t;return{turnCount:e.turnCount,contextPct:r,contextHistory:n?e.turns.map(e=>e.contextPct):e.turns.map(()=>t),model:e.model,contextWindow:f(e.model)||2e5}}async function lo(){let e=crypto.randomUUID(),r=er(),a={...m},o=to(),s=new Set,u=ai(window.location.href),p=null,h=0,g=0,_=0,D=0,O=null,k=0,A=0,j=0,M=!1,N=null,P=null,F=null,I=null,L=0,R=null;function ne(e,t){e.kind!==`unsupported`&&(N=re(e),e.kind===`session`&&(P=e.weeklyPct),t.kind===`session`&&(F=t.fiveHour.resetsAt,I=t.sevenDay.resetsAt),L=Date.now())}function z(e){$({type:`GET_TOKEN_ECONOMICS`,organizationId:e}).then(t=>{t&&p===e&&(U=t.medianTokensPer1Pct,W=t.medianPctPerInputToken)}).catch(()=>{})}function B(e,t=!1){!t&&Date.now()-L<ua||(L=Date.now(),oo(e).then(async t=>{if(!t||p!==e)return;let{budget:n,limits:i}=t;if(n.kind!==`unsupported`){if(ne(n,i),a=ee(a,n),n.kind===`session`){let t=await so(e);if(p!==e)return;a=te(a,t)}r.render(a)}}))}document.addEventListener(`visibilitychange`,()=>{!document.hidden&&p&&B(p)}),t.storage.local.get(c).then(e=>{let t=e[c];t&&typeof t==`object`&&l(t)}).catch(()=>{}),t.storage.onChanged.addListener((e,t)=>{if(t===`local`&&e.lco_custom_pricing){let t=e[c].newValue;l(t&&typeof t==`object`?t:{})}});let V=[],H=null,U=null,W=null,G=null,K=null,q=null,oe=null,J=null,se=!1,Y=new Map;if(u){$({type:`SET_ACTIVE_CONV`,organizationId:p,conversationId:u}).catch(()=>{});let e=p?await ao(p,u):null;if(e){h=e.totalInputTokens,g=e.totalOutputTokens,_=e.estimatedCost??0;let t=e.turns[e.turns.length-1];D=no(t),O=t?.completedAt??null,a=w(a,e,null),o=co(e,a.contextPct??0);let n=ia({contextPct:o.contextPct,turnCount:o.turnCount,growthRate:aa(o.contextHistory),model:o.model,isDetailHeavy:!1});a={...a,health:n}}}window.addEventListener(`message`,t=>{if(t.origin!==window.location.origin||t.source!==window||!t.data||t.data.namespace!==`LCO_V1`||t.data.token!==e||!i(t.data))return;let n=t.data;function c(e,t){let n=A;ao(e,t).then(e=>{if(!e||A!==n)return;h=e.totalInputTokens,g=e.totalOutputTokens,_=e.estimatedCost??0;let t=e.turns[e.turns.length-1];D=no(t),O=t?.completedAt??null,a=w(a,e,null),o=co(e,a.contextPct??0);let i=ia({contextPct:o.contextPct,turnCount:o.turnCount,growthRate:aa(o.contextHistory),model:o.model,isDetailHeavy:!1});a={...a,health:i},r.render(a)}).catch(()=>{})}if(n.type===`ORGANIZATION_DETECTED`){let e=p===null,t=!e&&p!==n.organizationId;p=n.organizationId,t&&(U=null,W=null),(e||t)&&($({type:`SET_ACTIVE_CONV`,organizationId:p,conversationId:u}).catch(()=>{}),u&&c(p,u),B(p,!0),z(p))}else{if(`organizationId`in n&&typeof n.organizationId==`string`&&p===null&&(p=n.organizationId,B(p,!0),z(p),u&&($({type:`SET_ACTIVE_CONV`,organizationId:p,conversationId:u}).catch(()=>{}),c(p,u))),n.type===`DRAFT_ESTIMATE`){p&&B(p);let e=ae({draftCharCount:n.draftCharCount,model:o.model||`claude-sonnet-4-6`,pctPerInputToken:W,currentSessionPct:N??0});a=T(a,e),r.render(a)}if(n.type===`TOKEN_BATCH`){if(Z(),n.conversationId&&(u===null?(u=n.conversationId,$({type:`SET_ACTIVE_CONV`,organizationId:p??n.organizationId??null,conversationId:u}).catch(()=>{})):u!==n.conversationId&&(p&&$({type:`FINALIZE_CONVERSATION`,organizationId:p,conversationId:u}).catch(()=>{}),u=n.conversationId,a={...m},o=to(),h=0,g=0,_=0,D=0,O=null,k=0,j=0,M=!1,V=[],H=null,s=new Set,$({type:`SET_ACTIVE_CONV`,organizationId:p??n.organizationId??null,conversationId:u}).catch(()=>{}))),Y.size>0){let e=[];for(let t of Y.values())e.push(t.descriptor);let t=rt(e,n.model||o.model||`claude-sonnet-4-6`);k=Math.round((t.totalTokensLow+t.totalTokensHigh)/2)}Y.clear(),a=E(a);let e=O===null||Date.now()-O<=la,t=n.hasExactInputTokens?n.inputTokens:n.inputTokens+k,i=n.hasExactInputTokens?n.cacheCreationInputTokens??0:n.cacheCreationInputTokens??(D>0&&!e?D:0),c=n.hasExactInputTokens?n.cacheReadInputTokens??0:n.cacheReadInputTokens??(D>0&&e?D:0),l={...n,inputTokens:t,cacheCreationInputTokens:i,cacheReadInputTokens:c};$({type:`STORE_TOKEN_BATCH`,platform:n.platform,model:n.model,inputTokens:t,outputTokens:n.outputTokens,...i>0?{cacheCreationInputTokens:i}:{},...c>0?{cacheReadInputTokens:c}:{},stopReason:null}).catch(e=>{console.error(`[LCO-ERROR] Failed to forward TOKEN_BATCH to background:`,e)}),a=v(a,l),r.render(a)}if(n.type===`STREAM_COMPLETE`){Z(),n.conversationId&&(u===null?(u=n.conversationId,$({type:`SET_ACTIVE_CONV`,organizationId:p??n.organizationId??null,conversationId:u}).catch(()=>{})):u!==n.conversationId&&(p&&$({type:`FINALIZE_CONVERSATION`,organizationId:p,conversationId:u}).catch(()=>{}),u=n.conversationId,a={...m},o=to(),h=0,g=0,_=0,D=0,O=null,k=0,j=0,M=!1,V=[],H=null,s=new Set,$({type:`SET_ACTIVE_CONV`,organizationId:p??n.organizationId??null,conversationId:u}).catch(()=>{})));let e=Date.now(),t=O===null||e-O<=la,i=n.hasExactInputTokens?0:k;k=0;let c=n.inputTokens+i,l=n.hasExactInputTokens?n.cacheCreationInputTokens??0:n.cacheCreationInputTokens??(D>0&&!t?D:0),v=n.hasExactInputTokens?n.cacheReadInputTokens??0:n.cacheReadInputTokens??(D>0&&t?D:0),x={...n,inputTokens:c,cacheCreationInputTokens:l,cacheReadInputTokens:v},S=n.toolResultTokens??0,C=c+l+v+S+n.outputTokens;D=C,O=e,h+=c,g+=n.outputTokens,_+=d(c,n.outputTokens,n.model,{cacheCreationInputTokens:l,cacheReadInputTokens:v,applyLongContextTier:!0})??0;let w=f(n.model)||2e5,T=w>0?C/w*100:0;o={turnCount:o.turnCount+1,contextPct:T,contextHistory:[...o.contextHistory,T],model:n.model,contextWindow:w},M=n.isDetailHeavy??!1,a={...y(a,x),contextPct:T,session:{requestCount:o.turnCount,totalInputTokens:h,totalOutputTokens:g,totalCost:_},health:ia({contextPct:T,turnCount:o.turnCount,growthRate:aa(o.contextHistory),model:n.model,isDetailHeavy:M})},r.render(a),n.isShortFollowUp?j++:j=0;let E={promptLength:n.promptLength??0,hasCodeBlock:n.hasCodeBlock??!1,isShortFollowUp:n.isShortFollowUp??!1},A=ie(E,n.model,j),L=cr([...ar(o).filter(e=>!or(e,s)),...A.filter(e=>!or(e,s))]);if(L?r.showNudge(L,()=>{s.add(rr(L))}):r.hideNudge(),u&&p){let e=p,t=u,i=N,f=P,m=F,h=I,g=c,_=n.outputTokens,y=n.thinkingTokens??0,b=n.toolTokens??0,x=l,S=v,C=n.hasExactInputTokens,w=n.hasExactOutputTokens,T=n.model,D=a.contextPct??0,O=d(c,n.outputTokens,n.model,{cacheCreationInputTokens:x,cacheReadInputTokens:S,applyLongContextTier:!0}),k=(document.title||``).replace(/\s*[-–|·]\s*Claude\s*$/i,``).trim(),A=k&&!/^(claude|new chat|nova sess[aã]o|conversa an[oô]nima|incognito chat)$/i.test(k)?k:``,M=n.topicHint||A||void 0,L=E,B=j,W=o,G=s;(async()=>{let t=await oo(e,R),n=g+_+x;if(t?.limits.kind===`session`&&i!==null&&t.limits.fiveHour.utilization===i&&n>=500){await new Promise(e=>setTimeout(e,da));let n=await oo(e,R);n&&(t=n)}return t})().then(async n=>{let o=n?.budget??null,c=n?.limits??null,l=o!==null&&o.kind!==`unsupported`?re(o):null,u=o!==null&&o.kind===`session`?o.weeklyPct:null,d=Date.now(),p=c?.kind===`session`&&ro(m,c.fiveHour.resetsAt,d),v=c?.kind===`session`&&ro(h,c.sevenDay.resetsAt,d),E=p?0:i,k=v?0:f;o!==null&&c!==null&&o.kind!==`unsupported`&&ne(o,c);let A=null;E!==null&&l!==null&&l>E&&(A=l-E);let j=null;if(k!==null&&u!==null&&u>k&&(j=u-k),o!==null&&o.kind!==`unsupported`&&(a=ee(a,o),o.kind===`session`)){let t=await so(e);a=te(a,t)}A!==null&&(a={...a,lastDeltaUtilization:A}),(o!==null||A!==null)&&r.render(a),A!==null&&(V.push(A),H===null&&(H=A));let N=ur({currentDelta:A,recentDeltas:V.slice(-5),sessionPct:l??0,firstTurnDelta:H,turnCount:W.turnCount}).filter(e=>!or(e,G)),P;if(A!==null&&U){let e=Object.keys(U).find(e=>e.startsWith(`claude-haiku`)),t=e?U[e]:null,n=g+_+x+S,r=t&&t>0?n/t:null;P={currentDelta:A,haikuMedianDelta:r}}let F=ie(L,T,B,P).filter(e=>!or(e,G)),I=cr([...ar(W).filter(e=>!or(e,G)),...N,...F]);I&&r.showNudge(I,()=>{s.add(rr(I))}),$({type:`RECORD_TURN`,organizationId:e,conversationId:t,inputTokens:g,outputTokens:_,...y>0?{thinkingTokens:y}:{},...b>0?{toolTokens:b}:{},...x>0?{cacheCreationInputTokens:x}:{},...S>0?{cacheReadInputTokens:S}:{},hasExactInputTokens:C,hasExactOutputTokens:w,model:T,contextPct:D,cost:O,topicHint:M,deltaUtilization:A,deltaWeeklyUtilization:j,fiveHourUtilizationBefore:E,fiveHourUtilization:c?.kind===`session`?c.fiveHour.utilization:null,fiveHourResetsAt:c?.kind===`session`?c.fiveHour.resetsAt:null,sevenDayUtilizationBefore:k,sevenDayUtilization:c?.kind===`session`?c.sevenDay.utilization:null,sevenDayResetsAt:c?.kind===`session`?c.sevenDay.resetsAt:null}).then(()=>{(A!==null||j!==null)&&z(e)}).catch(e=>{console.error(`[LCO-ERROR] Failed to record conversation turn:`,e)})})}$({type:`STORE_TOKEN_BATCH`,platform:n.platform,model:n.model,inputTokens:c,outputTokens:n.outputTokens,...n.thinkingTokens?{thinkingTokens:n.thinkingTokens}:{},...n.toolTokens?{toolTokens:n.toolTokens}:{},...l>0?{cacheCreationInputTokens:l}:{},...v>0?{cacheReadInputTokens:v}:{},stopReason:n.stopReason??`completed`}).then(e=>{e?.ok&&e.tabState&&(a=b(a,e.tabState),r.render(a))}).catch(e=>{console.error(`[LCO-ERROR] Failed to forward STREAM_COMPLETE to background:`,e)})}if(n.type===`HEALTH_BROKEN`&&(a=x(a,n.message),r.render(a)),n.type===`HEALTH_RECOVERED`&&(a=S(a),r.render(a)),n.type===`MESSAGE_LIMIT_UPDATE`){if(typeof n.fiveHourUtilization==`number`||typeof n.sevenDayUtilization==`number`){let e=Date.now();R={kind:`session`,fiveHour:{utilization:n.fiveHourUtilization??R?.fiveHour.utilization??N??0,resetsAt:n.fiveHourResetsAt??R?.fiveHour.resetsAt??F??new Date(e+18e6).toISOString()},sevenDay:{utilization:n.sevenDayUtilization??R?.sevenDay.utilization??P??0,resetsAt:n.sevenDayResetsAt??R?.sevenDay.resetsAt??I??new Date(e+6048e5).toISOString()},capturedAt:e}}typeof n.messageLimitUtilization==`number`&&($({type:`STORE_MESSAGE_LIMIT`,platform:n.platform,messageLimitUtilization:n.messageLimitUtilization}).catch(e=>{console.error(`[LCO-ERROR] Failed to forward MESSAGE_LIMIT_UPDATE to background:`,e)}),a=C(a,n.messageLimitUtilization),r.render(a))}}}),window.addEventListener(`message`,e=>{if(e.source!==window||!e.data||e.data.type!==`LCO_TOKEN_REQ`)return;let{id:t,text:n}=e.data;$({type:`COUNT_TOKENS`,text:n}).then(e=>{let n=typeof e?.count==`number`?e.count:0;window.postMessage({type:`LCO_TOKEN_RES`,id:t,count:n},window.location.origin)}).catch(e=>{console.error(`[LCO-ERROR] BPE bridge failed:`,e),window.postMessage({type:`LCO_TOKEN_RES`,id:t,count:0},window.location.origin)})}),t.storage.session.set({[`sessionToken_${location.hostname}`]:e}).catch(()=>{}),await n(`/inject.js`,{keepInDom:!0,modifyScript(t){t.dataset.sessionToken=e,t.dataset.platform=nr.name,t.dataset.injectConfig=JSON.stringify(nr.injectConfig)}}),document.body||await new Promise(e=>{document.readyState===`loading`?document.addEventListener(`DOMContentLoaded`,()=>e(),{once:!0}):e()});let X=document.createElement(`div`);X.id=`lco-widget-host`,document.documentElement.appendChild(X);let ce=X.attachShadow({mode:`closed`});r.mount(ce),t.storage.session.get(`sidePanelVisible`).then(e=>{r.setSuppressed(e.sidePanelVisible===!0)}).catch(()=>{}),t.storage.onChanged.addListener((e,t)=>{t===`session`&&`sidePanelVisible`in e&&r.setSuppressed(e.sidePanelVisible.newValue===!0)}),r.onStartFresh(async()=>{try{let e=``;if(u&&a.health){let t=p?await $({type:`GET_CONVERSATION`,organizationId:p,conversationId:u}):null;t&&(e=oa({conversation:t,health:a.health}))}e&&await navigator.clipboard.writeText(e).catch(()=>{}),window.location.href=`https://claude.ai/new`}catch(e){console.error(`[LCO-ERROR] Start fresh flow failed:`,e)}});function le(e){let t=e.parentElement,n=null;for(let e=0;e<8&&t;e++){let e=t.tagName;if(e===`FIELDSET`||e===`FORM`||t.querySelector(`input[type=file]`))return t;n=t,t=t.parentElement}return n}function ue(e){return`${e.name}|${e.size}|${e.lastModified}`}function de(e){return new Promise(t=>{let n=URL.createObjectURL(e),r=new Image;r.onload=()=>{URL.revokeObjectURL(n),t({width:r.naturalWidth,height:r.naturalHeight})},r.onerror=()=>{URL.revokeObjectURL(n),t(null)},r.src=n})}async function et(e){let t=1048576;try{if(e.size<=1114112)return ut(new Uint8Array(await e.arrayBuffer()));let n=await e.slice(0,t).arrayBuffer(),r=await e.slice(e.size-65536).arrayBuffer(),i=new Uint8Array(1114112);return i.set(new Uint8Array(n),0),i.set(new Uint8Array(r),t),ut(i)}catch{return null}}function tt(){if(!G)return;let e=G.textContent??``;if(K){let e=K.textContent??``;for(let[t,n]of Y)e.includes(n.filename)||Y.delete(t)}let t=o.model||`claude-sonnet-4-6`,n=[];for(let e of Y.values())n.push(e.descriptor);let i=rt(n,t);e.length<20&&Y.size===0?a.draftEstimate!==null&&(a=E(a),r.render(a)):(a=T(a,ae({draftCharCount:e.length,model:t,pctPerInputToken:W,currentSessionPct:N??0,currentContextPct:a.contextPct??0,attachmentTokensLow:i.totalTokensLow,attachmentTokensHigh:i.totalTokensHigh,attachmentBreakdown:i.breakdown,attachmentWarnings:i.warnings,hasUnknownImage:i.hasUnknownImage,hasPdf:i.hasPdf})),r.render(a))}function nt(){J&&clearTimeout(J),J=setTimeout(()=>{tt()},500)}function it(){let e=document.querySelector(`div.ProseMirror[contenteditable="true"]`)??document.querySelector(`div[contenteditable="true"][data-placeholder]`);if(e){G=e,e.addEventListener(`input`,nt);let t=le(e);t&&(K=t,oe=new MutationObserver(nt),oe.observe(t,{childList:!0,subtree:!0})),q?.disconnect(),q=null}else q||(q=new MutationObserver(it),q.observe(document.body,{childList:!0,subtree:!0}))}it(),se||=(document.documentElement.addEventListener(`change`,function(e){let t=e.target;if(!t||t.tagName!==`INPUT`||t.type!==`file`||!t.files)return;let n=Array.from(t.files);for(let e of n){let t=ue(e);Y.has(t)||(e.type.startsWith(`image/`)?de(e).then(n=>{!n||n.width<=0||n.height<=0||(Y.set(t,{filename:e.name,descriptor:{kind:`image`,width:n.width,height:n.height,sourceLabel:e.name,fileSize:e.size}}),tt())}):e.type===`application/pdf`&&et(e).then(n=>{Y.set(t,{filename:e.name,descriptor:{kind:`pdf`,pageCount:n!==null&&n>0?n:null,sourceLabel:e.name,fileSize:e.size}}),tt()}))}},!0),!0);function Z(){let e=ai(window.location.href);if(e===u)return;if(u===null&&e!==null){if(u=e,$({type:`SET_ACTIVE_CONV`,organizationId:p,conversationId:e}).catch(()=>{}),!a.streaming&&h===0&&g===0&&p){let t=++A;ao(p,e).then(e=>{if(!e||A!==t)return;h=e.totalInputTokens,g=e.totalOutputTokens,_=e.estimatedCost??0;let n=e.turns.at(-1);D=no(n),O=n?.completedAt??null,a=w(a,e,null),o=co(e,a.contextPct??0);let i=ia({contextPct:o.contextPct,turnCount:o.turnCount,growthRate:aa(o.contextHistory),model:o.model,isDetailHeavy:!1});a={...a,health:i},r.render(a)})}return}u&&u!==e&&p&&$({type:`FINALIZE_CONVERSATION`,organizationId:p,conversationId:u}).catch(e=>{console.error(`[LCO-ERROR] Failed to finalize conversation:`,e)}),u=e,$({type:`SET_ACTIVE_CONV`,organizationId:p,conversationId:e??null}).catch(()=>{}),a={...m},o=to(),h=0,g=0,_=0,D=0,O=null,k=0,j=0,M=!1,V=[],H=null,s=new Set;let t=++A;r.render(a),r.hideNudge(),q&&=(q.disconnect(),null),oe&&=(oe.disconnect(),null),G=null,K=null,Y.clear(),J&&=(clearTimeout(J),null),it(),e&&ao(p,e).then(e=>{if(!e||A!==t)return;h=e.totalInputTokens,g=e.totalOutputTokens,_=e.estimatedCost??0;let n=e.turns.at(-1);D=no(n),O=n?.completedAt??null,a=w(a,e,null),o=co(e,a.contextPct??0);let i=ia({contextPct:o.contextPct,turnCount:o.turnCount,growthRate:aa(o.contextHistory),model:o.model,isDetailHeavy:!1});a={...a,health:i},r.render(a)})}`navigation`in window&&window.navigation.addEventListener(`navigatesuccess`,Z),window.addEventListener(`popstate`,Z)}var uo={debug:(...e)=>([...e],void 0),log:(...e)=>([...e],void 0),warn:(...e)=>([...e],void 0),error:(...e)=>([...e],void 0)},es=class e extends Event{static EVENT_NAME=ts(`wxt:locationchange`);constructor(t,n){super(e.EVENT_NAME,{}),this.newUrl=t,this.oldUrl=n}};function ts(e){return`${t?.runtime?.id}:claude-ai:${e}`}var ns=typeof globalThis.navigation?.addEventListener==`function`;function rs(e){let t,n=!1;return{run(){n||(n=!0,t=new URL(location.href),ns?globalThis.navigation.addEventListener(`navigate`,e=>{let n=new URL(e.destination.url);n.href!==t.href&&(window.dispatchEvent(new es(n,t)),t=n)},{signal:e.signal}):e.setInterval(()=>{let e=new URL(location.href);e.href!==t.href&&(window.dispatchEvent(new es(e,t)),t=e)},1e3))}}}var is=class e{static SCRIPT_STARTED_MESSAGE_TYPE=ts(`wxt:content-script-started`);id;abortController;locationWatcher=rs(this);constructor(e,t){this.contentScriptName=e,this.options=t,this.id=Math.random().toString(36).slice(2),this.abortController=new AbortController,this.stopOldScripts(),this.listenForNewerScripts()}get signal(){return this.abortController.signal}abort(e){return this.abortController.abort(e)}get isInvalid(){return t.runtime?.id??this.notifyInvalidated(),this.signal.aborted}get isValid(){return!this.isInvalid}onInvalidated(e){return this.signal.addEventListener(`abort`,e),()=>this.signal.removeEventListener(`abort`,e)}block(){return new Promise(()=>{})}setInterval(e,t){let n=setInterval(()=>{this.isValid&&e()},t);return this.onInvalidated(()=>clearInterval(n)),n}setTimeout(e,t){let n=setTimeout(()=>{this.isValid&&e()},t);return this.onInvalidated(()=>clearTimeout(n)),n}requestAnimationFrame(e){let t=requestAnimationFrame((...t)=>{this.isValid&&e(...t)});return this.onInvalidated(()=>cancelAnimationFrame(t)),t}requestIdleCallback(e,t){let n=requestIdleCallback((...t)=>{this.signal.aborted||e(...t)},t);return this.onInvalidated(()=>cancelIdleCallback(n)),n}addEventListener(e,t,n,r){t===`wxt:locationchange`&&this.isValid&&this.locationWatcher.run(),e.addEventListener?.(t.startsWith(`wxt:`)?ts(t):t,n,{...r,signal:this.signal})}notifyInvalidated(){this.abort(`Content script context invalidated`),uo.debug(`Content script "${this.contentScriptName}" context invalidated`)}stopOldScripts(){document.dispatchEvent(new CustomEvent(e.SCRIPT_STARTED_MESSAGE_TYPE,{detail:{contentScriptName:this.contentScriptName,messageId:this.id}})),this.options?.noScriptStartedPostMessage||window.postMessage({type:e.SCRIPT_STARTED_MESSAGE_TYPE,contentScriptName:this.contentScriptName,messageId:this.id},`*`)}verifyScriptStartedEvent(e){let t=e.detail?.contentScriptName===this.contentScriptName,n=e.detail?.messageId===this.id;return t&&!n}listenForNewerScripts(){let t=e=>{e instanceof CustomEvent&&this.verifyScriptStartedEvent(e)&&this.notifyInvalidated()};document.addEventListener(e.SCRIPT_STARTED_MESSAGE_TYPE,t),this.onInvalidated(()=>document.removeEventListener(e.SCRIPT_STARTED_MESSAGE_TYPE,t))}},as={debug:(...e)=>([...e],void 0),log:(...e)=>([...e],void 0),warn:(...e)=>([...e],void 0),error:(...e)=>([...e],void 0)};return(async()=>{try{let{main:e,...t}=ca;return await e(new is(`claude-ai`,t))}catch(e){throw as.error(`The content script "claude-ai" crashed on startup!`,e),e}})()})();
claudeAi;