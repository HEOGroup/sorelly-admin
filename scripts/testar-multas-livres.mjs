// TESTE DAS MULTAS LIVRES (04/12/2026). A representante adiciona, edita, retira e restaura multas a qualquer momento: antes, durante e depois do acerto.
// Confere, com dados simulados em memória (sem navegador e sem banco): recálculo do devido e da comissão, restauração exata do cálculo automático, ajuste financeiro rastreável no acerto
// finalizado (quem, quando, antes, depois, justificativa), pagamentos e conferência preservados, nenhuma cobrança duplicada e a gravação do servidor.
// Uso: node scripts/testar-multas-livres.mjs   (saída 1 = alguma conferência falhou). Não grava nada.
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const C = await jiti.import("@/apps/montagem/domain/consignado");
const { derivarAcerto, contaDoRegistro, conferirRegistro, FORM_ACERTO_VAZIO } = await jiti.import("@/apps/montagem/domain/acerto-derivado");
const { devidoDe, pagoDe, faltaDe } = await jiti.import("@/apps/montagem/domain/comissoes");
const M = await jiti.import("@/apps/montagem/domain/multas-livres");
const { reducer } = await jiti.import("@/apps/montagem/state/reducer"); const { novo: inicial } = await jiti.import("@/apps/montagem/state/store");

let ok = 0, erro = 0; const falhas = [];
const confere = (nome, obtido, esperado) => { const igual = typeof esperado==="number" ? Math.abs(obtido-esperado)<0.005 : JSON.stringify(obtido)===JSON.stringify(esperado); if(igual) ok++; else { erro++; falhas.push(nome+": obtido "+JSON.stringify(obtido)+" · esperado "+JSON.stringify(esperado)); } };
const verdade = (nome, v) => confere(nome, !!v, true);
const titulo = t => console.log(t);
const V2 = C.versaoCondicoes2(), hoje = C.hojeIso(), pg = v => ({forma:"pix", valor:v, data:hoje});
const base = (v, form, extra) => Object.assign({versaoBase:v, modalidade:"padrao", especial:null, vez:0, form:Object.assign({}, FORM_ACERTO_VAZIO, form), condicionais:[], autoPecas:true, dividaAnterior:0}, extra||{});
// registro finalizado, no mesmo formato que o reducer grava (ACERTO_REGISTRAR): resultado + brinde a mais + cobranças + memória + formulário guardado
const registro = (form, extra) => { const ct = contaDoRegistro(base(V2, form)); return Object.assign({id:"AC1", regrasCondicoes:2, kitId:"K1", rev:"Revendedora Teste", rep:"Rep Teste", tipo:"acerto", data:hoje, modalidade:"padrao", atrasoDias:form.atrasoDias||0, remarcacoes:[], reagendamentos:0, pagamentos:(form.pagamentos||[]).slice(), formSnapshot:Object.assign({}, FORM_ACERTO_VAZIO, form), excedenteBrinde:ct.excedenteBrinde, contaUnica:true, totalAPagar:ct.totalAPagar, cobrancasAParte:ct.cobrancasAParte, memoria:ct.memoria}, ct.res, extra||{}); };
const ctx = (ev, j) => ({por:"Rep Teste", em:Date.now(), justificativa:j||"teste", evento:ev});

titulo("1. Multa sobre o valor pendente: adicionar, editar, retirar e restaurar na conta da calculadora");
const f1 = {vendaBruta:2000, pagamentos:[pg(1000)]};   // pagou só uma parte: sobra valor pendente e o sistema calcula a multa sozinho
const auto = derivarAcerto(Object.assign(base(V2, f1), {finalizado:true}));
// 11/12/2026: a multa automática sobre o pendente acabou (acerto a partir de 11/12). A multa livre continua: a representante ainda pode lançar uma.
const autoAntes = derivarAcerto(Object.assign(base(V2, f1, {dataAcerto:"2026-12-10"}), {finalizado:true}));
verdade("acerto de 10/12: o sistema calculava multa sobre o pendente (sem mexer em nada)", autoAntes.multasSoma>0.009 && !autoAntes.multaEditada);
confere("acerto de hoje: o sistema não calcula multa sobre o pendente", auto.multasSoma, 0);
const multaAuto = auto.multasSoma;
const ed = v => derivarAcerto(Object.assign(base(V2, Object.assign({}, f1, {multaEdit:{valor:v}})), {finalizado:true}));
confere("editar: a multa passa a ser o valor dela", ed(120).multasSoma, 120);
confere("editar: o total a pagar troca só a multa", ed(120).totalAPagar, auto.totalAPagar-multaAuto+120);
confere("retirar: multa zero", ed(0).multasSoma, 0);
confere("retirar: o total a pagar perde só a multa", ed(0).totalAPagar, auto.totalAPagar-multaAuto);
confere("restaurar (multaEdit = null): volta ao automático", derivarAcerto(Object.assign(base(V2, Object.assign({}, f1, {multaEdit:null})), {finalizado:true})).multasSoma, multaAuto);
const fQuitado = {vendaBruta:2000, pagamentos:[pg(1600)]};   // pagou tudo: sem multa automática
confere("pago por inteiro: sem multa automática", derivarAcerto(Object.assign(base(V2, fQuitado), {finalizado:true})).multasSoma, 0);
confere("adicionar: multa dela mesmo sem multa automática", derivarAcerto(Object.assign(base(V2, Object.assign({}, fQuitado, {multaEdit:{valor:80}})), {finalizado:true})).multasSoma, 80);
{ // a multa editada vai para o registro (é o que o Consolidado soma no devido) e o servidor, refazendo a conta, concorda
  const R = registro(Object.assign({}, f1, {multaEdit:{valor:120}}));
  confere("registro: multas = valor editado", R.multas, 120); verdade("registro com multa editada passa na conferência do servidor", conferirRegistro(R, V2).ok);
  confere("registro: o devido do Consolidado soma a multa editada", devidoDe(R), R.valorDevido+R.excedenteBrinde+120+R.cobrancasAParte);
}

titulo("2. Acerto finalizado: remarcação com multa, atraso, retirada e restauração (ajuste financeiro rastreável)");
const fBase = {vendaBruta:2000, pagamentos:[pg(1000)]};
const R0 = registro(fBase);
const aprovado = conferirRegistro(R0, V2); verdade("o registro original passa na conferência", aprovado.ok);
const R0devido = devidoDe(R0), R0pago = pagoDe(R0);
const remCom = {em:1, isenta:false, motivo:"", responsavel:"revendedora", por:"Rep Teste"}, remIsenta = {em:2, isenta:true, motivo:"Doença", responsavel:"representante", por:"Rep Teste"};
// 2.1 adicionar
const a1 = M.ajustarRegistroMulta(R0, {remarcacoes:[remCom], atrasoDias:0}, V2, ctx("remarcacao_nova", "revendedora remarcou"));
verdade("adicionar remarcação com multa: a comissão cai", a1.reg.comissao < R0.comissao - 0.009);
verdade("adicionar remarcação com multa: o valor do acerto sobe", a1.reg.valorAcerto > R0.valorAcerto + 0.009);
verdade("adicionar: o registro continua passando na conferência do servidor", conferirRegistro(a1.reg, V2).ok);
confere("adicionar: remarcações gravadas", a1.reg.remarcacoes.length, 1); confere("adicionar: reagendamentos acompanham", a1.reg.reagendamentos, 1);
verdade("ajuste registra responsável, data, antes, depois e justificativa", a1.ajuste.por==="Rep Teste" && /^\d{4}-\d{2}-\d{2}$/.test(a1.ajuste.data) && a1.ajuste.justificativa==="revendedora remarcou" && a1.ajuste.de.comissao===R0.comissao && a1.ajuste.para.comissao===a1.reg.comissao);
confere("ajuste: a diferença é o novo devido menos o antigo", a1.ajuste.diferenca, devidoDe(a1.reg)-R0devido);
confere("adicionar: pagamentos intactos", a1.reg.pagamentos, R0.pagamentos); confere("adicionar: o recebido não muda", pagoDe(a1.reg), R0pago);
// 2.2 editar (a remarcação com multa vira isenta) e atraso
const a2 = M.ajustarRegistroMulta(a1.reg, {remarcacoes:[remIsenta], atrasoDias:0}, V2, ctx("remarcacao_editada", "foi culpa da representante"));
confere("editar para isenta: volta a comissão do começo", a2.reg.comissao, R0.comissao); confere("editar para isenta: volta o valor do acerto", a2.reg.valorAcerto, R0.valorAcerto);
confere("histórico guarda os dois ajustes, o original continua no primeiro", [a2.reg.ajustesMulta.length, a2.reg.ajustesMulta[0].de.comissao], [2, R0.comissao]);
const a3 = M.ajustarRegistroMulta(R0, {remarcacoes:[], atrasoDias:7}, V2, ctx("atraso", "7 dias úteis"));
verdade("atraso de 7 dias: a comissão cai", a3.reg.comissao < R0.comissao - 0.009); confere("atraso gravado", a3.reg.atrasoDias, 7); verdade("atraso: passa na conferência do servidor", conferirRegistro(a3.reg, V2).ok);
// 2.3 retirar e restaurar o automático: números idênticos aos do começo (nada ficou para trás)
const a4 = M.ajustarRegistroMulta(a3.reg, {remarcacoes:[], atrasoDias:0}, V2, ctx("restaurar", "voltou ao automático"));
["comissao", "valorAcerto", "multas", "totalAPagar", "brindeNormal", "brindeSelect", "valorDevido"].forEach(c => confere("restaurar: "+c+" igual ao original", a4.reg[c], R0[c]));
confere("restaurar: o devido volta ao original", devidoDe(a4.reg), R0devido);
// 2.4 multa sobre o pendente depois de finalizar: retirar, editar, restaurar
const b1 = M.ajustarRegistroMulta(R0, {multaEdit:{valor:0, por:"Rep Teste"}}, V2, ctx("multa_retirada", "acordo com a empresa"));
confere("retirar multa do pendente: multas zero", b1.reg.multas, 0); confere("retirar: o devido cai exatamente a multa", devidoDe(b1.reg), R0devido-R0.multas); confere("retirar: o recebido não muda", pagoDe(b1.reg), R0pago);
verdade("retirar: passa na conferência do servidor", conferirRegistro(b1.reg, V2).ok);
const b2 = M.ajustarRegistroMulta(b1.reg, {multaEdit:{valor:75}}, V2, ctx("multa_valor", "multa combinada"));
confere("editar multa do pendente: R$ 75,00", b2.reg.multas, 75); confere("editar: o devido muda só a multa", devidoDe(b2.reg), R0devido-R0.multas+75);
const b3 = M.ajustarRegistroMulta(b2.reg, {multaEdit:null}, V2, ctx("restaurar", "voltar"));
confere("restaurar multa do pendente: volta ao cálculo automático", b3.reg.multas, R0.multas); confere("restaurar: devido igual ao original", devidoDe(b3.reg), R0devido);
confere("restaurar: três ajustes no histórico, nenhum apagado", b3.reg.ajustesMulta.length, 3);
// 2.5 ela já pagou a multa e depois a multa foi retirada: o dinheiro recebido fica; vira crédito rastreável, sem devolver nem apagar
const pagoMulta = Object.assign({}, R0, {pagamentos:R0.pagamentos.concat([pg(R0devido-R0pago)])});   // pagamento lançado depois de finalizar, já confirmado
const b4 = M.ajustarRegistroMulta(pagoMulta, {multaEdit:{valor:0}}, V2, ctx("multa_retirada", "retirada depois de paga"));
confere("pagou tudo e a multa saiu: faltam R$ 0,00", faltaDe(b4.reg), 0);
confere("pagou a multa e ela foi retirada: o excesso fica como crédito", b4.ajuste.credito, R0.multas);
confere("o pagamento confirmado não foi tocado", b4.reg.pagamentos, pagoMulta.pagamentos);
confere("nenhuma cobrança duplicada: a falta de quem não pagou não passa do devido", faltaDe(M.ajustarRegistroMulta(R0, {remarcacoes:[remCom], atrasoDias:3}, V2, ctx("x")).reg), Math.max(0, devidoDe(M.ajustarRegistroMulta(R0, {remarcacoes:[remCom], atrasoDias:3}, V2, ctx("x")).reg)-R0pago));
// 2.6 acerto antigo, sem memória de cálculo: registra o ajuste e não inventa valor
const antigo = Object.assign({}, R0, {contaUnica:false, formSnapshot:null, memoria:null});
const a5 = M.ajustarRegistroMulta(antigo, {remarcacoes:[remCom], atrasoDias:2}, V2, ctx("remarcacao_nova", "acerto antigo"));
verdade("acerto antigo: o ajuste fica marcado como sem recálculo", a5.semRecalculo && a5.ajuste.semRecalculo); confere("acerto antigo: o valor não muda sozinho", a5.reg.comissao, R0.comissao);

titulo("3. Reducer: o mesmo caminho da tela (antes, durante e depois do acerto)");
const s0 = Object.assign({}, inicial(), {kits:[{id:"K1", rev:"Revendedora Teste", status:"acertado", acerto:{}, remarcacoesLista:[], remarcacoes:0, preAcerto:{atrasoDias:0, auto:{atrasoDias:0, cobraveis:0, isentas:0}, confirmada:true}}], acertosConsignado:[R0], listagens:[]});
let s1 = reducer(s0, {type:"KIT_REMARCAR", id:"K1", responsavel:"revendedora", motivo:"", justificativa:"revendedora remarcou", por:"Rep Teste"});
let r1 = s1.acertosConsignado[0];
confere("reducer: remarcação nova num acerto finalizado grava o ajuste", (r1.ajustesMulta||[]).length, 1); verdade("reducer: a comissão do registro foi recalculada", r1.comissao < R0.comissao - 0.009);
confere("reducer: a mesma remarcação ficou no kit", s1.kits[0].remarcacoesLista.length, 1); confere("reducer: pagamentos do acerto intactos", r1.pagamentos, R0.pagamentos);
confere("reducer: a justificativa foi para o histórico do kit", s1.kits[0].preAcerto.edicoes.slice(-1)[0].justificativa, "revendedora remarcou");
let s2 = reducer(s1, {type:"KIT_REMARCAR_EDITAR", id:"K1", indice:0, responsavel:"representante", motivo:"Doença", prova:false, data:hoje, justificativa:"foi culpa da representante", por:"Rep Teste"});
confere("reducer: editar para isenta devolve a comissão", s2.acertosConsignado[0].comissao, R0.comissao); confere("reducer: dois ajustes no histórico", s2.acertosConsignado[0].ajustesMulta.length, 2);
let s3 = reducer(s2, {type:"KIT_REMARCAR", id:"K1", responsavel:"revendedora", motivo:"", justificativa:"outra", por:"Rep Teste"}); s3 = reducer(s3, {type:"KIT_REMARCAR_REMOVER", id:"K1", indice:1, justificativa:"lançada por engano", por:"Rep Teste"});
confere("reducer: retirar a remarcação devolve a comissão do começo", s3.acertosConsignado[0].comissao, R0.comissao); confere("reducer: a remarcação retirada fica guardada em removidas", (s3.kits[0].preAcerto.removidas||[]).length, 1);
let s4 = reducer(s3, {type:"KIT_PRE_ACERTO", id:"K1", atrasoDias:7, dataOriginal:"2026-11-20", justificativa:"atraso de 7 dias úteis", por:"Rep Teste"});
verdade("reducer: atraso muda a comissão do acerto finalizado", s4.acertosConsignado[0].comissao < R0.comissao - 0.009); confere("reducer: atraso gravado no registro", s4.acertosConsignado[0].atrasoDias, 7);
let s5 = reducer(s4, {type:"KIT_MULTAS", id:"K1", atrasoDias:0, cobraveis:0, isentas:0, confirmada:true, restaurar:true, auto:{atrasoDias:0, cobraveis:0, isentas:0}, edicao:{campo:"restaurar", de:"manual", para:"automático", justificativa:"voltar ao sistema", origem:"manual"}, por:"Rep Teste"});
confere("reducer: restaurar o automático devolve a comissão", s5.acertosConsignado[0].comissao, R0.comissao); confere("reducer: restaurar tira a marca de editada", s5.kits[0].preAcerto.editada, false);
let s6 = reducer(s5, {type:"ACERTO_MULTA_VALOR", id:"K1", valor:0, justificativa:"acordo com a empresa", por:"Rep Teste"});
confere("reducer: retirar a multa do pendente zera a multa do registro", s6.acertosConsignado[0].multas, 0);
let s7 = reducer(s6, {type:"ACERTO_MULTA_VALOR", id:"K1", valor:null, justificativa:"voltar", por:"Rep Teste"});
confere("reducer: restaurar a multa do pendente volta ao valor do sistema", s7.acertosConsignado[0].multas, R0.multas);
{ const s8 = reducer(s7, {type:"ACERTO_MULTA_VALOR", id:"K1", valor:10, justificativa:"", por:"Rep Teste"}); const aj = s8.acertosConsignado[0].ajustesMulta || [], aj7 = s7.acertosConsignado[0].ajustesMulta || [];   // 07/12/2026 (Marcus): sem justificativa também grava
  confere("reducer: sem justificativa a multa do acerto finalizado muda (07/12/2026)", aj.length, aj7.length+1); confere("reducer: o ajuste sem justificativa guarda quem", aj[aj.length-1].por, "Rep Teste"); }
// durante o acerto (kit ainda não finalizado): a mudança fica só no kit, sem registro para ajustar
const sd = Object.assign({}, s0, {kits:[Object.assign({}, s0.kits[0], {status:"retirado", acerto:null})], acertosConsignado:[]});
const sd1 = reducer(sd, {type:"KIT_REMARCAR", id:"K1", responsavel:"revendedora", motivo:"", justificativa:"durante o acerto", por:"Rep Teste"});
confere("durante o acerto: a remarcação entra no kit e a calculadora recalcula na hora", sd1.kits[0].remarcacoesLista.length, 1); confere("durante o acerto: nenhum registro foi inventado", sd1.acertosConsignado.length, 0);
// multa sobre o pendente antes de finalizar: mora no kit (sincroniza), a calculadora lê dali e o histórico guarda quem, quando, de, para e por quê
const sm1 = reducer(sd, {type:"KIT_MULTA_VALOR", id:"K1", valor:90, anterior:auto.multasSoma, auto:auto.multasSoma, justificativa:"combinado com a revendedora", por:"Rep Teste"});
confere("antes de finalizar: a multa editada fica no kit", sm1.kits[0].multaEdit.valor, 90); confere("antes de finalizar: guarda o valor anterior", sm1.kits[0].multaEdit.anterior, auto.multasSoma);
const hm = sm1.kits[0].preAcerto.edicoes.slice(-1)[0]; confere("histórico: campo, quem e justificativa", [hm.campo, hm.por, hm.justificativa], ["multa_pendente", "Rep Teste", "combinado com a revendedora"]);
confere("a calculadora lê o valor do kit e recalcula o total", derivarAcerto(Object.assign(base(V2, Object.assign({}, f1, {multaEdit:sm1.kits[0].multaEdit})), {finalizado:true})).totalAPagar, auto.totalAPagar-auto.multasSoma+90);
const sm2 = reducer(sm1, {type:"KIT_MULTA_VALOR", id:"K1", valor:null, anterior:90, auto:auto.multasSoma, justificativa:"voltar ao automático", por:"Rep Teste"});
confere("restaurar antes de finalizar: tira a edição do kit", sm2.kits[0].multaEdit, null); confere("restaurar: dois itens no histórico, nenhum apagado", sm2.kits[0].preAcerto.edicoes.length, 2);
{ const sj = reducer(sd, {type:"KIT_MULTA_VALOR", id:"K1", valor:50, anterior:0, justificativa:"", por:"Rep Teste"}); confere("sem justificativa a multa do kit muda (07/12/2026)", sj.kits[0].multaEdit.valor, 50); confere("sem justificativa: quem fica no histórico", sj.kits[0].preAcerto.edicoes.slice(-1)[0].por, "Rep Teste"); }

titulo("4. Servidor: o ajuste passa mesmo com o acerto já conferido pela empresa, sem tocar em pagamento nem conferência");
const existe = Object.assign({}, R0, {recebimento:{ok:true, quem:"Agendamento"}, fin:{k:true}, repCod:"1", pagamentos:[Object.assign({}, pg(1000), {ok:true, comprovante:"x"})]});
const chega = Object.assign({}, a1.reg, {recebimento:null, fin:null, repCod:"9", pagamentos:[pg(1)]});   // o navegador mandou lixo nos campos protegidos
verdade("o servidor reconhece o ajuste novo", M.ehAjusteDeMulta(existe, chega)); verdade("sem ajuste novo, continua recusando", !M.ehAjusteDeMulta(existe, existe));
const gravado = M.mesclarAjusteDeMulta(existe, chega);
confere("servidor: pagamentos confirmados ficam como estavam", gravado.pagamentos, existe.pagamentos); confere("servidor: a conferência da empresa fica", gravado.recebimento, existe.recebimento);
confere("servidor: o dono do acerto não muda", gravado.repCod, "1"); confere("servidor: a conta nova entra", gravado.comissao, a1.reg.comissao); confere("servidor: o histórico do ajuste entra", gravado.ajustesMulta.length, 1);
verdade("servidor: o registro gravado passa na conferência", conferirRegistro(gravado, V2).ok);

console.log("\nRESUMO: "+ok+" certos, "+erro+" errados"); if(falhas.length){ console.log(falhas.map(x => "  ERRO "+x).join("\n")); process.exit(1); }
