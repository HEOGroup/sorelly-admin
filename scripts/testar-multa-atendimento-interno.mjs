// TESTE: a multa de remarcação da ficha da revendedora chega ao atendimento interno (Majorry, 10/12/2026, COR-1012-ZC6C).
// Caso real (anonimizado): atendimento criado pela agenda com remarcacoesLista vazia; a ficha tinha 1 remarcação com multa (DevMaster) e 1 falta isenta.
// Uso: node scripts/testar-multa-atendimento-interno.mjs   (saída 1 = alguma conferência falhou). Não grava nada.
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
globalThis.window = globalThis.window || { addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { remarcacoesDoAtendimento, resumoMulta } = await jiti.import("@/apps/montagem/domain/revendedoras-internas");
const { vezCobravel } = await jiti.import("@/apps/montagem/domain/consignado");
let ok = 0, falhou = 0; const conf = (nome, cond) => { if (cond) ok++; else { falhou++; console.log("FALHOU:", nome); } };

const registro = [
  { data:"2026-12-08", tipo:"remarcado", dia:"2026-12-10", hora:"10:00", isenta:false, origem:"devmaster", texto:"ACERTO REMARCADO" },
  { data:"2026-12-04", tipo:"nao_veio", dia:"", hora:"", isenta:true, motivo:"Outro", autorizado:"Gerente", origem:"sistema", ts:1 },
  { data:"2026-12-03", tipo:"marcado", dia:"2026-12-08", hora:"13:30", isenta:false, origem:"devmaster" },
  { data:"2026-11-09", tipo:"ciclo", ciclo:30, origem:"devmaster" },
];
const rev = { id:"RD1", internoId:"IRVRD1D20261210", registro, hist:[{ data:"2026-10-13", venda:446 }, { data:"2026-09-10", venda:500 }, { data:null }] };
const it = { id:"IRVRD1D20261210", revIntId:"RD1", data:"2026-12-10", status:"agendado", remarcacoesLista:[] };

const l = remarcacoesDoAtendimento(it, [rev]);
const ficha = resumoMulta(registro, rev.hist[0].data, "2026-12-10");
conf("atendimento vazio pega as 2 remarcações da ficha", l.length === 2);
conf("1 com multa, igual à ficha", vezCobravel(l) === 1 && ficha.cobraveis === 1);
conf("acha a ficha também só pelo internoId", vezCobravel(remarcacoesDoAtendimento(Object.assign({}, it, { revIntId:undefined }), [rev])) === 1);
conf("atendimento acertado usa a lista guardada", remarcacoesDoAtendimento(Object.assign({}, it, { status:"acertado" }), [rev]).length === 0);
conf("sem ficha usa a lista guardada", remarcacoesDoAtendimento(Object.assign({}, it, { remarcacoesLista:[{ isenta:false }] }), []).length === 1);
conf("não perde remarcação já guardada no atendimento", remarcacoesDoAtendimento(Object.assign({}, it, { remarcacoesLista:[{isenta:false},{isenta:false},{isenta:false}] }), [rev]).length === 3);
// venda deste acerto já registrada na DevMaster (hist[0] no dia do atendimento): o corte é a venda anterior, a multa continua
const rev2 = Object.assign({}, rev, { hist:[{ data:"2026-12-10", venda:378 }].concat(rev.hist) });
conf("venda do próprio dia não zera a multa", vezCobravel(remarcacoesDoAtendimento(it, [rev2])) === 1);
// remarcação de antes da última venda não conta
const rev3 = Object.assign({}, rev, { registro:[{ data:"2026-10-01", tipo:"remarcado", dia:"2026-10-05", hora:"09:00", isenta:false }] });
conf("remarcação do ciclo anterior não conta", remarcacoesDoAtendimento(it, [rev3]).length === 0);
// a mesma ocorrência gravada duas vezes conta uma vez
const rev4 = Object.assign({}, rev, { registro:registro.concat([Object.assign({}, registro[0], { origem:"sistema", ts:2 })]) });
conf("ocorrência repetida conta uma vez", vezCobravel(remarcacoesDoAtendimento(it, [rev4])) === 1);
// 21/12/2026 (caso Eduarda Portella): remarcação isenta no sistema e a mesma linha na DevMaster com a hora trocada depois (13:30 x 12:30)
const isentaSis = { data:"2026-12-08", tipo:"remarcado", dia:"2026-12-10", hora:"13:30", isenta:true, motivo:"Saúde", autorizado:"Ana Maria", origem:"sistema", ts:3 };
const rev5 = Object.assign({}, rev, { registro:[isentaSis, registro[0]] });
const l5 = remarcacoesDoAtendimento(it, [rev5]);
conf("DevMaster com hora trocada não duplica a isenta do sistema", l5.length === 1 && vezCobravel(l5) === 0);
// autorização escrita só na DevMaster também isenta a linha do sistema do mesmo dia
const rev6 = Object.assign({}, rev, { registro:[Object.assign({}, isentaSis, { isenta:false, autorizado:"" }), Object.assign({}, registro[0], { isenta:true })] });
conf("isenta na DevMaster vale para a do sistema", vezCobravel(remarcacoesDoAtendimento(it, [rev6])) === 0);
// sem linha do sistema, a da DevMaster continua cobrando
conf("só DevMaster com multa continua cobrando", vezCobravel(remarcacoesDoAtendimento(it, [Object.assign({}, rev, { registro:[registro[0]] })])) === 1);

console.log(ok + " ok" + (falhou ? ", " + falhou + " falharam" : ""));
process.exit(falhou ? 1 : 0);
