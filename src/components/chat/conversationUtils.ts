import { supabase } from '../../lib/supabase';

export type ConversationRole = 'user' | 'admin';

export interface ConversationRecord {
  id: string;
  user_id?: string;
  shop_id?: string;
  last_message?: string | null;
  last_message_at?: string | null;
  is_pinned?: boolean | null;
  is_archived?: boolean | null;
  admin_is_pinned?: boolean | null;
  admin_is_archived?: boolean | null;
  unreadCount?: number;
  [key: string]: unknown;
}

export const isConversationPinned = (conv: ConversationRecord | null | undefined, role: ConversationRole): boolean =>
  Boolean(role === 'admin' ? conv?.admin_is_pinned : conv?.is_pinned);

export const isConversationArchived = (conv: ConversationRecord | null | undefined, role: ConversationRole): boolean =>
  Boolean(role === 'admin' ? conv?.admin_is_archived : conv?.is_archived);

export const sortConversations = <T extends ConversationRecord>(
  convs: T[],
  role: ConversationRole
): T[] => {
  return [...convs].sort((a, b) => {
    const aPinned = isConversationPinned(a, role) ? 1 : 0;
    const bPinned = isConversationPinned(b, role) ? 1 : 0;
    if (aPinned !== bPinned) return bPinned - aPinned;

    const aTime = a.last_message_at ? new Date(a.last_message_at).getTime() : 0;
    const bTime = b.last_message_at ? new Date(b.last_message_at).getTime() : 0;
    return bTime - aTime;
  });
};

export const updateConversationPin = async (
  conversationId: string,
  nextPinned: boolean,
  role: ConversationRole
) => {
  const payload = role === 'admin' ? { admin_is_pinned: nextPinned } : { is_pinned: nextPinned };
  const { data, error } = await supabase
    .from('conversations')
    .update(payload)
    .eq('id', conversationId)
    .select('id');

  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error('Permission denied while updating conversation.');
  }
};

export const updateConversationArchive = async (
  conversationId: string,
  nextArchived: boolean,
  role: ConversationRole
) => {
  const payload = role === 'admin' ? { admin_is_archived: nextArchived } : { is_archived: nextArchived };
  const { data, error } = await supabase
    .from('conversations')
    .update(payload)
    .eq('id', conversationId)
    .select('id');

  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error('Permission denied while updating conversation.');
  }
};

export const deleteConversationThread = async (conversationId: string) => {
  const { data, error } = await supabase
    .from('conversations')
    .delete()
    .eq('id', conversationId)
    .select('id');

  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error('Permission denied while deleting conversation.');
  }
};
