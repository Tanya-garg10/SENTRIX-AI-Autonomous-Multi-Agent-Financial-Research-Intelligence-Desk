// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import { ToastContainer, type ToastMessage } from './ToastContainer.tsx';
import { SettingsView } from '../views/SettingsView.tsx';
import { makeCompany, makePortfolio } from '../lib/testFixtures.ts';
import { PortfolioManagerView } from '../views/PortfolioManagerView.tsx';
import type { PaperPortfolioState, UserRiskSettings } from '../types/sentrix.ts';

afterEach(cleanup);

describe('ToastContainer', () => {
  it('renders toast title, detail, and tone icon', () => {
    const toasts: ToastMessage[] = [
      { id: 't1', tone: 'success', title: 'Saved', detail: 'All good' },
      { id: 't2', tone: 'error', title: 'Failed', detail: 'Boom' },
    ];
    render(<ToastContainer toasts={toasts} onDismiss={() => {}} />);
    expect(screen.getByText('Saved')).toBeTruthy();
    expect(screen.getByText('All good')).toBeTruthy();
    expect(screen.getByText('Failed')).toBeTruthy();
    expect(screen.getByText('Boom')).toBeTruthy();
  });

  it('calls onDismiss when the dismiss button is clicked', () => {
    const onDismiss = vi.fn();
    render(
      <ToastContainer
        toasts={[{ id: 't1', tone: 'info', title: 'Hi' }]}
        onDismiss={onDismiss}
      />
    );
    fireEvent.click(screen.getByLabelText('Dismiss notification'));
    expect(onDismiss).toHaveBeenCalledWith('t1');
  });
});

describe('ErrorBoundary', () => {
  it('renders children when there is no error', () => {
    render(
      <ErrorBoundary>
        <div>Healthy content</div>
      </ErrorBoundary>
    );
    expect(screen.getByText('Healthy content')).toBeTruthy();
  });

  it('renders recovery UI when a child throws', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const Broken = () => {
      throw new Error('kaboom');
    };
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>
    );
    expect(screen.getByText('Application Recovery')).toBeTruthy();
    expect(screen.getByText(/kaboom/)).toBeTruthy();
    expect(screen.getByText('Reload Application')).toBeTruthy();
    consoleSpy.mockRestore();
  });
});

const baseSettings: UserRiskSettings = {
  uid: 'guest',
  displayName: 'Guest Analyst',
  email: '',
  maxPositionPct: 25,
  maxSectorPct: 45,
  maxDrawdownPct: 12,
  defaultHorizonWeeks: 4,
};

describe('SettingsView', () => {
  it('renders guardrail form and compliance notes', () => {
    render(
      <SettingsView
        settings={baseSettings}
        datasetSource="DEMO_DATA"
        isSignedIn={false}
        onSaveSettings={async () => {}}
      />
    );
    expect(screen.getByText('Settings & Compliance')).toBeTruthy();
    expect(screen.getByText(/Paper Trading Only/)).toBeTruthy();
    expect(screen.getByText(/Apply Locally/)).toBeTruthy();
  });

  it('clamps out-of-range guardrail values before saving', async () => {
    const onSave = vi.fn(async (_updated: UserRiskSettings) => {});
    render(
      <SettingsView
        settings={baseSettings}
        datasetSource="DEMO_DATA"
        isSignedIn={false}
        onSaveSettings={onSave}
      />
    );
    // maxPositionPct input is the first number input labeled "Max Single Position Limit (%)"
    const inputs = screen.getAllByRole('spinbutton');
    // order: maxPositionPct, maxSectorPct, maxDrawdownPct
    fireEvent.change(inputs[0], { target: { value: '500' } });
    fireEvent.change(inputs[1], { target: { value: '1' } });
    fireEvent.change(inputs[2], { target: { value: '1' } });
    const form = screen.getByText('Apply Locally').closest('form')!;
    fireEvent.submit(form);

    await vi.waitFor(() => expect(onSave).toHaveBeenCalled());
    const saved = onSave.mock.calls[0][0] as UserRiskSettings;
    expect(saved.maxPositionPct).toBe(100);
    expect(saved.maxSectorPct).toBe(10);
    expect(saved.maxDrawdownPct).toBe(2);
  });

  it('surfaces save errors to the user', async () => {
    const onSave = vi.fn(async () => {
      throw new Error('Firestore denied');
    });
    render(
      <SettingsView
        settings={baseSettings}
        datasetSource="DEMO_DATA"
        isSignedIn={true}
        onSaveSettings={onSave}
      />
    );
    fireEvent.click(screen.getByText('Save to Cloud Profile'));
    await vi.waitFor(() => expect(screen.getByText('Firestore denied')).toBeTruthy());
  });
});

describe('PortfolioManagerView', () => {
  const company = makeCompany({ code: 'Company A17', sectorLabel: 'Industrials' });

  it('blocks an allocation that breaches the position guardrail and shows the reason', async () => {
    const onUpdate = vi.fn(async (_updated: PaperPortfolioState) => {});
    const portfolio = makePortfolio();
    render(
      <PortfolioManagerView
        companies={[company]}
        portfolio={portfolio}
        onUpdatePortfolio={onUpdate}
      />
    );
    // default allocAmount is 150000; set amount above 25% of ~1M NAV
    const amountInput = screen.getByLabelText('Simulated Capital Amount');
    fireEvent.change(amountInput, { target: { value: '400000' } });
    fireEvent.click(screen.getByText('Add Paper Position'));

    await vi.waitFor(() =>
      expect(screen.getByText(/Position Limit Guardrail/)).toBeTruthy()
    );
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('allocates a valid paper position and updates cash', async () => {
    const onUpdate = vi.fn(async (_updated: PaperPortfolioState) => {});
    const portfolio = makePortfolio({ cashBalance: 900000 });
    render(
      <PortfolioManagerView
        companies={[company]}
        portfolio={portfolio}
        onUpdatePortfolio={onUpdate}
      />
    );
    const amountInput = screen.getByLabelText('Simulated Capital Amount');
    fireEvent.change(amountInput, { target: { value: '100000' } });
    fireEvent.click(screen.getByText('Add Paper Position'));

    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalled());
    const updated = onUpdate.mock.calls[0][0] as PaperPortfolioState;
    expect(updated.cashBalance).toBeCloseTo(800000);
    expect(updated.positions).toHaveLength(1);
    expect(updated.positions[0].companyCode).toBe('Company A17');
  });

  it('shows empty-state ledger when no positions exist', () => {
    render(
      <PortfolioManagerView
        companies={[company]}
        portfolio={makePortfolio()}
        onUpdatePortfolio={async () => {}}
      />
    );
    expect(screen.getByText(/No simulated paper positions/)).toBeTruthy();
  });
});
