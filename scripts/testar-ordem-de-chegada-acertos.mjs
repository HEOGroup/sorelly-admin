// DIRECIONAR · ORDEM DE CHEGADA (22/12/2026, Lucas: links já confirmados voltavam para Conferência). Dados INVENTADOS, sem banco real.
// Os acertos das representantes (rpf) e os lançamentos (pag) chegam em pedidos separados. Quando o acerto chegava antes, a tela criava uma cópia sem confirmação de um pagamento que já existia.
// Usa o cliente (lib/sync-modulos.js + reducer) e a rota /api/estado de verdade, com rede e relógio virtuais (scripts/lib/arnes-sync-pix.mjs).
//   node scripts/testar-ordem-de-chegada-acertos.mjs
import fs from "node:fs";
import { banco, semear, semearCadastro, semearModulo, criarConta, abrirAparelho, avancar, ate, servidor, FIX } from "./lib/arnes-sync-pix.mjs";
semear(11); let ok = 0, falha = 0; const t = (n, c, x) => { if (c) { ok++; console.log("  ok    " + n); } else { falha++; console.log("  FALHA " + n + (x === undefined ? "" : "  → " + JSON.stringify(x))); } };
semearCadastro();
const lf = (kit, ac, valor) => ({ id: "LFR_P" + kit, origem: "rep", pedidoRep: kit, kitId: kit, repAcertoId: ac, nome: "Revendedora " + kit, por: FIX.rep, enviadoTs: 1799990000000, finalizado: true, etapaComprovantes: true, conferido: true,
  linhas: [{ tipo: "pagamento", pid: "p" + kit, forma: "link", valor, enviada: true, partes: [{ descricao: "Link", valor, comprovante: "https://teste.invalid/c.jpg", ok: true }] }] });
semearModulo("pag", { lf_LFR_PK1: lf("K1", "AC1", 284), lf_LFR_PK2: lf("K2", "AC2", 128) }, 1);
const acerto = (id, kit, valor) => ({ id, tipo: "acerto", kitId: kit, rev: "Revendedora " + kit, rep: FIX.rep, repCod: FIX.repCod, data: "2026-12-20", hora: "10:00", vendaBruta: valor * 2, pagamentos: [{ pid: "p" + kit, forma: "link", valor, descricao: "Link" }] });
const acertos = [acerto("AC1", "K1", 284), acerto("AC2", "K2", 128), acerto("AC3", "K3", 77)];   // o AC3 não tem pedido: a cópia dele é a única que deve nascer
const conta = await criarConta({ perfil: "diretoria", setores: ["diretoria"], nome: "Direção" });
const bancoAntes = JSON.stringify(banco.modulos.pag.conteudo);
// abre a tela como o App.js: o efeito roda quando a lista de acertos muda. jeito "antigo" = sem esperar
const abrir = async (nome, jeito, atrasoPag, atrasoAcertos, regra) => {
  let lidas = 0;   // a regra entra antes de abrir: a primeira leitura sai na abertura
  servidor.interceptar = regra || ((p) => (p.metodo === "GET" && /pag/.test(decodeURIComponent(p.caminho)) && ++lidas === 1 ? { atrasoVolta: atrasoPag } : null));
  const T = await abrirAparelho({ nome, login: conta, modulos: ["cp", "sc", "px", "agend", "pag"] }); let visto, parar;
  T.sincs = 0; const sinc = () => { T.sincs++; T.d({ type: "FIN_REP_SYNC" }); };
  const efeito = () => { if (T.s.acertosConsignado === visto) return; visto = T.s.acertosConsignado; if (parar) { parar(); parar = null; } if (jeito === "antigo") sinc(); else parar = T.sm.quandoCarregar("pag", sinc) || null; };
  T.aoDesenhar.push(efeito);
  T.dentro(() => setTimeout(() => T.mudar((s) => Object.assign({}, s, { acertosConsignado: acertos })), atrasoAcertos));
  return T;
};
const lfs = (T) => T.s.lancFin.map((x) => x.id).sort().join();
const CERTO = "LFR_AC3,LFR_PK1,LFR_PK2";
{ const T = await abrir("antigo", "antigo", 4000, 500); await avancar(9000); t("o jeito antigo repete o defeito (cópias LFR_AC1 e LFR_AC2)", /LFR_AC1/.test(lfs(T)) && /LFR_AC2/.test(lfs(T)), lfs(T)); T.fechar(); banco.modulos.pag.conteudo = JSON.parse(bancoAntes); await avancar(50); }
{ const T = await abrir("acertos primeiro", "novo", 4000, 500); await avancar(2500); t("acertos primeiro: enquanto espera, nenhuma cópia", T.sincs === 0 && !T.s.lancFin.length, lfs(T)); await avancar(7000);
  t("acertos primeiro: só o acerto sem pedido ganha lançamento", lfs(T) === CERTO, lfs(T)); t("acertos primeiro: ligou uma vez só", T.sincs === 1, T.sincs);
  t("acertos primeiro: os links seguem confirmados", T.s.lancFin.filter((x) => /_P/.test(x.id)).every((x) => x.linhas[0].partes[0].ok && x.linhas[0].partes[0].comprovante)); T.fechar(); banco.modulos.pag.conteudo = JSON.parse(bancoAntes); await avancar(50); }
{ const T = await abrir("lançamentos primeiro", "novo", 0, 4000); await avancar(9000); t("lançamentos primeiro: mesmo resultado", lfs(T) === CERTO, lfs(T));
  T.mudar((s) => Object.assign({}, s, { acertosConsignado: acertos.concat(acerto("AC4", "K4", 50)) })); await avancar(3000); t("acerto novo com a tela aberta entra na hora, como antes", /LFR_AC4/.test(lfs(T)), lfs(T)); T.fechar(); banco.modulos.pag.conteudo = JSON.parse(bancoAntes); await avancar(50); }
{ let n = 0; const T = await abrir("leitura falha", "novo", 0, 300, (p) => (p.metodo === "GET" && /pag/.test(decodeURIComponent(p.caminho)) && ++n === 1 ? { erro: "rede" } : null)); await avancar(3000);
  t("lançamentos falharam: nenhuma cópia nasce", !T.s.lancFin.length, lfs(T)); T.dentro(() => T.sm.recarregarModulos(["pag"])); await ate(() => T.estado("pag").pronto, 20000); await avancar(3000); t("depois de ler de novo, o resultado é o certo", lfs(T) === CERTO, lfs(T)); T.fechar(); await avancar(50); }
{ const T = await abrirAparelho({ nome: "sem o módulo", login: conta, modulos: ["cp"] }); let n = 0; T.dentro(() => T.sm.quandoCarregar("pag", () => n++)); t("conta que não lê lançamentos: roda na hora, como antes", n === 1, n); T.fechar(); }
{ const T = await abrirAparelho({ nome: "sem login", modulos: ["pag"] }); let n = 0; T.dentro(() => T.sm.quandoCarregar("pag", () => n++)); t("sem login: roda na hora, como antes", n === 1, n); T.fechar(); }
t("o App usa a espera", /quandoCarregar\("pag", function\(\)\{ d\(\{type:"FIN_REP_SYNC"\}\); \}\)/.test(fs.readFileSync("src/apps/montagem/App.js", "utf8")));
console.log(`ordem de chegada dos acertos: ${ok} ok, ${falha} falha(s)`); process.exit(falha ? 1 : 0);
