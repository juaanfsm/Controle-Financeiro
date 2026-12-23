#!/usr/bin/env python3
"""Gera app/index.html (versão instalável) a partir de apps-script/Index.html.

As telas são as mesmas; só mudam o login e a gravação, que ficam em app/google.js.
Rode depois de qualquer mudança em apps-script/Index.html ou app/google.js:  python3 app/gerar.py
"""
import hashlib
import pathlib
import re

AQUI = pathlib.Path(__file__).resolve().parent
html = (AQUI.parent / 'apps-script' / 'Index.html').read_text(encoding='utf-8')


def troca(de, para):
    """Troca um trecho que precisa existir uma única vez; se o app mudou, falha em vez de gerar algo quebrado."""
    global html
    n = html.count(de)
    if n != 1:
        raise SystemExit(f'Esperava 1 vez, achei {n}: {de[:80]!r}')
    html = html.replace(de, para)


def bloco(ini, fim, para):
    global html
    a = html.index(ini)
    b = html.index(fim, a)
    html = html[:a] + para + html[b:]


versao = hashlib.sha256((AQUI / 'google.js').read_bytes() + (AQUI / 'config.js').read_bytes()).hexdigest()[:10]
troca('<title>Controle financeiro</title>', '''<title>Controle financeiro</title>
<meta name="theme-color" content="#e9eff6" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#16202b" media="(prefers-color-scheme: dark)">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Finanças">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" href="favicon.png">
<link rel="apple-touch-icon" sizes="180x180" href="icone-180.png">''')
troca('<!DOCTYPE html>', '<!DOCTYPE html>\n<!-- Gerado por app/gerar.py a partir de apps-script/Index.html. Não edite aqui. -->')
troca('<div id="toast" class="toast hide" role="status"></div>\n<script>', f'''<div id="toast" class="toast hide" role="status"></div>
<script src="config.js?v={versao}"></script>
<script src="google.js?v={versao}"></script>
<script>''')
# gravação: vai para a fila do google.js, que guarda no aparelho até o Google confirmar
bloco('const api=(fn,...a)=>', 'function marca(t){', '''const api=()=>CF.carregar();
function gravar(fn,...a){CF.gravar(fn,JSON.parse(JSON.stringify(a)))}
''')
bloco("addEventListener('beforeunload'", 'function normPerfil(d){', '')
bloco("    try{google.script.url.getLocation(", '    render();\n', "    if(CF.querLancar()&&S.pid)setTimeout(()=>abrirRapido(),0);\n")
troca('Abrir planilha</a>${S.atalho', 'Abrir planilha</a><button class="link" data-sair>Sair da conta</button>${S.atalho')
troca("'Guia curto para mandar junto com o link: autorização do Google e o que o app faz.','https://juaanfsm.github.io/Controle-Financeiro/guia/'", "'Guia curto para mandar junto com o link: como instalar, entrar e o que o app faz.','https://carteirapessoal.github.io/guia/'")
troca('\nboot();\n', '\nCF.iniciar({boot,marca,toast,S,icone,loginPts});\n')
if 'google.script' in html:
    raise SystemExit('Sobrou uma chamada do Apps Script.')
(AQUI / 'index.html').write_text(html, encoding='utf-8')
print('app/index.html gerado', len(html))
