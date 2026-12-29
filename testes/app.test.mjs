// Cada regra do app e cada erro que já apareceu têm um teste aqui. Os valores são inventados.
// Rodar: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { abrir } from './app.mjs';

// no fim confere que nada quebrou e que a planilha não recusou nenhuma gravação
function caso(nome, dados, passos) {
  test(nome, async () => {
    let app = await abrir(dados);
    try {
      await passos(app, async em => app = await app.reabrir(em));
      await app.salvo();
      assert.deepEqual([...app.erros, ...app.plan.recusados], []);
    } finally { app.fechar(); }
  });
}
const AGUA = { id: 'fa', nome: 'Água', valor: 50, alias: ['Pix para Companhia de Saneamento'] };
const ALUGUEL = { id: 'fb', nome: 'Aluguel', valor: 1000 };
const VIAGEM = { id: 'o', nome: 'Viagem', valor: 9000, prazo: '2028-01', guardado: 0 };
const por = (app, desc) => app.itens().find(i => i.desc === desc);
const edita = (app, desc, campos) => { app.T.abrirEditar(por(app, desc).id); for (const [k, v] of Object.entries(campos)) app.poe(k, v); app.$('#eF').requestSubmit(); };
const importa = (app, origem, linhas) => { app.T.abrirImportar(); app.clica(`[data-io="${origem}"]`); const t = app.$('#iTxt'); t.value = 'Data;Descrição;Valor\n' + linhas.join('\n'); t.dispatchEvent(new app.w.Event('input')); return new Promise(r => setTimeout(r, 350)); };
const pausa = ms => new Promise(r => setTimeout(r, ms));
const gasto = (data, valor, op = {}) => ({ tipo: 'd', data, valor, desc: 'Gasto', cat: 'outros', forma: 'pix', ...op });
const prev = (app, ym, k) => app.T.previsoes(ym).find(f => f.k === k);
const diz = (app, ym, id, st) => { app.T.S.ym = ym; app.T.abrirPrev(id); app.clica(`[data-st="${st}"]`); };

/* ---------- a conta do mês ---------- */
caso('sobra = renda − previsões − gastos − parte do ano', { perfil: { fixos: [ALUGUEL], anuais: [{ id: 'a', nome: 'Seguro', valor: 1200, mes: 3, modo: '12' }] }, itens: [{ data: '2027-01-03', valor: 300 }] }, app => {
  const c = app.calc('2027-01');
  assert.equal(c.estimado, 3600); assert.equal(c.meta, 500); assert.equal(c.margem, 3400); assert.equal(c.restante, 3100);
});
caso('contracheque entra no lugar do salário previsto; só a parte livre do extra aumenta o limite', { perfil: {}, itens: [{ data: '2026-12-01', tipo: 'c', valor: 4600 }, { data: '2027-01-04', tipo: 'c', valor: 6000, split: { res: 800, saz: 0, liv: 200 } }] }, app => {
  assert.equal(app.calc('2026-12').margem, 4100);
  const c = app.calc('2027-01'); assert.equal(c.renda, 6000); assert.equal(c.margem, 4700);
});
caso('mudar o salário base refaz a divisão do contracheque', { perfil: { renda: 6000 }, itens: [{ data: '2027-01-04', tipo: 'c', valor: 6000 }] }, app => {
  app.T.P().renda = 5000; const c = app.calc('2027-01'); assert.equal(c.renda, 6000); assert.equal(c.extraRes, 800); assert.equal(c.extraLivre, 200);
});

/* ---------- previsões: o valor pago entra no lugar ---------- */
for (const v of [47.16, 50, 72.44]) caso(`conta prevista por 50 e paga por ${v}: vale o pago, sem pesar em nenhuma categoria`, { perfil: { fixos: [AGUA] }, itens: [{ data: '2027-01-05', desc: 'Pix', valor: v }] }, async (app, reabrir) => {
  assert.equal(app.calc('2027-01').fixos, 50);
  edita(app, 'Pix', { '#eFx': 'Água' }); app = await reabrir();
  const c = app.calc('2027-01'); assert.equal(por(app, 'Pix').valor, v); assert.equal(c.fixos, v); assert.equal(c.gastoVar, 0); assert.equal(c.estimado, +(5000 - v).toFixed(2));
});
caso('conta atrasada paga junto com a do mês: cada mês mostra o que saiu da conta', { perfil: { fixos: [AGUA] }, itens: [{ data: '2026-12-07', desc: 'A', valor: 47.16, fixa: 'Água' }, { data: '2026-12-07', desc: 'B', valor: 72.44, fixa: 'Água' }] }, async (app, reabrir) => {
  diz(app, '2026-11', 'fa', 'adiou'); app = await reabrir();
  assert.equal(app.calc('2026-11').fixos, 0); assert.equal(app.calc('2026-12').fixos, 119.6);
});
caso('conta adiada soma na previsão do mês seguinte até ser paga, mesmo adiada de novo', { perfil: { fixos: [AGUA] } }, app => {
  diz(app, '2026-11', 'fa', 'adiou'); assert.equal(app.calc('2026-12').fixos, 100);
  app.T.lancar(gasto('2026-12-05', 48, { fixa: 'Água' })); assert.equal(app.calc('2026-12').fixos, 98);
  diz(app, '2026-12', 'fa', 'adiou'); assert.equal(app.calc('2026-12').fixos, 48); assert.equal(app.calc('2027-01').fixos, 100);
});
caso('não veio tira a previsão do mês e Desfazer devolve', { perfil: { fixos: [AGUA] } }, app => {
  diz(app, '2027-01', 'fa', 'naoveio'); assert.equal(app.calc('2027-01').fixos, 0); assert.equal(app.calc('2027-02').fixos, 50);
  app.clica('#toast button'); assert.equal(app.calc('2027-01').fixos, 50);
});
caso('conta paga em partes: o que falta continua previsto', { perfil: { fixos: [ALUGUEL] } }, async (app, reabrir) => {
  app.T.lancar(gasto('2027-01-05', 400, { fixa: 'Aluguel' })); assert.equal(app.calc('2027-01').fixos, 400);
  app.T.abrirPrev('fb'); const c = app.$('#pgParte'); c.checked = true; c.dispatchEvent(new app.w.Event('change'));
  app = await reabrir(); assert.equal(app.calc('2027-01').fixos, 1000);
  app.T.lancar(gasto('2027-01-06', 650, { fixa: 'Aluguel' })); assert.equal(app.calc('2027-01').fixos, 1050);
});
caso('excluir o pagamento traz a previsão de volta', { perfil: { fixos: [AGUA] }, itens: [{ data: '2027-01-05', desc: 'A', valor: 80, fixa: 'Água' }] }, app => {
  app.T.S.ym = '2027-01'; app.T.excluir('i0'); assert.equal(app.calc('2027-01').fixos, 50);
});
caso('Paguei: abre com o valor previsto e guarda o que foi digitado', { perfil: { fixos: [AGUA] } }, async (app, reabrir) => {
  app.T.ir('lancamentos:previsoes'); app.clica('[data-paga="fa"]'); app.clica('#pgNovo');
  assert.equal(app.$('#rValor').value, '50,00'); app.poe('#rValor', '61,30'); app.clica('#rOk'); app = await reabrir();
  assert.equal(app.itens()[0].valor, 61.3); assert.equal(app.itens()[0].fixa, 'Água'); assert.equal(app.calc('2027-01').fixos, 61.3);
});
caso('renomear a conta mantém os pagamentos e as respostas', { perfil: { fixos: [AGUA] }, itens: [{ data: '2026-12-05', desc: 'A', valor: 80, fixa: 'Água' }] }, async (app, reabrir) => {
  diz(app, '2026-11', 'fa', 'naoveio'); app.T.ir('metas:fixos'); app.poe('[data-fn="0"]', 'Saneamento'); app.clica('#mSalvar'); app = await reabrir();
  assert.equal(app.calc('2026-12').fixos, 80); assert.equal(app.calc('2026-11').fixos, 0);
});
caso('conta fixa no cartão: conta uma vez na fatura, prevista ou paga', { perfil: { fixos: [{ ...AGUA, cartao: true }] } }, app => {
  assert.equal(app.calc('2027-01').cartao, 50);
  app.T.lancar(gasto('2027-01-05', 60, { fixa: 'Água', forma: 'cc', mot: 'nd' })); assert.equal(app.calc('2027-01').cartao, 60);
});
caso('mudar conta fixa, meta e divisão vale do mês atual em diante', { perfil: { fixos: [ALUGUEL] }, itens: [{ data: '2026-12-05', valor: 10 }] }, async (app, reabrir) => {
  const antes = JSON.stringify([app.calc('2026-12').margem, app.calc('2026-12').cats.map(c => c.lim)]);
  app.T.ir('metas:fixos'); app.poe('[data-fv="0"]', '1.300,00'); app.poe('#mPoup', '20'); app.poe('[data-cp="0"]', '80'); app.poe('[data-cp="1"]', '20'); app.clica('#mSalvar');
  app = await reabrir(); const c = app.calc('2026-12');
  assert.equal(JSON.stringify([c.margem, c.cats.map(x => x.lim)]), antes); assert.equal(app.calc('2027-01').fixos, 1300); assert.equal(app.calc('2027-01').meta, 1000);
});
caso('o mês que vira guarda as previsões dele antes de qualquer mudança', { perfil: { fixos: [ALUGUEL] } }, async (app, reabrir) => {
  app = await reabrir('2027-02-02'); app.T.P().fixos[0].valor = 1500; assert.equal(app.calc('2027-01').fixos, 1000); assert.equal(app.calc('2027-02').fixos, 1500);
});
caso('parcela de dívida é prevista, e conta uma vez se também está nas contas fixas', { perfil: { fixos: [ALUGUEL], dividas: [{ id: 'd', nome: 'Empréstimo', tipo: 'emprestimo', saldo: 900, parcela: 300, cet: 2 }, { id: 'e', nome: 'Aluguel', tipo: 'outro', saldo: 1, parcela: 1000, cet: 0 }] } }, app => {
  assert.equal(app.calc('2027-01').estimado, 3700);
  app.T.lancar(gasto('2027-01-05', 310, { fixa: 'Dívida: Empréstimo' })); assert.equal(app.calc('2027-01').estimado, 3690);
});

/* ---------- despesas do ano ---------- */
const IPVA = modo => ({ perfil: { anuais: [{ id: 'a', nome: 'IPVA', valor: 1200, mes: 1, modo }] } });
caso('despesa do ano inteira: conta só no mês em que vence, e o pago entra no lugar', IPVA('mes'), app => {
  assert.equal(app.calc('2027-01').estimado, 3800); assert.equal(app.calc('2027-02').estimado, 5000);
  app.T.lancar(gasto('2027-01-05', 1100, { fixa: 'Despesa do ano: IPVA' })); assert.equal(app.calc('2027-01').estimado, 3900);
});
caso('despesa do ano paga antes do mês não é cobrada de novo no vencimento', { perfil: { anuais: [{ id: 'a', nome: 'IPVA', valor: 1200, mes: 2, modo: 'mes' }] } }, app => {
  app.T.lancar(gasto('2027-01-05', 1100, { fixa: 'Despesa do ano: IPVA' })); assert.equal(app.calc('2027-01').estimado, 3900); assert.equal(app.calc('2027-02').estimado, 5000);
});
caso('despesa do ano dividida por 12: o pagamento só conta no que passar', IPVA('12'), app => {
  assert.equal(app.calc('2027-01').estimado, 4900);
  app.T.lancar(gasto('2027-01-05', 1200, { fixa: 'Despesa do ano: IPVA' })); assert.equal(app.calc('2027-01').estimado, 4900);
  app.T.lancar(gasto('2027-01-06', 30, { fixa: 'Despesa do ano: IPVA' })); assert.equal(app.calc('2027-01').estimado, 4870);
});
caso('o app pergunta como contar a despesa do ano, também nas antigas', IPVA(undefined), async (app, reabrir) => {
  assert.equal(app.calc('2027-01').estimado, 4900); assert.ok(app.T.avisos('2027-01').some(a => a[0].includes('sua escolha')));
  app.T.ir('planejar:anuais'); app.clica('[data-am="mes"]'); assert.equal(app.calc('2027-01').estimado, 3800);
  app.poe('#aNome', 'IPTU'); app.poe('#aValor', '600,00'); app.clica('#aAdd'); assert.equal(app.T.P().anuais.length, 1, 'sem escolha não adiciona');
  app.poe('#aModo', '12'); app.clica('#aAdd'); app = await reabrir(); assert.deepEqual([...app.T.P().anuais].map(a => a.modo), ['mes', '12']);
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

caso('conta fixa que vem no extrato entra no lugar da previsão', { perfil: { fixos: [AGUA] } }, async (app, reabrir) => {
  await importa(app, 'extrato', ['05/01/2027;Pix para Companhia de Saneamento;-72,44']); app.clica('#iOk'); app = await reabrir();
  assert.equal(app.itens()[0].fixa, 'Água'); assert.equal(app.calc('2027-01').fixos, 72.44); assert.equal(app.calc('2027-01').gastoVar, 0);
  await importa(app, 'extrato', ['05/01/2027;Pix para Companhia de Saneamento;-72,44']); assert.equal(app.$('#iOk').disabled, true, 'não repete');
});
caso('nome desconhecido com o valor de uma conta: o app pergunta e aprende', { perfil: { fixos: [ALUGUEL] } }, async (app, reabrir) => {
  await importa(app, 'extrato', ['05/01/2027;Pix para Fulano Souza;-1000,00']); assert.equal(app.$('#iOk').disabled, true); assert.match(app.texto('#iPrev'), /espera a sua resposta/);
  app.clica('[data-dsim="0"]'); app.clica('#iOk'); app = await reabrir();
  assert.equal(app.calc('2027-01').fixos, 1000); assert.equal(app.calc('2027-01').gastoVar, 0);
  assert.equal(app.T.monta([{ data: '2027-02-05', desc: 'Pix para Fulano Souza', valor: -1050 }], 'extrato')[0].fx, 'fb');
});
caso('nome desconhecido que é outro gasto entra como gasto', { perfil: { fixos: [ALUGUEL] } }, async app => {
  await importa(app, 'extrato', ['05/01/2027;Loja X;-1000,00']); app.clica('[data-dnao="0"]'); app.clica('#iOk'); await pausa(200);
  assert.equal(app.calc('2027-01').fixos, 1000); assert.equal(app.calc('2027-01').gastoVar, 1000);
});
caso('parcela com centavos de diferença é a mesma, e vale o valor do banco', { perfil: {} }, async (app, reabrir) => {
  app.T.lancar(gasto('2026-12-10', 100, { desc: 'Loja', forma: 'cc', parc: 3, mot: 'parc' }));
  const L = app.T.monta([{ data: '2027-01-15', desc: 'LOJA CENTRO', valor: 33.9, forma: 'cc', tp: 'd', parc: { i: 2, n: 3 } }, { data: '2027-01-15', desc: 'OUTRA', valor: 80, forma: 'cc', tp: 'd', parc: { i: 2, n: 3 } }], 'fatura');
  assert.deepEqual([...L].map(x => [x.dup, !!x.upd, x.ok]), [[true, true, true], [false, false, true]]);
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

/* ---------- poupança: estimativa que o valor registrado substitui ---------- */
caso('Guardei não é gasto; a estimativa vale até o mês terminar, depois vale o registrado', { perfil: {} }, async (app, reabrir) => {
  app.T.abrirGuardei(); app.poe('#gV', '700,00'); app.$('#gF').requestSubmit(); app = await reabrir();
  let c = app.calc('2027-01'); assert.equal(c.gastoVar, 0); assert.equal(c.poupado, 5000); assert.equal(c.guardado, 700); assert.equal(c.margem, 4300, 'guardar mais que a meta diminui o que dá para gastar');
  assert.equal(app.T.reservaAtual(), 1700); app = await reabrir('2027-02-02'); assert.equal(app.calc('2027-01').poupado, 700);
});
caso('objetivo e reserva somam os registros, e passar da reserva para o objetivo não muda o total', { perfil: { objetivos: [VIAGEM] } }, async (app, reabrir) => {
  app.T.ir('planejar:objetivos'); app.clica('[data-og="o"]'); app.poe('#gV', '300,00'); app.$('#gM').checked = true; app.$('#gF').requestSubmit(); app = await reabrir();
  assert.equal(app.T.guardadoEm(app.T.P().objetivos[0]), 300); assert.equal(app.T.reservaAtual(), 700);
  app.T.ir('relatorios'); const r = app.texto('.kpi b'); app.T.ir('planejar:reserva'); assert.equal(app.texto('#sec-reserva .kpi b'), r);
  app.clica('[data-ox="o"]'); assert.equal(app.T.reservaAtual(), 1000);
});
caso('excluir ou mudar a renda extra acompanha o objetivo', { perfil: { objetivos: [VIAGEM] } }, app => {
  const g = () => app.T.guardadoEm(app.T.P().objetivos[0]);
  app.T.lancar({ tipo: 'r', data: '2027-01-05', valor: 1000, desc: 'Bônus', pr: 80, dest: 'o' }); assert.equal(g(), 800);
  edita(app, 'Bônus', { '#eValor': '500,00' }); assert.equal(g(), 400);
  app.T.S.ym = '2027-01'; app.T.excluir(por(app, 'Bônus').id); assert.equal(g(), 0); assert.equal(app.itens().length, 0);
});

/* ---------- divisão da poupança por prioridade ---------- */
const obj = (id, valor, parte, op = {}) => ({ id, nome: { a: 'Curso', b: 'Moto', c: 'Reforma' }[id], valor, prazo: '2028-01', guardado: 0, parte, ...op });
const TRES = (op = {}) => ({ perfil: { objetivos: [obj('a', 1000, 70, op.a), obj('b', 2000, 20, op.b), obj('c', 5000, 10, op.c)], ...op.perfil }, itens: op.itens || [] });
const tem = app => Object.fromEntries(app.T.P().objetivos.map(o => [o.id, app.T.guardadoEm(o)]));
const guarda = (app, v, dest) => { app.T.abrirGuardei(); app.poe('#gV', v); if (dest != null) app.poe('#gO', dest); app.$('#gF').requestSubmit(); };
const partes = l => JSON.parse(JSON.stringify(l.map(x => [x.dest, x.v])));
caso('sem percentuais nada muda: o guardado vai para a reserva e a divisão não aparece', { perfil: { objetivos: [VIAGEM] } }, app => {
  app.T.abrirGuardei(); assert.equal(app.$('#gO').value, ''); assert.equal(app.$('#gO [value="*"]'), null);
  app.poe('#gV', '100,00'); app.$('#gF').requestSubmit(); assert.equal(app.T.reservaAtual(), 1100); assert.equal(app.itens()[0].ref, undefined);
  app.T.ir('planejar:objetivos'); assert.equal(app.$('#oDivide'), null, 'com um objetivo só não há o que dividir');
});
caso('a sugestão segue a ordem dos prazos, é editável e volta igual da planilha', { perfil: { objetivos: [obj('a', 1000, undefined, { prazo: '2029-01' }), obj('b', 2000, undefined, { prazo: '2028-01' }), obj('c', 5000, undefined, { prazo: '2030-01' })] } }, async (app, reabrir) => {
  app.T.ir('planejar:objetivos'); app.clica('#oDivide');
  const nomes = () => [...app.w.document.querySelectorAll('#dL b')].map(b => b.textContent).filter(x => /^\d\. /.test(x)), pcs = () => [...app.w.document.querySelectorAll('[data-dp]')].map(e => +e.value);
  assert.deepEqual(nomes(), ['1. Moto', '2. Curso', '3. Reforma']); assert.deepEqual(pcs(), [70, 20, 10]);
  app.clica('[data-dm="0"][data-dd="1"]'); assert.deepEqual(nomes(), ['1. Curso', '2. Moto', '3. Reforma']); assert.deepEqual(pcs(), [20, 70, 10]);
  app.poe('[data-dp="0"]', '40'); app.$('#dF').requestSubmit(); assert.match(app.texto('#dR'), /120%.*máximo é 100%/); assert.equal(app.T.P().objetivos[0].parte, undefined, 'acima de 100% não salva');
  app.poe('[data-dp="1"]', '50'); app.$('#dF').requestSubmit(); app = await reabrir();
  assert.deepEqual(app.T.P().objetivos.map(o => o.id + o.parte).join(), 'a40,b50,c10'); assert.deepEqual(app.plan.linhas('Objetivos').map(l => l[5]), [40, 50, 10]);
  app.T.ir('planejar:objetivos'); app.clica('#oDivide'); app.clica('#dNao'); app = await reabrir(); assert.equal(app.T.P().objetivos[0].parte, undefined);
});
caso('Guardei divide qualquer valor, soma exata, e excluir uma parte tira todas', TRES(), async (app, reabrir) => {
  guarda(app, '333,33'); app = await reabrir(); assert.deepEqual(tem(app), { a: 233.33, b: 66.67, c: 33.33 }); assert.equal(app.calc('2027-01').guardado, 333.33);
  app.T.S.ym = '2027-01'; app.T.excluir(app.itens()[1].id); assert.equal(app.itens().length, 0); app.clica('#toast button'); assert.equal(app.calc('2027-01').guardado, 333.33);
  app.T.excluirVarios([app.itens()[0].id]); assert.equal(app.itens().length, 0);
});
caso('os centavos sempre fecham com o valor guardado', TRES({ a: { parte: 33.33 }, b: { parte: 33.33 }, c: { parte: 33.33 } }), app => {
  for (const v of [0.01, 0.02, 0.05, 1, 10.01, 99.99, 1234.57, 7999, 8000, 9000]) assert.equal(Math.round(app.T.dividir(v).reduce((a, x) => a + x.v, 0) * 100), Math.round(v * 100), String(v));
});
caso('objetivo que fecha recebe só o que falta e passa a parte para o próximo', TRES({ a: { guardado: 950 } }), app => {
  assert.deepEqual(partes(app.T.dividir(100)), [['a', 50], ['b', 40], ['c', 10]]);
  guarda(app, '100,00'); assert.deepEqual(partes(app.T.dividir(100)), [['b', 90], ['c', 10]]);
  // tirar do objetivo concluído faz ele voltar a receber
  app.T.abrirGuardei(); app.clica('[data-gt="u"]'); app.poe('#gV', '300,00'); app.poe('#gO', 'a'); app.$('#gF').requestSubmit();
  assert.deepEqual(partes(app.T.dividir(100)), [['a', 70], ['b', 20], ['c', 10]]);
});
caso('Tirei não oferece dividir: sai de um lugar só', TRES(), app => {
  app.T.abrirGuardei(); assert.equal(app.$('#gO').value, '*'); app.clica('[data-gt="u"]'); assert.equal(app.$('#gO').value, ''); assert.equal(app.$('#gO [value="*"]').disabled, true);
  app.poe('#gV', '50,00'); app.$('#gF').requestSubmit(); assert.equal(app.T.reservaAtual(), 950); assert.equal(app.itens().length, 1);
});
caso('percentuais abaixo de 100% deixam o resto na reserva; tudo concluído também', TRES({ b: { parte: 0 } }), app => {
  guarda(app, '100,00'); assert.deepEqual(tem(app), { a: 70, b: 0, c: 10 }); assert.equal(app.T.reservaAtual(), 1020);
  assert.deepEqual(partes(app.T.dividir(9000)), [['a', 930], ['b', 2000], ['c', 4270], ['', 1800]]);
});
caso('dinheiro que já estava na reserva passa para os objetivos sem mudar o total', TRES(), app => {
  app.T.abrirGuardei(); app.poe('#gV', '200,00'); app.$('#gM').checked = true; app.$('#gF').requestSubmit();
  assert.deepEqual(tem(app), { a: 140, b: 40, c: 20 }); assert.equal(app.T.reservaAtual(), 800); assert.equal(app.calc('2027-01').guardado, 0);
  app.T.excluir(app.itens()[0].id); assert.equal(app.T.reservaAtual(), 1000); assert.equal(app.itens().length, 0);
});
caso('remover um objetivo passa a parte dele adiante, e Desfazer devolve a ordem', TRES(), app => {
  app.T.ir('planejar:objetivos'); app.clica('[data-ox="a"]'); assert.deepEqual(partes(app.T.dividir(100)), [['b', 90], ['c', 10]]);
  app.clica('#toast button'); assert.deepEqual(app.T.P().objetivos.map(o => o.id + o.parte).join(), 'a70,b20,c10');
});
caso('renda extra dividida acompanha a edição e a exclusão', TRES(), app => {
  app.T.lancar({ tipo: 'r', data: '2027-01-05', valor: 1000, desc: 'Bônus', pr: 80, dest: '*' }); assert.deepEqual(tem(app), { a: 560, b: 160, c: 80 });
  edita(app, 'Bônus', { '#eValor': '500,00' }); assert.deepEqual(tem(app), { a: 280, b: 80, c: 40 });
  app.T.S.ym = '2027-01'; app.T.excluir(por(app, 'Bônus').id); assert.equal(app.itens().length, 0);
});
caso('fechamento guarda menos que a meta: divide o que foi guardado, e reabrir desfaz', { ...TRES(), itens: [{ data: '2026-12-05', valor: 100 }] }, async (app, reabrir) => {
  app.T.ir('fechamento:2026-12'); app.poe('#fReal', '300,00'); assert.equal(app.$('#fDest').value, '*'); assert.match(app.texto('#fDiv'), /Curso R\$\s210,00/); app.clica('#fechar'); app = await reabrir();
  assert.deepEqual(tem(app), { a: 210, b: 60, c: 30 }); assert.equal(app.calc('2026-12').poupado, 300); assert.equal(app.T.reservaAtual(), 1000);
  app.T.ir('fechamento:2026-12'); app.clica('#reabrir'); assert.deepEqual(tem(app), { a: 0, b: 0, c: 0 });
});
caso('fechamento no vermelho sai da reserva, sem dividir', { ...TRES(), itens: [{ data: '2026-12-05', valor: 5400, emerg: true }] }, app => {
  app.T.ir('fechamento:2026-12'); assert.equal(app.$('#fDest').value, ''); app.poe('[data-mot="outros"]', 'imprev'); app.clica('#fechar'); assert.equal(app.T.reservaAtual(), 600); assert.equal(app.itens().filter(i => i.tipo === 'u').length, 1);
});
caso('a tela mostra percentual, valor pela meta e quando cada um fecha', TRES({ a: { prazo: '2027-02' } }), app => {
  app.T.ir('planejar:objetivos'); // meta de 500: 350 + 100 + 50 por mês; o Curso fecha no 3º mês
  assert.match(app.texto('[data-parte="a"]'), /70% · R\$\s350,00 por mês · fecha perto de abril de 2027, depois do prazo/i); assert.match(app.texto('[data-parte="b"]'), /R\$\s100,00 por mês/);
});

/* ---------- fechamento: consolida os valores ---------- */
const DEZ = { perfil: { fixos: [ALUGUEL], objetivos: [VIAGEM] }, itens: [{ data: '2026-12-05', desc: 'Mercado', valor: 100 }] };
const abreFech = app => app.T.ir('fechamento:2026-12');
caso('fechar começa com a estimativa, registra o guardado e vale em todas as telas', DEZ, async (app, reabrir) => {
  abreFech(app); assert.equal(app.$('#fReal').value, '3.900,00'); app.clica('#fechar'); app = await reabrir();
  const f = app.T.P().fech['2026-12']; assert.equal(f.poupado, 3900); assert.equal(f.decisao, 'ok'); assert.equal(app.T.reservaAtual(), 4900);
  assert.equal(prev(app, '2026-12', 'Aluguel').estado, 'pagou'); assert.equal(app.calc('2026-12').poupado, 3900);
  assert.equal(app.plan.linhas('Fechamentos')[0][2], 3900);
});
caso('o valor de verdade substitui a estimativa, no destino escolhido', DEZ, async (app, reabrir) => {
  app.T.lancar({ tipo: 'g', data: '2026-12-10', valor: 200, desc: 'Guardei', forma: 'pix', cat: '' }) ; app.T.excluir(por(app, 'Guardei').id);
  app.T.S.ym = '2026-12'; app.T.abrirGuardei(); app.poe('#gV', '200,00'); app.$('#gF').requestSubmit();
  abreFech(app); assert.equal(app.$('#fReal').value, '200,00'); app.poe('#fReal', '900,00'); app.poe('#fDest', 'o'); app.clica('#fechar'); app = await reabrir();
  assert.equal(app.calc('2026-12').poupado, 900); assert.equal(app.T.reservaAtual(), 1200); assert.equal(app.T.guardadoEm(app.T.P().objetivos[0]), 700);
});
caso('gasto que chega depois do fechamento entra na sobra sem mexer no guardado', DEZ, app => {
  abreFech(app); app.clica('#fechar'); app.T.lancar(gasto('2026-12-28', 900)); app.T.ir('fechamento:2026-12');
  assert.equal(app.calc('2026-12').estimado, 3000); assert.equal(app.calc('2026-12').poupado, 3900); assert.match(app.texto('#main'), /Caiu R\$\s900,00 depois do fechamento/);
});
caso('salário, conta e meta mudados depois não alteram o mês fechado', DEZ, app => {
  abreFech(app); app.clica('#fechar'); const p = app.T.P(), antes = app.calc('2026-12');
  p.fixos[0].valor = 1300; p.poupPct = 20; p.rendas = [{ desde: '0000-00', valor: 7000 }]; const c = app.calc('2026-12');
  assert.deepEqual([c.estimado, c.meta, c.poupado], [antes.estimado, antes.meta, antes.poupado]);
});
caso('faltou para a meta: a compensação é uma sugestão e a pessoa escolhe quanto', DEZ, async (app, reabrir) => {
  abreFech(app); app.poe('#fReal', '300,00'); assert.equal(app.$('#fComp').value, '200,00'); app.poe('#fComp', '120,00'); app.clica('#fechar'); app = await reabrir();
  assert.equal(app.calc('2027-01').comp, 120); assert.equal(app.calc('2027-01').meta, 620); assert.equal(app.calc('2027-02').comp, 0);
});
caso('faltou para a meta: sem compensar, o mês seguinte não muda', DEZ, async (app, reabrir) => {
  abreFech(app); app.poe('#fReal', '300,00'); const r = app.$('[name=dec][value=reserva]'); r.checked = true; r.dispatchEvent(new app.w.Event('change')); app.clica('#fechar'); app = await reabrir();
  assert.equal(app.calc('2027-01').comp, 0); assert.equal(app.T.P().fech['2026-12'].deficit, 200);
});
caso('mês no vermelho: o fechamento registra o que saiu da reserva', { perfil: { reserva: 1000 }, itens: [{ data: '2026-12-05', desc: 'Conserto', valor: 5400, emerg: true }] }, async (app, reabrir) => {
  abreFech(app); app.poe('[data-mot="outros"]', 'imprev'); app.clica('#fechar'); app = await reabrir();
  assert.equal(app.calc('2026-12').poupado, -400); assert.equal(app.T.reservaAtual(), 600);
});
caso('reabrir desfaz o registro do fechamento, e fechar de novo não soma duas vezes', DEZ, async (app, reabrir) => {
  abreFech(app); app.clica('#fechar'); app.clica('#reabrir'); assert.equal(app.T.reservaAtual(), 1000); app.clica('#toast button'); assert.equal(app.T.reservaAtual(), 4900);
  app.clica('#reabrir'); app.T.ir('fechamento:2026-12'); app.clica('#fechar'); app = await reabrir(); assert.equal(app.T.reservaAtual(), 4900);
});
caso('adiar uma conta no fechamento muda a estimativa e o mês seguinte', DEZ, app => {
  abreFech(app); app.clica('[data-fst="adiou"]'); assert.equal(app.$('#fReal').value, '4.900,00'); app.clica('#fechar'); assert.equal(app.calc('2027-01').fixos, 2000);
});

/* ---------- conversão dos dados antigos ---------- */
const ANTIGO = { perfil: { fixasV: 1, reserva: 1000, movObj: 300, fixos: [AGUA, ALUGUEL, { id: 'fc', nome: 'Energia', valor: 180 }], objetivos: [{ ...VIAGEM, guardado: 300 }], fech: { '2026-10': { meta: 500, poupado: 700, deficit: 0, decisao: 'ok', meses: 0, motivos: {}, em: '2026-11-01' }, '2026-11': { meta: 500, poupado: 200, deficit: 300, decisao: 'compensar', meses: 3, motivos: {}, em: '2026-12-01' } } },
  itens: [{ data: '2026-12-05', desc: 'Pix água', valor: 22.44, fixa: 'Água', total: 72.44 }, { data: '2026-12-06', desc: 'Aluguel (diferença)', valor: 100, fixa: 'Aluguel', total: 1100 }, { data: '2026-12-07', desc: 'Energia (diferença)', valor: 0, fixa: 'Energia', total: 17.75 }, { data: '2026-12-08', desc: 'Mercado', valor: 300 }] };
caso('conversão: copia a planilha, guarda o valor pago e mantém reserva, objetivos e fechamentos', ANTIGO, async (app, reabrir) => {
  for (let k = 0; k < 2; k++) {
    assert.equal(app.plan.copias.length, 1); assert.equal(app.plan.copias[0].find(f => f.nome === 'Lançamentos').v[1][17], 72.44, 'a cópia tem os dados de antes');
    assert.deepEqual(app.itens().map(i => [i.desc, i.valor, i.total]).sort(), [['Aluguel', 1100, undefined], ['Energia', 197.75, undefined], ['Mercado', 300, undefined], ['Pix água', 72.44, undefined]].sort());
    assert.equal(app.calc('2026-12').fixos, 1370.19); assert.equal(app.calc('2026-11').fixos, 1230); assert.equal(prev(app, '2026-11', 'Água').estado, 'pagou');
    assert.equal(app.T.reservaAtual(), 1600); assert.equal(app.T.guardadoEm(app.T.P().objetivos[0]), 300);
    assert.equal(app.calc('2026-11').poupado, 200); assert.equal(app.calc('2027-01').comp, 100);
    app = await reabrir();
  }
});
caso('reabrir um fechamento antigo não deixa o valor em dobro na reserva', ANTIGO, app => {
  app.T.ir('fechamento:2026-11'); app.clica('#reabrir'); assert.equal(app.T.reservaAtual(), 1400); app.poe('#fReal', '200,00'); app.clica('#fechar'); assert.equal(app.T.reservaAtual(), 1600);
});
test('sem a cópia de segurança, nada é convertido', async () => {
  let app = await abrir({ perfil: { fixos: [AGUA] }, itens: [{ data: '2026-12-05', desc: 'Pix', valor: 22.44, fixa: 'Água' }] });
  app.plan.poe('Lançamentos', 'i0', 17, 72.44); app.plan.poe('Config', 'Versão das contas fixas', 1, 1); app.plan.semCopia = true;
  const antes = JSON.stringify(app.plan.linhas('Lançamentos')); app = await app.reabrir();
  assert.match(app.texto('#root'), /Não consegui/); assert.equal(JSON.stringify(app.plan.linhas('Lançamentos')), antes); app.fechar();
});

/* ---------- planilha e telas ---------- */
caso('o que é salvo volta igual ao abrir de novo', {
  perfil: { fixos: [{ ...AGUA, cartao: true }], anuais: [{ id: 'a', nome: 'IPVA', valor: 1200, mes: 1, modo: 'mes' }], objetivos: [{ ...VIAGEM, guardado: 10 }], dividas: [{ id: 'd', nome: 'Empréstimo', tipo: 'emprestimo', saldo: 500, parcela: 50, cet: 2.5 }], rendas: [{ desde: '0000-00', valor: 4000 }, { desde: '2027-01', valor: 5000 }], separados: ['2026-12'] },
  itens: [{ data: '2026-12-31', valor: 12.34, forma: 'cc', motcc: 'comod', emerg: true, conf: true, ref: 'b:9', parc: { g: 'g', i: 1, n: 2 } }, { data: '2026-12-30', tipo: 'g', valor: 50, dest: 'o', cat: '' }, { data: '2026-12-30', tipo: 'u', valor: 5, cat: '' }, { data: '2026-12-30', valor: 5, fixa: 'Dívida: Empréstimo' }]
}, async (app, reabrir) => {
  app.T.ir('metas'); app.clica('#mSalvar'); app = await reabrir();
  const foto = a => JSON.stringify([a.itens(), a.T.P()]), antes = foto(app); app.T.ir('metas'); app.clica('#mSalvar');
  app = await reabrir(); assert.equal(foto(app), antes); assert.equal(app.itens().find(i => i.tipo === 'g').dest, 'o');
});
caso('todas as telas abrem com todos os tipos de dado', { perfil: { ...ANTIGO.perfil, anuais: [{ id: 'a', nome: 'IPVA', valor: 1200, mes: 1 }], dividas: [{ id: 'd', nome: 'Empréstimo', tipo: 'emprestimo', saldo: 500, parcela: 50, cet: 2.5 }] }, itens: [...ANTIGO.itens, { data: '2027-01-04', tipo: 'c', valor: 6000 }, { data: '2027-01-05', tipo: 'g', valor: 50, cat: '' }] }, app => {
  for (const ym of ['2026-11', '2026-12', '2027-01', '2027-02']) for (const v of ['inicio', 'lancamentos', 'cartao', 'planejar', 'fechamento', 'ano', 'relatorios', 'patrimonio', 'metas', 'guia', 'links']) {
    app.T.S.ym = ym; app.T.S.lTab = ym === '2027-01' ? 'r' : 'd'; app.T.ir(v); assert.ok(app.texto('#main').length > 50, v); assert.doesNotMatch(app.texto('#main'), /undefined|NaN|\[object/, v + ' ' + ym);
  }
});

/* ---------- tema e layout ---------- */
caso('tema e layout são independentes e voltam iguais da planilha', { perfil: { fixos: [ALUGUEL] } }, async (app, reabrir) => {
  const raiz = a => { const d = a.w.document.documentElement.dataset; return d.tema + d.layout; };
  assert.equal(raiz(app), 'AP');
  app.clica('[data-op="tema"] [data-v="G"]'); assert.equal(raiz(app), 'GP'); app.clica('[data-op="layout"] [data-v="M"]'); assert.equal(raiz(app), 'GM');
  app = await reabrir(); assert.equal(raiz(app), 'GM');
  app.clica('[data-op="tema"] [data-v="C"]'); assert.equal(raiz(app), 'CM'); app.clica('[data-op="layout"] [data-v="P"]'); app = await reabrir(); assert.equal(raiz(app), 'CP');
});
caso('o Início minimalista mostra os mesmos valores e registra a poupança', { perfil: { fixos: [ALUGUEL], teto: 500 }, itens: [{ data: '2027-01-03', valor: 300, forma: 'cc' }] }, app => {
  app.T.ir('inicio'); const padrao = app.texto('#bigV');
  app.T.P().layout = 'M'; app.T.render(); const c = app.calc('2027-01'), brl = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  assert.equal(app.texto('#bigV'), padrao); assert.match(padrao, /\d/);
  for (const v of [c.fixos, c.cartao, c.margem, c.restante]) assert.ok(app.texto('#main').includes(brl(v)), brl(v));
  app.clica('#jaSep'); assert.ok(!app.$('#folha').classList.contains('hide') || !app.$('#rapido').classList.contains('hide'));
});

/* ---------- segurar um botão da barra inferior ---------- */
const tempo = ms => new Promise(r => setTimeout(r, ms));
const dedo = (app, el, tipo, x = 0) => { const e = new app.w.MouseEvent(tipo, { bubbles: true, cancelable: true, clientX: x, clientY: 0, button: 0 }); Object.assign(e, { pointerId: 1 }); Object.defineProperty(e, 'isPrimary', { value: true }); el.dispatchEvent(e); };
const segura = async (app, k) => { const b = app.$(`[data-dock="${k}"]`); dedo(app, b, 'pointerdown'); await tempo(460); dedo(app, b, 'pointerup'); b.click(); return [...app.w.document.querySelectorAll('#dial .pills button')]; };
caso('segurar abre as opções do botão sem trocar de tela, e o toque continua trocando', { perfil: { fixos: [ALUGUEL] } }, async app => {
  app.w.document.elementFromPoint = () => null; const aberto = () => !app.$('#dial').matches('.hide,.saindo');
  app.T.ir('inicio');
  for (const [k, n] of [['inicio', 'Trocar o mês'], ['lancamentos', 'Buscar'], ['+', 'Despesa'], ['cartao', 'Gasto no cartão'], ['planejar', 'Objetivos']]) {
    const l = await segura(app, k); assert.equal(l.length, 3); assert.equal(l[0].textContent.trim(), n); assert.ok(aberto(), k); assert.equal(app.T.S.view, 'inicio'); app.clica('#dial'); assert.ok(!aberto()); await tempo(420);
  }
  app.clica('[data-dock="cartao"]'); assert.equal(app.T.S.view, 'cartao');
  const b = app.$('[data-dock="planejar"]'); dedo(app, b, 'pointerdown'); dedo(app, b, 'pointermove', 40); await tempo(460); assert.ok(!aberto());
});
caso('cada opção da barra inferior leva ao lugar certo', { perfil: { fixos: [ALUGUEL], objetivos: [VIAGEM] } }, async app => {
  app.w.document.elementFromPoint = () => null; const S = app.T.S, vai = async (k, i) => { (await segura(app, k))[i].click(); await tempo(420); }, folha = () => app.texto('#folha h2');
  await vai('inicio', 0); assert.equal(folha(), 'Escolha o mês'); await vai('inicio', 1); assert.match(folha(), /^Avisos/); await vai('inicio', 2); assert.equal(S.view, 'fechamento');
  await vai('lancamentos', 0); assert.equal(app.w.document.activeElement.id, 'lBusca'); await vai('lancamentos', 1); assert.ok(app.$('#sec-previsoes')); await vai('lancamentos', 2); assert.equal(app.$('#iOrig .on').dataset.io, 'extrato');
  await vai('cartao', 0); assert.equal(S.hot.rap.forma, 'cc'); await vai('cartao', 1); assert.equal(S.sub.cartao, 'usar'); await vai('cartao', 2); assert.equal(app.$('#iOrig .on').dataset.io, 'fatura');
  await vai('planejar', 0); assert.equal(S.sub.planejar, 'objetivos'); await vai('planejar', 1); assert.equal(S.sub.planejar, 'reserva'); await vai('planejar', 2); assert.equal(S.view + S.sub.metas, 'metasfixos');
});
caso('segurar, deslizar até a opção e soltar escolhe com um gesto só', { perfil: { fixos: [ALUGUEL] } }, async app => {
  const b = app.$('[data-dock="planejar"]'); dedo(app, b, 'pointerdown'); await tempo(460);
  const alvo = app.w.document.querySelectorAll('#dial .pills button')[1]; app.w.document.elementFromPoint = () => alvo;
  dedo(app, b, 'pointermove', 5); assert.ok(alvo.classList.contains('alvo')); dedo(app, b, 'pointerup', 5); assert.equal(app.T.S.sub.planejar, 'reserva');
});

/* ---------- tela de trás parada com algo aberto por cima ---------- */
// true: o app deixou o gesto passar; false: segurou
const desliza = (app, el, dy) => { let e; for (const [tipo, y] of [['touchstart', 300], ['touchmove', 300 - dy]]) { e = new app.w.Event(tipo, { bubbles: true, cancelable: true }); e.touches = [{ clientX: 100, clientY: y }]; el.dispatchEvent(e); } return !e.defaultPrevented; };
// o navegador simulado não mede nem aplica a folha de estilo: a altura e a rolagem vêm do teste
const altura = (el, tudo, vis) => { el.style.overflowY = 'auto'; Object.defineProperty(el, 'scrollHeight', { value: tudo, configurable: true }); Object.defineProperty(el, 'clientHeight', { value: vis, configurable: true }); };
caso('com avisos, mês, atalhos ou menu abertos, deslizar não rola a tela de trás', { perfil: { fixos: [ALUGUEL] } }, async app => {
  const $ = app.$, solta = () => desliza(app, $('#main'), 50); app.w.innerWidth = 390;
  app.T.ir('inicio'); assert.ok(solta());
  for (const b of ['#bAvisos', '#bMes']) {
    app.clica(b); const p = $('#folha .in'), h = $('#folha h2'); altura(p, 500, 500); assert.ok(!desliza(app, $('#folha'), 50)); assert.ok(!desliza(app, h, 50), b);
    altura(p, 900, 500); p.scrollTop = 0; assert.ok(desliza(app, h, 50)); assert.ok(!desliza(app, h, -50)); p.scrollTop = 400; assert.ok(!desliza(app, h, 50)); assert.ok(desliza(app, h, -50));
    app.clica('#folha [data-fx]'); await tempo(380); assert.ok(solta());
  }
  app.clica('[data-dock="+"]'); assert.ok(!desliza(app, $('#dial'), 50)); app.clica('#dial'); await tempo(320); assert.ok(solta());
  app.clica('#tgl'); const m = $('#menu .in'); altura(m, 900, 500); assert.ok(!desliza(app, $('#veu'), 50)); assert.ok(desliza(app, m, 50)); assert.ok(!desliza(app, m, -50));
  app.clica('#veu'); assert.ok(solta());
});
/* ---------- verde e vermelho ---------- */
const VERDE = extra => ({ perfil: { fixos: [ALUGUEL], ...extra }, itens: [{ data: '2027-01-05', valor: 50 }] });
caso('o aviso de retorno muda de cor: certo, apagado e falta algo', VERDE(), app => {
  app.T.ir('planejar:objetivos'); app.clica('#oAdd'); assert.ok(app.$('#oNome').classList.contains('erro'));
  app.poe('#oNome', 'Curso'); assert.ok(!app.$('#oNome').classList.contains('erro'));
  app.poe('#oValor', '100,00'); app.clica('#oAdd'); assert.ok(app.$('#toast .ti.bom'));
  app.T.excluir(app.itens()[0].id); assert.ok(app.$('#toast .ti.fora')); app.clica('#toast button'); assert.equal(app.itens().length, 1);
  app.T.ir('planejar:anuais'); app.poe('#aNome', 'IPVA'); app.poe('#aValor', '10,00'); app.clica('#aAdd'); assert.ok(app.$('#toast .ti.ruim'));
});
caso('guardar mais do que a meta fica verde, não vermelho', VERDE({ reserva: 90000, resMeses: 6, objetivos: [{ id: 'a', nome: 'Curso', valor: 100, prazo: '2027-12', guardado: 150 }] }), app => {
  app.T.ir('planejar:objetivos');
  for (const s of ['reserva', 'objetivos']) { assert.ok(app.$(`#sec-${s} .bar i.bom`), s); assert.ok(!app.$(`#sec-${s} .bar i.over`), s); }
});
caso('Início: dentro do limite em verde, acima em vermelho', VERDE(), app => {
  app.T.ir('inicio'); assert.ok(app.$('#bigV.pos')); assert.ok(app.$('.alerts li.bom')); assert.ok(app.$('.row .t span.pos'));
  app.T.lancar({ tipo: 'd', desc: 'TV', valor: 9000, data: '2027-01-06', cat: 'outros', forma: 'pix' }); app.T.render();
  assert.ok(app.$('#bigV.neg')); assert.ok(!app.$('.alerts li.bom')); assert.ok(app.$('.row .t span.neg')); assert.ok(app.$('.badge:not(.calmo)'));
});
