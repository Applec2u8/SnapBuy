import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Archive, Inbox, SlidersHorizontal, Check } from 'lucide-react';
import type { ChatFilterTab } from './ConversationFilterTabs';

interface ConversationFilterButtonProps {
  activeTab: ChatFilterTab;
  onChange: (tab: ChatFilterTab) => void;
  activeCount: number;
  archivedCount: number;
  archivedUnreadCount?: number;
}

export const ConversationFilterButton: React.FC<ConversationFilterButtonProps> = ({
  activeTab,
  onChange,
  activeCount,
  archivedCount,
  archivedUnreadCount = 0,
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const toggleMenu = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (open) {
      setOpen(false);
      return;
    }

    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) {
      const menuWidth = 192;
      const left = Math.min(
        Math.max(8, rect.right - menuWidth),
        window.innerWidth - menuWidth - 8
      );
      setCoords({ top: rect.bottom + 6, left });
    }
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;

    const handleClose = (e: Event) => {
      if (
        menuRef.current?.contains(e.target as Node) ||
        buttonRef.current?.contains(e.target as Node)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClose);
    document.addEventListener('touchstart', handleClose);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClose);
      document.removeEventListener('touchstart', handleClose);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const selectTab = (tab: ChatFilterTab) => {
    onChange(tab);
    setOpen(false);
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggleMenu}
        aria-label="Filter conversations"
        aria-expanded={open}
        title={activeTab === 'archived' ? 'Viewing Archived' : 'Filter: Active / Archived'}
        className={`relative flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-bold transition-all flex-shrink-0 ${
          activeTab === 'archived'
            ? 'bg-primary-500/10 border-primary-500/30 text-primary-500'
            : 'bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-primary-500/30 hover:text-primary-500'
        }`}
      >
        {activeTab === 'archived' ? <Archive size={15} /> : <SlidersHorizontal size={15} />}
        {archivedCount > 0 && (
          <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black leading-none ${
            activeTab === 'archived'
              ? 'bg-primary-500 text-white'
              : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300'
          }`}>
            {archivedCount}
          </span>
        )}
        {archivedUnreadCount > 0 && activeTab !== 'archived' && (
          <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-500 border-2 border-white dark:border-[#0A0C10] animate-pulse" />
        )}
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            style={{ top: coords.top, left: coords.left }}
            className="fixed z-[10000] w-48 rounded-2xl bg-white dark:bg-[#141720] border border-slate-200 dark:border-white/10 shadow-2xl p-1.5 backdrop-blur-xl animate-in fade-in zoom-in-95 duration-100"
          >
            <button
              type="button"
              onClick={() => selectTab('active')}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-colors text-left ${
                activeTab === 'active'
                  ? 'bg-primary-500/10 text-primary-500'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              <span className="flex items-center gap-2">
                <Inbox size={14} />
                <span>Active</span>
                <span className="text-[10px] opacity-70">({activeCount})</span>
              </span>
              {activeTab === 'active' && <Check size={14} />}
            </button>

            <button
              type="button"
              onClick={() => selectTab('archived')}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-colors text-left ${
                activeTab === 'archived'
                  ? 'bg-primary-500/10 text-primary-500'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              <span className="flex items-center gap-2">
                <Archive size={14} />
                <span>Archived</span>
                <span className="text-[10px] opacity-70">({archivedCount})</span>
              </span>
              <span className="flex items-center gap-1.5">
                {archivedUnreadCount > 0 && (
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                )}
                {activeTab === 'archived' && <Check size={14} />}
              </span>
            </button>
          </div>,
          document.body
        )}
    </>
  );
};
