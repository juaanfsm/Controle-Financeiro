// Cada erro que já apareceu no app tem um teste aqui, para não voltar. Os valores são inventados.
// Rodar: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { abrir } from './app.mjs';
import { ler } from './planilhas.mjs';

const VERSOES = ['instalavel', 'planilha'];
// roda nas duas versões do app; no fim confere que nada quebrou e que a planilha não recusou nenhuma gravação
function caso(nome, dados, passos, op = {}) {
  for (const versao of VERSOES) test(`${nome} [${versao}]`, op, async () => {
    let app = await abrir({ versao, ...dados });
    try {
      await passos(app, async () => app = await app.reabrir());
      await app.salvo();
      assert.deepEqual([...app.erros, ...(app.plan.recusados || [])], []);
    } finally { app.fechar(); }
  });
}
// problema conhecido e ainda não corrigido: o teste mostra o certo, falha e não impede a publicação
const conhecido = (nome, dados, passos) => caso(nome, dados, passos, { todo: 'ainda não corrigido' });
const AGUA = { id: 'fa', nome: 'Água', valor: 50, alias: ['Pix para Companhia de Saneamento'] };
const ALUGUEL = { id: 'fb', nome: 'Aluguel', valor: 1000 };
const por = (app, desc) => app.itens().find(i => i.desc === desc);
const edita = (app, desc, campos) => { app.T.abrirEditar(por(app, desc).id); for (const [k, v] of Object.entries(campos)) app.poe(k, v); app.w.document.querySelector('#eF').requestSubmit(); };
const importa = (app, origem, linhas) => { app.T.abrirImportar(); app.clica(`[data-io="${origem}"]`); const t = app.$('#iTxt'); t.value = 'Data;Descrição;Valor\n' + linhas.join('\n'); t.dispatchEvent(new app.w.Event('input')); return new Promise(r => setTimeout(r, 350)); };

/* ---------- a conta do mês ---------- */
caso('poupado = renda − contas fixas − gastos − despesas do ano/12', { perfil: { fixos: [ALUGUEL], anuais: [{ id: 'a', nome: 'Seguro', valor: 1200, mes: 3 }] }, itens: [{ data: '2027-01-03', valor: 300 }] }, app => {
  const c = app.calc('2027-01');
  assert.equal(c.poupado, 3600); assert.equal(c.meta, 500); assert.equal(c.margem, 3400); assert.equal(c.restante, 3100);
});
caso('contracheque menor diminui a renda; maior só libera a parte livre', { perfil: {}, itens: [{ data: '2026-12-01', tipo: 'c', valor: 4600 }, { data: '2027-01-04', tipo: 'c', valor: 6000, split: { res: 800, saz: 0, liv: 200 } }] }, app => {
  assert.equal(app.calc('2026-12').margem, 4100);
  const c = app.calc('2027-01'); assert.equal(c.renda, 6000); assert.equal(c.margem, 4700);
});

/* ---------- conta fixa ---------- */
caso('conta fixa que vem no extrato não conta duas vezes', { perfil: { fixos: [AGUA] } }, async app => {
  await importa(app, 'extrato', ['05/01/2027;Pix para Companhia de Saneamento;-50,00']);
  assert.equal(app.$('#iOk').disabled, true);
  await importa(app, 'extrato', ['05/01/2027;Pix para Companhia de Saneamento;-72,44']);
  app.clica('[data-id="0"]'); app.clica('#iOk');
  const i = app.itens()[0]; assert.equal(i.valor, 22.44); assert.equal(i.total, 72.44); assert.equal(i.fixa, 'Água');
});
caso('ligar um pagamento já lançado à conta fixa guarda só a diferença', { perfil: { fixos: [AGUA] }, itens: [{ data: '2027-01-05', desc: 'Pix', valor: 65 }] }, async (app, reabrir) => {
  edita(app, 'Pix', { '#eFx': 'Água' });
  app = await reabrir();
  const i = por(app, 'Pix'); assert.equal(i.valor, 15); assert.equal(i.total, 65);
  assert.equal(app.calc('2027-01').poupado, 5000 - 65);
});
caso('diferença guardada com o valor cheio por uma versão antiga é consertada ao abrir', { perfil: { fixos: [AGUA], fixasV: '' }, itens: [{ data: '2027-01-05', desc: 'Boleto', valor: 65, fixa: 'Água', total: 115 }] }, async (app, reabrir) => {
  for (let k = 0; k < 2; k++) { const i = por(app, 'Boleto'); assert.equal(i.valor, 15); assert.equal(i.total, 65); app = await reabrir(); }
});
caso('duas contas do mesmo mês dividem o valor cadastrado', { perfil: { fixos: [AGUA] }, itens: [{ data: '2026-12-07', desc: 'Conta A', valor: 47.16 }, { data: '2026-12-07', desc: 'Conta B', valor: 72.44 }] }, app => {
  edita(app, 'Conta A', { '#eFx': 'Água' }); edita(app, 'Conta B', { '#eFx': 'Água' });
  assert.equal(por(app, 'Conta A').valor, 0); assert.equal(por(app, 'Conta B').valor, 69.6);
});
caso('duas contas de meses diferentes pagas no mesmo dia usam cada uma o valor do seu mês', { perfil: { fixos: [AGUA] }, itens: [{ data: '2026-12-07', desc: 'Conta A', valor: 47.16 }, { data: '2026-12-07', desc: 'Conta B', valor: 72.44 }] }, async (app, reabrir) => {
  edita(app, 'Conta A', { '#eFx': 'Água', '#eFxM': '2026-11' }); edita(app, 'Conta B', { '#eFx': 'Água' });
  app = await reabrir();
  assert.equal(por(app, 'Conta A').fixaMes, '2026-11'); assert.equal(por(app, 'Conta A').valor, 0); assert.equal(por(app, 'Conta B').valor, 22.44);
});
caso('excluir um pagamento devolve o valor cadastrado ao outro', { perfil: { fixos: [AGUA] }, itens: [{ data: '2026-12-07', desc: 'Conta A', valor: 0, fixa: 'Água', total: 47.16 }, { data: '2026-12-08', desc: 'Conta B', valor: 69.6, fixa: 'Água', total: 72.44 }] }, app => {
  app.T.S.ym = '2026-12'; app.T.excluir(por(app, 'Conta A').id);
  assert.equal(por(app, 'Conta B').valor, 22.44);
});

/* ---------- importação ---------- */
// fatura do Santander em miniatura: só o que o leitor usa (texto, página e posição)
function fatura(fim, linhas) {
  const l = (y, ...its) => ({ p: 1, y, itens: its.map(([x, s]) => ({ x, y, s })), t: its.map(i => i[1]).join(' ') });
  return [l(800, [10, `Esta Fatura 01/01/26 a ${fim}`]), l(790, [10, 'Detalhamento da Fatura']), l(780, [10, 'Parcelamentos']),
    ...linhas.map(([dm, nome, parc, valor], k) => l(770 - k * 10, [30, dm + ' ' + nome], ...(parc ? [[150, parc]] : []), [220, valor])), l(100, [10, 'Resumo da Fatura'])];
}
caso('fatura em PDF: última parcela logo depois do fechamento fica no ano certo', { perfil: {} }, app => {
  const r = app.T.lerSantanderFaturaPDF(fatura('22/12/26', [['25/01', 'LOJA A', '12/12', '80,00'], ['20/12', 'LOJA B', '', '30,00'], ['28/12', 'LOJA C', '', '10,00']]));
  assert.deepEqual([...r.brutas].map(b => b.data), ['2026-12-25', '2026-12-20', '2025-12-28']);
});
caso('importar a mesma fatura duas vezes não repete compras nem parcelas', { perfil: {} }, async app => {
  const brutas = [{ data: '2026-12-10', desc: 'LOJA', valor: 50, forma: 'cc', tp: 'd', parc: { i: 1, n: 3 } }, { data: '2026-12-12', desc: 'MERCADO', valor: 90, forma: 'cc', tp: 'd' }];
  app.T.lancar({ tipo: 'd', data: '2026-12-10', valor: 150, desc: 'Loja', cat: 'outros', forma: 'cc', parc: 3, mot: 'parc' });
  const L = app.T.monta(brutas, 'fatura'); assert.deepEqual([...L].map(x => x.ok), [false, true]);
});
caso('OFX: mesmo código do banco já lançado; código diferente é outra compra', { perfil: {}, itens: [{ data: '2027-01-05', valor: 20, ref: 'b:1' }] }, app => {
  const L = app.T.monta([{ data: '2027-01-05', desc: 'X', valor: -20, ref: 'b:1' }, { data: '2027-01-05', desc: 'X', valor: -20, ref: 'b:2' }], 'extrato');
  assert.deepEqual([...L].map(x => x.dup), [true, false]);
});

/* ---------- parcelas ---------- */
caso('compra parcelada soma o valor exato, uma parcela por mês, e sai inteira', { perfil: {} }, async (app, reabrir) => {
  app.T.lancar({ tipo: 'd', data: '2026-11-30', valor: 100, desc: 'TV', cat: 'outros', forma: 'cc', parc: 4, mot: 'parc' });
  app = await reabrir();
  assert.deepEqual(app.itens().map(i => i.data).sort(), ['2026-11-30', '2026-12-30', '2027-01-30', '2027-02-28']);
  assert.equal(app.itens().reduce((a, i) => a + i.valor * 100, 0), 10000);
  app.T.S.ym = '2027-01'; app.T.excluir(app.itens().find(i => i.data === '2027-01-30').id);
  app = await reabrir(); assert.equal(app.itens().length, 0);
});

/* ---------- mês fechado ---------- */
const fecha = (app, ym) => { app.T.ir('fechamento:' + ym); app.clica('#fechar'); };
const DEZ = { perfil: { fixos: [ALUGUEL] }, itens: [{ data: '2026-12-05', desc: 'Mercado', valor: 100 }] };
const temAviso = app => app.T.avisos('2027-01').some(a => a[0].includes('depois do fechamento'));
caso('gasto que entra depois do fechamento gera aviso, e rever acerta poupança e reserva', DEZ, async (app, reabrir) => {
  fecha(app, '2026-12'); app = await reabrir();
  assert.equal(app.T.P().fech['2026-12'].poupado, 3900); assert.equal(app.T.mudouFech('2026-12'), 0); assert.equal(temAviso(app), false);
  app.T.lancar({ tipo: 'd', data: '2026-12-28', valor: 900, desc: 'Fatura', cat: 'outros', forma: 'cc', parc: 1, mot: 'nd' });
  app = await reabrir();
  assert.equal(app.T.mudouFech('2026-12'), -900); assert.equal(temAviso(app), true);
  app.T.ir('inicio'); app.clica('a[href="#fechamento:2026-12"]'); assert.match(app.texto('#fMudou'), /mudou depois de fechado/);
  app.clica('#rever'); assert.equal(app.T.P().fech['2026-12'].poupado, 3900, 'rever sozinho não muda nada');
  app.clica('#fechar'); app = await reabrir();
  assert.equal(app.T.P().fech['2026-12'].poupado, 3000); assert.equal(app.T.reservaAtual(), 4000); assert.equal(temAviso(app), false);
});
caso('mudar aluguel, salário ou meta depois não acusa nem altera o mês fechado', DEZ, app => {
  fecha(app, '2026-12'); const p = app.T.P();
  p.fixos[0].valor = 1300; p.poupPct = 20; p.rendas = [{ desde: '0000-00', valor: 7000 }]; p.anuais.push({ id: 'a', nome: 'IPVA', valor: 1200, mes: 1 });
  assert.equal(app.T.mudouFech('2026-12'), 0);
  app.T.lancar({ tipo: 'd', data: '2026-12-28', valor: 50, desc: 'X', cat: 'outros', forma: 'pix' });
  app.T.ir('fechamento:2026-12'); app.clica('#rever'); app.clica('#fechar');
  assert.equal(p.fech['2026-12'].poupado, 3850); assert.equal(p.fech['2026-12'].meta, 500);
});
caso('rever com falta para a meta pede a decisão e leva a compensação para o mês seguinte', DEZ, async (app, reabrir) => {
  fecha(app, '2026-12');
  app.T.lancar({ tipo: 'd', data: '2026-12-28', valor: 3600, desc: 'Fatura', cat: 'outros', forma: 'cc', parc: 1, mot: 'nd' });
  app.T.ir('fechamento:2026-12'); app.clica('#rever');
  app.clica('#fechar'); assert.match(app.texto('#fMsg'), /Escolha o motivo/);
  app.poe('[data-mot="outros"]', 'impulso'); app.clica('[name=dec][value=c1]'); app.clica('#fechar');
  app = await reabrir();
  const f = app.T.P().fech['2026-12']; assert.equal(f.deficit, 200); assert.equal(f.decisao, 'compensar'); assert.equal(app.calc('2027-01').comp, 200);
});
caso('cancelar a revisão mantém o fechamento, e apagar o gasto novo tira o aviso', DEZ, app => {
  fecha(app, '2026-12'); const antes = JSON.stringify(app.T.P().fech);
  app.T.lancar({ tipo: 'd', data: '2026-12-28', valor: 10, desc: 'X', cat: 'outros', forma: 'pix' });
  app.T.ir('fechamento:2026-12'); app.clica('#rever'); app.clica('#fCanc');
  assert.equal(JSON.stringify(app.T.P().fech), antes); assert.ok(app.$('#fMudou'));
  app.T.excluir(por(app, 'X').id); assert.equal(app.$('#fMudou'), null);
});
caso('mês fechado por uma versão anterior abre normalmente, sem aviso', { perfil: { fech: { '2026-12': { meta: 500, poupado: 700, deficit: 0, decisao: 'ok', meses: 0, motivos: {}, em: '2027-01-01' } } } }, app => {
  assert.equal(app.T.mudouFech('2026-12'), 0); app.T.ir('fechamento:2026-12'); assert.match(app.texto('#main'), /Reabra o mês/);
});

/* ---------- planilha ---------- */
caso('o que é salvo volta igual ao abrir de novo', {
  perfil: { fixos: [{ ...AGUA, cartao: true }], anuais: [{ id: 'a', nome: 'IPVA', valor: 1200, mes: 1 }], objetivos: [{ id: 'o', nome: 'Viagem', valor: 9000, prazo: '2028-01', guardado: 10 }], dividas: [{ id: 'd', nome: 'Empréstimo', tipo: 'emprestimo', saldo: 500, parcela: 50, cet: 2.5 }], rendas: [{ desde: '0000-00', valor: 4000 }, { desde: '2027-01', valor: 5000 }], separados: ['2026-12'] },
  itens: [{ data: '2026-12-31', valor: 12.34, forma: 'cc', motcc: 'comod', emerg: true, conf: true, ref: 'b:9', parc: { g: 'g', i: 1, n: 2 } }]
}, async (app, reabrir) => {
  const foto = a => JSON.stringify([a.itens(), a.T.P()]), antes = foto(app); app.T.ir('metas'); app.clica('#mSalvar');
  app = await reabrir(); assert.equal(foto(app), antes);
});
test('as duas versões do app usam as mesmas telas (rode python3 app/gerar.py)', () => {
  const antes = ler('app/index.html'); execFileSync('python3', [fileURLToPath(new URL('../app/gerar.py', import.meta.url))]); assert.ok(ler('app/index.html') === antes, 'app/index.html estava desatualizado');
});

/* ---------- problemas conhecidos (revisão de 26/12/2026) ---------- */
conhecido('mudar uma conta fixa não muda os meses passados', { perfil: { fixos: [ALUGUEL] } }, app => {
  app.T.ir('metas:fixos'); app.poe('[data-fv="0"]', '1.300,00'); app.clica('#mSalvar'); assert.equal(app.calc('2026-12').poupado, 4000);
});
conhecido('pagamento com o valor exato de uma conta fixa e outro nome é avisado', { perfil: { fixos: [ALUGUEL] } }, app => {
  assert.notEqual(app.T.monta([{ data: '2027-01-05', desc: 'Pix para Fulano', valor: -1000 }], 'extrato')[0].nota, '');
});
conhecido('parcela com 1 centavo de diferença é reconhecida', { perfil: {} }, app => {
  app.T.lancar({ tipo: 'd', data: '2026-12-10', valor: 100, desc: 'Loja', cat: 'outros', forma: 'cc', parc: 3, mot: 'parc' });
  assert.equal(app.T.monta([{ data: '2026-12-10', desc: 'Loja', valor: 33.34, forma: 'cc', tp: 'd', parc: { i: 1, n: 3 } }], 'fatura')[0].dup, true);
});
conhecido('excluir a renda extra tira o valor do objetivo', { perfil: { objetivos: [{ id: 'o', nome: 'Viagem', valor: 9000, prazo: '2028-01', guardado: 0 }] } }, app => {
  app.T.lancar({ tipo: 'r', data: '2027-01-05', valor: 1000, desc: 'Bônus', pr: 80, dest: 'o' }); app.T.excluir(por(app, 'Bônus').id); assert.equal(app.T.P().objetivos[0].guardado, 0);
});
conhecido('mudar o salário base refaz a divisão do contracheque', { perfil: { renda: 6000 }, itens: [{ data: '2027-01-04', tipo: 'c', valor: 6000 }] }, app => {
  app.T.P().renda = 5000; assert.equal(app.calc('2027-01').renda, 6000);
});
conhecido('a reserva é a mesma em Relatórios e em Planejar', { perfil: { reserva: 1000, movObj: 800 } }, app => {
  app.T.ir('relatorios'); const r = app.texto('.kpi b'); app.T.ir('planejar:reserva'); assert.equal(app.texto('#sec-reserva .kpi b'), r);
});
conhecido('despesa do ano também lançada conta uma vez só', { perfil: { anuais: [{ id: 'a', nome: 'IPVA', valor: 1200, mes: 1 }] } }, app => {
  app.T.lancar({ tipo: 'd', data: '2027-01-05', valor: 1200, desc: 'IPVA', cat: 'outros', forma: 'pix' }); assert.ok(app.calc('2027-01').poupado >= 3800);
});
conhecido('parcela de dívida que não está nas contas fixas é descontada', { perfil: { dividas: [{ id: 'd', nome: 'Empréstimo', tipo: 'emprestimo', saldo: 900, parcela: 300, cet: 2 }] } }, app => {
  assert.equal(app.calc('2027-01').poupado, 4700);
});
