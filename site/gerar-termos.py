#!/usr/bin/env python3
"""Gera site/termos.html (pagina www.netliss.com/termos) a partir de site/termos.md.
Regras: sem barra invertida no HTML (o GreatPages remove), tudo dentro de #nl-legal."""
import html, re, sys, pathlib

AQUI = pathlib.Path(__file__).parent
md = (AQUI / 'termos.md').read_text(encoding='utf-8')
logo = pathlib.Path(sys.argv[1]).read_text().strip() if len(sys.argv) > 1 else ''

SITE = '<a class="lk" href="https://www.netliss.com"><strong>www.netliss.com</strong></a>'
VOLTA = '<div class="vt"><a href="https://www.netliss.com">&larr;&nbsp; Voltar ao site da Netliss</a></div>'

def inline(t):
    t = html.escape(t, quote=False)
    return t.replace('www.netliss.com', SITE)

out, i, lines = [], 0, md.splitlines()
secao_aberta = False  # ha conteudo de uma secao numerada (###) ou de uma secao sem subitens esperando o botao

def fecha():
    global secao_aberta
    if secao_aberta:
        out.append(VOLTA)
        secao_aberta = False

while i < len(lines):
    l = lines[i]
    if not l.strip():
        i += 1; continue
    if l.startswith('## '):
        fecha()
        m = re.match(r'## (.+?)\s*\{#(\w+)\}', l)
        out.append(f'<h2 id="{m.group(2)}">{html.escape(m.group(1))}</h2>')
        # secao sem ###: o botao vai no fim dela
        resto = lines[i + 1:]
        prox = next((x for x in resto if x.startswith('## ') or x.startswith('### ')), '')
        secao_aberta = not prox.startswith('### ')
        i += 1; continue
    if l.startswith('### '):
        fecha()
        out.append(f'<h3>{html.escape(l[4:])}</h3>')
        secao_aberta = True
        i += 1; continue
    if l.startswith('- '):
        out.append('<ul>')
        while i < len(lines) and lines[i].startswith('- '):
            out.append(f'<li>{inline(lines[i][2:])}</li>'); i += 1
        out.append('</ul>'); continue
    if l.startswith('|'):
        rows = []
        while i < len(lines) and lines[i].startswith('|'):
            rows.append([c.strip() for c in lines[i].strip('|').split('|')]); i += 1
        head, body = rows[0], [r for r in rows[2:]]
        out.append('<div class="tb"><table><thead><tr>' + ''.join(f'<th>{inline(c)}</th>' for c in head) + '</tr></thead><tbody>')
        for r in body:
            out.append('<tr>' + ''.join(f'<td>{inline(c)}</td>' for c in r) + '</tr>')
        out.append('</tbody></table></div>'); continue
    if l.startswith('Última atualização'):
        out.append(f'<p class="dt">{html.escape(l)}</p>'); i += 1; continue
    out.append(f'<p>{inline(l)}</p>'); i += 1
fecha()

css = """
#nl-legal{position:fixed;top:0;left:0;right:0;bottom:0;overflow-y:auto;-webkit-overflow-scrolling:touch;z-index:99999;scroll-behavior:smooth;background:#050505;background-image:radial-gradient(900px 420px at 50% -120px,rgba(175,255,0,.07),transparent 70%);color:#c9c9c9;font-family:Montserrat,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;line-height:1.75;font-size:15px;padding:56px 20px 80px;-webkit-font-smoothing:antialiased}
#nl-legal *{box-sizing:border-box}
#nl-legal .w{max-width:860px;margin:0 auto}
#nl-legal .cab{display:flex;align-items:center;gap:18px;margin:0 0 30px}
#nl-legal .cab img{width:56px;height:56px;border-radius:14px;box-shadow:0 0 0 1px rgba(255,255,255,.12),0 10px 30px rgba(0,0,0,.6)}
#nl-legal .cab .mc{font-weight:800;letter-spacing:.18em;font-size:13px;color:#fff}
#nl-legal .cab .mc span{display:block;font-weight:500;letter-spacing:.04em;font-size:12px;color:#8a8a8a;margin-top:2px}
#nl-legal h1{color:#fff;font-size:34px;font-weight:800;margin:0 0 10px;line-height:1.2;letter-spacing:-.01em}
#nl-legal .sub{color:#8f8f8f;margin:0 0 40px;font-size:14px}
#nl-legal .lk{color:#fff;text-decoration:none;border-bottom:1px solid rgba(175,255,0,.55)}
#nl-legal .lk:hover{color:#afff00}
#nl-legal .doc{background:linear-gradient(180deg,#0f0f0f,#0b0b0b);border:1px solid rgba(255,255,255,.07);border-radius:22px;padding:12px 48px 44px;box-shadow:0 30px 80px rgba(0,0,0,.55)}
#nl-legal h2{color:#fff;font-size:24px;font-weight:800;margin:44px 0 4px;letter-spacing:-.005em}
#nl-legal h2:not(:first-child){padding-top:40px;border-top:1px solid rgba(255,255,255,.07)}
#nl-legal .dt{color:#7d7d7d;font-size:13px;margin:0 0 8px}
#nl-legal h3{color:#afff00;font-size:15.5px;font-weight:700;margin:34px 0 10px;letter-spacing:.01em}
#nl-legal p{margin:0 0 14px}
#nl-legal ul{margin:0 0 14px;padding-left:22px;list-style:disc outside}
#nl-legal li{margin:0 0 7px;display:list-item;list-style:inherit}
#nl-legal li::marker{color:#afff00}
#nl-legal strong{color:#fff;font-weight:700}
#nl-legal table{width:100%;border-collapse:collapse;margin:8px 0 18px;font-size:13.5px}
#nl-legal th{color:#fff;text-align:left;font-weight:700;border-bottom:1px solid rgba(175,255,0,.35);padding:11px 10px}
#nl-legal td{border-bottom:1px solid rgba(255,255,255,.07);padding:11px 10px;vertical-align:top}
#nl-legal .tb{overflow-x:auto}
#nl-legal .vt{margin:18px 0 0}
#nl-legal .vt a{display:inline-block;color:#a9a9a9;text-decoration:none;font-size:12px;font-weight:600;letter-spacing:.03em;border:1px solid rgba(255,255,255,.14);border-radius:8px;padding:7px 14px;transition:color .2s,border-color .2s}
#nl-legal .vt a:hover{color:#fff;border-color:rgba(175,255,0,.7)}
#nl-legal .rod{color:#6f6f6f;font-size:12.5px;text-align:center;margin:36px 0 0}
@media(max-width:640px){#nl-legal{font-size:14.5px;padding:34px 14px 60px}#nl-legal h1{font-size:26px}#nl-legal h2{font-size:20px}#nl-legal .doc{padding:6px 20px 30px;border-radius:18px}#nl-legal table{font-size:12.5px}#nl-legal .cab img{width:48px;height:48px}}
"""

img = f'<img src="data:image/png;base64,{logo}" alt="Netliss">' if logo else ''
doc = '\n'.join(out)
pagina = f"""<div id="nl-legal">
<style>{css}</style>
<div class="w">
<div class="cab">{img}<div class="mc">NETLISS<span>Internet ilimitada para celular</span></div></div>
<h1>Termos de Uso, Privacidade e Cookies</h1>
<p class="sub">Netliss LTDA · CNPJ 22.954.588/0001-55 · Dúvidas: fale com a nossa assistente virtual em {SITE}</p>
<div class="doc">
{doc}
</div>
<p class="rod">© 2026 Netliss LTDA · CNPJ 22.954.588/0001-55 · {SITE}</p>
</div>
</div>
"""
assert chr(92) not in pagina, 'barra invertida no HTML'
(AQUI / 'termos.html').write_text(pagina, encoding='utf-8')
print(len(pagina), pagina.count('class="vt"'), 'botoes')
