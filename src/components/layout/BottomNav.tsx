import { Home, ShoppingBag, Settings, ShoppingCart, MessageCircle } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useCartStore } from '../../store/useCartStore';
import { useUnreadCount } from '../../hooks/useUnreadCount';

const BottomNav = () => {
  const { t } = useTranslation();
  const { items } = useCartStore();
  const cartCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const unreadCount = useUnreadCount();

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-t border-slate-200/80 dark:border-slate-800/70 z-[100] px-1.5 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] flex justify-around items-center shadow-[0_-8px_40px_rgba(0,0,0,0.08)] dark:shadow-[0_-8px_40px_rgba(0,0,0,0.3)]">
      <NavLink
        to="/"
        className={({ isActive }) => `flex flex-col items-center gap-1 flex-1 min-w-0 px-1 transition-all ${isActive ? 'text-primary-500 scale-105' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
      >
        <Home size={20} className="shrink-0" />
        <span className="text-[10px] font-bold tracking-tight truncate max-w-full">{t('nav_home')}</span>
      </NavLink>

      <NavLink
        to="/shop"
        className={({ isActive }) => `flex flex-col items-center gap-1 flex-1 min-w-0 px-1 transition-all ${isActive ? 'text-primary-500 scale-105' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
      >
        <ShoppingBag size={20} className="shrink-0" />
        <span className="text-[10px] font-bold tracking-tight truncate max-w-full">{t('nav_shop')}</span>
      </NavLink>

      <NavLink
        to="/cart"
        className={({ isActive }) => `flex flex-col items-center gap-1 flex-1 min-w-0 px-1 transition-all relative ${isActive ? 'text-primary-500 scale-105' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
      >
        <div className="relative">
          <ShoppingCart size={20} className="shrink-0" />
          {cartCount > 0 && (
            <span className="absolute -top-2 -right-2 bg-primary-500 text-white text-[8px] font-black h-4 w-4 flex items-center justify-center rounded-full border-2 border-white dark:border-slate-900 animate-in zoom-in">
              {cartCount > 9 ? '9+' : cartCount}
            </span>
          )}
        </div>
        <span className="text-[10px] font-bold tracking-tight truncate max-w-full">{t('nav_cart')}</span>
      </NavLink>

      <NavLink
        to="/messages"
        className={({ isActive }) => `flex flex-col items-center gap-1 flex-1 min-w-0 px-1 transition-all relative ${isActive ? 'text-primary-500 scale-105' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
      >
        <div className="relative">
          <MessageCircle size={20} className="shrink-0" />
          {unreadCount > 0 && (
            <span className="absolute -top-2 -right-2 bg-red-500 text-white text-[8px] font-black h-4 w-4 flex items-center justify-center rounded-full border-2 border-white dark:border-slate-900 animate-in zoom-in shadow-sm">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </div>
        <span className="text-[10px] font-bold tracking-tight truncate max-w-full">{t('messages_title', 'Messages')}</span>
      </NavLink>

      <NavLink
        to="/profile"
        className={({ isActive }) => `flex flex-col items-center gap-1 flex-1 min-w-0 px-1 transition-all ${isActive ? 'text-primary-500 scale-105' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
      >
        <Settings size={20} className="shrink-0" />
        <span className="text-[10px] font-bold tracking-tight truncate max-w-full">{t('settings', 'Settings')}</span>
      </NavLink>
    </nav>
  );
};

export default BottomNav;
