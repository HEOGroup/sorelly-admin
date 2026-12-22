// TESTE: pedido recusado pelo servidor não deixa lançamento em Negociações (Lucas, 22/12/2026, acerto 1260). Dados FICTÍCIOS, banco e rede de mentira (scripts/lib/arnes-sync-pix.mjs).
// Caso: a 1ª escolha passou do saldo de um prestador; o servidor devolveu o pedido para a fila, mas os lançamentos ficaram em Negociações. A 2ª escolha foi ignorada em silêncio e o Pix abateu a dívida das pessoas erradas.
// Uso: node scripts/testar-direcionar-recusa-negociacoes.mjs
import path from "node:path";
import { createJiti } from "jiti";
import { banco, semear, semearCadastro, semearModulo, kitDaRep, criarConta, abrirAparelho, ate, avancar, acoes, ve } from "./lib/arnes-sync-pix.mjs";
let ok = 0, falha = 0; const t = (n, c, x) => { if(c){ ok++; console.log("  ok    "+n); } else { falha++; console.log("  FALHA "+n+(x!==undefined ? " -> "+JSON.stringify(x) : "")); } };
semear(7); semearCadastro();
const jiti = createJiti(path.join(process.cwd(), "x.js"), { alias: { "@": path.join(process.cwd(), "src") }, interopDefault: true });
const { novo } = await jiti.import("@/apps/montagem/state/store"), { pfReduz } = await jiti.import("@/apps/montagem/domain/pf"), { ffReduz } = await jiti.import("@/apps/montagem/domain/financeiro-familiar");
const copia = (v) => JSON.parse(JSON.stringify(v)), DIA = "2026-12-21", K = (f) => f+"|"+DIA;
const FORN = [[991, "Prestadora Marta Teste", 169.52], [992, "Prestadora Tania Teste", 39.33], [993, "Prestadora Vera Teste", 165.34]];
const base = novo().pf;
const pf0 = copia(Object.assign({}, base, { fornecedores: FORN.map(([id, nome]) => ({ id, nome, cat: "Banho", tipo: "fornecedor", ciclo: { cortes: [21], prazoDias: 0, periodicidade: "mensal" }, formas: ["pix_revendedora"] })),
  pedidos: FORN.map(([id, , v], i) => ({ id: 1+i, fornId: id, numero: "T"+id, data: "2026-12-01", nfTipo: "sem", comNF: 0, semNF: v, total: v, cnpj: "Sem NF", nfNum: "", parcelas: [{ venc: DIA, valor: v, forma: "pix_revendedora", conta: "—", status: "Pendente" }] })),
  lancamentos: [], mqPassadas: [], seq: Object.assign({}, base.seq, { L: 100, P: 50 }) }));
semearModulo("pf", pf0, 1);
banco.modulos.cp.conteudo.destinos.push(...FORN.map(([id, nome]) => ({ id: "d"+id, nome, tipo: "FORNECEDOR", fornId: id, ativo: true })));
const contaRep = await criarConta({ repCod: "AA", nome: "Rep Teste" }), contaFin = await criarConta({ setores: ["financeiro"], nome: "Financeiro Um" });
const R = await abrirAparelho({ nome: "representante", login: contaRep, modulos: ["pag"] }), F = await abrirAparelho({ nome: "financeiro", login: contaFin, modulos: ["cp", "sc", "px", "pf", "pag"] });
await avancar(4000); F.telaDirecionar();
const div = (f, valor) => ({ destinoId: "d"+f, valor, conta: "", via: "pix", janela: K(f) }), itau = (valor) => ({ destinoId: "d34", valor, conta: "Banco Teste 34", via: "pix" });
const direcionar = (pid, divisoes) => { F.d({ type: "DP", op: "divisao", id: "r"+pid, divisoes }); F.d({ type: "DP", op: "confirma", id: "r"+pid, por: "Financeiro" }); };
const pedir = async (pid, kit, valor) => { kitDaRep(kit); R.telaRepAcerto(() => kit); R.pids = [pid]; acoes.pedir(R, kit, pid, valor); await ate(() => ve.pedidoNaFila(F, pid), 15000); await avancar(1500); };
const vivos = (pid, pf) => ((pf || banco.modulos.pf.conteudo).lancamentos || []).filter((l) => String(l.origemPix || "").startsWith("r"+pid+"#") && !l.retirado).map((l) => l.fornId+":"+l.valor).sort().join(" ");
const dpB = (pid) => banco.modulos.pag.conteudo["dp_r"+pid];
const statusParc = (f) => banco.modulos.pf.conteudo.pedidos.find((p) => p.fornId === f && !p.ajusteChave).parcelas[0].status;

console.log("1) escolha acima do saldo (55,48 onde faltam 39,33) e depois outra escolha");
await pedir("p1", "K1", 225);
direcionar("p1", [div(991, 169.52), div(992, 55.48)]); await avancar(8000);
t("[controle] o servidor recusou: o pedido está na fila no banco e na tela", dpB("p1").status === "fila" && F.pag("dp_rp1").status === "fila", [dpB("p1").status, F.pag("dp_rp1").status]);
t("nenhum lançamento da escolha recusada ficou em Negociações", vivos("p1") === "" && vivos("p1", F.s.pf) === "", [vivos("p1"), vivos("p1", F.s.pf)]);
t("as parcelas das duas pessoas continuam pendentes, sem ajuste automático", statusParc(991) === "Pendente" && statusParc(992) === "Pendente" && !banco.modulos.pf.conteudo.pedidos.some((p) => p.ajusteChave));
direcionar("p1", [div(993, 165.34), itau(59.66)]); await avancar(8000);
t("[controle] a segunda escolha ficou gravada", dpB("p1").status === "direcionado" && dpB("p1").divisoes.length === 2, dpB("p1"));
t("Negociações tem só a pessoa da escolha que vale, com o valor dela", vivos("p1") === "993:165.34", vivos("p1"));

console.log("2) sobra antiga (gravada antes desta correção): a escolha nova limpa");
await pedir("p2", "K2", 60);
const comSobra = (pid, extra) => F.d({ type: "PF", op: "mut", fn: (pf) => { pf.lancamentos.push(Object.assign({ id: pf.seq.L++, chave: K(991), fornId: 991, mes: "2026-12", limite: DIA, data: DIA, revendedora: "Teste", valor: 60, conta: "—", conferido: false, origemPix: "r"+pid+"#0", aguardaComp: true }, extra)); return "ok"; } });
comSobra("p2"); await avancar(3000); direcionar("p2", [itau(60)]); await avancar(6000);
t("escolha nova só com conta da empresa: a sobra sai", vivos("p2") === "", vivos("p2"));
await pedir("p3", "K3", 30); comSobra("p3", { aguardaComp: false, arqNome: "c.jpg" }); await avancar(3000); direcionar("p3", [div(992, 30)]); await avancar(6000);
const l3 = banco.modulos.pf.conteudo.lancamentos.filter((l) => l.origemPix === "rp3#0");
t("sobra com comprovante: fica retirada, com o arquivo e o histórico; o Pix entra na pessoa certa", vivos("p3") === "992:30" && l3.some((l) => l.fornId === 991 && l.retirado && l.arqNome === "c.jpg" && /não ficou gravado/.test(l.hist[0].antes)), l3);
await pedir("p4", "K4", 20); comSobra("p4", { conferido: true, aguardaComp: false, arqNome: "d.jpg", valor: 20 }); await avancar(3000); direcionar("p4", [itau(20)]); await avancar(6000);
t("lançamento já CONFERIDO nunca sai sozinho", vivos("p4") === "991:20", vivos("p4"));

console.log("3) o que já funcionava continua");
const antes = JSON.stringify(F.s.pf.lancamentos); F.d({ type: "DP", op: "confirma", id: "rp1", por: "Financeiro" }); await avancar(4000);
t("confirmar de novo um pedido já direcionado não mexe em Negociações", vivos("p1") === "993:165.34" && JSON.stringify(F.s.pf.lancamentos) === antes, vivos("p1"));
F.d({ type: "DP", op: "reabre", id: "rp3", por: "Financeiro" }); await avancar(4000);
t("Reabrir continua retirando", vivos("p3") === "", vivos("p3"));
{ const s = { pf: copia(pf0) }; s.pf.lancamentos = [{ id: 1, origemPix: "X#0", fornId: 991, valor: 100, chave: K(991), limite: DIA, mes: "2026-12", data: DIA, retirado: true, retiradoMotivo: "reabertura", arqNome: "c.jpg", conferido: false }];
  const l = pfReduz(s, { op: "pix_dir", itens: [{ origemPix: "X#0", fornId: 991, chave: K(991), valor: 80, data: DIA }] }).patch.pf.lancamentos.filter((x) => !x.auto);
  t("reaberto e direcionado para a mesma pessoa com outro valor: volta com o valor novo", l.length === 1 && l[0].valor === 80 && !l[0].retirado, l); }
{ const ff = Object.assign(novo().ff, { pix: [{ id: "a", personaId: "marcus", valor: 1, origemDirecionar: "X#0", auditoria: "PENDENTE" }, { id: "b", personaId: "marcus", valor: 2, origemDirecionar: "X#p0.0", auditoria: "PENDENTE" }, { id: "c", personaId: "marcus", valor: 3, origemDirecionar: "X#1", auditoria: "OK" }] });
  const f = ffReduz({ ff }, { op: "pix_dir_desfaz", id: "X", sobra: true }).patch.ff.pix.map((x) => x.id).join("");
  t("Família: sai só a sobra da divisão; o Pix já pago e o já auditado ficam", f === "bc", f); }
console.log((falha ? "FALHOU: "+falha : "OK")+" ("+ok+" ok)"); process.exit(falha ? 1 : 0);
