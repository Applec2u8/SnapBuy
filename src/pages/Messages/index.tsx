import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../store/useAuthStore';
import { ChatWindow } from '../Chat/components/ChatWindow';
import { Store, MessageCircle, ChevronRight, Loader2, ArrowLeft, Pin, Archive, Headphones } from 'lucide-react';
import { format } from 'date-fns';
import { motion } from 'framer-motion';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { isConversationPinned, isConversationArchived } from '../../components/chat/conversationUtils';
import { ConversationActionMenu } from '../../components/chat/ConversationActionMenu';
import { ConversationFilterButton } from '../../components/chat/ConversationFilterButton';
import { DeleteConversationModal } from '../../components/chat/DeleteConversationModal';
import { useConversationActions } from '../../components/chat/useConversationActions';
import { toast } from 'sonner';

const SUPPORT_SHOP_ID = '00000000-0000-0000-0000-000000000000';

const UserMessages = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, shop } = useAuthStore();
  const [conversations, setConversations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedConversation, setSelectedConversation] = useState<any>(null);
  const [isMobileView, setIsMobileView] = useState(window.innerWidth < 768);
  const [openingSupport, setOpeningSupport] = useState(false);

  // Dispatch event to hide GlobalChatWidget FAB on the Messages page
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('toggle-global-chat', { detail: false }));
    return () => {
      // When leaving this page, ensure FAB is shown again
      window.dispatchEvent(new CustomEvent('toggle-global-chat', { detail: true }));
    };
  }, []);

  useEffect(() => {
    const handleResize = () => setIsMobileView(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const fetchConversations = useCallback(async (isInitial = true) => {
    if (!user) return;
    try {
      if (isInitial) setLoading(true);
      const { data, error } = await supabase
        .from('conversations')
        .select('*')
        .eq('user_id', user.id)
        .order('last_message_at', { ascending: false });

      if (error) throw error;
      
      const convs = data || [];
      if (convs.length > 0) {
        const shopIds = [...new Set(convs.map(c => c.shop_id))];
        const { data: shops } = await supabase
          .from('shops')
          .select('*')
          .in('id', shopIds);
          
        const shopMap: Record<string, any> = {};
        if (shops) {
          shops.forEach(s => { shopMap[s.id] = s; });
        }

        // Fetch unread messages for these conversations
        const { data: unreadData } = await supabase
          .from('messages')
          .select('conversation_id')
          .in('conversation_id', convs.map(c => c.id))
          .neq('sender_id', user.id)
          .eq('is_read', false)
          .eq('is_deleted', false);

        const unreadMap: Record<string, number> = {};
        if (unreadData) {
          unreadData.forEach(m => {
            unreadMap[m.conversation_id] = (unreadMap[m.conversation_id] || 0) + 1;
          });
        }
        
        convs.forEach(c => {
          c.shop = shopMap[c.shop_id] || { name: 'Unknown Shop' };
          c.unreadCount = unreadMap[c.id] || 0;
        });
      }
      
      setConversations(convs);
    } catch (error) {
      console.error('Error fetching conversations:', error);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    fetchConversations(true);

    const subscription = supabase
      .channel('sidebar-messages-realtime')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages'
        },
        () => {
          fetchConversations(false);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'conversations',
          filter: `user_id=eq.${user.id}`
        },
        () => {
          fetchConversations(false);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(subscription);
    };
  }, [user, fetchConversations]);

  const {
    filterTab,
    setFilterTab,
    activeConversations,
    archivedConversations,
    visibleConversations,
    archivedUnreadCount,
    deleteTarget,
    setDeleteTarget,
    deleteTargetTitle,
    deleting,
    handleTogglePin,
    handleToggleArchive,
    handleConfirmDelete,
  } = useConversationActions({
    conversations,
    setConversations,
    role: 'user',
    selectedConversation,
    onClearSelected: () => setSelectedConversation(null),
    getDisplayName: (c) => c.shop?.name || 'Shop',
  });

  const handleOpenSupportChat = useCallback(async () => {
    if (!user || openingSupport) return;
    const existingLocal = conversations.find((c) => c.shop_id === SUPPORT_SHOP_ID);
    if (existingLocal) {
      setSelectedConversation(existingLocal);
      return;
    }

    setOpeningSupport(true);
    try {
      const { data: existing } = await supabase
        .from('conversations')
        .select('*')
        .eq('user_id', user.id)
        .eq('shop_id', SUPPORT_SHOP_ID)
        .maybeSingle();

      let supportConv = existing;
      if (!supportConv) {
        const { data: created, error } = await supabase
          .from('conversations')
          .insert([{ user_id: user.id, shop_id: SUPPORT_SHOP_ID }])
          .select('*')
          .single();
        if (error) throw error;
        supportConv = created;
      }

      const hydrated = {
        ...supportConv,
        shop: { id: SUPPORT_SHOP_ID, name: 'Customer Support' },
        unreadCount: 0,
      };
      setConversations((prev) =>
        prev.some((c) => c.id === hydrated.id) ? prev : [hydrated, ...prev]
      );
      setSelectedConversation(hydrated);
    } catch (err: unknown) {
      console.error('Failed to open support chat:', err);
      toast.error('Unable to open Admin Support chat');
    } finally {
      setOpeningSupport(false);
    }
  }, [user, openingSupport, conversations]);

  useEffect(() => {
    const state = location.state as { openSupport?: boolean } | null;
    const params = new URLSearchParams(location.search);
    const shouldOpenSupport = Boolean(state?.openSupport) || params.get('support') === '1';

    if (shouldOpenSupport && user && !loading) {
      navigate('/messages', { replace: true, state: {} });
      void handleOpenSupportChat();
    }
  }, [location.state, location.search, user, loading, navigate, handleOpenSupportChat]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center pt-20">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="animate-spin text-primary-500 w-8 h-8" />
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{t('messages_loading')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-[100dvh] sm:h-[calc(100vh-120px)] sm:max-w-7xl sm:mx-auto sm:my-6 sm:rounded-[32px] sm:shadow-2xl sm:border border-slate-200 dark:border-white/5 bg-white dark:bg-[#0A0C10] overflow-hidden flex relative">
      
      {/* Sidebar: Conversation List */}
      <div className={`
        ${isMobileView && selectedConversation ? 'hidden' : 'flex'} 
        w-full md:w-80 lg:w-96 border-r border-slate-200 dark:border-white/5 flex-col flex-shrink-0 bg-white dark:bg-[#0A0C10] z-10
      `}>
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-white/5 bg-slate-50/50 dark:bg-white/[0.02] flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {isMobileView && (
                <Link to="/" className="p-2 -ml-1 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-colors flex-shrink-0">
                  <ArrowLeft size={20} className="text-slate-600 dark:text-slate-300" />
                </Link>
              )}
              <div className="min-w-0">
                <h2 className="text-lg sm:text-xl font-black uppercase tracking-tight text-slate-900 dark:text-white truncate">{t('messages_title')}</h2>
                <p className="text-[10px] font-black text-primary-500 uppercase tracking-widest mt-0.5">
                  {filterTab === 'archived'
                    ? `${archivedConversations.length} Archived`
                    : `${activeConversations.length} Active ${activeConversations.length === 1 ? 'Chat' : 'Chats'}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-shrink-0">
              <button
                type="button"
                onClick={handleOpenSupportChat}
                disabled={openingSupport}
                title="Contact Admin Support"
                aria-label="Contact Admin Support"
                className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl border bg-primary-500/10 border-primary-500/25 text-primary-500 hover:bg-primary-500 hover:text-white transition-all text-xs font-bold disabled:opacity-50"
              >
                {openingSupport ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Headphones size={15} />
                )}
                <span className="hidden sm:inline">Support</span>
              </button>
              {conversations.length > 0 && (
                <ConversationFilterButton
                  activeTab={filterTab}
                  onChange={setFilterTab}
                  activeCount={activeConversations.length}
                  archivedCount={archivedConversations.length}
                  archivedUnreadCount={archivedUnreadCount}
                />
              )}
            </div>
          </div>
          
          {shop && (
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-white/5 p-1 rounded-xl">
              <div className="flex-1 py-1.5 text-xs font-bold rounded-lg text-center bg-white dark:bg-[#0A0C10] shadow-sm text-primary-500 cursor-default">
                {t('messages_buying')}
              </div>
              <Link 
                to="/vendor/dashboard#messages"
                className="flex-1 py-1.5 text-xs font-bold rounded-lg text-center text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              >
                {t('messages_selling')}
              </Link>
            </div>
          )}
        </div>
        
        <div className="flex-1 overflow-y-auto no-scrollbar">
          {visibleConversations.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-10 text-center space-y-4 opacity-60">
               <div className="w-16 h-16 bg-primary-500/10 rounded-full flex items-center justify-center text-primary-500 mb-2">
                 {filterTab === 'archived' ? <Archive size={32} /> : <MessageCircle size={32} />}
               </div>
               <p className="text-sm font-black uppercase tracking-widest text-slate-900 dark:text-white">
                 {filterTab === 'archived' ? 'No archived chats' : t('messages_no_messages')}
               </p>
               <p className="text-xs font-medium text-slate-500">
                 {filterTab === 'archived' ? 'Chats you archive will appear here.' : t('messages_no_messages_desc')}
               </p>
            </div>
          ) : (
            <div className="py-2">
              {visibleConversations.map((conv) => {
                const isActive = selectedConversation?.id === conv.id;
                const shopData = conv.shop;
                const displayName = shopData?.name || 'Shop';
                const pinned = isConversationPinned(conv, 'user');
                const archived = isConversationArchived(conv, 'user');
                
                return (
                  <div
                    key={conv.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedConversation(conv)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedConversation(conv);
                      }
                    }}
                    className={`w-full p-4 mx-2 rounded-2xl flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-white/5 transition-all text-left group cursor-pointer ${
                      isActive && !isMobileView
                        ? 'bg-primary-500/5 dark:bg-primary-500/10 shadow-sm border border-primary-500/15'
                        : pinned
                          ? 'bg-primary-500/[0.03] border border-primary-500/10'
                          : 'border border-transparent'
                    }`}
                    style={{ width: 'calc(100% - 16px)' }}
                  >
                    <div className="relative flex-shrink-0">
                      <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors overflow-hidden ${isActive ? 'bg-primary-500 text-white' : 'bg-primary-500/10 text-primary-500 border border-primary-500/20 group-hover:bg-primary-500/20'}`}>
                        {shopData?.logo_url ? <img src={shopData.logo_url} className="w-full h-full object-cover" /> : <Store size={20} />}
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1">
                         <div className="flex items-center gap-1.5 min-w-0">
                           {pinned && (
                             <Pin size={12} className="text-primary-500 fill-primary-500 flex-shrink-0" />
                           )}
                           <p className={`text-sm font-black uppercase tracking-tight truncate ${isActive && !isMobileView ? 'text-primary-500' : 'text-slate-900 dark:text-white'}`}>{displayName}</p>
                         </div>
                         <div className="flex items-center gap-1.5 flex-shrink-0">
                           {conv.unreadCount > 0 && (
                             <span className="w-2.5 h-2.5 rounded-full bg-red-500 flex-shrink-0 animate-pulse" />
                           )}
                           {conv.last_message_at && (
                             <span className="text-[10px] font-bold text-slate-400">{format(new Date(conv.last_message_at), 'HH:mm')}</span>
                           )}
                         </div>
                      </div>
                      <p className={`text-xs font-medium truncate ${conv.unreadCount > 0 ? 'text-slate-950 dark:text-white font-black' : 'text-slate-500 dark:text-slate-400'}`}>
                        {conv.last_message || t('messages_start_chat')}
                      </p>
                    </div>
                    <ConversationActionMenu
                      isPinned={pinned}
                      isArchived={archived}
                      onTogglePin={() => handleTogglePin(conv)}
                      onToggleArchive={() => handleToggleArchive(conv)}
                      onRequestDelete={() => setDeleteTarget(conv)}
                    />
                    <ChevronRight size={16} className={`transition-transform flex-shrink-0 ${isActive ? 'text-primary-500 translate-x-1' : 'text-slate-300 group-hover:translate-x-1'}`} />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Main Content: Chat Window (Desktop Split View) */}
      {!isMobileView && (
        <div className="flex-1 min-w-0 flex flex-col bg-slate-50/50 dark:bg-black/10 relative h-full w-full z-20 overflow-hidden">
          {selectedConversation ? (
            <div className="h-full w-full min-w-0 overflow-hidden">
              <ChatWindow 
                conversationId={selectedConversation.id}
                shopId={selectedConversation.shop_id} 
                shopName={selectedConversation.shop?.name}
                avatarUrl={selectedConversation.shop?.logo_url}
                onClose={() => setSelectedConversation(null)}
              />
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-10 space-y-6">
               <motion.div 
                 initial={{ scale: 0.9, opacity: 0 }}
                 animate={{ scale: 1, opacity: 1 }}
                 className="w-32 h-32 bg-primary-500/5 rounded-[40px] flex items-center justify-center text-primary-500 border border-primary-500/10 shadow-inner"
               >
                  <MessageCircle size={64} className="opacity-80" />
               </motion.div>
               <div className="max-w-sm space-y-3">
                  <h3 className="text-lg font-black uppercase tracking-widest text-slate-800 dark:text-white">{t('messages_select_conv')}</h3>
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-widest leading-relaxed">{t('messages_select_conv_desc')}</p>
               </div>
            </div>
          )}
        </div>
      )}

      {/* Mobile Full-Screen Chat Overlay via Portal */}
      {isMobileView && selectedConversation && createPortal(
        <div className="fixed inset-0 z-[9999] h-[100dvh] w-screen bg-white dark:bg-slate-950 flex flex-col overflow-hidden">
          <ChatWindow
            conversationId={selectedConversation.id}
            shopId={selectedConversation.shop_id}
            shopName={selectedConversation.shop?.name}
            avatarUrl={selectedConversation.shop?.logo_url}
            fullScreenMobile
            onBack={() => setSelectedConversation(null)}
            onClose={() => navigate('/')}
          />
        </div>,
        document.body
      )}

      <DeleteConversationModal
        isOpen={Boolean(deleteTarget)}
        title={deleteTargetTitle}
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};

export default UserMessages;
