// Teste da trava "comprovante que chegou não some" (07/12/2026, P0 comprovantes). Só memória: nada é gravado.
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-comprovante-recebido.mjs  ·  Saída: "COMPROVANTE RECEBIDO OK n/n" e código 0; falha = código 1.
import { protegerComprovanteRecebido } from "@/apps/montagem/domain/comprovantes-direcao";
let ok = 0, falhas = 0;
const conf = (nome, cond) => { if (cond) ok++; else { falhas++; console.log("FALHOU:", nome); } };
const C = { nome: "foto.jpeg", url: "/api/arquivo/ar_" + "a".repeat(32) + ".jpg" }, C2 = { nome: "outra.jpeg", url: "/api/arquivo/ar_" + "b".repeat(32) + ".jpg" };
const clone = (o) => JSON.parse(JSON.stringify(o));
// caso Camila: a representante gravou o comprovante; o Direcionar grava a cópia antiga (comprovante null) com a conta escolhida
const gDp = { id: "rpX", pid: "pX", status: "fila", comprovante: { nome: C.nome }, comprovanteEm: 111 };
const gLf = { id: "LFR_PU1", linhas: [{ pid: "pX", valor: 93, partes: [{ ok: false, valor: 93, descricao: "", comprovante: C }] }] };
let g = { dp_rpX: gDp, lf_LFR_PU1: gLf };
let n = { dp_rpX: Object.assign(clone(gDp), { status: "direcionado", comprovante: null, confirmadoPor: "Marcus" }), lf_LFR_PU1: { id: "LFR_PU1", linhas: [{ pid: "pX", valor: 93, partes: [{ ok: false, valor: 93, descricao: "Safra 34", comprovante: null }] }] } };
let r = protegerComprovanteRecebido(g, n, false);
conf("Camila: pedido mantém o comprovante", n.dp_rpX.comprovante && n.dp_rpX.comprovante.nome === C.nome && n.dp_rpX.comprovanteEm === 111);
conf("Camila: pedido fica com a direção do Financeiro", n.dp_rpX.status === "direcionado" && n.dp_rpX.confirmadoPor === "Marcus");
conf("Camila: lançamento mantém o arquivo", n.lf_LFR_PU1.linhas[0].partes[0].comprovante.url === C.url);
conf("Camila: conta e ok do Financeiro ficam", n.lf_LFR_PU1.linhas[0].partes[0].descricao === "Safra 34" && n.lf_LFR_PU1.linhas[0].partes[0].ok === false);
conf("Camila: 2 itens protegidos", r === 2);
// Financeiro dividiu o pagamento em duas contas: o comprovante vale para as duas partes deste pagamento
n = { lf_LFR_PU1: { id: "LFR_PU1", linhas: [{ pid: "pX", valor: 93, partes: [{ ok: false, valor: 50, comprovante: null }, { ok: false, valor: 43 }] }] } };
protegerComprovanteRecebido({ lf_LFR_PU1: gLf }, n, false);
conf("dividido: o arquivo volta para UMA parte só (não replica)", n.lf_LFR_PU1.linhas[0].partes.filter((p) => p.comprovante && p.comprovante.url === C.url).length === 1);
// arquivo novo no lugar do antigo: vale o novo
n = { dp_rpX: Object.assign(clone(gDp), { comprovante: { nome: C2.nome } }), lf_LFR_PU1: { id: "LFR_PU1", linhas: [{ pid: "pX", valor: 93, partes: [{ ok: false, valor: 93, comprovante: C2 }] }] } };
r = protegerComprovanteRecebido({ dp_rpX: gDp, lf_LFR_PU1: gLf }, n, false);
conf("troca por arquivo novo passa", r === 0 && n.dp_rpX.comprovante.nome === C2.nome && n.lf_LFR_PU1.linhas[0].partes[0].comprovante.nome === C2.nome);
// a própria representante (rep-pag) ou a rota da direção podem tirar
n = { dp_rpX: Object.assign(clone(gDp), { comprovante: null }), lf_LFR_PU1: { id: "LFR_PU1", linhas: [{ pid: "pX", valor: 93, partes: [{ ok: false, valor: 93, comprovante: null }] }] } };
r = protegerComprovanteRecebido({ dp_rpX: gDp, lf_LFR_PU1: gLf }, n, true);
conf("permitido: tira o comprovante", r === 0 && n.dp_rpX.comprovante === null && n.lf_LFR_PU1.linhas[0].partes[0].comprovante === null);
// outra linha (outro pid) nunca recebe o arquivo de um pagamento
n = { lf_LFR_PU1: { id: "LFR_PU1", linhas: [{ pid: "pY", valor: 93, partes: [{ ok: false, valor: 93, comprovante: null }] }] } };
protegerComprovanteRecebido({ lf_LFR_PU1: gLf }, n, false);
conf("outro pagamento (pid) não recebe o arquivo", n.lf_LFR_PU1.linhas[0].partes[0].comprovante === null);
// sem comprovante guardado: nada muda; pedido novo: nada muda
n = { dp_rpZ: { id: "rpZ", comprovante: null } }; r = protegerComprovanteRecebido({}, n, false); conf("pedido novo: nada muda", r === 0 && n.dp_rpZ.comprovante === null);
// atendimento interno (lf_LFI): mesma trava, linha casa por posição + tipo, forma e valor
const gI = { id: "LFI1", linhas: [{ tipo: "pagamento", forma: "pix", valor: 1345.2, partes: [{ ok: false, valor: 1000, comprovante: C }, { ok: false, valor: 345.2, comprovante: C2 }] }, { tipo: "brinde", forma: "", valor: 14, partes: [{ ok: false, valor: 14, comprovante: null }] }] };
n = { lf_LFI1: clone(gI) }; n.lf_LFI1.linhas[0].partes.forEach((p) => { p.comprovante = null; p.ok = true; });
r = protegerComprovanteRecebido({ lf_LFI1: gI }, n, false);
conf("interno: tela velha não apaga os 2 arquivos", r === 1 && n.lf_LFI1.linhas[0].partes[0].comprovante.nome === C.nome && n.lf_LFI1.linhas[0].partes[1].comprovante.nome === C2.nome && n.lf_LFI1.linhas[0].partes[0].ok === true);
conf("interno: cada parte com o SEU arquivo (sem cruzar)", n.lf_LFI1.linhas[0].partes[1].comprovante.nome !== C.nome && n.lf_LFI1.linhas[1].partes[0].comprovante === null);
n = { lf_LFI1: clone(gI) }; n.lf_LFI1.linhas[0] = { tipo: "pagamento", forma: "pix", valor: 1500, partes: [{ ok: false, valor: 1500, comprovante: null }] };
r = protegerComprovanteRecebido({ lf_LFI1: gI }, n, false);
conf("interno: pagamento trocado (outro valor) não herda arquivo", r === 0 && n.lf_LFI1.linhas[0].partes[0].comprovante === null);
n = { lf_LFI1: clone(gI) }; n.lf_LFI1.linhas[0].partes = [{ ok: false, valor: 1000, comprovante: null }, { ok: false, valor: 200, comprovante: null }, { ok: false, valor: 145.2, comprovante: null }];
protegerComprovanteRecebido({ lf_LFI1: gI }, n, false);
const usados = n.lf_LFI1.linhas[0].partes.map((p) => (p.comprovante ? p.comprovante.nome : "-"));
conf("interno redividido: C na parte de mesmo valor, C2 uma vez, nada repetido", usados[0] === C.nome && usados.filter((x) => x === C2.nome).length === 1 && usados.filter((x) => x === C.nome).length === 1);
// comprovante removido ({nome:""}) não conta como comprovante
n = { dp_rpX: Object.assign(clone(gDp), { comprovante: null }) }; r = protegerComprovanteRecebido({ dp_rpX: Object.assign(clone(gDp), { comprovante: { nome: "" } }) }, n, false);
conf("{nome:''} = sem comprovante", r === 0 && n.dp_rpX.comprovante === null);
const total = ok + falhas;
if (falhas) { console.log("COMPROVANTE RECEBIDO FALHOU " + falhas + "/" + total); process.exit(1); }
console.log("COMPROVANTE RECEBIDO OK " + ok + "/" + total); process.exit(0);
