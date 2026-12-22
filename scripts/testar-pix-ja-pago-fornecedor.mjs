// Teste do PIX JÁ PAGO EM CONTA DE FORNECEDOR (Lucas, 22/12/2026, acerto 001168). Cadastros e valores FICTÍCIOS. Sem banco, nada grava. Roda o reducer de verdade.
// A conta escolhida na parte cria o lançamento em Negociações (Conferência); confirmar a parte vira Confirmado; trocar a conta, mudar o valor ou reabrir acompanha; nunca em dobro.
// Uso: node scripts/testar-pix-ja-pago-fornecedor.mjs
import path from "node:path";
import { createJiti } from "jiti";
delete process.env.SIMULACAO_ACERTOS; delete process.env.DATABASE_URL;
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const raiz = process.cwd(), jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const { novo } = await jiti.import("@/apps/montagem/state/store");
const { etapasDirecionar, etapaLanc } = await jiti.import("@/apps/montagem/domain/etapas-direcionar");
const { acertarPixJaPago } = await jiti.import("@/apps/montagem/domain/pix-ja-pago-fornecedor");
const { pfDaEdicao } = await jiti.import("@/apps/montagem/domain/edicao-pf");
const dm = await jiti.import("@/apps/montagem/domain/direcionar-modulos"); dm.trocarLeitorDeModulos(() => "ok");
let ok = 0, falha = 0; const t = (n, c, x) => { if(c) ok++; else { falha++; console.log("  FALHA "+n+(x!==undefined ? " -> "+JSON.stringify(x) : "")); } };
const hoje = new Date(Date.now()-3*3600e3).toISOString().slice(0, 10), copia = (v) => JSON.parse(JSON.stringify(v));
const forn = (id, nome, extra) => Object.assign({ id, nome, cat:"Banho", ciclo:{ cortes:[31], prazoDias:0, periodicidade:"venc" }, formas:["pix_revendedora"] }, extra);
const ped = (id, fornId, v) => ({ id, fornId, numero:"T"+id, data:hoje, nfTipo:"sem", semNota:true, comNF:0, semNF:v, total:v, cnpj:"Sem NF", nfNum:"", parcelas:[{ venc:hoje, valor:v, forma:"pix_revendedora", conta:"—", status:"Pendente" }] });
const b0 = novo(), ID = "rpTESTE", LF = "LFR_PKTESTE", D = (id, nome, tipo, x) => Object.assign({ id, nome, tipo, ativo:true, cnpjId:"" }, x);
const parte = (v, x) => Object.assign({ valor:v, ok:false, descricao:"", comprovante:{ nome:"comp.jpg", url:"/api/arquivo/ar_0123456789abcdef0123456789abcdef.jpg" } }, x);
const base = (partes, linhasAntes) => Object.assign({}, b0, {
  pf:Object.assign({}, copia(b0.pf), { fornecedores:b0.pf.fornecedores.concat([forn(990, "Fornecedor Um Teste"), forn(991, "Fornecedor Dois Teste"), forn(992, "Prestadora Teste", { tipo:"prestador", cat:"Fotografia", vinculo:"externo" }), forn(993, "Representante Teste", { tipo:"prestador", cat:"Representante", vinculo:"externo" })]),
    pedidos:b0.pf.pedidos.concat([ped(99001, 990, 5000), ped(99002, 991, 5000), ped(99003, 992, 5000), ped(99004, 993, 5000)]) }),
  cp:Object.assign({}, b0.cp, { destinos:[D("F1", "Fornecedor Um Teste", "FORNECEDOR", { fornId:990 }), D("F2", "Fornecedor Dois Teste", "FORNECEDOR", { fornId:991 }), D("P1", "Prestadora Teste", "PRESTADOR", { fornId:992 }), D("R1", "Representante Teste", "REPRESENTANTE", { fornId:993 }), D("C1", "Empresa Teste", "CNPJ")] }),
  dp:Object.assign({}, b0.dp, { pix:[{ id:ID, pid:"pTESTE", kitId:"KTESTE", origem:"rep", quem:"Representante Fulana", forma:"pix", valor:partes.reduce((s, p) => s+p.valor, 0), status:"direcionado", semDirecionamento:true, divisoes:[], confirmadoEm:Date.now(), comprovante:{ nome:"comp.jpg" } }] }),
  lancFin:[{ id:LF, origem:"rep", pedidoRep:"KTESTE", nome:"Cliente Ficticia", etapaComprovantes:true, finalizado:true, linhas:(linhasAntes || []).concat([{ pid:"pTESTE", tipo:"pagamento", forma:"pix", valor:partes.reduce((s, p) => s+p.valor, 0), data:hoje, partes }]) }], aviso:null });
const conta = { F1:"Fornecedor Um Teste", F2:"Fornecedor Dois Teste", P1:"Prestadora Teste", R1:"Representante Teste", C1:"Empresa Teste" };
const muda = (s, j, x, i) => reducer(s, { type:"FIN_LINHA", id:LF, i:i||0, por:"Teste", patch:{ partes:s.lancFin[0].linhas[i||0].partes.map((p, k) => k===j ? Object.assign({}, p, x) : p) } });
const escolhe = (s, j, d) => muda(s, j, { destinoId:d, descricao:"Sorelly · "+conta[d] });
const meus = (s) => s.pf.lancamentos.filter((l) => String(l.origemPix||"").startsWith(ID+"#")), vivos = (s) => meus(s).filter((l) => !l.retirado);
const et = (s, l) => etapaLanc(l, etapasDirecionar({ dp:s.dp.pix, lancFin:s.lancFin, destinos:s.cp.destinos }));

// 1) escolher a conta cria o lançamento, em Conferência, com o comprovante
const s0 = base([parte(1233.6)]), s1 = escolhe(s0, 0, "F1"), l1 = vivos(s1)[0] || {};
t("1 antes da conta não há lançamento", meus(s0).length===0);
t("1 entra uma vez no fornecedor certo", vivos(s1).length===1 && l1.fornId===990 && l1.valor===1233.6 && l1.origemPix===ID+"#p0.0" && l1.data===hoje, vivos(s1));
t("1 com o comprovante e a revendedora", l1.arqData==="/api/arquivo/ar_0123456789abcdef0123456789abcdef.jpg" && !l1.aguardaComp && l1.revendedora==="Cliente Ficticia", l1);
t("1 fica em Conferência, não confirmado", !l1.conferido && et(s1, l1)===2, et(s1, l1));
t("1 acerto e pedido não mudam", s1.lancFin[0].linhas[0].valor===1233.6 && JSON.stringify(s1.dp)===JSON.stringify(s0.dp));
// 2) confirmar a parte: Confirmado, sem repetir
const s2 = muda(s1, 0, { ok:true });
t("2 confirmar vira Confirmado", vivos(s2).length===1 && et(s2, vivos(s2)[0])===3, vivos(s2).length);
t("2 mexer de novo não repete", vivos(muda(muda(s2, 0, {}), 0, {})).length===1);
t("2 desfazer a confirmação volta para Conferência", et(muda(s2, 0, { ok:false }), l1)===2);
// 3) trocar a conta
const s3 = escolhe(s1, 0, "F2");
t("3 outro fornecedor: sai do antigo e entra no novo", vivos(s3).length===1 && vivos(s3)[0].fornId===991 && meus(s3).filter((l) => l.retirado && l.fornId===990).length===1, meus(s3).map((l) => [l.fornId, l.retirado]));
const s3b = escolhe(s3, 0, "F1"); t("3 volta para o primeiro: o mesmo lançamento, sem dobro", vivos(s3b).length===1 && vivos(s3b)[0].id===l1.id && meus(s3b).length===2, meus(s3b).map((l) => [l.id, l.fornId, l.retirado]));
t("3 conta da empresa: só sai", vivos(escolhe(s1, 0, "C1")).length===0);
t("3 prestador da empresa também entra", vivos(escolhe(s0, 0, "P1"))[0]?.fornId===992);
t("3 representante fica de fora (caminho próprio)", meus(escolhe(s0, 0, "R1")).length===0);
t("3 empresa não cria nada", meus(escolhe(s0, 0, "C1")).length===0);
t("3 só o texto da conta, sem destinoId, também acha", vivos(muda(s0, 0, { descricao:"Sorelly · Fornecedor Um Teste" }))[0]?.fornId===990);
// 4) já lançado à mão: vale o manual
const sM = base([parte(1233.6)]); sM.pf.lancamentos = sM.pf.lancamentos.concat([{ id:88001, chave:l1.chave, fornId:990, mes:l1.mes, limite:l1.limite, data:hoje, revendedora:"Cliente Ficticia", valor:1233.6, conta:"—", conferido:true }]);
t("4 lançado à mão não repete", meus(escolhe(sM, 0, "F1")).length===0);
// 5) Pix dividido em duas partes
const sD = escolhe(escolhe(base([parte(300), parte(200, { comprovante:{ nome:"b.jpg", url:"/api/arquivo/ar_fedcba9876543210fedcba9876543210.jpg" } })]), 0, "F1"), 1, "F2");
t("5 cada parte no seu fornecedor, com o seu comprovante", vivos(sD).length===2 && vivos(sD).find((l) => l.fornId===990).valor===300 && vivos(sD).find((l) => l.fornId===991).arqData==="/api/arquivo/ar_fedcba9876543210fedcba9876543210.jpg", vivos(sD));
// 6) valor corrigido e reabertura
const sV = copia(s1); sV.lancFin[0].linhas[0].partes[0].valor = 1000; const v6 = vivos(muda(sV, 0, {}))[0];
t("6 valor novo acompanha e guarda o anterior", v6.valor===1000 && v6.valorAntesEdicao===1233.6, v6);
const s6 = reducer(s1, { type:"DP", op:"reabre", id:ID, por:"Teste" });
t("6 reabrir retira o lançamento", s6.dp.pix[0].status==="fila" && vivos(s6).length===0, [s6.dp.pix[0].status, vivos(s6).length, s6.aviso]);
// 7) Negociações sem carregar: nada muda e a tela avisa; sem as Contas não retira nada
dm.trocarLeitorDeModulos((c) => c==="pf" ? "carregando" : "ok"); const s7 = escolhe(s0, 0, "F1"), s7b = escolhe(s0, 0, "C1"), s7c = reducer(s1, { type:"DP", op:"reabre", id:ID, por:"Teste" }); dm.trocarLeitorDeModulos(() => "ok");
t("7 recusa inteira, com aviso", s7.lancFin===s0.lancFin && !meus(s7).length && /Negociações/.test(JSON.stringify(s7.aviso)), s7.aviso);
t("7 conta da empresa não depende de Negociações", s7b.lancFin!==s0.lancFin);
t("7 reabrir também espera", s7c.dp.pix[0].status==="direcionado" && vivos(s7c).length===1);
t("7 sem as Contas não mexe", acertarPixJaPago(s1.pf, { destinos:[] }, s1.dp.pix, s1.lancFin[0], {}).pf===s1.pf);
// 8) servidor: a troca de conta e a edição do acerto dão divisão ao pedido
const dpA = s1.dp.pix[0], dpD = (d, v) => Object.assign({}, dpA, { divisoes:[{ destinoId:d, valor:v, via:"pix", conta:"" }] }), ed = (pf, d, v) => pfDaEdicao(pf, s1.cp, { [ID]:dpA }, { [ID]:dpD(d, v) }, { por:"Teste", data:hoje }).pf.lancamentos.filter((l) => l.origemPix.startsWith(ID+"#"));
const conf = copia(s1.pf); conf.lancamentos.find((l) => l.id===l1.id).conferido = true; conf.lancamentos = conf.lancamentos.filter((l) => l.origemPix); s1.pf.lancamentos = s1.pf.lancamentos.filter((l) => l.origemPix);
const e1 = ed(conf, "F1", 1233.6), e2 = ed(s1.pf, "F2", 1233.6), e3 = ed(s1.pf, "C1", 1233.6), e4 = ed(s1.pf, "F1", 900);
t("8 mesma conta: o mesmo lançamento, ligado à divisão, com a conferência", e1.length===1 && e1[0].id===l1.id && e1[0].origemPix===ID+"#0" && e1[0].conferido, e1);
t("8 outra conta: retira e cria", e2.length===2 && e2.filter((l) => !l.retirado).length===1 && e2.find((l) => !l.retirado).fornId===991, e2.map((l) => [l.origemPix, l.fornId, l.retirado]));
t("8 conta da empresa: retira", e3.length===1 && e3[0].retirado);
t("8 valor novo", e4.length===1 && !e4[0].retirado && e4[0].valor===900);
// 9) outra forma excluída do acerto: a linha muda de posição e o vínculo acompanha
const outra = { pid:"pOUTRO", tipo:"pagamento", forma:"pix", valor:50, data:hoje, partes:[{ valor:50, ok:false, descricao:"" }] }, s9 = muda(base([parte(400)], [outra]), 0, { destinoId:"F1", descricao:"Sorelly · Fornecedor Um Teste" }, 1);
s9.pf.lancamentos = s9.pf.lancamentos.filter((l) => l.origemPix);
const r9 = pfDaEdicao(s9.pf, s9.cp, {}, {}, { por:"Teste", data:hoje, lfId:LF, excluidas:[{ i:0, pid:"pOUTRO" }], mapa:{ 0:null, 1:0 } }).pf.lancamentos;
t("9 posição nova no vínculo, sem retirar", vivos(s9)[0]?.origemPix===ID+"#p1.0" && r9.length===1 && r9[0].origemPix===ID+"#p0.0" && !r9[0].retirado, r9);
const r9b = pfDaEdicao(s9.pf, s9.cp, {}, {}, { por:"Teste", data:hoje, lfId:LF, excluidas:[{ i:1, pid:"pTESTE" }], mapa:{ 0:0, 1:null } }).pf.lancamentos;
t("9 a própria forma excluída retira", r9b.length===1 && r9b[0].retirado, r9b);
console.log((falha ? "REPROVADO" : "APROVADO")+": "+ok+" ok, "+falha+" falha(s)."); process.exit(falha ? 1 : 0);
