import { create } from 'zustand'
import { useCartStore } from './useCartStore'
import { useFavoritesStore } from './useFavoritesStore'
import { useRecentlyViewedStore } from './useRecentlyViewedStore'

let aviso
const CADA = 5 * 60 * 1000

// Productos y ofertas del sistema central. Nunca se muestran productos inventados: si no se puede cargar, se dice.
export const useProductsStore = create((set, get) => ({
  products: [],
  offers: [],
  envio: null, // delivery gratis, si la dueña lo activó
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
      const enOferta = new Map(d.ofertas.map(o => [o.product_id, o]))
      // Con oferta, el mismo producto vale el precio rebajado en toda la web.
      const conPrecio = d.productos.map(p => { const o = enOferta.get(p.id); return o ? { ...p, price: o.sale_price, normal_price: p.price, ends_at: o.ends_at } : p })
      const products = [...conPrecio.filter(p => p.stock > 0), ...conPrecio.filter(p => p.stock <= 0)]
      const offers = products.filter(p => p.normal_price).map(p => ({ ...p, price: p.normal_price, sale_price: p.price, is_active: true }))
      // Cuando termina la primera, se vuelve al precio normal.
      clearTimeout(aviso)
      const fin = Math.min(...offers.map(o => o.ends_at ? new Date(o.ends_at) - Date.now() : Infinity))
      if (fin < 86400000) aviso = setTimeout(() => get().cargar(true), Math.max(fin, 0) + 2000)
      set({ products, offers, envio: d.envio || null, status: 'ready', loadedAt: Date.now() })
      // Lo guardado en este aparato puede tener precios viejos.
      useCartStore.getState().refresh(products)
      const actual = new Map(products.map(p => [p.id, p]))
      useFavoritesStore.setState(s => ({ favorites: s.favorites.flatMap(f => actual.get(f.id) ?? []) }))
      useRecentlyViewedStore.setState(s => ({ products: s.products.flatMap(f => actual.get(f.id) ?? []) }))
    } catch {
      if (!get().products.length) set({ status: 'error' })
    }
  },
}))
