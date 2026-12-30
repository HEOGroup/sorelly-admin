// Sorelly Admin · montagem e bipagem — state/reducer.js
// Extraído de sorelly_admin_montagem_bipagem.html sem alterar o corpo das funções.
var MESES_LONGO_R = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
import { PAGA_DM_ATE } from "@/apps/montagem/domain/comissao-devmaster";
import { aplicaFdFixos } from "@/apps/montagem/state/fd-patches";
import { ehArquivo } from "@/apps/montagem/lib/arquivo";
import { abaterNaContaNova } from "@/apps/montagem/domain/rep-creditos";
import { aplicaAgendPatches } from "@/apps/montagem/state/agend-patches";
import { acumularFaturamento } from "@/apps/montagem/domain/saldos-contas";
import { condNums, condOk, condVisiveisPre } from "@/apps/montagem/domain/condicionais";
import { dividasAnteriores, pctRepNoAcerto } from "@/apps/montagem/domain/comissoes";
import { GRUPOS_MANUAL, faltasDoManual, registroManual, repetidoDoManual, temOkFinanceiro } from "@/apps/montagem/domain/acerto-manual";
import { contaDoRegistro, novaChanceUsada } from "@/apps/montagem/domain/acerto-derivado";
import { aplicadasParaConta } from "@/apps/montagem/domain/pre-acerto-sugestao";
import { calcularAcerto, vezCobravel, versaoDoKit, versaoCondicoes2, versaoVigente, versaoEfetiva, versaoComissaoAntiga, comissaoEspecialDe, modalidadeDe, versaoDaRevendedora, versaoDaEntrega, hojeIso, limitarPecasProx } from "@/apps/montagem/domain/consignado";
import { lancamentoConferido, contasDefinidas, vaiAoDirecionar } from "@/apps/montagem/domain/atendimento-interno";
import { BIPADORAS, DIRETORIA, KITNOVO, SUPERVISORA, montadorValido, podeMontarKit, grupoDe, nomeDe, papelDe } from "@/apps/montagem/domain/equipe";
import { dataPagamento, ehAtencao, motivoNaoMonta, nomeMes, resumoBipadora, resumoMontadora, soEncomendas } from "@/apps/montagem/domain/regras";
import { kit } from "@/apps/montagem/domain/seed";
import { SEM_KIT } from "@/apps/montagem/domain/status";
import { calculoMediaKitComInformada, sugerido, primeiroCicloPendente } from "@/apps/montagem/domain/vendas";
import { destinosDe } from "@/apps/montagem/domain/avisos";
import { acaoDoKitExcluido, listagensDoDia, passouPrazo, prazoDaListagem, tituloDoDia } from "@/apps/montagem/domain/listagem-regras";
import { validarInclusao } from "@/apps/montagem/domain/listagem-inclusao";
import { condsDaDevmaster, internoDeAgendada, idAtendimentoDoDia, semInicioAntigo, separarDoDia, parseObs, agendadoDe, situacaoDoRegistro, remarcacoesDoCiclo, remarcacoesDoAtendimento, motivoNaoMarcar, isoDe as isoDeRI, primeiroMarcado, tipoContaPrazo, remarcacaoLivre, cicloDe } from "@/apps/montagem/domain/revendedoras-internas";
import { passoAtual, TOTAL_PASSOS } from "@/apps/montagem/domain/kit-novo-entrega";
import { aplicarAppNoEstado } from "@/apps/montagem/domain/app-rep";
import { repCodDaConta } from "@/apps/montagem/lib/api";
import { acaoEtapa, comEvento, encerrarPosse, supervisionaFluxo, tocar } from "@/apps/montagem/domain/fluxo-acerto";
import { aplicaFila, codigoRetirada } from "@/apps/montagem/domain/retornos";
import { conciliacaoDe, faturamentoLiberado, proxMesPendente } from "@/apps/montagem/domain/conciliacao-retornos";
import { bipar as biparConf, condicionaisDoKit, condicionaisConf, totaisDe, resultado as resultadoConf } from "@/apps/montagem/domain/conferencia-pecas";
import { BK, N1, hora, isoDia } from "@/apps/montagem/lib/format";
import { agendReduz, sincPrevistosAcertos } from "@/apps/montagem/domain/agendamento";
import { p45Reduz } from "@/apps/montagem/domain/plano45-60";
import { rhReduz } from "@/apps/montagem/domain/rh";
import { metasReduz } from "@/apps/montagem/domain/metas-setor";
import { cpReduz } from "@/apps/montagem/domain/controle-pagamentos";
import { dpReduz, dpDemo, dpPlanoMaqUnica, rotuloDestinoConta } from "@/apps/montagem/domain/direcionar-pix";
import { planoMaqUnica } from "@/apps/montagem/domain/passada-identidade";
import { provaDaOrigem } from "@/apps/montagem/domain/pix-identidade";
import { leiturasGuardadas } from "@/apps/montagem/lib/leituras-guardadas";
import { destinoVaiParaNegociacoes, divisaoViraRepasseFamilia, divisaoViraPixFamilia, faltaCarregar, faltaParaPixJaPago } from "@/apps/montagem/domain/direcionar-modulos";   // 20/12/2026: o que o Pix confirmado precisa ter carregado
import { repLigada } from "@/apps/montagem/domain/direcionamento-cnpj";
import { ca2Ativa, ca2DestinoValido, cfgFaixa, diaSP, planoPixRep } from "@/apps/montagem/domain/contas-automaticas";
import { hojeIsoCp } from "@/apps/montagem/domain/controle-pagamentos";
import { pxAplicar, pxReduz } from "@/apps/montagem/domain/pix-regras";
import { nomePropio } from "@/apps/montagem/lib/nome-conta";   // 06/12/2026: o nome do lançamento nasce no padrão (o cadastro da DevMaster vem em caixa alta)
import { identidadeEInstrucao } from "@/apps/montagem/lib/chave-da-parte";   // 11/12/2026: a conta escolhida determina a chave
import { parteDoLancamento, repComprovante, repExtraComprovante } from "@/apps/montagem/domain/comprovantes-rep";
import { idPedidoRep, partesDasDivisoes, pedeConta, pidEmOutroKit, repPedirConta, repRemoverPedido, repCancelarPedido, sincContasRep, conflitosDeAtendimento, jaPedidoNoAtendimento } from "@/apps/montagem/domain/pagamento-rep";
import { garantirCharmeLinda } from "@/apps/montagem/domain/charme-linda";
import { LISTAS, marcarTrocados, rebasear } from "@/apps/montagem/lib/lista-segura";
import { pfReduz, recalcularPf, fornDoDestino, contaDoDestino, ehRepresentante, precisaCorrigirParcelas, corrigirParcelasAlteradas } from "@/apps/montagem/domain/pf";
import { rotReduz } from "@/apps/montagem/domain/rotina";
import { CF_NO_FINANCEIRO, cfReduz , lancFinDoPagamento } from "@/apps/montagem/domain/cobranca-func";
import { clReduz } from "@/apps/montagem/domain/cadastro-leads";
import { indReduz, CONFIG_PADRAO as CONFIG_IND } from "@/apps/montagem/domain/indicacoes";
import { ceReduz } from "@/apps/montagem/domain/compras-estoque";
import { gaReduz } from "@/apps/montagem/domain/garantia";
import { melReduz } from "@/apps/montagem/domain/melhorias";
import { mkReduz } from "@/apps/montagem/domain/marketing";
import { tpReduz } from "@/apps/montagem/domain/trafego";
import { modReduz } from "@/apps/montagem/domain/modelas";
import { jpReduz } from "@/apps/montagem/domain/joias-pagamento";
import { sgReduz } from "@/apps/montagem/domain/seguranca-docs";
import { mrReduz } from "@/apps/montagem/domain/relatorio-marketing";
import { inadDoServidor, inadReduz } from "@/apps/montagem/domain/inadimplencia";
import { fcReduz } from "@/apps/montagem/domain/fotos-catalogo";
import { fxReduz } from "@/apps/montagem/domain/fiscal";
import { agoraSP as agoraSPLp, lpReduz, usarLinksNoAcerto } from "@/apps/montagem/domain/link-pagamento";
import { liberarLinksDoAcerto, tirarAbatimentosDoAcerto } from "@/apps/montagem/domain/reabrir-acerto";
import { erReduz, erMigrar } from "@/apps/montagem/domain/encomendas";
import { exReduz, exMigrar } from "@/apps/montagem/domain/expositores";
import { eqReduz } from "@/apps/montagem/domain/equipes";
import { infReduz } from "@/apps/montagem/domain/informativos";
import { pkReduz } from "@/apps/montagem/domain/preferencias-kit";
import { pkSalvarDoApp } from "@/apps/montagem/domain/preferencias-rev";
import { grReduz } from "@/apps/montagem/domain/garantias-rev";
import { esReduz } from "@/apps/montagem/domain/estoque-sorelly";
import { avReduz } from "@/apps/montagem/domain/avaliacoes";
import { prReduz } from "@/apps/montagem/domain/producao";
import { cpcDoServidor, cpcReduz } from "@/apps/montagem/domain/cadastro-pecas";
import { ppReduz } from "@/apps/montagem/domain/pedidos-pecas";
import { contaDePrestador, contaPrestadorDe, ffReduz } from "@/apps/montagem/domain/financeiro-familiar";
import { ajustesPixJaPagoFamilia, pixJaPagoParaFamilia } from "@/apps/montagem/domain/pix-ja-pago-familia";   // 21/12/2026: Pix já pago em conta de sócio vai para a Família
import { seguirAjusteAtend } from "@/apps/montagem/domain/valor-atendimento";   // 23/12/2026: valor reduzido no atendimento chega a Negociações
import { acompanharCompInterno } from "@/apps/montagem/domain/comprovante-trocado-interno";   // 23/12/2026: comprovante trocado no atendimento interno chega a Negociações
import { partesSemConta } from "@/apps/montagem/domain/anexo-rep-lancamento";   // 29/12/2026: pagamento que volta a ficar sem conta não perde o arquivo já enviado
import { acertarPixJaPago } from "@/apps/montagem/domain/pix-ja-pago-fornecedor";   // 22/12/2026: Pix já pago em conta de fornecedor ou prestador vai para Negociações
import { MODELO_PADRAO } from "@/apps/montagem/domain/condicional-modelo";
import { CHAVE, ajustaDiv, com, kitDe, mapKit, novo, registroListagem } from "@/apps/montagem/state/store";
import { ajustarRegistroMulta } from "@/apps/montagem/domain/multas-livres";
import { uneItau } from "@/apps/montagem/domain/itau-unico";

// Carimbo da versão das regras na ENTREGA do kit à revendedora (Marcus, 26/10/2026): o acerto desse kit usa as regras da data da entrega.
// Quem ainda não recebeu kit depois de 27/10/2026 continua com as regras antigas (ver versaoDaRevendedora em domain/consignado.js).
// Regras de 27/10/2026 que o acerto precisa lembrar depois (prazo de quitação, multa de atraso): copiadas para o registro, para a Inadimplência não depender da versão atual.
function copiaNovas(N){ return {prazoAcertoDiasUteis:N.prazoAcertoDiasUteis, atrasoPctDiaUtil:N.atrasoPctDiaUtil, juridicoDiasUteis:N.juridicoDiasUteis, prazoQuitarDias:N.prazoQuitarDias, atrasoQuitacaoPctDia:N.atrasoQuitacaoPctDia, atrasoQuitacaoTetoPct:N.atrasoQuitacaoTetoPct, multaPendentePct:N.multaPendentePct,
  baseCompleta:!!N.baseCompleta, brindeArredondamento:N.brindeArredondamento||"", semExcedenteComPendencia:!!N.semExcedenteComPendencia}; }
// Dívida de acertos anteriores (Marcus, 26/10/2026): o que a revendedora paga num acerto novo quita PRIMEIRO a dívida mais antiga; só o resto vale para o acerto novo.
// Devolve {total, abat:{idDoAcertoAntigo: valor}}. "Acerto com loja" não é pagamento.
function abaterDividas(s, rev, pagamentos, exceto){
  // 30/11/2026 (Marcus): "solicitação" de Pix nunca é pagamento. Com destino informado (p.divida = parte do pagamento para a dívida anterior, mesmo comprovante), só essa parte abate a dívida; sem destino vale a regra de sempre (quita primeiro).
  var efs = (pagamentos||[]).filter(function(p){ return p.forma!=="acerto_loja" && !p.solicitacao; }), explicito = efs.some(function(p){ return p.divida!=null; });
  var pago = Math.round(efs.reduce(function(t, p){ return t+(p.valor||0); }, 0)*100)/100, resta = explicito ? Math.round(efs.reduce(function(t, p){ return t+Math.min(Number(p.divida)||0, p.valor||0); }, 0)*100)/100 : pago, abat = {}, total = 0;
  dividasAnteriores(s.acertosConsignado, rev, exceto).forEach(function(x){ var v = Math.min(resta, x.falta); if(v>0.009){ abat[x.id] = Math.round(v*100)/100; resta -= v; total += v; } });
  return {total:Math.round(total*100)/100, abat:abat, pago:pago};
}
// Cada acerto antigo que foi quitado (em parte ou todo) ganha uma linha extra de pagamento, como o pagamento feito depois na Inadimplência.
function aplicarAbatimento(lista, ab, pag0, novoId, agora){
  if(!ab.total) return lista;
  return lista.map(function(r0){ var vm = ab.abat[r0.id+"#manual"], r = r0;
    if(vm && r0.dividaManual) r = Object.assign({}, r0, {dividaManual:Object.assign({}, r0.dividaManual, {pago:Math.round(((r0.dividaManual.pago||0)+vm)*100)/100, pagamentos:(r0.dividaManual.pagamentos||[]).concat([{valor:vm, data:isoDia(new Date(agora)), ts:agora, deAcerto:novoId, forma:(pag0||{}).forma||"pix"}])})});   // dívida lançada à mão: o abatimento fica no próprio lançamento, sem criar pagamento no acerto antigo
    var v = ab.abat[r.id]; if(!v) return r;
    return Object.assign({}, r, {pagamentos:(r.pagamentos||[]).concat([{forma:(pag0||{}).forma||"pix", descricao:(pag0||{}).descricao||"", parcelas:1, data:isoDia(new Date(agora)), valor:v, anexo:null, extra:true, ts:agora, por:"Abatido no acerto seguinte", deAcerto:novoId}])}); });
}
// Conferência das peças (05/11/2026): grava o resultado e o ERRO de quem BIPOU o kit na empresa (nunca de quem montou). Vale para a contagem por
// quantidade (CONF_QTD, a de hoje) e para a bipagem peça a peça (CONF_FINALIZAR). Contar de novo SUBSTITUI o erro anterior do mesmo kit
// (não soma duas vezes); o histórico da revendedora guarda todas as contagens, para o setor ver quem contou de novo.
function gravaConferencia(s, kC, res, confNovo, agora){
  var lC = s.listagens.find(function(x){ return x.id===kC.lid; });
  var reg = {id:"EB"+agora, kitId:kC.id, rev:kC.rev, rep:lC ? lC.rep : "", data:isoDia(new Date(agora)), em:agora, bipId:kC.bipId||null, bipadora:kC.bipId ? nomeDe(kC.bipId) : "Sem registro de quem bipou",
    montadora:kC.montId ? nomeDe(kC.montId) : "—", condicionais:res.conds, esperadas:res.esperadas, lidas:res.lidas, faltas:res.faltas, nFaltas:res.nFaltas, sobras:res.sobras, nSobras:res.nSobras, erros:res.erros, porQuantidade:!!res.porQuantidade};
  var cb = Object.assign({}, s.confBip); cb[kC.id] = confNovo;
  var pf = Object.assign({}, s.perfisRev), perf = Object.assign({}, pf[kC.rev]);
  perf.conferenciasKit = [{em:agora, erros:res.erros, faltas:res.nFaltas, sobras:res.nSobras, bipadora:reg.bipadora, porQuantidade:!!res.porQuantidade}].concat(perf.conferenciasKit||[]); pf[kC.rev] = perf;
  var lista = (s.errosBipagem||[]).filter(function(x){ return x.kitId!==kC.id; });
  return {confBip:cb, perfisRev:pf, errosBipagem: res.erros>0 ? [reg].concat(lista) : lista,
    kits:s.kits.map(function(x){ return x.id!==kC.id ? x : Object.assign({}, x, {errosBip:res.erros, erroBipId:res.erros>0 ? reg.id : null}); }), _bipadora:reg.bipadora};
}
function carimboEntrega(s, rev){ var v = versaoDaEntrega(s); if(!v || !rev) return s.perfisRev; var pr = Object.assign({}, s.perfisRev||{}); pr[rev] = Object.assign({}, pr[rev], {regrasEntregaId:v.id, regrasEntregaEm:hojeIso()}); return pr; }

// Pix de fornecedor vindo do atendimento interno (17/11/2026, Marcus): o comprovante já é anexado no Atendimento Sorelly (e aparece no Consolidado Sorelly).
// Quando a parte do lançamento (lancFin) ganha o comprovante, o pagamento do fornecedor pega o mesmo comprovante e passa a contar como pago.
// bandeira e parcelas que a funcionária informou no comprovante vão para a passada da Maquininha Banho (23/11/2026, Lucas)
function sincMqBanho(s){
  if(!s.pf || !(s.pf.mqPassadas||[]).some(function(p){ return p.lf && p.origemPix && (p.band==="A informar" || p.parc==="A informar"); })) return s;
  var sx = s;
  s.pf.mqPassadas.filter(function(p){ return p.lf && p.origemPix && (p.band==="A informar" || p.parc==="A informar"); }).forEach(function(p){
    var x, li, pt;
    if(p.lf.repId){ x = (s.lancFin||[]).find(function(z){ return z.id===p.lf.repId; }); li = x && (x.linhas||[]).find(function(z){ return z.pid===p.lf.pid; }); pt = li && (li.partes||[])[0]; }
    else { x = (s.lancFin||[]).find(function(z){ return z.internoId===p.lf.internoId; }); li = x && (x.linhas||[])[p.lf.li]; pt = li && (li.partes||[])[p.lf.k]; }
    if(!pt || !pt.band || !pt.parc) return;
    var r = pfReduz(sx, {op:"mq_passada_set", id:p.id, origemPix:p.origemPix, ref:p, patch:{band:pt.band, parc:pt.parc}});
    if(r.patch && r.patch.pf) sx = Object.assign({}, sx, {pf:r.patch.pf}); });
  return sx;
}
// CARTÃO NA MAQUININHA ÚNICA (Getnet da Pontual) cai sozinho na Maquininha Banho (Lucas, 25/11/2026: "independente se passou por escolha de conta ou foi automático, preciso que caia no sistema").
// O Direcionar já lançava o cartão que passa por ele; o que a regra "Maquininha única: já pago" resolvia sozinha ficava de fora. Chave origemPix "LF:<lançamento>#<linha>" (não duplica).
// Não lança o que já foi lançado à mão (mesma revendedora, valor até R$ 0,15 de diferença e até 3 dias) nem o que é de antes de novembro/2026.
var MQ_UNICA_DESDE = "2026-11-01";
// bandeira e parcela que a funcionária informou no pagamento, no formato da Maquininha Banho (MASTERCARD · 3x · DÉBITO); link só leva a bandeira
function bandMqDe(l){ return l && l.bandeira ? String(l.bandeira).toUpperCase() : ""; }
function parcMqDe(l){ if(!l || !l.bandeira) return ""; return l.forma==="debito" ? "DÉBITO" : l.forma==="credito" ? (l.parcelas || 1)+"x" : ""; }
// 29/12/2026: a passada é casada com a LINHA (não com a posição): mover, apagar ou editar linhas não cria outra passada; só destino da Pontual gera passada (domain/passada-identidade.js).
// a = ação que mudou o Controle de pagamentos. Na chegada de dados do servidor (tela que pode estar atrasada) só cria o que falta; mover, corrigir valor, retirar e marcar ficam para a ação de quem mexeu.
function sincMaqUnica(s, a, antes){
  if(!s.pf || !Array.isArray(s.pf.mqPassadas) || !Array.isArray(s.lancFin)) return s;
  var plano = planoMaqUnica({passadas:s.pf.mqPassadas, lancFin:s.lancFin, meios:(s.lp && s.lp.meios) || null, desde:MQ_UNICA_DESDE, dataDe:function(x){ return dataLocalDe(x.finalizadoTs || x.enviadoTs); },
    fechado:function(mes){ return !!(s.pf.mqFech && s.pf.mqFech[mes]); }, bandDe:bandMqDe, parcDe:parcMqDe, soCriar:!!(a && (a.type==="SYNC_MODULO" || a.type==="FIN_REP_SYNC")), mudou:antes ? function(x){ return antes.indexOf(x)<0; } : null});
  var sx = s;
  if(plano.reconc){ var r0 = pfReduz(sx, Object.assign({op:"mq_passada_reconc"}, plano.reconc)); if(r0.patch && r0.patch.pf) sx = Object.assign({}, sx, {pf:r0.patch.pf}); }
  if(plano.criar.length){ var r = pfReduz(sx, {op:"pix_dir", itens:[], mq:plano.criar}); if(r.patch && r.patch.pf) sx = Object.assign({}, sx, {pf:r.patch.pf}); }
  return sx;
}
// PIX JÁ PAGO EM CONTA DE SÓCIO (21/12/2026, Lucas, acerto 867): confirmado sem Direcionar, entra em Família › PIX revendedoras pelo mesmo caminho da confirmação (ffReduz "pix_dir": não repete).
// Critério e chave em domain/pix-ja-pago-familia.js. Sem a Família ou as Contas carregadas, não faz nada: roda de novo na próxima mudança.
function sincPixJaPagoFamilia(s){
  if(!s || !s.ff || !Array.isArray(s.ff.pix) || !s.cp || !s.dp) return s;
  var itens = pixJaPagoParaFamilia(s); if(!itens.length) return s;
  var sx = s; itens.forEach(function(it){ var r = ffReduz(sx, Object.assign({op:"pix_dir", por:"Automático · Pix já pago"}, it)); if(r.patch && r.patch.ff) sx = Object.assign({}, sx, {ff:r.patch.ff}); });
  return sx;
}
// 22/12/2026 (Lucas, acerto 1170): a conta de sócio escolhida no Pix já pago lança na hora na Família (Aguardando); trocar a conta ou o valor acompanha. Só o acerto em que a pessoa acabou de mexer.
function ajustaPixJaPagoFamilia(antes, s, a){
  var acha = function(z){ return (z.lancFin||[]).find(function(x){ return x && x.id===a.id; }); }, sx = s;
  ajustesPixJaPagoFamilia(s, acha(s), acha(antes)).forEach(function(it){ var r = ffReduz(sx, Object.assign({por:a.por || "Automático · Pix já pago"}, it)); if(r.patch && r.patch.ff) sx = Object.assign({}, sx, {ff:r.patch.ff}); });
  return sx;
}
// PIX JÁ PAGO EM CONTA DE FORNECEDOR OU PRESTADOR (22/12/2026, Lucas, acerto 1168): a conta escolhida na parte cria, muda ou retira o lançamento de Negociações. Só o lançamento do acerto que a pessoa
// acabou de mexer. Regra e chave em domain/pix-ja-pago-fornecedor.js. Negociações ainda sem ler do servidor: a ação inteira é recusada com aviso (igual ao Confirmar do Direcionar), senão o lançamento se perdia calado.
function sincPixJaPagoFornecedor(antes, s, a){
  if(!s || !s.pf || !s.cp || !s.dp || !Array.isArray(s.dp.pix)) return s;
  var lf = (s.lancFin||[]).find(function(x){ return x && x.id===a.id; }); if(!lf) return s;
  var falta = faltaParaPixJaPago(s.dp.pix, lf, s.cp.destinos||[]); if(falta) return com(antes, {}, falta, "atencao");
  var r = acertarPixJaPago(s.pf, s.cp, s.dp.pix, lf, {por:a.por||"", data:dataLocalDe()}); return r.mud.length ? Object.assign({}, s, {pf:r.pf}) : s;
}
// COMPROVANTE QUE PASSOU PARA O PIX CERTO (Lucas, 22/12/2026, acerto 1294): pagamento dividido em que o acerto agora tem outro arquivo na parte deste lançamento. O lançamento acompanha.
// Só quando o arquivo dele é o comprovante de OUTRA parte da mesma linha e ele ainda não foi conferido; arquivo anexado direto em Negociações não muda.
function sincCompTrocado(s){
  if(!s.pf || !(s.lancFin||[]).length) return s;
  var troca = {}, n = 0;
  (s.pf.lancamentos||[]).forEach(function(l){ if(!l.arqData || l.arqKey || l.conferido || l.retirado || !l.lf || !l.lf.repId) return;
    var x = s.lancFin.find(function(z){ return z.id===l.lf.repId; }), li = x && (x.linhas||[]).find(function(z){ return z.pid===l.lf.pid; }); if(!li || (li.partes||[]).length<2) return;
    var pxL = ((s.dp && s.dp.pix) || []).find(function(z){ return z.id===String(l.origemPix||"").split("#")[0]; }), pt = parteDoLancamento(l, li, pxL && (pxL.divisoes||[]).length), cmp = pt && pt.comprovante;
    if(!cmp || !ehArquivo(cmp.url) || cmp.url===l.arqData || !li.partes.some(function(q){ return q!==pt && q && q.comprovante && q.comprovante.url===l.arqData; })) return;
    troca[l.id] = cmp; n++; });
  return n ? Object.assign({}, s, {pf:Object.assign({}, s.pf, {lancamentos:s.pf.lancamentos.map(function(l){ var k = troca[l.id]; return k ? Object.assign({}, l, {arqData:k.url, arqNome:k.nome||"comprovante", arqTipo:""}) : l; })})}) : s;
}
// antes = lancFin de antes desta mudança (23/12/2026, acerto 001361): serve à troca de comprovante do atendimento interno (domain/comprovante-trocado-interno.js)
function sincCompFornecedor(s, antes){
  s = sincCompTrocado(sincMqBanho(s));
  if(s.pf){ var pfVa = seguirAjusteAtend(s.pf, (s.dp && s.dp.pix) || [], dataLocalDe()); if(pfVa!==s.pf){ try { var rVa = pfReduz(Object.assign({}, s, {pf:pfVa}), {op:"mut", fn:function(){ return ""; }}); if(rVa.patch && rVa.patch.pf) s = Object.assign({}, s, {pf:rVa.patch.pf}); } catch(eVa){ console.warn("[valor do atendimento] Negociações ainda incompletas nesta tela; tenta na próxima chegada", eVa); } } }   // "mut" só refaz saldos e parcelas; erro aqui nunca trava a chegada dos pagamentos
  if(s.pf){ var pfTr = acompanharCompInterno(s.pf, s.lancFin, antes); if(pfTr!==s.pf) s = Object.assign({}, s, {pf:pfTr}); }
  if(!s.pf || !(s.pf.lancamentos||[]).some(function(l){ return l.aguardaComp && l.lf; })) return s;
  var sx = s;
  s.pf.lancamentos.filter(function(l){ return l.aguardaComp && l.lf; }).forEach(function(l){
    var x, li, pt;
    if(l.lf.repId){ x = (s.lancFin||[]).find(function(z){ return z.id===l.lf.repId; }); li = x && (x.linhas||[]).find(function(z){ return z.pid===l.lf.pid; }); var pxL = ((s.dp && s.dp.pix) || []).find(function(z){ return z.id===String(l.origemPix||"").split("#")[0]; }); pt = parteDoLancamento(l, li, pxL && (pxL.divisoes||[]).length); }   // representante (calculadora de acerto). Pix dividido: a parte DESTE lançamento, não a primeira (21/12/2026)
    else { x = (s.lancFin||[]).find(function(z){ return z.internoId===l.lf.internoId; }); li = x && (x.linhas||[])[l.lf.li]; pt = li && (li.partes||[])[l.lf.k]; }   // funcionária (atendimento interno)
    var cmp = pt && pt.comprovante;
    if(!cmp) return;
    var r = pfReduz(sx, {op:"lanc_comp", id:l.id, arqNome:cmp.nome||"comprovante", arqTipo:"", arqKey:"", arqData:ehArquivo(cmp.url) ? cmp.url : ""});   // 30/11/2026: data URL ou link /api/arquivo (lib/arquivo.js)
    if(r.patch && r.patch.pf) sx = Object.assign({}, sx, {pf:r.patch.pf}); });
  return sx;
}
// PIX QUE NÃO CHEGOU EM NEGOCIAÇÕES (Lucas, 17/12/2026): confirmado no Direcionar antes da v0.21.572 (destino com nome diferente do cadastro), por isso não virou pagamento.
// Entra uma vez pelo MESMO caminho da confirmação (pfReduz "pix_dir", que recusa o repetido e o já lançado à mão) e o comprovante vem do acerto. Lista fechada: só o que foi conferido um por um.
var PONTE_ATRASADA = ["rpmxqckkep56i#0"];   // Suelen Chimim da Silva, R$ 510,60, Telma (16/12/2026)
// DIRECIONAMENTO RECUSADO PELO SERVIDOR (22/12/2026, Lucas, acerto 001261). Confirmar um Pix cria na hora o lançamento em Negociações (pf) e o Pix ou repasse da Família (ff), que são gravados à parte.
// Quando o servidor recusa o pedido (saldo do fornecedor, conta não elegível), ele devolve o pedido na fila. Os lançamentos que ESTA tela criou saem junto, com a mesma rotina do Reabrir.
// Antes eles ficavam presos: reservavam o saldo do fornecedor e a mesma conta não podia mais ser usada. Só age em pedido que aqui estava direcionado e voltou sem direcionamento.
var DP_VIVO = {direcionado:1, agendamento:1};
function desfazRecusados(antes, s, conteudo){
  Object.keys(conteudo||{}).forEach(function(k){ if(k.indexOf("dp_")!==0) return; var id = k.slice(3), v = conteudo[k], era = ((antes.dp && antes.dp.pix) || []).find(function(x){ return x.id===id; });
    if(!era || !DP_VIVO[era.status] || (v && v.status!=="fila")) return;
    if(s.pf){ var r1 = pfReduz(s, {op:"pix_dir_desfaz", id:id, por:"Recusado pelo servidor"}); if(r1.patch && r1.patch.pf) s = Object.assign({}, s, {pf:r1.patch.pf}); }
    ["pix_dir_desfaz", "repasse_dir_desfaz"].forEach(function(op){ if(!s.ff) return; var r2 = ffReduz(s, {op:op, id:id}); if(r2.patch && r2.patch.ff) s = Object.assign({}, s, {ff:r2.patch.ff}); }); });
  return s; }
// SOBRA DE UMA ESCOLHA ANTERIOR (Lucas, 22/12/2026, acerto 1260): pedido que não está direcionado não tem lançamento valendo. Sobra gravada antes da v0.21.644, ou por recusa que não chegou à tela (aba fechada),
// fazia a escolha nova ser ignorada em silêncio (pf.js, pix_dir: a origem já existia) e o Pix abatia a dívida da pessoa errada. O que o Financeiro já conferiu não muda.
function tiraSobraDoDirecionar(s, id, por){
  var tem = function(lista, campo){ return Array.isArray(lista) && lista.some(function(x){ return x && String(x[campo]||"").indexOf(id+"#")===0; }); };   // só refaz o módulo quando existe mesmo algo deste pedido (e nunca com o módulo incompleto)
  if(s.pf && (tem(s.pf.lancamentos, "origemPix") || tem(s.pf.mqPassadas, "origemPix"))){ var rS = pfReduz(s, {op:"pix_dir_desfaz", id:id, por:por||"", sobra:true}); if(rS.patch && rS.patch.pf) s = Object.assign({}, s, {pf:rS.patch.pf}); }
  if(s.ff) [["pix_dir_desfaz", "pix"], ["repasse_dir_desfaz", "repasses"]].forEach(function(o){ if(!tem(s.ff[o[1]], "origemDirecionar")) return; var op = o[0], rF = ffReduz(s, {op:op, id:id, sobra:true}); if(rF.patch && rF.patch.ff) s = Object.assign({}, s, {ff:rF.patch.ff}); });
  return s;
}
var dpDaLista = function(s, id){ return ((s.dp && s.dp.pix) || []).find(function(x){ return x.id===id; }) || null; };
function recuperaPonte(s){
  if(!s.pf || !s.dp || !Array.isArray(s.dp.pix) || !s.cp || !Array.isArray(s.cp.destinos)) return s;
  var falta = PONTE_ATRASADA.filter(function(o){ return !(s.pf.lancamentos||[]).some(function(l){ return l.origemPix===o; }); }); if(!falta.length) return s;
  var itens = [];
  falta.forEach(function(o){ var id = o.split("#")[0], n = +o.split("#")[1], px = s.dp.pix.find(function(x){ return x.id===id; }); if(!px || px.status!=="direcionado") return;
    var d = (px.divisoes||[])[n], dest = d && s.cp.destinos.find(function(z){ return z.id===d.destinoId; }); if(!dest || (d.via && d.via!=="pix")) return;
    var fo = dest.tipo==="FORNECEDOR" ? fornDoDestino(s.pf, dest.nome, dest.fornId) : contaDoDestino(s.pf, dest.nome, dest.fornId); if(!fo) return;
    var lfR = px.pid && px.kitId ? {repId:idPedidoRep(px.kitId), pid:px.pid} : null;
    itens.push(Object.assign({origemPix:o, lf:lfR, fornId:fo.id, chave:d.janela||"", valor:d.valor, data:dataLocalDe(px.confirmadoEm), revendedora:px.revendedora||px.quem||px.repOrigem||"", conta:d.conta||"", por:px.confirmadoPor||"", hist:"Pix do Direcionar recuperado (confirmado antes da v0.21.572)"}, provaDaOrigem(s.lancFin, lfR, {origemPix:o, valor:d.valor}, (px.divisoes||[]).length).pix)); });   // 29/12/2026: arquivo e E2E da parte do acerto seguem com o item (domain/pix-identidade.js)
  if(!itens.length) return s;
  var rR = pfReduz(s, {op:"pix_dir", itens:itens, mq:[]}); if(!(rR.patch && rR.patch.pf)) return s;
  return sincCompFornecedor(Object.assign({}, s, {pf:rR.patch.pf}));
}
// DESTINO CORRIGIDO NO DIRECIONAR (Lucas, 17/12/2026): parte de Pix com destino errado no registro. Troca uma vez (só se ainda está no destino antigo) e guarda o antes em corrDestino.
var DESTINO_CORRIGIR = [{id:"rpmxf7e7x1czq", n:1, valor:255.5, de:"dmx648r2r8ik", para:"dmwaw8980jby", txt:"Andreza Mafra Cardoso, R$ 255,50: foi para o Itaú Marco PJ, não para a Telma"}];
function corrigeDestinos(pix){
  return pix.map(function(x){ var cs = DESTINO_CORRIGIR.filter(function(c){ var d = x && (x.divisoes||[])[c.n]; return x.id===c.id && d && d.destinoId===c.de && Math.abs((Number(d.valor)||0)-c.valor)<0.01; }); if(!cs.length) return x;
    var divs = x.divisoes.map(function(d){ return d; }), reg = (x.corrDestino||[]).slice();
    cs.forEach(function(c){ divs[c.n] = Object.assign({}, divs[c.n], {destinoId:c.para}); reg.push({em:"2026-12-17", por:"Lucas", parte:c.n, valor:c.valor, de:c.de, para:c.para, txt:c.txt}); });
    return Object.assign({}, x, {divisoes:divs, corrDestino:reg}); });
}
// data LOCAL (dia no relógio de quem confirmou): toISOString() usa UTC e jogava o Pix das 21h para o dia seguinte (revisão de 18/11/2026)
function dataLocalDe(ts){ var d = new Date(ts || Date.now()); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2, "0")+"-"+String(d.getDate()).padStart(2, "0"); }
function contaDoSocioDir(ff, d, personaId){ if(!d) return ""; var nm = function(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim(); }, cbs = (ff && ff.contasBanc) || [], cb = d.contaOrigem==="ff.cb" && d.contaId ? cbs.find(function(z){ return z.id===d.contaId; }) : null; if(!cb && d.conta){ var ach = cbs.filter(function(z){ return z.personaId===personaId && nm(z.nome)===nm(d.conta); }); if(ach.length===1) cb = ach[0]; } return cb && !cb.prestadorId ? cb.id : ""; }   // conta do sócio escolhida no Direcionar (15/12/2026): pelo id ou, nos antigos, pelo nome; conta de prestador fica de fora (o repasse tem caminho próprio)
// 05/12/2026 (Marcus, P0): isenção desfeita no Direcionar. As linhas do acerto (atendimento interno e representante) voltam a valer o que era cobrado e a linha isenta volta a ser cobrada, sem conta e sem comprovante.
// Só mexe em linha marcada por isenção (isencaoPedido) e que ainda não tem comprovante: nada de dinheiro recebido some.
// ISENÇÃO NAS LINHAS SEM DIRECIONAR (19/12/2026, acerto 001143): leva a isenção gravada no pedido (partes em desconto) para a linha do lançamento, o mesmo que o "confirma" faz ao direcionar.
// Só mexe em linha SEM comprovante e SEM confirmação; isenção total = linha isenta, sem conta e sem comprovante; isenção parcial = a linha passa a valer só o que será recebido (valorOriginal guarda o antes). Idempotente: rodar de novo não muda nada, então nunca desconta duas vezes.
function efetivaIsencaoNasLinhas(s, it, por){
  if(!it || it.status!=="fila") return s;
  var partes = it.partes||[]; if(!partes.some(function(z){ return z.forma==="desconto"; }) && it.valorOriginal==null) return s;
  var livre = function(l){ return l && !(l.partes||[]).some(function(q){ return q && (q.comprovante || q.ok); }); };
  var isenta = function(l){ return Object.assign({}, l, {isento:true, desconto:true, enviada:true, partes:[], isencaoPedido:true, auto:"Isenção · "+(por||"")}); };
  var mudou = false, lf = (s.lancFin||[]).map(function(x){
    if(it.internoId && x.internoId===it.internoId){
      var ln = x.linhas.map(function(l, i){ var n = (it.linhas||[]).indexOf(i); if(n<0 || !partes[n] || !livre(l) || l.isento) return l; var pt = partes[n];
        if(pt.forma==="desconto") return isenta(l);
        if(it.valorOriginal!=null && Math.abs(pt.valor-l.valor)>0.009) return Object.assign({}, l, {valorOriginal:l.valorOriginal!=null ? l.valorOriginal : l.valor, valor:pt.valor, isencaoPedido:true});
        return l; });
      if(ln.some(function(l, i){ return l!==x.linhas[i]; })){ mudou = true; return Object.assign({}, x, {linhas:ln}); } return x; }
    if(it.pid && it.kitId && x.id===idPedidoRep(it.kitId)){
      var ln2 = x.linhas.map(function(l){ if(l.pid!==it.pid || !livre(l) || l.isento) return l;
        if(partes.length && partes.every(function(z){ return z.forma==="desconto"; })) return isenta(l);
        var descR = Math.round(partes.reduce(function(t0, z){ return t0+(z.forma==="desconto" ? z.valor : 0); }, 0)*100)/100, efR = Math.round((it.valor-descR)*100)/100;
        if((it.valorOriginal!=null || descR>0) && Math.abs(efR-l.valor)>0.009) return Object.assign({}, l, {valorOriginal:l.valorOriginal!=null ? l.valorOriginal : l.valor, valor:efR, isencaoPedido:true});
        return l; });
      if(ln2.some(function(l, i){ return l!==x.linhas[i]; })){ mudou = true; return Object.assign({}, x, {linhas:ln2}); } return x; }
    return x; });
  if(!mudou) return s;
  var n2 = Object.assign({}, s, {lancFin:lf});
  return it.pid && it.kitId ? sincContasRep(n2) : n2;
}
function desfazIsencaoNasLinhas(s, it){
  if(!it) return s;
  var volta = function(l, pt){ if(!l || !l.isencaoPedido || (l.partes||[]).some(function(q){ return q.comprovante; }) || (l.isento && pt && pt.forma==="desconto")) return l;
    var l2 = Object.assign({}, l), vNovo = pt && pt.forma!=="desconto" ? pt.valor : (l.valorOriginal!=null ? l.valorOriginal : l.valor);
    if(l2.isento && pt && pt.forma!=="desconto"){ l2.isento = false; delete l2.desconto; }
    if(l2.valorOriginal!=null){ l2.valor = vNovo; if(Math.abs(vNovo-l2.valorOriginal)<0.005) delete l2.valorOriginal; }
    if(l2.valorOriginal==null && !l2.isento) delete l2.isencaoPedido;
    delete l2.auto; l2.partes = [{descricao:"", valor:l2.valor, comprovante:null, ok:false}]; l2.enviada = false; return l2; };
  var lf = (s.lancFin||[]).map(function(x){
    if(it.internoId && x.internoId===it.internoId){ var mudou = false, ln2 = x.linhas.map(function(l, i){ var n = (it.linhas||[]).indexOf(i), l2 = n<0 ? l : volta(l, (it.partes||[])[n]); if(l2!==l) mudou = true; return l2; });
      return mudou ? Object.assign({}, x, {finalizado:false, conferido:false, linhas:ln2}) : x; }
    if(it.pid && it.kitId && x.id===idPedidoRep(it.kitId)) return Object.assign({}, x, {linhas:x.linhas.map(function(l){ return l.pid===it.pid ? volta(l, (it.partes||[]).every(function(z){ return z.forma==="desconto"; }) ? (it.partes||[])[0] : {forma:"pix", valor:Math.round(((it.partes||[]).reduce(function(t0, z){ return t0+(z.forma==="desconto" ? 0 : z.valor); }, 0))*100)/100}) : l; })});
    return x; });
  var n2 = Object.assign({}, s, {lancFin:lf});
  return it.pid && it.kitId ? sincContasRep(n2) : n2;
}
// 05/12/2026 (Marcus): representante com UMA maquininha ativa = o cartão vai sozinho para ela (mesmo caminho do botão Confirmar do Direcionar). Sem plano válido o pedido fica na fila para o Financeiro.
// 05/12/2026 (Marcus): acerto com Link no CNPJ 59 e Pix na fila = o Pix vai sozinho para a conta do CNPJ 59 com o saldo mais negativo (domain/direcionamento-cnpj.js). Fica no histórico do pedido (autoDirecionamento). Sem plano válido o pedido fica na fila para o Financeiro.
function autoLinkCnpjRep(s, id){
  var pl = planoPixRep(s, id, s.ca2Hoje || hojeIsoCp(), s.ca2Agora || Date.now()); if(!pl.ok) return s;   // 07/12/2026: porta única (motor 2.0 ligado = só o servidor decide; desligado = motor anterior)   // 06/12/2026: uma porta só (limite de R$ 1.500,00, Getnet, maquininha ou link do acerto, Pix exclusivo)
  var s1 = reducer(s, {type:"DP", op:"divisao", id:id, divisoes:pl.divisoes}), s2 = reducer(s1, {type:"DP", op:"confirma", id:id, por:"Automático", auto:pl.texto});
  var p = ((s2.dp && s2.dp.pix) || []).find(function(x){ return x.id===id; });
  if(!p || p.status!=="direcionado") return s;
  var reg = {acertoId:p.kitId || "", pixId:p.id, pid:p.pid || "", link:pl.link ? pl.link.ref : "", linkOrigem:pl.link ? pl.link.origem : "", origem:pl.origemRegra || "", cnpj:pl.cnpj || "", conta:pl.conta, saldo:pl.saldo, regra:pl.regra, em:s.ca2Agora || Date.now()};
  if(pl.v){ reg.v = pl.v; reg.tipo = pl.tipo; reg.motivo = pl.texto; if(pl.contasConsideradas) reg.contasConsideradas = pl.contasConsideradas; if((pl.reservas||[]).length) reg.reservas = pl.reservas; if(pl.contingencia) reg.esperouMin = pl.esperouMin; }   // Contas Automáticas 2.0: origem, motivo, saldo usado e versão da regra ficam no pedido
  var pix2 = s2.dp.pix.map(function(x){ return x.id===id ? Object.assign({}, x, {autoDirecionamento:reg}) : x; });
  return Object.assign({}, s2, {dp:Object.assign({}, s2.dp, {pix:pix2}), aviso:s.aviso}); }
function autoMaqRep(s, id){
  var pMq = ((s.dp && s.dp.pix) || []).find(function(x){ return x.id===id; }); var ligMq = !pMq || repLigada(s.dp, pMq.repOrigem); if(!ligMq && !(s.ca2Servidor && ca2Ativa(s.dp))) return s;   // 06/12/2026: representante desligada em Regras automáticas = nada automático
  var pl = ligMq ? dpPlanoMaqUnica(s, id) : {ok:false}; if(!pl.ok) return autoLinkCnpjRep(s, id);   // 07/12/2026 (2.0): representante desligada segue sem automação imediata, mas a contingência de 10 minutos do Pix continua valendo no servidor
  var s1 = reducer(s, {type:"DP", op:"divisao", id:id, divisoes:pl.divisoes}), s2 = reducer(s1, {type:"DP", op:"confirma", id:id, por:"Automático", auto:"maquininha única: "+pl.maq.nome+(pl.maq.cnpj ? " (CNPJ "+pl.maq.cnpj+")" : "")});
  var p = ((s2.dp && s2.dp.pix) || []).find(function(x){ return x.id===id; });
  if(!p || p.status!=="direcionado") return s;
  return Object.assign({}, s2, {aviso:s.aviso}); }
// TRAVA DOS MÓDULOS DO DIRECIONAR (20/12/2026, falha de integridade): confirmar criava o lançamento em Negociações (pf) e o Pix ou repasse da Família (ff) só se o módulo estivesse no estado;
// com o módulo ainda sem ler do servidor, o Pix ficava "direcionado" e nenhum lançamento nascia, sem aviso (ou nascia só na memória da tela e a leitura do servidor passava por cima).
// Agora a operação inteira é recusada ANTES de mudar qualquer coisa, com aviso. Vale para Confirmar, para as operações que fecham o pedido pelo saldo (confirmam por dentro) e para Reabrir
// (senão o Pix voltava para a fila e o lançamento ficava órfão). Devolve o texto do aviso ou "". rDp = resultado do dpReduz (ainda não aplicado). Critérios: domain/direcionar-modulos.js.
var DP_FECHA_PELO_SALDO = ["realizado", "isentar", "isenta_brinde_auto", "efetiva_isencao", "concluir_saldo"];
function faltaModuloDp(s, a, rDp){
  var depois = rDp.patch && rDp.patch.dp ? rDp.patch.dp.pix : null; if(!depois) return "";   // o Direcionar já recusou: nada seria gravado
  var dest = (s.cp && s.cp.destinos) || [], f = null, de = function(lista, id){ return (lista || []).find(function(x){ return x.id===id; }); };
  if(a.op==="reabre"){ var pA = de(s.dp && s.dp.pix, a.id); if(pA && pA.status==="direcionado") f = faltaCarregar(pA, dest, "reabra");
    if(!f && pA && pA.semDirecionamento){ var mJ = ""; (s.lancFin||[]).forEach(function(l){ mJ = mJ || faltaParaPixJaPago([pA], l, dest, "reabra"); }); if(mJ) return mJ; } }   // as divisões de ANTES de reabrir dizem o que foi lançado
  else if(a.op==="confirma"){ var pC = de(depois, a.id); if(pC && pC.status==="direcionado") f = faltaCarregar(pC, dest); }
  else if(DP_FECHA_PELO_SALDO.indexOf(a.op)>=0) ((a.ids && a.ids.length) ? a.ids : [a.id]).forEach(function(idz){ var pZ = f ? null : de(depois, idz); if(pZ && pZ.status==="direcionado" && pZ.fechadoPorSaldo) f = faltaCarregar(pZ, dest); });
  return f ? f.msg : "";
}
// RÓTULO SEM REPETIR (20/12/2026, rodada DIRECIONAR): a parte que o Direcionar grava usa rotuloDestinoConta (domain/direcionar-pix.js): destino e conta com o mesmo nome saem uma vez só ("X", nunca "X · X").
// Só o TEXTO muda: as partes nascem como antes (mesma divisão por conta, mesmo valor, mesma identidade e mesma instrução do Pix, lidas com o texto completo) e só então o texto é trocado.
var textoDestinoConta = function(nome, d){ return (nome||"")+(d.conta ? " · "+d.conta : ""); };
function partesDoDirecionar(s, divisoes, valor, comp, nomeFn){
  var novo = {}, ordem = [], tem = function(k){ return Object.prototype.hasOwnProperty.call(novo, k); };
  (divisoes||[]).forEach(function(d){ var n = nomeFn(d.destinoId)||"", antigo = textoDestinoConta(n, d); if(!tem(antigo)){ novo[antigo] = d.conta ? rotuloDestinoConta(n, d.conta) : n; ordem.push(antigo); } });
  var junto = ordem.filter(Boolean).join(" + "), juntoNovo = ordem.filter(Boolean).map(function(k){ return novo[k]; }).filter(function(z, i, a){ return z && a.indexOf(z)===i; }).join(" + ");   // contas juntas numa parte só ("A + B")
  return partesDasDivisoes(divisoes, valor, comp, nomeFn, function(desc, d){ return identidadeEInstrucao(s, desc, d); }).map(function(q){
    var t = tem(q.descricao) ? novo[q.descricao] : (junto && q.descricao===junto ? juntoNovo : q.descricao);
    return t===q.descricao ? q : Object.assign({}, q, {descricao:t}); });
}
function reducer(s, a){
  var k, agora = Date.now();
  switch(a.type){
    case "VISAO": return com(s, {visao:a.v, bipadora:a.b||s.bipadora});
    // Entrar (a senha é ignorada no protótipo): cada pessoa cai direto na tela do seu setor — montadora e bipadora no próprio app, condicionais no app das condicionais.
    case "LOGIN": {
      var pp = papelDe(a.id);
      var abaIni = !a.atuando && (pp==="montadora" || pp==="bipadora") ? "whats" : "inicio";   // "atuar como" (a.atuando) sempre começa no Início   // todo mundo começa na página inicial (27/10/2026); montadora e bipadora, no SorellyChat (28/10/2026)
      if(a.manterAba) abaIni = s.aba || abaIni;   // conferência da sessão ao abrir (30/11/2026): fica na tela do link; a trava de acesso do App corrige se a pessoa não puder abrir
      return com(s, {usuario:a.id, logado:true, aba:abaIni, celular: pp==="montadora" ? a.id : s.celular, telaCel:"inicio"}, "Acesso de "+nomeDe(a.id));
    }
    case "SAIR": return com(s, {logado:false});
    case "ACESSO_SET": { var ac = Object.assign({}, s.acessos); if(a.abas) ac[a.papel] = a.abas; else delete ac[a.papel]; return com(s, {acessos:ac}, a.abas ? "Acessos salvos" : "Acessos voltaram ao padrão"); }
    case "ACESSO_BLOCO": { var ab = Object.assign({}, s.acessosBlocos); if(a.grupos) ab[a.chave] = a.grupos; else delete ab[a.chave]; return com(s, {acessosBlocos:ab}); }
    case "ABA": return com(s, {aba:a.aba, breveNome: a.breve || s.breveNome});
    // abre a ficha de um acerto no Consolidado dos representantes (vindo de Comissões, 22/12/2026); id nulo = já abriu
    case "ABRIR_ACERTO": return com(s, a.id ? {aba:"consrep", abrirAcerto:a.id} : {abrirAcerto:null});
    case "VISAO_MENU": return com(s, {visaoMenu:a.v});
    case "VER_FIN": return com(s, {verFinanceiro:a.v});
    // Lançamento diário do faturamento: sempre referente ao dia anterior. "revendedoras" é o total absoluto naquele dia —
    // a Amanda lança os 3 números juntos aqui (recebido, acertos, revendedoras), e o total de revendedoras também atualiza
    // revendedorasDiario (o mesmo dado que o gráfico de crescimento usa), pra não precisar de uma tela separada só pra isso.
    // trava/destrava um mês fechado (o lançamento do dia não consegue mexer enquanto estiver travado)
    case "FAT_TRAVAR": { var fdT = Object.assign({}, s.faturamentoDiario); if(!fdT[a.data]) return s; fdT[a.data] = Object.assign({}, fdT[a.data], {travado:!!a.travado}); return com(s, {faturamentoDiario:fdT}, a.travado ? "Mês travado" : "Mês destravado"); }
    case "FAT_LANCAR": {
      if(((s.faturamentoDiario||{})[a.data]||{}).travado) return com(s, {}, "Este mês está travado. Destrave para alterar.");
      var fd = Object.assign({}, s.faturamentoDiario); fd[a.data] = {recebido:a.recebido||0, acertos:a.acertos||0, revendedoras:a.revendedoras||0};
      var patchFat = {faturamentoDiario:fd};
      if(a.revendedoras>0){ var rd = Object.assign({}, s.revendedorasDiario); rd[a.data] = a.revendedoras; patchFat.revendedorasDiario = rd; }
      return com(s, patchFat, "Lançamento de "+a.data.split("-").reverse().join("/")+" salvo");
    }
    // FIXAR O DIA: terminou o atendimento e o valor de hoje está certo. Vira o registro OFICIAL de hoje (o "Hoje" provisório sai) e o faturado do dia sobe sozinho em Contas a pagar → Diário.
    case "FAT_FIXAR": {
      var fdF = Object.assign({}, s.faturamentoDiario), rvF = Object.keys(s.revendedorasDiario||{}).sort();
      fdF[a.data] = {recebido:a.recebido||0, acertos:a.acertos||0, revendedoras:((s.revendedorasDiario||{})[a.data]!==undefined ? s.revendedorasDiario[a.data] : (rvF.filter(function(k){ return k<=a.data; }).length ? s.revendedorasDiario[rvF.filter(function(k){ return k<=a.data; }).pop()] : 0)), fixadoEm:agora};
      // regra: ao fixar o dia, o faturado e os acertos DO DIA entram sozinhos no Contas a pagar → Diário (acumulado de hoje − acumulado do dia anterior do mesmo mês)
      var antF = Object.keys(fdF).filter(function(k){ return k<a.data && k.slice(0,7)===a.data.slice(0,7) && fdF[k].recebido!==undefined; }).sort().pop(), cpdF = JSON.parse(JSON.stringify(s.contasPagasDiario||{}));
      cpdF[a.data] = Object.assign({cnpjs:{}, contasPorFora:0}, cpdF[a.data], {faturado:Math.round(Math.max(0, (a.recebido||0)-(antF ? fdF[antF].recebido : 0))*100)/100, acertos:Math.max(0, (a.acertos||0)-(antF ? (fdF[antF].acertos||0) : 0))});
      return com(s, {faturamentoDiario:fdF, contasPagasDiario:cpdF, fatHoje:null}, "Faturamento de "+a.data.split("-").reverse().slice(0,2).join("/")+" fixado");
    }
    case "FAT_REABRIR": {
      var fdR = Object.assign({}, s.faturamentoDiario), regR = fdR[a.data]; if(!regR) return s; delete fdR[a.data];
      return com(s, {faturamentoDiario:fdR, fatHoje:{data:a.data, recebido:regR.recebido, acertos:regR.acertos, em:agora}}, "Dia reaberto para atualizar");
    }
    // Faturamento de HOJE (acumulado do mês até agora), só para acompanhar durante o dia: atualiza média e previsão, mas NÃO mexe no
    // registro oficial do dia anterior. No dia seguinte deixa de valer (ver fatEfetivo em financeiro.js).
    // TOTAL DE CONTAS DO MÊS EM CADA DIA (Marcus, 23/11/2026): começa com o que a DevMaster tinha no primeiro dia e vai subindo com o que foi lançado depois. mapa = {"2026-11-23": 1507399.54, ...}; só entra o que mudou.
    case "CONTAS_PREV_DIA": { var cpv = Object.assign({}, s.contasPrevDia||{}), mud = false; Object.keys(a.mapa||{}).forEach(function(k){ var v = Math.round((Number(a.mapa[k])||0)*100)/100; if(v>0 && cpv[k]!==v){ cpv[k] = v; mud = true; } }); return mud ? com(s, {contasPrevDia:cpv}, "Total de contas do mês guardado") : s; }
    case "FAT_HOJE":
      return com(s, {fatHoje:Object.assign({data:a.data, recebido:a.recebido||0, acertos:a.acertos||0, em:agora}, a.cr!==undefined ? {cr:a.cr, ina:a.ina||0} : {})}, "Faturamento de hoje atualizado");
    // Lançamento diário da quantidade de revendedoras (total geral), sempre referente ao dia anterior. Fonte: DevMaster/admin.
    case "REV_LANCAR": {
      // a.unico: atualização do dia, só UMA por dia (a segunda é ignorada)
      if(a.unico && (s.revAtualizadoEm||{})[a.data]) return s;
      var rd = Object.assign({}, s.revendedorasDiario); rd[a.data] = a.quantidade||0;
      return com(s, {revendedorasDiario:rd, revAtualizadoEm:a.unico ? Object.assign({}, s.revAtualizadoEm||{}, {[a.data]:agora}) : s.revAtualizadoEm}, "Revendedoras de "+a.data.split("-").reverse().join("/")+" salvo");
    }
    case "FUNC_SET": return Object.assign({}, s, {funcionarias:a.dados});   // funcionárias ativas do RH (código e nome na DevMaster), lidas do servidor
    case "COMISSAO_FUNC_SET": return com(s, {comissaoFunc:{tabelas:a.tabelas, em:Date.now(), por:a.por || ""}}, "Tabelas de comissão das funcionárias salvas");
    case "ALTA_MEDIA_SET": { var am = Object.assign({}, s.altaMedia||{}); am[a.mes] = a.pct===null || a.pct===undefined || a.pct==="" ? null : Number(a.pct)/100; return com(s, {altaMedia:am}, "Regra da média de "+MESES_LONGO_R[a.mes]+" salva"); }
    case "META_PCT_SET": return com(s, {metaPct:[97,98,99].indexOf(Number(a.pct))>=0 ? Number(a.pct) : 98});   // 27/10/2026: 97/98/99, padrão 98 (Marcus; antes era 96/97/98 padrão 97)
    // acertos que ainda faltam realizar no mês (digitado à mão) e vendas do Carregar ainda sem valor; juntos com os feitos formam o total do mês
    case "FECHA_MES_SET": { var fmk = Object.assign({}, s.fechaMes||{}); fmk[a.ym] = {aRealizar:Number(a.aRealizar)||0, carregar:Number(a.carregar)||0}; var cdk = Object.assign({}, s.carregarDia||{}); var hojeK = new Date(); cdk[hojeK.getFullYear()+"-"+String(hojeK.getMonth()+1).padStart(2,"0")+"-"+String(hojeK.getDate()).padStart(2,"0")] = Number(a.carregar)||0; var ymK = a.ym, fdK = s.faturamentoDiario||{}, ksK = Object.keys(fdK).filter(function(k){ return k.slice(0,7)===ymK; }).sort(), feitosK = ksK.length ? (fdK[ksK[ksK.length-1]].acertos||0) : 0;
      if(s.fatHoje && String(s.fatHoje.data).slice(0,7)===ymK) feitosK = Math.max(feitosK, s.fatHoje.acertos||0);
      var hojeIsoK = hojeK.getFullYear()+"-"+String(hojeK.getMonth()+1).padStart(2,"0")+"-"+String(hojeK.getDate()).padStart(2,"0"), rdk = Object.assign({}, s.restanteDia||{}); rdk[hojeIsoK] = {feitos:feitosK, carregar:Number(a.carregar)||0, aRealizar:Number(a.aRealizar)||0};
      // 27/10/2026 (Marcus): feitos + Carregar + a realizar = acertos previstos do mês, também na meta do Agendamento e do Financeiro
      var pvK = Number(a.aRealizar)>0 ? sincPrevistosAcertos(s, ymK, feitosK+(Number(a.carregar)||0)+(Number(a.aRealizar)||0)) : {};
      return com(s, Object.assign({fechaMes:fmk, carregarDia:cdk, restanteDia:rdk}, pvK), "Acertos a realizar do mês salvos"); }
    case "CARREGAR_INICIO": { var cik = Object.assign({}, s.carregarInicio||{}); cik[a.ym] = Number(a.n)||0; return com(s, {carregarInicio:cik}, "Carregar do início do mês salvo"); }
    case "REV_REABRIR": { var raR = Object.assign({}, s.revAtualizadoEm||{}); delete raR[a.data]; return com(s, {revAtualizadoEm:raR}, "Revendedoras reabertas para atualizar"); }
    case "INT_CANCELAR": return com(s, {internos:(s.internos||[]).map(function(x){ return x.id!==a.id ? x : Object.assign({}, x, {status:a.cancelar ? "cancelado" : "agendado"}); })});
    // Contas pagas: lançamento diário por CNPJ (foto do dia, não mexe na grade mensal de Contas a pagar).
    // Saldos das contas bancárias (domain/saldos-contas.js): salvar um dia substitui o dia inteiro; conta sem lançamento vale o último saldo
    case "SALDO_DIA": { var sc1 = JSON.parse(JSON.stringify(s.saldosContas)); sc1.saldos[a.data] = a.valores; return com(s, {saldosContas:sc1}, "Saldos de "+a.data.split("-").reverse().join("/")+" salvos"); }
    case "SALDO_CEL": { var sc0 = JSON.parse(JSON.stringify(s.saldosContas)); (sc0.saldos[a.data] = sc0.saldos[a.data] || {})[a.conta] = a.valor; return com(s, {saldosContas:sc0}); }
    // excluir os saldos de um dia inteiro (feriado ou dia sem saldos: Marcus, 20/11/2026): o último dia passa a ser o anterior
    case "SALDO_DIA_LIMPAR": { var sc8 = JSON.parse(JSON.stringify(s.saldosContas)); delete sc8.saldos[a.data]; if(sc8.fechamentos) delete sc8.fechamentos[a.data]; return com(s, {saldosContas:sc8}); }
    case "SALDO_FECHAR": { var sc7 = JSON.parse(JSON.stringify(s.saldosContas)); sc7.fechamentos = sc7.fechamentos || {}; var fm = sc7.fechamentos[a.data] = sc7.fechamentos[a.data] || {};
      a.blocos.forEach(function(b){ fm[b] = !!a.fechado; if(a.fechado) sc7.contas.filter(function(c){ return c.bloco===b; }).forEach(function(c){ (sc7.saldos[a.data] = sc7.saldos[a.data] || {})[c.id] = a.valores[c.id]; }); });
      return com(s, {saldosContas:sc7}); }
    // Faturamento do dia (acertos e recebido do DIA): guarda por dia e recalcula o acumulado do mês
    case "FAT_DIA": { var fdia = Object.assign({}, s.fatDia||{}); fdia[a.data] = {acertos:a.acertos||0, recebido:a.recebido||0, loja:a.loja||0, recup:a.recup||0, nf:a.nf||0};
      var fd8 = acumularFaturamento(fdia, s.faturamentoDiario), hj = new Date(), hjIso = hj.getFullYear()+"-"+String(hj.getMonth()+1).padStart(2,"0")+"-"+String(hj.getDate()).padStart(2,"0");
      var pt = {fatDia:fdia, faturamentoDiario:fd8}; if(a.data===hjIso) pt.fatHoje = {data:a.data, recebido:fd8[a.data].recebido, acertos:fd8[a.data].acertos, em:Date.now()};
      return com(s, pt); }
    // Aporte de sócio: dinheiro que o sócio manda para um CNPJ (entra no saldo, não é faturamento)
    case "SALDO_APORTE": { var sc9 = JSON.parse(JSON.stringify(s.saldosContas)); sc9.aportes = sc9.aportes || {}; var l9 = sc9.aportes[a.data] = sc9.aportes[a.data] || [];
      if(a.remover) sc9.aportes[a.data] = l9.filter(function(x){ return x.id!==a.remover; }); else l9.push(a.aporte); return com(s, {saldosContas:sc9}); }
    case "SALDO_DIA_DEL": { var sc2 = JSON.parse(JSON.stringify(s.saldosContas)); sc2.saldos[a.data] = {}; return com(s, {saldosContas:sc2}, "Dia "+a.data.split("-").reverse().join("/")+" excluído"); }
    case "SALDO_IR": return com(s, {aba:"saldodiario", saldoData:a.data});
    case "SALDO_CONTA": { var sc3 = JSON.parse(JSON.stringify(s.saldosContas)), i3 = sc3.contas.findIndex(function(c){ return c.id===a.conta.id; });
      if(i3>=0) sc3.contas[i3] = a.conta; else sc3.contas.push(a.conta); return com(s, {saldosContas:sc3}, "Conta salva"); }
    case "SALDO_CONTA_DEL": { var sc4 = JSON.parse(JSON.stringify(s.saldosContas)); sc4.contas = sc4.contas.filter(function(c){ return c.id!==a.id; });
      Object.keys(sc4.saldos).forEach(function(k){ delete sc4.saldos[k][a.id]; }); return com(s, {saldosContas:sc4}, "Conta excluída"); }
    case "SALDO_BLOCO": { var sc5 = JSON.parse(JSON.stringify(s.saldosContas)), i5 = sc5.blocos.findIndex(function(b){ return b.id===a.bloco.id; });
      if(i5>=0) sc5.blocos[i5] = a.bloco; else sc5.blocos.push(a.bloco); return com(s, {saldosContas:sc5}, "Bloco salvo"); }
    case "SALDO_AJUSTE": { var sc6 = JSON.parse(JSON.stringify(s.saldosContas)), l6 = sc6.ajustes[a.mes] || (sc6.ajustes[a.mes] = []);
      if(a.remover) sc6.ajustes[a.mes] = l6.filter(function(x){ return x.id!==a.remover; }); else l6.push(a.ajuste); return com(s, {saldosContas:sc6}); }
    case "CPE_LANC_ADD": return com(s, {cpe:Object.assign({}, s.cpe, {lanc:((s.cpe||{}).lanc||[]).concat(a.itens)})}, a.itens.length>1 ? a.itens.length+" parcelas lançadas" : "Conta lançada");
    case "CPE_LANC_DEL": { var l0 = (((s.cpe||{}).lanc)||[]).filter(function(x){ return String(x.id)===String(a.id); })[0]; if(!l0) return s;   // excluir conta lançada à mão (Marcus, 29/10/2026): some da lista, leva junto os pagamentos dela e fica no histórico
      var lx = (((s.cpe||{}).lanc)||[]).filter(function(x){ return String(x.id)!==String(a.id); }), bxl = (((s.cpe||{}).baixas)||[]).filter(function(x){ return x.chave!=="l|"+a.id; }), hxl = (((s.cpe||{}).hist)||[]).concat([{ts:Date.now(), por:a.por, acao:"Excluiu lançamento", chave:"l|"+a.id, desc:l0.nome||"", valor:l0.valor}]);
      return com(s, {cpe:Object.assign({}, s.cpe, {lanc:lx, baixas:bxl, hist:hxl})}, "Lançamento excluído"); }
    case "CPE_BAIXA": { var jaTem = (((s.cpe||{}).baixas)||[]), novasBx = a.baixas.filter(function(b){ return !(/^Pago (pelo Direcionar|em dinheiro)/.test(b.obs || "") && jaTem.some(function(x){ return x.chave===b.chave; })) && !(b.pgId && jaTem.some(function(x){ return x.pgId===b.pgId; })); }); if(!novasBx.length) return s;   // baixa automática nunca duplica (duas telas abertas já gravaram 3 e 4 vezes a mesma baixa, 26/11/2026)
      a = Object.assign({}, a, {baixas:novasBx}); var bx = jaTem.concat(a.baixas), hx = (((s.cpe||{}).hist)||[]).concat(a.baixas.map(function(b){ return {ts:b.em, por:b.por, acao:"Deu baixa", chave:b.chave, desc:b.desc_txt||"", valor:b.principal}; }));
      return com(s, {cpe:Object.assign({}, s.cpe, {baixas:bx, hist:hx})}, a.baixas.length>1 ? a.baixas.length+" pagamentos registrados" : "Pagamento registrado"); }
    case "CPE_BAIXA_DESFAZ": { var b0 = (((s.cpe||{}).baixas)||[]).filter(function(x){ return x.id===a.id; })[0]; if(!b0) return s;
      var bx2 = (((s.cpe||{}).baixas)||[]).filter(function(x){ return x.id!==a.id; }), hx2 = (((s.cpe||{}).hist)||[]).concat([{ts:Date.now(), por:a.por, acao:"Desfez pagamento", chave:b0.chave, desc:b0.desc_txt||"", valor:b0.principal}]);
      return com(s, {cpe:Object.assign({}, s.cpe, {baixas:bx2, hist:hx2})}, "Pagamento desfeito"); }
    case "CPE_FORN_SET": { var fl = ((s.cpe||{}).forn||[]).filter(function(x){ return x.id!==a.forn.id; }).concat([a.forn]); return com(s, {cpe:Object.assign({}, s.cpe, {forn:fl})}, "Fornecedor salvo"); }
    case "CHAVESPIX_IR": return com(s, {aba:"chavespixbanco", cpxFoco:{aba:a.aba||"func", busca:a.busca||""}});
    case "CHAVESPIX_LIMPA": return Object.assign({}, s, {cpxFoco:null});
    case "EMP_ABRIR": return com(s, {emp:Object.assign({}, s.emp, {aberto:a.chave}), aba:"emprestimos"});
    case "EMP_SET": { var ct = Object.assign({}, (s.emp||{}).contratos); ct[a.chave] = Object.assign({}, ct[a.chave], a.patch); return com(s, {emp:Object.assign({}, s.emp, {contratos:ct})}); }
    case "CPE_FILIAL": { var cf = Object.assign({}, (s.cpe||{}).classe), kf = "fil|"+a.chave, hf = (((s.cpe||{}).hist)||[]).concat([{ts:Date.now(), por:a.por, acao:a.filial ? "Trocou o CNPJ para "+a.filial : "Voltou ao CNPJ original", chave:a.chave, desc:a.desc||"", valor:a.valor||0}]);   // trocar o CNPJ de uma conta, mesmo já paga (Nayale, 02/11/2026): vale em toda a lista; guarda em classe com a chave "fil|<conta>"
      if(a.filial) cf[kf] = a.filial; else delete cf[kf]; return com(s, {cpe:Object.assign({}, s.cpe, {classe:cf, hist:hf})}, a.filial ? "CNPJ da conta trocado" : "Conta voltou ao CNPJ original"); }
    case "CPE_CLASSE": { var cl = Object.assign({}, (s.cpe||{}).classe); if(a.valor) cl[a.chave] = a.valor; else delete cl[a.chave]; return com(s, {cpe:Object.assign({}, s.cpe, {classe:cl})}, a.valor==="familia" ? "Conta marcada como Família" : a.valor==="sorelly" ? "Conta marcada como Sorelly" : "Marcação removida"); }
    case "CPD_SET": {
      var cpd = JSON.parse(JSON.stringify(s.contasPagasDiario||{}));
      cpd[a.data] = Object.assign({cnpjs:{}, contasPorFora:0, faturado:0}, cpd[a.data]);
      if(a.cnpj) cpd[a.data].cnpjs[a.cnpj] = a.valor; else cpd[a.data][a.campo] = a.valor;
      return com(s, {contasPagasDiario:cpd}, "Lançamento de "+a.data.split("-").reverse().join("/")+" salvo");
    }
    // Inadimplência (financeiro): dívida e valor recuperado por mês; compras internas: vendido e pago por mês. ano é string, mes 0-11.
    case "INAD_SET": case "COMPRAS_SET": {
      var campoE = a.type==="INAD_SET" ? "inadFin" : "comprasInt", mapa = JSON.parse(JSON.stringify(s[campoE]||{}));
      mapa[a.ano] = mapa[a.ano] || {}; mapa[a.ano][a.mes] = Object.assign({}, mapa[a.ano][a.mes]); mapa[a.ano][a.mes][a.campo] = a.valor;
      var patchI = {}; patchI[campoE] = mapa; return com(s, patchI);
    }
    // Meta mensal do Agendamento: revendedoras com kit no início do mês e acertos previstos para o mês
    case "META_SET": {
      var mm = JSON.parse(JSON.stringify(s.metaMensal||{})); mm[a.ano] = mm[a.ano]||{};
      mm[a.ano][a.mes] = Object.assign({base:0, previstos:0}, mm[a.ano][a.mes]); mm[a.ano][a.mes][a.campo] = a.valor;
      return com(s, {metaMensal:mm});
    }
    // Contas a pagar: lançamento manual por mês (só Pago e A pagar; o Total é calculado). ano é string "2026", mes é 0-11.
    case "CP_SET": {
      var cp = JSON.parse(JSON.stringify(s.contasPagar||{}));
      cp[a.ano] = cp[a.ano] || {};
      cp[a.ano][a.mes] = Object.assign({pago:0, apagar:0, fixado:false}, cp[a.ano][a.mes]);
      cp[a.ano][a.mes][a.campo] = a.valor;
      return com(s, {contasPagar:cp});
    }
    case "CP_FIXAR": {
      var cp2 = JSON.parse(JSON.stringify(s.contasPagar||{}));
      cp2[a.ano] = cp2[a.ano] || {}; cp2[a.ano][a.mes] = Object.assign({pago:0, apagar:0, fixado:false}, cp2[a.ano][a.mes]);
      cp2[a.ano][a.mes].fixado = !cp2[a.ano][a.mes].fixado;
      return com(s, {contasPagar:cp2}, cp2[a.ano][a.mes].fixado ? "Mês fixado" : "Mês reaberto");
    }
    // Setor de Agendamento (acertos): todas as ações ficam em domain/agendamento.js
    // "revdia" (total de revendedoras automático, DevMaster, 27/10/2026) não guarda num módulo à parte: junta direto em revendedorasDiario/revAtualizadoEm (mesmos campos do lançamento manual antigo)
    // "fatdia" (faturamento do dia anterior automático, DevMaster, 27/10/2026): junta só o "recebido" de cada dia em faturamentoDiario; acertos/revendedoras daquele dia continuam como já estavam
    // Contas pagas por dia vindas da DevMaster (lib/contas-dm.js, 28/10/2026): de 28/10 em diante o servidor vale; antes disso só preenche o dia que está vazio (o que o Marcus conferiu no admin antigo fica)
    case "CONTAS_DM": {
      // "Por fora" NÃO vem da DevMaster: é a planilha que o Nickolas lança no sistema (Marcus, 28/10/2026). Aqui entram só os CNPJs 34, 46, 59 e 67; de 28/10 em diante o servidor vale; antes disso só preenche o dia que está sem valor nos CNPJs.
      var cdm = Object.assign({}, s.contasPagasDiario), mudouDm = false;
      Object.keys(a.diario || {}).forEach(function(dt){
        var at = cdm[dt], vazio = !at || !Object.keys(at.cnpjs || {}).some(function(k){ return at.cnpjs[k]; });
        if(dt < "2026-10-28" && !vazio) return;
        var cn = Object.assign({}, a.diario[dt].cnpjs);
        if(JSON.stringify(cn)===JSON.stringify((at || {}).cnpjs)) return;
        cdm[dt] = Object.assign({cnpjs:{}, contasPorFora:0}, at, {cnpjs:cn}); mudouDm = true;
      });
      return mudouDm ? Object.assign({}, s, {contasPagasDiario:cdm}) : s;
    }
    case "SYNC_MODULO": {
      if(a.trocados) s = Object.assign({}, s, {pfTrocas:marcarTrocados(s.pfTrocas, a.trocados)});   // número que passou para o item de outra pessoa (23/12/2026)
      if(a.chave==="nav") return Object.assign({}, s, a.conteudo);   // módulo nav (25/11/2026): cada chave do banco é uma chave do estado (o que antes ficava só no navegador)
      if(a.chave==="mav") return Object.assign({}, s, {mav:Object.assign({}, s.mav, a.conteudo)});   // montagens avulsas: o servidor manda só as chaves que mudaram; aqui só junta
      if(a.chave==="mr") return Object.assign({}, s, {mr:Object.assign({}, s.mr, a.conteudo)});   // Marketing › Relatório diário: o servidor manda só o que mudou; aqui só junta
      if(a.chave==="sg") return Object.assign({}, s, {sg:Object.assign({}, s.sg, a.conteudo)});   // PGR e PCMSO: o servidor manda só o que mudou; aqui só junta
      if(a.chave==="jp") return Object.assign({}, s, {jp:Object.assign({}, s.jp, a.conteudo)});   // Pagamento em joias: o servidor manda só o que mudou; aqui só junta
      if(a.chave==="mod") return Object.assign({}, s, {mod:Object.assign({}, s.mod, a.conteudo)});   // Modelos: o servidor manda só as chaves que mudaram; aqui só junta (passar por "migrar" apagava o resto e regravava sem parar, 12/11/2026)
      if(a.chave==="revdia"){
        var pRD = {};
        if(a.conteudo && a.conteudo.diario) pRD.revendedorasDiario = Object.assign({}, s.revendedorasDiario, a.conteudo.diario);   // 30/11/2026: REV_FIXAS nunca existiu em fd-patches.js (era sempre undefined, sem efeito); saiu o import quebrado (aviso do build)   // REV_FIXAS: total que o Marcus informou vale sobre o automático (state/fd-patches.js)
        if(a.conteudo && a.conteudo.atualizadoEm) pRD.revAtualizadoEm = Object.assign({}, s.revAtualizadoEm, a.conteudo.atualizadoEm);
        return Object.assign({}, s, pRD);
      }
      if(a.chave==="rpo" || a.chave==="rpf"){   // app real da representante (domain/app-rep.js): guarda as chaves cruas e remonta listagens, kits e acertos das telas
        var sRp = Object.assign({}, s); sRp[a.chave] = Object.assign({}, s[a.chave], a.conteudo); sRp[a.chave==="rpo" ? "_rpoPronto" : "_rpfPronto"] = true;
        return Object.assign(sRp, aplicarAppNoEstado(sRp, !!repCodDaConta()));   // conta de representante: só o que o servidor mandou (filtrado por ela)
      }
      if(a.chave==="kn"){   // kits novos vindos do servidor: entram (ou atualizam) na lista de novas da representante
        var nvK = (s.novas||[]).slice();
        Object.keys(a.conteudo||{}).forEach(function(k){ var it = a.conteudo[k]; if(!it || !it.id || k.indexOf("k_")!==0) return; var iK = nvK.findIndex(function(x){ return x.id===it.id; }); if(iK<0) nvK.unshift(it); else nvK[iK] = it; });
        // recusas feitas no APP REAL (src/server/app-rep/sincronizar.js grava em recusasApp): entram em s.recusas e contam para o bloqueio (cfg.recusasBloqueio)
        var recK = (s.recusas||[]).slice(), blK = Object.assign({}, s.bloqueioNovas), novaRec = false;
        nvK.forEach(function(it){ (it.recusasApp||[]).forEach(function(x){
          if(recK.some(function(y){ return y.rep===x.rep && y.rev===x.rev && y.iso===x.iso; })) return;
          recK.unshift(x); novaRec = true;
          if(recK.filter(function(y){ return y.rep===x.rep; }).length >= ((s.cfg||{}).recusasBloqueio||2)) blK[x.rep] = true; }); });
        return Object.assign({}, s, {kn:Object.assign({}, s.kn, a.conteudo), novas:nvK}, novaRec ? {recusas:recK, bloqueioNovas:blK} : {});
      }
      // Contas a pagar vindas do servidor (18/11/2026): baixas, CNPJ trocado, marca Empresa/Família, contas à mão e histórico.
      // Na PRIMEIRA chegada neste navegador, o que só existia aqui é JUNTADO ao que veio (ninguém perde baixa) e segue para o servidor no próximo envio; depois disso vale o servidor.
      if(a.chave==="cpe"){ var cA = s.cpe || {}, cS = a.conteudo || {}, cN = Object.assign({}, cA, cS);
        if(!s.cpeSrv){ ["lanc", "baixas", "forn", "hist"].forEach(function(k){ if(!Array.isArray(cS[k])) return; var tem = {}; cS[k].forEach(function(x){ if(x && x.id!==undefined) tem[x.id] = 1; });
            cN[k] = cS[k].concat((cA[k]||[]).map(function(x){ return k==="hist" && x && !x.id ? Object.assign({id:"h"+(x.ts||0)+"-"+String(x.acao||"").length+"-"+String(x.chave||"").slice(-12)}, x) : x; }).filter(function(x){ return x && x.id!==undefined && !tem[x.id]; })); });
          if(cS.classe) cN.classe = Object.assign({}, cA.classe, cS.classe); }
        return Object.assign({}, s, {cpe:cN, cpeSrv:true}); }
      // Configuração do Direcionar vinda do servidor (18/11/2026): contas fixas das representantes, regras e valor fora do normal. Na primeira chegada, a conta fixa marcada À MÃO neste navegador não se perde para uma automática.
      if(a.chave==="dpc"){ var dA = s.dp || Object.assign(dpDemo(), {pix:[]}), dS = a.conteudo || {}, dN = Object.assign({}, dA);
        ["regras", "limiteAlto", "limite3000", "maqV"].forEach(function(k){ if(dS[k]!==undefined) dN[k] = dS[k]; });
        if(dS.auto && typeof dS.auto==="object") dN.auto = Object.assign({}, dA.auto, dS.auto);   // 05/12/2026: regras automáticas e robô noturno (dp.auto) também vêm do servidor (antes só subiam)
        if(dS.contasRep || dS.contasRepExtra){ var crS = Object.assign({}, dS.contasRep || dA.contasRep), cxS = Object.assign({}, dS.contasRepExtra || dA.contasRepExtra);
          if(!s.dpcSrv) Object.keys(dA.contasRep||{}).forEach(function(rp){ var exL = (dA.contasRepExtra||{})[rp] || {}, exS = cxS[rp] || {};
            if(!crS[rp] || (exS.auto && !exL.auto)){ crS[rp] = dA.contasRep[rp]; if((dA.contasRepExtra||{})[rp]) cxS[rp] = dA.contasRepExtra[rp]; else delete cxS[rp]; } });
          dN.contasRep = crS; dN.contasRepExtra = cxS; }
        return Object.assign({}, s, {dp:dN, dpcSrv:true}); }
      if(a.chave==="fd"){ var pFd = {}; ["faturamentoDiario", "contasPagasDiario", "fatHoje", "fechaMes", "metaMensal", "contasPagar", "contasPagarEm", "metaPct", "contasPrevDia", "restanteDia", "carregarDia", "carregarInicio"].forEach(function(k){ if(a.conteudo && a.conteudo[k]!==undefined) pFd[k] = a.conteudo[k]; }); return aplicaFdFixos(Object.assign({}, s, pFd)); }   // faturamento e contas pagas por dia vindos do servidor (cópia antiga: volta aos valores fixos de state/fd-patches.js)
      if(a.chave==="sc") return a.conteudo && a.conteudo.saldosContas ? Object.assign({}, s, {saldosContas:a.conteudo.saldosContas}) : s;   // saldos das contas bancárias vindos do servidor
      if(a.chave==="lst"){   // listagens de retirada e os kits delas vindos do servidor (05/11/2026): as duas listas entram inteiras, não se misturam com as do navegador
        var pLst = {}; if(a.conteudo && Array.isArray(a.conteudo.listagens)) pLst.listagens = a.conteudo.listagens; if(a.conteudo && Array.isArray(a.conteudo.kits)) pLst.kits = a.conteudo.kits;
        return Object.keys(pLst).length ? Object.assign({}, s, pLst) : s; }
      if(a.chave==="fc"){   // Fotos de catálogo vindas do servidor (10/11/2026): c_<código> = um código (null = excluído), m = histórico e categorias da planilha antiga
        var fcS = Object.assign({v:1, categorias:[], historico:[], codigos:[]}, s.fc), fcCods = (fcS.codigos||[]).slice(), fcMapa = new Map(), fcTira = {};
        fcCods.forEach(function(c, i){ fcMapa.set(c.cod, i); });
        Object.keys(a.conteudo||{}).forEach(function(k){ var v = a.conteudo[k];
          if(k==="m"){ if(v){ if(Array.isArray(v.historico) && v.historico.length) fcS.historico = v.historico; if(Array.isArray(v.categorias) && v.categorias.length) fcS.categorias = v.categorias; if(v.semeado) fcS.semeado = true; if(v.dmEm) fcS.dmEmServidor = v.dmEm; } return; }
          if(k.indexOf("c_")!==0) return; var cod = k.slice(2), ix = fcMapa.get(cod);
          if(v===null){ if(ix!==undefined) fcTira[cod] = 1; } else if(ix!==undefined) fcCods[ix] = v; else { fcMapa.set(cod, fcCods.length); fcCods.push(v); } });
        if(Object.keys(fcTira).length) fcCods = fcCods.filter(function(c){ return !fcTira[c.cod]; });
        fcS.codigos = fcCods; return Object.assign({}, s, {fc:fcS}); }
      if(a.chave==="inad") return Object.assign({}, s, {inad:inadDoServidor(s.inad, a.conteudo)});   // Inadimplência vinda do servidor (11/11/2026): uma chave por registro
      if(a.chave==="aci"){   // registros de acerto do atendimento interno vindos do servidor (10/11/2026): a_<id>; null = tirado
        var acP = (s.acertosConsignado||[]).slice();
        Object.keys(a.conteudo||{}).forEach(function(k){ if(k.indexOf("a_")!==0) return; var v = a.conteudo[k], id = k.slice(2), ix = acP.findIndex(function(x){ return x.id===id; });
          if(v===null){ if(ix>=0) acP.splice(ix, 1); } else if(ix>=0) acP[ix] = v; else acP.unshift(v); });
        return Object.assign({}, s, {acertosConsignado:acP}); }
      if(a.chave==="int"){   // atendimentos do Atendimento interno vindos do servidor (10/11/2026): i_<id> = atendimento; null = tirado da lista
        var inP = (s.internos||[]).slice();
        Object.keys(a.conteudo||{}).forEach(function(k){ if(k.indexOf("i_")!==0) return; var v = a.conteudo[k], id = k.slice(2), ix = inP.findIndex(function(x){ return x.id===id; });
          if(v===null){ if(ix>=0) inP.splice(ix, 1); } else if(ix>=0) inP[ix] = v; else inP.unshift(v); });
        return Object.assign({}, s, {internos:inP}); }
      if(a.chave==="pag"){   // pedidos de conta vindos do servidor (09/11/2026): lf_ = s.lancFin, dp_ = fila do Direcionar; null = pedido apagado
        var lfP = (s.lancFin||[]).slice(), dpP = Object.assign({}, s.dp || Object.assign(dpDemo(), {pix:[]})), pixP = (dpP.pix||[]).slice(), kitsP = (dpP.kits||[]).slice();
        var poe = function(lista, it, id, frente){ var ix = lista.findIndex(function(x){ return x.id===id; }); if(it===null){ if(ix>=0) lista.splice(ix, 1); } else if(ix>=0) lista[ix] = it; else if(frente) lista.unshift(it); else lista.push(it); };
        Object.keys(a.conteudo||{}).forEach(function(k){ var v = a.conteudo[k];
          if(k.indexOf("lf_")===0) poe(lfP, v, k.slice(3), true); else if(k.indexOf("dp_")===0) poe(pixP, v, k.slice(3), false); else if(k.indexOf("kp_")===0) poe(kitsP, v, k.slice(3), false); });   // kp_ = pedido de kit novo (11/11/2026)
        dpP.pix = corrigeDestinos(pixP); dpP.kits = kitsP; var sPg = Object.assign({}, s, {lancFin:lfP, dp:dpP});
        if(a.devolvido) sPg = desfazRecusados(s, sPg, a.conteudo);   // 22/12/2026 (Lucas, acerto 001261): direcionamento recusado pelo servidor não deixa lançamento preso
        return recuperaPonte(sincCompFornecedor(sPg, s.lancFin)); }   // o comprovante anexado por OUTRA pessoa chega aqui: libera o pagamento do fornecedor (revisão de 18/11/2026)
      if(a.chave==="ri"){ var pRi = {}; if(a.conteudo && a.conteudo.revInternas) pRi.revInternas = a.conteudo.revInternas; if(a.conteudo && a.conteudo.comissaoFunc) pRi.comissaoFunc = a.conteudo.comissaoFunc; return Object.keys(pRi).length ? Object.assign({}, s, pRi) : s; }   // revendedoras do atendimento interno vindas do servidor
      if(a.chave==="fatdia" && a.conteudo && a.conteudo.diario){
        var fdm = Object.assign({}, s.faturamentoDiario);
        Object.keys(a.conteudo.diario).forEach(function(dt){ fdm[dt] = Object.assign({acertos:0, revendedoras:0}, fdm[dt], {recebido:a.conteudo.diario[dt]}); });
        return Object.assign({}, s, {faturamentoDiario:fdm});
      }
      // COMISSÕES NO SERVIDOR (23/11/2026, Marcus: "isso da comissão precisa resolver"): percentuais, gasolina, km e pagamentos lançados passam a ser iguais em todos os computadores e no app da representante.
      // Na PRIMEIRA vez que este navegador recebe o módulo, o que só existia aqui não se perde: pagamentos e km de cada data, termos, gasolina e a lista de percentuais (se o servidor ainda não tiver nenhuma) são juntados e sobem.
      if(a.chave==="comis"){
        var cLoc = s.comis || {}, cSrv = a.conteudo || {}, cNv = Object.assign({}, cLoc, cSrv);
        if(!cLoc._srv && !repCodDaConta()){
          try { if(!localStorage.getItem("sorelly_comis_antes_servidor")) localStorage.setItem("sorelly_comis_antes_servidor", JSON.stringify(cLoc)); } catch(x){}   // cópia de segurança do que havia neste navegador
          var fL = cLoc.fech || {}, fS = cSrv.fech || {}, fM = Object.assign({}, fL, fS);
          Object.keys(fL).forEach(function(k){ if(!fS[k]) return; var pS = fS[k].pagamentos || [], visto = {}; pS.forEach(function(p){ visto[p.ts+"|"+p.valor] = 1; });
            fM[k] = Object.assign({}, fL[k], fS[k], {pagamentos:pS.concat((fL[k].pagamentos||[]).filter(function(p){ return !visto[p.ts+"|"+p.valor]; }))}); });
          cNv.fech = fM;
          cNv.termos = Object.assign({}, cLoc.termos, cSrv.termos); cNv.gasolina = Object.assign({}, cLoc.gasolina, cSrv.gasolina); cNv.kmDia = Object.assign({}, cLoc.kmDia, cSrv.kmDia);
          if(!(cSrv.reps||[]).length && (cLoc.reps||[]).length) cNv.reps = cLoc.reps;
          if(!cSrv.gasolinaPR && cLoc.gasolinaPR) cNv.gasolinaPR = cLoc.gasolinaPR;
          cNv._srv = true;
        }
        var sCm = Object.assign({}, s, {comis:cNv});
        return s.rpf ? Object.assign(sCm, {comis:(aplicarAppNoEstado(sCm, !!repCodDaConta()).comis) || cNv}) : sCm;   // o km que a representante enviou (km_ do rpf) continua valendo em cima do que veio
      }
      if(a.chave==="rc") return Object.assign({}, s, {prataRev:Object.assign({}, s.prataRev, a.conteudo && a.conteudo.prataRev)});   // quem é Kit 100% Prata, vindo do servidor (12/11/2026)
      if(a.chave==="cpc") return Object.assign({}, s, {cpc:cpcDoServidor(s.cpc, a.conteudo)});   // Cadastro de peças vindo do servidor: refaz a migração (etapas dos pedidos)
      if(a.chave==="agend"){ var agIn = Object.assign({}, s.agend, a.conteudo); if(!(a.conteudo && a.conteudo.patches)) delete agIn.patches; return aplicaAgendPatches(Object.assign({}, s, {agend:agIn})); }   // cópia antiga do servidor: reaplica os ajustes fixos (state/agend-patches.js) e eles voltam para o servidor
      // Expositores e Encomendas vindos do servidor: refazem a migração (cópia do admin antigo e planilhas, 06/11/2026). A marca de versão vale a DO SERVIDOR (se ele não tem, a cópia entra de novo); o que veio do navegador não conta.
      if(a.chave==="ex"){ var mEx = Object.assign({}, s.ex, a.conteudo); mEx.importVersao = a.conteudo ? a.conteudo.importVersao : undefined; return Object.assign({}, s, {ex:exMigrar(mEx)}); }
      if(a.chave==="er"){ var mEr = Object.assign({}, s.er, a.conteudo); mEr.historicoVersao = a.conteudo ? a.conteudo.historicoVersao : undefined; mEr.top50Lista = a.conteudo ? a.conteudo.top50Lista : undefined; return Object.assign({}, s, {er:erMigrar(mEr)}); }
      // Pagamentos (pf) vindos do servidor: a correção das parcelas (Lucas, 16/12/2026) roda AQUI, nos dados do banco; no início da tela ainda não há dados. Só copia e corrige quando há o que corrigir.
      // LISTAS FINANCEIRAS (23/12/2026): o valor foi calculado com a tela de um instante atrás (a.visto). Se a pessoa lançou algo nesse meio tempo, o lançamento dela é reaplicado; antes ele era trocado e sumia.
      if(a.visto && LISTAS[a.chave]){ var ctV = null; LISTAS[a.chave].forEach(function(k){ if(Array.isArray(a.conteudo[k]) && s[a.chave] && Array.isArray(s[a.chave][k]) && s[a.chave][k]!==a.visto[k]){ ctV = ctV || Object.assign({}, a.conteudo); ctV[k] = rebasear(a.conteudo[k], a.visto[k], s[a.chave][k]); } }); if(ctV) a = Object.assign({}, a, {conteudo:ctV}); }
      if(a.chave==="pf"){ var mPf = Object.assign({}, s.pf, a.conteudo); if(precisaCorrigirParcelas(mPf)){ mPf.pedidos = JSON.parse(JSON.stringify(mPf.pedidos)); corrigirParcelasAlteradas(mPf); }   // performance-ok: cópia só dos pedidos e só quando há correção pendente (uma vez)
        if(a.juntou && ["lancamentos", "pedidos", "pagamentos", "mqPassadas"].some(function(k){ return a.conteudo && a.conteudo[k]; })) mPf = recalcularPf(mPf);
        return recuperaPonte(Object.assign({}, s, {pf:mPf})); }
      if(a.chave==="cp") return recuperaPonte(Object.assign({}, s, {cp:Object.assign({}, s.cp, a.conteudo)}));
      return Object.assign({}, s, {[a.chave]:Object.assign({}, s[a.chave], a.conteudo)});   // vindo do servidor (lib/sync-modulos.js): sem aviso e sem eco
    }
    case "ROT": { var rRot = rotReduz(s, a); return com(s, rRot.patch, rRot.msg); }   // Rotina do dia
    case "CF": { var rCf = cfReduz(s, a), pCf = rCf.patch;
      if(CF_NO_FINANCEIRO && a.op==="pag_add" && pCf && pCf.cf){ var pgNovo = pCf.cf.pagamentos[pCf.cf.pagamentos.length-1], fnNovo = pCf.cf.funcionarias.find(function(x){ return x.id===pgNovo.funcId; });
        pCf = Object.assign({}, pCf, {lancFin:[pxAplicar(s.px, lancFinDoPagamento(pgNovo, fnNovo, a.por), s.lancFin)].concat(s.lancFin||[])}); }   // todo pagamento vai para o Controle de pagamentos
      return com(s, pCf, rCf.msg); }
    case "CL": { var rCl = clReduz(s, a);
      return com(s, rCl.patch, rCl.msg); }
    case "IND": { var rInd = indReduz(s, a); return com(s, rInd.patch, rInd.msg); }   // Indicações (funil, resgates de prêmio, moedas)
    // Indicações ao vivo (19/11/2026, lib/indicacoes-servidor.js): estado vindo do servidor (app + banco). arquivo:null = a planilha antiga não mudou (fica a que já está aqui)
    case "IND_SERVIDOR": {
      var antInd = s.ind || {};
      if(a.ind) return com(s, {ind:Object.assign({}, a.ind, {config:Object.assign({}, CONFIG_IND, antInd.config || {}), arquivo:a.ind.arquivo!=null ? a.ind.arquivo : (antInd.arquivo || []), aoVivo:true, erroServidor:null})}, a.msg, a.tom);
      if(a.erro) return com(s, {ind:Object.assign({}, antInd, {erroServidor:a.erro})});
      return com(s, {}, a.msg, a.tom);
    }
    case "CPC": { var rCpc = cpcReduz(s, a); return com(s, rCpc.patch, rCpc.msg); }   // Cadastro de peças (lotes, custo, preço sugerido, pedidos à DevMaster)
    case "PP": { var rPp = ppReduz(s, a); return com(s, rPp.patch, rPp.msg); }   // Pedidos de peças da produção ao Cadastro de peças (pedir, OK, pronto, não temos, aviso)
    case "PR": { var rPr = prReduz(s, a); return com(s, rPr.patch, rPr.msg); }   // Produção de peças (lançamento diário, painel, bônus)
    case "EX": { var rEx = exReduz(s, a); return com(s, rEx.patch, rEx.msg); }   // Expositores (fila, montagem, devolução, danificados, estoque de expositores)
    case "AV": { var rAv = avReduz(s, a); return com(s, rAv.patch, rAv.msg); }   // Avaliações (revendedoras, sistema, montagem, funcionários)
    case "LP": { var rLp = lpReduz(s, a); return com(s, rLp.patch, rLp.msg); }   // Link de pagamento e maquininhas (Financeiro)
    case "ER": { var rEr = erReduz(s, a); return com(s, rEr.patch, rEr.msg); }   // Encomendas e reposições (pedidos, direito, bloqueio)
    case "MEL": { var rMel = melReduz(s, a); return com(s, rMel.patch, rMel.msg); }   // Solicitações de melhorias (enviar, situação, resposta)
    case "GA": { var rGa = gaReduz(s, a); return com(s, rGa.patch, rGa.msg); }   // Garantia (só o atalho para o site externo)
    case "INAD": { var rIn = inadReduz(s, a); return com(s, rIn.patch, rIn.msg); }   // setor de Inadimplência (dívidas, acordos, pagamentos, Serasa, kits em atraso)
    case "FC": { var rFc = fcReduz(s, a); if(a.op==="dm_sync" && !rFc.msg) return Object.assign({}, s, rFc.patch); return com(s, rFc.patch, rFc.msg); }   // Marketing › Fotos de catálogo (fotografar, editar e subir na DevMaster)
    case "TP": { var rTp = tpReduz(s, a); return com(s, rTp.patch, rTp.msg); }   // Tráfego pago (Google Ads e Meta Ads: investimento, leads, aprovadas, cadastradas, criativos)
    case "MR": { var rMr = mrReduz(s, a); return com(s, rMr.patch, rMr.msg); }   // Marketing › Relatório diário
    case "SG": { var rSg = sgReduz(s, a); return com(s, rSg.patch, rSg.msg); }   // RH › PGR e PCMSO por CNPJ (17/11/2026)
    case "JP": { var rJp = jpReduz(s, a); return com(s, rJp.patch, rJp.msg); }   // RH › Pagamento em joias
    case "MOD": { var rMod = modReduz(s, a); return com(s, rMod.patch, rMod.msg); }   // Encomendas › Modelos (cadastro particular do Marcus)
    case "MK": { var rMk = mkReduz(s, a); return com(s, rMk.patch, rMk.msg); }   // Marketing (Mural de Criativos, Divulgação, Erros em Produtos)
    case "TP": { var rTp = tpReduz(s, a); return com(s, rTp.patch, rTp.msg); }   // Tráfego pago (Google Ads e Meta Ads: investimento, leads, aprovadas, cadastradas, criativos)
    case "CE": { var rCe = ceReduz(s, a); return com(s, rCe.patch, rCe.msg); }   // Compras de materiais e Estoque interno (materiais)
    case "FX": { var rFx = fxReduz(s, a); return com(s, rFx.patch, rFx.msg); }   // Fiscal (ILF, sublimite, entradas, saídas, contas por CNPJ)
    case "EQ": { var rEq = eqReduz(s, a); return com(s, rEq.patch, rEq.msg); }   // Equipes: organograma de departamentos
    case "INF": { var rInf = infReduz(s, a); return com(s, rInf.patch, rInf.msg); }   // Folders e informativos dos apps
    case "GR": { var rGr = grReduz(s, a); return com(s, rGr.patch, rGr.msg); }   // Garantias e condicionais do app da revendedora
    case "PK": { var rPk = a.op==="app_salvar" ? pkSalvarDoApp(s, a) : pkReduz(s, a); return com(s, rPk.patch, rPk.msg); }   // Preferências do Kit (blocos do formulário e respostas das revendedoras)
    case "ES": { var rEs = esReduz(s, a); return com(s, rEs.patch, rEs.msg); }   // Estoque Sorelly (geral de peças, Financeiro)
    case "PF": { var rPf = pfReduz(s, a);
      // conta a pagar de representante lançada ou mudada: os Pix confirmados dela ainda não usados entram nessa conta (10/12/2026)
      if(rPf.patch.pf && /^(pedido_|parcela_)/.test(a.op||"")) rPf.patch = Object.assign({}, rPf.patch, {pf:abaterNaContaNova(s.pf, rPf.patch.pf, {dp:(s.dp && s.dp.pix) || [], lancFin:s.lancFin || [], destinos:(s.cp && s.cp.destinos) || []})});
      return com(s, rPf.patch, rPf.msg); }
    case "PX": { var rPx = pxReduz(s, a); return com(s, rPx.patch, rPx.msg); }
    case "CP": { var rCp = cpReduz(s, a); return com(s, rCp.patch, rCp.msg); }
    case "ITAU_UNIR": return com(uneItau(s), {}, "Itaú: uma conta só (Itaú Marco PJ)");
    case "DP": {
      // 07/12/2026: Contas Automáticas 2.0 só grava ou ativa destino elegível AGORA (mesmas funções do motor); lista velha na tela não passa
      if(a.op==="ca2_faixa" && a.patch && (a.patch.destino || a.patch.ativa===true)){ var dtC = a.patch.destino || ((cfgFaixa(s.dp, a.rep, a.faixa) || {}).destino), mC = ca2DestinoValido(s, dtC, diaSP(Date.now()), a.faixa); if(mC) return com(s, {}, mC, "atencao"); }
      var rDp = dpReduz(s, a), mFalta = faltaModuloDp(s, a, rDp); if(mFalta) return com(s, {}, mFalta, "atencao");   // 20/12/2026: módulo ainda sem ler do servidor = nada é gravado (nem confirmação pela metade)
      var sDp = com(s, rDp.patch, rDp.msg);
      // 05/12/2026 (Marcus, P0): pagamento já realizado e isenção. Fechou pelo saldo = segue o MESMO caminho do "confirma" (a conta volta ao acerto e ao atendimento; Financeiro, Família e fornecedor lançam sozinhos). A data do pagamento é a real (manter).
      if(a.op==="efetiva_isencao" && rDp.patch.dp){ var pEf = rDp.patch.dp.pix.find(function(x){ return x.id===a.id; }); if(pEf && pEf.status==="fila") return efetivaIsencaoNasLinhas(sDp, pEf, a.por); }   // 19/12/2026: confirmar sem direcionar leva a isenção do brinde para a linha do lançamento
      if((a.op==="realizado" || a.op==="isentar" || a.op==="isenta_brinde_auto" || a.op==="efetiva_isencao" || a.op==="concluir_saldo") && rDp.patch.dp){ var sRz = sDp;   // a.ids: vários pedidos do mesmo acerto dividem um pagamento só
        ((a.ids && a.ids.length) ? a.ids : [a.id]).forEach(function(idz){ var pRz = rDp.patch.dp.pix.find(function(x){ return x.id===idz; });
          if(pRz && pRz.status==="direcionado" && pRz.fechadoPorSaldo) sRz = reducer(sRz, {type:"DP", op:"confirma", id:idz, por:a.por, manter:true}); });
        return sRz; }
      if(a.op==="auto_pendentes"){ var sAp = s; ((s.dp && s.dp.pix) || []).filter(function(x){ return x.status==="fila" && x.origem==="rep" && (!a.ids || a.ids.indexOf(x.id)>=0); }).forEach(function(x){ sAp = autoMaqRep(sAp, x.id); }); return sAp===s ? com(s, {}, "Nenhum pedido se encaixa nas regras automáticas.", "atencao") : com(sAp, {}, "Pedidos direcionados pelas regras"); }   // aplica as regras ao que já estava na fila
      if(a.op==="isenta_desfaz" && rDp.patch.dp) return desfazIsencaoNasLinhas(sDp, rDp.patch.dp.pix.find(function(x){ return x.id===a.id; }));   // devolve o valor e a cobrança na linha do acerto
      if(a.op==="estorna_recebimento") return sDp;
      if(a.op==="limpar_fila"){ var lfL = sDp.lancFin||[]; ((s.dp && s.dp.pix)||[]).filter(function(x){ return x.status==="fila" && x.pid && x.kitId; }).forEach(function(x){ lfL = repRemoverPedido(lfL, x.kitId, x.pid); }); return Object.assign({}, sDp, {lancFin:lfL}); }
      if(a.op==="juntar_pedidos" && rDp.patch.dp){ var pPr = rDp.patch.dp.pix.find(function(x){ return x.id===a.id; });   // 05/12/2026: dois Pix viram um também na linha do acerto da representante (as linhas somem para o histórico, a principal soma)
        if(pPr && pPr.kitId && pPr.pid){ var lfJ = sDp.lancFin; rDp.patch.dp.pix.filter(function(x){ return x.juntadoA===a.id && x.pid; }).forEach(function(o){ lfJ = repCancelarPedido(lfJ, o.kitId, o.pid, "", o.motivoCancelamento, a.por); });
          lfJ = (lfJ||[]).map(function(x){ return x.id!==idPedidoRep(pPr.kitId) ? x : Object.assign({}, x, {linhas:x.linhas.map(function(l){ return l.pid===pPr.pid ? Object.assign({}, l, {valor:pPr.valor}, pPr.status==="direcionado" ? {partes:partesDoDirecionar(s, pPr.divisoes, pPr.valor, ((l.partes||[])[0] || {}).comprovante || pPr.comprovante || null, function(id){ var dz = ((s.cp && s.cp.destinos) || []).find(function(z){ return z.id===id; }); return dz ? dz.nome : ""; })} : {partes:partesSemConta(l, pPr.valor)}) : l; })}); });   // conta já enviada: a representante continua vendo a conta, agora com o valor somado (05/12/2026) · 29/12/2026: sem conta, o arquivo já enviado fica na linha
          var pidsJ = rDp.patch.dp.pix.filter(function(x){ return x.juntadoA===a.id && x.pid; }).map(function(x){ return x.pid; });
          // 05/12/2026 (Marcus): a junção NÃO apaga a composição. O registro do acerto mantém uma linha para cada componente ("Pix - Acerto", "Pix - Diferença do brinde"), com o mesmo grupo e o mesmo comprovante; o valor transferido é um só.
          var lfAntes = (sDp.lancFin||[]).filter(function(x){ return x.id===idPedidoRep(pPr.kitId); })[0], lnAntes = function(pid){ return lfAntes ? (lfAntes.linhas||[]).filter(function(l){ return l.pid===pid; })[0] : null; };
          var ehBr = function(pid){ var ln = lnAntes(pid), px = rDp.patch.dp.pix.filter(function(x){ return x.pid===pid; })[0]; return !!((ln && ln.tipo==="brinde") || (px && (px.partes||[]).some(function(t){ return t.brinde; }))); };
          var acJ = (sDp.acertosConsignado||[]).map(function(r){ if(r.kitId!==pPr.kitId) return r;
            var pgs = r.pagamentos||[], pPrin = pgs.filter(function(q){ return q.pid===pPr.pid; })[0], aSai = pgs.filter(function(q){ return pidsJ.indexOf(q.pid)>=0; }); if(!pPrin || !aSai.length) return r;
            var anx = pPrin.anexo || (aSai.filter(function(q){ return q.anexo; })[0] || {}).anexo || null, grupo = "G"+pPr.pid, tot = Math.round((pPrin.valor+aSai.reduce(function(t0, q){ return t0+(q.valor||0); }, 0))*100)/100;
            return Object.assign({}, r, {pagamentos:pgs.map(function(q){ var dentro = q===pPrin || pidsJ.indexOf(q.pid)>=0; if(!dentro) return q;
              return Object.assign({}, q, {componente:ehBr(q.pid) ? "Diferença do brinde" : "Acerto", grupoPix:grupo, transferido:tot, mesmoComp:q!==pPrin, anexo:q===pPrin ? anx : null, anexoDoGrupo:q!==pPrin ? anx : null}); })}); });
          return Object.assign({}, sDp, {lancFin:lfJ, acertosConsignado:acJ}); }
        return sDp; }
      if(a.op==="cancelar" && rDp.patch.dp){ var pCn = rDp.patch.dp.pix.find(function(x){ return x.id===a.id; });   // pedido da representante cancelado: a linha do acerto sai do recebido e fica no histórico (01/12/2026)
        if(pCn && pCn.status==="cancelado" && pCn.pid && pCn.kitId){ var refCn = a.ref ? rDp.patch.dp.pix.find(function(x){ return x.id===a.ref; }) : null; return Object.assign({}, sDp, {lancFin:repCancelarPedido(sDp.lancFin, pCn.kitId, pCn.pid, refCn ? refCn.pid : "", pCn.motivoCancelamento, a.por)}); }
        return sDp; }
      // Pix pedido pelo app da representante: ao direcionar aqui, o nome da conta vai para o pagamento do acerto (e o app avisa "Conta recebida")
      if(a.op==="confirma" && rDp.patch.dp){ var pDp = rDp.patch.dp.pix.find(function(x){ return x.id===a.id; });
        if(pDp && pDp.pid && pDp.kitId && pDp.status==="direcionado"){ var nomeD = function(id){ var d = ((s.cp && s.cp.destinos) || []).find(function(z){ return z.id===id; }); return d ? d.nome : ""; };
          var descD = (pDp.divisoes||[]).map(function(d){ return rotuloDestinoConta(nomeD(d.destinoId), d.conta); }).join(" + ") || "Conta definida";
          var lfD = (sDp.lancFin||[]).map(function(x){ if(x.id!==idPedidoRep(pDp.kitId)) return x;
            return Object.assign({}, x, {linhas:x.linhas.map(function(l){ if(l.pid!==pDp.pid) return l; var q0 = (l.partes||[])[0] || {};
            var descRp = Math.round((pDp.partes||[]).reduce(function(t0, z){ return t0+(z.forma==="desconto" ? z.valor : 0); }, 0)*100)/100;   // 05/12/2026: isenção em QUALQUER parte do pedido da representante (antes só valia na primeira)
            if((pDp.partes||[]).length && (pDp.partes||[]).every(function(z){ return z.forma==="desconto"; })) return Object.assign({}, l, {isento:true, desconto:true, isencaoPedido:true, enviada:true, partes:[], auto:"Isenção · "+(pDp.confirmadoPor||"")});   // 05/12/2026: isenção total: a linha do acerto fica isenta, sem conta e sem comprovante
            var efRp = Math.round((pDp.valor-descRp)*100)/100, vRp = (pDp.valorOriginal!=null || descRp>0) && Math.abs(efRp-l.valor)>0.009 ? efRp : l.valor, ajRp = vRp!==l.valor ? {valorOriginal:l.valorOriginal!=null ? l.valorOriginal : l.valor, valor:vRp, isencaoPedido:true} : {};   // isenção parcial: a linha passa a valer só o que será recebido (o valor original fica guardado)
            return Object.assign({}, l, ajRp, {enviada:true, partes:partesDoDirecionar(s, pDp.divisoes, vRp, q0.comprovante || ((pDp.recebimentos||[]).filter(function(z){ return z.comprovante && !z.estornadoEm; })[0] || {}).comprovante || null, nomeD)}); })}); });   // 07/12/2026: uma parte por conta, com o seu valor   // 11/12/2026: a parte nova guarda a identidade da conta e a instrução definida
          sDp = sincContasRep(Object.assign({}, sDp, {lancFin:lfD})); }
        // pedido do atendimento interno (09/11/2026): cada parte (forma#n) é uma linha do lançamento; a conta escolhida volta para a Atendimento Sorelly
        // 23/11/2026 (Lucas): cartão ou link para o fornecedor da Maquininha Banho: a funcionária informa bandeira e parcelas ao anexar o comprovante
        var ehMqBanho = function(d){ if(!d.via || d.via==="pix" || !sDp.pf) return false; var dz = ((s.cp && s.cp.destinos) || []).find(function(z){ return z.id===d.destinoId; }); if(!dz || dz.tipo!=="FORNECEDOR") return false; var fz = fornDoDestino(sDp.pf, dz.nome, dz.fornId); return !!fz && fz.id===sDp.pf.mqFornId; };
        if(pDp && pDp.internoId && pDp.status==="direcionado"){ var nomeI = function(id){ var d = ((s.cp && s.cp.destinos) || []).find(function(z){ return z.id===id; }); return d ? d.nome : ""; };
          var porLinha = {}, valLinha = {}, isentaLinha = {}, ajVal = function(l, i){ var nv = valLinha[i]; return pDp.valorOriginal!=null && nv!=null && Math.abs(nv-l.valor)>0.009 ? {valorOriginal:l.valorOriginal!=null ? l.valorOriginal : l.valor, valor:nv, isencaoPedido:true} : null; };   // 05/12/2026: isenção parcial: a linha vale o que será recebido
          (pDp.partes||[]).forEach(function(pt, n){ var li = (pDp.linhas||[])[n]; if(li==null) return; valLinha[li] = pt.valor; var ds = (pDp.divisoes||[]).filter(function(d){ return d.parte===(pt.forma||"pix")+"#"+n; });
            if(pt.forma==="desconto"){ porLinha[li] = "desconto"; if(pt.isenta) isentaLinha[li] = true; return; }   // 01/12/2026 (Lucas): diferença do brinde em desconto = linha isenta, sem conta e sem comprovante
            if(ds.length) porLinha[li] = ds.map(function(d){ var rcI = d.recId ? (pDp.recebimentos||[]).filter(function(z){ return z.id===d.recId; })[0] : null, pt0 = {descricao:rotuloDestinoConta(nomeI(d.destinoId), d.conta), valor:d.valor, comprovante:rcI && rcI.comprovante ? rcI.comprovante : null, ok:false}; /* 05/12/2026: o comprovante do pagamento já realizado segue para a linha do atendimento */ if(ehMqBanho(d)) pt0.mqBanho = true; Object.assign(pt0, identidadeEInstrucao(s, textoDestinoConta(nomeI(d.destinoId), d), d)); /* 11/12/2026: a parte nova guarda a identidade da conta e a instrução definida (lib/chave-da-parte.js) */ return pt0; }); });
          sDp = Object.assign({}, sDp, {lancFin:(sDp.lancFin||[]).map(function(x){ if(x.internoId!==pDp.internoId) return x;
            return Object.assign({}, x, {linhas:x.linhas.map(function(l, i){ if(porLinha[i]==="desconto") return Object.assign({}, l, {isento:true, desconto:true, enviada:true, partes:[], auto:(isentaLinha[i] ? "Isenção · " : "Desconto · ")+(pDp.confirmadoPor||"")}, isentaLinha[i] ? {isencaoPedido:true} : null);
              return porLinha[i] ? Object.assign({}, l, ajVal(l, i), {partes:porLinha[i].map(function(q){ return q.mqBanho && !q.band && bandMqDe(l) ? Object.assign({}, q, {band:bandMqDe(l), parc:parcMqDe(l) || q.parc}) : q; }), enviada:true, auto:"Direcionar · "+(pDp.confirmadoPor||"")}) : l; })}); })}); } }
      // 17/11/2026 (Marcus): Pix confirmado com destino FORNECEDOR vira pagamento do fornecedor sozinho (parcela mais antiga em aberto; só conta como pago com o comprovante). Reabrir retira o que ainda não tem comprovante.
      // 22/12/2026: direcionou um pedido que estava na fila: sai antes o que sobrou de uma escolha que não ficou gravada
      if(a.op==="confirma" && rDp.patch.dp && (dpDaLista(s, a.id) || {}).status==="fila" && (dpDaLista(sDp, a.id) || {}).status==="direcionado") sDp = tiraSobraDoDirecionar(sDp, a.id, a.por);
      if(a.op==="confirma" && rDp.patch.dp){ var pFo = rDp.patch.dp.pix.find(function(x){ return x.id===a.id; });
        if(pFo && pFo.status==="direcionado" && sDp.pf){
          var itFo = [], itMq = []; (pFo.divisoes||[]).forEach(function(d, n){ var dest = ((s.cp && s.cp.destinos) || []).find(function(z){ return z.id===d.destinoId; }); if(!destinoVaiParaNegociacoes(dest)) return;   // fornecedor, representante ou prestador da empresa (Lucas, 26/11/2026); o mesmo critério da trava dos módulos (domain/direcionar-modulos.js)
            var fo = dest.tipo==="FORNECEDOR" ? fornDoDestino(sDp.pf, dest.nome, dest.fornId) : contaDoDestino(sDp.pf, dest.nome, dest.fornId); if(!fo || (dest.tipo==="REPRESENTANTE" && !ehRepresentante(fo))) return;   // 05/12/2026: Pix direto para representante MEI abate a dívida dela em Negociações (mesma ponte do prestador); destino REPRESENTANTE só liga a cadastro de representante
            var lfFo = null; if(pFo.pid && pFo.kitId) lfFo = {repId:idPedidoRep(pFo.kitId), pid:pFo.pid};   // representante: o comprovante vem da calculadora de acerto (lancFin do acerto, linha do pagamento)
            if(pFo.internoId && d.parte){ var nP = parseInt(String(d.parte).split("#")[1]), liP = (pFo.linhas||[])[nP], kP = (pFo.divisoes||[]).filter(function(z){ return z.parte===d.parte; }).indexOf(d); if(liP!=null && kP>=0) lfFo = {internoId:pFo.internoId, li:liP, k:kP}; }   // onde o comprovante do atendimento interno vai aparecer
            // 23/11/2026 (Lucas): cartão ou link NÃO vira Pix do fornecedor; se o fornecedor é o da Maquininha Banho, vira passada na maquininha (bandeira e parcelas vêm do comprovante da funcionária)
            var prFo = provaDaOrigem(sDp.lancFin, lfFo, {origemPix:pFo.id+"#"+n, valor:d.valor}, (pFo.divisoes||[]).length, a.leituras || leiturasGuardadas());   // 29/12/2026: identificadores fortes da origem (arquivo e E2E do Pix; autorização e NSU do cartão) seguem com o item; sem prova do mesmo valor, nada muda
            if(d.via && d.via!=="pix"){ if(fo.id===sDp.pf.mqFornId) itMq.push(Object.assign({origemPix:pFo.id+"#"+n, lf:lfFo, rev:pFo.revendedora||pFo.quem||pFo.repOrigem||"", valor:d.valor, data:dataLocalDe(pFo.confirmadoEm), via:d.via, conta:d.conta||""}, prFo.mq)); return; }
            itFo.push(Object.assign({origemPix:pFo.id+"#"+n, lf:lfFo, fornId:fo.id, chave:d.janela||"", valor:d.valor, data:dataLocalDe(pFo.confirmadoEm), revendedora:pFo.revendedora||pFo.quem||pFo.repOrigem||"", conta:d.conta||"", por:pFo.confirmadoPor||""}, prFo.pix)); });
          if(itFo.length || itMq.length){ var rPx2 = pfReduz(sDp, {op:"pix_dir", itens:itFo, mq:itMq, leituras:a.leituras || leiturasGuardadas()}); if(rPx2.patch && rPx2.patch.pf) sDp = Object.assign({}, sDp, {pf:rPx2.patch.pf}); sDp = sincCompFornecedor(sDp); } } }   // comprovante já anexado na hora: entra direto como Pago (30/11/2026)
      if(a.op==="reabre" && sDp.pf){ var rPx3 = pfReduz(sDp, {op:"pix_dir_desfaz", id:a.id, por:a.por}); if(rPx3.patch && rPx3.patch.pf) sDp = Object.assign({}, sDp, {pf:rPx3.patch.pf}); }
      // 18/11/2026 (Marcus): Pix confirmado para um PRESTADOR DA FAMÍLIA vira repasse no Financeiro familiar sozinho e abate a dívida dele (conta corrente). Reabrir retira.
      if(a.op==="confirma" && rDp.patch.dp && sDp.ff){ var pFa = rDp.patch.dp.pix.find(function(x){ return x.id===a.id; });
        if(pFa && pFa.status==="direcionado"){ (pFa.divisoes||[]).forEach(function(d, n){ var dst = ((s.cp && s.cp.destinos) || []).find(function(z){ return z.id===d.destinoId; }); if(!divisaoViraRepasseFamilia(dst, d)) return;   // só Pix abate a dívida: link e maquininha não (critério em domain/direcionar-modulos.js)
          var rF = ffReduz(sDp, {op:"repasse_dir", origemDirecionar:pFa.id+"#"+n, prestId:dst.prestFamId, valor:d.valor, data:dataLocalDe(pFa.confirmadoEm), origem:pFa.revendedora||pFa.quem||pFa.repOrigem||"PIX revendedora", contaTxt:dst.nome}); if(rF.patch && rF.patch.ff) sDp = Object.assign({}, sDp, {ff:rF.patch.ff}); }); } }
      // 23/11/2026 (Marcus: "Direcionar precisa lançar"): Pix confirmado para a conta de um SÓCIO vira Pix da Família, com a casa escolhida. Reabrir retira.
      if(a.op==="confirma" && rDp.patch.dp && sDp.ff){ var pFs = rDp.patch.dp.pix.find(function(x){ return x.id===a.id; });
        if(pFs && pFs.status==="direcionado" && !pFs.demo){ (pFs.divisoes||[]).forEach(function(d, n){ var ds = ((s.cp && s.cp.destinos) || []).find(function(z){ return z.id===d.destinoId; }); if(!divisaoViraPixFamilia(ds, d)) return;   // critério em domain/direcionar-modulos.js
          var cbS = contaDePrestador(sDp.ff, ds.personaId, d.conta) ? contaPrestadorDe(sDp.ff, ds.personaId, d.conta) : null;   // conta de prestador do sócio: vira Pix do sócio COM a conta do prestador (e o repasse sai sozinho) (Lucas, 25/11/2026)
          // 15/12/2026 (Lucas): a conta do sócio escolhida no Direcionar (contaOrigem "ff.cb") vai junto, para PIX revendedoras mostrar banco, conta e favorecido. Conta de prestador continua pelo cbS (repasse).
          var rS = ffReduz(sDp, {op:"pix_dir", origemDirecionar:pFs.id+"#"+n, personaId:ds.personaId, valor:d.valor, data:dataLocalDe(pFs.confirmadoEm), origem:pFs.revendedora||pFs.repOrigem||pFs.quem||"PIX revendedora", casa:cbS ? "" : d.casa, contaId:cbS ? cbS.id : contaDoSocioDir(sDp.ff, d, ds.personaId)}); if(rS.patch && rS.patch.ff) sDp = Object.assign({}, sDp, {ff:rS.patch.ff}); }); } }
      if(a.op==="reabre"){ var pReab = ((s.dp && s.dp.pix) || []).find(function(x){ return x.id===a.id; }); if(pReab && pReab.internoId){ sDp = com(sDp, {internos:(sDp.internos||[]).map(function(x){ return x.id===pReab.internoId ? Object.assign({}, x, {pagAberto:true}) : x; })});
        var lnR = pReab.linhas || []; sDp = com(sDp, {lancFin:(sDp.lancFin||[]).map(function(x){ if(x.internoId!==pReab.internoId) return x;   // a conta escolhida sai das linhas desse pedido (a não ser que já tenha comprovante): volta a ser pedido sem conta (Lucas, 26/11/2026)
          return Object.assign({}, x, {finalizado:false, conferido:false, linhas:x.linhas.map(function(l, i){ if(lnR.indexOf(i)<0 || (l.partes||[]).some(function(q){ return q.comprovante; })) return l; var l2 = Object.assign({}, l, {partes:[{descricao:"", valor:l.valor, comprovante:null, ok:false}], enviada:false}); delete l2.auto; return l2; })}); })}); } }   // Reabrir libera os pagamentos no Atendimento Sorelly (Lucas, 26/11/2026)
      if(a.op==="reabre" && sDp.ff){ var rS2 = ffReduz(sDp, {op:"pix_dir_desfaz", id:a.id}); if(rS2.patch && rS2.patch.ff) sDp = Object.assign({}, sDp, {ff:rS2.patch.ff}); }
      if(a.op==="reabre" && sDp.ff){ var rF2 = ffReduz(sDp, {op:"repasse_dir_desfaz", id:a.id}); if(rF2.patch && rF2.patch.ff) sDp = Object.assign({}, sDp, {ff:rF2.patch.ff}); }
      if(a.op==="confirma") sDp = sincCompFornecedor(sDp);   // o comprovante já pode estar anexado (representante ou funcionária)
      return sDp; }   // Direcionar Pix (Financeiro → Contas → Pagamentos)
    case "FF": { var rFf = ffReduz(s, a); return com(s, rFf.patch, rFf.msg); }
    case "DATAS_PAG": { var dp = JSON.parse(JSON.stringify(s.datasPag || {geral:15, setores:{}})); dp.setores = dp.setores || {};
      if(a.setor){ if(a.dia) dp.setores[a.setor] = a.dia; else delete dp.setores[a.setor]; } else if(a.dia) dp.geral = a.dia; return com(s, {datasPag:dp}, "Data de pagamento salva"); }
    case "METAS": { var rMt = metasReduz(s, a); return com(s, rMt.patch, rMt.msg); }
    case "RH": { var rRh = rhReduz(s, a); return com(s, rRh.patch, rRh.msg); }
    case "AG": { var rAg = agendReduz(s, a, agora); return com(s, rAg.patch, rAg.msg); }
    case "P45": { var rP45 = p45Reduz(s, a); return com(s, rP45.patch, rP45.msg, rP45.patch && rP45.patch.p45 ? "ok" : "atencao"); }   // Agendamento → Plano 45/60 (indicações, aprovação; aprovada mudando de mês ajusta a meta)
    case "CNPJ_DOC_ADD": { var dc = Object.assign({}, s.cnpjDocs||{}); dc[a.id] = (dc[a.id]||[]).concat([a.doc]); return com(s, {cnpjDocs:dc}); }
    case "CNPJ_DOC_DEL": { var dc2 = Object.assign({}, s.cnpjDocs||{}); dc2[a.id] = (dc2[a.id]||[]).filter(function(x){ return x.id!==a.docId; }); return com(s, {cnpjDocs:dc2}); }
    case "CNPJ_SET": {
      var cn = JSON.parse(JSON.stringify(s.cnpjs||{}));
      cn[a.id] = Object.assign({}, cn[a.id]); cn[a.id][a.campo] = a.valor;
      return com(s, {cnpjs:cn});
    }
    case "FISCAL_LANCAR": {   // a.id = CNPJ; a.l = {data, fatAnual, brindesMes, entradaMes, entradaAnual}. Mesma data = substitui o lançamento.
      var fi = JSON.parse(JSON.stringify(s.fiscal||{hist:{}}));
      fi.hist[a.id] = (fi.hist[a.id]||[]).filter(function(x){ return x.data!==a.l.data; }).concat([a.l]);
      return com(s, {fiscal:fi}, "Lançamento fiscal salvo");
    }
    case "FISCAL_APAGAR": {
      var fi2 = JSON.parse(JSON.stringify(s.fiscal||{hist:{}}));
      fi2.hist[a.id] = (fi2.hist[a.id]||[]).filter(function(x){ return x.data!==a.data; });
      return com(s, {fiscal:fi2});
    }
    case "CC_SET": {   // contas a pagar por CNPJ: ano "2026", id do CNPJ ("sem" = sem CNPJ), mês 0-11
      var cc = JSON.parse(JSON.stringify(s.contasCnpj||{}));
      cc[a.ano] = cc[a.ano]||{}; cc[a.ano][a.id] = cc[a.ano][a.id]||{}; cc[a.ano][a.id][a.mes] = a.valor;
      return com(s, {contasCnpj:cc});
    }
    case "CEL": return com(s, {celular:a.id, telaCel:"inicio"});
    case "TELACEL": return com(s, {telaCel:a.t});
    case "RHSOL": { var rs = Object.assign({}, s.rhsol); if(a.op==="add") rs[a.item.id] = a.item; else if(a.op==="set" && rs[a.id]) rs[a.id] = Object.assign({}, rs[a.id], a.patch); return com(s, {rhsol:rs}); }   // solicitações de mudança de cadastro (RH → Solicitações); módulo "rhsol" do servidor, uma chave por pedido
    case "TOGGLE": var o = Object.assign({}, s.abertas); o[a.id] = !o[a.id]; return com(s, {abertas:o});
    case "TODAS": var t = {}; s.listagens.forEach(function(l){ t[l.id] = a.v; }); return com(s, {abertas:t});
    case "KIT_ABERTO": return com(s, {kitAberto: s.kitAberto===a.id ? null : a.id});
    case "EXTRATO": return com(s, {extrato: s.extrato===a.id ? null : a.id});
    case "FILTRO_REG": return com(s, {filtroReg:a.v});
    case "LIMPAR_AVISO": return com(s, {aviso:null});
    case "AVISO": return com(s, {}, a.txt, a.tom || "alerta");

    case "DEFINIR_VALOR": {
      k = kitDe(s, a.id); if(!k || !(a.valor>0)) return s;
      if(primeiroCicloPendente(k)) return com(s, {}, k.rev+": aguardando confirmação da representante (primeira venda abaixo do mínimo)", "alerta");   // 08/12/2026: a trava também está no servidor
      // 07/12/2026 (Marcus: "o valor autorizado em Listagens \u00e9 a fonte oficial da montagem"): o valor tamb\u00e9m muda com a montagem EM ANDAMENTO. O kit continua "montando" com a mesma montadora,
      // nada do que j\u00e1 foi separado \u00e9 apagado, e a tela dela recalcula as faixas pelo valor novo (categoria com quantidade fora da faixa nova volta para confer\u00eancia). Depois de conclu\u00edda a montagem, n\u00e3o muda.
      if(["semvalor","pendente","montando"].indexOf(k.status)<0) return com(s, {}, "O valor s\u00f3 pode ser alterado at\u00e9 o fim da montagem", "alerta");
      if(k.status==="montando") return a.valor===k.valor ? s : com(s, {kits: mapKit(s, a.id, function(){ return {valor:a.valor, manual:true, defPor:s.usuario, defEm:agora, defAuto:false}; })},
        "Valor do kit de "+k.rev+" alterado para "+BK(a.valor)+" \u00b7 a montagem em andamento usa o valor novo", "atencao");
      var sug = a.sug>0 ? a.sug : sugerido(k.vendas, s.cfg);   // a.sug (02/12/2026): o valor da tabela pela m\u00e9dia da ficha; igual a ele = n\u00e3o \u00e9 manual
      // m\u00e9dia de vendas acima do limite: obrigat\u00f3rio mandar a an\u00e1lise de vendas (prints) pro relat\u00f3rio
      var obrigaAnalise = a.media>s.cfg.limiteAnaliseVendas;
      return com(s, {kits: mapKit(s, a.id, function(x){ return {valor:a.valor, manual:a.valor!==sug,
        defPor:SUPERVISORA.id, defEm:agora, status:"pendente",
        analiseVendas: obrigaAnalise ? Object.assign({obrigatoria:true, enviada:false, media:a.media}, x.analiseVendas) : x.analiseVendas}; })},
        "Valor do kit de "+k.rev+" definido em "+BK(a.valor)+(obrigaAnalise?" \u00b7 an\u00e1lise de vendas obrigat\u00f3ria":""));
    }
    // VALOR LIDO NO SERVIDOR (07/12/2026): ao abrir ou iniciar a montagem a tela confere o kit no servidor; se o valor autorizado mudou nas Listagens e a c\u00f3pia desta tela est\u00e1 atrasada,
    // entra aqui o valor vigente (com a data da defini\u00e7\u00e3o). S\u00f3 aceita defini\u00e7\u00e3o mais nova que a da tela. N\u00e3o \u00e9 uma defini\u00e7\u00e3o de valor: ningu\u00e9m muda valor por aqui.
    case "KIT_VALOR_SRV": {
      k = kitDe(s, a.id); if(!k || !(a.valor>0) || a.valor===k.valor || Number(a.defEm || 0)<Number(k.defEm || 0) || primeiroCicloPendente(k)) return s;
      return com(s, {kits: mapKit(s, a.id, function(x){ return {valor:a.valor, manual:!!a.manual, defPor:a.defPor!=null ? a.defPor : x.defPor, defEm:a.defEm || x.defEm, defAuto:!!a.defAuto, status:x.status==="semvalor" ? "pendente" : x.status}; })});
    }
    // Deysiane marca que j\u00e1 mandou a an\u00e1lise (prints) pro relat\u00f3rio de vendas daquela revendedora
    case "ANALISE_VENDAS_ENVIADA": {
      k = kitDe(s, a.id); if(!k) return s;
      return com(s, {kits: mapKit(s, a.id, function(x){ return {analiseVendas: Object.assign({}, x.analiseVendas, {enviada:true, enviadaPor:a.por||null, enviadaEm:agora, resumo:a.resumo||""})}; })},
        "An\u00e1lise de vendas de "+k.rev+" registrada");
    }
    case "CONFIRMAR_SUGERIDOS": {
      var n = 0;
      var kits = s.kits.map(function(x){ if(x.lid!==a.lid || x.status!=="semvalor" || primeiroCicloPendente(x)) return x; n++;
        return Object.assign({}, x, {valor:sugerido(x.vendas, s.cfg), manual:false, defPor:SUPERVISORA.id, defEm:agora, status:"pendente"}); });
      return com(s, {kits:kits}, n+(n>1?" valores confirmados":" valor confirmado")+" pela sugest\u00e3o");
    }
    case "DESIGNAR": {
      k = kitDe(s, a.id); if(!k || k.status!=="pendente") return s;
      // quem monta tem que ser montador válido e, em kit grande, do setor Encomendas (exceção só de Marcus e Deysiane)
      if(a.montId){ var mnD = motivoNaoMonta(s, k, a.montId, a.excecao); if(mnD) return com(s, {}, mnD, "alerta"); }
      return com(s, {kits: mapKit(s, a.id, function(){ return {designada:a.montId||null}; })},
        a.montId ? k.rev+" designado para "+nomeDe(a.montId) : "Designa\u00e7\u00e3o cancelada, o kit voltou para a fila");
    }
    case "INICIAR_M": {
      // Quem monta é obrigatório e tem que ser uma pessoa da montagem (ou supervisão/diretoria); a montadora só monta como ela mesma
      if(!podeMontarKit(a.montId)) return com(s, {}, "Informe quem vai montar este kit", "alerta");   // MONTAGEM LIVRE (08/12/2026, direção: "qualquer funcionário autorizado no setor de montagem pode montar qualquer kit aberto")
      if(papelDe(s.usuario)==="montadora" && a.montId!==s.usuario) return com(s, {}, "Você só pode montar como você mesma", "alerta");
      var forcar = !!a.forcar && papelDe(s.usuario)==="supervisao";
      // kit já emitido na DevMaster (emitidoDm, 07/12/2026) está feito: não prende a montadora nem pode ser iniciado de novo
      if(s.kits.some(function(x){return x.montId===a.montId && x.status==="montando" && !x.emitidoDm;}))
        return com(s, {}, "Conclua ou devolva o kit atual antes de iniciar outro", "alerta");
      k = kitDe(s, a.id); if(!k) return s;
      if(k.emitidoDm) return com(s, {}, "O kit de "+k.rev+" já foi emitido na DevMaster (condicional "+k.emitidoDm.numero+"). Não precisa montar.", "atencao");
      // Duas montadoras não pegam o mesmo kit: quem apertou primeiro fica com ele
      if(["pendente","ajuste"].indexOf(k.status)<0)
        return com(s, {}, k.rev+" já foi pego por "+nomeDe(k.montId)+". Seu próximo kit já foi atualizado.", "atencao");
      // MONTAGEM LIVRE (07/12/2026, Marcus: "libera pra qualquer uma montar qualquer coisa"): o pedido para uma montadora não impede outra de montar
      var aj = k.status==="ajuste";
      // Regra do kit grande: o ajuste volta para quem montou; em kit novo só Encomendas, salvo exceção de Marcus ou Deysiane
      var mnM = (aj && k.montId===a.montId) ? "" : motivoNaoMonta(s, k, a.montId, a.excecao);
      if(mnM) return com(s, {}, mnM, "alerta");
      var usouExc = soEncomendas(k, s.cfg) && !!a.excecao && !(aj && k.montId===a.montId) && (s.montadoras.find(function(m){ return m.id===a.montId; })||{}).encomendas!==true;
      // valorM (07/12/2026) = valor autorizado para o qual a ordem de separação foi calculada no início. Se o valor mudar depois, valorM diferente de valor mostra que a composição foi recalculada.
      // confPend (07/12/2026): a montagem começou sem a conferência de preço da DevMaster (direção: não bloqueia a montadora). Fica no kit para a supervisão ver nas Listagens.
      return com(s, {kits: mapKit(s, a.id, function(x){ return {status:"montando", montId:a.montId, iniM:agora, valorM:x.valor>0 ? x.valor : null, confPend:!!a.confPend,
        fimM:null, tempoM:null, pausaMs:0, pausadoEm:null, designada:null, ajustes: x.ajustes + (aj?1:0), excecaoEnc: usouExc ? s.usuario : (x.excecaoEnc||null)}; })},
        aj ? "Ajuste iniciado" : nomeDe(a.montId)+" iniciou a montagem de "+k.rev);
    }
    case "PAUSAR": return com(s, {kits: mapKit(s, a.id, function(){ return {pausadoEm:agora}; })}, "Montagem pausada", "atencao");
    case "RETOMAR": return com(s, {kits: mapKit(s, a.id, function(x){
      return {pausaMs: x.pausaMs + (agora - x.pausadoEm), pausadoEm:null}; })}, "Montagem retomada");
    // 04/12/2026: tipos de peça já marcados como separados na montagem em andamento (tela Montar kit). Fica no kit para a montadora retomar de onde parou, em qualquer aparelho. Sem aviso na tela.
    // 04/12/2026 (Marcus: "a montadora separa quantidades"): o valor de sep["t:tipo"] pode ser a QUANTIDADE separada (número). a.fx = {"t:tipo": {min, max}} é a faixa do motor naquele momento;
    // quantidade fora da faixa é recusada (a categoria não conclui) e a faixa fica gravada no kit (fx) junto com a quantidade, para a bipagem e o histórico.
    // MONTAGEM LIVRE (10/12/2026, Marcus): montagem avulsa. Registro próprio em s.mav; não toca em kit, listagem, estoque, bipagem nem acerto. Quantidade sem limite.
    // a.base = dados da revendedora e do valor sugerido (só entram na criação, ou quando ainda não havia valor) · a.soma = {tipo: +1/-1} · a.dados = campos a trocar.
    case "AVULSA_SALVAR": {
      if(!a.id) return s;
      var chaveAv = "a_"+a.id, antesAv = (s.mav || {})[chaveAv] || null;
      if(antesAv && antesAv.montId!==s.usuario && papelDe(s.usuario)!=="supervisao") return com(s, {}, "Só quem montou altera esta montagem", "alerta");
      var avN = Object.assign({}, antesAv || Object.assign({}, a.base, {id:a.id, montId:s.usuario, criadaEm:Date.now(), itens:{}}));
      if(antesAv && !(antesAv.valor>0) && a.base && a.base.valor>0){ avN.valor = a.base.valor; avN.origem = a.base.origem; avN.fonte = a.base.fonte; avN.media = a.base.media; }
      // OK DE ETAPA (10/12/2026, Marcus): confirmação manual da montadora, com qualquer quantidade. Mudar a quantidade tira o OK (0 = sem OK; zerar em vez de apagar para a gravação por diferença levar).
      var okAv = Object.assign({}, avN.ok);
      if(a.soma){ var itAv = Object.assign({}, avN.itens); Object.keys(a.soma).forEach(function(t){ itAv[t] = Math.max(0, (itAv[t] || 0)+a.soma[t]); if(okAv[t]) okAv[t] = 0; }); avN.itens = itAv; }
      if(a.ok) Object.keys(a.ok).forEach(function(t){ okAv[t] = a.ok[t] ? Date.now() : 0; });
      avN.ok = okAv;
      Object.assign(avN, a.dados || {}, {atualizadaEm:Date.now(), alteradaPor:s.usuario});
      var mavN = Object.assign({}, s.mav); mavN[chaveAv] = avN;
      return com(s, {mav:mavN});
    }
    case "SEPARAR_M": { k = kitDe(s, a.id); if(!k || k.status!=="montando") return s;
      var sepN = a.sep || {}, fxN = a.fx || null;
      if(fxN && Object.keys(fxN).some(function(c){ var q = sepN[c], f = fxN[c]; return typeof q==="number" && f && (q<f.min || q>f.max || q!==Math.round(q)); })) return com(s, {}, "Quantidade fora da faixa indicada", "alerta");
      return com(s, {kits: mapKit(s, a.id, function(x){ var o = {sep: sepN}; if(fxN){ var f2 = Object.assign({}, x.fx || {}); Object.keys(fxN).forEach(function(c){ if(typeof sepN[c]==="number") f2[c] = {min:fxN[c].min, max:fxN[c].max}; }); Object.keys(f2).forEach(function(c){ if(!sepN[c]) delete f2[c]; }); o.fx = f2; } return o; })}); }
    // 03/12/2026 (Marcus: "o sistema decide, a montadora executa"): EXCEÇÃO OPERACIONAL. A montadora não muda quantidade: quando falta peça para fechar um tipo, ela só REGISTRA quantas faltaram (falta 0 = retira o registro).
    // 07/12/2026 (Marcus, decisão da direção): a falta é OCORRÊNCIA, não pedido de autorização. Fica no kit (exc), por tipo de peça, com a quantidade colocada (qtd), quem registrou e quando;
    // a categoria fica "concluída com falta", a montadora segue nas outras e conclui o kit sem esperar a supervisão. A falta acompanha o kit até a bipagem (não é apagada na conclusão).
    case "EXCECAO_M": {
      k = kitDe(s, a.id); if(!k || k.status!=="montando" || !a.tipo) return s;
      if(papelDe(s.usuario)==="montadora" && k.montId!==s.usuario) return com(s, {}, "Só quem está montando registra falta neste kit", "alerta");
      var exM = Object.assign({}, k.exc || {}), nF = Math.max(0, Math.round(Number(a.falta) || 0)), sepM = Object.assign({}, k.sep || {});
      if(nF>0){ exM[a.tipo] = {falta:nF, por:s.usuario, em:agora}; if(a.qtd!=null) exM[a.tipo].qtd = Math.max(0, Math.round(Number(a.qtd) || 0)); delete sepM["t:"+a.tipo]; } else delete exM[a.tipo];
      return com(s, {kits: mapKit(s, a.id, function(){ var o = {exc: exM, sep: sepM}; if(k.fx && nF>0){ o.fx = Object.assign({}, k.fx); delete o.fx["t:"+a.tipo]; } return o; })}, nF>0 ? "Falta de peça registrada em "+k.rev : "Registro de falta retirado", nF>0 ? "atencao" : undefined);
    }
    case "EXCECAO_M_OK": {
      if(["supervisao","familia"].indexOf(papelDe(s.usuario))<0) return com(s, {}, "Só a supervisão autoriza falta de peça", "alerta");
      k = kitDe(s, a.id); if(!k || !k.exc || !k.exc[a.tipo]) return s;
      var exO = Object.assign({}, k.exc); exO[a.tipo] = Object.assign({}, exO[a.tipo], {okPor:s.usuario, okEm:agora});
      return com(s, {kits: mapKit(s, a.id, function(){ return {exc: exO}; })}, "Falta de peça autorizada em "+k.rev);
    }
    case "CONCLUIR_M": {
      k = kitDe(s, a.id); if(!k || k.status!=="montando") return s;
      if(!podeMontarKit(k.montId)) return com(s, {}, "Informe quem montou este kit", "alerta");
      if(!a.condPegas && !condOk(k, "m")) return com(s, {}, "Marque as condicionais que pegou antes de concluir", "alerta");
      var sup = ehAtencao(k.valor, s.cfg), temFalta = !!k.exc && Object.keys(k.exc).length>0;   // falta registrada não trava a conclusão (07/12/2026): o kit segue marcado "com falta" para o ajuste na bipagem
      var pms = k.pausaMs + (k.pausadoEm ? agora - k.pausadoEm : 0);
      return com(s, {kits: mapKit(s, a.id, function(){ return {status: sup?"supervisao":"montado", fimM:agora,
        pausaMs:pms, pausadoEm:null, tempoM: Math.max(0, agora - k.iniM - pms), motivo:null,
        cond: k.cond && condNums(k).length ? Object.assign({}, k.cond, {pegas:true, pegasPor:k.montId, pegasEm:agora}) : k.cond}; })},
        sup ? "Kit enviado para confer\u00eancia da Deysiane" : temFalta ? "Separa\u00e7\u00e3o conclu\u00edda com falta" : "Montagem conclu\u00edda", sup || temFalta ? "atencao" : "ok");
    }
    // DEVOLVER PARA A FILA (07/12/2026, Marcus): a pr\u00f3pria montadora devolve o kit que est\u00e1 montando (a supervis\u00e3o devolve qualquer um). S\u00f3 vale para kit "montando": toque repetido ou tela antiga n\u00e3o faz nada.
    // A tentativa fica no hist\u00f3rico do kit (tentativas: quem montava, in\u00edcio, quem devolveu e quando, quantidades e faltas daquele momento) e o kit volta LIMPO para a fila:
    // a pr\u00f3xima montadora come\u00e7a do zero. A trava do servidor (src/server/trava-montagem.js, regra 5) confere a mesma coisa na grava\u00e7\u00e3o.
    case "DEVOLVER": {
      k = kitDe(s, a.id); if(!k || k.status!=="montando") return s;
      if(papelDe(s.usuario)==="montadora" && k.montId!==s.usuario) return com(s, {}, "S\u00f3 quem est\u00e1 montando devolve este kit", "alerta");
      var eraAjuste = k.ajustes > 0 && k.motivo;
      var tentD = (k.tentativas || []).concat([{montId:k.montId, iniM:k.iniM, devEm:agora, devPor:s.usuario, sep:k.sep || null, fx:k.fx || null, exc:k.exc || null, valor:k.valor || null}]);
      return com(s, {kits: mapKit(s, a.id, function(){ return eraAjuste
        ? {status:"ajuste", iniM:null, pausaMs:0, pausadoEm:null, tentativas:tentD}
        : {status:"pendente", montId:null, iniM:null, valorM:null, pausaMs:0, pausadoEm:null, excecaoEnc:null, sep:null, fx:null, exc:null, tentativas:tentD}; })}, k.rev+" voltou para a fila", "atencao");
    }
    case "APROVAR": {
      k = kitDe(s, a.id); if(!k || k.status!=="supervisao") return s;
      if(!podeMontarKit(k.montId)) return com(s, {}, "Informe quem montou este kit", "alerta");
      return com(s, {kits: mapKit(s, a.id, function(){ return {status:"montado", supId:SUPERVISORA.id, supEm:agora, motivo:null}; })},
        "Kit conferido e liberado para a bipagem");
    }
    // Kit antigo ou de demonstração sem montador: a supervisão informa quem montou (nada segue sem isso)
    case "INFORMAR_MONT": {
      k = kitDe(s, a.id); if(!k) return s;
      if(papelDe(s.usuario)!=="supervisao") return com(s, {}, "Só a supervisão informa quem montou", "alerta");
      if(!podeMontarKit(a.montId)) return com(s, {}, "Informe quem montou este kit", "alerta");
      if(["montando","supervisao"].indexOf(k.status)>=0){ var mnI = motivoNaoMonta(s, k, a.montId, a.excecao); if(mnI) return com(s, {}, mnI, "alerta"); }
      return com(s, {kits: mapKit(s, a.id, function(){ return {montId:a.montId}; })}, nomeDe(a.montId)+" registrada como quem montou "+k.rev);
    }
    case "REPROVAR": {
      k = kitDe(s, a.id); if(!k) return s;
      if(!podeMontarKit(k.montId)) return com(s, {}, "Informe quem montou este kit", "alerta");
      return com(s, {kits: mapKit(s, a.id, function(){ return {status:"ajuste", motivo:a.motivo, supId:SUPERVISORA.id, supEm:agora,
        fimM:null, tempoM:null}; })}, k.rev+" voltou para ajuste com "+nomeDe(k.montId), "atencao");
    }
    case "INICIAR_B":
      if(s.kits.some(function(x){return x.bipId===a.bipId && x.status==="bipando";})) return s;
      k = kitDe(s, a.id); if(!k) return s;
      // Só se bipa kit montado e com montador informado; quem bipa precisa ser da bipagem (ou supervisão)
      if(k.status!=="montado") return com(s, {}, "Este kit ainda não está liberado para a bipagem", "alerta");
      if(!podeMontarKit(k.montId)) return com(s, {}, "Informe quem montou este kit", "alerta");
      if(nomeDe(a.bipId)==="—" || ["bipadora","supervisao"].indexOf(papelDe(a.bipId))<0) return com(s, {}, "Informe quem vai bipar este kit", "alerta");
      return com(s, {kits: mapKit(s, a.id, function(){ return {status:"bipando", bipId:a.bipId, iniB:agora}; })}, "Bipagem iniciada");
    case "CONCLUIR_B":
    case "CORRIGIR_B": {
      k = kitDe(s, a.id); if(!k || !(a.real>0)) return s;
      if(a.type==="CONCLUIR_B" && k.status!=="bipando") return s;
      if(!podeMontarKit(k.montId)) return com(s, {}, "Informe quem montou este kit", "alerta");
      if(a.type==="CONCLUIR_B" && !condOk(k, "b")) return com(s, {}, "Confira as condicionais antes de concluir o kit (se faltar, peça para a Deysiane imprimir)", "alerta");
      var pct = (a.real - k.valor)/k.valor*100, div = Math.abs(pct) > s.cfg.divPct;
      var patch = {kits: mapKit(s, a.id, function(x){ var p = {valorReal:a.real, divReg:div};
        var nv2 = a.novas || (a.nova ? [a.nova] : null);
        if(nv2) p.cond = Object.assign({nums:[], pegas:false}, x.cond, {novas:nv2, nova:null}); // números das novas condicionais (pode ser mais de uma), digitados pela bipadora
        if(a.type==="CONCLUIR_B"){ p.status="bipado"; p.fimB=agora; } else p.corrigido=true; return p; })};
      var eraDiv = a.type==="CORRIGIR_B" && k.divReg;
      if(div && !eraDiv){
        patch.montadoras = ajustaDiv(s, k.montId, 1);
        patch.registros = [{tipo:"div", kitId:k.id, montId:k.montId, rev:k.rev, esperado:k.valor, real:a.real,
          pct:Math.round(pct*10)/10, dia:"Hoje "+hora(agora)}].concat(s.registros);
      } else if(!div && eraDiv){
        patch.montadoras = ajustaDiv(s, k.montId, -1);
        patch.registros = s.registros.filter(function(r){return r.kitId!==k.id;});
      } else if(div && eraDiv){
        patch.registros = s.registros.map(function(r){ return r.kitId!==k.id ? r :
          Object.assign({}, r, {real:a.real, pct:Math.round(pct*10)/10}); });
      }
      var txt = a.type==="CORRIGIR_B" ? "Valor bipado corrigido para "+BK(a.real) :
        div ? "Diverg\u00eancia de "+N1(pct)+"% registrada para "+nomeDe(k.montId) : "Bipagem conclu\u00edda, valor confere";
      return com(s, patch, txt, div?"alerta":"ok");
    }
    case "RETIRAR":
    case "RETIRAR_KIT": {
      // Retirada em lote (todos os bipados da listagem) ou de um kit só, pelo menu ⋯
      var lidR = a.type==="RETIRAR_KIT" ? (kitDe(s, a.id)||{}).lid : a.lid;
      // a.ids = kits marcados na retirada; sem a.ids (lote antigo) vão todos os bipados
      var ids = s.kits.filter(function(x){return x.lid===lidR && x.status==="bipado" &&
        podeMontarKit(x.montId) && (a.type==="RETIRAR_KIT" ? x.id===a.id : (!a.ids || a.ids.indexOf(x.id)>=0));}).map(function(x){return x.id;});
      if(!ids.length){ var semMR = s.kits.some(function(x){ return x.lid===lidR && x.status==="bipado" && !podeMontarKit(x.montId); }); return semMR ? com(s, {}, "Informe quem montou este kit antes da retirada", "alerta") : s; }
      var lst = s.listagens.find(function(l){return l.id===lidR;});
      // 05/11/2026: o reducer confere a retirada (a tela sozinha não basta). Vale: confirmação no app, retirada sozinha na empresa, ou código certo + assinatura.
      var codOkR = !!a.cod && String(a.cod)===codigoRetirada(lst, agora);
      if(!a.app && !a.sozinha && !(codOkR && a.assinatura)) return com(s, {}, a.cod && !codOkR ? "Código de retirada não confere" : "Retirada precisa do código e da assinatura", "alerta");
      var por = a.por || SUPERVISORA.id;
      var kits2 = s.kits.map(function(x){ return ids.indexOf(x.id)>=0 ? Object.assign({},x,{status:"retirado", retEm:agora, retPor:por, retSozinha:!!a.sozinha, retConf: a.app ? "confirmação no app da representante" : a.sozinha && !(codOkR && a.assinatura) ? "retirada sozinha na empresa, com a funcionária" : "código e assinatura"}) : x; });
      var todos = kits2.filter(function(x){return x.lid===lidR;}).every(function(x){return x.status==="retirado";});
      var patchR = {kits:kits2, listagens: s.listagens.map(function(l){ return l.id!==lidR ? l : Object.assign({}, l,
        {fechada:todos, concluidaEm: todos ? agora : null, retiradas:(l.retiradas||[]).concat([{em:agora, por:por, qtd:ids.length, kits:ids,
          codigo:codOkR || !!a.app, assinatura:a.assinatura||null, sozinha:!!a.sozinha, acompanhou:a.sozinha ? por : null}])}); })};
      // Listagem concluída: vai para o Consolidado com o retrato dos kits
      if(todos) patchR.histListagens = [Object.assign(registroListagem(lst, kits2, agora), {sozinha:lst.retiradas.some(function(r){return r.sozinha;}) || !!a.sozinha})].concat(s.histListagens||[]);
      var nomeK = a.type==="RETIRAR_KIT" ? kitDe(s, a.id).rev+" retirado" : ids.length+(ids.length>1?" kits retirados":" kit retirado");
      if(a.sozinha) nomeK = "Retirada sozinha registrada: "+nomeK;
      return com(s, patchR, nomeK+(todos?", listagem de "+lst.rep+" concluída e salva no Consolidado":""));
    }
    case "REABRIR": return com(s, {
        listagens: s.listagens.map(function(l){ return l.id===a.lid ? Object.assign({}, l, {fechada:false, concluidaEm:null}) : l; }),
        histListagens: (s.histListagens||[]).filter(function(h){ return !(h.lid===a.lid && h.hoje); })},
      "Listagem reaberta e de volta ao Painel");
    case "KIT_VENDAS": return com(s, {kits: s.kits.map(function(k){ return k.id===a.id ? Object.assign({}, k, {vendas:a.vendas||[]}) : k; })});   // simulação da tela Apps: acerta o vendido do mês de um kit
    case "ADD_KIT": {
      var l = s.listagens.find(function(x){return x.id===a.lid;}); if(!l || l.fechada) return s;
      // 03/12/2026 (Marcus: "unificar"): vaga, prazo, uma listagem por dia e limite de reposi\u00e7\u00f5es v\u00eam de UMA valida\u00e7\u00e3o (domain/listagem-inclusao.js), a mesma das outras portas
      var erroAdd = validarInclusao(s, l, {rev:a.rev, tipoKit:a.tipoKit, porRep:a.porRep, semAgendamento:a.semAgendamento, agora:agora});
      if(erroAdd) return com(s, {}, erroAdd, "alerta");
      var nk = kit(a.lid, a.rev, a.bairro||"\u2014", 5000, a.prio, {sem:true});
      nk.id = "U"+agora; nk.vendas = a.vendas||[]; nk.ultimaHora = true; nk.atrasado = !!a.atrasado;
      nk.ordem = s.kits.filter(function(x){return x.lid===a.lid;}).length + 1;
      nk.tipoKit = a.tipoKit || "acerto_kit"; nk.fone = a.fone || ""; nk.porApp = !!a.porApp;
      if(a.semAgendamento){ nk.semAgendamento = true; nk.semAgendamentoEm = agora; nk.semAgendamentoPor = a.porRepNome || null; }   // criado na hora pela representante, sem agendamento
      if(a.vendasAnt) nk.vendasAnt = a.vendasAnt;   // as 2 últimas vendas vindas da DevMaster, mais nova primeiro (kit novo: média no app da representante)
      if(a.cod) nk.codRev = a.cod;
      nk.cond = {nums:a.conds||[], pegas:false, chkM:{}, chkB:{}, faltas:{}, impressas:{}, novas:[]};
      nk.horaAtend = a.hora || null;
      nk.obsMontagem = String(a.obs||"").slice(0,400);   // observações e preferências de peças desta revendedora, para a Montagem (Marcus, 27/11/2026)
      // 07/12/2026 (diretoria): o agendamento pela ficha já leva a venda informada pela revendedora; grava no MESMO campo da KIT_VENDA_INFORMADA (k.vendaRep), que a Listagem lê
      if(typeof a.vendaInformada==="number" && isFinite(a.vendaInformada) && a.vendaInformada>0){ var viA = Math.round(a.vendaInformada*100)/100, porA = a.porRepNome || s.usuario || null; nk.vendaRep = {valor:viA, por:porA, em:agora, codRev:nk.codRev || null, lid:nk.lid || null, hist:[{valor:viA, por:porA, em:agora}]}; }
      // Carimba a vers\u00e3o de regras de comiss\u00e3o/brinde vigente agora: o acerto deste kit sempre vai usar esta vers\u00e3o,
      // mesmo que as regras mudem antes do acerto acontecer (a mudan\u00e7a s\u00f3 vale a partir do pr\u00f3ximo kit).
      var vv = versaoDaRevendedora(s, nk.rev); nk.regrasVersaoId = vv ? vv.id : null; nk.remarcacoes = 0; nk.remarcacoesLista = [];
      // revendedora que saiu (ou s\u00f3 condicional): n\u00e3o tem kit, s\u00f3 a condicional vai para a representante retirar
      if(SEM_KIT[nk.tipoKit]){ nk.status = "condicional"; nk.valor = null; nk.prio = false; }
      var txtAdd = SEM_KIT[nk.tipoKit] ? a.rev+" entrou s\u00f3 para retirar a condicional" : nk.tipoKit==="reposicao" ? "Reposi\u00e7\u00e3o de "+a.rev+" inclu\u00edda: defina o valor (at\u00e9 o m\u00e1ximo liberado)" : "Kit de \u00faltima hora inclu\u00eddo, defina o valor para ele entrar na fila";
      return com(s, {kits: s.kits.concat([nk])}, txtAdd+(nk.atrasado?" \u00b7 atrasado":""));
    }
    // 09/12/2026 (Marcus, layout compacto das Listagens da representante): a representante troca SÓ o tipo de atendimento do kit, enquanto a listagem não foi enviada.
    // Mesmas travas da inclusão (validarInclusao: limite de reposição da semana); valor, vendas e vínculos do kit ficam como estão.
    case "KIT_TIPO": {
      var kT = kitDe(s, a.id), lT = kT && s.listagens.find(function(x){ return x.id===kT.lid; });
      if(!kT || !lT || lT.enviadaEm || lT.fechada || ["acerto_kit","reposicao","saiu","kit_novo"].indexOf(a.tipoKit)<0 || kT.tipoKit===a.tipoKit) return s;
      if(a.tipoKit==="reposicao"){ var limT = validarInclusao(s, lT, {rev:kT.rev, tipoKit:"reposicao", porRep:true, ignorarKitId:kT.id, agora:agora}); if(limT && limT.indexOf("reposi")>=0) return com(s, {}, limT, "alerta"); }
      return com(s, {kits: mapKit(s, a.id, function(x){
        var n = Object.assign({}, x, {tipoKit:a.tipoKit});
        if(SEM_KIT[a.tipoKit]){ n.status = "condicional"; n.valor = null; n.prio = false; }
        else if(SEM_KIT[x.tipoKit]){ n.status = "semvalor"; n.valor = null; }
        return n; })}, kT.rev+": atendimento mudou para "+({acerto_kit:"Acerto + kit", reposicao:"Reposição", saiu:"Acerto vai sair", kit_novo:"Kit novo"}[a.tipoKit]));
    }
    // Listagens da representante (27/11/2026): observação por revendedora e geral, envio para a montagem e confirmação de recebimento.
    case "KIT_OBS": { var lO = s.listagens.find(function(x){ return x.id===a.lid; }); if(!lO || lO.enviadaEm) return s; return com(s, {kits: s.kits.map(function(k){ return k.id===a.id ? Object.assign({}, k, {obsMontagem:String(a.obs||"").slice(0,400)}) : k; })}); }
    case "LISTAGEM_OBS": { var lG = s.listagens.find(function(x){ return x.id===a.lid; }); if(!lG || lG.enviadaEm) return s; return com(s, {listagens: s.listagens.map(function(x){ return x.id===a.lid ? Object.assign({}, x, {obsGeral:String(a.obs||"").slice(0,400)}) : x; })}); }
    case "ENVIAR_LISTAGEM": {
      var lE = s.listagens.find(function(x){ return x.id===a.lid; }); if(!lE || lE.enviadaEm) return s;
      if(!s.kits.some(function(k){ return k.lid===a.lid; })) return com(s, {}, "Adicione ao menos uma revendedora antes de enviar", "alerta");
      return com(s, {listagens: s.listagens.map(function(x){ return x.id===a.lid ? Object.assign({}, x, {enviadaEm:agora, enviadaPor:a.por||x.rep}) : x; })}, "Listagem de "+tituloDoDia(lE.data)+" enviada para a montagem");
    }
    case "LISTAGEM_RECEBIDA": { var lR = s.listagens.find(function(x){ return x.id===a.lid; }); if(!lR || !lR.enviadaEm || lR.recebidaEm) return s; return Object.assign({}, s, {listagens: s.listagens.map(function(x){ return x.id===a.lid ? Object.assign({}, x, {recebidaEm:agora}) : x; })}); }   // sem aviso: só carimba quando o banco confirmou
    case "SALVAR_PERFIL_REV": {
      var perfis = Object.assign({}, s.perfisRev);
      perfis[a.chave] = Object.assign({}, perfis[a.chave], a.patch);
      return com(s, {perfisRev:perfis}, "Dados de "+a.chave+" atualizados");
    }
    // Modalidade do kit (padrão | prata) fica no cadastro da revendedora; cada troca entra no histórico (anterior, nova, data, quem).
    case "SET_MODALIDADE": {
      var perfM = Object.assign({}, s.perfisRev), atualM = perfM[a.chave] || {};
      var antM = atualM.modalidade === "prata" ? "prata" : "padrao";
      if(antM === a.modalidade) return s;
      perfM[a.chave] = Object.assign({}, atualM, {modalidade:a.modalidade,
        modalidadeHist:[{de:antM, para:a.modalidade, em:new Date(agora).toISOString(), por:a.por||"", origem:a.origem||"representante"}].concat(atualM.modalidadeHist||[])});
      return com(s, {perfisRev:perfM, prataRev:Object.assign({}, s.prataRev, {[a.chave]:a.modalidade==="prata" ? "prata" : "padrao"})}, a.chave+" agora é "+(a.modalidade==="prata" ? "Kit 100% Prata" : "Kit padrão"));
    }
    case "CRIAR_LISTAGEM": {
      var novaL = {id:"L"+agora, rep:a.rep, destino:a.destino||"Curitiba", viagem:!!a.viagem, horario:a.horario||"10:00",
        data:a.data||isoDia(new Date(agora)), fechada:false, retiradas:[]};
      if(a.semAgendamento){ novaL.semAgendamento = true; novaL.criadaSemAgendaEm = agora; }   // acerto sem agendamento (24/11/2026): sem prazo, marcado
      if(a.horario2 && a.horario2!==novaL.horario) novaL.horario2 = a.horario2;   // 09/11/2026: até 2 horários de retirada na mesma listagem
      // 05/11/2026: não cria no passado; dois toques seguidos não criam duas
      if(novaL.data<isoDia(new Date(agora))) return com(s, {}, "O dia da listagem não pode ser no passado", "alerta");
      // 09/11/2026 (Marcus): UMA listagem por representante por dia; passou do prazo, só a supervisão cria
      if(listagensDoDia(s, novaL.rep, novaL.data).length>0) return com(s, {}, "Você já tem uma listagem em "+tituloDoDia(novaL.data)+". Cada representante tem uma listagem por dia, com até 2 horários.", "alerta");
      if(a.porRep && !a.semKit && !a.semAgendamento && passouPrazo(novaL, agora, s.cfg)) return com(s, {}, "Prazo encerrado para "+tituloDoDia(novaL.data)+" ("+prazoDaListagem(novaL, s.cfg).texto+"). Só a Deysiane libera.", "alerta");
      return com(s, {listagens: s.listagens.concat([novaL])}, "Listagem de "+tituloDoDia(novaL.data)+" criada para "+novaL.rep);
    }
    // 09/11/2026 (Marcus e Deysiane): a representante exclui a revendedora da listagem. Ela diz quem desmarcou e o motivo; a Deysiane é avisada sempre
    // e a montadora só se o kit já estava sendo montado. Bipado volta ao estoque pelo sistema antes; montado sem bipar vai direto para outros kits.
    case "REMOVER_KIT": {
      var kX = kitDe(s, a.id); if(!kX || kX.status==="retirado") return s;
      var lX = s.listagens.find(function(x){ return x.id===kX.lid; }) || {}, acX = acaoDoKitExcluido(kX.status), quemX = a.quem==="revendedora" ? "revendedora" : "representante";
      var regX = {id:"EX"+agora, kitId:kX.id, rev:kX.rev, lid:kX.lid, rep:lX.rep||"", data:lX.data||null, horario:lX.horario||"", status:kX.status, tipoKit:kX.tipoKit||"", quem:quemX, motivo:a.motivo||"", por:a.por||"", em:agora, acao:acX.k, multa:quemX==="revendedora" ? "a_definir" : null, montId:kX.montId||null};
      var txtX = (lX.rep||"A representante").split(" ")[0]+" excluiu "+kX.rev+" de "+(lX.data ? tituloDoDia(lX.data) : "uma listagem")+" ("+(quemX==="revendedora" ? "a revendedora desmarcou" : "a representante desmarcou")+(a.motivo ? ": "+a.motivo : "")+"). "+acX.texto;
      var alX = [{id:"AL"+agora, tipo:"listagem_excluida", chave:"listagem_excluida:"+kX.id, ref:kX.id, titulo:"Revendedora excluída da listagem", texto:txtX, para:destinosDe(s, "listagem_excluida"), aba:"painel", dados:null, cor:acX.k==="estoque" || acX.k==="montadora" ? "#DC2626" : "#D97706", ts:agora, lidoPor:[]}];
      if(acX.k==="montadora" && kX.montId) alX.push({id:"AM"+agora, tipo:"listagem_excluida", chave:"listagem_excluida_mont:"+kX.id, ref:kX.id, titulo:"Kit cancelado: pare de montar", texto:kX.rev+": a representante excluiu este kit da listagem. "+acX.texto, para:[kX.montId], aba:"painel", dados:null, cor:"#DC2626", ts:agora, lidoPor:[]});
      return com(s, {kits:s.kits.filter(function(x){ return x.id!==kX.id; }), kitsExcluidos:[regX].concat(s.kitsExcluidos||[]).slice(0,300), alertas:alX.concat(s.alertas||[]).slice(0,200)}, kX.rev+" saiu da listagem. A Deysiane foi avisada"+(acX.k==="montadora" ? " e a montadora também" : ""));
    }
    // 03/12/2026 (3 de 5 representantes não conseguiam mudar o horário da retirada): troca os horários da listagem (até 2), enquanto nenhum kit do dia foi retirado.
    // A listagem regravada sobe para o servidor pelo mesmo caminho da criação (l_, rep-gravar.js confere o formato HH:MM) e a Montagem vê o horário novo.
    case "LISTAGEM_HORARIO": {
      var lH = s.listagens.find(function(x){ return x.id===a.lid; }), okH = function(h){ return /^\d{2}:\d{2}$/.test(String(h||"")); };
      if(!lH) return s;
      if(lH.fechada || s.kits.some(function(k){ return k.lid===lH.id && k.status==="retirado"; })) return com(s, {}, "Algum kit desta listagem já foi retirado: o horário não muda mais.", "alerta");
      if(!okH(a.horario) || (a.horario2 && !okH(a.horario2))) return com(s, {}, "Escolha um horário válido.", "alerta");
      var h2H = a.horario2 && a.horario2!==a.horario ? a.horario2 : "";
      if(lH.horario===a.horario && (lH.horario2||"")===h2H) return s;
      var txtH = (lH.rep||"A representante").split(" ")[0]+" mudou o horário da retirada de "+tituloDoDia(lH.data)+": "+(lH.horario||"")+(lH.horario2 ? " e "+lH.horario2 : "")+" → "+a.horario+(h2H ? " e "+h2H : "")+".";
      var alH = {id:"AH"+agora, tipo:"listagem_excluida", chave:"listagem_horario:"+lH.id+":"+agora, ref:lH.id, titulo:"Horário da retirada alterado", texto:txtH, para:destinosDe(s, "listagem_excluida"), aba:"painel", dados:null, cor:"#D97706", ts:agora, lidoPor:[]};
      return com(s, {listagens:s.listagens.map(function(x){ return x.id!==lH.id ? x : Object.assign({}, x, {horario:a.horario, horario2:h2H}); }), alertas:[alH].concat(s.alertas||[]).slice(0,200)},
        "Horário da retirada: "+a.horario+(h2H ? " e "+h2H : ""));
    }
    case "FECHAR_MES": {
      if(s.mesFechado) return s;
      var total = s.montadoras.reduce(function(t,m){return t+resumoMontadora(m,s).liquido;},0)
        + BIPADORAS.reduce(function(t,b){return t+resumoBipadora(b,s).liquido;},0);
      return com(s, {mesFechado:agora, historico:[{mes:nomeMes(), total:total, pagoEm:dataPagamento(s.cfg),
        situacao:"Aguardando pagamento"}].concat(s.historico)}, "M\u00eas fechado, pagamento em "+dataPagamento(s.cfg));
    }
    case "CFG": {
      var c = JSON.parse(JSON.stringify(s.cfg));
      if(a.lista) c[a.lista][a.i][a.campo] = a.valor; else c[a.campo] = a.valor;
      return com(s, {cfg:c});
    }
    // Condicionais: a montadora confirma que pegou ao final da montagem; item "só condicional" fica pronto para retirada
    case "PEGAR_COND": {
      k = kitDe(s, a.id); if(!k) return s;
      return com(s, {kits: mapKit(s, a.id, function(x){ return {cond:Object.assign({}, x.cond, {pegas:true, pegasPor:a.por||null, pegasEm:agora}),
        status: x.status==="condicional" ? "bipado" : x.status}; })}, "Condicionais de "+k.rev+" pegas");
    }
    // Check de cada condicional: papel "m" = montadora pegou, "b" = bipadora conferiu ao fechar o kit
    case "COND_CHK": {
      k = kitDe(s, a.id); if(!k) return s;
      return com(s, {kits: mapKit(s, a.id, function(x){
        var c = Object.assign({chkM:{}, chkB:{}}, x.cond), campo = a.papel==="b" ? "chkB" : "chkM", o = Object.assign({}, c[campo]); o[a.num] = !!a.v;
        c[campo] = o;
        if(a.papel!=="b"){ c.pegas = condNums(x).every(function(n){ return o[n]; }); if(c.pegas){ c.pegasPor = a.por||x.montId||null; c.pegasEm = agora; } }
        return {cond:c, status: x.status==="condicional" && c.pegas ? "bipado" : x.status}; })});
    }
    // Condicional não está no kit: vai o pedido para a Deysiane imprimir; ela marca como impressa
    case "COND_FALTA": {
      k = kitDe(s, a.id); if(!k) return s;
      return com(s, {kits: mapKit(s, a.id, function(x){ var f = Object.assign({}, (x.cond||{}).faltas), pc = Object.assign({}, (x.cond||{}).chkP); f[a.num] = {por:a.por||null, em:agora}; pc[a.num] = false;   // 03/12/2026: marcar Falta tira o "conferida" desse número (um estado só)
        return {cond:Object.assign({}, x.cond, {faltas:f, chkP:pc})}; })}, "Pedido para imprimir a condicional "+a.num+" enviado à Deysiane", "atencao");
    }
    // 03/12/2026 (pedido da Marjory: marcou Falta, achou depois e não conseguia mudar): "Reabrir" tira a marca de Falta e volta para "A conferir"; o registro de impressão (se houve) fica
    case "COND_FALTA_DESFAZ": {
      k = kitDe(s, a.id); if(!k) return s;
      return com(s, {kits: mapKit(s, a.id, function(x){ var f = Object.assign({}, (x.cond||{}).faltas); delete f[a.num];
        return {cond:Object.assign({}, x.cond, {faltas:f})}; })}, "Condicional "+a.num+" reaberta: volta para conferir");
    }
    // RESPOSTA DA REPRESENTANTE NO PRIMEIRO CICLO (08/12/2026, direção). a = {id, querKit, compromisso, por, obs}. As duas respostas "sim" = "confirmado": o kit recebe o valor da tabela
    // para a venda mínima com que a revendedora se comprometeu (sugerido([mínimo])) e entra na fila. Qualquer "não" = "recusado": continua bloqueado. Kit já com valor ou fora da fila não muda.
    case "KIT_PRIMEIRO_CICLO": {
      k = kitDe(s, a.id); var pcR = k && k.primeiroCiclo;
      if(!pcR || (pcR.status!=="aguardando" && pcR.status!=="recusado") || k.status!=="semvalor" || typeof a.querKit!=="boolean" || typeof a.compromisso!=="boolean") return s;
      var okR = a.querKit && a.compromisso, porR = a.por || s.usuario || null;
      var respR = {querKit:a.querKit, compromisso:a.compromisso, por:porR, em:agora, obs:String(a.obs || "").slice(0, 300)};
      return com(s, {kits: mapKit(s, a.id, function(x){
        var pc = Object.assign({}, x.primeiroCiclo, {status:okR ? "confirmado" : "recusado", resposta:respR, hist:(x.primeiroCiclo.hist || []).concat([respR]).slice(-20)});
        if(!okR || (x.valor!==null && x.valor!==undefined)) return {primeiroCiclo:pc};
        return {primeiroCiclo:pc, valor:sugerido([pc.minimo], s.cfg), manual:false, defPor:SUPERVISORA.id, defEm:agora, defAuto:true, status:"pendente"}; })},
        okR ? "Primeira venda confirmada pela representante: "+k.rev+" segue para a montagem" : "Representante registrou recusa: montagem de "+k.rev+" continua bloqueada", okR ? undefined : "alerta");
    }
    case "KIT_VENDA_INFORMADA": {
      // 03/12/2026 (Marcus): venda que a revendedora informou à representante (WhatsApp). Grava valor, quem e quando; valor null/0 limpa. Só alimenta a média (maior entre app e informada); não é pagamento.
      k = kitDe(s, a.id); if(!k) return s;
      if(a.valor!==null && !(typeof a.valor==="number" && isFinite(a.valor) && a.valor>0)) return s;   // valor inválido não grava; só null limpa
      var viV = typeof a.valor==="number" && isFinite(a.valor) && a.valor>0 ? Math.round(a.valor*100)/100 : null;
      // vínculo por ID: codRev (revendedora) e lid (listagem = ciclo do kit); hist guarda cada lançamento (valor, quem, quando; null = removida), no máximo 20
      return com(s, {kits: mapKit(s, a.id, function(x){ var por = a.por || s.usuario || null, ant = x.vendaRep && x.vendaRep.hist ? x.vendaRep.hist : (x.vendaRep ? [{valor:x.vendaRep.valor, por:x.vendaRep.por, em:x.vendaRep.em}] : []);
        var hist = ant.concat([{valor:viV, por:por, em:agora}]).slice(-20);
        return {vendaRep: viV===null ? {valor:null, por:por, em:agora, codRev:x.codRev || null, lid:x.lid || null, hist:hist} : {valor:viV, por:por, em:agora, codRev:x.codRev || null, lid:x.lid || null, hist:hist}}; })},
        viV===null ? "Venda informada pela representante removida: "+k.rev : "Venda informada pela representante: "+k.rev);
    }
    case "COND_IMPRESSA": {
      k = kitDe(s, a.id); if(!k) return s;
      return com(s, {kits: mapKit(s, a.id, function(x){ var im = Object.assign({}, (x.cond||{}).impressas); im[a.num] = {por:a.por||null, em:agora};
        return {cond:Object.assign({}, x.cond, {impressas:im})}; })}, "Condicional "+a.num+" impressa");
    }
    // Conferência prévia, antes do item entrar na fila de montagem: quem confere aqui não é a montadora nem a bipadora,
    // é a funcionária de condicionais — por isso um campo (chkP) separado do chkM/chkB, sem mexer no fluxo delas.
    case "COND_CHK_PRE": {
      k = kitDe(s, a.id); if(!k) return s;
      return com(s, {kits: mapKit(s, a.id, function(x){ var p = Object.assign({}, (x.cond||{}).chkP), f = Object.assign({}, (x.cond||{}).faltas); p[a.num] = !!a.v; if(a.v) delete f[a.num];   // 03/12/2026: achou = conferida e a marca de Falta sai (antes a Falta ficava e a tela seguia dizendo "1 falta")
        return {cond:Object.assign({}, x.cond, {chkP:p, faltas:f})}; })});
    }
    // A funcionária de condicionais achou um número que não veio da DevMaster (ou a lista dela estava errada)
    // e digita na mão. Já entra conferida, porque ela só digita o que já está com ela em mãos.
    case "COND_ADD_NUM": {
      k = kitDe(s, a.id); var num = (a.num||"").trim(); if(!k || !num) return s;
      if(condNums(k).indexOf(num)>=0) return com(s, {}, num+" já está na lista dessa revendedora", "atencao");
      return com(s, {kits: mapKit(s, a.id, function(x){
        var c = Object.assign({}, x.cond), p = Object.assign({}, c.chkP), prev = Object.assign({}, c.prev);
        p[num] = true; prev[num] = new Date().toISOString();
        return {cond:Object.assign(c, {nums:(c.nums||[]).concat([num]), chkP:p, prev:prev})}; })}, "Condicional "+num+" adicionada");
    }
    // 16/11/2026 (Marcus: "liga as condicionais da DevMaster" e "o valor do kit vai automático, igual ao interno"): chegam (a) os números das condicionais
    // ABERTAS da revendedora e (b) as até 3 últimas vendas da média (rota /api/condicionais-kits, lib/condicionais-kits.js). Só kit ainda não montado.
    // (a) cond.nums (sem apagar o que a funcionária já digitou) e cond.prev. Acerto + kit com condicional a conferir e cfg.condConferenciaPrevia diferente de false:
    //     vai para "precond"; a funcionária de condicionais confere e libera (LIBERAR_COND).
    // (b) kit.vendas = as vendas da média; valor = média das vendas pela tabela de kit (sugerido(), a mesma do Atendimento Sorelly), sem marcar como manual.
    //     Média acima de cfg.limiteAnaliseVendas NÃO define o valor sozinho (a análise de vendas é obrigatória): fica para a supervisão. Sem venda, fica para a supervisão.
    //     Desliga com cfg.valorAutomatico = false. Kit novo e reposição não entram (valor do setor Kit novo / teto da reposição).
    case "KIT_COND_NUMS": {
      var kCn = kitDe(s, a.kitId); if(!kCn) return s;
      var cdC = kCn.cond || {};
      if(kCn.status!=="semvalor" && kCn.status!=="pendente" && kCn.status!=="precond") return s;   // já começou a montar: não mexe
      // Regra 2 (Marcus, 16/11/2026, papel da DevMaster da Maria Eduarda): entram só as condicionais ANTIGAS, as que voltam no acerto. A condicional NOVA
      // (a do kit que a revendedora vai receber, emitida depois da listagem, com previsão uns 30 dias à frente) NÃO entra em cond.nums: fica em cond.novaDm.
      // Corte: previsão de devolução até (dia da listagem + cfg.condPrevDias, padrão 15). Lara: 094059 (prev 14/11) entra; 097106 (prev 15/12) fica fora.
      var todasC = (a.conds||[]).filter(function(c){ return c && c.numero; });
      // REGRA 3 (Marcus, 03/12/2026: "colocar todas as condicionais em aberto"): vale a regra 2 só como história. Agora TODA condicional aberta da DevMaster entra em cond.nums (sem corte de previsão),
      // e o TIPO de cada uma (Expositor, Encomenda, Reposição, Kit principal, Kit novo) fica em cond.tipo. cond.novaDm não é mais usado (fica vazio). Kit já buscado pela regra 2 é buscado de novo e só ACRESCENTA números (nada que a funcionária marcou ou digitou se perde).
      var tardeC = [], cedoC = todasC;
      var tardeNums = [];
      var fazCond = (!cdC.condBuscaEm && kCn.status!=="precond") || (!!cdC.condBuscaEm && cdC.condRegra!==4 && a.conds!==undefined), fazRegra = false;
      var temMedia = a.media!==undefined && a.media!==null;
      // 07/12/2026 (Marcus: "o valor do kit é automático"): kit ainda SEM valor recebe o valor sempre que a média chega, não só na primeira busca
      // (antes, kit buscado pela regra antiga ficava em "Aguardando valor" para sempre: a busca nova só renovava a base).
      var fazValor = temMedia && (!cdC.valorBuscaEm || (kCn.status==="semvalor" && (kCn.valor===null || kCn.valor===undefined)));
      var fazBase = !!cdC.valorBuscaEm && cdC.mediaRegra!==4 && temMedia && kCn.status==="semvalor";   // kit sem valor com a base antiga (3 vendas): renova só a base
      // 02/12/2026 (Marcus: "Atualizar os 27"): kit com valor AUTOMÁTICO da regra antiga (3 vendas), não manual e ainda não montado passa para a regra de 4 acertos.
      // Antes da ordem, o levantamento só de leitura deu 27 kits com valor diferente (20 sobem, 7 descem, saldo +R$ 25.000,00); os demais só renovam a base.
      // Valor manual, kit já montado e média acima do limite de análise não mudam. O valor anterior fica em cond.valorAntes (e a hora em cond.recalc4Em).
      var fazRecalc = !!cdC.valorBuscaEm && cdC.mediaRegra!==4 && temMedia && kCn.defAuto===true && !kCn.manual && kCn.valor!==null && kCn.valor!==undefined && (kCn.tipoKit==="acerto_kit" || kCn.tipoKit==="acerto_kit_exp") && (s.cfg||{}).valorAutomatico!==false;
      if(fazRecalc) fazBase = true;
      if(!fazCond && !fazRegra && !fazValor && !fazBase) return s;
      var kitC = Object.assign({}, kCn), condC = Object.assign({}, cdC);
      // 02/12/2026 (Marcus: "o cálculo automático do valor do kit deve seguir a mesma regra da ficha"): a MESMA conta da Ficha da revendedora (calculoMediaKit),
      // com a MESMA base (rota /api/media-kit): últimos 4 acertos, venda do app de R$ 500,00 ou mais como o ciclo mais recente (sem repetir acerto fechado), tabela de kit.
      // Vale só para kit ainda sem busca de valor: valor já confirmado, automático antigo ou manual NÃO muda. Antes (16/11/2026): média das 3 últimas vendas.
      if(fazValor || fazBase){
        var calcC = calculoMediaKitComInformada(a.media.acertos, a.media.vendaApp, kCn.vendaRep, s.cfg, a.media.info);   // 03/12/2026: maior entre a venda do app e a informada pela representante
        if(fazValor) condC.valorBuscaEm = agora;
        condC.mediaRegra = 4; condC.mediaN = calcC.n; condC.mediaApp = calcC.app.usado; condC.histIncompleto = calcC.histIncompleto || undefined; condC.mediaFonte = calcC.fonte || undefined;   // 08/12/2026: acertos | app | informada | padrao
        // 08/12/2026 (direção, caso Daiane): sem acerto, sem venda do app e sem venda informada o kit recebe a referência padrão (R$ 6.000,00), em vez de ficar "Valor pendente"
        if(!calcC.n && calcC.fonte==="padrao" && fazValor && (kCn.tipoKit==="acerto_kit" || kCn.tipoKit==="acerto_kit_exp") && (kCn.valor===null || kCn.valor===undefined) && (s.cfg||{}).valorAutomatico!==false && calcC.sugerido>0){
          kitC.valor = calcC.sugerido; kitC.manual = false; kitC.defPor = SUPERVISORA.id; kitC.defEm = agora; kitC.defAuto = true;
          if(kitC.status==="semvalor") kitC.status = "pendente";
        }
        // 08/12/2026 (direção, caso Daiane: R$ 346,00): primeira venda acima de zero e abaixo do mínimo = pendência da representante no kit (uma só por kit; repetir a busca só atualiza a venda).
        // O kit fica "semvalor" (sem valor, montagem bloqueada) até a resposta registrada em KIT_PRIMEIRO_CICLO. Venda que chega ao mínimo antes da resposta = "superado" (segue a regra normal).
        var pcC = kCn.primeiroCiclo;
        if(calcC.fonte==="abaixo-minimo" && calcC.primeiroCiclo && (kCn.tipoKit==="acerto_kit" || kCn.tipoKit==="acerto_kit_exp") && (kCn.valor===null || kCn.valor===undefined)){
          if(!pcC) kitC.primeiroCiclo = Object.assign({}, calcC.primeiroCiclo, {status:"aguardando", criadoEm:agora, codRev:kCn.codRev || null, lid:kCn.lid || null, hist:[]});
          else if(pcC.status==="aguardando" && pcC.vendeu!==calcC.primeiroCiclo.vendeu) kitC.primeiroCiclo = Object.assign({}, pcC, {vendeu:calcC.primeiroCiclo.vendeu, falta:calcC.primeiroCiclo.falta});
        } else if(pcC && pcC.status==="aguardando" && calcC.n>0) kitC.primeiroCiclo = Object.assign({}, pcC, {status:"superado", superadoEm:agora});
        if(primeiroCicloPendente(kitC)){ kitC.valor = kCn.valor; kitC.status = kCn.status; }   // pendente ou recusado: nenhum valor automático
        if(calcC.n && !primeiroCicloPendente(kitC)){
          kitC.vendas = calcC.valores; condC.mediaAuto = Math.round(calcC.media*100)/100;
          // histórico incompleto com menos de 4 acertos: a média pode estar errada; fica para a supervisão
          if(fazValor && !calcC.histIncompleto && (kCn.tipoKit==="acerto_kit" || kCn.tipoKit==="acerto_kit_exp") && (kCn.valor===null || kCn.valor===undefined) && (s.cfg||{}).valorAutomatico!==false){
            // 07/12/2026 (Marcus): média acima do limite de análise (cfg.limiteAnaliseVendas) também recebe o valor da tabela; a análise de vendas vira AVISO
            // para a supervisão (cond.analise), sem travar a montagem. A supervisão continua podendo mudar o valor nas Listagens.
            kitC.valor = calcC.sugerido; kitC.manual = false; kitC.defPor = SUPERVISORA.id; kitC.defEm = agora; kitC.defAuto = true;
            if(calcC.media > s.cfg.limiteAnaliseVendas) condC.analise = {media:Math.round(calcC.media*100)/100, limite:s.cfg.limiteAnaliseVendas, em:agora};
            if(kitC.status==="semvalor") kitC.status = "pendente";
          }
          if(fazRecalc && !calcC.histIncompleto && !(calcC.media > s.cfg.limiteAnaliseVendas) && calcC.sugerido>0 && calcC.sugerido!==kCn.valor){
            condC.valorAntes = kCn.valor; condC.recalc4Em = agora;
            kitC.valor = calcC.sugerido; kitC.manual = false; kitC.defEm = agora; kitC.defAuto = true;
          }
        }
        kitC.cond = condC;
      }
      if(fazCond){
        var jaC = condNums(kCn), prevC = Object.assign({}, cdC.prev), numsC = jaC.slice();
        cedoC.forEach(function(c){ if(numsC.indexOf(c.numero)<0) numsC.push(c.numero); if(!prevC[c.numero] && c.previsao) prevC[c.numero] = c.previsao; });
        var tipoC = Object.assign({}, cdC.tipo); cedoC.forEach(function(c){ if(c.tipo) tipoC[c.numero] = c.tipo; });
        condC.nums = numsC; condC.prev = prevC; condC.tipo = tipoC; condC.condBuscaEm = agora; condC.condDm = cedoC.length; condC.condRegra = 4; condC.novaDm = [];
        kitC.cond = condC;
        var travaC = ((s.cfg||{}).condConferenciaPrevia!==false) && numsC.length>jaC.length && condVisiveisPre(kitC).length>0 && (kCn.tipoKit==="acerto_kit" || kCn.tipoKit==="acerto_kit_exp");
        if(travaC) kitC.status = "precond";
      } else if(fazRegra){
        // kit já buscado pela regra 1: tira só os números que a DevMaster diz serem da condicional NOVA (o que a funcionária digitou à mão fica)
        var fora = {}; tardeNums.forEach(function(n){ fora[n] = 1; });
        var numsR = condNums(kCn).filter(function(n){ return !fora[n]; });
        ["prev", "chkP", "chkM", "chkB", "faltas", "impressas"].forEach(function(cp){ if(condC[cp]){ var o = Object.assign({}, condC[cp]); tardeNums.forEach(function(n){ delete o[n]; }); condC[cp] = o; } });
        condC.nums = numsR; condC.novaDm = tardeNums; condC.condRegra = 2; condC.condDm = cedoC.length;
        kitC.cond = condC;
        if(kitC.status==="precond" && condVisiveisPre(kitC).length===0) kitC.status = (kitC.valor===null || kitC.valor===undefined) ? "semvalor" : "pendente";   // nada mais a conferir: não fica parado
      } else kitC.cond = condC;
      return com(s, {kits:s.kits.map(function(x){ return x.id===a.kitId ? kitC : x; })}, null);
    }
    // Libera pra fila de montagem: só chega até aqui quando as condicionais da revendedora já foram todas conferidas.
    case "LIBERAR_COND": {
      var idsSet = {}; (a.ids||[]).forEach(function(id){ idsSet[id] = true; });
      var revNome = null;
      var novosKits = s.kits.map(function(x){
        if(!idsSet[x.id] || x.status!=="precond") return x;
        revNome = x.rev;
        return Object.assign({}, x, {status: x.valor===null ? "semvalor" : "pendente",
          cond: Object.assign({}, x.cond, {liberadoPor:a.por||null, liberadoEm:agora})});
      });
      return com(s, {kits: novosKits}, (revNome||"Revendedora")+" liberada para a fila de montagem");
    }
    // Retirada pelo celular da bipagem: a bipadora solicita, a representante confirma o recebimento no app dela
    case "SOLICITAR_RET": {
      if(!a.ids || !a.ids.length) return s;
      var lr = s.listagens.find(function(x){return x.id===a.lid;});
      return com(s, {retPend:(s.retPend||[]).filter(function(p){return p.lid!==a.lid;}).concat([{id:"R"+agora, lid:a.lid, ids:a.ids, por:a.por, em:agora}])},
        "Retirada enviada para o app de "+lr.rep+" confirmar");
    }
    case "RESP_RET": {
      var pr = (s.retPend||[]).find(function(p){return p.id===a.id;}); if(!pr) return s;
      var s2 = Object.assign({}, s, {retPend:(s.retPend||[]).filter(function(p){return p.id!==a.id;})});
      if(!a.aceita) return com(s2, {}, "A representante recusou a retirada", "atencao");
      return reducer(s2, {type:"RETIRAR", lid:pr.lid, ids:pr.ids, por:pr.por, app:true});
    }
    // App da revendedora: confirma que recebeu, se as peças conferem e se gostou do kit
    // Representante organiza os atendimentos: horário de cada revendedora
    case "SET_HORA": return com(s, {kits: mapKit(s, a.id, function(){ return {horaAtend:a.hora}; })}, "Atendimento marcado para "+a.hora);
    case "CONF_REV": return com(s, {kits: mapKit(s, a.id, function(){ return {confRev:{recebeu:true, confere:a.confere, gostou:a.gostou, obs:a.obs||"", em:agora}}; })}, "Confirmação da revendedora registrada");
    // Revendedora avalia a representante no fim do acerto: pontualidade, explicou direito, responde o WhatsApp
    case "AVAL_REP": {
      var na = {rep:a.rep, rev:a.rev, kitId:a.kitId||null, data:new Date(agora).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"}), pont:a.pont, expl:a.expl, whats:a.whats, obs:a.obs||""};
      return com(s, {avalRep:[na].concat(s.avalRep||[]), kits: a.kitId ? mapKit(s, a.kitId, function(){ return {avalRepFeita:true}; }) : s.kits}, "Avaliação da representante enviada");
    }
    // Representante recusou a revendedora nova: volta para a Michele direcionar; recusas entram na avaliação e podem bloquear novos envios
    case "RECUSAR_NOVA": {
      var nr = (s.novas||[]).find(function(n){return n.id===a.id;}); if(!nr || !nr.rep) return s;
      var rec2 = [{rep:nr.rep, rev:nr.nome, data:new Date(agora).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"}), iso:new Date(agora).toLocaleDateString("sv-SE",{timeZone:"America/Sao_Paulo"}), motivo:a.motivo||"Recusou pelo app"}].concat(s.recusas||[]);
      var qtdR = rec2.filter(function(x){return x.rep===nr.rep;}).length, bl = Object.assign({}, s.bloqueioNovas);
      var bloqueou = qtdR >= s.cfg.recusasBloqueio && !bl[nr.rep]; if(bloqueou) bl[nr.rep] = true;
      return com(s, {recusas:rec2, bloqueioNovas:bl, novas:s.novas.map(function(n){ return n.id!==a.id ? n : Object.assign({}, n, {status:"aguardando", rep:null, recusadaPor:(n.recusadaPor||[]).concat([nr.rep])}); })},
        nr.rep+" recusou "+nr.nome+(bloqueou ? ": "+qtdR+" recusas, não recebe mais kits novos" : ""), "atencao");
    }
    case "BLOQ_NOVAS": { var b2 = Object.assign({}, s.bloqueioNovas); if(a.v) b2[a.rep] = true; else delete b2[a.rep];
      return com(s, {bloqueioNovas:b2}, a.v ? a.rep+" não recebe mais kits novos" : a.rep+" voltou a receber kits novos"); }
    // Setor Kit novo: direciona a revendedora nova para uma representante ou coloca direto numa listagem
    case "NOVA_DIRECIONAR": return com(s, {novas:(s.novas||[]).map(function(n){ return n.id!==a.id ? n : Object.assign({}, n, {rep:a.rep, status:"direcionada"}); })},
      "Revendedora direcionada para "+a.rep);
    case "NOVA_INCLUIR": {
      var nv = (s.novas||[]).find(function(n){return n.id===a.id;}), ln = s.listagens.find(function(x){return x.id===a.lid;});
      if(!nv || !ln || ln.fechada) return s;
      // 03/12/2026 (Marcus: "unificar"): o kit novo segue a mesma validação das outras portas (vaga, prazo de 2 dias úteis até 07:30, uma listagem por dia).
      // Representante fora do prazo não inclui (só a Deysiane libera). Michele fora do prazo: só com autorização da diretoria, e o kit entra como atrasado.
      var erroNova = validarInclusao(s, ln, {rev:nv.nome, tipoKit:"kit_novo", porRep:a.quem!=="kitnovo", agora:agora});
      if(erroNova) return com(s, {}, erroNova, "alerta");
      var foraNova = passouPrazo(ln, agora, s.cfg);
      if(foraNova && a.quem==="kitnovo" && !a.autorizador) return com(s, {}, "Fora do prazo: precisa da autorização do Marcus ou do Nickolas", "alerta");
      var nk = kit(a.lid, nv.nome, nv.bairro, nv.valor, 0, {nv:0});
      nk.id = "KN"+agora; nk.vendas = []; nk.valor = nv.valor; nk.status = "pendente"; nk.manual = false; nk.defPor = KITNOVO.id; nk.defEm = agora;
      nk.tipoKit = nv.expositor ? "kit_novo_exp" : "kit_novo"; nk.cond = {nums:[], pegas:false, nova:""};
      nk.atrasado = foraNova; nk.autorizadoPor = a.autorizador || null; nk.origemNova = nv.id;
      nk.ordem = s.kits.filter(function(x){return x.lid===a.lid;}).length + 1;
      return com(s, {kits:s.kits.concat([nk]), novas:s.novas.map(function(n){ return n.id!==a.id ? n : Object.assign({}, n, {status:"na listagem", lid:a.lid, rep:ln.rep, autorizadoPor:a.autorizador||null}); })},
        nv.nome+" entrou na listagem de "+ln.rep+(a.autorizador ? " (autorizado por "+nomeDe(a.autorizador)+")" : foraNova ? " como atrasado" : ""));
    }
    // Avaliação da representante no app dela: nota do kit e peças faltando (desconta da bipadora)
    // Avaliação do kit retirado (05/11/2026): uma vez só, só kit retirado. Se o kit já teve a conferência das peças, a falta já está lá (errosBip):
    // a avaliação não conta de novo (resumoBipadora soma aval.faltas + errosBip).
    case "AVALIAR": {
      k = kitDe(s, a.id); if(!k || k.status!=="retirado" || k.aval) return s;
      var nAv = Math.max(1, Math.min(5, Math.round(Number(a.nota)||0)));
      var faltAv = ((s.confBip||{})[k.id]||{}).fim ? 0 : Math.max(0, Math.floor(Number(a.faltas)||0));
      return com(s, {kits: mapKit(s, a.id, function(){ return {aval:{nota:nAv, faltas:faltAv}}; })}, "Avaliação enviada");
    }
    // Representante marca uma remarcação deste kit (antes do acerto): cada remarcação entra na lista com sua própria
    // isenção (motivo justificado, ex.: falecimento na família) — remarcação isenta não pesa multa nem avança a escada.
    case "KIT_REMARCAR": {
      k = kitDe(s, a.id); if(!k) return s;
      // 28/11/2026 (Marcus): a representante informa QUEM causou a ocorrência (domain/ocorrencias-acerto.js). Só a causada pela revendedora pesa multa; o percentual é sempre o do regulamento.
      var isentaR = a.responsavel ? a.responsavel!=="revendedora" : !!a.isenta;
      return com(s, {kits: mapKit(s, a.id, function(x){
          var lista = (x.remarcacoesLista||[]).concat([{em:agora, data:a.data||"", isenta:isentaR, motivo:a.motivo||"", responsavel:a.responsavel || (isentaR ? "" : "revendedora"), prova:!!a.prova, por:a.por||"", origem:"manual"}]), paR = x.preAcerto||{};
          return {remarcacoesLista:lista, remarcacoes:lista.length, preAcerto:Object.assign({}, paR, {editada:true, edicoes:(paR.edicoes||[]).concat([{em:agora, por:a.por||"", campo:"remarcacoes", de:lista.length-1, para:lista.length, justificativa:a.justificativa||a.motivo||"", origem:"manual"}])})}; })},
        "Remarcação registrada para "+k.rev+(isentaR?" (isenta)":""), "atencao");
    }
    // Representante remove uma remarcação lançada por engano (botão X na lista).
    case "KIT_REMARCAR_REMOVER": {
      k = kitDe(s, a.id); if(!k) return s;
      return com(s, {kits: mapKit(s, a.id, function(x){
          var antes = (x.remarcacoesLista||[]).length, lista = (x.remarcacoesLista||[]).filter(function(r,i){ return i!==a.indice; }), paX = x.preAcerto||{}, orig = (x.remarcacoesLista||[])[a.indice];
          // 30/11/2026 (Marcus): excluir da conferência NÃO apaga o registro original: ele vai para preAcerto.removidas, com quem, quando e por quê.
          return {remarcacoesLista:lista, remarcacoes:lista.length, preAcerto:Object.assign({}, paX, {editada:true, removidas:(paX.removidas||[]).concat(orig ? [Object.assign({}, orig, {removidaEm:agora, removidaPor:a.por||"", justificativa:a.justificativa||""})] : []), edicoes:(paX.edicoes||[]).concat([{em:agora, por:a.por||"", campo:"remarcacoes", de:antes, para:lista.length, justificativa:a.justificativa||"", origem:"manual"}])})}; })},
        "Remarcação removida");
    }
    // Corrige uma ocorrência (também as achadas pelo sistema): o original fica guardado em `original` e a correção entra no histórico com justificativa.
    case "KIT_REMARCAR_EDITAR": {
      k = kitDe(s, a.id); if(!k) return s;
      return com(s, {kits: mapKit(s, a.id, function(x){
          var lista = (x.remarcacoesLista||[]).slice(), o = lista[a.indice], paE = x.preAcerto||{};
          if(!o) return {};
          var resp = a.responsavel || o.responsavel || "revendedora", isn = resp!=="revendedora";
          lista[a.indice] = Object.assign({}, o, {original:o.original || {isenta:o.isenta, motivo:o.motivo||"", responsavel:o.responsavel||"", data:o.data||"", auto:!!o.auto}, data:a.data!=null ? a.data : (o.data||""), responsavel:resp, isenta:isn, motivo:isn ? (a.motivo||"") : "", prova:!!a.prova, corrigidaEm:agora});
          return {remarcacoesLista:lista, preAcerto:Object.assign({}, paE, {editada:true, edicoes:(paE.edicoes||[]).concat([{em:agora, por:a.por||"", campo:"remarcacao", indice:a.indice, de:o.isenta ? "isenta" : "com multa", para:isn ? "isenta" : "com multa", justificativa:a.justificativa||"", origem:"manual"}])})}; })},
        "Remarcação corrigida");
    }
    // Pré-acerto (02/11/2026, Marcus): a representante preenche ANTES do acerto os dias de atraso (as remarcações já ficam em remarcacoesLista). No acerto os dois chegam travados.
    case "KIT_PRE_ACERTO": {
      k = kitDe(s, a.id); if(!k) return s;
      // 28/11/2026 (Marcus): a PRIMEIRA data prevista fica guardada (primeiraData) e não é apagada por correção nem por mudança de data na DevMaster.
      // Corrigir a data ou os dias, ou salvar dias diferentes da contagem do sistema, gera linha no histórico: antes (de), depois (para), justificativa, quem (por), quando (em) e origem.
      return com(s, {kits: mapKit(s, a.id, function(x){ var pa = x.preAcerto||{}, dias = Math.max(0, Math.min(99, Math.floor(a.atrasoDias||0))), ed = (pa.edicoes||[]).slice(), og = a.origem==="automatico" ? "automatico" : "manual";
          var linha = function(campo, de, para){ ed.push({em:agora, por:a.por||"", campo:campo, de:de, para:para, justificativa:a.justificativa||"", origem:og}); };
          if(a.dataOriginal && pa.dataOriginal && a.dataOriginal!==pa.dataOriginal) linha("dataOriginal", pa.dataOriginal, a.dataOriginal);
          if(pa.conferido && (pa.atrasoDias||0)!==dias) linha("atraso", pa.atrasoDias||0, dias);
          else if(!pa.conferido && a.diasCalculados!=null && a.diasCalculados!==dias) linha("atraso", a.diasCalculados, dias);
          return {preAcerto:Object.assign({}, pa, {atrasoDias:dias, em:agora, dataOriginal:a.dataOriginal || pa.dataOriginal || null, primeiraData:pa.primeiraData || a.dataOriginal || null, origem:og, conferido:true, confirmada:true, por:a.por || pa.por || "", edicoes:ed})}; })},
        "Pré-acerto salvo para "+k.rev);
    }
    // PENALIDADES COMO SUGESTÃO (05/12/2026, Marcus: pré-acerto simples; domain/pre-acerto-sugestao.js). a.estado = {itens, historico}. Só confirmada ou editada entra na conta: o atraso vira preAcerto.atrasoDias e a remarcação vira
    // a quantidade de remarcações com multa em remarcacoesLista (as isentas e as lançadas à mão ficam como estão). a.confirmar = "Iniciar acerto" (marca o pré-acerto como conferido).
    // Sugestão pendente vale zero. Nada aqui mexe em pagamentos, garantia ou peças.
    case "KIT_PENALIDADES": {
      k = kitDe(s, a.id); if(!k) return s;
      return com(s, {kits: mapKit(s, a.id, function(x){
          var ap = aplicadasParaConta(a.estado), pa = x.preAcerto||{}, base = (x.remarcacoesLista||[]).filter(function(r0){ return r0.isenta || !r0.auto; }), n;
          for(n=0; n<Math.min(20, ap.vez); n++) base.push({em:agora, isenta:false, motivo:"", auto:true, sugestao:true});
          return {penalidades:a.estado, remarcacoesLista:base, remarcacoes:base.length,
            preAcerto:Object.assign({}, pa, {atrasoDias:Math.max(0, Math.min(99, Math.floor(ap.atrasoDias||0))), em:agora, origem:"sugestao", por:a.por || pa.por || "", confirmada:a.confirmar ? true : !!pa.confirmada, conferido:a.confirmar ? true : !!pa.conferido})}; })},
        a.confirmar ? "Pré-acerto de "+k.rev+" confirmado" : "");
    }
    // MULTA SOBRE O VALOR PENDENTE ANTES DE FINALIZAR (04/12/2026, multas livres): fica no KIT (sincroniza como as remarcações e o atraso) e a calculadora lê dali (form.multaEdit). valor null = volta ao cálculo automático.
    case "KIT_MULTA_VALOR": {
      k = kitDe(s, a.id); if(!k) return s;
      // 07/12/2026 (Marcus: "Sim, tirar"): multa sem justificativa; quem e quando continuam na edição
      var edKM = a.valor==null ? null : {valor:Math.max(0, Math.round((Number(a.valor)||0)*100)/100), anterior:Math.round((Number(a.anterior)||0)*100)/100, por:a.por||"", em:new Date(agora).toISOString(), justificativa:String(a.justificativa||"").trim()};
      return com(s, {kits: mapKit(s, a.id, function(x){ var paM = x.preAcerto||{};
          return {multaEdit:edKM, preAcerto:Object.assign({}, paM, {edicoes:(paM.edicoes||[]).concat([{em:agora, por:a.por||"", campo:"multa_pendente", de:BK(a.anterior||0), para:BK(edKM ? edKM.valor : (a.auto||0)), justificativa:String(a.justificativa||"").trim(), origem:"manual"}])})}; })},
        edKM ? "Multa de "+k.rev+" ajustada para "+BK(edKM.valor) : "Multa de "+k.rev+" voltou ao cálculo automático");
    }
    // MULTAS AUTOMÁTICAS (26/11/2026, Marcus): o sistema calcula o atraso e as remarcações (rota /api/representante/multas) e grava aqui; a representante só confirma.
    // Zerar dias ou remarcações fica escondido (toque duplo) e cada edição é anotada em preAcerto.edicoes (quem, quando, de, para) para a tela de análise de depois.
    case "KIT_MULTAS": {
      k = kitDe(s, a.id); if(!k) return s;
      return com(s, {kits: mapKit(s, a.id, function(x){
          var cob = Math.max(0, Math.min(20, Math.floor(a.cobraveis||0))), isn = Math.max(0, Math.min(20, Math.floor(a.isentas||0))), lista = [], n;
          for(n=0; n<cob; n++) lista.push({em:agora, isenta:false, motivo:"", auto:true});
          for(n=0; n<isn; n++) lista.push({em:agora, isenta:true, motivo:"Autorizada", auto:true});
          var pa = x.preAcerto||{};
          // RESTAURAR (04/12/2026, multas livres): volta ao que o sistema calculou (a.auto) e tira a marca de "editada"; a mudança fica no histórico (edicao) com justificativa.
          return {remarcacoesLista:lista, remarcacoes:lista.length, preAcerto:{atrasoDias:Math.max(0, Math.min(99, Math.floor(a.atrasoDias||0))), em:agora, auto:a.auto||pa.auto||null, confirmada:!!a.confirmada, conferido:!!a.restaurar && (!!pa.conferido || !!a.confirmada), editada:a.restaurar ? false : (!!a.editada || !!pa.editada),
            primeiraData:pa.primeiraData || (a.auto && a.auto.referencia) || null, origem:"automatico",   // 28/11/2026: a primeira data de referência fica guardada; mudança de data depois não a apaga
            edicoes:(pa.edicoes||[]).concat(a.edicao ? [Object.assign({em:agora, por:a.por||""}, a.edicao)] : [])}}; })},
        a.edicao ? "Multa editada em "+k.rev : "");
    }
    // MULTA SOBRE O VALOR PENDENTE DE UM ACERTO JÁ FINALIZADO (04/12/2026, multas livres): valor = novo valor em R$ (0 retira), null = volta ao cálculo automático. Vira ajuste financeiro no registro (domain/multas-livres.js).
    // Antes de finalizar, a mesma mudança fica em form.multaEdit da calculadora (tela), sem passar por aqui.
    case "ACERTO_MULTA_VALOR": {
      k = kitDe(s, a.id); if(!k) return s;   // 07/12/2026 (Marcus): multa sem justificativa; quem e quando ficam no ajuste
      var edM = a.valor==null ? null : {valor:Math.max(0, Math.round((Number(a.valor)||0)*100)/100), por:a.por||"", em:new Date(agora).toISOString(), justificativa:String(a.justificativa||"").trim()};
      return ajustaAcertoDaMulta(s, a, edM, a.valor==null ? "restaurar" : edM.valor>0 ? "multa_valor" : "multa_retirada") || com(s, {}, "Não achei o acerto finalizado deste kit para ajustar a multa", "alerta");
    }
    // Fecha o acerto de um kit de revenda normal: calcula comissão/brinde pela regra carimbada no kit e grava no consolidado.
    case "ACERTO_REGISTRAR": {
      k = kitDe(s, a.id); if(!k) return s;
      if(k.status==="acertado" && (s.acertosConsignado||[]).some(function(r0){ return r0.kitId===k.id && r0.tipo==="acerto"; })) return s;   // dois toques em "Finalizar acerto" não geram dois registros nem comissão em dobro
      // 07/12/2026 (diretoria, reabertura por 60 minutos): acerto reaberto pela representante é finalizado com o MESMO código (o servidor guardou em kit.acertoReaberto). O que ele tinha abatido de dívida antiga
      // e os links que ele tinha usado saem antes da conta nova, para nada contar duas vezes (o servidor já desfez o mesmo ao reabrir; aqui vale para a cópia da tela).
      var reabA = k.acertoReaberto && k.acertoReaberto.id ? k.acertoReaberto : null;
      if(reabA) s = Object.assign({}, s, {acertosConsignado:tirarAbatimentosDoAcerto(s.acertosConsignado, reabA.id), lp:liberarLinksDoAcerto(s.lp, reabA.id, agora, k.rev)});
      var cfA = conflitosDeAtendimento(s.acertosConsignado, k.id, a.pagamentos, a.condicionaisSelecionadas);   // 01/12/2026: pagamento ou condicional que já está no acerto de OUTRA revendedora (rascunho misturado): não registra
      if(cfA.ha) return com(s, {}, "Este acerto traz "+(cfA.pids.length ? "um pagamento" : "uma condicional")+" que já está no acerto de outra revendedora. Saia do atendimento, abra de novo e confira os pagamentos e as condicionais antes de finalizar.", "alerta");
      // 07/12/2026 (Marcus, regularização da Manuelly): só a regularização da direção (a.regularizacao com autorizadoPor e motivo; a tela nunca manda) registra sem o comprovante. O pagamento fica "informado": nada é confirmado.
      var regSemComp = !!(a.regularizacao && a.regularizacao.semComprovante && a.regularizacao.autorizadoPor && a.regularizacao.motivo);
      // 10/12/2026 (caso Jessica Castro; restaurado em 15/12/2026, tinha saído na v0.21.538): Pix juntado (juntadoA) usa o comprovante do Pix único; só trava se o Pix único também estiver sem arquivo
      if(!regSemComp && (a.pagamentos||[]).some(function(p){ return p.pid && !p.anexo && !(p.juntadoA && (a.pagamentos||[]).some(function(q){ return q.pid===p.juntadoA && q.anexo; })); })) return com(s, {}, "Anexe o comprovante de cada pagamento antes de finalizar o acerto", "alerta");   // comprovante obrigatório (Lucas, 25/11/2026)
      var versaoK0 = versaoDoKit(s, k); if(!versaoK0) return s;
      var modK = a.modalidade || modalidadeDe(s, k.rev), versaoK = versaoEfetiva(versaoK0, modK, comissaoEspecialDe(s, k.rev));   // comissão especial da revendedora (09/11/2026)
      var abK = abaterDividas(s, k.rev, a.pagamentos, null);
      // DÍVIDA MANUAL deste acerto (30/11/2026): só vale sem dívida registrada; o que ela pagou para essa dívida sai do total pago do acerto (abatidoDivida) e a sobra vira dívida anterior do acerto seguinte.
      var manK = a.formSnapshot && a.formSnapshot.dividaManual && a.formSnapshot.dividaManual.valor>0 ? a.formSnapshot.dividaManual : null, semDivReg = dividasAnteriores(s.acertosConsignado, k.rev).length===0;
      var manAbat = 0;
      // CÁLCULO ÚNICO (Marcus, 28/11/2026): o registro sai da mesma conta da tela (contaDoRegistro = derivarAcerto finalizado, com o formulário do acerto). Sem formulário (chamada antiga), vale a conta de antes.
      var ctK = a.formSnapshot ? contaDoRegistro({versaoBase:versaoK0, modalidade:modK, especial:comissaoEspecialDe(s, k.rev), vez:vezCobravel(k.remarcacoesLista), form:Object.assign({}, a.formSnapshot, {kitApoio:null}), condicionais:[], autoPecas:true, novaChanceUsada:novaChanceUsada(s.acertosConsignado, k.rev),
        dividaSoExplicita:true, dividaAnterior:a.dividaExemplo!=null ? a.dividaExemplo : dividasAnteriores(s.acertosConsignado, k.rev).reduce(function(t, x){ return t+x.falta; }, 0)}) : null;   // 07/12/2026: a dívida anterior só recebe o pagamento lançado para ela (bloco Dívida anterior); dividaExemplo = só o exemplo fictício
      if(ctK && ctK.bloqueio) return com(s, {}, ctK.bloqueio, "alerta");   // 28/11/2026: brinde escolhido sem direito não fecha o acerto (a tela já trava; aqui é a última conferência antes de gravar)
      if(manK && semDivReg && ctK && ctK.memoria) manAbat = Math.min(Math.round(manK.valor*100)/100, Math.max(0, Number(ctK.memoria.abateDivida)||0));
      var vUsoK = ctK && ctK.versao ? ctK.versao : versaoK;   // versão realmente aplicada (a da DATA do acerto: condições de 28/11/2026 valem para os próximos acertos, não só para kits novos)
      var res = ctK ? ctK.res : calcularAcerto({vendaBruta:a.vendaBruta, devolvida:a.devolvida||0, garantia:a.garantia||0, vez:vezCobravel(k.remarcacoesLista),
        valorPago:(a.valorPago||0) > abK.pago+0.009 ? a.valorPago : Math.max(0, (a.valorPago||0)-abK.total), atrasoDias:(modK==="prata" || versaoK.novas) ? (a.atrasoDias||0) : 0, diasQuitacao:a.diasQuitacao||0}, versaoK);
      // Revendedora recusou negociar o que faltava: sem brinde de jeito nenhum, vira nota promissória (executada em 48h úteis).
      if(a.recusouNegociar) res = Object.assign({}, res, {brindeNormal:0, brindeSelect:0, fatorPagamento:0});
      var registro = Object.assign({id:reabA ? reabA.id : "AC"+agora, kitId:k.id, rev:k.rev, rep:(function(){ var l = s.listagens.find(function(x){return x.id===k.lid;}); return l?l.rep:null; })(),
        tipo:"acerto", tipoKit:k.tipoKit||"acerto_kit", data:isoDia(new Date(agora)), regrasVersaoId:vUsoK.id, regrasCondicoes:vUsoK.condicoes||1, modalidade:modK, atrasoDias:a.atrasoDias||0, diasQuitacao:a.diasQuitacao||0, abatidoDivida:Math.round((abK.total+manAbat)*100)/100, dividaManual:manK && semDivReg ? {valor:Math.round(manK.valor*100)/100, ref:manK.ref||"", obs:manK.obs||"", por:manK.por||"", em:manK.em||agora, pago:manAbat, pagamentos:[]} : null, regrasNovas:vUsoK.novas ? copiaNovas(vUsoK.novas) : null, hora:new Date(agora).toTimeString().slice(0,5), vendaBruta:a.vendaBruta, garantia:a.garantia||0, pecasCond:a.pecasCond||0,
        reagendamentos:(k.remarcacoesLista||[]).length, remarcacoes:(k.remarcacoesLista||[]).slice(), formSnapshot:a.formSnapshot||null, motivoVendaBaixa:a.motivoVendaBaixa||"", recebimento:null,
        vendaDigitada:a.vendaDigitada!=null ? a.vendaDigitada : a.vendaBruta, trocas:a.trocas||[], tagsDanificadas:a.tagsDanificadas||0, tagsValor:a.tagsValor||0,
        pecasVendidas:a.pecasVendidas||null, pecasBrinde:a.pecasBrinde||null, pecasTrocas:a.pecasTrocas||null,
        pecasADevolver:a.pecasADevolver!=null?a.pecasADevolver:null, condicionaisSelecionadas:a.condicionaisSelecionadas||[],
        pagamentos:a.pagamentos||[], acordo:a.acordo||null, recusouNegociar:!!a.recusouNegociar,
        brindesLancados:ctK && ctK.brindeBloqueado ? [] : (a.brindesLancados||[]), excedenteBrinde:ctK ? ctK.excedenteBrinde : (a.excedenteBrinde||0), contaUnica:!!ctK, totalAPagar:ctK ? ctK.totalAPagar : null, cobrancasAParte:ctK ? ctK.cobrancasAParte : null,
        memoria:ctK ? ctK.memoria : null, garantiaUsada:ctK ? ctK.garantiaUsada : null, creditoGarantiaSobra:ctK ? ctK.garantiaSobra : 0, creditosGarantiaUsados:Array.isArray(a.creditosGarantiaUsados) ? a.creditosGarantiaUsados.slice(0, 50) : [],novaChance:!!(ctK && ctK.novaChance), kitApoio:a.kitApoio||null, semAssinatura:a.semAssinatura||null,
        pecasProxCodigos:a.pecasProxCodigos||[], pecasProxValores:Array.isArray(a.pecasProxValores) ? a.pecasProxValores.slice(0, 100) : [], pecasProxLiberadas:ctK && ctK.memoria && ctK.memoria.pecasProximoMes!=null ? ctK.memoria.pecasProximoMes : (a.pecasProxLiberadas||0), kitNovoOk:!!a.kitNovoOk, expositoresMarcados:a.expositoresMarcados||[],   // 07/12/2026: a quantidade liberada vem da conta oficial (teto de 100)
        assinatura:a.assinatura||null, regrasLidas:!!a.regrasLidas}, res);
      registro = limitarPecasProx(registro);
      registro = Object.assign({}, registro, {comissaoRepPct:pctRepNoAcerto(s, registro.rep, registro.repCod)});   // 07/12/2026: % da representante vigente no acerto (Configurador); mudança futura não mexe neste acerto
      var lpU1 = usarLinksNoAcerto(s.lp, a.pagamentos, registro.id, agoraSPLp(), k.rev);   // links de pagamento usados como pagamento ficam marcados (não descontam duas vezes)
      // Venda do app só entra na média quando é de R$ 500 ou mais (Marcus, 04/11/2026): abaixo disso a revendedora pode ter marcado só uma venda ou outra.
      var vendaAppOk = (a.vendaBruta||0) >= (s.cfg.minVendaApp||0) && (a.vendaBruta||0) > 0;
      return com(s, {kits: mapKit(s, a.id, function(k1){ var o = {acerto:res, status:"acertado", acertoAssinado:!!a.assinatura}; if(k1.acertoReaberto) o.acertoReaberto = null; if(vendaAppOk) o.vendas = [a.vendaBruta].concat((k1.vendas||[]).slice(1)); return o; }),
        acertosConsignado:[registro].concat(aplicarAbatimento(s.acertosConsignado||[], abK, (a.pagamentos||[])[0], registro.id, agora)), lp:lpU1 || s.lp, perfisRev:a.kitNovoOk ? carimboEntrega(s, k.rev) : s.perfisRev},
        "Acerto de "+k.rev+" registrado: "+BK(res.valorAcerto)+" (comissão "+BK(res.comissao)+")");
    }
    // Consolidado das representantes: o setor de agendamento confere o dinheiro e dá o OK de recebimento (libera a comissão)
    // pagamentos dos acertos das representantes (vêm da calculadora de acertos) viram pedidos de pagamento no grupo Financeiro Representantes
    case "FIN_REP_SYNC": {
      var lfsR = s.lancFin || [], idsR = {}, acR = {}; lfsR.forEach(function(x){ idsR[x.id] = 1; if(x && x.repAcertoId) acR[x.repAcertoId] = 1; }); var novosR = [], vincR = {};   // acR (18/12/2026): acerto já ligado a um lançamento não ganha cópia LFR_<acerto>
      (s.acertosConsignado || []).forEach(function(r){
        if(r.origem==="interno" || r.manual || r.tipo!=="acerto" || idsR["LFR_"+r.id] || acR[r.id] || r.demo || r._apagado || r.teste19 || /^ACD[0-9]+$/.test(String(r.id))) return;   // 06/12/2026: demonstração, teste e acerto apagado nunca viram lançamento financeiro
        if(idsR[idPedidoRep(r.kitId)]){ vincR[idPedidoRep(r.kitId)] = r.id; return; }   // a representante já pediu as contas pelo app: é o MESMO lançamento, só liga ao acerto
        var ps = (r.pagamentos || []).map(function(p, i){ return {p:p, i:i}; }).filter(function(x){ return ["pix","link","credito","debito"].indexOf(x.p.forma)>=0 && x.p.valor>0; }); if(!ps.length) return;
        var ok = function(i){ return !!(r.fin && r.fin[i]); };
        novosR.push({id:"LFR_"+r.id, origem:"rep", repAcertoId:r.id, nomeOrigem:r.rev, vendaAcerto:{vendas:Number(r.vendaBruta)||0, aPagar:Math.round((r.pagamentos||[]).reduce(function(t, p){ return t+(Number(p.valor)||0); }, 0)*100)/100, fonte:"acerto", acertoId:r.id}, nome:nomePropio(r.rev), por:r.rep, enviadoTs:Date.parse(r.data+"T"+(r.hora||"12:00")+":00") || agora, conferido:ps.every(function(x){ return ok(x.i); }), etapaComprovantes:true, finalizado:true,
          linhas:ps.map(function(x){ return {tipo:"pagamento", forma:x.p.forma, valor:x.p.valor, isento:false, enviada:true, partes:[{descricao:x.p.descricao||"", valor:x.p.valor, comprovante:null, ok:ok(x.i)}]}; })});
      });
      var comVinc = lfsR.map(function(x){ return vincR[x.id] && x.repAcertoId!==vincR[x.id] ? Object.assign({}, x, {repAcertoId:vincR[x.id]}) : x; }), mudVinc = comVinc.some(function(x, i){ return x!==lfsR[i]; });
      return novosR.length || mudVinc ? sincContasRep(com(s, {lancFin:novosR.concat(comVinc)})) : sincContasRep(s);
    }
    case "INT_AVALIAR": return com(s, {internos:(s.internos||[]).map(function(x){ return x.id!==a.id ? x : Object.assign({}, x, {avaliacao:{nota:a.nota, erros:a.erros||0, em:agora}}); })}, "Avaliação do atendimento registrada");
    case "DIN_ETAPA": {
      var fxD = JSON.parse(JSON.stringify(s.dinheiroFluxo||{})), itD = fxD[a.id] = fxD[a.id] || {}, tsD = new Date(agora).toISOString();
      itD["e"+a.etapa] = {por:a.por, ts:tsD, valor:a.valor};
      var patchD = {dinheiroFluxo:fxD};
      if(a.etapa===1 && a.id.charAt(0)==="R"){ var ridD = a.id.slice(1); patchD.acertosConsignado = (s.acertosConsignado||[]).map(function(r){ if(r.id!==ridD) return r; var recD = Object.assign({}, r.recebimento||{}); recD.din = {ok:true, contado:a.valor, ts:tsD, por:a.por}; return Object.assign({}, r, {recebimento:recD}); }); }
      return com(s, patchD, a.etapa===1 ? "Dinheiro recebido pelo agendamento" : "Dinheiro recebido pelo financeiro");
    }
    // ACERTO LANÇADO À MÃO (28/12/2026, Marcus): representantes que não usam o admin das representantes. Regras em domain/acerto-manual.js; o servidor repete em src/server/trava-manual.js.
    case "ACERTO_MANUAL_SALVAR": {
      if(GRUPOS_MANUAL.indexOf(grupoDe(s.usuario))<0) return com(s, {}, "Só o Agendamento, o Financeiro e a supervisão lançam acerto manual", "alerta");
      var antM = a.id ? (s.acertosConsignado||[]).find(function(r){ return r.id===a.id && r.manual; }) : null; if(a.id && !antM) return s;
      if(antM && temOkFinanceiro(antM)) return com(s, {}, "O Financeiro já deu o OK. Desfaça o OK em Comissões antes de corrigir", "alerta");
      var fxM = faltasDoManual(a.f, isoDia(new Date(agora))); if(fxM.length) return com(s, {}, fxM[0], "alerta");
      var rpM = repetidoDoManual(s.acertosConsignado, a.f, a.id); if(rpM && (rpM.bloqueia || !a.ciente)) return com(s, {}, rpM.txt, "alerta");
      var nvM = registroManual(s, a.f, {id:s.usuario, nome:nomeDe(s.usuario)}, agora, antM); if(!antM && (s.acertosConsignado||[]).some(function(r){ return r.id===nvM.id; })) return s;   // dois cliques no mesmo instante
      return com(s, {acertosConsignado:antM ? s.acertosConsignado.map(function(r){ return r.id===a.id ? nvM : r; }) : [nvM].concat(s.acertosConsignado||[])}, (antM ? "Lançamento corrigido: " : "Lançado: ")+nvM.rev);
    }
    case "ACERTO_MANUAL_EXCLUIR": {
      if(GRUPOS_MANUAL.indexOf(grupoDe(s.usuario))<0) return s;
      return com(s, {acertosConsignado:(s.acertosConsignado||[]).map(function(r){ if(r.id!==a.id || !r.manual || temOkFinanceiro(r)) return r;
        return Object.assign({}, r, {tipo:"manual_excluido", cancelado:{por:nomeDe(s.usuario), porId:s.usuario, em:new Date(agora).toISOString()}, manual:Object.assign({}, r.manual, {hist:(r.manual.hist||[]).concat([{em:new Date(agora).toISOString(), por:nomeDe(s.usuario), porId:s.usuario, mudou:[["Lançamento", "Ativo", "Excluído"]]}])})}); })}, "Lançamento excluído");   // sai de todas as contas e telas; o registro fica guardado com quem excluiu
    }
    case "CONSREP_RECEBER": {
      return aplicaFila(com(s, {acertosConsignado:(s.acertosConsignado||[]).map(function(r){
        if(r.id!==a.id) return r;
        var atual = r.recebimento || {};
        var novo = Object.assign({}, atual, a.patch||{});
        if(a.patch && a.patch.ok===true && !atual.ok) novo.em = new Date(agora).toISOString();
        // 22/12/2026 (fluxo de responsabilidades): toda conclusão, volta e vínculo entra no histórico com quem fez; o mesmo registro protege contra cópia velha (servidor)
        var evR = function(k, ac, mais){ novo = comEvento(novo, Object.assign({ts:new Date(agora).toISOString(), k:k, a:ac, porId:s.usuario, por:nomeDe(s.usuario)}, mais||{})); };
        if(a.patch && a.patch.ok===true && !atual.ok){ novo = encerrarPosse(novo, "conf"); evR("conf", "concluiu"); }
        else if(a.patch && a.patch.ok===false && atual.ok) evR("conf", "desfez");
        else if(a.patch && "condNova" in a.patch) evR("prox", a.patch.condNova ? "vinculou" : "desfez", {cod:(a.patch.condNova || atual.condNova || {}).numero || ""});
        else novo = tocar(novo, s.usuario, new Date(agora).toISOString());
        if(a.patch && a.patch.ok===false){ novo.em = null; }   // 01/12/2026 (Marcus): as 3 etapas do Controle do atendimento são independentes; desfazer a conferência não apaga a bipagem
        return Object.assign({}, r, {recebimento:novo});
      })}, null));   // sem aviso ao terminar a conferência (Marcus, 27/11/2026)
    }
    // Retorno bipado: quem bipa (marcado no Configurador geral) dá o OK em cada acerto que o agendamento já recebeu. a.desfazer tira o OK.
    // 01/12/2026 (Marcus): a bipagem não exige mais a conferência pronta (etapas independentes) e um 2º clique não troca quem bipou nem a hora.
    case "RETORNO_BIPAR": {
      return aplicaFila(com(s, {acertosConsignado:(s.acertosConsignado||[]).map(function(r){
        if(r.id!==a.id) return r;
        var rcB = r.recebimento || {};
        if(!a.desfazer && rcB.bip) return r;
        if(!a.desfazer && proxMesPendente(r, conciliacaoDe(r.id)).pendente) return r;   // 22/12/2026: Próximo mês pendente não deixa concluir a bipagem (a tela mostra o motivo; o servidor também recusa)
        // 22/12/2026: concluir limpa o "em andamento"; desfazer limpa a conclusão e o andamento
        return Object.assign({}, r, {recebimento:comEvento(encerrarPosse(Object.assign({}, rcB, {bip:a.desfazer ? null : {por:a.por, porId:a.porId||null, ts:agora}, bipIni:null}), "bip"), {ts:new Date(agora).toISOString(), k:"bip", a:a.desfazer ? "desfez" : "concluiu", porId:a.porId!=null ? a.porId : s.usuario, por:a.por || nomeDe(s.usuario)})});
      })}, a.desfazer ? null : "Retorno bipado por "+a.por));
    }
    // Início da bipagem (22/12/2026, Marcus): só registra quem começou e quando (recebimento.bipIni). Não conclui o retorno e não sai da fila. Um 2º clique não troca quem começou.
    case "RETORNO_BIPAR_INICIAR": {
      return aplicaFila(com(s, {acertosConsignado:(s.acertosConsignado||[]).map(function(r){
        if(r.id!==a.id) return r;
        var rcI = r.recebimento || {};
        if(rcI.bip || rcI.bipIni) return r;
        var xI = acaoEtapa(rcI, {k:"bip", a:"iniciou", porId:a.porId||null, por:a.por, ts:new Date(agora).toISOString()});
        return xI.erro ? r : Object.assign({}, r, {recebimento:xI.rec});
      })}, "Bipagem iniciada por "+a.por));
    }
    // FLUXO DE RESPONSABILIDADES (22/12/2026, Marcus): iniciar, pausar, assumir, retomar, transferir e receber o kit. As regras moram em domain/fluxo-acerto.js (as mesmas do servidor); ação que não pode não muda nada.
    case "FLUXO_ETAPA": {
      var msgF = "", listaF = (s.acertosConsignado||[]).map(function(r){
        if(r.id!==a.id) return r;
        var xF = acaoEtapa(r.recebimento || {}, {k:a.k, a:a.a, porId:s.usuario, por:nomeDe(s.usuario), ts:new Date(agora).toISOString(), sup:supervisionaFluxo(s.usuario), paraId:a.paraId, para:a.para, motivo:a.motivo});
        if(xF.erro){ msgF = xF.erro; return r; }
        return Object.assign({}, r, {recebimento:xF.rec}); });
      return msgF ? com(s, {}, msgF) : aplicaFila(com(s, {acertosConsignado:listaF}, a.msg || null));
    }
    // conferência manual de UMA unidade (a.ch = "<aba>|<CÓDIGO>|<n>"); desmarcar tira a marca e fica no histórico
    case "FLUXO_PECA": {
      return com(s, {acertosConsignado:(s.acertosConsignado||[]).map(function(r){
        if(r.id!==a.id) return r;
        var rcP = r.recebimento || {}, chs = Object.assign({}, rcP.checks || {}), tsP = new Date(agora).toISOString(), velhas = rcP.pecasOk, codP = String(a.ch).split("|")[1];
        if(a.on) chs[a.ch] = {porId:s.usuario, por:nomeDe(s.usuario), ts:tsP}; else { delete chs[a.ch]; if(velhas && velhas[codP]){ velhas = Object.assign({}, velhas); delete velhas[codP]; } }
        return Object.assign({}, r, {recebimento:comEvento(tocar(Object.assign({}, rcP, {checks:chs}, velhas!==rcP.pecasOk ? {pecasOk:velhas} : {}), s.usuario, tsP), {ts:tsP, k:"pecas", a:a.on ? "conferiu" : "desmarcou", porId:s.usuario, por:nomeDe(s.usuario), cod:a.ch})});
      })});
    }
    case "FLUXO_PECAS_FIM": {
      return com(s, {acertosConsignado:(s.acertosConsignado||[]).map(function(r){
        if(r.id!==a.id) return r;
        var tsQ = new Date(agora).toISOString();
        return Object.assign({}, r, {recebimento:comEvento(Object.assign({}, r.recebimento || {}, {pecasFim:a.desfazer ? null : {ts:tsQ, porId:s.usuario, por:nomeDe(s.usuario), resumo:a.resumo || null}}), {ts:tsQ, k:"pecas", a:a.desfazer ? "desfez" : "concluiu", porId:s.usuario, por:nomeDe(s.usuario)})});
      })}, a.desfazer ? null : "Conferência das peças terminada");
    }
    // saiu da ficha com o Próximo mês pendente: a justificativa fica gravada e a etapa fica pausada. NÃO conclui nada.
    // lista do Próximo mês preparada no Admin (revendedora, peças e valores originais). Não gera condicional e não mexe em estoque.
    case "FLUXO_PROX_PREP": {
      return com(s, {acertosConsignado:(s.acertosConsignado||[]).map(function(r){
        if(r.id!==a.id) return r;
        var tsE = new Date(agora).toISOString();
        return Object.assign({}, r, {recebimento:comEvento(Object.assign({}, r.recebimento || {}, {proxPrep:Object.assign({}, a.prep, {ts:tsE, porId:s.usuario, por:nomeDe(s.usuario), rev:r.rev})}), {ts:tsE, k:"prox", a:"preparou", porId:s.usuario, por:nomeDe(s.usuario)})});
      })}, "Lançamento preparado. A condicional ainda precisa ser gerada na DevMaster.");
    }
    case "FLUXO_PROX_PEND": {
      return com(s, {acertosConsignado:(s.acertosConsignado||[]).map(function(r){
        if(r.id!==a.id) return r;
        var tsJ = new Date(agora).toISOString(), rcJ = Object.assign({}, r.recebimento || {}, {proxPend:{ts:tsJ, porId:s.usuario, por:nomeDe(s.usuario), motivo:a.motivo, obs:a.obs || ""}});
        rcJ = comEvento(rcJ, {ts:tsJ, k:"prox", a:"justificou", porId:s.usuario, por:nomeDe(s.usuario), motivo:a.motivo+(a.obs ? " · "+a.obs : "")});
        var xJ = acaoEtapa(rcJ, {k:"bip", a:"pausou", porId:s.usuario, por:nomeDe(s.usuario), ts:tsJ, sup:true, motivo:"Próximo mês pendente"});
        return Object.assign({}, r, {recebimento:xJ.erro ? rcJ : xJ.rec});
      })}, "Pendência registrada. A bipagem continua aberta.");
    }
    // Conciliação com a DevMaster carregada (22/12/2026): só avisa a tela e recalcula a fila e os alertas; o resultado fica na memória (domain/conciliacao-retornos.js).
    case "CONCIL_DM_SET": return aplicaFila(Object.assign({}, s, {conciliacaoDmEm:a.em||null}));
    // Faturamento do atendimento (Controle do atendimento, 01/12/2026): só registra quem faturou e quando (recebimento.fat). Não mexe em valores, comissão nem conciliação do financeiro. Um 2º clique não troca o registro.
    case "RETORNO_FATURAR": {
      return com(s, {acertosConsignado:(s.acertosConsignado||[]).map(function(r){
        if(r.id!==a.id) return r;
        var rcF = r.recebimento || {};
        if(!a.desfazer && rcF.fat) return r;
        if(!a.desfazer && !faturamentoLiberado(r, conciliacaoDe(r.id)).ok) return r;   // 22/12/2026: faturar só com conferência, retorno e Próximo mês em ordem
        return Object.assign({}, r, {recebimento:comEvento(Object.assign({}, rcF, {fat:a.desfazer ? null : {por:a.por, porId:a.porId||null, ts:new Date(agora).toISOString()}}), {ts:new Date(agora).toISOString(), k:"fat", a:a.desfazer ? "desfez" : "concluiu", porId:a.porId!=null ? a.porId : s.usuario, por:a.por || nomeDe(s.usuario)})});
      })}, a.desfazer ? null : "Faturamento registrado por "+a.por);
    }
    // Diferenças do retorno (Marcus, 26/11/2026): a bipadora registra no card o que achou de diferente (peça, valor, brinde, rifa...). Fica em recebimento.dif; sem regra por enquanto, só registro.
    case "RETORNO_DIF": {
      return com(s, {acertosConsignado:(s.acertosConsignado||[]).map(function(r){
        if(r.id!==a.id) return r;
        var rcD = r.recebimento || {}, lsD = rcD.dif || [];
        lsD = a.remover ? lsD.filter(function(x){ return x.id!==a.remover; }) : lsD.concat([Object.assign({id:"DF"+agora}, a.item, {em:new Date(agora).toISOString()})]);
        return Object.assign({}, r, {recebimento:Object.assign({}, rcD, {dif:lsD})});
      })}, a.remover ? null : "Diferença registrada");
    }
    case "AUTORIZ_SET": { var au = Object.assign({}, s.autoriz); au[a.k] = a.ids; return com(s, {autoriz:au}, "Autorização atualizada"); }
    case "BIPA_RETORNO_SET": return com(s, {bipaRetorno:a.ids}, "Quem bipa os retornos foi atualizado");
    // Financeiro dá o OK de uma linha (pagamento "0","1"… ou comissão fixa "k") e diz em que conta o dinheiro entrou (desfazer = ok:false).
    // Pix representante: a.rep é a representante que recebeu o Pix — já conta como comissão paga direto a ela.
    case "COMIS_FIN": {
      return com(s, {acertosConsignado:(s.acertosConsignado||[]).map(function(r){
        if(r.id!==a.id) return r;
        var fin = Object.assign({}, r.fin||{});
        var dv = Object.assign({}, r.divs||{});
        (a.idxs||[a.idx]).forEach(function(i){ if(a.ok===false){ delete fin[i]; delete dv[i]; } else { delete dv[i]; } if(a.ok===false) return; fin[i] = {por:a.por, ts:new Date(agora).toISOString(), conta:a.conta || ((r.pagamentos||[])[i]||{}).descricao || "", rep:a.rep||null}; });
        return Object.assign({}, r, {fin:fin, divs:dv}); })}, a.ok===false ? null : "Conciliado");
    }
    // Divergência numa linha de pagamento: valor diferente / conta errada (corrige e já concilia) / não identificado (avisa a representante) / limpar
    case "COMIS_DIV": {
      return com(s, {acertosConsignado:(s.acertosConsignado||[]).map(function(r){
        if(r.id!==a.id) return r;
        var fin = Object.assign({}, r.fin||{}), dv = Object.assign({}, r.divs||{}), p = (r.pagamentos||[])[a.idx] || {}, ts = new Date(agora).toISOString();
        if(a.tipo==="limpar"){ delete dv[a.idx]; delete fin[a.idx]; }
        else if(a.tipo==="valor"){ fin[a.idx] = {por:a.por, ts:ts, conta:p.descricao||"", valorReal:a.valor}; dv[a.idx] = {tipo:"valor", valorErrado:p.valor||0, valorCerto:a.valor, por:a.por, ts:ts}; }
        else if(a.tipo==="conta"){ fin[a.idx] = {por:a.por, ts:ts, conta:a.conta}; dv[a.idx] = {tipo:"conta", contaErrada:p.descricao||"", contaCerta:a.conta, por:a.por, ts:ts}; }
        else { delete fin[a.idx]; dv[a.idx] = {tipo:"nao_ident", por:a.por, ts:ts}; }
        return Object.assign({}, r, {fin:fin, divs:dv}); })}, a.tipo==="nao_ident" ? "Representante avisada no app" : a.tipo==="limpar" ? null : "Divergência registrada e conciliada");
    }
    // Fechamento de uma representante numa data de pagamento: km do combustível, ajuste do fechamento anterior e pagamentos feitos
    case "COMIS_FECH": {
      var fe = Object.assign({}, (s.comis||{}).fech||{}); fe[a.key] = Object.assign({}, fe[a.key]||{}, a.patch);
      return com(s, {comis:Object.assign({}, s.comis, {fech:fe})}, a.aviso || null);
    }
    // Km do carro no início e no fim do dia (a representante lança no app)
    case "COMIS_KMDIA": {
      var kd = Object.assign({}, (s.comis||{}).kmDia||{}), kk = a.rep+"|"+a.dia; kd[kk] = Object.assign({}, kd[kk]||{}, a.patch);
      return com(s, {comis:Object.assign({}, s.comis, {kmDia:kd})}, a.aviso || null);
    }
    case "COMIS_FECH_PAG": {
      if(a.del==null && String(a.key||"").slice(0, 10)<=PAGA_DM_ATE) return com(s, {}, "Este pagamento já foi feito pela DevMaster. Nada foi registrado.");   // 29/12/2026
      var fp = Object.assign({}, (s.comis||{}).fech||{}), at = fp[a.key] || {}, lp = (at.pagamentos||[]).slice();
      if(a.del!=null) lp.splice(a.del,1); else lp.push(Object.assign({}, a.pag, {por:a.por, ts:new Date(agora).toISOString()}));
      fp[a.key] = Object.assign({}, at, {pagamentos:lp});
      return com(s, {comis:Object.assign({}, s.comis, {fech:fp})}, a.del!=null ? null : "Pagamento da comissão registrado");
    }
    // Configurador de comissões: representantes (%, grupo), ciclos, corte, kit novo, promissória
    // Preço médio da gasolina comum no Paraná (ANP): um valor só, com data e quem atualizou
    // Negociação do Pix direto (só a diretoria edita, na tela Regras dos representantes): por representante, % ou valor, vigência e extra
    case "NEGPIX_SET": { var np = Object.assign({}, s.negPix||{}); np[a.rep] = Object.assign({modo:"pct", valor:0, vigencia:"mes", mes:isoDia(new Date(agora)).slice(0,7), extra:0, extraTxt:""}, np[a.rep]||{}, a.patch); return com(s, {negPix:np}); }
    case "NEGPIX_DEL": { var nd = Object.assign({}, s.negPix||{}); delete nd[a.rep]; return com(s, {negPix:nd}, "Negociação removida"); }
    case "REV_COND_DEFINIR": { var prD = Object.assign({}, s.perfisRev||{}), perD = Object.assign({}, prD[a.rev]||{}); perD.condicionaisAbertas = (a.lista||[]).slice(); prD[a.rev] = perD; return Object.assign({}, s, {perfisRev:prD}); }   // 02/11/2026: troca a lista inteira (usado pelo exemplo Acerto completo)
    case "REV_COND_ADD": { var pr = Object.assign({}, s.perfisRev||{}), per = Object.assign({}, pr[a.rev]||{}), lista = (per.condicionaisAbertas||[]).slice();
      if(!a.numero || lista.some(function(x){ return x.numero===a.numero; })) return s;
      lista.push({numero:a.numero, pecas:a.pecas||0, manual:true}); per.condicionaisAbertas = lista; pr[a.rev] = per; return com(s, {perfisRev:pr}, "Condicional "+a.numero+" adicionada"); }
    case "COMIS_GAS_VISTO": return com(s, {comis:Object.assign({}, s.comis, {gasolinaVisto:Object.assign({}, (s.comis||{}).gasolinaVisto||{}, {[a.rep]:((s.comis||{}).gasolinaPR||{}).em})})});
    case "COMIS_GAS": return com(s, {comis:Object.assign({}, s.comis, {v2:true, corteHora:a.corteHora, kmPorLitro:a.kmPorLitro, gasolinaPR:{valor:a.valor, em:new Date(agora).toISOString(), por:a.por}, gasolinaHist:[{valor:a.valor, em:new Date(agora).toISOString(), por:a.por}].concat((s.comis||{}).gasolinaHist||[])})}, "Preço da gasolina atualizado");
    // Compras de joias das representantes (básico): compra com valor negociado e os pagamentos feitos dentro dela
    case "COMPRA_REP_ADD": return com(s, {comprasRep:[Object.assign({id:"CJ"+agora, pagamentos:[], por:a.por, criada:new Date(agora).toISOString()}, a.compra)].concat(s.comprasRep||[])}, "Compra registrada");
    case "COMPRA_REP_DEL": return com(s, {comprasRep:(s.comprasRep||[]).filter(function(x){ return x.id!==a.id; })});
    case "COMPRA_REP_PAG": return com(s, {comprasRep:(s.comprasRep||[]).map(function(x){ if(x.id!==a.id) return x; var l = (x.pagamentos||[]).slice(); if(a.del!=null) l.splice(a.del,1); else l.push(Object.assign({}, a.pag, {por:a.por, ts:new Date(agora).toISOString()})); return Object.assign({}, x, {pagamentos:l}); })}, a.del!=null ? null : "Pagamento da compra registrado");
    // Desistência do kit novo (teste do novo fluxo): o kit volta e a Rep. Kit Novo recebe só a gasolina (o R$ 25 zera em itensComissao)
    case "COMIS_DESIST": return com(s, {acertosConsignado:(s.acertosConsignado||[]).map(function(r){ return String(r.id)===String(a.id) ? Object.assign({}, r, {desistencia:!!a.valor}) : r; })}, a.valor ? "Desistência registrada: só a gasolina" : "Desistência desfeita");
    case "COMIS_CONFIG": return com(s, {comis:Object.assign({}, s.comis, a.patch)}, a.aviso || null);
    // Termo do kit novo conferido pelo agendamento (quando não veio assinado pelo app)
    case "COMIS_TERMO": {
      var tm = Object.assign({}, (s.comis||{}).termos||{});
      if(a.ok) tm[a.id] = {por:a.por, ts:new Date(agora).toISOString()}; else delete tm[a.id];
      return com(s, {comis:Object.assign({}, s.comis, {termos:tm})});
    }
    // Inadimplência: negociação com a revendedora e pagamento recebido depois (vira linha extra do acerto)
    case "INAD_NEGOCIAR":
      return com(s, {acertosConsignado:(s.acertosConsignado||[]).map(function(r){ return r.id!==a.id ? r :
        Object.assign({}, r, {negoc:(r.negoc||[]).concat([{ts:new Date(agora).toISOString(), por:a.por, txt:a.txt||"", promessa:a.promessa||"", valor:a.valor||0}])}); })}, "Negociação registrada");
    case "INAD_PAGAR":
      return com(s, {acertosConsignado:(s.acertosConsignado||[]).map(function(r){ return r.id!==a.id ? r :
        Object.assign({}, r, {pagamentos:(r.pagamentos||[]).concat([{forma:a.forma, descricao:a.descricao, parcelas:1, data:isoDia(new Date(agora)), valor:a.valor, anexo:null, extra:true, ts:agora, por:a.quem||""}])}); })},
        "Pagamento registrado: o financeiro confirma a conta em Comissões");
    // ── Atendimento interno: revendedoras que acertam na própria Sorelly. Não são kits da montagem: a listagem é montada à mão
    // (puxada da DevMaster) e a Calculadora de acertos do admin usa a mesma conta do app da representante. ──
    case "INT_ADD": {
      var vigI = versaoDaRevendedora(s, (a.nome||"").trim());
      var novoI = {id:"I"+agora, tipo:a.tipo||"acerto", nome:(a.nome||"").trim(), fone:a.fone||"", devmaster:a.devmaster||"", data:a.data||isoDia(new Date(agora)), hora:a.hora||"",
        condicionais:a.condicionais||[], obs:a.obs||"", remarcacoesLista:[], status:"agendado", regrasVersaoId:vigI ? vigI.id : null, criadoPor:a.por||"", criadoEm:agora};
      if(!novoI.nome) return s;
      var perfI = s.perfisRev, patchI = {};
      if(a.modalidade){ patchI.perfisRev = Object.assign({}, perfI); var pI = Object.assign({}, perfI[novoI.nome]);
        if((pI.modalidade==="prata" ? "prata" : "padrao") !== a.modalidade) pI.modalidadeHist = [{de:pI.modalidade==="prata"?"prata":"padrao", para:a.modalidade, em:new Date(agora).toISOString(), por:a.por||"", origem:"interno"}].concat(pI.modalidadeHist||[]);
        pI.modalidade = a.modalidade; patchI.perfisRev[novoI.nome] = pI; patchI.prataRev = Object.assign({}, s.prataRev, {[novoI.nome]:a.modalidade==="prata" ? "prata" : "padrao"}); }
      return com(s, Object.assign({internos:[novoI].concat(s.internos||[])}, patchI), novoI.nome+" entrou na agenda do atendimento interno");
    }
    // ── Revendedoras internas (controle de ciclo e agendamento da agendadora) ──
    // Revendedoras vindas da DevMaster (servidor → /devmaster/revendedoras): entram só as que ainda não existem (mesmo código da DevMaster ou mesmo nome), como "A contatar", ciclo de 30 dias
    case "REVINT_ADD_LOTE": {
      var nm = function(t){ return String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); };
      // Itens da API 2 (/api/revendedoras?rep=02): cod, nome, celular, cidade, vendas [{d, v}] (3 últimas, sem brinde, mais nova primeiro) e prevDevol (previsão do kit principal).
      // Quem já existe só recebe as vendas reais (histórico); data, hora, situação e ciclo da agendadora nunca são mexidos.
      var sz = function(c){ return String(c||"").replace(/^0+/, ""); };   // 004624 e 4624 são o mesmo código
      var codI = function(i){ return sz(i.cod || i.codigo); };
      var histDe = function(i){ var h = (i.vendas||[]).map(function(v){ return {data:v.d, venda:v.v, acerto:null}; }); while(h.length<3) h.push({data:null, venda:null, acerto:null}); return h; };
      var temVendas = function(i){ return (i.vendas||[]).length>0; };
      var jaR = s.revInternas||[], chv = {}; jaR.forEach(function(r){ chv[nm(r.nome)] = 1; if(r.devmaster) chv["c"+sz(r.devmaster)] = 1; });
      var porItem = {}; (a.itens||[]).forEach(function(i){ porItem[codI(i)] = i; });
      var atualizadas = 0;
      // Registro de contatos da Tamara: as linhas de "Obs. Gerais" das condicionais (DevMaster) viram histórico (origem devmaster, refeito a cada busca); os contatos digitados aqui (origem sistema) ficam.
      // A data marcada que está escrita ("AGENDADO PARA DIA 28/11 ÀS 08H") entra como Data agendada, só se a agendadora ainda não marcou outra; a situação só muda para quem ainda está em "A contatar" ou "Entrei em contato".
      var hojeRI = isoDeRI(new Date());
      var registroDe = function(r, i){
        var dm = parseObs(i.obs||[], hojeRI), meus = ((r && r.registro)||[]).filter(function(c){ return c.origem==="sistema"; });
        var reg = meus.concat(dm).sort(function(x,y){ return (y.data||"").localeCompare(x.data||""); }), ag = agendadoDe(reg), patch = {registro:reg};
        if(ag && ag.data>=hojeRI && (!r || !r.agend || r.agend.fonte==="devmaster")) patch.agend = {data:ag.data, hora:ag.hora, fonte:"devmaster"};
        if(!r || r.situacao==="contatar" || r.situacao==="contato") patch.situacao = situacaoDoRegistro(reg, hojeRI);
        if(i.conds) patch.conds = i.conds;   // condicionais ativas (número, tipo, peças, valor, previsão) para o card
        return patch;
      };
      var jaN = jaR.map(function(r){ var i = r.devmaster && porItem[sz(r.devmaster)]; if(!i) return r;
        var patch = registroDe(r, i), tv = temVendas(i);
        if(tv){ patch.hist = histDe(i).map(function(x){ var o = (r.hist||[]).find(function(y){ return y && y.data===x.data && y.acerto!=null; }); return o ? Object.assign({}, x, {acerto:o.acerto}) : x; }); patch.fonteVendas = "devmaster"; }
        patch.proximoDm = i.prevDevol || r.proximoDm || null; atualizadas++;
        return Object.assign({}, r, patch); });
      var novosR = (a.itens||[]).filter(function(i){ var c = codI(i); if(chv["c"+c] || chv[nm(i.nome)]) return false; chv["c"+c] = 1; chv[nm(i.nome)] = 1; return true; }).map(function(i){
        // ciclo = plano mais próximo (30, 45 ou 60) da distância entre a emissão do kit e a previsão de devolução; a data real é a da DevMaster (proximoDm), que já tem fim de semana
        var dias = i.emissao && i.prevDevol ? Math.round((new Date(i.prevDevol+"T12:00:00") - new Date(i.emissao+"T12:00:00"))/86400000) : 0;
        var ciclo = [30,45,60].reduce(function(m, c){ return !dias || Math.abs(c-dias)<Math.abs(m-dias) ? c : m; }, 30);
        return Object.assign({id:"RD"+codI(i), nome:i.nome, ciclo:ciclo, proximoManual:null, proximoDm:i.prevDevol || null, situacao:"contatar", agend:null, internoId:null, hist:histDe(i), fonteVendas:"devmaster",
          contatos:i.celular ? [{nome:"WhatsApp da revendedora", fone:i.celular}] : [], prata:false, devmaster:String(i.cod || i.codigo), cidade:i.cidade || "", obs:""}, registroDe(null, i)); });
      return com(s, {revInternas:jaN.concat(novosR)}, novosR.length+(novosR.length===1 ? " revendedora nova" : " revendedoras novas")+(atualizadas ? " · "+atualizadas+" com vendas atualizadas" : "")+" da DevMaster ("+(a.itens||[]).length+" encontradas)");
    }
    // Kit novo que a Michele direcionou para a Sorelly (atendimento interno): entra na lista da Tamara como A contatar, com a marca Kit novo; ela entra em contato e agenda.
    case "REVINT_KIT_NOVO": {
      var nmK = function(t){ return String(t||"").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); };
      var jaK = (s.revInternas||[]).find(function(r){ return nmK(r.nome)===nmK(a.nome); });
      var marca = {id:a.kitId||"", valor:a.valor||0, desde:isoDeRI(new Date())};
      if(jaK) return com(s, {revInternas:s.revInternas.map(function(r){ return r===jaK ? Object.assign({}, r, {kitNovo:marca}) : r; })}, a.nome+" marcada como kit novo na lista do atendimento interno");
      var novaK = {id:"KN"+(a.kitId||Date.now()), nome:a.nome, ciclo:30, proximoManual:null, proximoDm:null, situacao:"contatar", agend:null, internoId:null, hist:[{data:null,venda:null,acerto:null},{data:null,venda:null,acerto:null},{data:null,venda:null,acerto:null}],
        contatos:a.celular ? [{nome:"WhatsApp da revendedora", fone:a.celular}] : [], prata:false, devmaster:"", cidade:a.cidade||"", obs:"", registro:[], conds:[], kitNovo:marca};
      return com(s, {revInternas:[novaK].concat(s.revInternas||[])}, a.nome+" (kit novo) entrou na lista do atendimento interno");
    }
    // contato registrado pela agendadora (cadastro da revendedora, vale para todas as condicionais dela); só os digitados aqui (origem sistema) podem ser apagados
    // REGISTRO ESTRUTURADO da agendadora (tipo e motivo em caixas): a.tipo, a.motivo, a.quem (quem falou com ela), a.por (conta logada), a.autorizado, a.isenta, a.dia, a.hora, a.ciclo, a.texto.
    // Efeitos: marcado/remarcado com dia e hora marcam a data (e mudam a agenda da Atendimento Sorelly se ela já está lá); não veio e desmarcado tiram a data e a agenda;
    // remarcado/não veio/desmarcado entram na escada de multa 5/8/15 (isenta não conta); mudou o ciclo troca o ciclo.
    case "REVINT_REG": {
      var rg = (s.revInternas||[]).find(function(r){ return r.id===a.id; }); if(!rg || !a.tipo) return s;
      var hojeRg = isoDeRI(new Date()), agoraRg = Date.now(), tpMulta = a.tipo==="remarcado" || a.tipo==="nao_veio" || a.tipo==="desmarcado", comDia = (a.tipo==="marcado" || a.tipo==="remarcado") && a.dia;
      // regra de 11/11/2026: motivo obrigatório; isenção só com quem autorizou E a prova; remarcar ou desmarcar com 10 dias de antecedência não tem multa (uma vez por ciclo)
      if(tpMulta && !String(a.motivo||"").trim()) return com(s, {}, "Escolha o motivo antes de registrar.", "alerta");
      if(tpMulta && a.isenta && !String(a.prova||"").trim()) return com(s, {}, "Isenção só com a prova do motivo (atestado, boletim, comprovante).", "alerta");
      var livreRg = tpMulta && !a.isenta && remarcacaoLivre(rg, a.tipo, hojeRg);
      if(tpMulta && (rg.registro||[]).some(function(x){ return x.data===hojeRg && x.tipo===a.tipo && (x.dia||"")===(comDia ? a.dia||"" : "") && (x.hora||"")===(comDia ? (a.hora||"08:00") : ""); })) return com(s, {}, "Esta ocorrência já está registrada hoje.", "alerta");   // trava: a mesma ocorrência não entra duas vezes no mesmo dia (caso Carolina, 12/11/2026)
      var ent = {data:hojeRg, tipo:a.tipo, motivo:a.motivo||"", quem:a.quem||a.por||"", por:a.por||"", autor:a.quem||a.por||"", autorizado:a.autorizado||"", isenta:tpMulta && (!!a.isenta || livreRg), livre:livreRg || undefined, prova:tpMulta && a.isenta ? String(a.prova||"").trim() : undefined, dia:comDia ? a.dia : "", hora:comDia ? (a.hora||"08:00") : "", ciclo:a.tipo==="ciclo" ? Number(a.ciclo)||0 : 0, texto:String(a.texto||"").trim(), origem:"sistema", ts:agoraRg};
      var patchRg = {registro:[ent].concat(rg.registro||[])}, intsRg = s.internos||[], exRg = intsRg.find(function(x){ return x.id===rg.internoId && x.status!=="acertado" && x.status!=="cancelado"; });
      if(!exRg && rg.internoId && intsRg.some(function(x){ return x.id===rg.internoId && x.status==="cancelado"; })) patchRg.internoId = null;   // 17/12/2026: ficha presa a atendimento cancelado se solta; a data nova ganha atendimento próprio
      var comecouRg = function(x){ return !!x.inicioTs || (s.lancFin||[]).some(function(l){ return l.internoId===x.id; }); };   // 08/12/2026: atendimento já começado não muda de dia; o dia novo ganha atendimento próprio
      // 30/12/2026 (caso Evellyn): o "marcado" de uma visita de reposição/indicação (atendimento aberto do mesmo dia, ou o tipo agendado na ficha) guarda o tipo e não vira o primeiro dia
      // marcado do acerto. Antes só o Agendar respeitava isso (14/12, caso Maria Luysa) e o registro na ficha gravava o dia da reposição: o acerto contava atraso desde ela (−9% indevido).
      if(comDia){ ent.atend = (exRg && exRg.data===ent.dia && exRg.tipo) || rg.tipoAtend || "acerto"; patchRg.registro = [ent].concat(rg.registro||[]); }
      if(comDia && tipoContaPrazo(ent.atend) && !primeiroMarcado(rg)) patchRg.primeira = {dia:ent.dia, desde:cicloDe(rg)};   // primeiro dia marcado do ciclo: é dele que o prazo de 5 dias úteis conta
      if(comDia){ patchRg.agend = {data:ent.dia, hora:ent.hora}; patchRg.situacao = "agendada"; if(exRg && comecouRg(exRg) && exRg.data!==ent.dia){ patchRg.internoId = null; exRg = null; }
        if(exRg) intsRg = intsRg.map(function(x){ return x.id!==exRg.id ? x : Object.assign({}, x.data!==ent.dia ? semInicioAntigo(x, ent.dia, agoraRg) : x, {data:ent.dia, hora:ent.hora}); }); }   // 08/12/2026: o começo marcado em outro dia não passa para o dia novo
      if(a.tipo==="nao_veio" || a.tipo==="desmarcado"){
        // 10/11/2026 (Marcus): quem cancelou NÃO sai da lista do Atendimento Sorelly; fica como "Cancelada" (e a lista de todos mostra, pelo servidor)
        var motCanc = a.tipo==="nao_veio" ? "Não veio" : "Desmarcou";
        if(exRg && exRg.status==="agendado" && !exRg.inicioTs){ intsRg = intsRg.map(function(x){ return x.id!==exRg.id ? x : Object.assign({}, x, {status:"cancelado", canceladoTs:agoraRg, canceladoMotivo:motCanc}); }); }
        else if(!exRg && rg.agend && rg.agend.data){ var vigRg = versaoVigente(s); intsRg = [internoDeAgendada(rg, vigRg ? vigRg.id : null, agoraRg, {id:idAtendimentoDoDia(rg.id, rg.agend.data), status:"cancelado", canceladoTs:agoraRg, canceladoMotivo:motCanc, obs:"Agendada pela Tamara (DevMaster)", condicionais:[], tipo:rg.kitNovo ? "kit_novo" : "acerto"})].concat(intsRg); }
        patchRg.agend = null; patchRg.situacao = "contato"; patchRg.internoId = null;
      }
      if(tpMulta && exRg && exRg.status==="agendado" && a.tipo==="remarcado") intsRg = intsRg.map(function(x){ return x.id!==exRg.id ? x : Object.assign({}, x, {remarcacoesLista:(x.remarcacoesLista||[]).concat([{isenta:ent.isenta, motivo:ent.isenta ? (ent.motivo||ent.autorizado||"autorizada") : "", em:agoraRg}])}); });
      if(a.tipo==="ciclo" && ent.ciclo){ patchRg.ciclo = ent.ciclo; patchRg.proximoManual = null; }
      if(a.tipo==="contato" || a.tipo==="t1" || a.tipo==="t2" || a.tipo==="t3" || a.tipo==="quer_vir") if(rg.situacao==="contatar") patchRg.situacao = "contato";
      return com(s, {internos:intsRg, revInternas:(s.revInternas||[]).map(function(r){ return r.id!==a.id ? r : Object.assign({}, r, patchRg); })}, rg.nome.split(" ")[0]+": registro salvo");
    }
    // histórico completo da DevMaster (todas as condicionais da revendedora, também as já fechadas): refaz só as linhas de origem devmaster; os registros feitos aqui ficam
    case "REVINT_HIST_DM": {
      var rh = (s.revInternas||[]).find(function(r){ return r.id===a.id; }); if(!rh) return s;
      var dmH = parseObs(a.obs||[], isoDeRI(new Date())), meusH = (rh.registro||[]).filter(function(c){ return c.origem==="sistema"; });
      var regH = meusH.concat(dmH).sort(function(x,y){ return (y.data||"").localeCompare(x.data||""); });
      return com(s, {revInternas:(s.revInternas||[]).map(function(r){ return r.id!==a.id ? r : Object.assign({}, r, {registro:regH, histDmEm:Date.now()}); })});
    }
    // regras novas enviadas (PDF GUIA-DA-REVENDEDORA): registra o envio e carimba a revendedora com a versão em vigor; o PRÓXIMO acerto dela já usa as regras novas
    case "REVINT_REGRAS_ENVIAR": {
      var rn = (s.revInternas||[]).find(function(r){ return r.id===a.id; }); if(!rn) return s;
      var vigN = versaoDaEntrega(s); if(!vigN) return s;
      var entN = {data:isoDeRI(new Date()), tipo:"regras", motivo:"", quem:a.quem||a.por||"", por:a.por||"", autor:a.quem||a.por||"", autorizado:"", isenta:false, dia:"", hora:"", ciclo:0, texto:"Regras e comissões novas enviadas (guia da revendedora)", origem:"sistema", ts:Date.now()};
      var prN = Object.assign({}, s.perfisRev||{}); prN[rn.nome] = Object.assign({}, prN[rn.nome], {regrasEntregaId:vigN.id, regrasEntregaEm:isoDeRI(new Date())});
      return com(s, {perfisRev:prN, revInternas:(s.revInternas||[]).map(function(r){ return r.id!==a.id ? r : Object.assign({}, r, {registro:[entN].concat(r.registro||[]), regrasEnviadas:{em:isoDeRI(new Date()), por:a.por||"", versaoId:vigN.id}}); })}, rn.nome.split(" ")[0]+": regras novas registradas");
    }
    case "REVINT_CONTATO_DEL": return com(s, {revInternas:(s.revInternas||[]).map(function(r){ return r.id!==a.id ? r : Object.assign({}, r, {registro:(r.registro||[]).filter(function(c){ return !(c.origem==="sistema" && c.ts===a.ts); })}); })});
    case "REVINT_SET": return com(s, {revInternas:(s.revInternas||[]).map(function(r){ return r.id!==a.id ? r : Object.assign({}, r, a.patch); })});
    // ── Avisos: quem recebe cada alerta (Tecnologia → Avisos) e os alertas disparados (um por chave) ──
    case "AVISO_CFG": return com(s, {avisosCfg:Object.assign({}, s.avisosCfg||{}, {[a.tipo]:a.ids})});
    case "ALERTA_ADD": {
      if((s.alertas||[]).some(function(x){ return x.chave===a.chave; })) return s;
      return com(s, {alertas:[{id:"AL"+agora, tipo:a.tipo, chave:a.chave, ref:a.ref||null, titulo:a.titulo||"", texto:a.texto, para:a.para || destinosDe(s, a.tipo), aba:a.aba||null, dados:a.dados||null, cor:a.cor||null, critico:!!a.critico, ts:agora, lidoPor:[]}].concat(s.alertas||[]).slice(0,200)});
    }
    case "ALERTA_LIDO": return com(s, {alertas:(s.alertas||[]).map(function(x){ return x.id!==a.id ? x : Object.assign({}, x, {lidoPor:(x.lidoPor||[]).concat([a.usuario])}); })});
    // agendar uma revendedora interna cria (ou atualiza) o atendimento dela na agenda da Atendimento Sorelly
    case "REVINT_AGENDAR": {
      var rr = (s.revInternas||[]).find(function(r){ return r.id===a.id; }); if(!rr || !a.data || !a.hora) return s;
      if(!a.imediato && motivoNaoMarcar(s.revInternas, a.data, a.hora, rr.id)) return s;   // regras da agenda (imediato = chegou agora, pela Listagem): 3 por horário, 15 por dia, sábado até 11h, domingo fechado
      var vLib = a.valor>0 ? " · Valor liberado: R$ "+Number(a.valor).toLocaleString("pt-BR", {minimumFractionDigits:2, maximumFractionDigits:2}) : "";   // valor liberado da reposição ou do kit novo (Tamara, 03/11/2026)
      // 14/12/2026 (caso Maria Luysa): só ACERTO marca o primeiro dia do prazo. Reposição, indicação ou retorno agendados no meio do ciclo gravavam o dia da visita
      // como primeiro dia marcado, e o acerto depois contava atraso desde a reposição (16 dias úteis e −11% numa cliente que veio no dia marcado).
      var ehAcertoAg = tipoContaPrazo(a.tipo || rr.tipoAtend);
      var rrN = Object.assign({}, rr, (!ehAcertoAg || primeiroMarcado(rr)) ? {} : {primeira:{dia:a.data, desde:cicloDe(rr)}}, {agend:{data:a.data, hora:a.hora}, situacao:"agendada", tipoAtend:a.tipo || rr.tipoAtend || "acerto", quer:a.quer!==undefined ? a.quer : (rr.quer || ""), valorLiberado:a.valor!==undefined ? a.valor : (rr.valorLiberado || null)});   // tipo do atendimento e o que a cliente quer (Tamara, 03/11/2026)
      // 17/12/2026 (caso Ana Carolina, Natalia): atendimento CANCELADO não é reaproveitado. A limpeza de 23/11/2026 cancelou atendimentos sem soltar a ficha; agendar de novo
      // (inclusive "Chegou sem agendar") mudava só dia e hora do cancelado, e a cliente entrava na lista já como "Cancelada", sem como atender. Agora nasce um atendimento novo.
      var exI = (s.internos||[]).find(function(x){ return x.id===rr.internoId && x.status!=="acertado" && x.status!=="cancelado" && !(x.data!==a.data && (x.inicioTs || (s.lancFin||[]).some(function(l){ return l.internoId===x.id; }))); }), vigR = versaoVigente(s), intsR;
      if(exI){ intsR = s.internos.map(function(x){ return x.id!==exI.id ? x : Object.assign({}, x.data!==a.data ? semInicioAntigo(x, a.data, agora) : x, {data:a.data, hora:a.hora}, a.tipo ? {tipo:a.tipo} : {}, (a.quer || vLib) ? {obs:(a.quer ? "Quer: "+a.quer : "Atendimento")+vLib} : {}); }); }
      else { var itR = internoDeAgendada(rrN, vigR ? vigR.id : null, agora, Object.assign({tipo:a.tipo || "acerto", obs:(a.quer ? "Quer: "+a.quer : "Agendada em Revendedoras internas")+vLib, remarcacoesLista:remarcacoesDoCiclo(rr.registro, (rr.hist && rr.hist[0] && rr.hist[0].data) || null, isoDeRI(new Date())).map(function(c){ return {isenta:!!c.isenta, motivo:c.isenta ? (c.motivo||c.autorizado||"autorizada") : "", em:Date.parse((c.data||isoDeRI(new Date()))+"T12:00:00")}; })}, Array.isArray(rr.conds) ? {condicionais:condsDaDevmaster(rr.conds)} : {})); rrN.internoId = itR.id; intsR = [itR].concat(s.internos||[]); }
      return com(s, {internos:intsR, revInternas:s.revInternas.map(function(r){ return r.id!==a.id ? r : rrN; })}, rr.nome.split(" ")[0]+" agendada para "+a.data.split("-").reverse().join("/")+" às "+a.hora);
    }
    // Comissão especial (Edna, 09/11/2026): porcentagem de comissão por faixa de venda, fixa na ficha da revendedora; os brindes seguem a tabela normal. Só a Diretoria muda (a tela já esconde o botão; o sistema confere de novo aqui).
    // a.faixas = {"300":40, "1000":50} (chave = valor inicial da faixa); vazio ou null = volta à tabela normal.
    case "REVINT_COM_ESPECIAL": {
      var rE = (s.revInternas||[]).find(function(r){ return r.id===a.id; }); if(!rE) return s;
      if(!DIRETORIA.some(function(x){ return x.id===s.usuario; })) return s;
      var limpo = {}; Object.keys(a.faixas||{}).slice(0, 13).forEach(function(k){ var v = a.faixas[k], n = Number(v); if(v!=="" && v!=null && isFinite(n) && n>=0 && n<=100 && (k==="mais" ? n<=50 : (isFinite(Number(k)) && Number(k)>=0))) limpo[k] = n; });
      var temE = Object.keys(limpo).length>0;
      return com(s, {revInternas:s.revInternas.map(function(r){ return r.id!==a.id ? r : Object.assign({}, r, {comissaoEspecial:temE ? limpo : null, comissaoEspecialPor:temE ? nomeDe(s.usuario) : null, comissaoEspecialEm:temE ? Date.now() : null}); })},
        temE ? "Comissão especial salva para "+rE.nome.split(" ")[0] : "Comissão de "+rE.nome.split(" ")[0]+" voltou à tabela normal");
    }
    // Cliente avulsa (Tamara, 03 e 09/11/2026): quem vem à Sorelly sem condicional aberta na DevMaster (kit retornando, kit novo, brinde de indicação) não está na lista; ela entra à mão, já agendada, sem condicional inventada.
    case "REVINT_AVULSA": {
      var nomeAv = String(a.nome||"").trim(); if(!nomeAv || !a.data || !a.hora) return s;
      var nmAv = function(t){ return String(t||"").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); };
      var codAv = String(a.cod||"").replace(/\D/g, "").replace(/^0+/, "");
      if(!codAv && a.tipo!=="indicacao") return s;   // só o brinde de indicação aceita nome sem cadastro (Marcus, 09/11/2026): todo o resto vem das clientes cadastradas na DevMaster
      if((s.revInternas||[]).some(function(r){ return nmAv(r.nome)===nmAv(nomeAv) || (codAv && String(r.devmaster||"").replace(/^0+/, "")===codAv); })) return s;   // já está na lista: usar a ficha dela
      if(!a.imediato && motivoNaoMarcar(s.revInternas, a.data, a.hora, null)) return s;   // mesmas regras da agenda (quem chegou agora, pela Listagem, não passa por elas): 3 por horário, 15 por dia, sábado até 11h, domingo e feriado fechados
      var hvAv = {data:null, venda:null, acerto:null}, vigAv = versaoVigente(s);
      var vLibAv = a.valor>0 ? " · Valor liberado: R$ "+Number(a.valor).toLocaleString("pt-BR", {minimumFractionDigits:2, maximumFractionDigits:2}) : "";
      var rAv = {id:"RA"+agora, nome:nomeAv, ciclo:30, proximoManual:null, proximoDm:null, situacao:"agendada", agend:{data:a.data, hora:a.hora}, internoId:null, hist:[hvAv, hvAv, hvAv],
        contatos:a.fone ? [{nome:"WhatsApp da cliente", fone:a.fone}] : [], prata:false, devmaster:String(a.cod||"").trim(), cidade:a.cidade || "", obs:"", registro:[], conds:[], avulsa:true, semCadastro:!codAv,
        tipoAtend:a.tipo || "acerto", quer:a.quer || "", valorLiberado:a.valor || null};
      var itAv = internoDeAgendada(rAv, vigAv ? vigAv.id : null, agora, {tipo:a.tipo || "acerto", obs:(a.quer ? "Quer: "+a.quer : (a.imediato ? "Incluída na hora pelo atendimento (chegou sem estar na listagem)" : "Incluída à mão em Revendedoras internas"))+vLibAv, condicionais:[], vendasAnt:[]});
      rAv.internoId = itAv.id;
      return com(s, {internos:[itAv].concat(s.internos||[]), revInternas:[rAv].concat(s.revInternas||[])}, nomeAv.split(" ")[0]+" incluída para "+a.data.split("-").reverse().join("/")+" às "+a.hora);
    }
    // Atender uma agendada que ainda só existe na lista da Tamara (veio da DevMaster): cria o atendimento com as condicionais REAIS dela e a média pelas últimas vendas
    case "REVINT_ATENDER": {
      var ra = (s.revInternas||[]).find(function(r){ return r.id===a.id; }); if(!ra || !ra.agend) return s;
      // 08/12/2026 (itens 17, 18 e 20): só conta atendimento do MESMO dia; o do mês anterior (mesmo código antigo IRV + revendedora) não segura o de hoje
      var idA = a.internoId || idAtendimentoDoDia(ra.id, ra.agend.data);
      if((s.internos||[]).some(function(x){ return x.id===idA || ((x.id===ra.internoId || x.revIntId===ra.id) && x.data===ra.agend.data && x.status!=="cancelado"); })) return s;
      var vigA = versaoVigente(s), itA = internoDeAgendada(ra, vigA ? vigA.id : null, Date.now(), {id:idA, obs:"Agendada pela Tamara (DevMaster)",
        condicionais:condsDaDevmaster(ra.conds),
        vendasAnt:[ra.hist && ra.hist[0] && ra.hist[0].venda, ra.hist && ra.hist[1] && ra.hist[1].venda].filter(function(v){ return v>0; }), tipo:ra.tipoAtend || (ra.kitNovo ? "kit_novo" : "acerto")});
      return com(s, {internos:[itA].concat(s.internos||[]), revInternas:s.revInternas.map(function(r){ return r.id!==a.id ? r : Object.assign({}, r, {internoId:itA.id}); })});
    }
    case "REVINT_CANCELAR": {
      var rc = (s.revInternas||[]).find(function(r){ return r.id===a.id; }); if(!rc) return s;
      return com(s, {internos:(s.internos||[]).filter(function(x){ return !(x.id===rc.internoId && x.status==="agendado"); }),
        revInternas:s.revInternas.map(function(r){ return r.id!==a.id ? r : Object.assign({}, r, {agend:null, internoId:null, situacao:"contato"}); })});
    }
    // Crédito da cliente (Stefany, 23/11/2026): quando a revendedora paga a mais, o que sobra fica guardado na ficha dela; no acerto seguinte a funcionária usa como pagamento "Crédito da cliente". valor > 0 guarda, valor < 0 usa; nunca fica negativo.
    case "REVINT_CREDITO": {
      var rcr = (s.revInternas||[]).find(function(r){ return r.id===a.id; }); if(!rcr || !Number(a.valor)) return s;
      var credN = Math.max(0, Math.round(((rcr.credito||0)+Number(a.valor))*100)/100);
      return com(s, {revInternas:s.revInternas.map(function(r){ return r.id!==a.id ? r : Object.assign({}, r, {credito:credN, creditoHist:(r.creditoHist||[]).concat([{em:Date.now(), valor:Number(a.valor), motivo:a.motivo||"", por:a.por||"", internoId:a.internoId||""}]).slice(-30)}); })});
    }
    // histórico de vendas da revendedora: sem limite, sempre do mais novo para o mais antigo
    case "REVINT_VENDA_ADD": return com(s, {revInternas:(s.revInternas||[]).map(function(r){ if(r.id!==a.id) return r;
      var hs = r.hist.filter(function(h){ return h.data || h.venda!=null; }).concat([{data:a.data, venda:a.venda, acerto:a.acerto==null ? null : a.acerto}]).sort(function(x,y){ return (y.data||"").localeCompare(x.data||""); });
      while(hs.length<3) hs.push({data:null, venda:null, acerto:null}); return Object.assign({}, r, {hist:hs}); })}, "Venda anterior registrada");
    // editar uma linha do histórico (data, venda ou acerto): o que veio vazio da planilha a funcionária completa aqui
    case "REVINT_VENDA_SET": return com(s, {revInternas:(s.revInternas||[]).map(function(r){ if(r.id!==a.id) return r;
      var hs = r.hist.map(function(h, i){ return i!==a.idx ? h : Object.assign({}, h, a.patch); });
      return Object.assign({}, r, {hist:hs}); })});
    case "REVINT_VENDA_ORDENAR": return com(s, {revInternas:(s.revInternas||[]).map(function(r){ if(r.id!==a.id) return r;   // ao terminar a edição: do mais novo para o mais antigo
      var hs = r.hist.filter(function(h){ return h.data || h.venda!=null || h.acerto!=null; }).sort(function(x,y){ return (y.data||"").localeCompare(x.data||""); });
      while(hs.length<3) hs.push({data:null, venda:null, acerto:null}); return Object.assign({}, r, {hist:hs}); })});
    case "REVINT_VENDA_DEL": return com(s, {revInternas:(s.revInternas||[]).map(function(r){ if(r.id!==a.id) return r;
      var hs = r.hist.filter(function(h, i){ return i!==a.idx; }); while(hs.length<3) hs.push({data:null, venda:null, acerto:null}); return Object.assign({}, r, {hist:hs}); })});
    case "REVINT_ATENDIDA": return com(s, {revInternas:(s.revInternas||[]).map(function(r){
      if(r.id!==a.id) return r;
      // acerto feito: a data do atendimento vira o "último acerto" e a próxima data é recalculada pelo ciclo; valores chegam do atendimento
      var dia = (r.agend && r.agend.data) || isoDia(new Date(agora));
      return Object.assign({}, r, {hist:[{data:dia, venda:null, acerto:null}].concat(r.hist), proximoManual:null, agend:null, situacao:"contatar"}); })}, "Acerto registrado: próxima data recalculada");
    // Acerto feito (Tamara, 12/11/2026): a linha da lista fica cinza e vai para o fim até a DevMaster mostrar um kit novo (data do kit depois da marcação)
    case "REVINT_ACERTO_FEITO": return com(s, {revInternas:(s.revInternas||[]).map(function(r){ return r.id!==a.id ? r : Object.assign({}, r, {acertoFeito:a.desfazer ? null : {em:isoDia(new Date(agora)), por:a.por||""}}); })}, a.desfazer ? "Marcação de acerto feito removida" : "Acerto marcado como feito");
    case "INT_ABRIR": return com(s, {aba:"intcalc", intSel:a.id});
    // 08/12/2026 (item 18 do relatório do Atendimento, Camilla): atendimento começado em outro dia e levado para esta data. O antigo volta para o dia em que
    // foi começado (com o pedido de pagamento dele); o de agora nasce limpo, com código do dia, e a tela passa para ele. Regra em separarDoDia (revendedoras-internas.js).
    case "INT_SEPARAR_DIA": {
      var itSp = (s.internos||[]).find(function(x){ return x.id===a.id; }), sp = separarDoDia(itSp, agora); if(!sp) return s;
      var revSp = (s.revInternas||[]).find(function(r){ return r.id===itSp.revIntId; });
      if(revSp && Array.isArray(revSp.conds) && revSp.conds.length) sp.novo.condicionais = condsDaDevmaster(revSp.conds);   // condicionais de hoje (as do mês anterior ficam no antigo)
      var jaTem = (s.internos||[]).some(function(x){ return x.id===sp.novo.id; });
      var intsSp = s.internos.map(function(x){ return x.id===itSp.id ? sp.antigo : x; }); if(!jaTem) intsSp = [sp.novo].concat(intsSp);
      return com(s, {internos:intsSp, intSel:s.intSel===itSp.id ? sp.novo.id : s.intSel, intAbas:(s.intAbas||[]).map(function(id){ return id===itSp.id ? sp.novo.id : id; }),
        revInternas:(s.revInternas||[]).map(function(r){ return r.internoId===itSp.id ? Object.assign({}, r, {internoId:sp.novo.id}) : r; })});
    }
    // até 2 atendimentos abertos ao mesmo tempo (abas): abrir um terceiro troca a aba que está ativa
    case "INT_SEL": {
      var abI = (s.intAbas||[]).slice();
      if(a.id!=null && abI.indexOf(a.id)<0){ if(abI.length<2) abI.push(a.id); else { var ixI = abI.indexOf(s.intSel); abI[ixI>=0 ? ixI : 1] = a.id; } }
      return com(s, {intSel:a.id, intAbas:abI});
    }
    case "INT_FECHAR_ABA": {
      var abF = (s.intAbas||[]).filter(function(x){ return x!==a.id; });
      return com(s, {intAbas:abF, intSel:s.intSel===a.id ? (abF[0]||null) : s.intSel});
    }
    // Finalizar a bipagem: marca a hora e calcula quanto durou o atendimento (início = "Iniciar atendimento"). Também grava no acerto do Consolidado.
    case "INT_FINALIZAR": {
      var itF = (s.internos||[]).find(function(x){ return x.id===a.id; }); if(!itF || itF.fimTs) return s;
      var hhmm = function(t){ var n = new Date(t); return String(n.getHours()).padStart(2,"0")+":"+String(n.getMinutes()).padStart(2,"0"); };
      var iniF = itF.inicioTs || null, patchF = {fimTs:agora, fim:hhmm(agora)};
      return com(s, {internos:s.internos.map(function(x){ return x.id===a.id ? Object.assign({}, x, patchF) : x; }),
        acertosConsignado:(s.acertosConsignado||[]).map(function(r){ return r.internoId===a.id ? Object.assign({}, r, {inicioTs:iniF, fimTs:agora}) : r; })},
        "Bipagem finalizada"+(iniF ? ": atendimento durou "+Math.max(1, Math.round((agora-iniF)/60000))+" min" : ""));
    }
    case "INT_ATUALIZAR":
      return com(s, {internos:(s.internos||[]).map(function(x){ return x.id===a.id ? Object.assign({}, x, a.patch) : x; })});
    // Pagamentos do atendimento interno enviados ao financeiro (Visão geral): a funcionária só informa forma e valor,
    // quem define a conta e confere é a diretoria/Ana Maria. Um lançamento por atendimento; reenviar mantém o que não mudou.
    case "FIN_ENVIAR": {
      var antF = (s.lancFin||[]).find(function(x){ return x.internoId===a.internoId; });
      var linhasF = a.linhas.map(function(l){ var igual = antF && antF.linhas.find(function(o){ return o.tipo===l.tipo && o.forma===l.forma && o.valor===l.valor; });
        return igual ? (l.bandeira ? Object.assign({}, igual, {bandeira:l.bandeira, parcelas:l.parcelas}) : igual) : Object.assign({isento:false}, l); });
      var chavePagF = function(ls){ return JSON.stringify(ls.filter(function(l){ return l.tipo==="pagamento"; }).map(function(l){ return [l.forma, l.valor]; })); };
      var mesmosPag = !!antF && chavePagF(linhasF)===chavePagF(antF.linhas);          // se os pagamentos não mudaram, a etapa dos comprovantes continua valendo
      var novoF = {id:"LF"+a.internoId, internoId:a.internoId, nome:a.nome, enviadoTs:agora, por:a.por||"", resumo:a.resumo || (antF && antF.resumo) || null, linhas:linhasF, etapaComprovantes:mesmosPag && !!antF.etapaComprovantes, finalizado:false, conferido:false};
      novoF = pxAplicar(s.px, novoF, s.lancFin);   // dinheiro, maquininha única e Pix com conta decidida pelas regras já entram resolvidos
      var sF = com(s, {lancFin:antF ? (s.lancFin||[]).map(function(x){ return x.internoId===a.internoId ? novoF : x; }) : [novoF].concat(s.lancFin||[])}, "Enviado ao financeiro: "+a.nome);
      // o que ainda não tem conta (Pix, link) vai para a fila do Direcionar de todo o Financeiro (09/11/2026)
      var formaDp = function(f){ return f==="link" ? "link" : (f==="credito" || f==="debito") ? "maquininha" : "pix"; };
      var abertasF = [], pagosF = [];
      // 12/11/2026 (Marcus): a diferença do brinde também sobe para o Direcionar (antes só os pagamentos subiam, e o pedido sumia da fila)
      novoF.linhas.forEach(function(l, i){ if((l.tipo!=="pagamento" && l.tipo!=="brinde") || l.isento) return;
        if(l.tipo==="brinde"){ if(!contasDefinidas(l)) abertasF.push({forma:l.forma ? formaDp(l.forma) : "pix", valor:l.valor, linha:i, brinde:true}); return; }   // forma escolhida no Atendimento chega ao Direcionar (19/11/2026)
        if(!vaiAoDirecionar(l)) return;   // acerto na loja não espera conta (03/12/2026)
        if(contasDefinidas(l)) pagosF.push({forma:l.forma, valor:l.valor, cnpj:"", parc:l.parcelas||0, obs:l.partes.map(function(q){ return q.descricao; }).join(" + "), linha:i, pagId:"LF"+a.internoId+"#"+i});   // 01/12/2026: valor + vínculo com a linha do lançamento (pagId), para o Pix pago continuar com o destino ao reabrir
        else abertasF.push({forma:formaDp(l.forma), valor:l.valor, linha:i}); });
      return Object.assign({}, sF, dpReduz(sF, {op:"int_pedir", internoId:a.internoId, nome:a.nome, atendente:a.por||"", vendas:a.vendas||0, aPagar:a.aPagar||0, abertas:abertasF, pagos:pagosF}).patch);
    }
    // Conserto de 12/11/2026: a diferença do brinde sem conta que ficou FORA da fila do Direcionar (pedidos enviados antes desta versão) entra na fila como um pedido à parte ("PB"+id).
    case "FIN_FILA": {
      var lfQ = (s.lancFin||[]).find(function(x){ return x.internoId===a.internoId; });
      if(!lfQ || lfQ.conferido || lfQ.cancelado) return s;
      var cobertas = []; ((s.dp && s.dp.pix) || []).forEach(function(x){ if(x.internoId===a.internoId && x.status!=="cancelado" && !x._apagado) cobertas = cobertas.concat(x.linhas||[]); });   // 20/12/2026: conta todo pedido que vale (não só o que está na fila); pedido já direcionado + este conserto criava um segundo pedido para a mesma linha   // linhas do lançamento que já estão numa fila
      var abQ = []; lfQ.linhas.forEach(function(l, i){ if(l.tipo==="brinde" && !l.isento && !contasDefinidas(l) && cobertas.indexOf(i)<0) abQ.push({forma:l.forma==="link" ? "link" : (l.forma==="credito" || l.forma==="debito") ? "maquininha" : "pix", valor:l.valor, linha:i, brinde:true}); });
      if(!abQ.length) return s;
      var rsQ = lfQ.resumo || {};
      return Object.assign({}, s, dpReduz(s, {op:"int_pedir", idPedido:"PB"+a.internoId, internoId:a.internoId, nome:lfQ.nome, atendente:lfQ.por||"", vendas:rsQ.vendido||0, aPagar:rsQ.aPagar||0, abertas:abQ, pagos:[]}).patch);
    }
    case "FIN_ETAPA": {
      return com(s, {lancFin:(s.lancFin||[]).map(function(x){ return x.id!==a.id ? x : Object.assign({}, x, a.patch); })});
    }
    case "FIN_LINHA": {
      return sincCompFornecedor(sincContasRep(com(s, {lancFin:(s.lancFin||[]).map(function(x){ if(x.id!==a.id) return x;
        var linhas = x.linhas.map(function(l,i){ return i===a.i ? Object.assign({}, l, a.patch, a.patch && a.patch.partes ? {manual:true} : null) : l; });
        x = pxAplicar(s.px, Object.assign({}, x, {linhas:linhas}), s.lancFin); linhas = x.linhas;   // definida a conta do link/cartão, o Pix da mesma venda se resolve sozinho
        if(x.origem==="rep" || x.origem==="func") linhas = linhas.map(function(l){ return l.tipo==="pagamento" && !l.isento && contasDefinidas(l) && !l.enviada ? Object.assign({}, l, {enviada:true}) : l; });   // pedido da representante: definiu a conta, ela já vê (sem o "OK, enviar")
        return Object.assign({}, x, {linhas:linhas, conferido:!!x.finalizado && lancamentoConferido(linhas), conferidoPor:a.por||x.conferidoPor});
      })})), s.lancFin);
    }
    // Representante pede a conta de um pagamento do acerto (só forma + valor): sobe na hora no Controle de pagamentos, o app dela não espera
    case "REP_PAG": {
      if(a.op==="pedir"){ if(!a.kitId || !a.pid || !(a.valor>0)) return s;
        if(pidEmOutroKit(s, a.pid, a.kitId)) return com(s, {}, "Esse pagamento ficou com o código de outro acerto e não foi enviado. Exclua e lance de novo.", "atencao");   // 02/12/2026: nunca junta pagamento de dois acertos
        // trava de repetição (Marcus, 30/11/2026: a mesma revendedora apareceu 3 vezes no Direcionar, 3 pedidos de R$ 928,20 para um acerto de R$ 928,20): o que já foi pedido neste acerto, mais este pedido, não passa do "A pagar". Pedido repetido não entra de novo; pagar em duas partes continua valendo. Cancelado não conta.
        var apPed = a.ctx && a.ctx.aPagar>0 ? a.ctx.aPagar + (Number(a.ctx.dividaAnt)||0) : 0;   // 04/12/2026: com a dívida anterior em aberto o teto é acerto + dívida (o pedido leva a parte da dívida em "divida")
        if(apPed && !a.acima && !((s.dp && s.dp.pix) || []).some(function(x){ return x.pid===a.pid; })){   // a.acima: a pessoa confirmou na tela que o pedido passa do total (10/12/2026, Marcus). Sumiu na junção da v0.21.538 e voltou em 16/12; scripts/testar-pedido-acima-do-total.mjs roda no CI
          var jaPed = jaPedidoNoAtendimento(s.dp && s.dp.pix, a.kitId, agora);   // 23/12/2026: só os pedidos desta visita (Pix de um acerto anterior no mesmo kit não conta)
          if(jaPed + a.valor > apPed + 0.009) return com(s, {}, jaPed>0.009 ? "Esse acerto já tem pedido de pagamento. Nada foi enviado de novo." : "O valor passa do total a pagar do acerto. Nada foi enviado ao financeiro.", "atencao"); }
        var sPed = com(s, {lancFin:repPedirConta(s.lancFin, s.px, a, agora)});   // sem aviso de sucesso: o botão só vira "Aguardando" (Marcus, 27/11/2026)
        var fmL = {pix:"Pix", link:"Link de pagamento", credito:"Cartão de crédito", debito:"Cartão de débito"}[a.forma] || a.forma;
        var sPed2 = Object.assign({}, sPed, dpReduz(sPed, {op:"rep_pedir", kitId:a.kitId, pid:a.pid, rev:a.rev, rep:a.rep, forma:a.forma, parcelas:a.parcelas, valor:a.valor, divida:a.divida||0, obs:"Pagamento"+(a.parcelas>1 ? " em "+a.parcelas+"x" : "")+" · pedido pelo admin das representantes", comprovante:a.anexo && a.anexo.nome ? {nome:a.anexo.nome} : null}).patch);
        return autoMaqRep(sincContasRep(Object.assign({}, sPed2, dpReduz(sPed2, {op:"rep_ctx", kitId:a.kitId, ctx:a.ctx}).patch)), "r"+a.pid); }
      if(a.op==="ctx") return Object.assign({}, s, dpReduz(s, {op:"rep_ctx", kitId:a.kitId, ctx:a.ctx}).patch);
      // 02/12/2026 (Lucas): a representante troca a forma enquanto o pedido espera a conta. A linha do acerto muda junto e o Direcionar é avisado de novo.
      if(a.op==="forma"){ var dFm = ((s.dp && s.dp.pix) || []).find(function(x){ return x.pid===a.pid && x.kitId===a.kitId; });
        if(!dFm || dFm.status!=="fila") return com(s, {}, "O financeiro já respondeu este pagamento. Exclua e lance de novo.", "atencao");
        if(!pedeConta(a.forma)) return com(s, {}, "Escolha Pix, crédito, débito ou link.", "atencao");
        var rFm = dpReduz(s, {op:"forma_pedido", id:dFm.id, n:0, forma:a.forma==="link" ? "link" : (a.forma==="credito" || a.forma==="debito") ? "maquininha" : "pix", por:a.rep||""}); if(!rFm.patch.dp) return com(s, {}, rFm.msg, "atencao");
        var lfFm = (s.lancFin||[]).map(function(x){ if(x.id!==idPedidoRep(a.kitId)) return x; return Object.assign({}, x, {linhas:x.linhas.map(function(l){ return l.pid===a.pid ? Object.assign({}, l, {forma:a.forma, parcelas:a.forma==="credito" ? (a.parcelas||l.parcelas||1) : 1}) : l; })}); });
        var obsFm = "Pagamento"+(a.forma==="credito" && a.parcelas>1 ? " em "+a.parcelas+"x" : "")+" · pedido pelo admin das representantes";
        var dpFm = Object.assign({}, rFm.patch.dp, {pix:rFm.patch.dp.pix.map(function(x){ return x.id===dFm.id ? Object.assign({}, x, {obs:obsFm}) : x; })});
        return autoMaqRep(com(s, {lancFin:lfFm, dp:dpFm}, rFm.msg), dFm.id); }
      // 16/12/2026 (Leonardo): trocar o arquivo também depois que a conta chega, até o financeiro confirmar. Conta, valor e divisão ficam (domain/comprovantes-rep.js)
      if(a.op==="comprovante"){ var rCp = repComprovante(s.lancFin, a.kitId, a.pid, a.anexo, ((s.dp && s.dp.pix) || []).find(function(x){ return x.pid===a.pid; }));
        if(!rCp.ok) return com(s, {}, "O financeiro já confirmou este pagamento. O comprovante não foi trocado.", "atencao");
        var sCp = Object.assign({}, s, {lancFin:rCp.lancFin});   // os outros comprovantes que ela juntou ficam (10/12/2026)
        return sincCompFornecedor(com(Object.assign({}, sCp, dpReduz(sCp, {op:"rep_comp", pid:a.pid, nome:a.anexo ? a.anexo.nome : ""}).patch), {}, a.anexo ? "Comprovante enviado ao financeiro" : "Comprovante removido")); }
      // 10/12/2026 (Marcus, casos Vanessa e Jessica): "+ Anexar mais comprovantes" no mesmo pagamento (domain/comprovantes-rep.js). Não cria pedido nem confirma nada.
      // 15/12/2026: este trecho sumiu na junção da v0.21.538 e os arquivos a mais se perdiam sem aviso; scripts/testar-varios-comprovantes-rep.mjs agora roda no CI.
      if(a.op==="comprovante_extra"){ if(!a.kitId || !a.pid || !(a.anexo || a.tirar)) return s;
        return com(s, {lancFin:repExtraComprovante(s.lancFin, a.kitId, a.pid, {anexo:a.anexo, tirar:a.tirar, trocar:a.trocar})}, a.anexo ? "Comprovante enviado ao financeiro" : "Comprovante retirado"); }
      if(a.op==="remover"){ var sRem = com(s, {lancFin:repRemoverPedido(s.lancFin, a.kitId, a.pid)}); var sRem2 = Object.assign({}, sRem, dpReduz(sRem, {op:"rep_remover", pid:a.pid}).patch); return a.ctx ? Object.assign({}, sRem2, dpReduz(sRem2, {op:"rep_ctx", kitId:a.kitId, ctx:a.ctx}).patch) : sRem2; }
      return s;
    }
    case "INT_REMOVER":
      return com(s, {internos:(s.internos||[]).filter(function(x){ return x.id!==a.id; })}, "Atendimento removido da agenda");
    case "INT_REMARCAR":
      return com(s, {internos:(s.internos||[]).map(function(x){ return x.id!==a.id ? x : Object.assign({}, x, {remarcacoesLista:(x.remarcacoesLista||[]).concat([{isenta:!!a.isenta, motivo:a.isenta ? (a.motivo||"") : "", em:agora}])}); })});
    case "INT_REMARCAR_REMOVER":
      return com(s, {internos:(s.internos||[]).map(function(x){ return x.id!==a.id ? x : Object.assign({}, x, {remarcacoesLista:(x.remarcacoesLista||[]).filter(function(r,i){ return i!==a.indice; })}); })});
    // Kit retornando (10/11/2026): vai a venda de novo, como kit novo. Sem acerto, sem pagamento: escolhe o kit (60 min), a atendente explica as regras, a revendedora assina. Não cria acerto no Consolidado.
    case "INT_RETORNANDO_FIM": {
      var itR = (s.internos||[]).find(function(x){ return x.id===a.id; }); if(!itR) return s;
      var vR = (s.regrasConsignado.versoes||[]).find(function(v){ return v.id===itR.regrasVersaoId; }) || versaoVigente(s); if(!vR) return s;
      var modR = modalidadeDe(s, itR.nome), vEfR = versaoEfetiva(vR, modR, comissaoEspecialDe(s, itR.nome));
      var zeroR = calcularAcerto({vendaBruta:0, devolvida:0, garantia:0, vez:0, valorPago:0, atrasoDias:0, diasQuitacao:0, semTaxa:true}, vEfR);
      var prR = Object.assign({}, s.perfisRev||{}); prR[itR.nome] = Object.assign({}, prR[itR.nome], {termoConsignado:{ts:agora, assinatura:a.assinatura||null, regras:a.regrasPassadas||[], versaoId:vR.id, por:a.por||"", origem:"interno", semExplicacao:!!a.semExplicacao, saiuSemAssinar:!!a.saiuSemAssinar}});
      return com(s, {perfisRev:prR, internos:(s.internos||[]).map(function(x){ return x.id!==a.id ? x : Object.assign({}, x, {status:"acertado", tipo:x.tipo==="kit_novo" ? "kit_novo" : "retornando", acerto:zeroR, acertoAssinado:!!a.assinatura, fimTs:agora, fim:new Date(agora).toTimeString().slice(0,5), atendeu:x.atendeu||a.por||"", escolhaFim:x.escolhaFim||agora}); })}, (itR.tipo==="kit_novo" ? "Kit novo" : "Kit retornando")+" de "+itR.nome+" finalizado");
    }
    case "INT_SIMPLES_FIM": {   // atendimento sem acerto (Brinde de indicação, Reposição, Troca de peça; 11/11/2026): registra a hora, quem atendeu e a anotação
      var itSm = (s.internos||[]).find(function(x){ return x.id===a.id; }); if(!itSm || itSm.status==="acertado") return s;
      var vSm = (s.regrasConsignado.versoes||[]).find(function(v){ return v.id===itSm.regrasVersaoId; }) || versaoVigente(s); if(!vSm) return s;
      var zeroSm = calcularAcerto({vendaBruta:0, devolvida:0, garantia:0, vez:0, valorPago:0, atrasoDias:0, diasQuitacao:0, semTaxa:true}, versaoEfetiva(vSm, modalidadeDe(s, itSm.nome), comissaoEspecialDe(s, itSm.nome)));
      return com(s, {internos:(s.internos||[]).map(function(x){ return x.id!==a.id ? x : Object.assign({}, x, {status:"acertado", acerto:zeroSm, acertoAssinado:false, fimTs:agora, fim:new Date(agora).toTimeString().slice(0,5), atendeu:x.atendeu||a.por||""}); })}, "Atendimento finalizado");
    }
    case "INT_ACERTO_REGISTRAR": {
      var it = (s.internos||[]).find(function(x){ return x.id===a.id; }); if(!it) return s;
      var vBase = (s.regrasConsignado.versoes||[]).find(function(v){ return v.id===it.regrasVersaoId; }) || versaoVigente(s); if(!vBase) return s;
      if(it.status==="acertado" && (s.acertosConsignado||[]).some(function(r0){ return r0.internoId===it.id && r0.tipo==="acerto"; })) return s;   // 28/11/2026: dois cliques em Finalizar não gravam dois acertos
      var modI = a.modalidade || modalidadeDe(s, it.nome), antigaI = !!a.regraAntiga && modI!=="prata";   // comissão antiga: a revendedora questionou (Marcus, 16/11/2026); vale só neste acerto
      var vEf = versaoEfetiva(antigaI ? versaoComissaoAntiga(vBase) : vBase, modI, comissaoEspecialDe(s, it.nome));   // comissão especial da revendedora (Edna, 09/11/2026)
      var abI = abaterDividas(s, it.nome, a.pagamentos, null);
      var remI = remarcacoesDoAtendimento(it, s.revInternas);   // 28/12/2026 (caso Kauane): as mesmas remarcações que a tela mostra (sem as de ciclo já fechado)
      // CÁLCULO ÚNICO (Marcus, 28/11/2026): mesma conta da tela do Atendimento Sorelly (sem taxa de deslocamento, com o desconto de brinde por atraso de chegada). Sem formulário, vale a conta de antes.
      var ctI = a.formSnapshot ? contaDoRegistro({regraAntiga:antigaI, brindeFator:a.brindeFator, versaoBase:vBase, modalidade:modI, especial:comissaoEspecialDe(s, it.nome), vez:vezCobravel(remI), form:a.formSnapshot, condicionais:[], semTaxa:true, novaChanceUsada:novaChanceUsada(s.acertosConsignado, it.nome),
        dividaAnterior:dividasAnteriores(s.acertosConsignado, it.nome).reduce(function(t, x){ return t+x.falta; }, 0)}) : null;
      if(ctI && ctI.bloqueio) return com(s, {}, ctI.bloqueio, "alerta");   // 28/11/2026: brinde escolhido sem direito não fecha o acerto
      var vUsoI = ctI && ctI.versao ? ctI.versao : vEf; if(vUsoI.condicoes===2) antigaI = false;   // versão aplicada na data do acerto; a comissão antiga não existe nas condições de 28/11/2026
      var resI = ctI ? ctI.res : calcularAcerto({vendaBruta:a.vendaBruta, devolvida:0, garantia:a.garantia||0, vez:vezCobravel(remI),
        valorPago:(a.valorPago||0) > abI.pago+0.009 ? a.valorPago : Math.max(0, (a.valorPago||0)-abI.total), atrasoDias:(modI==="prata" || vEf.novas) ? (a.atrasoDias||0) : 0, diasQuitacao:a.diasQuitacao||0, semTaxa:true}, vEf);
      if(a.recusouNegociar) resI = Object.assign({}, resI, {brindeNormal:0, brindeSelect:0, fatorPagamento:0});
      var regI = Object.assign({id:"AC"+agora, internoId:it.id, rev:it.nome, rep:"Atendimento interno", origem:"interno", tipo:"acerto",
        data:isoDia(new Date(agora)), regrasVersaoId:vUsoI.id, regrasCondicoes:vUsoI.condicoes||1, regraAntiga:antigaI, modalidade:modI, atrasoDias:a.atrasoDias||0, diasQuitacao:a.diasQuitacao||0, abatidoDivida:abI.total, regrasNovas:vUsoI.novas ? copiaNovas(vUsoI.novas) : null, hora:new Date(agora).toTimeString().slice(0,5), vendaBruta:a.vendaBruta, garantia:a.garantia||0, pecasCond:a.pecasCond||0,
        reagendamentos:remI.length, formSnapshot:a.formSnapshot||null, recebimento:null,
        pecasVendidas:a.pecasVendidas||null, pecasBrinde:a.pecasBrinde||null, pecasTrocas:a.pecasTrocas||null, pecasADevolver:a.pecasADevolver!=null ? a.pecasADevolver : null,
        condicionaisSelecionadas:a.condicionaisSelecionadas||[], pagamentos:a.pagamentos||[], acordo:a.acordo||null, recusouNegociar:!!a.recusouNegociar,
        brindesLancados:ctI && ctI.brindeBloqueado ? [] : (a.brindesLancados||[]), excedenteBrinde:ctI ? ctI.excedenteBrinde : (a.excedenteBrinde||0), contaUnica:!!ctI, totalAPagar:ctI ? ctI.totalAPagar : null, cobrancasAParte:ctI ? ctI.cobrancasAParte : null,
        memoria:ctI ? ctI.memoria : null, garantiaUsada:ctI ? ctI.garantiaUsada : null, creditoGarantiaSobra:ctI ? ctI.garantiaSobra : 0, novaChance:!!(ctI && ctI.novaChance), pecasProxCodigos:a.pecasProxCodigos||[], pecasProxLiberadas:a.pecasProxLiberadas||0,
        kitNovoOk:!!a.kitNovoOk, expositoresMarcados:a.expositoresMarcados||[], assinatura:a.assinatura||null, regrasLidas:!!a.regrasLidas, por:a.por||"", inicioTs:it.inicioTs||null, fimTs:it.fimTs||null}, resI);
      // termo assinado: fica na ficha da revendedora (quando ela voltar no mês seguinte, aparece que leu, confirmou e assinou)
      var prT = Object.assign({}, s.perfisRev||{}); prT[it.nome] = Object.assign({}, prT[it.nome], (a.regrasLidas ? {termoConsignado:{ts:agora, assinatura:a.assinatura||null, regras:a.regrasPassadas||[], versaoId:vBase.id, por:a.por||"", origem:"interno", semExplicacao:!!a.semExplicacao, saiuSemAssinar:!!a.saiuSemAssinar}} : {}), a.kitNovoOk && versaoDaEntrega(s) ? {regrasEntregaId:versaoDaEntrega(s).id, regrasEntregaEm:hojeIso()} : {});
      // registro na ficha: este acerto foi cobrado pela comissão antiga; o próximo acerto volta sozinho para a regra nova
      if(antigaI) prT[it.nome] = Object.assign({}, prT[it.nome], {historicoRegras:((prT[it.nome]||{}).historicoRegras||[]).concat([{ts:agora, tipo:"comissao_antiga", acertoId:"AC"+agora, por:a.por||"", motivo:"A revendedora questionou a regra nova. Acerto cobrado pela comissão antiga; o próximo acerto vale a regra nova."}])});
      return com(s, {lp:(s.lp ? usarLinksNoAcerto(s.lp, a.pagamentos, "AC"+agora, agoraSPLp(), a.por) : null) || s.lp, perfisRev:prT, internos:(s.internos||[]).map(function(x){ return x.id!==a.id ? x : Object.assign({}, x, {status:"acertado", regraAntiga:antigaI, acerto:resI, acertoAssinado:!!a.assinatura, formSnapshot:a.formSnapshot||null, bipou:a.bipou||x.bipou||"", atendeu:x.atendeu||a.por||"", kitNovo:!!a.kitNovoOk, continua:a.continuidade||"", renovaDia:a.renovaDia||"", novaCond:a.novaCond||"", vendaApp:a.vendaBruta||0}); }),
        // 16/11/2026 (Sthefany, Stefany Winter): "Renova outro dia" vai para a lista da agendadora (Atendimento interno › Revendedoras) como A contatar, com o dia combinado em "Próximo acerto"; a Tamara liga e agenda a retirada do próximo kit
        revInternas:(a.continuidade==="outro_dia" && a.renovaDia) ? (s.revInternas||[]).map(function(r){ return (r.id===it.revIntId || r.nome===it.nome) ? Object.assign({}, r, {proximoManual:a.renovaDia, situacao:"contatar", agend:null, internoId:null}) : r; }) : s.revInternas,
        acertosConsignado:[regI].concat(aplicarAbatimento(s.acertosConsignado||[], abI, (a.pagamentos||[])[0], regI.id, agora))},
        "Acerto de "+it.nome+" registrado: "+BK(resI.valorAcerto)+" (comissão "+BK(resI.comissao)+")");
    }
    // Reposição ou expositor: nunca passa pela tabela de faixas, comissão fixa (kit) ou manual (reposição especial).
    case "REPOSICAO_ENTREGAR": {
      k = kitDe(s, a.id); if(!k) return s;
      if(k.reposicaoEntregue) return com(s, {}, "Reposição de "+k.rev+" já foi entregue");   // nunca grava duas vezes (toque duplo ou voltar e refazer), 05/11/2026
      var comissaoFixa = a.especial ? (a.comissaoManual||0) : ((s.comis||{}).reposicao!=null ? s.comis.reposicao : 15);   // R$ 15 por reposição entregue (Configurador de comissões)
      var registroRep = {id:"AC"+agora, kitId:k.id, rev:k.rev, rep:(function(){ var l = s.listagens.find(function(x){return x.id===k.lid;}); return l?l.rep:null; })(),
        tipo: a.especial ? "reposicao_especial" : "reposicao", tipoKit:"reposicao", data:isoDia(new Date(agora)), comissao:comissaoFixa, valorAcerto:0, vendaLiquida:0,
        hora:new Date(agora).toTimeString().slice(0,5), pagamentos:[], condicionaisSelecionadas:condicionaisDoKit(k).map(function(c){ return c.numero; }), recebimento:null, assinatura:a.assinatura||null, regrasLidas:!!a.regrasLidas};
      // a condicional assinada entregue na reposição sobe nas condicionais em aberto da revendedora
      var prR = Object.assign({}, s.perfisRev||{}), perR = Object.assign({}, prR[k.rev]||{}), abR = (perR.condicionaisAbertas||[]).slice();
      condicionaisDoKit(k).forEach(function(c){ if(!abR.some(function(x){ return x.numero===c.numero; })) abR.push({numero:c.numero, pecas:totaisDe(c).pecas}); });
      perR.condicionaisAbertas = abR; prR[k.rev] = perR;
      return com(s, {perfisRev:prR, acertosConsignado:[registroRep].concat(s.acertosConsignado||[]), kits: mapKit(s, a.id, function(){ return {reposicaoEntregue:true, comissaoFixa:comissaoFixa, status:"acertado"}; })},
        "Reposição de "+k.rev+" entregue"+(comissaoFixa ? " · comissão "+BK(comissaoFixa) : ""));
    }
    // Entrega de kit novo pela representante: condicionais enviadas, conferência das peças (divergência), regras lidas uma a uma
    // e assinatura digital da revendedora. Fica gravado no kit e no consolidado do consignado.
    case "KITNOVO_ENTREGAR": {
      k = kitDe(s, a.id); if(!k) return s;
      if(k.kitNovoEntregue) return s;   // toque duplo: a entrega (e a comissão de kit novo) só vale uma vez
      // RENOVAÇÃO (Marcus, 28/11/2026): novo kit entregue DEPOIS do acerto finalizado (Resumo do acerto › Liberar novo kit › conferência › assinatura).
      // Comissão: vale a regra de 02/11/2026 (domain/comissoes.js): "Acerto + kit paga SÓ a comissão do acerto"; o valor de kit novo é só da revendedora nova. Por isso a entrega NÃO vira registro "kit_novo_entrega":
      // fica gravada no kit e no próprio acerto (entregaKit + kitNovoOk). Quem já recebe pela regra do novo fluxo (acerto com kitNovoOk) continua recebendo uma vez só, pelo mesmo acerto.
      if(a.renovacao){
        var acRen = (s.acertosConsignado||[]).find(function(r0){ return r0.kitId===k.id && r0.tipo==="acerto" && !r0.cancelado; });
        if(!acRen) return com(s, {}, "Finalize o acerto antes de entregar o novo kit", "alerta");
        if(!a.assinatura) return com(s, {}, "O novo kit só sai com a assinatura da revendedora", "alerta");
        var entRen = {id:"KR"+agora, kitId:k.id, acertoId:acRen.id, rev:k.rev, rep:acRen.rep||null, tipo:"renovacao_entrega", data:isoDia(new Date(agora)), hora:new Date(agora).toTimeString().slice(0,5), em:agora,
          condicionais:a.condicionais||[], pecasTotal:a.pecasTotal||0, pecasFaltaram:a.pecasFaltaram||0, obsDivergencia:a.obsDivergencia||"", regrasLidas:a.regrasLidas||[], assinatura:a.assinatura,
          metodoConferencia:a.metodo||"", valorTotal:a.valorTotal||0};   // metodoConferencia: bipagem ou contagem_manual (30/11/2026)
        return com(s, {perfisRev:carimboEntrega(s, k.rev), kits: mapKit(s, a.id, function(){ return {kitNovoEntregue:entRen}; }),
          montadoras: (entRen.pecasFaltaram>0 && k.montId) ? ajustaDiv(s, k.montId, 1) : s.montadoras,
          acertosConsignado:(s.acertosConsignado||[]).map(function(r0){ return r0.id===acRen.id ? Object.assign({}, r0, {kitNovoOk:true, entregaKit:entRen}, r0.semNovoKit ? {semNovoKit:Object.assign({}, r0.semNovoKit, {retomadoEm:agora})} : {}) : r0; })},
          "Novo kit de "+k.rev+" entregue e assinado"+(entRen.pecasFaltaram ? " · "+entRen.pecasFaltaram+" peça(s) em falta" : ""));
      }
      var regEntrega = {id:"KN"+agora, kitId:k.id, rev:k.rev, rep:(function(){ var l = s.listagens.find(function(x){return x.id===k.lid;}); return l?l.rep:null; })(),
        tipo:"kit_novo_entrega", tipoKit:k.tipoKit||"kit_novo", data:isoDia(new Date(agora)), condicionais:a.condicionais||[], pecasTotal:a.pecasTotal||0,
        pecasFaltaram:a.pecasFaltaram||0, obsDivergencia:a.obsDivergencia||"", regrasLidas:a.regrasLidas||[], assinatura:a.assinatura||null,
        expositorFoto:!!((s.entregasKN||{})[k.id]||{}).fotoExpositor};   // foto do expositor montado: o R$ 35 de "kit novo + expositor" só libera com ela (28/10/2026)
      return com(s, {perfisRev:carimboEntrega(s, k.rev), kits: mapKit(s, a.id, function(){ return {kitNovoEntregue:regEntrega, status:"acertado"}; }),
        montadoras: (regEntrega.pecasFaltaram>0 && k.montId) ? ajustaDiv(s, k.montId, 1) : s.montadoras,
        acertosConsignado:[regEntrega].concat(s.acertosConsignado||[])},
        "Kit novo de "+k.rev+" entregue e assinado"+(regEntrega.pecasFaltaram ? " · "+regEntrega.pecasFaltaram+" peça(s) em falta" : ""));
    }
    // PRÓXIMO KIT (Marcus, 30/11/2026): decisões DEPOIS do acerto gravado, sempre no mesmo registro do acerto (nunca um acerto novo, nunca comissão sem entrega).
    case "ACERTO_NOVA_CHANCE": {
      k = kitDe(s, a.id); if(!k) return s;
      var acNC = (s.acertosConsignado||[]).find(function(r0){ return r0.kitId===k.id && r0.tipo==="acerto" && !r0.cancelado; });
      if(!acNC) return com(s, {}, "Finalize o acerto antes de dar a nova chance", "alerta");
      if(acNC.novaChance) return s;
      if(novaChanceUsada((s.acertosConsignado||[]).filter(function(r0){ return r0!==acNC; }), k.rev)) return com(s, {}, "Esta revendedora já usou a nova chance", "alerta");
      return com(s, {acertosConsignado:(s.acertosConsignado||[]).map(function(r0){ return r0===acNC ? Object.assign({}, r0, {novaChance:true, formSnapshot:r0.formSnapshot ? Object.assign({}, r0.formSnapshot, {novaChance:true}) : r0.formSnapshot}) : r0; })}, "Nova chance dada a "+k.rev);
    }
    case "KITNOVO_NAO_ENTREGAR": {
      k = kitDe(s, a.id); if(!k) return s;
      if(k.kitNovoEntregue) return s;   // já entregue: nada a registrar
      var acNK = (s.acertosConsignado||[]).find(function(r0){ return r0.kitId===k.id && r0.tipo==="acerto" && !r0.cancelado; });
      if(!acNK) return com(s, {}, "Finalize o acerto antes de registrar o novo kit", "alerta");
      if(!a.motivo || (a.motivo==="Outro" && !String(a.texto||"").trim())) return com(s, {}, "Informe o motivo de não entregar o novo kit", "alerta");
      if(acNK.semNovoKit && acNK.semNovoKit.motivo===a.motivo && (acNK.semNovoKit.texto||"")===(a.texto||"") && !acNK.semNovoKit.retomadoEm) return s;   // toque duplo
      return com(s, {acertosConsignado:(s.acertosConsignado||[]).map(function(r0){ return r0===acNK ? Object.assign({}, r0, {semNovoKit:{motivo:a.motivo, texto:a.texto||"", em:agora, por:a.por||""}}) : r0; })}, "Atendimento de "+k.rev+" concluído sem novo kit");
    }
    // RETIRADA DE EXPOSITORES (07/12/2026, diretoria): sem novo kit, a representante confere o que recolheu dos expositores cedidos (condicionais de expositor da DevMaster).
    // Grava SÓ no acerto do atendimento (retiradaExpositores). Não mexe no estoque nem dá baixa na condicional: a devolução de verdade continua no setor Expositores, quando chega na empresa.
    // O que não foi recolhido fica "Pendente". Pode registrar de novo (ex.: voltou e recolheu o resto); o acerto nunca é desfeito.
    case "EXPOSITORES_RETIRADA": {
      k = kitDe(s, a.id); if(!k) return s;
      var acEx = (s.acertosConsignado||[]).find(function(r0){ return r0.kitId===k.id && r0.tipo==="acerto" && !r0.cancelado; });
      if(!acEx) return com(s, {}, "Finalize o acerto antes de registrar a retirada", "alerta");
      if(k.kitNovoEntregue || acEx.entregaKit) return com(s, {}, "O novo kit foi entregue: os expositores ficam com a revendedora", "alerta");
      if(!acEx.semNovoKit) return com(s, {}, "Registre antes que o novo kit não foi entregue", "alerta");
      var itsEx = (a.itens||[]).filter(function(x){ return x && x.material && Number(x.qtd)>0; }).map(function(x){ var q = Math.floor(Number(x.qtd)), rt = Math.max(0, Math.min(q, Math.floor(Number(x.retirado)||0)));
        return {condicional:String(x.condicional||""), material:String(x.material).slice(0, 120), qtd:q, retirado:rt, situacao:rt>=q ? "Retirado" : rt>0 ? "Parcial" : "Pendente"}; });
      if(!itsEx.length) return com(s, {}, "Nenhum expositor para registrar", "alerta");
      var totQ = itsEx.reduce(function(t, x){ return t+x.qtd; }, 0), totR = itsEx.reduce(function(t, x){ return t+x.retirado; }, 0);
      var retEx = {em:agora, data:isoDia(new Date(agora)), por:a.por||"", rep:acEx.rep||"", itens:itsEx, qtd:totQ, retirados:totR, situacao:totR>=totQ ? "Completa" : totR>0 ? "Parcial" : "Pendente"};
      return com(s, {acertosConsignado:(s.acertosConsignado||[]).map(function(r0){ return r0===acEx ? Object.assign({}, r0, {retiradaExpositores:retEx}) : r0; })},
        "Retirada de expositores de "+k.rev+": "+totR+" de "+totQ+" recolhidos");
    }
    // Entrega do kit novo feita junto (app da representante + app da revendedora): a representante inicia; cada etapa só libera a próxima com o check das DUAS.
    case "KN_ENT_INICIAR": {
      k = kitDe(s, a.kitId); if(!k) return s;
      var entAtual = s.entregasKN || {};
      if(entAtual[k.id]) return s;
      var repKN = (function(){ var l = s.listagens.find(function(x){return x.id===k.lid;}); return l ? l.rep : null; })();
      var novaEnt = {};
      novaEnt[k.id] = {kitId:k.id, rev:k.rev, rep:repKN, inicio:agora, montou:k.montId ? nomeDe(k.montId) : null, bipou:k.bipId ? nomeDe(k.bipId) : null,   // fica salvo quem montou e quem bipou o kit
        checks:{}, semCelular:false, temExpositor:false, fotoExpositor:null, assinatura:null, status:"andamento"};
      return com(s, {entregasKN:Object.assign({}, entAtual, novaEnt)}, "Entrega do kit novo de "+k.rev+" iniciada");
    }
    case "KN_ENT_CHECK": {
      var entC = (s.entregasKN||{})[a.kitId]; if(!entC || entC.status==="concluida") return s;
      if(a.n > passoAtual(entC)) return s;                       // não dá para marcar uma etapa à frente
      var chN = Object.assign({}, entC.checks[a.n]); chN[a.quem] = chN[a.quem] ? null : agora;
      var chTodos = Object.assign({}, entC.checks); chTodos[a.n] = chN;
      var entN = {}; entN[a.kitId] = Object.assign({}, entC, {checks:chTodos});
      return com(s, {entregasKN:Object.assign({}, s.entregasKN, entN)}, null);
    }
    case "KN_ENT_SEMCEL": {
      var entS = (s.entregasKN||{})[a.kitId]; if(!entS) return s;
      var entSN = {}; entSN[a.kitId] = Object.assign({}, entS, {semCelular:!!a.v});
      return com(s, {entregasKN:Object.assign({}, s.entregasKN, entSN)}, a.v ? "Revendedora sem celular: confirmação só pela representante" : null);
    }
    case "KN_ENT_EXPOSITOR": {
      var entE = (s.entregasKN||{})[a.kitId]; if(!entE) return s;
      var entEN = {}; entEN[a.kitId] = Object.assign({}, entE, {temExpositor:!!a.v, fotoExpositor:a.v ? entE.fotoExpositor : null});
      return com(s, {entregasKN:Object.assign({}, s.entregasKN, entEN)}, null);
    }
    case "KN_ENT_FOTO": {
      var entP = (s.entregasKN||{})[a.kitId]; if(!entP) return s;
      var entPN = {}; entPN[a.kitId] = Object.assign({}, entP, {fotoExpositor:a.foto, fotoNome:a.nome||"", fotoEm:agora});
      return com(s, {entregasKN:Object.assign({}, s.entregasKN, entPN)}, "Foto do expositor anexada");
    }
    // Conferência das peças com a câmera (kit novo e acerto + kit): liberar → começar a bipar → bipar cada peça → finalizar. O que faltou ou veio
    // a mais sobe como ERRO de quem bipou o kit na empresa (Consolidado, Listagem, desconto da bipadora e histórico da revendedora).
    case "CONF_LIBERAR": case "CONF_INICIAR": case "CONF_REINICIAR": {
      var cb0 = Object.assign({}, s.confBip||{}), anC = cb0[a.kitId] || {};
      if(a.type==="CONF_LIBERAR") cb0[a.kitId] = Object.assign({}, anC, {lib:agora});
      else if(a.type==="CONF_INICIAR"){ cb0[a.kitId] = Object.assign({}, anC, {ini:agora, lidos:{}, erros:[], ultimo:null}); delete cb0[a.kitId].metodo; delete cb0[a.kitId].contagem; }   // 06/12/2026: trocar de contagem manual para bipagem não deixa o método antigo
      else if(anC.sel) cb0[a.kitId] = {sel:anC.sel}; else delete cb0[a.kitId];   // conferir de novo mantém só a escolha das condicionais
      return com(s, {confBip:cb0}, a.type==="CONF_LIBERAR" ? "Kit liberado: pode começar a bipar" : null);
    }
    // 05/11/2026: condicionais REAIS do kit, lidas da DevMaster (rota /api/representante/condicionais). Sem dado falso.
    case "KIT_CONDS_REAIS": {
      if(!kitDe(s, a.kitId)) return s;
      return com(s, {kits:mapKit(s, a.kitId, function(){ return {condsReais:a.conds||[], condsReaisEm:agora}; })}, null);
    }
    case "CONF_QTD": {   // 03/11/2026: conferência só por QUANTIDADE (ainda sem bipagem): contagem = {numeroDaCondicional: quantidade}
      var kQ = kitDe(s, a.kitId); if(!kQ) return s;
      if(!condicionaisConf(kQ, (s.confBip||{})[a.kitId]).length) return com(s, {}, "Sem condicional da DevMaster para este kit: não dá para conferir", "alerta");
      if(((s.confBip||{})[a.kitId]||{}).fim) return s;   // já contada: para contar de novo, primeiro "Contar de novo" (CONF_REINICIAR)
      var condsQ = condicionaisConf(kQ, (s.confBip||{})[a.kitId]), esperQ = 0, lidasQ = 0, faltasQ = [], sobrasQ = [];   // a representante conta tudo junto (as peças das condicionais vêm misturadas): compara só o TOTAL
      condsQ.forEach(function(c){ esperQ += totaisDe(c).pecas; });
      var ctQ = Math.max(0, parseInt(a.total, 10)||0); lidasQ = Math.min(esperQ, ctQ);
      if(ctQ<esperQ) faltasQ.push({cond:"", codigo:"Total do kit", desc:"", qtd:esperQ-ctQ}); else if(ctQ>esperQ) sobrasQ.push({codigo:"Total do kit", qtd:ctQ-esperQ});
      var nFQ = faltasQ.reduce(function(t,f){ return t+f.qtd; },0), nSQ = sobrasQ.reduce(function(t,x){ return t+x.qtd; },0);
      var resQ = {esperadas:esperQ, lidas:lidasQ, faltas:faltasQ, nFaltas:nFQ, sobras:sobrasQ, nSobras:nSQ, erros:nFQ, conds:condsQ.map(function(c){ return c.numero; }), porQuantidade:true};
      var anQ = (s.confBip||{})[a.kitId]||{};
      var ptQ = gravaConferencia(s, kQ, resQ, Object.assign({}, anQ, {lib:anQ.lib||agora, ini:agora, fim:agora, total:ctQ, resultado:resQ, erros:[]}), agora), bipQ = ptQ._bipadora; delete ptQ._bipadora;
      return com(s, ptQ, nFQ>0 ? "Quantidade conferida: faltaram "+nFQ+" peça(s), erro de bipagem de "+bipQ : "Quantidade conferida: "+lidasQ+" de "+esperQ+" peças");
    }
    // ENTREGA DO PRÓXIMO KIT (30/11/2026, Marcus): a representante escolhe quais condicionais saem. Só antes de começar a conferir.
    case "CONF_SELECIONAR": {
      // 06/12/2026 (Marcus, reversibilidade): a escolha NÃO trava mais depois de começar a bipar. Tirar uma condicional remove só as peças conferidas DELA (as outras ficam).
      // Mudar a escolha de uma conferência já concluída reabre a conferência (o resultado fechado deixa de valer). Só a entrega JÁ assinada (kitNovoEntregue) fica protegida.
      var kS = kitDe(s, a.kitId), cfS = (s.confBip||{})[a.kitId] || {}; if(!kS || kS.kitNovoEntregue) return s;
      var existeS = condicionaisDoKit(kS).map(function(c){ return c.numero; }), selS = (a.sel||[]).filter(function(n, i, v){ return existeS.indexOf(n)>=0 && v.indexOf(n)===i; });
      var antesS = Array.isArray(cfS.sel) ? cfS.sel : [], tiradasS = antesS.filter(function(n){ return selS.indexOf(n)<0; });
      var novoS = Object.assign({}, cfS, {sel:selS});
      if(tiradasS.length && cfS.lidos){ var lidosS = {}; Object.keys(cfS.lidos).forEach(function(ch){ if(tiradasS.indexOf(ch.split("|")[0])<0) lidosS[ch] = cfS.lidos[ch]; }); novoS.lidos = lidosS; novoS.ultimo = null; }
      if(cfS.fim){ ["fim", "resultado", "total", "nota", "notaEm", "contagem", "metodo"].forEach(function(ch){ delete novoS[ch]; }); if(cfS.metodo==="contagem_manual" || !Object.keys(novoS.lidos||{}).length) delete novoS.ini; }
      var cbS = Object.assign({}, s.confBip||{}); cbS[a.kitId] = novoS;
      return com(s, {confBip:cbS}, null);
    }
    // CONTAGEM MANUAL por condicional (30/11/2026): a representante informa quantas peças contou em cada condicional. Não cria bipagem individual (lidos vazio); o método fica gravado como contagem manual.
    // Diferença: falta vira erro de quem bipou o kit (mesma regra da conferência por quantidade); sobra fica só registrada.
    case "CONF_CONTAGEM": {
      var kM = kitDe(s, a.kitId), cfM = (s.confBip||{})[a.kitId] || {}; if(!kM || kM.kitNovoEntregue) return s;   // 06/12/2026: contagem já registrada pode ser corrigida até a entrega ser assinada
      var condsM = condicionaisConf(kM, cfM); if(!condsM.length) return com(s, {}, "Escolha as condicionais antes de contar", "alerta");
      var ctM = a.contagem||{}, esperM = 0, lidasM = 0, faltasM = [], sobrasM = [], porCondM = [];
      condsM.forEach(function(c){ var ex = totaisDe(c).pecas, ct = Math.max(0, parseInt(ctM[c.numero], 10)||0); esperM += ex; lidasM += Math.min(ex, ct);
        if(ct<ex) faltasM.push({cond:c.numero, codigo:"Condicional "+c.numero, desc:"", qtd:ex-ct}); else if(ct>ex) sobrasM.push({codigo:"Condicional "+c.numero, qtd:ct-ex});
        porCondM.push({cond:c.numero, esperado:ex, contado:ct}); });
      if(cfM.fim && cfM.metodo==="contagem_manual" && JSON.stringify(cfM.contagem)===JSON.stringify(porCondM)) return s;   // mesma contagem de novo (toque duplo): não repete o histórico
      var nFM = faltasM.reduce(function(t,f){ return t+f.qtd; },0), nSM = sobrasM.reduce(function(t,x){ return t+x.qtd; },0);
      var resM = {esperadas:esperM, lidas:lidasM, faltas:faltasM, nFaltas:nFM, sobras:sobrasM, nSobras:nSM, erros:nFM, conds:condsM.map(function(c){ return c.numero; }), porQuantidade:true, metodo:"contagem_manual", porCondicional:porCondM};
      var ptM = gravaConferencia(s, kM, resM, Object.assign({}, cfM, {lib:cfM.lib||agora, ini:agora, fim:agora, lidos:{}, erros:[], metodo:"contagem_manual", contagem:porCondM, resultado:resM}), agora), bipM = ptM._bipadora; delete ptM._bipadora;
      return com(s, ptM, nFM>0 ? "Contagem manual registrada: faltaram "+nFM+" peça(s), erro de bipagem de "+bipM : "Contagem manual registrada: "+lidasM+" de "+esperM+" peças");
    }
    case "CONF_NOTA": {   // a representante anota as peças que faltaram (conferência por quantidade); fica no registro da conferência
      var cbN = Object.assign({}, s.confBip||{}), anN = cbN[a.kitId]; if(!anN || !anN.fim) return s;
      cbN[a.kitId] = Object.assign({}, anN, {nota:String(a.nota||"").slice(0, 200), notaEm:agora});
      return com(s, {confBip:cbN}, "Peças que faltaram anotadas");
    }
    // 3 listagens de EXEMPLO para ver o app da funcionária e a Listagem do admin (09/11/2026, Marcus). Tudo com id LEX/KX; "limpar" tira só o exemplo.
    case "SIM_LISTAGENS_EXEMPLO": {
      var idsEx = s.listagens.filter(function(x){ return String(x.id).indexOf("LEX")===0; }).map(function(x){ return x.id; });
      var base = {listagens:s.listagens.filter(function(x){ return idsEx.indexOf(x.id)<0; }), kits:s.kits.filter(function(k){ return idsEx.indexOf(k.lid)<0; }), registros:(s.registros||[]).filter(function(x){ return !x.ex; })};
      if(a.limpar) return com(s, base, "Listagens de exemplo removidas");
      var pamEx = (s.montadoras||[]).find(function(m){ return m.nome==="Pamela"; }), outrasEx = (s.montadoras||[]).filter(function(m){ return !pamEx || m.id!==pamEx.id; }).map(function(m){ return m.id; });
      var hojeEx = isoDia(new Date(agora)), M = function(min){ return agora - min*60000; };
      var LX = [
        {id:"LEX1", rep:"Dayanne", destino:"Curitiba", viagem:false, horario:"10:00", kits:[
          ["Andrielle Taborda","Tatuquara","acerto_kit",12000,"bipado"],["Silvana Ramos","Sitio Cercado","acerto_kit",8000,"bipando"],["Beatriz Nogueira","Portão","kit_novo",7000,"montado"],
          ["Vanessa Prado","Água Verde","reposicao",2500,"montando"],["Marcia Camargo","Bigorrilho","acerto_kit",9000,"pendente"],["Cintia Souza","Cajuru","acerto_kit",6000,"pendente"],
          ["Roberta Lemos","Batel","kit_novo",null,"semvalor"],["Patricia Lima","Fazendinha","acerto_kit",null,"semvalor"]]},
        {id:"LEX2", rep:"Lysie", destino:"Curitiba", viagem:false, horario:"14:00", kits:[
          ["Camila Duarte","Pinheirinho","acerto_kit",10000,"montado"],["Daiane Rocha","Boqueirão","acerto_kit",5000,"montando"],["Elisangela Matos","Uberaba","kit_novo",7000,"pendente"],
          ["Fabiana Alves","Hauer","reposicao",2000,"retirado"],["Gisele Pires","CIC","acerto_kit",null,"semvalor"],["Helena Barros","Santa Felicidade","acerto_kit",14000,"supervisao"]]},
        {id:"LEX3", rep:"Thalita", destino:"Ponta Grossa", viagem:true, horario:"16:00", kits:[
          ["Ingrid Moura","Centro PG","acerto_kit",20000,"pendente"],["Joana Telles","Oficinas PG","acerto_kit",12000,"montando"],["Karina Vaz","Uvaranas PG","acerto_kit",9000,"bipado"],
          ["Leticia Gomes","Nova Ruséia PG","kit_novo",7000,"montado"],["Monica Reis","Contorno PG","acerto_kit",6000,"pendente"],["Natalia Cruz","Centro PG","reposicao",3000,"pendente"],
          ["Olivia Pinto","Boa Vista PG","acerto_kit",null,"semvalor"],["Paula Dias","Ronda PG","acerto_kit",15000,"supervisao"]]}];
      // vendas dos últimos 90 dias (peças por categoria) e preferências INVENTADAS para os kits de exemplo: servem para ver o COMO MONTAR (domain/kit-perfeito.js)
      var PERFIS_EX = [
        {mix:{"Colares ouro":14,"Colares prata":3,"Pulseiras ouro":6,"Pulseiras prata":2,"Conjuntos ouro":2,"Brincos grandes":3,"Brincos (B)":30,"Brincos Select (BB)":10,"Anéis":9,"Peças infantis":1}, pref:[{titulo:"Metal",texto:"Ouro 80% / Prata 20%"},{titulo:"Colares",texto:"Letras e pingentes delicados"},{titulo:"Brincos",texto:"Pequenos, sem argola grande"},{titulo:"Evitar",texto:"Peças religiosas"},{titulo:"Pulseiras",texto:"Finas, nada de pulseira larga"},{titulo:"Anéis",texto:"Tamanhos 14 a 18"},{titulo:"Conjuntos",texto:"Prefere conjunto com colar e brinco"},{titulo:"Pedras",texto:"Zircônia branca e rosa"},{titulo:"Brincos grandes",texto:"Só argola média, sem pendente longo"},{titulo:"Tornozeleira",texto:"Não vende"}]},
        {mix:{"Colares ouro":4,"Colares prata":12,"Pulseiras prata":8,"Pulseiras ouro":2,"Trios de argolas prata":2,"Brincos grandes":5,"Brincos (B)":18,"Anéis":16,"Peças masculinas":2}, pref:[{titulo:"Metal",texto:"Prata 70% / Ouro 30%"},{titulo:"Anéis",texto:"Tamanhos 16 a 22, lisos e com pedra"},{titulo:"Colares",texto:"Compridos"},{titulo:"Brincos",texto:"Argola e ear cuff"},{titulo:"Pulseiras",texto:"Riviera e corrente grossa"},{titulo:"Conjuntos",texto:"Poucos"},{titulo:"Pedras",texto:"Cristal azul e verde"},{titulo:"Masculino",texto:"Corrente e pulseira masculina"},{titulo:"Evitar",texto:"Peças religiosas e folheadas"}]},
        {mix:{"Colares ouro":9,"Colares prata":7,"Pulseiras ouro":5,"Pulseiras prata":4,"Conjuntos ouro":3,"Conjuntos prata":1,"Brincos grandes":2,"Brincos (B)":22,"Brincos Select (BB)":14,"Anéis":11,"Peças infantis":4}, pref:[{titulo:"Metal",texto:"Ouro 55% / Prata 45%"},{titulo:"Infantil",texto:"Gosta de peças infantis"},{titulo:"Brincos",texto:"Muitos brincos pequenos e BB"},{titulo:"Colares",texto:"Choker e colar curto"},{titulo:"Pulseiras",texto:"Berloque"},{titulo:"Anéis",texto:"Ajustáveis"},{titulo:"Pedras",texto:"Pérola e zircônia colorida"},{titulo:"Evitar",texto:"Peças muito grandes"},{titulo:"Observação",texto:"Cliente gosta de novidade em todo kit"}]}];
      var desigEx = (s.montadoras||[]).filter(function(m){ return m.encomendas; }).map(function(m){ return m.id; });
      var novasL = [], novosK = [], mont = (s.montadoras||[]).map(function(m){ return m.id; }), bip = (BIPADORAS||[]).map(function(b){ return b.id; });
      LX.forEach(function(L, li){
        novasL.push({id:L.id, rep:L.rep, destino:L.destino, viagem:L.viagem, horario:L.horario, data:hojeEx, fechada:false, retiradas:[]});
        L.kits.forEach(function(x, i){
          var st = x[4], sem = st==="semvalor", ex = {sem:sem, st:{}};
          var nk = kit(L.id, x[0], x[1], x[3] || 5000, i===0 && li===0, ex);
          nk.id = "KX"+(li+1)+"_"+(i+1); nk.ordem = i+1; nk.tipoKit = x[2]; nk.tipo = x[2]==="kit_novo" ? "kit_novo" : nk.tipo; nk.porApp = true; nk.fone = "";
          nk.cond = {nums:[], pegas:false, chkM:{}, chkB:{}, faltas:{}, impressas:{}, novas:[]}; nk.horaAtend = null; nk.remarcacoes = 0; nk.remarcacoesLista = []; nk.regrasVersaoId = null;
          if(!sem && x[2]!=="reposicao"){ var pf = PERFIS_EX[(li+i)%3]; nk.mix = pf.mix; nk.prefDemo = pf.pref; if(st==="pendente" && desigEx.length){ nk.prio = true; nk.designada = desigEx.shift(); } }   // a supervisão pediu este kit: cada montadora de Encomendas (as únicas que montam kit acima do limite) recebe um com vendas e preferências   // prioridade: os kits de exemplo com vendas e preferências saem primeiro na fila
          if(!sem){ nk.valor = x[3]; nk.status = st; nk.defPor = 11; nk.defEm = M(120); }
          var m1 = pamEx && st!=="montando" && i%2===0 ? pamEx.id : outrasEx[(li*3+i)%outrasEx.length], b1 = bip[(li+i)%bip.length];
          if(st==="montando"){ nk.montId = m1; nk.iniM = M(12); }
          if(st==="montado" || st==="supervisao" || st==="bipando" || st==="bipado" || st==="retirado"){ nk.montId = m1; nk.iniM = M(45); nk.fimM = M(20); nk.tempoM = nk.fimM ? nk.iniM - nk.fimM : null; nk.tempoM = 25*60000; }
          if(st==="bipando"){ nk.bipId = b1; nk.iniB = M(6); }
          if(st==="bipado" || st==="retirado"){ nk.bipId = b1; nk.iniB = M(15); nk.fimB = M(8); nk.valorReal = x[3]; }
          if(st==="retirado"){ nk.retEm = M(3); nk.retPor = L.rep; }
          novosK.push(nk);
        });
      });
      var avalEx = pamEx ? [["Camila Duarte",5,"Veio tudo do jeito que eu pedi. Gostei muito!","09/11"],["Andrielle Taborda",5,"Kit lindo e bem organizado.","08/11"],["Silvana Ramos",4,"Faltou só um brinco que pedi.","07/11"]].map(function(x){ return {tipo:"aval", ex:true, montId:pamEx.id, rev:x[0], nota:x[1], obs:x[2], dia:x[3]}; }) : [];
      return com(s, {listagens:base.listagens.concat(novasL), kits:base.kits.concat(novosK), registros:base.registros.concat(avalEx)}, "3 listagens de exemplo carregadas (Dayanne, Lysie e Thalita)");
    }
    // simulação da aba Apps (09/11/2026, Marcus): dá a situação (montando, montado, pronto...) a um kit de exemplo da listagem cheia, só para ver a tela
    case "SIM_STATUS_KIT": {
      var kSS = s.kits.find(function(x){ return x.rev===a.rev && x.lid===a.lid; }); if(!kSS || kSS.status===a.status) return s;
      return com(s, {kits:mapKit(s, kSS.id, function(){ return {status:a.status, valor:a.valor || kSS.valor || null}; })}, null);
    }
    case "SIM_REINICIAR_KIT": {   // atalhos Kit novo e Reposição da aba Apps: o kit de exemplo é refeito do zero toda vez (nada depende de teste guardado antes)
      var idsRK = s.kits.filter(function(x){ return x.rev===a.rev; }).map(function(x){ return x.id; });
      if(!idsRK.length) return s;
      var cbRK = Object.assign({}, s.confBip||{}), enRK = Object.assign({}, s.entregasKN||{}); idsRK.forEach(function(id){ delete cbRK[id]; delete enRK[id]; });
      var prRK = Object.assign({}, s.perfisRev||{}); if(prRK[a.rev]){ var ppRK = Object.assign({}, prRK[a.rev]); delete ppRK.condicionaisAbertas; delete ppRK.termoConsignado; prRK[a.rev] = ppRK; }
      return com(s, {kits:s.kits.filter(function(k){ return idsRK.indexOf(k.id)<0; }), confBip:cbRK, entregasKN:enRK, perfisRev:prRK, errosBipagem:(s.errosBipagem||[]).filter(function(x){ return idsRK.indexOf(x.kitId)<0; }), acertosConsignado:(s.acertosConsignado||[]).filter(function(r){ return idsRK.indexOf(r.kitId)<0; })}, null);
    }
    case "CONF_BIPAR": {
      var kB = kitDe(s, a.kitId), cfB = (s.confBip||{})[a.kitId]; if(!kB || !cfB || !cfB.ini || cfB.fim) return s;
      var cbB = Object.assign({}, s.confBip); cbB[a.kitId] = biparConf(condicionaisConf(kB, cfB), cfB, a.codigo);
      return com(s, {confBip:cbB}, null);
    }
    case "CONF_DESFAZER": {   // 30/11/2026: corrige UMA conferência equivocada da entrega (tira uma unidade de uma peça); só com a conferência aberta
      var kD = kitDe(s, a.kitId), cfD = (s.confBip||{})[a.kitId], chD = a.cond+"|"+a.codigo; if(!kD || !cfD || !cfD.ini || cfD.fim) return s;
      if(a.fora!==undefined){ var cbF0 = Object.assign({}, s.confBip); cbF0[a.kitId] = Object.assign({}, cfD, {erros:(cfD.erros||[]).filter(function(x, ix){ return ix!==a.fora; }), ultimo:null}); return com(s, {confBip:cbF0}, null); }   // 06/12/2026: desfaz uma peça "de outro kit" bipada por engano
      var nD = (cfD.lidos||{})[chD]||0; if(nD<=0) return s;
      var lidosD = Object.assign({}, cfD.lidos); if(nD<=1) delete lidosD[chD]; else lidosD[chD] = nD-1;
      var cbD = Object.assign({}, s.confBip); cbD[a.kitId] = Object.assign({}, cfD, {lidos:lidosD, ultimo:null});
      return com(s, {confBip:cbD}, null);
    }
    case "CONF_REABRIR": {   // 06/12/2026 (reversibilidade): reabre a conferência CONCLUÍDA para corrigir peças ou a contagem; só antes de a entrega ser assinada. Mantém as peças já conferidas.
      var kRb = kitDe(s, a.kitId), cfRb = (s.confBip||{})[a.kitId]; if(!kRb || kRb.kitNovoEntregue || !cfRb || !cfRb.fim) return s;
      var nRb = Object.assign({}, cfRb); ["fim", "resultado", "total", "nota", "notaEm"].forEach(function(ch){ delete nRb[ch]; }); if(cfRb.metodo==="contagem_manual" || (cfRb.resultado||{}).porQuantidade) delete nRb.ini;
      var cbRb = Object.assign({}, s.confBip); cbRb[a.kitId] = nRb;
      return com(s, {confBip:cbRb}, null);
    }
    case "CONF_FINALIZAR": {
      var kF = kitDe(s, a.kitId), cfF = (s.confBip||{})[a.kitId]; if(!kF || !cfF || !cfF.ini || cfF.fim) return s;
      var resF = resultadoConf(condicionaisConf(kF, cfF), cfF);
      var ptF = gravaConferencia(s, kF, resF, Object.assign({}, cfF, {fim:agora, resultado:resF}), agora), bipF = ptF._bipadora; delete ptF._bipadora;
      return com(s, ptF, resF.erros>0 ? "Conferência registrada: "+resF.erros+" erro(s) de bipagem de "+bipF : "Conferência concluída sem erros");
    }
    case "KN_ENT_CONCLUIR": {
      var entF = (s.entregasKN||{})[a.kitId]; if(!entF || entF.status==="concluida") return s;
      if(passoAtual(entF) < TOTAL_PASSOS) return s;   // só conclui com as etapas 1 a 15 feitas pelas duas
      var entFN = {}; entFN[a.kitId] = Object.assign({}, entF, {assinatura:a.assinatura||"assinado", status:"concluida", fim:agora});
      var kEntF = kitDe(s, a.kitId);
      return com(s, {entregasKN:Object.assign({}, s.entregasKN, entFN), perfisRev:kEntF ? carimboEntrega(s, kEntF.rev) : s.perfisRev}, null);
    }
    // Formas de pagamento editáveis (Representantes → Configurações): nome, se pede parcelas e a lista de descrições.
    case "FORMAS_PAGAMENTO_SET": return com(s, {formasPagamento:a.formas}, "Formas de pagamento atualizadas");
    // Nova versão das regras de comissão/brinde/remarcação: só vale a partir do próximo kit criado (kits em aberto mantêm a regra antiga carimbada).
    case "REGRAS_CONSIGNADO_ATUALIZAR": {
      // 28/11/2026 (Marcus: fonte única, nenhuma regra só no navegador): as regras do acerto mudam SÓ no código (domain/consignado.js) e chegam iguais a todos os computadores.
      // Esta ação criava uma versão que existia só neste navegador, até recarregar. Não cria mais nada.
      return com(s, {}, "As regras do acerto são definidas no código e valem iguais para todos. Peça a mudança ao desenvolvimento.", "alerta");
    }
    // Modelo do papel da condicional (Revendedoras › Condicional): guarda o texto de cada peça (cab, termo, nota, acerto) e o histórico das versões anteriores.
    case "CONDICIONAL_MODELO_SALVAR": {
      var cmA = s.condicionalModelo || MODELO_PADRAO;
      var cmH = (cmA.historico||[]).concat([{ts:Date.now(), por:a.por||"", campo:a.campo, texto:cmA[a.campo]}]).slice(-40);
      var cmN = Object.assign({}, cmA, {historico:cmH}); cmN[a.campo] = a.texto;
      return com(s, {condicionalModelo:cmN}, "Condicional: texto salvo");
    }
    case "PECAS": {
      var cp = JSON.parse(JSON.stringify(s.cfg)); if(a.max){ var lk = cp.pecasKit[a.i]; lk.qmax = lk.qmax || {}; lk.qmax[a.j] = a.valor; } else cp.pecasKit[a.i].q[a.j] = a.valor; return com(s, {cfg:cp});
    }
    case "RESET": try{ localStorage.removeItem(CHAVE); }catch(x){} return com(novo(), {}, "Dados de demonstra\u00e7\u00e3o restaurados");
    default: return s;
  }
}

// depois de qualquer ação: mudou o Controle de pagamentos, o cartão da maquininha única vai para a Maquininha Banho (sincMaqUnica)
// MULTAS LIVRES (04/12/2026): depois de qualquer mudança nas remarcações ou no atraso, se o kit JÁ TEM acerto finalizado, o registro do acerto é recalculado e o ajuste fica gravado (quem, quando, antes, depois, justificativa).
// Pagamentos e conferência da empresa não mudam. Devolve null quando o kit não tem acerto finalizado (nada a ajustar).
var EVENTO_MULTA = {KIT_REMARCAR:"remarcacao_nova", KIT_REMARCAR_EDITAR:"remarcacao_editada", KIT_REMARCAR_REMOVER:"remarcacao_retirada", KIT_PRE_ACERTO:"atraso", KIT_MULTAS:"restaurar"};
function ajustaAcertoDaMulta(s1, a, multaEdit, evento){
  var k = kitDe(s1, a.id), regs = s1.acertosConsignado || [], ix = -1; if(!k || k.status!=="acertado") return null;
  regs.forEach(function(r, i){ if(ix<0 && r && r.kitId===k.id && r.tipo==="acerto" && !r.cancelado) ix = i; });
  if(ix<0) return null;
  // a conta refaz com a MESMA versão de regras do acerto: as condições de 28/11 gravam regrasCondicoes 2
  var reg = regs[ix], lista = k.remarcacoesLista || [], dias = (k.preAcerto || {}).atrasoDias || 0;
  if(multaEdit===undefined && JSON.stringify(reg.remarcacoes||[])===JSON.stringify(lista) && (reg.atrasoDias||0)===dias) return s1;   // nada mudou no registro
  var out = ajustarRegistroMulta(reg, {remarcacoes:lista, atrasoDias:dias, multaEdit:multaEdit}, reg.regrasCondicoes===2 ? versaoCondicoes2() : versaoDoKit(s1, k), {por:a.por||"", em:Date.now(), justificativa:String(a.justificativa || a.motivo || (a.edicao && a.edicao.justificativa) || "").trim(), evento:evento || EVENTO_MULTA[a.type] || ""});
  var nova = regs.slice(); nova[ix] = out.reg;
  return com(s1, {acertosConsignado:nova}, "Multa ajustada no acerto de "+k.rev+(out.semRecalculo ? " (acerto antigo: valor não recalculado)" : ": devido de "+BK(out.ajuste.de.devido)+" para "+BK(out.ajuste.para.devido)), "atencao");
}
var SINC_PIX_FAMILIA = {FIN_LINHA:1, FIN_ETAPA:1, DP:1};
function reducerComSinc(s, a){ var n = reducer(s, a); if(n && s && n!==s && EVENTO_MULTA[a.type]){ var nm = ajustaAcertoDaMulta(n, a); if(nm) n = nm; }
  if(n && s && n!==s && (n.pf!==s.pf || n.cpe!==s.cpe)) n = garantirCharmeLinda(n);   // Charme e Linda (25/11/2026): o servidor pode devolver a lista antiga; o que faltar volta
  // 21/12/2026: Pix já pago em conta de sócio → Família. Só na ação de quem confirma ou mexe no pagamento (não na chegada de dados do servidor): dois navegadores abertos não lançam o mesmo Pix duas vezes.
  if(n && s && n!==s && n.ff && SINC_PIX_FAMILIA[a && a.type] && (n.lancFin!==s.lancFin || n.dp!==s.dp)) n = sincPixJaPagoFamilia(n);
  if(n && s && n!==s && a && a.type==="FIN_LINHA" && n.lancFin!==s.lancFin){ var nJ = sincPixJaPagoFornecedor(s, n, a); if(nJ.lancFin===s.lancFin) return nJ; n = ajustaPixJaPagoFamilia(s, nJ, a); }   // 22/12/2026: Pix já pago em conta de fornecedor → Negociações
  return n && s && n!==s && n.lancFin!==s.lancFin && n.pf ? sincMaqUnica(n, a, s.lancFin) : n; }
export { reducerComSinc as reducer, sincMaqUnica, sincPixJaPagoFamilia };
