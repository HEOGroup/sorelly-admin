// Teste dos COMPROVANTES PELA DIREÇÃO (Marcus, 07/12/2026). Dados INVENTADOS, sem banco. Roda: node scripts/testar-comprovantes-direcao.mjs
// Usa a peça de verdade (domain/comprovantes-direcao.js): adicionar, substituir, retirar, revisado, original preservado, histórico, revisão e a trava do servidor.
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const C = await jiti.import("@/apps/montagem/domain/comprovantes-direcao");
const { ehMarcus } = await jiti.import("@/apps/montagem/domain/correcao-valor");
let ok = 0, falhou = 0;
const t = (nome, cond) => { if (cond) ok++; else { falhou++; console.log("FALHOU: " + nome); } };
const A = { nome: "a.jpg", url: "data:image/jpeg;base64,AAAA" }, B = { nome: "b.pdf", url: "data:application/pdf;base64,BBBB" }, X = { nome: "x.jpg", url: "data:image/jpeg;base64,XXXX" };
const lanc = () => ({ id: "LFT1", conferido: true, finalizado: true, linhas: [
  { tipo: "pagamento", forma: "pix", valor: 100, partes: [{ descricao: "Sicredi 34", valor: 100, ok: true, comprovante: X }] },
  { tipo: "brinde", forma: "", valor: 380, partes: [{ descricao: "Pontual", valor: 380, ok: true, comprovante: null }] },
  { tipo: "pagamento", isento: true, valor: 0, partes: [] }] });
const por = "Marcus Hess";

// 1. adicionar sem comprovante (caso Mayara: brinde conferido sem arquivo)
let r = C.aplicarComprovante(lanc(), { i: 1, j: 0, acao: "adicionar", comp: A, por, ts: 1 });
const p1 = r.lf.linhas[1].partes[0];
t("adiciona sem comprovante", r.ok && p1.comprovante.url === A.url);
t("original = null preservado", p1.compOriginal === null);
t("não muda valor, ok, conferido", p1.valor === 380 && p1.ok === true && r.lf.conferido === true && r.lf.linhas[1].valor === 380);
t("confirmado = sinaliza revisão", r.revisar && !!p1.compRevisar);
t("histórico registrado", p1.compHist.length === 1 && p1.compHist[0].acao === "adicionado" && p1.compHist[0].por === por);
// 2. adicionar com comprovante = vira extra
r = C.aplicarComprovante(r.lf, { i: 1, j: 0, acao: "adicionar", comp: B, por, ts: 2 });
t("segundo arquivo vira extra", r.lf.linhas[1].partes[0].extras.length === 1 && C.arquivosDaParte(r.lf.linhas[1].partes[0]).length === 2);
// 3. substituir NÃO exige motivo (08/12/2026, Marcus): o histórico guarda o texto automático
{ const s0 = C.aplicarComprovante(r.lf, { i: 1, j: 0, acao: "substituir", alvo: 0, comp: X, por }); t("substituir sem motivo grava com histórico automático", s0.ok && /dire/.test(s0.lf.linhas[1].partes[0].compHist.slice(-1)[0].motivo)); }
r = C.aplicarComprovante(r.lf, { i: 1, j: 0, acao: "substituir", alvo: 0, comp: X, motivo: "arquivo errado", por, ts: 3 });
const p3 = r.lf.linhas[1].partes[0];
t("substitui o principal", p3.comprovante.url === X.url && p3.compHist[2].de.url === A.url);
t("original continua o mesmo", p3.compOriginal === null);
// 4. retirar
r = C.aplicarComprovante(r.lf, { i: 1, j: 0, acao: "remover", alvo: 0, motivo: "repetido", por, ts: 4 });
const p4 = r.lf.linhas[1].partes[0];
t("retira e o extra sobe", p4.comprovante.url === B.url && !p4.extras);
t("arquivo retirado fica no histórico", p4.compHist[3].acao === "removido" && p4.compHist[3].de.url === X.url);
// 5. original guardado quando já havia arquivo
let r5 = C.aplicarComprovante(lanc(), { i: 0, j: 0, acao: "remover", alvo: 0, motivo: "não é deste pagamento", por, ts: 5 });
t("original preservado", r5.lf.linhas[0].partes[0].compOriginal.url === X.url && r5.lf.linhas[0].partes[0].comprovante === null);
// 6. revisado limpa a marca, sem mexer no arquivo
let r6 = C.aplicarComprovante(r5.lf, { i: 0, j: 0, acao: "revisado", motivo: "conferido com extrato", por, ts: 6 });
t("revisado tira a marca", r6.ok && !r6.lf.linhas[0].partes[0].compRevisar && r6.lf.linhas[0].partes[0].compHist.length === 2);
// 7. não confirmado = sem revisão
const nc = lanc(); nc.conferido = false; nc.linhas[1].partes[0].ok = false;
t("pendente não sinaliza revisão", !C.aplicarComprovante(nc, { i: 1, j: 0, acao: "adicionar", comp: A, por }).revisar);
// 8. linha isenta fora; partes listadas
t("isenta fora da lista", C.partesDoLanc(lanc()).length === 2 && C.partesDoLanc(lanc(), [1]).length === 1);
// 9. trava do servidor
const g = { lf_LFT1: r.lf }, velho = lanc();
let novo = { lf_LFT1: JSON.parse(JSON.stringify(velho)) }; novo.lf_LFT1.linhas[1].partes[0].ok = false;
let n = C.protegerComprovantes(g, novo, false);
t("tela velha não apaga histórico nem arquivo", n === 1 && novo.lf_LFT1.linhas[1].partes[0].compHist.length === 4 && novo.lf_LFT1.linhas[1].partes[0].comprovante.url === B.url);
t("outros campos da tela velha seguem", novo.lf_LFT1.linhas[1].partes[0].ok === false);
novo = { lf_LFT1: lanc() }; novo.lf_LFT1.linhas[0].partes[0].compHist = [{ acao: "adicionado" }];
t("histórico falso de tela é retirado", C.protegerComprovantes({ lf_LFT1: lanc() }, novo, false) === 1 && !novo.lf_LFT1.linhas[0].partes[0].compHist);
novo = { lf_LFT1: lanc() }; novo.lf_LFT1.linhas[0].partes[0].comprovante = A;
t("parte sem histórico segue o fluxo normal", C.protegerComprovantes({ lf_LFT1: lanc() }, novo, false) === 0 && novo.lf_LFT1.linhas[0].partes[0].comprovante.url === A.url);
novo = { lf_LFT1: lanc() };
t("rota da direção passa", C.protegerComprovantes(g, novo, true) === 0);
// 10. permissão pelo ID oficial
t("só o Marcus (16)", ehMarcus({ pessoaId: 16 }) && !ehMarcus({ pessoaId: 44 }) && !ehMarcus({ pessoaId: "17" }) && !ehMarcus(null));
console.log(ok + " ok, " + falhou + " falha(s)"); process.exit(falhou ? 1 : 0);
