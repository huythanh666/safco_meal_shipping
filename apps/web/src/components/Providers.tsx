'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Food, User } from '@/lib/types';

export interface CartItem {
  foodId: string;
  slug: string;
  name: string;
  price: number;
  imageUrl: string;
  stock: number;
  quantity: number;
  note?: string;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  loginWithToken: (token: string, user: User) => void;
  refreshUser: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface CartContextValue {
  items: CartItem[];
  totalCount: number;
  subtotal: number;
  shippingFee: number;
  totalAmount: number;
  addItem: (food: Food, quantity?: number, note?: string) => void;
  updateQuantity: (foodId: string, quantity: number) => void;
  updateNote: (foodId: string, note: string) => void;
  removeItem: (foodId: string) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<CartItem[]>([]);
  const [cartLoaded, setCartLoaded] = useState(false);

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem('safco_token');
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiFetch<User>('/auth/me');
      setUser(me);
    } catch {
      localStorage.removeItem('safco_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
    try {
      const raw = localStorage.getItem('safco_cart');
      if (raw) setItems(JSON.parse(raw));
    } catch {
      // ignore invalid cart storage
    } finally {
      setCartLoaded(true);
    }
  }, [refreshUser]);

  useEffect(() => {
    if (cartLoaded) {
      localStorage.setItem('safco_cart', JSON.stringify(items));
    }
  }, [items, cartLoaded]);

  const loginWithToken = (token: string, nextUser: User) => {
    localStorage.setItem('safco_token', token);
    setUser(nextUser);
  };

  const logout = () => {
    localStorage.removeItem('safco_token');
    setUser(null);
  };

  const addItem = (food: Food, quantity = 1, note?: string) => {
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.foodId === food.id);
      if (idx >= 0) {
        const next = [...prev];
        const maxQty = Math.max(1, food.stock);
        next[idx] = {
          ...next[idx],
          stock: food.stock,
          price: food.price,
          quantity: Math.min(maxQty, next[idx].quantity + quantity),
          note: note || next[idx].note,
        };
        return next;
      }
      return [
        ...prev,
        {
          foodId: food.id,
          slug: food.slug,
          name: food.name,
          price: food.price,
          imageUrl: food.imageUrl,
          stock: food.stock,
          quantity: Math.min(Math.max(1, food.stock), quantity),
          note,
        },
      ];
    });
  };

  const updateQuantity = (foodId: string, quantity: number) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((i) => i.foodId !== foodId));
      return;
    }
    setItems((prev) =>
      prev.map((i) =>
        i.foodId === foodId ? { ...i, quantity: Math.min(Math.max(1, i.stock), quantity) } : i,
      ),
    );
  };

  const updateNote = (foodId: string, note: string) => {
    setItems((prev) => prev.map((i) => (i.foodId === foodId ? { ...i, note } : i)));
  };

  const removeItem = (foodId: string) => {
    setItems((prev) => prev.filter((i) => i.foodId !== foodId));
  };

  const clearCart = () => setItems([]);

  const totalCount = items.reduce((s, i) => s + i.quantity, 0);
  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const shippingFee = subtotal === 0 ? 0 : subtotal >= 150000 ? 0 : 15000;
  const totalAmount = subtotal + shippingFee;

  return (
    <AuthContext.Provider value={{ user, loading, loginWithToken, refreshUser, logout }}>
      <CartContext.Provider
        value={{
          items,
          totalCount,
          subtotal,
          shippingFee,
          totalAmount,
          addItem,
          updateQuantity,
          updateNote,
          removeItem,
          clearCart,
        }}
      >
        {children}
      </CartContext.Provider>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AppProviders');
  return ctx;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside AppProviders');
  return ctx;
}
