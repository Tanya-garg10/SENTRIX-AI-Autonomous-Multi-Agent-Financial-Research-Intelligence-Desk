import React, { useEffect, useState } from 'react';
import { Check, Save, Shield } from 'lucide-react';
import type { DatasetSourceType, UserRiskSettings } from '../types/sentrix.ts';

interface SettingsViewProps {
  settings: UserRiskSettings;
  datasetSource: DatasetSourceType;
  isSignedIn: boolean;
  onSaveSettings: (updated: UserRiskSettings) => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  datasetSource,
  isSignedIn,
  onSaveSettings,
}) => {
  const [form, setForm] = useState<UserRiskSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    setErrorMsg(null);
    const sanitized: UserRiskSettings = {
      ...form,
      displayName: form.displayName.trim() || 'Analyst',
      maxPositionPct: Math.min(100, Math.max(5, Number(form.maxPositionPct) || 25)),
      maxSectorPct: Math.min(100, Math.max(10, Number(form.maxSectorPct) || 45)),
      maxDrawdownPct: Math.min(100, Math.max(2, Number(form.maxDrawdownPct) || 12)),
      defaultHorizonWeeks: Math.min(52, Math.max(1, Math.round(Number(form.defaultHorizonWeeks) || 4))),
    };
    try {
      await onSaveSettings(sanitized);
      setForm(sanitized);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-7 max-w-4xl">
      <div className="pb-6 border-b border-[#D9D9D0]">
        <p className="text-xs font-support uppercase tracking-[0.14em] text-[#5E6157]">
          Risk Guardrails · Forecast Defaults · Compliance Boundaries
        </p>
        <h1 className="font-serif-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#252821] mt-1">
          Settings & Compliance
        </h1>
      </div>

      <form onSubmit={handleSave} className="editorial-card p-6 sm:p-7 space-y-5">
        <h2 className="font-serif-editorial text-xl font-semibold text-[#252821] pb-3 border-b border-[#D9D9D0]">
          Paper Portfolio Risk Guardrails & Forecast Horizon
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-support text-[#5E6157] mb-1">
              Analyst Display Name
            </label>
            <input
              type="text"
              value={form.displayName}
              onChange={(e) => setForm({ ...form, displayName: e.target.value })}
              maxLength={120}
              className="w-full px-3 py-2 rounded-[10px] bg-[#F5F3EC] border border-[#D9D9D0] text-sm text-[#252821] focus:outline-none focus:border-[#687A52]"
            />
          </div>

          <div>
            <label className="block text-xs font-support text-[#5E6157] mb-1">
              Default Forecast Horizon (Weeks)
            </label>
            <select
              value={form.defaultHorizonWeeks}
              onChange={(e) => setForm({ ...form, defaultHorizonWeeks: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-[10px] bg-[#F5F3EC] border border-[#D9D9D0] text-sm font-mono text-[#252821] focus:outline-none focus:border-[#687A52]"
            >
              <option value={2}>2 Weeks</option>
              <option value={4}>4 Weeks</option>
              <option value={8}>8 Weeks</option>
              <option value={12}>12 Weeks</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-support text-[#5E6157] mb-1">
              Max Single Position Limit (%)
            </label>
            <input
              type="number"
              min={5}
              max={100}
              value={Number.isFinite(form.maxPositionPct) ? form.maxPositionPct : ''}
              onChange={(e) =>
                setForm({ ...form, maxPositionPct: e.target.value === '' ? 0 : Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-[10px] bg-[#F5F3EC] border border-[#D9D9D0] text-sm font-mono text-[#252821] focus:outline-none focus:border-[#687A52]"
            />
          </div>

          <div>
            <label className="block text-xs font-support text-[#5E6157] mb-1">
              Max Sector Exposure Limit (%)
            </label>
            <input
              type="number"
              min={10}
              max={100}
              value={Number.isFinite(form.maxSectorPct) ? form.maxSectorPct : ''}
              onChange={(e) =>
                setForm({ ...form, maxSectorPct: e.target.value === '' ? 0 : Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-[10px] bg-[#F5F3EC] border border-[#D9D9D0] text-sm font-mono text-[#252821] focus:outline-none focus:border-[#687A52]"
            />
          </div>

          <div>
            <label className="block text-xs font-support text-[#5E6157] mb-1">
              Drawdown Alert Threshold (%)
            </label>
            <input
              type="number"
              min={2}
              max={100}
              value={Number.isFinite(form.maxDrawdownPct) ? form.maxDrawdownPct : ''}
              onChange={(e) =>
                setForm({ ...form, maxDrawdownPct: e.target.value === '' ? 0 : Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-[10px] bg-[#F5F3EC] border border-[#D9D9D0] text-sm font-mono text-[#252821] focus:outline-none focus:border-[#687A52]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-[#687A52] text-[#FFFFFF] text-sm font-medium hover:bg-[#687A52]/90 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : isSignedIn ? 'Save to Cloud Profile' : 'Apply Locally'}
          </button>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#687A52]">
              <Check className="w-3.5 h-3.5" />
              Settings updated
            </span>
          )}
          {errorMsg && <span className="text-xs text-[#A35241]">{errorMsg}</span>}
        </div>
      </form>

      {/* Compliance Card */}
      <div className="editorial-card p-6 sm:p-7 space-y-3.5">
        <div className="flex items-center gap-2 text-[#687A52] pb-3 border-b border-[#D9D9D0]">
          <Shield className="w-4 h-4" />
          <h2 className="font-serif-editorial text-xl font-semibold text-[#252821]">
            Platform Safeguards & Compliance
          </h2>
        </div>
        <ul className="space-y-2.5 text-xs font-support text-[#5E6157] leading-relaxed">
          <li>
            — <span className="text-[#252821] font-medium">Active Dataset Source:</span>{' '}
            <span className="font-mono text-[#687A52]">{datasetSource}</span> (seeded demo records explicitly labeled as DEMO DATA).
          </li>
          <li>
            — <span className="text-[#252821] font-medium">Strict Anonymity:</span> Agents analyse only dataset codes (e.g. Company A17) and never de-anonymise issuers or fetch external market prices.
          </li>
          <li>
            — <span className="text-[#252821] font-medium">Untrusted Data Isolation:</span> Uploaded files and live shock feed items are screened by deterministic injection filters and sandboxed inside untrusted XML blocks.
          </li>
          <li>
            — <span className="text-[#252821] font-medium">Paper Trading Only:</span> All portfolio capital allocations, PnL, and stress tests are simulated educational exercises with zero real-money execution.
          </li>
        </ul>
      </div>
    </div>
  );
};
