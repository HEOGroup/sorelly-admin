// MEDIÇÃO DA SINCRONIZAÇÃO DO PIX ENTRE REPRESENTANTE E FINANCEIRO (20/12/2026). Dados INVENTADOS, nenhum servidor ligado, nenhum banco real.
// Uso (dentro da pasta do projeto):
//   node scripts/medir-sincronizacao-pix.mjs                       mede o código da pasta
//   BASE=<pasta com lib/sync-modulos.js e lib/api.js antigos> node scripts/medir-sincronizacao-pix.mjs      mede a versão anterior, com a mesma carga
//   AMOSTRAS=100 (padrão) · SEMENTE=20261220 (padrão)
// Três aparelhos, cada um com o seu login: representante (celular), Financeiro (Direcionar aberto) e segundo operador (direção, Direcionar aberto).
// Marcos de cada amostra: T0 clique · T1 o envio sai do aparelho · T3 o banco grava · T4 quem clicou recebe o "gravado" · T6 a outra tela mostra.
// T0 a T6 são OBSERVADOS no relógio do arnês. O atraso da rede e o custo do servidor são MODELO (estimativa) e estão impressos no começo do relatório.
// NÚMERO DE ARNÊS NÃO É RESULTADO DA VERCEL: serve para comparar antes e depois com a mesma carga e para achar a origem da espera.
import { MODO, PERFIS, CUSTO, banco, semear, semearCadastro, kitDaRep, criarConta, abrirAparelho, ate, avancar, agora, resumo, commits, trafego, acoes, ve, PESSOA_DIRECAO, errosDoRelogio, avisosDoServidor, servidor } from "./lib/arnes-sync-pix.mjs";

const N = Math.max(1, Number(process.env.AMOSTRAS) || 100), SEMENTE = Number(process.env.SEMENTE) || 20261220, LIMITE = 30000;
semear(SEMENTE);
let sorte = SEMENTE; const acaso = () => { sorte = (sorte * 1664525 + 1013904223) >>> 0; return sorte / 4294967296; }, entre = (a, b) => a + (b - a) * acaso();
const ms = (v) => (v == null ? "—" : Math.round(v) + " ms"), linha = (...cs) => console.log(cs.join(" | "));
const media = (v) => { const x = v.filter((y) => y != null); return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null; };

semearCadastro();
const rep = await criarConta({ repCod: "AA", nome: "Rep Teste" }), fin = await criarConta({ setores: ["financeiro"], nome: "Financeiro Um" }), dir = await criarConta({ perfil: "ADMIN", pessoaId: PESSOA_DIRECAO, nome: "Direção" });

async function cenario(titulo, opc) {
  banco.itens.rpo = {};   // cada cenário começa com a representante sem kit aberto
  const n = opc.n, R = await abrirAparelho({ nome: "representante", login: rep, modulos: ["pag"], perfilRede: opc.redeRep }), F = await abrirAparelho({ nome: "financeiro", login: fin, modulos: ["cp", "sc", "px", "pf", "pag"] }), D = await abrirAparelho({ nome: "segundo operador", login: dir, modulos: ["cp", "sc", "px", "pf", "pag"] });
  await avancar(4000);
  const fecha = [F.telaDirecionar(), D.telaDirecionar(), R.telaRepAcerto(() => R.kitAtual)];
  await avancar(6000);
  const eventos = { solicitar: { de: "representante", para: {} }, direcionar: { de: "financeiro", para: {} }, comprovante: { de: "representante", para: {} }, confirmar: { de: "segundo operador", para: {} } };
  const partes = {}, falhas = [];
  // uma amostra: age no aparelho `ator`, espera aparecer em cada tela de `telas` ({nome: condição})
  async function medir(ev, ator, agir, chave, telas) {
    const t0 = agora(), nPut = ator.amb.pedidos.length; agir();
    const visto = {}, nomes = Object.keys(telas);
    await ate(() => { nomes.forEach((k) => { if (visto[k] == null && telas[k]()) visto[k] = agora(); }); return nomes.every((k) => visto[k] != null); }, LIMITE);
    const put = ator.amb.pedidos.slice(nPut).find((p) => p.metodo === "PUT"), grava = commits("pag", t0).find((c) => c.chaves.indexOf(chave) >= 0);
    nomes.forEach((k) => { const o = (eventos[ev].para[k] = eventos[ev].para[k] || { t: [], fora: 0 }); if (visto[k] == null) { o.fora++; falhas.push(ev + " → " + k); } else o.t.push(visto[k] - t0); });
    const p = (partes[ev] = partes[ev] || { sai: [], grava: [], volta: [], depois: [] });
    p.sai.push(put ? put.t0 - t0 : null); p.grava.push(put && grava ? grava.t - put.t0 : null); p.volta.push(put && put.tFim ? put.tFim - t0 : null);
    nomes.forEach((k) => { if (visto[k] != null && grava) p.depois.push(visto[k] - grava.t); });
  }
  const tIni = agora();
  for (let i = 1; i <= n; i++) {
    const kit = opc.prefixo + "K" + i, pid = opc.prefixo.toLowerCase() + "p" + i, valor = 100 + i;
    kitDaRep(kit); if (i > 3) delete banco.itens.rpo["k_" + opc.prefixo + "K" + (i - 3)];   // a representante tem poucos kits abertos de cada vez
    R.kitAtual = kit; R.pids = [pid]; R.desenhar();
    await avancar(entre(opc.pausa[0], opc.pausa[1]));
    await medir("solicitar", R, () => acoes.pedir(R, kit, pid, valor), "dp_r" + pid, { financeiro: () => ve.pedidoNaFila(F, pid), "segundo operador": () => ve.pedidoNaFila(D, pid) });
    await avancar(entre(opc.pausa[0], opc.pausa[1]));
    await medir("direcionar", F, () => acoes.direcionar(F, pid, valor, "Financeiro Um"), "dp_r" + pid, { representante: () => ve.contaNaRep(R, kit, pid), "segundo operador": () => ve.direcionado(D, pid) });
    await avancar(entre(opc.pausa[0], opc.pausa[1]));
    await medir("comprovante", R, () => acoes.comprovante(R, kit, pid, i), "lf_LFR_P" + kit, { financeiro: () => ve.comprovante(F, kit), "segundo operador": () => ve.comprovante(D, kit) });
    await avancar(entre(opc.pausa[0], opc.pausa[1]));
    await medir("confirmar", D, () => acoes.confirmar(D, kit, "Direção"), "lf_LFR_P" + kit, { representante: () => ve.pagoNaRep(R, kit, pid), financeiro: () => ve.confirmado(F, kit) });
  }
  const tFim = agora();
  console.log("\n" + titulo);
  console.log("  amostras por evento: " + n + " · pausa entre eventos: " + opc.pausa[0] / 1000 + " a " + opc.pausa[1] / 1000 + " s (sorteada) · limite por amostra: " + LIMITE / 1000 + " s (acima disso conta como SEM ATUALIZAÇÃO, fora das medidas)");
  linha("  evento", "de", "para", "n", "sem atualização", "até 1 s", "p50", "p95", "pior");
  const porSentido = {};
  Object.keys(eventos).forEach((ev) => Object.keys(eventos[ev].para).forEach((k) => { const o = eventos[ev].para[k], r = resumo(o.t);
    linha("  " + ev, eventos[ev].de, k, r.n, o.fora, r.n ? r.ate1s.toFixed(1) + " %" : "—", ms(r.p50), ms(r.p95), ms(r.pior));
    const s = eventos[ev].de === "representante" ? "representante → Financeiro" : k === "representante" ? "Financeiro → representante" : "Financeiro → outro operador"; (porSentido[s] = porSentido[s] || { t: [], fora: 0 }); porSentido[s].t.push(...o.t); porSentido[s].fora += o.fora; }));
  console.log("  por sentido (todos os eventos do sentido juntos):");
  Object.keys(porSentido).forEach((s) => { const r = resumo(porSentido[s].t); linha("  " + s, "n " + r.n, "sem atualização " + porSentido[s].fora, "até 1 s " + (r.n ? r.ate1s.toFixed(1) + " %" : "—"), "p50 " + ms(r.p50), "p95 " + ms(r.p95), "pior " + ms(r.pior)); });
  console.log("  de onde vem a espera (médias): T0→T1 espera para enviar · T1→T3 envio até gravar · T3→T6 da gravação até aparecer na outra tela · T0→T4 quem clicou recebe o gravado");
  Object.keys(partes).forEach((ev) => { const p = partes[ev]; linha("  " + ev, "T0→T1 " + ms(media(p.sai)), "T1→T3 " + ms(media(p.grava)), "T3→T6 " + ms(media(p.depois)), "T0→T4 " + ms(media(p.volta))); });
  console.log("  tráfego por aparelho neste cenário (" + Math.round((tFim - tIni) / 60000) + " min de relógio):");
  [R, F, D].forEach((T) => { const tr = trafego(T, tIni, tFim); linha("  " + T.nome, tr.porMinuto + " requisições/min", tr.kbPorMinuto + " KB/min", "leituras " + tr.leituras, "envios " + tr.envios, "falhas " + tr.falhas); });
  // parado: telas abertas, ninguém mexe (5 minutos)
  R.pids = []; R.desenhar(); await avancar(20000);
  const p0 = agora(); await avancar(300000); const p1 = agora();
  console.log("  parado (5 min, Direcionar aberto nos dois computadores, representante sem pagamento pendente):");
  [R, F, D].forEach((T) => { const tr = trafego(T, p0, p1); linha("  " + T.nome, tr.porMinuto + " requisições/min", tr.kbPorMinuto + " KB/min"); });
  if (opc.retomada) await retomada(R, F, opc);
  fecha.forEach((f) => f());
  await avancar(1000);
  return { eventos, porSentido, falhas };
}

// aba em segundo plano e retorno: quanto tempo depois de VOLTAR a tela mostra o que mudou enquanto estava escondida
async function retomada(R, F, opc) {
  const tF = [], tR = []; let foraF = 0, foraR = 0;
  for (let i = 1; i <= opc.retomada; i++) {
    const kit = opc.prefixo + "V" + i, pid = opc.prefixo.toLowerCase() + "v" + i; kitDaRep(kit); R.kitAtual = kit; R.pids = [pid]; R.desenhar();
    F.esconder(); await avancar(entre(40000, 90000));
    acoes.pedir(R, kit, pid, 50 + i); await avancar(entre(5000, 15000));
    let t0 = agora(); F.mostrar(); if (await ate(() => ve.pedidoNaFila(F, pid), LIMITE)) tF.push(agora() - t0); else foraF++;
    await avancar(3000); R.esconder(); await avancar(entre(20000, 60000));
    acoes.direcionar(F, pid, 50 + i, "Financeiro Um"); await avancar(entre(5000, 15000));
    t0 = agora(); R.mostrar(); if (await ate(() => ve.contaNaRep(R, kit, pid), LIMITE)) tR.push(agora() - t0); else foraR++;
    await avancar(3000);
  }
  const a = resumo(tF), b = resumo(tR);
  console.log("  aba em segundo plano e retorno (tempo contado a partir de VOLTAR para a tela):");
  linha("  Financeiro volta e vê o pedido feito enquanto estava fora", "n " + a.n, "sem atualização " + foraF, "até 1 s " + a.ate1s.toFixed(1) + " %", "p50 " + ms(a.p50), "p95 " + ms(a.p95), "pior " + ms(a.pior));
  linha("  representante volta e vê a conta enviada enquanto estava fora", "n " + b.n, "sem atualização " + foraR, "até 1 s " + b.ate1s.toFixed(1) + " %", "p50 " + ms(b.p50), "p95 " + ms(b.p95), "pior " + ms(b.pior));
}

console.log("MEDIÇÃO DA SINCRONIZAÇÃO DO PIX · versão medida: " + (MODO === "base" ? "ANTERIOR (base)" : "ATUAL (pasta)") + " · semente " + SEMENTE);
console.log("ARNÊS, NÃO É A VERCEL. Relógio virtual; cliente e servidor de verdade (sincronização, rotas /api/estado, travas da gravação); banco e rede de mentira; dados inventados.");
console.log("MODELO (ESTIMADO, não medido): rede do computador " + PERFIS.escritorio.ida.join("–") + " ms por trecho · celular 4G bom " + PERFIS.celular.ida.join("–") + " ms por trecho · celular 4G fraco " + PERFIS.celularRuim.ida.join("–") + " ms por trecho · entrada da função " + CUSTO.funcao + " ms · cada consulta ao banco " + CUSTO.consulta + " ms.");
console.log("OBSERVADO no arnês: T0 (clique), T1 (envio sai), T3 (banco grava), T4 (resposta do envio), T6 (a outra tela mostra). O tempo de desenhar a tela no navegador NÃO entra (o arnês não desenha).");
const a = await cenario("CENÁRIO 1 · conexão saudável, aba ativa (meta: maioria até 1 s e p95 até 2 s por sentido)", { n: N, prefixo: "A", redeRep: PERFIS.celular, pausa: [20000, 40000], retomada: Math.min(30, N) });
const b = await cenario("CENÁRIO 2 · celular da representante com 4G fraco (fora da meta; medido à parte)", { n: Math.min(30, N), prefixo: "B", redeRep: PERFIS.celularRuim, pausa: [20000, 40000] });
console.log("\nMETA no cenário 1 (por sentido): " + Object.keys(a.porSentido).map((s) => { const r = resumo(a.porSentido[s].t), ok = r.n > 0 && !a.porSentido[s].fora && r.ate1s > 50 && r.p95 <= 2000; return s + ": " + (ok ? "BATE" : "NÃO BATE") + " (até 1 s " + r.ate1s.toFixed(1) + " %, p95 " + ms(r.p95) + ", sem atualização " + a.porSentido[s].fora + ")"; }).join(" · "));
console.log("consultas ao banco de mentira: " + banco.consultas + " · requisições: " + servidor.pedidos.length + " · consultas que o arnês não conhece: " + banco.desconhecidas.size + " · erros de execução: " + errosDoRelogio().length + " · chamadas para fora barradas: " + servidor.saidas.length);
if (banco.desconhecidas.size) [...banco.desconhecidas].forEach((q) => console.log("  consulta desconhecida: " + q));
if (errosDoRelogio().length) errosDoRelogio().slice(0, 5).forEach((e) => console.log("  erro: " + ((e && e.stack) || e)));
if (process.env.VER_AVISOS) avisosDoServidor.slice(0, 20).forEach((x) => console.log("  servidor: " + x));
process.exit(0);
