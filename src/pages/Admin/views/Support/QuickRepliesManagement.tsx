import React, { useState, useEffect, useCallback } from 'react';
import {
  Zap,
  Plus,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  Loader2,
  ToggleLeft,
  ToggleRight,
  Users,
  Headphones,
  Save,
  X,
} from 'lucide-react';
import { supabase } from '../../../../lib/supabase';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import {
  type ChatQuickReply,
  type QuickReplyRole,
  QUICK_REPLY_ICONS,
  renderQuickReplyIcon,
} from '../../../../components/chat/quickReplyUtils';

interface QuickReplyFormState {
  id?: string;
  target_role: QuickReplyRole;
  label_en: string;
  message_en: string;
  label_th: string;
  message_th: string;
  icon: string;
  is_active: boolean;
}

const emptyForm = (role: QuickReplyRole): QuickReplyFormState => ({
  target_role: role,
  label_en: '',
  message_en: '',
  label_th: '',
  message_th: '',
  icon: 'Zap',
  is_active: true,
});

export const QuickRepliesManagement: React.FC = () => {
  const { i18n } = useTranslation();
  const isThai = i18n.language?.toLowerCase().startsWith('th');
  const [activeRole, setActiveRole] = useState<QuickReplyRole>('user');
  const [items, setItems] = useState<ChatQuickReply[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<QuickReplyFormState>(() => emptyForm('user'));

  const fetchItems = useCallback(async (showSpinner = false) => {
    try {
      if (showSpinner) setLoading(true);
      const { data, error } = await supabase
        .from('chat_quick_replies')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });

      if (error) throw error;
      setItems((data as ChatQuickReply[]) || []);
    } catch (err: unknown) {
      console.error('Error fetching quick replies:', err);
      toast.error(err instanceof Error ? err.message : 'Failed to load quick replies');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const { data, error } = await supabase
          .from('chat_quick_replies')
          .select('*')
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true });

        if (error) throw error;
        if (active) setItems((data as ChatQuickReply[]) || []);
      } catch (err: unknown) {
        console.error('Error fetching quick replies:', err);
        toast.error(err instanceof Error ? err.message : 'Failed to load quick replies');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const roleItems = items.filter((i) => i.target_role === activeRole);

  const openCreate = () => {
    setForm(emptyForm(activeRole));
    setShowForm(true);
  };

  const openEdit = (item: ChatQuickReply) => {
    setForm({
      id: item.id,
      target_role: item.target_role,
      label_en: item.label_en,
      message_en: item.message_en,
      label_th: item.label_th,
      message_th: item.message_th,
      icon: item.icon || 'Zap',
      is_active: item.is_active,
    });
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.label_en.trim() || !form.message_en.trim() || !form.label_th.trim() || !form.message_th.trim()) {
      toast.error('Please fill in both English and Thai labels and messages.');
      return;
    }

    setSaving(true);
    try {
      if (form.id) {
        const { error } = await supabase
          .from('chat_quick_replies')
          .update({
            label_en: form.label_en.trim(),
            message_en: form.message_en.trim(),
            label_th: form.label_th.trim(),
            message_th: form.message_th.trim(),
            icon: form.icon,
            is_active: form.is_active,
            updated_at: new Date().toISOString(),
          })
          .eq('id', form.id);

        if (error) throw error;
        toast.success('Quick reply updated');
      } else {
        const maxOrder = roleItems.reduce((acc, cur) => Math.max(acc, cur.sort_order || 0), 0);
        const { error } = await supabase.from('chat_quick_replies').insert([
          {
            target_role: form.target_role,
            label_en: form.label_en.trim(),
            message_en: form.message_en.trim(),
            label_th: form.label_th.trim(),
            message_th: form.message_th.trim(),
            icon: form.icon,
            sort_order: maxOrder + 1,
            is_active: form.is_active,
          },
        ]);

        if (error) throw error;
        toast.success('Quick reply created');
      }

      setShowForm(false);
      await fetchItems();
    } catch (err: unknown) {
      console.error('Error saving quick reply:', err);
      toast.error(err instanceof Error ? err.message : 'Failed to save quick reply');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: ChatQuickReply) => {
    const nextActive = !item.is_active;
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, is_active: nextActive } : i)));
    try {
      const { error } = await supabase
        .from('chat_quick_replies')
        .update({ is_active: nextActive, updated_at: new Date().toISOString() })
        .eq('id', item.id);
      if (error) throw error;
    } catch (err: unknown) {
      setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, is_active: item.is_active } : i)));
      toast.error(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleDelete = async (item: ChatQuickReply) => {
    if (!window.confirm(`Delete "${item.label_en}"?`)) return;
    try {
      const { error } = await supabase.from('chat_quick_replies').delete().eq('id', item.id);
      if (error) throw error;
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      toast.success('Quick reply deleted');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete quick reply');
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= roleItems.length) return;

    const current = roleItems[index];
    const swapWith = roleItems[targetIndex];
    const currentOrder = current.sort_order ?? index;
    const swapOrder = swapWith.sort_order ?? targetIndex;

    const newCurrentOrder = swapOrder === currentOrder ? targetIndex : swapOrder;
    const newSwapOrder = swapOrder === currentOrder ? index : currentOrder;

    try {
      await Promise.all([
        supabase
          .from('chat_quick_replies')
          .update({ sort_order: newCurrentOrder })
          .eq('id', current.id),
        supabase
          .from('chat_quick_replies')
          .update({ sort_order: newSwapOrder })
          .eq('id', swapWith.id),
      ]);
      await fetchItems();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to reorder quick replies');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#0F1116] p-6 rounded-3xl border border-slate-200 dark:border-white/5 shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-sky-500/10 text-sky-500 flex items-center justify-center flex-shrink-0">
            <Zap size={24} />
          </div>
          <div>
            <h2 className="text-xl font-black uppercase tracking-tight text-slate-900 dark:text-white">
              {isThai ? 'จัดการ Quick FAQs และข้อความด่วน' : 'Quick FAQs & Replies'}
            </h2>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">
              {isThai
                ? 'จัดการชุดข้อความอัตโนมัติสองภาษา (TH / EN) สำหรับแชทฝั่งผู้ใช้และแอดมิน'
                : 'Manage bilingual (EN / TH) quick-reply presets for User and Admin chat bars.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary-500 hover:bg-primary-600 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-primary-500/25 transition-all active:scale-95"
        >
          <Plus size={16} />
          <span>{isThai ? 'เพิ่มข้อความด่วน' : 'Add Preset'}</span>
        </button>
      </div>

      {/* Role Tabs */}
      <div className="flex items-center gap-2 bg-slate-100 dark:bg-white/5 p-1.5 rounded-2xl max-w-md">
        <button
          type="button"
          onClick={() => {
            setActiveRole('user');
            setShowForm(false);
          }}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold transition-all ${
            activeRole === 'user'
              ? 'bg-white dark:bg-[#0F1116] text-primary-500 shadow-sm'
              : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
          }`}
        >
          <Users size={15} />
          <span>{isThai ? 'คำถามด่วนฝั่งผู้ใช้' : 'User Quick Prompts'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveRole('admin');
            setShowForm(false);
          }}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold transition-all ${
            activeRole === 'admin'
              ? 'bg-white dark:bg-[#0F1116] text-primary-500 shadow-sm'
              : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
          }`}
        >
          <Headphones size={15} />
          <span>{isThai ? 'ข้อความตอบกลับแอดมิน' : 'Admin Quick Replies'}</span>
        </button>
      </div>

      {/* Create / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-[#0F1116] p-6 rounded-3xl border border-primary-500/20 shadow-lg space-y-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
              {form.id ? 'Edit Quick Preset' : `New ${activeRole === 'user' ? 'User Prompt' : 'Admin Reply'}`}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5"
            >
              <X size={18} />
            </button>
          </div>

          {/* Side-by-Side EN / TH Inputs */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3 p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/5">
              <p className="text-[10px] font-black uppercase tracking-widest text-primary-500">
                English (EN)
              </p>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Button Label (EN)
                </label>
                <input
                  type="text"
                  required
                  value={form.label_en}
                  onChange={(e) => setForm((p) => ({ ...p, label_en: e.target.value }))}
                  placeholder="e.g. Deposit not credited"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0A0C10] border border-slate-200 dark:border-white/10 text-sm font-medium dark:text-white outline-none focus:border-primary-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Full Message (EN)
                </label>
                <textarea
                  rows={3}
                  required
                  value={form.message_en}
                  onChange={(e) => setForm((p) => ({ ...p, message_en: e.target.value }))}
                  placeholder="Message sent when tapped..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0A0C10] border border-slate-200 dark:border-white/10 text-sm font-medium dark:text-white outline-none focus:border-primary-500 resize-none"
                />
              </div>
            </div>

            <div className="space-y-3 p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/5">
              <p className="text-[10px] font-black uppercase tracking-widest text-sky-500">
                Thai (TH)
              </p>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Button Label (TH)
                </label>
                <input
                  type="text"
                  required
                  value={form.label_th}
                  onChange={(e) => setForm((p) => ({ ...p, label_th: e.target.value }))}
                  placeholder="เช่น แจ้งปัญหาการโอนเงิน"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0A0C10] border border-slate-200 dark:border-white/10 text-sm font-medium dark:text-white outline-none focus:border-primary-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Full Message (TH)
                </label>
                <textarea
                  rows={3}
                  required
                  value={form.message_th}
                  onChange={(e) => setForm((p) => ({ ...p, message_th: e.target.value }))}
                  placeholder="ข้อความที่จะถูกส่งเมื่อกดปุ่ม..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0A0C10] border border-slate-200 dark:border-white/10 text-sm font-medium dark:text-white outline-none focus:border-primary-500 resize-none"
                />
              </div>
            </div>
          </div>

          {/* Icon & Active */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                Icon:
              </span>
              {QUICK_REPLY_ICONS.map((ic) => (
                <button
                  key={ic.name}
                  type="button"
                  title={ic.label}
                  onClick={() => setForm((p) => ({ ...p, icon: ic.name }))}
                  className={`p-2 rounded-xl border transition-all ${
                    form.icon === ic.name
                      ? 'bg-primary-500/15 border-primary-500 text-primary-500'
                      : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {renderQuickReplyIcon(ic.name, 15)}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, is_active: !p.is_active }))}
                className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300"
              >
                {form.is_active ? (
                  <ToggleRight size={24} className="text-emerald-500" />
                ) : (
                  <ToggleLeft size={24} className="text-slate-400" />
                )}
                <span>{form.is_active ? 'Active' : 'Hidden'}</span>
              </button>

              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary-500 hover:bg-primary-600 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-primary-500/25 disabled:opacity-60"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                <span>{saving ? 'Saving...' : 'Save Preset'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* List */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="animate-spin text-primary-500 w-7 h-7" />
        </div>
      ) : roleItems.length === 0 ? (
        <div className="bg-white dark:bg-[#0F1116] rounded-3xl border border-slate-200 dark:border-white/5 p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-sky-500/10 text-sky-500 flex items-center justify-center mx-auto">
            <Zap size={22} />
          </div>
          <p className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
            No {activeRole === 'user' ? 'User Prompts' : 'Admin Replies'} Yet
          </p>
          <p className="text-xs text-slate-500">
            Click &ldquo;Add Preset&rdquo; to create your first bilingual quick reply.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {roleItems.map((item, idx) => (
            <div
              key={item.id}
              className={`bg-white dark:bg-[#0F1116] rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all ${
                item.is_active
                  ? 'border-slate-200 dark:border-white/10'
                  : 'border-slate-200/60 dark:border-white/5 opacity-60'
              }`}
            >
              <div className="flex items-start gap-3.5 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-xl bg-sky-500/10 text-sky-500 flex items-center justify-center flex-shrink-0">
                  {renderQuickReplyIcon(item.icon, 18)}
                </div>
                <div className="min-w-0 flex-1 grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="min-w-0">
                    <span className="text-[9px] font-black uppercase tracking-widest text-primary-500">
                      EN • {item.label_en}
                    </span>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2">
                      {item.message_en}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[9px] font-black uppercase tracking-widest text-sky-500">
                      TH • {item.label_th}
                    </span>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2">
                      {item.message_th}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-shrink-0 self-end sm:self-center">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => handleMove(idx, -1)}
                  title="Move up"
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-30"
                >
                  <ArrowUp size={15} />
                </button>
                <button
                  type="button"
                  disabled={idx === roleItems.length - 1}
                  onClick={() => handleMove(idx, 1)}
                  title="Move down"
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-30"
                >
                  <ArrowDown size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleActive(item)}
                  title={item.is_active ? 'Disable' : 'Enable'}
                  className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  {item.is_active ? (
                    <ToggleRight size={22} className="text-emerald-500" />
                  ) : (
                    <ToggleLeft size={22} className="text-slate-400" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  title="Edit"
                  className="p-2 rounded-xl text-slate-400 hover:text-primary-500 hover:bg-primary-500/10"
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(item)}
                  title="Delete"
                  className="p-2 rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-500/10"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
