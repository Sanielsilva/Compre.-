export interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  originalPrice?: number; // For the "crossed out" effect
  unit: string;
  image: string;
  description: string;
  nutrition: {
    calories: number;
    protein: number;
    carbs: number;
    fiber: number;
  };
  isFresh?: boolean;
  stock: number; // Added for over-selling prevention
  isActive: boolean; // For remote toggling
}

export interface AppConfig {
  appName: string;
  logoUrl: string;
  heroTitle: string;
  heroSubtitle: string;
  offerValue: string;
  deliveryFreeThreshold: number;
  deliveryFeeValue: number;
  enabledCategories: string[]; // Dynamic categories control
}

export type Screen = 'home' | 'search' | 'cart' | 'profile' | 'smart' | 'support';
