// entrypoints/sidepanel/components/SettingsDrawer.tsx
// User preferences live behind the gear icon in the header. Renders as a
// native <dialog> so we get focus trap, Escape-to-close, and inert backdrop
// for free. Two settings ship in this PR: theme and density. Notification
// thresholds, currency, and other coaching-flavored preferences land
// alongside their feature commits in GET-21 / GET-22 / GET-28.

import React, { useEffect, useRef, useState } from 'react';
import { useSettings, type ThemeChoice, type DensityChoice } from '../hooks/useSettings';
import {
    CUSTOM_PRICING_STORAGE_KEY,
    setCustomPricing,
    type ModelPricing,
} from '../../../lib/pricing';

interface Props {
    open: boolean;
    onClose: () => void;
}

/**
 * Theme swatches rendered as a radiogroup. Order is intentional:
 *   system -> dawn -> dusk -> void
 * mirrors a brightness gradient from "follow OS" through light to true black.
 */
const THEMES: { id: ThemeChoice; label: string; description: string; previewClass: string }[] = [
    { id: 'system', label: 'sistema', description: 'Seguir o sistema', previewClass: 'lco-swatch-preview--system' },
    { id: 'dawn',   label: 'claro',   description: 'Claro suave',      previewClass: 'lco-swatch-preview--dawn'   },
    { id: 'dusk',   label: 'escuro',  description: 'Escuro padrão',    previewClass: 'lco-swatch-preview--dusk'   },
    { id: 'void',   label: 'preto',   description: 'Preto OLED',       previewClass: 'lco-swatch-preview--void'   },
];

const DENSITIES: { id: DensityChoice; label: string; description: string }[] = [
    { id: 'comfortable', label: 'confortável', description: 'Mais espaçamento' },
    { id: 'compact',     label: 'compacto',    description: 'Linhas mais juntas' },
];

export default function SettingsDrawer({ open, onClose }: Props): React.ReactElement | null {
    const { settings, set, ready } = useSettings();
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [customModels, setCustomModels] = useState<Record<string, ModelPricing>>({});
    const [modelId, setModelId] = useState('');
    const [inputPerM, setInputPerM] = useState('3');
    const [outputPerM, setOutputPerM] = useState('15');
    const [contextK, setContextK] = useState('1000');

    useEffect(() => {
        chrome.storage.local.get(CUSTOM_PRICING_STORAGE_KEY)
            .then((data) => {
                const raw = data[CUSTOM_PRICING_STORAGE_KEY];
                if (raw && typeof raw === 'object') {
                    const parsed = raw as Record<string, ModelPricing>;
                    setCustomModels(parsed);
                    setCustomPricing(parsed);
                }
            })
            .catch(() => {});
    }, []);

    const persistCustomModels = (next: Record<string, ModelPricing>) => {
        setCustomModels(next);
        setCustomPricing(next);
        chrome.storage.local.set({ [CUSTOM_PRICING_STORAGE_KEY]: next }).catch(() => {});
    };

    const handleAddCustomModel = (e: React.FormEvent) => {
        e.preventDefault();
        const key = modelId.trim().toLowerCase();
        const inRate = Number(inputPerM);
        const outRate = Number(outputPerM);
        const ctxWindow = Math.round(Number(contextK) * 1000);
        if (!key || !Number.isFinite(inRate) || !Number.isFinite(outRate) || inRate < 0 || outRate < 0 || !Number.isFinite(ctxWindow) || ctxWindow <= 0) {
            return;
        }
        const entry: ModelPricing = {
            inputCostPerToken: inRate / 1_000_000,
            outputCostPerToken: outRate / 1_000_000,
            cacheWriteCostPerToken: (inRate * 1.25) / 1_000_000,
            cacheReadCostPerToken: (inRate * 0.1) / 1_000_000,
            contextWindow: ctxWindow,
        };
        persistCustomModels({ ...customModels, [key]: entry });
        setModelId('');
    };

    const handleRemoveCustomModel = (key: string) => {
        const next = { ...customModels };
        delete next[key];
        persistCustomModels(next);
    };

    // Show / hide the dialog imperatively so the browser handles focus trap
    // and modal semantics. showModal() throws if already open; we guard by
    // reading the current state.
    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (open && !dialog.open) {
            dialog.showModal();
        } else if (!open && dialog.open) {
            dialog.close();
        }
    }, [open]);

    if (!ready) return null;

    return (
        <dialog
            ref={dialogRef}
            className="lco-settings"
            onClose={onClose}
            aria-label="Configurações"
        >
            <header className="lco-settings-head">
                <span className="lco-settings-title lco-section">configurações</span>
                <button
                    className="lco-settings-close"
                    onClick={onClose}
                    aria-label="Fechar configurações"
                    type="button"
                >
                    {'✕'}
                </button>
            </header>

            <div className="lco-settings-body">
                <section className="lco-settings-block">
                    <span className="lco-label" id="lco-theme-label">tema</span>
                    <div
                        className="lco-swatches"
                        role="radiogroup"
                        aria-labelledby="lco-theme-label"
                    >
                        {THEMES.map((theme) => {
                            const selected = settings.theme === theme.id;
                            return (
                                <button
                                    key={theme.id}
                                    role="radio"
                                    aria-checked={selected}
                                    className={`lco-swatch ${selected ? 'lco-swatch--on' : ''}`}
                                    onClick={() => set({ theme: theme.id })}
                                    type="button"
                                >
                                    <span className={`lco-swatch-preview ${theme.previewClass}`} aria-hidden="true" />
                                    <span className="lco-swatch-label">{theme.label}</span>
                                    <span className="lco-swatch-desc">{theme.description}</span>
                                </button>
                            );
                        })}
                    </div>
                </section>

                <section className="lco-settings-block">
                    <span className="lco-label" id="lco-density-label">densidade</span>
                    <div
                        className="lco-density-options"
                        role="radiogroup"
                        aria-labelledby="lco-density-label"
                    >
                        {DENSITIES.map((d) => {
                            const selected = settings.density === d.id;
                            return (
                                <button
                                    key={d.id}
                                    role="radio"
                                    aria-checked={selected}
                                    className={`lco-density-option ${selected ? 'lco-density-option--on' : ''}`}
                                    onClick={() => set({ density: d.id })}
                                    type="button"
                                >
                                    <span className="lco-density-label-text">{d.label}</span>
                                    <span className="lco-density-desc">{d.description}</span>
                                </button>
                            );
                        })}
                    </div>
                </section>
                <section className="lco-settings-block">
                    <span className="lco-label" id="lco-custom-pricing-label">preço personalizado por modelo ($/1M)</span>
                    <form className="lco-pricing-form" onSubmit={handleAddCustomModel} aria-labelledby="lco-custom-pricing-label">
                        <input
                            type="text"
                            className="lco-pricing-input"
                            placeholder="claude-opus-4-8"
                            value={modelId}
                            onChange={(e) => setModelId(e.target.value)}
                            aria-label="ID do modelo"
                        />
                        <div className="lco-pricing-row">
                            <input
                                type="number"
                                step="any"
                                min="0"
                                className="lco-pricing-input"
                                placeholder="Ent $/M"
                                value={inputPerM}
                                onChange={(e) => setInputPerM(e.target.value)}
                                aria-label="Entrada USD por 1M tokens"
                            />
                            <input
                                type="number"
                                step="any"
                                min="0"
                                className="lco-pricing-input"
                                placeholder="Saí $/M"
                                value={outputPerM}
                                onChange={(e) => setOutputPerM(e.target.value)}
                                aria-label="Saída USD por 1M tokens"
                            />
                            <input
                                type="number"
                                step="1"
                                min="1"
                                className="lco-pricing-input"
                                placeholder="Ctx K"
                                value={contextK}
                                onChange={(e) => setContextK(e.target.value)}
                                aria-label="Janela de contexto em milhares"
                            />
                        </div>
                        <button type="submit" className="lco-pricing-add">Salvar preço</button>
                    </form>
                    {Object.keys(customModels).length > 0 && (
                        <ul className="lco-pricing-list">
                            {Object.entries(customModels).map(([key, p]) => (
                                <li key={key} className="lco-pricing-item">
                                    <span>
                                        <strong>{key}</strong> · ${(p.inputCostPerToken * 1e6).toFixed(2)}/${(p.outputCostPerToken * 1e6).toFixed(2)} · {Math.round(p.contextWindow / 1000)}K
                                    </span>
                                    <button
                                        type="button"
                                        className="lco-pricing-remove"
                                        onClick={() => handleRemoveCustomModel(key)}
                                        aria-label={`Remover ${key}`}
                                    >
                                        ✕
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
        </dialog>
    );
}
