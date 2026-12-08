import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '../../../../lib/supabase';
import { useAuthStore } from '../../../../store/useAuthStore';
import { ChatWindow } from '../../../Chat/components/ChatWindow';
import { User, MessageCircle, ChevronRight, Loader2, Pin, Archive } from 'lucide-react';
import { format } from 'date-fns';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { isConversationPinned, isConversationArchived } from '../../../../components/chat/conversationUtils';
import { ConversationActionMenu } from '../../../../components/chat/ConversationActionMenu';
import { ConversationFilterButton } from '../../../../components/chat/ConversationFilterButton';
import { DeleteConversationModal } from '../../../../components/chat/DeleteConversationModal';
import { useConversationActions } from '../../../../components/chat/useConversationActions';

const VendorMessages = () => {
  const { shop } = useAuthStore();
  const [conversations, setConversations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedConversation, setSelectedConversation] = useState<any>(null);
  const [isMobileView, setIsMobileView] = useState(window.innerWidth < 768);

  useEffect(() => {
    const handleResize = () => setIsMobileView(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const fetchConversations = useCallback(async (isInitial = true) => {
    if (!shop) return;
    try {
      if (isInitial) setLoading(true);
      const { data, error } = await supabase
        .from('conversations')
        .select('*')
        .eq('shop_id', shop.id)
        .order('last_message_at', { ascending: false });

      if (error) throw error;
      
      const convs = data || [];
      if (convs.length > 0) {
        const userIds = [...new Set(convs.map(c => c.user_id))];
        const { data: profiles } = await supabase
          .from('profiles')
          .select('*')
          .in('id', userIds);
          
        const profileMap: Record<string, any> = {};
        if (profiles) {
          profiles.forEach(p => { profileMap[p.id] = p; });
        }

        // Fetch unread messages for these conversations
        const { data: unreadData } = await supabase
          .from('messages')
          .select('conversation_id')
          .in('conversation_id', convs.map(c => c.id))
          .neq('sender_id', useAuthStore.getState().user?.id) // sender_id is not shop owner's user ID
          .eq('is_read', false)
          .eq('is_deleted', false);

        const unreadMap: Record<string, number> = {};
        if (unreadData) {
          unreadData.forEach(m => {
            unreadMap[m.conversation_id] = (unreadMap[m.conversation_id] || 0) + 1;
          });
        }
        
        convs.forEach(c => {
          c.user = {
            id: c.user_id,
            raw_user_meta_data: {
              full_name: profileMap[c.user_id]?.full_name || 'Customer'
            }
          };
          c.unreadCount = unreadMap[c.id] || 0;
        });
      }
      
      setConversations(convs);
    } catch (error) {
      console.error('Error fetching conversations:', error);
    } finally {
      setLoading(false);
    }
  }, [shop]);

  useEffect(() => {
    if (!shop) return;
    fetchConversations(true);

    const subscription = supabase
      .channel('vendor-sidebar-messages-realtime')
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
          filter: `shop_id=eq.${shop.id}`
        },
        () => {
          fetchConversations(false);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(subscription);
    };
  }, [shop, fetchConversations]);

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
    role: 'admin',
    selectedConversation,
    onClearSelected: () => setSelectedConversation(null),
    getDisplayName: (c) => c.user?.raw_user_meta_data?.full_name || c.user?.email?.split('@')[0] || 'Customer',
  });

  if (loading && conversations.length === 0) {
    return (
      <div className="h-[600px] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="animate-spin text-primary-500 w-8 h-8" />
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Loading Messages...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full bg-white dark:bg-[#0A0C10] rounded-2xl border border-slate-200 dark:border-white/5 shadow-xl overflow-hidden flex" style={{ height: 'calc(100vh - 64px - 48px)' }}>
      
      {/* Sidebar: Conversation List */}
      <div className={`
        ${isMobileView && selectedConversation ? 'hidden' : 'flex'} 
        w-full md:w-80 lg:w-96 border-r border-slate-200 dark:border-white/5 flex-col flex-shrink-0 bg-white dark:bg-[#0A0C10] z-10
      `}>
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-white/5 bg-slate-50/50 dark:bg-white/[0.02] flex flex-col gap-2.5">
          <div className="flex justify-between items-center gap-2">
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-black uppercase tracking-tight text-slate-900 dark:text-white truncate">Customer Messages</h2>
              <p className="text-[10px] font-black text-primary-500 uppercase tracking-widest mt-0.5">
                {filterTab === 'archived'
                  ? `${archivedConversations.length} Archived`
                  : `${activeConversations.length} Active ${activeConversations.length === 1 ? 'Chat' : 'Chats'}`}
              </p>
            </div>
            <div className="flex items-center gap-1.5 flex-shrink-0">
              {conversations.length > 0 && (
                <ConversationFilterButton
                  activeTab={filterTab}
                  onChange={setFilterTab}
                  activeCount={activeConversations.length}
                  archivedCount={archivedConversations.length}
                  archivedUnreadCount={archivedUnreadCount}
                />
              )}
              <button
                onClick={() => fetchConversations(true)}
                disabled={loading}
                className={`p-2 bg-white dark:bg-[#0A0C10] border border-slate-200 dark:border-white/10 rounded-xl text-slate-400 hover:text-primary-500 transition-colors shadow-sm ${loading ? 'animate-spin text-primary-500' : ''}`}
                title="Refresh"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
              </button>
            </div>
          </div>
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-white/5 p-1 rounded-xl">
            <Link 
              to="/messages"
              className="flex-1 py-1.5 text-xs font-bold rounded-lg text-center text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
            >
              Buying
            </Link>
            <div className="flex-1 py-1.5 text-xs font-bold rounded-lg text-center bg-white dark:bg-[#0A0C10] shadow-sm text-primary-500 cursor-default">
              Selling
            </div>
          </div>
        </div>
        
        <div className="flex-1 overflow-y-auto no-scrollbar">
          {visibleConversations.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-10 text-center space-y-4 opacity-60">
               <div className="w-16 h-16 bg-primary-500/10 rounded-full flex items-center justify-center text-primary-500 mb-2">
                 {filterTab === 'archived' ? <Archive size={32} /> : <MessageCircle size={32} />}
               </div>
               <p className="text-sm font-black uppercase tracking-widest text-slate-900 dark:text-white">
                 {filterTab === 'archived' ? 'No archived chats' : 'No messages yet'}
               </p>
               <p className="text-xs font-medium text-slate-500">
                 {filterTab === 'archived'
                   ? 'Archived customer chats will appear here.'
                   : 'When customers contact your shop, they will appear here.'}
               </p>
            </div>
          ) : (
            <div className="py-2">
              {visibleConversations.map((conv) => {
                const isActive = selectedConversation?.id === conv.id;
                const userData = conv.user;
                const displayName = userData?.raw_user_meta_data?.full_name || userData?.email?.split('@')[0] || 'Customer';
                const pinned = isConversationPinned(conv, 'admin');
                const archived = isConversationArchived(conv, 'admin');
                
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
                      <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors ${isActive ? 'bg-primary-500 text-white' : 'bg-primary-500/10 text-primary-500 border border-primary-500/20 group-hover:bg-primary-500/20'}`}>
                        <User size={20} />
                      </div>
                      <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-white dark:bg-[#0A0C10] rounded-full flex items-center justify-center">
                         <div className="w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-white dark:border-[#0A0C10]" />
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
                        {conv.last_message || 'Start chatting...'}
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
                shopId={shop.id} 
                shopName={selectedConversation.user?.raw_user_meta_data?.full_name || selectedConversation.user?.email}
                customerUserId={selectedConversation.user_id}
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
                  <h3 className="text-lg font-black uppercase tracking-widest text-slate-800 dark:text-white">Select a Customer</h3>
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-widest leading-relaxed">Choose a conversation from the list to start chatting in real-time and help your customers.</p>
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
            shopId={shop.id}
            shopName={selectedConversation.user?.raw_user_meta_data?.full_name || selectedConversation.user?.email}
            customerUserId={selectedConversation.user_id}
            fullScreenMobile
            onBack={() => setSelectedConversation(null)}
            onClose={() => setSelectedConversation(null)}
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

export default VendorMessages;
