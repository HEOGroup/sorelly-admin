// TESTE: mais de um comprovante no mesmo pagamento da representante (Marcus, 10/12/2026: "liberar, tirar essas travas"; casos Vanessa e Jessica).
// Regras puras (domain/comprovantes-rep.js) e o reducer da tela (REP_PAG comprovante_extra e comprovante), em memória. Não toca no banco.
// Uso: node scripts/testar-varios-comprovantes-rep.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(), guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const C = await jiti.import("@/apps/montagem/domain/comprovantes-rep");
const { reducer } = await jiti.import("@/apps/montagem/state/reducer"); const { novo: inicial } = await jiti.import("@/apps/montagem/state/store");
let ok = 0, falhou = 0; const conf = (nome, cond) => { if (cond) ok++; else { falhou++; console.log("FALHOU:", nome); } };

// Caso Sandra (anonimizado): Pix de 656,20 dividido pelo Financeiro em 571,00 + 85,20, cada parte com o seu comprovante
const sandra = { pid:"p1", valor:656.2, partes:[{ descricao:"Conta A", valor:571, ok:false, comprovante:{ nome:"a.jpg", url:"/api/arquivo/ar_a.jpg" } }, { descricao:"Conta A", valor:85.2, ok:false, comprovante:{ nome:"b.jpg", url:"/api/arquivo/ar_b.jpg" } }] };
conf("os dois comprovantes das partes aparecem para ela", C.comprovantesDaLinha(sandra).length === 2);

const lf = (linha) => [{ id:"LFR_PK1", linhas:[linha] }, { id:"LFR_PK2", linhas:[{ pid:"p1", valor:10, partes:[{ ok:false }] }] }];
const linha = (st) => st[0].linhas[0];
let st = lf({ pid:"p1", valor:100, partes:[{ descricao:"", valor:100, ok:false, comprovante:{ nome:"1.jpg", url:"data:1" } }] });
st = C.repExtraComprovante(st, "K1", "p1", { anexo:{ nome:"2.jpg", dados:"data:2" } });
conf("junta o segundo comprovante na mesma parte", (linha(st).partes[0].extras || []).length === 1 && linha(st).partes[0].extras[0].rep === true);
conf("não mexe no pagamento de mesmo pid de outro acerto", !st[1].linhas[0].partes[0].extras);
st = C.repExtraComprovante(st, "K1", "p1", { anexo:{ nome:"3.jpg", dados:"data:3" } });
conf("três arquivos no pagamento", C.comprovantesDoPagamento(st, "K1", "p1").length === 3);
st = C.repExtraComprovante(st, "K1", "p1", { tirar:"data:2" });
conf("tira só o escolhido", C.comprovantesDoPagamento(st, "K1", "p1").map((c) => c.nome).join() === "1.jpg,3.jpg");
for (let i = 0; i < C.MAX_EXTRAS_REP + 3; i++) st = C.repExtraComprovante(st, "K1", "p1", { anexo:{ nome:"x"+i+".jpg", dados:"data:x"+i } });
conf("no máximo " + C.MAX_EXTRAS_REP + " a mais", C.extrasRepDaLinha(linha(st)).length === C.MAX_EXTRAS_REP);

// extras do Financeiro (sem rep) ficam; parte confirmada não muda
const fin = { pid:"p1", valor:100, partes:[{ descricao:"A", valor:60, ok:true, comprovante:{ nome:"f.jpg", url:"u:f" }, extras:[{ nome:"g.jpg", url:"u:g" }] }, { descricao:"B", valor:40, ok:false, extras:[{ nome:"h.jpg", url:"u:h" }] }] };
const f2 = C.comExtrasRep(fin, [{ nome:"r.jpg", url:"u:r", rep:true }]);
conf("parte confirmada fica igual", f2.partes[0] === fin.partes[0]);
conf("vai para a primeira parte não confirmada, depois do extra do Financeiro", f2.partes[1].extras.map((x) => x.url).join() === "u:h,u:r");
const f3 = C.comExtrasRep(f2, []);
conf("ela tira o dela e o do Financeiro fica", f3.partes[1].extras.map((x) => x.url).join() === "u:h");
conf("sem mudança devolve a mesma linha", C.comExtrasRep(f3, []) === f3);
const tudoOk = { pid:"p1", partes:[{ ok:true, comprovante:{ nome:"f", url:"u:f" } }] };
conf("pagamento todo confirmado não recebe extra", C.comExtrasRep(tudoOk, [{ nome:"r", url:"u:r", rep:true }]) === tudoOk);
// servidor (rep-pag): a lista que chega da tela dela vale só pelos rep:true; não dá para ela colocar extra "do Financeiro"
const tela = { pid:"p1", partes:[{ ok:false, extras:[{ nome:"falso", url:"u:falso" }, { nome:"r", url:"u:r", rep:true }] }] };
conf("da tela dela só entram os marcados como dela", C.extrasRepDaLinha(tela).map((x) => x.url).join() === "u:r");

// reducer: o botão "+ Outro comprovante" e a troca do principal
let s = Object.assign({}, inicial(), { lancFin:[{ id:"LFR_PK9", origem:"rep", pedidoRep:"K9", linhas:[{ pid:"q1", tipo:"pagamento", forma:"pix", valor:50, partes:[{ descricao:"", valor:50, ok:false, comprovante:{ nome:"1.jpg", url:"data:1" } }] }] }] });
s = reducer(s, { type:"REP_PAG", op:"comprovante_extra", kitId:"K9", pid:"q1", anexo:{ nome:"2.jpg", tipo:"image/jpeg", dados:"data:2", tamanho:1 } });
conf("reducer junta o outro comprovante", C.comprovantesDoPagamento(s.lancFin, "K9", "q1").length === 2);
s = reducer(s, { type:"REP_PAG", op:"comprovante", kitId:"K9", pid:"q1", anexo:{ nome:"1b.jpg", tipo:"image/jpeg", dados:"data:1b", tamanho:1 } });
conf("trocar o principal não perde o outro", C.comprovantesDoPagamento(s.lancFin, "K9", "q1").map((c) => c.nome).join() === "1b.jpg,2.jpg");
s = reducer(s, { type:"REP_PAG", op:"comprovante_extra", kitId:"K9", pid:"q1", tirar:"data:2" });
conf("reducer tira o outro", C.comprovantesDoPagamento(s.lancFin, "K9", "q1").length === 1);
const s0 = reducer(s, { type:"REP_PAG", op:"comprovante_extra", kitId:"K9", pid:"q1" });
conf("sem arquivo e sem tirar nada não muda", s0 === s);

// trocar o arquivo até o Financeiro confirmar (16/12/2026, Leonardo)
const U = (x) => ({ nome:x+".jpg", url:"/api/arquivo/ar_"+x+".jpg" }), parte = (o) => Object.assign({ descricao:"A", valor:60, ok:false, comprovante:U("a") }, o);
const troca = (l, nome, dp) => C.repComprovante([{ id:"LFR_PK1", linhas:[l] }], "K1", "p1", { nome:nome+".jpg", dados:U(nome).url }, dp), lin = (r) => r.lancFin[0].linhas[0];
let t = troca({ pid:"p1", partes:[parte(), parte({ valor:40, descricao:"B" })] }, "b");
conf("troca depois da conta: só o arquivo muda", t.ok && lin(t).partes.map((q) => q.comprovante.nome+q.descricao+q.valor+q.ok).join() === "b.jpgA60false,b.jpgB40false");
conf("o novo diz qual arquivo ele substitui", lin(t).partes[0].comprovante.trocaDe.join() === U("a").url);
t = troca(lin(t), "c"); conf("troca em cima de troca guarda os dois antigos", lin(t).partes[0].comprovante.trocaDe.join() === [U("a").url, U("b").url].join());
t = troca({ pid:"p1", partes:[parte({ descricao:"" })] }, "b"); conf("antes da conta também troca", t.ok && lin(t).partes[0].comprovante.nome === "b.jpg");
[["parte confirmada", { pid:"p1", partes:[parte(), parte({ ok:true })] }], ["já tratado pela direção", { pid:"p1", partes:[parte({ compHist:[{ ts:1 }] })] }]].forEach(([n, l]) => {
  const x = troca(l, "b"); conf(n+": não troca e avisa", !x.ok && lin(x).partes[0].comprovante.nome === "a.jpg" && !C.podeTrocarComprovante(l)); });
conf("recebimento baixado não troca; estornado troca", !troca({ pid:"p1", partes:[parte()] }, "b", { recebimentos:[{ valor:1 }] }).ok && troca({ pid:"p1", partes:[parte()] }, "b", { recebimentos:[{ valor:1, estornadoEm:1 }] }).ok);
conf("tirar depois da conta continua bloqueado", C.repComprovante([{ id:"LFR_PK1", linhas:[{ pid:"p1", partes:[parte()] }] }], "K1", "p1", null).lancFin[0].linhas[0].partes[0].comprovante.nome === "a.jpg");
t = C.repExtraComprovante([{ id:"LFR_PK1", linhas:[{ pid:"p1", partes:[parte({ extras:["x", "y", "z"].map((n) => Object.assign(U(n), { rep:true })) })] }] }], "K1", "p1", { trocar:U("y").url, anexo:{ nome:"n.jpg", dados:U("n").url } });
conf("comprovante a mais troca na mesma posição", t[0].linhas[0].partes[0].extras.map((x) => x.nome).join() === "x.jpg,n.jpg,z.jpg");
console.log(ok + " conferências certas, " + falhou + " falharam");
process.exit(falhou ? 1 : 0);
