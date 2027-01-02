import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { medirAgregado } from '../lib/medir'

const getKey = (item) => item.cartKey || String(item.id)
// El stock va por producto: sus colores y su oferta salen de la misma cantidad.
const sameStock = (i) => i.product_id || i.id
const inCart = (items, product) => items.reduce((n, i) => n + (sameStock(i) === sameStock(product) ? i.quantity : 0), 0)

export const useCartStore = create(
  persist(
    (set, get) => ({
      items: [],
      container: null,
      changed: false,

      setContainer: (container) => set({ container }),

      // Devuelve false si no queda más stock.
      addItem: (product, variant = null) => {
        if (inCart(get().items, product) >= (product.stock ?? 0)) return false
        const variantId = variant ? (variant.id || variant.color_name) : 'default'
        const cartKey = `${product.id}_${variantId}`
        const items = get().items
        const existing = items.find(i => getKey(i) === cartKey)
        if (existing) {
          set({
            items: items.map(i =>
              getKey(i) === cartKey ? { ...i, quantity: i.quantity + 1 } : i
            )
          })
        } else {
          set({
            items: [...items, {
              ...product,
              cartKey,
              image_url: variant?.image_url || product.image_url,
              color_name: variant?.color_name || product.main_option || null,
              color_hex: variant?.color_hex || null,
              variant_title: variant?.title || null,
              quantity: 1,
            }]
          })
        }
        medirAgregado(product, variant?.color_name || product.main_option)
        return true
      },

      removeItem: (cartKey) => {
        set({ items: get().items.filter(i => getKey(i) !== cartKey) })
      },

      updateQuantity: (cartKey, quantity) => {
        if (quantity <= 0) {
          set({ items: get().items.filter(i => getKey(i) !== cartKey) })
          return
        }
        const item = get().items.find(i => getKey(i) === cartKey)
        if (!item || (quantity > item.quantity && inCart(get().items, item) >= (item.stock ?? 0))) return false
        set({
          items: get().items.map(i =>
            getKey(i) === cartKey ? { ...i, quantity } : i
          )
        })
      },

      // Precio y stock de hoy para lo que ya estaba en el carrito.
      refresh: (products) => {
        const now = new Map(products.map(p => [p.id, p]))
        const left = new Map()
        let changed = false
        const items = get().items.flatMap(i => {
          const p = now.get(i.product_id || i.id)
          const free = p ? left.get(sameStock(p)) ?? p.stock : 0
          const quantity = Math.min(i.quantity, free)
          if (!p || quantity < 1) { changed = true; return [] }
          left.set(sameStock(p), free - quantity)
          if (quantity !== i.quantity || p.price !== i.price) changed = true
          return [{ ...i, name: p.name, price: p.price, stock: p.stock, quantity }]
        })
        set({ items, container: items.length ? get().container : null, changed: get().changed || changed })
      },

      clearCart: () => set({ items: [], container: null, changed: false }),

      total: () => {
        const itemsTotal = get().items.reduce((sum, i) => sum + i.price * i.quantity, 0)
        return itemsTotal + (get().container?.price || 0)
      },

      count: () => {
        return get().items.reduce((sum, i) => sum + i.quantity, 0)
      },
    }),
    { name: 'aura-poty-cart' }
  )
)
