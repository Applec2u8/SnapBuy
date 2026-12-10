import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../../../lib/supabase';
import { useAuthStore } from '../../../store/useAuthStore';
import { toast } from 'sonner';
import { playChatNotificationSound } from '../../../lib/chatSound';
import {
  enqueueChatSend,
  retryChatSend,
  discardPendingChatSend,
  getPendingJobsForConversation,
  subscribeChatSendQueue,
  resumePendingChatJobs,
  MAX_CHAT_IMAGE_BYTES,
  type PendingChatJob,
} from '../services/chatSendQueue';

function jobToOptimisticMessage(job: PendingChatJob) {
  const previewUrls = (job.files || []).map((f) => URL.createObjectURL(f));
  return {
    id: job.tempId,
    conversation_id: job.conversationId,
    sender_id: job.senderId,
    content: job.content,
    image_url: previewUrls.length > 0 ? previewUrls.join(',') : null,
    reply_to_id: job.replyToId,
    created_at: job.createdAt,
    is_read: false,
    is_deleted: false,
    is_edited: false,
    _status: job.status,
    _error: job.errorMessage,
  };
}

export const useChat = (conversationId?: string, _shopId?: string, customerUserId?: string) => {
  const { user } = useAuthStore();
  const [messages, setMessages] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeConversationId, setActiveConversationId] = useState<string | undefined>(conversationId);
  const readBroadcastChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  useEffect(() => {
    if (conversationId) {
      setActiveConversationId(conversationId);
    }
  }, [conversationId]);

  // Fetch or create conversation
  const getOrCreateConversation = useCallback(async (targetShopId: string) => {
    if (!user) return null;
    try {
      const { data: existing } = await supabase
        .from('conversations')
        .select('id')
        .eq('user_id', user.id)
        .eq('shop_id', targetShopId)
        .maybeSingle();

      if (existing) {
        setActiveConversationId(existing.id);
        return existing.id;
      }

      const { data: created, error: createError } = await supabase
        .from('conversations')
        .insert([{ user_id: user.id, shop_id: targetShopId }])
        .select('id')
        .single();

      if (createError) throw createError;
      setActiveConversationId(created.id);
      return created.id;
    } catch (error: any) {
      console.error('Error getting conversation:', error);
      return null;
    }
  }, [user]);

  // Mark messages as read & broadcast instant read receipt
  const markAsRead = useCallback(async (convId: string) => {
    if (!user) return;
    try {
      let query = supabase
        .from('messages')
        .update({ is_read: true })
        .eq('conversation_id', convId)
        .eq('is_read', false);

      if (customerUserId) {
        query = query.eq('sender_id', customerUserId);
      } else {
        query = query.neq('sender_id', user.id);
      }

      const { data: updatedRows, error } = await query.select('id');
      if (error) throw error;

      if (updatedRows && updatedRows.length > 0) {
        const readIds = updatedRows.map((r: { id: string }) => r.id);
        setMessages((prev) =>
          prev.map((m) => (readIds.includes(m.id) ? { ...m, is_read: true } : m))
        );
        readBroadcastChannelRef.current?.send({
          type: 'broadcast',
          event: 'read_receipt',
          payload: { readerId: user.id, messageIds: readIds },
        });
      }
    } catch (error) {
      console.error('Error marking messages as read:', error);
    }
  }, [user, customerUserId]);

  // Fetch messages + merge any pending IndexedDB jobs
  const fetchMessages = useCallback(async (convId: string) => {
    try {
      setLoading(true);
      const [{ data, error }, pendingJobs] = await Promise.all([
        supabase
          .from('messages')
          .select('*')
          .eq('conversation_id', convId)
          .order('created_at', { ascending: true }),
        getPendingJobsForConversation(convId),
      ]);

      if (error) throw error;
      const serverMessages = data || [];
      const optimisticPending = pendingJobs.map(jobToOptimisticMessage);
      setMessages([...serverMessages, ...optimisticPending]);

      if (pendingJobs.some((j) => j.status === 'sending')) {
        void resumePendingChatJobs();
      }

      await markAsRead(convId);
    } catch (error: any) {
      console.error('Error fetching messages:', error);
    } finally {
      setLoading(false);
    }
  }, [markAsRead]);

  // Upload image (kept for compatibility, 10MB limit)
  const uploadImage = async (file: File) => {
    if (!user) return null;
    if (file.size > MAX_CHAT_IMAGE_BYTES) {
      toast.error(`${file.name} exceeds the 10 MB limit.`);
      return null;
    }
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}-${Math.random()}.${fileExt}`;
      const filePath = `${user.id}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('chat-images')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data } = supabase.storage
        .from('chat-images')
        .getPublicUrl(filePath);

      return data.publicUrl;
    } catch (error: any) {
      console.error('Error uploading image:', error);
      toast.error('Failed to upload image');
      return null;
    }
  };

  // Instant optimistic send via background queue
  const sendMessage = async (
    content: string,
    filesOrImageUrl?: File[] | string,
    replyToId?: string | null
  ) => {
    if (!user || !activeConversationId) return;
    const files = Array.isArray(filesOrImageUrl) ? filesOrImageUrl : [];
    if (!content.trim() && files.length === 0) return;

    await enqueueChatSend({
      conversationId: activeConversationId,
      senderId: user.id,
      content: content.trim(),
      files,
      replyToId: replyToId || null,
    });
  };

  const retrySend = useCallback(async (tempId: string) => {
    await retryChatSend(tempId);
  }, []);

  const discardPendingSend = useCallback(async (tempId: string) => {
    await discardPendingChatSend(tempId);
  }, []);

  // Soft-delete messages
  const deleteMessages = async (ids: string[]) => {
    if (!user || ids.length === 0) return;
    try {
      const { data, error } = await supabase
        .from('messages')
        .update({ is_deleted: true, content: '', image_url: null })
        .in('id', ids)
        .eq('sender_id', user.id)
        .select();
      if (error) throw error;

      if (!data || data.length === 0) {
        toast.error('Failed to delete: RLS Policy issue. Make sure to run the UPDATE policy in Supabase.');
        return;
      }

      setMessages((prev) =>
        prev.map((m) =>
          ids.includes(m.id) ? { ...m, is_deleted: true, content: '', image_url: null } : m
        )
      );
      toast.success(ids.length > 1 ? `${ids.length} messages deleted` : 'Message deleted');
    } catch (error: any) {
      toast.error('Failed to delete message');
      console.error(error);
    }
  };

  // Edit a message
  const editMessage = async (id: string, newContent: string) => {
    if (!user || !newContent.trim()) return;
    try {
      const { data, error } = await supabase
        .from('messages')
        .update({ content: newContent.trim(), is_edited: true })
        .eq('id', id)
        .eq('sender_id', user.id)
        .select();
      if (error) throw error;

      if (!data || data.length === 0) {
        toast.error('Failed to edit: RLS Policy issue. Make sure to run the UPDATE policy in Supabase.');
        return;
      }

      setMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, content: newContent.trim(), is_edited: true } : m))
      );
    } catch (error: any) {
      toast.error('Failed to edit message');
      console.error(error);
    }
  };

  // Subscribe to background send queue events
  useEffect(() => {
    if (!activeConversationId) return;

    return subscribeChatSendQueue((event) => {
      if (event.type === 'added') {
        if (event.job.conversationId !== activeConversationId) return;
        const optimistic = jobToOptimisticMessage(event.job);
        setMessages((prev) => (prev.some((m) => m.id === optimistic.id) ? prev : [...prev, optimistic]));
      } else if (event.type === 'updated') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === event.tempId
              ? { ...m, _status: event.status, _error: event.errorMessage }
              : m
          )
        );
      } else if (event.type === 'completed') {
        if (event.conversationId !== activeConversationId) return;
        const persisted = event.message;
        setMessages((prev) => {
          const alreadyHasPersisted = prev.some((m) => m.id === persisted.id);
          if (alreadyHasPersisted) {
            return prev.filter((m) => m.id !== event.tempId);
          }
          const hasTemp = prev.some((m) => m.id === event.tempId);
          if (hasTemp) {
            return prev.map((m) => (m.id === event.tempId ? persisted : m));
          }
          return [...prev, persisted];
        });
      } else if (event.type === 'removed') {
        setMessages((prev) => prev.filter((m) => m.id !== event.tempId));
      }
    });
  }, [activeConversationId]);

  // Setup real-time subscription (postgres_changes + instant read_receipt broadcast)
  useEffect(() => {
    if (!activeConversationId) return;

    fetchMessages(activeConversationId);

    const instanceSuffix = Math.random().toString(36).slice(2, 8);
    const subscription = supabase
      .channel(`chat:${activeConversationId}:${instanceSuffix}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${activeConversationId}` },
        async (payload) => {
          setMessages((prev) => (prev.some((m) => m.id === payload.new.id) ? prev : [...prev, payload.new]));
          const shouldMarkRead = customerUserId
            ? payload.new.sender_id === customerUserId
            : payload.new.sender_id !== user?.id;
          if (shouldMarkRead) {
            playChatNotificationSound(payload.new.id);
            await markAsRead(activeConversationId);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'messages', filter: `conversation_id=eq.${activeConversationId}` },
        (payload) => {
          setMessages((prev) => prev.map((m) => (m.id === payload.new.id ? { ...m, ...payload.new } : m)));
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'messages', filter: `conversation_id=eq.${activeConversationId}` },
        (payload) => {
          setMessages((prev) => prev.filter((m) => m.id !== payload.old.id));
        }
      )
      .subscribe();

    const readChannel = supabase
      .channel(`chat-read:${activeConversationId}`)
      .on('broadcast', { event: 'read_receipt' }, (msg) => {
        const payload = msg.payload as { readerId?: string; messageIds?: string[] } | undefined;
        if (!payload?.messageIds || payload.readerId === user?.id) return;
        const idSet = new Set(payload.messageIds);
        setMessages((prev) =>
          prev.map((m) => (idSet.has(m.id) ? { ...m, is_read: true } : m))
        );
      })
      .subscribe();

    readBroadcastChannelRef.current = readChannel;

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void markAsRead(activeConversationId);
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      readBroadcastChannelRef.current = null;
      supabase.removeChannel(subscription);
      supabase.removeChannel(readChannel);
    };
  }, [activeConversationId, fetchMessages, user, customerUserId, markAsRead]);

  return {
    messages,
    loading,
    sendMessage,
    retrySend,
    discardPendingSend,
    deleteMessages,
    editMessage,
    uploadImage,
    getOrCreateConversation,
    activeConversationId,
  };
};
