import React from 'react';
import { createPortal } from 'react-dom';
import { Coins, Check, X } from 'lucide-react';
import {
  useCurrencyStore,
  getActiveExchangeRate,
  type CurrencyCode,
} from '../../store/useCurrencyStore';

export const LanguageCurrencyModal: React.FC = () => {
  const {
    languagePrompt,
    config,
    userCurrency,
    setUserCurrency,
    closeLanguagePrompt,
  } = useCurrencyStore();

  if (!languagePrompt.open || !config.is_currency_enabled) return null;

  const isThaiTarget = languagePrompt.targetLang === 'th';
  const suggestedCurrency: CurrencyCode = isThaiTarget ? 'THB' : 'USD';
  const activeRate = getActiveExchangeRate(config);

  const handleKeepCurrent = () => {
    closeLanguagePrompt();
  };

  const handleSwitchCurrency = () => {
    setUserCurrency(suggestedCurrency);
    closeLanguagePrompt();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[10050] flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={closeLanguagePrompt}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-5 text-left"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="w-11 h-11 rounded-2xl bg-primary-500/10 text-primary-500 flex items-center justify-center flex-shrink-0">
            <Coins size={22} />
          </div>
          <button
            type="button"
            onClick={closeLanguagePrompt}
            aria-label="Close"
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
            {isThaiTarget
              ? 'ต้องการเปลี่ยนสกุลเงินเป็นบาท (฿ THB) ด้วยไหม?'
              : 'Switch currency to USD ($)?'}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {isThaiTarget
              ? `คุณเพิ่งเปลี่ยนภาษาเป็นภาษาไทย ต้องการแสดงราคาเป็นเงินบาท (1 USD = ฿${activeRate.toFixed(2)}) หรือคงสกุลเงินเดิม (${userCurrency}) ไว้?`
              : `You switched the language to English. Would you like to display prices in Standard USD ($) or keep your current currency (${userCurrency})?`}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleKeepCurrent}
            className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-colors"
          >
            {isThaiTarget
              ? `คงสกุลเงินเดิม (${userCurrency})`
              : `Keep Current (${userCurrency})`}
          </button>
          <button
            type="button"
            onClick={handleSwitchCurrency}
            className="flex-1 py-2.5 px-4 rounded-xl text-xs font-black bg-primary-500 hover:bg-primary-600 text-white shadow-lg shadow-primary-500/25 transition-colors flex items-center justify-center gap-1.5"
          >
            <Check size={14} />
            <span>
              {isThaiTarget
                ? 'เปลี่ยนเป็น บาท (฿ THB)'
                : 'Switch to USD ($)'}
            </span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
