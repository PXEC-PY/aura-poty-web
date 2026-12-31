#!/bin/bash
# El APK en su versión final (la misma forma en que se entrega): instala, abre, vende en modo avión, y al cerrarlo de golpe no pierde la venta.
set -euo pipefail
mkdir -p capturas
ver() { for _ in 1 2 3 4 5 6; do adb shell uiautomator dump /sdcard/v.xml > /dev/null 2>&1 && adb exec-out cat /sdcard/v.xml > /tmp/v.xml && return; sleep 2; done; }
# tocar TEXTO [n]: toca el elemento cuyo texto empieza así
tocar() {
  for _ in $(seq 12); do
    ver; P=$(python3 - "$1" "${2:-0}" <<'P'
import re,sys,html
s=open('/tmp/v.xml',encoding='utf8').read();r=[]
for n in re.findall(r'<node [^>]*>',s):
    t=[html.unescape(x) for x in re.findall(r' (?:text|content-desc)="([^"]*)"',n)]
    if any(x.startswith(sys.argv[1]) for x in t):
        a=list(map(int,re.search(r'bounds="\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]"',n).groups()))
        if a[2]>a[0] and a[3]>a[1]: r.append(((a[0]+a[2])//2,(a[1]+a[3])//2))
i=int(sys.argv[2])
if len(r)>abs(i) or (i<0 and len(r)>=-i): print(*r[i])
P
)
    [ -n "$P" ] && { adb shell input tap $P; sleep 2; echo "ok $1"; return; }; sleep 2
  done
  echo "FALLA: no encontré $1"; adb exec-out screencap -p > capturas/f-falla.png; grep -oE 'text="[^"]+"' /tmp/v.xml | head -60; exit 1
}
hay() { for _ in $(seq 10); do ver; grep -qF "$1" /tmp/v.xml && { echo "ok se ve: $1"; return; }; sleep 2; done; echo "FALLA: no se ve $1"; adb exec-out screencap -p > capturas/f-falla.png; exit 1; }
adb uninstall com.pxec.aurapoty > /dev/null || true
adb install android/app/build/outputs/apk/release/app-release.apk
adb shell am start -W -n com.pxec.aurapoty/.MainActivity; sleep 12
hay 'Empecemos'; tocar 'Usar datos de prueba'; tocar 'Cargar datos de prueba'; sleep 4
adb shell cmd connectivity airplane-mode enable; sleep 3
tocar 'Ferias'; tocar 'Nueva feria'; hay 'Nombre de la feria'
adb exec-out screencap -p > capturas/f-preparar.png
P=$(python3 -c "
import re;s=open('/tmp/v.xml',encoding='utf8').read()
a=[re.search(r'bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]',n).groups() for n in re.findall(r'<node [^>]*>',s) if 'android.widget.EditText' in n][0];a=list(map(int,a));print((a[0]+a[2])//2,(a[1]+a[3])//2)")
adb shell input tap $P; sleep 1; adb shell input text Prueba; adb shell input keyevent 111; sleep 1
for _ in 1 2 3; do ver; grep -q 'Empezar la feria' /tmp/v.xml && break; adb shell input swipe 1200 1200 1200 400; sleep 1; done
adb shell input swipe 1200 1200 1200 300 300; sleep 1; tocar 'Empezar la feria'
hay 'Perfume Yara Rosa'; tocar 'Perfume Yara Rosa'; tocar 'Efectivo'; tocar 'Vendido' -1; sleep 2
adb exec-out screencap -p > capturas/f-venta.png
adb shell am force-stop com.pxec.aurapoty; sleep 2; adb shell am start -W -n com.pxec.aurapoty/.MainActivity; sleep 12
hay 'Terminar feria'; hay 'Borrar'
adb exec-out screencap -p > capturas/f-vuelve.png
adb shell cmd connectivity airplane-mode disable
echo 'VERSION FINAL BIEN'
