import { Layout as LayoutIcon, Image as ImageIcon, Store } from 'lucide-react';

export const BenefitGrid = () => {
  const items = [
    { icon: <LayoutIcon className="w-4 h-4 md:w-5 md:h-5" />, title: "Easy Setup", desc: "Start selling in minutes with our intuitive interface." },
    { icon: <ImageIcon className="w-4 h-4 md:w-5 md:h-5" />, title: "Product Showcase", desc: "Upload high-quality images and manage inventory." },
    { icon: <Store className="w-4 h-4 md:w-5 md:h-5" />, title: "Brand Identity", desc: "Customize your shop profile to stand out." }
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 md:gap-8">
      {items.map((item, i) => (
        <div
          key={i}
          className="bg-white dark:bg-slate-900 p-3 md:p-8 rounded-xl md:rounded-2xl border border-slate-200 dark:border-slate-800 flex md:block items-center gap-3 md:space-y-4 shadow-sm hover:shadow-xl transition-all text-left"
        >
          <div className="w-9 h-9 md:w-12 md:h-12 bg-primary-500/10 text-primary-500 rounded-xl md:rounded-2xl flex items-center justify-center flex-shrink-0">
            {item.icon}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-black uppercase tracking-tight text-xs md:text-lg text-slate-900 dark:text-white leading-tight">
              {item.title}
            </h3>
            <p className="text-[11px] md:text-sm text-slate-500 dark:text-slate-400 leading-snug md:leading-relaxed font-medium mt-0.5 md:mt-2">
              {item.desc}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
};
