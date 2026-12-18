// Teste da trava da ficha repetida na agenda interna (src/server/trava-revint.js). Rodar: node scripts/testar-trava-revint.mjs
import { protegerFichasRepetidas } from "../src/server/trava-revint.js";

let falhas = 0;
const ok = (cond, txt) => { console.log((cond ? "OK   " : "FALHA ") + txt); if (!cond) falhas++; };
const ids = (n) => n.revInternas.map((r) => r.id).join(",");

// 1. tela antiga cria RD de quem já tem ficha manual (caso Ingridy/Mayara): recusa
{
  const g = { revInternas: [{ id: "RA1", devmaster: "011064", nome: "Ingridy", agend: { data: "2026-12-18", hora: "17:00" }, internoId: "I1RA1" }] };
  const n = { revInternas: [...g.revInternas, { id: "RD11064", devmaster: "011064", nome: "Ingridy", agend: { data: "2026-12-18", hora: "17:00" } }] };
  const r = protegerFichasRepetidas(g, n);
  ok(r.length === 1 && r[0].id === "RD11064" && r[0].ficou === "RA1", "RD repetida recusada");
  ok(ids(n) === "RA1", "lista fica só com a ficha que já existia");
}
// 2. avulsa nova de quem já tem RD: recusa e avisa como avulsa; o agendamento passa para a RD sem agendamento
{
  const g = { revInternas: [{ id: "RD2927", devmaster: "2927", nome: "Mayara", situacao: "contatar" }] };
  const n = { revInternas: [{ id: "RA9", avulsa: true, devmaster: "002927", nome: "Mayara", agend: { data: "2026-12-20", hora: "11:00" }, internoId: "I9RA9", situacao: "agendada" }, ...g.revInternas] };
  const r = protegerFichasRepetidas(g, n);
  ok(r.length === 1 && r[0].avulsa, "avulsa repetida recusada e marcada como avulsa");
  ok(ids(n) === "RD2927" && n.revInternas[0].agend.data === "2026-12-20" && n.revInternas[0].internoId === "I9RA9" && n.revInternas[0].situacao === "agendada", "agendamento passou para a ficha que ficou");
}
// 3. trocar a RA pela RD na mesma gravação: vale
{
  const g = { revInternas: [{ id: "RA1", devmaster: "500" }] };
  const n = { revInternas: [{ id: "RD500", devmaster: "500" }] };
  ok(protegerFichasRepetidas(g, n).length === 0 && ids(n) === "RD500", "troca RA → RD na mesma gravação passa");
}
// 4. sem código, códigos diferentes, ficha já existente alterada: não mexe
{
  const g = { revInternas: [{ id: "RD1", devmaster: "1" }, { id: "RA2", devmaster: "" }] };
  const n = { revInternas: [{ id: "RD1", devmaster: "1", obs: "x" }, { id: "RA2", devmaster: "" }, { id: "RA3", devmaster: "" }, { id: "RD4", devmaster: "4" }] };
  ok(protegerFichasRepetidas(g, n).length === 0 && ids(n) === "RD1,RA2,RA3,RD4", "sem código e códigos novos entram");
}
// 5. duas fichas novas com o mesmo código na mesma gravação: entra só a primeira
{
  const g = { revInternas: [] };
  const n = { revInternas: [{ id: "RA5", devmaster: "77" }, { id: "RD77", devmaster: "077" }] };
  const r = protegerFichasRepetidas(g, n);
  ok(r.length === 1 && ids(n) === "RA5", "duas novas iguais: fica a primeira");
}
// 6. gravação sem revInternas ou módulo vazio: nada
ok(protegerFichasRepetidas({}, { revInternas: [{ id: "RD1", devmaster: "1" }] }).length === 0, "módulo sem lista guardada: não mexe");
ok(protegerFichasRepetidas({ revInternas: [] }, {}).length === 0, "gravação sem lista: não mexe");

console.log(falhas ? falhas + " falha(s)" : "TUDO OK");
process.exit(falhas ? 1 : 0);
