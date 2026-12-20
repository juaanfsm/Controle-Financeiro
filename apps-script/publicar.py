#!/usr/bin/env python3
"""Publica o Code.gs, o Index.html (e, se marcado, o appsscript.json) nos projetos
do Apps Script listados em destinos.json e atualiza a implantação de cada um.

Roda no GitHub Actions a cada mudança em apps-script/. Precisa do segredo
APPS_SCRIPT_TOKEN (chave de atualização gerada com o cliente público do clasp,
só com as permissões script.projects e script.deployments). Sem o segredo, não faz nada.
"""
import json, os, sys, urllib.error, urllib.parse, urllib.request

CLIENT_ID = '1072944905499-vm2v2i5dvn0a0d2o4ca36i1vge8cvbn0.apps.googleusercontent.com'  # cliente público do clasp
CLIENT_SECRET = 'v6V3fKV_zWU7iw1DrpO1rknX'  # é público: vem dentro do clasp
API = 'https://script.googleapis.com/v1/projects/'
PASTA = os.path.dirname(os.path.abspath(__file__))


def pedir(metodo, url, token=None, corpo=None, form=None):
    dados, cab = None, {}
    if form is not None:
        dados = urllib.parse.urlencode(form).encode()
        cab['Content-Type'] = 'application/x-www-form-urlencoded'
    elif corpo is not None:
        dados = json.dumps(corpo).encode()
        cab['Content-Type'] = 'application/json'
    if token:
        cab['Authorization'] = 'Bearer ' + token
    r = urllib.request.Request(url, data=dados, headers=cab, method=metodo)
    try:
        with urllib.request.urlopen(r, timeout=60) as resp:
            return json.loads(resp.read() or b'{}')
    except urllib.error.HTTPError as e:
        corpo = e.read().decode(errors='replace')
        if 'has not been used' in corpo or 'SERVICE_DISABLED' in corpo or 'User has not enabled' in corpo:
            sys.exit('A API do Apps Script está desligada. Ligue em https://script.google.com/home/usersettings')
        sys.exit(f'Erro {e.code} em {metodo} {url}:\n{corpo[:800]}')


def chave_de_acesso(refresh):
    r = pedir('POST', 'https://oauth2.googleapis.com/token', form={
        'client_id': CLIENT_ID, 'client_secret': CLIENT_SECRET,
        'refresh_token': refresh, 'grant_type': 'refresh_token'})
    return r['access_token']


def ler(nome):
    with open(os.path.join(PASTA, nome), encoding='utf-8') as f:
        return f.read()


def publicar(token, d, codigo, html, manifesto, descricao):
    sid, dep = d['scriptId'].strip(), d['deploymentId'].strip()
    atual = pedir('GET', API + sid + '/content', token)
    arquivos = [{'name': f['name'], 'type': f['type'], 'source': f.get('source', '')} for f in atual.get('files', [])]
    servidor = [f for f in arquivos if f['type'] == 'SERVER_JS' and 'function doGet' in f['source']]
    if len(servidor) != 1:
        sys.exit(f"{d['nome']}: não achei o arquivo do app (o que tem function doGet). Nada foi alterado.")
    servidor[0]['source'] = codigo
    idx = next((f for f in arquivos if f['type'] == 'HTML' and f['name'] == 'Index'), None)
    if idx is None:
        arquivos.append({'name': 'Index', 'type': 'HTML', 'source': html})
    else:
        idx['source'] = html
    man = next(f for f in arquivos if f['type'] == 'JSON')
    if d.get('manifesto'):
        man['source'] = manifesto
    if d.get('acesso'):  # ex.: "MYSELF" (Somente eu); mantém o "Executar como" do projeto
        m = json.loads(man['source'])
        m.setdefault('webapp', {'executeAs': 'USER_DEPLOYING'})['access'] = d['acesso']
        man['source'] = json.dumps(m, indent=2, ensure_ascii=False)
    pedir('PUT', API + sid + '/content', token, {'files': arquivos})
    versao = pedir('POST', API + sid + '/versions', token, {'description': descricao})['versionNumber']
    pedir('PUT', API + sid + '/deployments/' + dep, token, {'deploymentConfig': {
        'scriptId': sid, 'versionNumber': versao, 'manifestFileName': 'appsscript', 'description': descricao}})
    print(f"{d['nome']}: versão {versao} no ar.")


def main():
    refresh = os.environ.get('APPS_SCRIPT_TOKEN', '').strip()
    if not refresh:
        print('Sem o segredo APPS_SCRIPT_TOKEN: nada publicado (a publicação automática ainda não foi configurada).')
        return
    destinos = [d for d in json.loads(ler('destinos.json'))['destinos'] if d.get('scriptId') and d.get('deploymentId')]
    if not destinos:
        print('destinos.json ainda não tem os IDs dos projetos: nada publicado.')
        return
    token = chave_de_acesso(refresh)
    descricao = 'GitHub ' + os.environ.get('COMMIT', '')[:7]
    codigo, html, manifesto = ler('Code.gs'), ler('Index.html'), ler('appsscript.json')
    for d in destinos:
        publicar(token, d, codigo, html, manifesto, descricao)


if __name__ == '__main__':
    main()
