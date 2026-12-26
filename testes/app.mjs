// Abre o app de verdade (as telas e as contas) num navegador simulado, com a planilha de mentira por trás.
import { JSDOM, VirtualConsole } from 'jsdom';
import { appsScript, google, ler } from './planilhas.mjs';

export const HOJE = '2027-01-08';
const DE_DENTRO = 'S,P,calc,mudouFech,reservaAtual,lancar,excluir,monta,interpretar,todosItens,consertaFixas,abrirEditar,abrirImportar,abrirRapido,lerSantanderFaturaPDF,render,ir,avisos';

function troca(html, de, para) {
  if (html.split(de).length !== 2) throw new Error('O app mudou: não achei ' + de);
  return html.replace(de, () => para);
}
async function ate(cond, oque) {
  for (let k = 0; k < 400; k++) { if (cond()) return; await new Promise(r => setTimeout(r, 5)); }
  throw new Error('Demorou demais: ' + oque);
}
// versao: 'instalavel' (app/, o que grava direto no Google) ou 'planilha' (apps-script/). plan reaproveita a planilha de outra abertura.
export async function abrir({ versao = 'instalavel', perfil, itens = [], hoje = HOJE, plan } = {}) {
  const pwa = versao === 'instalavel', erros = [], vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (!/not implemented/i.test(e.message)) erros.push(e.detail?.message || e.message); });
  plan = plan || (pwa ? google() : appsScript());
  let html = ler(pwa ? 'app/index.html' : 'apps-script/Index.html');
  if (pwa) {
    html = html.replace(/<script src="(config|google)\.js[^"]*"><\/script>/g, (_, f) => `<script>${ler(`app/${f}.js`)}</script>`);
    html = troca(html, '\nCF.iniciar({', `\nwindow.T={${DE_DENTRO}};\nCF.iniciar({`);
  } else html = troca(html, '\nboot();\n', `\nwindow.T={${DE_DENTRO},naFila:()=>pendentes};\nboot();\n`);
  const dom = new JSDOM(html, {
    url: 'https://app.exemplo/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      const base = new Date(hoje + 'T12:00:00').getTime() - Date.now();
      w.eval(`{const D=Date;window.Date=class extends D{constructor(...a){a.length?super(...a):super(D.now()+${base})}static now(){return D.now()+${base}}}}`);
      w.matchMedia = q => ({ matches: /reduced-motion/.test(q), addEventListener() {}, removeEventListener() {} });
      w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {};
      if (pwa) {
        w.fetch = plan.fetch;
        w.localStorage.setItem('cf.token', JSON.stringify({ valor: 'x', vence: Date.now() + base + 36e5 }));
        if (plan.usada) w.localStorage.setItem('cf.plan', '"plan1"');
      } else {
        const cria = (ok, err) => new Proxy({}, { get: (_, k) => k === 'withSuccessHandler' ? f => cria(f, err) : k === 'withFailureHandler' ? f => cria(ok, f) : (...a) => {
          setTimeout(() => { let r; try { r = plan.chama(k, ...a); } catch (e) { erros.push(e.message); return err && err(e); } ok && ok(r); }, 0); } });
        w.google = { script: { get run() { return cria(); }, url: { getLocation() {} } } };
      }
    }
  });
  const w = dom.window, T = () => w.T;
  plan.usada = true;
  const salvo = () => ate(() => pwa ? !w.localStorage.getItem('cf.fila') : !w.T.naFila(), 'a gravação na planilha');
  await ate(() => T()?.S.mode === 'planilha' || erros.length, 'o app abrir');
  const app = {
    w, T: w.T, plan, erros, salvo, $: s => w.document.querySelector(s), texto: s => w.document.querySelector(s)?.textContent || '',
    clica: s => { const e = w.document.querySelector(s); if (!e) throw new Error('Não achei na tela: ' + s); e.click(); },
    // preenche como a pessoa: muda o valor e avisa a tela
    poe: (s, v) => { const e = w.document.querySelector(s); if (!e) throw new Error('Não achei na tela: ' + s); e.value = v; for (const t of ['input', 'change']) e.dispatchEvent(new w.Event(t, { bubbles: true })); },
    itens: () => JSON.parse(JSON.stringify(w.T.todosItens())), calc: ym => w.T.calc(ym),
    // fecha e abre de novo, lendo tudo da planilha
    async reabrir() { await salvo(); app.fechar(); return abrir({ versao, hoje, plan }); },
    fechar: () => w.close()
  };
  if (!perfil) return app;
  // grava os dados do teste na planilha e abre do jeito que a pessoa abriria
  const S = w.T.S, base = { id: 'eu', nome: 'Pessoa', renda: 5000, poupPct: 10, reserva: 1000, teto: 0, criado: '2026-10-01', catsV: 2, fixasV: 1, pausa: 0, fech: {}, rendas: [], anuais: [], objetivos: [], dividas: [], espera: [], separados: [], patrim: {},
    cats: [{ id: 'alim', nome: 'Alimentação', pct: 50, tipo: 'ess' }, { id: 'outros', nome: 'Outros', pct: 50, tipo: 'qv' }], fixos: [] };
  const p = { ...base, ...perfil }, L = itens.map((i, k) => ({ id: 'i' + k, tipo: 'd', desc: 'Compra ' + k, forma: 'pix', cat: 'outros', catNome: 'Outros', ...i }));
  if (pwa) { S.mode = 'planilha'; w.CF.gravar('salvarPerfil', [p]); if (L.length) w.CF.gravar('adicionar', [L]); }
  else { plan.chama('salvarPerfil', p); plan.chama('adicionar', L); }
  return app.reabrir();
}
