/**
 * Controle financeiro — Google Sheets + Apps Script
 * O mesmo código funciona de dois jeitos:
 *  1) Dentro de uma planilha (Extensões > Apps Script): usa essa planilha. Veja COMO-INSTALAR.md.
 *  2) Num projeto separado (script.google.com > Novo projeto), publicado com "Executar como: usuário que acessa
 *     o app da Web" e "Quem pode acessar: qualquer pessoa com Conta do Google". Cada pessoa que abre o link
 *     ganha uma planilha nova no Google Drive DELA, e o dono do script não tem acesso a ela. Veja COMO-COMPARTILHAR.md.
 * Cole este arquivo como "Code.gs" e o arquivo "Index.html" como um arquivo HTML chamado Index.
 */

const ABAS = {
  config: 'Config',
  cats: 'Categorias',
  fixos: 'Contas fixas',
  lanc: 'Lançamentos',
  fech: 'Fechamentos',
  renda: 'Renda',
  log: 'Alterações do salário',
  obj: 'Objetivos',
  anuais: 'Despesas do ano',
  div: 'Dívidas',
  pat: 'Patrimônio',
  esp: 'Lista de espera'
};
const CAB = {
  config: ['Campo', 'Valor'],
  cats: ['ID', 'Categoria', '% da margem livre', 'Tipo'],
  fixos: ['ID', 'Conta', 'Valor', 'No cartão', 'Nome no banco'],
  lanc: ['ID', 'Data', 'Tipo', 'Descrição', 'Valor', 'Categoria', 'Pagamento', 'Parcela', 'Grupo', 'Motivo do cartão', 'Emergência', 'Para reserva', 'Para sazonais', 'Livre para gastar', 'A conferir', 'Código do banco', 'Diferença da conta fixa', 'Total da conta fixa', 'Mês da conta fixa'],
  renda: ['A partir de (mês)', 'Salário base líquido'],
  log: ['Data da alteração', 'Antes', 'Depois', 'A partir de (mês)', 'Motivo'],
  obj: ['ID', 'Objetivo', 'Valor', 'Prazo (mês)', 'Já guardado'],
  anuais: ['ID', 'Despesa', 'Valor', 'Mês em que vence'],
  div: ['ID', 'Dívida', 'Tipo', 'Saldo devedor', 'Parcela mensal', 'CET ao mês (%)'],
  pat: ['Ano', 'Tipo', 'Item', 'Valor'],
  esp: ['ID', 'Desde', 'Descrição', 'Valor', 'Categoria'],
  fech: ['Mês', 'Meta', 'Poupado', 'Faltou', 'Decisão', 'Meses de compensação', 'Motivos', 'Fechado em', 'Dados do app']
};
const FORMAS = { pix: 'Pix', deb: 'Cartão de débito', conta: 'Débito em conta', din: 'Dinheiro', cc: 'Cartão de crédito' };
const FORMAS_ANTIGAS = { 'Pix ou débito': 'pix', 'Débito': 'deb' };
const TIPO_CAT = { ess: 'Essencial', qv: 'Qualidade de vida' };
const TIPO_DIV = { emprestimo: 'Empréstimo pessoal', consignado: 'Consignado', financiamento: 'Financiamento', cartao: 'Rotativo do cartão', cheque: 'Cheque especial', outro: 'Outra dívida' };
const TIPO_PAT = { bem: 'Bem', inv: 'Investimento ou conta', div: 'Dívida' };
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const MOT_CC = { parc: 'Parcelar compra planejada', emerg: 'Emergência', saldo: 'Faltou saldo na conta', comod: 'Comodidade ou impulso', benef: 'Pontos ou benefício', nd: 'Não informado (importado)' };
const MOT_EST = { emerg: 'Emergência (saúde, família)', imprev: 'Imprevisto (casa, carro, conserto)', plan: 'Compra planejada', evento: 'Evento ou presente', impulso: 'Compra por impulso', preco: 'Preços subiram', outro: 'Outro motivo' };
const DECISAO = { ok: 'Meta cumprida', compensar: 'Compensar nos próximos meses', reserva: 'Coberto pela reserva' };
const CFG = { nome: 'Nome', renda: 'Renda mensal líquida', poupPct: 'Meta de poupança (%)', reserva: 'Reserva inicial', teto: 'Teto mensal do cartão', criado: 'Criado em',
  tema: 'Tema do app', resMeses: 'Reserva: meta em meses', pausa: 'Espera de 24 h a partir de (R$)', poupDesde: 'Meta de poupança desde',
  separados: 'Poupança separada nos meses', movObj: 'Guardado em objetivos (sai da reserva)', desistiu: 'Economizado com a espera de 24 h', semAnuais: 'Sem despesas do ano', passosOk: 'Esconder primeiros passos', catsV: 'Versão das categorias', fixasV: 'Versão das contas fixas',
  guiaCc: 'Guia do cartão (dados do app)' };
const lerJson = s => { try { const o = JSON.parse(s); return o && typeof o === 'object' ? o : undefined; } catch (e) { return undefined; } };

const inv = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k]));
// Qual planilha usar: a da própria planilha (jeito 1) ou a planilha pessoal de quem abriu o link (jeito 2).
let planilha_ = null;
const compartilhado_ = () => !SpreadsheetApp.getActiveSpreadsheet();
function ss() {
  if (planilha_) return planilha_;
  planilha_ = SpreadsheetApp.getActiveSpreadsheet();
  if (planilha_) return planilha_;
  // Jeito 2: o endereço da planilha de cada pessoa fica guardado só para ela (propriedades do usuário).
  const props = PropertiesService.getUserProperties();
  const id = props.getProperty('PLANILHA_ID');
  if (id) {
    try { return planilha_ = SpreadsheetApp.openById(id); } catch (e) { Logger.log('A planilha guardada não abriu (apagada?). Criando outra.'); }
  }
  const trava = LockService.getUserLock();
  trava.waitLock(30000);
  try {
    const outro = props.getProperty('PLANILHA_ID'); // outra aba pode ter criado enquanto esperava
    if (outro && outro !== id) { try { return planilha_ = SpreadsheetApp.openById(outro); } catch (e) {} }
    const nova = SpreadsheetApp.create('Controle financeiro');
    props.setProperty('PLANILHA_ID', nova.getId());
    try { nova.setSpreadsheetLocale('pt_BR'); nova.setSpreadsheetTimeZone(Session.getScriptTimeZone()); } catch (e) {}
    planilha_ = nova;
    const primeira = nova.getSheets()[0];
    Object.keys(ABAS).forEach(aba);
    nova.deleteSheet(primeira);
    return nova;
  } finally {
    trava.releaseLock();
  }
}
const tz = () => ss().getSpreadsheetTimeZone();
const iso = v => v instanceof Date ? Utilities.formatDate(v, tz(), 'yyyy-MM-dd') : String(v || '').trim().slice(0, 10);
const mesDe = v => v instanceof Date ? Utilities.formatDate(v, tz(), 'yyyy-MM') : String(v || '').trim().slice(0, 7);
const sim = v => v === true || /^(s|sim|x|true|1)$/i.test(String(v).trim());
const numero = v => typeof v === 'number' ? v : (Number(String(v).replace(/[R$\s.]/g, '').replace(',', '.')) || 0);
const mesNum = v => { const n = Number(v); if (n >= 1 && n <= 12) return n; const i = MESES.findIndex(m => m.toLowerCase() === String(v).trim().toLowerCase()); return i >= 0 ? i + 1 : 1; };
const dataDe = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

/* ---------- web app e menu ---------- */
// Ícone da aba (mesmo jeito do app de Ordens de Serviço): setFaviconUrl com o endereço PÚBLICO de um .png pequeno
// (128 x 128) no link "raw" do GitHub. O Google confere se o endereço termina em .png; não use ?v= nem links do Drive.
// Para trocar sem mexer no código: Configurações do projeto › Propriedades do script › ICONE_ABA_URL.
const ICONE = 'https://raw.githubusercontent.com/juaanfsm/Controle-Financeiro/main/favicon.png';
function comIconeDaAba_(saida) {
  try {
    const url = String(PropertiesService.getScriptProperties().getProperty('ICONE_ABA_URL') || ICONE).trim();
    if (/^https:\/\/[^\s"'<>]+$/i.test(url)) saida.setFaviconUrl(url);
  } catch (e) {
    Logger.log('Ícone da aba não aplicado: ' + e);
  }
  return saida;
}

// Atalho do iPhone (Tela de Início): o Apps Script não consegue mandar o ícone para o iPhone, então o atalho
// é criado a partir da página do GitHub Pages, que tem o ícone e abre o app. O botão "Atalho no iPhone"
// do menu lateral abre essa página. Quem usar uma cópia: troque pelo link da SUA página, ou deixe '' para esconder
// o botão. Também dá para trocar em Configurações do projeto › Propriedades do script › ATALHO_URL.
const ATALHO = 'https://juaanfsm.github.io/Controle-Financeiro/#instalar';
function atalho_() {
  try {
    // No link compartilhado (jeito 2) a página de atalho do Juan abriria o app pessoal dele: só usa a propriedade.
    const url = String(PropertiesService.getScriptProperties().getProperty('ATALHO_URL') || (compartilhado_() ? '' : ATALHO)).trim();
    return /^https:\/\/[^\s"'<>]+$/i.test(url) ? url : '';
  } catch (e) {
    return '';
  }
}

function doGet() {
  return comIconeDaAba_(HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Controle financeiro')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1'));
}
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Controle financeiro')
    .addItem('Abrir o app aqui', 'abrirNaPlanilha')
    .addItem('Preparar as abas', 'preparar')
    .addToUi();
}
function abrirNaPlanilha() {
  const html = HtmlService.createHtmlOutputFromFile('Index').setWidth(1200).setHeight(800);
  SpreadsheetApp.getUi().showModalDialog(html, 'Controle financeiro');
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
      sh.getRange('P:Q').setNumberFormat('@');
      sh.getRange('R:R').setNumberFormat('R$ #,##0.00'); sh.getRange('S:S').setNumberFormat('@');
      sh.hideColumns(1); sh.hideColumns(9); sh.hideColumns(16);
    }
    if (k === 'fixos') sh.getRange('C:C').setNumberFormat('R$ #,##0.00');
    if (k === 'cats') sh.hideColumns(1);
    if (k === 'fixos') sh.hideColumns(1);
    if (k === 'fech') { sh.getRange('A:A').setNumberFormat('@'); sh.getRange('B:D').setNumberFormat('R$ #,##0.00'); sh.hideColumns(9); }
    if (k === 'log') { sh.getRange('A:A').setNumberFormat('dd/MM/yyyy HH:mm'); sh.getRange('B:C').setNumberFormat('R$ #,##0.00'); sh.getRange('D:D').setNumberFormat('@'); }
    if (k === 'obj') { sh.getRange('C:C').setNumberFormat('R$ #,##0.00'); sh.getRange('E:E').setNumberFormat('R$ #,##0.00'); sh.getRange('D:D').setNumberFormat('@'); sh.hideColumns(1); }
    if (k === 'anuais') { sh.getRange('C:C').setNumberFormat('R$ #,##0.00'); sh.hideColumns(1); }
    if (k === 'div') { sh.getRange('D:E').setNumberFormat('R$ #,##0.00'); sh.hideColumns(1); }
    if (k === 'pat') { sh.getRange('D:D').setNumberFormat('R$ #,##0.00'); sh.getRange('A:A').setNumberFormat('0'); }
    if (k === 'esp') { sh.getRange('B:B').setNumberFormat('dd/MM/yyyy HH:mm'); sh.getRange('D:D').setNumberFormat('R$ #,##0.00'); sh.hideColumns(1); }
    if (k === 'renda') { sh.getRange('A:A').setNumberFormat('@'); sh.getRange('B:B').setNumberFormat('R$ #,##0.00'); }
  } else if (sh.getLastColumn() < CAB[k].length) {
    // planilha criada por uma versão anterior: acrescenta as colunas novas
    if (sh.getMaxColumns() < CAB[k].length) sh.insertColumnsAfter(sh.getMaxColumns(), CAB[k].length - sh.getMaxColumns());
    sh.getRange(1, 1, 1, CAB[k].length).setValues([CAB[k]]).setFontWeight('bold').setBackground('#0d0f11').setFontColor('#ffffff');
    if (k === 'lanc') {
      sh.getRange('L:N').setNumberFormat('R$ #,##0.00');
      // código único da transação no banco (OFX): texto, escondido
      sh.getRange('P:Q').setNumberFormat('@'); sh.hideColumns(16);
      sh.getRange('R:R').setNumberFormat('R$ #,##0.00'); sh.getRange('S:S').setNumberFormat('@');
    }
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
  const TC = inv(TIPO_CAT), cats = linhas('cats').filter(r => String(r[1]).trim()).map((r, i) => ({ id: String(r[0] || 'c' + i), nome: String(r[1]).trim(), pct: numero(r[2]), tipo: TC[String(r[3]).trim()] || undefined }));
  const fixos = linhas('fixos').filter(r => String(r[1]).trim()).map((r, i) => ({ id: String(r[0] || 'f' + i), nome: String(r[1]).trim(), valor: numero(r[2]), cartao: sim(r[3]), alias: String(r[4]).split(';').map(s => s.trim()).filter(Boolean) }));
  const fech = {};
  linhas('fech').forEach(r => {
    const m = mesDe(r[0]); if (!/^\d{4}-\d{2}$/.test(m)) return;
    let extra = {}; try { extra = JSON.parse(r[8] || '{}'); } catch (e) {}
    fech[m] = { meta: numero(r[1]), poupado: numero(r[2]), deficit: numero(r[3]), decisao: inv(DECISAO)[r[4]] || extra.decisao || 'ok', meses: numero(r[5]), motivos: extra.motivos || {}, em: iso(r[7]), base: extra.base };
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
      catNome: String(r[5] || ''), forma: FI[r[6]] || FORMAS_ANTIGAS[r[6]] || 'pix', motcc: MI[r[9]] || undefined, emerg: sim(r[10]),
      split: /^(r|contra)/i.test(String(r[2])) && (r[11] !== '' || r[12] !== '' || r[13] !== '') ? { res: numero(r[11]), saz: numero(r[12]), liv: numero(r[13]) } : undefined,
      parc: parc && r[8] ? { g: String(r[8]), i: +parc[1], n: +parc[2] } : undefined,
      conf: sim(r[14]) || undefined,
      ref: String(r[15] || '') || undefined,
      fixa: String(r[16]).trim() || undefined, total: numero(r[17]) || undefined, fixaMes: (mesDe(r[18]).match(/^\d{4}-\d{2}$/) || [])[0]
    });
  });
  if (mudouId) sh.getRange(2, 1, L.length, 1).setValues(L.map(r => [r[0]]));
  return {
    perfil: {
      id: 'eu', nome: String(cfg[CFG.nome] || ''), renda: numero(cfg[CFG.renda]), poupPct: cfg[CFG.poupPct] === undefined || cfg[CFG.poupPct] === '' ? 10 : numero(cfg[CFG.poupPct]),
      reserva: numero(cfg[CFG.reserva]), teto: numero(cfg[CFG.teto]), criado: iso(cfg[CFG.criado]), cats, fixos, fech,
      baseLog: linhas('log').filter(r => r[0] !== '').map(r => ({ em: r[0] instanceof Date ? r[0].toISOString() : String(r[0]), antes: r[1] === '' ? null : numero(r[1]), depois: r[2] === '' ? null : numero(r[2]), desde: mesDe(r[3]), motivo: String(r[4] || '') })),
      tema: String(cfg[CFG.tema] || 'A'), resMeses: numero(cfg[CFG.resMeses]) || 0, pausa: cfg[CFG.pausa] === undefined || cfg[CFG.pausa] === '' ? 300 : numero(cfg[CFG.pausa]),
      poupDesde: iso(cfg[CFG.poupDesde]), separados: String(cfg[CFG.separados] || '').split(/[,;\s]+/).filter(m => /^\d{4}-\d{2}$/.test(m)),
      movObj: numero(cfg[CFG.movObj]), desistiu: numero(cfg[CFG.desistiu]), semAnuais: sim(cfg[CFG.semAnuais]), passosOk: sim(cfg[CFG.passosOk]), catsV: numero(cfg[CFG.catsV]), fixasV: numero(cfg[CFG.fixasV]), guiaCc: lerJson(cfg[CFG.guiaCc]),
      objetivos: linhas('obj').filter(r => String(r[1]).trim()).map((r, i) => ({ id: String(r[0] || 'o' + i), nome: String(r[1]).trim(), valor: numero(r[2]), prazo: mesDe(r[3]), guardado: numero(r[4]) })),
      anuais: linhas('anuais').filter(r => String(r[1]).trim()).map((r, i) => ({ id: String(r[0] || 'a' + i), nome: String(r[1]).trim(), valor: numero(r[2]), mes: mesNum(r[3]) })),
      dividas: linhas('div').filter(r => String(r[1]).trim()).map((r, i) => ({ id: String(r[0] || 'd' + i), nome: String(r[1]).trim(), tipo: inv(TIPO_DIV)[r[2]] || 'outro', saldo: numero(r[3]), parcela: numero(r[4]), cet: numero(r[5]) })),
      patrim: linhas('pat').filter(r => r[0] !== '' && String(r[2]).trim()).reduce((o, r, i) => { const a = String(r[0]).trim(); (o[a] = o[a] || []).push({ id: 'p' + i, tipo: inv(TIPO_PAT)[r[1]] || 'bem', nome: String(r[2]).trim(), valor: numero(r[3]) }); return o; }, {}),
      espera: linhas('esp').filter(r => String(r[2]).trim()).map((r, i) => ({ id: String(r[0] || 'e' + i), em: r[1] instanceof Date ? r[1].toISOString() : new Date().toISOString(), desc: String(r[2]).trim(), valor: numero(r[3]), cat: String(r[4] || '') })),
      rendas: linhas('renda').filter(r => r[0] !== '' && r[1] !== '').map(r => ({ desde: /^in/i.test(String(r[0])) ? '0000-00' : mesDe(r[0]), valor: numero(r[1]) })).filter(r => /^\d{4}-\d{2}$/.test(r.desde))
    },
    itens: itens.filter(i => /^\d{4}-\d{2}-\d{2}$/.test(i.data)),
    url: ss().getUrl(),
    atalho: atalho_()
  };
}

/* ---------- gravação ---------- */
function comTrava(fn) {
  ss(); // abre (ou cria) a planilha antes de travar
  const l = compartilhado_() ? LockService.getUserLock() : LockService.getDocumentLock();
  l.waitLock(20000);
  try { return fn(); } finally { l.releaseLock(); }
}
function salvarPerfil(p) {
  return comTrava(() => {
    reescrever('config', [[CFG.nome, p.nome], [CFG.renda, p.renda], [CFG.poupPct, p.poupPct], [CFG.reserva, p.reserva], [CFG.teto, p.teto], [CFG.criado, p.criado ? dataDe(p.criado) : new Date()],
      [CFG.tema, p.tema || 'A'], [CFG.resMeses, p.resMeses || ''], [CFG.pausa, p.pausa == null ? 300 : p.pausa], [CFG.poupDesde, p.poupDesde ? dataDe(p.poupDesde) : ''],
      [CFG.separados, (p.separados || []).join(', ')], [CFG.movObj, p.movObj || 0], [CFG.desistiu, p.desistiu || 0], [CFG.semAnuais, p.semAnuais ? 'Sim' : ''], [CFG.passosOk, p.passosOk ? 'Sim' : ''], [CFG.catsV, p.catsV || ''], [CFG.fixasV, p.fixasV || ''],
      [CFG.guiaCc, p.guiaCc ? JSON.stringify(p.guiaCc) : '']]);
    // categoria renomeada: atualiza os lançamentos antigos
    const antes = {}; linhas('cats').forEach(r => { if (r[0]) antes[String(r[0])] = String(r[1]).trim(); });
    const troca = {}; p.cats.forEach(c => { if (antes[c.id] && antes[c.id] !== c.nome) troca[antes[c.id]] = c.nome; });
    if (Object.keys(troca).length) {
      const sh = aba('lanc'), n = sh.getLastRow() - 1;
      if (n > 0) { const col = sh.getRange(2, 6, n, 1); col.setValues(col.getValues().map(([v]) => [troca[v] || v])); }
    }
    reescrever('cats', p.cats.map(c => [c.id, c.nome, c.pct, TIPO_CAT[c.tipo] || '']));
    reescrever('obj', (p.objetivos || []).map(o => [o.id, o.nome, o.valor, o.prazo, o.guardado || 0]));
    reescrever('anuais', (p.anuais || []).map(d => [d.id, d.nome, d.valor, MESES[(d.mes || 1) - 1]]));
    reescrever('div', (p.dividas || []).map(d => [d.id, d.nome, TIPO_DIV[d.tipo] || TIPO_DIV.outro, d.saldo || 0, d.parcela || 0, d.cet || 0]));
    const pat = []; Object.keys(p.patrim || {}).sort().forEach(a => (p.patrim[a] || []).forEach(x => pat.push([Number(a), TIPO_PAT[x.tipo] || TIPO_PAT.bem, x.nome, x.valor])));
    reescrever('pat', pat);
    reescrever('esp', (p.espera || []).map(e => [e.id, new Date(e.em), e.desc, e.valor, e.cat || '']));
    reescrever('log', (p.baseLog || []).map(x => [new Date(x.em), x.antes == null ? '' : x.antes, x.depois == null ? '' : x.depois, x.desde, x.motivo || '']));
    reescrever('renda', (p.rendas || []).map(r => [r.desde === '0000-00' ? 'Início' : r.desde, r.valor]));
    reescrever('fixos', p.fixos.map(f => [f.id, f.nome, f.valor, f.cartao ? 'Sim' : 'Não', (f.alias || []).join('; ')]));
    const cats = Object.fromEntries(p.cats.map(c => [c.id, c.nome]));
    reescrever('fech', Object.keys(p.fech || {}).sort().map(m => {
      const f = p.fech[m];
      const mot = Object.entries(f.motivos || {}).map(([cid, x]) => (cats[cid] || cid) + ': ' + (MOT_EST[x.m] || x.m) + (x.nota ? ' (' + x.nota + ')' : '')).join('; ');
      return [m, f.meta, f.poupado, f.deficit, DECISAO[f.decisao] || f.decisao, f.meses || 0, mot, f.em ? dataDe(f.em) : new Date(), JSON.stringify({ decisao: f.decisao, motivos: f.motivos || {}, base: f.base })];
    }));
    return true;
  });
}
function adicionar(itens) {
  return comTrava(() => {
    if (!itens || !itens.length) return true;
    const sh = aba('lanc'), ini = sh.getLastRow() + 1;
    sh.getRange(ini, 8, itens.length, 1).setNumberFormat('@');
    sh.getRange(ini, 16, itens.length, 1).setNumberFormat('@');
    sh.getRange(ini, 1, itens.length, CAB.lanc.length).setValues(itens.map(linhaLanc_));
    return true;
  });
}
function linhaLanc_(i) {
  return [
    i.id, dataDe(i.data), i.tipo === 'c' ? 'Contracheque' : i.tipo === 'r' ? 'Renda extra' : 'Gasto', i.desc, i.valor, i.tipo !== 'd' ? '' : (i.catNome || ''),
    i.tipo !== 'd' ? '' : (FORMAS[i.forma] || ''), i.parc ? i.parc.i + '/' + i.parc.n : '', i.parc ? i.parc.g : '',
    i.tipo === 'd' && i.forma === 'cc' ? (MOT_CC[i.motcc] || '') : '', i.emerg ? 'Sim' : '',
    i.split ? i.split.res : '', i.split ? i.split.saz : '', i.split ? i.split.liv : '',
    i.conf ? 'Sim' : '',
    i.ref || '',
    i.fixa || '', i.fixa ? i.total || '' : '', i.fixaMes || ''
  ];
}
// edição de lançamentos (e "a conferir" marcado como certo): reescreve a linha de mesmo ID
function atualizar(itens) {
  return comTrava(() => {
    if (!itens || !itens.length) return 0;
    const sh = aba('lanc'), n = sh.getLastRow() - 1, onde = {};
    if (n > 0) sh.getRange(2, 1, n, 1).getValues().forEach(([id], k) => { if (id) onde[String(id)] = k + 2; });
    const novos = [];
    itens.forEach(i => {
      const r = onde[i.id];
      if (!r) { novos.push(i); return; }
      sh.getRange(r, 8).setNumberFormat('@');
      sh.getRange(r, 1, 1, CAB.lanc.length).setValues([linhaLanc_(i)]);
    });
    if (novos.length) {
      const ini = sh.getLastRow() + 1;
      sh.getRange(ini, 8, novos.length, 1).setNumberFormat('@');
      sh.getRange(ini, 1, novos.length, CAB.lanc.length).setValues(novos.map(linhaLanc_));
    }
    return itens.length;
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
