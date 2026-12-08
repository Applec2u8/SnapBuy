import React, { useState, useEffect } from 'react';
import { ChevronUp, ChevronDown, Zap } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase';
import { type ChatQuickReply, type QuickReplyRole, renderQuickReplyIcon } from './quickReplyUtils';

interface QuickFaqsBarProps {
  targetRole: QuickReplyRole;
  disabled?: boolean;
  onSelectQuickReply: (messageText: string) => void;
}

export const QuickFaqsBar: React.FC<QuickFaqsBarProps> = ({
  targetRole,
  disabled = false,
  onSelectQuickReply,
}) => {
  const { i18n } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [items, setItems] = useState<ChatQuickReply[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;

    const fetchQuickReplies = async () => {
      try {
        const { data, error } = await supabase
          .from('chat_quick_replies')
          .select('*')
          .eq('target_role', targetRole)
          .eq('is_active', true)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true });

        if (error) throw error;
        if (active) {
          setItems((data as ChatQuickReply[]) || []);
          setLoaded(true);
        }
      } catch (err) {
        console.error('Error loading quick replies:', err);
        if (active) setLoaded(true);
      }
    };

    fetchQuickReplies();

    const channel = supabase
      .channel(`quick-replies-${targetRole}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'chat_quick_replies' },
        () => {
          fetchQuickReplies();
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [targetRole]);

  if (loaded && items.length === 0) return null;

  const isThai = i18n.language?.toLowerCase().startsWith('th');

  return (
    <div className="w-full max-w-full min-w-0 overflow-hidden bg-white dark:bg-[#0F1116] border-t border-slate-200 dark:border-white/5 select-none">
      {/* Collapsible Header Bar */}
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full min-w-0 px-4 py-2 flex items-center gap-2 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
      >
        <Zap size={13} className="text-sky-500 flex-shrink-0" />
        <span className="text-xs font-bold text-sky-600 dark:text-sky-400 tracking-tight truncate">
          {targetRole === 'admin'
            ? isThai ? 'ข้อความตอบกลับด่วน' : 'Quick Replies'
            : isThai ? 'คำถามที่พบบ่อย (Quick FAQs)' : 'Quick FAQs'}
        </span>
        {expanded ? (
          <ChevronDown size={14} className="text-sky-500 flex-shrink-0" />
        ) : (
          <ChevronUp size={14} className="text-sky-500 flex-shrink-0" />
        )}
      </button>

      {/* Horizontally Scrollable Pills Row */}
      {expanded && items.length > 0 && (
        <div className="w-full max-w-full min-w-0 px-3.5 pb-2.5 pt-0.5 flex items-center gap-2 overflow-x-auto touch-pan-x no-scrollbar">
          {items.map((item) => {
            const label = isThai ? item.label_th || item.label_en : item.label_en || item.label_th;
            const messageText = isThai
              ? item.message_th || item.message_en
              : item.message_en || item.message_th;

            return (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => onSelectQuickReply(messageText)}
                className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-slate-100 dark:bg-[#161922] hover:bg-primary-500/10 dark:hover:bg-primary-500/15 border border-slate-200 dark:border-white/10 hover:border-primary-500/30 text-xs font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap transition-all active:scale-95 disabled:opacity-50 flex-shrink-0"
              >
                <span className="text-sky-500 flex-shrink-0">
                  {renderQuickReplyIcon(item.icon, 14)}
                </span>
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
