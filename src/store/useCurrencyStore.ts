import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { supabase } from '../lib/supabase';

export type CurrencyCode = 'USD' | 'THB';
export type RateMode = 'live' | 'manual';

export interface CurrencyConfig {
  is_currency_enabled: boolean;
  rate_mode: RateMode;
  manual_rate: number;
  cached_live_rate: number;
  last_synced_at: string | null;
}

export const DEFAULT_CURRENCY_CONFIG: CurrencyConfig = {
  is_currency_enabled: true,
  rate_mode: 'live',
  manual_rate: 34.5,
  cached_live_rate: 34.5,
  last_synced_at: null,
};

const CURRENCY_SETTING_KEY = 'currency_settings';
const LIVE_STALE_MS = 30 * 60 * 1000; // 30 minutes

interface LanguagePromptState {
  open: boolean;
  targetLang: 'th' | 'en';
}

interface CurrencyStoreState {
  config: CurrencyConfig;
  userCurrency: CurrencyCode;
  configLoaded: boolean;
  syncingLiveRate: boolean;
  languagePrompt: LanguagePromptState;
  setUserCurrency: (currency: CurrencyCode) => void;
  loadCurrencyConfig: () => Promise<void>;
  saveCurrencyConfig: (next: Partial<CurrencyConfig>) => Promise<void>;
  refreshLiveRate: (force?: boolean) => Promise<number | null>;
  openLanguagePrompt: (targetLang: 'th' | 'en') => void;
  closeLanguagePrompt: () => void;
  subscribeRealtime: () => () => void;
}

async function fetchExternalUsdToThbRate(): Promise<number | null> {
  // Primary: Frankfurter API (ECB rates, no key required)
  try {
    const res = await fetch('https://api.frankfurter.app/latest?from=USD&to=THB');
    if (res.ok) {
      const json = await res.json();
      const rate = Number(json?.rates?.THB);
      if (Number.isFinite(rate) && rate > 0) return Number(rate.toFixed(4));
    }
  } catch {
    // try fallback
  }

  // Fallback: Open ExchangeRate API
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD');
    if (res.ok) {
      const json = await res.json();
      const rate = Number(json?.rates?.THB);
      if (Number.isFinite(rate) && rate > 0) return Number(rate.toFixed(4));
    }
  } catch {
    // offline or blocked
  }

  return null;
}

function parseCurrencyConfig(raw: unknown): CurrencyConfig {
  if (!raw || typeof raw !== 'string') return DEFAULT_CURRENCY_CONFIG;
  try {
    const parsed = JSON.parse(raw) as Partial<CurrencyConfig>;
    return {
      is_currency_enabled:
        typeof parsed.is_currency_enabled === 'boolean'
          ? parsed.is_currency_enabled
          : DEFAULT_CURRENCY_CONFIG.is_currency_enabled,
      rate_mode: parsed.rate_mode === 'manual' ? 'manual' : 'live',
      manual_rate:
        Number.isFinite(Number(parsed.manual_rate)) && Number(parsed.manual_rate) > 0
          ? Number(parsed.manual_rate)
          : DEFAULT_CURRENCY_CONFIG.manual_rate,
      cached_live_rate:
        Number.isFinite(Number(parsed.cached_live_rate)) && Number(parsed.cached_live_rate) > 0
          ? Number(parsed.cached_live_rate)
          : DEFAULT_CURRENCY_CONFIG.cached_live_rate,
      last_synced_at: typeof parsed.last_synced_at === 'string' ? parsed.last_synced_at : null,
    };
  } catch {
    return DEFAULT_CURRENCY_CONFIG;
  }
}

export const useCurrencyStore = create<CurrencyStoreState>()(
  persist(
    (set, get) => ({
      config: DEFAULT_CURRENCY_CONFIG,
      userCurrency: 'USD',
      configLoaded: false,
      syncingLiveRate: false,
      languagePrompt: { open: false, targetLang: 'en' },

      setUserCurrency: (currency) => set({ userCurrency: currency }),

      loadCurrencyConfig: async () => {
        try {
          const { data, error } = await supabase
            .from('site_settings')
            .select('value')
            .eq('key', CURRENCY_SETTING_KEY)
            .maybeSingle();

          if (error) throw error;
          const config = parseCurrencyConfig(data?.value);
          set({ config, configLoaded: true });

          // Auto-refresh live rate in background if in live mode and stale
          if (config.rate_mode === 'live') {
            const last = config.last_synced_at ? new Date(config.last_synced_at).getTime() : 0;
            if (!last || Date.now() - last > LIVE_STALE_MS) {
              void get().refreshLiveRate(false);
            }
          }
        } catch (err) {
          console.warn('Failed to load currency config:', err);
          set({ configLoaded: true });
        }
      },

      saveCurrencyConfig: async (partial) => {
        const next: CurrencyConfig = { ...get().config, ...partial };
        set({ config: next });

        const { error } = await supabase.from('site_settings').upsert(
          {
            key: CURRENCY_SETTING_KEY,
            value: JSON.stringify(next),
            description: 'Storefront currency conversion & USD/THB exchange rate settings',
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'key' }
        );

        if (error) throw error;
      },

      refreshLiveRate: async (force = false) => {
        const current = get().config;
        if (!force && current.last_synced_at) {
          const elapsed = Date.now() - new Date(current.last_synced_at).getTime();
          if (elapsed < LIVE_STALE_MS) {
            return current.cached_live_rate;
          }
        }

        set({ syncingLiveRate: true });
        try {
          const liveRate = await fetchExternalUsdToThbRate();
          if (!liveRate) return null;

          const nowIso = new Date().toISOString();
          const next: CurrencyConfig = {
            ...get().config,
            cached_live_rate: liveRate,
            last_synced_at: nowIso,
          };
          set({ config: next });

          // Best-effort persist to site_settings (succeeds for admins; harmlessly ignored for regular users)
          try {
            await supabase.from('site_settings').upsert(
              {
                key: CURRENCY_SETTING_KEY,
                value: JSON.stringify(next),
                description: 'Storefront currency conversion & USD/THB exchange rate settings',
                updated_at: nowIso,
              },
              { onConflict: 'key' }
            );
          } catch {
            // non-admin users cannot write site_settings; in-memory rate still updates
          }

          return liveRate;
        } finally {
          set({ syncingLiveRate: false });
        }
      },

      openLanguagePrompt: (targetLang) =>
        set({ languagePrompt: { open: true, targetLang } }),

      closeLanguagePrompt: () =>
        set((s) => ({ languagePrompt: { ...s.languagePrompt, open: false } })),

      subscribeRealtime: () => {
        const channel = supabase
          .channel(`currency-settings-${Math.random().toString(36).slice(2, 7)}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'site_settings',
              filter: `key=eq.${CURRENCY_SETTING_KEY}`,
            },
            (payload) => {
              const row = payload.new as { value?: string } | undefined;
              if (row?.value) {
                set({ config: parseCurrencyConfig(row.value), configLoaded: true });
              }
            }
          )
          .subscribe();

        return () => {
          supabase.removeChannel(channel);
        };
      },
    }),
    {
      name: 'snapbuy-currency-storage',
      partialize: (state) => ({ userCurrency: state.userCurrency }),
    }
  )
);

export function getActiveExchangeRate(config: CurrencyConfig): number {
  const rate = config.rate_mode === 'manual' ? config.manual_rate : config.cached_live_rate;
  return Number.isFinite(rate) && rate > 0 ? rate : DEFAULT_CURRENCY_CONFIG.manual_rate;
}

export function getEffectiveCurrency(config: CurrencyConfig, userCurrency: CurrencyCode): CurrencyCode {
  if (!config.is_currency_enabled) return 'USD';
  return userCurrency;
}

export interface FormatCurrencyOptions {
  decimals?: number;
  forceUsd?: boolean;
}

export function formatCurrency(
  usdAmount: number | string | null | undefined,
  options: FormatCurrencyOptions = {}
): string {
  const numeric = Number(usdAmount ?? 0);
  const safeUsd = Number.isFinite(numeric) ? numeric : 0;
  const { config, userCurrency } = useCurrencyStore.getState();

  const targetCurrency: CurrencyCode = options.forceUsd
    ? 'USD'
    : getEffectiveCurrency(config, userCurrency);

  const decimals = options.decimals ?? 2;

  if (targetCurrency === 'THB') {
    const rate = getActiveExchangeRate(config);
    const thbAmount = safeUsd * rate;
    return `฿${thbAmount.toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}`;
  }

  return `$${safeUsd.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function useFormatCurrency() {
  const config = useCurrencyStore((s) => s.config);
  const userCurrency = useCurrencyStore((s) => s.userCurrency);

  const effectiveCurrency = getEffectiveCurrency(config, userCurrency);
  const activeRate = getActiveExchangeRate(config);

  const format = (
    usdAmount: number | string | null | undefined,
    options: FormatCurrencyOptions = {}
  ): string => {
    const numeric = Number(usdAmount ?? 0);
    const safeUsd = Number.isFinite(numeric) ? numeric : 0;
    const targetCurrency: CurrencyCode = options.forceUsd ? 'USD' : effectiveCurrency;
    const decimals = options.decimals ?? 2;

    if (targetCurrency === 'THB') {
      const thbAmount = safeUsd * activeRate;
      return `฿${thbAmount.toLocaleString('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })}`;
    }

    return `$${safeUsd.toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}`;
  };

  return {
    formatCurrency: format,
    effectiveCurrency,
    activeRate,
    isCurrencyEnabled: config.is_currency_enabled,
    config,
    userCurrency,
  };
}
