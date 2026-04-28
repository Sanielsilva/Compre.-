import { motion, AnimatePresence } from 'motion/react';
import { ShoppingCart, Heart, Plus, Sparkles, TrendingDown } from 'lucide-react';
import { Product } from '../types';
import { cn } from '../lib/utils';

interface ProductCardProps {
  product: Product;
  onAddToCart: (p: Product) => void;
  onSelect: (p: Product) => void;
  key?: string | number;
}

export default function ProductCard({ product, onAddToCart, onSelect }: ProductCardProps) {
  const discountAmount = 15; // Mock discount for visual flair
  
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      whileHover={{ y: -8 }}
      className="vibrant-card group relative flex flex-col h-full bg-white cursor-pointer"
      onClick={() => onSelect(product)}
    >
      <div className="relative aspect-[4/5] overflow-hidden bg-zinc-50/50 group-hover:scale-105 transition-transform duration-700">
        <motion.img
          layoutId={`prod-img-${product.id}`}
          src={product.image}
          alt={product.name}
          className="h-full w-full object-contain transition-transform duration-700 group-hover:scale-110 p-6"
          referrerPolicy="no-referrer"
        />
        
        {/* Elite Glass Badges */}
        <div className="absolute top-4 left-4 flex flex-col gap-2 z-10">
          {product.isFresh && (
            <div className="glass-card !rounded-full px-3 py-1 flex items-center gap-1 border-primary-yellow/30 bg-white/90">
              <Sparkles size={10} className="text-primary-black" />
              <span className="text-[10px] font-black text-primary-black">PREMIUM</span>
            </div>
          )}
          {product.originalPrice && product.originalPrice > product.price && (
            <div className="bg-primary-red text-white text-[10px] font-black px-3 py-1 rounded-full shadow-lg flex items-center gap-1 animate-pulse">
              <TrendingDown size={10} />
              OFERTA AO VIVO
            </div>
          )}
          {product.stock <= 5 && product.stock > 0 && (
            <div className="bg-primary-yellow text-primary-black text-[10px] font-black px-3 py-1 rounded-full shadow-lg flex items-center gap-1 border border-primary-black/10">
              🚀 ÚLTIMAS UNIDADES ({product.stock})
            </div>
          )}
          {product.stock === 0 && (
            <div className="bg-zinc-800 text-white text-[10px] font-black px-3 py-1 rounded-full shadow-lg flex items-center gap-1 grayscale opacity-80">
              🚫 ESGOTADO
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="absolute top-4 right-4 flex flex-col gap-2 opacity-0 group-hover:opacity-100 transition-all translate-x-4 group-hover:translate-x-0 duration-500">
           <button className="glass-card !rounded-full p-2 text-zinc-400 hover:text-primary-red transition-colors bg-white/90">
              <Heart size={16} />
           </button>
        </div>

        {/* Elite Quick Add */}
        <motion.button
          whileHover={product.stock > 0 ? { scale: 1.1, rotate: 90 } : {}}
          whileTap={product.stock > 0 ? { scale: 0.9 } : {}}
          disabled={product.stock === 0}
          onClick={(e) => {
            e.stopPropagation();
            onAddToCart(product);
          }}
          className={cn(
            "absolute bottom-4 right-4 w-12 h-12 rounded-2xl shadow-2xl flex items-center justify-center z-10 transition-all border-2",
            product.stock === 0 ? "bg-zinc-200 border-zinc-300 text-zinc-400 cursor-not-allowed" : "bg-primary-black text-white hover:bg-primary-blue border-primary-yellow shadow-black/40"
          )}
        >
          <Plus size={24} className="stroke-[3]" />
        </motion.button>
      </div>

      <div className="p-6 flex flex-col flex-1 justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-[9px] font-black text-primary-blue uppercase tracking-[0.2em]">{product.category}</span>
            <span className="w-1 h-1 bg-zinc-300 rounded-full"></span>
            <span className="text-[9px] font-bold text-zinc-500 uppercase italic">/{product.unit}</span>
          </div>
          <h3 className="text-base font-bold text-primary-black line-clamp-2 leading-tight group-hover:text-primary-blue transition-colors">
            {product.name}
          </h3>
        </div>

        <div className="flex items-end justify-between gap-1 pt-2 border-t border-zinc-100/50">
          <div className="flex flex-col">
             {product.originalPrice && product.originalPrice > product.price && (
               <span className="text-[10px] font-bold text-zinc-400 line-through decoration-primary-red/50 decoration-2">
                 R$ {product.originalPrice.toFixed(2)}
               </span>
             )}
             <div className="flex items-center gap-1">
                <span className="text-[12px] font-black text-primary-red/60 mt-1">R$</span>
                <span className={cn(
                  "text-2xl font-black text-primary-red tracking-tighter transition-all duration-1000",
                  "price-update-glow"
                )}>
                  {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
             </div>
          </div>
          <p className="text-[8px] font-black text-zinc-300 uppercase tracking-widest mb-1">Elite Stock</p>
        </div>
      </div>
    </motion.div>
  );
}
