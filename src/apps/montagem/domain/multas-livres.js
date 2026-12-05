// Sorelly Admin · montagem — domain/multas-livres.js
// MULTAS LIVRES (04/12/2026, Marcus): a representante adiciona, edita, retira e restaura (volta ao cálculo automático) as multas do próprio atendimento, a qualquer momento:
// antes, durante e depois do acerto, sem pedir autorização à empresa. ESTA REGRA SUBSTITUI as travas de 02/11/2026 ("multa por remarcação somente leitura") e de 26/11/2026 ("o sistema calcula, ela só confirma").
// Tipos de multa que existem: remarcação (kit.remarcacoesLista), atraso do acerto (kit.preAcerto.atrasoDias) e multa sobre o valor pendente (form.multaEdit). O cálculo automático NÃO mudou: quem não mexe, continua como antes.
// Acerto já FINALIZADO: a correção vira AJUSTE FINANCEIRO rastreável dentro do próprio registro (registro.ajustesMulta). O registro é recalculado com a conta oficial (conferirRegistro / contaDoRegistro);
// os pagamentos, o recebimento e a conferência da empresa NÃO são tocados: só o valor devido muda. Se ela já pagou mais do que o novo devido, o excesso aparece em `credito` (nunca é apagado nem devolvido sozinho).
// Funções puras: sem estado, sem tela. Usadas pelo reducer (state/reducer.js), pelo servidor (src/server/rep-gravar.js) e pelo teste (scripts/testar-multas-livres.mjs).
import { vezCobravel } from "@/apps/montagem/domain/consignado";
import { conferirRegistro } from "@/apps/montagem/domain/acerto-derivado";
import { devidoDe, pagoDe } from "@/apps/montagem/domain/comissoes";

var r2 = function(n){ return Math.round((Number(n)||0)*100)/100; };

// O que o servidor NUNCA deixa o ajuste de multa mudar (pagamento, recebimento, conferência, dono, assinatura): o ajuste só mexe na conta da multa.
var CAMPOS_PROTEGIDOS = ["id", "kitId", "rev", "rep", "repCod", "origem", "tipo", "tipoKit", "data", "hora", "pagamentos", "recebimento", "recebidoEm", "fin", "assinatura", "cancelado", "_apagado", "abatidoDivida", "acordo", "dividaManual", "creditosGarantiaUsados", "kitNovoOk", "entregaKit"];

// Números que o ajuste mostra: o antes e o depois ficam gravados lado a lado.
function resumoMulta(reg){
  var r = reg || {};
  return {remarcacoes:(r.remarcacoes||[]).length, comMulta:vezCobravel(r.remarcacoes||[]), atrasoDias:r.atrasoDias||0, multas:r2(r.multas), comissaoPct:r.comissaoPct||0, comissao:r2(r.comissao), valorAcerto:r2(r.valorAcerto),
    brindeNormal:r.brindeNormal||0, brindeSelect:r.brindeSelect||0, totalAPagar:r.totalAPagar!=null ? r2(r.totalAPagar) : null, devido:r2(devidoDe(r)), pago:r2(pagoDe(r))};
}

// Registro do acerto com os fatos novos (lista de remarcações, dias de atraso, multa sobre o pendente) e a conta refeita.
// fatos = {remarcacoes, atrasoDias, multaEdit} · multaEdit: undefined = não mexe, null = volta ao automático, {valor,...} = valor dela.
// ctx = {por, em (timestamp), justificativa, evento}. Devolve {reg, ajuste, semRecalculo}.
function ajustarRegistroMulta(reg, fatos, versaoBase, ctx){
  var c = ctx || {}, f = fatos || {}, antes = resumoMulta(reg), lista = (f.remarcacoes || reg.remarcacoes || []).slice(), dias = Math.max(0, Math.min(99, Math.floor(f.atrasoDias!=null ? f.atrasoDias : (reg.atrasoDias||0))));
  var form0 = reg.formSnapshot, m = reg.memoria || {};
  var multaEdit = f.multaEdit===undefined ? ((form0 && form0.multaEdit) || null) : f.multaEdit;
  var base = Object.assign({}, reg, {remarcacoes:lista, reagendamentos:lista.length, atrasoDias:dias}), novo = null, semRecalculo = false;
  if(reg.contaUnica && form0 && versaoBase){
    var reg2 = Object.assign({}, base, {formSnapshot:Object.assign({}, form0, {atrasoDias:dias, multaEdit:multaEdit}), memoria:Object.assign({}, m, {vez:vezCobravel(lista)})});
    var cf = conferirRegistro(reg2, versaoBase), ct = cf && cf.conta;
    // a conta oficial entra no registro do mesmo jeito que entrou na hora de finalizar (reducer ACERTO_REGISTRAR): resultado + brinde a mais + cobranças + memória
    if(ct) novo = Object.assign({}, reg2, ct.res, {excedenteBrinde:ct.excedenteBrinde, totalAPagar:ct.totalAPagar, cobrancasAParte:ct.cobrancasAParte, memoria:ct.memoria, garantiaUsada:ct.garantiaUsada, creditoGarantiaSobra:ct.garantiaSobra, brindesLancados:ct.brindeBloqueado ? [] : reg.brindesLancados});
  }
  if(!novo){ semRecalculo = true; novo = Object.assign({}, base, {formSnapshot:form0 ? Object.assign({}, form0, {atrasoDias:dias, multaEdit:multaEdit}) : form0}); }   // acerto antigo (sem memória de cálculo): registra a mudança e NÃO inventa valor; o financeiro refaz a conta
  var depois = resumoMulta(novo), em = c.em || Date.now();
  var ajuste = {id:"AJ"+em, em:em, data:new Date(em).toISOString().slice(0, 10), por:c.por || "", evento:c.evento || "", justificativa:c.justificativa || "",
    de:antes, para:depois, diferenca:r2(depois.devido-antes.devido), credito:Math.max(0, r2(depois.pago-depois.devido)), semRecalculo:semRecalculo,
    multaAuto:novo.memoria && novo.memoria.multaAuto!=null ? novo.memoria.multaAuto : null};
  return {reg:Object.assign({}, novo, {ajustesMulta:(reg.ajustesMulta||[]).concat([ajuste])}), ajuste:ajuste, semRecalculo:semRecalculo};
}

// Servidor: o ajuste de multa é o único jeito de mudar um acerto que a empresa já conferiu. Vale quando chegou ajuste NOVO (mais itens que o gravado).
function ehAjusteDeMulta(existe, v){ return !!existe && !!v && Array.isArray(v.ajustesMulta) && v.ajustesMulta.length > (existe.ajustesMulta||[]).length; }
// Registro que vai ser gravado: tudo do que chegou, menos os campos protegidos, que ficam como o servidor já tinha (pagamentos confirmados e conferência nunca mudam por aqui).
function mesclarAjusteDeMulta(existe, v){
  var o = Object.assign({}, v);
  CAMPOS_PROTEGIDOS.forEach(function(k){ if(k in existe) o[k] = existe[k]; else delete o[k]; });
  if(o.formSnapshot && existe.formSnapshot) o.formSnapshot = Object.assign({}, o.formSnapshot, {pagamentos:existe.formSnapshot.pagamentos});
  return o;
}
// Diferença entre duas listas de remarcação, em texto curto (para o histórico: "2 com multa, 1 isenta" → "3 com multa").
function textoRemarcacoes(lista){ var l = lista||[], cm = vezCobravel(l), is = l.length-cm; return cm+" com multa"+(is ? ", "+is+(is===1 ? " isenta" : " isentas") : ""); }

export { CAMPOS_PROTEGIDOS, resumoMulta, ajustarRegistroMulta, ehAjusteDeMulta, mesclarAjusteDeMulta, textoRemarcacoes };
