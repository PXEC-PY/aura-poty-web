// Prueba el APK en un Android simulado: datos, foto, venta en modo avión, cierre de golpe y borrado.
// Lo corre .github/workflows/probar-apk.yml. Necesita un emulador prendido con el APK de prueba abierto.
import { chromium } from 'playwright-core'
import { execSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
mkdirSync('capturas', { recursive: true })
const A = 'adb '
const sh=c=>execSync(A+c,{maxBuffer:5e7,timeout:120000}).toString(); let n=0
const cap=t=>execSync(`${A} exec-out screencap -p > capturas/${++n}-${t}.png`)
async function con(){for(let i=0;i<40;i++){try{const pid=sh('shell pidof com.pxec.aurapoty').trim(); sh(`forward tcp:9333 localabstract:webview_devtools_remote_${pid}`); const b=await chromium.connectOverCDP('http://localhost:9333',{timeout:60000}); const p=b.contexts()[0].pages()[0]; if(p){p.setDefaultTimeout(120000);return [b,p]}}catch(e){if(i%5==0)console.log('espero',e.message.split('\n')[0].slice(0,90))} await new Promise(r=>setTimeout(r,5000))} throw new Error('sin webview')}
(async()=>{ let [b,p]=await con(); p.on('pageerror',e=>console.log('ERR',e.message)); const B=(t,x=true)=>p.getByRole('button',{name:t,exact:x}); const W=ms=>new Promise(r=>setTimeout(r,ms))
try{
 console.log('url',p.url(), await p.evaluate(()=>navigator.userAgent)); await p.getByText('Empecemos').waitFor(); await W(3000); cap('vacia')
 await B('Usar datos de prueba').click(); await B('Cargar datos de prueba').click(); await p.getByText('Datos de prueba cargados').waitFor(); console.log('datos ok')
 await p.getByRole('navigation').getByRole('button',{name:'Inicio'}).click(); await p.getByText('Lo más vendido').waitFor(); await W(3000); cap('inicio')
 sh('shell cmd connectivity airplane-mode enable'); await W(4000); console.log('avion, onLine=',await p.evaluate(()=>navigator.onLine))
 // foto por el mismo camino que usa la app
 await p.getByRole('navigation').getByRole('button',{name:'Productos'}).click(); await B('Nuevo producto').click(); const d=p.getByRole('dialog'); await d.getByText('Sacar foto').waitFor()
 const b64=readFileSync('public/demo/p5.webp').toString('base64')
 await d.locator('input[type=file]').last().evaluate(async(el,b)=>{const u=Uint8Array.from(atob(b),c=>c.charCodeAt(0));const dt=new DataTransfer();dt.items.add(new File([u],'f.webp',{type:'image/webp'}));el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}))},b64)
 await d.locator('img').waitFor(); console.log('foto',await d.locator('img').evaluate(async i=>{await i.decode();return [i.naturalWidth,i.src.slice(0,20)]}))
 await d.getByLabel('Nombre',{exact:true}).fill('Producto en avión'); await d.getByLabel('Costo (Gs.)').fill('5000'); await d.getByLabel('Precio (Gs.)').fill('9000'); await d.getByLabel('Stock de hoy').fill('4'); await B('Guardar').click(); await d.waitFor({state:'detached'})
 await p.getByRole('navigation').getByRole('button',{name:'Ferias'}).click(); await B('Nueva feria').click(); await p.getByLabel('Nombre de la feria').fill('Feria de prueba'); await p.getByLabel('A dónde vas').fill('Puerto'); await p.getByLabel('Stand o mesa').fill('50000'); await B('Empezar la feria').click()
 await p.getByRole('button',{name:/Perfume Yara Rosa/}).first().click(); await B('Efectivo').click(); await B('Vendido').click(); await p.waitForFunction(()=>document.querySelector('[data-prueba="vendidos"]')?.innerText==='1'); console.log('venta ok en modo avión')
 await p.getByRole('button',{name:/Gloss con llavero/}).first().click(); await W(1500); cap('feria')
 console.log('--- mato la app de golpe'); await b.close().catch(()=>{}); sh('shell am force-stop com.pxec.aurapoty'); await W(2000); sh('shell am start -n com.pxec.aurapoty/.MainActivity'); await W(15000)
 ;[b,p]=await con(); await p.locator('[data-prueba="vendidos"]').waitFor(); console.log('al volver: vendidos',await p.locator('[data-prueba="vendidos"]').innerText(),'| ganancia',await p.locator('[data-prueba="ganancia"]').innerText()); await p.getByRole('button',{name:'Vaciar'}).waitFor(); console.log('venta a medias sigue'); await W(2000); cap('vuelve')
 await p.getByRole('button',{name:'Borrar'}).first().click(); await p.getByRole('button',{name:'Sí, borrar'}).click(); await p.waitForFunction(()=>document.querySelector('[data-prueba="vendidos"]')?.innerText==='0'); console.log('borrar ok')
 await p.getByRole('button',{name:/^Producto en avión|Producto en avión/}).first().scrollIntoViewIfNeeded(); console.log('foto propia tras reabrir', await p.getByRole('button',{name:/Producto en avión/}).first().locator('img').evaluate(i=>i.naturalWidth)); cap('fotos')
 sh('shell cmd connectivity airplane-mode disable')
}catch(e){console.log('FALLA',e.message.slice(0,600)); cap('falla'); process.exitCode = 1}
process.exit()})()
