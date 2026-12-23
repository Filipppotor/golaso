import base64,re
F='node_modules/@fontsource/'
b=lambda p:base64.b64encode(open(F+p,'rb').read()).decode()
faces=''
CY='U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116'
LA='U+0000-00FF,U+2013-2026'
for n,w,d,f in [('Press Start 2P',400,'press-start-2p','press-start-2p')]:
    for s,u in (('cyrillic',CY),('latin',LA)):
        faces+=f"@font-face{{font-family:'{n}';font-weight:{w};src:url(data:font/woff2;base64,{b(f'{d}/files/{f}-{s}-{w}-normal.woff2')}) format('woff2');unicode-range:{u}}}\n"
js='\n'.join(open('src/'+x).read().replace("'use strict';\n",'',1) for x in ('arena.js','art.js','fx.js','models.js','match.js','modes.js','screens.js','net.js','main.js'))
import os
peer=re.sub(r'//# sourceMappingURL.*','',open('node_modules/peerjs/dist/peerjs.min.js').read()).replace('</script','<\\/script')
site=os.environ.get('SITE_URL','')
html=f'''<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8"><title>Голасо</title>
<meta name="claude:search" content="Голасо: пиксельный футбол в духе кнопочных Java-игр 320x240. Аркада для телефона и компьютера: 24 сборные, товарищеский матч, кубок, серия пенальти, повторы голов, погода. Retro pixel soccer football game with touch controls and keyboard.">
<meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">
<style>
{faces}html,body{{margin:0;height:100%;background:#071a12;overflow:hidden;touch-action:none;overscroll-behavior:none}}
body{{display:flex;align-items:center;justify-content:center}}
canvas{{display:block;image-rendering:pixelated;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}}
</style></head><body><canvas id="c" aria-label="Игра Голасо"></canvas>
<script>{peer}</script>
<script>
window.SITE_URL={site!r};
'use strict';
{js}
</script></body></html>'''
import os;os.makedirs('dist',exist_ok=True);open('dist/index.html','w').write(html);print(len(html))
