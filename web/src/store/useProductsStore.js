import { create } from 'zustand'
import { useCartStore } from './useCartStore'
import { useFavoritesStore } from './useFavoritesStore'
import { useRecentlyViewedStore } from './useRecentlyViewedStore'

const CADA = 5 * 60 * 1000

// Productos y ofertas del sistema central. Nunca se muestran productos inventados: si no se puede cargar, se dice.
export const useProductsStore = create((set, get) => ({
  products: [],
  offers: [],
  status: 'loading', // loading | ready | error
  loadedAt: 0,
  cargar: async (force = false) => {
    if (!force && Date.now() - get().loadedAt < CADA) return
    if (get().status === 'error') set({ status: 'loading' })
    try {
      const r = await fetch('/datos.php', { signal: AbortSignal.timeout(20000) })
      if (!r.ok) throw new Error()
      const d = await r.json()
      // Lo agotado va al final.
      const products = [...d.productos.filter(p => p.stock > 0), ...d.productos.filter(p => p.stock <= 0)]
      set({ products, offers: d.ofertas, status: 'ready', loadedAt: Date.now() })
      // Lo guardado en este aparato puede tener precios viejos.
      useCartStore.getState().refresh(products, d.ofertas)
      const actual = new Map([...products, ...d.ofertas.map(o => ({ ...o, price: o.sale_price }))].map(p => [p.id, p]))
      useFavoritesStore.setState(s => ({ favorites: s.favorites.flatMap(f => actual.get(f.id) ?? []) }))
      useRecentlyViewedStore.setState(s => ({ products: s.products.flatMap(f => actual.get(f.id) ?? []) }))
    } catch {
      if (!get().products.length) set({ status: 'error' })
    }
  },
}))
