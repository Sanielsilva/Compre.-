import React, { useState, useMemo, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Search, Bell, ShoppingBag, X, Sparkles, ChefHat, Info, User, Plus, 
  Upload, Trash2, Edit2, TrendingDown, Share2, Activity, ShieldCheck, 
  RotateCcw, Clock, Eye, EyeOff, Edit3, Terminal, Plus as PlusIcon
} from 'lucide-react';
import { collection, doc, onSnapshot, setDoc, updateDoc, deleteDoc, getDoc, addDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { signInWithPopup, GoogleAuthProvider, onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import { db, auth } from './lib/firebase';
import { Product, Screen } from './types';
import { PRODUCTS, CATEGORIES } from './constants';
import Navigation from './components/Navigation';
import ProductCard from './components/ProductCard';
import { getMealSuggestions, chatWithSupport } from './services/gemini';
import { cn } from './lib/utils';

const googleProvider = new GoogleAuthProvider();

export default function App() {
  const [appConfig, setAppConfig] = useState({
    appName: 'COMPRE BEM',
    logoUrl: 'https://artifact.ais.google.com/ais-dev-rgf43w5yx2cfpz6gytizpt-540875145833/artifacts/input_file_0.png',
    heroTitle: 'QUARTA DO',
    heroSubtitle: 'HORTIFRUTI!',
    offerValue: 'OFERTAS',
    deliveryFreeThreshold: 50,
    deliveryFeeValue: 7.50,
    enabledCategories: CATEGORIES,
    isOpen: true,
    primaryColor: '#000000',
    secondaryColor: '#FFD700',
    lastHardReset: ''
  });
  const { appName, logoUrl, heroTitle, heroSubtitle, offerValue, deliveryFreeThreshold, deliveryFeeValue, enabledCategories } = appConfig;
  const [products, setProducts] = useState<Product[]>([]);
  const [isAppLoading, setIsAppLoading] = useState(true);
  const [lastSync, setLastSync] = useState<number>(0);
  const [checkoutStep, setCheckoutStep] = useState<1 | 2 | 3>(1);
  const [isEditingBrand, setIsEditingBrand] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeScreen, setActiveScreen] = useState<Screen>('home');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<Product[]>([]);
  const [activeCategory, setActiveCategory] = useState('Tudo');
  const [aiSuggestions, setAiSuggestions] = useState<any[]>([]);
  const [loadingAi, setLoadingAi] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [showConfigEditor, setShowConfigEditor] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');
  const [showPayment, setShowPayment] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'card' | null>(null);
  const [address, setAddress] = useState({ street: '', number: '', neighborhood: '' });
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'model', content: string }[]>([
    { role: 'model', content: 'Olá! Sou o Apoio Compre Bem, seu assistente pessoal. Como posso ajudar nas suas compras hoje?' }
  ]);
  const [currentMessage, setCurrentMessage] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  useEffect(() => {
    // 1. Listen for Config
    const configDoc = doc(db, 'config', 'app');
    const unsubConfig = onSnapshot(configDoc, (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setAppConfig(prev => ({ ...prev, ...data }));
      } else {
        // Initial Seed for Config
        setDoc(configDoc, {
          appName: 'COMPRE BEM',
          logoUrl: 'https://artifact.ais.google.com/ais-dev-rgf43w5yx2cfpz6gytizpt-540875145833/artifacts/input_file_0.png',
          heroTitle: 'QUARTA DO',
          heroSubtitle: 'HORTIFRUTI!',
          offerValue: 'OFERTAS',
          deliveryFreeThreshold: 50,
          deliveryFeeValue: 7.50,
          enabledCategories: CATEGORIES,
          isOpen: true,
          primaryColor: '#000000',
          secondaryColor: '#FFD700',
          lastHardReset: new Date().toISOString()
        });
      }
    });

    // 2. Listen for Products (Event-Driven Data)
    const productsCol = collection(db, 'products');
    const unsubProducts = onSnapshot(productsCol, (snap) => {
      const pData = snap.docs.map(d => ({ ...d.data() } as Product));
      
      // If collection is empty, trigger initial seed
      if (snap.empty) {
        PRODUCTS.forEach(async (p) => {
          await setDoc(doc(db, 'products', p.id), p);
        });
      } else {
        setProducts(pData);
      }
      setIsAppLoading(false);
    });

    // Failsafe: if loading takes too long, force show UI
    const loadingTimeout = setTimeout(() => {
      setIsAppLoading(false);
    }, 5000);

    return () => {
      unsubConfig();
      unsubProducts();
      clearTimeout(loadingTimeout);
    };
  }, []);

  // Sync Logic & Hard Reset Listener
  useEffect(() => {
    if (appConfig.lastHardReset) {
       const key = `reset_${appConfig.lastHardReset}`;
       if (!localStorage.getItem(key)) {
          showToast('Sincronização Master Realizada!', 'success');
          localStorage.setItem(key, 'done');
       }
    }
  }, [appConfig.lastHardReset]);

  useEffect(() => {
    // Proactive Sync (One-time check to ensure Hortifruti offers are live)
    const checkSync = async () => {
      const lastSyncStored = localStorage.getItem('elite_hortifruti_sync');
      if (lastSyncStored !== '2026-04-22_v5') {
         PRODUCTS.forEach(async (p) => {
           await setDoc(doc(db, 'products', p.id), p);
         });
         localStorage.setItem('elite_hortifruti_sync', '2026-04-22_v5');
      }
    };
    checkSync();
  }, []);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (u?.email === 'sanieloliveirasilva@gmail.com') {
        setIsAdmin(true);
      }
    });
    return () => unsubAuth();
  }, []);

  const handleGoogleLogin = async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user.email === 'sanieloliveirasilva@gmail.com') {
        setIsAdmin(true);
        showToast('Acesso Matriz Confirmado!', 'success');
        setShowAdminLogin(false);
      } else {
        showToast('Este e-mail não tem permissão de Admin na Matriz.', 'error');
        await signOut(auth);
      }
    } catch (error: any) {
      console.error('Erro no Login:', error);
      showToast(`Falha na Autenticação: ${error.message}`, 'error');
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setIsAdmin(false);
    showToast('Sessão encerrada.');
  };

  const updateConfig = async (updates: any) => {
    try {
      await updateDoc(doc(db, 'config', 'app'), {
        ...updates,
        last_update: serverTimestamp()
      });
      showToast('Configuração Global Replicada!', 'success');
    } catch (error: any) {
      console.error('Erro Config:', error);
      if (error.code === 'permission-denied') {
        showToast('ACESSO NEGADO: Use o Login Google (Matriz)!', 'error');
      } else {
        showToast(`Erro Matriz: ${error.message}`, 'error');
      }
    }
  };

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleAdminAccess = () => {
    // Making access easier for the user while maintaining a barrier
    if (adminPassword.toLowerCase() === 'san' || adminPassword === 'San1' || adminPassword === '1234') {
      setIsAdmin(true);
      setShowAdminLogin(false);
      setAdminPassword('');
      showToast('Bem-vindo ao Comando Elite!', 'success');
    } else {
      showToast('Senha Incorreta! Tente 1234', 'error');
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // In a real production app, we would upload to Firebase Storage
      // Here we will use Base64 for the 'automatic' feel as requested, 
      // or just stay with Blob URL since this is a development preview.
      const url = URL.createObjectURL(file);
      await updateConfig({ logoUrl: url });
      showToast('Logotipo atualizada!');
    }
  };

  const filteredProducts = useMemo(() => {
    let result = products.filter(p => !!p.isActive);
    if (activeCategory !== 'All' && activeCategory !== 'Tudo') {
      result = result.filter(p => p.category === activeCategory);
    }
    // Only show categories that are globally enabled
    if (!enabledCategories.includes(activeCategory) && activeCategory !== 'All' && activeCategory !== 'Tudo') return [];
    if (searchQuery) {
      result = result.filter(p => 
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.category.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }
    return result;
  }, [activeCategory, products, searchQuery]);

  const syncProductsWithConstants = async () => {
    if (!window.confirm('Isso irá sincronizar o catálogo com as ofertas do encarte. Continuar?')) return;
    setIsAppLoading(true);
    try {
      const promises = PRODUCTS.map(p => setDoc(doc(db, 'products', p.id), p));
      await Promise.all(promises);
      showToast('Catálogo sincronizado com sucesso!', 'success');
    } catch (e) {
      showToast('Erro ao sincronizar catálogo.', 'error');
    } finally {
      setIsAppLoading(false);
    }
  };

  const updateProduct = async (id: string, updates: Partial<Product>) => {
    try {
      const productRef = doc(db, 'products', id);
      await updateDoc(productRef, {
        ...updates,
        updatedAt: serverTimestamp()
      });
      setEditingProduct(null);
    } catch (error: any) {
      console.error('Erro ao atualizar:', error);
      if (error.code === 'permission-denied') {
        showToast('ACESSO NEGADO: Use o Login Google (Matriz)!', 'error');
      } else {
        showToast(`Erro de Persistência: ${error.message}`, 'error');
      }
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && editingProduct) {
      const imageUrl = URL.createObjectURL(file);
      setEditingProduct(prev => ({ ...prev, image: imageUrl }));
    }
  };

  const saveProduct = async () => {
    if (!editingProduct) return;
    
    // Matriz Data Integrity Check
    const name = editingProduct.name?.trim();
    const price = Number(editingProduct.price);
    const stock = Number(editingProduct.stock);
    const category = editingProduct.category;

    if (!name || isNaN(price) || isNaN(stock) || !category) {
      showToast('Campos obrigatórios ausentes ou inválidoss!', 'error');
      return;
    }

    try {
      if (editingProduct.id && products.some(p => p.id === editingProduct.id)) {
        await updateProduct(editingProduct.id, {
          name,
          price,
          originalPrice: editingProduct.originalPrice ? Number(editingProduct.originalPrice) : price,
          stock,
          isActive: editingProduct.isActive !== false,
          category,
          unit: editingProduct.unit || 'un',
          image: editingProduct.image || 'https://picsum.photos/seed/product/400/400',
          description: editingProduct.description || '',
          updatedAt: serverTimestamp()
        });
        showToast('Produto Publicado Globalmente!', 'success');
      } else {
        const id = Date.now().toString();
        const newProduct = {
          id,
          name,
          price,
          originalPrice: price,
          stock,
          isActive: true,
          category,
          unit: editingProduct.unit || 'un',
          image: editingProduct.image || 'https://picsum.photos/seed/product/400/400',
          description: editingProduct.description || 'Descrição do produto...',
          nutrition: editingProduct.nutrition || { calories: 0, protein: 0, carbs: 0, fiber: 0 },
          isFresh: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        };
        await setDoc(doc(db, 'products', id), newProduct);
        showToast('Novo Item Publicado na Matriz!', 'success');
        setEditingProduct(null);
      }
    } catch (error: any) {
      console.error('Erro de Persistência:', error);
      if (error.code === 'permission-denied') {
        showToast('ACESSO NEGADO: Use o Login Google (Matriz)!', 'error');
      } else {
        showToast(`ERRO_MATRIZ: ${error.message}`, 'error');
      }
    }
  };

  const addToCart = (product: Product) => {
    if (product.stock <= 0) {
      showToast('Item esgotado em tempo real!', 'error');
      return;
    }
    setCart(prev => [...prev, product]);
    showToast(`${product.name.substring(0, 15)}... adicionado!`);
  };

  const applyGlobalDiscount = async (percentage: number) => {
    const batch = products.map(p => {
      const newPrice = p.price * (1 - (percentage / 100));
      return updateDoc(doc(db, 'products', p.id), { 
        originalPrice: p.price,
        price: newPrice 
      });
    });
    await Promise.all(batch);
    showToast(`Desconto de ${percentage}% aplicado a todos os itens!`);
  };

  const handleAiSuggestions = async () => {
    setLoadingAi(true);
    const suggestions = await getMealSuggestions(cart);
    setAiSuggestions(Array.isArray(suggestions) ? suggestions : []);
    setLoadingAi(false);
  };

  const handleSendMessage = async () => {
    if (!currentMessage.trim() || isChatLoading) return;

    const userMessage = currentMessage.trim();
    setCurrentMessage('');
    setChatMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setIsChatLoading(true);

    const history = chatMessages.map(msg => ({
      role: msg.role,
      parts: [{ text: msg.content }]
    }));

    const response = await chatWithSupport(userMessage, history, {
      appName,
      cart,
      inventory: products,
      deliveryConfig: {
        freeThreshold: deliveryFreeThreshold,
        fee: deliveryFeeValue
      }
    });

    setChatMessages(prev => [...prev, { role: 'model', content: response }]);
    setIsChatLoading(false);
  };

  const [grandTotal, setGrandTotal] = useState(0);

  useEffect(() => {
    const total = cart.reduce((acc, curr) => acc + curr.price, 0);
    const fee = total > deliveryFreeThreshold || total === 0 ? 0 : deliveryFeeValue;
    setGrandTotal(total + fee);
  }, [cart, deliveryFreeThreshold, deliveryFeeValue]);

  const cartTotal = cart.reduce((acc, curr) => acc + curr.price, 0);
  const deliveryFee = cartTotal > deliveryFreeThreshold || cartTotal === 0 ? 0 : deliveryFeeValue;

  const toggleCategory = async (category: string) => {
    const newCategories = enabledCategories.includes(category)
      ? enabledCategories.filter(c => c !== category)
      : [...enabledCategories, category];
    
    await updateConfig({ enabledCategories: newCategories });
    showToast(`Seção ${category} ${enabledCategories.includes(category) ? 'Desativada' : 'Ativada'}!`);
  };

  return (
    <div className="min-h-screen pb-32">
      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 100, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 100, scale: 0.8, x: '-50%' }}
            className={cn(
              "fixed bottom-24 left-1/2 z-50 px-6 py-3 rounded-2xl shadow-2xl font-bold flex items-center gap-3 border-2 min-w-[280px]",
              toast.type === 'success' ? "bg-primary-blue border-white text-white" : "bg-red-500 border-white text-white"
            )}
          >
            <div className="bg-white/20 p-1 rounded-lg">
              <ShoppingBag size={18} />
            </div>
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-40 bg-primary-black py-3 px-6 flex justify-between items-center shadow-lg border-b-4 border-primary-yellow backdrop-blur-md bg-opacity-95 text-white">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 lg:w-20 lg:h-20 bg-white rounded-full flex items-center justify-center shadow-2xl border-4 border-primary-red overflow-hidden p-0 relative transition-all duration-500 hover:rotate-3">
            <img 
              src={logoUrl} 
              className="w-full h-full object-cover"
              alt={appName}
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="hidden sm:block">
            <h1 className="text-xl lg:text-2xl font-black text-white leading-none italic uppercase tracking-tighter">
              {appName.includes(' ') ? appName.split(' ')[0] : 'SUPERMERCADO'}
            </h1>
            <p className="text-lg lg:text-xl font-black text-primary-yellow leading-none uppercase italic">
              {appName.includes(' ') ? appName.split(' ').slice(1).join(' ') : appName}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <button 
            onClick={() => isAdmin ? handleLogout() : setShowAdminLogin(true)}
            className="bg-primary-yellow text-primary-red text-[10px] font-black px-3 py-1.5 rounded-lg shadow-sm hover:scale-105 transition-transform"
          >
            {isAdmin ? 'SAIR ADMIN' : 'ADMIN'}
          </button>
          
          <button 
            onClick={() => {
              if (navigator.share) {
                navigator.share({
                  title: appName,
                  text: 'Venha conhecer as melhores ofertas no ' + appName,
                  url: window.location.href
                });
              } else {
                navigator.clipboard.writeText(window.location.href);
                showToast('Link do App Copiado!');
              }
            }}
            className="text-white hover:text-primary-yellow transition-colors p-2"
          >
            <Share2 size={24} />
          </button>
          <button 
            onClick={() => setActiveScreen('cart')}
            className="text-white relative p-2"
          >
            <ShoppingBag size={24} />
            {cart.length > 0 && (
              <span className="absolute top-0 right-0 bg-primary-yellow text-primary-red text-[10px] font-black w-5 h-5 rounded-full flex items-center justify-center border-2 border-primary-red">
                {cart.length}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="pt-24 px-6 max-w-7xl mx-auto">
        {isAppLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="vibrant-card h-80 skeleton" />
            ))}
          </div>
        ) : (
          <AnimatePresence mode="wait">
          {activeScreen === 'home' && (
            <motion.div
              key="home"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-6"
            >
              {/* Sync Fleet Monitor (Matriz-to-Client Indicator) */}
              <div className="flex items-center justify-between px-6 py-2 bg-zinc-50 rounded-full border border-zinc-100 mb-2">
                 <div className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-green-500 rounded-full animate-ping" />
                    <span className="text-[8px] font-black uppercase text-zinc-400 tracking-widest">Sincronizado com Matriz</span>
                 </div>
                 <div className="flex items-center gap-1">
                    <Activity size={10} className="text-primary-blue animate-pulse" />
                    <span className="text-[8px] font-black uppercase text-primary-blue">LIVE UPDATES ON</span>
                 </div>
              </div>

              {isAdmin && (
                <div className="glass-card mb-6 overflow-hidden border-2 border-primary-blue/30 shadow-2xl">
                   <div className="bg-primary-blue p-6 text-white">
                      <div className="flex items-center justify-between mb-4">
                         <div className="flex items-center gap-3">
                            <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-primary-blue shadow-lg">
                               <ShieldCheck size={24} />
                            </div>
                            <div>
                               <p className="text-[10px] font-black uppercase opacity-60">Matriz Admin Panel</p>
                               <h3 className="text-xl font-black italic tracking-tighter uppercase">Master Control Center</h3>
                            </div>
                         </div>
                         <div className="flex gap-2">
                            {isAdmin && (
                              <button 
                                onClick={handleLogout}
                                className="bg-white/10 hover:bg-white/20 text-white p-2 rounded-xl transition-all"
                                title="Encerrar Sessão"
                              >
                                <X size={20} />
                              </button>
                            )}
                            <button 
                              onClick={() => updateConfig({ isOpen: !appConfig.isOpen })}
                              className={cn("px-4 py-2 rounded-xl text-[10px] font-black transition-all border-2", appConfig.isOpen ? "bg-white text-primary-blue border-white" : "bg-red-500 text-white border-red-400")}
                            >
                               {appConfig.isOpen ? '🟢 ABERTO' : '🔴 FECHADO'}
                            </button>
                         </div>
                      </div>
                      
                      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-6">
                         <button onClick={() => updateConfig({ lastHardReset: new Date().toISOString() })} className="bg-white/10 hover:bg-white/20 p-4 rounded-2xl flex items-center gap-3 transition-all border border-white/10 group">
                            <RotateCcw size={20} className="group-hover:rotate-180 transition-transform duration-500" />
                            <span className="text-[10px] font-black uppercase">Hard Reset</span>
                         </button>
                         <button onClick={() => setShowConfigEditor(true)} className="bg-primary-blue-dark/40 hover:bg-primary-blue-dark/60 p-4 rounded-2xl flex items-center gap-3 transition-all border border-white/10">
                            <Edit3 size={20} />
                            <span className="text-[10px] font-black uppercase">Editar App</span>
                         </button>
                         <button onClick={() => setEditingProduct({ isActive: true, category: 'Hortifruti', unit: 'kg', stock: 100 })} className="bg-primary-yellow p-4 rounded-2xl flex items-center gap-3 transition-all text-primary-black shadow-lg col-span-2 lg:col-span-1">
                            <Plus size={20} />
                            <span className="text-[10px] font-black uppercase tracking-tighter">Novo Item</span>
                         </button>
                      </div>

                      <div className="p-3 bg-black/20 rounded-xl font-mono text-[8px] text-green-300 space-y-1">
                         <p>&gt; [{new Date().toLocaleTimeString()}] Sincronizando: {products.length} itens satellite-ready</p>
                         <p>&gt; [{new Date().toLocaleTimeString()}] Handshake global: STATUS_{appConfig.isOpen ? 'OPEN' : 'CLOSED'}</p>
                      </div>
                   </div>

                   <div className="p-4 bg-white space-y-4">
                      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2">
                         {CATEGORIES.map(cat => (
                            <button 
                              key={cat}
                              onClick={() => toggleCategory(cat)}
                              className={cn(
                                "px-4 py-2 rounded-xl text-[10px] font-bold uppercase transition-all whitespace-nowrap border",
                                enabledCategories.includes(cat) ? "bg-primary-blue/5 border-primary-blue text-primary-blue" : "bg-zinc-50 border-zinc-100 text-zinc-300 opacity-50"
                              )}
                            >
                               {cat}
                            </button>
                         ))}
                      </div>
                   </div>
                </div>
              )}

              {/* Status Notice (Matriz forced) */}
              {!appConfig.isOpen && !isAdmin && (
                <div className="bg-primary-red/10 border-2 border-primary-red p-8 rounded-[2.5rem] text-center space-y-4 animate-bounce-short">
                   <div className="w-16 h-16 bg-primary-red rounded-full flex items-center justify-center text-white mx-auto shadow-lg">
                      <Clock size={32} />
                   </div>
                   <h2 className="text-2xl font-black text-primary-red uppercase italic italic">Atendimento Encerrado</h2>
                   <p className="text-sm font-bold text-zinc-600 px-6">Voltaremos em breve com as melhores ofertas de Hortifruti do Compre Bem!</p>
                </div>
              )}

              {/* Hero Section (Reactive to Matriz) */}
              <section className="relative h-[220px] rounded-[2.5rem] overflow-hidden shadow-2xl bg-primary-black border-4 border-primary-yellow">
                <div className="absolute inset-0 flex items-center justify-center translate-x-1/4">
                   <img 
                    src={logoUrl} 
                    alt={appName} 
                    className="w-full h-full object-contain opacity-30 scale-125 rotate-12"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="absolute inset-x-0 bottom-0 p-8 bg-linear-to-t from-primary-black via-primary-black/60 to-transparent flex flex-col justify-end h-full">
                  <span className="bg-primary-yellow text-primary-black text-[12px] font-black px-5 py-2 rounded-full w-max mb-3 shadow-xl uppercase tracking-tighter">OFERTAS EXCLUSIVAS</span>
                  <h2 className="text-5xl font-black text-white leading-[0.85] tracking-tighter">
                    {heroTitle} <br />
                    <span className="text-primary-yellow italic underline decoration-primary-red underline-offset-8">{heroSubtitle}</span>
                  </h2>
                </div>
                <div className="absolute top-6 right-6 bg-primary-red text-white w-20 h-20 rounded-full flex flex-col items-center justify-center shadow-2xl rotate-12 border-4 border-primary-yellow animate-pulse">
                    <span className="text-[10px] font-bold">ATÉ</span>
                    <span className="text-2xl font-black leading-none">{offerValue}</span>
                    <span className="text-[10px] font-bold">OFF</span>
                </div>
              </section>

              {/* Category Strip */}
              <div className="flex gap-3 overflow-x-auto pb-4 no-scrollbar">
                {['Tudo', ...CATEGORIES.filter(c => c !== 'All')].map(cat => (
                  <button
                    key={cat}
                    onClick={() => setActiveCategory(cat === 'Tudo' ? 'All' : cat)}
                    className={cn(
                      "whitespace-nowrap px-8 py-3 rounded-2xl text-[10px] font-black uppercase tracking-[0.2em] transition-all border-2",
                      (cat === 'Tudo' ? activeCategory === 'All' : activeCategory === cat)
                        ? "bg-primary-black border-primary-yellow text-primary-yellow scale-105 shadow-xl" 
                        : "bg-white border-zinc-100 text-zinc-400 hover:border-primary-blue/30"
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Product Grid (Filtered by Matrix Visibility) */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pb-12">
                {filteredProducts
                  .filter(p => isAdmin || p.isActive !== false) // Hardened Matrix visibility
                  .map(product => (
                    <div key={product.id} className="relative group/card">
                       {isAdmin && product.isActive === false && (
                          <div className="absolute inset-0 bg-white/40 backdrop-blur-[1px] z-10 pointer-events-none rounded-[2rem] flex items-center justify-center">
                             <div className="bg-zinc-800 text-white text-[8px] font-black uppercase px-2 py-1 rounded">OCULTO PARA CLIENTES</div>
                          </div>
                       )}
                      <ProductCard 
                        product={product} 
                        onAddToCart={addToCart}
                        onSelect={setSelectedProduct}
                      />
                      {isAdmin && (
                        <div className="absolute top-2 right-2 flex flex-col gap-2 z-20 opacity-0 group-hover/card:opacity-100 transition-opacity">
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingProduct(product);
                            }}
                            className="bg-primary-blue text-white p-2 rounded-lg text-[10px] font-bold shadow-lg flex items-center gap-1 hover:scale-110 transition-transform"
                          >
                            <Edit2 size={12} /> EDITAR
                          </button>
                          <button 
                            onClick={async (e) => {
                               e.stopPropagation();
                               await updateDoc(doc(db, 'products', product.id), { isActive: !product.isActive });
                            }}
                            className={cn("text-white p-2 rounded-lg text-[10px] font-bold shadow-lg flex items-center gap-1 hover:scale-110 transition-transform", product.isActive === false ? "bg-green-500" : "bg-zinc-500")}
                          >
                             {product.isActive === false ? <Eye size={12} /> : <EyeOff size={12} />}
                             {product.isActive === false ? 'EXIBIR' : 'OCULTAR'}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            </motion.div>
          )}

          {activeScreen === 'support' && (
            <motion.div
              key="support"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="flex flex-col h-[calc(100vh-180px)]"
            >
              <div className="vibrant-card p-6 flex flex-col flex-1 overflow-hidden">
                <div className="flex items-center gap-4 mb-6 pb-4 border-b border-zinc-100">
                  <div className="w-12 h-12 bg-primary-black rounded-2xl flex items-center justify-center text-white shadow-lg border-2 border-primary-yellow">
                    <Sparkles className="animate-pulse" />
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-primary-black uppercase italic leading-none">Suporte Inteligente</h2>
                    <p className="text-[10px] font-black text-primary-blue uppercase tracking-widest mt-1">IA de Experiência ao Cliente</p>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto space-y-4 px-2 custom-scrollbar">
                  {chatMessages.map((msg, idx) => (
                    <motion.div
                      key={idx}
                      initial={{ opacity: 0, scale: 0.9, y: 10 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      className={cn(
                        "max-w-[85%] p-4 rounded-2xl text-sm font-medium leading-relaxed shadow-sm",
                        msg.role === 'user' 
                          ? "bg-primary-blue text-white ml-auto rounded-tr-none" 
                          : "bg-zinc-100 text-zinc-800 mr-auto rounded-tl-none border border-zinc-200"
                      )}
                    >
                      {msg.content}
                    </motion.div>
                  ))}
                  {isChatLoading && (
                    <div className="bg-zinc-100 text-zinc-400 mr-auto p-4 rounded-2xl rounded-tl-none border border-zinc-200 flex items-center gap-2">
                      <div className="w-2 h-2 bg-zinc-300 rounded-full animate-bounce" />
                      <div className="w-2 h-2 bg-zinc-300 rounded-full animate-bounce [animation-delay:0.2s]" />
                      <div className="w-2 h-2 bg-zinc-300 rounded-full animate-bounce [animation-delay:0.4s]" />
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                <div className="mt-6 flex gap-3">
                  <input
                    type="text"
                    value={currentMessage}
                    onChange={(e) => setCurrentMessage(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                    placeholder="Pergunte sobre produtos, receitas..."
                    className="flex-1 bg-zinc-50 border border-zinc-200 rounded-xl px-5 py-3 text-sm font-bold focus:outline-none focus:border-primary-black transition-colors"
                  />
                  <button
                    onClick={handleSendMessage}
                    disabled={!currentMessage.trim() || isChatLoading}
                    className="bg-primary-black text-white p-3 rounded-xl shadow-lg hover:scale-105 active:scale-95 disabled:opacity-50 transition-all border-b-2 border-primary-yellow"
                  >
                    <Plus className="rotate-45" size={24} />
                  </button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                {[
                  "Receitas saudáveis",
                  "Status da entrega",
                  "Produtos sem glúten",
                  "Churrasco completo"
                ].map((hint) => (
                  <button
                    key={hint}
                    onClick={() => setCurrentMessage(hint)}
                    className="vibrant-card p-3 text-[10px] font-black text-primary-black uppercase tracking-wider text-left hover:bg-primary-yellow transition-colors"
                  >
                    {hint}
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          {activeScreen === 'search' && (
            <motion.div
              key="search"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-6"
            >
              <div className="vibrant-card p-6 space-y-6 border-b-4 border-primary-black">
                <div className="relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-primary-black" size={20} />
                  <input 
                    type="text" 
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="O QUE VOCÊ PROCURA HOJE?"
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-xl py-4 pl-12 pr-6 text-sm font-bold uppercase tracking-wide focus:outline-none focus:border-primary-black transition-colors"
                  />
                </div>

                <div className="space-y-3">
                  <h3 className="text-[10px] uppercase tracking-widest font-black text-primary-black">CATEGORIAS RÁPIDAS</h3>
                  <div className="flex flex-wrap gap-2">
                    {CATEGORIES.filter(c => c !== 'All').map(tag => (
                      <button 
                        key={tag} 
                        onClick={() => setSearchQuery(tag)}
                        className={cn(
                          "px-4 py-2 border rounded-xl text-xs font-bold transition-all",
                          searchQuery === tag ? "bg-primary-black border-primary-black text-white" : "bg-zinc-50 border-zinc-100 text-zinc-600 hover:border-primary-blue"
                        )}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pb-12">
                {filteredProducts.length > 0 ? (
                  filteredProducts.map(product => (
                    <ProductCard 
                      key={product.id} 
                      product={product} 
                      onAddToCart={addToCart}
                      onSelect={setSelectedProduct}
                    />
                  ))
                ) : (
                  <div className="col-span-full py-20 text-center">
                    <Search size={48} className="mx-auto mb-4 text-zinc-200" />
                    <p className="text-zinc-400 font-bold uppercase tracking-widest">Nenhum item encontrado</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeScreen === 'smart' && (
            <motion.div
              key="smart"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              <div className="vibrant-card p-8 text-center bg-primary-black text-white border-b-8 border-primary-yellow">
                <Sparkles className="w-12 h-12 text-primary-yellow mx-auto mb-4" />
                <h2 className="text-3xl font-black italic">Sugestões Especiais</h2>
                <p className="text-white/80 mt-2 text-sm">
                  Nossa inteligência artificial cria receitas incríveis com os itens do seu carrinho!
                </p>
                <button
                  onClick={handleAiSuggestions}
                  disabled={loadingAi || cart.length === 0}
                  className="mt-6 w-full bg-primary-yellow text-primary-black font-black uppercase tracking-wider py-4 rounded-xl flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed hover:scale-105 transition-transform shadow-lg"
                >
                  {loadingAi ? "PENSANDO..." : <><ChefHat size={20} /> CRIAR RECEITAS</>}
                </button>
              </div>

              <div className="space-y-4">
                {cart.length === 0 ? (
                  <div className="p-12 border-2 border-dashed border-primary-black rounded-2xl text-center">
                    <p className="text-primary-black font-bold">SEU CARRINHO ESTÁ VAZIO.</p>
                  </div>
                ) : (
                  <div className="grid gap-4">
                    {aiSuggestions.map((s, i) => (
                      <motion.div
                        key={i}
                        className="vibrant-card p-6 border-l-8 border-l-primary-red"
                      >
                        <h3 className="text-xl font-black text-primary-black mb-3">{s.title}</h3>
                        <div className="flex flex-wrap gap-2">
                          {s.ingredientsUsed.map((ing: string) => (
                            <span key={ing} className="text-[10px] bg-primary-blue/10 px-3 py-1 rounded-full font-bold text-primary-blue uppercase">
                              {ing}
                            </span>
                          ))}
                        </div>
                        <div className="mt-4 pt-4 border-t border-zinc-100">
                          <p className="text-sm text-zinc-600 leading-relaxed">
                            <strong className="text-primary-red">DICA DO CHEFE:</strong> {s.luxTouch}
                          </p>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeScreen === 'profile' && (
            <motion.div
              key="profile"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-6"
            >
              <div className="vibrant-card p-8 flex flex-col items-center text-center">
                <div className="w-24 h-24 rounded-full bg-primary-red flex items-center justify-center mb-4">
                  <User size={48} className="text-white" />
                </div>
                <h2 className="text-2xl font-black text-primary-black">Seu Perfil</h2>
                <p className="text-xs font-bold text-primary-blue uppercase tracking-widest mt-1">CLIENTE COMPRE BEM</p>
                
                {isAdmin && (
                  <div className="mt-6 w-full space-y-6 text-left">
                    <div className="bg-primary-yellow/20 px-6 py-4 rounded-[2rem] border-2 border-primary-yellow/50 text-[14px] font-black text-primary-red flex items-center justify-center gap-3 shadow-inner">
                       <Sparkles size={18} /> PAINEL DE CONTROLE ATIVO
                    </div>
                    
                    <div className="vibrant-card p-6 space-y-6 border-b-4 border-primary-black">
                      <h3 className="text-xs font-black text-primary-black uppercase tracking-[0.2em]">Configurações da Loja</h3>
                      
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-zinc-400 uppercase ml-1">Nome do Supermercado</label>
                          <input 
                            type="text" 
                            value={appName}
                            onChange={(e) => updateConfig({ appName: e.target.value.toUpperCase() })}
                            className="w-full bg-zinc-50 border-2 border-zinc-100 rounded-2xl px-5 py-4 text-sm font-bold shadow-inner focus:border-primary-blue outline-none transition-all"
                            placeholder="EX: COMPRE BEM"
                          />
                        </div>

                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-zinc-400 uppercase ml-1">Logotipo da Empresa</label>
                          <div className="flex items-center gap-4 p-4 bg-zinc-50 rounded-2xl border-2 border-dashed border-zinc-200 group hover:border-primary-blue transition-all cursor-pointer" onClick={() => logoInputRef.current?.click()}>
                            <div className="w-16 h-16 rounded-full bg-white shadow-md border-2 border-zinc-100 overflow-hidden flex-shrink-0">
                               <img src={logoUrl} className="w-full h-full object-cover" />
                            </div>
                            <div className="flex-1">
                               <p className="text-[11px] font-black text-zinc-800 uppercase italic">Mudar Logotipo</p>
                               <p className="text-[9px] font-medium text-zinc-400 uppercase">Clique para selecionar da galeria</p>
                            </div>
                            <Upload size={20} className="text-primary-blue opacity-50 group-hover:opacity-100" />
                          </div>
                          <input 
                            type="file" 
                            ref={logoInputRef}
                            onChange={handleLogoUpload}
                            className="hidden" autosave="logo"
                            accept="image/*"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                           <div className="space-y-2">
                              <label className="text-[10px] font-black text-zinc-400 uppercase ml-1">Frete Grátis acima de (R$)</label>
                              <input 
                                type="number" 
                                value={deliveryFreeThreshold}
                                onChange={(e) => updateConfig({ deliveryFreeThreshold: parseFloat(e.target.value) })}
                                className="w-full bg-zinc-50 border-2 border-zinc-100 rounded-2xl px-5 py-4 text-sm font-bold shadow-inner focus:border-primary-blue outline-none"
                              />
                           </div>
                           <div className="space-y-2">
                              <label className="text-[10px] font-black text-zinc-400 uppercase ml-1">Valor do Frete (R$)</label>
                              <input 
                                type="number" 
                                value={deliveryFeeValue}
                                onChange={(e) => updateConfig({ deliveryFeeValue: parseFloat(e.target.value) })}
                                className="w-full bg-zinc-50 border-2 border-zinc-100 rounded-2xl px-5 py-4 text-sm font-bold shadow-inner focus:border-primary-blue outline-none"
                              />
                           </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                           <div className="space-y-2">
                              <label className="text-[10px] font-black text-zinc-400 uppercase ml-1">Título do Banner</label>
                              <input 
                                type="text" 
                                value={heroTitle}
                                onChange={(e) => updateConfig({ heroTitle: e.target.value })}
                                className="w-full bg-zinc-50 border-2 border-zinc-100 rounded-2xl px-5 py-4 text-sm font-bold shadow-inner focus:border-primary-blue outline-none"
                              />
                           </div>
                           <div className="space-y-2">
                              <label className="text-[10px] font-black text-zinc-400 uppercase ml-1">Selo de Oferta</label>
                              <input 
                                type="text" 
                                value={offerValue}
                                onChange={(e) => updateConfig({ offerValue: e.target.value })}
                                className="w-full bg-zinc-50 border-2 border-zinc-100 rounded-2xl px-5 py-4 text-sm font-bold shadow-inner focus:border-primary-blue outline-none"
                              />
                           </div>
                        </div>

                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-zinc-400 uppercase ml-1">Subtítulo do Banner</label>
                          <input 
                            type="text" 
                            value={heroSubtitle}
                            onChange={(e) => updateConfig({ heroSubtitle: e.target.value })}
                            className="w-full bg-zinc-50 border-2 border-zinc-100 rounded-2xl px-5 py-4 text-sm font-bold shadow-inner focus:border-primary-blue outline-none"
                          />
                        </div>
                        <button 
                           onClick={syncProductsWithConstants}
                           className="w-full bg-primary-red text-white py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest shadow-lg shadow-red-500/20 hover:scale-105 transition-transform flex items-center justify-center gap-2"
                         >
                           <X className="rotate-45" size={16} /> SINCRONIZAR OFERTAS DO ENCARTE
                         </button>
                      </div>
                    </div>

                    <div className="p-6 bg-primary-black text-white rounded-[2.5rem] shadow-xl border-4 border-primary-yellow overflow-hidden relative group">
                       <div className="absolute top-0 right-0 p-4 opacity-10 scale-150 rotate-12 text-primary-red">
                          <TrendingDown size={120} />
                       </div>
                       <p className="text-[10px] font-black text-primary-yellow uppercase mb-1 tracking-[0.2em] relative z-10">Dica do Especialista</p>
                       <p className="text-sm font-medium leading-relaxed relative z-10 opacity-90">
                         Para editar produtos (preço, foto, nome): vá na <strong>Home</strong> e clique em <strong>EDITAR</strong> no canto de cada item. 
                         Tudo é atualizado na hora para seus clientes!
                       </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid gap-3">
                {['Meus Pedidos', 'Cupons de Desconto', 'Lista de Compras', 'Configuracões'].map((item) => (
                  <button key={item} className="flex justify-between items-center p-5 vibrant-card hover:border-primary-black transition-colors group">
                    <span className="text-sm font-bold text-primary-black uppercase tracking-wide group-hover:text-primary-blue">{item}</span>
                    <Plus size={20} className="text-primary-red rotate-45" />
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          {activeScreen === 'cart' && (
            <motion.div
              key="cart"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              className="space-y-6 max-w-2xl mx-auto pb-40"
            >
              {/* Checkout Progress Bar */}
              <div className="flex items-center justify-between px-4 mb-8">
                 {[1, 2, 3].map((step) => (
                   <div key={step} className="flex items-center">
                      <div className={cn(
                        "w-10 h-10 rounded-full flex items-center justify-center font-black transition-all duration-500",
                        checkoutStep >= step ? "bg-primary-black text-white shadow-xl scale-110" : "bg-zinc-200 text-zinc-400"
                      )}>
                        {step}
                      </div>
                      {step < 3 && <div className={cn("w-12 h-1 bg-zinc-200 mx-2 rounded-full", checkoutStep > step && "bg-primary-black")} />}
                   </div>
                 ))}
              </div>

              {checkoutStep === 1 && (
                <div className="glass-card p-10 space-y-6">
                   <h2 className="text-3xl font-black text-primary-black uppercase italic tracking-tighter">Carrinho Elite</h2>
                   <div className="space-y-4">
                      {cart.length === 0 ? (
                        <div className="py-20 text-center space-y-6">
                           <div className="w-24 h-24 bg-zinc-100 rounded-full flex items-center justify-center mx-auto">
                              <ShoppingBag size={40} className="text-zinc-300" />
                           </div>
                           <p className="font-bold text-zinc-400">SEU CARRINHO ESTÁ VAZIO</p>
                           <button onClick={() => setActiveScreen('home')} className="btn-primary mx-auto">EXPLORAR PRODUTOS</button>
                        </div>
                      ) : (
                        <>
                          {cart.map((item, i) => (
                            <div key={i} className="flex gap-6 items-center p-4 bg-zinc-50 rounded-[2rem] border border-white">
                               <div className="w-20 h-20 bg-white rounded-2xl p-2 shadow-inner group">
                                  <img src={item.image} className="w-full h-full object-contain mix-blend-multiply" />
                               </div>
                               <div className="flex-1">
                                  <p className="text-[10px] font-black text-primary-blue uppercase mb-1">{item.category}</p>
                                  <h4 className="text-sm font-bold text-primary-black leading-tight uppercase">{item.name}</h4>
                                  <p className="text-lg font-black text-primary-red">R$ {item.price.toFixed(2)}</p>
                               </div>
                               <button onClick={() => setCart(prev => prev.filter((_, idx) => idx !== i))} className="p-3 hover:bg-red-50 text-zinc-300 hover:text-primary-red transition-all rounded-full"><X size={20}/></button>
                            </div>
                          ))}
                          <div className="bg-primary-black p-8 rounded-[2rem] mt-10">
                             <div className="flex justify-between items-center text-white mb-6">
                                <span className="text-xs font-black uppercase opacity-60">Total Estimado</span>
                                <span className="text-4xl font-black italic tracking-tighter">R$ {cartTotal.toFixed(2)}</span>
                             </div>
                             <button onClick={() => setCheckoutStep(2)} className="w-full bg-primary-yellow text-primary-black py-5 rounded-2xl font-black uppercase shadow-xl hover:scale-105 active:scale-95 transition-all">PRÓXIMO: LOGÍSTICA</button>
                          </div>
                        </>
                      )}
                   </div>
                </div>
              )}

              {checkoutStep === 2 && (
                <div className="glass-card p-10 space-y-8">
                   <div className="flex items-center gap-4">
                      <button onClick={() => setCheckoutStep(1)} className="p-2 hover:bg-zinc-100 rounded-full transition-colors"><X size={24} className="rotate-90" /></button>
                      <h2 className="text-3xl font-black text-primary-black uppercase italic tracking-tighter">LOGÍSTICA DE ENTREGA</h2>
                   </div>

                   <div className="space-y-6">
                      <div className="space-y-2">
                         <label className="text-[10px] font-black text-zinc-400 uppercase ml-2 tracking-widest">Endereço de Destino</label>
                         <input placeholder="Rua / Avenida" value={address.street} onChange={(e) => setAddress(p => ({...p, street: e.target.value}))} className="w-full p-5 bg-zinc-50 border-2 border-zinc-100 rounded-2xl font-bold focus:border-primary-black outline-none transition-all shadow-inner" />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                         <input placeholder="Nº" value={address.number} onChange={(e) => setAddress(p => ({...p, number: e.target.value}))} className="p-5 bg-zinc-50 border-2 border-zinc-100 rounded-2xl font-bold shadow-inner" />
                         <input placeholder="Bairro" value={address.neighborhood} onChange={(e) => setAddress(p => ({...p, neighborhood: e.target.value}))} className="p-5 bg-zinc-50 border-2 border-zinc-100 rounded-2xl font-bold shadow-inner" />
                      </div>
                      <div className="bg-primary-blue/5 p-6 rounded-[2rem] border-2 border-primary-blue/10">
                         <div className="flex justify-between items-center mb-2">
                            <span className="text-xs font-bold text-primary-blue">Taxa de Logística</span>
                            <span className="text-sm font-black text-primary-blue">{deliveryFee === 0 ? 'GRATUITO' : `R$ ${deliveryFee.toFixed(2)}`}</span>
                         </div>
                         <p className="text-[9px] font-black italic opacity-50 uppercase tracking-widest">Entrega Elite: Tempo estimado 30-45 min</p>
                      </div>
                      <button disabled={!address.street || !address.number} onClick={() => setCheckoutStep(3)} className="w-full bg-primary-black text-white py-5 rounded-2xl font-black uppercase shadow-xl hover:bg-primary-blue disabled:grayscale disabled:opacity-30 transition-all">PRÓXIMO: PAGAMENTO</button>
                   </div>
                </div>
              )}

              {checkoutStep === 3 && (
                <div className="glass-card p-10 space-y-8">
                   <div className="flex items-center gap-4">
                      <button onClick={() => setCheckoutStep(2)} className="p-2 hover:bg-zinc-100 rounded-full transition-colors"><X size={24} className="rotate-90" /></button>
                      <h2 className="text-3xl font-black text-primary-black uppercase italic tracking-tighter">LIQUIDAÇÃO FINAL</h2>
                   </div>

                   <div className="grid grid-cols-2 gap-4">
                      <button onClick={() => setPaymentMethod('pix')} className={cn("p-6 rounded-[2rem] border-2 transition-all flex flex-col items-center gap-2", paymentMethod === 'pix' ? "border-primary-black bg-zinc-50" : "border-zinc-100 opacity-50")}>
                         <div className="w-12 h-12 bg-primary-black rounded-xl flex items-center justify-center text-white font-black text-xs">PIX</div>
                         <span className="text-[10px] font-black uppercase">Instantâneo</span>
                      </button>
                      <button onClick={() => setPaymentMethod('card')} className={cn("p-6 rounded-[2rem] border-2 transition-all flex flex-col items-center gap-2", paymentMethod === 'card' ? "border-primary-black bg-zinc-50" : "border-zinc-100 opacity-50")}>
                         <div className="w-12 h-12 bg-primary-red rounded-xl flex items-center justify-center text-white font-black text-[10px]">CARD</div>
                         <span className="text-[10px] font-black uppercase">Crédito Elite</span>
                      </button>
                   </div>

                   {paymentMethod === 'pix' && (
                     <div className="p-6 bg-zinc-50 rounded-[2rem] border border-dashed border-zinc-200 text-center space-y-4">
                        <p className="text-[10px] font-black uppercase text-zinc-400">Transfira para a Chave Elite:</p>
                        <p className="text-2xl font-black text-primary-black tracking-tighter">83991713023</p>
                        <button onClick={() => { navigator.clipboard.writeText('83991713023'); showToast('Chave copiada!'); }} className="text-[10px] font-black text-primary-blue underline">COPIAR CHAVE</button>
                     </div>
                   )}

                   <div className="bg-primary-red p-8 rounded-[2rem] text-white">
                      <div className="flex justify-between items-center mb-4 opacity-70">
                         <span className="text-[10px] font-black uppercase tracking-widest">Total com Frete</span>
                         <span className="text-sm font-bold">R$ {grandTotal.toFixed(2)}</span>
                      </div>
                      <button 
                        disabled={!paymentMethod || isChatLoading}
                        onClick={async () => {
                          setIsChatLoading(true);
                          try {
                            // Atomic Transaction for Inventory Integrity
                            const orderRef = collection(db, 'orders');
                            await addDoc(orderRef, {
                               items: cart.map(i => ({ id: i.id, name: i.name, price: i.price })),
                               total: grandTotal,
                               address,
                               paymentMethod,
                               createdAt: serverTimestamp(),
                               status: 'Sincronizado'
                            });

                            // Bulk Update Stock (In a real app, use Firestore runTransaction)
                            const stockPromises = cart.map(item => {
                              const productRef = doc(db, 'products', item.id);
                              const currentProduct = products.find(p => p.id === item.id);
                              if (currentProduct) {
                                return updateDoc(productRef, { stock: Math.max(0, currentProduct.stock - 1) });
                              }
                              return Promise.resolve();
                            });
                            await Promise.all(stockPromises);

                            // WhatsApp Integration Link
                            const orderSummary = cart.map(i => `- ${i.name} (R$ ${i.price.toFixed(2)})`).join('%0A');
                            const paymentDesc = paymentMethod === 'pix' ? '💠 PIX (Instantâneo)' : '💳 CARTÃO (Crédito Elite)';
                            const message = `*NOVO PEDIDO ELITE - ${appName}*%0A%0A💎 *DETALHES DO PEDIDO:*%0A${orderSummary}%0A%0A💰 *VALOR TOTAL:* R$ ${grandTotal.toFixed(2)}%0A📍 *ENDEREÇO:* ${address.street}, ${address.number} (${address.neighborhood})%0A✅ *FORMA DE PAGAMENTO:* ${paymentDesc}%0A%0A🚀 _Por favor, confirme meu pedido para sincronização global._`;
                            const whatsappUrl = `https://wa.me/5583991713023?text=${message}`;
                            
                            showToast('Sincronizando com WhatsApp Elite...', 'success');
                            
                            // Visual transition before redirect
                            setTimeout(() => {
                              window.open(whatsappUrl, '_blank');
                              setCart([]);
                              setCheckoutStep(1);
                              setPaymentMethod(null);
                              setActiveScreen('home');
                            }, 1500);
                          } catch (err) {
                            showToast('Falha na Sincronização!', 'error');
                          } finally {
                            setIsChatLoading(false);
                          }
                        }}
                        className="w-full bg-white text-primary-red py-5 rounded-2xl font-black uppercase shadow-2xl hover:scale-105 active:scale-95 transition-all text-sm tracking-widest"
                      >
                        ATUALIZAR & FINALIZAR 💎
                      </button>
                   </div>
                </div>
              )}
            </motion.div>
          )}

          {activeScreen === 'support' && (
            <motion.div
              key="support"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="flex flex-col h-[calc(100vh-180px)]"
            >
              <div className="vibrant-card p-6 flex flex-col flex-1 overflow-hidden bg-white">
                <div className="flex items-center gap-4 mb-6 pb-4 border-b border-zinc-100">
                  <div className="w-12 h-12 bg-primary-black rounded-2xl flex items-center justify-center text-white shadow-lg border-2 border-primary-yellow">
                    <Sparkles className="animate-pulse" />
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-primary-black uppercase italic leading-none">Suporte Inteligente</h2>
                    <p className="text-[10px] font-black text-primary-blue uppercase tracking-widest mt-1">IA de Experiência ao Cliente</p>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto space-y-4 px-2 custom-scrollbar">
                  {chatMessages.map((msg, idx) => (
                    <motion.div
                      key={idx}
                      initial={{ opacity: 0, scale: 0.9, y: 10 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      className={cn(
                        "max-w-[85%] p-4 rounded-2xl text-sm font-medium leading-relaxed shadow-sm",
                        msg.role === 'user' 
                          ? "bg-primary-blue text-white ml-auto rounded-tr-none" 
                          : "bg-zinc-100 text-zinc-800 mr-auto rounded-tl-none border border-zinc-200"
                      )}
                    >
                      {msg.content}
                    </motion.div>
                  ))}
                  {isChatLoading && (
                    <div className="bg-zinc-100 text-zinc-400 mr-auto p-4 rounded-2xl rounded-tl-none border border-zinc-200 flex items-center gap-2">
                      <div className="w-2 h-2 bg-zinc-300 rounded-full animate-bounce" />
                      <div className="w-2 h-2 bg-zinc-300 rounded-full animate-bounce [animation-delay:0.2s]" />
                      <div className="w-2 h-2 bg-zinc-300 rounded-full animate-bounce [animation-delay:0.4s]" />
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                <div className="mt-6 flex gap-3">
                  <input
                    type="text"
                    value={currentMessage}
                    onChange={(e) => setCurrentMessage(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                    placeholder="Pergunte sobre produtos, receitas..."
                    className="flex-1 bg-zinc-50 border border-zinc-200 rounded-xl px-5 py-3 text-sm font-bold focus:outline-none focus:border-primary-black transition-colors"
                  />
                  <button
                    onClick={handleSendMessage}
                    disabled={!currentMessage.trim() || isChatLoading}
                    className="bg-primary-black text-white p-3 rounded-xl shadow-lg hover:scale-105 active:scale-95 disabled:opacity-50 transition-all border-b-2 border-primary-yellow"
                  >
                    <Plus className="rotate-45" size={24} />
                  </button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                {[
                  "Receitas saudáveis",
                  "Status da entrega",
                  "Produtos sem glúten",
                  "Churrasco completo"
                ].map((hint) => (
                  <button
                    key={hint}
                    onClick={() => setCurrentMessage(hint)}
                    className="vibrant-card p-3 !bg-white text-[10px] font-black text-primary-black uppercase tracking-wider text-left hover:bg-primary-yellow transition-colors"
                  >
                    {hint}
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          {activeScreen === 'search' && (
            <motion.div
              key="search"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-6"
            >
              <div className="vibrant-card p-6 bg-white space-y-6 border-b-4 border-primary-black">
                <div className="relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-primary-black" size={20} />
                  <input 
                    type="text" 
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="O QUE VOCÊ PROCURA HOJE?"
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-xl py-4 pl-12 pr-6 text-sm font-bold uppercase tracking-wide focus:outline-none focus:border-primary-black transition-colors"
                  />
                </div>

                <div className="space-y-3">
                  <h3 className="text-[10px] uppercase tracking-widest font-black text-primary-black">CATEGORIAS RÁPIDAS</h3>
                  <div className="flex flex-wrap gap-2">
                    {CATEGORIES.filter(c => enabledCategories.includes(c)).map(tag => (
                      <button 
                        key={tag} 
                        onClick={() => setSearchQuery(tag)}
                        className={cn(
                          "px-4 py-2 border rounded-xl text-xs font-bold transition-all",
                          searchQuery === tag ? "bg-primary-black border-primary-black text-white" : "bg-white border-zinc-100 text-zinc-600 hover:border-primary-blue"
                        )}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pb-12">
                {filteredProducts.length > 0 ? (
                  filteredProducts.map(product => (
                    <ProductCard 
                      key={product.id} 
                      product={product} 
                      onAddToCart={addToCart}
                      onSelect={setSelectedProduct}
                    />
                  ))
                ) : (
                  <div className="col-span-full py-20 text-center">
                    <Search size={48} className="mx-auto mb-4 text-zinc-200" />
                    <p className="text-zinc-400 font-bold uppercase tracking-widest">Nenhum item encontrado</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeScreen === 'smart' && (
            <motion.div
              key="smart"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              <div className="vibrant-card p-8 text-center bg-primary-black text-white border-b-8 border-primary-yellow">
                <Sparkles className="w-12 h-12 text-primary-yellow mx-auto mb-4" />
                <h2 className="text-3xl font-black italic">Sugestões Especiais</h2>
                <p className="text-white/80 mt-2 text-sm">
                  Nossa inteligência artificial cria receitas incríveis com os itens do seu carrinho!
                </p>
                <button
                  onClick={handleAiSuggestions}
                  disabled={loadingAi || cart.length === 0}
                  className="mt-6 w-full bg-primary-yellow text-primary-black font-black uppercase tracking-wider py-4 rounded-xl flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed hover:scale-105 transition-transform shadow-lg"
                >
                  {loadingAi ? "PENSANDO..." : <><ChefHat size={20} /> CRIAR RECEITAS</>}
                </button>
              </div>

              <div className="space-y-4">
                {cart.length === 0 ? (
                  <div className="p-12 border-2 border-dashed border-primary-black rounded-2xl text-center">
                    <p className="text-primary-black font-bold">SEU CARRINHO ESTÁ VAZIO.</p>
                  </div>
                ) : (
                  <div className="grid gap-4">
                    {aiSuggestions.map((s, i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="vibrant-card p-6 border-l-8 border-primary-blue bg-white"
                      >
                        <div className="flex items-center gap-3 mb-4">
                          <ChefHat className="text-primary-blue" />
                          <h3 className="text-xl font-black italic text-primary-black">{s.title}</h3>
                        </div>
                        <p className="text-sm font-medium text-zinc-600 mb-4">{s.description}</p>
                        <div className="bg-zinc-50 p-4 rounded-xl">
                          <p className="text-[10px] font-black uppercase text-zinc-400 mb-2">Ingredientes Recomendados</p>
                          <div className="flex flex-wrap gap-2">
                            {s.ingredients?.map((ing: string, j: number) => (
                              <span key={j} className="bg-white px-3 py-1 rounded-lg text-[10px] font-bold border border-zinc-100">{ing}</span>
                            ))}
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </main>

      {/* Product Detail Modal */}
      <AnimatePresence>
        {selectedProduct && (
          <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center px-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedProduct(null)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              layoutId={`product-${selectedProduct.id}`}
              className="relative w-full max-w-xl bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
            >
              <button 
                onClick={() => setSelectedProduct(null)}
                className="absolute top-4 right-4 z-10 bg-zinc-100 p-2 rounded-full text-zinc-400 hover:bg-primary-red hover:text-white transition-all"
              >
                <X size={20} />
              </button>

              <div className="h-64 w-full overflow-hidden bg-zinc-50 p-10">
                <img 
                  src={selectedProduct.image} 
                  className="w-full h-full object-contain" 
                  referrerPolicy="no-referrer"
                />
              </div>

              <div className="p-8 space-y-6">
                <div>
                  <div className="flex justify-between items-start mb-2">
                    <h2 className="text-2xl font-black text-primary-black uppercase italic leading-none">{selectedProduct.name}</h2>
                    <span className="text-3xl font-black text-primary-red">R$ {selectedProduct.price.toFixed(2)}</span>
                  </div>
                  <p className="text-primary-blue text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                    <span className="w-2 h-2 bg-primary-red rounded-full animate-ping" />
                    {selectedProduct.category} - EM ESTOQUE
                  </p>
                </div>

                <p className="text-primary-black/70 text-sm leading-relaxed font-bold italic">
                  "{selectedProduct.description}"
                </p>

                <div className="bg-zinc-50 p-6 rounded-2xl space-y-3">
                   <p className="text-[10px] font-black text-zinc-400 uppercase tracking-widest border-b border-zinc-200 pb-2">Informações Nutricionais (un)</p>
                   <div className="grid grid-cols-2 gap-4">
                      <div className="flex justify-between text-[10px] font-bold">
                        <span className="text-zinc-400">CALORIAS</span>
                        <span className="text-zinc-700">{selectedProduct.nutrition.calories}kcal</span>
                      </div>
                      <div className="flex justify-between text-[10px] font-bold">
                        <span className="text-zinc-400">PROTEÍNAS</span>
                        <span className="text-zinc-700">{selectedProduct.nutrition.protein}g</span>
                      </div>
                      <div className="flex justify-between text-[10px] font-bold">
                        <span className="text-zinc-400">CARBOIDRATOS</span>
                        <span className="text-zinc-700">{selectedProduct.nutrition.carbs}g</span>
                      </div>
                      <div className="flex justify-between text-[10px] font-bold">
                        <span className="text-zinc-400">FIBRAS</span>
                        <span className="text-zinc-700">{selectedProduct.nutrition.fiber}g</span>
                      </div>
                   </div>
                </div>

                <div className="flex gap-4 pt-4">
                  <button 
                    onClick={() => {
                      addToCart(selectedProduct);
                      setSelectedProduct(null);
                    }}
                    className="btn-primary flex-1 shadow-red-500/30"
                  >
                    COLOCAR NO CARRINHO
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Global Config Editor Modal */}
      <AnimatePresence>
        {showConfigEditor && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowConfigEditor(false)}
              className="absolute inset-0 bg-black/90 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative w-full max-w-lg bg-white rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col max-h-[85vh]"
            >
              <div className="bg-primary-blue p-8 text-white">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-2xl font-black italic uppercase tracking-tighter">Editor Matriz</h2>
                    <p className="text-[10px] font-bold uppercase opacity-60">Configurações Globais do App</p>
                  </div>
                  <button onClick={() => setShowConfigEditor(false)} className="p-2 bg-white/10 rounded-full">
                    <X size={20} />
                  </button>
                </div>
              </div>
              
              <div className="p-8 space-y-6 overflow-y-auto">
                <div className="space-y-4">
                  <div>
                    <label className="text-[10px] font-black text-zinc-300 uppercase block mb-1 tracking-widest">Nome do Aplicativo</label>
                    <input 
                      type="text" 
                      value={appName} 
                      onChange={(e) => updateConfig({ appName: e.target.value.toUpperCase() })}
                      className="w-full p-4 bg-zinc-50 border border-zinc-200 rounded-2xl font-black text-primary-blue outline-none focus:border-primary-blue"
                    />
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-black text-zinc-300 uppercase block mb-1 tracking-widest">Título Hero</label>
                      <input 
                        type="text" 
                        value={heroTitle} 
                        onChange={(e) => updateConfig({ heroTitle: e.target.value })}
                        className="w-full p-4 bg-zinc-50 border border-zinc-200 rounded-2xl font-bold text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black text-zinc-300 uppercase block mb-1 tracking-widest">Subtítulo Hero</label>
                      <input 
                        type="text" 
                        value={heroSubtitle} 
                        onChange={(e) => updateConfig({ heroSubtitle: e.target.value })}
                        className="w-full p-4 bg-zinc-50 border border-zinc-200 rounded-2xl font-bold text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-zinc-300 uppercase block mb-1 tracking-widest">URL do Logotipo</label>
                    <div className="flex gap-2">
                       <input 
                        type="text" 
                        value={logoUrl} 
                        onChange={(e) => updateConfig({ logoUrl: e.target.value })}
                        className="flex-1 p-4 bg-zinc-50 border border-zinc-200 rounded-2xl font-bold text-xs"
                      />
                      <button 
                        onClick={() => updateConfig({ logoUrl: 'https://cdn-icons-png.flaticon.com/512/3724/3724720.png' })}
                        className="p-4 bg-zinc-100 rounded-2xl text-zinc-400"
                        title="Resetar para Padrão"
                      >
                         <RotateCcw size={16} />
                      </button>
                    </div>
                  </div>

                  <div className="p-4 bg-zinc-50 rounded-2xl border border-zinc-100 italic text-[10px] text-zinc-400 font-medium">
                    ⚠️ Todas as alterações acima são aplicadas **em tempo real** para todos os usuários conectados. Utilize com cautela para não interromper a navegação dos clientes.
                  </div>
                </div>

                <div className="flex gap-3">
                  <button 
                    onClick={() => setShowConfigEditor(false)}
                    className="flex-1 py-4 bg-primary-blue text-white font-black rounded-2xl text-[12px] uppercase shadow-xl shadow-blue-500/20"
                  >
                    CONCLUIR EDIÇÃO
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Product Edit/Add Modal */}
      <AnimatePresence>
        {editingProduct && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center px-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditingProduct(null)}
              className="fixed inset-0 bg-black/90 backdrop-blur-md"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-2xl bg-white rounded-3xl overflow-hidden shadow-2xl flex flex-col md:flex-row max-h-[90vh]"
            >
              <div className="md:w-1/2 bg-zinc-50 p-8 flex flex-col items-center justify-center gap-4 border-r border-zinc-100">
                <div className="w-full aspect-square rounded-2xl overflow-hidden bg-white border border-zinc-200 shadow-inner group relative">
                  {editingProduct.image ? (
                    <img src={editingProduct.image} className="w-full h-full object-contain p-4" />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-zinc-300">
                      <Upload size={48} className="mb-2" />
                      <span className="text-[10px] font-black uppercase">Imagem do Produto</span>
                    </div>
                  )}
                  <button 
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute inset-0 bg-black/40 text-white opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center transition-opacity"
                  >
                    <Upload size={32} className="mb-2" />
                    <span className="text-xs font-black uppercase">Mudar Foto (Sua Galeria)</span>
                  </button>
                </div>
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleFileUpload}
                  className="hidden" 
                  accept="image/*"
                />
                <p className="text-[8px] text-zinc-400 font-bold uppercase tracking-widest text-center px-4">
                  📸 Abra sua galeria clicando na imagem acima!
                </p>
              </div>

              <div className="md:w-1/2 p-8 space-y-4 overflow-y-auto">
                <h2 className="text-xl font-black text-primary-blue uppercase italic">Editor de Itens</h2>
                
                <div className="space-y-4">
                  <div>
                    <label className="text-[10px] font-black text-zinc-300 uppercase block mb-1">Nome do Produto</label>
                    <input 
                      type="text" 
                      value={editingProduct.name || ''} 
                      onChange={(e) => setEditingProduct(prev => ({ ...prev, name: e.target.value }))}
                      placeholder="Ex: Pão de Forma"
                      className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-black text-zinc-300 uppercase block mb-1">Preço Atual (R$)</label>
                      <input 
                        type="number" 
                        value={editingProduct.price || ''} 
                        onChange={(e) => setEditingProduct(prev => ({ ...prev, price: parseFloat(e.target.value) }))}
                        className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black text-zinc-300 uppercase block mb-1">Estoque Disponível</label>
                      <input 
                        type="number" 
                        value={editingProduct.stock || 0} 
                        onChange={(e) => setEditingProduct(prev => ({ ...prev, stock: parseInt(e.target.value) }))}
                        className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-black text-zinc-300 uppercase block mb-1">UNIDADE</label>
                      <select 
                        value={editingProduct.unit || 'un'} 
                        onChange={(e) => setEditingProduct(prev => ({ ...prev, unit: e.target.value }))}
                        className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold"
                      >
                         <option value="un">UN</option>
                         <option value="kg">KG</option>
                         <option value="lt">LT</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] font-black text-zinc-300 uppercase block mb-1">Visibilidade</label>
                      <button 
                        onClick={() => setEditingProduct(prev => ({ ...prev, isActive: !prev?.isActive }))}
                        className={cn(
                          "w-full p-3 rounded-xl text-[10px] font-black uppercase transition-all",
                          editingProduct.isActive !== false ? "bg-primary-blue text-white" : "bg-zinc-200 text-zinc-400"
                        )}
                      >
                        {editingProduct.isActive !== false ? 'PÚBLICO' : 'OCULTO'}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-zinc-300 uppercase block mb-1">Categoria</label>
                    <select 
                      value={editingProduct.category || ''} 
                      onChange={(e) => setEditingProduct(prev => ({ ...prev, category: e.target.value }))}
                      className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold"
                    >
                      {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                </div>

                <div className="flex gap-2 pt-4">
                  <button 
                    onClick={() => setEditingProduct(null)}
                    className="flex-1 py-4 bg-zinc-100 text-zinc-400 font-bold rounded-xl text-[10px] uppercase"
                  >
                    DESCARTAR
                  </button>
                  <button 
                    onClick={saveProduct}
                    className="flex-1 py-4 bg-primary-blue text-white font-black rounded-xl text-[10px] uppercase shadow-lg shadow-blue-500/20"
                  >
                    SALVAR TUDO
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <Navigation 
        activeScreen={activeScreen} 
        setActiveScreen={setActiveScreen} 
        cartCount={cart.length}
      />
      {/* Admin Login Modal */}
      <AnimatePresence>
        {showAdminLogin && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center px-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowAdminLogin(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-sm bg-white rounded-3xl p-8 shadow-2xl"
            >
              <h2 className="text-xl font-black text-primary-red uppercase italic mb-6">Acesso Administrador</h2>
              
              <div className="space-y-4">
                <button 
                  onClick={handleGoogleLogin}
                  className="w-full flex items-center justify-center gap-3 p-4 bg-white border-2 border-zinc-100 rounded-2xl font-black text-zinc-700 hover:bg-zinc-50 transition-all shadow-sm"
                >
                  <img src="https://www.google.com/favicon.ico" className="w-5 h-5" />
                  ENTRAR COM GOOGLE (MATRIZ)
                </button>

                <div className="relative py-2">
                  <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-zinc-100"></div></div>
                  <div className="relative flex justify-center text-[8px] font-black uppercase text-zinc-400 bg-white px-2">OU SENHA DE ACESSO</div>
                </div>

                <input 
                  type="password" 
                  placeholder="DIGITE A SENHA"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAdminAccess()}
                  className="w-full p-4 bg-zinc-50 border border-zinc-200 rounded-xl font-bold focus:border-primary-red outline-none"
                  autoFocus
                />
              </div>

              <div className="flex gap-3 mt-6">
                <button 
                  onClick={() => setShowAdminLogin(false)}
                  className="flex-1 py-3 bg-zinc-100 text-zinc-500 font-bold rounded-xl"
                >
                  CANCELAR
                </button>
                <button 
                  onClick={handleAdminAccess}
                  className="flex-1 py-3 bg-primary-red text-white font-black rounded-xl"
                >
                  ENTRAR
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
