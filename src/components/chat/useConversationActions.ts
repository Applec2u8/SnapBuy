import { useState, useMemo, useCallback } from 'react';
import { toast } from 'sonner';
import {
  type ConversationRole,
  type ConversationRecord,
  isConversationArchived,
  isConversationPinned,
  sortConversations,
  updateConversationPin,
  updateConversationArchive,
  deleteConversationThread,
} from './conversationUtils';
import type { ChatFilterTab } from './ConversationFilterTabs';

interface UseConversationActionsOptions<T extends ConversationRecord> {
  conversations: T[];
  setConversations: React.Dispatch<React.SetStateAction<T[]>>;
  role: ConversationRole;
  selectedConversation?: T | null;
  onClearSelected?: () => void;
  getDisplayName: (conv: T) => string;
}

export function useConversationActions<T extends ConversationRecord>({
  conversations,
  setConversations,
  role,
  selectedConversation,
  onClearSelected,
  getDisplayName,
}: UseConversationActionsOptions<T>) {
  const [filterTab, setFilterTab] = useState<ChatFilterTab>('active');
  const [deleteTarget, setDeleteTarget] = useState<T | null>(null);
  const [deleting, setDeleting] = useState(false);

  const pinField = role === 'admin' ? 'admin_is_pinned' : 'is_pinned';
  const archiveField = role === 'admin' ? 'admin_is_archived' : 'is_archived';

  const { activeConversations, archivedConversations, archivedUnreadCount } = useMemo(() => {
    const active: T[] = [];
    const archived: T[] = [];
    let unreadInArchived = 0;

    for (const conv of conversations) {
      if (isConversationArchived(conv, role)) {
        archived.push(conv);
        const unread = conv.unreadCount ?? 0;
        if (unread > 0) unreadInArchived += unread;
      } else {
        active.push(conv);
      }
    }

    return {
      activeConversations: sortConversations(active, role),
      archivedConversations: sortConversations(archived, role),
      archivedUnreadCount: unreadInArchived,
    };
  }, [conversations, role]);

  const visibleConversations =
    filterTab === 'archived' ? archivedConversations : activeConversations;

  const handleTogglePin = useCallback(
    async (conv: T) => {
      const nextPinned = !isConversationPinned(conv, role);
      const prevValue = conv[pinField];

      setConversations((prev) =>
        prev.map((c) => (c.id === conv.id ? { ...c, [pinField]: nextPinned } : c))
      );

      try {
        await updateConversationPin(conv.id, nextPinned, role);
        toast.success(nextPinned ? 'Chat pinned to top' : 'Chat unpinned');
      } catch (err: unknown) {
        setConversations((prev) =>
          prev.map((c) => (c.id === conv.id ? { ...c, [pinField]: prevValue } : c))
        );
        console.error('Failed to update pin state:', err);
        toast.error(err instanceof Error ? err.message : 'Failed to update pin status');
      }
    },
    [pinField, role, setConversations]
  );

  const selectedId = selectedConversation?.id;

  const handleToggleArchive = useCallback(
    async (conv: T) => {
      const nextArchived = !isConversationArchived(conv, role);
      const prevValue = conv[archiveField];

      setConversations((prev) =>
        prev.map((c) => (c.id === conv.id ? { ...c, [archiveField]: nextArchived } : c))
      );

      if (selectedId === conv.id && onClearSelected) {
        onClearSelected();
      }

      try {
        await updateConversationArchive(conv.id, nextArchived, role);
        toast.success(nextArchived ? 'Chat archived' : 'Chat restored to Active');
      } catch (err: unknown) {
        setConversations((prev) =>
          prev.map((c) => (c.id === conv.id ? { ...c, [archiveField]: prevValue } : c))
        );
        console.error('Failed to update archive state:', err);
        toast.error(err instanceof Error ? err.message : 'Failed to update archive status');
      }
    },
    [archiveField, onClearSelected, role, selectedId, setConversations]
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleting(true);

    try {
      await deleteConversationThread(target.id);
      setConversations((prev) => prev.filter((c) => c.id !== target.id));
      if (selectedId === target.id && onClearSelected) {
        onClearSelected();
      }
      setDeleteTarget(null);
      toast.success('Conversation deleted');
    } catch (err: unknown) {
      console.error('Failed to delete conversation:', err);
      toast.error(err instanceof Error ? err.message : 'Failed to delete conversation');
    } finally {
      setDeleting(false);
    }
  }, [deleteTarget, onClearSelected, selectedId, setConversations]);

  return {
    filterTab,
    setFilterTab,
    activeConversations,
    archivedConversations,
    visibleConversations,
    archivedUnreadCount,
    deleteTarget,
    setDeleteTarget,
    deleteTargetTitle: deleteTarget ? getDisplayName(deleteTarget) : '',
    deleting,
    handleTogglePin,
    handleToggleArchive,
    handleConfirmDelete,
  };
}
