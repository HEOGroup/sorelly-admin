// Teste do prazo do acerto com visita de reposição no meio do ciclo (30/12/2026, caso Evellyn). Só memória: não abre banco, não grava.
// Rodar: node --import ./scripts/lib/alias-src.mjs scripts/testar-prazo-reposicao.mjs
import { reducer } from "@/apps/montagem/state/reducer";
import { primeiroMarcado, atrasoUteisDe } from "@/apps/montagem/domain/revendedoras-internas";
const base = { id:"RX1", nome:"Teste Prazo", ciclo:30, hist:[{data:"2026-11-30", venda:1000}], conds:[{t:"Kit principal", e:"2026-11-30", d:"2026-12-31"}], registro:[], contatos:[], agend:null, tipoAtend:"acerto" };
let ok = 0, falha = 0; const t = (n, c) => { if (c) ok++; else { falha++; console.log("FALHOU:", n); } };
// 1) reposição agendada para 09/12 e "marcado" 09/12 registrado na ficha
let s = { revInternas:[base], internos:[], lancFin:[] };
s = reducer(s, { type:"REVINT_AGENDAR", id:"RX1", data:"2026-12-09", hora:"14:00", tipo:"reposicao", imediato:true });
s = reducer(s, { type:"REVINT_REG", id:"RX1", tipo:"marcado", dia:"2026-12-09", hora:"14:00", por:"Tamara", quem:"Tamara" });
let r = s.revInternas[0];
t("reposição não grava o primeiro dia marcado", !r.primeira);
t("o registro guarda o tipo da visita", r.registro[0].atend==="reposicao");
t("reposição não conta como dia marcado do acerto", primeiroMarcado(r)==="");
// 2) depois o acerto é marcado para 30/12
s = reducer(s, { type:"REVINT_AGENDAR", id:"RX1", data:"2026-12-30", hora:"09:30", tipo:"acerto", imediato:true });
s = reducer(s, { type:"REVINT_REG", id:"RX1", tipo:"marcado", dia:"2026-12-30", hora:"09:30", por:"Majorry", quem:"Majorry" });
r = s.revInternas[0];
t("o acerto de 30/12 é o primeiro dia marcado", primeiroMarcado(r)==="2026-12-30");
t("acerto no dia marcado não tem atraso", atrasoUteisDe(r, "2026-12-30")===0);
// 3) acerto marcado continua contando o prazo
let s2 = { revInternas:[base], internos:[], lancFin:[] };
s2 = reducer(s2, { type:"REVINT_REG", id:"RX1", tipo:"marcado", dia:"2026-12-10", hora:"10:00", por:"T", quem:"T" });
t("acerto marcado grava o primeiro dia", !!s2.revInternas[0].primeira && s2.revInternas[0].primeira.dia==="2026-12-10");
t("acerto de 10/12 feito em 30/12 tem atraso", atrasoUteisDe(s2.revInternas[0], "2026-12-30")>5);
// 4) dado antigo sem o tipo continua como estava
t("primeiro dia antigo sem tipo continua valendo", primeiroMarcado(Object.assign({}, base, {primeira:{dia:"2026-12-09", desde:"2026-11-30"}}))==="2026-12-09");
console.log("Prazo com reposição: " + ok + " ok, " + falha + " falha(s)");
if (falha) process.exitCode = 1;
