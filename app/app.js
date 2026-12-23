// Protótipo instalável: login do Google no navegador e lançamentos na planilha da própria pessoa.
// Os dados vão direto do aparelho para o Google; não há servidor no meio.
'use strict';
const ESCOPO = 'https://www.googleapis.com/auth/drive.file'; // só os arquivos criados ou abertos com este app
const VOLTA = location.origin + location.pathname.replace(/index\.html$/, '');
const CAB = ['id', 'Data', 'Descrição', 'Categoria', 'Valor'];
const $ = id => document.getElementById(id);
const instalado = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

const guarda = {
  ler(k) { try { return JSON.parse(localStorage.getItem('cf.' + k)); } catch (e) { return null; } },
  por(k, v) { v == null ? localStorage.removeItem('cf.' + k) : localStorage.setItem('cf.' + k, JSON.stringify(v)); }
};

/* ---------- telas ---------- */
function mostrar(tela) {
  ['espera', 'entrar', 'app'].forEach(t => { $(t).hidden = t !== tela; });
  $('instalar').hidden = tela !== 'entrar' || instalado || !/iP(hone|ad|od)/.test(navigator.userAgent);
}
function esperar(txt) { $('esperaTxt').textContent = txt; mostrar('espera'); }
function avisar(txt, ok) { $('aviso').textContent = txt || ''; $('aviso').hidden = !txt; $('aviso').className = 'aviso' + (ok ? ' ok' : ''); }
function telaEntrar() {
  const conta = guarda.ler('conta');
  $('entrarTit').textContent = conta ? 'Continuar' : 'Entrar';
  $('entrarTxt').textContent = conta
    ? 'O Google pede um toque para renovar o acesso de ' + conta + '.'
    : 'Seus lançamentos ficam numa planilha no seu Google Drive. O app só acessa os arquivos que ele mesmo criar.';
  $('btEntrar').textContent = conta ? 'Continuar com Google' : 'Entrar com Google';
  $('btOutra').hidden = !conta;
  const semId = !window.CLIENTE_GOOGLE;
  $('btEntrar').disabled = $('btJanela').disabled = semId;
  if (semId) avisar('Falta ligar o app ao Google. O login será liberado depois do cadastro no Google Cloud.', true);
  mostrar('entrar');
}

/* ---------- login ---------- */
// O diário mede o que este protótipo precisa responder: de quantas em quantas vezes o login pede toque.
function anotar(campo) {
  const d = guarda.ler('diario') || { sozinho: 0, toque: 0 };
  d[campo]++; d.ultima = Date.now(); d.tipo = campo;
  guarda.por('diario', d);
}
const token = () => { const t = guarda.ler('token'); return t && t.vence > Date.now() + 60000 ? t.valor : null; };
function guardarToken(valor, segundos) { guarda.por('token', { valor, vence: Date.now() + Number(segundos || 3600) * 1000 }); }

// Vai à página do Google e volta. Com silencioso=true o Google não mostra nada: ou devolve o acesso, ou um erro.
function irAoGoogle(silencioso, outraConta) {
  const estado = crypto.randomUUID();
  guarda.por('ida', { estado, silencioso, quando: Date.now() });
  const q = new URLSearchParams({ client_id: window.CLIENTE_GOOGLE, redirect_uri: VOLTA, response_type: 'token', scope: ESCOPO, state: estado });
  const conta = guarda.ler('conta');
  if (silencioso) q.set('prompt', 'none');
  if (outraConta) q.set('prompt', 'select_account'); else if (conta) q.set('login_hint', conta);
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q);
}

// Lê a resposta do Google no endereço e a apaga de lá. Devolve null se a página foi aberta normalmente.
function lerVolta() {
  const r = new URLSearchParams(location.hash.slice(1));
  if (!r.has('state')) return null;
  history.replaceState(null, '', VOLTA);
  const ida = guarda.ler('ida');
  guarda.por('ida', null);
  if (!ida || ida.estado !== r.get('state')) return { erro: 'estado' };
  if (r.has('error')) return { erro: r.get('error'), silencioso: ida.silencioso };
  if (!(r.get('scope') || '').split(' ').includes(ESCOPO)) return { erro: 'permissao' };
  guardarToken(r.get('access_token'), r.get('expires_in'));
  anotar(ida.silencioso ? 'sozinho' : 'toque');
  return { ok: true };
}

// Plano B: a biblioteca oficial do Google, que abre uma janela.
function entrarNaJanela() {
  avisar('');
  const pedir = () => google.accounts.oauth2.initTokenClient({
    client_id: window.CLIENTE_GOOGLE, scope: ESCOPO, login_hint: guarda.ler('conta') || undefined,
    callback(r) {
      if (r.error || !google.accounts.oauth2.hasGrantedAllScopes(r, ESCOPO)) return avisar(textoErro(r.error || 'permissao'));
      guardarToken(r.access_token, r.expires_in);
      anotar('toque');
      abrir();
    },
    error_callback(e) { avisar(e.type === 'popup_failed_to_open' ? 'O aparelho bloqueou a janela do Google.' : 'A janela do Google foi fechada antes de terminar.'); }
  }).requestAccessToken();
  if (window.google?.accounts) return pedir();
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client';
  // Depois do download o navegador pode não aceitar mais este toque, então pede outro.
  s.onload = () => avisar('Pronto. Toque de novo em “Tentar em uma janela separada”.', true);
  s.onerror = () => avisar('Não consegui carregar o login do Google. Confira a internet.');
  document.head.append(s);
}

function textoErro(e) {
  if (e === 'access_denied') return 'O Google não liberou o acesso. Se você não cancelou, confira se o seu e-mail está em “Usuários de teste” no Google Cloud.';
  if (e === 'permissao') return 'Faltou marcar a permissão do Google Drive. Entre de novo e deixe a caixinha marcada.';
  if (e === 'estado') return 'O login voltou incompleto. Tente entrar de novo.';
  return 'O Google não concluiu o login (' + e + '). Tente de novo.';
}

/* ---------- Google Drive e Planilhas ---------- */
class SemAcesso extends Error {}
async function api(url, corpo, metodo) {
  const t = token();
  if (!t) throw new SemAcesso();
  let r;
  try {
    r = await fetch(url, { method: metodo || (corpo ? 'POST' : 'GET'), headers: { Authorization: 'Bearer ' + t, ...(corpo && { 'Content-Type': 'application/json' }) }, body: corpo && JSON.stringify(corpo) });
  } catch (e) { throw new Error('Sem conexão com o Google. Confira a internet e tente de novo.'); }
  if (r.status === 401) { guarda.por('token', null); throw new SemAcesso(); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const m = j.error?.message || 'erro ' + r.status;
    const erro = new Error(/has not been used|is disabled/.test(m) ? 'Falta ativar a API do Google Drive ou do Google Sheets no Google Cloud.' : 'O Google recusou o pedido: ' + m);
    erro.status = r.status;
    throw erro;
  }
  return j;
}
const DRIVE = 'https://www.googleapis.com/drive/v3/';
const PLAN = 'https://sheets.googleapis.com/v4/spreadsheets/';

async function acharPlanilha() {
  const q = "appProperties has { key='app' and value='cf-prototipo' } and trashed=false";
  const r = await api(DRIVE + 'files?' + new URLSearchParams({ q, orderBy: 'createdTime', pageSize: '1', fields: 'files(id)' }));
  if (r.files.length) return r.files[0].id;
  const novo = await api(DRIVE + 'files?fields=id', {
    name: 'Controle financeiro (teste do app)', mimeType: 'application/vnd.google-apps.spreadsheet', appProperties: { app: 'cf-prototipo' }
  });
  return novo.id;
}

// Deixa a primeira aba pronta. Pode rodar de novo se a criação parou no meio.
async function preparar(id) {
  const s = await api(PLAN + id + '?fields=sheets.properties');
  const p = s.sheets[0].properties;
  if (s.sheets.some(x => x.properties.title === 'Lançamentos')) return;
  const formato = (col, type, pattern) => ({ repeatCell: { range: { sheetId: p.sheetId, startRowIndex: 1, startColumnIndex: col, endColumnIndex: col + 1 }, cell: { userEnteredFormat: { numberFormat: { type, pattern } } }, fields: 'userEnteredFormat.numberFormat' } });
  await api(PLAN + id + ':batchUpdate', { requests: [
    { updateSpreadsheetProperties: { properties: { locale: 'pt_BR', timeZone: 'America/Sao_Paulo' }, fields: 'locale,timeZone' } },
    { updateSheetProperties: { properties: { sheetId: p.sheetId, title: 'Lançamentos', gridProperties: { frozenRowCount: 1 } }, fields: 'title,gridProperties.frozenRowCount' } },
    { updateCells: { start: { sheetId: p.sheetId, rowIndex: 0, columnIndex: 0 }, rows: [{ values: CAB.map(c => ({ userEnteredValue: { stringValue: c }, userEnteredFormat: { textFormat: { bold: true } } })) }], fields: 'userEnteredValue,userEnteredFormat.textFormat' } },
    formato(1, 'DATE', 'dd/mm/yyyy'), formato(4, 'CURRENCY', '"R$" #,##0.00')
  ] });
}

const faixa = f => encodeURIComponent("'Lançamentos'!" + f);
const lerLinhas = async id => (await api(PLAN + id + '/values/' + faixa('A2:E') + '?valueRenderOption=UNFORMATTED_VALUE')).values || [];

// Planilhas guardam datas como dias contados desde 30/12/1899.
const paraSerial = iso => Math.round(Date.parse(iso + 'T00:00:00Z') / 864e5) + 25569;
const deSerial = n => typeof n === 'number' ? new Date((n - 25569) * 864e5).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : String(n || '');
const reais = n => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
function lerValor(txt) {
  let t = txt.replace(/[R$\s]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  return /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : NaN;
}
function hoje() { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }

/* ---------- uso ---------- */
let linhas = [];
async function abrir() {
  avisar('');
  esperar('Abrindo sua planilha…');
  try {
    if (!guarda.ler('conta')) guarda.por('conta', (await api(DRIVE + 'about?fields=user(emailAddress)')).user.emailAddress);
    let id = guarda.ler('planilha');
    if (!id) { id = await acharPlanilha(); await preparar(id); guarda.por('planilha', id); }
    try { linhas = await lerLinhas(id); }
    catch (e) {
      if (e.status !== 404) throw e;
      guarda.por('planilha', null); // a planilha foi apagada: procura outra ou cria
      return abrir();
    }
    await enviarPendente();
    desenhar();
    mostrar('app');
  } catch (e) {
    if (e instanceof SemAcesso) return renovar();
    avisar(e.message);
    telaEntrar();
  }
}

// O lançamento fica guardado no aparelho até o Google confirmar, para não se perder se o login vencer no meio.
async function enviarPendente() {
  const p = guarda.ler('pendente');
  if (!p) return false;
  const id = guarda.ler('planilha');
  if (p.tentado) linhas = await lerLinhas(id); // a tentativa anterior pode ter gravado sem a resposta chegar
  if (!linhas.some(l => l[0] === p.linha[0])) {
    guarda.por('pendente', { ...p, tentado: true });
    await api(PLAN + id + '/values/' + faixa('A1:E1') + ':append?valueInputOption=RAW', { values: [p.linha] });
    linhas.push(p.linha);
  }
  guarda.por('pendente', null);
  avisar('Salvo na planilha: ' + p.linha[2] + ', ' + reais(p.linha[4]) + '.', true);
  return true;
}

// Uma tentativa sem toque; se o Google recusar, mostra o botão.
function renovar(pedido) {
  if (!guarda.ler('conta')) return telaEntrar();
  // Acabou de renovar e o Google recusou de novo: para aqui, em vez de ficar indo e voltando.
  if (!pedido && Date.now() - (guarda.ler('diario')?.ultima || 0) < 10000) { avisar('O Google não aceitou o acesso que acabou de dar. Tente entrar de novo.'); return telaEntrar(); }
  esperar('Renovando o acesso…');
  irAoGoogle(true);
}

function desenhar() {
  const ul = $('lista');
  ul.replaceChildren(...linhas.slice(-5).reverse().map(l => {
    const li = document.createElement('li'), s = document.createElement('span'), m = document.createElement('small'), b = document.createElement('b');
    s.textContent = l[2]; m.textContent = deSerial(l[1]) + ' · ' + l[3]; s.append(m); b.textContent = reais(l[4]);
    li.append(s, b); return li;
  }));
  if (!linhas.length) { const li = document.createElement('li'); li.textContent = 'Nenhum lançamento ainda.'; ul.append(li); }
  $('linkPlanilha').href = 'https://docs.google.com/spreadsheets/d/' + guarda.ler('planilha') + '/edit';
  const d = guarda.ler('diario') || { sozinho: 0, toque: 0 };
  const hora = ms => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const itens = [['Aberto como', instalado ? 'app instalado' : 'página do navegador'], ['Entrou sem pedir toque', d.sozinho + '×'], ['Precisou de toque', d.toque + '×'],
    ['Última entrada', d.ultima ? hora(d.ultima) : '—'], ['Acesso vale até', hora(guarda.ler('token')?.vence || Date.now())]];
  $('diario').replaceChildren(...itens.flatMap(([a, b]) => { const t = document.createElement('dt'), v = document.createElement('dd'); t.textContent = a; v.textContent = b; return [t, v]; }));
}

$('form').addEventListener('submit', async ev => {
  ev.preventDefault();
  const valor = lerValor($('valor').value);
  if (!(valor > 0)) { avisar('Confira o valor. Exemplo: 25,90'); $('valor').focus(); return; }
  avisar('');
  const antigo = guarda.ler('pendente');
  const dados = [paraSerial($('data').value), $('desc').value.trim(), $('cat').value, valor];
  // Mesmo gasto depois de uma falha: mantém o id para não gravar duas vezes.
  const repetido = antigo && JSON.stringify(antigo.linha.slice(1)) === JSON.stringify(dados);
  if (!repetido) guarda.por('pendente', { linha: [crypto.randomUUID(), ...dados] });
  $('btSalvar').disabled = true; $('btSalvar').textContent = 'Salvando…';
  try {
    await enviarPendente();
    $('form').reset(); $('data').value = hoje();
    desenhar();
  } catch (e) {
    if (e instanceof SemAcesso) return renovar();
    avisar(e.message + ' O gasto continua guardado neste aparelho.');
  } finally { $('btSalvar').disabled = false; $('btSalvar').textContent = 'Salvar na planilha'; }
});
$('btEntrar').onclick = () => irAoGoogle(false);
$('btOutra').onclick = () => { ['conta', 'planilha', 'token', 'pendente'].forEach(k => guarda.por(k, null)); irAoGoogle(false, true); };
$('btJanela').onclick = entrarNaJanela;
$('btTestar').onclick = () => { guarda.por('token', null); renovar(true); };
$('btSair').onclick = () => { ['conta', 'planilha', 'token', 'pendente', 'diario'].forEach(k => guarda.por(k, null)); avisar(''); telaEntrar(); };

/* ---------- início ---------- */
function iniciar() {
  $('data').value = hoje();
  const volta = lerVolta();
  if (volta?.erro) {
    // Recusa da tentativa silenciosa é esperada: só mostra o botão, sem mensagem de erro.
    if (!volta.silencioso) avisar(textoErro(volta.erro));
    return telaEntrar();
  }
  if (token()) return abrir();
  // Se a ida silenciosa acabou de acontecer e voltou sem resposta, não insiste.
  const ida = guarda.ler('ida');
  if (window.CLIENTE_GOOGLE && guarda.ler('conta') && !(ida?.silencioso && Date.now() - ida.quando < 30000)) return renovar();
  telaEntrar();
}
// Ao voltar pelo botão "voltar" o navegador pode reexibir a página congelada em "Renovando…".
addEventListener('pageshow', e => { if (e.persisted) iniciar(); });
iniciar();
