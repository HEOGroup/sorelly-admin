// TESTES DAS LISTAS FINANCEIRAS (23/12/2026): uma tela desatualizada nunca apaga nem troca lançamento de outra pessoa (lib/lista-segura.js, src/server/listas-seguras.js).
// Tela, reducer, rota e gravação de verdade (scripts/lib/arnes-sync-pix.mjs), banco e rede de mentira, dados INVENTADOS.
// Uso (na pasta do projeto): node scripts/testar-listas-seguras.mjs        SO=1,3 roda só esses
// O mesmo arquivo roda numa cópia do código anterior: lá os cenários marcados [defeito] têm de FALHAR.
import { banco, semear, semearModulo, semearCadastro, criarConta, abrirAparelho, avancar, ate, servidor, errosDoRelogio, PESSOA_DIRECAO } from "./lib/arnes-sync-pix.mjs";
import fs from "node:fs";

semear(Number(process.env.SEMENTE) || 23);
let ok = 0, falha = 0; const falhas = [];
const t = (nome, cond, extra) => { if (cond) { ok++; console.log("  ok    " + nome); } else { falha++; falhas.push(nome); console.log("  FALHA " + nome + (extra === undefined ? "" : "  → " + JSON.stringify(extra))); } };
const SO = process.env.SO ? process.env.SO.split(",").map(Number) : null, novo = fs.existsSync("src/apps/montagem/lib/lista-segura.js");
const cent = (l) => l.reduce((s, x) => s + Math.round(x.valor * 100), 0);
const MES = "2026-12";
const passada = (id, rev, valor, extra) => Object.assign({ id, data: MES + "-05", rev, valor, band: "VISA", parc: "1x", maq: "Getnet" }, extra);
const lanc = (id, rev, valor, extra) => Object.assign({ id, chave: "1|2026-12-31", fornId: 1, mes: MES, limite: "2026-12-31", data: MES + "-10", revendedora: rev, valor, conta: "Banco", arqNome: "", arqTipo: "", arqData: "", chavePix: "", conferido: false, conferidoEm: "" }, extra);
function pfBase() {   // 653 e 654 repetidos, como no caso real
  return { fornecedores: [{ id: 1, nome: "Fornecedor Teste", ciclo: { tipo: "mensal", dia: 31 }, ativo: true }], acertos: {}, pagamentos: [{ id: 1, data: MES + "-01", desc: "x", conta: "y", valor: 5, fornId: 1 }], tokensAcerto: {}, mqBaixas: [], mqDist: {}, ptSaldoIni: 0, ptBoleto: {}, ptAberto: {}, mqFornId: 1,
    pedidos: [{ id: 1, fornId: 1, numero: "10", data: MES + "-01", total: 5000, nfTipo: "sem", comNF: 0, semNF: 5000, cnpj: "Sem NF", nfNum: "", parcelas: [{ forma: "pix_revendedora", venc: "2026-12-31", valor: 5000, conta: "—", status: "Pendente" }] }],
    lancamentos: [lanc(1, "Pessoa Um", 100), lanc(2, "Pessoa Dois", 200), lanc(3, "Pessoa Tres", 300)],
    mqPassadas: [passada(650, "Cartao A", 10), passada(653, "Cartao B", 20), passada(653, "Cartao C", 30), passada(654, "Cartao D", 40), passada(654, "Cartao E", 50)],
    mqFech: { [MES]: { bruto: 150, liquido: 140, parcelas: 2 } }, seq: { L: 4, F: 2, P: 2, Pg: 2, mqP: 655, mqB: 1 } };
}
const semRepetidos = () => { const p = pfBase(); p.mqPassadas = [passada(650, "Cartao A", 10), passada(651, "Cartao B", 20)]; p.mqFech = {}; return p; };
const ffBase = () => ({ personas: [{ id: "p1", nome: "Pessoa" }], pix: [{ id: "x1", personaId: "p1", data: MES + "-01", valor: 10, origem: "a" }, { id: "x2", personaId: "p1", data: MES + "-02", valor: 20, origem: "b" }], repasses: [], dividas: [], hist: [] });
semearCadastro(); semearModulo("ff", ffBase(), 1);
const contas = []; for (const n of ["Conta A", "Conta B"]) contas.push(await criarConta({ perfil: "ADMIN", pessoaId: contas.length ? 77 : PESSOA_DIRECAO, nome: n }));
const abrir = async (nome, i) => { const T = await abrirAparelho({ nome, login: contas[i || 0], modulos: ["pag", "pf", "ff"] }); if (T.sm.registrarAcao) { const d0 = T.d; T.d = (a) => { T.dentro(() => T.sm.registrarAcao(a)); return d0(a); }; } return T; };
const zerar = (pf) => { banco.modulos.pf = { conteudo: JSON.parse(JSON.stringify(pf)), versao: 100, em: null }; banco.modulos.ff = { conteudo: ffBase(), versao: 100, em: null }; banco.modulos.pag = { conteudo: {}, versao: 100, em: null }; banco.log.length = 0; };
const pfB = () => banco.modulos.pf.conteudo, ffB = () => banco.modulos.ff.conteudo;
const ler = (T, m) => T.dentro(() => T.sm.recarregarModulos([m || "pf"]));
const fecha = async (...ts) => { ts.forEach((T) => T.fechar()); await avancar(50); };
const cartao = (T, rev, valor) => T.d({ type: "PF", op: "mq_passada_add", data: MES + "-23", rev, valor, band: "VISA", parc: "1x", maq: "Getnet" });
const pixN = (T, rev, valor) => T.d({ type: "PF", op: "lanc_add", chave: "1|2026-12-31", data: MES + "-23", revendedora: rev, valor, conta: "Banco" });
const de = (l, rev, c) => l.filter((x) => (x[c || "rev"]) === rev);
// o que não gravou: aviso comum (antes) ou painel fixo (components/aviso-gravacao.js)
const naoGravou = (T) => T.avisos.some((x) => /NÃO/.test(x.txt)) || !!(T.sm.situacaoGravacao && T.sm.situacaoGravacao().recusas.length);
const auditoria = () => banco.log.filter((l) => l.modulo === "pf:auditoria").map((l) => l.dados);
const lfCartao = (n) => ({ id: "LFT" + n, internoId: "I" + n, nome: "Cartao Auto " + n, origem: "", enviadoTs: 1798000000000 + n, data: MES + "-23", linhas: [{ tipo: "pagamento", forma: "credito", auto: "Maquininha única: já pago", valor: 60 + n, data: MES + "-23", parcelas: 1, partes: [{ valor: 60 + n, descricao: "Getnet", band: "VISA", parc: "1x", ok: true }] }] });
// tela antiga: a requisição que ela manda, sem a impressão dos itens
const { assinar } = await import("jiti").then(({ createJiti }) => createJiti(process.cwd() + "/x.js", { alias: { "@": process.cwd() + "/src" }, interopDefault: true }).import("@/server/http"));
async function putCru(T, modulo, corpo) { let r; T.dentro(() => { fetch("https://arnes.invalid/api/estado/" + modulo, { method: "PUT", headers: { authorization: "Bearer " + T.amb.guarda.sorelly_token, "x-sorelly-build": "2026-11-09" }, body: JSON.stringify(corpo) }).then(async (x) => { r = { status: x.status, j: await x.json() }; }); }); await ate(() => !!r, 5000); return r; }
void assinar;

const cenarios = [];
const c = (n, titulo, fn) => cenarios.push({ n, titulo, fn });

c(1, "[defeito] lista com números repetidos: tela atrasada inclui cartão e não apaga o dos outros", async () => {
  zerar(pfBase()); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000);
  cartao(A, "Novo da A", 661.7); await avancar(3000); cartao(B, "Novo da B", 704.6); await avancar(4000);
  t("o cartão da primeira continua no banco", de(pfB().mqPassadas, "Novo da A").length === 1, pfB().mqPassadas.map((x) => x.id + " " + x.rev));
  t("o cartão da segunda também entrou", de(pfB().mqPassadas, "Novo da B").length === 1);
  t("os 5 antigos estão intactos, inclusive os de número repetido", pfB().mqPassadas.length === 7 && cent(pfB().mqPassadas) === 15000 + 66170 + 70460, cent(pfB().mqPassadas));
  t("os números novos são diferentes", new Set([de(pfB().mqPassadas, "Novo da A")[0], de(pfB().mqPassadas, "Novo da B")[0]].map((x) => x && x.id)).size === 2);
  ler(A); ler(B); await avancar(3000);
  t("depois de recarregar, as duas telas mostram as 7", A.s.pf.mqPassadas.length === 7 && B.s.pf.mqPassadas.length === 7, [A.s.pf.mqPassadas.length, B.s.pf.mqPassadas.length]);
  t("o bruto do mês é a soma das passadas", Math.round(pfB().mqFech[MES].bruto * 100) === cent(pfB().mqPassadas), pfB().mqFech[MES].bruto);
  await fecha(A, B);
});
c(2, "[defeito] duas inclusões no mesmo instante com o mesmo número, lista sem repetido", async () => {
  zerar(semRepetidos()); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000);
  cartao(A, "Simultaneo A", 100.01); cartao(B, "Simultaneo B", 200.02); pixN(A, "Pix A", 11.11); pixN(B, "Pix B", 22.22); await avancar(5000);
  const m = pfB().mqPassadas, l = pfB().lancamentos;
  t("as duas passadas existem", de(m, "Simultaneo A").length === 1 && de(m, "Simultaneo B").length === 1, m.map((x) => x.id + " " + x.rev));
  t("os dois Pix existem", de(l, "Pix A", "revendedora").length === 1 && de(l, "Pix B", "revendedora").length === 1, l.map((x) => x.id + " " + x.revendedora));
  t("nenhum número repetido", new Set(m.map((x) => x.id)).size === m.length && new Set(l.map((x) => x.id)).size === l.length);
  t("contador acima do maior número", pfB().seq.L > Math.max(...l.map((x) => x.id)) && pfB().seq.mqP > Math.max(...m.map((x) => x.id)), pfB().seq);
  ler(A); ler(B); await avancar(3000); const antes = banco.modulos.pf.versao; await avancar(8000);
  t("as telas ficam iguais ao banco e param de gravar", A.s.pf.lancamentos.length === l.length && B.s.pf.lancamentos.length === l.length && banco.modulos.pf.versao === antes, [A.s.pf.lancamentos.length, B.s.pf.lancamentos.length, l.length]);
  await fecha(A, B);
});
c(3, "[defeito] cartão confirmado chega a todas as telas (inclusão automática) e não apaga lançamento de ninguém", async () => {
  zerar(pfBase()); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000);
  cartao(A, "Manual da A", 500); await avancar(3000);
  banco.modulos.pag = { conteudo: { lf_LFT1: lfCartao(1) }, versao: 101, em: null }; ler(B, "pag"); await avancar(5000); ler(A, "pag"); await avancar(5000);
  t("o cartão manual continua", de(pfB().mqPassadas, "Manual da A").length === 1, pfB().mqPassadas.map((x) => x.id + " " + x.rev));
  t("o cartão automático entrou uma vez só", de(pfB().mqPassadas, "Cartao Auto 1").length === 1, pfB().mqPassadas.filter((x) => x.origemPix).length);
  await fecha(A, B);
});
c(4, "exclusão legítima vale e não é desfeita por tela antiga", async () => {
  zerar(pfBase()); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000);
  A.d({ type: "PF", op: "mq_passada_del", id: 650 }); await avancar(3000);
  t("saiu do banco", de(pfB().mqPassadas, "Cartao A").length === 0 && pfB().mqPassadas.length === 4, pfB().mqPassadas.length);
  cartao(B, "Depois da exclusao", 70); await avancar(4000);
  t("[defeito] a tela que ainda mostrava o item não o traz de volta", de(pfB().mqPassadas, "Cartao A").length === 0, pfB().mqPassadas.map((x) => x.rev));
  t("a inclusão da outra tela entrou", de(pfB().mqPassadas, "Depois da exclusao").length === 1);
  await fecha(A, B);
});
c(5, "[defeito] excluir uma venda de número repetido tira só ela", async () => {
  zerar(pfBase()); const A = await abrir("A", 0); await avancar(3000);
  const alvo = A.s.pf.mqPassadas.find((x) => x.rev === "Cartao C");
  A.d({ type: "PF", op: "mq_passada_del", id: 653, ref: alvo }); await avancar(3000);
  t("saiu só a escolhida", de(pfB().mqPassadas, "Cartao C").length === 0 && de(pfB().mqPassadas, "Cartao B").length === 1 && pfB().mqPassadas.length === 4, pfB().mqPassadas.map((x) => x.rev));
  await fecha(A);
});
c(6, "excluir por uma cópia velha um item que outra pessoa corrigiu: não exclui e avisa", async () => {
  zerar(semRepetidos()); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000);
  A.d({ type: "PF", op: "lanc_set", id: 2, patch: { valor: 250 } }); await avancar(3000); B.d({ type: "PF", op: "lanc_del", id: 2 }); await avancar(4000);
  t("[defeito] o item corrigido continua", de(pfB().lancamentos, "Pessoa Dois", "revendedora").length === 1 && pfB().lancamentos.find((x) => x.id === 2).valor === 250);
  t("[defeito] a tela foi avisada de que não gravou", naoGravou(B), B.avisos.map((x) => x.txt));
  t("a tela voltou a mostrar o valor certo", (B.s.pf.lancamentos.find((x) => x.id === 2) || {}).valor === 250);
  await fecha(A, B);
});
c(7, "edição simultânea do mesmo item", async () => {
  zerar(semRepetidos()); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000);
  A.d({ type: "PF", op: "lanc_set", id: 3, patch: { revendedora: "Pessoa Tres Corrigida" } }); await avancar(2500); B.d({ type: "PF", op: "lanc_conferido", id: 3, conferido: true, por: "B" }); await avancar(4000);
  const x = pfB().lancamentos.find((l) => l.id === 3);
  t("[defeito] campos diferentes: as duas mudanças ficam", x.revendedora === "Pessoa Tres Corrigida" && x.conferido === true, x);
  ler(A); ler(B); await avancar(3000);
  A.d({ type: "PF", op: "lanc_set", id: 1, patch: { valor: 110 } }); await avancar(2500); B.d({ type: "PF", op: "lanc_set", id: 1, patch: { valor: 120 } }); await avancar(4000);
  t("[defeito] mesmo valor mudado por duas pessoas: vale a primeira e a segunda é avisada", pfB().lancamentos.find((l) => l.id === 1).valor === 110 && naoGravou(B), [pfB().lancamentos.find((l) => l.id === 1).valor, B.avisos.map((q) => q.txt)]);
  await fecha(A, B);
});
c(8, "resposta perdida e reenvio: não duplica", async () => {
  zerar(pfBase()); const A = await abrir("A", 0); await avancar(3000); let perde = true;
  A.amb.rede.regra = (p) => { if (perde && p.metodo === "PUT") { perde = false; return { perdeResposta: true }; } return null; };
  cartao(A, "Reenviado", 333.33); pixN(A, "Pix Reenviado", 44.44); await avancar(25000);
  t("uma passada e um Pix", de(pfB().mqPassadas, "Reenviado").length === 1 && de(pfB().lancamentos, "Pix Reenviado", "revendedora").length === 1, [pfB().mqPassadas.length, pfB().lancamentos.length]);
  t("a tela mostra uma vez", de(A.s.pf.mqPassadas, "Reenviado").length === 1 && de(A.s.pf.lancamentos, "Pix Reenviado", "revendedora").length === 1);
  await fecha(A);
});
c(9, "sem rede, outra pessoa grava, a rede volta", async () => {
  zerar(pfBase()); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000); let sem = true; A.amb.rede.regra = () => (sem ? { erro: "rede" } : null);
  cartao(A, "Fora do ar", 90); await avancar(4000); cartao(B, "Com rede", 80); pixN(B, "Pix com rede", 8); await avancar(4000); sem = false; A.sinal("online"); await avancar(30000);
  t("[defeito] entram os três", de(pfB().mqPassadas, "Fora do ar").length === 1 && de(pfB().mqPassadas, "Com rede").length === 1 && de(pfB().lancamentos, "Pix com rede", "revendedora").length === 1, pfB().mqPassadas.map((x) => x.rev));
  await fecha(A, B);
});
c(10, "outra coleção muda durante o envio e a pessoa continua lançando", async () => {
  zerar(pfBase()); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000);
  B.d({ type: "PF", op: "lanc_del", id: 1 }); await avancar(2500);
  A.amb.rede.regra = (p) => (p.metodo === "PUT" ? { atrasoVolta: 2500 } : null);
  cartao(A, "Durante 1", 1.11); await avancar(1600); cartao(A, "Durante 2", 2.22); pixN(A, "Pix durante", 3.33); await avancar(12000); A.amb.rede.regra = null; ler(A); await avancar(5000);
  const m = pfB().mqPassadas, l = pfB().lancamentos;
  t("os três lançamentos existem uma vez", ["Durante 1", "Durante 2"].every((r) => de(m, r).length === 1) && de(l, "Pix durante", "revendedora").length === 1, [m.map((x) => x.rev), l.map((x) => x.revendedora)]);
  t("o excluído pela outra pessoa não volta", l.every((x) => x.revendedora !== "Pessoa Um"), l.map((x) => x.revendedora));
  t("a tela ficou igual ao banco", A.s.pf.mqPassadas.length === m.length && A.s.pf.lancamentos.length === l.length);
  await fecha(A, B);
});
c(11, "[defeito] tela antiga manda a lista inteira ($set), a chave inteira ou exclusão por número", async () => {
  zerar(pfBase()); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000); cartao(A, "Protegido", 1592.4); await avancar(3000);
  const velha = pfBase().mqPassadas.concat([passada(655, "Da tela antiga", 9)]), antes = JSON.stringify(pfB().mqPassadas), v0 = banco.modulos.pf.versao;
  for (const [nome, corpo] of [["$set", { patches: { mqPassadas: { $set: velha }, seq: { $o: { mqP: { $set: 656 } } } } }], ["chave inteira", { chaves: { mqPassadas: velha } }], ["exclusão", { patches: { mqPassadas: { $a: { u: [], r: [653] } } } }], ["alteração sem base", { patches: { mqPassadas: { $a: { u: [passada(650, "Cartao A", 999)], n: [] } } } }]]) {
    const r = await putCru(B, "pf", corpo);
    t(nome + ": recusado, nada muda", JSON.stringify(pfB().mqPassadas) === antes && banco.modulos.pf.versao === v0, pfB().mqPassadas.map((x) => x.rev));
    t(nome + ": a resposta não diz que gravou, avisa e devolve a lista certa", !!r && r.j.ok === false && r.j.recusada === true && /NÃO foi gravada/.test((r.j.avisos || []).join()) && r.j.devolver.mqPassadas.length === 6, r && { ok: r.j.ok, avisos: r.j.avisos }); }
  const r2 = await putCru(B, "pf", { patches: { mqPassadas: { $a: { u: [passada(655, "So inclusao", 7)], n: [655] } } } });
  t("inclusão pura da tela antiga entra com número próprio", r2.j.ok === true && de(pfB().mqPassadas, "So inclusao").length === 1 && de(pfB().mqPassadas, "Protegido").length === 1 && de(pfB().mqPassadas, "So inclusao")[0].id !== de(pfB().mqPassadas, "Protegido")[0].id);
  t("tela antiga com a lista inteira fica sabendo qual cartão não entrou", /Da tela antiga R\$ 9,00 não entrou/.test(((await putCru(B, "pf", { patches: { mqPassadas: { $set: velha } } })).j.avisos || []).join()));
  t("os números repetidos antigos foram consertados na gravação", new Set(pfB().mqPassadas.map((x) => x.id)).size === pfB().mqPassadas.length);
  await fecha(A, B);
});
c(12, "pagamento dividido em duas partes ligadas", async () => {
  const p = semRepetidos(); p.lancamentos.push(lanc(4, "Parte 1", 60, { par: "t4", divId: "d1" }), lanc(5, "Parte 2", 40, { par: "t4", divId: "d1", chave: "1|2027-01-31", limite: "2027-01-31" })); p.seq.L = 6; zerar(p);
  const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000);
  A.mudar((s) => ({ ...s, pf: { ...s.pf, lancamentos: s.pf.lancamentos.map((x) => (x.id === 5 ? { ...x, valor: 45 } : x)) } })); await avancar(3000);
  B.d({ type: "PF", op: "lanc_del", id: 4 }); await avancar(4000);
  const partes = pfB().lancamentos.filter((x) => x.divId === "d1");
  t("[defeito] uma parte mudou: a exclusão da outra tela não leva só a metade", partes.length === 2 && cent(partes) === 10500, partes.map((x) => [x.id, x.valor]));
  ler(B); await avancar(3000); B.d({ type: "PF", op: "lanc_del", id: 4 }); await avancar(4000);
  t("com a tela atualizada, saem as duas juntas", pfB().lancamentos.every((x) => x.divId !== "d1"));
  await fecha(A, B);
});
c(13, "[defeito] item criado e excluído por outra pessoa não volta no reenvio", async () => {
  zerar(semRepetidos()); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000); let perde = true;
  A.amb.rede.regra = (p) => { if (p.metodo === "PUT" && perde) { perde = false; A.cair = true; return { perdeResposta: true }; } return A.cair ? { erro: "rede" } : null; };
  cartao(A, "Criado e excluido", 12); await avancar(3000); ler(B); await avancar(2000);
  const x = B.s.pf.mqPassadas.find((q) => q.rev === "Criado e excluido"); if (x) B.d({ type: "PF", op: "mq_passada_del", id: x.id }); await avancar(3000);
  t("controle: a outra pessoa excluiu", !!x && de(pfB().mqPassadas, "Criado e excluido").length === 0); A.cair = false; A.sinal("online"); await avancar(30000);
  t("a tela que não recebeu a resposta não recria", de(pfB().mqPassadas, "Criado e excluido").length === 0, pfB().mqPassadas.map((q) => q.rev));
  await fecha(A, B);
});
c(14, "Financeiro familiar: mesma proteção em pix", async () => {
  zerar(semRepetidos()); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000);
  const mudaPix = (T, f) => T.mudar((s) => ({ ...s, ff: { ...s.ff, pix: f(s.ff.pix) } }));
  mudaPix(A, (l) => l.map((x) => (x.id === "x1" ? { ...x, valor: 15 } : x))); await avancar(3000);
  mudaPix(B, (l) => l.map((x) => (x.id === "x1" ? { ...x, auditoria: "OK" } : x)).concat([{ id: "x3", personaId: "p1", data: MES + "-03", valor: 30, origem: "c" }])); await avancar(4000);
  t("[defeito] o valor corrigido pela primeira não volta", ffB().pix.find((x) => x.id === "x1").valor === 15, ffB().pix);
  t("a conferência e o Pix novo da segunda entram", ffB().pix.find((x) => x.id === "x1").auditoria === "OK" && ffB().pix.length === 3);
  await fecha(A, B);
});
c(15, "[nova] trilha de auditoria", async () => {
  zerar(pfBase()); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000);
  cartao(A, "Trilha A", 5); await avancar(3000); cartao(B, "Trilha B", 6); await avancar(3000); await putCru(B, "pf", { patches: { mqPassadas: { $set: [] } } });
  const a = auditoria(), g = a.filter((x) => x.resultado === "gravada"), rc = a.find((x) => x.resultado === "recusada");
  t("guarda ação, origem, versão recebida e gravada", g.length >= 2 && g.some((x) => x.acao.join().includes("mq_passada_add")) && g.every((x) => x.versaoGravada > x.versaoAntes && x.versaoRecebida != null), g[0]);
  t("a segunda gravação mostra que partiu de versão antiga", g.some((x) => x.versaoRecebida < x.versaoAntes), g.map((x) => [x.versaoRecebida, x.versaoAntes]));
  t("a recusa fica registrada com motivo e tela antiga", !!rc && rc.motivos.length > 0 && rc.origem.telaNova === false, rc);
  t("não guarda nome, valor nem comprovante", a.length > 0 && !/Trilha|Cartao|valor"|arqData/.test(JSON.stringify(a)), JSON.stringify(a).slice(0, 200));
  t("a leitura por diferença do módulo segue funcionando", (await putCru(B, "pf", { patches: { obsResumo: { $set: { x: 1 } } } })).j.ok === true);
  await fecha(A, B);
});
c(16, "sorteio: 60 ações em 3 telas, nada some e nada repete", async () => {
  zerar(pfBase()); const Ts = [await abrir("A", 0), await abrir("B", 1), await abrir("C", 0)]; await avancar(3000); const feitos = [], exc = new Set(); let n = 0;
  for (let i = 0; i < 60; i++) { const T = Ts[Math.floor(Math.random() * 3)], z = Math.random();
    if (z < 0.4) { const r = "S" + (++n); cartao(T, r, n + 0.13); feitos.push(["mqPassadas", "rev", r]); } else if (z < 0.8) { const r = "S" + (++n); pixN(T, r, n + 0.27); feitos.push(["lancamentos", "revendedora", r]); }
    else if (z < 0.9) ler(T); else { const l = T.s.pf.lancamentos.filter((x) => /^S/.test(x.revendedora || "") && !exc.has(x.revendedora) && pfB().lancamentos.some((y) => y.revendedora === x.revendedora && y.id === x.id)); if (l.length) { const x = l[0], n0 = T.avisos.length; T.d({ type: "PF", op: "lanc_del", id: x.id }); if (T.s.pf.lancamentos.some((y) => y.revendedora === x.revendedora)) { if (!T.avisos.slice(n0).some((q) => /ficou com este número/.test(q.txt))) t("exclusão não aceita sem motivo", false, x.revendedora); } else exc.add(x.revendedora); }   }
    await avancar(Math.floor(Math.random() * 1800)); }
  await avancar(9000); Ts.forEach((T) => ler(T)); await avancar(6000);
  const errados = feitos.filter(([l, campo, r]) => { const q = de(pfB()[l], r, campo).length; return exc.has(r) ? q !== 0 : q !== 1; });
  t("[defeito] cada lançamento está uma vez; cada excluído está fora (" + feitos.length + " lançados, " + exc.size + " excluídos)", errados.length === 0, errados.map((x) => x[2]));
  t("os antigos continuam", pfB().mqPassadas.filter((x) => /^Cartao/.test(x.rev)).length === 5 && pfB().lancamentos.filter((x) => /^Pessoa/.test(x.revendedora)).length === 3);
  t("as três telas terminam iguais ao banco", Ts.every((T) => T.s.pf.lancamentos.length === pfB().lancamentos.length && T.s.pf.mqPassadas.length === pfB().mqPassadas.length), Ts.map((T) => [T.s.pf.lancamentos.length, T.s.pf.mqPassadas.length]).concat([[pfB().lancamentos.length, pfB().mqPassadas.length]]));
  await fecha(...Ts);
});

// REFERÊNCIAS E NÚMERO REPETIDO (23/12/2026, segunda parte)
const comPedido = () => { const p = semRepetidos(); p.fornecedores[0].porPedido = true; p.fornecedores.push({ id: 2, nome: "Fornecedor Dois", ciclo: { periodicidade: "mensal", cortes: [31], prazoDias: 0 }, porPedido: true }); p.seq.F = 3; p.linksPedido = {}; return p; };
const pedidoN = (T, fornId, numero, total) => T.d({ type: "PF", op: "pedido_add", fornId, numero, total, nfTipo: "sem", data: MES + "-20", linhas: [{ forma: "pix_revendedora", venc: "2026-12-31", valor: total, qtd: 1 }], forcar: true });
const pedDe = (pf, numero) => pf.pedidos.find((x) => x.numero === numero), ultimo = (T, l) => T.s.pf[l][T.s.pf[l].length - 1];
const pixNoPedido = (T, fornId, rev, valor, numero) => T.d({ type: "PF", op: "lanc_add", chave: fornId + "|2026-12-31", fornId, data: MES + "-23", revendedora: rev, valor, conta: "Banco", alocs: [{ pedidoId: pedDe(T.s.pf, numero).id, valor }] });
const aponta = (pf, rev) => { const l = pf.lancamentos.find((x) => x.revendedora === rev); return l && l.alocs ? l.alocs.map((a) => (pf.pedidos.find((p) => p.id === a.pedidoId) || {}).numero).join() : "sem"; };
const links = (pf) => Object.values(pf.linksPedido || {}).map((x) => x.pedidos.map((i) => (pf.pedidos.find((p) => p.id === i) || {}).numero).join("+")).sort().join(" ");
c(17, "[nova] dois pedidos com o mesmo número: Pix, link e parcela ficam no pedido certo", async () => {
  zerar(comPedido()); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000);
  for (const [T, n, v] of [[A, "PED-A", 1000], [B, "PED-B", 2000]]) { pedidoN(T, 1, n, v); pixNoPedido(T, 1, "Pix " + n, v / 10, n); T.d({ type: "PF", op: "link_pedidos", fornId: 1, pedidos: [pedDe(T.s.pf, n).id], por: "x" }); }
  t("as duas telas usaram o mesmo número", pedDe(A.s.pf, "PED-A").id === pedDe(B.s.pf, "PED-B").id);
  B.amb.rede.regra = (p) => (p.metodo === "PUT" ? { atrasoVolta: 4000 } : null); await avancar(2500);   // a resposta da segunda demora e ela continua trabalhando
  pixNoPedido(B, 1, "Pix tardio B", 77, "PED-B"); B.d({ type: "PF", op: "link_pedidos", fornId: 1, pedidos: [1, pedDe(B.s.pf, "PED-B").id], por: "x" }); await avancar(20000);
  const p = pfB(); t("os dois pedidos existem, com números diferentes e o valor de cada um", pedDe(p, "PED-A").id !== pedDe(p, "PED-B").id && pedDe(p, "PED-A").total === 1000 && pedDe(p, "PED-B").total === 2000 && pedDe(p, "PED-A").parcelas[0].valor === 1000 && pedDe(p, "PED-B").parcelas[0].valor === 2000);
  t("cada Pix está no pedido certo", aponta(p, "Pix PED-A") === "PED-A" && aponta(p, "Pix PED-B") === "PED-B", [aponta(p, "Pix PED-A"), aponta(p, "Pix PED-B")]);
  t("o Pix feito antes de a resposta chegar também", aponta(p, "Pix tardio B") === "PED-B", aponta(p, "Pix tardio B"));
  t("os links apontam para os pedidos certos", links(p) === "10+PED-B PED-A PED-B", links(p));
  ler(A); ler(B); await avancar(4000);
  t("as duas telas mostram o mesmo que o banco", [A, B].every((T) => aponta(T.s.pf, "Pix PED-A") === "PED-A" && aponta(T.s.pf, "Pix PED-B") === "PED-B" && links(T.s.pf) === links(p)), [links(A.s.pf), links(B.s.pf)]);
  await fecha(A, B);
});
c(18, "[nova] resposta perdida com número trocado: a leitura corrige o que ainda não saiu", async () => {
  zerar(comPedido()); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000); pedidoN(A, 1, "PED-A", 1000); pedidoN(B, 1, "PED-B", 2000); let perde = true;
  B.amb.rede.regra = (p) => { if (perde && p.metodo === "PUT") { perde = false; return { perdeResposta: true }; } return null; }; await avancar(1300); pixNoPedido(B, 1, "Pix B", 55, "PED-B"); await avancar(30000);
  const p = pfB(); t("um pedido de cada, sem repetir", p.pedidos.filter((x) => x.numero === "PED-A").length === 1 && p.pedidos.filter((x) => x.numero === "PED-B").length === 1); t("o Pix está no pedido certo, uma vez", aponta(p, "Pix B") === "PED-B" && de(p.lancamentos, "Pix B", "revendedora").length === 1, aponta(p, "Pix B"));
  await fecha(A, B);
});
c(19, "[nova] dois fornecedores com o mesmo número: pedido, Pix e data ficam no fornecedor certo", async () => {
  zerar(comPedido()); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000);
  for (const [T, n, v] of [[A, "Forn A", 300], [B, "Forn B", 500]]) { T.d({ type: "PF", op: "forn_add", nome: n, cat: "Outros", ciclo: { periodicidade: "mensal", cortes: [31], prazoDias: 0 } }); const id = ultimo(T, "fornecedores").id; pedidoN(T, id, "PED " + n, v);
    T.d({ type: "PF", op: "lanc_add", chave: id + "|2026-12-31", data: MES + "-23", revendedora: "Pix " + n, valor: v / 5, conta: "Banco" }); }
  t("as duas telas usaram o mesmo número", ultimo(A, "fornecedores").id === ultimo(B, "fornecedores").id); await avancar(9000);
  const p = pfB(), nome = (id) => (p.fornecedores.find((f) => f.id === id) || {}).nome;
  t("os dois fornecedores existem", new Set(p.fornecedores.map((f) => f.id)).size === p.fornecedores.length && ["Forn A", "Forn B"].every((n) => p.fornecedores.filter((f) => f.nome === n).length === 1), p.fornecedores.map((f) => f.id + " " + f.nome));
  t("cada pedido está no fornecedor certo", ["Forn A", "Forn B"].every((n) => nome(pedDe(p, "PED " + n).fornId) === n)); const lx = (n) => p.lancamentos.find((l) => l.revendedora === "Pix " + n);
  t("cada Pix e a data dele estão no fornecedor certo", ["Forn A", "Forn B"].every((n) => lx(n) && nome(lx(n).fornId) === n && nome(Number(lx(n).chave.split("|")[0])) === n), p.lancamentos.map((l) => [l.revendedora, l.fornId, l.chave]));
  await fecha(A, B);
});
c(20, "[nova] excluir fornecedor em que outra pessoa acabou de lançar pedido", async () => {
  zerar(comPedido()); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000); pedidoN(A, 2, "NOVO", 900); await avancar(3000); B.d({ type: "PF", op: "forn_del", id: 2 }); await avancar(4000);
  t("o fornecedor continua e o pedido não fica sem dono", pfB().fornecedores.some((f) => f.id === 2) && !!pedDe(pfB(), "NOVO")); t("quem excluiu vê o motivo na tela", B.sm.situacaoGravacao().recusas.some((x) => /já tem pedido/.test(x.motivo)), B.sm.situacaoGravacao().recusas);
  B.sm.fecharRecusas(); t("a pessoa fecha o painel", B.sm.situacaoGravacao().recusas.length === 0); ler(B); await avancar(3000); B.d({ type: "PF", op: "pedido_del", id: pedDe(B.s.pf, "NOVO").id, forcar: true }); B.d({ type: "PF", op: "forn_del", id: 2 }); await avancar(4000);
  t("exclusão legítima (pedido e fornecedor juntos) vale", !pfB().fornecedores.some((f) => f.id === 2) && !pedDe(pfB(), "NOVO"), pfB().fornecedores.map((f) => f.id)); await fecha(A, B);
});
c(21, "[nova] janela aberta com o número que virou de outra pessoa não mexe no item dela", async () => {
  zerar(comPedido()); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000); pedidoN(A, 1, "PED-A", 1000); pedidoN(B, 1, "PED-B", 2000); const velho = pedDe(B.s.pf, "PED-B").id; await avancar(6000);
  const alvo = velho === pedDe(pfB(), "PED-A").id ? B : A, meu = alvo === B ? "PED-B" : "PED-A", outro = alvo === B ? "PED-A" : "PED-B", antes = JSON.stringify(pedDe(pfB(), outro));
  alvo.d({ type: "PF", op: "pedido_set", id: velho, patch: { obs: "texto da janela aberta" } }); alvo.d({ type: "PF", op: "parcela_baixa", pedId: velho, idx: 0 }); await avancar(4000); t("o pedido da outra pessoa não mudou", JSON.stringify(pedDe(pfB(), outro)) === antes);
  alvo.d({ type: "PF", op: "pedido_set", id: pedDe(alvo.s.pf, meu).id, patch: { obs: "agora certo" } }); await avancar(4000); t("o próprio pedido segue editável", (pedDe(pfB(), meu) || {}).obs === "agora certo", pedDe(pfB(), meu)); await fecha(A, B);
});
c(22, "[nova] editar e excluir na Maquininha com número repetido acerta só a passada clicada", async () => {
  zerar(pfBase()); const A = await abrir("A", 0); await avancar(3000); const x = A.s.pf.mqPassadas.find((q) => q.rev === "Cartao C");
  A.d({ type: "PF", op: "mq_passada_set", id: x.id, patch: { valor: 1 } }); await avancar(3000); t("sem dizer qual, nada muda", cent(pfB().mqPassadas) === 15000);
  A.d({ type: "PF", op: "mq_passada_set", id: x.id, ref: x, patch: { valor: 31, parc: "2x" } }); await avancar(4000); const v = (r) => de(pfB().mqPassadas, r)[0].valor; t("só a clicada mudou", v("Cartao B") === 20 && v("Cartao C") === 31 && pfB().mqPassadas.length === 5, pfB().mqPassadas.map((q) => [q.rev, q.valor]));
  A.d({ type: "PF", op: "mq_passada_del", id: de(A.s.pf.mqPassadas, "Cartao B")[0].id, ref: de(A.s.pf.mqPassadas, "Cartao B")[0] }); await avancar(4000); t("só a clicada saiu", de(pfB().mqPassadas, "Cartao B").length === 0 && v("Cartao C") === 31 && pfB().mqPassadas.length === 4); await fecha(A);
});
c(23, "[nova] falha de gravação aparece, o trabalho fica na tela e o reenvio não duplica", async () => {
  zerar(pfBase()); const A = await abrir("A", 0); await avancar(3000); let cai = true; A.amb.rede.regra = (p) => (cai && p.metodo === "PUT" ? { status: 403 } : null); cartao(A, "Preso", 12.34); await avancar(8000);
  t("a tela mostra que não gravou", A.sm.situacaoGravacao().falhas.length === 1 && de(pfB().mqPassadas, "Preso").length === 0, A.sm.situacaoGravacao()); t("o lançamento continua na tela", de(A.s.pf.mqPassadas, "Preso").length === 1);
  cai = false; A.dentro(() => A.sm.tentarDeNovo()); await avancar(5000); t("tentar de novo grava uma vez e o aviso some", de(pfB().mqPassadas, "Preso").length === 1 && A.sm.situacaoGravacao().falhas.length === 0, A.sm.situacaoGravacao()); await fecha(A);
});
c(24, "[nova] cartão lançado enquanto o envio anterior espera resposta: o bruto do mês não fica para trás", async () => {
  zerar({ ...semRepetidos(), mqFech: { [MES]: { bruto: 30, liquido: 28, parcelas: 2 } } }); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000); const certo = () => Math.round(pfB().mqFech[MES].bruto * 100) === cent(pfB().mqPassadas);
  for (let i = 0; i < 4; i++) { A.amb.rede.regra = (q) => (q.metodo === "PUT" ? { atrasoVolta: 3000 + i * 2500 } : null); cartao(A, "Atrasada " + i, 5.05); await avancar(1500 + i * 400); cartao(B, "No meio " + i, 6.06); await avancar(700 * i); cartao(A, "Durante " + i, 4.04); await avancar(1500); ler(A); await avancar(16000); t("rodada " + i + ": bruto igual à soma", certo(), [pfB().mqFech[MES].bruto, cent(pfB().mqPassadas)]); }
  A.amb.rede.regra = null; A.d({ type: "PF", op: "mq_fech_set", mes: MES, bruto: 999, liquido: 100, parcelas: 2, forcar: true }); cartao(B, "Junto", 1); await avancar(6000); t("bruto digitado à mão fica", pfB().mqFech[MES].bruto === 999, pfB().mqFech[MES]); cartao(A, "Depois", 2); await avancar(5000); t("e continua depois de outro cartão", pfB().mqFech[MES].bruto === 999);
  ler(A); await avancar(3000); t("a tela mostra o mesmo bruto", A.s.pf.mqFech[MES].bruto === 999 && A.s.pf.mqPassadas.length === pfB().mqPassadas.length); await fecha(A, B);
});
c(25, "[nova] a leitura chega antes do envio: a edição que não entrou fica no painel", async () => {
  zerar(semRepetidos()); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000); pixN(A, "Pix comum", 10); await avancar(3000); ler(B); await avancar(3000); const pg = (T) => T.s.pf.lancamentos.find((x) => x.revendedora === "Pix comum"), edita = (T, v) => T.d({ type: "PF", op: "lanc_set", id: pg(T).id, patch: { valor: v } });
  let vistas = 0; for (let i = 0; i < 6; i++) { A.sm.fecharRecusas(); B.sm.fecharRecusas(); const va = 100 + i, vb = 200 + i; edita(A, va); await avancar(200 * i); edita(B, vb); await avancar(150 * i); ler(B); ler(A); await avancar(7000); const v = pg({ s: { pf: pfB() } }).valor, perdeu = v === va ? [B, vb] : [A, va], r = perdeu[0].sm.situacaoGravacao().recusas; ler(A); ler(B); await avancar(3000);
    const seguidas = v === vb && r.length === 0 && i > 2; if (r.length === 1 && r[0].fez.includes(String(perdeu[1]))) vistas++; else t("rodada " + i + ": quem perdeu a edição vê o painel uma vez", seguidas, [v, va, vb, r]); }
  t("a recusa apareceu com o valor digitado", vistas >= 3, vistas); t("as duas telas mostram o que o banco tem", pg(A).valor === pg({ s: { pf: pfB() } }).valor && pg(B).valor === pg(A).valor); await fecha(A, B);
});
c(26, "[nova] dois Pix na mesma data, telas diferentes: as parcelas ficam pagas e ninguém vê recusa falsa", async () => {
  for (const [va, vb, paga] of [[1000, 3000, 2], [1000, 2000, 2], [2000, 1000, 2], [1000, 500, 1]]) { zerar(semRepetidos()); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000);
    A.d({ type: "PF", op: "pedido_add", fornId: 1, numero: "DUAS", total: 3000, nfTipo: "sem", data: MES + "-20", linhas: [{ forma: "pix_revendedora", venc: "2026-12-31", valor: 1000, qtd: 1 }, { forma: "pix_revendedora", venc: "2026-12-31", valor: 2000, qtd: 1 }], forcar: true }); await avancar(4000); ler(B); await avancar(3000);
    pixN(A, "Pix A", va); await avancar(1200); pixN(B, "Pix B", vb); await avancar(15000); ler(A); ler(B); await avancar(6000); const pg = (pf) => pf.pedidos.find((x) => x.numero === "DUAS").parcelas.filter((x) => x.status === "Pago").length, rec = A.sm.situacaoGravacao().recusas.concat(B.sm.situacaoGravacao().recusas), v = banco.modulos.pf.versao;
    t(va + " + " + vb + ": os dois Pix entram, " + paga + " parcela(s) paga(s), sem recusa", pfB().lancamentos.filter((l) => !l.auto && /Pix [AB]/.test(l.revendedora)).length === 2 && pg(pfB()) === paga && pg(A.s.pf) === paga && pg(B.s.pf) === paga && rec.length === 0, [pg(pfB()), pg(A.s.pf), pg(B.s.pf), rec]);
    await avancar(60000); t("depois disso nenhuma tela grava sozinha", banco.modulos.pf.versao === v, [v, banco.modulos.pf.versao]); await fecha(A, B); }
});
c(27, "[nova] Pix redirecionado de fornecedor enquanto o comprovante chegava", async () => {
  const { diffLista, aplicarLista } = await import("@/apps/montagem/lib/lista-segura"), x = (o) => ({ id: 5, fornId: 1, origemPix: "P#0", valor: 100, data: MES + "-23", revendedora: "X", aguardaComp: true, arqData: "", ...o }), op = () => diffLista([x()], [x({ id: 6, fornId: 2 })], {});
  let r = aplicarLista([x({ aguardaComp: false, arqData: "/api/arquivo/z" })], op()); t("fica no fornecedor novo, uma vez, com o comprovante", r.lista.length === 1 && r.lista[0].fornId === 2 && r.lista[0].arqData === "/api/arquivo/z" && r.lista[0].aguardaComp === false && !r.rel.recusados.length, r);
  r = aplicarLista([x({ conferido: true })], op()); t("já conferido: não muda e avisa uma vez", r.lista.length === 1 && r.lista[0].fornId === 1 && r.rel.recusados.filter((q) => !q.auto).length === 1, r);
  r = aplicarLista([x({ valor: 150 })], op()); t("outra pessoa corrigiu o valor: o valor dela fica e há aviso", r.lista.length === 1 && r.lista[0].valor === 150 && r.lista[0].fornId === 1 && r.rel.recusados.filter((q) => !q.auto).length === 1, r);
  r = aplicarLista([x({ id: 6, fornId: 3 })], op()); t("outra pessoa já redirecionou: fica o dela e há aviso", r.lista.length === 1 && r.lista[0].fornId === 3 && r.rel.recusados.filter((q) => !q.auto).length === 1, r);
  r = aplicarLista([x({ id: 6, fornId: 2 })], op()); t("reenvio da própria troca: nada repete e nada avisa", r.lista.length === 1 && r.lista[0].fornId === 2 && !r.rel.recusados.length, r);
  r = aplicarLista([x()], op()); t("sem mudança no meio: troca normal", r.lista.length === 1 && r.lista[0].fornId === 2 && !r.rel.recusados.length);
  const s = { valor: 1, obs: "sem número" }, op2 = diffLista([s, x()], [s, x(), x({ id: 9, origemPix: "P#9" })], {}); r = aplicarLista([s, x()], op2); t("item antigo sem número não trava a lista", !!op2.$a && r.lista.length === 3 && !r.rel.recusados.length, op2);
});
c(28, "[nova] bruto ajustado à mão por outra pessoa não é coberto pela conta automática", async () => {
  zerar({ ...semRepetidos(), mqFech: { [MES]: { bruto: 30, liquido: 28, parcelas: 2 } } }); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000); B.d({ type: "PF", op: "mq_fech_set", mes: MES, bruto: 200, liquido: 100, parcelas: 2 }); await avancar(1200); cartao(A, "Atrasado", 10); await avancar(6000);
  t("o ajuste e o cartão ficam", pfB().mqFech[MES].bruto === 200 && de(pfB().mqPassadas, "Atrasado").length === 1, pfB().mqFech[MES]); ler(A); await avancar(3000); t("a tela atrasada passa a mostrar o ajuste", A.s.pf.mqFech[MES].bruto === 200); await fecha(A, B);
});
c(29, "[nova] o envio cai depois que a mudança de outra pessoa chegou: a edição aparece no painel", async () => {
  zerar(semRepetidos()); const A = await abrir("A", 0), B = await abrir("B", 1); await avancar(3000); pixN(A, "Pix comum", 100); await avancar(3000); ler(B); await avancar(3000); const pg = (T) => T.s.pf.lancamentos.find((x) => x.revendedora === "Pix comum"), edita = (T, v) => T.d({ type: "PF", op: "lanc_set", id: pg(T).id, patch: { valor: v } });
  let cai = true; A.amb.rede.regra = (q) => (cai && q.metodo === "PUT" ? { atrasoIda: 6000, erro: "rede" } : null); edita(A, 110); await avancar(1500); edita(B, 120); await avancar(2500); ler(A); await avancar(8000); cai = false; await avancar(20000); const v = pg({ s: { pf: pfB() } }).valor, r = A.sm.situacaoGravacao().recusas;
  t("vale um valor só, igual nas telas, e quem perdeu vê o que digitou uma vez", v === 120 && pg(A).valor === 120 && r.length === 1 && /110/.test(r[0].fez), [v, pg(A).valor, r]); await fecha(A, B);
});

for (const x of cenarios) { if (SO && !SO.includes(x.n)) continue; if (/^\[nova\]/.test(x.titulo) && !novo) continue; console.log("\n" + x.n + ". " + x.titulo); try { servidor.interceptar = null; await x.fn(); } catch (e) { t("cenário " + x.n + " terminou sem erro", false, String((e && e.stack) || e).slice(0, 400)); } }
if (errosDoRelogio().length) t("nenhum erro solto", false, errosDoRelogio().slice(0, 3).map((e) => String((e && e.stack) || e).slice(0, 300)));
console.log("\n" + ok + " ok, " + falha + " falha(s)" + (falhas.length ? ":\n  " + falhas.join("\n  ") : ""));
process.exit(falha ? 1 : 0);
