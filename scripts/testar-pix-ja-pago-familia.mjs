// Teste do PIX JÁ PAGO EM CONTA DE SÓCIO (Lucas, 22/12/2026, acerto 001170). Cadastros e valores FICTÍCIOS. Sem banco, nada grava. Roda o reducer de verdade.
// A conta escolhida na parte lança na Família como Aguardando; confirmar não repete; trocar a conta, mudar o valor ou reabrir acompanha; o que já foi auditado não muda.
// Uso: node scripts/testar-pix-ja-pago-familia.mjs
import path from "node:path";
import { createJiti } from "jiti";
delete process.env.SIMULACAO_ACERTOS; delete process.env.DATABASE_URL;
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const raiz = process.cwd(), jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const { novo } = await jiti.import("@/apps/montagem/state/store");
const dm = await jiti.import("@/apps/montagem/domain/direcionar-modulos"); dm.trocarLeitorDeModulos(() => "ok");
let ok = 0, falha = 0; const t = (n, c, x) => { if(c) ok++; else { falha++; console.log("  FALHA "+n+(x!==undefined ? " -> "+JSON.stringify(x) : "")); } };
const hoje = new Date(Date.now()-3*3600e3).toISOString().slice(0, 10), copia = (v) => JSON.parse(JSON.stringify(v));
const b0 = novo(), ID = "rpTESTE", LF = "LFR_PKTESTE", NOME = "Cliente Ficticia de Teste";
const ff0 = Object.assign({ contas:[], parcelas:{}, liberados:[], pixUsados:{}, pixMeta:{}, dividas:[], repasses:[], prest:[], hist:[] }, copia(b0.ff || {}), { pix:[], repasses:[], personas:[{ id:"s1", nome:"Socio Um" }, { id:"s2", nome:"Socio Dois" }],
  contasBanc:[{ id:"b1", nome:"Socio Um Itaú PF", personaId:"s1", prestadorId:"" }, { id:"b1b", nome:"Socio Um Caixa", personaId:"s1", prestadorId:"" }, { id:"b2", nome:"Socio Dois Nubank", personaId:"s2", prestadorId:"" }] });
const parte = (v, x) => Object.assign({ valor:v, ok:false, descricao:"", comprovante:{ nome:"c.jpg", url:"/api/arquivo/ar_0123456789abcdef0123456789abcdef.jpg" } }, x);
const base = (v, pix) => Object.assign({}, b0, { ff:Object.assign({}, copia(ff0), { pix:pix || [] }),
  cp:Object.assign({}, b0.cp, { destinos:[{ id:"D1", nome:"Socio Um", tipo:"FAMILIA", personaId:"s1", ativo:true }, { id:"D2", nome:"Socio Dois", tipo:"FAMILIA", personaId:"s2", ativo:true }, { id:"C1", nome:"Empresa Teste", tipo:"CNPJ", ativo:true }] }),
  dp:Object.assign({}, b0.dp, { pix:[{ id:ID, pid:"pTESTE", kitId:"KTESTE", origem:"rep", forma:"pix", valor:v, status:"direcionado", semDirecionamento:true, divisoes:[], confirmadoEm:Date.now() }, { id:"rpOUTRO", pid:"pOUTRO", kitId:"KOUTRO", origem:"rep", forma:"pix", valor:77, status:"direcionado", semDirecionamento:true, divisoes:[], confirmadoEm:Date.now() }] }),
  lancFin:[{ id:LF, origem:"rep", pedidoRep:"KTESTE", nome:NOME, etapaComprovantes:true, finalizado:true, linhas:[{ pid:"pTESTE", tipo:"pagamento", forma:"pix", valor:v, data:hoje, partes:[parte(v)] }] },
    { id:"LFR_PKOUTRO", origem:"rep", pedidoRep:"KOUTRO", nome:"Outra Pessoa", etapaComprovantes:true, finalizado:true, linhas:[{ pid:"pOUTRO", tipo:"pagamento", forma:"pix", valor:77, data:hoje, partes:[parte(77, { destinoId:"D1", descricao:"PF · Socio Um · Itaú" })] }] }], aviso:null });
const muda = (s, x) => reducer(s, { type:"FIN_LINHA", id:LF, i:0, por:"Teste", patch:{ partes:s.lancFin[0].linhas[0].partes.map((p) => Object.assign({}, p, x)) } });
const U = { destinoId:"D1", descricao:"PF · Socio Um · Itaú" }, UC = { destinoId:"D1", descricao:"PF · Socio Um · Caixa" }, DD = { destinoId:"D2", descricao:"PF · Socio Dois · Nubank" }, C = { destinoId:"C1", descricao:"Sorelly · Empresa Teste" };
const px = (s) => s.ff.pix, aud = (s, v) => { const z = copia(s); z.ff.pix[0].auditoria = v; return z; };

const s0 = base(161), s1 = muda(s0, U), p1 = px(s1)[0] || {};
t("1 a conta escolhida lança na hora, sem confirmar", px(s1).length===1 && p1.personaId==="s1" && p1.contaId==="b1" && p1.valor===161 && p1.data===hoje && p1.origem===NOME && p1.auditoria==="PENDENTE" && p1.origemDirecionar===ID+"#p0.0", px(s1));
t("1 não mexe em outro acerto", !px(s1).some((x) => x.valor===77));
const s2 = muda(s1, { ok:true });
t("2 confirmar não repete", px(s2).length===1 && px(s2)[0].id===p1.id, px(s2));
t("2 confirmar direto, com a conta junto, lança uma vez", px(muda(s0, Object.assign({ ok:true }, U))).length===1);
const s3 = muda(s1, DD);
t("3 troca de sócio acompanha no lugar", px(s3).length===1 && px(s3)[0].id===p1.id && px(s3)[0].personaId==="s2" && px(s3)[0].contaId==="b2", px(s3));
t("3 troca de conta do mesmo sócio", px(muda(s1, UC))[0].contaId==="b1b" && px(muda(s1, UC))[0].id===p1.id);
t("3 conta da empresa: sai", px(muda(s1, C)).length===0);
t("3 empresa não lança", px(muda(s0, C)).length===0);
const sAj = copia(s1); sAj.ff.pix[0].contaId = "b1b"; t("3 conta acertada à mão na Família fica", px(muda(sAj, { ok:true }))[0].contaId==="b1b");
t("4 valor novo acompanha", px(muda(s1, { valor:150 }))[0].valor===150);
t("5 já auditado não muda", px(muda(aud(s1, "CONFIRMADO"), DD))[0].personaId==="s1" && px(muda(aud(s1, "CONFIRMADO"), C)).length===1);
const mao = (o, d, v) => [{ id:"m1", personaId:"s1", data:d || hoje, valor:v || 161, origem:o, contaId:"b1", auditoria:"PENDENTE" }];
t("6 lançado à mão não repete", px(muda(base(161, mao(NOME)), U)).length===1);
t("6 à mão com observação no nome", px(muda(base(161, mao(NOME+" (Boleto M2)")), U)).length===1);
t("6 à mão com nome curto", px(muda(base(161, mao("Cliente Ficticia")), U)).length===1);
t("6 outro valor é outro Pix", px(muda(base(161, mao(NOME, hoje, 160)), U)).length===2);
t("6 outra pessoa é outro Pix", px(muda(base(161, mao("Cliente Fic")), U)).length===2);
const s7 = reducer(s1, { type:"DP", op:"reabre", id:ID, por:"Teste" });
t("7 reabrir retira", s7.dp.pix[0].status==="fila" && !px(s7).some((x) => String(x.origemDirecionar).startsWith(ID+"#")), px(s7));
dm.trocarLeitorDeModulos((c) => c==="ff" ? "carregando" : "ok"); const s8 = muda(s0, U), s8b = muda(s0, C); dm.trocarLeitorDeModulos(() => "ok");
t("8 Família sem carregar: não grava pela metade e avisa", s8.lancFin===s0.lancFin && !px(s8).length && /Família/.test(JSON.stringify(s8.aviso)), s8.aviso);
t("8 conta da empresa não depende da Família", s8b.lancFin!==s0.lancFin);
const s9 = copia(s1); s9.lancFin[0].linhas.unshift({ pid:"pNOVO", tipo:"pagamento", forma:"dinheiro", valor:5, partes:[] });
const s9b = reducer(s9, { type:"FIN_LINHA", id:LF, i:1, por:"Teste", patch:{ partes:[Object.assign({}, s9.lancFin[0].linhas[1].partes[0], { ok:true })] } });
t("9 linha mudou de posição: não repete", px(s9b).length===1, px(s9b));
console.log((falha ? "REPROVADO" : "APROVADO")+": "+ok+" ok, "+falha+" falha(s)."); process.exit(falha ? 1 : 0);
