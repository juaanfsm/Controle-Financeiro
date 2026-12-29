// Login do Google no navegador e leitura/gravação na planilha da própria pessoa.
// Os dados vão direto do aparelho para o Google; não há servidor no meio.
(() => {
'use strict';
const ESCOPO = 'https://www.googleapis.com/auth/drive.file'; // só os arquivos criados com este app
const VOLTA = location.origin + location.pathname.replace(/index\.html$/, '');
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const PLAN = 'https://sheets.googleapis.com/v4/spreadsheets/';
const MARCA_ARQ = 'controle-financeiro';
const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const instalado = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = s => document.querySelector(s);

const guarda = {
  ler(k) { try { return JSON.parse(localStorage.getItem('cf.' + k)); } catch (e) { return null; } },
  por(k, v) { try { v == null ? localStorage.removeItem('cf.' + k) : localStorage.setItem('cf.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } }
};
['pendente', 'diario', 'planilha'].forEach(k => guarda.por(k, null)); // sobras do protótipo

/* ---------- login ---------- */
let app = null; // o que o app entrega em iniciar(): boot, marca, toast, S, icone, loginPts
const minutos = () => ((guarda.ler('token')?.vence || 0) - Date.now()) / 60000;
const token = () => minutos() > 1 ? guarda.ler('token').valor : null;

// Vai à página do Google e volta. Com silencioso=true o Google não mostra nada: ou devolve o acesso, ou um erro.
function irAoGoogle(silencioso, outraConta) {
  const estado = crypto.randomUUID(), conta = guarda.ler('conta');
  guarda.por('ida', { estado, silencioso, quando: Date.now() });
  const S = app.S;
  guarda.por('tela', { quando: Date.now(), view: S.view, sub: S.sub, ym: S.ym, lancar: querLancar });
  const q = new URLSearchParams({ client_id: window.CLIENTE_GOOGLE, redirect_uri: VOLTA, response_type: 'token', scope: ESCOPO, state: estado });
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
  guarda.por('token', { valor: r.get('access_token'), vence: Date.now() + Number(r.get('expires_in') || 3600) * 1000 });
  guarda.por('entrou', Date.now());
  return { ok: true };
}
function textoErro(e) {
  if (e === 'access_denied') return 'O Google não liberou o acesso. Se você não cancelou, o seu e-mail ainda precisa ser autorizado por quem cuida do app.';
  if (e === 'permissao') return 'Faltou marcar a permissão do Google Drive. Entre de novo e deixe a caixinha marcada.';
  if (e === 'estado') return 'O login voltou incompleto. Tente entrar de novo.';
  return 'O Google não concluiu o login (' + e + '). Tente de novo.';
}
function telaEntrar(msg) {
  const conta = guarda.ler('conta'), n = fila.length;
  if (!window.CLIENTE_GOOGLE) msg = 'Falta ligar o app ao Google (config.js).';
  $('#root').innerHTML = `<div class="login"><div class="lg">
  <div class="lgTop">${app.icone(1, true, 76, 'Controle financeiro')}<h1>Controle financeiro</h1><p>Planeje o mês, acompanhe o cartão e veja quanto ainda dá para gastar.</p></div>
  <div class="card lgCard"><h2>${conta ? 'Continuar' : 'Entrar'}</h2>
  ${msg ? `<p role="alert" style="color:var(--red)">${esc(msg)}</p>` : ''}
  <p>${conta ? 'O Google pede um toque para renovar o acesso de <b style="overflow-wrap:anywhere">' + esc(conta) + '</b>.' : 'Use a sua conta do Google. O app cria uma planilha no seu Drive e só acessa os arquivos que ele mesmo criou.'}</p>
  ${n ? `<p><b>${n} ${n > 1 ? 'alterações guardadas' : 'alteração guardada'}</b> neste aparelho. ${n > 1 ? 'Serão enviadas' : 'Será enviada'} à planilha assim que você entrar.</p>` : ''}
  <button class="lgOk" id="gEntrar" ${window.CLIENTE_GOOGLE ? '' : 'disabled'}>${conta ? 'Continuar com Google' : 'Entrar com Google'}</button>
  ${conta && !n ? '<button class="link" id="gOutra" style="justify-content:center;width:100%">Usar outra conta</button>' : ''}</div>
  ${ios && !instalado ? '<div class="card"><h3>Instalar no iPhone</h3><ol style="margin:0;padding-left:22px"><li>No <b>Safari</b>, toque em <b>Compartilhar</b>. Se não aparecer, toque em <b>⋯</b> primeiro.</li><li>Escolha <b>Adicionar à Tela de Início</b> e deixe <b>Abrir como App Web</b> ligado.</li><li>Abra pelo ícone e entre com o Google por lá.</li></ol></div>' : ''}
  ${app.loginPts()}
  <p class="mode"><a href="privacidade.html">Política de privacidade</a> · <a href="termos.html">Termos de uso</a></p></div></div>`;
  $('#gEntrar').onclick = () => irAoGoogle(false);
  if ($('#gOutra')) $('#gOutra').onclick = () => { esquecer(); irAoGoogle(false, true); };
}
function telaErro(msg) {
  $('#root').innerHTML = `<div class="login"><div class="lg"><div class="card lgCard"><h2>Não consegui abrir a sua planilha</h2><p>${esc(msg)}</p>
  ${fila.length ? '<p>As alterações que ainda não foram enviadas continuam guardadas neste aparelho.</p>' : ''}<button class="lgOk" id="gDeNovo">Tentar de novo</button></div></div></div>`;
  $('#gDeNovo').onclick = () => location.reload();
}
function esquecer() { ['conta', 'token', 'plan', 'fila', 'ida', 'tela', 'entrou'].forEach(k => guarda.por(k, null)); fila = []; }

// Uma tentativa sem toque; se o Google recusar, a volta mostra o botão.
function renovar() {
  if (!guarda.ler('conta')) return telaEntrar();
  if (Date.now() - (guarda.ler('entrou') || 0) < 10000) return telaEntrar('O Google não aceitou o acesso que acabou de dar. Tente entrar de novo.');
  irAoGoogle(true);
}
// Renovar recarrega a página: espera a pessoa terminar o que está digitando.
const ocupado = () => !!document.querySelector('.sheet:not(.hide)') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || !!app.S.metasDraft;
let esperaLivre = null;
function renovarQuandoDer() {
  if (esperaLivre) return;
  const tenta = () => {
    if (token() || !fila.length && minutos() > 1) { fim(); return escoar(); }
    if (document.visibilityState === 'visible' && navigator.onLine && !ocupado()) { fim(); renovar(); }
  };
  const fim = () => { clearInterval(esperaLivre); esperaLivre = null; };
  esperaLivre = setInterval(tenta, 1500);
  tenta();
}

/* ---------- chamadas ao Google ---------- */
class SemAcesso extends Error {}
const pausa = ms => new Promise(r => setTimeout(r, ms));
async function http(url, corpo, tent = 0) {
  const t = token();
  if (!t) throw new SemAcesso();
  let r;
  try {
    r = await fetch(url, { method: corpo ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + t, ...(corpo && { 'Content-Type': 'application/json' }) }, body: corpo && JSON.stringify(corpo) });
  } catch (e) { throw new Error('Sem conexão com o Google. Confira a internet.'); }
  if (r.status === 401) { guarda.por('token', null); throw new SemAcesso(); }
  const j = await r.json().catch(() => ({}));
  if (r.ok) return j;
  const m = j.error?.message || 'erro ' + r.status;
  // Só a leitura é repetida aqui; a gravação é repetida pela fila, que confere o que já entrou.
  if (!corpo && tent < 3 && (r.status === 429 || r.status >= 500)) { await pausa(800 * 2 ** tent); return http(url, corpo, tent + 1); }
  const erro = new Error(/has not been used|is disabled/.test(m) ? 'Falta ativar a API do Google Drive ou do Google Sheets no Google Cloud.' : 'O Google recusou o pedido: ' + m);
  erro.status = r.status;
  throw erro;
}

/* ---------- abas ---------- */
const ABAS = {
  config: ['Config', ['Campo', 'Valor']],
  cats: ['Categorias', ['ID', 'Categoria', '% da margem livre', 'Tipo']],
  fixos: ['Contas fixas', ['ID', 'Conta', 'Valor', 'No cartão', 'Nome no banco']],
  lanc: ['Lançamentos', ['ID', 'Data', 'Tipo', 'Descrição', 'Valor', 'Categoria', 'Pagamento', 'Parcela', 'Grupo', 'Motivo do cartão', 'Emergência', 'Para reserva', 'Para sazonais', 'Livre para gastar', 'A conferir', 'Código do banco', 'Pagamento de', 'Total (versão antiga)']],
  fech: ['Fechamentos', ['Mês', 'Meta', 'Poupado', 'Faltou', 'Decisão', 'Meses de compensação', 'Motivos', 'Fechado em', 'Dados do app']],
  renda: ['Renda', ['A partir de (mês)', 'Salário base líquido']],
  log: ['Alterações do salário', ['Data da alteração', 'Antes', 'Depois', 'A partir de (mês)', 'Motivo']],
  obj: ['Objetivos', ['ID', 'Objetivo', 'Valor', 'Prazo (mês)', 'Já guardado', 'Parte da poupança (%)']],
  anuais: ['Despesas do ano', ['ID', 'Despesa', 'Valor', 'Mês em que vence', 'Como contar']],
  div: ['Dívidas', ['ID', 'Dívida', 'Tipo', 'Saldo devedor', 'Parcela mensal', 'CET ao mês (%)']],
  pat: ['Patrimônio', ['Ano', 'Tipo', 'Item', 'Valor']],
  esp: ['Lista de espera', ['ID', 'Desde', 'Descrição', 'Valor', 'Categoria']],
  meses: ['Previsões dos meses', ['Mês', 'Previsões', 'Dados do app']]
};
const CHAVES = Object.keys(ABAS);
// Formato das colunas (letra: R$ = dinheiro, D = data, H = data e hora, T = texto) e colunas escondidas.
const FORMATO = { fixos: 'C$ ET', lanc: 'BD E$ HT L$ M$ N$ PT QT R$', fech: 'AT B$ C$ D$ HD', renda: 'AT B$', log: 'AH B$ C$ DT', obj: 'C$ DT E$', anuais: 'C$', div: 'D$ E$', pat: 'D$', esp: 'BH D$', meses: 'AT' };
const ESCONDE = { cats: 'A', fixos: 'A', lanc: 'AIP', fech: 'I', obj: 'A', anuais: 'A', div: 'A', esp: 'A', meses: 'C' };
const NUMERO = { $: { type: 'CURRENCY', pattern: '"R$" #,##0.00' }, D: { type: 'DATE', pattern: 'dd/mm/yyyy' }, H: { type: 'DATE_TIME', pattern: 'dd/mm/yyyy hh:mm' }, T: { type: 'TEXT' } };
const coluna = l => l.charCodeAt(0) - 65;
const faixa = (k, f) => "'" + ABAS[k][0] + "'!" + f;
const cel = v => ({ userEnteredValue: v === '' || v == null ? undefined : typeof v === 'number' ? { numberValue: v } : { stringValue: String(v) } });
const linhasDe = rows => rows.map(r => ({ values: r.map(cel) }));

let plan = null, meta = {}; // meta: aba -> { id, linhas }
async function lerMeta() {
  const r = await http(PLAN + plan + '?fields=' + encodeURIComponent('sheets.properties(sheetId,title,gridProperties(rowCount,columnCount))'));
  meta = {};
  r.sheets.forEach(({ properties: p }) => { const k = CHAVES.find(c => ABAS[c][0] === p.title); if (k) meta[k] = { id: p.sheetId, linhas: p.gridProperties.rowCount, colunas: p.gridProperties.columnCount }; });
  return r.sheets.map(s => s.properties);
}
const lote = requests => http(PLAN + plan + ':batchUpdate', { requests });
function cabecalho(k, id) {
  return { updateCells: { start: { sheetId: id, rowIndex: 0, columnIndex: 0 }, fields: 'userEnteredValue,userEnteredFormat(backgroundColor,textFormat)',
    rows: [{ values: ABAS[k][1].map(c => ({ ...cel(c), userEnteredFormat: { backgroundColor: { red: .05, green: .06, blue: .07 }, textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } } } })) }] } };
}
const nova = async () => (await http(DRIVE + '?fields=id', { name: 'Controle financeiro', mimeType: 'application/vnd.google-apps.spreadsheet', appProperties: { app: MARCA_ARQ } })).id;
async function acharPlanilha() {
  const q = `appProperties has { key='app' and value='${MARCA_ARQ}' } and trashed=false`;
  const r = await http(DRIVE + '?' + new URLSearchParams({ q, orderBy: 'createdTime', pageSize: '1', fields: 'files(id)' }));
  return r.files.length ? r.files[0].id : nova();
}
const formatos = (k, id, desde = 0) => (FORMATO[k] || '').split(' ').filter(f => f && coluna(f) >= desde).map(f => ({ repeatCell: { range: { sheetId: id, startRowIndex: 1, startColumnIndex: coluna(f), endColumnIndex: coluna(f) + 1 }, cell: { userEnteredFormat: { numberFormat: NUMERO[f[1]] } }, fields: 'userEnteredFormat.numberFormat' } }));
// Planilha criada por uma versão anterior: acrescenta as colunas novas no fim (tudo de uma vez, sem mexer nos dados).
async function colunasNovas() {
  const reqs = [];
  CHAVES.forEach(k => {
    const m = meta[k], tem = m && m.colunas, quer = ABAS[k][1].length;
    if (!m || tem >= quer) return;
    reqs.push({ appendDimension: { sheetId: m.id, dimension: 'COLUMNS', length: quer - tem } }, cabecalho(k, m.id), ...formatos(k, m.id, tem));
  });
  if (reqs.length) { await lote(reqs); await lerMeta(); }
}
async function abrirPlanilha() {
  plan = guarda.ler('plan');
  if (plan) {
    try { if ((await http(DRIVE + '/' + plan + '?fields=trashed')).trashed) plan = null; }
    catch (e) { if (e.status !== 404) throw e; plan = null; }
  }
  if (!plan) { plan = await acharPlanilha(); guarda.por('plan', plan); }
  const folhas = await lerMeta(), faltam = CHAVES.filter(k => !meta[k]);
  await colunasNovas();
  if (!faltam.length) return;
  // Cria as abas que faltam de uma vez só: se a conexão cair, ou ficam todas, ou nenhuma.
  const usados = new Set(folhas.map(f => f.sheetId)), reqs = [], primeira = faltam.length === CHAVES.length;
  if (primeira) reqs.push({ updateSpreadsheetProperties: { properties: { locale: 'pt_BR', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo' }, fields: 'locale,timeZone' } });
  faltam.forEach(k => {
    let id = 1001 + CHAVES.indexOf(k);
    while (usados.has(id)) id += 100;
    usados.add(id);
    reqs.push({ addSheet: { properties: { sheetId: id, title: ABAS[k][0], index: CHAVES.indexOf(k), gridProperties: { rowCount: 1000, columnCount: ABAS[k][1].length, frozenRowCount: 1 } } } }, cabecalho(k, id));
    reqs.push(...formatos(k, id));
    [...(ESCONDE[k] || '')].forEach(l => reqs.push({ updateDimensionProperties: { range: { sheetId: id, dimension: 'COLUMNS', startIndex: coluna(l), endIndex: coluna(l) + 1 }, properties: { hiddenByUser: true }, fields: 'hiddenByUser' } }));
  });
  if (primeira) reqs.push({ deleteSheet: { sheetId: folhas[0].sheetId } });
  await lote(reqs);
  await lerMeta();
}
async function ler(chaves, inicio) {
  const q = chaves.map(k => 'ranges=' + encodeURIComponent(faixa(k, 'A2:' + String.fromCharCode(64 + ABAS[k][1].length)))).join('&');
  const r = await http(PLAN + plan + '/values:batchGet?' + q + '&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER');
  return Object.fromEntries(chaves.map((k, i) => [k, (r.valueRanges[i].values || []).map(l => ABAS[k][1].map((_, c) => l[c] ?? ''))]));
}

/* ---------- conversões (iguais às do Code.gs; datas são dias contados desde 30/12/1899) ---------- */
const FORMAS = { pix: 'Pix', deb: 'Cartão de débito', conta: 'Débito em conta', din: 'Dinheiro', cc: 'Cartão de crédito' };
const TIPO_CAT = { ess: 'Essencial', qv: 'Qualidade de vida' };
const TIPO_DIV = { emprestimo: 'Empréstimo pessoal', consignado: 'Consignado', financiamento: 'Financiamento', cartao: 'Rotativo do cartão', cheque: 'Cheque especial', outro: 'Outra dívida' };
const MODO_ANO = { mes: 'Inteira no mês', 12: 'Dividida por 12' };
const TIPO_LANC = { d: 'Gasto', c: 'Contracheque', r: 'Renda extra', g: 'Guardado', u: 'Tirado do guardado' };
const TIPO_PAT = { bem: 'Bem', inv: 'Investimento ou conta', div: 'Dívida' };
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const MOT_CC = { parc: 'Parcelar compra planejada', emerg: 'Emergência', saldo: 'Faltou saldo na conta', comod: 'Comodidade ou impulso', benef: 'Pontos ou benefício', nd: 'Não informado (importado)' };
const MOT_EST = { emerg: 'Emergência (saúde, família)', imprev: 'Imprevisto (casa, carro, conserto)', plan: 'Compra planejada', evento: 'Evento ou presente', impulso: 'Compra por impulso', preco: 'Preços subiram', outro: 'Outro motivo' };
const DECISAO = { ok: 'Meta cumprida', compensar: 'Compensar no mês seguinte', reserva: 'Sem compensação' };
const DECISAO_ANTIGA = { 'Compensar nos próximos meses': 'compensar', 'Coberto pela reserva': 'reserva' };
const CFG = { nome: 'Nome', renda: 'Renda mensal líquida', poupPct: 'Meta de poupança (%)', reserva: 'Reserva inicial', teto: 'Teto mensal do cartão', criado: 'Criado em',
  tema: 'Tema do app', layout: 'Layout do app', resMeses: 'Reserva: meta em meses', pausa: 'Espera de 24 h a partir de (R$)', poupDesde: 'Meta de poupança desde',
  separados: 'Poupança separada nos meses', movObj: 'Guardado em objetivos (sai da reserva)', desistiu: 'Economizado com a espera de 24 h', semAnuais: 'Sem despesas do ano', passosOk: 'Esconder primeiros passos', catsV: 'Versão das categorias', fixasV: 'Versão das contas fixas',
  guiaCc: 'Guia do cartão (dados do app)' };
const lerJson = s => { try { const o = JSON.parse(s); return o && typeof o === 'object' ? o : undefined; } catch (e) { return undefined; } };
const inv = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k]));
const serial = iso => Math.round(Date.parse(iso + 'T00:00:00Z') / 864e5) + 25569;
const serialHora = quando => { const d = new Date(quando); return (d - d.getTimezoneOffset() * 60000) / 864e5 + 25569; };
const horaDe = n => { const d = new Date(Math.round((n - 25569) * 864e5)); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()).toISOString(); };
const iso = v => {
  if (typeof v === 'number') return new Date(Math.floor(v - 25569) * 864e5).toISOString().slice(0, 10);
  const s = String(v || '').trim(), m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : s.slice(0, 10);
};
const mesDe = v => { const m = String(v).trim().match(/^(\d{1,2})\/(\d{4})$/); return m ? m[2] + '-' + m[1].padStart(2, '0') : iso(v).slice(0, 7); };
const sim = v => v === true || /^(s|sim|x|true|1)$/i.test(String(v).trim());
const numero = v => typeof v === 'number' ? v : (Number(String(v).replace(/[R$\s.]/g, '').replace(',', '.')) || 0);
const mesNum = v => { const n = Number(v); if (n >= 1 && n <= 12) return n; const i = MESES.findIndex(m => m.toLowerCase() === String(v).trim().toLowerCase()); return i >= 0 ? i + 1 : 1; };
const hojeIso = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

async function carregar() {
  const D = await ler(CHAVES), cfg = {};
  D.config.forEach(([k, v]) => { cfg[String(k).trim()] = v; });
  const val = (k, padrao) => cfg[CFG[k]] === undefined || cfg[CFG[k]] === '' ? padrao : numero(cfg[CFG[k]]);
  const com = (k, col, f) => D[k].filter(r => String(r[col]).trim()).map(f);
  const TC = inv(TIPO_CAT), TD = inv(TIPO_DIV), TP = inv(TIPO_PAT), FI = inv(FORMAS), MI = inv(MOT_CC), DI = inv(DECISAO);
  const fech = {};
  D.fech.forEach(r => {
    const m = mesDe(r[0]); if (!/^\d{4}-\d{2}$/.test(m)) return;
    let extra = {}; try { extra = JSON.parse(r[8] || '{}'); } catch (e) {}
    fech[m] = { meta: numero(r[1]), poupado: numero(r[2]), deficit: numero(r[3]), decisao: DI[r[4]] || DECISAO_ANTIGA[r[4]] || extra.decisao || 'ok', meses: numero(r[5]), motivos: extra.motivos || {}, em: iso(r[7]), comp: extra.comp, est: extra.est, leg: extra.leg };
  });
  const meses = {};
  D.meses.forEach(r => { const m = mesDe(r[0]), o = lerJson(r[2]); if (/^\d{4}-\d{2}$/.test(m) && o) meses[m] = o; });
  const itens = [], semId = [];
  D.lanc.forEach((r, k) => {
    if (!r[1] || r[4] === '') return;
    if (!r[0]) { // lançamento digitado direto na planilha ganha um ID
      r[0] = crypto.randomUUID().slice(0, 12);
      semId.push({ updateCells: { start: { sheetId: meta.lanc.id, rowIndex: k + 1, columnIndex: 0 }, fields: 'userEnteredValue', rows: linhasDe([[r[0]]]) } });
    }
    const parc = String(r[7] || '').match(/^(\d+)\s*\/\s*(\d+)$/), tl = String(r[2]).trim(), entra = /^(r|contra)/i.test(tl), guarda = /^guard/i.test(tl) ? 'g' : /^tir/i.test(tl) ? 'u' : '', pg = String(r[16]).trim();
    itens.push({
      id: String(r[0]), data: iso(r[1]), tipo: guarda || (/^contra/i.test(tl) ? 'c' : entra ? 'r' : 'd'), desc: String(r[3]), valor: Math.abs(numero(r[4])),
      catNome: String(r[5]), forma: FI[r[6]] || 'pix', motcc: MI[r[9]] || undefined, emerg: sim(r[10]),
      split: entra && (r[11] !== '' || r[12] !== '' || r[13] !== '') ? { res: numero(r[11]), saz: numero(r[12]), liv: numero(r[13]) } : undefined,
      parc: parc && r[8] ? { g: String(r[8]), i: +parc[1], n: +parc[2] } : undefined,
      conf: sim(r[14]) || undefined, ref: String(r[15]) || undefined,
      // de qual previsão é o pagamento; no dinheiro guardado, em qual objetivo ele está (obj:ID)
      fixa: !guarda && pg || undefined, total: numero(r[17]) || undefined, dest: guarda && /^obj:/.test(pg) ? pg.slice(4) : undefined
    });
  });
  if (semId.length) await lote(semId);
  return {
    perfil: {
      id: 'eu', nome: String(cfg[CFG.nome] ?? ''), renda: val('renda', 0), poupPct: val('poupPct', 10), reserva: val('reserva', 0), teto: val('teto', 0), criado: iso(cfg[CFG.criado]),
      cats: com('cats', 1, (r, i) => ({ id: String(r[0] || 'c' + i), nome: String(r[1]).trim(), pct: numero(r[2]), tipo: TC[String(r[3]).trim()] || undefined })),
      fixos: com('fixos', 1, (r, i) => ({ id: String(r[0] || 'f' + i), nome: String(r[1]).trim(), valor: numero(r[2]), cartao: sim(r[3]), alias: String(r[4]).split(';').map(s => s.trim()).filter(Boolean) })),
      fech, meses,
      baseLog: com('log', 0, r => ({ em: typeof r[0] === 'number' ? horaDe(r[0]) : String(r[0]), antes: r[1] === '' ? null : numero(r[1]), depois: r[2] === '' ? null : numero(r[2]), desde: mesDe(r[3]), motivo: String(r[4]) })),
      tema: String(cfg[CFG.tema] || 'A'), layout: String(cfg[CFG.layout] || 'P'), resMeses: val('resMeses', 0), pausa: val('pausa', 300), poupDesde: iso(cfg[CFG.poupDesde]),
      separados: String(cfg[CFG.separados] ?? '').split(/[,;\s]+/).filter(m => /^\d{4}-\d{2}$/.test(m)),
      movObj: val('movObj', 0), desistiu: val('desistiu', 0), semAnuais: sim(cfg[CFG.semAnuais]), passosOk: sim(cfg[CFG.passosOk]), catsV: val('catsV', 0), fixasV: val('fixasV', 0), guiaCc: lerJson(cfg[CFG.guiaCc]),
      objetivos: com('obj', 1, (r, i) => ({ id: String(r[0] || 'o' + i), nome: String(r[1]).trim(), valor: numero(r[2]), prazo: mesDe(r[3]), guardado: numero(r[4]), parte: r[5] === '' ? undefined : numero(r[5]) })),
      anuais: com('anuais', 1, (r, i) => ({ id: String(r[0] || 'a' + i), nome: String(r[1]).trim(), valor: numero(r[2]), mes: mesNum(r[3]), modo: inv(MODO_ANO)[String(r[4]).trim()] })),
      dividas: com('div', 1, (r, i) => ({ id: String(r[0] || 'd' + i), nome: String(r[1]).trim(), tipo: TD[r[2]] || 'outro', saldo: numero(r[3]), parcela: numero(r[4]), cet: numero(r[5]) })),
      patrim: D.pat.filter(r => r[0] !== '' && String(r[2]).trim()).reduce((o, r, i) => { const a = String(r[0]).trim(); (o[a] = o[a] || []).push({ id: 'p' + i, tipo: TP[r[1]] || 'bem', nome: String(r[2]).trim(), valor: numero(r[3]) }); return o; }, {}),
      espera: com('esp', 2, (r, i) => ({ id: String(r[0] || 'e' + i), em: typeof r[1] === 'number' ? horaDe(r[1]) : new Date().toISOString(), desc: String(r[2]).trim(), valor: numero(r[3]), cat: String(r[4]) })),
      rendas: D.renda.filter(r => r[0] !== '' && r[1] !== '').map(r => ({ desde: /^in/i.test(String(r[0])) ? '0000-00' : mesDe(r[0]), valor: numero(r[1]) })).filter(r => /^\d{4}-\d{2}$/.test(r.desde))
    },
    itens: itens.filter(i => /^\d{4}-\d{2}-\d{2}$/.test(i.data)),
    url: 'https://docs.google.com/spreadsheets/d/' + plan + '/edit'
  };
}

/* ---------- gravação: cada função pode rodar de novo sem duplicar nada ---------- */
// Troca todo o conteúdo da aba (menos o cabeçalho). O que sobra embaixo é limpo pelo próprio updateCells.
function reescrever(k, rows) {
  const m = meta[k], falta = rows.length + 1 - m.linhas, reqs = [];
  if (falta > 0) { reqs.push({ appendDimension: { sheetId: m.id, dimension: 'ROWS', length: falta } }); m.linhas += falta; }
  reqs.push({ updateCells: { range: { sheetId: m.id, startRowIndex: 1, startColumnIndex: 0, endColumnIndex: ABAS[k][1].length }, fields: 'userEnteredValue', rows: linhasDe(rows) } });
  return reqs;
}
function linhaLanc(i) {
  const d = !'rcgu'.includes(i.tipo || 'd');
  return [i.id, serial(i.data), TIPO_LANC[i.tipo] || TIPO_LANC.d, i.desc, i.valor, i.catNome || '',
    d ? FORMAS[i.forma] || '' : '', i.parc ? i.parc.i + '/' + i.parc.n : '', i.parc ? i.parc.g : '', d && i.forma === 'cc' ? MOT_CC[i.motcc] || '' : '', i.emerg ? 'Sim' : '',
    i.split ? i.split.res : '', i.split ? i.split.saz : '', i.split ? i.split.liv : '', i.conf ? 'Sim' : '', i.ref || '', i.fixa || (i.dest ? 'obj:' + i.dest : ''), ''];
}
const linhaEm = (r, itens) => ({ updateCells: { start: { sheetId: meta.lanc.id, rowIndex: r, columnIndex: 0 }, fields: 'userEnteredValue', rows: linhasDe(itens.map(linhaLanc)) } });
async function porId(itens, reescreve) {
  if (!itens?.length) return;
  const [{ lanc }] = await Promise.all([ler(['lanc']), lerMeta()]);
  const onde = new Map(lanc.map((r, k) => [String(r[0]), k + 1])), reqs = [];
  const novos = itens.filter(i => { const r = onde.get(String(i.id)); if (r && reescreve) reqs.push(linhaEm(r, [i])); return !r; });
  if (novos.length) {
    const ini = lanc.length + 1, falta = ini + novos.length - meta.lanc.linhas;
    if (falta > 0) reqs.push({ appendDimension: { sheetId: meta.lanc.id, dimension: 'ROWS', length: falta + 200 } });
    reqs.push(linhaEm(ini, novos));
  }
  if (reqs.length) await lote(reqs);
}
const OPS = {
  adicionar: itens => porId(itens, false),
  atualizar: itens => porId(itens, true),
  async excluir(ids) {
    const alvo = new Set(ids.map(String)), { lanc } = await ler(['lanc']), reqs = [];
    for (let i = lanc.length - 1; i >= 0; i--) {
      if (!alvo.has(String(lanc[i][0]))) continue;
      const fim = i + 2; while (i > 0 && alvo.has(String(lanc[i - 1][0]))) i--;
      reqs.push({ deleteDimension: { range: { sheetId: meta.lanc.id, dimension: 'ROWS', startIndex: i + 1, endIndex: fim } } });
    }
    if (reqs.length) await lote(reqs);
  },
  async salvarPerfil(p) {
    const antes = await ler(['cats', 'lanc']), reqs = [], troca = {}, nomes = Object.fromEntries(p.cats.map(c => [c.id, c.nome]));
    // categoria renomeada: atualiza os lançamentos antigos
    antes.cats.forEach(r => { const n = nomes[r[0]], v = String(r[1]).trim(); if (r[0] && n && v && n !== v) troca[v] = n; });
    if (Object.keys(troca).length && antes.lanc.length) reqs.push({ updateCells: { start: { sheetId: meta.lanc.id, rowIndex: 1, columnIndex: 5 }, fields: 'userEnteredValue', rows: linhasDe(antes.lanc.map(r => [troca[r[5]] || r[5]])) } });
    const pat = []; Object.keys(p.patrim || {}).sort().forEach(a => (p.patrim[a] || []).forEach(x => pat.push([Number(a), TIPO_PAT[x.tipo] || TIPO_PAT.bem, x.nome, x.valor])));
    const T = {
      config: [[CFG.nome, p.nome], [CFG.renda, p.renda], [CFG.poupPct, p.poupPct], [CFG.reserva, p.reserva], [CFG.teto, p.teto], [CFG.criado, p.criado || hojeIso()],
        [CFG.tema, p.tema || 'A'], [CFG.layout, p.layout || 'P'], [CFG.resMeses, p.resMeses || ''], [CFG.pausa, p.pausa == null ? 300 : p.pausa], [CFG.poupDesde, p.poupDesde || ''],
        [CFG.separados, (p.separados || []).join(', ')], [CFG.movObj, p.movObj || 0], [CFG.desistiu, p.desistiu || 0], [CFG.semAnuais, p.semAnuais ? 'Sim' : ''], [CFG.passosOk, p.passosOk ? 'Sim' : ''], [CFG.catsV, p.catsV || ''], [CFG.fixasV, p.fixasV || ''],
        [CFG.guiaCc, p.guiaCc ? JSON.stringify(p.guiaCc) : '']],
      cats: p.cats.map(c => [c.id, c.nome, c.pct, TIPO_CAT[c.tipo] || '']),
      obj: (p.objetivos || []).map(o => [o.id, o.nome, o.valor, o.prazo, o.guardado || 0, o.parte ?? '']),
      anuais: (p.anuais || []).map(d => [d.id, d.nome, d.valor, MESES[(d.mes || 1) - 1], MODO_ANO[d.modo] || '']),
      div: (p.dividas || []).map(d => [d.id, d.nome, TIPO_DIV[d.tipo] || TIPO_DIV.outro, d.saldo || 0, d.parcela || 0, d.cet || 0]),
      pat,
      esp: (p.espera || []).map(e => [e.id, serialHora(e.em), e.desc, e.valor, e.cat || '']),
      log: (p.baseLog || []).map(x => [serialHora(x.em), x.antes ?? '', x.depois ?? '', x.desde, x.motivo || '']),
      renda: (p.rendas || []).map(r => [r.desde === '0000-00' ? 'Início' : r.desde, r.valor]),
      fixos: p.fixos.map(f => [f.id, f.nome, f.valor, f.cartao ? 'Sim' : 'Não', (f.alias || []).join('; ')]),
      fech: Object.keys(p.fech || {}).sort().map(m => {
        const f = p.fech[m], mot = Object.entries(f.motivos || {}).map(([cid, x]) => (nomes[cid] || cid) + ': ' + (MOT_EST[x.m] || x.m) + (x.nota ? ' (' + x.nota + ')' : '')).join('; ');
        return [m, f.meta, f.poupado, f.deficit, DECISAO[f.decisao] || f.decisao, f.meses || 0, mot, serial(f.em || hojeIso()), JSON.stringify({ decisao: f.decisao, motivos: f.motivos || {}, comp: f.comp, est: f.est, leg: f.leg })];
      }),
      meses: Object.keys(p.meses || {}).sort().map(m => [m, (p.meses[m].prev || []).map(f => f.k + ': ' + f.valor.toFixed(2).replace('.', ',')).join('; '), JSON.stringify(p.meses[m])])
    };
    Object.keys(T).forEach(k => reqs.push(...reescrever(k, T[k])));
    await lote(reqs);
  }
};

/* ---------- fila: cada alteração fica guardada no aparelho até o Google confirmar ---------- */
let fila = guarda.ler('fila') || [], rodando = null, semDisco = false, volta = null;
const gravaFila = () => { semDisco = !guarda.por('fila', fila.length ? fila : null) && fila.length > 0; };
function gravar(fn, a) {
  const u = fila[fila.length - 1];
  // vários ajustes seguidos do perfil: basta enviar o último
  if (fn === 'salvarPerfil' && u && u.fn === fn && !(rodando && fila.length === 1)) u.a = a; else fila.push({ fn, a });
  gravaFila();
  app.marca('Salvando…');
  escoar();
}
function escoar() { return rodando = rodando || (async () => {
  clearTimeout(volta);
  try {
    while (fila.length) {
      try { await OPS[fila[0].fn](...fila[0].a); }
      catch (e) {
        if (e.status !== 400) throw e;
        app.toast('Uma alteração não foi salva. ' + e.message, null, null, 'ruim'); // repetir não resolveria e travaria as seguintes
      }
      fila.shift(); gravaFila();
    }
    app.marca('Salvo na planilha');
  } catch (e) {
    app.marca('Guardado no aparelho');
    if (e instanceof SemAcesso) { rodando = null; if (app.S.mode === 'planilha') { renovarQuandoDer(); return; } throw e; }
    if (app.S.mode !== 'planilha') throw e;
    app.toast(e.message + ' A alteração ficou guardada neste aparelho e será enviada sozinha.', null, null, 'info');
    volta = setTimeout(escoar, 30000);
  } finally { rodando = null; }
})(); }
addEventListener('online', () => { if (app?.S.mode === 'planilha' && fila.length) escoar(); });
addEventListener('beforeunload', e => { if (semDisco) { e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || app?.S.mode !== 'planilha') return;
  if (minutos() < 5 && navigator.onLine && !ocupado()) renovar(); else if (fila.length) escoar();
});

/* ---------- abertura ---------- */
let querLancar = new URLSearchParams(location.search).get('v') === 'lancar', dados = null;
async function abrir() {
  try {
    if (!guarda.ler('conta')) guarda.por('conta', (await http('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)')).user.emailAddress);
    const demora = setTimeout(() => { const k = $('#root .skel'); if (k) k.insertAdjacentHTML('beforebegin', '<p class="muted" style="text-align:center;margin:18px 16px 0">Preparando sua planilha no seu Google Drive. No primeiro acesso isso leva alguns segundos.</p>'); }, 3000);
    try {
      await abrirPlanilha();
      if (fila.length) await escoar();
      dados = await carregar();
    } finally { clearTimeout(demora); }
  } catch (e) { return e instanceof SemAcesso ? renovar() : telaErro(e.message); }
  const t = guarda.ler('tela');
  guarda.por('tela', null);
  if (t && Date.now() - t.quando < 300000) { // volta para onde a pessoa estava antes de renovar
    Object.assign(app.S, { view: t.view, sub: t.sub, ym: t.ym || app.S.ym });
    querLancar = querLancar || t.lancar;
  }
  await app.boot();
}
// Cópia da planilha inteira no Drive da pessoa, antes de converter os dados. Sem a cópia, nada é convertido.
async function copiar() {
  await http(DRIVE + '/' + plan + '/copy?fields=id', { name: 'Controle financeiro (cópia de ' + hojeIso().split('-').reverse().join('-') + ')', appProperties: { app: MARCA_ARQ + '-copia' } });
  await lote([cabecalho('lanc', meta.lanc.id)]);
}
window.CF = {
  gravar,
  copiar,
  carregar: async () => dados,
  querLancar: () => { const q = querLancar; querLancar = false; return q; },
  sair() {
    if (fila.length) { app.toast('Ainda há alterações indo para a planilha. Espere aparecer “Salvo na planilha” e tente de novo.', null, null, 'info'); return; }
    esquecer(); app.S.mode = 'saiu'; telaEntrar();
  },
  iniciar(a) {
    app = a;
    const v = lerVolta();
    // Recusa da tentativa silenciosa é esperada: só mostra o botão, sem mensagem de erro.
    if (v?.erro) return telaEntrar(v.silencioso ? '' : textoErro(v.erro));
    if (token()) return abrir();
    const ida = guarda.ler('ida'); // foi ao Google agora há pouco e voltou sem resposta: não insiste
    if (window.CLIENTE_GOOGLE && guarda.ler('conta') && !(ida?.silencioso && Date.now() - ida.quando < 30000)) return renovar();
    telaEntrar();
  }
};
// Ao voltar pelo botão "voltar" o navegador pode reexibir a página congelada.
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
document.addEventListener('click', e => { if (e.target.closest?.('[data-sair]')) CF.sair(); });
})();
