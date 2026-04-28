import { motion } from 'motion/react';
import { Home, Search, ShoppingCart, User, Sparkles, MessageCircle } from 'lucide-react';
import { Screen } from '../types';
import { cn } from '../lib/utils';

interface NavigationProps {
  activeScreen: Screen;
  setActiveScreen: (screen: Screen) => void;
  cartCount: number;
}

export default function Navigation({ activeScreen, setActiveScreen, cartCount }: NavigationProps) {
  const tabs: { id: Screen; icon: any; label: string }[] = [
    { id: 'home', icon: Home, label: 'Home' },
    { id: 'search', icon: Search, label: 'Search' },
    { id: 'smart', icon: Sparkles, label: 'AI Sync' },
    { id: 'support', icon: MessageCircle, label: 'Suporte' },
    { id: 'cart', icon: ShoppingCart, label: 'Carrinho' },
    { id: 'profile', icon: User, label: 'Perfil' }
  ];

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-[94%] max-w-lg">
      <nav className="bg-white/80 backdrop-blur-xl border border-zinc-200/50 rounded-[2.5rem] p-1.5 flex justify-around items-center shadow-[0_20px_50px_rgba(0,0,0,0.1)]">
        {tabs.map((tab) => {
          const isActive = activeScreen === tab.id;
          const Icon = tab.icon;

          return (
            <button
              key={tab.id}
              onClick={() => setActiveScreen(tab.id)}
              className={cn(
                "relative flex flex-col items-center gap-1 p-3 rounded-full transition-all duration-500",
                isActive ? "text-primary-black" : "text-zinc-400 hover:text-zinc-600"
              )}
            >
              {isActive && (
                <motion.div 
                  layoutId="active-nav-pill"
                  className="absolute inset-0 bg-primary-yellow/20 rounded-full -z-10 border-2 border-primary-black/10"
                  transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                />
              )}
              <Icon size={22} className={cn("transition-transform duration-300", isActive ? "scale-110 stroke-[2.5]" : "stroke-[2]")} />
              <span className={cn(
                "text-[9px] font-black uppercase tracking-widest leading-none transition-all duration-300",
                isActive ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-1 scale-75"
              )}>
                {tab.id === 'cart' && cartCount > 0 ? `${tab.label} (${cartCount})` : tab.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
