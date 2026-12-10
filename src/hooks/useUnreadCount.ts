import { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useAuthStore } from '../store/useAuthStore';
import { playChatNotificationSound } from '../lib/chatSound';

export const useUnreadCount = () => {
  const { user } = useAuthStore();
  const [unreadCount, setUnreadCount] = useState(0);
  const convIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      convIdsRef.current = new Set();
      return;
    }

    const fetchUnread = async () => {
      try {
        // 1. Get all conversation IDs belonging to the user
        const { data: convs, error: convsError } = await supabase
          .from('conversations')
          .select('id')
          .eq('user_id', user.id);

        if (convsError) throw convsError;

        if (convs && convs.length > 0) {
          const convIds = convs.map(c => c.id);
          convIdsRef.current = new Set(convIds);
          // 2. Count messages in those conversations that are unread, not deleted, and sent by others
          const { count, error: countError } = await supabase
            .from('messages')
            .select('*', { count: 'exact', head: true })
            .in('conversation_id', convIds)
            .neq('sender_id', user.id)
            .eq('is_read', false)
            .eq('is_deleted', false);

          if (countError) throw countError;
          setUnreadCount(count || 0);
        } else {
          convIdsRef.current = new Set();
          setUnreadCount(0);
        }
      } catch (err) {
        console.error('Error fetching unread count:', err);
      }
    };

    fetchUnread();

    // 3. Real-time subscription to messages table modifications
    const channelName = `user-unread-messages-${user.id}-${Math.random().toString(36).substring(7)}`;
    const subscription = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*', // Listen to INSERT (new message), UPDATE (marked read/deleted), DELETE
          schema: 'public',
          table: 'messages'
        },
        async (payload) => {
          if (payload.eventType === 'INSERT') {
            const newMsg = payload.new as { id?: string; sender_id?: string; conversation_id?: string };
            if (newMsg.sender_id && newMsg.sender_id !== user.id && newMsg.conversation_id) {
              let belongsToUser = convIdsRef.current.has(newMsg.conversation_id);
              if (!belongsToUser) {
                const { data: conv } = await supabase
                  .from('conversations')
                  .select('id')
                  .eq('id', newMsg.conversation_id)
                  .eq('user_id', user.id)
                  .maybeSingle();
                if (conv) {
                  convIdsRef.current.add(conv.id);
                  belongsToUser = true;
                }
              }
              if (belongsToUser) {
                playChatNotificationSound(newMsg.id);
              }
            }
          }
          void fetchUnread();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(subscription);
    };
  }, [user]);

  return unreadCount;
};
