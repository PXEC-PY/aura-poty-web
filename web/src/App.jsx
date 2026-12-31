import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import Navbar from './components/layout/Navbar'
import Footer from './components/layout/Footer'
import Home from './pages/Home'
import Catalog from './pages/Catalog'
import ComboCreator from './pages/ComboCreator'
import Cart from './pages/Cart'
import FlashSales from './pages/FlashSales'
import { useProductsStore } from './store/useProductsStore'

function PublicLayout({ children }) {
  return (
    <div className="min-h-screen flex flex-col bg-dark-900">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  )
}

export default function App() {
  const cargar = useProductsStore(s => s.cargar)
  useEffect(() => {
    cargar()
    const volver = () => document.visibilityState === 'visible' && cargar()
    document.addEventListener('visibilitychange', volver)
    return () => document.removeEventListener('visibilitychange', volver)
  }, [cargar])

  return (
    <BrowserRouter>
      <Toaster position="top-right" />
      <Routes>
        <Route path="/" element={<PublicLayout><Home /></PublicLayout>} />
        <Route path="/catalogo" element={<PublicLayout><Catalog /></PublicLayout>} />
        <Route path="/ofertas" element={<PublicLayout><FlashSales /></PublicLayout>} />
        <Route path="/combo" element={<PublicLayout><ComboCreator /></PublicLayout>} />
        <Route path="/carrito" element={<PublicLayout><Cart /></PublicLayout>} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
