// TESTE (09/12/2026): kit novo entregue pela representante (Entreguei) e conferido pelo agendamento. Dados INVENTADOS, em memória, sem banco.
// Confere: (1) só conta como conferida a condicional assinada recebida (prom.ok) ou a conferência terminada (ok); (2) só o registro de kit novo do Entreguei
// (com knId e data) muda o quadro da Michele; (3) o registro montado do rpf aparece como kit novo na Entrega na empresa e no Consolidado.
// Uso: node scripts/testar-kit-novo-entregue.mjs (saída 1 = falha).
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { condicionalConferida: cc, ehEntregaDeKitNovo: eh } = await jiti.import("@/server/kn-condicional");
const { montarAcertos } = await jiti.import("@/apps/montagem/domain/app-rep");
let ok = 0, bad = 0; const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { bad++; console.log("  FALHA "+n+" -> "+(x ?? "")); } };

t("sem recebimento: não conferida", !cc({}) && !cc(null) && !cc({ recebimento: null }));
t("conferência só iniciada: não conferida", !cc({ recebimento: { inicioTs: 1, por: "x" } }));
t("condicional assinada recebida (prom.ok): conferida", cc({ recebimento: { prom: { ok: true } } }));
t("conferência terminada (ok): conferida", cc({ recebimento: { ok: true, fimTs: 2 } }));
t("desfeita (ok false, prom false): não conferida", !cc({ recebimento: { ok: false, prom: { ok: false } } }));

const reg = { id: "KNK11-999", knId: "KNK11-999", tipo: "kit_novo_entrega", tipoKit: "kit_novo", rev: "Revendedora Teste", rep: "Rep Teste", repCod: "ZZ", data: "2026-12-09", hora: "10:00",
  condicionais: ["26500000"], condicionaisSelecionadas: ["26500000"], recebimento: null, origem: "app" };
t("registro do Entreguei: muda o quadro", eh(reg));
t("acerto comum: não muda o quadro", !eh(Object.assign({}, reg, { tipo: "acerto" })));
t("kit novo do app antigo (sem knId): não muda o quadro", !eh(Object.assign({}, reg, { knId: undefined })));
t("registro cancelado: não muda o quadro", !eh(Object.assign({}, reg, { cancelado: { em: "x" } })));
t("registro sem data válida: não muda o quadro", !eh(Object.assign({}, reg, { data: "09/12" })));

const rpf = { ["a_" + reg.id]: reg, ["ax_" + reg.id]: { recebimento: { prom: { ok: true } } }, ["ar_" + reg.id]: { cond: { ok: true, ts: 1 } } };
const lista = montarAcertos(rpf), r = lista[0] || {};
t("o registro entra na lista de atendimentos", lista.length === 1 && r.id === reg.id, JSON.stringify(lista));
t("Entrega na empresa: é kit novo da representante", r.origem !== "interno" && r.rep === "Rep Teste" && (r.tipo === "acerto" || r.tipo === "kit_novo_entrega"));
t("Entrega na empresa: leva o número da condicional", (r.condicionaisSelecionadas || []).join() === "26500000");
t("a marca da representante (entreguei a condicional) chega ao agendamento", r.recebimento && r.recebimento.rep && r.recebimento.rep.cond && r.recebimento.rep.cond.ok === true);
t("a conferência do agendamento fica no recebimento", cc({ recebimento: r.recebimento }));

console.log("\n" + ok + " ok, " + bad + " falha(s)");
process.exit(bad ? 1 : 0);
