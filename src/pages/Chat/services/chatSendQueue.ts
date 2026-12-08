import { supabase } from '../../../lib/supabase';
import { toast } from 'sonner';

export const MAX_CHAT_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface PendingChatJob {
  tempId: string;
  conversationId: string;
  senderId: string;
  content: string;
  replyToId: string | null;
  files: File[];
  createdAt: string;
  status: 'sending' | 'failed';
  errorMessage?: string;
}

type QueueEvent =
  | { type: 'added'; job: PendingChatJob }
  | { type: 'updated'; tempId: string; status: 'sending' | 'failed'; errorMessage?: string }
  | { type: 'completed'; tempId: string; conversationId: string; message: Record<string, unknown> }
  | { type: 'removed'; tempId: string };

type QueueListener = (event: QueueEvent) => void;

const DB_NAME = 'SnapBuyChatQueueDB';
const DB_VERSION = 1;
const STORE_NAME = 'pending_sends';

function openQueueDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'tempId' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function saveJobToDB(job: PendingChatJob): Promise<void> {
  try {
    const db = await openQueueDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(job);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('IndexedDB saveJobToDB failed:', err);
  }
}

async function deleteJobFromDB(tempId: string): Promise<void> {
  try {
    const db = await openQueueDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(tempId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('IndexedDB deleteJobFromDB failed:', err);
  }
}

export async function getPendingJobsForConversation(conversationId: string): Promise<PendingChatJob[]> {
  try {
    const db = await openQueueDB();
    return await new Promise<PendingChatJob[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const all = (req.result as PendingChatJob[]) || [];
        resolve(all.filter((j) => j.conversationId === conversationId));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

async function getAllPendingJobs(): Promise<PendingChatJob[]> {
  try {
    const db = await openQueueDB();
    return await new Promise<PendingChatJob[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as PendingChatJob[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

const listeners = new Set<QueueListener>();
const activeExecutions = new Set<string>();

export function subscribeChatSendQueue(listener: QueueListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emit(event: QueueEvent) {
  listeners.forEach((fn) => fn(event));
}

async function uploadChatImage(senderId: string, file: File): Promise<string> {
  if (file.size > MAX_CHAT_IMAGE_BYTES) {
    throw new Error(`${file.name} exceeds the 10 MB upload limit.`);
  }
  const fileExt = file.name.split('.').pop() || 'png';
  const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}.${fileExt}`;
  const filePath = `${senderId}/${fileName}`;

  const { error: uploadError } = await supabase.storage
    .from('chat-images')
    .upload(filePath, file);

  if (uploadError) throw uploadError;

  const { data } = supabase.storage
    .from('chat-images')
    .getPublicUrl(filePath);

  return data.publicUrl;
}

async function executeJob(job: PendingChatJob): Promise<void> {
  if (activeExecutions.has(job.tempId)) return;
  activeExecutions.add(job.tempId);

  try {
    let finalImageUrl: string | null = null;
    if (job.files && job.files.length > 0) {
      const urls = await Promise.all(job.files.map((f) => uploadChatImage(job.senderId, f)));
      if (urls.length > 0) {
        finalImageUrl = urls.join(',');
      }
    }

    const { data: inserted, error } = await supabase
      .from('messages')
      .insert([
        {
          conversation_id: job.conversationId,
          sender_id: job.senderId,
          content: job.content.trim() || '',
          image_url: finalImageUrl,
          reply_to_id: job.replyToId || null,
        },
      ])
      .select('*')
      .single();

    if (error) throw error;

    await supabase
      .from('conversations')
      .update({
        last_message: job.content.trim() || (finalImageUrl ? '📷 Sent an image' : ''),
        last_message_at: new Date().toISOString(),
      })
      .eq('id', job.conversationId);

    await deleteJobFromDB(job.tempId);
    emit({
      type: 'completed',
      tempId: job.tempId,
      conversationId: job.conversationId,
      message: inserted as Record<string, unknown>,
    });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : 'Failed to send message';
    const updated: PendingChatJob = { ...job, status: 'failed', errorMessage };
    await saveJobToDB(updated);
    emit({ type: 'updated', tempId: job.tempId, status: 'failed', errorMessage });
    toast.error(errorMessage);
  } finally {
    activeExecutions.delete(job.tempId);
  }
}

export async function enqueueChatSend(params: {
  conversationId: string;
  senderId: string;
  content: string;
  files?: File[];
  replyToId?: string | null;
}): Promise<PendingChatJob> {
  const job: PendingChatJob = {
    tempId: `temp-${crypto.randomUUID()}`,
    conversationId: params.conversationId,
    senderId: params.senderId,
    content: params.content.trim(),
    replyToId: params.replyToId || null,
    files: params.files || [],
    createdAt: new Date().toISOString(),
    status: 'sending',
  };

  await saveJobToDB(job);
  emit({ type: 'added', job });
  // Fire and forget — runs independently of component lifecycle
  void executeJob(job);
  return job;
}

export async function retryChatSend(tempId: string): Promise<void> {
  const jobs = await getAllPendingJobs();
  const job = jobs.find((j) => j.tempId === tempId);
  if (!job) return;
  const resetJob: PendingChatJob = { ...job, status: 'sending', errorMessage: undefined };
  await saveJobToDB(resetJob);
  emit({ type: 'updated', tempId, status: 'sending' });
  void executeJob(resetJob);
}

export async function discardPendingChatSend(tempId: string): Promise<void> {
  await deleteJobFromDB(tempId);
  emit({ type: 'removed', tempId });
}

export async function resumePendingChatJobs(): Promise<void> {
  const jobs = await getAllPendingJobs();
  for (const job of jobs) {
    if (job.status === 'sending' && !activeExecutions.has(job.tempId)) {
      void executeJob(job);
    }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    void resumePendingChatJobs();
  });
  setTimeout(() => {
    void resumePendingChatJobs();
  }, 400);
}
