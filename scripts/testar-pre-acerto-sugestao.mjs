// TESTE DO PRÉ-ACERTO COM SUGESTÕES (domain/pre-acerto-sugestao.js, 05/12/2026): carência de 5 dias úteis, remarcação, decisão, recálculo e persistência.
// Só memória: sem navegador, sem banco, sem registro real. Nomes inventados.
// Uso: node scripts/testar-pre-acerto-sugestao.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const C = await jiti.import("@/apps/montagem/domain/consignado");
const { derivarAcerto, contaDoRegistro, FORM_ACERTO_VAZIO } = await jiti.import("@/apps/montagem/domain/acerto-derivado");
const S = await jiti.import("@/apps/montagem/domain/pre-acerto-sugestao");

let ok = 0, erro = 0; const falhas = [];
const confere = (nome, obtido, esperado) => { const igual = typeof esperado==="number" ? Math.abs(obtido-esperado)<0.005 : obtido===esperado; if(igual) ok++; else { erro++; falhas.push(nome+": obtido "+obtido+", esperado "+esperado); } };
const titulo = t => console.log(t);
const V1 = C.novaVersaoRegras({id:"rv20261027", vigenciaDesde:"2026-10-27"});
const VENC = "2026-12-07";   // segunda-feira; dezembro sem feriado até o dia 25
const sug = (hoje, rem) => S.sugerirPenalidades({vencimento:VENC, hoje, remarcacoes:rem||[], versao:V1});
const conta = (form, extra) => contaDoRegistro(Object.assign({versaoBase:V1, modalidade:"padrao", especial:null, vez:0, form:Object.assign({}, FORM_ACERTO_VAZIO, {vendaBruta:1000, pagamentos:[]}, form), condicionais:[], autoPecas:true, dividaAnterior:0, dataAcerto:"2026-12-15"}, extra||{}));

titulo("1. Sem penalidades: antecipado, no dia e dentro da carência");
for(const [nome, hoje] of [["antecipado", "2026-12-03"], ["no dia", "2026-12-07"], ["3 dias úteis", "2026-12-10"], ["5 dias úteis", "2026-12-14"]]){
  const r = sug(hoje); confere(nome+": sem sugestão", r.itens.length, 0); confere(nome+": tela simples", r.semPenalidades, true);
}
confere("5 dias úteis conta 5", sug("2026-12-14").atraso.dias, 5);

titulo("2. Depois da carência: 6º dia útil sugere 1 dia, 7º sugere 2");
let r6 = sug("2026-12-15"); confere("6º dia: uma sugestão", r6.itens.length, 1); confere("6º dia: tipo", r6.itens[0].tipo, "atraso"); confere("6º dia: dias úteis", r6.itens[0].dias, 6);
confere("6º dia: 1 dia excedente", r6.atraso.excedentes, 1); confere("6º dia: comissão −1%", r6.itens[0].comissaoPct, 1); confere("6º dia: brinde −1%", r6.itens[0].brindePct, 1);
confere("6º dia: referência é o vencimento", r6.itens[0].referencia, VENC);
let r7 = sug("2026-12-16"); confere("7º dia: 2 excedentes", r7.atraso.excedentes, 2); confere("7º dia: comissão −2%", r7.itens[0].comissaoPct, 2);
confere("depois do 30º dia útil perde tudo", sug("2027-01-25").itens[0].tudo, true);
confere("sem vencimento: sem sugestão e avisa", S.sugerirPenalidades({vencimento:"", hoje:"2026-12-20", remarcacoes:[], versao:V1}).semVencimento, true);
confere("sem vencimento: nada inventado", S.sugerirPenalidades({vencimento:"", hoje:"2026-12-20", remarcacoes:[], versao:V1}).itens.length, 0);

titulo("3. Remarcação: só a pedida pela revendedora gera sugestão");
confere("pela representante: nada", sug("2026-12-07", [{responsavel:"representante", data:"2026-12-02"}]).itens.length, 0);
confere("pela Sorelly: nada", sug("2026-12-07", [{responsavel:"sorelly", data:"2026-12-02"}]).itens.length, 0);
confere("motivo sério com prova: nada", sug("2026-12-07", [{responsavel:"motivo_serio", data:"2026-12-02"}]).itens.length, 0);
let rr = sug("2026-12-07", [{responsavel:"revendedora", data:"2026-12-02"}]);
confere("pela revendedora: 1 sugestão", rr.itens.length, 1); confere("tipo remarcação", rr.itens[0].tipo, "remarcacao"); confere("1ª: comissão −5", rr.itens[0].comissaoPct, 5);
rr = sug("2026-12-07", [{responsavel:"revendedora", data:"2026-12-01"}, {responsavel:"revendedora", data:"2026-12-03"}, {responsavel:"representante", data:"2026-12-04"}]);
confere("2 da revendedora + 1 da representante = faixa da 2ª", rr.itens[0].vez, 2);
rr = sug("2026-12-07", [{responsavel:"revendedora", data:"2026-12-01", antecedenciaDias:12}]);
confere("aviso com 10 dias ou mais: sem multa", rr.itens.length, 0);
rr = sug("2026-12-07", [{responsavel:"revendedora", data:"2026-12-01", antecedenciaDias:12}, {responsavel:"revendedora", data:"2026-12-02", antecedenciaDias:12}]);
confere("antecedência vale só uma vez por kit", rr.itens[0].vez, 1);
rr = sug("2026-12-15", [{responsavel:"revendedora", data:"2026-12-02"}]); confere("atraso e remarcação juntos: 2 sugestões", rr.itens.length, 2);

titulo("4. Sugestão não confirmada NÃO altera a conta");
let est = S.reconciliar(null, rr.itens, 1);
confere("tudo pendente", S.aplicadasParaConta(est).pendentes, 2); confere("sem dias na conta", S.aplicadasParaConta(est).atrasoDias, 0); confere("sem vez na conta", S.aplicadasParaConta(est).vez, 0);
const base = conta({atrasoDias:0}, {vez:0});
const pendente = S.aplicadasParaConta(est); const contaPend = conta({atrasoDias:pendente.atrasoDias}, {vez:pendente.vez});
confere("conta com pendente = conta sem penalidade", contaPend.totalAPagar, base.totalAPagar);

titulo("5. Confirmar, editar e não aplicar (com histórico)");
let d = S.decidir(est, "atraso:"+VENC, "confirmada", {por:"Rep Teste", em:10}); est = d.estado;
confere("confirmar sem justificativa funciona", d.erro, ""); confere("atraso entra na conta", S.aplicadasParaConta(est).atrasoDias, 6);
const comAtraso = conta({atrasoDias:6}, {vez:0}); confere("comissão cai 1 ponto (40%→ −1)", comAtraso.res.comissaoPct, base.res.comissaoPct-1);
d = S.decidir(est, "remarcacao:1", "editada", {aplicado:{vez:0}, por:"Rep Teste", em:11}); confere("editar NÃO pede justificativa (06/12/2026)", d.erro||"", ""); confere("editar sem justificativa tira da conta", S.aplicadasParaConta(d.estado).vez, 0);
// 06/12/2026 (diretoria): "Não aplicar" é um clique só, sem justificativa; o responsável e a hora ficam gravados.
d = S.decidir(est, "remarcacao:1", "naoAplicada", {por:"Rep Teste", em:11}); confere("não aplicar NÃO pede justificativa", d.erro||"", "");
{ const xi = d.estado.itens.find(i => i.id==="remarcacao:1"), hi = d.estado.historico[d.estado.historico.length-1];
  confere("não aplicar num clique: decisão gravada", xi.decisao, "naoAplicada"); confere("não aplicar num clique: responsável gravado", xi.por, "Rep Teste"); confere("não aplicar num clique: hora gravada", xi.em, 11);
  confere("não aplicar num clique: entra no histórico", hi.id+"|"+hi.por+"|"+hi.em, "remarcacao:1|Rep Teste|11"); }
d = S.decidir(est, "remarcacao:1", "editada", {por:"Rep Teste", em:11, aplicado:{vez:1}}); confere("editar sem justificativa funciona e grava quem e quando", d.erro||"", ""); confere("histórico da edição guarda quem", d.estado.historico[d.estado.historico.length-1].por, "Rep Teste");
d = S.decidir(est, "remarcacao:1", "naoAplicada", {por:"Rep Teste", em:12, justificativa:"Motivo de saúde com comprovante"}); est = d.estado;
confere("não aplicada vale zero", S.aplicadasParaConta(est).vez, 0); confere("histórico guarda a retirada", est.historico.length, 2);
confere("histórico: quem", est.historico[1].por, "Rep Teste"); confere("histórico: justificativa", est.historico[1].justificativa, "Motivo de saúde com comprovante");
d = S.decidir(est, "atraso:"+VENC, "editada", {aplicado:{dias:8}, por:"Rep Teste", em:13, justificativa:"Contagem do sistema errou"}); est = d.estado;
confere("editada: usa o valor dela", S.aplicadasParaConta(est).atrasoDias, 8); confere("o valor sugerido continua guardado", est.itens[0].sugerido.dias, 6);
d = S.decidir(est, "atraso:"+VENC, "editada", {aplicado:{dias:-1}, por:"x", em:14, justificativa:"j"}); confere("valor negativo recusado", d.erro, "Informe um número inteiro.");
d = S.decidir(est, "atraso:"+VENC, "editada", {aplicado:{dias:6}, por:"x", em:15, justificativa:"voltou"}); confere("editar para o mesmo valor = confirmar", d.estado.itens[0].decisao, "confirmada");

titulo("6. Recálculo imediato, sem perder o que foi preenchido");
const form = {vendaBruta:1000, garantia:50, pagamentos:[{forma:"pix", valor:300, data:"2026-12-15", confirmado:true}], brindes:[{cat:"normal", valor:20, codigo:"B1"}]};
const a1 = conta(Object.assign({}, form, {atrasoDias:6}), {vez:0}), a2 = conta(Object.assign({}, form, {atrasoDias:0}), {vez:0});
confere("retirar a penalidade sobe a comissão", a2.res.comissaoPct>a1.res.comissaoPct, true);
confere("retirar a penalidade sobe o valor da comissão", a2.res.comissao>a1.res.comissao, true);
confere("o pagamento confirmado continua na conta", a2.memoria.pagoTotal, a1.memoria.pagoTotal);
confere("a garantia continua usada", a2.garantiaUsada, a1.garantiaUsada);
confere("restante recalculado (menos comissão = mais a pagar)", a2.totalAPagar<a1.totalAPagar, true);

titulo("7. Persistência: sair e voltar");
const volta = JSON.parse(JSON.stringify(est));
confere("estado igual ao voltar", JSON.stringify(volta), JSON.stringify(est)); confere("conta igual ao voltar", S.aplicadasParaConta(volta).atrasoDias, S.aplicadasParaConta(est).atrasoDias);
const conf = JSON.parse(JSON.stringify(d.estado));   // atraso confirmado (a última decisão da seção 5)
let outro = S.reconciliar(conf, S.sugerirPenalidades({vencimento:VENC, hoje:"2026-12-15", remarcacoes:[{responsavel:"revendedora", data:"2026-12-02"}], versao:V1}).itens, 20);
confere("mesma sugestão: decisão fica", outro.itens.find(i => i.id==="atraso:"+VENC).decisao, "confirmada");
const dia7 = S.sugerirPenalidades({vencimento:VENC, hoje:"2026-12-16", remarcacoes:[{responsavel:"revendedora", data:"2026-12-02"}], versao:V1});
outro = S.reconciliar(conf, dia7.itens, 21);
confere("sugestão mudou depois de confirmada: volta a pendente", outro.itens.find(i => i.id==="atraso:"+VENC).decisao, "pendente");
confere("e nada muda sozinho na conta", S.aplicadasParaConta(outro).atrasoDias, 0);
confere("o que ela editou fica quando a sugestão muda", S.reconciliar(volta, dia7.itens, 22).itens.find(i => i.id==="atraso:"+VENC).decisao, "editada");
const so = S.reconciliar(null, S.sugerirPenalidades({vencimento:VENC, hoje:"2026-12-15", remarcacoes:[], versao:V1}).itens, 1);
confere("pendente que deixou de existir some", S.reconciliar(so, [], 2).itens.length, 0);

titulo("8. Consolidado");
const cons = S.resumoParaConsolidado(est);
confere("total sugerido", cons.sugeridas, 2); confere("editadas ou confirmadas", cons.confirmadas+cons.editadas, 1); confere("retiradas", cons.retiradas, 1);
confere("linha tem motivo", cons.linhas[0].motivo.length>0, true); confere("linha tem a situação", cons.linhas[1].situacao, "Não aplicada");

titulo("9. Vencimento da revendedora (nunca data genérica) e montagem da tela");
const kit = d => ({conds:[{t:"Kit principal", d:d, e:"2026-11-01"}]});
confere("DevMaster (proximoDm) vale", S.vencimentoDe({proximoDm:"2026-12-12", conds:[{t:"Kit principal", d:"2026-12-20"}]}).data, "2026-12-12");
confere("data corrigida à mão vale primeiro", S.vencimentoDe({proximoManual:"2026-12-14", proximoDm:"2026-12-12"}).origem, "manual");
confere("sem DevMaster: devolução do Kit principal", S.vencimentoDe(kit("2026-12-09")).data, "2026-12-09");
confere("expositor não conta como vencimento", S.vencimentoDe({conds:[{t:"Expositor", d:"2026-12-09"}]}).data, "");
confere("sem data: vazio (nada de ciclo de 30 dias)", S.vencimentoDe({hist:[{data:"2026-10-01"}], ciclo:30}).data, "");
const auto = {achou:true, referencia:VENC, remarcacoes:{lista:[{data:"2026-12-02", isenta:false}, {data:"2026-12-03", isenta:true, motivo:"Autorizada"}]}};
const mp = S.montarPenalidades({auto, versao:V1, hoje:"2026-12-15", estadoSalvo:null});
confere("tela: atraso e remarcação sugeridos", mp.estado.itens.length, 2); confere("tela: vencimento mostrado", mp.vencimento, VENC);
confere("tela: remarcação isenta não pesa", mp.sugestoes.itens.find(i => i.tipo==="remarcacao").vez, 1);
confere("sem resposta do servidor: sem sugestão", S.montarPenalidades({auto:{achou:false}, versao:V1, hoje:"2026-12-15"}).sugestoes.semPenalidades, true);

titulo("10. Redesenho de 06/12/2026: Não aplicar em lote, Editar geral e Iniciar só com o confirmado (mesma sequência que a tela faz)");
{ let est = mp.estado, itensP = est.itens.filter(x => x.decisao==="pendente"); confere("duas pendentes antes", itensP.length, 2);
  confere("pendente não entra na conta", S.aplicadasParaConta(est).atrasoDias+S.aplicadasParaConta(est).vez, 0);
  // Editar: confirma o atraso, edita a remarcação para 0 (sem justificativa)
  let a = S.decidir(est, itensP[0].id, "confirmada", {por:"Rep Teste", em:21}); confere("confirmar sem justificativa", a.erro||"", "");
  confere("só o confirmado entra na conta (Iniciar acerto)", S.aplicadasParaConta(a.estado).atrasoDias>0 || S.aplicadasParaConta(a.estado).vez>0, true);
  // Não aplicar em lote: percorre as pendentes, uma gravação só, tudo sem justificativa
  let lote = a.estado; lote.itens.filter(x => x.decisao==="pendente").forEach(x => { const r = S.decidir(lote, x.id, "naoAplicada", {aplicado:x.tipo==="atraso" ? {dias:0} : {vez:0}, justificativa:"", por:"Rep Teste", em:22}); confere("lote: sem erro", r.erro||"", ""); lote = r.estado; });
  confere("lote: nenhuma pendente sobra", lote.itens.filter(x => x.decisao==="pendente").length, 0);
  confere("lote: o já confirmado continua confirmado", lote.itens.filter(x => x.decisao==="confirmada").length, 1);
  confere("lote: quem e quando ficam no histórico", lote.historico.filter(h => h.por==="Rep Teste" && h.em===22).length, 1);
  // tudo em lote, partindo das duas pendentes: conta zerada
  let t = mp.estado; t.itens.filter(x => x.decisao==="pendente").forEach(x => { t = S.decidir(t, x.id, "naoAplicada", {aplicado:x.tipo==="atraso" ? {dias:0} : {vez:0}, por:"Rep Teste", em:23}).estado; });
  const ap = S.aplicadasParaConta(t); confere("tudo descartado: atraso 0 e vez 0", ap.atrasoDias+ap.vez, 0); confere("tudo descartado: sem pendentes", ap.pendentes, 0);
  // desfazer e alterar de novo depois (Editar durante o acerto)
  const b = S.decidir(t, itensP[0].id, "editada", {aplicado:{dias:3, vez:1}, por:"Rep Teste", em:24}); confere("editar de novo depois de descartar", b.erro||"", ""); }

// 11. PADRONIZAÇÃO 07/12/2026: a tabela mostra o efeito do valor EDITADO (mesmo motor) e a edição do atraso mostra a carência
{ const dia7 = S.sugerirPenalidades({vencimento:VENC, hoje:"2026-12-16", remarcacoes:[], versao:V1}).itens.filter(x => x.tipo==="atraso")[0];
  confere("item de atraso traz a carência", dia7 && dia7.prazo, S.prazoDe(V1.novas));
  const efS = S.efeitoDe(V1, "atraso", dia7.dias); confere("efeito do valor sugerido = sugestão", efS.comissaoPct+"/"+efS.brindePct, dia7.comissaoPct+"/"+dia7.brindePct);
  confere("atraso dentro da carência: sem redução", S.efeitoDe(V1, "atraso", S.prazoDe(V1.novas)).comissaoPct, 0);
  confere("remarcação editada para 0: sem redução", S.efeitoDe(V1, "remarcacao", 0).comissaoPct, 0);
  confere("remarcação 2ª vez: escada da versão", S.efeitoDe(V1, "remarcacao", 2).comissaoPct, V1.remarcacao[1].comissaoPct); }

console.log("\nRESUMO: "+ok+" certos, "+erro+" errados"); if(falhas.length){ console.log(falhas.map(x => "  ERRO "+x).join("\n")); process.exit(1); }
