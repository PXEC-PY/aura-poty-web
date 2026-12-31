import { MessageCircle } from 'lucide-react'
import { TEXTOS, WHATSAPP } from '../lib/constants'
import { condiciones } from '../lib/envio'
import { useTitulo } from '../lib/useTitulo'
import { useProductsStore } from '../store/useProductsStore'

// Los textos están en textos.json: pagina.php usa los mismos para Google.
export default function Envios() {
  const envio = useProductsStore(s => s.envio)
  const t = TEXTOS.envios
  useTitulo(t.titulo, '/envios')
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16">
      <h1 className="font-display text-4xl md:text-5xl text-white font-light tracking-wide text-balance">{t.h1}</h1>
      <p className="text-white/65 mt-3">{t.intro}</p>
      {t.secciones.map(([titulo, texto], i) => (
        <section key={titulo} className="mt-10 pt-8 border-t border-white/10">
          <h2 className="font-display font-light text-white text-2xl sm:text-3xl">{titulo}</h2>
          <p className="text-white/80 leading-relaxed mt-3">{texto}</p>
          {i === 0 && envio && <p className="text-white/80 leading-relaxed mt-3"><strong className="text-arena font-medium">Delivery gratis</strong> {condiciones(envio)}, en {envio.ciudades}.</p>}
        </section>
      ))}
      <a href={`${WHATSAPP}?text=${encodeURIComponent('Hola Aura Poty, quiero consultar por un envío.')}`} target="_blank" rel="noopener noreferrer" className="btn-arena inline-flex items-center gap-2 mt-10"><MessageCircle size={18} /> Consultar por WhatsApp</a>
    </div>
  )
}
