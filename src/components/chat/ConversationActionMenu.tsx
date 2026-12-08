import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical, Pin, PinOff, Archive, ArchiveRestore, Trash2 } from 'lucide-react';

interface ConversationActionMenuProps {
  isPinned: boolean;
  isArchived: boolean;
  onTogglePin: () => void;
  onToggleArchive: () => void;
  onRequestDelete: () => void;
  compact?: boolean;
}

export const ConversationActionMenu: React.FC<ConversationActionMenuProps> = ({
  isPinned,
  isArchived,
  onTogglePin,
  onToggleArchive,
  onRequestDelete,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const openMenu = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (open) {
      setOpen(false);
      return;
    }

    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) {
      const menuWidth = 176;
      const menuHeight = 148;
      const left = Math.min(
        Math.max(8, rect.right - menuWidth),
        window.innerWidth - menuWidth - 8
      );
      const spaceBelow = window.innerHeight - rect.bottom;
      const top =
        spaceBelow < menuHeight + 12
          ? Math.max(8, rect.top - menuHeight - 6)
          : rect.bottom + 6;
      setCoords({ top, left });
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

    const handleScroll = () => setOpen(false);

    document.addEventListener('mousedown', handleClose);
    document.addEventListener('touchstart', handleClose);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);

    return () => {
      document.removeEventListener('mousedown', handleClose);
      document.removeEventListener('touchstart', handleClose);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [open]);

  const handleAction = (e: React.MouseEvent, fn: () => void) => {
    e.stopPropagation();
    setOpen(false);
    fn();
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={openMenu}
        aria-label="Conversation options"
        aria-expanded={open}
        className={`rounded-lg flex items-center justify-center transition-colors flex-shrink-0 ${
          compact ? 'w-7 h-7' : 'w-8 h-8'
        } ${
          open
            ? 'bg-primary-500/15 text-primary-500'
            : 'text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10'
        }`}
      >
        <MoreVertical size={compact ? 14 : 16} />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            onClick={(e) => e.stopPropagation()}
            style={{ top: coords.top, left: coords.left }}
            className="fixed z-[10000] w-44 rounded-2xl bg-white dark:bg-[#141720] border border-slate-200 dark:border-white/10 shadow-2xl p-1.5 backdrop-blur-xl animate-in fade-in zoom-in-95 duration-100"
          >
            <button
              type="button"
              onClick={(e) => handleAction(e, onTogglePin)}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors text-left"
            >
              {isPinned ? (
                <>
                  <PinOff size={14} className="text-amber-500 flex-shrink-0" />
                  <span>Unpin Chat</span>
                </>
              ) : (
                <>
                  <Pin size={14} className="text-primary-500 flex-shrink-0" />
                  <span>Pin Chat</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={(e) => handleAction(e, onToggleArchive)}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors text-left"
            >
              {isArchived ? (
                <>
                  <ArchiveRestore size={14} className="text-emerald-500 flex-shrink-0" />
                  <span>Unarchive</span>
                </>
              ) : (
                <>
                  <Archive size={14} className="text-slate-500 dark:text-slate-400 flex-shrink-0" />
                  <span>Archive Chat</span>
                </>
              )}
            </button>

            <div className="my-1 border-t border-slate-200 dark:border-white/10" />

            <button
              type="button"
              onClick={(e) => handleAction(e, onRequestDelete)}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors text-left"
            >
              <Trash2 size={14} className="flex-shrink-0" />
              <span>Delete Chat</span>
            </button>
          </div>,
          document.body
        )}
    </>
  );
};
