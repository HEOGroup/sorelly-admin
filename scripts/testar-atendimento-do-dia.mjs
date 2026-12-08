// TESTE: UM ATENDIMENTO POR DIA NO ATENDIMENTO SORELLY (08/12/2026, relatório do Atendimento de 28/11 a 08/12, itens 17, 18 e 20).
// Confere que a agenda de hoje não abre o atendimento do mês anterior (código antigo IRV + revendedora) e que o atendimento começado em outro dia
// e remarcado para hoje é separado (o antigo volta para o dia dele; o de hoje nasce limpo). Uso: node scripts/testar-atendimento-do-dia.mjs. Só memória.
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const RI = await jiti.import("@/apps/montagem/domain/revendedoras-internas");
const red = await jiti.import("@/apps/montagem/state/reducer");
const reducer = red.reducer || red.default;

let ok = 0, erro = 0; const falhas = [];
const confere = (nome, obtido, esperado) => { if(JSON.stringify(obtido)===JSON.stringify(esperado)) ok++; else { erro++; falhas.push(nome+": obtido "+JSON.stringify(obtido)+", esperado "+JSON.stringify(esperado)); } };
const hoje = RI.isoDe(new Date()), ts = (iso) => Date.parse(iso+"T10:00:00");
const rev = (id, extra) => Object.assign({id, nome:"Teste "+id, ciclo:30, situacao:"agendada", agend:{data:hoje, hora:"09:00"}, internoId:"IRV"+id, hist:[{}, {}, {}], contatos:[], registro:[], conds:[]}, extra||{});
const base = (internos, revs, lancFin) => ({internos, revInternas:revs, lancFin:lancFin||[], intAbas:[], usuario:"teste", versoesRegras:[]});

console.log("1. Código do dia");
confere("IRV + código + D + data", RI.idAtendimentoDoDia("RD5117", "2026-12-08"), "IRVRD5117D20261208");

console.log("2. Agendada hoje com acerto do mês anterior (Jessica, Ana Carolina): cria atendimento novo do dia");
let s = base([{id:"IRVRD5117", revIntId:"RD5117", nome:"Teste RD5117", data:"2026-11-10", status:"acertado", inicioTs:ts("2026-11-10")}], [rev("RD5117")]);
let s2 = reducer(s, {type:"REVINT_ATENDER", id:"RD5117", internoId:RI.idAtendimentoDoDia("RD5117", hoje)});
const novoJ = (s2.internos||[]).find(x => x.id===RI.idAtendimentoDoDia("RD5117", hoje));
confere("atendimento novo existe", !!novoJ, true);
confere("atendimento novo é de hoje e está agendado", novoJ && [novoJ.data, novoJ.status, novoJ.inicioTs||null], [hoje, "agendado", null]);
confere("acerto de novembro continua igual", s2.internos.find(x => x.id==="IRVRD5117").data, "2026-11-10");
confere("revendedora aponta para o atendimento de hoje", s2.revInternas[0].internoId, RI.idAtendimentoDoDia("RD5117", hoje));
confere("clicar de novo não cria outro", reducer(s2, {type:"REVINT_ATENDER", id:"RD5117", internoId:RI.idAtendimentoDoDia("RD5117", hoje)}).internos.length, s2.internos.length);

console.log("3. Atendimento começado em 11/11 e levado para hoje (Camilla): separa");
const camilla = {id:"IRVRD9369", revIntId:"RD9369", nome:"Teste RD9369", data:hoje, status:"agendado", inicioTs:ts("2026-11-11"), iniciadoPor:"Geisimara", bipou:"Geisimara", chegada:"10:03", rascunho:{vendaBruta:900}, condicionais:[{numero:"1"}]};
confere("reconhece começo de outro dia", RI.inicioDeOutroDia(camilla), true);
confere("começado hoje não é antigo", RI.inicioDeOutroDia(Object.assign({}, camilla, {inicioTs:Date.now()})), false);
confere("acertado não é antigo", RI.inicioDeOutroDia(Object.assign({}, camilla, {status:"acertado"})), false);
s = Object.assign(base([camilla], [rev("RD9369", {conds:[{n:"777", v:500, p:20}]})], [{id:"LFIRVRD9369", internoId:"IRVRD9369", por:"Natalia"}]), {intSel:"IRVRD9369", intAbas:["IRVRD9369"]});
s2 = reducer(s, {type:"INT_SEPARAR_DIA", id:"IRVRD9369"});
const antigoC = s2.internos.find(x => x.id==="IRVRD9369"), novoC = s2.internos.find(x => x.id===RI.idAtendimentoDoDia("RD9369", hoje));
confere("antigo volta para 11/11 com o rascunho", antigoC && [antigoC.data, !!antigoC.rascunho, antigoC.iniciadoPor], ["2026-11-11", true, "Geisimara"]);
confere("novo de hoje nasce limpo", novoC && [novoC.data, novoC.status, novoC.inicioTs, novoC.iniciadoPor, novoC.bipou, novoC.rascunho, novoC.chegada], [hoje, "agendado", undefined, undefined, undefined, undefined, undefined]);
confere("novo traz as condicionais de hoje", novoC && novoC.condicionais.map(c => c.numero), ["777"]);
confere("tela passa para o novo", [s2.intSel, s2.intAbas], [novoC && novoC.id, [novoC && novoC.id]]);
confere("revendedora aponta para o novo", s2.revInternas[0].internoId, novoC && novoC.id);
confere("separar de novo não muda nada", reducer(s2, {type:"INT_SEPARAR_DIA", id:"IRVRD9369"}), s2);

console.log("4. Agendar de novo quem já foi começada em outro dia: não move o antigo");
const amanha = RI.isoDe(new Date(Date.now()+86400000*3));
s = base([Object.assign({}, camilla, {data:"2026-11-11"})], [rev("RD9369", {agend:null, situacao:"contato"})]);
s2 = reducer(s, {type:"REVINT_AGENDAR", id:"RD9369", data:amanha, hora:"09:00", imediato:true});
confere("antigo fica em 11/11", s2.internos.find(x => x.id==="IRVRD9369").data, "2026-11-11");
const novoAg = s2.internos.find(x => x.id!=="IRVRD9369");
confere("cria atendimento novo no dia marcado", novoAg && [novoAg.data, novoAg.inicioTs||null], [amanha, null]);
console.log("5. Agendar de novo quem NÃO foi começada: move o mesmo atendimento, sem quem abriu");
s = base([{id:"I1RD1", revIntId:"RD1", nome:"Teste RD1", data:"2026-11-20", status:"agendado", bipou:"Natalia"}], [rev("RD1", {internoId:"I1RD1"})]);
s2 = reducer(s, {type:"REVINT_AGENDAR", id:"RD1", data:amanha, hora:"10:00", imediato:true});
confere("move para o dia novo", [s2.internos.length, s2.internos[0].data, s2.internos[0].bipou], [1, amanha, null]);

console.log("6. Listagem: cancelar quem tem acerto antigo não apaga o acerto (mesmo código)");
s = base([{id:"IRVRD5117", revIntId:"RD5117", nome:"Teste RD5117", data:"2026-11-10", status:"acertado"}], [rev("RD5117")]);
s2 = reducer(s, {type:"REVINT_REG", id:"RD5117", tipo:"desmarcado", motivo:"Teste", por:"teste"});
confere("acerto de novembro continua acertado", s2.internos.find(x => x.id==="IRVRD5117").status, "acertado");
confere("cancelamento de hoje tem código próprio", !!s2.internos.find(x => x.id===RI.idAtendimentoDoDia("RD5117", hoje) && x.status==="cancelado"), true);

console.log(erro ? "\nFALHOU: "+erro+" de "+(ok+erro)+"\n- "+falhas.join("\n- ") : "\nOK: "+ok+" conferências");
process.exit(erro ? 1 : 0);
