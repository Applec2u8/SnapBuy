import { Link } from 'react-router-dom';
import { Sparkles, ArrowRight, Play, ShoppingBag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';

export const Hero = () => {
  const { t } = useTranslation();
  return (
    <section className="relative h-[460px] sm:h-[580px] rounded-2xl sm:rounded-3xl overflow-hidden group shadow-xl dark:shadow-2xl border border-slate-200 dark:border-slate-700 bg-gradient-to-br from-white via-primary-50/70 to-indigo-100/80 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
      {/* Background overlays */}
      <div className="absolute inset-0 bg-gradient-to-r from-white/90 via-white/60 to-white/10 dark:from-slate-950 dark:via-slate-900/75 dark:to-transparent z-10" />
      <div className="absolute inset-0 bg-gradient-to-t from-white/60 via-transparent to-transparent dark:from-slate-950/80 dark:via-transparent dark:to-transparent z-10" />
      <img
        src="https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&q=80&w=2000"
        className="absolute inset-0 w-full h-full object-cover opacity-60 dark:opacity-75 group-hover:scale-105 transition-transform duration-1000"
        alt="Hero"
      />

      {/* Floating accent blob */}
      <div className="absolute top-1/3 right-1/4 w-96 h-96 bg-primary-500/15 dark:bg-primary-500/20 rounded-full blur-[100px] z-10 pointer-events-none" />

      <div className="relative z-20 h-full flex flex-col justify-end sm:justify-center px-6 sm:px-14 pb-10 sm:pb-0 max-w-3xl space-y-5">
        {/* Badge */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="inline-flex items-center gap-2 bg-primary-500/10 dark:bg-white/10 backdrop-blur-md border border-primary-500/20 dark:border-white/20 px-3 py-1.5 rounded-full text-primary-700 dark:text-white text-[9px] sm:text-[10px] font-black uppercase tracking-widest w-fit"
        >
          <Sparkles size={10} className="text-amber-500 dark:text-yellow-400" />
          {t('trending')} Summer Collection
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-green-400 animate-pulse" />
        </motion.div>

        {/* Headline */}
        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="text-3xl sm:text-6xl font-black text-slate-900 dark:text-white leading-tight uppercase tracking-tighter"
        >
          Unleash Your{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary-600 to-indigo-600 dark:from-primary-400 dark:to-primary-600 italic">
            Style
          </span>
        </motion.h1>

        {/* Sub */}
        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="text-slate-600 dark:text-slate-300 text-xs sm:text-base max-w-md font-medium leading-relaxed"
        >
          Curated premium products from global brands and local artisans. Experience the future of retail.
        </motion.p>

        {/* CTAs */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="flex flex-wrap gap-3 pt-1"
        >
          <Link
            to="/shop"
            className="inline-flex bg-primary-500 text-white px-5 sm:px-8 py-3 sm:py-3.5 rounded-xl font-black uppercase tracking-widest hover:bg-primary-600 transition-all shadow-xl shadow-primary-500/25 items-center gap-2 text-[10px] sm:text-xs hover:-translate-y-0.5 active:scale-95"
          >
            <ShoppingBag size={14} /> Shop Now <ArrowRight size={14} />
          </Link>
          <Link
            to="/shop"
            className="inline-flex bg-white/90 dark:bg-white/10 backdrop-blur-md border border-slate-200 dark:border-white/20 text-slate-800 dark:text-white px-5 sm:px-7 py-3 sm:py-3.5 rounded-xl font-black uppercase tracking-widest hover:bg-slate-100 dark:hover:bg-white/20 transition-all items-center gap-2 text-[10px] sm:text-xs shadow-sm"
          >
            <Play size={12} className="fill-slate-800 dark:fill-white" /> Browse Shops
          </Link>
        </motion.div>

        {/* Stats row */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.55 }}
          className="flex gap-6 pt-2"
        >
          {[
            { value: '10K+', label: 'Products' },
            { value: '500+', label: 'Shops' },
            { value: '50K+', label: 'Happy Buyers' },
          ].map((s) => (
            <div key={s.label}>
              <p className="text-base sm:text-xl font-black text-slate-900 dark:text-white">{s.value}</p>
              <p className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest">{s.label}</p>
            </div>
          ))}
        </motion.div>
      </div>
    </section>
  );
};
