import React, { useState, useEffect } from 'react';
import {
  Coins,
  RefreshCcw,
  Save,
  ToggleLeft,
  ToggleRight,
  Globe,
  Sliders,
  Loader2,
  CheckCircle2,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { format } from 'date-fns';
import {
  useCurrencyStore,
  getActiveExchangeRate,
  type RateMode,
} from '../../../../store/useCurrencyStore';
import { logAdminAction } from '../../../../lib/auditLog';

export const CurrencyManagement: React.FC = () => {
  const { i18n } = useTranslation();
  const isThai = i18n.language?.toLowerCase().startsWith('th');

  const {
    config,
    configLoaded,
    syncingLiveRate,
    loadCurrencyConfig,
    saveCurrencyConfig,
    refreshLiveRate,
  } = useCurrencyStore();

  const [manualRateDraft, setManualRateDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const manualRateInput = manualRateDraft ?? String(config.manual_rate);

  useEffect(() => {
    if (!configLoaded) {
      void loadCurrencyConfig();
    }
  }, [configLoaded, loadCurrencyConfig]);

  const activeRate = getActiveExchangeRate(config);

  const handleToggleEnabled = async () => {
    const nextEnabled = !config.is_currency_enabled;
    setSaving(true);
    try {
      await saveCurrencyConfig({ is_currency_enabled: nextEnabled });
      await logAdminAction('update_currency_settings', 'settings', 'currency_settings', 'Currency Settings', {
        is_currency_enabled: nextEnabled,
      });
      toast.success(
        nextEnabled
          ? isThai ? 'เปิดใช้งานการแปลงสกุลเงินแล้ว' : 'Currency conversion enabled'
          : isThai ? 'ปิดการแปลงสกุลเงิน (แสดงราคา USD มาตรฐาน)' : 'Currency conversion disabled (Standard USD)'
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update setting');
    } finally {
      setSaving(false);
    }
  };

  const handleSelectMode = async (mode: RateMode) => {
    if (config.rate_mode === mode) return;
    setSaving(true);
    try {
      await saveCurrencyConfig({ rate_mode: mode });
      if (mode === 'live') {
        await refreshLiveRate(true);
      }
      await logAdminAction('update_currency_settings', 'settings', 'currency_settings', 'Currency Settings', {
        rate_mode: mode,
      });
      toast.success(
        mode === 'live'
          ? isThai ? 'เปลี่ยนเป็นอัตราแลกเปลี่ยนเรียลไทม์แล้ว' : 'Switched to Live Exchange Rate'
          : isThai ? 'เปลี่ยนเป็นอัตราแลกเปลี่ยนกำหนดเองแล้ว' : 'Switched to Manual Fixed Rate'
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to switch rate mode');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveManualRate = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(manualRateInput);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      toast.error(isThai ? 'กรุณากรอกอัตราแลกเปลี่ยนที่ถูกต้อง' : 'Please enter a valid positive exchange rate');
      return;
    }

    setSaving(true);
    try {
      await saveCurrencyConfig({ manual_rate: parsed, rate_mode: 'manual' });
      setManualRateDraft(null);
      await logAdminAction('update_currency_settings', 'settings', 'currency_settings', 'Currency Settings', {
        manual_rate: parsed,
        rate_mode: 'manual',
      });
      toast.success(
        isThai ? `บันทึกอัตราคงที่ 1 USD = ฿${parsed} เรียบร้อยแล้ว` : `Saved fixed rate: 1 USD = ฿${parsed}`
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save manual rate');
    } finally {
      setSaving(false);
    }
  };

  const handleRefreshLive = async () => {
    const rate = await refreshLiveRate(true);
    if (rate) {
      toast.success(
        isThai ? `อัปเดตเรทล่าสุด: 1 USD = ฿${rate}` : `Live rate updated: 1 USD = ฿${rate}`
      );
    } else {
      toast.error(
        isThai ? 'ไม่สามารถดึงเรทสดได้ กำลังใช้อัตราสำรอง' : 'Unable to fetch live rate; using cached/fallback rate'
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="bg-white dark:bg-[#0F1116] p-6 rounded-3xl border border-slate-200 dark:border-white/5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-primary-500/10 text-primary-500 flex items-center justify-center flex-shrink-0">
            <Coins size={24} />
          </div>
          <div>
            <h2 className="text-xl font-black uppercase tracking-tight text-slate-900 dark:text-white">
              {isThai ? 'จัดการสกุลเงินและอัตราแลกเปลี่ยน' : 'Currency & Exchange Rate'}
            </h2>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">
              {isThai
                ? 'ฐานข้อมูลยังคงเก็บเป็น USD ($) และแปลงแสดงผลตามเรทที่กำหนด'
                : 'Underlying database values stay in USD ($); storefront converts dynamically for display.'}
            </p>
          </div>
        </div>

        {/* Master Enable Toggle */}
        <button
          type="button"
          disabled={saving}
          onClick={handleToggleEnabled}
          className={`flex items-center gap-2.5 px-4 py-2.5 rounded-2xl border text-xs font-black uppercase tracking-wider transition-all flex-shrink-0 ${
            config.is_currency_enabled
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
              : 'bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-500'
          }`}
        >
          {config.is_currency_enabled ? (
            <ToggleRight size={22} className="text-emerald-500" />
          ) : (
            <ToggleLeft size={22} className="text-slate-400" />
          )}
          <span>
            {config.is_currency_enabled
              ? isThai ? 'เปิดการแปลงสกุลเงิน' : 'Conversion Enabled'
              : isThai ? 'โหมด USD มาตรฐาน' : 'Standard USD Only'}
          </span>
        </button>
      </div>

      {/* Rate Source Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Live Rate Card */}
        <div
          onClick={() => handleSelectMode('live')}
          className={`cursor-pointer bg-white dark:bg-[#0F1116] p-6 rounded-3xl border transition-all space-y-5 ${
            config.rate_mode === 'live'
              ? 'border-primary-500 ring-2 ring-primary-500/20 shadow-lg'
              : 'border-slate-200 dark:border-white/5 hover:border-primary-500/40'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-sky-500/10 text-sky-500 flex items-center justify-center flex-shrink-0">
                <Globe size={20} />
              </div>
              <div>
                <h3 className="text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white">
                  {isThai ? 'อัตราแลกเปลี่ยนเรียลไทม์ (Live Rate)' : 'Live Exchange Rate'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isThai ? 'ดึงเรท USD → THB อัตโนมัติพร้อมแคชป้องกันการจำกัดคำขอ' : 'Auto-synced USD → THB rate with safe caching & fallback.'}
                </p>
              </div>
            </div>

            {config.rate_mode === 'live' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary-500/10 text-primary-500 text-[10px] font-black uppercase tracking-wider flex-shrink-0">
                <CheckCircle2 size={12} />
                {isThai ? 'กำลังใช้งาน' : 'Active'}
              </span>
            )}
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/5 flex items-center justify-between gap-4">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                {isThai ? 'เรทเรียลไทม์ล่าสุด' : 'Cached Live Rate'}
              </p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
                1 USD = ฿{config.cached_live_rate.toFixed(4)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5">
                <Clock size={12} />
                <span>
                  {config.last_synced_at
                    ? `${isThai ? 'อัปเดตล่าสุด:' : 'Last synced:'} ${format(new Date(config.last_synced_at), 'MMM d, yyyy HH:mm')}`
                    : isThai ? 'ยังไม่ได้ซิงค์ (ใช้ค่าเริ่มต้น)' : 'Not synced yet (using fallback)'}
                </span>
              </p>
            </div>

            <button
              type="button"
              disabled={syncingLiveRate}
              onClick={(e) => {
                e.stopPropagation();
                void handleRefreshLive();
              }}
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold shadow-md shadow-sky-500/20 transition-all disabled:opacity-60 flex-shrink-0"
            >
              {syncingLiveRate ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <RefreshCcw size={14} />
              )}
              <span>{isThai ? 'รีเฟรชเรทสด' : 'Refresh Live Rate'}</span>
            </button>
          </div>
        </div>

        {/* Manual Fixed Rate Card */}
        <div
          onClick={() => handleSelectMode('manual')}
          className={`cursor-pointer bg-white dark:bg-[#0F1116] p-6 rounded-3xl border transition-all space-y-5 ${
            config.rate_mode === 'manual'
              ? 'border-primary-500 ring-2 ring-primary-500/20 shadow-lg'
              : 'border-slate-200 dark:border-white/5 hover:border-primary-500/40'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center flex-shrink-0">
                <Sliders size={20} />
              </div>
              <div>
                <h3 className="text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white">
                  {isThai ? 'อัตราแลกเปลี่ยนคงที่ (Manual Fixed)' : 'Manual Fixed Rate'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isThai ? 'กำหนดเรท USD → THB คงที่ด้วยตนเอง' : 'Set a custom fixed USD → THB conversion rate.'}
                </p>
              </div>
            </div>

            {config.rate_mode === 'manual' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary-500/10 text-primary-500 text-[10px] font-black uppercase tracking-wider flex-shrink-0">
                <CheckCircle2 size={12} />
                {isThai ? 'กำลังใช้งาน' : 'Active'}
              </span>
            )}
          </div>

          <form
            onSubmit={handleSaveManualRate}
            onClick={(e) => e.stopPropagation()}
            className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/5"
          >
            <div className="flex-1 min-w-0">
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1.5">
                {isThai ? 'อัตราแลกเปลี่ยน (THB ต่อ 1 USD)' : 'Fixed Rate (THB per 1 USD)'}
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-black text-slate-400">
                  ฿
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={manualRateInput}
                  onChange={(e) => setManualRateDraft(e.target.value)}
                  className="w-full pl-8 pr-4 py-2.5 rounded-xl bg-white dark:bg-[#0A0C10] border border-slate-200 dark:border-white/10 text-sm font-black text-slate-900 dark:text-white outline-none focus:border-primary-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-primary-500 hover:bg-primary-600 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-primary-500/20 transition-all disabled:opacity-60 flex-shrink-0"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              <span>{isThai ? 'บันทึกเรทคงที่' : 'Save Rate'}</span>
            </button>
          </form>
        </div>
      </div>

      {/* Live Preview Banner */}
      <div className="bg-white dark:bg-[#0F1116] p-6 rounded-3xl border border-slate-200 dark:border-white/5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-primary-500">
            {isThai ? 'ตัวอย่างการแสดงผลหน้าร้าน' : 'Storefront Conversion Preview'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {config.is_currency_enabled
              ? isThai
                ? `กำลังใช้โหมด ${config.rate_mode === 'live' ? 'เรทเรียลไทม์' : 'เรทกำหนดเอง'} (1 USD = ฿${activeRate.toFixed(2)})`
                : `Active ${config.rate_mode === 'live' ? 'Live' : 'Manual'} Rate: 1 USD = ฿${activeRate.toFixed(2)}`
              : isThai
                ? 'การแปลงสกุลเงินถูกปิดไว้ — ผู้ใช้ทุกคนจะเห็นราคาเป็น USD ($) มาตรฐาน'
                : 'Currency switching is disabled — all users see Standard USD ($).'}
          </p>
        </div>

        <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/5">
          <div className="text-right">
            <span className="block text-[9px] font-bold uppercase text-slate-400">DB (USD)</span>
            <span className="text-base font-black text-slate-900 dark:text-white">$100.00</span>
          </div>
          <ArrowRight size={16} className="text-primary-500" />
          <div>
            <span className="block text-[9px] font-bold uppercase text-slate-400">
              {config.is_currency_enabled ? 'THB Display' : 'Standard USD'}
            </span>
            <span className="text-base font-black text-primary-500">
              {config.is_currency_enabled
                ? `฿${(100 * activeRate).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                : '$100.00'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
