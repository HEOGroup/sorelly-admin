// Teste da trava da montagem no servidor (src/server/trava-montagem.js). Só memória: não toca em banco, servidor nem kit real.
// Simula o que a gravação do módulo "lst" faz: aplica a diferença da tela no que está guardado e roda a trava, uma gravação depois da outra (a linha do módulo fica travada).
// Rodar: node scripts/testar-trava-montagem.mjs
import { protegerMontagem } from "../src/server/trava-montagem.js";
import { aplicar, diff } from "../src/apps/montagem/lib/estado-patch.js";

let ok = 0, falhas = 0;
const confere = (nome, cond, extra) => { if (cond) ok++; else { falhas++; console.log("FALHOU: " + nome + (extra ? " -> " + extra : "")); } };

const kit = (id, st, extra) => Object.assign({ id, rev: "Rev " + id, status: st, montId: null, iniM: null, fimM: null, tempoM: null }, extra);
// "servidor" = estado guardado; grava(base, atual, quem) = a tela que tinha `base` manda a diferença para `atual`
const servidor = (kits) => ({ kits, listagens: [] });
function grava(guardado, base, atual, opc) {
  const op = diff(base, atual);
  const novo = Object.assign({}, guardado, { kits: op ? aplicar(guardado.kits, op) : guardado.kits });
  const r = protegerMontagem(guardado, novo, opc);
  return { estado: novo, r };
}

// 1. duas montadoras no mesmo kit: a primeira grava, a segunda (cópia velha) é devolvida
{
  const base = [kit(1, "pendente"), kit(2, "pendente")];
  let s = servidor(base);
  const a = grava(s, base, [kit(1, "montando", { montId: 3, iniM: 1000 }), kit(2, "pendente")]);
  s = a.estado; confere("1a primeira montadora pega o kit", s.kits[0].montId === 3 && a.r.devolvidos === 0);
  const b = grava(s, base, [kit(1, "montando", { montId: 5, iniM: 2000 }), kit(2, "pendente")]);
  confere("1b segunda montadora é devolvida", b.r.devolvidos === 1 && b.estado.kits[0].montId === 3 && b.estado.kits[0].iniM === 1000, JSON.stringify(b.estado.kits[0]));
}
// 2. repetição do início pela mesma montadora: fica o primeiro horário
{
  const g = servidor([kit(1, "montando", { montId: 3, iniM: 1000 })]);
  const base = [kit(1, "pendente")];
  const x = grava(g, base, [kit(1, "montando", { montId: 3, iniM: 9999 })]);
  confere("2 repetição mantém o primeiro início", x.estado.kits[0].iniM === 1000 && x.estado.kits[0].montId === 3);
  const y = grava(g, g.kits, g.kits);
  confere("2b mesma gravação repetida não muda nada", y.r.devolvidos === 0 && JSON.stringify(y.estado.kits) === JSON.stringify(g.kits));
}
// 3. uma montadora não começa o segundo kit enquanto tem outro em montagem
{
  const g = servidor([kit(1, "montando", { montId: 3, iniM: 1000 }), kit(2, "pendente")]);
  const base = [kit(1, "pendente"), kit(2, "pendente")];
  const x = grava(g, base, [kit(1, "montando", { montId: 3, iniM: 1000 }), kit(2, "montando", { montId: 3, iniM: 3000 })]);
  confere("3a segundo kit da mesma montadora é devolvido", x.r.devolvidos === 1 && x.estado.kits[1].status === "pendente");
  const y = grava(g, g.kits, [kit(1, "montado", { montId: 3, iniM: 1000, fimM: 2500 }), kit(2, "montando", { montId: 3, iniM: 3000 })]);
  confere("3b concluir um e começar outro na mesma gravação passa", y.r.devolvidos === 0 && y.estado.kits[1].status === "montando", JSON.stringify(y.r));
}
// 4. conclusão antes do início
{
  const g = servidor([kit(1, "pendente")]);
  const x = grava(g, g.kits, [kit(1, "montado", { montId: 3, iniM: 1, fimM: 2 })]);
  confere("4a conclusão sem início é devolvida", x.r.devolvidos === 1 && x.estado.kits[0].status === "pendente");
  const d = grava(g, g.kits, [kit(1, "montado", { montId: 3, iniM: 1, fimM: 2 })], { diretoria: true });
  confere("4b Diretoria pode corrigir sem início", d.r.devolvidos === 0 && d.estado.kits[0].status === "montado");
  const g2 = servidor([kit(1, "montando", { montId: 3 })]);   // montando sem iniM válido
  const z = grava(g2, g2.kits, [kit(1, "montado", { montId: 3, fimM: 5 })]);
  confere("4c montando sem início válido não conclui", z.r.devolvidos === 1);
}
// 5. conclusão duplicada
{
  const g = servidor([kit(1, "montado", { montId: 3, iniM: 1000, fimM: 2000, tempoM: 1000 })]);
  const base = [kit(1, "montando", { montId: 3, iniM: 1000 })];
  const x = grava(g, base, [kit(1, "montado", { montId: 3, iniM: 1000, fimM: 2600, tempoM: 1600 })]);
  confere("5a conclusão repetida com outro fim é devolvida", x.r.devolvidos === 1 && x.estado.kits[0].fimM === 2000);
  const y = grava(g, base, [kit(1, "montado", { montId: 3, iniM: 1000, fimM: 2000, tempoM: 1000 })]);
  confere("5b mesma conclusão (mesmo fim) passa", y.r.devolvidos === 0);
}
// 6. fluxos legítimos continuam: concluir, aprovação da supervisão, devolver para ajuste, retomar
{
  const g = servidor([kit(1, "montando", { montId: 3, iniM: 1000 })]);
  const a = grava(g, g.kits, [kit(1, "montado", { montId: 3, iniM: 1000, fimM: 2000 })]);
  confere("6a concluir de montando passa", a.r.devolvidos === 0 && a.estado.kits[0].status === "montado");
  const g2 = servidor([kit(1, "supervisao", { montId: 3, iniM: 1000, fimM: 2000 })]);
  const b = grava(g2, g2.kits, [kit(1, "montado", { montId: 3, iniM: 1000, fimM: 2000, supId: 11 })]);
  confere("6b aprovação da supervisão (mesmo fim) passa", b.r.devolvidos === 0 && b.estado.kits[0].status === "montado");
  const c = grava(g2, g2.kits, [kit(1, "ajuste", { montId: 3 })]);
  confere("6c devolver para ajuste passa", c.r.devolvidos === 0 && c.estado.kits[0].status === "ajuste");
  const g3 = servidor([kit(1, "ajuste", { montId: 3 })]);
  const d = grava(g3, g3.kits, [kit(1, "montando", { montId: 3, iniM: 7000 })]);
  confere("6d ajuste volta a montando para a mesma montadora", d.r.devolvidos === 0 && d.estado.kits[0].iniM === 7000);
  const e = grava(g, g.kits, [kit(1, "montando", { montId: 3, iniM: 1000, sep: { colares: true } })]);
  confere("6e marcar o que separou (sep) passa", e.r.devolvidos === 0 && e.estado.kits[0].sep.colares === true);
}
// 7. kit que já passou da montagem não volta para montando
{
  const g = servidor([kit(1, "bipado", { montId: 3, iniM: 1000, fimM: 2000 })]);
  const x = grava(g, [kit(1, "pendente")], [kit(1, "montando", { montId: 4, iniM: 9000 })]);
  confere("7 kit bipado não volta para montando", x.r.devolvidos === 1 && x.estado.kits[0].status === "bipado");
}
// 8. devolução para a fila (07/12/2026): só com a tentativa desta montagem no histórico
{
  const g = servidor([kit(1, "montando", { montId: 3, iniM: 1000 })]);
  const a = grava(g, g.kits, [kit(1, "pendente", { montId: null, iniM: null, tentativas: [{ montId: 3, iniM: 1000, devEm: 5000, devPor: 3 }] })]);
  confere("8a devolução com a tentativa atual passa", a.r.devolvidos === 0 && a.estado.kits[0].status === "pendente" && a.estado.kits[0].montId === null);
  const g2 = servidor([kit(1, "montando", { montId: 4, iniM: 9000, tentativas: [{ montId: 3, iniM: 1000, devEm: 5000, devPor: 3 }] })]);   // a 3 devolveu e a 4 já assumiu
  const b = grava(g2, [kit(1, "montando", { montId: 3, iniM: 1000 })], [kit(1, "pendente", { montId: null, iniM: null, tentativas: [{ montId: 3, iniM: 1000, devEm: 5200, devPor: 3 }] })]);
  confere("8b devolução repetida não tira o kit de quem assumiu", b.r.devolvidos === 1 && b.estado.kits[0].status === "montando" && b.estado.kits[0].montId === 4);
  const c = grava(g, g.kits, [kit(1, "pendente", { montId: null, iniM: null })]);
  confere("8c tela antiga (sem tentativa) não tira o kit de quem está montando", c.r.devolvidos === 1 && c.estado.kits[0].status === "montando" && c.estado.kits[0].montId === 3);
  const d = grava(g, g.kits, [kit(1, "pendente", { montId: null, iniM: null })], { diretoria: true });
  confere("8d a Diretoria pode corrigir", d.r.devolvidos === 0 && d.estado.kits[0].status === "pendente");
  const g3 = servidor([kit(1, "pendente", { tentativas: [{ montId: 3, iniM: 1000, devEm: 5000, devPor: 3 }] })]);
  const f = grava(g3, g3.kits, [kit(1, "montando", { montId: 4, iniM: 9000, tentativas: g3.kits[0].tentativas })]);
  confere("8e outra montadora assume o kit devolvido", f.r.devolvidos === 0 && f.estado.kits[0].montId === 4);
}

console.log(falhas ? falhas + " falha(s), " + ok + " ok" : "OK: " + ok + " conferências passaram");
process.exit(falhas ? 1 : 0);
