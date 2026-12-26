// Imitações da planilha do Google, em memória, para testar leitura e gravação sem internet nem conta.
import fs from 'node:fs';
import vm from 'node:vm';

const RAIZ = new URL('../', import.meta.url);
export const ler = f => fs.readFileSync(new URL(f, RAIZ), 'utf8');
const letra = l => l.charCodeAt(0) - 65;
const limpo = v => JSON.parse(JSON.stringify(v ?? null));

/* ---------- Apps Script: roda o Code.gs de verdade sobre uma planilha de mentira ---------- */
class Aba {
  constructor(nome) { this.nome = nome; this.v = []; this.max = 26; }
  getName() { return this.nome; }
  getLastRow() { let n = this.v.length; while (n && this.v[n - 1].every(x => x === '')) n--; return n; }
  getLastColumn() { return Math.max(0, ...this.v.map(l => { let n = l.length; while (n && l[n - 1] === '') n--; return n; })); }
  getMaxColumns() { return this.max; }
  insertColumnsAfter(_, n) { this.max += n; }
  setFrozenRows() {}
  hideColumns() {}
  deleteRow(r) { this.v.splice(r - 1, 1); }
  getRange(r, c, nl = 1, nc = 1) {
    const aba = this, faixa = {
      setNumberFormat: () => faixa, setFontWeight: () => faixa, setBackground: () => faixa, setFontColor: () => faixa,
      getValues: () => Array.from({ length: nl }, (_, i) => Array.from({ length: nc }, (_, j) => aba.v[r - 1 + i]?.[c - 1 + j] ?? '')),
      setValues(m) {
        if (m.length !== nl || m.some(l => l.length !== nc)) throw new Error(`${aba.nome}: a faixa tem ${nl}x${nc} e os valores, ${m.length}x${m[0]?.length}`);
        m.forEach((l, i) => { const y = r - 1 + i; while (aba.v.length <= y) aba.v.push([]); l.forEach((x, j) => { while (aba.v[y].length < c - 1 + j) aba.v[y].push(''); aba.v[y][c - 1 + j] = x ?? ''; }); });
        return faixa;
      },
      clearContent() { for (let i = 0; i < nl; i++) for (let j = 0; j < nc; j++) if (aba.v[r - 1 + i]) aba.v[r - 1 + i][c - 1 + j] = ''; return faixa; }
    };
    return faixa;
  }
}
export function appsScript() {
  const abas = [], trava = { waitLock() {}, releaseLock() {} }, p2 = n => String(n).padStart(2, '0');
  const planilha = {
    getSheetByName: n => abas.find(a => a.nome === n) || null, insertSheet: n => { const a = new Aba(n); abas.push(a); return a; },
    getSheets: () => abas, getSpreadsheetTimeZone: () => 'America/Sao_Paulo', getUrl: () => 'https://planilha.exemplo/'
  };
  const ctx = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => planilha }, LockService: { getUserLock: () => trava, getDocumentLock: () => trava },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) }, Logger: { log() {} },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      formatDate: (d, _, f) => f === 'yyyy-MM' ? d.getFullYear() + '-' + p2(d.getMonth() + 1) : d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate())
    }
  });
  vm.runInContext(ler('apps-script/Code.gs'), ctx);
  return {
    chama: (fn, ...a) => { ctx.args = JSON.stringify(a); return limpo(vm.runInContext(`${fn}(...JSON.parse(args))`, ctx)); },
    linhas: nome => limpo((planilha.getSheetByName(nome)?.v || []).slice(1).filter(l => l.some(x => x !== '')))
  };
}

/* ---------- app instalável: responde às chamadas que o google.js faz às APIs do Drive e do Planilhas ---------- */
export function google() {
  const folhas = [{ id: 0, nome: 'Página1', colunas: 26, linhas: 1000, v: [] }], recusados = [];
  const por = id => folhas.find(f => f.id === id), celula = c => c?.userEnteredValue ? c.userEnteredValue.numberValue ?? c.userEnteredValue.stringValue : '';
  const escreve = (f, y, x, val) => { while (f.v.length <= y) f.v.push([]); while (f.v[y].length <= x) f.v[y].push(''); f.v[y][x] = val; };
  const pedidos = {
    addSheet: ({ properties: p }) => folhas.push({ id: p.sheetId, nome: p.title, colunas: p.gridProperties.columnCount, linhas: p.gridProperties.rowCount, v: [] }),
    deleteSheet: ({ sheetId }) => folhas.splice(folhas.indexOf(por(sheetId)), 1),
    appendDimension: ({ sheetId, dimension, length }) => { por(sheetId)[dimension === 'ROWS' ? 'linhas' : 'colunas'] += length; },
    deleteDimension: ({ range: r }) => { const f = por(r.sheetId); f.v.splice(r.startIndex, r.endIndex - r.startIndex); f.linhas -= r.endIndex - r.startIndex; },
    updateCells({ start, range, rows = [] }) {
      const f = por((start || range).sheetId), y0 = start ? start.rowIndex : range.startRowIndex, x0 = start ? start.columnIndex : range.startColumnIndex;
      if (range) for (let y = y0; y < f.v.length; y++) for (let x = x0; x < range.endColumnIndex; x++) if (f.v[y][x] !== undefined) f.v[y][x] = '';
      rows.forEach((l, i) => { if (y0 + i >= f.linhas) throw new Error(f.nome + ': gravou depois da última linha'); (l.values || []).forEach((c, j) => { if (x0 + j >= f.colunas) throw new Error(f.nome + ': gravou depois da última coluna'); escreve(f, y0 + i, x0 + j, celula(c)); }); });
    },
    repeatCell() {}, updateSpreadsheetProperties() {}, updateDimensionProperties() {}
  };
  const responde = (url, corpo) => {
    if (url.includes('/drive/v3/about')) return { user: { emailAddress: 'pessoa@exemplo.com' } };
    if (/drive\/v3\/files\?fields=id$/.test(url)) return { id: 'plan1' };
    if (url.includes('/drive/v3/files/')) return { trashed: false };
    if (url.includes('/drive/v3/files?')) return { files: [] };
    if (url.includes(':batchUpdate')) { corpo.requests.forEach(r => { const [k, v] = Object.entries(r)[0]; if (!pedidos[k]) throw new Error('Pedido desconhecido: ' + k); pedidos[k](v); }); return {}; }
    if (url.includes('/values:batchGet')) return { valueRanges: new URL(url).searchParams.getAll('ranges').map(r => {
      const [, nome, , fim] = r.match(/^'(.+)'!([A-Z])2:([A-Z])$/), v = folhas.find(f => f.nome === nome).v.slice(1).map(l => l.slice(0, letra(fim) + 1));
      while (v.length && v[v.length - 1].every(x => x === '')) v.pop();
      return { values: limpo(v) };
    }) };
    if (url.includes('fields=sheets.properties')) return { sheets: folhas.map(f => ({ properties: { sheetId: f.id, title: f.nome, gridProperties: { rowCount: f.linhas, columnCount: f.colunas } } })) };
    throw new Error('Endereço desconhecido: ' + url);
  };
  return {
    recusados,
    fetch: async (url, op = {}) => {
      try { const r = responde(String(url), op.body && JSON.parse(op.body)); return { ok: true, status: 200, json: async () => r }; }
      catch (e) { recusados.push(e.message); return { ok: false, status: 400, json: async () => ({ error: { message: e.message } }) }; }
    },
    linhas: nome => limpo((folhas.find(f => f.nome === nome)?.v || []).slice(1).filter(l => l.some(x => x !== '')))
  };
}
