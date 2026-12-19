/**
 * Meu controle financeiro — Google Sheets + Apps Script
 * Cole este arquivo como "Code.gs" no editor de Apps Script da planilha
 * (Extensões > Apps Script) e o arquivo "Index.html" como um arquivo HTML chamado Index.
 */

const ABAS = {
  config: 'Config',
  cats: 'Categorias',
  fixos: 'Contas fixas',
  lanc: 'Lançamentos',
  fech: 'Fechamentos',
  renda: 'Renda',
  log: 'Alterações do salário'
};
const CAB = {
  config: ['Campo', 'Valor'],
  cats: ['ID', 'Categoria', '% da margem livre'],
  fixos: ['ID', 'Conta', 'Valor', 'No cartão'],
  lanc: ['ID', 'Data', 'Tipo', 'Descrição', 'Valor', 'Categoria', 'Pagamento', 'Parcela', 'Grupo', 'Motivo do cartão', 'Emergência', 'Para reserva', 'Para sazonais', 'Livre para gastar'],
  renda: ['A partir de (mês)', 'Salário base líquido'],
  log: ['Data da alteração', 'Antes', 'Depois', 'A partir de (mês)', 'Motivo'],
  fech: ['Mês', 'Meta', 'Poupado', 'Faltou', 'Decisão', 'Meses de compensação', 'Motivos', 'Fechado em', 'Dados do app']
};
const FORMAS = { pix: 'Pix ou débito', din: 'Dinheiro', cc: 'Cartão de crédito' };
const MOT_CC = { parc: 'Parcelar compra planejada', emerg: 'Emergência', saldo: 'Faltou saldo na conta', comod: 'Comodidade ou impulso', benef: 'Pontos ou benefício' };
const MOT_EST = { emerg: 'Emergência (saúde, família)', imprev: 'Imprevisto (casa, carro, conserto)', plan: 'Compra planejada', evento: 'Evento ou presente', impulso: 'Compra por impulso', preco: 'Preços subiram', outro: 'Outro motivo' };
const DECISAO = { ok: 'Meta cumprida', compensar: 'Compensar nos próximos meses', reserva: 'Coberto pela reserva' };
const CFG = { nome: 'Nome', renda: 'Renda mensal líquida', poupPct: 'Meta de poupança (%)', reserva: 'Reserva inicial', teto: 'Teto mensal do cartão', criado: 'Criado em' };

const inv = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k]));
const ss = () => SpreadsheetApp.getActiveSpreadsheet();
const tz = () => ss().getSpreadsheetTimeZone();
const iso = v => v instanceof Date ? Utilities.formatDate(v, tz(), 'yyyy-MM-dd') : String(v || '').trim().slice(0, 10);
const mesDe = v => v instanceof Date ? Utilities.formatDate(v, tz(), 'yyyy-MM') : String(v || '').trim().slice(0, 7);
const sim = v => v === true || /^(s|sim|x|true|1)$/i.test(String(v).trim());
const numero = v => typeof v === 'number' ? v : (Number(String(v).replace(/[R$\s.]/g, '').replace(',', '.')) || 0);
const dataDe = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

/* ---------- web app e menu ---------- */
// Ícone da guia do navegador (link "raw" do GitHub, não o link /blob/)
const ICONE = 'https://raw.githubusercontent.com/juaanfsm/Controle-Financeiro/main/carteira-completa-512.png';

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Meu controle financeiro')
    .setFaviconUrl(ICONE)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Controle financeiro')
    .addItem('Abrir o app aqui', 'abrirNaPlanilha')
    .addItem('Preparar as abas', 'preparar')
    .addToUi();
}
function abrirNaPlanilha() {
  const html = HtmlService.createHtmlOutputFromFile('Index').setWidth(1200).setHeight(800);
  SpreadsheetApp.getUi().showModalDialog(html, 'Meu controle financeiro');
}
function preparar() {
  Object.keys(ABAS).forEach(aba);
  const s = ss().getSheetByName('Página1') || ss().getSheetByName('Sheet1');
  if (s && ss().getSheets().length > 1 && s.getLastRow() === 0) ss().deleteSheet(s);
}

/* ---------- abas ---------- */
function aba(k) {
  let sh = ss().getSheetByName(ABAS[k]);
  if (!sh) {
    sh = ss().insertSheet(ABAS[k]);
    sh.getRange(1, 1, 1, CAB[k].length).setValues([CAB[k]]).setFontWeight('bold').setBackground('#0d0f11').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    if (k === 'lanc') {
      sh.getRange('L:N').setNumberFormat('R$ #,##0.00');
      sh.getRange('B:B').setNumberFormat('dd/MM/yyyy');
      sh.getRange('E:E').setNumberFormat('R$ #,##0.00');
      sh.getRange('H:H').setNumberFormat('@');
      sh.hideColumns(1); sh.hideColumns(9);
    }
    if (k === 'fixos') sh.getRange('C:C').setNumberFormat('R$ #,##0.00');
    if (k === 'cats') sh.hideColumns(1);
    if (k === 'fixos') sh.hideColumns(1);
    if (k === 'fech') { sh.getRange('A:A').setNumberFormat('@'); sh.getRange('B:D').setNumberFormat('R$ #,##0.00'); sh.hideColumns(9); }
    if (k === 'log') { sh.getRange('A:A').setNumberFormat('dd/MM/yyyy HH:mm'); sh.getRange('B:C').setNumberFormat('R$ #,##0.00'); sh.getRange('D:D').setNumberFormat('@'); }
    if (k === 'renda') { sh.getRange('A:A').setNumberFormat('@'); sh.getRange('B:B').setNumberFormat('R$ #,##0.00'); }
  } else if (sh.getLastColumn() < CAB[k].length) {
    // planilha criada por uma versão anterior: acrescenta as colunas novas
    sh.getRange(1, 1, 1, CAB[k].length).setValues([CAB[k]]).setFontWeight('bold').setBackground('#0d0f11').setFontColor('#ffffff');
    if (k === 'lanc') sh.getRange('L:N').setNumberFormat('R$ #,##0.00');
  }
  return sh;
}
function linhas(k) {
  const sh = aba(k), n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, CAB[k].length).getValues() : [];
}
function reescrever(k, rows) {
  const sh = aba(k), n = sh.getLastRow() - 1;
  if (n > 0) sh.getRange(2, 1, n, CAB[k].length).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, CAB[k].length).setValues(rows);
}

/* ---------- leitura ---------- */
function carregar() {
  const cfg = {};
  linhas('config').forEach(([k, v]) => { cfg[String(k).trim()] = v; });
  const cats = linhas('cats').filter(r => String(r[1]).trim()).map((r, i) => ({ id: String(r[0] || 'c' + i), nome: String(r[1]).trim(), pct: numero(r[2]) }));
  const fixos = linhas('fixos').filter(r => String(r[1]).trim()).map((r, i) => ({ id: String(r[0] || 'f' + i), nome: String(r[1]).trim(), valor: numero(r[2]), cartao: sim(r[3]) }));
  const fech = {};
  linhas('fech').forEach(r => {
    const m = mesDe(r[0]); if (!/^\d{4}-\d{2}$/.test(m)) return;
    let extra = {}; try { extra = JSON.parse(r[8] || '{}'); } catch (e) {}
    fech[m] = { meta: numero(r[1]), poupado: numero(r[2]), deficit: numero(r[3]), decisao: inv(DECISAO)[r[4]] || extra.decisao || 'ok', meses: numero(r[5]), motivos: extra.motivos || {}, em: iso(r[7]) };
  });
  // lançamentos digitados direto na planilha ganham um ID
  const sh = aba('lanc'), L = linhas('lanc'), FI = inv(FORMAS), MI = inv(MOT_CC);
  let mudouId = false;
  const itens = [];
  L.forEach(r => {
    if (!r[1] || r[4] === '') return;
    if (!r[0]) { r[0] = Utilities.getUuid().slice(0, 12); mudouId = true; }
    const parc = String(r[7] || '').match(/^(\d+)\s*\/\s*(\d+)$/);
    itens.push({
      id: String(r[0]), data: iso(r[1]), tipo: /^contra/i.test(String(r[2])) ? 'c' : /^r/i.test(String(r[2])) ? 'r' : 'd', desc: String(r[3] || ''), valor: Math.abs(numero(r[4])),
      catNome: String(r[5] || ''), forma: FI[r[6]] || 'pix', motcc: MI[r[9]] || undefined, emerg: sim(r[10]),
      split: /^(r|contra)/i.test(String(r[2])) && (r[11] !== '' || r[12] !== '' || r[13] !== '') ? { res: numero(r[11]), saz: numero(r[12]), liv: numero(r[13]) } : undefined,
      parc: parc && r[8] ? { g: String(r[8]), i: +parc[1], n: +parc[2] } : undefined
    });
  });
  if (mudouId) sh.getRange(2, 1, L.length, 1).setValues(L.map(r => [r[0]]));
  return {
    perfil: {
      id: 'eu', nome: String(cfg[CFG.nome] || ''), renda: numero(cfg[CFG.renda]), poupPct: cfg[CFG.poupPct] === undefined || cfg[CFG.poupPct] === '' ? 10 : numero(cfg[CFG.poupPct]),
      reserva: numero(cfg[CFG.reserva]), teto: numero(cfg[CFG.teto]), criado: iso(cfg[CFG.criado]), cats, fixos, fech,
      baseLog: linhas('log').filter(r => r[0] !== '').map(r => ({ em: r[0] instanceof Date ? r[0].toISOString() : String(r[0]), antes: r[1] === '' ? null : numero(r[1]), depois: r[2] === '' ? null : numero(r[2]), desde: mesDe(r[3]), motivo: String(r[4] || '') })),
      rendas: linhas('renda').filter(r => r[0] !== '' && r[1] !== '').map(r => ({ desde: /^in/i.test(String(r[0])) ? '0000-00' : mesDe(r[0]), valor: numero(r[1]) })).filter(r => /^\d{4}-\d{2}$/.test(r.desde))
    },
    itens: itens.filter(i => /^\d{4}-\d{2}-\d{2}$/.test(i.data)),
    url: ss().getUrl()
  };
}

/* ---------- gravação ---------- */
function comTrava(fn) {
  const l = LockService.getDocumentLock(); l.waitLock(20000);
  try { return fn(); } finally { l.releaseLock(); }
}
function salvarPerfil(p) {
  return comTrava(() => {
    reescrever('config', [[CFG.nome, p.nome], [CFG.renda, p.renda], [CFG.poupPct, p.poupPct], [CFG.reserva, p.reserva], [CFG.teto, p.teto], [CFG.criado, p.criado ? dataDe(p.criado) : new Date()]]);
    // categoria renomeada: atualiza os lançamentos antigos
    const antes = {}; linhas('cats').forEach(r => { if (r[0]) antes[String(r[0])] = String(r[1]).trim(); });
    const troca = {}; p.cats.forEach(c => { if (antes[c.id] && antes[c.id] !== c.nome) troca[antes[c.id]] = c.nome; });
    if (Object.keys(troca).length) {
      const sh = aba('lanc'), n = sh.getLastRow() - 1;
      if (n > 0) { const col = sh.getRange(2, 6, n, 1); col.setValues(col.getValues().map(([v]) => [troca[v] || v])); }
    }
    reescrever('cats', p.cats.map(c => [c.id, c.nome, c.pct]));
    reescrever('log', (p.baseLog || []).map(x => [new Date(x.em), x.antes == null ? '' : x.antes, x.depois == null ? '' : x.depois, x.desde, x.motivo || '']));
    reescrever('renda', (p.rendas || []).map(r => [r.desde === '0000-00' ? 'Início' : r.desde, r.valor]));
    reescrever('fixos', p.fixos.map(f => [f.id, f.nome, f.valor, f.cartao ? 'Sim' : 'Não']));
    const cats = Object.fromEntries(p.cats.map(c => [c.id, c.nome]));
    reescrever('fech', Object.keys(p.fech || {}).sort().map(m => {
      const f = p.fech[m];
      const mot = Object.entries(f.motivos || {}).map(([cid, x]) => (cats[cid] || cid) + ': ' + (MOT_EST[x.m] || x.m) + (x.nota ? ' (' + x.nota + ')' : '')).join('; ');
      return [m, f.meta, f.poupado, f.deficit, DECISAO[f.decisao] || f.decisao, f.meses || 0, mot, f.em ? dataDe(f.em) : new Date(), JSON.stringify({ decisao: f.decisao, motivos: f.motivos || {} })];
    }));
    return true;
  });
}
function adicionar(itens) {
  return comTrava(() => {
    if (!itens || !itens.length) return true;
    const sh = aba('lanc'), ini = sh.getLastRow() + 1;
    sh.getRange(ini, 8, itens.length, 1).setNumberFormat('@');
    sh.getRange(ini, 1, itens.length, CAB.lanc.length).setValues(itens.map(i => [
      i.id, dataDe(i.data), i.tipo === 'c' ? 'Contracheque' : i.tipo === 'r' ? 'Renda extra' : 'Gasto', i.desc, i.valor, i.tipo !== 'd' ? '' : (i.catNome || ''),
      i.tipo !== 'd' ? '' : (FORMAS[i.forma] || ''), i.parc ? i.parc.i + '/' + i.parc.n : '', i.parc ? i.parc.g : '',
      i.forma === 'cc' ? (MOT_CC[i.motcc] || '') : '', i.emerg ? 'Sim' : '',
      i.split ? i.split.res : '', i.split ? i.split.saz : '', i.split ? i.split.liv : ''
    ]));
    return true;
  });
}
function excluir(ids) {
  return comTrava(() => {
    const alvo = new Set(ids), sh = aba('lanc'), n = sh.getLastRow() - 1;
    if (n < 1) return 0;
    const col = sh.getRange(2, 1, n, 1).getValues();
    let c = 0;
    for (let i = col.length - 1; i >= 0; i--) if (alvo.has(String(col[i][0]))) { sh.deleteRow(i + 2); c++; }
    return c;
  });
}
