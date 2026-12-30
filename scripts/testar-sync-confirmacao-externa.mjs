// CONFIRMAÇÃO FEITA POR OUTRA SESSÃO APARECE NA TELA ABERTA, SEM RECARREGAR (29/12/2026). Dados INVENTADOS, nenhum servidor ligado, nenhum banco real.
// Uso (dentro da pasta do projeto):  node scripts/testar-sync-confirmacao-externa.mjs
//   BASE=<pasta com lib/sync-modulos.js e lib/api.js antigos> node scripts/testar-sync-confirmacao-externa.mjs     roda os MESMOS testes contra a versão anterior do cliente
// Defeito de origem: um robô confirmou um pagamento direto no banco; a tela do Direcionar aberta em outra sessão perguntou "tenho a versão N", recebeu "igual" e manteve o acerto em Conferência
// até a página ser recarregada. Causa: a tela tinha guardado como SUA uma versão que não era dela:
//   (b) envio que o servidor não gravou (nada mudou) e que voltou com a versão atual do módulo, já com a gravação de outra sessão;
//   (c) envio no ambiente de simulação, que responde "versão + 1" e desfaz a gravação: a gravação de verdade seguinte recebe esse mesmo número.
// Duas "sessões" em cada cenário: a tela do Financeiro (cliente de verdade: lib/sync-modulos.js + reducer) e quem grava por fora (direto no banco de mentira, com histórico, como o servidor grava).
import { MODO, banco, semear, semearCadastro, criarConta, abrirAparelho, ate, avancar, agora, errosDoRelogio, servidor } from "./lib/arnes-sync-pix.mjs";

semear(11);
let ok = 0, falha = 0; const falhas = [];
const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  ok    " + nome); } else { falha++; falhas.push(nome); console.log("  FALHA " + nome + (extra === undefined ? "" : "  → " + (typeof extra === "string" ? extra : JSON.stringify(extra)))); } };
const copia = (v) => JSON.parse(JSON.stringify(v));
const lfTeste = (id) => ({ id, internoId: "I" + id, nome: "Cliente " + id, por: "Atendente Teste", enviadoTs: 1, nota: "", linhas: [{ tipo: "pagamento", forma: "pix", valor: 10, partes: [{ valor: 10, descricao: "Banco Teste 34", comprovante: { nome: "comp-" + id + ".jpg" } }] }] });
const confirmado = (lf) => Object.assign({}, lf, { conferido: true, finalizado: true, finalizadoTs: 5, linhas: lf.linhas.map((q) => Object.assign({}, q, { partes: q.partes.map((p) => Object.assign({}, p, { ok: true })) })) });
// quem grava por fora (robô, script autorizado, outra sessão): muda a chave, sobe a versão e registra o histórico, igual a src/server/estado-modulo.js
const gravarPorFora = (chaves) => { const m = banco.modulos.pag; m.conteudo = Object.assign({}, m.conteudo, copia(chaves)); m.versao++; m.em = new Date(agora()).toISOString(); banco.log.push({ modulo: "pag", versao: m.versao, dados: copia(chaves) }); banco.eventos.push({ tipo: "commit", modulo: "pag", versao: m.versao, chaves: Object.keys(chaves), por: "robô de teste", t: agora() }); return m.versao; };
// seleção derivada que a tela desenha: em qual bloco cada pagamento está (a mesma leitura do campo `conferido` que a tela do Direcionar usa para Confirmados)
const blocos = (T) => { const o = { conferencia: [], confirmados: [] }; (T.s.lancFin || []).forEach((l) => { if (/^LFX/.test(l.id)) (l.conferido ? o.confirmados : o.conferencia).push(l.id); }); o.conferencia.sort(); o.confirmados.sort(); return o; };
const nota = (T, id) => { const x = (T.s.lancFin || []).find((z) => z.id === id); return x ? x.nota : undefined; };
const anotar = (T, id, txt) => T.d({ type: "FIN_ETAPA", id, patch: { nota: txt } });

semearCadastro();
const IDS = ["LFX1", "LFX2", "LFX3", "LFX4", "LFX5", "LFX6", "LFX7"];
IDS.forEach((id) => { banco.modulos.pag.conteudo["lf_" + id] = lfTeste(id); });
const contaFin = await criarConta({ setores: ["financeiro"], nome: "Financeiro Um" });
const abrirFin = () => abrirAparelho({ nome: "financeiro", login: contaFin, modulos: ["cp", "sc", "px", "pf", "pag"] });
const fechar = async (...ts) => { ts.forEach((T) => T.fechar()); servidor.interceptar = null; await avancar(50); };
const pag = (k) => banco.modulos.pag.conteudo[k];

const cenarios = [];
const cenario = (n, titulo, fn) => cenarios.push({ n, titulo, fn });

cenario(1, "tela parada no Direcionar: a confirmação gravada por fora aparece sozinha", async () => {
  const F = await abrirFin(); await avancar(3000); F.telaDirecionar(); await avancar(3000);
  const tela0 = F.s, abertura = F.amb.pedidos.length;
  t("(controle) antes da gravação o pagamento está em Conferência", blocos(F).conferencia.indexOf("LFX1") >= 0 && blocos(F).confirmados.length === 0, blocos(F));
  const t0 = agora(); gravarPorFora({ lf_LFX1: confirmado(pag("lf_LFX1")) });
  const viu = await ate(() => blocos(F).confirmados.indexOf("LFX1") >= 0, 15000);
  t("o pagamento passa para Confirmados sem recarregar a página (até 3 s)", viu && agora() - t0 <= 3000, viu ? Math.round(agora() - t0) + " ms" : "não apareceu em 15 s");
  t("os outros pagamentos continuam em Conferência, com o mesmo objeto na memória (nada foi relido à toa)", blocos(F).conferencia.length === IDS.length - 1 && F.s.lancFin.find((l) => l.id === "LFX2") === tela0.lancFin.find((l) => l.id === "LFX2"), blocos(F));
  const maior = Math.max.apply(null, F.amb.pedidos.slice(abertura).map((p) => p.desce || 0));
  t("a tela leu só a diferença (nenhuma resposta acima de 4 KB)", maior < 4096, maior + " bytes");
  await fechar(F);
});

cenario(2, "a tela está editando outro pagamento quando a confirmação chega: as duas mudanças ficam", async () => {
  const F = await abrirFin(); await avancar(3000); F.telaDirecionar(); await avancar(3000);
  anotar(F, "LFX3", "anotação da tela"); gravarPorFora({ lf_LFX2: confirmado(pag("lf_LFX2")) });
  const viu = await ate(() => blocos(F).confirmados.indexOf("LFX2") >= 0 && pag("lf_LFX3").nota === "anotação da tela", 15000);
  t("a confirmação de fora aparece e a anotação da tela chega ao banco", viu, { blocos: blocos(F), banco: pag("lf_LFX3").nota });
  await avancar(3000);
  t("a anotação da tela não foi desfeita pela leitura", nota(F, "LFX3") === "anotação da tela" && pag("lf_LFX2").conferido === true, { tela: nota(F, "LFX3") });
  t("nada ficou pendente de envio", F.estado("pag").pendente === false, F.estado("pag"));
  await fechar(F);
});

cenario(3, "envio que o servidor não gravou volta com a versão de OUTRA sessão: a tela lê essa gravação", async () => {
  const F = await abrirFin(); await avancar(3000); F.telaDirecionar(); await avancar(3000);
  // enquanto o envio da tela está no servidor, a confirmação é gravada por fora; o servidor responde "nada a gravar" com a versão atual do módulo, que já é a da outra sessão
  let uma = true, t0 = 0; F.amb.rede.regra = (p) => (uma && p.metodo === "PUT" && p.caminho === "/estado/pag" ? (uma = false, { resposta: () => { t0 = agora(); gravarPorFora({ lf_LFX5: confirmado(pag("lf_LFX5")) }); return { ok: true, versao: banco.modulos.pag.versao, semGravar: true }; } }) : null);
  anotar(F, "LFX4", "igual ao que o servidor já tem"); await ate(() => t0 > 0, 5000);
  const viu = await ate(() => blocos(F).confirmados.indexOf("LFX5") >= 0, 15000);
  t("a confirmação gravada durante o envio aparece (até 4 s)", viu && agora() - t0 <= 4000, viu ? Math.round(agora() - t0) + " ms" : "não apareceu em 15 s");
  await fechar(F);
});

cenario(4, "ambiente de simulação: a versão devolvida pelo envio simulado nunca vira a versão da tela", async () => {
  const F = await abrirFin(); await avancar(3000); F.telaDirecionar(); await avancar(3000);
  // simulação: o servidor responde "versão + 1", avisa que foi simulado e NÃO grava
  let envio = null; F.amb.rede.regra = (p) => (p.metodo === "PUT" && p.caminho === "/estado/pag" ? (envio = p, { resposta: () => ({ ok: true, versao: banco.modulos.pag.versao + 1, simulado: true }) }) : null);
  const vAntes = banco.modulos.pag.versao;
  anotar(F, "LFX6", "só na simulação");
  await ate(() => !!(envio && envio.tFim), 5000);
  t("(controle) o envio simulado não gravou nada", banco.modulos.pag.versao === vAntes && pag("lf_LFX6").nota === "", { versao: banco.modulos.pag.versao });
  // a gravação de verdade seguinte recebe exatamente o número que a simulação devolveu
  const t0 = agora(), vReal = gravarPorFora({ lf_LFX7: confirmado(pag("lf_LFX7")) });
  t("(controle) a gravação de verdade recebeu o mesmo número da resposta simulada", vReal === vAntes + 1, vReal);
  const viu = await ate(() => blocos(F).confirmados.indexOf("LFX7") >= 0, 15000);
  t("a confirmação de verdade aparece na tela sem recarregar (até 4 s)", viu && agora() - t0 <= 4000, viu ? Math.round(agora() - t0) + " ms" : "não apareceu em 15 s");
  const n0 = F.amb.pedidos.length; await avancar(20000);
  const leituras = F.amb.pedidos.slice(n0).filter((p) => p.metodo === "GET"), kb = leituras.reduce((s, p) => s + (p.desce || 0), 0) / 1024;
  t("depois disso a tela volta a ler só a diferença (média abaixo de 1 KB por leitura)", leituras.length > 0 && kb / leituras.length < 1, (kb / Math.max(1, leituras.length)).toFixed(2) + " KB em " + leituras.length + " leituras");
  await fechar(F);
});

console.log("CONFIRMAÇÃO POR OUTRA SESSÃO SEM RECARREGAR · versão testada: " + (MODO === "base" ? "ANTERIOR (base)" : "ATUAL (pasta)"));
for (const c of cenarios) {
  console.log(c.n + ") " + c.titulo);
  try { await c.fn(); } catch (e) { falha++; falhas.push(c.n + ") erro no cenário"); console.log("  FALHA erro no cenário: " + ((e && e.stack) || e).toString().split("\n").slice(0, 4).join(" | ")); servidor.interceptar = null; }
}
if (errosDoRelogio().length) { falha++; console.log("FALHA erros de execução no arnês: " + errosDoRelogio().length); errosDoRelogio().slice(0, 3).forEach((e) => console.log("  " + ((e && e.stack) || e).toString().split("\n").slice(0, 3).join(" | "))); }
console.log("\n" + ok + " ok, " + falha + " falha" + (falha === 1 ? "" : "s") + (falha ? " · " + falhas.join(" · ") : ""));
process.exit(falha ? 1 : 0);
