import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../api/client';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const CartContext = createContext(null);
export const useCart = () => useContext(CartContext);

const EMPTY = { items: [], totalCents: 0, issues: [] };

export function CartProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const [cart, setCart] = useState(EMPTY);
  // Remember WHOSE cart has been fetched, so the cart never counts as loaded for a user it has not fetched yet.
  const [loadedFor, setLoadedFor] = useState(null);
  const who = user ? user.id : 'guest';
  const loaded = loadedFor === who;

  const refresh = useCallback(async () => {
    if (!user) { setCart(EMPTY); setLoadedFor('guest'); return; }
    try { setCart((await api.cart()).data); } catch { /* the header badge just stays as it was */ }
    setLoadedFor(user.id);
  }, [user]);

  useEffect(() => { refresh(); }, [refresh]);

  const add = async (productId) => {
    try {
      setCart((await api.addToCart(productId)).data);
      toast('Added to your cart');
      return true;
    } catch (e) {
      toast(e.message, 'error');
      return false;
    }
  };
  const remove = async (productId) => {
    try { await api.removeFromCart(productId); await refresh(); } catch (e) { toast(e.message, 'error'); }
  };

  return <CartContext.Provider value={{ cart, loaded, count: cart.items.length, add, remove, refresh }}>{children}</CartContext.Provider>;
}
