// PERSISTÊNCIA DOS BRINDES (06/12/2026, incidente Vanuza: acerto pago inteiro foi gravado sem os 5 brindes lançados).
// Não confere só a conta: confere que as PEÇAS lançadas continuam no registro depois de finalizar, depois de recarregar, no Resumo e no Consolidado.
// Uso: node scripts/testar-brindes-persistencia.mjs   (só memória; não grava em banco)
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const C = await jiti.import("@/apps/montagem/domain/consignado");
const { derivarAcerto, FORM_ACERTO_VAZIO } = await jiti.import("@/apps/montagem/domain/acerto-derivado");
const { resumoDoRegistro } = await jiti.import("@/apps/montagem/domain/resumo-acerto");
const { reducer } = await jiti.import("@/apps/montagem/state/reducer"); const { novo: inicial } = await jiti.import("@/apps/montagem/state/store");
let ok = 0, falha = 0;
const t = (nome, cond, det) => { if(cond){ ok++; console.log("  OK   "+nome); } else { falha++; console.log("  FALHA "+nome+(det ? " -> "+det : "")); } };
const pg = (v) => ({forma:"dinheiro", valor:v, data:"2026-12-06", descricao:"DINHEIRO", parcelas:1});
const N = (codigo, valor, origem) => ({cat:"normal", codigo, valor, origem:origem||"antiga"}), B = (codigo, valor, origem) => ({cat:"bb", codigo, valor, origem:origem||"antiga"});
const cods = (l) => (l||[]).map(b => b.codigo).join(",");
let nKit = 0;
// Faz o mesmo caminho da tela: formulário -> conta (derivarAcerto) -> ACERTO_REGISTRAR -> registro. Devolve estado, registro e conta da tela.
function finalizar(form, extra){
  const id = "KT-BR"+(++nKit), s0 = inicial();
  let s = Object.assign({}, s0, {kits:[{id, rev:"Revendedora teste "+nKit, status:"entregue", remarcacoesLista:[], vendas:[]}].concat(s0.kits||[])});
  const kit = s.kits.find(k => k.id===id), f = Object.assign({}, FORM_ACERTO_VAZIO, form);
  const tela = derivarAcerto({finalizado:true, versaoBase:C.versaoDoKit(s, kit), modalidade:C.modalidadeDe(s, kit.rev), especial:C.comissaoEspecialDe(s, kit.rev), vez:C.vezCobravel(kit.remarcacoesLista), form:Object.assign({}, f, {kitApoio:null}), condicionais:[], autoPecas:true, dividaAnterior:0});
  const pago = (f.pagamentos||[]).reduce((x, p) => x+p.valor, 0);
  const acao = Object.assign({type:"ACERTO_REGISTRAR", id, vendaBruta:f.vendaBruta, garantia:f.garantia||0, valorPago:pago, pagamentos:f.pagamentos, recusouNegociar:f.recusouNegociar, brindesLancados:f.brindes, excedenteBrinde:tela.excedenteBrinde, pecasBrinde:(f.brindes||[]).length||null, formSnapshot:f}, extra||{});
  s = reducer(s, acao);
  return {s, acao, tela, reg:(s.acertosConsignado||[]).find(x => x.kitId===id && x.tipo==="acerto")};
}

console.log("1) Brindes Normal");
let r = finalizar({vendaBruta:1700, pagamentos:[pg(1020)], brindes:[N("P0872", 88), N("CK0587", 58)]});
t("acerto gravado", !!r.reg);
t("os 2 brindes Normal ficam no registro, com código e valor", cods(r.reg.brindesLancados)==="P0872,CK0587" && r.reg.brindesLancados[0].valor===88, JSON.stringify(r.reg && r.reg.brindesLancados));

console.log("2) Brindes BB");
r = finalizar({vendaBruta:1700, pagamentos:[pg(1020)], brindes:[B("BB1039", 88), B("BB0932", 56)]});
t("os 2 brindes BB ficam no registro", cods(r.reg.brindesLancados)==="BB1039,BB0932" && r.reg.brindesLancados.every(b => b.cat==="bb"), JSON.stringify(r.reg.brindesLancados));
t("BB dentro do crédito: sem diferença", r.reg.excedenteBrinde===0, String(r.reg.excedenteBrinde));

console.log("3) BB usando o saldo Normal");
r = finalizar({vendaBruta:1700, pagamentos:[pg(1020)], brindes:[B("BB1039", 88), B("BB0932", 58), B("BBA0001", 98)]});   // BB 244 de 144: 100 saem do saldo Normal (196)
t("os 3 BB ficam no registro", cods(r.reg.brindesLancados)==="BB1039,BB0932,BBA0001", cods(r.reg.brindesLancados));
t("o saldo Normal cobre o BB: sem diferença a pagar", r.reg.excedenteBrinde===0, String(r.reg.excedenteBrinde));

console.log("4) Brinde lançado à mão pelo código");
r = finalizar({vendaBruta:1700, pagamentos:[pg(1020)], brindes:[N("P0872", 88, "manual"), B("BB1039", 88, "manual")]});
t("brinde manual fica no registro com a origem", cods(r.reg.brindesLancados)==="P0872,BB1039" && r.reg.brindesLancados.every(b => b.origem==="manual"), JSON.stringify(r.reg.brindesLancados));

console.log("5) Incluir e excluir brindes antes de finalizar");
let lista = [N("P0872", 88), N("CK0587", 58), B("BB1039", 88)]; lista = lista.filter(b => b.codigo!=="CK0587").concat([N("B2896", 58)]);
r = finalizar({vendaBruta:1700, pagamentos:[pg(1020)], brindes:lista});
t("fica só o que sobrou na lista (o excluído não volta)", cods(r.reg.brindesLancados)==="P0872,BB1039,B2896", cods(r.reg.brindesLancados));

console.log("6) Voltar às etapas anteriores: trocar a venda e o pagamento depois de lançar os brindes");
const fVolta = Object.assign({}, FORM_ACERTO_VAZIO, {vendaBruta:1700, pagamentos:[pg(1020)], brindes:[N("P0872", 88), B("BB1039", 88)]});
const fVolta2 = Object.assign({}, fVolta, {vendaBruta:1800, pagamentos:[pg(1080)]});   // voltou, corrigiu a venda e o pagamento: os brindes do formulário não mudam
r = finalizar(fVolta2);
t("os brindes continuam depois de voltar e corrigir", cods(r.reg.brindesLancados)==="P0872,BB1039", cods(r.reg.brindesLancados));

console.log("7) INCIDENTE VANUZA: marcou 'não quis negociar' ANTES de lançar o pagamento, depois pagou tudo");
const vanuza = {vendaBruta:1700, pagamentos:[pg(1025)], recusouNegociar:true, brindes:[N("P0872", 88), N("CK0587", 58), N("B2896", 58), B("BB1039", 88), B("BB0932", 58)]};
r = finalizar(vanuza);
t("acerto gravado (comissão 40% = R$ 680,00, acerto R$ 1.020,00)", !!r.reg && r.reg.comissao===680 && r.reg.valorAcerto===1020, r.reg && r.reg.comissao+" / "+r.reg.valorAcerto);
t("pagou tudo: a recusa não vale e o direito ao brinde fica (R$ 196,00 e R$ 144,00)", r.reg.brindeNormal===196 && r.reg.brindeSelect===144 && r.reg.fatorPagamento===1, r.reg.brindeNormal+" / "+r.reg.brindeSelect+" / fator "+r.reg.fatorPagamento);
t("os 5 brindes ficam no registro", (r.reg.brindesLancados||[]).length===5 && cods(r.reg.brindesLancados)==="P0872,CK0587,B2896,BB1039,BB0932", cods(r.reg.brindesLancados));
t("registro não fica marcado como recusa", r.reg.recusouNegociar===false);
t("tela e registro com o mesmo direito ao brinde", r.tela.previaAcerto.brindeNormal===r.reg.brindeNormal && r.tela.previaAcerto.brindeSelect===r.reg.brindeSelect);
t("diferença de brinde igual na tela e no registro (R$ 10,00)", r.reg.excedenteBrinde===10 && r.tela.excedenteBrinde===10, r.reg.excedenteBrinde+" / "+r.tela.excedenteBrinde);

console.log("8) Recusa com valor em aberto: a regra continua (sem brinde), mas as peças lançadas não somem do registro");
r = finalizar({vendaBruta:1700, pagamentos:[], recusouNegociar:true, brindes:[N("P0872", 88), B("BB1039", 88)]});
if(r.reg){
  t("sem pagamento e com recusa: sem direito a brinde", r.reg.brindeNormal===0 && r.reg.brindeSelect===0 && r.reg.recusouNegociar===true);
  t("brindes sem direito ficam guardados à parte (não somem)", cods(r.reg.brindesSemDireito)==="P0872,BB1039" && (r.reg.brindesLancados||[]).length===0, JSON.stringify([r.reg.brindesLancados, r.reg.brindesSemDireito]));
} else t("acerto com brinde sem direito é barrado com aviso (não grava calado)", (r.s.acertosConsignado||[]).every(x => x.kitId!==r.acao.id));

console.log("9) Finalização sem assinatura");
r = finalizar({vendaBruta:1700, pagamentos:[pg(1020)], brindes:[N("P0872", 88), B("BB1039", 88)]}, {assinatura:null, semAssinatura:{em:"2026-12-06T22:13:17.712Z", motivo:"Acerto gravado sem tela de assinatura"}});
t("gravado sem assinatura, com os brindes", !!r.reg && !r.reg.assinatura && cods(r.reg.brindesLancados)==="P0872,BB1039", r.reg && cods(r.reg.brindesLancados));

console.log("10) Recarregar: o servidor guarda e devolve JSON");
r = finalizar(vanuza);
const reg2 = JSON.parse(JSON.stringify(r.reg));
t("depois de recarregar, os mesmos 5 brindes (código, valor e categoria)", JSON.stringify(reg2.brindesLancados)===JSON.stringify(vanuza.brindes), JSON.stringify(reg2.brindesLancados));
const s2 = Object.assign({}, r.s, {acertosConsignado:JSON.parse(JSON.stringify(r.s.acertosConsignado))});
const s3 = reducer(s2, r.acao);
t("finalizar de novo depois de recarregar não grava outro acerto nem duplica brinde", (s3.acertosConsignado||[]).filter(x => x.kitId===r.acao.id).length===1 && (s3.acertosConsignado.find(x => x.kitId===r.acao.id).brindesLancados||[]).length===5);

console.log("11) Resumo e Consolidado mostram os mesmos brindes do registro");
const resumo = resumoDoRegistro(reg2, {});
t("Resumo: 5 brindes e os mesmos códigos", resumo.brindes===5 && (resumo.brindeCodigos||[]).join(",")==="P0872,CK0587,B2896,BB1039,BB0932", JSON.stringify([resumo.brindes, resumo.brindeCodigos]));
const lancadosConsolidado = reg2.brindesLancados || (reg2.formSnapshot||{}).brindes || [];   // mesma leitura de pages/ConsolidadoRepresentantes.js (lancadosDe)
const contaB = C.conferirBrindes(lancadosConsolidado, reg2.brindeNormal||0, reg2.brindeSelect||0, !(reg2.memoria && reg2.memoria.brindeSeparado));
t("Consolidado: mesma lista do registro", cods(lancadosConsolidado)===cods(reg2.brindesLancados) && lancadosConsolidado.length===5);
t("Consolidado: diferença de brinde igual à do registro", Math.abs((contaB.excedente!=null ? contaB.excedente : contaB.total||0) - reg2.excedenteBrinde)<0.005, JSON.stringify(contaB));
t("o formulário guardado e o registro têm os mesmos brindes", JSON.stringify(reg2.formSnapshot.brindes)===JSON.stringify(reg2.brindesLancados));

console.log("\n"+ok+" certos, "+falha+" falhas"); process.exit(falha ? 1 : 0);
