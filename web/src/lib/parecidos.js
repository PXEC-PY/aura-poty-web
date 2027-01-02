import { sinTildes } from './portada'

// Para qué sirve cada producto, según su nombre. Gana el primero que coincide, así que lo más específico va arriba.
// [tipo, qué lo delata, tipos que se usan junto con él o en su lugar]
const TIPOS = [
  ['toallitas', /toallita|panuelo/, []],
  ['perfume', /perfume/, []],
  ['ojeras', /ojeras|contorno de ojos|para ojos|parpado/, ['serum', 'mascarilla']],
  ['granitos', /granito|acne.*(parche|x\d)|parches para acne/, ['serum', 'limpieza']],
  ['dolor', /calor/, []],
  ['boca', /mascarillas? para labios|labial|gloss|balsamo/, []],
  ['unas', /quitaesmalte|acetona/, []],
  ['accesorio', /vincha|bincha|esponja|algodon/, ['limpieza']],
  ['cabello', /cabello|capilar|puntas/, []],
  ['manos', /manos/, ['pies', 'cuerpo']],
  ['pies', /\bpies\b/, ['manos', 'cuerpo']],
  ['sol', /protector solar/, ['crema', 'serum']],
  ['exfoliante', /exfoliante|scrub/, ['limpieza', 'mascarilla', 'cuerpo']],
  ['mascarilla', /mascar+il+a/, ['exfoliante', 'limpieza', 'ojeras']],
  ['serum', /serum|peeling/, ['crema', 'sol', 'limpieza']],
  ['limpieza', /jabon|limpieza|micelar|tonico/, ['serum', 'crema', 'exfoliante']],
  ['cuerpo', /corporal|creme|busto|alumbre|ducha/, ['manos', 'pies', 'exfoliante']],
  ['crema', /crema|cushion/, ['serum', 'sol', 'limpieza']],
  ['cara', /base|primer|corrector|polvo|rubor|iluminador/, ['mirada', 'boca']],
  ['mirada', /sombra|rimel|pestan/, ['cara', 'boca']],
]
// Lo que la gente busca: dos productos con el mismo ingrediente o para lo mismo van cerca.
const TEMAS = [/acne|granito|salicilico|puntos negros/, /arroz/, /sakura|cerezo/, /colageno/, /vitamina c/, /hialuronico/, /caracol/, /centella|arbol de te/, /aloe/, /retinol|antiarrugas/, /bebe|happy|osito/, /vincha/, /esponja/]

const datos = (p) => {
  const n = sinTildes(p.name)
  return { tipo: TIPOS.find(([, r]) => r.test(n)), temas: TEMAS.filter((r) => r.test(n)) }
}

/** Primero los que sirven para lo mismo, después los que se usan juntos y al final los de la misma categoría. Solo con stock. */
export function parecidos(p, todos, max = 8) {
  const yo = datos(p)
  const puntos = (x) => {
    const el = datos(x)
    const mismo = yo.tipo && el.tipo && yo.tipo[0] === el.tipo[0]
    const juntos = !mismo && el.tipo && yo.tipo?.[2].includes(el.tipo[0])
    return (mismo ? 100 : juntos ? 45 : 0) + 20 * yo.temas.filter((t) => el.temas.includes(t)).length
      + (x.category === p.category ? 12 : 0) + (p.brand && x.brand === p.brand ? 6 : 0) + (x.gender === p.gender ? 2 : 0)
  }
  return todos.filter((x) => x.id !== p.id && x.stock > 0).map((x) => [puntos(x), x]).filter(([n]) => n >= 12)
    .sort((a, b) => b[0] - a[0]).slice(0, max).map(([, x]) => x)
}
