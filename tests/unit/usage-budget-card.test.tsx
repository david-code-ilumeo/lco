// @vitest-environment happy-dom
//
// Render tests for the side-panel Usage Budget card. These cover the three
// branches that satisfy GET-20 acceptance criteria directly:
//
//   AC #1 — Enterprise (credit) tab shows monthly spend bar
//   AC #2 — Pro/Personal (session) tab keeps the existing two-bar layout
//   AC #3 — Teams / unrecognized tier shows "Saar can't read..." empty state
//
// The agent layer (lib/usage-budget.ts) tests verify the math, formatting,
// and zone classification. This file verifies the JSX actually renders the
// fields the agent produces — a small typo in the card would otherwise
// regress an acceptance criterion silently.

import { describe, it, expect } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';
import UsageBudgetCard from '../../entrypoints/sidepanel/components/UsageBudgetCard';
import type { UsageBudgetSession, UsageBudgetCredit, UsageBudgetResult } from '../../lib/message-types';
import type { WeeklyEta } from '../../lib/weekly-cap-eta';
import type { SpendTrajectory, TopSpender } from '../../lib/spend-trajectory';

// ── Fixtures ─────────────────────────────────────────────────────────────────

function sessionBudget(overrides: Partial<UsageBudgetSession> = {}): UsageBudgetSession {
    return {
        kind: 'session',
        sessionPct: 22,
        weeklyPct: 14,
        sessionMinutesUntilReset: 73,
        weeklyResetLabel: 'Wed 9:00 AM',
        zone: 'comfortable',
        statusLabel: '22% used; resets in 1h 13m',
        ...overrides,
    };
}

// Anchored on Devanshu's Northeastern Enterprise account (2026-04-23).
function creditBudget(overrides: Partial<UsageBudgetCredit> = {}): UsageBudgetCredit {
    return {
        kind: 'credit',
        monthlyLimitCents: 50000,
        usedCents: 30491,
        utilizationPct: 60.982,
        currency: 'USD',
        resetLabel: 'Resets May 1',
        zone: 'moderate',
        statusLabel: '$304.91 of $500.00 spent',
        ...overrides,
    };
}

// ── Empty states ─────────────────────────────────────────────────────────────

describe('UsageBudgetCard — empty states', () => {
    it('prompts the user to open claude.ai when off-tab and budget is null', () => {
        render(<UsageBudgetCard budget={null} isClaudeTab={false} />);
        expect(screen.getByText('Abra o claude.ai para carregar os dados de uso')).toBeTruthy();
    });

    it('shows the "account type not supported" message when on-tab but budget is null', () => {
        render(<UsageBudgetCard budget={null} isClaudeTab={true} />);
        expect(screen.getByText(/não é possível ler o uso neste tipo de conta/i)).toBeTruthy();
    });

    it('shows the "account type not supported" message on the unsupported variant', () => {
        const unsupported: UsageBudgetResult = { kind: 'unsupported' };
        render(<UsageBudgetCard budget={unsupported} isClaudeTab={true} />);
        expect(screen.getByText(/não é possível ler o uso neste tipo de conta/i)).toBeTruthy();
    });
});

// ── Session variant (Pro / Personal / Max) ───────────────────────────────────
// AC #2: Pro/Personal accounts must see the existing session + weekly layout
// with no regression.

describe('UsageBudgetCard — session variant', () => {
    it('renders the session and weekly bars side by side', () => {
        render(<UsageBudgetCard budget={sessionBudget()} isClaudeTab={true} />);
        expect(screen.getByText('Sessão')).toBeTruthy();
        expect(screen.getByText('Semanal')).toBeTruthy();
    });

    it('shows the agent-provided status label as the primary line', () => {
        const budget = sessionBudget({ statusLabel: '22% used; resets in 1h 13m' });
        render(<UsageBudgetCard budget={budget} isClaudeTab={true} />);
        expect(screen.getByText('22% used; resets in 1h 13m')).toBeTruthy();
    });

    it('shows the rounded session and weekly percentages', () => {
        const budget = sessionBudget({ sessionPct: 22, weeklyPct: 14 });
        render(<UsageBudgetCard budget={budget} isClaudeTab={true} />);
        expect(screen.getByText('22%')).toBeTruthy();
        expect(screen.getByText('14%')).toBeTruthy();
    });

    it('exposes both reset lines (session countdown + weekly label)', () => {
        const budget = sessionBudget({ sessionMinutesUntilReset: 73, weeklyResetLabel: 'Wed 9:00 AM' });
        render(<UsageBudgetCard budget={budget} isClaudeTab={true} />);
        // "73 min" formats to "1h 13m" inside the card.
        expect(screen.getByText(/Sessão reinicia em 1h 13m/)).toBeTruthy();
        expect(screen.getByText(/Semanal reinicia Wed 9:00 AM/)).toBeTruthy();
    });

    it('does not render the Enterprise pill on the session variant', () => {
        render(<UsageBudgetCard budget={sessionBudget()} isClaudeTab={true} />);
        expect(screen.queryByText('Enterprise')).toBeNull();
    });
});

// ── Credit variant (Enterprise) ──────────────────────────────────────────────
// AC #1: Enterprise must see the monthly spend bar with $X of $Y · Resets {date}
// and the correct utilization %, not the "Open claude.ai" prompt.

describe('UsageBudgetCard — credit variant', () => {
    it('shows the "Enterprise" tier pill in the header', () => {
        render(<UsageBudgetCard budget={creditBudget()} isClaudeTab={true} />);
        expect(screen.getByText('Enterprise')).toBeTruthy();
    });

    it('shows the agent-provided spend status label', () => {
        render(<UsageBudgetCard budget={creditBudget()} isClaudeTab={true} />);
        expect(screen.getByText('$304.91 of $500.00 spent')).toBeTruthy();
    });

    it('shows a single Monthly bar (no Session, no Weekly)', () => {
        render(<UsageBudgetCard budget={creditBudget()} isClaudeTab={true} />);
        expect(screen.getByText('Mensal')).toBeTruthy();
        expect(screen.queryByText('Sessão')).toBeNull();
        expect(screen.queryByText('Semanal')).toBeNull();
    });

    it('renders the rounded utilization percentage', () => {
        // 60.982 rounds to 61.
        render(<UsageBudgetCard budget={creditBudget()} isClaudeTab={true} />);
        expect(screen.getByText('61%')).toBeTruthy();
    });

    it('shows the agent-provided reset label', () => {
        render(<UsageBudgetCard budget={creditBudget({ resetLabel: 'Resets May 1' })} isClaudeTab={true} />);
        expect(screen.getByText('Resets May 1')).toBeTruthy();
    });

    it('does not show the "Open claude.ai" prompt when budget is present', () => {
        // Direct regression guard for the original GET-20 bug: Enterprise users
        // saw the empty-state placeholder instead of their actual spend.
        render(<UsageBudgetCard budget={creditBudget()} isClaudeTab={true} />);
        expect(screen.queryByText(/Open claude.ai/)).toBeNull();
    });
});

// ── Weekly ETA (GET-21) ───────────────────────────────────────────────────────
// The ETA line renders under the weekly bar in the session variant only.
// It is hidden when eta is null, absent on credit/unsupported variants.

describe('UsageBudgetCard — weekly ETA', () => {
    const NOW = new Date('2026-04-09T12:00:00.000Z').getTime();
    // ETA is set to 6 hours from NOW so formatEtaLabel produces a deterministic weekday.
    const etaTimestamp = NOW + 6 * 60 * 60 * 1000;

    function makeEta(confidence: WeeklyEta['confidence'] = 'high'): WeeklyEta {
        return { etaTimestamp, hoursRemaining: 6, confidence };
    }

    it('renders the ETA line when eta is non-null on the session variant', () => {
        render(<UsageBudgetCard budget={sessionBudget()} isClaudeTab={true} weeklyEta={makeEta('high')} />);
        expect(screen.getByText(/Neste ritmo/)).toBeTruthy();
    });

    it('does not render the ETA line when eta is null', () => {
        render(<UsageBudgetCard budget={sessionBudget()} isClaudeTab={true} weeklyEta={null} />);
        expect(screen.queryByText(/Neste ritmo/)).toBeNull();
        expect(screen.queryByText(/Estimando/)).toBeNull();
        expect(screen.queryByText(/Limite estimado/)).toBeNull();
    });

    it('does not render the ETA line when weeklyEta prop is omitted', () => {
        render(<UsageBudgetCard budget={sessionBudget()} isClaudeTab={true} />);
        expect(screen.queryByText(/Neste ritmo/)).toBeNull();
    });

    it('shows high confidence copy', () => {
        render(<UsageBudgetCard budget={sessionBudget()} isClaudeTab={true} weeklyEta={makeEta('high')} />);
        expect(screen.getByText(/Neste ritmo, você atingirá o limite semanal em/)).toBeTruthy();
    });

    it('shows medium confidence copy', () => {
        render(<UsageBudgetCard budget={sessionBudget()} isClaudeTab={true} weeklyEta={makeEta('medium')} />);
        expect(screen.getByText(/Limite estimado:/)).toBeTruthy();
        expect(screen.getByText(/A estimativa melhora/)).toBeTruthy();
    });

    it('shows low confidence copy', () => {
        render(<UsageBudgetCard budget={sessionBudget()} isClaudeTab={true} weeklyEta={makeEta('low')} />);
        expect(screen.getByText(/Estimando:/)).toBeTruthy();
        expect(screen.getByText(/Precisamos de mais dados/)).toBeTruthy();
    });

    it('does not render ETA on the credit (Enterprise) variant', () => {
        render(<UsageBudgetCard budget={creditBudget()} isClaudeTab={true} weeklyEta={makeEta('high')} />);
        expect(screen.queryByText(/Neste ritmo/)).toBeNull();
    });
});

// ── Spend trajectory + top spenders (GET-22) ─────────────────────────────────
// The trajectory line and the expandable top-spenders section render on the
// credit variant only. They are absent on session and unsupported variants.

describe('UsageBudgetCard — spend trajectory (credit variant)', () => {
    function makeTrajectory(overrides: Partial<SpendTrajectory> = {}): SpendTrajectory {
        return {
            projectedSpentCents: 31200,
            projectedUtilizationPct: 62.4,
            daysRemaining: 16,
            confidence: 'high',
            ...overrides,
        };
    }

    function makeSpenders(): TopSpender[] {
        return [
            {
                conversationId: 'conv-A',
                totalCostCents: 9412,
                turnCount: 18,
                subject: 'Refactor auth middleware',
            },
            {
                conversationId: 'conv-B',
                totalCostCents: 4280,
                turnCount: 11,
                subject: 'Q2 hiring plan draft',
            },
            {
                conversationId: 'conv-C',
                totalCostCents: 2150,
                turnCount: 6,
                // Subject fallback used by the hook when getConversation returns null.
                subject: 'Untitled conversation',
            },
        ];
    }

    it('renders "Need 7+ days" placeholder when trajectory is null', () => {
        render(
            <UsageBudgetCard
                budget={creditBudget()}
                isClaudeTab={true}
                spendTrajectory={null}
                topSpendConversations={[]}
            />,
        );
        expect(screen.getByText(/Precisamos de 7\+ dias de uso/)).toBeTruthy();
    });

    it('renders high-confidence projection copy with projected and limit amounts', () => {
        render(
            <UsageBudgetCard
                budget={creditBudget()}
                isClaudeTab={true}
                spendTrajectory={makeTrajectory({ confidence: 'high' })}
                topSpendConversations={[]}
            />,
        );
        expect(screen.getByText(/Projeção de \$312\.00 de \$500\.00 até/)).toBeTruthy();
    });

    it('renders medium-confidence copy with the firm-up qualifier', () => {
        render(
            <UsageBudgetCard
                budget={creditBudget()}
                isClaudeTab={true}
                spendTrajectory={makeTrajectory({ confidence: 'medium' })}
                topSpendConversations={[]}
            />,
        );
        expect(screen.getByText(/Fim do mês estimado:/)).toBeTruthy();
        expect(screen.getByText(/A estimativa melhora na próxima semana/)).toBeTruthy();
    });

    it('renders low-confidence copy with the "need more data" hedge', () => {
        render(
            <UsageBudgetCard
                budget={creditBudget()}
                isClaudeTab={true}
                spendTrajectory={makeTrajectory({ confidence: 'low' })}
                topSpendConversations={[]}
            />,
        );
        expect(screen.getByText(/^Estimando:/)).toBeTruthy();
        expect(screen.getByText(/Precisamos de mais dados para maior precisão/)).toBeTruthy();
    });

    it('renders top spenders using the pre-resolved subject on each entry', () => {
        render(
            <UsageBudgetCard
                budget={creditBudget()}
                isClaudeTab={true}
                spendTrajectory={makeTrajectory()}
                topSpendConversations={makeSpenders()}
            />,
        );
        expect(screen.getByText('Principais conversas neste mês')).toBeTruthy();
        expect(screen.getByText('Refactor auth middleware')).toBeTruthy();
        expect(screen.getByText('Q2 hiring plan draft')).toBeTruthy();
        // conv-C carries the fallback subject set by the hook when getConversation
        // returned null, so the card never has to fall back on its own.
        expect(screen.getByText('Untitled conversation')).toBeTruthy();
    });

    it('renders cost and turn count for each spender', () => {
        render(
            <UsageBudgetCard
                budget={creditBudget()}
                isClaudeTab={true}
                spendTrajectory={makeTrajectory()}
                topSpendConversations={makeSpenders()}
            />,
        );
        expect(screen.getByText('$94.12')).toBeTruthy();
        expect(screen.getByText('$42.80')).toBeTruthy();
        expect(screen.getByText('$21.50')).toBeTruthy();
        expect(screen.getByText('18 turnos')).toBeTruthy();
        expect(screen.getByText('11 turnos')).toBeTruthy();
        expect(screen.getByText('6 turnos')).toBeTruthy();
    });

    it('hides the top-spenders section when the list is empty', () => {
        render(
            <UsageBudgetCard
                budget={creditBudget()}
                isClaudeTab={true}
                spendTrajectory={makeTrajectory()}
                topSpendConversations={[]}
            />,
        );
        expect(screen.queryByText('Principais conversas neste mês')).toBeNull();
    });

    it('does not render trajectory copy on the session variant', () => {
        render(
            <UsageBudgetCard
                budget={sessionBudget()}
                isClaudeTab={true}
                spendTrajectory={makeTrajectory()}
                topSpendConversations={makeSpenders()}
            />,
        );
        expect(screen.queryByText(/Projeção de/)).toBeNull();
        expect(screen.queryByText(/Precisamos de 7\+ dias de uso/)).toBeNull();
        expect(screen.queryByText('Principais conversas neste mês')).toBeNull();
    });
});
