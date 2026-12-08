import React from 'react';
import {
  Zap,
  Package,
  CreditCard,
  Shield,
  Sparkles,
  Headphones,
  Clock,
  CheckCircle2,
  MessageCircle,
  QrCode,
  HelpCircle,
  Truck,
} from 'lucide-react';

export type QuickReplyRole = 'user' | 'admin';

export interface ChatQuickReply {
  id: string;
  target_role: QuickReplyRole;
  label_en: string;
  message_en: string;
  label_th: string;
  message_th: string;
  icon: string | null;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
}

export const QUICK_REPLY_ICONS: Array<{ name: string; label: string }> = [
  { name: 'Zap', label: 'Lightning' },
  { name: 'CreditCard', label: 'Payment / Card' },
  { name: 'QrCode', label: 'QR / PromptPay' },
  { name: 'Package', label: 'Order / Package' },
  { name: 'Truck', label: 'Shipping' },
  { name: 'Shield', label: 'Account / Security' },
  { name: 'Sparkles', label: 'Promotions' },
  { name: 'Headphones', label: 'Support' },
  { name: 'Clock', label: 'Pending / Wait' },
  { name: 'CheckCircle2', label: 'Resolved' },
  { name: 'HelpCircle', label: 'Question' },
  { name: 'MessageCircle', label: 'Chat' },
];

export const renderQuickReplyIcon = (iconName?: string | null, size = 14): React.ReactNode => {
  const iconMap: Record<string, React.ComponentType<{ size?: number }>> = {
    Package,
    CreditCard,
    Shield,
    Sparkles,
    Headphones,
    Clock,
    CheckCircle2,
    QrCode,
    HelpCircle,
    Truck,
    MessageCircle,
    Zap,
  };
  const Icon = (iconName && iconMap[iconName]) || Zap;
  return React.createElement(Icon, { size });
};
