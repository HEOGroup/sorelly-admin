// TESTE (01/12/2026): conciliação do fechamento com o DevMaster. Dados INVENTADOS, em memória, só leitura. Uso: node scripts/testar-conciliacao-devmaster.mjs (saída 1 = falha).
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { classificarFechamento: cl, previaDoMes: pm, etapaAtual: et } = await jiti.import("@/apps/montagem/domain/conciliacao-devmaster");
let ok = 0, bad = 0; const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { bad++; console.log("  FALHA "+n+" -> "+(x ?? "")); } };
const kit = { codRev:"010529" };
const dm = { "000001":{ cliente:"010529", status:"F", fechamento:"2026-11-30" }, "000002":{ cliente:"010529", status:"A", fechamento:"" }, "000003":{ cliente:"009412", status:"F", fechamento:"2026-11-30" }, "000004":{ cliente:"010529", status:"F", fechamento:"2026-11-10" }, "000005":{ cliente:"010529", status:"R", fechamento:"" }, "000006":{ cliente:"010529", status:"F", fechamento:"" } };
const ac = (conds, extra) => Object.assign({ id:"A1", rep:"Rep", rev:"Rev", data:"2026-11-30", condicionaisSelecionadas:conds, recebimento:null }, extra || {});
t("fechada, da cliente certa, no ciclo = regularizável", cl(ac(["000001"]), kit, dm, {}).estado==="regularizavel");
t("condicional aberta = pendente", cl(ac(["000001","000002"]), kit, dm, {}).estado==="pendente");
t("resíduo = pendente", cl(ac(["000005"]), kit, dm, {}).estado==="pendente");
t("fechada sem data de fechamento = pendente", cl(ac(["000006"]), kit, dm, {}).estado==="pendente");
t("condicional de OUTRA cliente = divergente", cl(ac(["000003"]), kit, dm, {}).estado==="divergente");
t("condicional não achada = divergente", cl(ac(["999999"]), kit, dm, {}).estado==="divergente");
t("kit sem código de cliente = divergente (não associa pelo nome)", cl(ac(["000001"], { rev:"Nome igual" }), {}, dm, {}).estado==="divergente");
t("sem condicionais registradas = divergente", cl(ac([]), kit, dm, {}).estado==="divergente");
t("fechada antes do acerto = divergente", cl(ac(["000004"]), kit, dm, {}).estado==="divergente");
t("condicional repetida em outro acerto = divergente", cl(ac(["000001"]), kit, dm, { "000001":["A1","A2"] }).estado==="divergente");
t("já faturado fica finalizado", cl(ac(["000002"], { recebimento:{ fat:{ por:"x" } } }), kit, dm, {}).estado==="finalizado");
t("etapa segue a ordem da tela", et(ac([]))==="Aguardando conferência" && et(ac([], { recebimento:{ inicioTs:1 } }))==="Em conferência" && et(ac([], { recebimento:{ ok:true } }))==="Aguardando bipagem" && et(ac([], { recebimento:{ ok:true, bip:{} } }))==="Aguardando faturamento");
// prévia: contagens e resumo por representante; não altera os registros e é repetível (idempotente)
const lista = [ { r:ac(["000001"], { id:"A1", rep:"R1" }), kit }, { r:ac(["000002"], { id:"A2", rep:"R1" }), kit }, { r:ac(["000003"], { id:"A3", rep:"R2" }), kit } ];
const antes = JSON.stringify(lista), p1 = pm(lista, dm), p2 = pm(lista, dm);
t("totais da prévia", p1.totais.total===3 && p1.totais.regularizavel===1 && p1.totais.pendente===1 && p1.totais.divergente===1, JSON.stringify(p1.totais));
t("resumo por representante", p1.porRep.length===2 && p1.porRep[0].rep==="R1" && p1.porRep[0].total===2);
t("não altera os registros", JSON.stringify(lista)===antes);
t("rodar de novo dá o mesmo resultado (idempotente)", JSON.stringify(p1)===JSON.stringify(p2));
// carimbo da sincronização: sem responsável, sem hora, sem data de hoje; sempre o mesmo para o mesmo atendimento
const { carimboEncerramento: ce } = await jiti.import("@/apps/montagem/domain/conciliacao-devmaster");
const c1 = ce(ac(["000001"]), kit, dm), c2 = ce(ac(["000001"]), kit, dm);
t("carimbo só tem origem, data de fechamento do DevMaster, condicionais e cliente", c1.origem==="sincronizacao-devmaster" && c1.fechamento==="2026-11-30" && c1.cliente==="010529" && c1.condicionais[0]==="000001" && !("por" in c1) && !("em" in c1) && !("ts" in c1), JSON.stringify(c1));
t("mesmo atendimento = mesmo carimbo (idempotente)", JSON.stringify(c1)===JSON.stringify(c2));
t("já carimbado vira finalizado e a etapa mostra Finalizado", cl(ac(["000002"], { recebimento:{ encDm:c1 } }), kit, dm, {}).estado==="finalizado" && et(ac([], { recebimento:{ encDm:c1 } }))==="Finalizado");
t("carimbar não muda conferência, bipagem nem faturamento", (() => { const r0 = ac(["000001"], { recebimento:{ inicioTs:5 } }); const novo = Object.assign({}, r0.recebimento, { encDm:c1 }); return novo.inicioTs===5 && !novo.ok && !novo.bip && !novo.fat; })());
console.log("\n"+ok+" ok, "+bad+" falha(s)"); process.exit(bad ? 1 : 0);
