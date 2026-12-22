// Teste de CADA COMPROVANTE NO PIX DO SEU VALOR (Lucas, 22/12/2026, acerto 1294). Nomes e valores FICTÍCIOS. Sem banco, sem IA, nada grava.
// Regra pura (distribuirPorValor), lado do servidor (comprovantePorValor com consulta simulada), fila de leitura (extras) e o caminho da tela (reducer). Uso: node scripts/testar-comprovante-por-valor.mjs
import path from "node:path";
import { createJiti } from "jiti";
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(process.cwd(), "x.js"), { alias: { "@": path.join(process.cwd(), "src") }, interopDefault: true });
const { distribuirPorValor, comExtrasRep, comprovantesDaLinha, extrasRepDaLinha } = await jiti.import("@/apps/montagem/domain/comprovantes-rep");
const { comprovantePorValor } = await jiti.import("@/server/comprovante-por-valor");
const { arqsNovosDe } = await jiti.import("@/server/robo-comprovantes-gancho");
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const { novo } = await jiti.import("@/apps/montagem/state/store");
let ok = 0, falha = 0; const t = (n, c, x) => { if(c) ok++; else { falha++; console.log("  FALHA "+n+(x!==undefined ? " -> "+JSON.stringify(x) : "")); } };
const arq = (n) => "ar_"+n.repeat(32)+".jpg", comp = (n) => ({ nome:n+".jpg", url:"/api/arquivo/"+arq(n) }), ex = (n) => Object.assign(comp(n), { rep:true });
const pt = (valor, n, extras, o) => Object.assign({ valor, descricao:"Conta", ok:false }, n ? { comprovante:comp(n) } : {}, extras ? { extras } : {}, o || {}), li = (...partes) => ({ pid:"p1", tipo:"pagamento", forma:"pix", partes });
const le = (m) => (u) => { const k = Object.keys(m).find((n) => comp(n).url===u); return k ? m[k] : null; }, q = (l) => l.partes.map((p) => p.comprovante ? p.comprovante.nome[0] : "-").join("");
const V = le({ a:200, b:50, c:77 });

// ---- regra pura ----
const caso = li(pt(50, "a", [ex("b")]), pt(200, "a")), r = distribuirPorValor(caso, V);
t("caso real: cada Pix com o seu", q(r)==="ba", r);
t("o extra que virou principal sai dos extras", !r.partes[0].extras, r.partes[0]);
t("a troca fica no histórico da parte", r.partes[0].compTrocas.length===1 && r.partes[0].compTrocas[0].para.nome==="b.jpg" && !r.partes[1].compTrocas);
t("valor, conta e confirmação não mudam", r.partes.every((p, i) => p.valor===caso.partes[i].valor && p.descricao==="Conta" && p.ok===false));
t("repetir não muda nada", distribuirPorValor(r, V)===r);
t("ordem inversa (o certo é o segundo)", q(distribuirPorValor(li(pt(200, "a", [ex("b")]), pt(50, "a")), V))==="ab");
t("comprovantes invertidos entre as partes", q(distribuirPorValor(li(pt(200, "b"), pt(50, "a")), V))==="ab");
t("extra sem leitura: não mexe", distribuirPorValor(caso, le({ a:200 }))===caso);
t("principal sem leitura: não mexe", distribuirPorValor(caso, le({ b:50 }))===caso);
t("nenhum valor igual: não mexe", distribuirPorValor(caso, le({ a:200, b:49.99 }))===caso);
const unico = li(pt(50, "d", [ex("b")]), pt(200, "d")); t("um Pix só que paga as duas partes: não mexe", distribuirPorValor(unico, le({ d:250, b:50 }))===unico);
const conf = li(pt(50, "a", [ex("b")], { ok:true }), pt(200, "a")); t("parte já confirmada antes: não mexe", distribuirPorValor(conf, V, conf)===conf);
t("confirmada agora: recebe o certo antes de confirmar", q(distribuirPorValor(conf, V, caso))==="ba");
const dir = li(pt(50, "a", [ex("b")], { compHist:[{}] }), pt(200, "a")); t("comprovante tratado pela direção: não mexe", distribuirPorValor(dir, V)===dir);
const uma = li(pt(50, "a", [ex("b")])); t("pagamento com uma parte só: não mexe", distribuirPorValor(uma, V)===uma);
const dois = li(pt(50, "a", [ex("b"), ex("e")]), pt(200, "a")); t("dois arquivos do mesmo valor para um Pix: na dúvida, não mexe", distribuirPorValor(dois, le({ a:200, b:50, e:50 }))===dois);
t("duas partes de mesmo valor e dois arquivos: um para cada", q(distribuirPorValor(li(pt(50, "a", [ex("b"), ex("e")]), pt(50, "a"), pt(200, "a")), le({ a:200, b:50, e:50 })))==="bea");
const fora = distribuirPorValor(li(pt(50, "c", [ex("b")]), pt(200, "a")), V); t("nenhum arquivo some da linha", q(fora)==="ba" && comprovantesDaLinha(fora).length===3, fora);
t("parte sem comprovante recebe o dela", q(distribuirPorValor(li(pt(50, null), pt(200, "a", [ex("b")])), V))==="ba");
t("reenvio da representante não põe de volta como extra", comExtrasRep(r, extrasRepDaLinha(caso))===r);

// ---- servidor ----
const cha = "lf_LFR_PKT1", lf = (l) => ({ id:"LFR_PKT1", origem:"rep", nome:"Teste", linhas:[l] }); let sqls = [];
const banco = (m, quebra) => async (sql, p) => { sqls.push(sql); if(/^select/.test(sql)){ if(quebra) throw new Error("fora"); return { rows:Object.keys(m).filter((n) => p[0].includes(arq(n))).map((n) => ({ arquivo:arq(n), valor:m[n] })) }; } return { rows:[] }; };
let nv = { [cha]:lf(caso) }, mud = await comprovantePorValor(banco({ a:200, b:50 }), { [cha]:lf(caso) }, nv, [cha]);
t("servidor: troca e avisa a tela", mud.join()===cha && q(nv[cha].linhas[0])==="ba");
sqls = []; nv = { [cha]:lf(uma), dp_x:{} }; mud = await comprovantePorValor(banco({}), {}, nv, [cha, "dp_x"]); t("servidor: sem pagamento dividido não consulta o banco", !mud.length && !sqls.length);
sqls = []; nv = { [cha]:lf(caso) }; console.warn = () => {}; mud = await comprovantePorValor(banco({}, true), {}, nv, [cha]); t("servidor: banco falhou, grava como veio e desfaz só a leitura", !mud.length && q(nv[cha].linhas[0])==="aa" && /rollback to savepoint/.test(sqls[sqls.length-1]));
t("servidor: chave apagada não quebra", (await comprovantePorValor(banco({}), {}, { [cha]:null }, [cha])).length===0);

// ---- fila de leitura ----
t("extra de pagamento dividido entra na leitura", arqsNovosDe({}, { [cha]:lf(caso) }).sort().join()===[arq("a"), arq("b")].join());
t("ao dividir, o extra que já estava lá entra na leitura", arqsNovosDe({ [cha]:lf(uma) }, { [cha]:lf(caso) }).join()===arq("b"));
t("pagamento de uma conta só: extra continua sem leitura (sem custo)", arqsNovosDe({}, { [cha]:lf(uma) }).join()===arq("a"));

// ---- tela: o lançamento de Negociações acompanha ----
const lanc = (id, valor, n, extra) => Object.assign({ id, valor, origemPix:"dp1#"+n, fornId:2, chave:"2|2026-12-31", mes:"2026-12", limite:"2026-12-31", data:"2026-12-21", revendedora:"Teste", conta:"—", lf:{ repId:"LFR_PKT1", pid:"p1" }, arqNome:"a.jpg", arqKey:"", arqData:comp("a").url, aguardaComp:false, conferido:false }, extra || {});
const base = novo(), dp = { id:"dp1", pid:"p1", kitId:"KT1", origem:"rep", valor:250, status:"direcionado", divisoes:[{ via:"pix", parte:"pix#0", valor:50, destinoId:"d" }, { via:"pix", parte:"pix#0", valor:200, destinoId:"d" }] };
const tela = (e1) => reducer(Object.assign({}, base, { pf:Object.assign({}, base.pf, { lancamentos:[lanc(9001, 50, 0, e1), lanc(9002, 200, 1)] }), lancFin:[], dp:Object.assign({}, base.dp, { pix:[], kits:[] }) }), { type:"SYNC_MODULO", chave:"pag", conteudo:{ dp_dp1:dp, [cha]:lf(Object.assign({ valor:250, enviada:true }, r)) } }).pf.lancamentos;
let ls = tela(); t("tela: o lançamento de R$ 50,00 passa para o comprovante dele", ls.find((x) => x.id===9001).arqData===comp("b").url && ls.find((x) => x.id===9002).arqData===comp("a").url, ls);
t("tela: já conferido não muda", tela({ conferido:true }).find((x) => x.id===9001).arqData===comp("a").url);
t("tela: anexado direto em Negociações não muda", tela({ arqKey:"an_1", arqData:"2026-12-21" }).find((x) => x.id===9001).arqKey==="an_1");
console.log(falha ? "COMPROVANTE POR VALOR: "+falha+" falha(s), "+ok+" ok" : "COMPROVANTE POR VALOR OK "+ok+"/"+ok); process.exit(falha ? 1 : 0);
