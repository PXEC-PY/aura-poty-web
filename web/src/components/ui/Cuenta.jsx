import { useEffect, useState } from 'react'

const partes = (hasta) => {
  const s = Math.max(0, Math.floor((new Date(hasta) - Date.now()) / 1000))
  return [[Math.floor(s / 86400), 'días'], [Math.floor(s / 3600) % 24, 'hs'], [Math.floor(s / 60) % 60, 'min'], [s % 60, 'seg']]
}

/** Cuánto le queda a una oferta. */
export default function Cuenta({ hasta, grande }) {
  const [p, setP] = useState(() => partes(hasta))
  useEffect(() => { const id = setInterval(() => setP(partes(hasta)), 1000); return () => clearInterval(id) }, [hasta])
  const ver = p[0][0] ? p : p.slice(1)
  return (
    <span role="timer" aria-label={`Quedan ${ver.map(([n, t]) => `${n} ${t}`).join(' ')}`} className={`inline-flex ${grande ? 'gap-2' : 'gap-1'}`}>
      {ver.map(([n, t]) => (
        <span key={t} className={`flex flex-col items-center rounded-lg bg-dark-900/85 border border-arena/30 ${grande ? 'min-w-14 px-2 py-2' : 'min-w-9 px-1 py-1'}`}>
          <strong className={`text-arena tabular-nums leading-none ${grande ? 'text-xl' : 'text-sm'}`}>{String(n).padStart(2, '0')}</strong>
          <span className="text-white/70 text-[11px] leading-none mt-1">{t}</span>
        </span>
      ))}
    </span>
  )
}
