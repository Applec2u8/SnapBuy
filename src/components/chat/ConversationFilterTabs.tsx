import React from 'react';
import { Inbox, Archive } from 'lucide-react';

export type ChatFilterTab = 'active' | 'archived';

interface ConversationFilterTabsProps {
  activeTab: ChatFilterTab;
  onChange: (tab: ChatFilterTab) => void;
  activeCount: number;
  archivedCount: number;
  archivedUnreadCount?: number;
  compact?: boolean;
}

export const ConversationFilterTabs: React.FC<ConversationFilterTabsProps> = ({
  activeTab,
  onChange,
  activeCount,
  archivedCount,
  archivedUnreadCount = 0,
  compact = false,
}) => {
  return (
    <div className={`flex items-center gap-1 bg-slate-100 dark:bg-white/5 p-1 rounded-xl ${compact ? 'text-[11px]' : 'text-xs'}`}>
      <button
        type="button"
        onClick={() => onChange('active')}
        className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg font-bold transition-all ${
          compact ? 'py-1.5 px-2' : 'py-1.5 px-3'
        } ${
          activeTab === 'active'
            ? 'bg-white dark:bg-[#0A0C10] shadow-sm text-primary-500'
            : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
        }`}
      >
        <Inbox size={compact ? 12 : 13} />
        <span>Active</span>
        <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black ${
          activeTab === 'active'
            ? 'bg-primary-500/10 text-primary-500'
            : 'bg-slate-200/70 dark:bg-white/10 text-slate-500 dark:text-slate-400'
        }`}>
          {activeCount}
        </span>
      </button>

      <button
        type="button"
        onClick={() => onChange('archived')}
        className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg font-bold transition-all ${
          compact ? 'py-1.5 px-2' : 'py-1.5 px-3'
        } ${
          activeTab === 'archived'
            ? 'bg-white dark:bg-[#0A0C10] shadow-sm text-primary-500'
            : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
        }`}
      >
        <Archive size={compact ? 12 : 13} />
        <span>Archived</span>
        <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black ${
          activeTab === 'archived'
            ? 'bg-primary-500/10 text-primary-500'
            : 'bg-slate-200/70 dark:bg-white/10 text-slate-500 dark:text-slate-400'
        }`}>
          {archivedCount}
        </span>
        {archivedUnreadCount > 0 && (
          <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse flex-shrink-0" title="Unread archived messages" />
        )}
      </button>
    </div>
  );
};
