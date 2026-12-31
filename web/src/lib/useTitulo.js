import { useEffect } from 'react'

// La primera carga ya viene con el título del servidor (pagina.php). Esto lo mantiene al navegar.
export function useTitulo(titulo, ruta = location.pathname) {
  useEffect(() => {
    if (!titulo) return
    document.title = titulo
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', `https://aurapoty.com${ruta}`)
  }, [titulo, ruta])
}
