import { useEffect, useRef } from 'react'

// Lo que tiene la clase "asoma" dentro de esta sección aparece uno por uno, de izquierda a derecha, recién cuando se llega bajando.
export function useAsoma() {
  const ref = useRef(null)
  useEffect(() => {
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (quieto || !('IntersectionObserver' in window)) return
    const vistos = new WeakSet()
    let turno = 0, ultimo = 0
    const io = new IntersectionObserver((l) => {
      const llegan = l.filter((x) => x.isIntersecting || x.boundingClientRect.bottom < 0).map((x) => x.target)
      if (!llegan.length) return
      // Si alguien desliza rápido y saltea uno, ese también aparece: nunca queda un hueco.
      const todos = [...ref.current.querySelectorAll('.asoma')]
      const entran = todos.slice(0, Math.max(...llegan.map((e) => todos.indexOf(e))) + 1).filter((e) => !vistos.has(e))
      if (performance.now() - ultimo > 500) turno = 0
      for (const e of entran) { io.unobserve(e); vistos.add(e); ultimo = performance.now(); e.style.transitionDelay = `${turno++ * 130}ms`; e.classList.add('asomado'); setTimeout(() => { e.style.transitionDelay = ''; e.classList.remove('por-asomar', 'asomado') }, 1100 + turno * 130) }
    }, { threshold: 0.12, rootMargin: '0px 60% 0px 0px' })
    // Los productos llegan después que la página: se anotan a medida que aparecen.
    const anotar = () => ref.current?.querySelectorAll('.asoma').forEach((e) => { if (!vistos.has(e) && !e.classList.contains('por-asomar')) { e.classList.add('por-asomar'); io.observe(e) } })
    anotar()
    const mo = new MutationObserver(anotar)
    mo.observe(document.querySelector('main') || document.body, { childList: true, subtree: true })
    return () => { io.disconnect(); mo.disconnect() }
  }, [])
  return ref
}
