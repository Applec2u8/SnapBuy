import React, { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, Send, Loader2, User, MessageCircle, ImagePlus, ChevronLeft, ChevronRight, Trash2, Pencil, CheckSquare, Square, Check, CheckCheck, Ban, MoreVertical, ArrowLeft, ClipboardCopy, Reply, AlertCircle, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useChat } from '../hooks/useChat';
import { useAuthStore } from '../../../store/useAuthStore';
import { format, isToday, isYesterday } from 'date-fns';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { QuickFaqsBar } from '../../../components/chat/QuickFaqsBar';
import { MAX_CHAT_IMAGE_BYTES } from '../services/chatSendQueue';
import { useChatSoundMuted, toggleChatSoundMuted } from '../../../lib/chatSound';

const SUPPORT_SHOP_ID = '00000000-0000-0000-0000-000000000000';

interface ChatWindowProps {
  conversationId?: string;
  shopId?: string;
  shopName?: string;
  avatarUrl?: string;
  customerUserId?: string; // The buyer's user ID — used to align bubbles correctly regardless of which admin is viewing
  fullScreenMobile?: boolean;
  onClose: () => void;
  onBack?: () => void;
}

export const ChatWindow = ({ conversationId, shopId, shopName, avatarUrl, customerUserId, fullScreenMobile = false, onClose, onBack }: ChatWindowProps) => {
  const { user } = useAuthStore();
  const { i18n } = useTranslation();
  const isThai = i18n.language?.toLowerCase().startsWith('th');
  const isSoundMuted = useChatSoundMuted();

  // Input & Upload state
  const [inputValue, setInputValue] = useState('');
  const [selectedImages, setSelectedImages] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);

  // Lightbox gallery state
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const swipeStartX = useRef<number | null>(null);

  // Selection mode state
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);

  // Edit mode state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  // Context menu state
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; msg: any } | null>(null);

  // Reply / Quote state
  const [replyToMsg, setReplyToMsg] = useState<any | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [showMediaPermissionHelp, setShowMediaPermissionHelp] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editInputRef = useRef<HTMLInputElement>(null);
  const textInputRef = useRef<HTMLTextAreaElement>(null);
  const touchTimerRef = useRef<any>(null);
  const pickerWatchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const initialScrolledConvRef = useRef<string | null>(null);
  const prevMsgCountRef = useRef<number>(0);
  const isNearBottomRef = useRef<boolean>(true);

  const { messages, loading, sendMessage, retrySend, discardPendingSend, deleteMessages, editMessage, getOrCreateConversation, activeConversationId } = useChat(conversationId, shopId, customerUserId);
  const convKey = activeConversationId || conversationId || shopId || '';

  const messagesById = useMemo(() => {
    const map = new Map<string, any>();
    messages.forEach((m) => map.set(m.id, m));
    return map;
  }, [messages]);

  const getSenderLabel = (msg: any) => {
    const isMe = customerUserId
      ? msg.sender_id !== customerUserId
      : msg.sender_id === user?.id;
    return isMe ? 'You' : shopName || 'User';
  };

  const galleryItems = useMemo(() => {
    const items: Array<{ url: string; msgId: string; senderLabel: string; createdAt: string }> = [];
    for (const msg of messages) {
      if (msg.is_deleted || !msg.image_url) continue;
      const urls = String(msg.image_url)
        .split(',')
        .map((u) => u.trim())
        .filter(Boolean);
      const senderLabel = customerUserId
        ? msg.sender_id !== customerUserId
          ? 'You'
          : shopName || 'User'
        : msg.sender_id === user?.id
          ? 'You'
          : shopName || 'User';
      for (const url of urls) {
        items.push({
          url,
          msgId: msg.id,
          senderLabel,
          createdAt: msg.created_at,
        });
      }
    }
    return items;
  }, [messages, customerUserId, shopName, user?.id]);

  const handleStartReply = (msg: any) => {
    setReplyToMsg(msg);
    setContextMenu(null);
    setTimeout(() => textInputRef.current?.focus(), 30);
  };

  const scrollToMessage = (targetId: string) => {
    const el = messageRefs.current[targetId];
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(targetId);
    setTimeout(() => {
      setHighlightedMsgId((prev) => (prev === targetId ? null : prev));
    }, 1600);
  };

  useEffect(() => {
    if (shopId && !conversationId) {
      getOrCreateConversation(shopId);
    }
  }, [shopId, conversationId, getOrCreateConversation]);

  const snapToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, []);

  useEffect(() => {
    initialScrolledConvRef.current = null;
    prevMsgCountRef.current = 0;
    isNearBottomRef.current = true;
  }, [convKey]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || loading || messages.length === 0) return;

    if (initialScrolledConvRef.current !== convKey) {
      snapToBottom();
      const raf = requestAnimationFrame(snapToBottom);
      initialScrolledConvRef.current = convKey;
      prevMsgCountRef.current = messages.length;
      return () => cancelAnimationFrame(raf);
    }

    if (messages.length > prevMsgCountRef.current) {
      const lastMsg = messages[messages.length - 1];
      const isLastMine = customerUserId
        ? lastMsg?.sender_id !== customerUserId
        : lastMsg?.sender_id === user?.id;

      if (isNearBottomRef.current || isLastMine) {
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
      }
    }
    prevMsgCountRef.current = messages.length;
  }, [messages, loading, convKey, customerUserId, user?.id, snapToBottom]);

  // Close context menu on outside click
  useEffect(() => {
    const handler = () => setContextMenu(null);
    window.addEventListener('click', handler);
    return () => window.removeEventListener('click', handler);
  }, []);

  // Focus edit input when editing starts
  useEffect(() => {
    if (editingId && editInputRef.current) {
      editInputRef.current.focus();
      editInputRef.current.select();
    }
  }, [editingId]);

  // ─── Image Handlers ────────────────────────────────────────────
  const clearPickerWatch = () => {
    if (pickerWatchTimerRef.current) {
      clearTimeout(pickerWatchTimerRef.current);
      pickerWatchTimerRef.current = null;
    }
  };

  useEffect(() => {
    const onBlur = () => clearPickerWatch();
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('blur', onBlur);
      clearPickerWatch();
    };
  }, []);

  const handleFileInputClick = (e: React.MouseEvent<HTMLInputElement>) => {
    // Always reset value so selecting the same image again fires onChange
    e.currentTarget.value = '';
    setShowMediaPermissionHelp(false);
    clearPickerWatch();

    // On mobile/WebView, if the OS/browser immediately blocks the file chooser without blurring,
    // show helpful permission guidance without locking the button.
    const isMobile =
      window.innerWidth < 768 ||
      window.matchMedia('(pointer: coarse)').matches;
    if (isMobile) {
      pickerWatchTimerRef.current = setTimeout(() => {
        if (document.hasFocus()) {
          setShowMediaPermissionHelp(true);
        }
      }, 650);
    }
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    clearPickerWatch();
    setShowMediaPermissionHelp(false);
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    if (selectedImages.length + files.length > 10) {
      toast.error(isThai ? 'อัปโหลดได้สูงสุด 10 รูปต่อครั้ง' : 'You can only upload up to 10 images at a time.');
      e.target.value = '';
      return;
    }
    const validFiles = files.filter(file => {
      if (file.size > MAX_CHAT_IMAGE_BYTES) {
        toast.error(
          isThai
            ? `${file.name} มีขนาดเกิน 10 MB`
            : `${file.name} exceeds the 10 MB limit.`
        );
        return false;
      }
      return true;
    });
    if (validFiles.length > 0) {
      setSelectedImages(prev => [...prev, ...validFiles]);
      setImagePreviews(prev => [...prev, ...validFiles.map(f => URL.createObjectURL(f))]);
    }
    e.target.value = '';
  };

  const handleRemovePreviewImage = (index: number) => {
    setSelectedImages(prev => prev.filter((_, i) => i !== index));
    setImagePreviews(prev => {
      const next = [...prev];
      URL.revokeObjectURL(next[index]);
      next.splice(index, 1);
      return next;
    });
  };

  // Auto-resize message textarea up to ~5 lines (128px) then scroll
  useEffect(() => {
    const el = textInputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const maxHeight = 128;
    const nextHeight = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [inputValue]);

  // ─── Send Handler (Instant Optimistic) ─────────────────────────
  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() && selectedImages.length === 0) return;

    const content = inputValue;
    const filesToSend = [...selectedImages];
    const replyId = replyToMsg?.id || null;

    setInputValue('');
    setSelectedImages([]);
    setImagePreviews([]);
    setReplyToMsg(null);

    void sendMessage(content, filesToSend, replyId);
    setTimeout(() => textInputRef.current?.focus(), 0);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter') return;
    if (e.nativeEvent.isComposing) return;

    const isMobileOrTouch =
      window.innerWidth < 768 ||
      window.matchMedia('(pointer: coarse)').matches;

    // On mobile/touch keyboards, Enter inserts a newline; user taps Send button to send
    if (isMobileOrTouch) return;

    // On desktop, Enter sends unless Shift+Enter is held for a newline
    if (!e.shiftKey) {
      e.preventDefault();
      if (inputValue.trim() || selectedImages.length > 0) {
        handleSend(e);
      }
    }
  };

  // ─── Lightbox Gallery Handlers ─────────────────────────────────
  const openLightboxForImage = (msgId: string, url: string) => {
    const idx = galleryItems.findIndex((item) => item.msgId === msgId && item.url === url);
    if (idx >= 0) {
      setLightboxIndex(idx);
    } else {
      const fallbackIdx = galleryItems.findIndex((item) => item.url === url);
      setLightboxIndex(fallbackIdx >= 0 ? fallbackIdx : 0);
    }
  };
  const closeLightbox = () => setLightboxIndex(null);
  const nextImage = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (galleryItems.length <= 1) return;
    setLightboxIndex((p) => (p === null ? 0 : (p + 1) % galleryItems.length));
  };
  const prevImage = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (galleryItems.length <= 1) return;
    setLightboxIndex((p) =>
      p === null ? 0 : p === 0 ? galleryItems.length - 1 : p - 1
    );
  };

  // ─── Selection Handlers ────────────────────────────────────────
  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  // Only count non-deleted own messages for selection
  const myMsgCount = messages.filter(m => m.sender_id === user?.id && !m.is_deleted).length;

  const toggleSelectAll = () => {
    const myMsgIds = messages.filter(m => m.sender_id === user?.id && !m.is_deleted).map(m => m.id);
    if (selectedIds.size === myMsgIds.length && myMsgIds.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(myMsgIds));
    }
  };

  const exitSelectionMode = () => {
    setSelectedIds(new Set());
    setSelectionMode(false);
  };

  const handleDeleteSelected = async () => {
    if (selectedIds.size === 0) return;
    try {
      await deleteMessages(Array.from(selectedIds));
      setSelectedIds(new Set());
      setSelectionMode(false);
    } catch (err) {
      console.error(err);
    }
  };

  const openMenuAt = (clientX: number, clientY: number, msg: any) => {
    const menuWidth = 180;
    const menuHeight = 150;
    const x = Math.max(16, Math.min(clientX, window.innerWidth - menuWidth - 16));
    const y = Math.max(16, Math.min(clientY, window.innerHeight - menuHeight - 16));
    setContextMenu({ x, y, msg });
  };

  const handleContextMenu = (e: React.MouseEvent, msg: any) => {
    e.preventDefault();
    if (selectionMode) return;
    if (msg.sender_id !== user?.id) return;
    openMenuAt(e.clientX, e.clientY, msg);
  };

  const handleTouchStart = (e: React.TouchEvent, msg: any) => {
    if (selectionMode || msg.is_deleted || msg.sender_id !== user?.id) return;
    if (touchTimerRef.current) clearTimeout(touchTimerRef.current);

    const touch = e.touches[0];
    const clientX = touch.clientX;
    const clientY = touch.clientY;

    touchTimerRef.current = setTimeout(() => {
      openMenuAt(clientX, clientY, msg);
      if (navigator.vibrate) {
        navigator.vibrate(50);
      }
    }, 600);
  };

  const handleTouchEnd = () => {
    if (touchTimerRef.current) {
      clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
  };

  const handleTouchMove = () => {
    if (touchTimerRef.current) {
      clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
  };

  const startEdit = (msg: any) => {
    setEditingId(msg.id);
    setEditValue(msg.content || '');
    setContextMenu(null);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !editValue.trim()) return;
    try {
      await editMessage(editingId, editValue);
      setEditingId(null);
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteOne = async (id: string) => {
    try {
      await deleteMessages([id]);
      setContextMenu(null);
    } catch (err) {
      console.error(err);
    }
  };

  const copyMessageText = async (text: string, msgId: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMessageId(msgId);
      setTimeout(() => setCopiedMessageId(null), 1800);
      toast.success('Copied message');
    } catch (err) {
      console.error('Copy failed', err);
      toast.error('Unable to copy message');
    }
  };

  const handleDoubleCopy = async (text: string, msgId: string) => {
    await copyMessageText(text, msgId);
  };

  return (
    <div className={`flex flex-col h-full w-full max-w-full min-w-0 overflow-x-hidden bg-white dark:bg-[#0A0C10] overflow-hidden ${
      fullScreenMobile
        ? 'rounded-none border-0 shadow-none dark:bg-slate-950'
        : 'shadow-2xl rounded-t-[32px] sm:rounded-3xl border border-slate-200 dark:border-white/5'
    }`}>
      
      {/* Header */}
      <div className={`w-full min-w-0 bg-white dark:bg-[#0F1116] border-b border-slate-200 dark:border-white/5 flex items-center justify-between gap-2 flex-shrink-0 ${
        fullScreenMobile ? 'h-14 px-3 dark:bg-slate-950' : 'px-6 py-5 gap-3'
      }`}>
        {selectionMode ? (
          <>
            <div className="flex items-center gap-3">
              <button onClick={toggleSelectAll} className="p-2 hover:bg-slate-100 dark:hover:bg-white/5 rounded-full transition-colors">
                {selectedIds.size === myMsgCount && myMsgCount > 0
                  ? <CheckSquare size={20} className="text-primary-500" />
                  : <Square size={20} className="text-slate-400" />}
              </button>
              <span className="text-sm font-bold text-slate-700 dark:text-slate-300">
                {selectedIds.size > 0 ? `${selectedIds.size} selected` : 'Select messages'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {selectedIds.size > 0 && (
                <button
                  onClick={handleDeleteSelected}
                  className="flex items-center gap-1.5 px-3 py-2 bg-red-500 hover:bg-red-600 text-white text-xs font-bold rounded-xl transition-all"
                >
                  <Trash2 size={14} />
                  Delete ({selectedIds.size})
                </button>
              )}
              <button onClick={exitSelectionMode} className="p-2 hover:bg-slate-100 dark:hover:bg-white/5 rounded-full transition-colors">
                <X size={20} className="text-slate-400" />
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2.5 min-w-0">
              {onBack && (
                <button onClick={onBack} className="p-2 hover:bg-slate-100 dark:hover:bg-white/5 rounded-full transition-colors -ml-1 flex-shrink-0" aria-label="Back to conversations">
                  <ArrowLeft size={20} className="text-slate-600 dark:text-slate-300" />
                </button>
              )}
              <div className={`rounded-full bg-primary-500/10 flex items-center justify-center text-primary-500 border border-primary-500/20 overflow-hidden flex-shrink-0 ${
                fullScreenMobile ? 'w-9 h-9' : 'w-10 h-10'
              }`}>
                {avatarUrl ? (
                  <img src={avatarUrl} alt={shopName || 'Avatar'} className="w-full h-full object-cover" />
                ) : (
                  <User size={fullScreenMobile ? 17 : 20} />
                )}
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white truncate">{shopName || 'Chat'}</h3>
                <div className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse flex-shrink-0" />
                  <span className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest">Live Messenger</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              <button
                type="button"
                onClick={() => {
                  const nextMuted = toggleChatSoundMuted();
                  toast.success(
                    nextMuted
                      ? isThai ? 'ปิดเสียงแจ้งเตือนแชทแล้ว' : 'Chat sound muted'
                      : isThai ? 'เปิดเสียงแจ้งเตือนแชทแล้ว' : 'Chat sound unmuted'
                  );
                }}
                title={
                  isSoundMuted
                    ? isThai ? 'เปิดเสียงแจ้งเตือนแชท' : 'Unmute chat sound'
                    : isThai ? 'ปิดเสียงแจ้งเตือนแชท' : 'Mute chat sound'
                }
                aria-label={isSoundMuted ? 'Unmute chat sound' : 'Mute chat sound'}
                className="p-2 hover:bg-slate-100 dark:hover:bg-white/5 rounded-full transition-colors"
              >
                {isSoundMuted ? (
                  <VolumeX size={18} className="text-slate-400" />
                ) : (
                  <Volume2 size={18} className="text-primary-500" />
                )}
              </button>
              {messages.some(m => m.sender_id === user?.id) && (
                <button
                  onClick={() => setSelectionMode(true)}
                  title="Select messages"
                  className="p-2 hover:bg-slate-100 dark:hover:bg-white/5 rounded-full transition-colors"
                >
                  <CheckSquare size={18} className="text-slate-400" />
                </button>
              )}
              <button onClick={onClose} className="p-2 hover:bg-slate-100 dark:hover:bg-white/5 rounded-full transition-colors">
                <X size={20} className="text-slate-400" />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Messages Area */}
      <div
        ref={scrollRef}
        onScroll={() => {
          const el = scrollRef.current;
          if (!el) return;
          isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
        }}
        className={`flex-1 min-h-0 w-full max-w-full min-w-0 overflow-y-auto overflow-x-hidden space-y-4 no-scrollbar bg-slate-50/50 dark:bg-black/20 ${
          fullScreenMobile ? 'px-3.5 py-4' : 'p-6'
        }`}
      >
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="animate-spin text-primary-500" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center space-y-4 opacity-50 px-10">
            <div className="p-4 bg-primary-500/10 rounded-3xl">
              <MessageCircle size={32} className="text-primary-500" />
            </div>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Start a conversation with {shopName}</p>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isMe = customerUserId
              ? msg.sender_id !== customerUserId   // shop/admin side → right bubble
              : msg.sender_id === user?.id;          // fallback for non-admin usage
            const isSelected = selectedIds.has(msg.id);
            const isEditing = editingId === msg.id;
            const isDeleted = msg.is_deleted;
            const isHighlighted = highlightedMsgId === msg.id;
            const referencedMsg = msg.reply_to_id ? messagesById.get(msg.reply_to_id) : null;

            const msgDate = new Date(msg.created_at);
            const dateKey = format(msgDate, 'yyyy-MM-dd');
            const prevDateKey = idx > 0 ? format(new Date(messages[idx - 1].created_at), 'yyyy-MM-dd') : null;
            const showDateSeparator = dateKey !== prevDateKey;
            const dateLabel = isToday(msgDate)
              ? 'Today'
              : isYesterday(msgDate)
                ? 'Yesterday'
                : format(msgDate, 'MMM d, yyyy');

            const dateSeparatorNode = showDateSeparator ? (
              <div className="flex justify-center my-3">
                <span className="px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-300 backdrop-blur-sm">
                  {dateLabel}
                </span>
              </div>
            ) : null;

            // Deleted message placeholder — no interactions
            if (isDeleted) {
              return (
                <React.Fragment key={msg.id}>
                  {dateSeparatorNode}
                  <div
                    ref={(el) => { messageRefs.current[msg.id] = el; }}
                    className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                  >
                    <div className="max-w-[80%] space-y-1">
                      <div className={`px-4 py-3 rounded-2xl flex items-center gap-2 ${
                        isMe
                          ? 'bg-primary-500/20 text-primary-300 rounded-tr-none'
                          : 'bg-slate-100 dark:bg-slate-800/50 text-slate-400 dark:text-slate-500 rounded-tl-none border border-slate-200 dark:border-white/5'
                      }`}>
                        <Ban size={13} className="flex-shrink-0 opacity-60" />
                        <span className="text-xs italic opacity-70">ข้อความนี้ถูกลบแล้ว</span>
                      </div>
                      <p className={`text-[8px] font-bold uppercase tracking-widest text-slate-400 ${isMe ? 'text-right' : 'text-left'}`}>
                        {format(msgDate, 'HH:mm')}
                      </p>
                    </div>
                  </div>
                </React.Fragment>
              );
            }

            return (
              <React.Fragment key={msg.id}>
                {dateSeparatorNode}
                <div
                  ref={(el) => { messageRefs.current[msg.id] = el; }}
                  className={`flex items-end gap-1.5 w-full min-w-0 ${isMe ? 'justify-end' : 'justify-start'} animate-in slide-in-from-bottom-2 duration-300 group`}
                  onContextMenu={(e) => !msg.is_deleted && !msg._status && handleContextMenu(e, msg)}
                >
                  {/* Selection checkbox — skip deleted or pending messages */}
                  {selectionMode && isMe && !isDeleted && !msg._status && (
                    <button onClick={() => toggleSelect(msg.id)} className="flex-shrink-0 mb-4 transition-transform hover:scale-110">
                      {isSelected
                        ? <div className="w-5 h-5 rounded-full bg-primary-500 flex items-center justify-center"><Check size={12} className="text-white" /></div>
                        : <div className="w-5 h-5 rounded-full border-2 border-slate-400 dark:border-slate-500" />
                      }
                    </button>
                  )}

                  {/* Left-side actions for outgoing messages (Reply + Options) */}
                  {isMe && !isDeleted && !selectionMode && !msg._status && (
                    <div className="flex items-center gap-0.5 flex-shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartReply(msg);
                        }}
                        className="p-1 hover:bg-slate-100 dark:hover:bg-white/5 rounded-full text-slate-400 hover:text-primary-500"
                        title="Reply"
                      >
                        <Reply size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const rect = e.currentTarget.getBoundingClientRect();
                          openMenuAt(rect.left, rect.bottom + 4, msg);
                        }}
                        className="p-1 hover:bg-slate-100 dark:hover:bg-white/5 rounded-full text-slate-400"
                        title="Options"
                      >
                        <MoreVertical size={15} />
                      </button>
                    </div>
                  )}

                  <div
                    className={`max-w-[80%] min-w-0 space-y-1 ${isSelected ? 'opacity-70 scale-[0.98]' : ''} ${msg._status === 'sending' ? 'opacity-90' : ''} transition-all`}
                    onClick={() => selectionMode && isMe && !msg._status && toggleSelect(msg.id)}
                    onTouchStart={(e) => !msg._status && handleTouchStart(e, msg)}
                    onTouchEnd={handleTouchEnd}
                    onTouchMove={handleTouchMove}
                  >
                    {/* Message bubble */}
                    <div className={`px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl text-sm font-medium min-w-0 max-w-full overflow-hidden transition-all ${
                      isMe
                        ? `bg-primary-500 text-white rounded-tr-none shadow-lg shadow-primary-500/20 ${selectionMode ? 'cursor-pointer' : ''}`
                        : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-tl-none border border-slate-200 dark:border-white/5'
                    } ${isSelected ? 'ring-2 ring-primary-400' : ''} ${
                      isHighlighted ? 'ring-2 ring-amber-400 scale-[1.02]' : ''
                    } ${msg._status === 'failed' ? 'ring-2 ring-red-500/70' : ''}`}>

                      {/* Quoted Reply Block */}
                      {msg.reply_to_id && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            scrollToMessage(msg.reply_to_id);
                          }}
                          className={`w-full min-w-0 overflow-hidden text-left mb-2 px-2.5 py-1.5 rounded-xl border-l-2 transition-colors block ${
                            isMe
                              ? 'bg-black/15 hover:bg-black/25 border-white/70 text-white/90'
                              : 'bg-slate-100 dark:bg-white/5 hover:bg-slate-200/80 dark:hover:bg-white/10 border-primary-500 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <p className="text-[10px] font-black uppercase tracking-wider opacity-85 truncate">
                            {referencedMsg ? getSenderLabel(referencedMsg) : 'Original Message'}
                          </p>
                          <p className="text-xs opacity-80 truncate">
                            {!referencedMsg
                              ? 'Message unavailable'
                              : referencedMsg.is_deleted
                                ? 'Message deleted'
                                : referencedMsg.content || (referencedMsg.image_url ? '📷 Photo' : '')}
                          </p>
                        </button>
                      )}

                      {/* Images grid */}
                      {msg.image_url && (
                        <div className={`grid gap-2 ${msg.content ? 'mb-2' : ''} ${msg.image_url.split(',').length > 1 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1'}`}>
                          {msg.image_url.split(',').map((url: string, idx: number, arr: string[]) => (
                            <div key={idx} className="relative overflow-hidden rounded-lg">
                              <img
                                src={url}
                                alt={`attachment-${idx}`}
                                onLoad={() => {
                                  if (isNearBottomRef.current) {
                                    snapToBottom();
                                  }
                                }}
                                onClick={(e) => { if (!selectionMode) { e.stopPropagation(); openLightboxForImage(msg.id, url); } }}
                                className={`max-w-full rounded-lg object-cover w-full h-auto ${!selectionMode ? 'cursor-pointer hover:opacity-90' : ''} transition-opacity`}
                                style={{ maxHeight: arr.length > 1 ? '120px' : '220px' }}
                              />
                              {msg._status === 'sending' && (
                                <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                                  <Loader2 size={18} className="animate-spin text-white" />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Text content or edit input */}
                      {isEditing ? (
                        <form onSubmit={handleEditSubmit} className="flex items-center gap-2 min-w-0">
                          <input
                            ref={editInputRef}
                            value={editValue}
                            onChange={e => setEditValue(e.target.value)}
                            onKeyDown={e => e.key === 'Escape' && setEditingId(null)}
                            className="flex-1 min-w-0 bg-white/20 text-white placeholder-white/60 px-3 py-1.5 rounded-lg outline-none border border-white/30 focus:border-white text-sm"
                          />
                          <button type="submit" className="p-1.5 bg-white/20 hover:bg-white/30 rounded-lg transition-colors flex-shrink-0">
                            <Check size={14} className="text-white" />
                          </button>
                          <button type="button" onClick={() => setEditingId(null)} className="p-1.5 bg-white/10 hover:bg-white/20 rounded-lg transition-colors flex-shrink-0">
                            <X size={14} className="text-white" />
                          </button>
                        </form>
                      ) : (
                        msg.content && (
                          <div
                            className={`flex items-start gap-2 min-w-0 transition-all ${copiedMessageId === msg.id ? 'bg-slate-200 dark:bg-slate-800 rounded-2xl p-2' : ''}`}
                            onDoubleClick={() => handleDoubleCopy(msg.content, msg.id)}
                          >
                            <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere] whitespace-pre-wrap">{msg.content}</span>
                            <button
                              type="button"
                              onClick={() => copyMessageText(msg.content, msg.id)}
                              className={`p-1 rounded-full flex-shrink-0 transition-colors ${copiedMessageId === msg.id ? 'bg-primary-500 text-white' : isMe ? 'text-white/70 hover:text-white' : 'text-slate-400 hover:text-slate-700 dark:hover:text-white'}`}
                              title="Copy message"
                            >
                              <ClipboardCopy size={14} />
                            </button>
                          </div>
                        )
                      )}

                    </div>

                    {/* Timestamp + edited badge + delivery/read status */}
                    <div className={`flex items-center gap-1.5 ${isMe ? 'justify-end' : 'justify-start'}`}>
                      {msg.is_edited && (
                        <span className="text-[8px] font-bold uppercase tracking-widest text-slate-400 italic">edited</span>
                      )}
                      <p className="text-[8px] font-bold uppercase tracking-widest text-slate-400">
                        {format(msgDate, 'HH:mm')}
                      </p>
                      {isMe && (
                        msg._status === 'sending' ? (
                          <span className="inline-flex items-center gap-1 text-[9px] font-bold text-slate-400" title="Sending...">
                            <Loader2 size={10} className="animate-spin" />
                          </span>
                        ) : msg._status === 'failed' ? (
                          <span className="inline-flex items-center gap-1">
                            <AlertCircle size={11} className="text-red-500" />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void retrySend(msg.id);
                              }}
                              className="inline-flex items-center gap-0.5 text-[9px] font-black text-red-500 hover:underline"
                            >
                              <RotateCcw size={9} />
                              Retry
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void discardPendingSend(msg.id);
                              }}
                              className="text-[9px] font-bold text-slate-400 hover:text-red-400 ml-1"
                              title="Discard"
                            >
                              ✕
                            </button>
                          </span>
                        ) : msg.is_read ? (
                          <span
                            title={isThai ? 'อ่านแล้ว' : 'Read'}
                            className="inline-flex items-center gap-1 text-[9px] font-bold text-sky-500 flex-shrink-0"
                          >
                            <CheckCheck size={13} />
                            <span>{isThai ? 'อ่านแล้ว' : 'Read'}</span>
                          </span>
                        ) : (
                          <span title="Sent" className="inline-flex items-center">
                            <Check size={13} className="text-slate-400 flex-shrink-0" />
                          </span>
                        )
                      )}
                    </div>
                  </div>

                  {/* Right-side Reply button for incoming messages */}
                  {!isMe && !isDeleted && !selectionMode && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleStartReply(msg);
                      }}
                      className="p-1 flex-shrink-0 hover:bg-slate-100 dark:hover:bg-white/5 rounded-full text-slate-400 hover:text-primary-500 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity duration-200"
                      title="Reply"
                    >
                      <Reply size={15} />
                    </button>
                  )}
                </div>
              </React.Fragment>
            );
          })
        )}
      </div>

      {/* Collapsible Quick FAQs / Quick Replies Bar */}
      {shopId === SUPPORT_SHOP_ID && (
        <QuickFaqsBar
          targetRole={customerUserId ? 'admin' : 'user'}
          onSelectQuickReply={(messageText) => {
            const replyId = replyToMsg?.id || null;
            setReplyToMsg(null);
            void sendMessage(messageText, [], replyId);
            if (scrollRef.current) {
              setTimeout(() => {
                scrollRef.current!.scrollTop = scrollRef.current!.scrollHeight;
              }, 80);
            }
          }}
        />
      )}

      {/* Input Area */}
      <div className="w-full max-w-full min-w-0 bg-white dark:bg-[#0F1116] border-t border-slate-200 dark:border-white/5 flex flex-col flex-shrink-0">
        {/* Reply Preview Bar */}
        {replyToMsg && (
          <div className="w-full min-w-0 px-3 sm:px-4 pt-3 pb-1 flex items-center justify-between gap-2">
            <div className="flex-1 min-w-0 pl-3 border-l-2 border-primary-500 bg-slate-50 dark:bg-white/[0.04] rounded-r-xl py-1.5 pr-2">
              <p className="text-[10px] font-black uppercase tracking-wider text-primary-500 truncate">
                Replying to {getSenderLabel(replyToMsg)}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                {replyToMsg.content || (replyToMsg.image_url ? '📷 Photo' : '')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReplyToMsg(null)}
              aria-label="Cancel reply"
              className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 flex-shrink-0"
            >
              <X size={16} />
            </button>
          </div>
        )}
        {imagePreviews.length > 0 && (
          <div className="w-full min-w-0 p-3 sm:p-4 pb-0 flex gap-2 overflow-x-auto no-scrollbar">
            {imagePreviews.map((preview, index) => (
              <div key={index} className="relative inline-block flex-shrink-0">
                <img src={preview} alt="Preview" className="h-20 w-20 rounded-lg object-cover border border-slate-200 dark:border-slate-700" />
                <button
                  type="button"
                  onClick={() => handleRemovePreviewImage(index)}
                  className="absolute -top-2 -right-2 bg-slate-800 text-white rounded-full p-1 shadow-sm hover:bg-slate-700 z-10"
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
        {showMediaPermissionHelp && (
          <div className="mx-3 sm:mx-4 mt-2.5 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-start justify-between gap-2 text-xs text-amber-800 dark:text-amber-300">
            <p className="leading-snug flex-1 min-w-0">
              {isThai
                ? 'ไม่สามารถเปิดตัวเลือกรูปภาพได้? หากเคยกด "ไม่อนุญาต (Block)" เบราว์เซอร์จะจำค่าไว้และไม่ถามซ้ำ กรุณาเปิดสิทธิ์รูปภาพ/สื่อใน การตั้งค่าเว็บไซต์ (Site Settings) หรือการตั้งค่าแอปของเบราว์เซอร์'
                : 'Can\'t open photo gallery? Browsers remember a previous "Block / Don\'t allow" choice and won\'t re-prompt automatically. Please enable Photos & Media in your Browser Site Settings or App Permissions.'}
            </p>
            <button
              type="button"
              onClick={() => setShowMediaPermissionHelp(false)}
              aria-label="Dismiss permission hint"
              className="p-1 rounded-full hover:bg-amber-500/20 flex-shrink-0"
            >
              <X size={14} />
            </button>
          </div>
        )}
        <form onSubmit={handleSend} className="w-full min-w-0 p-3 sm:p-4">
          <div className="relative flex items-end gap-2 w-full min-w-0">
            <label
              title={isThai ? 'แนบรูปภาพ (สูงสุด 10 MB)' : 'Attach image (up to 10 MB)'}
              aria-label={isThai ? 'แนบรูปภาพ' : 'Attach image'}
              className="relative p-2.5 sm:p-3 mb-0.5 flex-shrink-0 text-slate-400 hover:text-primary-500 hover:bg-slate-50 dark:hover:bg-white/5 rounded-xl transition-colors cursor-pointer select-none"
            >
              <ImagePlus size={20} className="pointer-events-none" />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onClick={handleFileInputClick}
                onChange={handleImageSelect}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
              />
            </label>
            <div className="relative flex-1 min-w-0">
              <textarea
                ref={textInputRef}
                rows={1}
                enterKeyHint="enter"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Type a message..."
                className="w-full min-w-0 bg-slate-50 dark:bg-slate-800/50 py-3 sm:py-3.5 pl-4 pr-14 rounded-2xl border border-slate-200 dark:border-white/5 focus:border-primary-500 outline-none transition-[border-color] text-sm leading-5 font-medium dark:text-white resize-none block no-scrollbar"
              />
              <button
                type="submit"
                disabled={!inputValue.trim() && selectedImages.length === 0}
                className="absolute right-2 bottom-1.5 sm:bottom-2 p-2.5 bg-primary-500 text-white rounded-xl shadow-lg shadow-primary-500/20 hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:scale-100 flex items-center justify-center"
              >
                <Send size={18} />
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Context Menu */}
      {contextMenu && (
        <div
          className="fixed z-[200] bg-white dark:bg-slate-800 rounded-2xl shadow-2xl border border-slate-200 dark:border-white/10 py-2 min-w-[160px] animate-in fade-in slide-in-from-top-2 duration-150"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={e => e.stopPropagation()}
        >
          <button
            onClick={() => handleStartReply(contextMenu.msg)}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
          >
            <Reply size={15} className="text-sky-500" />
            Reply
          </button>
          <button
            onClick={() => startEdit(contextMenu.msg)}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
          >
            <Pencil size={15} className="text-primary-500" />
            Edit message
          </button>
          <button
            onClick={() => { setSelectionMode(true); toggleSelect(contextMenu.msg.id); setContextMenu(null); }}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
          >
            <CheckSquare size={15} className="text-blue-500" />
            Select messages
          </button>
          <div className="my-1 border-t border-slate-200 dark:border-white/5" />
          <button
            onClick={() => handleDeleteOne(contextMenu.msg.id)}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
          >
            <Trash2 size={15} />
            Delete message
          </button>
        </div>
      )}

      {/* Swipeable / Navigable Image Lightbox Gallery */}
      {lightboxIndex !== null && galleryItems[lightboxIndex] && createPortal(
        <div
          className="fixed inset-0 z-[10002] bg-black/95 flex flex-col items-center justify-center animate-in fade-in duration-200 select-none"
          onClick={closeLightbox}
          onKeyDown={(e) => {
            if (e.key === 'Escape') closeLightbox();
            if (e.key === 'ArrowRight') nextImage();
            if (e.key === 'ArrowLeft') prevImage();
          }}
          onTouchStart={(e) => {
            swipeStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (swipeStartX.current === null) return;
            const endX = e.changedTouches[0]?.clientX ?? swipeStartX.current;
            const diff = swipeStartX.current - endX;
            swipeStartX.current = null;
            if (Math.abs(diff) > 40) {
              if (diff > 0) nextImage();
              else prevImage();
            }
          }}
          tabIndex={0}
          ref={(el) => el?.focus()}
        >
          {/* Top Bar: Counter, Sender Info & Close */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute top-0 inset-x-0 p-4 sm:p-6 flex items-center justify-between gap-4 bg-gradient-to-b from-black/70 to-transparent z-10"
          >
            <div className="min-w-0">
              <p className="text-xs font-black uppercase tracking-wider text-white truncate">
                {galleryItems[lightboxIndex].senderLabel}
              </p>
              <p className="text-[11px] text-white/60">
                {format(new Date(galleryItems[lightboxIndex].createdAt), 'MMM d, yyyy • HH:mm')}
              </p>
            </div>

            <div className="flex items-center gap-3 flex-shrink-0">
              {galleryItems.length > 1 && (
                <span className="text-xs font-bold tracking-widest text-white/80 bg-white/10 px-3 py-1.5 rounded-full">
                  {lightboxIndex + 1} / {galleryItems.length}
                </span>
              )}
              <button
                type="button"
                onClick={closeLightbox}
                aria-label="Close image viewer"
                className="p-2 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-all"
              >
                <X size={22} />
              </button>
            </div>
          </div>

          {galleryItems.length > 1 && (
            <button
              type="button"
              onClick={prevImage}
              aria-label="Previous image"
              className="hidden sm:flex absolute left-5 top-1/2 -translate-y-1/2 p-3 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-all z-10"
            >
              <ChevronLeft size={28} />
            </button>
          )}

          <img
            src={galleryItems[lightboxIndex].url}
            alt={`Gallery ${lightboxIndex + 1}`}
            className="max-h-[84vh] max-w-[94vw] object-contain select-none cursor-default"
            onClick={(e) => e.stopPropagation()}
          />

          {galleryItems.length > 1 && (
            <button
              type="button"
              onClick={nextImage}
              aria-label="Next image"
              className="hidden sm:flex absolute right-5 top-1/2 -translate-y-1/2 p-3 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-all z-10"
            >
              <ChevronRight size={28} />
            </button>
          )}

          {galleryItems.length > 1 && (
            <div className="sm:hidden absolute bottom-6 left-1/2 -translate-x-1/2 text-[11px] font-bold text-white/60 bg-black/50 px-3.5 py-1.5 rounded-full">
              Swipe left or right • {lightboxIndex + 1} / {galleryItems.length}
            </div>
          )}
        </div>,
        document.body
      )}
    </div>
  );
};
