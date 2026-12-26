// Imitação da planilha do Google, em memória, para testar leitura e gravação sem internet nem conta.
import fs from 'node:fs';

const RAIZ = new URL('../', import.meta.url);
export const ler = f => fs.readFileSync(new URL(f, RAIZ), 'utf8');
const letra = l => l.charCodeAt(0) - 65;
const limpo = v => JSON.parse(JSON.stringify(v ?? null));

// responde às chamadas que o google.js faz às APIs do Drive e do Planilhas
export function google() {
  const folhas = [{ id: 0, nome: 'Página1', colunas: 26, linhas: 1000, v: [] }], recusados = [], copias = [];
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
    if (url.includes('/copy?')) { if (plan.semCopia) throw new Error('sem espaço no Drive'); copias.push(limpo(folhas)); return { id: 'copia' + copias.length }; }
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
  const plan = {
    recusados, copias,
    fetch: async (url, op = {}) => {
      try { const r = responde(String(url), op.body && JSON.parse(op.body)); return { ok: true, status: 200, json: async () => r }; }
      catch (e) { recusados.push(e.message); return { ok: false, status: 400, json: async () => ({ error: { message: e.message } }) }; }
    },
    poe: (nome, id, col, v) => { const f = folhas.find(f => f.nome === nome); escreve(f, f.v.findIndex(l => l[0] === id), col, v); },
    linhas: nome => limpo((folhas.find(f => f.nome === nome)?.v || []).slice(1).filter(l => l.some(x => x !== '')))
  };
  return plan;
}
