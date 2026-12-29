// Sorelly Admin · montagem e bipagem — mobile/representante.js
// Extraído de sorelly_admin_montagem_bipagem.html sem alterar o corpo das funções.
import { LogoChat } from "@/apps/montagem/components/chat/chat-ui";
import { MensagensRep } from "@/apps/montagem/mobile/mensagens-rep";
import { api, efem, totalNaoLidas, useChat } from "@/apps/montagem/domain/chat-store";
import { contatoDaRepresentante, registrarRevendedora } from "@/apps/montagem/domain/chat-contatos";
import { codigoRetirada } from "@/apps/montagem/components/dialogos";
import { ETAPA } from "@/apps/montagem/components/fila";
import { KitsNovosRep } from "@/apps/montagem/components/kits-novos-rep";import { derivarAcerto, FORM_ACERTO_VAZIO, novaChanceUsada } from "@/apps/montagem/domain/acerto-derivado";
import { comisEfetiva, itensComissao, pctRepNoAcerto, totalDividaAnterior } from "@/apps/montagem/domain/comissoes";
import { mensagemEntrega, abrirPdfAcerto } from "@/apps/montagem/domain/mensagem-fechamento";
import { condicionaisConf, condicionaisDoKit, itensDe, reinicioDe, resumoSemMaterialNaVenda, totaisDe, totaisKit } from "@/apps/montagem/domain/conferencia-pecas";
import { NumeroAcerto } from "@/apps/montagem/lib/numero-acerto";
import { resumoDoRegistro, tabelasDoResumo, textoResumo } from "@/apps/montagem/domain/resumo-acerto";
import { confirmarNoBanco, recarregarModulos, vigiarPagamentos } from "@/apps/montagem/lib/sync-modulos";
import { anexosParaReenviar } from "@/apps/montagem/domain/anexo-nao-enviado";
import { CarregaConds } from "@/apps/montagem/mobile/conds-reais";
import { multaPendenteVale, atrasoAcerto, linhasAtraso, textoNegociacao, vezCobravel, versaoDoKit, versaoVigente, PARCELAS_CARTAO,
  AVISO_BB, NOVAS_PADRAO, MEDIA_N, codigoBrindeValido, materialNaoBrinde, AVISO_MATERIAL_BRINDE, normalizarCodigo, limitarCodigo, codigoPecaValido, formasPagamentoPadrao, textoRegras, textoRegrasPrata, versaoEfetiva, comissaoEspecialDe, modalidadeDe, MODALIDADE_LB, hojeIso } from "@/apps/montagem/domain/consignado";
import { TOLERANCIA_ACERTO } from "@/apps/montagem/domain/tolerancia-acerto";   // 06/12/2026: resto de até R$ 10,00 não trava o acerto por diferença de brinde
import { ComissoesRep } from "@/apps/montagem/mobile/comissoes-rep";
import { PedidoDataRep } from "@/apps/montagem/mobile/pedido-data-rep";
import { AgendaFicha, HistoricoFicha } from "@/apps/montagem/mobile/agenda-ficha-rep";
import { kitAgendadoDe } from "@/apps/montagem/mobile/agenda-ficha-dados";
import { NovaListagemRep } from "@/apps/montagem/mobile/nova-listagem-rep";
import { ListagensRep } from "@/apps/montagem/mobile/listagens-rep";
import { limiteReposSemana as limiteReposSemanaDe, reposicoesNaSemana } from "@/apps/montagem/domain/listagem-inclusao";
import { passouPrazo, prazoDaListagem } from "@/apps/montagem/domain/listagem-regras";
import { PreAcertoRep, TabelaPenalidades, MultaValorRep, HistoricoMultas, itensHistoricoMultas, ESTILO_PRE } from "@/apps/montagem/mobile/pre-acerto-rep";
import { PreAcertoSimples, MultasResumo } from "@/apps/montagem/mobile/pre-acerto-simples";   // 05/12/2026: pré-acerto simples, penalidade como sugestão
import { RESPONSAVEIS } from "@/apps/montagem/domain/ocorrencias-acerto";
import { montarPenalidades, decidir as decidirPenalidade, aplicadasParaConta, prazoDe } from "@/apps/montagem/domain/pre-acerto-sugestao";
import { TelaAssinatura } from "@/apps/montagem/mobile/assinatura";
import { CampoReaisAuto, CampoReais, CampoDinheiro, rotuloPagamento } from "@/apps/montagem/mobile/campos";
import { MenuForma } from "@/apps/montagem/mobile/menu-forma";
import { LinksDoAcerto, comprovanteDoLink, useLinksPagos } from "@/apps/montagem/mobile/links-pagamento-app";
import { linksDosPagamentos } from "@/apps/montagem/domain/link-pagamento";
import { nomeMaquininha } from "@/apps/montagem/lib/nome-conta";
import { EntregaKNRep } from "@/apps/montagem/mobile/kn-entrega-rep";
import { AvisoBip, CameraBipagem, conhecido, identificar, indexar, ModalRepetida, useRepetida } from "@/apps/montagem/mobile/bip-comum";
import { ContagemTotal } from "@/apps/montagem/mobile/conf-pecas";
import { bipeErro, bipeOk } from "@/apps/montagem/mobile/leitor-camera";
import { ConfEntregaKit } from "@/apps/montagem/mobile/conf-entrega-kit";
import { ConfDevolucao } from "@/apps/montagem/mobile/conf-devolucao";
import { nomeDe, REPRESENTANTES_VER } from "@/apps/montagem/domain/equipe";
import { capacidadeListagem, kitsNaListagem, listagemCheia } from "@/apps/montagem/domain/regras";
import { SEM_KIT, STATUS_LB, STATUS_TP, TIPO_KIT } from "@/apps/montagem/domain/status";
import { badge } from "@/apps/montagem/ui/badge";
import { comissaoRev, sugerido } from "@/apps/montagem/domain/vendas";
import { N1, hoje, hora, isoDia } from "@/apps/montagem/lib/format";
import { TelaRegrasComissoes } from "@/apps/montagem/mobile/regras-comissoes-app";
import { IPhone17ProMax } from "@/apps/montagem/mobile/iphone";
import { plim } from "@/apps/montagem/components/aviso-pagamentos";
import { minutosParaReabrir } from "@/apps/montagem/domain/reabrir-acerto";
import { idPedidoRep, pedeConta, pidEmOutroKit, novoPidPag, estadoPagRep, pagamentosDoPedido, pagamentosDoProprioAtendimento, pagamentosRecentes, jaPedidoNoAtendimento, condicionaisDoProprioAtendimento } from "@/apps/montagem/domain/pagamento-rep";
import { MAX_EXTRAS_REP, comprovantesDoPagamento, podeTrocarNoPagamento } from "@/apps/montagem/domain/comprovantes-rep";
import { LinhaComprovante } from "@/apps/montagem/mobile/linha-comprovante";
import { chavePixRep } from "@/apps/montagem/domain/pix-regras";
import { CartaoPixConta } from "@/apps/montagem/mobile/cartao-pix-conta";
import { creditosDaRevendedora } from "@/apps/montagem/domain/garantias-rev";
import { juntarCreditos, useCreditosGarantia } from "@/apps/montagem/mobile/creditos-garantia-app";
import { contextoBip, marcarDigitado } from "@/apps/montagem/lib/metricas-bip";
import { DEMO_REV, CENARIO_COMPLETO } from "@/apps/montagem/domain/acerto-exemplo";
import { RecebimentoRep } from "@/apps/montagem/mobile/revendedora";
var compDemo = function(forma, valor){ return "data:image/svg+xml;utf8,"+encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='320' height='200'><rect width='320' height='200' fill='#fff'/><text x='16' y='40' font-size='18' font-family='sans-serif'>COMPROVANTE FICTÍCIO</text><text x='16' y='80' font-size='16' font-family='sans-serif'>"+forma+" · R$ "+Number(valor||0).toFixed(2).replace(".", ",")+"</text><text x='16' y='120' font-size='13' font-family='sans-serif'>Exemplo da tela. Nada foi pago.</text></svg>"); };   // exemplo "Acerto completo": imagem simulada, nada é gravado
import { Avatar, PONTO_CEL } from "@/apps/montagem/mobile/theme";
import { use } from "@/apps/montagem/state/context";
import { FUNDO_BARRA } from "@/apps/montagem/mobile/cores-app";
import { Icon } from "@/apps/montagem/ui/icon";
import { apiAtiva, chamar, repCodDaConta, sair as sairDaConta } from "@/apps/montagem/lib/api";
import { reduzirFoto } from "@/apps/montagem/lib/perfil";
import { escolherArquivos, prepararComprovantes } from "@/apps/montagem/lib/anexar-comprovante";
var MONO = "tabular-nums";   // 30/11/2026 (Marcus): números na mesma fonte do resto, sem monoespaçada
import { e, useEffect, useRef, useState } from "@/shared/react";
import { AVISO_KIT_APOIO, KIT_APOIO } from "@/apps/montagem/domain/kit-apoio";
import React from "react";

// quanto do acerto já foi feito (peças bipadas, brindes, venda, pagamentos...): decide qual cópia é a mais completa (26/11/2026)
function pontosAcerto(f){ f = f || {}; var lidos = (f.devolucaoBip && f.devolucaoBip.lidos) || {}, n = 0; Object.keys(lidos).forEach(function(k){ var q = Number(lidos[k]); n += q>0 ? q : 1; });
  return n*3 + (f.brindes||[]).length*5 + (Number(f.vendaBruta)>0 ? 20 : 0) + ((f.pagamentos||[]).length+(f.pagExcluidos||[]).length)*4 + (f.trocas||[]).length*4 + (f.pecasProxCodigos||[]).length*2 + (f.condicionaisSelecionadas||[]).length + (Number(f.pecasVendidas)>0 ? 5 : 0); }
// Moeda com centavos (,00) sempre visíveis: usada só no app da representante — o BK() global (lib/format) fica arredondado pras outras telas do admin.
// 04/12/2026 (Thalita, Rhayane): o kit novo pode ser emitido na DevMaster ANTES do acerto (condicional 098692 de 03/12, devolução 03/01) e entrava marcado como se voltasse,
// enquanto a do kit atual ficava fora. Condicional com devolução a mais de 15 dias, quando há outra que vence antes disso, é do próximo ciclo: não nasce marcada.
// Acerto antecipado (todas vencem depois de 15 dias) continua com todas marcadas. A representante pode marcar à mão.
function condProximoCiclo(lista){
  var lim = new Date(); lim.setDate(lim.getDate()+15); var limISO = lim.getFullYear()+"-"+String(lim.getMonth()+1).padStart(2,"0")+"-"+String(lim.getDate()).padStart(2,"0");
  var pv = function(c){ return String((c && c.previsao) || "").slice(0,10); };
  var temAtual = (lista||[]).some(function(c){ var p = pv(c); return !p || p<=limISO; }), r = {};
  if(temAtual) (lista||[]).forEach(function(c){ var p = pv(c); if(p && p>limISO) r[c.numero] = true; });
  return r;
}
function BK(n){ return"R$ " + Number(n||0).toLocaleString("pt-BR",{minimumFractionDigits:2, maximumFractionDigits:2}); }
// 14/12/2026 (Thalita): a parcela nova já vem com o que falta para fechar o acordo, com centavos; sem sobra fica vazia
function parcelaQueFalta(alvo, parcelas){ var s = (parcelas||[]).reduce(function(t,p){ return t+(Number(p.valor)||0); }, 0), r = Math.round((Number(alvo||0)-s)*100)/100; return r>0.009 ? r : null; }
var MESES_CHEIOS = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
var MESES_ABR = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
function mesesApp(){ var h = new Date(), r = []; for(var i=0;i<3;i++){ r.push(MESES_ABR[new Date(h.getFullYear(), h.getMonth()-i, 1).getMonth()]); } return r; } // [atual, anterior, retrasado] = índices de k.vendas
var PCT_REVENDEDORA = 0.30, PCT_REPRESENTANTE = 0.10;   // provisórios: comissão da revendedora (desconta do acerto) e da representante
// Base de demonstração fictícia: 20 revendedoras com acerto já feito, 5 de cada uma das 4 representantes (Dayanne, Lysie e Thalita em Curitiba,
// Jessica em São José dos Pinhais). Telefones e endereços são placeholders, não correspondem a locais reais.
// Tom claro de uma cor (mistura com branco): os blocos do app não ficam 100% brancos
function claro(hex, p){ var n = parseInt(hex.slice(1),16), r = (n>>16)&255, g = (n>>8)&255, b = n&255, m = function(c){ return Math.round(c+(255-c)*(1-p)); };
  return "#"+[m(r),m(g),m(b)].map(function(x){ return x.toString(16).padStart(2,"0"); }).join(""); }
function revDemo(rev, fone, endereco, cidade, total, dias, hora){
  return {rev:rev, fone:fone, bairro:endereco, cidade:cidade, vendas:[total, Math.round(total*0.92/10)*10, Math.round(total*0.85/10)*10], cond:Math.round(total*3/500)*500, dias:dias, hora:hora};
}
var CARTEIRA_DEMO = {};   // 01/11/2026 (Marcus): carteira fictícia saiu; a carteira vem do uso real
// 05/11/2026 (Marcus): referências inventadas (refsDe) saíram. As 3 referências são as que a representante digita na etapa 1 / na ficha.
// Vendas anteriores vindas do SISTEMA (DevMaster, rota /api/revendedoras: 3 últimas vendas sem brinde, mais nova primeiro). Lista lida uma vez e guardada; a revendedora é achada pelo nome.
// nome da representante para MOSTRAR (a lista do DevMaster vem em caixa alta: MARCIANE vira Marciane)
var nomeBonito = function(x){ return String(x||"").toLowerCase().replace(/(^|[ -])([a-zà-ú])/g, function(m, p, b){ return p+b.toUpperCase(); }); };
var LISTA_REVS = {};   // uma lista por representante
var semAcento = function(x){ return String(x||"").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/s+/g, " ").trim(); };
// DONO DO ACERTO (04/12/2026, Francieli: o acerto do Jaderson abriu com as 87 peças bipadas da Aline). O formulário do acerto ficava na memória ao trocar de revendedora
// e o rascunho da nova era gravado com os dados da anterior. Agora o formulário tem dono (código da revendedora, ou o nome quando não há código).
function donoRev(x){ if(!x) return null; var c = String(x.cod || x.codRev || "").replace(/\D/g, ""); return {c:c ? c.padStart(6,"0") : "", n:semAcento(x.rev)}; }
function mesmoDono(a, b){ if(!a || !b) return true; if(a.c && b.c) return a.c===b.c; return a.n===b.n; }
// formulário antigo (sem dono gravado) cujas condicionais marcadas não são de nenhuma condicional aberta desta revendedora
function condsDeOutra(form, lista){ var marc = (form && form.condicionaisSelecionadas) || [], nums = (lista||[]).map(function(c){ return String(c.numero); }); return marc.length>0 && nums.length>0 && !marc.some(function(n){ return nums.indexOf(String(n))>=0; }); }
// FICHA DA REVENDEDORA PELO CÓDIGO (03/12/2026, Marcus: Kits novos ligado à página da revendedora). A ficha (perfisRev) é guardada pelo NOME, e o nome do kit
// pode ser outro ("Ana Carolina" no kit, "Ana Carolina de Souza Borba Bicalhos" na ficha): a página mostrava "Pendente". Agora a ficha do mesmo código da
// DevMaster completa o que falta; o que está gravado pelo nome continua valendo mais. Índice por código guardado por objeto (não refaz a cada desenho).
var IDX_FICHA_COD = new WeakMap();
var codFicha = function(c){ return String(c||"").replace(/\D/g, "").replace(/^0+/, ""); };
function perfilDaRev(perfis, sel){
  perfis = perfis || {}; var porNome = perfis[sel.rev], c = codFicha(sel.cod || sel.codRev);
  if(!c) return porNome || {};
  var m = IDX_FICHA_COD.get(perfis);
  if(!m){ m = {}; Object.keys(perfis).forEach(function(n){ var k = perfis[n] && codFicha(perfis[n].revCod); if(k) (m[k] = m[k] || []).push(n); }); IDX_FICHA_COD.set(perfis, m); }
  var outros = (m[c] || []).filter(function(n){ return n!==sel.rev; });
  return outros.length ? Object.assign.apply(null, [{}].concat(outros.map(function(n){ return perfis[n]; }), [porNome || {}])) : (porNome || {});
}
// código do vendedor na DevMaster (lista do Agendamento): resolve nomes repetidos como Jessica e Thalita
function codigoRep(s, rep){ var cc = repCodDaConta(); if(cc) return cc;   // conta de representante: o código do vendedor é o da própria conta
  var v = REPRESENTANTES_VER.find(function(x){ return x.rep===rep && x.cod; }); if(v) return v.cod; var r = ((s.agend && s.agend.config && s.agend.config.representantes) || []).find(function(x){ return x.ativo && x.nome===rep; }); return r ? r.codigo : ""; }
function listaReal(rep, cod){
  var k = rep+"|"+(cod||"");
  // tenta até 3 vezes (a carteira grande demora na primeira chamada do dia); falha NÃO fica guardada: na próxima abertura tenta de novo
  var url = "/representante/revendedoras?rep="+encodeURIComponent(rep)+(cod ? "&vendedor="+encodeURIComponent(cod) : "");
  if(!LISTA_REVS[k]) LISTA_REVS[k] = chamar("GET", url).catch(function(){ return chamar("GET", url); }).catch(function(){ return chamar("GET", url); }).catch(function(){ delete LISTA_REVS[k]; return null; });
  return LISTA_REVS[k];
}
function vendasDoSistema(rep, nome, cod){
  if(!apiAtiva()) return Promise.resolve(null);
  return listaReal(rep, cod).then(function(d){ var n = semAcento(nome), it = d && (d.itens||[]).find(function(i){ return semAcento(i.nome)===n; }); return it ? (it.vendas||[]).map(function(v){ return v.v; }) : null; });
}
// Nome da situação do kit para a REPRESENTANTE (05/11/2026): fala do que ela precisa saber, sem o jargão da montagem. O admin continua com os nomes de domain/status.js.
var STATUS_REP = {semvalor:"Na fila", pendente:"Na fila", ajuste:"Montando", montando:"Montando", supervisao:"Montando",
  montado:"Aguardando bipagem", bipando:"Bipando", bipado:"Pronto para retirar", retirado:"Retirado", condicional:"Condicional para retirar", precond:"Conferindo a condicional"};   // 05/11/2026 (Marcus): só o que importa para ela (fila, montando, bipagem, pronto, retirado); valor do kit e conferência são etapas internas
// Atendimentos que têm acerto: a calculadora busca as condicionais abertas da revendedora na DevMaster (14/12/2026). Kit novo e reposição não entram.
var TIPOS_COM_ACERTO = {acerto_kit:1, acerto_kit_exp:1, condicional:1, saiu:1};
// Totais REAIS da representante, vindos do app (05/11/2026): quantas revendedoras ela tem e quanto vendeu. Rota só da Diretoria (/api/representantes/painel); se falhar, as linhas não aparecem.
var PAINEL_APP = null;
function painelDoApp(){
  if(repCodDaConta()){ var cod0 = repCodDaConta(); return chamar("GET", "/representante/eu").then(function(j){ return j && j.painel ? {itens:[Object.assign({cod:cod0}, j.painel)]} : null; }).catch(function(){ return null; }); }   // conta dela: só os totais dela, pelo servidor (a rota da Diretoria é fechada para ela)
  if(!PAINEL_APP) PAINEL_APP = chamar("GET", "/representantes/painel").catch(function(){ PAINEL_APP = null; return null; }); return PAINEL_APP; }
function carteiraRep(s, rep, reais){
  var dm = function(dt){ return dt.toLocaleDateString("pt-BR",{day:"2-digit", month:"2-digit"}); };
  var dmISO = function(iso){ var p = (iso||"").split("-"); return p.length===3 ? p[2]+"/"+p[1] : ""; };
  var perfis = s.perfisRev||{};
  var lids = s.listagens.filter(function(x){return x.rep===rep;}).map(function(x){return x.id;});
  var appDe = {}; (reais||[]).forEach(function(it){ if(it.vendaApp>0) appDe[semAcento(it.nome)] = it.vendaApp; });   // venda lançada no app da revendedora desde o último acerto
  // 04/12/2026 (Edlaine: "Eduarda Camille" e "Eduarda Camille Fressato" repetidas): o kit guarda o nome curto e a carteira o nome completo da DevMaster. Agora também casa pelo CÓDIGO.
  var cod6 = function(c){ var t = String(c||"").replace(/\D/g, ""); return t ? t.padStart(6,"0") : ""; };
  var realCod = {}; (reais||[]).forEach(function(it){ var c = cod6(it.cod); if(c) realCod[c] = it; });
  // DATA DO CARTÃO (01/12/2026, Marcus: "a maioria com data de hoje"): todo kit de QUALQUER listagem aberta dela (há listagens abertas desde 07/11) saía com a data de hoje e "Acerto hoje".
  // Agora: listagem de HOJE = hoje; nas outras vale a data do acerto do APP (a mesma do app da representante; o servidor manda em prevDevol, sem ela a da DevMaster) e, sem nenhuma, o dia da listagem.
  // "hoje:true" continua = kit em listagem (abre o acerto).
  var hojeISO = isoDia(new Date()), diaL = {}; s.listagens.forEach(function(x){ if(x.rep===rep) diaL[x.id] = String(x.data||"").slice(0,10); });
  var prevDe = {}; (reais||[]).forEach(function(it){ var pv = String(it.prevDevol||"").slice(0,10); if(pv){ prevDe["c"+it.cod] = pv; if(cod6(it.cod)) prevDe["c"+cod6(it.cod)] = pv; prevDe["n"+semAcento(it.nome)] = pv; } });
  var hojeK = s.kits.filter(function(k){return lids.indexOf(k.lid)>=0;}).map(function(k){
    var dL = diaL[k.lid] || hojeISO, rel = dL===hojeISO ? "hoje" : dL>hojeISO ? "futuro" : "passado", pv = prevDe["c"+(k.codRev||"")] || (cod6(k.codRev) && prevDe["c"+cod6(k.codRev)]) || prevDe["n"+semAcento(k.rev)];
    var rc = realCod[cod6(k.codRev)];   // a mesma revendedora na carteira real (pelo código): dela vêm a venda do app e o telefone quando o kit não tem
    return {vendaApp:(rc && rc.vendaApp) || appDe[semAcento(k.rev)] || 0, cod:k.codRev||"", id:k.id, rev:k.rev, fone:k.fone || (rc && rc.celular) || "", bairro:(k.endereco || (k.bairro && k.bairro!=="—" ? k.bairro : "")) || (rc && rc.cidade) || k.bairro, vendas:k.vendas||[], cond:k.valor, hora:rel==="passado" ? null : k.horaAtend, hoje:true, diaRel:rel,
      data:rel!=="hoje" && pv ? dmISO(pv) : dmISO(dL), prev:pv ? dmISO(pv) : "", prevISO:pv||"", cidade:(rc && rc.cidade) || "", bairroR:(rc && rc.bairro) || "", agenda:dmISO(dL), nova:(k.tipoKit||"").indexOf("kit_novo")===0, tipoKit:k.tipoKit, status:k.status, lid:k.lid}; });   // prev = acerto previsto (app/DevMaster), agenda = dia da listagem (01/12/2026, Marcus: cartão Vendido · Acerto · Acerto previsto · Data agendada)
  // 03/12/2026 (Mayara: "fiz o acerto final e saíram"): kit de listagem JÁ PASSADA cuja revendedora não tem mais condicional aberta na DevMaster (não está na carteira real) sai da lista.
  // Só vale com a carteira carregada (sem ela, nada some); kit novo e listagem de hoje ou futura ficam sempre.
  if(reais && reais.length){ var ativaR = {}; reais.forEach(function(it){ ativaR["c"+String(it.cod||"").padStart(6,"0")] = 1; ativaR["n"+semAcento(it.nome)] = 1; });
    hojeK = hojeK.filter(function(k){ return k.diaRel!=="passado" || k.nova || ativaR["c"+String(k.cod||"").padStart(6,"0")] || ativaR["n"+semAcento(k.rev)]; }); }
  // 26/11/2026 (Marcus): "Ana Ca" mostrava "Ana Caroline" e "Ana Caroline Macedo Santos" (mesmo código, dois kits de hoje) e o toque na de baixo abria a de cima. Um código = um cartão: fica o nome mais completo e as vendas do outro entram se faltarem
  // 16/12/2026 (Letícia Alves, caso Renata Regina Rodrigues): com o acerto do mês passado e o kit deste mês, o cartão ficava com o ANTIGO ("Ver acerto, já registrado") e o acerto novo não abria. Kit acertado em dia anterior cede o lugar ao kit em aberto de listagem POSTERIOR a esse acerto. Kit aberto mais velho que o acerto é repetido e não volta; o acerto feito HOJE continua no cartão (resumo, entrega e reabertura).
  var acertoDe = function(k){ var a = (s.acertosConsignado||[]).find(function(x){ return x.kitId===k.id && x.tipo==="acerto" && !x.cancelado; }); if(a) return String(a.data||"").slice(0,10);
    // os kits chegam do servidor antes dos acertos: sem isto, ao reabrir o app o cartão voltava por alguns segundos ao kit antigo e a ficha ficava presa nele (Renata, 16/12 às 14:38). O próprio kit diz que foi acertado.
    var kk = s.kits.find(function(x){ return x.id===k.id; }); if(!kk || kk.status!=="acertado" || !kk.acerto) return "";
    var pe = kk.preAcerto && kk.preAcerto.em ? isoDia(new Date(kk.preAcerto.em)) : "", dl = diaL[k.lid]||""; return pe>dl ? pe : dl; };
  var ultimoAc = {}; hojeK.forEach(function(k){ var d = acertoDe(k); if(k.cod && d && d<hojeISO && d>(ultimoAc[k.cod]||"")) ultimoAc[k.cod] = d; });
  var doCiclo = function(k){ return !!ultimoAc[k.cod] && (diaL[k.lid]||"")>ultimoAc[k.cod]; };   // kit do ciclo atual: listagem depois do último acerto fechado
  (function(){ var porCod = {}, fora = [];
    hojeK.forEach(function(k){ var c = k.cod; if(!c) return; var o = porCod[c]; if(!o){ porCod[c] = k; return; }
      var ck = doCiclo(k), co = doCiclo(o), manter = ck!==co ? (ck ? k : o) : String(k.rev||"").length > String(o.rev||"").length ? k : o, solto = manter===k ? o : k;
      if(!(manter.vendas||[]).some(function(v){ return v>0; })) manter.vendas = solto.vendas || manter.vendas;
      porCod[c] = manter; fora.push(solto); });
    hojeK = hojeK.filter(function(k){ return fora.indexOf(k)<0; }); })();
  // 18/12/2026 (Ana Claudia, caso Milena Santos de Lima): acertada em 30/11 numa listagem passada e sem kit novo em listagem, a revendedora ficava presa no cartão do acerto antigo ("Realizado", só "Ver acerto (já registrado)") e o acerto adiantado não abria.
  // Kit de listagem passada acertado em MÊS ANTERIOR sai do cartão: ela volta para a carteira e "Realizar atendimento" abre o acerto sem agendamento. Só com a carteira real carregada e ela nela (sem isso nada some). Acerto deste mês continua no cartão.
  if(reais && reais.length){ var nomeReal = {}; reais.forEach(function(it){ nomeReal[semAcento(it.nome)] = 1; });
    hojeK = hojeK.filter(function(k){ var dA = k.diaRel==="passado" ? acertoDe(k) : ""; return !(dA && dA.slice(0,7)<hojeISO.slice(0,7) && (realCod[cod6(k.cod)] || nomeReal[semAcento(k.rev)])); }); }
  // Revendedora que já fez o acerto neste mês: o card mostra "Acerto realizado · mês" e o vendido/acerto reais do acerto
  var mesAtual = isoDia(new Date()).slice(0,7);
  var feito = function(rev){ return (s.acertosConsignado||[]).find(function(a){ return a.tipo==="acerto" && a.rev===rev && (a.data||"").slice(0,7)===mesAtual; }); };
  var comFeito = function(c){ var a = feito(c.rev); return a ? Object.assign({}, c, {vendas:[a.vendaBruta].concat((c.vendas||[]).slice(1)), realizado:{data:dmISO(a.data), mes:MESES_CHEIOS[+a.data.slice(5,7)-1]}}) : c; };
  var peds = (s.p45 && s.p45.pedidos) || [];
  var comPedido = function(c){ if(c.hoje) return c; var pd = peds.filter(function(x){ return (x.status==="registrada" || x.status==="aprovada") && x.nome.toLowerCase()===c.rev.toLowerCase(); }).slice(-1)[0]; return pd ? Object.assign({}, c, {data:dmISO(pd.novaData), prev:dmISO(pd.novaData), prevISO:String(pd.novaData||"").slice(0,10)}) : c; };
  // carteira REAL: todas as revendedoras da representante (DevMaster), menos as que já estão na listagem de hoje
  var jaHoje = {}; hojeK.forEach(function(k){ jaHoje["n"+semAcento(k.rev)] = 1; var c = cod6(k.cod); if(c) jaHoje["c"+c] = 1; });
  var reaisC = (reais||[]).filter(function(it){ return !jaHoje["n"+semAcento(it.nome)] && !jaHoje["c"+cod6(it.cod)]; }).map(function(it){
    var vs = (it.vendas||[]).map(function(v){ return v.v; }), md = vs.length ? vs.reduce(function(t,x){ return t+x; }, 0)/vs.length : 0;
    // 26/11/2026 (Marcus: Ana Claudia da Lysie mostrava no mês atual a venda do mês anterior): "vendas" são as 3 últimas vendas, não os 3 meses. Os botões atual/anterior/retrasado usam o mês de calendário (vm); sem vm, fica como antes.
    if(it.vm){ var hj = new Date(); vs = [0,1,2].map(function(i){ var dd = new Date(hj.getFullYear(), hj.getMonth()-i, 1); return it.vm[dd.getFullYear()+"-"+String(dd.getMonth()+1).padStart(2,"0")] || 0; }); }
    return comPedido(comFeito({vendaApp:it.vendaApp||0, id:"R"+it.cod, rev:it.nome, fone:it.celular||"", bairro:it.cidade||"", vendas:vs, cond:Math.round(md/500)*500, hora:null, hoje:false, data:dmISO(String(it.prevDevol||"").slice(0,10)), prev:dmISO(String(it.prevDevol||"").slice(0,10)), prevISO:String(it.prevDevol||"").slice(0,10), cidade:it.cidade||"", bairroR:it.bairro||"", agenda:"", cod:it.cod})); });   // fora de listagem: sem data agendada
  return hojeK.map(comFeito).sort(function(a, b){ return (b.rev===DEMO_REV ? 1 : 0) - (a.rev===DEMO_REV ? 1 : 0); }).concat(reaisC).concat((CARTEIRA_DEMO[rep]||[]).map(function(c,i){ var dt = new Date(); dt.setDate(dt.getDate()+c.dias);
    var ag = (perfis[c.rev]||{}).agendado;
    return comPedido(comFeito(Object.assign({id:"C"+i, hoje:false, data: ag && ag.data ? dmISO(ag.data) : dm(dt), prev:dm(dt), prevISO:isoDia(dt), agenda: ag && ag.data ? dmISO(ag.data) : "", hora: ag ? (ag.hora||null) : c.hora}, c))); }));
}
function AppRepresentante(p){
  var cx = use(), s = cx.state, d = cx.dispatch, l = p.l;
  var EXEMPLO = !!p.exemplo || (!!repCodDaConta() && String(l.rep||"").toLowerCase()==="sorelly"), abrirEf = p.abrir || (EXEMPLO ? {rev:DEMO_REV, n:"exemplo", cenario:CENARIO_COMPLETO} : null);   // 26/11/2026 (Marcus): na conta de representante "Sorelly" a Karine Teste é a primeira revendedora e o acerto dela abre preenchido
  var chatSt = useChat(), chatCid = contatoDaRepresentante(l.rep), chatNaoLidas = chatCid && chatSt.config.representantes ? totalNaoLidas(chatCid) : 0;
  var tb = useState("inicio"), tela = tb[0], setTela = tb[1];
  var kab = useState(false), kitAbertoConf = kab[0], setKitAbertoConf = kab[1];   // 26/11/2026 (Marcus): "Próximo Kit Liberado" fecha; ao tocar abre a confirmação das condicionais
  var cvv = useState("calcacerto"), confVolta = cvv[0], setConfVolta = cvv[1];   // para onde a conferência das peças volta (entrega do kit novo ou acerto)
  var skS = useState({aberto:false, motivo:"", texto:""}), semKit = skS[0], setSemKit = skS[1];   // 30/11/2026: painel "Não entregar novo kit" (motivo obrigatório)
  var exrS = useState({chave:"", est:"", itens:[], ret:{}}), expRet = exrS[0], setExpRet = exrS[1];   // 07/12/2026: Retirada de expositores (DevMaster) quando o novo kit não é entregue
  var ms = useState(0), mes = ms[0], setMes = ms[1];
  var bs = useState(""), busca = bs[0], setBusca = bs[1];
  var sr = useState(null), selId = sr[0], setSel = sr[1];
  var af = useState(FORM_ACERTO_VAZIO), acertoForm = af[0], setAcertoForm = af[1];
  var BRINDE_IN_VAZIO = {normal:{codigo:"", valor:null}, bb:{codigo:"", valor:null}};
  var bi = useState(BRINDE_IN_VAZIO), brindeIn = bi[0], setBrindeIn = bi[1];
  var ta = useState("inicio"), telaAntes = ta[0], setTelaAntes = ta[1];
  var rdS = useState(""), regrasDaAssinatura = rdS[0], setRegrasDaAssinatura = rdS[1];   // as regras da revendedora foram abertas a partir da assinatura do acerto: o voltar retorna para ela
  var LANC_VAZIO = {forma:"", descricao:"", parcelas:1, data:isoDia(new Date()), valor:null, anexo:null, divida:null};   // divida = parte do pagamento que vai para a dívida anterior (30/11/2026)
  var ldS = useState("acerto"), lancDest = ldS[0], setLancDest = ldS[1];   // "divida": o formulário de pagamento foi aberto pelo botão Pagar dívida anterior
  var atS = useState(null), atdId = atS[0], setAtdId = atS[1];   // atendimento aberto em Atendimentos registrados (07/12/2026)
  var vaS = useState(null), vendaAppFicha = vaS[0], setVendaAppFicha = vaS[1];   // {id, v}: a venda do app que o Histórico de vendas leu (mesma base da Listagem); o cabeçalho da ficha mostra a mesma (07/12/2026)
  var mc = useState(null), msgCopiada = mc[0], setMsgCopiada = mc[1], mvS = useState(null), msgVer = mvS[0], setMsgVer = mvS[1];   // msgVer: mensagem aberta embaixo dos botões de copiar
  var gaS = useState({est:"", msg:""}), gravAcerto = gaS[0], setGravAcerto = gaS[1];   // finalizar acerto: "" | gravando | erro (espera a confirmação do servidor)
  var csS = useState({est:"", local:false}), confSrv = csS[0], setConfSrv = csS[1];   // confirmação do servidor mostrada no Resumo: verificando | ok | pend
  var geS = useState({est:"", msg:""}), gravEntrega = geS[0], setGravEntrega = geS[1];   // assinatura da entrega: gravando | erro
  var cmS = useState({}), contMan = cmS[0], setContMan = cmS[1], cfmS = useState(false), confirmaContagem = cfmS[0], setConfirmaContagem = cfmS[1], pcS = useState(null), pedeCorte = pcS[0], setPedeCorte = pcS[1];   // contagem manual por condicional (texto digitado) e confirmação de diferença
  var cpx = useState(""), codProx = cpx[0], setCodProx = cpx[1];
  var lf = useState(false), lancAberto = lf[0], setLancAberto = lf[1];
  var dmS = useState(false), dmAberto = dmS[0], setDmAberto = dmS[1], dmfS = useState({valor:null, ref:"", obs:""}), dmf = dmfS[0], setDmf = dmfS[1];   // conferência manual da dívida anterior (30/11/2026)
  var pgA = useState(""), pagAberto = pgA[0], setPagAberto = pgA[1];   // pagamento com o cartão da conta e do comprovante aberto: um por vez; toque fora fecha (layout de 27/11/2026)
  useEffect(function(){ if(!pagAberto) return; var fora = function(ev){ var t0 = ev.target; if(!(t0 && t0.closest && t0.closest("[data-pagaberto],[data-visor]"))) setPagAberto(""); }; document.addEventListener("pointerdown", fora); return function(){ document.removeEventListener("pointerdown", fora); }; }, [pagAberto]);
  var mpS = useState(null), mpEd = mpS[0], setMpEd = mpS[1];   // 07/12/2026: rascunho da multa sobre o pendente (Vendas e pagamentos); null = fechado
  var cobS = useState(""), cobAberta = cobS[0], setCobAberta = cobS[1];   // detalhe das cobranças à parte (Vendas e pagamentos): abre já aberto, para a cobrança nunca ficar escondida
  var lv = useState(LANC_VAZIO), lancForm = lv[0], setLancForm = lv[1];
  var cEnv = useState({}), compEnv = cEnv[0], setCompEnv = cEnv[1], vezComp = useRef({}), vivoComp = useRef({});   // comprovante em envio ou com falha, por pagamento (15/12/2026)
  useEffect(function(){ vezComp.current.novo = (vezComp.current.novo||0)+1; setCompEnv(function(o){ if(!o.novo) return o; var n = Object.assign({}, o); delete n.novo; return n; }); }, [lancAberto, selId]);   // formulário fechado ou outra revendedora: o arquivo em envio não entra no próximo pagamento
  var pidLanc = useRef(null);   // um lançamento = um número de pedido (Marcus, 30/11/2026: a mesma revendedora apareceu 3 vezes no Direcionar)
  var ngA = useState(false), negociarAberto = ngA[0], setNegociarAberto = ngA[1];
  var riA = useState(false), regrasInadAberto = riA[0], setRegrasInadAberto = riA[1];
  var rf = useState({comExpositor:false, especial:false, valorEspecial:0}), reposForm = rf[0], setReposForm = rf[1];
  var mc = useState("acerto"), modoCalc = mc[0], setModoCalc = mc[1];
  var ab = useState(0), blocoAberto = ab[0], setBlocoAberto = ab[1];
  var pab = useState(false), preAberto = pab[0], setPreAberto = pab[1];   // pré-acerto embutido: aberto sozinho enquanto pendente, recolhe ao confirmar
  var pcg = useState({cod:"", est:"", dados:null, msg:""}), pecasCarga = pcg[0], setPecasCarga = pcg[1];   // peças das condicionais carregadas ANTES de abrir a bipagem (e guardadas para a volta)
  var gmS = useState({aberto:false, cod:"", valor:null, motivo:"", erro:""}), gm = gmS[0], setGm = gmS[1];   // crédito de garantia lançado à mão (Marcus, 27/11/2026)
  var TROCA_VAZIA = {tipo:null, antigaCod:"", antigaValor:null, novaCod:"", novaValor:null};
  var tr0 = useState(TROCA_VAZIA), trocaIn = tr0[0], setTrocaIn = tr0[1];
  var bcS = useState("normal"), brindeCat = bcS[0], setBrindeCat = bcS[1];   // brinde que está sendo lançado: normal ou bb (02/11/2026)
  var bfS = useState(false), brindeFormAberto = bfS[0], setBrindeFormAberto = bfS[1];
  var tfS = useState(false), trocaFormAberto = tfS[0], setTrocaFormAberto = tfS[1];
  var ptS = useState(1), passoTroca = ptS[0], setPassoTroca = ptS[1];   // formulário da troca em 3 passos (02/11/2026)
  var lsel = useState(l.id), lidPed = lsel[0], setLidPed = lsel[1];
  var so = useState("data"), sortBy = so[0], setSortBy = so[1];
  var fa = useState(false), filtrosAbertos = fa[0], setFiltrosAbertos = fa[1];
  var flS = useState({de:"", ate:"", cidade:"", bairro:""}), filtroRev = flS[0], setFiltroRev = flS[1];   // 04/12/2026: filtro da aba Revendedoras por período do acerto previsto e por cidade/bairro (pedido no grupo das representantes)
  var me = useState(false), menuAberto = me[0], setMenuAberto = me[1];
  var mso = useState(false), mostrarSolicitar = mso[0], setMostrarSolicitar = mso[1];
  var nlA = useState(false), novaListagemAberta = nlA[0], setNovaListagemAberta = nlA[1];
  var lgS = useState({t:"lista", v:"lista", mes:null, dia:null}), lgSub = lgS[0], setLgSub = lgS[1];   // Listagens: lista | dia | excluir | nova (mobile/listagens-rep.js)   // formulário "Nova listagem" (aba Listagens e tela da revendedora)
  var agA = useState(false), agendarAberto = agA[0], setAgendarAberto = agA[1], auA = useState(false), autoAg = auA[0], setAutoAg = auA[1], saS = useState(false), semAg = saS[0], setSemAg = saS[1], saA = useState(false), abrirSemAg = saA[0], setAbrirSemAg = saA[1];   // semAg: criou o atendimento de hoje sem agendamento; abrirSemAg: abrir a calculadora quando o kit existir   // autoAg: criou a listagem dentro do Agendar; a revendedora entra nela sozinha (Thainá, 24/11/2026: "não está salvando")
  var agF = useState({data:"", hora:""}), agendaForm = agF[0], setAgendaForm = agF[1];
  var tpA = useState("acerto_kit"), tipoAgenda = tpA[0], setTipoAgenda = tpA[1];   // Agendar atendimento: acerto + kit ou reposição (05/11/2026, Marcus)
  var lvA = useState(""), lidVista = lvA[0], setLidVista = lvA[1];
  var lvB = useState(""), buscaListagem = lvB[0], setBuscaListagem = lvB[1];
  var ep = useState(false), editandoPerfil = ep[0], setEditandoPerfil = ep[1];
  var re = useState(null), regEscolha = re[0], setRegEscolha = re[1]; // null = fechado, "multa"/"isenta" = caixinha aberta nessa escolha
  var mcS = useState(false), menuConta = mcS[0], setMenuConta = mcS[1], ftS = useState(p.foto || ""), fotoRep = ftS[0], setFotoRep = ftS[1], fmS = useState(""), msgFoto = fmS[0], setMsgFoto = fmS[1];   // menu do nome (Trocar foto, Sair da conta) e a foto dela
  useEffect(function(){ if(p.foto) setFotoRep(p.foto); }, [p.foto]);   // a foto chega do servidor depois de abrir a tela
  var rsT = useState(null), reais = rsT[0], setReais = rsT[1];   // carteira real da representante (DevMaster); null = carregando
  useEffect(function(){ if(!apiAtiva()){ setReais([]); return; } var vivo = true; setReais(null); listaReal(l.rep, codigoRep(s, l.rep)).then(function(x){ if(vivo) setReais((x && x.itens) || []); }); return function(){ vivo = false; }; }, [l.rep]);
  var pnS = useState(null), painelApp = pnS[0], setPainelApp = pnS[1];   // totais reais dela vindos do app
  useEffect(function(){ if(!apiAtiva()){ setPainelApp(null); return; } var vivo = true, cod = codigoRep(s, l.rep); painelDoApp().then(function(d){ if(vivo) setPainelApp(d && cod ? (d.itens||[]).find(function(i){ return String(i.cod)===String(cod); }) || null : null); }); return function(){ vivo = false; }; }, [l.rep]);   // eslint-disable-line react-hooks/exhaustive-deps
  var meses = mesesApp(), cart = carteiraRep(s, l.rep, reais);
  var vendMes = function(r, i){ return r.vendas[i===undefined?mes:i] || 0; };
  var totMes = function(i){ return cart.reduce(function(t,r){return t+vendMes(r,i);},0); };
  var tot = totMes(mes);
  var BR = "txt-branco";
  var cp = useState(null), copiadoId = cp[0], setCopiado = cp[1];
  var copiarEndereco = function(id, texto){ if(!texto) return; navigator.clipboard.writeText(texto).then(function(){ setCopiado(id); setTimeout(function(){ setCopiado(null); }, 1500); }); };
  var av = useState({}), notas = av[0], setNotas = av[1];
  var ks = s.kits.filter(function(k){return k.lid===l.id;}).sort(function(a,b){ return ETAPA[a.status]-ETAPA[b.status] || a.ordem-b.ordem; });
  var bip = ks.filter(function(k){return k.status==="bipado";}), ret = ks.filter(function(k){return k.status==="retirado";});
  var ouro = "bg-[#C9A13B] "+BR;
  var douradoArrow = "grid size-8 shrink-0 place-items-center rounded-full bg-amber-200/10 text-amber-200";
  var douradoTitulo = "text-[13px] font-black uppercase tracking-[.18em] text-amber-200";
  var nAval = ret.filter(function(k){return !k.aval;}).length, nNovos = (s.novas||[]).filter(function(n){return n.rep===l.rep && n.status==="direcionada";}).length;
  var MENU = [["revs","Revendedoras","users","#2563EB", cart.length+" na carteira · "+ks.length+" kits hoje"],
    ["retirada","Retirada","caixa","#16A34A", bip.length+" prontos"],
    ["avaliar","Avaliar kits","star","#EA580C", nAval ? nAval+" para avaliar" : "tudo avaliado"],
    ["novos","Kits novos","novas","#DB2777", nNovos ? nNovos+" aguardando" : "revendedoras novas", nNovos],
    ["listagens","Listagens","lista","#7C3AED", "Em breve"],
    ["desempenho","Desempenho","trofeu","#16A34A", "Em breve"],
    ["indique","Indique & Ganhe","presente","#CA8A04", "Em breve"]];
  var TITULO = {rev:"Revendedora", comissoes:"Comissões"}; MENU.forEach(function(m){ TITULO[m[0]] = m[1]; });
  // Tela inicial (dashboard): só o que foi REGISTRADO no sistema pelos acertos feitos no app, no mês escolhido. Sem acerto registrado, tudo zero (01/11/2026, Marcus: as representantes ainda não usam o sistema).
  // Comissão = a do motor de comissões (domain/comissoes.js), a mesma da tela Comissões; o Pix direto não conta como comissão.
  var mesCard = (function(){ var h0 = new Date(), d0 = new Date(h0.getFullYear(), h0.getMonth()-mes, 1); return d0.getFullYear()+"-"+String(d0.getMonth()+1).padStart(2,"0"); })();
  var acertosCard = (s.acertosConsignado||[]).filter(function(a){ return a.origem!=="interno" && a.tipo==="acerto" && a.rep===l.rep && (a.data||"").slice(0,7)===mesCard; });
  var vendidoTotal = acertosCard.reduce(function(t0,a){ return t0+(a.vendaBruta||0); }, 0), acertoTotal = acertosCard.reduce(function(t0,a){ return t0+(a.valorAcerto||0); }, 0),
    comissaoRepTotal = itensComissao(comisEfetiva(s), s, Date.now()).filter(function(i){ return i.dest===l.rep && !i.pixRep && (i.data||"").slice(0,7)===mesCard; }).reduce(function(t0,i){ return t0+i.comissao; }, 0);
  // SOMA DA CARTEIRA (Marcus, 24/11/2026: "o app fazendo a soma do acerto"; o backend do app está desligado e os acertos registrados estão zerados): sem totais do app e sem acerto registrado no mês, o Início soma o vendido do mês escolhido de todas as revendedoras dela e o acerto de cada uma pela tabela de comissão.
  var usaCarteira = !(painelApp && painelApp.vendido!=null) && acertosCard.length===0, carregandoCarteira = usaCarteira && apiAtiva() && reais===null;
  var somaCarteiraV = cart.reduce(function(t0,r){ return t0+vendMes(r); }, 0), somaCarteiraA = cart.reduce(function(t0,r){ var v = vendMes(r); return t0+Math.round(v*(1-((comissaoRev(v, s.cfg)||{pct:0}).pct/100))); }, 0);
  var nPagNI = (s.acertosConsignado||[]).reduce(function(t,r){ return r.origem==='interno' || r.rep!==l.rep ? t : t+Object.keys(r.divs||{}).filter(function(i){ return r.divs[i].tipo==='nao_ident' && !(r.fin && r.fin[i]); }).length; }, 0);
  var minhasL = s.listagens.filter(function(x){return x.rep===l.rep && !x.fechada;});
  // conversa com a revendedora no próprio chat do app (em vez de abrir o WhatsApp)
  var abrirChat = function(nome){ var cr = contatoDaRepresentante(l.rep), rv = registrarRevendedora(nome); if(!cr) return; efem({conversaSel:api.openChannel(rv, "r_rep", [cr])}); setTela("mensagens"); };
  // aceitou o kit novo: abre a conversa com a revendedora no SorellyChat já com a mensagem de apresentação enviada
  var aceitouKitNovo = function(n, texto){ var cr = contatoDaRepresentante(l.rep), rv = registrarRevendedora(n.nome); if(!cr) return; var conv = api.openChannel(rv, "r_rep", [cr]); api.sendMessage({conv:conv, eu:cr, texto:texto}); efem({conversaSel:conv}); setTela("mensagens"); };
  var LISTA_INICIO = [
    {tela:"novos", titulo:"Kits Novos", sub: nNovos ? nNovos+" aguardando" : "Revendedoras novas direcionadas", icone:"novas", cor:"#DB2777", ativo:true},
    {tela:"revs", titulo:"Revendedoras", sub: reais===null ? "Carregando…" : cart.length+(cart.length===1 ? " revendedora" : " revendedoras"), icone:"users", cor:"#EA580C", ativo:true},
    {tela:"listagens", titulo:"Listagens", sub: minhasL.length+(minhasL.length===1?" listagem aberta":" listagens abertas"), icone:"lista", cor:"#7C3AED", ativo:true},
    {tela:"comissoes", titulo:"Comissões", sub: nPagNI ? "⚠ "+nPagNI+(nPagNI===1 ? " pagamento não identificado" : " pagamentos não identificados") : "Minhas comissões e quilometragem", icone:"coins", cor:"#CA8A04", ativo:true},
    {tela:"regrascom", titulo:"Regras e comissões", sub:"Tabela, brindes, taxas e multas", icone:"book", cor:"#B8862B", ativo:true},
];   // Desempenho e Indique & Ganhe saíram do app (Marcus, 23/11/2026)
  var voltar = e("div",{className:"flex items-center gap-2"},
    e("button",{onClick:function(){setTela("inicio");}, className:"flex h-8 items-center gap-1 rounded-full bg-[#1C1C1E] px-3 text-[12px] font-semibold text-amber-200"}, "‹ Início"),
    e("b",{className:"text-[16px]"}, TITULO[tela]));
  // comissão da representante no cartão e na ficha: o % DELA no Configurador (07/12/2026, auditoria D: pelo código do Agendamento, com os cadastros do mesmo grupo; nunca só o primeiro nome)
  var PCT_COMISSAO_REP_CARD = pctRepNoAcerto(s, l.rep, l.repCod || codigoRep(s, l.rep))/100;
  var LINHA_CARD = "border-[#E9DDBB]";
  var col = function(lb, v, cor){ return e("div",{className:"px-1"}, e("p",{className:"text-[13px] font-bold leading-tight tracking-wide text-[#9A8B63]"}, lb), e("p",{className:MONO+" whitespace-nowrap text-[15px] font-extrabold leading-tight", style:cor?{color:cor}:null}, v)); };   // coluna Vendido/Acerto/Comissão (a ficha da revendedora usa; a lista nova não): sem ela, tocar numa revendedora dava erro (24/11/2026)
  var cartao = function(r){
    // mês atual, ainda sem acerto: vale o que ela vendeu no APP desde o último acerto (é o que vai virar o acerto); sem venda no app, a última venda da DevMaster
    var doApp = mes===0 && !r.realizado && r.vendaApp>0;
    var vd = doApp ? r.vendaApp : vendMes(r), acerto = Math.round(vd*(1-((comissaoRev(vd, s.cfg)||{pct:0}).pct/100)));
    // identificador do tipo do atendimento de hoje (Marcus, 03/11/2026): kit novo e saída NÃO são acerto, então não mostram "Acerto hoje" nem vendido/acerto/comissão zerados; a reposição é de quem já tem kit, então mostra as vendas. O identificador é só a escrita colorida
    // 01/12/2026: "hoje" no rótulo só quando a listagem é de hoje (diaRel); listagem de outro dia mostra o tipo sem "hoje", e a que já passou volta a "Acerto previsto"
    var ehHoje = r.hoje && r.diaRel!=="futuro" && r.diaRel!=="passado", sfx = ehHoje ? " hoje" : "";
    var tk = r.tipoKit || "", tipoHoje = r.realizado || !r.hoje || r.diaRel==="passado" ? null : tk.indexOf("kit_novo")===0 ? {sigla:"KIT NOVO", lb:"Kit novo"+sfx, cor:"#6D28D9"} : tk==="reposicao" ? {sigla:"REPOSIÇÃO", lb:"Reposição"+sfx, cor:"#0E7490"} : tk==="saiu" || tk==="condicional" ? {sigla:"SAÍDA", lb:tk==="saiu" ? "Saída"+sfx+" · retirar condicional" : "Retirar condicional"+sfx, cor:"#B91C1C"} : null;
    var feitoHj = !!(ehHoje && r.status==="acertado");   // 07/12/2026 (diretoria): atendimento de hoje finalizado sai de "Agendado · Hoje" e vira "Realizado", em azul
    var estado = tipoHoje ? {lb:tipoHoje.lb, cor:tipoHoje.cor} : feitoHj ? {lb:"Realizado", cor:"#1D4ED8"} : r.realizado ? {lb:"✓ Acerto realizado · "+r.realizado.mes, cor:"#15803D"} : ehHoje ? {lb:"Acerto hoje", cor:"#B45309"} : r.hora || r.diaRel==="futuro" ? {lb:"Acerto previsto", cor:"#1D4ED8"} : {lb:"Acerto previsto", cor:"#9CA3AF"};
    // endereço favorito (estrela na ficha da revendedora): é onde ela prefere ser atendida no acerto, e é o que aparece na lista
    var pf = s.perfisRev[r.rev] || {}, fav = pf.enderecoFavorito;
    var endCard = fav==="trabalho" ? (pf.enderecoTrabalho || r.bairro) : fav==="casa" ? (pf.enderecoCasa!==undefined ? pf.enderecoCasa : r.bairro) : r.bairro;
    // cartão no formato A (Marcus, 24/11/2026): mesmas cores de antes (fundo dourado claro, números verde, azul e dourado, data com a cor do estado), uma fonte, sem botão Copiar
    var num = function(lb, v, cor, esq){ var t = String(v); return e("div",{key:lb, className:"min-w-0 flex-1 px-1 pb-1.5 pt-1 text-center "+(esq ? "border-r "+LINHA_CARD : "")}, e("p",{className:"text-[11px] font-semibold leading-tight text-[#7A6B3F]"}, lb), e("p",{className:"whitespace-nowrap font-bold leading-tight tabular-nums "+(t.length>11 ? "text-[11px]" : "text-[13px]"), style:{color:cor}}, t)); };
    return e("div",{key:r.id, onClick:function(){ setSel(r.id); setTela("rev"); }, role:"button", tabIndex:0,
        className:"block w-full cursor-pointer overflow-hidden rounded-xl border "+LINHA_CARD+" text-left shadow-sm transition-transform active:scale-[.99]",
        style:{background:"#F6EBCB"}},
      e("div",{className:"flex items-center justify-between gap-2 px-3 pb-1.5 pt-2"},
        e("div",{className:"min-w-0"},
          e("div",{className:"flex min-w-0 items-center gap-1.5"},
            e("b",{className:"min-w-0 text-[13px] font-bold leading-tight text-[#111827]"}, r.rev),   // nome inteiro (nada abreviado, 23/11/2026)
            modalidadeDe(s, r.rev)==="prata" && e("span",{className:"shrink-0 rounded-md bg-slate-700 px-1.5 py-px text-[11px] font-semibold "+BR}, "100% prata")),
          e("p",{className:"mt-0.5 text-[11px] leading-snug text-[#4B5563]"},
            [r.fone, endCard].filter(Boolean).join(" · ") || "—")),
        r.fone && e("button",{type:"button", onClick:function(ev){ ev.stopPropagation(); var d = String(r.fone||"").replace(/\D/g, ""); if(d) window.open("https://wa.me/"+(d.length>11 && d.indexOf("55")===0 ? d : "55"+d), "_blank", "noopener"); }, "aria-label":"Abrir o WhatsApp de "+r.rev, title:"Abrir o WhatsApp", className:"grid size-8 shrink-0 place-items-center rounded-full bg-emerald-500 text-white"}, e(Icon,{n:"whats", s:15}))),
      e("div",{className:"flex border-t "+LINHA_CARD},
        !(tipoHoje && tk!=="reposicao") && num("Vendas", BK(vd), "#15803D", true),   // 01/12/2026 (Marcus): rótulos curtos, sem quebrar linha (Vendas · Acerto · Prev. Dev. · Agendado)
        !(tipoHoje && tk!=="reposicao") && num("Acerto", BK(acerto), "#2563EB", true),
        // 01/12/2026 (Marcus): sem Comissão no cartão; colunas Vendido · Acerto · Acerto previsto (data do app) · Data agendada (dia da listagem em que ela agendou)
        !(tipoHoje && tk!=="reposicao") && (r.realizado ? num("✓ Realizado", r.realizado.data, "#15803D", true) : num("Prev. Dev.", r.prev || "—", "#1D4ED8", true)),
        tipoHoje && tk!=="reposicao"
          ? e("div",{className:"min-w-0 flex-1 px-1 pb-1.5 pt-1 text-center"}, e("p",{className:"text-[11px] font-semibold leading-tight", style:{color:estado.cor}}, estado.lb), e("p",{className:"whitespace-nowrap text-[13px] font-bold leading-tight tabular-nums", style:{color:estado.cor}}, r.agenda || r.data), r.hora && e("p",{className:"text-[11px] font-semibold leading-tight", style:{color:estado.cor}}, r.hora))
          : e("div",{className:"min-w-0 flex-1 px-1 pb-1.5 pt-1 text-center"}, e("p",{className:"text-[11px] font-semibold leading-tight", style:{color:feitoHj ? "#1D4ED8" : "#7A6B3F"}}, feitoHj ? "Realizado" : "Agendado"), e("p",{className:"whitespace-nowrap text-[13px] font-bold leading-tight tabular-nums", style:{color:feitoHj ? "#1D4ED8" : ehHoje ? "#B45309" : "#111827"}}, ehHoje ? "Hoje" : (r.agenda || "—")), r.agenda && r.hora && e("p",{className:"text-[11px] font-semibold leading-tight", style:{color:feitoHj ? "#1D4ED8" : ehHoje ? "#B45309" : "#111827"}}, r.hora))));
  };
  // Revendedora aberta: contatos de referência e pedidos (kit, reposição, saiu = só retirar a condicional)
  // 05/11/2026: ao AGENDAR, a revendedora da carteira (id "R"+código) vira o kit da listagem (id novo). O id guardado deixava de existir e o celular ficava em branco:
  // lembra o nome e acha a mesma revendedora pelo nome; depois guarda o id novo.
  var selNome = useRef(null);
  var sel = cart.find(function(r){return r.id===selId;}) || (selNome.current && selId ? cart.find(function(r){ return r.rev===selNome.current; }) : undefined);
  if(sel) selNome.current = sel.rev;
  useEffect(function(){ if(sel && selId && sel.id!==selId) setSel(sel.id); }, [sel && sel.id, selId]);
  // RASCUNHO DO ATENDIMENTO (Marcus, 24/11/2026): a representante está sempre no meio de um atendimento; se o app recarregar (atualização do sistema, aba que fecha, erro de arquivo novo),
  // ela volta na MESMA tela, com o acerto, as peças bipadas e os brindes como estavam. O rascunho fica só neste aparelho (localStorage), vale 12 horas e some quando ela sai do atendimento de propósito
  // (volta ao início, vai para outra tela do app) ou termina o acerto.
  var CHAVE_RASCUNHO = "sorelly_rep_rascunho_v1", TELAS_RASCUNHO = ["pedidodata","preacerto","calcacerto","assinaracerto","entregakit","confkit","confdev","assinarrepos","reposicao","rev"], TELAS_SAIDA = ["inicio","revs","comissoes","listagens","novos","fechamento","resumokn","retirada","mensagens"];
  var rascRef = useRef(undefined), pularSalvar = useRef(false), rsS = useState(0), rascTick = rsS[0], setRascTick = rsS[1];
  // CÓPIA POR KIT (Lucas, 26/11/2026: "não fique zerando até elas realmente finalizarem"): cada acerto em andamento fica guardado no SERVIDOR (rascunho por kit) até o acerto ser FINALIZADO;
  // sair da tela, recarregar, versão nova ou erro não apagam. Ao abrir o acerto do kit de novo, volta tudo (peças bipadas, brindes, venda, pagamentos).
  var formDono = useRef(null);   // de quem é o acerto que está na memória (donoRev)
  var maisCompleto = function(a, b){ if(!a) return b || null; if(!b) return a; var ra = reinicioDe(a.acertoForm), rb = reinicioDe(b.acertoForm); if(ra!==rb) return rb>ra ? b : a; return pontosAcerto(b.acertoForm)>pontosAcerto(a.acertoForm) ? b : a; };   // 04/12/2026: reinício mais novo da bipagem vence, mesmo com menos peças
  if(rascRef.current===undefined){ rascRef.current = null; try{ var rr = JSON.parse(localStorage.getItem(CHAVE_RASCUNHO)||"null"); if(rr && rr.rep===l.rep && Date.now()-(rr.em||0) < 12*3600*1000 && TELAS_RASCUNHO.indexOf(rr.tela)>=0) rascRef.current = rr; }catch(x){} }
  useEffect(function(){   // devolve a representante ao ponto onde estava assim que a lista de revendedoras carregar
    var r = rascRef.current; if(!r) return;
    var alvo = cart.find(function(x){ return x.id===r.selId; }) || cart.find(function(x){ return x.rev===r.rev; });
    if(!alvo){ if(reais!==null) rascRef.current = null; return; }
    rascRef.current = null; pularSalvar.current = true;   // pularSalvar: o efeito de guardar não apaga o rascunho no mesmo ciclo da restauração
    // só volta para uma tela do acerto se o kit de hoje ainda existe e o acerto ainda não foi registrado; senão volta na ficha da revendedora (nunca numa tela em branco)
    var kitR = alvo.hoje ? s.kits.find(function(k){ return k.id===alvo.id; }) : null, jaR = (s.acertosConsignado||[]).some(function(x){ return x.kitId===alvo.id && x.tipo==="acerto"; }) || !!(kitR && kitR.status==="acertado" && kitR.acerto);   // 16/12/2026: vale também pelo kit, porque a lista de acertos pode ainda não ter chegado
    if(alvo.hoje && !kitR && !jaR && r.tela!=="rev" && Date.now()-(r.esperaDesde || (r.esperaDesde = Date.now())) < 20000){ rascRef.current = r; setTimeout(function(){ setRascTick(function(n){ return n+1; }); }, 1500); return; }   // kit ainda carregando: espera (26/11/2026: o acerto da Crislaine foi zerado aqui)
    var telaR = r.tela!=="rev" && (!kitR || jaR) ? "rev" : (r.tela==="assinaracerto" ? "calcacerto" : r.tela);   // a tela de assinatura do acerto não existe mais (30/11/2026)
    var outraR = r.dono && !mesmoDono(r.dono, donoRev(alvo)); if(outraR) jaR = true;   // rascunho gravado com o formulário de outra revendedora: abre limpo
    formDono.current = donoRev(alvo);
    setSel(alvo.id); setAcertoForm(Object.assign({}, FORM_ACERTO_VAZIO, jaR ? {} : (r.acertoForm||{}), jaR || !(r.acertoForm||{}).pagamentos ? {} : {pagamentos:pagamentosDoProprioAtendimento(s.acertosConsignado, alvo.id, r.acertoForm.pagamentos), condicionaisSelecionadas:condicionaisDoProprioAtendimento(s.acertosConsignado, alvo.id, r.acertoForm.condicionaisSelecionadas)}));   // o acerto em andamento nunca é jogado fora (antes zerava ao voltar na ficha) setBrindeIn(r.brindeIn || BRINDE_IN_VAZIO); setConfVolta(r.confVolta || "calcacerto"); setTela(telaR);
  }, [cart.length, reais, rascTick]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(function(){   // guarda o rascunho a cada mudança dentro do atendimento
    if(rascRef.current) return;   // ainda restaurando: não sobrescreve
    if(pularSalvar.current){ pularSalvar.current = false; return; }
    var dnS = donoRev(sel); if(sel && formDono.current && !mesmoDono(formDono.current, dnS)) return;   // o formulário na memória ainda é de outra revendedora: não grava no rascunho desta
    try{
      if(TELAS_RASCUNHO.indexOf(tela)>=0 && sel) enviarRasc({rep:l.rep, selId:sel.id, rev:sel.rev, dono:dnS, tela:tela, confVolta:confVolta, acertoForm:acertoForm, brindeIn:brindeIn, em:Date.now()});   // vai para o banco (servidor)
      else if(TELAS_SAIDA.indexOf(tela)>=0) encerrarRasc();
      if(TELAS_RASCUNHO.indexOf(tela)>=0 && sel){ try{ localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify({rep:l.rep, selId:sel.id, rev:sel.rev, tela:tela, confVolta:confVolta, acertoForm:acertoForm, brindeIn:brindeIn, em:Date.now()})); }catch(x){ localStorage.removeItem(CHAVE_RASCUNHO); } }
      else if(TELAS_SAIDA.indexOf(tela)>=0) localStorage.removeItem(CHAVE_RASCUNHO);
    }catch(x){}
  }, [tela, acertoForm, brindeIn, confVolta, selId]);   // eslint-disable-line react-hooks/exhaustive-deps
  // trocou de revendedora: o acerto da anterior (ainda guardado no rascunho DELA) sai da memória; vem depois do efeito de guardar para ele não gravar o formulário antigo na nova
  useEffect(function(){ if(!sel) return; var dn = donoRev(sel);
    if(formDono.current && !mesmoDono(formDono.current, dn)){ setAcertoForm(Object.assign({}, FORM_ACERTO_VAZIO)); setBrindeIn(BRINDE_IN_VAZIO); }
    formDono.current = dn; }, [selId]);   // eslint-disable-line react-hooks/exhaustive-deps
  // RASCUNHO NO SERVIDOR (26/11/2026, Marcus: a bateria da Jessica acabou antes de salvar o acerto): o mesmo rascunho vai para o admin (rota /api/representante/rascunho) 1 s depois de cada mudança.
  // Sem sinal: fica pendente e sai sozinho a cada 15 s e quando a internet volta. Ao abrir o app, vale o rascunho mais novo entre o do aparelho e o do servidor (outro celular continua de onde parou).
  var envRasc = useRef({t:null, pend:null, enviado:false});
  function descarregarRasc(){ var r = envRasc.current.pend; if(!r || !apiAtiva()) return;
    chamar("PUT", "/representante/rascunho", {rep:l.rep, kitId:String(r.selId), rev:r.rev, dados:r, em:r.em}).then(function(){ envRasc.current.enviado = true; if(envRasc.current.pend===r) envRasc.current.pend = null; }).catch(function(){}); }
  function enviarRasc(r){ if(!apiAtiva() || r.rev===DEMO_REV) return; envRasc.current.pend = r; clearTimeout(envRasc.current.t); envRasc.current.t = setTimeout(descarregarRasc, 1000); }   // exemplo fictício (Karine Teste): o rascunho NUNCA sobe ao servidor, para não tocar no rascunho real da representante (28/11/2026)
  function encerrarRasc(){ clearTimeout(envRasc.current.t); envRasc.current.pend = null; if(!apiAtiva() || !envRasc.current.enviado) return; envRasc.current.enviado = false; chamar("DELETE", "/representante/rascunho?rep="+encodeURIComponent(l.rep)).catch(function(){}); }
  useEffect(function(){ var iv = setInterval(function(){ if(envRasc.current.pend) descarregarRasc(); }, 15000), on = function(){ if(envRasc.current.pend) descarregarRasc(); };
    window.addEventListener("online", on); return function(){ clearInterval(iv); window.removeEventListener("online", on); }; }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(function(){ if(!apiAtiva()) return; var vivo = true;   // ao abrir: busca o rascunho do servidor; se for mais novo que o do aparelho, usa ele
    chamar("GET", "/representante/rascunho?rep="+encodeURIComponent(l.rep)).then(function(j){ var x = j && j.rascunho; if(!vivo || !x || !x.dados) return;
      var loc = rascRef.current; if(loc && (loc.em||0) >= (x.em||0)) return;
      if(TELAS_RASCUNHO.indexOf(x.dados.tela)<0) return;
      rascRef.current = x.dados; envRasc.current.enviado = true; setRascTick(function(n){ return n+1; }); }).catch(function(){});
    return function(){ vivo = false; }; }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  var lPed = minhasL.find(function(x){return x.id===lidPed;}) || minhasL[0];
  // 10/12/2026 (acerto da Jessyka, Thalita): kit criado antes de os atendimentos dela chegarem do servidor não subia e sumia quando os dados chegavam (o acerto voltava para a ficha).
  // Conta de representante: sem os dados do app nesta sessão, nada de kit novo; pede a leitura de novo e avisa.
  var appCarregando = function(){ if(!apiAtiva() || !repCodDaConta() || s._rpoPronto) return false;
    recarregarModulos(["rpo", "rpf"]); d({type:"AVISO", txt:"Ainda carregando seus atendimentos do servidor. Espere uns segundos e toque de novo.", tom:"alerta"}); return true; };
  var pedir = function(tipo, opts){ opts = opts || {};
    var lidUse = opts.lid || (lPed && lPed.id), lUse = s.listagens.find(function(x){return x.id===lidUse;});
    if(!lUse || !sel) return;
    if(appCarregando()) return;
    var conds = SEM_KIT[tipo] ? [String(13000 + sel.rev.length*97 + sel.rev.charCodeAt(0)).padStart(6,"0")] : [];
    d({type:"ADD_KIT", lid:lUse.id, rev:sel.rev, bairro:sel.bairro||"", vendas: tipo==="reposicao" ? [] : sel.vendas, prio:false, atrasado:false, tipoKit:tipo, conds:conds, fone:sel.fone, cod:sel.cod, hora:(opts.hora!==undefined?opts.hora:sel.hora)||null, porApp:true, porRep:true, semAgendamento:!!opts.semAgendamento, porRepNome:l.rep});   // porRep: o reducer trava prazo e 1 listagem por dia (09/11/2026)
    if(!opts.ficarNaTela) setTela("revs"); };
  var kitSel = sel && sel.hoje ? s.kits.find(function(k){return k.id===sel.id;}) : null;
  // medição da bipagem (lib/metricas-bip.js): de qual atendimento é cada leitura
  useEffect(function(){ contextoBip({kitId:kitSel ? kitSel.id : "", rev:sel ? sel.rev : ""}); }, [kitSel && kitSel.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  // As 2 vendas anteriores da revendedora vêm do SISTEMA (a representante não digita nem consegue puxar na hora). Quando a listagem vier da DevMaster, o kit traz `vendasAnt` = [mais nova, mais antiga]; na demonstração usa os meses anteriores da carteira.
  // Devolve [de 2 acertos atrás, do último acerto], a ordem que a regra da média espera.
  var vsS = useState({}), vendasSis = vsS[0], setVendasSis = vsS[1];   // nome da revendedora -> [mais nova, mais antiga, ...] vindo do sistema
  useEffect(function(){ if(!sel || !sel.hoje || vendasSis[sel.rev]!==undefined) return; var nome = sel.rev; vendasDoSistema(l.rep, nome, codigoRep(s, l.rep)).then(function(v){ setVendasSis(function(o){ var n = Object.assign({}, o); n[nome] = v || null; return n; }); }); }, [sel && sel.rev]);
  var vendasAntSistema = function(){ var kk = kitSel || {}, v = kk.vendasAnt || (sel && vendasSis[sel.rev]) || (sel && sel.vendas && sel.vendas.length>=3 ? [sel.vendas[1], sel.vendas[2], sel.vendas[3]] : null); return v ? [v[2] || null, v[1] || null, v[0] || null] : []; };
  useEffect(function(){ if(!sel) return; var v = vendasAntSistema(), at = acertoForm.vendasAnteriores||[]; if(v.some(function(x){ return x>0; }) && (at[0]!==v[0] || at[1]!==v[1] || at[2]!==v[2])) setAcertoForm(function(f0){ return Object.assign({}, f0, {vendasAnteriores:v}); }); }, [vendasSis, selId]);   // o histórico chegou depois de abrir o acerto: entra no formulário
  // resumo do kit entregue e conferido (condicionais, peças, valor, faltas e peças de outro kit): entra no PDF do acerto + kit novo e no resumo do kit novo
  var kitConfDe = function(kid){ var cf = (s.confBip||{})[kid], kk = s.kits.find(function(x){ return x.id===kid; }); if(!cf || !cf.fim || !kk) return null;
    var cs = condicionaisDoKit(kk), tk = totaisKit(cs), r = cf.resultado || {};
    return {conds:cs.map(function(c){ var x = totaisDe(c); return {numero:c.numero, modelos:x.modelos, pecas:x.pecas, valor:x.valor}; }), pecas:tk.pecas, valor:tk.valor, lidas:r.lidas||0, esperadas:r.esperadas||0, faltas:r.faltas||[], sobras:r.sobras||[]}; };
  var raS = useState(false), reposAss = raS[0], setReposAss = raS[1];   // reposição: a revendedora assinou a condicional?
  // Reposição (05/11/2026): as peças vêm da DevMaster pelo CPF da revendedora, igual ao kit novo (kn-entrega-rep.js). Sem CPF, a tela pede o CPF.
  var brS = useState({est:"", aviso:""}), buscaRepos = brS[0], setBuscaRepos = brS[1];
  var cpS = useState(""), cpfReposIn = cpS[0], setCpfReposIn = cpS[1];
  var cpfRepos = kitSel && kitSel.tipoKit==="reposicao" ? String(((s.perfisRev||{})[kitSel.rev]||{}).cpf||"").replace(/\D/g,"") : "";
  useEffect(function(){
    if(tela!=="reposicao" || !kitSel || kitSel.tipoKit!=="reposicao" || (kitSel.condsReais||[]).length) return;
    if(cpfRepos.length!==11){ setBuscaRepos({est:"semcpf", aviso:""}); return; }
    if(!apiAtiva()){ setBuscaRepos({est:"erro", aviso:"Sem conexão com o servidor."}); return; }
    var vivo = true; setBuscaRepos({est:"carregando", aviso:""});
    chamar("GET", "/representante/condicionais?cpf="+cpfRepos).then(function(r){
      if(!vivo) return;
      if(r.condicionais && r.condicionais.length){ d({type:"KIT_CONDS_REAIS", kitId:kitSel.id, conds:r.condicionais}); setBuscaRepos({est:"ok", aviso:""}); }
      else setBuscaRepos({est:"vazio", aviso:r.aviso || "Esse CPF não tem condicional aberta na DevMaster."});
    }).catch(function(x){ if(vivo) setBuscaRepos({est:"erro", aviso:x.message}); });
    return function(){ vivo = false; };
  }, [tela, kitSel && kitSel.id, cpfRepos]);
  var cmS = useState({numero:"", pecas:""}), condManual = cmS[0], setCondManual = cmS[1];
  var cfS = useState(false), condFormAberto = cfS[0], setCondFormAberto = cfS[1];   // formulário "+ Condicional" (02/11/2026: fica fechado até tocar)   // condicional adicionada à mão (quando não está cadastrada)
  var ppS = useState(false), perguntaPre = ppS[0], setPerguntaPre = ppS[1];                  // pergunta ao tocar em Realizar Acerto: "Você gostaria de atualizar remarcações e multas?" (02/11/2026, Marcus)
  var paS = useState(null), pendAbrir = paS[0], setPendAbrir = paS[1];                      // pedido para abrir direto um acerto já preenchido (botão do admin ou ?acerto=1)
  var jaAcertado = kitSel && (kitSel.status==="acertado" || kitSel.acerto || kitSel.reposicaoEntregue);
  var ehKitNovoHoje = !!kitSel && (kitSel.tipoKit||"").indexOf("kit_novo")===0;
  var modalidadeKit = sel ? modalidadeDe(s, sel.rev) : "padrao", ehPrata = modalidadeKit==="prata";
  var versaoBaseSel = kitSel ? versaoDoKit(s, kitSel) : null;
  var especialSel = sel ? comissaoEspecialDe(s, sel.rev) : null;   // comissão especial da revendedora (ficha em Atendimento interno › Revendedoras), 09/11/2026
  var versaoSel = versaoBaseSel ? versaoEfetiva(versaoBaseSel, modalidadeKit, especialSel) : null;
  var formas = s.formasPagamento || formasPagamentoPadrao();
  var formaDe = function(k){ var fd = formas.find(function(f){return f.k===k;}) || {k:k, label:k, parcelas:false, descricoes:[]}; return k==="acerto_loja" ? Object.assign({}, fd, {label:"Inadimplência"}) : fd; };   // acerto com loja = inadimplência para a representante (02/11/2026, Marcus)
  // Pagamento: soma de todos os lançamentos (cada um entra inteiro, sem dividir por parcela). Se faltar algo e existir
  // um acordo salvo cuja soma das parcelas fecha exatamente a diferença (folga de 1 centavo), libera o brinde do mesmo jeito.
  // Toda a conta do acerto vem de domain/acerto-derivado.js (a mesma da Calculadora de acertos do atendimento interno).
  var vezAtual = kitSel ? vezCobravel(kitSel.remarcacoesLista) : 0;
  var condicionaisRev = sel ? ((s.perfisRev[sel.rev]||{}).condicionaisAbertas || []) : [];
  // 05/11/2026 (Marcus): as condicionais que VOLTAM no acerto vêm da DevMaster (condicionais abertas da revendedora), não do cadastro local. Só Acerto + kit de revendedora da carteira real (tem código).
  // Entram todas as abertas (kit principal e reposição). As digitadas à mão ("+ Condicional") continuam.
  // 14/12/2026 (caso Vanessa Miranda, Leticia): vale para todo atendimento com acerto (Acerto + kit, + expositor, + condicional, + saiu). Antes só Acerto + kit, e no "Acerto + condicional" a lista ficava vazia.
  var codDm = kitSel ? (kitSel.codRev || (sel && sel.cod) || "") : "", condCarregada = useRef({}), cfrS = useState(null), condFresca = cfrS[0], setCondFresca = cfrS[1];
  // RETIRADA DE EXPOSITORES (07/12/2026): sem novo kit, busca na DevMaster os expositores cedidos que estão com a revendedora (só leitura). Já registrada = não busca de novo.
  var regExp = kitSel ? (s.acertosConsignado||[]).find(function(r0){ return r0.kitId===kitSel.id && r0.tipo==="acerto" && !r0.cancelado; }) : null;
  var precisaExp = !!(regExp && regExp.semNovoKit && !regExp.entregaKit && !kitSel.kitNovoEntregue && (tela==="proxkit" || tela==="fechamento"));
  var chaveExp = precisaExp ? kitSel.id+"|"+codDm : "";
  useEffect(function(){ if(!chaveExp || expRet.chave===chaveExp) return;
    var cod = String(codDm||"").replace(/\D/g, ""); if(!cod){ setExpRet({chave:chaveExp, est:"semcod", itens:[], ret:{}}); return; }
    setExpRet({chave:chaveExp, est:"carregando", itens:[], ret:{}});
    chamar("GET", "/representante/expositores?cod="+encodeURIComponent(cod)).then(function(r){ var its = (r && r.itens) || [], ant = (regExp.retiradaExpositores||{}).itens || [], ret = {};
      its.forEach(function(x, i){ var a0 = ant.find(function(y){ return y.condicional===x.condicional && y.material===x.material; }); ret[i] = a0 ? a0.retirado : 0; });
      setExpRet({chave:chaveExp, est:"ok", itens:its, ret:ret}); }).catch(function(){ setExpRet({chave:chaveExp, est:"erro", itens:[], ret:{}}); }); }, [chaveExp]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(function(){
    if(!sel || !kitSel || !codDm || !apiAtiva() || !TIPOS_COM_ACERTO[kitSel.tipoKit] || condCarregada.current[kitSel.id]) return;
    if((s.acertosConsignado||[]).some(function(r){ return r.kitId===kitSel.id && r.tipo==="acerto"; })) return;   // acerto já feito: não mexe
    condCarregada.current[kitSel.id] = true; var nomeRev = sel.rev;
    var kidC = kitSel.id;
    chamar("GET", "/representante/condicionais?resumo=1&produto="+KIT_APOIO.codigo+"&cod="+encodeURIComponent(codDm)+"&kit="+encodeURIComponent(kidC)).then(function(r){
      var abertas = (r.condicionais||[]).slice();   // todas as abertas (kit e reposição; expositor e encomenda a rota já tira). O kit novo só é emitido na DevMaster depois do acerto.
      var reais = abertas.map(function(c){ return {numero:c.numero, pecas:c.pecas, valor:c.valor, previsao:c.previsao, emissao:c.emissao||"", apoioQtd:c.produtoQtd||0, devmaster:true}; });
      var manuais = ((s.perfisRev[nomeRev]||{}).condicionaisAbertas||[]).filter(function(c){ return c.manual && !reais.some(function(x){ return x.numero===c.numero; }); });
      d({type:"REV_COND_DEFINIR", rev:nomeRev, lista:reais.concat(manuais)});
      if(!r.daBase) setCondFresca({kit:kidC, nums:reais.concat(manuais).map(function(c){ return String(c.numero); })});   // 24/12/2026: lista conferida agora na DevMaster (com a DevMaster fora, não desmarca nada)
    }).catch(function(){ condCarregada.current[kitSel.id] = false; });
  }, [kitSel && kitSel.id, codDm, !!(kitSel && (s.acertosConsignado||[]).some(function(r){ return r.kitId===kitSel.id && r.tipo==="acerto"; }))]);   // 05/12/2026: acerto reaberto volta a carregar as condicionais
  // Depois de registrado, o acerto deste kit NÃO conta como dívida anterior (senão o pendente é contado duas vezes e a mensagem de fechamento sai errada)
  var regDoKit = kitSel ? (s.acertosConsignado||[]).find(function(r0){ return r0.kitId===kitSel.id && r0.tipo==="acerto"; }) : null;
  // REABRIR ACERTO (05/12/2026, Marcus: "não pode fechar um acerto sem as contas... tem que poder reabrir"; caso Bianca Canute, Edlaine). O servidor cancela o registro (src/server/rep-reabrir.js: só enquanto a empresa não conferiu e sem pagamento, dívida abatida ou crédito usado),
  // o kit volta a "não atendido" e esta tela refaz o formulário com o que já estava preenchido (formSnapshot guardado no registro antes de ele sair da lista).
  var rbS = useState(null), reabrindo = rbS[0], setReabrindo = rbS[1], rcS = useState(false), confReabrir = rcS[0], setConfReabrir = rcS[1];
  // 07/12/2026 (diretoria): REABERTURA COMPLETA POR 60 MINUTOS a partir da PRIMEIRA finalização (não reinicia), também com pagamento lançado, dívida abatida ou crédito de garantia (regras em domain/reabrir-acerto.js).
  var minReabrir = regDoKit ? minutosParaReabrir(regDoKit, Date.now()) : -1;
  var podeReabrir = !!(jaAcertado && regDoKit && sel && kitSel && apiAtiva() && !EXEMPLO && sel.rev!==DEMO_REV && minReabrir>0
    && !(regDoKit.recebimento && (regDoKit.recebimento.ok || regDoKit.recebimento.inicioTs)) && !kitSel.kitNovoEntregue && !kitSel.reposicaoEntregue);
  var reabrirAcerto = function(){
    if(!podeReabrir || (reabrindo && reabrindo.est==="enviando")) return;
    var kid = kitSel.id, snap = regDoKit.formSnapshot || {};
    setConfReabrir(false); setReabrindo({est:"enviando", msg:"", kid:kid, form:snap});
    chamar("POST", "/representante/acerto-reabrir", {kitId:kid}).then(function(){ recarregarModulos(["rpf", "rpo"]); })
      .catch(function(x){ setReabrindo({est:"erro", msg:(x && x.message) || "Não consegui reabrir o acerto.", kid:kid, form:snap}); });
  };
  useEffect(function(){
    if(!reabrindo || reabrindo.est!=="enviando") return undefined;
    if(kitSel && kitSel.id===reabrindo.kid && !jaAcertado){   // o servidor devolveu o kit como "não atendido": volta ao formulário, sem a negociação recusada (ela lança os pagamentos ou negocia de novo)
      setAcertoForm(Object.assign({}, FORM_ACERTO_VAZIO, reabrindo.form, {recusouNegociar:false}));
      setRegEscolha(null); setBrindeIn(BRINDE_IN_VAZIO); setLancAberto(false); setNegociarAberto(false); setBlocoAberto(0); setGravAcerto({est:"", msg:""}); setTela("calcacerto"); setReabrindo(null);
      d({type:"AVISO", txt:"Acerto reaberto. Lance os pagamentos e finalize de novo.", tom:"ok"}); return undefined; }
    var t = setTimeout(function(){ setReabrindo(function(r){ return r && r.est==="enviando" ? Object.assign({}, r, {est:"erro", msg:"O servidor ainda não devolveu o kit. Atualize a tela e confira."}) : r; }); }, 15000);
    return function(){ clearTimeout(t); };
  }, [reabrindo, kitSel && kitSel.status, jaAcertado, kitSel && kitSel.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(function(){ if(tela!=="resumoacerto" || !kitSel) return undefined; var vivo = true; setConfSrv({est:"verificando", local:false});   // 30/11/2026: o Resumo diz se o servidor já tem o acerto (também ao reabrir depois de uma interrupção)
    confirmarGravacao(null).then(function(r){ if(vivo) setConfSrv({est:r.ok ? "ok" : "pend", local:!!r.local}); }); return function(){ vivo = false; }; }, [tela, kitSel && kitSel.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  var cenDemo = abrirEf && abrirEf.cenario && sel && sel.rev===abrirEf.rev && !jaAcertado ? abrirEf.cenario : null;   // exemplo "Acerto completo" (28/11/2026): dívida anterior, materiais e estado dos Pix são SIMULADOS aqui, sem gravar nada
  // PRÉVIA SEM VALOR INCOMPLETO (Marcus, 30/11/2026): o crédito de garantia entra no formulário por um efeito, DEPOIS da primeira montagem da tela.
  // Aqui o crédito já vale na mesma montagem: a prévia nunca mostra o valor sem a garantia (R$ 9.624 antes, R$ 9.569 depois). Depois de aplicado, a representante pode ajustar.
  // 03/12/2026 (6 de 7 representantes sem o crédito): a conta de representante não abre o módulo gr; os créditos da Garantia vêm do servidor e juntam com os locais (juntarCreditos)
  var crSrv = useCreditosGarantia(tela==="calcacerto" && sel && kitSel && !jaAcertado && apiAtiva() && !EXEMPLO && sel.rev!==DEMO_REV ? sel.rev : "", codDm);
  var credsDaRev = function(){ return sel ? juntarCreditos(creditosDaRevendedora(s, sel.rev), crSrv.itens) : []; };
  var credGarantia = sel ? Math.round(credsDaRev().filter(function(c){ return !c.usado; }).reduce(function(t, c){ return t+(Number(c.valor)||0); }, 0)*100)/100 : 0;
  var garAplicRef = useRef(""), chaveGar = (sel ? sel.rev : "")+"|"+(kitSel ? kitSel.id : "")+"|"+credGarantia;
  var garantiaCarregando = !jaAcertado && credGarantia>0 && garAplicRef.current!==chaveGar;
  // USO PARCIAL DO CRÉDITO (15/12/2026, Leonardo, caso Maria Eduarda/Flavia: crédito de R$ 122, a revendedora pegou um brinco de R$ 96 e quer o resto depois): form.garantiaParcial = valor a usar (null = total).
  // O servidor já consome só o valor usado, do crédito mais antigo para o mais novo, e a sobra volta como crédito novo (rep-gravar.js, consumirCreditos).
  var garUsarDe = function(f){ var pv = f ? f.garantiaParcial : null; if(pv==null || pv==="") return credGarantia; pv = Number(pv)||0; return Math.round(Math.min(Math.max(pv, 0), credGarantia)*100)/100; };   // null = usa tudo; número = valor digitado (campo vazio = 0 enquanto digita)
  var formBase = garantiaCarregando && acertoForm.garantiaConf===true ? Object.assign({}, acertoForm, {garantia:garUsarDe(acertoForm)}) : acertoForm;   // 06/12/2026 (Marcus): o crédito só abate a venda depois que a representante confirma (garantiaConf)
  var derivarForm = function(fb){ return derivarAcerto({finalizado:!!jaAcertado, dividaSoExplicita:!jaAcertado, versaoBase:versaoBaseSel, modalidade:modalidadeKit, especial:especialSel, vez:vezAtual, form:Object.assign({}, fb, {kitApoio:null}), condicionais:condicionaisRev, autoPecas:true, novaChanceUsada:sel ? novaChanceUsada((s.acertosConsignado||[]).filter(function(r0){ return r0!==regDoKit; }), sel.rev) : false, dataAcerto:jaAcertado && regDoKit ? regDoKit.data : undefined, brindeCompensa:!!(jaAcertado && regDoKit) && !(regDoKit.memoria && regDoKit.memoria.brindeSeparado), dividaAnterior:cenDemo ? (cenDemo.dividaAnterior||0) : sel ? totalDividaAnterior(s.acertosConsignado, sel.rev, regDoKit && regDoKit.id) : 0}); };
  var dv = derivarForm(formBase);
  var apoioDisp = condicionaisRev.filter(function(c){ return (acertoForm.condicionaisSelecionadas||[]).indexOf(c.numero)>=0; }).reduce(function(t0,c){ return t0+(c.apoioQtd||0); }, 0);   // kit apoio (MP0063) que veio nas condicionais deste acerto
  var totalPagoAtual = dv.totalPagoAtual, acordoSoma = dv.acordoSoma, previaBase = dv.previaBase, faltaAtual = dv.faltaAtual, quitado = dv.quitado,
    acordoExistente = dv.acordoExistente, acordoValido = dv.acordoValido, previaAcerto = dv.previaAcerto, pecasCondSelecionadas = dv.pecasCondSelecionadas, pecasADevolver = dv.pecasADevolver;
  // Contexto do acerto para o Direcionar (Financeiro): vendas, valor a pagar e todos os pagamentos lançados (igual ao Interno); lista = pagamentos do acerto, com ou sem o que acabou de lançar
  // 16/12/2026 (caso Gabriela, da Edlaine): o total é o do acerto COM os pagamentos da lista. O excedente do brinde só entra no total quando o acerto fica pago; com a conta de antes do lançamento, o aviso dizia que o Pix passava do total.
  var ctxPed = function(lista, dd, vb){ dd = dd || derivarForm(Object.assign({}, formBase, {pagamentos:lista})); var FM = {pix:"pix", pix_representante:"pix", link:"link", credito:"credito", debito:"getnet", dinheiro:"dinheiro"};
    return {vendas:dd.vendaEfetiva!=null ? dd.vendaEfetiva : (vb!=null ? vb : acertoForm.vendaBruta), aPagar:dd.totalAPagar, dividaAnt:Math.max(0, Number(dd.dividaAnterior)||0), pagos:lista.filter(function(p){ return FM[p.forma]; }).map(function(p){ var m = /\d+\s*$/.exec(p.descricao||""), an = p.anexo && (p.anexo.dados || p.anexo.url) || "";   // 08/12/2026: a expressão perdia as barras e o CNPJ do link nunca chegava
      // 08/12/2026 (Marcus): data efetiva, parcelas, link do setor e comprovante seguem inteiros para o Direcionar (antes só apareciam no Editar acerto)
      return {pid:p.pid||"", forma:FM[p.forma], modo:p.forma==="credito" || p.forma==="debito" ? p.forma : "", parcInf:p.forma==="debito" ? 1 : Number(p.parcelas)||0, valor:p.valor, cnpj:p.forma==="link" && m ? m[0].trim() : "", parc:p.parcelas>1 ? p.parcelas : 0, obs:p.forma==="pix_representante" ? "Pix representante" : (p.descricao||""),
        data:p.data||"", linkSolId:p.linkSolId||"", bandeira:p.bandeira||"", maqId:p.maqId||p.maquininhaId||"", comp:/^\/api\/arquivo\//.test(an) ? {url:an, nome:(p.anexo && p.anexo.nome) || "comprovante"} : an ? {nome:(p.anexo && p.anexo.nome) || "comprovante"} : null}; })}; };
  // Pagamento: a representante só informa FORMA + VALOR e o pedido de conta segue em segundo plano (Controle de pagamentos); o app nunca espera.
  var exTk = useState(0), setExTick = exTk[1];   // exemplo: redesenha quando a conta simulada "chega" (6 s depois do pedido)
  var estPag = function(pg){
    if((cenDemo || (abrirEf && abrirEf.cenario && sel && sel.rev===abrirEf.rev)) && pg.pid && String(pg.pid).indexOf("dx_")===0){   // Pix do exemplo: o Financeiro "responde" só em memória (a: aguardando · b: conta e comprovante · c: pago)
      var qd = String(pg.pid).charAt(3), cDx = String(pg.pid).slice(-1)==="2" ? "PIX - SAFRA - 34" : "PIX - SICREDI - SERENITY - 59";
      // 07/12/2026: Pix lançado AGORA no exemplo (dx_t<kit>_<hora>): fica "Aguardar conta" por 6 s e então o Financeiro "direciona" a conta (Safra 34). Pago só o Financeiro confirma: aqui para em "Aguardando".
      if(qd==="t"){ var prT = Date.now()-(Number(String(pg.pid).split("_").pop())||0) >= 6000; return prT ? {aguardando:false, conta:"PIX - SAFRA - 34", partes:["PIX - SAFRA - 34"], auto:"", ts:0, pago:false, comp:!!pg.anexo} : {aguardando:true, conta:"", partes:[], auto:"", ts:0, pago:false, comp:!!pg.anexo}; }
      return qd==="a" ? {aguardando:true, conta:"", partes:[], auto:"", ts:0, pago:false, comp:!!pg.anexo} : {aguardando:false, conta:cDx, partes:[cDx], auto:"", ts:0, pago:qd==="c", comp:true}; }
    return pg.pid && kitSel ? estadoPagRep(s.lancFin, kitSel.id, pg.juntadoA || pg.pid) : null; };   // Pix juntado: a conta e o estado são os do Pix único (05/12/2026)
  var rotPag = function(pg){ if(pg.forma==="acerto_loja") return "Inadimplência"; var es = estPag(pg); if(es && es.forma) pg = Object.assign({}, pg, {forma:es.forma, parcelas:es.parcelas||pg.parcelas});  return es && es.aguardando ? formaDe(pg.forma).label+(pg.forma==="credito" && pg.parcelas>1 ? " "+pg.parcelas+"x" : "") : (rotuloPagamento(es ? Object.assign({}, pg, {descricao:nomeConta(es)}) : pg) || formaDe(pg.forma).label); };   // 08/12/2026: tipo e parcelas corrigidos pelo Marcus no Direcionar
  // CARTÃO DO PAGAMENTO (layout aprovado em 27/11/2026, recuperado em 28/11/2026): abre ao tocar no status da linha. Traz a conta de recebimento e o comprovante DAQUELE pagamento.
  var nomeConta = function(es){ return es.publica===undefined ? es.conta : es.publica; };   // 17/12/2026 (Marcus): na tela dela, só o nome público de quem recebe; es.conta é o texto interno que o Consolidado usa
  var contaCurta = function(c){ var pc = String(c||"").split(" - "); return pc.length>2 ? pc[1].charAt(0).toUpperCase()+pc[1].slice(1).toLowerCase()+" "+pc[pc.length-1] : String(c||""); };   // "Sicredi 59"
  // JUNTAR PIX (05/12/2026, Marcus): dois Pix do mesmo acerto viram um só; o Direcionar, o Consolidado e esta tela mostram o mesmo. A composição (Acerto e Diferença do brinde) fica escrita e o comprovante é um só.
  var outrosPixJuntar = function(p){ return ((s.dp && s.dp.pix) || []).filter(function(x){ return kitSel && x.origem==="rep" && x.kitId===kitSel.id && x.pid && x.pid!==p.pid && (x.status==="fila" || x.status==="direcionado") && (x.forma||"pix")==="pix" && !(x.recebimentos||[]).some(function(z){ return !z.estornadoEm; }) && !(x.isencoes||[]).some(function(z){ return !z.estornadoEm; }); })
    .filter(function(x){ var meu = ((s.dp && s.dp.pix) || []).filter(function(y){ return y.pid===p.pid; })[0]; return !!meu && (meu.status==="fila" || meu.status==="direcionado"); }); };
  var juntaPix = function(p, o){ if(!kitSel) return; if(!window.confirm("Juntar os dois Pix em um só (R$ "+(Math.round(((Number(p.valor)||0)+(Number(o.valor)||0))*100)/100).toFixed(2).replace(".", ",")+")? O comprovante é um só e os dois valores continuam escritos.")) return;
    var lf = (s.lancFin||[]).filter(function(x){ return x.id===idPedidoRep(kitSel.id); })[0], tipoDe = function(pid){ var ln = lf ? (lf.linhas||[]).filter(function(q){ return q.pid===pid; })[0] : null; return ln && ln.tipo==="brinde" ? "Diferença do brinde" : "Acerto"; };
    var grupo = "G"+p.pid, tot = Math.round(((Number(p.valor)||0)+(Number(o.valor)||0))*100)/100;
    d({type:"DP", op:"juntar_pedidos", id:(((s.dp && s.dp.pix) || []).filter(function(y){ return y.pid===p.pid; })[0] || {}).id, ids:[o.id], por:"Representante"});
    setAcertoForm(function(f0){ return Object.assign({}, f0, {pagamentos:f0.pagamentos.map(function(x){ if(x.pid===p.pid) return Object.assign({}, x, {componente:tipoDe(p.pid), grupoPix:grupo, transferido:tot});
      if(x.pid===o.pid) return Object.assign({}, x, {componente:tipoDe(o.pid), grupoPix:grupo, transferido:tot, juntadoA:p.pid, mesmoComp:true}); return x; })}); }); };
  // 07/12/2026 (P0, Edlaine): comprovante anexado no formulário de NOVO pagamento, sem valor, com UM pagamento já lançado sem comprovante: vai para esse pagamento (mesmo caminho do cartão; nada de pedido novo)
  var pagSemComp = function(){ return (acertoForm.pagamentos||[]).filter(function(q){ return q.pid && !q.anexo && !q.juntadoA && !q.jaPagoLink && (Number(q.valor)||0)>0; }); };
  var anexarAoPedido = function(p, an){ setAcertoForm(function(f0){ return Object.assign({}, f0, {pagamentos:f0.pagamentos.map(function(x){ return x.pid===p.pid ? Object.assign({}, x, {anexo:an}) : x; })}); }); if(kitSel) d({type:"REP_PAG", op:"comprovante", kitId:kitSel.id, pid:p.pid, anexo:an}); };
  // 10/12/2026 (Marcus: "conseguir anexar quantos comprovante for"): VÁRIOS ARQUIVOS DE UMA VEZ em todo botão de comprovante.
  // 15/12/2026 (caso Thalita): o arquivo é escolhido fora da tela, lido e guardado no servidor com nova tentativa (lib/anexar-comprovante.js). O cartão mostra "Enviando", o motivo da falha e "Tentar de novo".
  // onde = pid do pagamento (+ "+" nos comprovantes a mais) ou "novo" (formulário). fim(lista de anexos {nome, tipo, dados, tamanho}) usa vivoComp.current: o envio leva segundos e a tela pode ter mudado.
  vivoComp.current = {kitId:kitSel ? kitSel.id : "", lancForm:lancForm, pagSemComp:pagSemComp, maisExtras:function(pid, l0, kit){ maisExtras(pid, l0, kit); }, podeTrocar:function(pid, kit){ return podeTrocarNoPagamento(s.lancFin, kit, pid, ((s.dp && s.dp.pix) || []).find(function(x){ return x.pid===pid; })); }};
  var SEM_TROCA = "O financeiro já confirmou este pagamento. O comprovante não foi trocado.";   // confirmou enquanto o arquivo novo subia (16/12/2026)
  var marcaComp = function(onde, v){ setCompEnv(function(o){ var n = Object.assign({}, o); if(v) n[onde] = v; else delete n[onde]; return n; }); };
  var enviarComps = function(onde, fls, fim){ var vez = (vezComp.current[onde]||0)+1; vezComp.current[onde] = vez; marcaComp(onde, {enviando:true, n:fls.length});
    prepararComprovantes(fls, {local:EXEMPLO}).then(function(r){
      if(vezComp.current[onde]!==vez) return;   // formulário fechado ou outro arquivo escolhido no lugar
      marcaComp(onde, r.erros.length ? {erros:r.erros, fim:fim} : null);
      if(r.prontos.length) fim(r.prontos); }); };
  var anexarEm = function(onde, fim){ escolherArquivos(function(fls){ enviarComps(onde, fls, fim); }); };
  var avisoComp = function(onde){ var v = compEnv[onde]; if(!v) return null;
    if(v.enviando) return e("div",{key:"cmp"+onde, role:"status", className:"flex min-h-8 items-center justify-center px-2 text-[13px] font-semibold text-[#1D4ED8]"}, v.n>1 ? "Enviando "+v.n+" comprovantes..." : "Enviando o comprovante...");
    return e("div",{key:"cmp"+onde, role:"alert", className:"flex flex-col gap-1 p-1.5 text-[13px] text-[#B91C1C]"},
      v.erros.map(function(x, k){ return e("span",{key:k, className:"break-words"}, e("b",null, x.nome), ": "+x.msg); }),
      e("button",{type:"button", onClick:function(){ enviarComps(onde, v.erros.map(function(x){ return x.arq; }), v.fim); }, className:"h-8 w-full rounded-lg text-[13px] font-semibold ring-1 ring-[#CA8A04]", style:{background:"#FFFFFF", color:"#7A5D12"}}, "Tentar de novo")); };
  // os comprovantes a mais do pagamento (domain/comprovantes-rep.js): um REP_PAG comprovante_extra por arquivo, até o limite; o que passar avisa
  // kit = acerto em que o arquivo foi escolhido (15/12/2026): se ela abriu outro acerto durante o envio, o comprovante continua indo para o certo
  var maisExtras = function(pid, lista, kit){ var kitE = kit || (kitSel ? kitSel.id : ""); if(!kitE || !pid || !lista || !lista.length) return;
    var ja = comprovantesDoPagamento(s.lancFin, kitE, pid).filter(function(c){ return c.rep; }).length, livre = Math.max(0, MAX_EXTRAS_REP-ja);
    lista.slice(0, livre).forEach(function(an){ d({type:"REP_PAG", op:"comprovante_extra", kitId:kitE, pid:pid, anexo:an}); });
    if(lista.length>livre) window.alert("Cada pagamento aceita até "+(MAX_EXTRAS_REP+1)+" comprovantes. "+(lista.length-livre===1 ? "Um arquivo ficou de fora." : (lista.length-livre)+" arquivos ficaram de fora.")); };
  var cartaoPag = function(p){ var es = estPag(p), ehPix = p.forma==="pix"; var semPedido = !es; if(!es) es = {aguardando:true, partes:[]};   // 05/12/2026 (Marcus): sem conta (ou sem o pedido ter chegado ao financeiro) o comprovante ainda se anexa
    // extra=true: "+ Anexar mais comprovantes" (todos vão juntos ao pagamento). Senão: o primeiro arquivo é o comprovante do pagamento e os outros vão juntos (10/12/2026)
    var kitP = kitSel ? kitSel.id : "", enviandoP = !!(compEnv[p.pid] && compEnv[p.pid].enviando), enviandoMais = !!(compEnv[p.pid+"+"] && compEnv[p.pid+"+"].enviando);
    var anexar = function(extra){ anexarEm(p.pid+(extra ? "+" : ""), function(ans){
      if(extra){ vivoComp.current.maisExtras(p.pid, ans, kitP); return; }
      var an = ans[0];
      if(p.anexo && !vivoComp.current.podeTrocar(p.pid, kitP)){ window.alert(SEM_TROCA); return; }
      setAcertoForm(function(f0){ return Object.assign({}, f0, {pagamentos:f0.pagamentos.map(function(x){ return x.pid===p.pid ? Object.assign({}, x, {anexo:an}) : x; })}); });
      if(kitP) d({type:"REP_PAG", op:"comprovante", kitId:kitP, pid:p.pid, anexo:an});
      if(ans.length>1){ if(semPedido) window.alert("Este pagamento ainda não chegou ao financeiro. Entrou só o primeiro arquivo; anexe os outros quando a conta aparecer."); else vivoComp.current.maisExtras(p.pid, ans.slice(1), kitP); } }); };
    var botaoAnexo = function(rot, extra, cls, st0){ var ocup = extra ? enviandoMais : enviandoP; return e("button",{type:"button", disabled:ocup, onClick:function(){ anexar(extra); }, "aria-label":extra ? "Anexar mais comprovantes do pagamento" : rot==="Trocar" ? "Trocar o comprovante do pagamento" : "Anexar os comprovantes do pagamento", className:cls+" disabled:opacity-60", style:st0}, ocup ? "Enviando..." : rot); };
    var comps = kitSel ? comprovantesDoPagamento(s.lancFin, kitSel.id, p.pid) : [], meus = comps.filter(function(c){ return c.rep; });   // todos os arquivos do pagamento (os do Financeiro e os dela)
    var ladoAnexo = p.anexo ? e("span",{className:"flex min-h-8 flex-1 items-center justify-center text-center text-[13px] font-semibold text-[#15803D]"}, p.anexo.link ? "✓ Comprovante anexado pela Sorelly" : comps.length>1 ? "✓ "+comps.length+" comprovantes anexados" : "✓ Comprovante anexado")
      // 29/12/2026 (comprovante é da transação): arquivo já anexado pelo Financeiro ou pela Direção ao mesmo pagamento aparece aqui, sem pedir de novo
      : comps.length ? e("span",{className:"flex min-h-8 flex-1 items-center justify-center text-center text-[13px] font-semibold text-[#15803D]"}, "✓ Comprovante anexado pela Sorelly")
      : botaoAnexo("Anexar comprovante", false, "flex h-8 flex-1 cursor-pointer items-center justify-center rounded-lg px-2 text-center text-[13px] font-semibold", {background:"#C9A13B", color:"#fff"});
    var btn = "flex h-8 flex-1 cursor-pointer items-center justify-center rounded-lg px-2 text-[13px] font-semibold ring-1 ring-[#CA8A04]", est = {background:"#FFFFFF", color:"#7A5D12"};
    // 16/12/2026 (Leonardo): miniatura do arquivo que o financeiro vê, com Ver e Trocar também depois que a conta chega, até o financeiro confirmar (domain/comprovantes-rep.js). Tirar, só enquanto a conta não chega.
    var arqP = !p.anexo ? comps[0] || null : comps.filter(function(c){ return !c.rep; })[0] || {nome:p.anexo.nome, url:p.anexo.dados || p.anexo.url || ""};
    var trocaP = !!p.anexo && !p.anexo.link && !p.juntadoA && !es.pago && vivoComp.current.podeTrocar(p.pid, kitP);
    var trocarExtra = function(c){ anexarEm(p.pid+"+", function(ans){
      if(!vivoComp.current.podeTrocar(p.pid, kitP)){ window.alert(SEM_TROCA); return; }
      d({type:"REP_PAG", op:"comprovante_extra", kitId:kitP, pid:p.pid, trocar:c.url, anexo:ans[0]}); if(ans.length>1) vivoComp.current.maisExtras(p.pid, ans.slice(1), kitP); }); };
    // 10/12/2026 (Marcus, casos Vanessa e Jessica): MAIS DE UM COMPROVANTE no mesmo pagamento (Pix pago em duas vezes, comprovante em dois prints), antes ou depois da conta chegar.
    // Sem excluir nem lançar de novo; nada de pedido novo no Direcionar. Ela tira só os que ela juntou (domain/comprovantes-rep.js).
    var maisComp = p.anexo && !p.anexo.link && !p.juntadoA && kitSel && !es.pago && comps.length>0 && e("div",{className:"flex flex-col gap-1 p-1.5"},   // comps vazio = pagamento ainda fora do financeiro: o botão não teria onde guardar (10/12/2026)
      meus.map(function(c, k){ return e(LinhaComprovante,{key:"cx"+k, arq:c, rotulo:"✓ Comprovante "+(comps.indexOf(c)+1)+": "+(c.nome||"arquivo")},
        e("button",{type:"button", disabled:enviandoMais, onClick:function(){ trocarExtra(c); }, "aria-label":"Trocar o comprovante "+(comps.indexOf(c)+1), className:btn+" disabled:opacity-60", style:est}, "Trocar"),
        e("button",{type:"button", onClick:function(){ if(window.confirm("Tirar este comprovante do pagamento?")) d({type:"REP_PAG", op:"comprovante_extra", kitId:kitSel.id, pid:p.pid, tirar:c.url}); }, className:btn, style:est}, "Tirar")); }),
      meus.length<MAX_EXTRAS_REP && botaoAnexo("+ Anexar mais comprovantes", true, btn, est));
    var tira = function(){ setAcertoForm(function(f0){ return Object.assign({}, f0, {pagamentos:f0.pagamentos.map(function(x){ return x.pid===p.pid ? Object.assign({}, x, {anexo:null}) : x; })}); }); if(kitSel) d({type:"REP_PAG", op:"comprovante", kitId:kitSel.id, pid:p.pid, anexo:null}); };
    var lin = function(r, v){ return e("div",{key:r, className:"flex min-h-8 items-center justify-between gap-3 border-b border-[#C9A13B]/30 px-2 text-[13px]"}, e("span",{className:"shrink-0"}, r), e("span",{className:"min-w-0 text-right"}, v)); };
    var lk = linkDaLinha(p);
    return e("div",{key:"orienta"+p.pid, "data-pagaberto":"1", className:"box-border flex w-full min-w-0 flex-col overflow-hidden border-b border-[#C9A13B]/30 bg-[#F6EFDF] text-[13px] text-[#111827]"},
      linhaDivergente(p) && linksLivres().length>0 && e("div",{className:"flex flex-col gap-1 p-1.5"},   // o valor digitado não bate com o link pago: vale o link (26/11/2026)
        e("span",{className:"font-semibold text-[#92400E]"}, "Valor diferente do link pago"),
        linksLivres().map(function(x){ return e("button",{key:"usar"+x.id, type:"button", onClick:function(){ usarLink(x, p); }, className:btn, style:est}, "Usar o link de "+BK(x.saldo)); })),
      ehPix && !es.pago && !p.juntadoA && kitSel && outrosPixJuntar(p).length>0 && e("div",{className:"flex flex-col gap-1 p-1.5"},   // 05/12/2026 (Marcus): junta dois Pix do mesmo acerto num só, antes ou depois de receber a conta; o comprovante e a composição ficam
        outrosPixJuntar(p).map(function(o){ return e("button",{key:"jt"+o.id, type:"button", onClick:function(){ juntaPix(p, o); }, className:btn, style:est}, "Juntar com o Pix de "+BK(o.valor)); })),
      es.aguardando && e("div",{className:"flex flex-col gap-1 p-1.5"},   // 26/11/2026 (Marcus): o comprovante já pode ser anexado enquanto a conta não chega; ver, trocar e remover antes de finalizar
        e("span",null, semPedido ? "Sem conta ainda. Anexe o comprovante agora." : "Enviado ao financeiro. A conta aparecerá aqui em breve."),
        // 02/12/2026 (Lucas): enquanto a conta não chega, ela troca a forma de pagamento; o financeiro é avisado de novo
        !semPedido && !jaAcertado && kitSel && e(MenuForma,{value:p.forma, label:"Forma de pagamento", opcoes:[["pix","Pix"],["credito","Crédito"],["debito","Débito"],["link","Link Representante"]].filter(function(o){ return formas.some(function(x){ return x.k===o[0]; }); }).map(function(o){ return {k:o[0], label:o[1]}; }),
          onChange:function(k){ if(!k || k===p.forma) return; d({type:"REP_PAG", op:"forma", kitId:kitSel.id, pid:p.pid, forma:k, parcelas:p.parcelas||1, rep:l.rep});
            setAcertoForm(function(f0){ return Object.assign({}, f0, {pagamentos:f0.pagamentos.map(function(x){ return x.pid===p.pid ? Object.assign({}, x, {forma:k, parcelas:k==="credito" ? (x.parcelas||1) : 1}) : x; })}); }); }}),
        !arqP ? botaoAnexo("Anexar comprovante", false, btn, est)
          : e(LinhaComprovante,{arq:arqP, rotulo:"✓ Comprovante anexado: "+(arqP.nome||"arquivo")},
              trocaP && botaoAnexo("Trocar", false, btn, est),
              p.anexo && e("button",{type:"button", onClick:tira, className:btn, style:est}, "Remover"))),
      !es.aguardando && ehPix && [].concat.apply([], es.partes.map(function(r0){ return String(r0).split(" + "); })).map(function(rot, qi){ return e(CartaoPixConta,{key:"pxc"+p.pid+"-"+qi, rotulo:rot, pos:qi, parte:(es.itens||[]).length===es.partes.length && String(es.partes[qi]||"")===rot ? es.itens[qi] : null, kitId:kitSel ? kitSel.id : "", pid:p.pid, servidor:!!repCodDaConta() && String(p.pid||"").indexOf("dx_")!==0, valor:es.partes.length===1 && String(es.partes[0]).indexOf(" + ")<0 ? p.valor : (es.valores && es.valores.length===es.partes.length && es.partes.every(function(r1){ return String(r1).indexOf(" + ")<0; }) ? es.valores[qi] || 0 : 0), lado:qi===0 ? ladoAnexo : null}); }),   // a chave Pix da conta para ela passar à revendedora e copiar (Marcus, 04/11/2026); Pix dividido: cada conta com o seu valor (07/12/2026)
      !es.aguardando && !ehPix && e("div",{className:"box-border flex w-full min-w-0 flex-col bg-white"},
        lin("Conta", contaCurta(nomeConta(es)) || "Conta não informada"),
        lk && !p.anexo && lin("Link", "Pago em "+String(lk.pagoEm||"").slice(0, 10).split("-").reverse().slice(0, 2).join("/")+(lk.comprovante ? " · buscando o comprovante" : " · a Sorelly anexa o comprovante")),
        e("div",{className:"box-border flex w-full min-w-0 items-stretch gap-1.5 p-1.5"}, ladoAnexo)),
      !es.aguardando && arqP && arqP.url && e("div",{className:"p-1.5"}, e(LinhaComprovante,{arq:arqP, rotulo:arqP.nome||"Comprovante"}, trocaP && botaoAnexo("Trocar", false, btn, est))),
      maisComp, avisoComp(p.pid), avisoComp(p.pid+"+")); };
  var avc = useState(null), avisoConta = avc[0], setAvisoConta = avc[1], esperandoConta = useRef({});
  useEffect(function(){   // conta que estava aguardando e chegou: aviso com som no app dela
    var chegou = null;
    acertoForm.pagamentos.forEach(function(pg){ var es = estPag(pg); if(!es) return;
      if(es.aguardando) esperandoConta.current[pg.pid] = true;
      else if(esperandoConta.current[pg.pid]){ delete esperandoConta.current[pg.pid]; chegou = {valor:pg.valor, conta:nomeConta(es), pid:pg.pid}; } });
    if(chegou){ plim(); setAvisoConta(chegou); setPagAberto(chegou.pid); }
  }, [s.lancFin, acertoForm.pagamentos]);
  // Dias de atraso vêm do pré-acerto e ficam travados no acerto (02/11/2026, Marcus). Acerto já registrado mostra o que foi gravado.
  // MULTAS AUTOMÁTICAS (26/11/2026, Marcus): ao abrir o acerto o sistema calcula o atraso e as remarcações (rota /representante/multas) e já aplica no kit; a representante só confirma.
  // Zerar fica escondido atrás do toque duplo no bloco (ver blocoMultas). Sem a revendedora no atendimento interno, nada muda e o acerto segue como antes.
  var mtS = useState({}), multasAuto = mtS[0], setMultasAuto = mtS[1], meS = useState(false), multaEdita = meS[0], setMultaEdita = meS[1], toqueMulta = useRef(0), mjS = useState(""), multaJust = mjS[0], setMultaJust = mjS[1], preVolta = useRef(false);
  var codMulta = sel && sel.cod ? String(sel.cod) : "";
  useEffect(function(){ if(tela!=="calcacerto" || !kitSel || jaAcertado || !codMulta || !apiAtiva()) return; var vivo = true;
    chamar("GET", "/representante/multas?cod="+encodeURIComponent(codMulta)).then(function(j){ if(vivo) setMultasAuto(function(o){ var n = Object.assign({}, o); n[codMulta] = j || {achou:false, falhou:true}; return n; }); }).catch(function(){ if(vivo) setMultasAuto(function(o){ var n = Object.assign({}, o); n[codMulta] = {achou:false, falhou:true}; return n; }); });   // 28/11/2026: sem resposta = sem histórico automático (conferência manual), nunca multa inventada
    return function(){ vivo = false; }; }, [tela, selId]);   // eslint-disable-line react-hooks/exhaustive-deps
  var maAuto = multasAuto[codMulta] || null, paK = (kitSel && kitSel.preAcerto) || {};
  // PRÉ-ACERTO SIMPLES (05/12/2026): penalidade de atraso e de remarcação nasce como SUGESTÃO (vencimento da condicional desta revendedora + 5 dias úteis de carência). Só o que ela confirma ou edita entra na conta.
  // 07/12/2026 (diretoria: "o modelo antigo apareceu para revendedora real"): sem histórico automático (revendedora fora do atendimento interno ou leitura falhou),
  // o pré-acerto continua o SIMPLES. A sugestão de atraso usa a mesma data que o modelo antigo usava (data original salva, referência automática ou data da agenda) e o mesmo motor.
  // Continua sugestão: só entra na conta o que a representante confirmar. Enquanto a leitura não volta, nada aparece (multasCarregando).
  var penCarregando = !!codMulta && apiAtiva() && !maAuto;
  var autoPen = maAuto && maAuto.achou ? maAuto : kitSel && !penCarregando ? {achou:true, semSistema:true, referencia:paK.dataOriginal || (paK.auto && paK.auto.referencia) || (l && l.data) || "", remarcacoes:{lista:[]}} : null;
  var pen = kitSel && autoPen ? montarPenalidades({auto:autoPen, versao:versaoSel || versaoVigente(s), estadoSalvo:kitSel.penalidades}) : null;
  var novaRemarcacao = function(r){ if(!kitSel) return; d({type:"KIT_REMARCAR", id:kitSel.id, responsavel:r.responsavel, isenta:r.isenta, motivo:r.motivo, prova:r.prova, data:r.data, justificativa:"", por:(l && l.rep) || ""}); };
  var decidePen = function(id, decisao, dados){ if(!pen || !kitSel) return; var r0 = decidirPenalidade(pen.estado, id, decisao, {aplicado:dados && dados.aplicado, justificativa:dados && dados.justificativa, por:(l && l.rep) || "", em:Date.now()}); if(!r0.erro) d({type:"KIT_PENALIDADES", id:kitSel.id, estado:r0.estado, por:(l && l.rep) || ""}); };
  // 06/12/2026 (diretoria): "Não aplicar" do pré-acerto = um clique, descarta TODAS as sugestões ainda pendentes numa gravação só (sem justificativa, sem pergunta). Quem, quando e a hora ficam no histórico.
  var naoAplicaPendentes = function(){ if(!pen || !kitSel) return; var est = pen.estado, por = (l && l.rep) || "", em = Date.now();
    ((est && est.itens) || []).filter(function(x){ return x.decisao==="pendente"; }).forEach(function(x){ var r0 = decidirPenalidade(est, x.id, "naoAplicada", {aplicado:x.tipo==="atraso" ? {dias:0} : {vez:0}, justificativa:"", por:por, em:em}); if(!r0.erro) est = r0.estado; });
    if(est!==pen.estado) d({type:"KIT_PENALIDADES", id:kitSel.id, estado:est, por:por}); };
  // EXEMPLO M (07/12/2026, homologação completa): as penalidades sugeridas (remarcação + atraso) já entram confirmadas, como se a representante tivesse confirmado. Só no exemplo fictício.
  useEffect(function(){ var czP = abrirEf && abrirEf.cenario; if(!EXEMPLO || !czP || !czP.confirmaPen || !pen || !kitSel || jaAcertado) return; var est = pen.estado, em = Date.now();
    ((est && est.itens) || []).filter(function(x){ return x.decisao==="pendente"; }).forEach(function(x){ var r0 = decidirPenalidade(est, x.id, "confirmada", {justificativa:"", por:"Exemplo", em:em}); if(!r0.erro) est = r0.estado; });
    if(est!==pen.estado) d({type:"KIT_PENALIDADES", id:kitSel.id, estado:est, confirmar:true, por:"Exemplo"}); }, [pen && pen.estado, kitSel && kitSel.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  // EXEMPLO (07/12/2026): a decisão das multas vai junto com o rascunho do exemplo e volta igual depois de recarregar (no real ela já fica no kit e vai ao servidor)
  var exPenRef = useRef(false);
  useEffect(function(){ if(!EXEMPLO || exPenRef.current || !pen || !kitSel || jaAcertado) return; exPenRef.current = true; var czR = abrirEf && abrirEf.cenario;
    try{ var rg = JSON.parse(localStorage.getItem(CHAVE_RASCUNHO)||"null"), fx = rg && rg.acertoForm; if(czR && fx && rg.rev===DEMO_REV && fx.exCen===czR.id && fx.exPen && (rg.em||0) > (window.__exemploNovo||0) && Date.now()-(rg.em||0) < 12*3600*1000) d({type:"KIT_PENALIDADES", id:kitSel.id, estado:fx.exPen, por:"Exemplo"}); }catch(x){} }, [pen && pen.estado, kitSel && kitSel.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(function(){ if(!EXEMPLO || !kitSel || !kitSel.penalidades || !acertoForm.exCen || acertoForm.exPen===kitSel.penalidades) return; setAcertoForm(function(f){ return Object.assign({}, f, {exPen:kitSel.penalidades}); }); }, [kitSel && kitSel.penalidades, acertoForm.exCen]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(function(){ if(!maAuto || !maAuto.achou || !kitSel || jaAcertado || paK.confirmada || paK.editada) return;
    var cobK = vezCobravel(kitSel.remarcacoesLista||[]), isK = (kitSel.remarcacoesLista||[]).length - cobK, r0 = maAuto.remarcacoes || {};
    if(!paK.auto || (paK.atrasoDias||0)!==maAuto.atrasoDias || cobK!==(r0.cobraveis||0) || isK!==(r0.isentas||0)) d({type:"KIT_MULTAS", id:kitSel.id, atrasoDias:maAuto.atrasoDias, cobraveis:r0.cobraveis||0, isentas:r0.isentas||0, auto:{atrasoDias:maAuto.atrasoDias, cobraveis:r0.cobraveis||0, isentas:r0.isentas||0, referencia:maAuto.referencia||""}});
  }, [maAuto, kitSel && kitSel.id, paK.confirmada, paK.editada, paK.auto && 1]);   // eslint-disable-line react-hooks/exhaustive-deps
  var atrasoPre = kitSel && kitSel.preAcerto ? (kitSel.preAcerto.atrasoDias||0) : 0;
  useEffect(function(){ if(tela!=="calcacerto" || !kitSel || jaAcertado) return; if((acertoForm.atrasoDias||0)!==atrasoPre) setAcertoForm(function(f0){ return Object.assign({}, f0, {atrasoDias:atrasoPre}); }); }, [tela, atrasoPre, acertoForm.atrasoDias, selId]);
  // MULTA SOBRE O PENDENTE (04/12/2026, multas livres): vale a do kit (sincroniza); a calculadora só espelha no formulário
  // 07/12/2026 (Marcus, caso Lysie/Tayna): pagamento em "Aguardar conta" busca a conta no servidor a cada 5 s (só nesta tela, com a aba visível e só a diferença do módulo pag).
  // Antes a conta direcionada pelo Financeiro só chegava quando ela saía do app e voltava (leitura só ao abrir e ao voltar para a aba, 30/11/2026).
  var esperaConta = tela==="calcacerto" && !!kitSel && !jaAcertado && (acertoForm.pagamentos||[]).some(function(p){ if(!p || !p.pid || p.juntadoA || !((Number(p.valor)||0)>0)) return false; var es = estPag(p); return !es || es.aguardando; });
  // 19/12/2026 (Marcus, URGENTE): a conta enviada pelo Financeiro chega em até 2 s (antes 5 s); ao voltar para o app, lê na hora
  // 20/12/2026 (tempo real): o relógio próprio de 2 s saiu daqui. Enquanto há pagamento esperando a conta, a tela pede o canal do pagamento de lib/sync-modulos.js (vigiarPagamentos):
  // lê só a versão a cada 1 s (0,5 s logo depois de um envio), para com o app em segundo plano, lê na hora ao voltar e repete sozinho o pedido que não saiu por falta de sinal.
  // Também acompanha enquanto um pagamento deste acerto (Pix, link, cartão) ainda não foi confirmado pelo Financeiro: a troca de conta, a correção e a confirmação chegam sem ela sair da tela.
  // Antes a leitura parava assim que a conta chegava e o resto só vinha ao reabrir o admin das representantes.
  var esperaConfirmar = tela==="calcacerto" && !!kitSel && !jaAcertado && (acertoForm.pagamentos||[]).some(function(p){ if(!p || !p.pid || p.juntadoA || !((Number(p.valor)||0)>0)) return false; var es = estPag(p); return !!es && !es.aguardando && !es.pago; });
  useEffect(function(){ return (esperaConta || esperaConfirmar) ? vigiarPagamentos(1000) : undefined; }, [esperaConta, esperaConfirmar]);
  // 20/12/2026 (rodada do Direcionar, "anexo preso na origem"): o comprovante que está no formulário do acerto e não está no lançamento do Financeiro é reenviado QUANDO ACONTECE
  // (a conta chegou, o acerto foi aberto de novo, a leitura trouxe o pagamento sem o arquivo), e não só no Finalizar. É a mesma ação de anexar: não cria pedido nem pede novo pagamento,
  // e a tela mostra "Comprovante enviado ao financeiro". Um reenvio automático por arquivo (domain/anexo-nao-enviado.js): arquivo recusado pelo servidor não entra em laço.
  var compReenviado = useRef({});
  useEffect(function(){
    if(tela!=="calcacerto" || !kitSel || EXEMPLO) return;
    anexosParaReenviar(acertoForm.pagamentos, estPag, compReenviado.current, kitSel.id, {lf:(s.lancFin||[]).find(function(x){ return x && x.id===idPedidoRep(kitSel.id); }), dpDe:function(pid){ return ((s.dp && s.dp.pix) || []).find(function(x){ return x.pid===pid; }); }}).forEach(function(x){
      compReenviado.current[x.pid] = x.marca;
      d({type:"REP_PAG", op:"comprovante", kitId:kitSel.id, pid:x.pid, anexo:x.anexo}); });
  }, [s.lancFin, acertoForm.pagamentos, tela, kitSel && kitSel.id]);
  var multaKitTxt = JSON.stringify((kitSel && kitSel.multaEdit) || null);
  useEffect(function(){ if(tela!=="calcacerto" || !kitSel || jaAcertado) return; if(JSON.stringify(acertoForm.multaEdit || null)!==multaKitTxt) setAcertoForm(function(f0){ return Object.assign({}, f0, {multaEdit:JSON.parse(multaKitTxt)}); }); }, [tela, multaKitTxt, acertoForm.multaEdit, selId]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(function(){ if(!avisoConta) return; var tm = setTimeout(function(){ setAvisoConta(null); }, 12000); return function(){ clearTimeout(tm); }; }, [avisoConta]);
  // LINK DE PAGAMENTO NO ACERTO (26/11/2026, Leonardo: "a representante não tem que anexar o comprovante"; "o importante é o link: tem comprovante e foi pago, não pode ter divergência").
  // O valor vem SEMPRE do link (servidor: /api/representante/links, com o saldo de cada link). Três caminhos:
  //  1. Link pago até ontem entra sozinho como "✓ pago por link", com o comprovante do setor de links (mesma regra do Atendimento Sorelly: cobre até o que falta; o resto fica para o próximo acerto).
  //  2. "+ Lançar pagamento → Link" mostra os links pagos para ela tocar, sem digitar valor. Linha "Link" digitada com o MESMO valor de um link é ligada a ele e recebe o comprovante sozinha.
  //  3. Linha "Link" digitada com valor DIFERENTE: o cartão avisa e oferece "Usar o link de R$ X" (troca a linha pela do link). Enquanto houver linha assim, o sistema não lança link sozinho (não duplica).
  // 08/12/2026 (Marcus, cadastro oficial): as máquinas vêm do cadastro DELA (Link de pagamento › vínculos, rota /api/representante/maquininhas). null = ainda não carregou (nada muda).
  var smq = useState(null), maqCad = smq[0], setMaqCad = smq[1], repMaq = l && l.rep ? l.rep : "";
  useEffect(function(){ if(!repMaq || !apiAtiva()) return undefined; var vivo = true; chamar("GET", "/representante/maquininhas?rep="+encodeURIComponent(repMaq)).then(function(r){ if(vivo && r && Array.isArray(r.maquininhas)) setMaqCad(r); }, function(){}); return function(){ vivo = false; }; }, [repMaq]);
  var lkPg = useLinksPagos(tela==="calcacerto" && kitSel && !jaAcertado && apiAtiva() ? sel.rev : "", codDm), lkBaixando = useRef({});
  var linkDaLinha = function(pg){ return pg.linkSolId ? lkPg.links.find(function(x){ return x.id===pg.linkSolId; }) || null : null; };
  var linksLivres = function(lista){ var ja = {}; (lista || acertoForm.pagamentos).forEach(function(q){ if(q.linkSolId) ja[q.linkSolId] = 1; }); return lkPg.links.filter(function(x){ return !ja[x.id] && !x.acertoId && x.saldo>0.009; }); };
  var contaDoLinkRep = function(x){ var lista = formaDe("link").descricoes || [], dsc = x.cnpjId ? lista.find(function(c){ return String(c).replace(/\s+/g, " ").endsWith(" - "+x.cnpjId); }) : null; return dsc || (lista.length===1 ? lista[0] : (x.meio || "LINK")); };
  var linhaDoLink = function(x, valor){ return Object.assign({forma:"link", descricao:contaDoLinkRep(x), parcelas:x.parcelas || 1, bandeira:x.bandeira || "", data:String(x.pagoEm || "").slice(0, 10) || isoDia(new Date()), valor:valor,
    anexo:x.comprovante ? {nome:x.comprovante.nome, tipo:x.comprovante.mime, link:x.id} : null, linkSolId:x.id, jaPagoLink:true}, x.sobra ? {creditoLink:true} : {}); };
  // 23/12/2026 (Leonardo; caso Estefani, rep. Francieli): SOBRA DE LINK = CRÉDITO. A cliente pagou a mais no link e o setor de links registrou só o valor usado no acerto:
  // a diferença aparece aqui como "crédito" para descontar neste acerto (não é dinheiro). A linha continua ligada ao link de origem (linkSolId), com o comprovante dele.
  var sobrasLivres = function(){ return linksLivres().filter(function(x){ return x.sobra; }); };
  var diaMes = function(v){ return String(v || "").slice(0, 10).split("-").reverse().slice(0, 2).join("/"); };
  // põe o link no acerto (no lugar de "trocar", se vier): valor = saldo do link, até o que falta pagar
  var usarLink = function(x, trocar){
    var resto = acertoForm.pagamentos.filter(function(q){ return q!==trocar; }), falta = Math.max(0, Math.round(((dv.restanteAcerto||0)+(trocar ? Number(trocar.valor)||0 : 0))*100)/100), valor = Math.min(x.saldo, falta);
    if(!(valor>0.009)) return;
    var novos = resto.concat([linhaDoLink(x, valor)]);
    if(trocar && trocar.pid && kitSel) d({type:"REP_PAG", op:"remover", kitId:kitSel.id, pid:trocar.pid, ctx:ctxPed(novos)}); else if(kitSel) d({type:"REP_PAG", op:"ctx", kitId:kitSel.id, ctx:ctxPed(novos)});
    setAcertoForm(Object.assign({}, acertoForm, {pagamentos:novos}));
  };
  var linhaDivergente = function(pg){ return pg.forma==="link" && pg.pid && !pg.linkSolId; };
  useEffect(function(){
    if(!kitSel || jaAcertado || !lkPg.links.length) return;
    // 0. link de acerto anterior (10/12/2026, caso Maria Vitoria): a linha que entrou sozinha antes desta correção sai do acerto (o servidor marca anterior:true)
    var velhas = acertoForm.pagamentos.filter(function(q){ var x = q.jaPagoLink && linkDaLinha(q); return !!(x && x.anterior); });
    if(velhas.length){ var fica = acertoForm.pagamentos.filter(function(q){ return velhas.indexOf(q)<0; }), comPid = velhas.filter(function(q){ return q.pid; });
      if(comPid.length) comPid.forEach(function(q){ d({type:"REP_PAG", op:"remover", kitId:kitSel.id, pid:q.pid, ctx:ctxPed(fica)}); }); else d({type:"REP_PAG", op:"ctx", kitId:kitSel.id, ctx:ctxPed(fica)});
      setAcertoForm(Object.assign({}, acertoForm, {pagamentos:fica})); return; }
    var liga = linksDosPagamentos(lkPg.links, acertoForm.pagamentos);
    if(Object.keys(liga).length){ setAcertoForm(function(f0){ return Object.assign({}, f0, {pagamentos:f0.pagamentos.map(function(x){ var y = x.pid && liga[x.pid]; return y && !x.linkSolId ? Object.assign({}, x, {linkSolId:y.id}) : x; })}); }); return; }
    // 1. link pago até ontem entra sozinho (um por vez; não entra se ela já digitou uma linha Link sem link, para não duplicar)
    var auto = dv.previaBase && (dv.restanteAcerto||0)>0.009 && !acertoForm.pagamentos.some(linhaDivergente) ? linksLivres().find(function(x){ return x.usavel; }) : null;
    if(auto){ usarLink(auto); return; }
    // comprovante anexado depois no setor de links: a linha do link já lançada recebe a marca
    if(acertoForm.pagamentos.some(function(q){ var x = q.jaPagoLink && !q.anexo && linkDaLinha(q); return x && x.comprovante; })) setAcertoForm(function(f0){ return Object.assign({}, f0, {pagamentos:f0.pagamentos.map(function(q){ var x = q.jaPagoLink && !q.anexo && linkDaLinha(q); return x && x.comprovante ? Object.assign({}, q, {anexo:{nome:x.comprovante.nome, tipo:x.comprovante.mime, link:x.id}}) : q; })}); });
    acertoForm.pagamentos.forEach(function(pg){
      var x = linkDaLinha(pg), es = estPag(pg); if(!x || !x.comprovante || pg.anexo || !es || es.aguardando || Date.now()-(lkBaixando.current[pg.pid]||0)<60000) return;   // falhou: tenta de novo depois de 1 minuto
      lkBaixando.current[pg.pid] = Date.now(); var kid = kitSel.id;
      comprovanteDoLink(sel.rev, x.id).then(function(an){
        setAcertoForm(function(f0){ return Object.assign({}, f0, {pagamentos:f0.pagamentos.map(function(z){ return z.pid===pg.pid && !z.anexo ? Object.assign({}, z, {anexo:an}) : z; })}); });
        d({type:"REP_PAG", op:"comprovante", kitId:kid, pid:pg.pid, anexo:an});
      }, function(){ lkBaixando.current[pg.pid] = Date.now(); });
    });
  }, [lkPg.versao, acertoForm.pagamentos, s.lancFin, kitSel && kitSel.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  var abriuRef = useRef(null);
  useEffect(function(){ if(!EXEMPLO) return; var lg = s.listagens.find(function(x){ return x.rep===l.rep && !x.fechada; }) || s.listagens.find(function(x){ return x.rep===l.rep; });
    if(!lg){ d({type:"CRIAR_LISTAGEM", rep:l.rep, destino:"Curitiba", horario:"10:00"}); return; }
    if(!s.kits.some(function(k){ return k.lid===lg.id && k.rev===DEMO_REV; })) d({type:"ADD_KIT", lid:lg.id, rev:DEMO_REV, bairro:"Curitiba", vendas:(p.vendasExemplo || [9800, 10400, 9100]), cod:"999999", vendasAnt:(p.vendasExemplo ? [p.vendasExemplo[1], p.vendasExemplo[2], p.vendasExemplo[3]] : undefined), fone:"41900000000", tipoKit:"acerto_kit", porApp:true, hora:null}); }, [EXEMPLO, s.listagens.length, s.kits.length]);
  useEffect(function(){ if(!EXEMPLO || !sel || sel.rev!==DEMO_REV || !kitSel || jaAcertado || pendAbrir || acertoForm.vendaBruta!=null || abriuRef.current==="ex:"+sel.id) return; abriuRef.current = "ex:"+sel.id; setPendAbrir("exemplo"); }, [EXEMPLO, selId, kitSel && kitSel.id, acertoForm.vendaBruta]);
  useEffect(function(){ if(!p.abrir || abriuRef.current===p.abrir.n) return; var alvo = cart.find(function(r){ return r.rev===p.abrir.rev && r.hoje; }); if(!alvo) return; abriuRef.current = p.abrir.n; setSel(alvo.id);
    if(p.abrir.destino==="kitnovo") setTela("entregakit"); else if(p.abrir.destino==="reposicao"){ setTela("reposicao"); } else setPendAbrir(p.abrir.n); }, [p.abrir && p.abrir.n, cart.length]);   // atalhos da aba Apps: Acerto completo, Kit novo e Reposição
  useEffect(function(){
    if(!pendAbrir || !abrirEf || !kitSel || !sel || sel.rev!==abrirEf.rev || !versaoBaseSel) return;
    var cz = abrirEf.cenario;   // 02/11/2026 (Marcus): opção "Acerto completo" da aba Apps: um acerto 100% preenchido para visualizar
    var iguais = !cz || (condicionaisRev.length===cz.conds.length && cz.conds.every(function(c){ return condicionaisRev.some(function(x){ return x.numero===c.n && x.pecas===c.p; }); }));
    if(!iguais){ d({type:"REV_COND_DEFINIR", rev:sel.rev, lista:cz.conds.map(function(c){ return {numero:c.n, pecas:c.p, manual:true}; })}); return; }   // exemplo: a revendedora fica com exatamente estas condicionais; roda de novo quando entrarem
    var conds = cz ? cz.conds.map(function(c){ return c.n; }) : condicionaisRev.slice(0,2).map(function(c){ return c.numero; }), hoje = isoDia(new Date());
    var conta = function(form){ return derivarAcerto({dividaSoExplicita:true, versaoBase:versaoBaseSel, modalidade:modalidadeKit, especial:especialSel, vez:vezAtual, form:form, condicionais:condicionaisRev, autoPecas:true, novaChanceUsada:novaChanceUsada(s.acertosConsignado, sel.rev), dividaAnterior:totalDividaAnterior(s.acertosConsignado, sel.rev)}); };
    if(cz) conta = function(form){ return derivarAcerto({dividaSoExplicita:true, versaoBase:versaoBaseSel, modalidade:modalidadeKit, especial:especialSel, vez:1, form:form, condicionais:condicionaisRev, autoPecas:true, novaChanceUsada:novaChanceUsada(s.acertosConsignado, sel.rev), dividaAnterior:cz.dividaAnterior||0}); };   // exemplo: já conta com 1 multa de remarcação
    if(cz && cz.v2) conta = function(form){ return derivarAcerto({dividaSoExplicita:true, versaoBase:versaoBaseSel, modalidade:modalidadeKit, especial:especialSel, vez:cz.multas ? cz.multas.cobraveis : 0, form:form, condicionais:condicionaisRev, autoPecas:true, novaChanceUsada:novaChanceUsada(s.acertosConsignado, sel.rev), dividaAnterior:cz.dividaAnterior||0}); };   // simulação v2 (30/11/2026): multas só no cenário D
    var base = Object.assign({}, FORM_ACERTO_VAZIO, {vendaBruta:cz ? cz.venda : 3000, condicionaisSelecionadas:conds}, cz && cz.v2 && kitSel.vendasAnt ? {vendasAnteriores:[kitSel.vendasAnt[2]||null, kitSel.vendasAnt[1]||null, kitSel.vendasAnt[0]||null]} : {});   // a média das vendas entra já na conta que define as peças do próximo mês
    var valor = conta(base).previaBase ? conta(base).previaBase.valorDevido : 0;
    var comPag = Object.assign({}, base, {pagamentos:[{forma:"pix", descricao:"PIX - POINT", parcelas:1, data:hoje, valor:cz ? cz.pago : valor, anexo:null}]});
    var d1 = conta(comPag), brindes = [];
    if(cz && cz.brindes) brindes = cz.brindes.map(function(b){ return {cat:b.cat, codigo:b.codigo, valor:b.valor, origem:b.origem||"antiga"}; });   // exemplo: brindes lançados do jeito que o Marcus passou
    else {
      if(d1.libN>0) brindes.push({cat:"normal", codigo:"N1287", valor:d1.libN, origem:"nova"});
      if(d1.libS>0) brindes.push({cat:"bb", codigo:"BB0001", valor:d1.libS, origem:"nova"});
    }
    if(cz && cz.v2){   // SIMULAÇÃO COMPLETA (30/11/2026, Marcus): peças, devolução bipada, garantias, trocas, brindes, materiais e pagamentos já preenchidos; os TOTAIS saem do motor, nunca são digitados
      var arr2 = function(x){ return Math.round(x*100)/100; }, ontem2 = isoDia(new Date(Date.now()-86400000)), descLink2 = (formaDe("link").descricoes||[])[0] || "LINK - SICREDI - SERENITY - 59";
      var listaV2 = function(pg){ var fixos = 400+350+150+300, ft = pg>=900 ? 1 : pg/fixos, vl = pg>=900 ? [400, arr2(350+Math.min(0, pg-fixos)), 150, Math.max(0, arr2(pg-fixos)), 300] : [arr2(400*ft), arr2(350*ft), arr2(150*ft), 0, arr2(pg-arr2(400*ft)-arr2(350*ft)-arr2(150*ft))]; return [{forma:"pix", descricao:"", pid:"dx_"+(cz.pix||"b")+kitSel.id, parcelas:1, data:hoje, valor:vl[0], anexo:cz.pix==="a" ? null : {nome:"comprovante-pix.svg", tipo:"image/svg+xml", dados:compDemo("Pix", vl[0]), tamanho:0}},
        {forma:"credito", descricao:"CRÉDITO - CIELO - P", parcelas:3, data:hoje, valor:vl[1], anexo:{nome:"comprovante-cartao.jpg", tipo:"image/jpeg", dados:null, tamanho:0}},
        {forma:"debito", descricao:(formaDe("debito").descricoes||[])[0] || "DÉBITO", parcelas:1, data:hoje, valor:vl[2], anexo:{nome:"comprovante-debito.jpg", tipo:"image/jpeg", dados:null, tamanho:0}},
        {forma:"dinheiro", descricao:(formaDe("dinheiro").descricoes||[])[0] || "Dinheiro", parcelas:1, data:hoje, valor:vl[3], anexo:null},
        {forma:"link", descricao:descLink2, parcelas:1, data:ontem2, valor:vl[4], anexo:null, jaPagoLink:true}].filter(function(x){ return x.valor>0; }); };   // Pix 400 · crédito 3x 350 · débito 150 · link 300 · dinheiro = o que falta para fechar o total do motor
      var fimV = Object.assign({}, base, {garantia:cz.garantia, atrasoDias:cz.multas ? cz.multas.atrasoDias : 0, brindes:brindes, trocas:cz.trocas, pecasVendidas:cz.vendidas, devolucaoBip:cz.devolucao, materiaisValor:cz.devolucao.resumo.materiais});
      var dvV = conta(Object.assign({}, fimV, {pagamentos:listaV2(1320)})), totV = dvV.totalAPagar;
      comPag = Object.assign({}, fimV, {pagamentos:listaV2(Math.max(900, arr2(cz.pendencia ? dvV.baseAcerto-cz.pendencia : totV)))});
      if(cz.pagList){ var pxE = function(q, n, v, an, ex){ return Object.assign({forma:"pix", descricao:"", pid:"dx_"+q+kitSel.id+n, parcelas:1, data:hoje, valor:v, anexo:an ? {nome:"comprovante-pix.svg", tipo:"image/svg+xml", dados:compDemo("Pix", v), tamanho:0} : null}, ex||{}); };
        // E (30/11/2026): DUAS operações. Dívida anterior R$ 150 quitada por Pix confirmado (parte "divida"); acerto atual com Pix 200 pago, link 250 pago e Pix 100 aguardando confirmação; duas SOLICITAÇÕES de Pix (conta recebida e aguardando conta) fora do total.
        comPag = Object.assign({}, comPag, {pagamentos:[pxE("c", "1", 150, true, {divida:150}), pxE("c", "2", 200, true, {divida:0}), {forma:"link", descricao:descLink2, parcelas:1, data:ontem2, valor:250, anexo:null, jaPagoLink:true, divida:0}, pxE("b", "3", 100, true, {divida:0}), pxE("b", "4", 80, false, {solicitacao:true}), pxE("a", "5", 50, false, {solicitacao:true})]}); }
      if(cz.pagDivida){ comPag = Object.assign({}, comPag, {pagamentos:comPag.pagamentos.concat(cz.pagDivida.map(function(v, n){ return n===0 ? {forma:"pix", descricao:"", pid:"dx_c"+kitSel.id+"dv"+n, parcelas:1, data:hoje, valor:v, divida:v, anexo:{nome:"comprovante-pix.svg", tipo:"image/svg+xml", dados:compDemo("Pix", v), tamanho:0}}
        : {forma:"dinheiro", descricao:(formaDe("dinheiro").descricoes||[])[0] || "Dinheiro", parcelas:1, data:hoje, valor:v, divida:v, anexo:null}; }))}); }   // M (07/12/2026): a dívida anterior tem os pagamentos dela (Pix confirmado + dinheiro), separados do acerto
      if(cz.extra){ comPag = Object.assign({}, comPag, {pagamentos:comPag.pagamentos.map(function(q){ return q.forma==="dinheiro" ? Object.assign({}, q, {valor:arr2(q.valor+cz.extra)}) : q; })}); }
      d1 = conta(comPag);   // B: a pendência de R$ 50,00 é do ACERTO (joias), que é o que decide brinde e novo kit
      if(cz.negocia && d1.faltaAtual>0.009){ var pf = d1.faltaAtual, p1 = arr2(pf/2), dia = function(n){ return isoDia(new Date(Date.now()+n*86400000)); }; comPag = Object.assign({}, comPag, {acordoParcelas:[{data:dia(15), valor:p1}, {data:dia(30), valor:arr2(pf-p1)}], acordoSalvo:true}); }   // B: negociação fictícia já preenchida (2 parcelas que fecham o que falta do acerto)
      cz.garantias.forEach(function(g){ if(!creditosDaRevendedora(s, sel.rev).some(function(c){ return c.cod===g.cod; })) d({type:"GR", op:"credito_add", revendedora:sel.rev, cod:g.cod, valor:g.valor, obs:g.obs, origem:"Garantias", por:"Garantias"}); });
    }
    else if(cz){   // exemplo Acerto completo (03/11/2026, Marcus): 4 formas de pagamento (link já pago, Pix, crédito em 3x e dinheiro), faltando R$ 200,00 para lançar um pagamento
      var arred = function(x){ return Math.round(x*100)/100; };
      var listaPag = function(pg){ var ontem = isoDia(new Date(Date.now()-86400000)), lk = arred(pg*.22), lh = arred(pg*.12), px = arred(pg*.15), px2 = arred(pg*.10), px3 = arred(pg*.06), cr = arred(pg*.20), db = arred(pg*.08), dn = arred(pg-lk-lh-px-px2-px3-cr-db);   // 26/11/2026 (Marcus): exemplo de 135 peças vendidas, 2 links (1 pago ontem e 1 pago hoje), 3 Pix, crédito, débito e dinheiro
        var descLink = (formaDe("link").descricoes||[])[0] || "LINK - SICREDI - SERENITY - 59";
        return [{forma:"link", descricao:descLink, parcelas:1, data:ontem, valor:lk, anexo:null, jaPagoLink:true},
          {forma:"link", descricao:descLink, parcelas:1, data:hoje, valor:lh, anexo:null, jaPagoLink:true},
          {forma:"pix", descricao:"", pid:"dx_a"+kitSel.id, parcelas:1, data:hoje, valor:px, anexo:null},
          {forma:"pix", descricao:"", pid:"dx_b"+kitSel.id, parcelas:1, data:hoje, valor:px2, anexo:{nome:"comprovante-pix-2.svg", tipo:"image/svg+xml", dados:compDemo("Pix", px2), tamanho:0}},
          {forma:"pix", descricao:"", pid:"dx_c"+kitSel.id, parcelas:1, data:hoje, valor:px3, anexo:{nome:"comprovante-pix-3.svg", tipo:"image/svg+xml", dados:compDemo("Pix", px3), tamanho:0}},
          {forma:"credito", descricao:"CRÉDITO - CIELO - P", parcelas:3, data:hoje, valor:cr, anexo:{nome:"comprovante-cartao.jpg", tipo:"image/jpeg", dados:null, tamanho:0}},
          {forma:"debito", descricao:(formaDe("debito").descricoes||[])[0] || "DÉBITO", parcelas:1, data:hoje, valor:db, anexo:{nome:"comprovante-debito.jpg", tipo:"image/jpeg", dados:null, tamanho:0}},
          {forma:"dinheiro", descricao:(formaDe("dinheiro").descricoes||[])[0] || "Dinheiro", parcelas:1, data:hoje, valor:dn, anexo:null}]; };
      var fimF = Object.assign({}, base, {garantia:cz.garantia||0, atrasoDias:9, brindes:brindes, trocas:cz.trocas||[], pecasVendidas:cz.vendidas}), pagoF = valor;
      var devidoF = conta(Object.assign({}, fimF, {pagamentos:listaPag(valor)})).previaBase;   // 26/11/2026 (Marcus): a conta é sempre automática (comissão da tabela, atraso, remarcação, crédito, trocas); só o quanto ela pagou é do exemplo: falta 3% do valor devido
      pagoF = devidoF ? arred(devidoF.valorDevido*(1-(cz.pendentePct||0)/100)) : valor;
      comPag = Object.assign({}, fimF, {pagamentos:listaPag(pagoF)}); d1 = conta(comPag); }
    if(cz && cz.v2){ if(!cz.multas) d({type:"KIT_PRE_ACERTO", id:kitSel.id, atrasoDias:0, origem:"automatico", por:"Exemplo"}); }   // sem multas: pré-acerto já confirmado; com multas (D) fica pendente para conferir/editar
    else if(cz){ if(!(kitSel.remarcacoesLista||[]).length) d({type:"KIT_REMARCAR", id:kitSel.id, isenta:false, motivo:""}); if(!kitSel.preAcerto || kitSel.preAcerto.atrasoDias!==9) d({type:"KIT_PRE_ACERTO", id:kitSel.id, atrasoDias:9}); }   // exemplo Acerto completo: pré-acerto já preenchido com 1 multa e 9 dias de atraso (02/11/2026, Marcus)
    // exemplo (28/11/2026): os Pix NÃO viram pedido no Financeiro; a tela simula o estado deles (estPag)
    var prox = []; if(cz && cz.v2){ for(var q2=0; q2<Math.min(cz.proxCodigos.length, d1.pecasProx ? d1.pecasProx.liberadas : 0); q2++) prox.push(cz.proxCodigos[q2]); } else for(var q=0; q<Math.min(3, d1.pecasProx ? d1.pecasProx.liberadas : 0); q++) prox.push("P"+(2001+q));
    var exGuard = null; if(EXEMPLO && cz){ try{ var rg = JSON.parse(localStorage.getItem(CHAVE_RASCUNHO)||"null"); if(rg && rg.rev===DEMO_REV && rg.acertoForm && rg.acertoForm.exCen===cz.id && (rg.em||0) > (window.__exemploNovo||0) && rg.acertoForm.vendaBruta!=null && Date.now()-(rg.em||0) < 12*3600*1000) exGuard = rg; }catch(x){} }   // 07/12/2026: exemplo editado volta igual depois de recarregar (só no aparelho, nada vai ao servidor)
    if(exGuard){ setAcertoForm(Object.assign({}, FORM_ACERTO_VAZIO, exGuard.acertoForm)); setRegEscolha(null); setBrindeIn(exGuard.brindeIn || BRINDE_IN_VAZIO); setLancAberto(false); setNegociarAberto(false); setBlocoAberto(0); setTela("calcacerto"); setPendAbrir(null); return; }
    setAcertoForm(cz && cz.limpa ? Object.assign({}, FORM_ACERTO_VAZIO, {condicionaisSelecionadas:conds}) : Object.assign({}, comPag, {pagamentos:comPag.pagamentos.concat(pagamentosDoPedido(s.lancFin, kitSel.id, s).filter(function(x){ return !comPag.pagamentos.some(function(y){ return y.pid===x.pid; }); })), garantia:0, garantiaConf:!!(cz && cz.garantiaConf), exCen:EXEMPLO && cz ? cz.id : undefined, pecasVendidas:cz ? cz.vendidas : null, brindes:brindes, pecasProxCodigos:prox, devolucaoBip:cz && cz.v2 ? cz.devolucao : comPag.devolucaoBip, atrasoDias:cz && cz.v2 ? (cz.multas ? cz.multas.atrasoDias : 0) : comPag.atrasoDias, materiaisValor:cz && cz.v2 ? cz.devolucao.resumo.materiais : cz && cz.materiais ? Math.round(cz.materiais.reduce(function(t0, m){ return t0+m.valor*m.qtd; }, 0)*100)/100 : (comPag.materiaisValor||0)}));
    setRegEscolha(null); setBrindeIn(BRINDE_IN_VAZIO); setLancAberto(false); setNegociarAberto(false); setBlocoAberto(0); setTela("calcacerto"); setPendAbrir(null);
  }, [pendAbrir, selId, condicionaisRev.length]);
  useEffect(function(){ garAplicRef.current = chaveGar;
    if(acertoForm.garantiaConf===true){ var gu = garUsarDe(acertoForm); if(!jaAcertado && credGarantia>0 && acertoForm.garantia!==gu) setAcertoForm(function(f0){ return Object.assign({}, f0, {garantia:gu}); }); }   // confirmado: vale o total disponível ou o valor parcial digitado (15/12/2026)
    else if(!jaAcertado && acertoForm.garantia!==0) setAcertoForm(function(f0){ return Object.assign({}, f0, {garantia:0}); });   // não confirmado: nada abate da venda
  }, [credGarantia, selId, tela, acertoForm.garantiaConf, acertoForm.garantiaParcial]); // eslint-disable-line react-hooks/exhaustive-deps
  // 04/12/2026: acerto que já estava contaminado antes da correção (rascunho sem dono): as condicionais marcadas não são de nenhuma condicional aberta desta revendedora → limpa e avisa
  // 23/12/2026: também limpa o rascunho velho (parado há mais de 7 dias) com condicional já fechada na DevMaster (rota /api/representante/condicionais)
  useEffect(function(){ if(!sel || !kitSel || jaAcertado || !condicionaisRev.length || !condsDeOutra(acertoForm, condicionaisRev)) return;
    setAcertoForm(Object.assign({}, FORM_ACERTO_VAZIO)); setBrindeIn(BRINDE_IN_VAZIO);
    d({type:"AVISO", txt:"O acerto aberto era de condicionais que não estão mais abertas para esta revendedora e foi limpo. Faça o acerto de "+sel.rev+" do começo.", tom:"alerta"}); }, [selId, condicionaisRev.map(function(c){ return c.numero; }).join(",")]);   // eslint-disable-line react-hooks/exhaustive-deps
  // 17/12/2026 (Marcus: "tudo que começa com MU ou MP não pode somar na comissão do acerto"): bipagem de devolução gravada antes da regra da flanela (16/12/2026)
  // trazia MP/MU nas vendidas. Acerto ainda aberto: o material sai da venda (e da comissão) e passa para os materiais cobrados à parte. Acerto finalizado fica como foi gravado.
  useEffect(function(){ if(jaAcertado) return; var bip = acertoForm.devolucaoBip, cx = resumoSemMaterialNaVenda(bip && bip.resumo); if(!cx) return;
    setAcertoForm(function(f){ var b0 = f.devolucaoBip, c0 = resumoSemMaterialNaVenda(b0 && b0.resumo); if(!c0) return f;
      var vb = f.vendaBruta==null ? f.vendaBruta : Math.max(0, Math.round(((Number(f.vendaBruta)||0)-c0.movido)*100)/100);
      return Object.assign({}, f, {devolucaoBip:Object.assign({}, b0, {resumo:c0.resumo}), vendaBruta:vb, materiaisValor:c0.resumo.materiais}); }); }, [acertoForm.devolucaoBip, jaAcertado]);   // eslint-disable-line react-hooks/exhaustive-deps
  // 24/12/2026 (Leonardo, Luzia: "condicional antiga que já foi fechada na DevMaster nem deveria aparecer"): marcada que a DevMaster não devolve mais (fechou antes deste acerto) sai da seleção sozinha,
  // como se a representante desmarcasse; a bipagem deixa de contar. A fechada DURANTE o acerto a rota continua devolvendo (regra de 07/12/2026). Nenhuma aberta marcada = o efeito acima limpa o acerto inteiro.
  useEffect(function(){ if(!kitSel || jaAcertado || !condFresca || condFresca.kit!==kitSel.id) return;
    var marc = acertoForm.condicionaisSelecionadas||[], ok = function(n){ return condFresca.nums.indexOf(String(n))>=0; }, fora = marc.filter(function(n){ return !ok(n); });
    if(!fora.length || fora.length===marc.length) return;
    setAcertoForm(function(f){ return Object.assign({}, f, {condicionaisSelecionadas:(f.condicionaisSelecionadas||[]).filter(ok)}); }); }, [condFresca, kitSel && kitSel.id, jaAcertado, (acertoForm.condicionaisSelecionadas||[]).join(",")]);   // eslint-disable-line react-hooks/exhaustive-deps
  var autoSelRef = useRef({});   // 30/11/2026 (Marcus): todas as condicionais elegíveis já nascem selecionadas; roda uma vez por acerto e nunca desfaz escolha da representante
  useEffect(function(){ if(!kitSel || jaAcertado || !condicionaisRev.length || autoSelRef.current[kitSel.id]) return; autoSelRef.current[kitSel.id] = true;
    var prox = condProximoCiclo(condicionaisRev);   // 04/12/2026: a condicional do kit novo (já emitida, devolução no próximo ciclo) NÃO nasce marcada
    setAcertoForm(function(f){ return (f.condicionaisSelecionadas||[]).length || (f.devolucaoBip && Object.keys(f.devolucaoBip.lidos||{}).length) ? f : Object.assign({}, f, {condicionaisSelecionadas:condicionaisRev.filter(function(c){ return !prox[c.numero]; }).map(function(c){ return c.numero; })}); }); }, [kitSel && kitSel.id, condicionaisRev.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  var toggleCondicional = function(numero){ var o = acertoForm.condicionaisSelecionadas.slice(), i = o.indexOf(numero);
    if(i>=0) o.splice(i,1); else o.push(numero); setAcertoForm(Object.assign({}, acertoForm, {condicionaisSelecionadas:o})); };
  var expositoresRev = sel ? ((s.perfisRev[sel.rev]||{}).expositores || []) : [];
  var condAbertasFicam = condicionaisRev.filter(function(c){ return acertoForm.condicionaisSelecionadas.indexOf(c.numero)<0; });
  var expFicam = expositoresRev.filter(function(x){ return (acertoForm.expositoresMarcados||[]).indexOf(x.id)<0; });
  var kitNovoSugerido = kitSel ? sugerido(sel.vendas, s.cfg) : null;
  // Acordeão da Calculadora de acertos: aparece direto dentro da tela da revendedora (não é uma tela separada).
  var BR2 = BR;
  // PADRÃO CLARO (30/11/2026, Marcus): Fechamento, Resumo e Próximo kit com o mesmo desenho da calculadora e da bipagem: cabeçalho preto #101010 com título dourado, tabelas brancas com borda #DCC99A e barra bege #F0E7D0.
  var cabecaClara = function(titulo, onVoltar, nome, kitNum){ var kn = kitNum!==undefined ? kitNum : (kitSel ? kitSel.id : null);   // kitNum: número de outro acerto (histórico) ou null = sem número
    return e("div",{className:"sticky -top-2 z-20 !-mx-2 !mb-1 !flex !flex-col !gap-1 !rounded-none !bg-[#EFF0F2] !px-2 !pb-1 !pt-2 !text-[#171717] !shadow-none"},
    e("div",{className:"flex flex-col gap-0.5 rounded-lg bg-[#101010] px-3 py-1.5"},
      e("div",{className:"flex items-center gap-2"},
        e("button",{onClick:onVoltar, "aria-label":"Voltar", className:"grid size-8 shrink-0 place-items-center text-[#E5C66D]"}, e(Icon,{n:"chevron", s:15, className:"rotate-180"})),
        e("b",{className:"min-w-0 flex-1 text-[13px] font-bold uppercase leading-tight tracking-[.18em] text-[#E5C66D]"}, titulo),
        kn && e(NumeroAcerto,{chaves:[kn], className:"pr-1"})),   // 07/12/2026: número do acerto também no resumo, no fechamento e na entrega do próximo kit
      nome && e("p",{className:"truncate pl-10 text-[15px] font-semibold text-[#FFFFFF]"}, nome))); };
  // tabela compacta: cab = [coluna1, coluna2] (opcional); linhas = [rótulo, valor, classeDaCor, forte]; linha falsa (null/false) é ignorada
  var tabClara = function(titulo, cab, linhas){ var ls = linhas.filter(Boolean);
    return e("div",{className:"overflow-hidden rounded-lg border border-[#DCC99A] bg-white"},
      titulo && e("p",{className:"flex min-h-8 items-center border-b border-[#DCC99A] bg-[#F0E7D0] px-2 text-[13px] font-semibold text-[#806421]"}, titulo),
      e("table",{className:"w-full table-fixed border-collapse text-[12px] leading-[16px] tabular-nums"},
        cab && e("thead",null, e("tr",{className:"bg-[#F0E7D0] text-[11px] font-semibold text-[#806421]"}, e("th",{className:"border border-[#DCC99A] px-2 py-1 text-left"}, cab[0]), e("th",{className:"border border-[#DCC99A] px-2 py-1 text-right"}, cab[1]))),
        e("tbody",null, ls.map(function(l, i){ return e("tr",{key:i, className:l[3] ? "bg-[#F5F1E6] font-semibold" : ""},
          e("td",{className:"min-h-7 border border-[#DCC99A] px-2 py-1 align-middle "+(l[3] ? "text-[13px] text-[#171717]" : "text-[#171717]")}, l[0]),
          e("td",{className:(l[4] ? "break-words " : "whitespace-nowrap ")+"border border-[#DCC99A] px-2 py-1 text-right align-middle "+(l[3] ? "text-[13px] font-semibold " : "font-medium ")+(l[2]||"text-[#171717]")}, l[1])); })))); };
  var BT_OURO2 = "min-h-[44px] w-full rounded-lg bg-[#C9A13B] text-[13px] font-semibold text-[#101010] disabled:opacity-40", BT_BORDA2 = "min-h-[40px] w-full rounded-lg border border-[#DCC99A] bg-white text-[12px] font-medium text-[#806421] disabled:opacity-40";
  var avisoErro = function(txt){ return e("p",{role:"alert", className:"rounded-lg border border-[#B91C1C]/40 bg-[#FBEAEA] px-2 py-1.5 text-[12px] font-medium text-[#B91C1C]"}, txt); };
  var avisoClaro = function(txt, ok){ return e("p",{className:"rounded-lg border px-2 py-1.5 text-[12px] font-medium "+(ok ? "border-[#16803D]/40 bg-[#EAF5ED] text-[#16803D]" : "border-[#DCC99A] bg-[#F5F1E6] text-[#806421]")}, txt); };
  // REABRIR ACERTO (05/12/2026): botão com confirmação, na tela do acerto gravado e no resumo. Só aparece quando o servidor aceita reabrir (sem pagamento, dívida abatida ou conferência da empresa).
  var blocoReabrir = !podeReabrir ? null : reabrindo && reabrindo.est==="enviando" ? avisoClaro("Reabrindo o acerto...", false)
    : confReabrir ? e("div",{key:"rbc", className:"flex flex-col gap-1.5"}, avisoClaro("Reabrir o acerto? Ele volta para edição e só vale de novo quando você finalizar.", false),
        e("div",{className:"grid grid-cols-2 gap-2"}, e("button",{type:"button", onClick:function(){ setConfReabrir(false); }, className:BT_BORDA2}, "Não"), e("button",{type:"button", onClick:reabrirAcerto, className:BT_OURO2}, "Sim, reabrir")))
    : e("div",{key:"rbb", className:"flex flex-col gap-1.5"}, reabrindo && reabrindo.est==="erro" && avisoErro(reabrindo.msg), avisoClaro("Edição disponível por mais "+minReabrir+(minReabrir===1 ? " minuto." : " minutos."), false),
        e("button",{type:"button", onClick:function(){ setConfReabrir(true); }, className:BT_BORDA2}, "Reabrir acerto"));

  var checkOk = e("span",{className:"grid size-6 shrink-0 place-items-center rounded-full bg-[#CA8A0426] text-[#CA8A04]"}, e(Icon,{n:"check", s:13}));
  var badgeTxt = function(txt, cor){ return ["#374151","#64748B"].indexOf(cor)>=0 ? e("span",{"aria-label":"Pendente", className:"size-6 shrink-0 rounded-full ring-1 ring-white/25"}) : checkOk; };   // 02/11/2026 (Marcus): nada escrito nas abas, só o check; pendente = círculo vazio
  // Ao abrir um bloco, ele SOBE até o topo, logo abaixo do cabeçalho fixo (02/11/2026, Marcus): os blocos de cima saem de vista e a tela vai subindo sozinha.
  var subirBloco = function(el){ try{
    var c = el.parentElement; while(c && !/(auto|scroll)/.test(getComputedStyle(c).overflowY)) c = c.parentElement;
    if(!c) return;
    var h = document.getElementById("hdr-calc"), baixoCab = h ? h.getBoundingClientRect().bottom : c.getBoundingClientRect().top, er = el.getBoundingClientRect();
    c.scrollTo({top:c.scrollTop + (er.top - baixoCab) - 8, behavior:"smooth"});
  }catch(x){} };
  var fechaMultas = function(){ setBlocoAberto(null); setTimeout(function(){ var el = document.querySelector('[data-bloco="1"]'); if(el) subirBloco(el); }, 90); };   // 05/12/2026: recolhe o bloco de multas e deixa a linha dele visível (não fica atrás do topo fixo)
  var blocoAcordeao = function(idx, icone, cor, titulo, subtitulo, status, conteudo, linha2){   // linha2 (07/12/2026): segunda linha pequena sob o título (ex.: penalidade do brinde)
    var aberto = blocoAberto===idx;
    return e("div",{key:idx, "data-bloco":idx, className:"overflow-hidden rounded-xl bg-[#1C1C1E]"},
      e("button",{onClick:function(ev){ if(travaExcedente && (idx===5 || idx===6 || idx===7)){ irPagar(); return; } var alvo = ev.currentTarget.parentElement; setBlocoAberto(aberto?null:idx); if(!aberto) setTimeout(function(){ subirBloco(alvo); }, 90); }, className:"flex w-full items-center gap-2 px-3 py-1.5 text-left"},
        e("span",{className:"grid size-7 shrink-0 place-items-center rounded-lg", style:{background:"#CA8A0426", color:"#CA8A04"}}, e(Icon,{n:icone, s:15})),   // 02/11/2026 (Marcus): todos os blocos na mesma cor neutra do Condicionais
        e("div",{className:"min-w-0 flex-1"}, e("b",{className:"block text-[14px]"}, titulo), linha2 && e("span",{className:"block text-[11px] font-normal leading-4 text-[#D6B25E]"}, linha2)),   // sem minitexto embaixo do título (02/11/2026), exceto a penalidade do brinde (07/12/2026)
        status,
        e(Icon,{n: aberto?"chevrondown":"chevron", s:15, className:"text-[#8E8E93]"})),
      aberto && e("div",{className:"flex flex-col gap-1.5 border-t border-white/5 p-1"+(jaAcertado ? " pointer-events-none select-text" : "")}, conteudo));
  };
  var gerais = versaoSel ? versaoSel.gerais : {};
  var campo = "h-9 rounded-lg bg-black/50 px-2 text-[13px] text-white outline-none ring-1 ring-white/10";
  var campoGrande = "h-11 w-full rounded-xl bg-black/50 px-3 text-left text-[15px] font-semibold text-white outline-none ring-1 ring-white/10";
  var kitNovoMin = dv.kitNovoMin, pctPagoAcerto = dv.pctPagoAcerto, kitNovoLiberado = dv.kitNovoLiberado, pagamentoParcial = dv.pagamentoParcial;
  var tetoFalta = dv.tetoFalta, faixaMinBrinde = dv.faixaMinBrinde, brindeBloqueio = dv.brindeBloqueio, brindeLiberado = dv.brindeLiberado,
    libN = dv.libN, libS = dv.libS, confBrinde = dv.confBrinde, excedenteBrinde = dv.excedenteBrinde, totalAPagar = dv.totalAPagar, restanteTotal = dv.restanteAcerto;   // 30/11/2026: "falta" do ACERTO ATUAL (a dívida anterior tem a conta dela)
  // 29/12/2026 (Thalita, caso Juliana Francisca Florentino): com valor pendente o excedente do brinde não existe (semExcedenteComPendencia), então o "falta" de antes do pagamento vinha sem ele.
  // O valor sugerido (R$ 304,40) pagava o acerto, o excedente (R$ 16,00) aparecia só depois e o Pix ficava R$ 16,00 abaixo do total. Agora a sugestão já é o valor que QUITA o acerto, com o excedente.
  var sugQuita = function(r){ r = Math.round((Number(r)||0)*100)/100; if(!(r>0.009)) return null;
    for(var i = 0; i<3; i++){ var ddQ = derivarForm(Object.assign({}, formBase, {pagamentos:acertoForm.pagamentos.concat([{forma:"pix", valor:r, data:"", divida:0}])})), faltaQ = Number(ddQ.restanteAcerto)||0;
      if(!(faltaQ>0.009)) break; r = Math.round((r+faltaQ)*100)/100; }
    return r; };
  var irPagar = function(){ pidLanc.current = null; setLancForm(Object.assign({}, LANC_VAZIO, {valor:sugQuita(restanteTotal)})); setLancAberto(true); setBlocoAberto(3); };   // volta aos pagamentos com o valor da diferença já preenchido
  // 06/12/2026 (Marcus): a tolerância de fechamento vigente (até R$ 10,00, domain/tolerancia-acerto.js, só com pagamento lançado e dentro da vigência) também vale aqui: resto de até R$ 10,00 não trava o acerto por diferença de brinde
  var tolFech = hojeIso()>=TOLERANCIA_ACERTO.inicio && hojeIso()<=TOLERANCIA_ACERTO.fim && (acertoForm.pagamentos||[]).some(function(q){ return (Number(q.valor)||0)>0; }) ? TOLERANCIA_ACERTO.limiteCent/100 : 0;
  // brindeAcimaDoPago: brinde acima do direito de AGORA (pagamento parcial) só fecha com o acerto quitado, sem tolerância: assim o acerto gravado sempre tem direito cheio ou brinde dentro do direito (Consolidado igual à calculadora)
  var travaExcedente = (excedenteBrinde>0.009 && restanteTotal>tolFech+0.009) || (!!dv.brindeAcimaDoPago && restanteTotal>0.009);   // brinde acima do liberado: a diferença precisa ser paga antes de seguir (Marcus, 03/11/2026). 07/12/2026: com pagamento parcial, o que falta é o acerto (o direito volta ao quitar)
  // MULTAS CONFERIDAS ANTES DE FINALIZAR (Marcus, 28/11/2026). Com histórico no sistema (maAuto.achou): a representante confirma o cálculo. Sem histórico: ela preenche o pré-acerto (fatos, não percentuais).
  // Enquanto a consulta não volta (multasCarregando) nada é pedido. Sem conferência, o acerto não fecha.
  var multasCarregando = tela==="calcacerto" && !!codMulta && apiAtiva() && !maAuto;
  var multasConferidas = maAuto && maAuto.achou ? !!paK.confirmada : !!paK.conferido;
  var travaPre = !!(dv.novas && kitSel && !jaAcertado && !multasCarregando && !multasConferidas);
  // SIMULAÇÃO (30/11/2026): nos cenários de pagamento integral, quando as multas são confirmadas o total muda; o DINHEIRO cobre a diferença uma vez só (o motor define o total, nunca a tela)
  var ajPagRef = useRef(null), difPag = Math.round((dv.restanteAcertoBruto||0)*100)/100;   // 07/12/2026: só o ACERTO ATUAL (a dívida anterior se paga no bloco dela, nunca pelo dinheiro do acerto)
  useEffect(function(){ var cz2 = abrirEf && abrirEf.cenario; if(!EXEMPLO || !cz2 || !cz2.v2 || cz2.pendencia || cz2.pagList || cz2.extra || !kitSel || travaPre || multasCarregando || tela!=="calcacerto" || !acertoForm.pagamentos.length) return;
    if(Math.abs(difPag)<=0.009) return;
    var ix = acertoForm.pagamentos.findIndex(function(x){ return x.forma==="dinheiro" && !(Number(x.divida)>0); }); if(ix<0) return;
    var atual = acertoForm.pagamentos[ix].valor, ult = ajPagRef.current, mesmo = ult && ult.id===kitSel.id;
    if(mesmo && Math.abs(atual-ult.valor)>0.009 && Math.abs(atual-ult.base)>0.009) return;   // 07/12/2026: o exemplo acompanha o total (multa confirmada, garantia) até a pessoa mexer no dinheiro; Restaurar volta ao valor de base
    var novo = Math.round((atual+difPag)*100)/100; if(!(novo>=0)) return;
    ajPagRef.current = {id:kitSel.id, valor:novo, base:mesmo ? ult.base : atual};
    setAcertoForm(function(f){ return Object.assign({}, f, {pagamentos:f.pagamentos.map(function(x, j){ return j===ix ? Object.assign({}, x, {valor:novo}) : x; })}); }); }, [travaPre, multasCarregando, tela, kitSel && kitSel.id, acertoForm.pagamentos.length, difPag]);   // eslint-disable-line react-hooks/exhaustive-deps
  var travaBrinde = !!dv.brindeSemDireito, avisoBrinde = dv.brindeAviso ? dv.brindeAviso.texto : "";
  var aguardaPagBrinde = travaBrinde && !!(brindeBloqueio && brindeBloqueio.aguardando) && !(confBrinde && confBrinde.excedente>0.009);   // 11/12/2026: sem pagamento lançado o brinde só espera o pagamento; a pendência do Finalizar diz isso, não "sem direito"   // 28/11/2026 (Marcus): a escolha antes do pagamento é provisória; sem direito, o acerto não fecha com o brinde escolhido
  // COBRANÇAS DO ACERTO, UMA A UMA (28/11/2026, Marcus): tudo que soma ao valor do acerto aparece com nome e valor na calculadora, na assinatura e no resumo. A soma fecha sempre no total a pagar (dv.totalAPagar).
  var matItens = cenDemo && cenDemo.materiais ? cenDemo.materiais : (((acertoForm.devolucaoBip||{}).resumo||{}).materiaisItens) || [];   // materiais (MP e MU) não devolvidos, item a item: vêm da bipagem das peças que voltaram
  var cobrancasLinhas = !previaAcerto ? [] : [["tx","Taxa de deslocamento", previaAcerto.taxaDeslocamento||0], ["exn", dv.brindeSeparado ? "Brinde Normal a mais" : "Brinde a mais", dv.excedenteNormal||0], ["exb","Brinde BB a mais", dv.excedenteSelect||0], ["ka","Kit apoio bolsinhas", dv.kitApoio.valor||0],
    ["tg","Tags riscadas ("+(acertoForm.tagsDanificadas||0)+")", dv.tagsValor||0], ["mt","Materiais não devolvidos", dv.materiaisValor||0], ["mu","Multas", dv.multasSoma||0]].filter(function(x){ return x[2]>0.009; });
  // 27/11/2026 (Marcus): um campo só; o código decide a categoria (começa com BB = Select, o resto = Normal).
  var codigoCompleto = function(c){ return /[0-9]{4,}/.test(c||"") || !!(pecasCondAtivas && pecasCondAtivas[normalizarCodigo(c)]); };   // 06/12/2026 (Marcus): código que EXISTE nas condicionais da revendedora vale sempre, com qualquer formato (CL125L, menos de 4 números, letra no fim)   // só busca o preço com pelo menos 4 números (Marcus, 27/11/2026); 02/12/2026: o código pode terminar com letra (CL2723J)
  var catDe = function(c){ return /^BB/i.test(c||"") ? "bb" : "normal"; };
  var lancarBrinde = function(codNovo, origemNova){
    var f0 = brindeIn.normal, f = Object.assign({}, f0, {codigo:codNovo || f0.codigo}), cat = catDe(f.codigo);
    var pc = pecasCondAtivas && pecasCondAtivas[normalizarCodigo(f.codigo)];
    var nJa = acertoForm.brindes.filter(function(b){ return normalizarCodigo(b.codigo)===normalizarCodigo(f.codigo); }).length;   // unidade seguinte do mesmo código: a origem (kit antigo ou novo) é a da condicional daquela unidade
    f.origem = pc ? ((pc.origens||[])[nJa] || pc.origem) : null;
    var val = pc && pc.valor>0 ? pc.valor : f.valor;
    if(!(codigoBrindeValido(cat, f.codigo) && codigoCompleto(f.codigo) && pc && val>0 && f.origem)) return;
    var o = {}; o.normal = {codigo:"", valor:null, origem:f.origem};
    setBrilhoBrinde(normalizarCodigo(f.codigo)); setTimeout(function(){ setBrilhoBrinde(""); }, 1800);
    setAcertoForm(Object.assign({}, acertoForm, {brindes:acertoForm.brindes.concat([{cat:cat, codigo:normalizarCodigo(f.codigo), valor:val, origem:f.origem}])}));
    setBrindeIn(Object.assign({}, brindeIn, o));
  };
  // Código da peça digitado no brinde: o preço vem sozinho da DevMaster (26/11/2026, Marcus). Sem preço ou sem ligação: a representante digita o valor, como antes.
  // 27/11/2026 (Marcus): o brinde só aceita código de peça das condicionais ATIVAS da revendedora (DevMaster), nunca código solto; o valor vem da própria condicional.
  var exS = useState(-1), exclBrinde = exS[0], setExclBrinde = exS[1];
  var poS = useState(false), pedeOrigem = poS[0], setPedeOrigem = poS[1];
  var bgS = useState(""), brilhoBrinde = bgS[0], setBrilhoBrinde = bgS[1];
  var abS = useState(null), avisoBipB = abS[0], setAvisoBipB = abS[1], apS = useState(null), avisoBipP = apS[0], setAvisoBipP = apS[1];   // resultado da última leitura da câmera: brindes e peças do próximo mês
  var ppS = useState({}), precoProx = ppS[0], setPrecoProx = ppS[1], codsProx = (acertoForm.pecasProxCodigos||[]).slice().sort().join(",");
  useEffect(function(){ var falta = Array.from(new Set((acertoForm.pecasProxCodigos||[]).map(function(c){ return normalizarCodigo(c); }))).filter(function(c){ return !(c in precoProx) && !(pecasCondAtivas && pecasCondAtivas[c] && pecasCondAtivas[c].valor>0); });
    if(!falta.length || !apiAtiva()) return; var vivo = true;
    chamar("GET", "/precos-pecas?codigos="+encodeURIComponent(falta.join(","))).then(function(r){ if(!vivo || !r || !r.itens) return; setPrecoProx(function(o){ var n = Object.assign({}, o); falta.forEach(function(c){ n[c] = r.itens[c] && r.itens[c].preco>0 ? r.itens[c].preco : 0; }); return n; }); }).catch(function(){});
    return function(){ vivo = false; }; }, [codsProx]);
  var pxRef = React.useRef(0); pxRef.current = (acertoForm.pecasProxCodigos||[]).length;
  // 14/12/2026 (Leonardo, "às vezes bipa 2x a mesma peça"): peça já lançada (brinde) ou já na lista do próximo mês pergunta "Essa peça já foi bipada" antes de contar de novo.
  var repB = useRepetida(), repP = useRepetida(), pxCods = React.useRef([]); pxCods.current = (acertoForm.pecasProxCodigos||[]).slice();
  var bipBrindeRef = React.useRef(null), bipProxRef = React.useRef(null);
  var csS = useState(null), pecasCondAtivas = csS[0], setPecasCondAtivas = csS[1], revCodBrinde = String((kitSel && kitSel.codRev) || (sel && sel.cod) || "");
  var precoPecaProx = function(k){ var pc = pecasCondAtivas && pecasCondAtivas[k]; return pc && pc.valor>0 ? pc.valor : (precoProx[k]>0 ? precoProx[k] : 0); };   // 07/12/2026: o mesmo preço da tabela Peças do próximo mês, gravado no acerto para o resumo do WhatsApp
  // 03/12/2026 (Mayara, 45 min num acerto): uma falha da DevMaster ao abrir o acerto deixava os brindes travados em "Condicionais não carregadas" até recarregar o app. Agora tenta de novo sozinho (3 s, 6 s, 12 s...) e a cada bipe enquanto não carregar.
  var ctS = useState(0), condTent = ctS[0], setCondTent = ctS[1], condCarregando = useRef(false);
  useEffect(function(){
    if(!revCodBrinde || !apiAtiva()){ setPecasCondAtivas(null); return; }
    var vivo = true, espera = null; condCarregando.current = true;
    chamar("GET", "/representante/condicionais?cod="+encodeURIComponent(revCodBrinde)+(kitSel ? "&kit="+encodeURIComponent(kitSel.id) : "")).then(function(r){
      condCarregando.current = false;
      if(!vivo) return; var m = {};
      indexar(r.condicionais);
      var conds = r.condicionais||[], maisNova = conds.reduce(function(t,c){ return String(c.emissao||"")>t ? String(c.emissao||"") : t; }, "");   // origem automática (Marcus, 27/11/2026): com 2 ou mais condicionais abertas, a mais recente é o kit novo; as outras são o kit antigo
      conds.forEach(function(c){ var org = conds.length>1 && String(c.emissao||"")===maisNova ? "nova" : "antiga"; (c.grupos||[]).forEach(function(g){ (g.itens||[]).forEach(function(i){ var k = normalizarCodigo(i.codigo); if(!k) return; var q = Math.max(1, Number(i.qtd)||1);
        if(!m[k]) m[k] = {valor:Number(i.valor)||0, desc:i.desc||"", qtd:0, origem:org, origens:[]};   // 28/11/2026: o mesmo código pode vir em duas linhas ou em duas condicionais: a quantidade soma e cada unidade guarda a sua origem
        m[k].qtd += q; for(var u = 0; u<q; u++) m[k].origens.push(org); }); }); });
      setPecasCondAtivas(m);
    }).catch(function(){ condCarregando.current = false; if(!vivo) return; setPecasCondAtivas(null);
      if(condTent<8) espera = setTimeout(function(){ if(vivo) setCondTent(function(n){ return n+1; }); }, Math.min(30000, 3000*Math.pow(2, condTent))); });
    return function(){ vivo = false; condCarregando.current = false; clearTimeout(espera); };
  }, [revCodBrinde, condTent]);   // eslint-disable-line react-hooks/exhaustive-deps
  var recarregarCond = function(){ if(!pecasCondAtivas && !condCarregando.current && revCodBrinde && apiAtiva()) setCondTent(function(n){ return n+1; }); };
  // Situação da peça na condicional (Marcus, 27/11/2026): Brinde (já lançada), Troca, Vendida (não voltou na conferência da devolução) ou Liberada.
  var situacaoPeca = function(k){
    var kk = normalizarCodigo(k);
    // 28/11/2026: código com 2 ou mais unidades nas condicionais só deixa de estar liberado quando TODAS as unidades já foram usadas (brinde ou troca).
    var tot = (pecasCondAtivas && pecasCondAtivas[kk] && pecasCondAtivas[kk].qtd) || 1;
    var nB = (acertoForm.brindes||[]).filter(function(b){ return normalizarCodigo(b.codigo)===kk; }).length, nT = (acertoForm.trocas||[]).filter(function(t){ return normalizarCodigo(t.antigaCod)===kk || normalizarCodigo(t.novaCod)===kk; }).length;
    if(nB+nT<tot) return "Liberada";
    return nB ? "Brinde" : nT ? "Troca" : "Liberada";
  };
  var buscaPrecoBrinde = function(cat, codigo){
    if(!codigoBrindeValido(catDe(codigo), codigo) || !(codigoCompleto(codigo) || normalizarCodigo(codigo).length>=5)) return;   // 06/12/2026: código curto ou com letra no fim também busca o preço no cadastro
    var cod = normalizarCodigo(codigo);
    if(pecasCondAtivas){ var pc = pecasCondAtivas[cod]; if(pc && pc.valor>0){ setBrindeIn(function(b){ if(normalizarCodigo((b.normal||{}).codigo)!==cod) return b; var o = {}; o.normal = Object.assign({}, b.normal, {valor:pc.valor}); return Object.assign({}, b, o); }); return; } }
    if(!apiAtiva()) return;
    chamar("GET", "/precos-pecas?codigos="+encodeURIComponent(cod)).then(function(r){ var p = r && r.itens && r.itens[cod];
      if(!p || !(p.preco>0)) return;
      setBrindeIn(function(b){ if(normalizarCodigo((b.normal||{}).codigo)!==cod) return b; var o = {}; o.normal = Object.assign({}, b.normal, {valor:p.preco, doCadastro:true}); return Object.assign({}, b, o); });   // 06/12/2026: preço do cadastro oficial trava o campo do lançamento manual
    }).catch(function(){});
  };
  // Brindes no mesmo desenho do bloco Condicionais (02/11/2026, Marcus): linhas, total logo abaixo, "Falta lançar" na última linha; formulário atrás de "+ Brinde".
  // BIPAGEM DOS BRINDES PELA CÂMERA (28/11/2026, Marcus): mesma câmera das peças que voltaram (mobile/bip-comum.js). A etiqueta lida vira código comercial.
  // A categoria (Normal ou BB) vem do próprio código da peça, nunca de quem bipa: código normal não entra como BB e os saldos não se misturam.
  // Só lança peça das condicionais ativas e ainda liberada (mesmas travas do lançamento digitado). Não mexe na conferência das peças que voltaram.
  var NAO_ACHEI = "Código não localizado no cadastro";
  var bipBrinde = function(lido, forcar){
    if(jaAcertado || (!forcar && repB.aberta())) return;   // pergunta "já foi bipada" aberta: a câmera não lança nada até ela responder
    var c0 = String(lido||"").trim().toUpperCase().replace(/\s+/g, ""); if(!c0) return;
    var sei = conhecido(c0), cod = normalizarCodigo(sei && sei.codigo ? sei.codigo : c0), pc = pecasCondAtivas && pecasCondAtivas[cod];
    if(!pc){ bipeErro();
      if(!pecasCondAtivas){ recarregarCond(); setAvisoBipB({tipo:"buscando", codigo:cod, texto:"Carregando as condicionais da revendedora. Bipe de novo em alguns segundos"}); return; }
      if(/^\d{4,}$/.test(c0) && !sei){ setAvisoBipB({tipo:"buscando", codigo:c0, texto:"Identificando a peça"}); identificar(c0).then(function(r){ setAvisoBipB(r && r.codigo ? {tipo:"fora", codigo:r.codigo, texto:"Peça fora das condicionais ativas"} : {tipo:"nao", codigo:c0, texto:NAO_ACHEI}); }); return; }
      setAvisoBipB(sei && sei.nao ? {tipo:"nao", codigo:c0, texto:NAO_ACHEI} : {tipo:"fora", codigo:cod, texto: pecasCondAtivas ? "Peça fora das condicionais ativas" : "Condicionais da revendedora não carregadas"}); return; }
    var sit = situacaoPeca(cod), catB = catDe(cod);
    if(sit!=="Liberada"){ bipeErro(); setAvisoBipB({tipo:"repetida", codigo:cod, texto:pc.qtd>1 ? "As "+pc.qtd+" unidades já foram lançadas" : "Peça já lançada como "+sit.toLowerCase()}); return; }
    if(!(codigoBrindeValido(catB, cod) && codigoCompleto(cod) && pc.valor>0 && pc.origem)){ bipeErro(); setAvisoBipB({tipo:"fora", codigo:cod, texto:materialNaoBrinde(cod) ? AVISO_MATERIAL_BRINDE : "Essa peça não pode ser brinde"}); return; }
    var nU = (acertoForm.brindes||[]).filter(function(b){ return normalizarCodigo(b.codigo)===cod; }).length+(acertoForm.trocas||[]).filter(function(t){ return normalizarCodigo(t.antigaCod)===cod || normalizarCodigo(t.novaCod)===cod; }).length+1;
    if(nU>1 && !forcar){ repB.pedir({codigo:cod, valor:pc.valor, texto:"Já lançada "+(nU-1)+" de "+pc.qtd+". Se for outra peça igual, toque em Bipar mesmo assim.", aoSim:function(){ bipBrindeRef.current(lido, true); }}); return; }
    bipeOk(); lancarBrinde(cod); setAvisoBipB({tipo:"ok", codigo:cod, valor:pc.valor, texto:(catB==="bb" ? "Brinde BB (Select)" : "Brinde Normal")+(pc.qtd>1 ? " · "+nU+" de "+pc.qtd : "")});
  };
  // PEÇAS DO PRÓXIMO MÊS PELA CÂMERA (28/11/2026, Marcus): mesma câmera. Nunca passa da quantidade liberada pelo motor (dv.pecasProx.liberadas).
  // Não são brinde nem venda deste acerto: só entram em pecasProxCodigos.
  var bipProx = function(lido, forcar){
    if(jaAcertado || (!forcar && repP.aberta())) return;
    var c0 = String(lido||"").trim().toUpperCase().replace(/\s+/g, ""), lib = dv.pecasProx ? dv.pecasProx.liberadas : 0; if(!c0) return;
    var entra = function(cod){
      if(pxRef.current>=lib){ bipeErro(); setAvisoBipP({tipo:"limite", codigo:cod, texto:"Limite de "+lib+" peça(s) atingido"}); return; }
      if(!codigoPecaValido(cod)){ bipeErro(); setAvisoBipP({tipo:"nao", codigo:cod, texto:"Código de peça inválido"}); return; }
      var ja = pxCods.current.filter(function(x){ return normalizarCodigo(x)===cod; }).length;
      if(ja && !forcar){ if(!repP.aberta()) repP.pedir({codigo:cod, texto:"Ela já está na lista do próximo mês"+(ja>1 ? " ("+ja+" vezes)" : "")+". Se for outra peça igual, toque em Bipar mesmo assim.", aoSim:function(){ bipProxRef.current(lido, true); }}); return; }
      pxRef.current++; pxCods.current = pxCods.current.concat([cod]); bipeOk();
      setAcertoForm(function(f){ var l = f.pecasProxCodigos||[]; return l.length>=lib ? f : Object.assign({}, f, {pecasProxCodigos:l.concat([cod])}); });
      setAvisoBipP({tipo:"ok", codigo:cod, texto:"Peça "+pxRef.current+" de "+lib});
    };
    if(!/^\d{4,}$/.test(c0)){ entra(normalizarCodigo(c0)); return; }
    var sei = conhecido(c0);
    if(sei){ if(sei.codigo) entra(normalizarCodigo(sei.codigo)); else { bipeErro(); setAvisoBipP({tipo:"nao", codigo:c0, texto:NAO_ACHEI}); } return; }
    setAvisoBipP({tipo:"buscando", codigo:c0, texto:"Identificando a peça"});
    identificar(c0).then(function(r){ if(r && r.codigo) entra(normalizarCodigo(r.codigo)); else { bipeErro(); setAvisoBipP({tipo:"nao", codigo:c0, texto:NAO_ACHEI}); } });
  };
  bipBrindeRef.current = bipBrinde; bipProxRef.current = bipProx;
  var blocoBrindesNovo = function(){
    var itens = acertoForm.brindes.map(function(b,i){ return {b:b, i:i}; });
    var f = brindeIn.normal, cat = catDe(f.codigo), codOk = codigoBrindeValido(cat, f.codigo) && codigoCompleto(f.codigo), naCond = !codOk || (!!pecasCondAtivas && !!pecasCondAtivas[normalizarCodigo(f.codigo)]), situ = codOk && naCond ? situacaoPeca(f.codigo) : "";
    var digitado = normalizarCodigo(f.codigo), sugestoes = (pecasCondAtivas && digitado.length>=1) ? Object.keys(pecasCondAtivas).filter(function(k){ return k.indexOf(digitado)===0 && !materialNaoBrinde(k); }).slice(0,30) : [], avisoMat = /^(MP|MU)/.test(digitado) && sugestoes.length===0, semResultado = !avisoMat && !!pecasCondAtivas && digitado.length>=1 && sugestoes.length===0;   // 09/12/2026 (Marcus): rifa, material de apoio e bolsinha (MP/MU) não aparecem nem entram como brinde
    var setF = function(patch){ var o = {}; o.normal = Object.assign({}, f, patch); setBrindeIn(Object.assign({}, brindeIn, o)); };
    var cats = [["normal","Normal",libN,confBrinde.lancadoNormal,dv.excedenteNormal||0], ["bb","BB (Select)",libS,confBrinde.lancadoSelect,dv.excedenteSelect||0]].map(function(g){ return {k:g[0], nome:g[1], dir:g[2], sel:g[3], efet:g[4], nom:g[3]-g[2]}; });
    var exMot = function(c){ return c.k==="bb" ? (dv.excedenteSelect||0) : (dv.excedenteNormal||0); };   // 30/11/2026: Restante e Excedente vêm do motor (conferirBrindes), nunca de conta feita na tela
    var bipar = function(){ if(!f.codigo) return; marcarDigitado("brindes"); bipBrinde(f.codigo); setF({codigo:"", valor:null}); };
    return e("div",{key:"bnovo", className:"flex flex-col gap-1.5"},
      !jaAcertado && e(CameraBipagem,{aoLer:bipBrinde, altura:130, onde:"brindes"}),
      e(AvisoBip,{aviso:avisoBipB}),
      e(ModalRepetida,{r:repB}),
      !jaAcertado && e("div",{className:"relative grid grid-cols-[minmax(0,1fr)_auto] gap-1.5"},
        e("input",{value:f.codigo, placeholder:"Código da peça", autoCapitalize:"characters", "aria-label":"Código da peça", onChange:function(ev){ var novoCod = limitarCodigo(ev.target.value); setF({codigo:novoCod, valor:null, doCadastro:false}); buscaPrecoBrinde(cat, novoCod); }, onKeyDown:function(ev){ if(ev.key==="Enter") bipar(); },
          className:"h-8 min-w-0 rounded-lg border border-[#C9A13B] bg-white px-2 text-[13px] text-[#111827] outline-none placeholder:text-[13px] placeholder:normal-case placeholder:text-[#7A5D12] uppercase"}),
        e("button",{type:"button", disabled:!f.codigo, onClick:bipar, className:"h-8 cursor-pointer rounded-lg px-4 text-[13px] font-bold disabled:opacity-40 "+BR2, style:{background:"#C9A13B"}}, "Bipar"),
        sugestoes.length>0 && e("div",{className:"absolute inset-x-0 top-full z-30 mt-1 flex max-h-[216px] flex-col overflow-y-auto rounded-lg border-2 border-[#C9A13B] bg-white shadow-2xl"}, sugestoes.map(function(k){ var pc = pecasCondAtivas[k], st = situacaoPeca(k), livre = st==="Liberada";
          return e("button",{key:"sg"+k, type:"button", onClick:function(){ if(livre) lancarBrinde(k); }, className:"grid min-h-9 cursor-pointer grid-cols-[1fr_1fr_1fr] items-center gap-2 border-b border-[#E5E7EB] bg-white px-2 text-[13px] last:border-b-0 hover:bg-[#FEF3C7]"}, e("b",{className:"text-left text-[#111827]"}, k), e("span",{className:"text-center text-[#111827]"}, BK(pc.valor)), e("b",{className:"text-right "+(livre ? "text-[#15803D]" : "text-[#B45309]")}, st)); }))),
      !jaAcertado && avisoMat && e("p",{className:"text-[11px] font-semibold text-[#B91C1C]"}, AVISO_MATERIAL_BRINDE),
      !jaAcertado && semResultado && e("p",{className:"text-[11px] font-semibold text-[#B91C1C]"}, "Nenhuma peça das condicionais ativas começa com "+digitado+"."),
      !jaAcertado && codOk && !naCond && e("p",{className:"text-[11px] font-semibold text-[#B91C1C]"}, pecasCondAtivas ? "Peça fora das condicionais ativas." : "Carregando as condicionais da revendedora..."),
      // LANÇAMENTO MANUAL (06/12/2026, Marcus): peça válida que não está nas condicionais ativas pode entrar à mão, com a marca "CONFERIR" (pendência de conferência). Nada é criado no estoque.
      // 06/12/2026 (diretoria): SÓ código que existe no catálogo oficial (preço vindo de /precos-pecas, f.doCadastro). Peça inexistente ou valor digitado à mão não entra até a exceção ser alinhada.
      !jaAcertado && !!pecasCondAtivas && !!f.doCadastro && f.valor>0 && codigoBrindeValido(cat, f.codigo) && digitado.length>=4 && !pecasCondAtivas[digitado] && situacaoPeca(digitado)!=="Troca" && e("div",{className:"grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 rounded-lg border border-[#C9A13B]/60 bg-[#FBF6E8] p-1.5"},
        e("p",{className:"col-span-2 text-[11px] text-[#5B4410]"}, "Lançamento manual de "+digitado+": fica marcado para conferência."+(situacaoPeca(digitado)==="Brinde" ? " Já lançada: "+(acertoForm.brindes||[]).filter(function(b){ return normalizarCodigo(b.codigo)===digitado; }).length+" un." : "")),
        e(CampoReaisAuto,{value:f.valor, label:"Valor da peça (cadastro oficial)", disabled:true, onChange:function(){}, className:"h-8 min-w-0 rounded-lg border border-[#C9A13B] bg-white px-2 text-right text-[13px] text-[#111827] outline-none"}),
        e("button",{type:"button", disabled:!(f.valor>0) || !f.doCadastro, onClick:function(){ if(!f.doCadastro) return; marcarDigitado("brindes");
          setAcertoForm(Object.assign({}, acertoForm, {brindes:acertoForm.brindes.concat([{cat:cat, codigo:digitado, valor:Math.round(f.valor*100)/100, origem:"antiga", manual:true, precoCadastro:!!f.doCadastro, conferir:"Peça fora das condicionais ativas: lançamento manual"+(f.doCadastro ? " (preço do cadastro)" : " (valor informado pela representante)"), por:l.rep||""}])})); setF({codigo:"", valor:null, doCadastro:false}); },
          className:"h-8 rounded-lg bg-[#1F1A10] px-3 text-[11px] font-bold txt-branco disabled:opacity-40"}, "Lançar manual")),
      !jaAcertado && codOk && naCond && situ!=="Liberada" && e("p",{className:"text-[11px] font-semibold text-[#B91C1C]"}, "Essa peça já está como "+situ.toLowerCase()+"."),
      e("div",{key:"resbr", className:"flex flex-col overflow-hidden rounded-lg border border-[#C9A13B]/60 bg-white text-[#111827]"},
        e("div",{className:"grid grid-cols-2 bg-[#F3EAD3] text-[11px] font-semibold text-[#8A6A12]"}, cats.map(function(c, i){ return e("span",{key:c.k, className:"flex min-h-7 items-center px-2 "+(i ? "border-l border-[#C9A13B]/40" : "")}, c.nome); })),
        e("div",{key:"pcsb", className:"grid grid-cols-2 border-t border-[#C9A13B]/40"}, cats.map(function(c, ci){
          var its = itens.filter(function(x){ return x.b.cat===c.k; });
          return e("div",{key:"col"+c.k, className:"flex min-w-0 flex-col "+(ci ? "border-l border-[#C9A13B]/40" : "")},
            its.length===0 && e("span",{className:"px-2 py-1.5 text-[11px] text-[#8A6A12]"}, "Nenhuma peça"),
            its.map(function(x){ var aberto = exclBrinde===x.i;
              return e("div",{key:"br"+x.i, className:"flex flex-col border-b border-[#C9A13B]/30 last:border-b-0 transition-all duration-500 "+(brilhoBrinde===x.b.codigo ? "bg-[#C9A13B]/30" : "")},
                e("button",{type:"button", onClick:function(){ setExclBrinde(aberto ? -1 : x.i); }, "aria-expanded":aberto, "aria-label":"Brinde "+x.b.codigo+": tocar para excluir", className:"grid min-h-8 w-full min-w-0 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1.5 px-2 text-left text-[13px]"},   // 07/12/2026 (diretoria): código | etiqueta AN/NO | valor em grade; o valor nunca fica coberto
                  e("span",{className:"flex min-w-0 flex-wrap items-center gap-1"}, e("span",{className:"break-all"}, x.b.codigo), e("span",{title:x.b.origem==="antiga" ? "Kit antigo" : "Kit novo", className:"rounded px-1 text-[11px] font-semibold leading-4 "+(x.b.origem==="antiga" ? "bg-[#F3EAD3] text-[#8A6A12]" : "bg-[#DCFCE7] text-[#166534]")}, x.b.origem==="antiga" ? "AN" : "NO"), x.b.manual && e("span",{className:"rounded border border-[#B45309] px-1 text-[11px] leading-4 text-[#B45309]"}, "CONFERIR")), e("span",{className:MONO+" whitespace-nowrap text-right"}, BK(x.b.valor))),
                aberto && !jaAcertado && e("div",{className:"flex flex-col"}, e("button",{type:"button", onClick:function(){ var novaOrg = x.b.origem==="antiga" ? "nova" : "antiga"; setExclBrinde(-1); setAcertoForm(Object.assign({}, acertoForm, {brindes:acertoForm.brindes.map(function(y,j){ return j===x.i ? Object.assign({}, y, {origem:novaOrg, origemEditada:true}) : y; })})); }, className:"mx-2 mb-1 h-7 cursor-pointer rounded-lg text-[11px] font-semibold ring-1 ring-[#C9A13B]/60", style:{background:"#F6EFDF", color:"#7A5D12"}}, x.b.origem==="antiga" ? "Kit novo" : "Kit antigo"),
                  catDe(x.b.codigo)==="bb" && e("button",{type:"button", onClick:function(){ var novaCat = x.b.cat==="bb" ? "normal" : "bb"; setExclBrinde(-1); setAcertoForm(Object.assign({}, acertoForm, {brindes:acertoForm.brindes.map(function(y,j){ return j===x.i ? Object.assign({}, y, {cat:novaCat, catEditada:true}) : y; })})); }, className:"mx-2 mb-1 h-7 cursor-pointer rounded-lg text-[11px] font-semibold ring-1 ring-[#C9A13B]/60", style:{background:"#F6EFDF", color:"#7A5D12"}}, x.b.cat==="bb" ? "Usar saldo Normal" : "Usar saldo BB"),   // 06/12/2026 (Marcus): peça BB pode ir direto no saldo Normal; peça Normal nunca vai para o saldo BB (o botão só existe em código BB)
                  e("button",{type:"button", onClick:function(){ setExclBrinde(-1); setAcertoForm(Object.assign({}, acertoForm, {brindes:acertoForm.brindes.filter(function(y,j){return j!==x.i;})})); }, className:"mx-2 mb-1 h-7 cursor-pointer rounded-lg bg-[#DC2626] text-[11px] font-semibold text-white"}, "Excluir"))); })); })),
        // 07/12/2026 (diretoria, 3ª rodada): duas colunas de 50% (Normal | BB), cada uma com Liberado, Lançado e Restante embaixo das suas peças; sem coluna Descrição.
        // REGRA (15/12/2026, Marcus): Normal e BB são contas separadas. Restante Normal e Restante BB vêm cada um só do crédito da própria categoria (motor conferirBrindes, compensa:false).
        e("div",{key:"totb", className:"grid grid-cols-2 border-t border-[#C9A13B]/40"}, cats.map(function(c, ci){
          var rest = exMot(c)>0.009 ? 0 : (c.k==="bb" ? (confBrinde.separado ? confBrinde.restanteSelect : Math.max(0, Math.round((c.dir-c.sel)*100)/100)) : confBrinde.restanteNormal);
          var lin = function(k, rot, val, forte){ return e("div",{key:k, className:"grid min-h-8 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1.5 border-b border-[#C9A13B]/30 px-2 text-[13px] last:border-b-0"+(forte ? " bg-[#EFE5CC] font-semibold text-[#5B4410]" : "")}, e("span",{className:"min-w-0"}, rot), e("span",{className:MONO+" whitespace-nowrap text-right"}, val)); };
          return e("div",{key:"tot"+c.k, className:"flex min-w-0 flex-col "+(ci ? "border-l border-[#C9A13B]/40" : "")},
            lin("lib", dv.escolhaProvisoria ? "Liberado provisório" : "Liberado", dv.escolhaProvisoria && c.dir<0.009 ? "A definir" : BK(c.dir)),
            lin("lan", "Lançado", BK(c.sel)),
            lin("res", "Restante", BK(rest), true)); })),
        // REGRA (15/12/2026, Marcus): Normal e BB não se compensam; cada excedente aparece na hora, na categoria dele. O total somado continua indo pro Total a pagar (dv.excedenteBrinde).
        dv.excedenteNormal>0.009 && e("div",{key:"excn", className:"grid min-h-8 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1.5 border-t border-[#C9A13B]/40 px-2 text-[13px] font-semibold"}, e("span",null, "Excedente Normal"), e("span",{className:MONO+" whitespace-nowrap text-right text-[#B45309]"}, BK(dv.excedenteNormal))),
        dv.excedenteSelect>0.009 && e("div",{key:"excb", className:"grid min-h-8 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1.5 border-t border-[#C9A13B]/40 px-2 text-[13px] font-semibold"}, e("span",null, "Excedente BB"), e("span",{className:MONO+" whitespace-nowrap text-right text-[#B45309]"}, BK(dv.excedenteSelect))),
      ));
  };

  // ── Cabeçalho fixo: título, ícone das regras, nome da revendedora e o consolidado padronizado (aparece quando preenche a venda) ──
  // Cabeçalho da calculadora (02/11/2026, Marcus escolheu o layout 2): SÓ Vendas, Comissão e Valor do acerto, em três linhas. Multa, pagamentos e restante ficam no bloco Vendas e pagamentos.
  // 28/11/2026 (Marcus): a terceira coluna do cabeçalho é o TOTAL DO ACERTO (valor do acerto + cobranças: taxa, brinde a mais, tags, materiais, multas), igual ao "Valor a pagar" da calculadora. Não é o saldo depois dos pagamentos.
  // Bloco fechado de Vendas e pagamentos (02/11/2026, Marcus): do valor vendido ao valor a pagar; o fundo escurece de cima para baixo.
  var TOM_FECH = {t1:"bg-white/[.03]", t2:"bg-white/[.07]", t3:"bg-[#C9A13B]/20 font-semibold"};
  var linhaFech = function(k, tom, rot, direita){ return e("div",{key:k, className:"flex min-h-8 items-center justify-between gap-2 px-3 "+TOM_FECH[tom]+(k==="vv" ? "" : " border-t border-white/10")},
    e("span",{className:"text-[13px]"}, rot), direita); };
  var valorFech = function(sinal, txt){ return e("span",{className:"flex items-center gap-1.5"}, e("i",{className:"w-3 text-center text-[13px] font-semibold not-italic"}, sinal), e("b",{className:MONO+" text-[13px]"}, txt)); };
  var campoSel = "h-8 w-full rounded-lg bg-black/50 px-2 text-[13px] text-white outline-none ring-1 ring-white/10";
  var campoValor = "h-8 w-[7.5rem] rounded-lg bg-black/50 px-2 text-right text-[13px] font-semibold text-white outline-none ring-1 ring-white/10 "+MONO;
  // Modalidade do kit (Ouro ou 100% Prata): fica no topo fixo da calculadora, sem seção própria (Marcus, 27/11/2026); cada troca vai pro histórico.
  var modalidadeSel = sel ? modalidadeDe(s, sel.rev) : "padrao", histModalidade = sel ? ((s.perfisRev[sel.rev]||{}).modalidadeHist || []) : [];
  var trocarModalidade = function(m){ if(sel && m!==modalidadeSel) d({type:"SET_MODALIDADE", chave:sel.rev, modalidade:m, por:l.rep, origem:"representante"}); };
  var headerCalc = kitSel && e("div",{id:"hdr-calc", className:"sticky -top-2 z-20 !-mx-2 !mb-1 !flex !flex-col !gap-1 !rounded-none !bg-[#F0F1F3] !px-2 !pb-1 !pt-2 !text-[#111827] !shadow-none"},
    e("div",{className:"flex items-center gap-2 rounded-xl bg-[#0B0B0D] px-3 py-1.5"},
      e("button",{onClick:function(){setTela("rev");}, "aria-label":"Voltar pra Revendedora", className:"grid size-8 shrink-0 place-items-center text-amber-200"}, e(Icon,{n:"chevron", s:15, className:"rotate-180"})),
      e("b",{className:douradoTitulo+" min-w-0 flex-1 leading-tight"}, "Calculadora de Acertos"),
      e(NumeroAcerto,{chaves:[kitSel.id]}),   // 07/12/2026 (Marcus): "Acerto nº 000125", gerado só pelo servidor; nada aparece sem número
      e("button",{onClick:function(){ setTelaAntes("calcacerto"); setTela("regras"); }, "aria-label":"Ver as regras", title:"Regras", className:"grid size-8 shrink-0 place-items-center text-amber-200"}, e(Icon,{n:"book", s:16}))),
    e("div",{className:"flex flex-col overflow-hidden rounded-xl border border-[#C9A13B]/60 bg-white"},
      e("p",{className:"flex min-h-8 items-center justify-center bg-[#F8F3E8] px-3 text-center text-[18px] font-semibold text-[#5B4410]"}, sel.rev),
      previaAcerto && contaTopo()));
  // CONTA DO TOPO (07/12/2026, Marcus: "precisa já lá no topo ter um resumo correto", caso Jhessica: R$ 702 − 30% = R$ 491,40 + rifa R$ 20 = R$ 511,40). Mostra a conta passo a passo, com o NOME de cada material não devolvido.
  function contaTopo(){
    var r2t = function(n){ return Math.round(n*100)/100; }, mats = matItens.map(function(m){ var n = Math.max(1, m.qtd||1); return {desc:(m.desc||m.codigo)+(n>1 ? " ("+n+")" : ""), valor:r2t(m.valor*n)}; });
    var somaM = r2t(mats.reduce(function(t, m){ return t+m.valor; }, 0)), restoM = r2t((dv.materiaisValor||0)-somaM);
    if(restoM>0.009) mats.push({desc:"Outros materiais", valor:restoM});
    if(mats.length>3){ var tm = r2t(mats.reduce(function(t, m){ return t+m.valor; }, 0)); mats = [{desc:"Materiais não devolvidos ("+mats.length+")", valor:tm}]; }
    var exN = r2t(dv.excedenteNormal||0), exB = r2t(dv.excedenteSelect||0);   // 18/12/2026 (caso Anne Carolayne, rep Jessica): brinde a mais aparece com o próprio nome; antes caía em "Taxas e multas" e a rep achou que era multa
    var outras = r2t(totalAPagar-previaAcerto.valorAcerto-mats.reduce(function(t, m){ return t+m.valor; }, 0)-(exN>0.009 ? exN : 0)-(exB>0.009 ? exB : 0));
    var L = function(k, rot, val, cls){ return e("div",{key:k, className:"grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t border-[#E4D3A3] px-2.5 "+(cls||"")}, e("span",{className:"flex min-h-6 min-w-0 items-center text-[13px]"}, rot), e("span",{className:MONO+" flex min-h-6 items-center justify-end whitespace-nowrap text-[13px]"}, val)); };
    return e("div",{className:"flex flex-col text-[#111827]"},
      L("v", "Vendas", BK(dv.vendaEfetiva!=null ? dv.vendaEfetiva : acertoForm.vendaBruta)),
      dv.garantiaUsada>0.004 && L("g", "Crédito de garantia", "− "+BK(dv.garantiaUsada)),   // 08/12/2026 (P0, caso Sthefany): o crédito sai da venda antes da comissão; sem esta linha a conta do topo não fechava
      dv.garantiaUsada>0.004 && L("l", "Venda líquida", BK(previaAcerto.vendaLiquida), "font-semibold"),
      L("c", "Comissão "+(previaAcerto.semFaixa ? 0 : previaAcerto.comissaoPct)+"%", "− "+BK(previaAcerto.comissao)),
      L("j", "Joias a pagar", BK(previaAcerto.valorAcerto), "font-semibold"),
      mats.map(function(m, i){ return L("m"+i, "+ "+m.desc+" · não devolvido", "+ "+BK(m.valor)); }),
      exN>0.009 && L("bn", "+ "+(dv.brindeSeparado ? "Brinde Normal a mais" : "Brinde a mais"), "+ "+BK(exN)),
      exB>0.009 && L("bb", "+ Brinde BB a mais", "+ "+BK(exB)),
      outras>0.009 && L("o", "+ Taxas e multas", "+ "+BK(outras)),
      L("t", "Total a pagar", BK(totalAPagar), "bg-[#F8F3E8] font-semibold text-[#8A6A12]"));
  }

  // ETAPA 1 do acerto (30/11/2026, Marcus): enquanto o pré-acerto não é confirmado, a tela mostra SÓ o cabeçalho e as penalidades (sem vendas, comissão, modalidade, condicionais, brindes nem pagamentos).
  var etapaPre = !!(kitSel && dv.novas && !jaAcertado && !multasConferidas);
  var headerPre = kitSel && e("div",{id:"hdr-calc", className:"sticky -top-2 z-20 !-mx-2 !mb-1 !flex !flex-col !gap-1 !rounded-none !bg-[#F0F1F3] !px-2 !pb-1 !pt-2 !text-[#111827] !shadow-none"},
    e("div",{className:"flex items-center gap-2 rounded-xl bg-[#0B0B0D] px-3 py-1.5"},
      e("button",{onClick:function(){setTela("rev");}, "aria-label":"Voltar pra Revendedora", className:"grid size-8 shrink-0 place-items-center text-amber-200"}, e(Icon,{n:"chevron", s:15, className:"rotate-180"})),
      e("b",{className:douradoTitulo+" min-w-0 flex-1 leading-tight"}, "Pré-acerto"),
      e(NumeroAcerto,{chaves:[kitSel.id], className:"pr-1"})),
    e("p",{className:"flex min-h-8 items-center justify-center rounded-xl border border-[#C9A13B]/60 bg-[#F8F3E8] px-3 text-center text-[18px] font-semibold text-[#5B4410]"}, sel.rev));

  // Payload único do acerto (usado na assinatura)
  // venda abaixo do mínimo geral (R$ 500, domain/consignado.js): pede o motivo antes de confirmar o acerto
  var vendaMotivo = dv.vendaEfetiva!=null ? dv.vendaEfetiva : acertoForm.vendaBruta;
  var minVendaGeral = (dv.novas && dv.novas.minimoRepresentante) || NOVAS_PADRAO.minimoRepresentante, motivosVB = (dv.novas && dv.novas.motivosVendaBaixa) || NOVAS_PADRAO.motivosVendaBaixa;
  var vendaBaixa = vendaMotivo!=null && vendaMotivo < minVendaGeral;
  // 10/12/2026 (caso Jessica Castro, Patricia): Pix juntado a outro (juntadoA, "Mesmo comprovante") não pede arquivo próprio: o comprovante é o do Pix único, que segue contado aqui. Antes a linha juntada travava o Finalizar.
  var aguardaContaN = acertoForm.pagamentos.filter(function(p){ var es = p.pid && estPag(p); return (p.valor||0)>0 && !p.juntadoA && es && es.aguardando && !p.anexo; }).length, semCompN = acertoForm.pagamentos.filter(function(p){ var es = p.pid && estPag(p); return (p.valor||0)>0 && p.pid && !p.juntadoA && !(es && es.aguardando) && !p.anexo; }).length;   // 25/11/2026 (Lucas): antes só contava quando o pedido já estava no celular; agora todo pagamento com conta pedida precisa do comprovante
  var compSoNoCelular = acertoForm.pagamentos.filter(function(p){ var es = p.pid && estPag(p); return p.pid && p.anexo && es && !es.comp; });   // anexou, mas o comprovante não chegou ao financeiro: reenvia ao confirmar (20/12/2026: também com a conta ainda por chegar; antes o anexo de quem esperava a conta ficava só no acerto)
  var reenviarComp = function(){ if(kitSel) compSoNoCelular.forEach(function(p){ d({type:"REP_PAG", op:"comprovante", kitId:kitSel.id, pid:p.pid, anexo:p.anexo}); }); };   // Pix, link e cartão: conta do financeiro + comprovante antes de fechar
  var faltaMotivoVB = vendaBaixa && (!acertoForm.motivoVendaBaixa || (acertoForm.motivoVendaBaixa==="Outro" && !(acertoForm.motivoVendaBaixaTexto||"").trim()));
  var motivoVB = !vendaBaixa ? "" : acertoForm.motivoVendaBaixa==="Outro" ? (acertoForm.motivoVendaBaixaTexto||"").trim() : (acertoForm.motivoVendaBaixa||"");
  var payloadAcerto = function(extra){
    return Object.assign({type:"ACERTO_REGISTRAR", id:kitSel.id, dividaExemplo:EXEMPLO && cenDemo ? (cenDemo.dividaAnterior||0) : undefined, motivoVendaBaixa:motivoVB, vendaBruta:dv.vendaEfetiva!=null ? dv.vendaEfetiva : acertoForm.vendaBruta, vendaDigitada:acertoForm.vendaBruta, trocas:acertoForm.trocas||[], tagsDanificadas:acertoForm.tagsDanificadas||0, tagsValor:dv.tagsValor, devolvida:0, garantia:acertoForm.garantia||0,
      creditosGarantiaUsados:(acertoForm.garantia||0)>0 ? credsDaRev().filter(function(c){ return c.srv && !c.usado; }).map(function(c){ return c.id; }) : [],   // 03/12/2026: o servidor consome estes créditos da Garantia (só o valor usado; a sobra volta como crédito)
      valorPago: acordoValido ? previaBase.valorDevido : totalPagoAtual, pagamentos:acertoForm.pagamentos, acordo: acordoExistente ? acertoForm.acordoParcelas : null,
      recusouNegociar:acertoForm.recusouNegociar, brindesLancados:acertoForm.brindes, excedenteBrinde:excedenteBrinde, kitApoio:Object.assign({}, dv.kitApoio, {disponivel:apoioDisp}),
      pecasVendidas:acertoForm.pecasVendidas, pecasBrinde:acertoForm.brindes.length, pecasTrocas:(acertoForm.trocas||[]).length,
      pecasADevolver:pecasADevolver, condicionaisSelecionadas:acertoForm.condicionaisSelecionadas,
      modalidade:modalidadeKit, atrasoDias:(ehPrata || dv.novas) ? (acertoForm.atrasoDias||0) : 0, diasQuitacao:acertoForm.diasQuitacao||0,
      pecasProxCodigos:acertoForm.pecasProxCodigos||[], pecasProxValores:(acertoForm.pecasProxCodigos||[]).map(precoPecaProx), pecasProxLiberadas:dv.pecasProx ? dv.pecasProx.liberadas : 0, kitNovoOk:!!acertoForm.kitNovoOk, expositoresMarcados:acertoForm.expositoresMarcados||[],
      pecasCond:pecasCondSelecionadas, formSnapshot:acertoForm}, extra||{});
  };

  var abrirBipagem = function(){
    if(!codDm || pecasCarga.est==="carregando") return;   // clique duplicado não dispara outra consulta
    if(pecasCarga.dados && pecasCarga.cod===codDm){ setTela("confdev"); return; }   // já carregadas: reaproveita
    var cod = codDm; setPecasCarga({cod:cod, est:"carregando", dados:null, msg:""});
    chamar("GET", "/representante/condicionais?cod="+encodeURIComponent(cod)+(kitSel ? "&kit="+encodeURIComponent(kitSel.id) : "")).then(function(r){ setPecasCarga({cod:cod, est:"ok", dados:r.condicionais || [], msg:""}); setTela("confdev");
      if(r && r.daBase) d({type:"AVISO", txt:"A DevMaster não respondeu: peças da cópia das "+new Date(r.daBase).toTimeString().slice(0,5)+". Confira antes de finalizar.", tom:"atencao"}); })   // 04/12/2026: base própria das condicionais
      .catch(function(x){ setPecasCarga({cod:cod, est:"erro", dados:null, msg:(x && x.message) || "Não consegui buscar as peças na DevMaster."}); });
  };
  var carregandoPecas = pecasCarga.est==="carregando" && pecasCarga.cod===codDm;
  var formLanc = function(modo){
            var fm = lancForm.forma, pedeCta = !!fm && pedeConta(fm);
            var campoSel = "h-8 w-full rounded-lg bg-white px-2 text-[13px] text-[#3B2F0B] outline-none ring-1 ring-[#C9A13B]/60", campoValor = "h-8 w-[7.5rem] rounded-lg bg-white px-2 text-right text-[13px] font-semibold text-[#3B2F0B] outline-none ring-1 ring-[#C9A13B]/60 "+MONO;   // 26/11/2026 (Marcus): seletor de forma no padrão claro de Vendas e pagamentos
            var pedeComp = !!fm && fm!=="dinheiro" && fm!=="acerto_loja" && !pedeCta;   // dinheiro e inadimplência não têm comprovante; Pix, link e cartão: o comprovante vem DEPOIS, quando o financeiro responder a conta (Marcus, 04/11/2026)
            var maqOps = (fm==="credito" || fm==="debito") && maqCad ? maqCad.maquininhas.map(function(m){ return m.nome; }) : [], maqSel = lancForm.maqRep || (maqOps.length===1 ? maqOps[0] : "");   // 08/12/2026 (Marcus): maquininha = qual máquina, crédito ou débito, parcelas, valor e comprovante
            // 10/12/2026 (Marcus): escolhe VÁRIOS arquivos de uma vez; o primeiro é o comprovante do pagamento e os outros vão juntos (anexosMais → REP_PAG comprovante_extra ao lançar)
            // 07/12/2026 (P0, Edlaine): sem valor digitado e com um pagamento lançado sem comprovante, o arquivo é desse pagamento (antes ficava aqui, num pagamento de R$ 0,00, e o acerto não fechava)
            var enviandoNovo = !!(compEnv.novo && compEnv.novo.enviando), kitNovo = kitSel ? kitSel.id : "";
            var anexarNovo = function(){ anexarEm("novo", function(ans){ var viv = vivoComp.current; if(viv.kitId!==kitNovo) return; var alvo = !(viv.lancForm.valor>0) ? viv.pagSemComp() : [];
              if(alvo.length===1 && window.confirm("Anexar "+(ans.length>1 ? "estes "+ans.length+" comprovantes" : "este comprovante")+" ao pagamento de "+BK(alvo[0].valor)+" ("+formaDe(alvo[0].forma).label+") já lançado?")){ anexarAoPedido(alvo[0], ans[0]); viv.maisExtras(alvo[0].pid, ans.slice(1)); setLancAberto(false); setLancForm(LANC_VAZIO); return; }
              setLancForm(function(f0){ return Object.assign({}, f0, {anexo:ans[0], anexosMais:ans.slice(1)}); }); }); };
            var pronto = !enviandoNovo && !!(fm && lancForm.data && lancForm.valor>0 && (!pedeComp || lancForm.anexo) && (!maqOps.length || maqSel) && (fm!=="credito" || lancForm.parcInf));   // 08/12/2026 (Marcus): crédito na maquininha só segue com o número de parcelas escolhido (débito = 1x)
            var pendAnexo = modo==="divida" ? [] : pagSemComp().filter(function(q){ var es = estPag(q); return !!es && !es.aguardando && !es.pago; });   // 08/12/2026 (P0 Sabrina): pedido com conta recebida e sem comprovante = próxima ação é anexar
            var faltaDiv = Math.max(0, Math.round((dv.dividaAnterior-dv.abateDivida)*100)/100), ehDiv = lancDest==="divida";
            if(ehDiv && (Number(lancForm.valor)||0) > faltaDiv+0.009) pronto = false;   // 07/12/2026: pagamento da dívida não passa do que falta dela (nada sobra para o acerto atual)
            var abre = function(){ setPagAberto(""); if(lancAberto){ setLancAberto(false); setLancForm(LANC_VAZIO); } else { pidLanc.current = null; setLancDest("acerto");
                // 08/12/2026 (P0 Sabrina): valor já pedido (Pix, link ou cartão) e ainda sem comprovante não volta inteiro no formulário; parcial legítimo continua com o que falta
                var compr = Math.round(pendAnexo.reduce(function(t, q){ return t+(Number(q.valor)||0); }, 0)*100)/100, sug = restanteTotal>0.009 ? Math.round(restanteTotal*100)/100 : null;
                if(sug && compr>0.009 && Math.abs(sug-(Number(totalAPagar)||0))<0.01 && compr>=sug-0.009) sug = null;
                if(sug) sug = sugQuita(sug);   // 29/12/2026: inclui o excedente do brinde que só aparece com o acerto pago (caso Juliana)
                setLancForm(Object.assign({}, LANC_VAZIO, {valor:sug})); setLancAberto(true); } };
            // ordem e nomes das formas do layout aprovado; qualquer outra forma cadastrada continua disponível, no fim da lista
            var ORD = [["pix","Pix"],["credito","Maquininha · crédito"],["debito","Maquininha · débito"],["dinheiro","Dinheiro"],["link","Link Representante"]];
            var semMaq = !!(maqCad && maqCad.achou && !maqCad.maquininhas.length);   // sem maquininha no cadastro: não oferece crédito nem débito na máquina (o link do cadastro continua)
            var opF = ORD.filter(function(o){ return formas.some(function(x){ return x.k===o[0]; }) && !(semMaq && (o[0]==="credito" || o[0]==="debito")); }).map(function(o){ return {k:o[0], label:o[1]}; }).concat(formas.filter(function(x){ return !ORD.some(function(o){ return o[0]===x.k; }); }).map(function(x){ return {k:x.k, label:formaDe(x.k).label}; }));
            if(modo==="divida" ? !(lancAberto && ehDiv) : (lancAberto && ehDiv)) return null;   // o formulário aparece no bloco da operação escolhida (dívida anterior ou acerto atual)
            return e("div",{key:"lanc1", className:"rounded-xl", style:{background:"#F6EFDF", color:"#3B2F0B"}},
              e("button",{onClick:abre, "aria-expanded":lancAberto, className:"flex min-h-7 w-full items-center gap-2 px-2 text-left"},
                e("span",{className:"grid size-5 shrink-0 place-items-center rounded-lg text-[12px] font-bold", style:{background:"#CA8A0426", color:"#CA8A04"}}, "+"),
                e("b",{className:"min-w-0 flex-1 text-[12px]"}, "Lançar pagamento"),   // 07/12/2026: o mesmo nome no acerto e na dívida anterior
                e(Icon,{n: lancAberto ? "chevrondown" : "chevron", s:15, className:"text-[#7A5D12]"})),
              modo!=="divida" && restanteTotal>0.009 && sobrasLivres().length>0 && e("div",{className:"flex flex-col gap-1 border-t border-[#C9A13B]/40 p-1.5"},   // 23/12/2026: crédito de sobra de link (sem dinheiro, sem comprovante novo)
                sobrasLivres().map(function(x){ return e("button",{key:"cr"+x.id, type:"button", onClick:function(){ usarLink(x); setLancAberto(false); setLancForm(LANC_VAZIO); }, className:"h-8 w-full rounded-lg text-[13px] font-bold ring-1 ring-[#15803D]", style:{background:"#DCFCE7", color:"#14532D"}},
                  "Usar crédito de "+BK(x.saldo)+" · sobra do link de "+diaMes(x.pagoEm)); })),
              lancAberto && e("div",{className:"flex flex-col gap-2 border-t border-[#C9A13B]/40 p-1.5"},
                pendAnexo.map(function(q){ return e("button",{key:"pa"+q.pid, onClick:function(){ setLancAberto(false); setLancForm(LANC_VAZIO); setPagAberto(q.pid); }, className:"flex h-8 w-full items-center justify-between gap-2 rounded-lg bg-white px-2.5 text-[13px] ring-1 ring-[#B45309]"},
                  e("span",{className:"min-w-0 text-left"}, formaDe(q.forma).label+" de "+BK(q.valor)+" já pedido"), e("b",{className:"shrink-0 text-[#B45309]"}, "Anexar comprovante")); }),   // 08/12/2026 (P0 Sabrina): leva ao cartão do pagamento, onde o comprovante se anexa
                e(MenuForma,{value:fm, label:"Forma de pagamento", opcoes:opF, onChange:function(k){ setLancForm(Object.assign({}, LANC_VAZIO, {forma:k, valor:lancForm.valor}));
                    if(k==="acerto_loja" && !acertoForm.acordoParcelas.length) setAcertoForm(Object.assign({}, acertoForm, {acordoParcelas:[{data:isoDia(new Date()), valor:parcelaQueFalta(restanteTotal, [])}]})); }}),
                fm==="acerto_loja" && e("div",{key:"inad", className:"flex flex-col gap-2 rounded-xl bg-white/60 p-1.5"},
                  e("div",{className:"flex items-center justify-between gap-2"},
                    e("p",{className:"text-[13px] font-bold"},"Negociar o valor em aberto"),
                    e("button",{onClick:function(){ setRegrasInadAberto(!regrasInadAberto); }, "aria-label":"Regras da inadimplência", "aria-expanded":regrasInadAberto, className:"h-8 shrink-0 rounded-lg bg-white px-3 text-[13px] font-bold ring-1 ring-[#CA8A04]"}, "Regras")),
                  regrasInadAberto && e("div",{className:"flex flex-col gap-1 rounded-lg bg-white p-2 text-[12px]"},
                    e("p",{className:"font-bold"},"Regras da inadimplência"),
                    e("p",null,"1. "+(multaPendenteVale() ? "Qualquer valor pendente tem multa de "+((versaoSel && versaoSel.novas) || {}).multaPendentePct+"% sobre o pendente. " : "Valor pendente não tem multa. ")+(versaoSel && versaoSel.novas ? textoNegociacao(versaoSel.novas)+(multaPendenteVale() ? " Parcela atrasada soma "+versaoSel.novas.atrasoQuitacaoPctDia+"% ao dia, até "+versaoSel.novas.atrasoQuitacaoTetoPct+"%." : "") : "")),   // 11/12/2026: sem multa sobre o pendente
                    e("p",null,"2. Sem negociar o valor que falta, os brindes não são liberados."),
                    e("p",null,"3. As parcelas negociadas precisam fechar exatamente o valor em aberto."),
                    e("p",null,"4. Se a revendedora não quiser negociar, o jurídico entra em contato. Sem negociação em 48 horas depois do aviso final, a nota promissória vai para execução no valor pendente.")),
                  acertoForm.acordoParcelas.map(function(p,i){ return e("div",{key:i, className:"grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] items-center gap-x-2 gap-y-1"},
                    e("span",{className:"col-span-2 text-[11px] font-semibold"}, "Parcela "+(i+1)),
                    e("input",{type:"date", value:p.data, "aria-label":"Data da parcela", onChange:function(ev){ var o = acertoForm.acordoParcelas.slice(); o[i] = Object.assign({}, o[i], {data:ev.target.value}); setAcertoForm(Object.assign({}, acertoForm, {acordoParcelas:o, acordoSalvo:false})); }, className:campoSel+" w-full min-w-0 [color-scheme:light]"}),
                    e(CampoReaisAuto,{value:p.valor, label:"Valor da parcela", onChange:function(v){ var o = acertoForm.acordoParcelas.slice(); o[i] = Object.assign({}, o[i], {valor:v}); setAcertoForm(Object.assign({}, acertoForm, {acordoParcelas:o, acordoSalvo:false})); }, className:campoValor+" w-full min-w-0"})); }),
                  e("p",{className:"text-[11px] text-[#5B4410]"}, "Centavos: toque na vírgula e digite (ex.: 36,50)."),
                  e("button",{onClick:function(){ setAcertoForm(Object.assign({}, acertoForm, {acordoParcelas:acertoForm.acordoParcelas.concat([{data:isoDia(new Date()), valor:parcelaQueFalta(restanteTotal, acertoForm.acordoParcelas)}]), acordoSalvo:false})); }, className:"h-8 w-full rounded-lg text-[13px] font-semibold"}, "+ Adicionar parcela"),
                  e("div",{className:"grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 border-t border-[#C9A13B]/40 pt-2 text-[13px]"}, e("span",{className:"whitespace-nowrap"},"Soma das parcelas"), e("b",{className:MONO+" whitespace-nowrap text-right"}, BK(acordoSoma)), e("span",null,"Falta"), e("b",{className:MONO+" text-right"}, BK(restanteTotal))),
                  e("div",{className:"grid grid-cols-1 gap-2"},
                    e("button",{onClick:function(){ var validas = acertoForm.acordoParcelas.filter(function(p){return p.data && p.valor>0;}); var soma = validas.reduce(function(a,p){return a+p.valor;},0);
                        setAcertoForm(Object.assign({}, acertoForm, {acordoParcelas:validas, acordoSalvo:validas.length>0, recusouNegociar:false}));
                        if(validas.length && Math.abs(soma-restanteTotal)<=0.01){ setBlocoAberto(6); setLancAberto(false); setLancForm(LANC_VAZIO); } }, className:"h-8 w-full rounded-lg text-[13px] font-bold "+BR2, style:{background:"#C9A13B"}}, "Salvar acordo"),
                    e("button",{onClick:function(){ setAcertoForm(Object.assign({}, acertoForm, {recusouNegociar:true, acordoParcelas:[], acordoSalvo:false})); setBlocoAberto(6); setLancAberto(false); setLancForm(LANC_VAZIO); }, className:"h-8 w-full rounded-lg text-[13px] font-bold "+BR2, style:{background:"#3F3F46"}}, "Não quis negociar")),
                  acertoForm.acordoSalvo && e("p",{className:"text-[13px] font-semibold"+(Math.abs(acordoSoma-restanteTotal)<=0.01 ? "" : " text-[#B91C1C]")}, Math.abs(acordoSoma-restanteTotal)<=0.01 ? "Acordo fecha o valor: libera o kit novo, não o brinde." : "As parcelas somam "+BK(acordoSoma)+" e falta "+BK(restanteTotal)+": ajuste para fechar o valor exato, senão o kit novo não sai.")),
                fm==="link" && linksLivres().filter(function(x){ return !x.sobra; }).map(function(x){   // links pagos da revendedora: o valor vem do link, ela só toca (26/11/2026); a sobra de link tem botão próprio (Usar crédito)
                  return e("button",{key:"lk"+x.id, type:"button", onClick:function(){ usarLink(x); setLancAberto(false); setLancForm(LANC_VAZIO); }, className:"h-8 w-full rounded-lg text-[13px] font-bold ring-1 ring-[#CA8A04]", style:{background:"#F6EFDF", color:"#7A5D12"}},
                    "Usar link pago de "+BK(x.saldo)+" · "+String(x.pagoEm||"").slice(0, 10).split("-").reverse().slice(0, 2).join("/")); }),
                fm && fm!=="acerto_loja" ? e("div",{className:"flex flex-col gap-2"},
                  fm!=="acerto_loja" && e("button",{type:"button", disabled:enviandoNovo, "aria-label":"Anexar os comprovantes (fotos ou documentos)", onClick:anexarNovo, className:"flex h-8 w-full cursor-pointer items-center justify-between gap-1.5 rounded-lg bg-white px-2.5 text-[13px] ring-1 "+(lancForm.anexo ? "ring-[#CA8A04]" : "ring-[#C9A13B]/50")},   // 05/12/2026 (Marcus): o comprovante se anexa SEM esperar a conta do financeiro (às vezes ela recebe a conta pessoalmente); só é obrigatório onde não há pedido de conta
                    e("span",{className:"min-w-0 truncate"}, lancForm.anexo ? "📎 "+((lancForm.anexosMais||[]).length ? ((lancForm.anexosMais||[]).length+1)+" comprovantes" : lancForm.anexo.nome) : pedeComp ? "Comprovantes *" : "Comprovantes"),
                    e("span",{className:"shrink-0 font-bold"}, enviandoNovo ? "Enviando..." : lancForm.anexo ? "Trocar" : "Anexar")),
                  lancForm.anexo && [lancForm.anexo].concat(lancForm.anexosMais||[]).map(function(x, k, t){ return e(LinhaComprovante,{key:"pv"+k, arq:{nome:x.nome, url:x.dados}, rotulo:x.nome, lado:t.length===1}); }),   // 16/12/2026: ela confere o arquivo antes de lançar
                  avisoComp("novo"),
                  maqOps.length ? e(MenuForma,{key:"maq", value:maqSel, label:"Maquininha utilizada", opcoes:(maqOps.length>1 ? [{k:"", label:"Maquininha utilizada"}] : []).concat(maqOps.map(function(x){ var m0 = maqCad.maquininhas.filter(function(m){ return m.nome===x; })[0]; return {k:x, label:(m0 && nomeMaquininha({nome:m0.nome, cnpjId:m0.cnpj, adquirente:m0.adquirente})) || x}; })), onChange:function(k){ setLancForm(Object.assign({}, lancForm, {maqRep:k})); }}) : null,   // 08/12/2026 (Marcus): mostra o nome único (Getnet · Pontual, Safra 59); o valor enviado continua o nome oficial do cadastro
                  e("div",{className:"flex flex-wrap items-center gap-2"},   // 21/12/2026 (Gabriele, rep Cacau): com dívida anterior, a linha da dívida (basis-full) sem flex-wrap esmagava o valor e jogava o botão para fora da tela
                    formaDe(fm).parcelas && e(MenuForma,{compacto:true, value:fm==="credito" && !lancForm.parcInf ? "" : lancForm.parcelas||1, label:"Parcelas", opcoes:(fm==="credito" && !lancForm.parcInf ? [{k:"", label:"Parcelas"}] : []).concat(PARCELAS_CARTAO.filter(function(n){ var pm = versaoSel && versaoSel.gerais.parcelaMinimaCredito; return !pm || n===1 || !(lancForm.valor>0) || lancForm.valor/n>=pm-0.001; }).map(function(n){ return {k:n, label:n+"x"}; })), onChange:function(n){ if(!Number(n)) return; setLancForm(Object.assign({}, lancForm, {parcelas:Number(n), parcInf:true})); }}),
                    e(CampoDinheiro,{value:lancForm.valor, label:"Valor do pagamento", onChange:function(v){ setLancForm(Object.assign({}, lancForm, {valor:v})); }, className:campoValor+" w-auto! min-w-0 flex-1"}),
                    faltaDiv>0.009 && !ehDiv && e("div",{key:"alocdiv", className:"order-last flex basis-full items-center justify-between gap-2 text-[11px] text-[#5B4410]"}, e("span",null,"Parte para a dívida anterior (máx. "+BK(faltaDiv)+")"),
                      e(CampoDinheiro,{value:ehDiv && lancForm.divida==null ? Math.min(lancForm.valor||0, faltaDiv) : lancForm.divida, label:"Parte do pagamento para a dívida anterior", onChange:function(v){ setLancForm(Object.assign({}, lancForm, {divida:v==null ? 0 : v})); }, className:campoValor+" w-[6rem]! min-w-0"})),
                    e("button",{disabled:!pronto, onClick:function(){
                        // PEDIDO REPETIDO (30/11/2026, auditoria: Mallu Ferreira, dois pedidos de Pix de R$ 1.074,00 com 53 s de diferença; o segundo só levava o comprovante e o acerto travou com "pagou a mais").
                        // Mesmo meio e mesmo valor de um pedido que ainda está sem comprovante: a tela pergunta antes de criar outro. Nada muda em pedido de valor diferente.
                        var igualAb = pedeCta ? acertoForm.pagamentos.filter(function(q){ return q.pid && q.forma===lancForm.forma && !q.anexo && !q.jaPagoLink && Math.abs((Number(q.valor)||0)-(Number(lancForm.valor)||0))<0.005; })[0] : null;
                        if(igualAb && lancForm.anexo && window.confirm("Já existe um pedido de "+BK(lancForm.valor)+" sem comprovante. Usar este comprovante nele?\n\nOK: anexa no pedido que já existe.\nCancelar: lança outro pagamento.")){
                          var anI = lancForm.anexo; setAcertoForm(function(f0){ return Object.assign({}, f0, {pagamentos:f0.pagamentos.map(function(x){ return x.pid===igualAb.pid ? Object.assign({}, x, {anexo:anI}) : x; })}); });
                          if(kitSel) d({type:"REP_PAG", op:"comprovante", kitId:kitSel.id, pid:igualAb.pid, anexo:anI}); maisExtras(igualAb.pid, lancForm.anexosMais);
                          setPagAberto(igualAb.pid); setLancAberto(false); setLancForm(LANC_VAZIO); return; }
                        if(igualAb && !lancForm.anexo && !window.confirm("Já existe um pedido de "+BK(lancForm.valor)+" sem comprovante. Lançar outro pedido do mesmo valor?")) return;
                        if(pedeCta && (!pidLanc.current || pidLanc.kit!==(kitSel ? kitSel.id : "") || pidEmOutroKit(s, pidLanc.current, kitSel ? kitSel.id : ""))){ pidLanc.current = EXEMPLO && sel && sel.rev===DEMO_REV ? "dx_t"+(kitSel ? kitSel.id : "")+"_"+Date.now() : novoPidPag(); if(EXEMPLO && sel && sel.rev===DEMO_REV) setTimeout(function(){ setExTick(function(n){ return n+1; }); }, 6200); pidLanc.kit = kitSel ? kitSel.id : ""; }   // 02/12/2026: código novo a cada acerto (o da Luana foi parar no Pix da Flavia)   // um lançamento = um número de pedido (30/11/2026): toque repetido usa o MESMO pid e vira um pedido só; o número muda quando o formulário abre de novo
                        var pid = pedeCta ? pidLanc.current : null;
                        if(pid && acertoForm.pagamentos.some(function(x){ return x.pid===pid; })) return;   // este lançamento já entrou
                        var parteDiv = Math.max(0, Math.min(Number(lancForm.valor)||0, faltaDiv, ehDiv && lancForm.divida==null ? faltaDiv : (Number(lancForm.divida)||0)));   // parte da dívida anterior; o resto é do acerto atual (mesmo comprovante, um só pedido ao Financeiro)
                        var novoPag = Object.assign({}, lancForm, {divida:Math.round(parteDiv*100)/100}, pedeCta ? {descricao:"", pid:pid} : {descricao:(formaDe(fm).descricoes||[])[0] || formaDe(fm).label}); delete novoPag.anexosMais;   // os outros arquivos vão ao pagamento pelo REP_PAG (não ficam na linha do acerto)   // Pix, link e cartão: o sistema usa a conta fixa dela ou pergunta à empresa; dinheiro e inadimplência não pedem conta
                        // 03/12/2026 (Mayara): o pedido ao financeiro não passa do "A pagar" (trava do reducer, REP_PAG pedir). Antes a linha entrava assim mesmo e ficava em "Aguardar conta" sem nunca ir ao financeiro. Agora avisa aqui, com o máximo, e não lança.
                        // 10/12/2026 (Marcus: "retira esse negócio de bloqueio, coloca que pode"): peça bipada errada no kit, a revendedora vendeu outra e o Pix vem maior que o acerto. Passar do total deixou de bloquear:
                        // a tela mostra quanto passa (e o que já foi pedido, para pegar pedido repetido) e lança se a pessoa confirmar. A diferença aparece no acerto como pago a mais.
                        var acimaL = false;
                        if(pedeCta && kitSel){ var ctxL = ctxPed(acertoForm.pagamentos.concat([novoPag])), apL = (ctxL.aPagar || 0) + (ctxL.aPagar>0 ? ctxL.dividaAnt || 0 : 0);   // 04/12/2026 (Anne): a dívida anterior entra no teto; um Pix pode pagar o acerto e a dívida juntos
                          var jaL = jaPedidoNoAtendimento(s.dp && s.dp.pix, kitSel.id);   // 23/12/2026 (Jessica, caso Lethicia): Pix de um acerto anterior no mesmo kit não entra no aviso
                          if(apL>0 && jaL+(Number(lancForm.valor)||0) > apL+0.009){
                            var passaL = Math.round((jaL+(Number(lancForm.valor)||0)-apL)*100)/100;
                            if(!window.confirm((jaL>0.009 ? "Este acerto já tem "+BK(jaL)+" pedido ao financeiro. " : "")+"Com este "+formaDe(fm).label+" o total passa do valor a pagar do acerto ("+BK(apL)+") em "+BK(passaL)+".\n\nLançar assim mesmo? A diferença fica como pago a mais no acerto.")) return;
                            acimaL = true; } }
                        if(pedeCta && kitSel) d({type:"REP_PAG", op:"pedir", kitId:kitSel.id, rev:sel.rev, rep:l.rep, pid:pid, divida:novoPag.divida, forma:lancForm.forma, valor:lancForm.valor, parcelas:lancForm.forma==="debito" ? 1 : lancForm.parcelas||1, maqRep:(lancForm.forma==="credito" || lancForm.forma==="debito") ? (lancForm.maqRep || (maqCad && maqCad.maquininhas.length===1 ? maqCad.maquininhas[0].nome : "")) : "", data:lancForm.data, anexo:lancForm.anexo, acima:acimaL, ctx:ctxPed(acertoForm.pagamentos.concat([novoPag]))});
                        if(pedeCta && kitSel && lancForm.anexo) maisExtras(pid, lancForm.anexosMais);   // 10/12/2026: os outros comprovantes escolhidos juntos entram no mesmo pagamento
                        else if(kitSel) d({type:"REP_PAG", op:"ctx", kitId:kitSel.id, ctx:ctxPed(acertoForm.pagamentos.concat([novoPag]))});
                        setAcertoForm(Object.assign({}, acertoForm, {pagamentos:acertoForm.pagamentos.concat([novoPag])}));
                        if(totalPagoAtual-dv.abateDivida+lancForm.valor-parteDiv >= previaBase.valorDevido-0.009) setBlocoAberto(6);   // acerto quitado: abre os brindes
                        if(pid) setPagAberto(pid+(lancForm.valor-parteDiv>0.009 ? "" : "d"));   // abre o cartão do pagamento lançado: a conta e o comprovante ficam à vista
                        setLancAberto(false); setLancForm(LANC_VAZIO); },
                      className:"h-8 min-w-0 flex-1 rounded-lg text-[13px] font-bold disabled:opacity-40 "+BR2, style:{background:"#C9A13B"}}, "Lançar pagamento"))) : null));
  };
  var pagUI = function(){
            var pgs = acertoForm.pagamentos, vDiv = function(p){ return Math.round((Number(p.divida)||0)*100)/100; }, vAc = function(p){ return Math.round(((Number(p.valor)||0)-vDiv(p))*100)/100; };
            var linhaPag = function(p,i,modo){ var vP = modo==="divida" ? vDiv(p) : modo==="acerto" ? vAc(p) : (Number(p.valor)||0), es = estPag(p), kP = (p.pid || "i"+i)+(modo==="divida" ? "d" : ""), aberto = pagAberto===kP, hojeP = isoDia(new Date());
              var lkP = String(p.descricao||"").split(" - "), rotF = p.forma==="link" && p.jaPagoLink && lkP.length>2 ? "Link "+lkP[1].charAt(0)+lkP[1].slice(1).toLowerCase()+" "+lkP[lkP.length-1] : p.forma==="link" && p.pid ? "Link Representante" : p.pid && p.forma==="credito" ? "Crédito"+(p.parcelas>1 ? " "+p.parcelas+"x" : "") : p.pid && p.forma==="debito" ? "Débito" : p.jaPagoLink || !p.pid ? rotPag(p) : formaDe(p.forma).label+(p.forma==="credito" && p.parcelas>1 ? " "+p.parcelas+"x" : "");
              rotF = rotF || formaDe(p.forma).label || "Forma não informada";
              if(p.componente) rotF = "Pix - "+p.componente;   // Pix juntado: cada parte continua escrita (Acerto / Diferença do brinde)
              var ctP = es && !es.aguardando && es.conta ? contaCurta(nomeConta(es)).replace(/^(PIX|LINK|CR[ÉE]DITO|D[ÉE]BITO)\s*-\s*/i, "") : "";
              ctP = ctP.charAt(0).toUpperCase()+ctP.slice(1).toLowerCase();
              if(ctP && (rotF.toLowerCase().indexOf(ctP.toLowerCase())>=0 || ctP.length>28)) ctP = "";
              var dtP = p.data && (p.data!==hojeP || p.forma==="link") ? p.data.split("-").reverse().slice(0,2).join("/") : "";
              var status = p.forma==="acerto_loja" ? "" : !p.pid ? "Pago" : !es || es.aguardando ? "Aguardar conta" : es.pago ? "Pago" : p.anexo ? "Aguardando" : "Conta recebida";
              var faltaComp = !!p.pid && !p.anexo && !p.juntadoA && !(es && es.aguardando) && (Number(p.valor)||0)>0 && !jaAcertado;
              var stCor = status==="Pago" ? "text-[#15803D]" : status==="Aguardando" ? "text-[#B45309]" : status==="Aguardar conta" ? "text-[#1D4ED8]" : status==="Conta recebida" ? "text-[#8A6A12]" : "";
              var envP = p.pid && (compEnv[p.pid] || compEnv[p.pid+"+"]);   // 15/12/2026: com o cartão fechado, a linha também diz que o comprovante está indo ou que falhou
              if(envP){ status = envP.enviando ? "Enviando..." : "Não anexou"; stCor = envP.enviando ? "text-[#1D4ED8]" : "text-[#B91C1C]"; }
              var lin2 = function(r, v){ return e("div",{key:r, className:"flex min-h-7 items-center justify-between gap-3 border-b border-[#C9A13B]/30 px-2 text-[12px]"}, e("span",{className:"shrink-0"}, r), e("span",{className:"min-w-0 text-right"}, v)); };
              var TDB = "border-t border-[#C9A13B]/60 !text-[12px] ";
              return e(React.Fragment,{key:kP+"-"+i},
                e("tr",{"data-pagaberto":aberto ? "1" : undefined, role:"button", tabIndex:0, "aria-expanded":aberto, "aria-label":"Detalhes do pagamento", onClick:function(){ if(!aberto) setLancAberto(false); setPagAberto(aberto ? "" : kP); }, className:"h-7 cursor-pointer "+(aberto ? "bg-[#F8F3E8]" : "bg-white")},
                  e("td",{className:TDB+"border-r px-2 py-1 leading-4"}, [rotF, ctP, dtP].filter(Boolean).join(" · ")),
                  e("td",{className:TDB+"border-r px-2 py-1 text-right whitespace-nowrap "+MONO}, BK(vP)),
                  e("td",{className:TDB+"px-2 py-1 text-right whitespace-nowrap leading-4 "+stCor}, status, faltaComp && e("b",{className:"ml-1 text-[#B91C1C]", "aria-label":"Falta o comprovante"}, "!"), e(Icon,{n:aberto ? "chevrondown" : "chevron", s:11, className:"ml-1 inline-block align-middle text-[#8A6A12]"}))),
                aberto && e("tr",{key:"det", "data-pagaberto":"1"}, e("td",{colSpan:3, className:TDB+"bg-[#F6EFDF] p-0"}, e("div",{className:"flex flex-col"},   // 03/12/2026: sem esta marca, tocar em "Excluir lançamento" contava como toque fora e fechava o cartão antes do clique
                    dtP && lin2("Data", dtP),
                    !p.pid && lin2("Forma", rotF),
                    !p.pid && lin2("Comprovante", p.anexo ? "✓ Anexado" : "Não exigido"),
                    faltaComp && lin2("Comprovante", e("span",{className:"font-semibold text-[#B91C1C]"}, "Falta anexar")),
                    p.pid && (p.juntadoA ? lin2("Comprovante", "Mesmo comprovante · Pix único de "+BK(p.transferido||0)) : cartaoPag(p)),
                    p.jaPagoLink ? null : e("button",{type:"button", onClick:function(){
                        // 22/12/2026 (caso Fabila, acerto 1245): pagamento com comprovante ou confirmado no Financeiro o servidor não apaga. Antes a linha saía só da tela dela,
                        // ela lançava de novo e o acerto ficava com o Pix em dobro no Direcionar. Agora a tela avisa e não exclui; arquivo errado se corrige no Trocar.
                        var esX = p.pid && estPag(p);
                        if(esX && esX.pago){ window.alert("Este pagamento já foi confirmado pelo Financeiro e não pode ser excluído. Se estiver errado, fale com o Financeiro."); return; }
                        if(esX && esX.comp){ window.alert(esX.aguardando ? "Este pagamento já tem comprovante. Para excluir, toque primeiro em Remover, no comprovante, e depois em Excluir lançamento." : "Este pagamento já tem comprovante no Financeiro e não pode ser excluído.\n\nArquivo errado: toque em Trocar e escolha o certo.\nPagamento errado: fale com o Financeiro."); return; }
                        if(!window.confirm("Excluir o pagamento de "+BK(vP)+"?")) return;
                        if(p.pid && kitSel) d({type:"REP_PAG", op:"remover", kitId:kitSel.id, pid:p.pid, ctx:ctxPed(acertoForm.pagamentos.filter(function(x,j){return j!==i;}))});
                        setPagAberto(""); setAcertoForm(Object.assign({}, acertoForm, {pagamentos:acertoForm.pagamentos.filter(function(x,j){return j!==i;}), pagExcluidos:(acertoForm.pagExcluidos||[]).concat([p.pid || "i"+i])})); },   // pagExcluidos: a cópia salva continua "tão completa" e o lançamento excluído não volta ao reabrir o acerto
                      className:"h-8 w-full cursor-pointer px-2 text-right text-[11px] font-semibold text-[#B91C1C] underline"}, "Excluir lançamento"))))); };
            var CAIXA = "flex flex-col overflow-hidden rounded-lg border border-[#C9A13B]/60 bg-white text-[#111827]", BDRX = "border-t border-[#C9A13B]/40";
            var CABP = function(ch, t1, t3){ var th = "bg-[#F3EAD3] px-2 py-1 text-[11px] font-semibold leading-4 text-[#8A6A12] "; return e("thead",{key:"cab"+ch}, e("tr",{className:"h-7"}, e("th",{className:th+"border-r border-[#C9A13B]/60 text-left"}, t1), e("th",{className:th+"border-r border-[#C9A13B]/60 text-right"}, "Valor"), e("th",{className:th+"text-right"}, t3||"Status"))); };
            var TBL = function(k, id, head, rows){ return e("div",{key:k, id:id, className:"overflow-hidden rounded-lg ring-1 ring-[#C9A13B]/60 bg-white text-[12px] text-[#111827]"}, e("table",{className:"w-full table-fixed border-separate border-spacing-0 font-[Inter,sans-serif]"}, e("colgroup",null, e("col"), e("col",{style:{width:"5.5rem"}}), e("col",{style:{width:"7.25rem"}})), head, e("tbody",null, rows))); };
            var LD = function(k, rot, val, cor, forte){ return e("div",{key:k, className:"grid min-h-7 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 bg-white px-2 text-[13px] "+BDRX+(forte ? " font-semibold" : "")}, e("span",{className:"min-w-0"}, rot), e("span",{className:MONO+" whitespace-nowrap text-right "+cor}, val)); };
            return {pgs:pgs, vDiv:vDiv, vAc:vAc, linhaPag:linhaPag, CAIXA:CAIXA, BDRX:BDRX, CABP:CABP, LD:LD, TBL:TBL};
  };
  var calcAcertoScreen = kitSel && e("div",{"data-calc-acerto":"1", className:"flex flex-col gap-1.5 pb-72"},
    // MULTAS LIVRES (04/12/2026, Marcus): SUBSTITUI a regra de 02/11/2026 (somente leitura) e a de 26/11/2026 (o sistema calcula, ela só confirma). A representante adiciona, edita, retira e restaura as multas do próprio atendimento
    // a qualquer momento (antes, durante e depois do acerto), sem autorização da empresa; o cálculo automático continua e "Restaurar" volta a ele. Toda mudança pede justificativa e fica no histórico. Depois do acerto vira ajuste financeiro (domain/multas-livres.js).
    blocoAcordeao(1, "calendario", "#7C3AED", "Multas do acerto",
      (kitSel.remarcacoesLista||[]).length ? (kitSel.remarcacoesLista.length)+" remarcação(ões) · "+vezCobravel(kitSel.remarcacoesLista)+" com multa" : "Nenhuma remarcação neste kit",
      (function(){   // 05/12/2026 (Marcus): bloco fechado mostra só "Sem penalidades" ou o resumo do que foi aplicado
        var N0 = versaoSel && versaoSel.novas, a0 = N0 ? atrasoAcerto(acertoForm.atrasoDias||0, N0) : {comissaoPct:0, tudo:false}, r0 = versaoSel && versaoSel.remarcacao && vezAtual>0 ? versaoSel.remarcacao[Math.min(vezAtual, versaoSel.remarcacao.length)-1] : {comissaoPct:0}, ps = [], mv0 = dv.multasSoma||0;
        if(a0.tudo) ps.push("Perde tudo"); else if(a0.comissaoPct>0) ps.push("Atraso −"+a0.comissaoPct+" p.p."); if(r0.comissaoPct>0) ps.push("Remarcação −"+r0.comissaoPct+" p.p."); if(mv0>0) ps.push("Multa "+BK(mv0));
        // 07/12/2026 (diretoria): o cabeçalho mostra só um indicador curto; o detalhe (atraso, remarcação, multa) fica na tabela de dentro. O título nunca quebra.
        return e("span",{className:"flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold"}, ps.length ? (ps.length===1 ? "1 aplicada" : ps.length+" aplicadas") : (pen && pen.estado && (pen.estado.itens||[]).some(function(x){ return x.decisao==="pendente"; })) ? "Aguardando" : "Sem penalidades", checkOk); })(),   // 06/12/2026: sugestão ainda não confirmada não é "sem penalidades"
      (function(){
        var escR = versaoSel && versaoSel.remarcacao && vezAtual>0 ? versaoSel.remarcacao[Math.min(vezAtual, versaoSel.remarcacao.length)-1] : {comissaoPct:0, brindePct:0};
        var dias = acertoForm.atrasoDias||0, at = versaoSel && versaoSel.novas ? atrasoAcerto(dias, versaoSel.novas) : {comissaoPct:0, brindePct:0, tudo:false};
        var totC = at.tudo ? "Tudo" : "−"+Math.min(100, escR.comissaoPct+at.comissaoPct)+"%", totB = at.tudo ? "Tudo" : "−"+Math.min(100, escR.brindePct+at.brindePct)+"%";
        var rgAc = jaAcertado ? (s.acertosConsignado||[]).filter(function(r0){ return r0 && r0.kitId===kitSel.id && r0.tipo==="acerto" && !r0.cancelado; })[0] || null : null, porRep = (l && l.rep) || "";
        var mvAuto = rgAc ? (rgAc.memoria && rgAc.memoria.multaAuto!=null ? rgAc.memoria.multaAuto : (rgAc.multas||0)) : (dv.multaAuto||0), mvAtual = rgAc ? (rgAc.multas||0) : (dv.multasSoma||0), mvEd = rgAc ? !!(rgAc.memoria && rgAc.memoria.multaEditada) : !!dv.multaEditada;
        var mudaMultaValor = function(valor, just){ var agoraIso = new Date().toISOString();
          if(rgAc){ d({type:"ACERTO_MULTA_VALOR", id:kitSel.id, valor:valor, justificativa:just, por:porRep}); return; }
          d({type:"KIT_MULTA_VALOR", id:kitSel.id, valor:valor, anterior:dv.multasSoma||0, auto:dv.multaAuto||0, justificativa:just, por:porRep}); };   // antes de finalizar a multa mora no kit (sincroniza); a calculadora lê dali
        var livreOk = !!(versaoSel && versaoSel.novas) && !(dv.novas && !multasConferidas);
        // 07/12/2026 (diretoria, "simplificação definitiva do bloco Multas"): resumo de 3 linhas + Não aplicar | Editar (MultasResumo). UM sistema só:
        // antes de finalizar, com sugestões do sistema, as decisões vão para as MESMAS penalidades do pré-acerto (KIT_PENALIDADES); o resto pelo motor de sempre (KIT_MULTAS, multa do pendente).
        var usaPen = livreOk && !!pen && !jaAcertado, itsP = usaPen ? ((pen.estado && pen.estado.itens) || []) : [];
        var itAt = itsP.filter(function(x){ return x.tipo==="atraso"; })[0], itRem = itsP.filter(function(x){ return x.tipo!=="atraso"; })[0];
        var listaR = kitSel.remarcacoesLista||[], isentasR = listaR.length - vezAtual, paA = (kitSel.preAcerto||{}).auto || {};
        var autoM = {dias:itAt ? itAt.sugerido.dias : (paA.atrasoDias||0), vez:itRem ? itRem.sugerido.vez : (paA.cobraveis||0), multa:mvAuto};
        var aplicaMultas = function(v){ var por = porRep, em = Date.now(), tc = v.tocado || {}, est = usaPen ? pen.estado : null, mudouPen = false;
          if(est) itsP.forEach(function(x){ var ehAt = x.tipo==="atraso", alvo = ehAt ? v.dias : v.vez; if(!v.restaurar && !tc[ehAt ? "dias" : "vez"]) return;
            var sugX = ehAt ? x.sugerido.dias : x.sugerido.vez, dec = v.restaurar ? "confirmada" : alvo===0 ? "naoAplicada" : alvo===sugX ? "confirmada" : "editada";   // igual ao sugerido = confirmada
            var r0 = decidirPenalidade(est, x.id, dec, {aplicado:ehAt ? {dias:alvo} : {vez:alvo}, justificativa:"", por:por, em:em}); if(!r0.erro){ est = r0.estado; mudouPen = true; } });
          if(mudouPen) d({type:"KIT_PENALIDADES", id:kitSel.id, estado:est, confirmar:true, por:por});
          var foraDias = (v.restaurar || tc.dias) && !itAt, foraVez = (v.restaurar || tc.vez) && !itRem;   // o que não tem sugestão do sistema vai pelo motor de sempre
          if(foraDias || foraVez){ var ap = est ? aplicadasParaConta(est) : null;
            var dF = foraDias ? v.dias : ap ? ap.atrasoDias : (acertoForm.atrasoDias||0), vF = foraVez ? v.vez : ap ? listaR.filter(function(r0){ return !r0.auto && !r0.isenta; }).length+ap.vez : vezAtual;
            d({type:"KIT_MULTAS", id:kitSel.id, atrasoDias:dF, cobraveis:vF, isentas:isentasR, confirmada:true, editada:!v.restaurar, restaurar:!!v.restaurar && !usaPen, auto:paA.atrasoDias!=null ? paA : null, por:por,
              edicao:{campo:v.restaurar ? "restaurar" : "multas", de:vezAtual+" com multa, "+(acertoForm.atrasoDias||0)+" dias", para:vF+" com multa, "+dF+" dias", justificativa:"", origem:"manual"}}); }
          if(v.restaurar){ if(mvEd) mudaMultaValor(null, ""); } else if(tc.multa && Math.abs((v.multa||0)-mvAtual)>0.009) mudaMultaValor(v.multa, ""); };
        var naoAplicaTudo = function(){ aplicaMultas({dias:0, vez:0, multa:mvAtual, tocado:{dias:true, vez:true}}); };   // um clique: tira atraso e remarcação deste acerto; a multa sobre o pendente (regra à parte) não muda (07/12/2026); histórico guarda quem e quando
        var pendP = itsP.filter(function(x){ return x.decisao==="pendente"; }).length;
        var detalhes = e("div",{className:"flex flex-col gap-1.5"},
          e(PreAcertoRep,{key:"pl"+kitSel.id+"-"+(((kitSel.preAcerto||{}).edicoes||[]).length)+"-"+listaR.length, livre:true, embutido:true, kit:kitSel, versao:versaoSel, rev:sel.rev, prevista:previstaTxt, previstaIso:(l && l.data) || "", por:porRep, d:d, onVoltar:function(){}, onSalvar:function(){}}),
          e(HistoricoMultas,{itens:itensHistoricoMultas(kitSel, acertoForm, rgAc)}));
        return [
          dv.novas && !multasConferidas
            ? e("p",{key:"pend", className:"text-[13px]"}, "Confirme o pré-acerto.")
            : livreOk
              ? e(MultasResumo,{key:"mr"+kitSel.id, comissaoPct:Math.min(100, escR.comissaoPct+at.comissaoPct), brindePct:Math.min(100, escR.brindePct+at.brindePct), tudo:at.tudo, multa:mvAtual,
                  atual:{dias:acertoForm.atrasoDias||0, vez:vezAtual, multa:mvAtual}, auto:autoM, sugerido:usaPen ? {dias:itAt ? itAt.sugerido.dias : null, vez:itRem ? itRem.sugerido.vez : null} : null,
                  pendente:{dias:!!(itAt && itAt.decisao==="pendente"), vez:!!(itRem && itRem.decisao==="pendente")},   // 07/12/2026: sem a frase longa; o cabeçalho do bloco já diz "Aguardando"
                  prazo:prazoDe(versaoSel && versaoSel.novas), aoNaoAplicar:naoAplicaTudo, aoConfirmar:aplicaMultas, detalhes:detalhes})
              : e("div",{key:"cel", className:"border border-[#C9A13B]/60"}, e(TabelaPenalidades,{rem:escR, at:at})),
          at.tudo && e("p",{key:"jur", className:"text-[13px] font-bold"}, "60 dias ou mais: perde toda a comissão e todo o brinde. Vai para o jurídico (nota promissória).")];
      })()),
    blocoAcordeao(0, "lista", "#CA8A04", "Condicionais e bipagem",
      acertoForm.condicionaisSelecionadas.length ? acertoForm.condicionaisSelecionadas.length+" marcada(s) · "+pecasCondSelecionadas+" peças" : "Marque as condicionais em aberto conferidas",
      acertoForm.condicionaisSelecionadas.length ? badgeTxt(pecasCondSelecionadas+" peças","#CA8A04") : badgeTxt("Pendente","#64748B"),
      [e("div",{key:"ctab", className:"overflow-hidden rounded-lg border border-[#C9A13B]/60 bg-white text-[#111827]"},
        e("div",{className:"flex min-h-8 items-center justify-between gap-2 bg-[#F3EAD3] px-2.5"}, e("span",{className:"text-[11px] font-semibold text-[#8A6A12]"}, "Modalidade"), e("div",{className:"flex gap-1"}, [["padrao","Misto"],["prata","100% Prata"]].map(function(o){ var ativo = modalidadeSel===o[0];
          return e("button",{key:o[0], type:"button", onClick:function(){ trocarModalidade(o[0]); }, "aria-pressed":ativo, title:"Troca de modalidade: avisar com no mínimo 10 dias", className:"h-6 rounded-md px-2 text-[11px] font-semibold ring-1 "+(ativo ? (o[0]==="prata" ? "bg-[#334155] ring-[#334155] " : "bg-[#C9A13B] ring-[#C9A13B] ")+BR : "bg-white text-[#8A6A12] ring-[#C9A13B]/60")}, o[1]); }))),
        condicionaisRev.length===0
          ? e("p",{className:"border-t border-[#C9A13B]/40 px-2.5 py-1.5 text-[13px]"},"Nenhuma condicional em aberto cadastrada para essa revendedora.")
          : condicionaisRev.map(function(c){ var on = acertoForm.condicionaisSelecionadas.indexOf(c.numero)>=0, proxC = condProximoCiclo(condicionaisRev)[c.numero], pv = String(c.previsao||"").slice(0,10).split("-");
              return e("label",{key:c.numero, className:"flex min-h-7 cursor-pointer items-center gap-2 border-t border-[#C9A13B]/40 px-2.5 py-0.5 text-[13px]"},
                e("input",{type:"checkbox", className:"sr-only", checked:on, onChange:function(){ toggleCondicional(c.numero); }}),
                e("span",{className:"relative h-4 w-7 shrink-0 rounded-full transition-colors "+(on ? "bg-[#C9A13B]" : "bg-[#D9CFB3]")}, e("span",{className:"absolute top-0.5 size-3 rounded-full bg-white transition-all "+(on ? "left-[14px]" : "left-0.5")})),
                e("span",{className:"min-w-0 flex-1 leading-tight"}, e("b",{className:MONO+" font-semibold"}, c.numero),   // 06/12/2026 (Marcus): o título do bloco já diz "Condicional"; número e devolução na mesma linha. 04/12/2026 (Thalita): a devolução marca qual é o kit novo
                  pv.length===3 && e("span",{className:"ml-2 text-[11px] "+(proxC ? "font-semibold text-[#B45309]" : "text-[#6B7280]")}, (proxC ? "Kit novo · " : "")+"Devolução "+pv[2]+"/"+pv[1]+(proxC ? " · não volta neste acerto" : ""))),
                e("span",{className:MONO+" shrink-0 whitespace-nowrap text-right"}, c.pecas+" peças")); }),
        // 23/12/2026 (Vanessa, Silmara): condicional marcada que JÁ FECHOU na DevMaster sai da lista de abertas, mas continua no acerto e entra na bipagem
        // (fica de propósito, regra de 07/12/2026). Sem aparecer aqui, não dava para desmarcar: 095326 e 095493 de novembro entraram como 231 peças vendidas.
        // Agora ela aparece marcada, com aviso, e pode ser desmarcada.
        acertoForm.condicionaisSelecionadas.filter(function(n){ return !condicionaisRev.some(function(c){ return String(c.numero)===String(n); }); }).map(function(n){
          return e("label",{key:"fx"+n, className:"flex min-h-7 cursor-pointer items-center gap-2 border-t border-[#C9A13B]/40 px-2.5 py-0.5 text-[13px]"},
            e("input",{type:"checkbox", className:"sr-only", checked:true, onChange:function(){ toggleCondicional(n); }}),
            e("span",{className:"relative h-4 w-7 shrink-0 rounded-full bg-[#C9A13B] transition-colors"}, e("span",{className:"absolute left-[14px] top-0.5 size-3 rounded-full bg-white transition-all"})),
            e("span",{className:"min-w-0 flex-1 leading-tight"}, e("b",{className:MONO+" font-semibold"}, n),
              e("span",{className:"ml-2 text-[11px] font-semibold text-[#B45309]"}, "Fechada na DevMaster · desmarque se não é deste acerto"))); }),
        e("div",{className:"flex min-h-8 items-center justify-between gap-2 border-t border-[#C9A13B]/60 bg-[#F8F3E8] px-2.5 text-[13px] font-semibold"}, e("span",null,"Total selecionado"), e("span",{className:MONO}, pecasCondSelecionadas+" peças"))),
        // Conferência da bipagem (30/11/2026, Marcus): Total, Devolvidas e Não devolvidas. "Vendidas" só aparece depois, em Vendas e pagamentos.
        acertoForm.devolucaoBip && acertoForm.devolucaoBip.resumo && e("div",{key:"cres", className:"grid grid-cols-3 overflow-hidden rounded-lg border border-[#C9A13B]/60 bg-white text-center text-[#111827]"}, [["Total", acertoForm.devolucaoBip.resumo.saiu],["Devolvidas", acertoForm.devolucaoBip.resumo.voltaram],["Não devolvidas", acertoForm.devolucaoBip.resumo.saiu-acertoForm.devolucaoBip.resumo.voltaram]].map(function(c, k){
          return e("div",{key:c[0], className:"flex flex-col "+(k ? "border-l border-[#C9A13B]/40" : "")}, e("span",{className:"bg-[#F3EAD3] py-0.5 text-[11px] font-semibold text-[#8A6A12]"}, c[0]), e("b",{className:MONO+" py-1 text-[13px] font-semibold"}, String(c[1]))); })),
        pecasCarga.est==="erro" && pecasCarga.cod===codDm && e("p",{key:"cerr", role:"alert", className:"text-center text-[13px] font-semibold text-[#B91C1C]"}, pecasCarga.msg),
        expositoresRev.length>0 && e("div",{key:"cx", className:"flex flex-col gap-1.5 border-t border-white/10 pt-2"},
          e("p",{className:"text-[11px] font-bold uppercase tracking-wide text-[#8E8E93]"},"Expositores com a revendedora"),
          expositoresRev.map(function(x){ var on = (acertoForm.expositoresMarcados||[]).indexOf(x.id)>=0;
            return e("label",{key:x.id, className:"flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 "+(on?"bg-amber-200/15":"bg-white/5")},
              e("span",{className:"flex items-center gap-2 text-[13px]"}, e("input",{type:"checkbox", checked:on, onChange:function(){
                var m = acertoForm.expositoresMarcados||[]; setAcertoForm(Object.assign({}, acertoForm, {expositoresMarcados: on ? m.filter(function(i){return i!==x.id;}) : m.concat([x.id])})); }}), x.qtd+" "+x.nome.toLowerCase()),
              e("span",{className:"text-[11px] text-[#8E8E93]"}, on ? "conferido" : "com ela")); })),
        e("div",{key:"cbt", className:"grid gap-1.5 "+(acertoForm.condicionaisSelecionadas.length>0 && codDm ? "grid-cols-2" : "grid-cols-1")},
          e("button",{type:"button", onClick:function(){ setCondFormAberto(!condFormAberto); }, className:"h-10 min-w-0 rounded-lg border border-[#C9A13B] bg-[#F8F3E8] text-[13px] font-semibold text-[#8A6A12]"}, "+ Condicional"),   // 07/12/2026: mesma peça de botão da calculadora (40 px, 13 px)
          acertoForm.condicionaisSelecionadas.length>0 && codDm && e("button",{onClick:abrirBipagem, disabled:carregandoPecas, "aria-busy":carregandoPecas, className:"flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold disabled:opacity-70 "+BR2, style:{background:"#C9A13B"}},
          carregandoPecas && e("span",{className:"size-4 animate-spin rounded-full border-2 border-current border-t-transparent"}),
          carregandoPecas ? "Carregando peças..." : pecasCarga.est==="erro" && pecasCarga.cod===codDm ? "Tentar novamente" : acertoForm.devolucaoBip && (acertoForm.devolucaoBip.resumo || Object.keys(acertoForm.devolucaoBip.lidos||{}).length) ? "Continuar bipagem" : "Bipar peças")),
        condFormAberto && e("div",{key:"cm", className:"flex flex-col gap-1.5 rounded-xl bg-white/5 p-2.5"},   // só abre ao tocar em + Condicional (02/11/2026, Marcus): Código, Peças e Adicionar
          e("div",{className:"flex items-center gap-1.5"},
            e("button",{type:"button", "aria-label":"Fechar sem adicionar", onClick:function(){ setCondFormAberto(false); setCondManual({numero:"", pecas:""}); }, className:"grid size-6 shrink-0 place-items-center text-[13px] text-[#8A6A12]"}, "×"),
            e("input",{value:condManual.numero, inputMode:"numeric", placeholder:"Código", "aria-label":"Código da condicional", onChange:function(ev){ setCondManual(Object.assign({}, condManual, {numero:ev.target.value.replace(/[^0-9]/g,"").slice(0,8)})); },
              className:"h-8 min-w-0 flex-1 rounded-lg bg-black/50 px-2 text-[13px] text-white outline-none ring-1 ring-white/10 "+MONO}),
            e("input",{value:condManual.pecas, inputMode:"numeric", placeholder:"Peças", "aria-label":"Quantidade de peças", onChange:function(ev){ setCondManual(Object.assign({}, condManual, {pecas:ev.target.value.replace(/[^0-9]/g,"").slice(0,4)})); },
              className:"h-8 w-[4.2rem] shrink-0 rounded-lg bg-black/50 px-2 text-center text-[13px] text-white outline-none ring-1 ring-white/10 "+MONO}),
            e("button",{disabled:!condManual.numero || !(+condManual.pecas>0), onClick:function(){ d({type:"REV_COND_ADD", rev:sel.rev, numero:condManual.numero, pecas:+condManual.pecas});
              setAcertoForm(Object.assign({}, acertoForm, {condicionaisSelecionadas:acertoForm.condicionaisSelecionadas.concat([condManual.numero])})); setCondManual({numero:"", pecas:""}); setCondFormAberto(false); },
              className:"h-8 shrink-0 rounded-lg px-3 text-[13px] font-bold disabled:opacity-40 "+BR2, style:{background:"#C9A13B"}}, "Adicionar")))]),   // 26/11/2026 (Marcus): saiu o botão "Peças vendidas" (anotar na mão); agora o total de vendidas vem do bip (peças que voltaram)
    blocoAcordeao(2, "star", "#D97706", "Crédito de garantia",
      acertoForm.garantia>0 ? "Desconto de "+BK(acertoForm.garantia)+" na venda" : credGarantia>0 ? BK(credGarantia)+" disponível · confirme o uso" : "Sem desconto de garantia",
      checkOk,
      [(function(){ var todosC = credsDaRev(), lista = todosC.filter(function(c){ var sd = typeof c.saldo==="number" ? c.saldo : c.valor; return !c.usado && !c.cancelado && sd>0; }), vlDisp = function(c){ return typeof c.saldo==="number" ? c.saldo : c.valor; }, CEL = "flex min-h-8 min-w-0 items-center bg-white px-2 text-[13px]", CAB = "flex h-7 items-center justify-center bg-[#F3EAD3] px-2 text-[11px] font-semibold text-[#8A6A12]", CI = "h-8 min-w-0 rounded-lg bg-[#F4F5F7] px-2 text-[13px] text-[#111827] outline-none ring-1 ring-[#C9A13B]/50";
        var ajusta = function(v){ setAcertoForm(function(f){ return Object.assign({}, f, {garantia:Math.max(0, Math.round(((f.garantia||0)+v)*100)/100)}); }); };
        var lancar = function(){ var v = Math.round((gm.valor||0)*100)/100, cod = gm.cod.trim().toUpperCase(), mot = gm.motivo.trim();
          if(!cod || !(v>0) || !mot){ setGm(Object.assign({}, gm, {erro:"Preencha referência, valor e motivo.", ok:""})); return; }
          // 24/12/2026 (Leonardo, caso Ana Claudia): várias peças no mesmo acerto, inclusive duas iguais (mesma referência e valor). O formulário fica aberto e limpo para a próxima peça; lançou errado = "Excluir" na linha.
          d({type:"GR", op:"credito_add", revendedora:sel.rev, cod:cod, valor:v, obs:mot, origem:"Manual", por:l.rep||"Representante"}); ajusta(v); setGm({aberto:true, cod:"", valor:null, motivo:mot, erro:"", ok:"Crédito de "+BK(v)+" lançado. Lance a próxima peça, se tiver."}); };
        return e("div",{key:"g1", className:"flex flex-col gap-1.5"},
          e("div",{className:"grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)] gap-px overflow-hidden rounded-lg border border-[#C9A13B]/60 bg-[#C9A13B]/40"},
            e("span",{className:CAB+" !justify-start"}, "Referência"), e("span",{className:CAB}, "Origem"), e("span",{className:CAB+" !justify-end"}, "Valor"),
            lista.length ? lista.map(function(c){ var man = c.origem==="Manual";
              return e(React.Fragment,{key:c.id},
                e("span",{className:CEL+" break-all", title:c.obs||""}, c.cod || c.obs || c.id),
                e("span",{className:CEL+" flex-col justify-center gap-0.5 text-center"}, e("span",null, man ? "Manual" : "Garantias"), man && e("button",{type:"button", onClick:function(){ d({type:"GR", op:"credito_del", id:c.id}); ajusta(-c.valor); }, "aria-label":"Excluir crédito manual", className:"text-[11px] text-[#B91C1C] underline"}, "Excluir")),
                e("span",{className:CEL+" justify-end"}, BK(vlDisp(c)))); })   // 06/12/2026 (Marcus): só crédito liberado e disponível; usado, cancelado e riscado ficam só na tela de Créditos de Garantias
              : e("span",{className:CEL+" col-span-3 justify-center text-[#374151]"}, "Nenhum crédito liberado pela Garantia.")),
          e("div",{className:"flex min-h-8 items-center justify-between gap-2 rounded-lg border border-[#C9A13B]/60 bg-[#F8F3E8] px-2 text-[13px] font-semibold text-[#111827]"}, e("span",null,"Total disponível"), e("span",{className:MONO+" whitespace-nowrap"}, BK(Math.round(lista.reduce(function(t, c){ return t+vlDisp(c); }, 0)*100)/100))),
          lista.length>0 && (acertoForm.garantiaConf===true
            ? e(React.Fragment,null,
              e("div",{className:"flex min-h-8 items-center justify-between gap-2 rounded-lg border border-[#C9A13B]/60 bg-white px-2 text-[13px]"},
                e("span",{className:"font-semibold text-[#15803D]"}, "Uso confirmado · − "+BK(acertoForm.garantia)+" na venda"),
                e("button",{type:"button", onClick:function(){ setAcertoForm(function(f){ return Object.assign({}, f, {garantiaConf:false, garantiaNaoUsar:true, garantia:0, garantiaParcial:null, garantiaOferecida:credGarantia}); }); }, className:"h-6 shrink-0 rounded-md bg-white px-2 text-[11px] font-bold text-[#1F1A10] ring-1 ring-[#C9A13B]/50"}, "Não utilizar")),
              // 15/12/2026 (Leonardo): pode usar só parte do crédito (acima do total = usa tudo). A sobra continua como crédito da revendedora.
              e("div",{className:"grid grid-cols-[minmax(0,1fr)_7.5rem] items-center gap-2"},
                e("span",{className:"text-[13px] text-[#374151]"}, "Usar neste acerto"),
                e(CampoReaisAuto,{value:garUsarDe(acertoForm), label:"Valor do crédito a usar neste acerto", onChange:function(v){ setAcertoForm(function(f){ return Object.assign({}, f, {garantiaParcial:Math.min(Math.max(Number(v)||0, 0), credGarantia)}); }); }, className:CI+" text-right"})),
              garUsarDe(acertoForm)<credGarantia && e("p",{className:"text-[13px] text-[#8A6A12]"}, "Fica guardado para o próximo acerto: "+BK(Math.round((credGarantia-garUsarDe(acertoForm))*100)/100)))
            : e("button",{type:"button", onClick:function(){ setAcertoForm(function(f){ return Object.assign({}, f, {garantiaConf:true, garantiaNaoUsar:false, garantia:credGarantia, garantiaParcial:null, garantiaOferecida:0}); }); }, className:"h-8 w-full rounded-lg bg-[#C9A13B] text-[13px] font-semibold text-[#1F1B0E]"}, "Confirmar uso do crédito · "+BK(credGarantia)+(lista.length>1 ? " ("+lista.length+" créditos)" : ""))),   // 06/12/2026 (Marcus): só abate da venda depois de confirmar; "Não utilizar" desfaz na hora
          e("button",{type:"button", "aria-expanded":gm.aberto, onClick:function(){ setGm(Object.assign({}, gm, {aberto:!gm.aberto, erro:"", ok:""})); }, className:"flex h-8 w-full items-center justify-center rounded-lg border border-dashed border-[#C9A13B] text-[13px] font-semibold text-[#8A6A12]"}, "+ Lançar crédito manual"),
          gm.aberto && e("div",{className:"grid grid-cols-2 gap-[6px]"},
            e("input",{value:gm.cod, placeholder:"Código ou referência", "aria-label":"Código ou referência da peça", onChange:function(ev){ setGm(Object.assign({}, gm, {cod:ev.target.value, erro:"", ok:""})); }, className:CI}),
            e(CampoReaisAuto,{value:gm.valor, label:"Valor do crédito", onChange:function(v){ setGm(Object.assign({}, gm, {valor:v, erro:""})); }, className:CI+" text-right"}),
            e("input",{value:gm.motivo, placeholder:"Motivo do lançamento", "aria-label":"Motivo do lançamento", onChange:function(ev){ setGm(Object.assign({}, gm, {motivo:ev.target.value, erro:""})); }, className:CI+" col-span-2"}),
            gm.erro && e("p",{className:"col-span-2 text-[13px] text-[#B91C1C]"}, gm.erro),
            !gm.erro && gm.ok && e("p",{className:"col-span-2 text-[13px] font-semibold text-[#15803D]"}, gm.ok),
            e("button",{type:"button", onClick:lancar, className:"col-span-2 h-8 rounded-lg bg-[#C9A13B] text-[13px] font-semibold text-[#1F1B0E]"}, "Lançar crédito"))); })()]),
    // Trocas, layout 1 (aprovado pelo Marcus em 02/11/2026): lista das trocas lançadas, "+ Troca" abre um formulário em 3 passos (tipo → peça quebrada → peça nova) com a conta ao vivo.
    blocoAcordeao(8, "undo", "#EA580C", "Trocas",
      (acertoForm.trocas||[]).length ? acertoForm.trocas.length+" troca(s) · "+(dv.trocasAjuste>=0 ? "soma " : "desconta ")+BK(Math.abs(dv.trocasAjuste))+" na venda" : "Peça quebrada trocada por outra",
      checkOk,
      (function(){
        var lista = acertoForm.trocas||[], formAberto = lista.length===0 || trocaFormAberto, tipoT = trocaIn.tipo;
        var ajDe = function(t){ return t.tipo==="anterior" ? (t.novaValor||0)-(t.antigaValor||0) : (t.novaValor||0); };
        var sinalT = function(v){ return (v>=0 ? "+ " : "− ")+BK(Math.abs(v)); };
        var regraTxt = tipoT==="anterior" ? "Entra na venda só a diferença: nova menos quebrada. Se a nova for mais barata, desconta." : "A peça nova entra na venda pelo valor cheio e a quebrada volta para a empresa.";
        var okA = codigoPecaValido(trocaIn.antigaCod) && trocaIn.antigaValor>0, okN = codigoPecaValido(trocaIn.novaCod) && trocaIn.novaValor>0;
        var ajuste = ajDe({tipo:tipoT, antigaValor:trocaIn.antigaValor, novaValor:trocaIn.novaValor});
        var btnT = "h-8 flex-1 rounded-lg text-[11px] font-bold disabled:opacity-40 ";
        var fechaForm = function(){ setTrocaIn(TROCA_VAZIA); setPassoTroca(1); setTrocaFormAberto(false); };
        var liberado = function(n){ return n===1 || (n===2 && !!tipoT) || (n===3 && !!tipoT && okA); };
        var passos = e("div",{key:"tp", className:"flex items-center justify-center gap-4"}, ["Tipo","Quebrada","Nova"].map(function(nome, i){ var on = passoTroca===i+1, lib = liberado(i+1);
          return e("button",{key:nome, type:"button", disabled:!lib, onClick:function(){ setPassoTroca(i+1); }, className:"flex h-8 items-center justify-center gap-1.5 text-[11px] font-bold "+(on ? "" : "opacity-50")},
            e("i",{className:"grid size-5 place-items-center rounded-full bg-[#C9A13B] text-[11px] not-italic txt-branco"}, i+1), nome); }));
        var corpo = passoTroca===1 ? [
            e("p",{key:"p1q", className:"text-center text-[11px] font-bold"}, "A peça que voltou quebrada é…"),
            e("div",{key:"p1", className:"grid grid-cols-2 gap-1.5"}, [["mes","Deste kit","comprada neste mês"],["anterior","De outro mês","já foi paga"]].map(function(o){ var on = tipoT===o[0];
              return e("button",{key:o[0], onClick:function(){ setTrocaIn(Object.assign({}, trocaIn, {tipo:o[0]})); }, "aria-pressed":on,
                className:"flex h-10 flex-col items-center justify-center rounded-lg text-[11px] font-bold leading-tight "+(on ? "bg-[#C9A13B] txt-branco" : "bg-white/10")}, e("span",null,o[1]), e("span",{className:"font-medium"}, o[2])); })),
            tipoT && e("p",{key:"p1r", className:"text-[11px]"}, regraTxt),
            e("div",{key:"p1b", className:"flex gap-2"},
              lista.length>0 && e("button",{onClick:fechaForm, className:btnT+"bg-white/10"}, "Cancelar"),
              e("button",{disabled:!tipoT, onClick:function(){ setPassoTroca(2); }, className:btnT+ouro}, "Continuar"))]
          : passoTroca===2 ? [
            e("p",{key:"p2t", className:"text-[11px] font-bold"}, "Peça que voltou quebrada"),
            e("div",{key:"p2", className:"flex gap-1.5"},
              e("input",{value:trocaIn.antigaCod, placeholder:"AB123", autoCapitalize:"characters", "aria-label":"Código da peça quebrada", onChange:function(ev){ setTrocaIn(Object.assign({}, trocaIn, {antigaCod:limitarCodigo(ev.target.value)})); },
                className:"h-8 w-[6.2rem] shrink-0 rounded-lg bg-black/50 px-2 text-[13px] font-semibold text-white outline-none ring-1 ring-white/10 "+MONO+" uppercase"}),
              e(CampoReais,{value:trocaIn.antigaValor, label:"Valor da peça quebrada", onChange:function(v){ setTrocaIn(Object.assign({}, trocaIn, {antigaValor:v})); }, className:"h-8 min-w-0 flex-1 rounded-lg bg-black/50 px-2 text-right text-[13px] text-white outline-none ring-1 ring-white/10 "+MONO})),
            e("div",{key:"p2b", className:"flex gap-2"},
              e("button",{onClick:function(){ setPassoTroca(1); }, className:btnT+"bg-white/10"}, "Voltar"),
              e("button",{disabled:!okA, onClick:function(){ setPassoTroca(3); }, className:btnT+ouro}, "Continuar"))]
          : [
            e("p",{key:"p3t", className:"text-[11px] font-bold"}, "Peça nova que ela ficou"),
            e("div",{key:"p3", className:"flex gap-1.5"},
              e("input",{value:trocaIn.novaCod, placeholder:"CD456", autoCapitalize:"characters", "aria-label":"Código da peça nova", onChange:function(ev){ setTrocaIn(Object.assign({}, trocaIn, {novaCod:limitarCodigo(ev.target.value)})); },
                className:"h-8 w-[6.2rem] shrink-0 rounded-lg bg-black/50 px-2 text-[13px] font-semibold text-white outline-none ring-1 ring-white/10 "+MONO+" uppercase"}),
              e(CampoReais,{value:trocaIn.novaValor, label:"Valor da peça nova", onChange:function(v){ setTrocaIn(Object.assign({}, trocaIn, {novaValor:v})); }, className:"h-8 min-w-0 flex-1 rounded-lg bg-black/50 px-2 text-right text-[13px] text-white outline-none ring-1 ring-white/10 "+MONO})),
            e("div",{key:"p3l", className:"flex min-h-8 items-center justify-between border-t-2 border-[#C9A13B] text-[11px]"},
              e("span",null, tipoT==="anterior" ? "Entra na venda (nova − quebrada)" : "Entra na venda (valor da nova)"),
              e("b",{className:MONO+" text-[13px]"}, sinalT(ajuste))),
            e("div",{key:"p3b", className:"flex gap-2"},
              e("button",{onClick:function(){ setPassoTroca(2); }, className:btnT+"bg-white/10"}, "Voltar"),
              e("button",{disabled:!okN, onClick:function(){ setAcertoForm(Object.assign({}, acertoForm, {trocas:lista.concat([trocaIn])})); fechaForm(); }, className:btnT+ouro}, "Lançar troca"))];
        return [
          e("div",{key:"tt", className:"overflow-hidden rounded-xl border border-[#C9A13B]/60 bg-white"},
            e("div",{className:"flex h-8 items-center justify-between bg-[#F3EAD3] px-2.5"},
              e("p",{className:"text-[11px] font-semibold text-[#8A6A12]"}, "Trocas lançadas"),
              e("button",{onClick:function(){ if(trocaFormAberto){ fechaForm(); } else { setTrocaIn(TROCA_VAZIA); setPassoTroca(1); setTrocaFormAberto(true); } }, className:"h-6 rounded-md px-3 text-[11px] font-bold "+BR2, style:{background:"#C9A13B"}}, trocaFormAberto ? "Cancelar" : "+ Trocar peça")),
            lista.length===0 && e("p",{className:"px-2.5 py-1.5 text-[13px]"}, "Nenhuma troca lançada."),
            lista.length>0 && e("table",{className:"w-full border-collapse"},   // 06/12/2026 (Marcus): trocas lançadas em tabela compacta (Origem, Destino, Observação, Diferença, Ação); a lógica das trocas não mudou
              e("thead",null, e("tr",null, [["Origem","text-left"],["Destino","text-left"],["Observação","text-left"],["Diferença","text-right"],["","text-center"]].map(function(h, k){ return e("th",{key:k, className:ESTILO_PRE.TH+" "+h[1]}, h[0]); }))),
              e("tbody",null, lista.map(function(t,i){ var aj = ajDe(t);
                return e("tr",{key:"t"+i},
                  e("td",{className:ESTILO_PRE.TD+" "+MONO+" font-semibold"}, t.antigaCod),
                  e("td",{className:ESTILO_PRE.TD+" "+MONO+" font-semibold"}, t.novaCod),
                  e("td",{className:ESTILO_PRE.TD+" text-[11px] leading-tight"}, t.tipo==="anterior" ? "De outro mês · já foi paga" : "Deste kit · comprada neste mês"),
                  e("td",{className:ESTILO_PRE.TD+" "+MONO+" whitespace-nowrap text-right font-semibold"}, sinalT(aj)),
                  e("td",{className:ESTILO_PRE.TD+" text-center"}, e("button",{type:"button", onClick:function(){ setAcertoForm(Object.assign({}, acertoForm, {trocas:lista.filter(function(y,j){return j!==i;})})); }, "aria-label":"Remover troca "+t.antigaCod, className:"h-5 w-5 rounded-md text-[13px] leading-none ring-1 ring-[#C9A13B]/50"}, "×"))); }))),
            lista.length>0 && e("div",{className:"flex min-h-8 items-center justify-between border-t border-[#C9A13B]/60 bg-[#F8F3E8] px-2.5"},
              e("span",{className:"text-[13px] font-semibold"}, "Ajuste na venda"),
              e("b",{className:MONO+" text-[13px]"}, sinalT(dv.trocasAjuste)))),
          formAberto && e("div",{key:"tf", className:"flex flex-col gap-2 rounded-xl bg-white/5 p-1.5"}, passos, corpo),
          ];
      })()),
    // DÍVIDA ANTERIOR (30/11/2026, Marcus): bloco próprio antes de Brindes. Só a dívida: valor em aberto, pagamentos, conferência manual e saldo. Nada disso entra em Vendas e pagamentos.
    previaBase && (function(){
      var U = pagUI(), pgs = U.pgs, temDiv0 = dv.dividaAnterior>0.009, faltaDiv0 = Math.max(0, Math.round((dv.dividaAnterior-dv.abateDivida)*100)/100), pagsDiv = pgs.filter(function(p){ return !p.solicitacao && U.vDiv(p)>0.009; });
      var dm = acertoForm.dividaManual || null, CX = "h-8 w-full min-w-0 rounded-lg bg-white px-2 text-[13px] text-[#111827] outline-none ring-1 ring-[#C9A13B]/60", porQuem = (s.usuario && nomeDe(s.usuario)) || l.rep || "Representante";
      return blocoAcordeao(9, "caixa", "#B91C1C", "Dívida anterior", temDiv0 ? "Falta "+BK(faltaDiv0) : "Sem dívida",
        faltaDiv0>0.009 ? badgeTxt("Em aberto","#DC2626") : checkOk,   // 07/12/2026: sem dívida ou quitada = bloco concluído
        [e("div",{key:"dvbox", className:U.CAIXA},
            U.LD("dvab", "Valor em aberto", BK(dv.dividaAnterior), ""),
            U.LD("dvpg", "Total pago", BK(dv.abateDivida), dv.abateDivida>0.009 ? "text-[#15803D]" : ""),
            U.LD("dvfl", "Falta pagar", BK(faltaDiv0), faltaDiv0>0.009 ? "text-[#DC2626]" : "text-[#15803D]", true)),
          // 07/12/2026 (Marcus): pagamento da dívida = o MESMO lançamento de Vendas e pagamentos (forma, valor, comprovante; Pix vai ao Direcionar com a parte "dívida anterior"). Tabela Forma de pagamento | Valor | Status.
          pagsDiv.length>0 && U.TBL("dvpags", null, U.CABP("dv", "Forma de pagamento"), pgs.map(function(p,i){ return !p.solicitacao && U.vDiv(p)>0.009 ? U.linhaPag(p,i,"divida") : null; })),
          faltaDiv0>0.009 && !jaAcertado && !(lancAberto && lancDest==="divida") && e("button",{key:"pagdiv", type:"button", onClick:function(){ pidLanc.current = null; setPagAberto(""); setLancDest("divida"); setLancForm(Object.assign({}, LANC_VAZIO, {valor:faltaDiv0})); setLancAberto(true); }, className:"h-8 w-full cursor-pointer rounded-lg text-[13px] font-semibold ring-1 ring-[#C9A13B]/60", style:{background:"#F6EFDF", color:"#7A5D12"}}, "Lançar pagamento"),
          formLanc("divida"),
              // 07/12/2026 (Marcus): lançar dívida anterior = só o valor, Lançar e Cancelar. Quem lançou e quando ficam guardados (por, em), sem aparecer. Dívida que o sistema já tem não se lança de novo.
              !jaAcertado && !dmAberto && (!temDiv0 || dv.dividaManualAtiva) && e("button",{key:"dmb", type:"button", onClick:function(){ setDmf({valor:dm ? dm.valor : null, ref:"", obs:""}); setDmAberto(true); }, className:"h-8 w-full cursor-pointer rounded-lg text-[13px] font-semibold ring-1 ring-[#C9A13B]/60", style:{background:"#F6EFDF", color:"#7A5D12"}}, dm ? "Corrigir dívida anterior" : "Lançar dívida anterior"),
              dmAberto && e("div",{key:"dmf", className:"flex flex-col gap-1.5 rounded-lg border border-[#C9A13B]/60 bg-white p-2"},
                e(CampoDinheiro,{value:dmf.valor, label:"Valor da dívida anterior", onChange:function(v){ setDmf(Object.assign({}, dmf, {valor:v})); }, className:CX+" text-right font-semibold"}),
                e("div",{className:"grid grid-cols-2 gap-2"},
                  e("button",{type:"button", onClick:function(){ setDmAberto(false); }, className:"h-10 rounded-lg text-[13px] font-semibold ring-1 ring-[#C9A13B]/60", style:{background:"#F6EFDF", color:"#7A5D12"}}, "Cancelar"),
                  e("button",{type:"button", disabled:!(dmf.valor>0 || dm), onClick:function(){ setAcertoForm(Object.assign({}, acertoForm, {dividaManual:dmf.valor>0 ? {valor:Math.round(dmf.valor*100)/100, ref:"", obs:"", por:porQuem, em:Date.now()} : null})); setDmAberto(false); setDmf({valor:null, ref:"", obs:""}); }, className:"h-10 rounded-lg text-[13px] font-semibold disabled:opacity-40 "+BR2, style:{background:"#C9A13B"}}, "Lançar")))]);
    })(),
    blocoAcordeao(4, "presente", "#DB2777", "Brindes",
      !previaAcerto ? "Disponível a partir de "+BK(faixaMinBrinde===Infinity?500:faixaMinBrinde)
        : brindeBloqueio ? brindeBloqueio.curto
        : acertoForm.brindes.length ? acertoForm.brindes.length+" peça(s) · "+(excedenteBrinde>0 ? "Excedente "+BK(excedenteBrinde) : "Normal "+BK(confBrinde.restanteNormal))
        : "Normal "+BK(libN)+" · Select "+BK(libS),
      !previaAcerto ? badgeTxt("—","#374151") : brindeBloqueio ? badgeTxt("Bloqueado","#DC2626") : excedenteBrinde>0 ? badgeTxt("Excedente","#F59E0B") : pagamentoParcial ? badgeTxt(N1(previaAcerto.fatorPagamento*100)+"%","#D97706") : checkOk,
      [!previaAcerto ? e("p",{key:"b0", className:"text-[13px] text-[#8E8E93]"},"Preencha as vendas e os pagamentos para ver os brindes.")
        : brindeBloqueio && brindeBloqueio.porPagamento ? e(React.Fragment,{key:"bp"},
            e("div",{key:"avc", role:"alert", className:"flex flex-col rounded-lg border border-[#C9A13B]/60 bg-white px-2 py-1 text-[13px] text-[#111827]"}, faltaAtual>0.009 && e("b",{className:"font-semibold text-[#B45309]"}, "Falta "+BK(faltaAtual)+" para liberar os brindes"), e("span",{className:"text-[11px] text-[#5B4410]"}, brindeBloqueio.aguardando && !(confBrinde && confBrinde.excedente>0.009) ? "Lance o pagamento em Vendas e pagamentos. Os brindes escolhidos ficam guardados." : "Retire o excedente ou conclua o pagamento")),   // 11/12/2026: sem pagamento lançado e brinde dentro do direito, não há excedente a retirar
            blocoBrindesNovo(),
            e("button",{key:"bokp", disabled:true, className:"h-10 w-full cursor-not-allowed rounded-lg text-[13px] font-semibold opacity-50 "+BR2, style:{background:"#C9A13B"}}, "Confirmar brindes depois do pagamento"))
        : brindeBloqueio ? e("div",{key:"bl", className:"flex flex-col gap-1.5 rounded-xl bg-white/5 p-2.5 ring-1 ring-white/10"},
            e("p",{className:"text-[13px] font-bold text-amber-200"}, "Brinde bloqueado. "+brindeBloqueio.frase))
        : e(React.Fragment,{key:"br"},
            // 07/12/2026 (diretoria): a penalidade do brinde fica na 2ª linha do título; o texto explicativo e o aviso do excedente saíram (o valor está na linha "Excedente a pagar")
            avisoBrinde && e("p",{key:"bavi", className:"rounded-lg border border-[#C9A13B]/60 bg-white px-2 py-1 text-[13px] font-semibold text-[#B45309]", role:"alert"}, "Retire o excedente ou conclua o pagamento"),
            blocoBrindesNovo(),
            e("button",{key:"bok", onClick:function(){ if(travaExcedente){ irPagar(); return; } setAcertoForm(Object.assign({}, acertoForm, {brindesOk:true})); setBlocoAberto(3); },
              className:"h-10 w-full rounded-lg text-[13px] font-semibold "+BR2, style:{background:"#C9A13B"}}, travaExcedente ? (excedenteBrinde>0.009 ? "OK, pagar a diferença" : "OK, completar o pagamento") : acertoForm.brindesOk ? "✓ Brindes confirmados" : "OK, escolhi os brindes"))],
      // 2ª linha do título: as penalidades que reduziram o brinde (remarcação, atraso, falta de pagamento)
      previaAcerto && !brindeBloqueio ? [previaAcerto.descontoRemarcacao.brindePct>0 ? "Remarcação −"+previaAcerto.descontoRemarcacao.brindePct+"%" : "", previaAcerto.atrasoBrindePct>0 ? "Atraso −"+Math.round(previaAcerto.atrasoBrindePct)+"%" : "", previaAcerto.fatorPagamento<1 ? "Pagamento −"+Math.round(100-previaAcerto.fatorPagamento*100)+"%" : ""].filter(Boolean).join(" · ") : ""),
    // 26/11/2026 (Marcus): saiu o bloco Kit apoio bolsinhas. O MP0063 é peça como qualquer outra: vai no bip, e o que não voltar já conta como vendido.
    blocoAcordeao(3, "grafico", "#2563EB", "Vendas e pagamentos",
      !previaBase ? "Preencha o valor vendido" : quitado ? BK(acertoForm.vendaBruta)+" · quitado" : BK(acertoForm.vendaBruta)+" · restante "+BK(restanteTotal),
      !previaBase ? badgeTxt("Pendente","#64748B") : quitado ? checkOk : acertoForm.recusouNegociar || acordoValido ? checkOk : badgeTxt("","#64748B"),
      [(function(){
        // QUADRO DE 27/11/2026 (recuperado em 28/11/2026): rótulo à esquerda, valor à direita, fundo claro. Valor vendido NÃO é digitado: vem da bipagem das peças que voltaram.
        // Só a revendedora sem código na DevMaster (sem peças para bipar) continua com o campo.
        var LIN = function(k, rot, val, cls){ return e("div",{key:k, className:"grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t border-[#C9A13B]/40 px-2.5 first:border-t-0 "+(cls||"")}, e("span",{className:"flex min-h-8 items-center text-[13px]"}, rot), e("span",{className:MONO+" flex min-h-8 items-center justify-end whitespace-nowrap text-right text-[13px]"}, val)); };
        var campoV = "h-7 w-[7.5rem] rounded-lg bg-white px-2 text-right text-[13px] text-[#111827] outline-none ring-1 ring-[#C9A13B]/60";
        // Cobranças sem comissão, uma linha por tipo (30/11/2026, Marcus): Materiais de apoio e Bolsinhas somam inteiros depois da comissão; o detalhe das peças fica recolhido. A lista fecha com o total do motor.
        var cob = [], r2f = function(n){ return Math.round(n*100)/100; };
        if(previaAcerto){
          var grp = {apo:{k:"apo", desc:"Materiais de apoio", itens:[], valor:0}, bol:{k:"bol", desc:"Bolsinhas", itens:[], valor:0}};
          matItens.forEach(function(m){ var g = /^MP0063/i.test(m.codigo) ? grp.bol : grp.apo, n = Math.max(1, m.qtd||1); for(var un = 0; un<n; un++) g.itens.push({codigo:m.codigo, qtd:1, unit:m.valor}); g.valor += m.valor*n; });   // 03/12/2026 (Marcus): peça com 2 unidades nunca agrupa: uma linha por unidade, mesmo com o mesmo código
          var difMat = r2f((dv.materiaisValor||0)-matItens.reduce(function(t0, m){ return t0+m.valor*Math.max(1, m.qtd||1); }, 0));
          if(difMat>0.009) grp.apo.valor += difMat;
          [grp.apo, grp.bol].forEach(function(g){ if(g.valor>0.009) cob.push({k:g.k, desc:g.desc, valor:r2f(g.valor), itens:g.itens}); });
          cobrancasLinhas.filter(function(x){ return x[0]!=="mt"; }).forEach(function(x){ cob.push({k:x[0], desc:x[1], valor:x[2], tira:x[0]==="tg"}); });
          if(!cob.some(function(c0){ return c0.k==="mu"; }) && ((dv.multaAuto||0)>0.009 || dv.multaEditada)) cob.push({k:"mu", desc:"Multas", valor:dv.multasSoma||0});   // multa zerada à mão continua com a linha, para poder voltar
          var difCob = r2f(totalAPagar-previaAcerto.valorAcerto-cob.reduce(function(t0, c){ return t0+c.valor; }, 0));
          if(Math.abs(difCob)>0.009) cob.push({k:"ou", desc:"Outras cobranças", valor:difCob});
        }
        return e("div",{key:"fech", className:"flex flex-col gap-1"},
          e("div",{className:"flex flex-col overflow-hidden rounded-lg border border-[#C9A13B]/60 bg-white text-[#111827]"}, [
            e("div",{key:"cab", className:"grid grid-cols-[minmax(0,1fr)_auto] gap-2 bg-[#F3EAD3] px-2.5 text-[11px] font-semibold text-[#8A6A12]"}, e("span",{className:"flex min-h-7 items-center"}, "Descrição"), e("span",{className:"flex min-h-7 items-center justify-end"}, "Valor")),
            LIN("vv","Valor vendido", codDm ? (acertoForm.vendaBruta!=null ? BK(acertoForm.vendaBruta) : "Bipe as peças") : e(CampoReaisAuto,{value:acertoForm.vendaBruta, mostraZero:true, label:"Valor total vendido", onChange:function(v){ setAcertoForm(Object.assign({}, acertoForm, {vendaBruta:v})); }, className:campoV})),
            previaAcerto && dv.trocasAjuste!==0 && LIN("tr","Trocas", (dv.trocasAjuste>0 ? "+ " : "− ")+BK(Math.abs(dv.trocasAjuste))),
            previaAcerto && dv.garantiaUsada>0.004 && LIN("gr","Crédito de garantia", "− "+BK(dv.garantiaUsada)),   // valor realmente abatido (a sobra fica guardada)
            previaAcerto && LIN("lq","Venda líquida", BK(previaAcerto.vendaLiquida), "font-semibold"),
            previaAcerto && LIN("cm","Comissão · "+(previaAcerto.semFaixa ? 0 : previaAcerto.comissaoPct)+"%", "− "+BK(previaAcerto.comissao)),
            previaAcerto && LIN("va","Valor do acerto", BK(previaAcerto.valorAcerto)),
            cob.map(function(c){ var aberto = cobAberta===c.k;
              if(c.itens) return e(React.Fragment,{key:"cb"+c.k},
                e("button",{type:"button", "aria-expanded":aberto, onClick:function(){ setCobAberta(aberto ? "" : c.k); }, className:"grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t border-[#C9A13B]/40 px-2.5 text-left"},
                  e("span",{className:"flex min-h-8 items-center gap-1 text-[13px]"}, c.desc, e(Icon,{n:aberto ? "chevrondown" : "chevron", s:12, className:"shrink-0 text-[#8A6A12]"})),
                  e("span",{className:MONO+" whitespace-nowrap text-right text-[13px]"}, "+ "+BK(c.valor))),
                aberto && c.itens.map(function(it, q){ return e("div",{key:"it"+c.k+q, className:"flex min-h-6 items-center justify-between gap-2 border-t border-[#C9A13B]/20 bg-[#FBF8F0] px-4 text-[11px]"}, e("span",null, it.codigo), e("span",{className:MONO}, BK(it.qtd*it.unit))); }));
              // MULTA SOBRE O VALOR PENDENTE (07/12/2026, Marcus: "Devolver a edição"): regra de 04/12/2026, fora do bloco Multas. Editar abre o valor calculado e o cobrado;
              // Confirmar grava (KIT_MULTA_VALOR, histórico com quem e quando); valor igual ao calculado = volta ao automático. Sem justificativa.
              if(c.k==="mu"){ var mpN = mpEd==null ? null : Number(String(mpEd).replace(/\./g, "").replace(",", ".")), mpOk = mpN!=null && isFinite(mpN) && mpN>=0;
                return e(React.Fragment,{key:"cbmu"},
                  LIN("cbmu", e("span",{className:"flex items-center gap-1.5"}, "Multa sobre o pendente", !jaAcertado && mpEd==null && e("button",{type:"button", onClick:function(){ setMpEd(String((dv.multasSoma||0).toFixed(2)).replace(".", ",")); }, className:"h-7 rounded-md bg-white px-2.5 text-[11px] font-semibold text-[#5B4410] ring-1 ring-[#C9A13B]/60"}, "Editar")), "+ "+BK(c.valor)),
                  mpEd!=null && e("div",{key:"mped", className:"flex flex-col gap-1.5 border-t border-[#C9A13B]/40 bg-[#FBF8F0] p-2"},
                    e("div",{className:"flex min-h-7 items-center justify-between text-[13px]"}, e("span",null, "Calculado pelo sistema"), e("span",{className:MONO}, BK(dv.multaAuto||0))),
                    e("div",{className:"flex min-h-7 items-center justify-between text-[13px]"}, e("span",null, "Valor cobrado"), e("span",{className:"inline-flex items-center gap-1"}, "R$",
                      e("input",{value:mpEd, inputMode:"decimal", "aria-label":"Multa sobre o pendente", onChange:function(ev){ setMpEd(ev.target.value.replace(/[^\d,]/g, "")); }, className:"h-7 w-[5.25rem] rounded-md bg-white px-1.5 text-right text-[13px] tabular-nums text-[#111827] outline-none ring-1 ring-[#C9A13B]/60"}))),
                    e("div",{className:"grid grid-cols-2 gap-1.5"},
                      e("button",{type:"button", onClick:function(){ setMpEd(null); }, className:"h-10 w-full rounded-lg bg-[#F3EAD3] text-[13px] font-semibold text-[#3B2F0B] ring-1 ring-[#C9A13B]/60"}, "Cancelar"),
                      e("button",{type:"button", disabled:!mpOk, onClick:function(){ var v = Math.round(mpN*100)/100, auto = dv.multaAuto||0, vale = Math.abs(v-auto)<0.009 ? null : v;
                        if(vale!==null || dv.multaEditada) d({type:"KIT_MULTA_VALOR", id:kitSel.id, valor:vale, anterior:dv.multasSoma||0, auto:auto, justificativa:"", por:(l && l.rep) || ""}); setMpEd(null); },
                        className:"h-10 w-full rounded-lg text-[13px] font-semibold disabled:opacity-40 "+BR2, style:{background:"#C9A13B"}}, "Confirmar")))); }
              return LIN("cb"+c.k, c.tira ? e("span",{className:"flex items-center gap-1"}, c.desc, e("button",{type:"button", onClick:function(){ setAcertoForm(Object.assign({}, acertoForm, {tagsDanificadas:Math.max(0,(acertoForm.tagsDanificadas||0)-1)})); }, "aria-label":"Tirar uma tag", className:"grid size-6 place-items-center rounded-md text-[13px] ring-1 ring-[#C9A13B]/50"}, "×")) : c.desc, "+ "+BK(c.valor)); }),
            previaAcerto && LIN("pg","Total do acerto", BK(totalAPagar), "bg-[#EFE5CC] font-semibold text-[#5B4410]")])); })(),   // 07/12/2026 (diretoria): "+ Tag riscada" saiu (tag riscada não é cobrada); registro antigo com tag continua aparecendo e pode ser tirado (×)
      
      previaAcerto && previaAcerto.semFaixa && e("p",{key:"v4", className:"text-[13px] font-semibold text-amber-200"},
        "Abaixo de "+BK(versaoSel.gerais.minRenovar)+" de venda líquida não existe faixa: a comissão é zero."),
      !previaBase ? null : e(React.Fragment,{key:"pg"},
          e(LinksDoAcerto,{key:"lkacerto", rev:sel.rev, pagamentos:acertoForm.pagamentos, falta:faltaAtual}),
          // Pagamentos (02/11/2026, Marcus): uma linha por pagamento (✓ = já pago por link, sem ×); "+ Lançar pagamento" é um acordeão com menus suspensos de forma e conta (a lista de contas é a do Financeiro; a revendedora define em qual pagou)
          e("div",{key:"pagbox", className:"flex flex-col gap-1.5"},
          // LAYOUT DE PAGAMENTOS APROVADO EM 27/11/2026 (recuperado da pasta antiga em 28/11/2026): primeiro "Lançar pagamento" (menu das formas; parcelas, valor e botão na mesma linha),
          // depois a tabela Forma de pagamento / Valor / Status (tocar no status abre a conta e o comprovante DAQUELE pagamento) e, no fim, Total pago e Falta pagar lado a lado.
          // Continua como está no ar: o pedido de conta segue na hora do lançamento, os links pagos entram sozinhos e o comprovante é obrigatório.
          formLanc("acerto"),
          // 30/11/2026 (Marcus): DÍVIDA ANTERIOR e ACERTO ATUAL são operações separadas. Cada pagamento pode ter uma parte "divida" (mesmo comprovante); a tabela da dívida mostra essa parte e a do acerto mostra o resto.
          // "Solicitação" (p.solicitacao): pedido de conta sem pagamento efetuado; fica numa tabela à parte e nunca entra no total pago.
          (function(){
            var U = pagUI(), pgs = U.pgs, temLn = pgs.some(function(p){ return p.solicitacao || U.vAc(p)>0.009; });   // UMA tabela só: pagamentos e solicitações de Pix, com o status em cada linha (30/11/2026)
            var pagoAc = Math.round((totalPagoAtual-dv.abateDivida)*100)/100;   // só o ACERTO ATUAL; a dívida anterior tem o bloco dela
            var aguardaV = pgs.reduce(function(t0, p){ if(p.solicitacao) return t0; var es0 = p.pid ? estPag(p) : null; return t0+(p.pid && (!es0 || es0.aguardando || !es0.pago) ? Math.max(0, (Number(p.valor)||0)-(Number(p.divida)||0)) : 0); }, 0);
            var confV = Math.round((pagoAc-aguardaV)*100)/100, sobra = dv.restanteAcertoBruto<-0.009;
            var TB = "border-t border-[#C9A13B]/60 !text-[12px] px-2 py-1 leading-4 ";
            // RESUMO DOS PAGAMENTOS (07/12/2026, diretoria): rodapé da MESMA tabela, em 2 colunas (descrição | valor na ponta direita, sem 3ª coluna vazia), números do motor.
            // Falta pagar em fundo bege; cor só com significado (verde confirmado, laranja aguardando, vermelho falta, verde zerado). Saldo do link: linha própria, fora do Total pago.
            var LT = function(k, rot, val, cor, fim){ return e("tr",{key:k, className:"h-7 "+(fim ? "bg-[#F8F3E8]" : "bg-white")}, e("td",{className:TB+"border-r"+(fim ? " font-semibold" : "")}, rot), e("td",{colSpan:2, className:TB+"text-right whitespace-nowrap "+MONO+" "+cor}, val)); };
            var saldoLink = Math.round(pgs.reduce(function(t0, q){ var x = q.jaPagoLink && linkDaLinha(q); return t0+(x && x.saldo-(Number(q.valor)||0)>0.009 ? x.saldo-(Number(q.valor)||0) : 0); }, 0)*100)/100;   // link maior que o acerto: o resto fica para o próximo (26/11/2026)
            var thR = "border-t border-[#C9A13B]/60 bg-[#F3EAD3] px-2 py-1 text-[11px] font-semibold leading-4 text-[#8A6A12] ";
            return U.TBL("lanc0", "pag-tab", U.CABP("pg", "Forma de pagamento"), [
              !temLn && e("tr",{key:"vazio"}, e("td",{colSpan:3, className:TB}, "Nenhum pagamento lançado.")),
              pgs.map(function(p,i){ return p.solicitacao ? U.linhaPag(p,i,"sol") : U.vAc(p)>0.009 ? U.linhaPag(p,i,"acerto") : null; }),
              e("tr",{key:"rcab", className:"h-7"}, e("th",{className:thR+"border-r border-[#C9A13B]/60 text-left"}, "Resumo dos pagamentos"), e("th",{colSpan:2, className:thR+"text-right"}, "Valor")),
              LT("tp", "Total pago", BK(pagoAc), "font-semibold"),
              LT("tc", "Confirmado", BK(confV), confV>0.009 ? "text-[#15803D]" : ""),
              LT("ta", "Aguardando", BK(aguardaV), aguardaV>0.009 ? "text-[#B45309]" : ""),
              LT("tf", "Falta pagar", BK(restanteTotal), "font-semibold "+(restanteTotal>0.009 ? "text-[#DC2626]" : "text-[#15803D]"), true),
              sobra && LT("ps", "Pagou a mais", BK(-dv.restanteAcertoBruto), "font-semibold text-[#8A6A12]"),
              saldoLink>0.009 && LT("sl", "Saldo do link", BK(saldoLink), "text-[#8A6A12]")]);
          })(),
          acertoForm.pagamentos.filter(function(p){ return p.forma==="pix_representante"; }).slice(0, 1).map(function(p){
            var chave = chavePixRep(s.cp && s.cp.chaves, l.rep);   // chave cadastrada em Financeiro › Chaves Pix › Representantes
            return e("div",{key:"chaveRep", className:"flex flex-col gap-0.5 rounded-xl border border-white/15 bg-white/[.07] px-3 py-1.5 text-[13px]"},
              e("b",{className:"font-semibold"}, "Pix representante"),
              chave ? e("span",{className:"break-all"}, "Chave Pix: "+chave) : e("span",null,"Chave Pix da representante ainda não cadastrada."),
              chave && e("button",{type:"button", onClick:function(){ try{ navigator.clipboard.writeText(chave); }catch(x){} }, className:"mt-1 h-8 rounded-lg text-[13px] font-bold ring-1 ring-[#CA8A04]", style:{background:"#F6EFDF", color:"#7A5D12"}}, "Copiar chave")); }),
          null),
          !quitado && !acordoExistente && !negociarAberto && !acertoForm.recusouNegociar && !(lancAberto && lancForm.forma==="acerto_loja") && e("div",{key:"neg0", className:"grid grid-cols-2 gap-2"},
            e("button",{onClick:function(){ setNegociarAberto(true);
                if(!acertoForm.acordoParcelas.length) setAcertoForm(Object.assign({}, acertoForm, {acordoParcelas:[{data:isoDia(new Date()), valor:parcelaQueFalta(faltaAtual, [])}]})); },
                className:"h-7 w-full rounded-lg text-[12px] font-semibold ring-1 ring-[#C9A13B]/60", style:{background:"#F6EFDF", color:"#7A5D12"}}, "Negociar o que falta"),
            e("button",{onClick:function(){ setAcertoForm(Object.assign({}, acertoForm, {recusouNegociar:true})); setBlocoAberto(6); },
                className:"h-7 w-full rounded-lg text-[12px] font-semibold ring-1 ring-[#C9A13B]/60", style:{background:"#F6EFDF", color:"#7A5D12"}}, "Não quis negociar")),
          acertoForm.recusouNegociar && e("div",{key:"recusou", className:"flex flex-col gap-1.5 rounded-lg border border-[#C9A13B]/60 bg-white p-2 text-[#111827]"},
            e("p",{className:"text-[13px] font-semibold text-[#8A6A12]"},"Brinde bloqueado. Revendedora não quis negociar o valor em aberto."),
            e("p",{className:"text-[11px] text-[#5B4410]"},"Sem brinde. O jurídico entra em contato; sem negociação em 48 horas depois do aviso final, a nota promissória vai para execução no valor pendente."),
            e("button",{onClick:function(){ setAcertoForm(Object.assign({}, acertoForm, {recusouNegociar:false})); },
              className:"h-8 w-full rounded-lg text-[11px] font-semibold text-[#8A6A12] underline"}, "Desfazer")),
          (negociarAberto || acordoExistente) && e("div",{key:"neg1", className:"flex flex-col gap-1.5 rounded-lg border border-[#C9A13B]/60 bg-white p-2 text-[#111827]"},
            e("div",{className:"flex items-center justify-between gap-2"},
              e("p",{className:"text-[11px] font-semibold text-[#8A6A12]"},"Parcelas negociadas"),
              e("button",{onClick:function(){ setNegociarAberto(false); setAcertoForm(Object.assign({}, acertoForm, {acordoParcelas:[], acordoSalvo:false})); },
                "aria-label":"Fechar negociação", className:"grid size-6 shrink-0 place-items-center text-[13px] text-[#B91C1C]"}, "×")),
            acertoForm.acordoParcelas.map(function(p,i){ return e("div",{key:i, className:"flex items-center gap-2"},
              e("span",{className:"w-14 shrink-0 text-[11px]"}, "Parcela "+(i+1)),
              e("input",{type:"date", value:p.data, onChange:function(ev){ var o = acertoForm.acordoParcelas.slice(); o[i] = Object.assign({}, o[i], {data:ev.target.value}); setAcertoForm(Object.assign({}, acertoForm, {acordoParcelas:o, acordoSalvo:false})); },
                className:"h-8 w-0 min-w-0 flex-1 rounded-lg bg-white px-1.5 text-[13px] text-[#111827] outline-none ring-1 ring-[#C9A13B]/60 [color-scheme:light]"}),
              e(CampoReaisAuto,{value:p.valor, label:"Valor da parcela", onChange:function(v){ var o = acertoForm.acordoParcelas.slice(); o[i] = Object.assign({}, o[i], {valor:v}); setAcertoForm(Object.assign({}, acertoForm, {acordoParcelas:o, acordoSalvo:false})); },
                className:"h-8 w-24 min-w-0 shrink-0 rounded-lg bg-white px-2 text-right text-[13px] text-[#111827] outline-none ring-1 ring-[#C9A13B]/60"})); }),
            e("p",{className:"text-[11px] text-[#5B4410]"}, "Centavos: toque na vírgula e digite (ex.: 36,50)."),
            e("button",{onClick:function(){ setAcertoForm(Object.assign({}, acertoForm, {acordoParcelas:acertoForm.acordoParcelas.concat([{data:isoDia(new Date()), valor:parcelaQueFalta(faltaAtual, acertoForm.acordoParcelas)}]), acordoSalvo:false})); },
              className:"h-8 w-full rounded-lg text-[11px] font-semibold text-[#8A6A12]"}, "+ Adicionar parcela"),
            e("div",{className:"flex items-center justify-between gap-2 border-t border-[#C9A13B]/40 pt-1.5 text-[13px]"},
              e("span",{className:"shrink-0"},"Soma / Falta"),
              e("span",{className:MONO+" font-bold "+(Math.abs(acordoSoma-faltaAtual)<=0.01?"text-amber-200":"text-amber-200")}, BK(acordoSoma)+" / "+BK(faltaAtual))),
            e("button",{onClick:function(){
                var validas = acertoForm.acordoParcelas.filter(function(p){return p.data && p.valor>0;});
                var soma = validas.reduce(function(t,p){return t+p.valor;},0);
                setAcertoForm(Object.assign({}, acertoForm, {acordoParcelas:validas, acordoSalvo:validas.length>0}));
                if(validas.length && Math.abs(soma-faltaAtual)<=0.01) setBlocoAberto(6);   // negociação fechou o valor: abre os brindes
              }, className:"h-8 w-full rounded-lg text-[13px] font-semibold "+BR2, style:{background:"#C9A13B"}}, "Salvar acordo"),
            acertoForm.acordoSalvo && (Math.abs(acordoSoma-faltaAtual)<=0.01
              ? e("p",{className:"text-[11px]"}, "Acordo salvo com "+acertoForm.acordoParcelas.length+" parcela(s). As parcelas precisam fechar exatamente o valor que falta para liberar brinde.")
              : e("p",{className:"text-[11px] font-semibold text-[#B91C1C]"}, "As parcelas somam "+BK(acordoSoma)+" e falta "+BK(faltaAtual)+": ajuste para fechar o valor exato, senão o kit novo não sai.")),   // 14/12/2026 (Thalita): salvava 37 sem avisar que não fechava 36,50
            acertoForm.acordoSalvo && e("p",{className:"text-[11px]"}, "Sem conta a receber."),
            e("button",{onClick:function(){ setNegociarAberto(false); setAcertoForm(Object.assign({}, acertoForm, {acordoParcelas:[], acordoSalvo:false})); },
              className:"h-8 w-full rounded-lg text-[11px] font-semibold text-[#8A6A12] underline"}, "Remover acordo")),
          quitado && acordoExistente && e("p",{key:"avisoQuitado", className:"text-[11px] font-semibold text-[#B45309]"},
            "Acerto quitado, mas há um acordo salvo. Remova o acordo para não gerar cobrança indevida."),
          acordoValido && e("p",{key:"acordoOk", className:"text-[11px] text-[#5B4410]"}, "Acordo cobre o valor que falta: libera o kit novo, não o brinde."))]),
    blocoAcordeao(6, "caixa", "#0891B2", "Peças próximo mês",
      dv.pecasProx ? "Liberadas: "+dv.pecasProx.liberadas+" peças" : "Preencha as vendas",
      dv.pecasProx ? checkOk : badgeTxt("","#64748B"),
      !dv.pecasProx ? [e("p",{key:"p0", className:"text-[13px] text-[#8E8E93]"},"Preencha o valor vendido para ver quantas peças ela pode pegar no próximo mês.")]
      : [e(React.Fragment,{key:"ptab"}, tabClara(null, null, [["Valor da venda", BK(previaBase.vendaLiquida)],["Quantidade base", dv.pecasProx.base+" peças"],["Valor em aberto", BK(faltaAtual)],["% em aberto", N1(dv.pecasProx.pctAberto)+"%"],["% de liberação", Math.round(dv.pecasProx.fator*100)+"%"],["Liberadas", dv.pecasProx.liberadas+" peças", "", true]])),
        dv.pecasProx.liberadas>0 && e("div",{key:"p3", className:"flex flex-col gap-1.5"},
          e("div",{className:"grid grid-cols-3 overflow-hidden rounded-lg border border-[#DCC99A] bg-white text-center text-[#171717]"}, [["Liberadas", dv.pecasProx.liberadas],["Selecionadas", acertoForm.pecasProxCodigos.length],["Restantes", Math.max(0, dv.pecasProx.liberadas-acertoForm.pecasProxCodigos.length)]].map(function(x, k){
            return e("div",{key:x[0], className:"flex flex-col "+(k ? "border-l border-[#DCC99A]" : "")}, e("span",{className:"bg-[#F0E7D0] py-0.5 text-[11px] font-semibold text-[#806421]"}, x[0]), e("b",{className:"py-1 text-[13px] font-semibold tabular-nums"}, String(x[1]))); })),
          !jaAcertado && acertoForm.pecasProxCodigos.length<dv.pecasProx.liberadas && e(CameraBipagem,{aoLer:bipProx, altura:130, onde:"proximo"}),
          e(AvisoBip,{aviso:avisoBipP}),
          e(ModalRepetida,{r:repP}),
          !jaAcertado && acertoForm.pecasProxCodigos.length<dv.pecasProx.liberadas && e("div",{className:"grid grid-cols-[minmax(0,1fr)_auto] gap-1.5"},
            e("input",{value:codProx, placeholder:"Código da peça", autoCapitalize:"characters", "aria-label":"Código da peça", onChange:function(ev){ setCodProx(limitarCodigo(ev.target.value)); }, onKeyDown:function(ev){ if(ev.key==="Enter" && codProx){ marcarDigitado("proximo"); bipProx(codProx); setCodProx(""); } },
              className:"h-9 min-w-0 rounded-lg border border-[#C9A13B] !bg-white px-2 text-[12px] uppercase text-[#171717] outline-none placeholder:normal-case placeholder:text-[#7A5D12]"}),
            e("button",{type:"button", disabled:!codProx, onClick:function(){ marcarDigitado("proximo"); bipProx(codProx); setCodProx(""); }, className:"min-h-9 cursor-pointer rounded-lg px-4 text-[13px] font-semibold text-[#101010] disabled:opacity-40", style:{background:"#C9A13B"}}, "Bipar")),
          (acertoForm.pecasProxCodigos||[]).length>0 && (function(){
            // 03/12/2026 (Marcus): uma linha por unidade, nunca agrupa o mesmo código; preço: condicionais ativas ou rota /precos-pecas. Valor só informativo: nunca entra no total do acerto nem vira venda ou cobrança.
            var grupos = (acertoForm.pecasProxCodigos||[]).map(function(c, j){ return {cod:normalizarCodigo(c), qtd:1, j:j}; });
            var preco = function(k){ var pc = pecasCondAtivas && pecasCondAtivas[k]; return pc && pc.valor>0 ? pc.valor : (precoProx[k]>0 ? precoProx[k] : 0); };
            // 07/12/2026 (diretoria): Código | Valor | × , uma unidade física por linha (mesmo código = linhas separadas). Cada linha é UMA posição da lista: o × tira só aquela unidade.
            // Rodapé de 2 colunas como em Vendas e pagamentos: Peças lançadas (x de liberadas) e Valor das peças (só informativo: nunca entra no acerto).
            var totV = 0; grupos.forEach(function(g){ var p0 = preco(g.cod); if(p0>0) totV += p0; });
            var BD = "border-t border-[#C9A13B]/60 !text-[12px] px-2 py-1 leading-4 ", TH0 = "bg-[#F3EAD3] px-2 py-1 text-[11px] font-semibold leading-4 text-[#8A6A12] ";
            var LP = function(k, rot, val, fim){ return e("tr",{key:k, className:"h-7 "+(fim ? "bg-[#F8F3E8]" : "bg-white")}, e("td",{className:BD+"border-r"+(fim ? " font-semibold" : "")}, rot), e("td",{colSpan:2, className:BD+"text-right whitespace-nowrap "+MONO+(fim ? " font-semibold" : "")}, val)); };
            return e("div",{key:"pcl", className:"overflow-hidden rounded-lg ring-1 ring-[#C9A13B]/60 bg-white text-[12px] text-[#111827]"},
              e("table",{className:"w-full table-fixed border-separate border-spacing-0 font-[Inter,sans-serif]"},
                e("colgroup",null, e("col"), e("col",{style:{width:"6.5rem"}}), e("col",{style:{width:"2.25rem"}})),
                e("thead",null, e("tr",{className:"h-7"}, e("th",{className:TH0+"border-r border-[#C9A13B]/60 text-left"}, "Código"), e("th",{className:TH0+"border-r border-[#C9A13B]/60 text-right"}, "Valor"), e("th",{className:TH0}, ""))),
                e("tbody",null, grupos.map(function(g){ var p0 = preco(g.cod);
                  return e("tr",{key:"pc"+g.j, className:"h-7 bg-white"},
                    e("td",{className:BD+"border-r"}, g.cod),
                    e("td",{className:BD+"border-r text-right whitespace-nowrap "+MONO}, p0>0 ? BK(p0) : "—"),
                    e("td",{className:"border-t border-[#C9A13B]/60 p-0 text-center"}, !jaAcertado && e("button",{onClick:function(){ setAcertoForm(function(f){ var l0 = (f.pecasProxCodigos||[]).slice(); if(g.j<l0.length && normalizarCodigo(l0[g.j])===g.cod) l0.splice(g.j, 1); return Object.assign({}, f, {pecasProxCodigos:l0}); }); pxRef.current = Math.max(0, pxRef.current-1); }, "aria-label":"Remover esta unidade de "+g.cod, className:"grid h-7 w-full place-items-center text-[13px] text-[#B91C1C]"}, "×"))); }),
                  e("tr",{key:"rcab", className:"h-7"}, e("th",{className:TH0+"border-t border-r border-[#C9A13B]/60 text-left"}, "Resumo"), e("th",{colSpan:2, className:TH0+"border-t border-[#C9A13B]/60 text-right"}, "Resultado")),
                  LP("pl", "Peças lançadas", grupos.length+" de "+dv.pecasProx.liberadas),
                  LP("pv", "Valor das peças", totV>0 ? BK(totV) : "—", true)))); })()),
        dv.pecasProx.liberadas===0 && e("p",{key:"p4", className:"text-[13px] font-semibold text-amber-200"},"Nenhuma peça liberada")]),
    jaAcertado
      ? (gravAcerto.est
          ? e("div",{className:"flex flex-col gap-2"}, gravAcerto.est==="erro" && avisoErro(gravAcerto.msg), gravAcerto.est==="gravando" && avisoClaro("Gravando o acerto e aguardando a confirmação do servidor...", false),
              e("button",{disabled:gravAcerto.est==="gravando", onClick:function(){ finalizarAcerto(); }, className:"h-11 rounded-2xl text-[14px] font-bold disabled:opacity-40 "+ouro}, gravAcerto.est==="gravando" ? "Gravando..." : "Tentar de novo"))
          : e("div",{className:"flex flex-col gap-2"}, e("p",{className:"rounded-2xl bg-white/5 px-3 py-2 text-center text-[12.5px] font-bold text-amber-200"},"Acerto já registrado — só consulta."),
              e("button",{onClick:function(){ setTela("resumoacerto"); }, className:"h-11 rounded-2xl text-[14px] font-bold "+ouro},"Ver resumo do acerto"), blocoReabrir))
      : [
        // venda abaixo do mínimo (R$ 500): a representante justifica antes de confirmar (Marcus, 29/10/2026)
        vendaBaixa && e("div",{key:"vb", className:"flex flex-col gap-1 rounded-xl border border-white/10 bg-white/5 p-1.5"},
          e("p",{className:"text-[13px] font-semibold text-amber-200"}, "Venda abaixo de "+BK(minVendaGeral)+": motivo"),
          e("select",{value:acertoForm.motivoVendaBaixa||"", "aria-label":"Motivo da venda baixa", onChange:function(ev){ setAcertoForm(Object.assign({}, acertoForm, {motivoVendaBaixa:ev.target.value})); }, className:"h-8 w-full rounded-lg bg-black/50 px-2 text-[13px] text-white outline-none ring-1 ring-white/10"}, [e("option",{key:"vb0", value:""}, "Selecione o motivo")].concat(motivosVB.map(function(m){ return e("option",{key:m, value:m}, m); }))),
          acertoForm.motivoVendaBaixa==="Outro" && e("input",{value:acertoForm.motivoVendaBaixaTexto||"", placeholder:"Escreva o motivo", maxLength:140,
            onChange:function(ev){ setAcertoForm(Object.assign({}, acertoForm, {motivoVendaBaixaTexto:ev.target.value})); },
            className:"h-8 rounded-lg bg-black/50 px-3 text-[13px] text-white outline-none ring-1 ring-white/10"})),
        gravAcerto.est==="erro" && e("div",{key:"cfe"}, avisoErro(gravAcerto.msg)),
        e("button",{key:"cf", disabled:acertoForm.vendaBruta==null || faltaMotivoVB || travaExcedente || travaBrinde || travaPre || aguardaContaN>0 || semCompN>0 || gravAcerto.est==="gravando", onClick:function(){ finalizarAcerto(); },   // função embrulhada: finalizarAcerto só existe mais abaixo na montagem da tela
          className:"h-10 rounded-lg text-[13px] font-semibold disabled:opacity-40 "+ouro}, gravAcerto.est==="gravando" ? "Gravando..." : "Finalizar acerto"),
        (function(){   // 06/12/2026 (Marcus): cada pendência diz o BLOCO e abre ele com um toque
          var mt = [[acertoForm.vendaBruta==null, "Vendas e pagamentos", "informe a venda", 3], [faltaMotivoVB, "", "informe o motivo da venda baixa (logo acima)", null], [travaPre, "Multas do acerto", "confira as penalidades", 1], [(travaExcedente || travaBrinde) && !aguardaPagBrinde, "Brindes", travaBrinde ? "brinde sem direito: retire ou troque" : "diferença de brinde: pague ou retire peças", 4], [aguardaPagBrinde, "Vendas e pagamentos", "lance o pagamento para liberar os brindes", 3], [aguardaContaN>0, "Vendas e pagamentos", "espere a conta do Pix", 3], [semCompN>0, "Vendas e pagamentos", "anexe o comprovante de cada pagamento", 3]].filter(function(x){ return x[0]; });
          var abre = function(ix){ setBlocoAberto(ix); setTimeout(function(){ var el = document.querySelector('[data-bloco="'+ix+'"]'); if(el) subirBloco(el); }, 90); };
          return mt.length && gravAcerto.est!=="gravando" ? e("div",{key:"cft", className:"flex flex-col items-stretch gap-1 px-1"},
            e("p",{className:"text-center text-[11px] font-medium text-[#806421]"}, "Para finalizar, falta:"),
            mt.map(function(m, k){ return m[3]!=null
              ? e("button",{key:k, type:"button", onClick:function(){ abre(m[3]); }, className:"flex min-h-7 items-center justify-between gap-2 rounded-md bg-white px-2 text-left text-[11px] text-[#1F1A10] ring-1 ring-[#C9A13B]/50"}, e("span",null, e("b",null, m[1]+": "), m[2]), e("b",{className:"text-[#8A6A12]"}, "Abrir ›"))
              : e("p",{key:k, className:"text-center text-[11px] font-medium text-[#806421]"}, m[2]); })) : null; })()]);   // 30/11/2026: diz por que o botão está travado (regras financeiras continuam valendo)

  // FINALIZAR ACERTO (30/11/2026, Marcus): valida, grava e ESPERA o servidor confirmar antes de abrir o Resumo. Não há tela de assinatura do acerto: a entrega do novo kit tem a assinatura própria.
  // Dependência verificada antes de tirar a tela: o reducer grava o acerto sem assinatura e nada paga ou libera por causa dela (só o rótulo "Acerto assinado"); o registro guarda semAssinatura com o motivo.
  // Falha de conexão: o acerto fica salvo neste aparelho, o rascunho (aparelho e servidor) NÃO é apagado e "Tentar de novo" só confere a gravação: acerto, comissão e crédito de garantia entram uma vez só.
  var MODS_GRAVACAO = ["rpf", "rpo", "aci", "lst", "pag", "gr", "lp"];
  var confirmarGravacao = function(visto){
    if(EXEMPLO){ return new Promise(function(res){ setTimeout(function(){ var falha = typeof window!=="undefined" && /[?&]falha=1/.test(window.location.search) && !window.__exFalhou; if(falha) window.__exFalhou = true; res(falha ? {ok:false, motivo:"sem-confirmacao"} : {ok:true, local:true}); }, 900); }); }   // exemplo: só simula a espera; ?falha=1 mostra o erro na primeira tentativa
    return confirmarNoBanco(MODS_GRAVACAO, 20000, visto); };
  var TXT_FALHA = "O servidor ainda não confirmou. O acerto está salvo neste aparelho e o rascunho foi mantido. Confira a internet e toque em Tentar de novo.";
  var finalizarAcerto = function(){
    if(!kitSel || gravAcerto.est==="gravando") return;
    setGravAcerto({est:"gravando", msg:""});
    var kidG = kitSel.id, temReg = function(st){ return (st.acertosConsignado||[]).some(function(r0){ return r0.kitId===kidG && r0.tipo==="acerto"; }); };
    if(!temReg(s)){   // nova tentativa depois de falha NÃO grava de novo
      reenviarComp();
      d(payloadAcerto({assinatura:null, regrasLidas:false, semAssinatura:{autorizadoPor:"Fluxo do acerto (30/11/2026)", entreguePor:l.rep||"", entregueNome:"", motivo:"Acerto gravado sem tela de assinatura; a assinatura fica na entrega do novo kit.", em:new Date().toISOString()}}));
      d({type:"GR", op:"credito_usar", revendedora:sel.rev, kitId:kidG, valorUsado:dv.garantiaUsada, por:"Acerto"}); }
    confirmarGravacao(temReg).then(function(r){
      if(r.ok){ setGravAcerto({est:"", msg:""}); if(apiAtiva() && sel.rev!==DEMO_REV) chamar("DELETE", "/representante/rascunho?rep="+encodeURIComponent(l.rep)+"&kitId="+encodeURIComponent(kidG)+"&final=1").catch(function(){}); setTela("resumoacerto"); }
      else setGravAcerto({est:"erro", msg:r.motivo==="nao-gravou" ? "Não consegui gravar o acerto. Confira os avisos na tela e tente de novo." : TXT_FALHA}); });
  };
  // ETAPAS DO EXEMPLO (30/11/2026, Marcus): só no exemplo (Karine Teste). ?etapa=... finaliza o acerto de exemplo e leva cada tela já preenchida, com dados fictícios em memória; nada é gravado.
  var etapaEx = EXEMPLO ? (p.etapaExemplo||"") : "", etRef = useRef({fase:0});
  useEffect(function(){
    if(!etapaEx || !kitSel || !sel || sel.rev!==DEMO_REV) return;
    var et = etRef.current, cfx = (s.confBip||{})[kitSel.id]||{}, condsK = condicionaisDoKit(kitSel), todosN = condsK.map(function(c){ return c.numero; });
    var vaiSel = etapaEx==="selecao" || etapaEx==="bipagem" || etapaEx==="contagem" || etapaEx==="assinatura" || etapaEx==="concluido";
    if(et.fase===0){ if(tela!=="calcacerto" || acertoForm.vendaBruta==null || gravAcerto.est || jaAcertado || faltaMotivoVB || travaExcedente || travaBrinde || travaPre || aguardaContaN>0 || semCompN>0) return; et.fase = 1; finalizarAcerto(); return; }   // só finaliza se o botão de verdade estaria liberado: as travas financeiras continuam valendo no exemplo   // 0) finaliza o acerto de exemplo
    if(et.fase===1){ if(!jaAcertado || !regDoKit || tela!=="resumoacerto") return; et.fase = 2;   // 1) acerto gravado: abre o destino
      if(etapaEx==="resumo") return;
      if(etapaEx==="msgresumo" || etapaEx==="msgcliente" || etapaEx==="msgempresa"){ setMsgVer("resumo"); return; }
      if(etapaEx==="proxkit"){ setTela("proxkit"); return; }
      if(etapaEx==="sementrega"){ d({type:"KITNOVO_NAO_ENTREGAR", id:kitSel.id, motivo:"Revendedora não quis o novo kit", texto:""}); setTela("fechamento"); return; }
      if(vaiSel){ setTela("selentrega"); return; } }
    if(et.fase===2 && vaiSel){ if(tela!=="selentrega" || !todosN.length) return; et.fase = 3; d({type:"CONF_SELECIONAR", kitId:kitSel.id, sel:todosN.slice(0, Math.max(1, todosN.length-1))}); return; }   // 2) condicionais carregadas: marca todas menos a última (mostra que nada entra sozinho)
    if(et.fase===3 && vaiSel){ if(!Array.isArray(cfx.sel) || !cfx.sel.length) return; et.fase = 4;
      var escol = condicionaisConf(kitSel, cfx), exatas = {}; escol.forEach(function(c){ exatas[c.numero] = totaisDe(c).pecas; });
      if(etapaEx==="bipagem"){ d({type:"CONF_LIBERAR", kitId:kitSel.id}); d({type:"CONF_INICIAR", kitId:kitSel.id}); var cods = []; escol.forEach(function(c){ itensDe(c).forEach(function(i){ cods.push(i.codigo); }); }); cods.slice(0, 6).forEach(function(cd){ d({type:"CONF_BIPAR", kitId:kitSel.id, codigo:cd}); }); setConfVolta("assinarentrega"); setTela("confkit"); return; }
      if(etapaEx==="contagem"){ var parcial = {}; escol.forEach(function(c, i){ parcial[c.numero] = String(exatas[c.numero]-(i===0 ? 1 : 0)); }); setContMan(parcial); setTela("contagem"); return; }
      if(etapaEx==="assinatura" || etapaEx==="concluido"){ d({type:"CONF_CONTAGEM", kitId:kitSel.id, contagem:exatas}); return; } }
    if(et.fase===4 && (etapaEx==="assinatura" || etapaEx==="concluido")){ if(!cfx.fim) return; et.fase = 5;
      if(etapaEx==="assinatura"){ setTela("assinarentrega"); return; }
      var escolF = condicionaisConf(kitSel, cfx), rF = cfx.resultado||{};
      d({type:"KITNOVO_ENTREGAR", id:kitSel.id, renovacao:true, condicionais:escolF.map(function(c){ return c.numero; }), pecasTotal:rF.esperadas||0, pecasFaltaram:0, obsDivergencia:"", metodo:"contagem_manual", valorTotal:totaisKit(escolF).valor, regrasLidas:[], assinatura:"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="});
      setTela("fechamento"); } }, [etapaEx, tela, jaAcertado, acertoForm.vendaBruta, gravAcerto.est, kitSel && kitSel.id, travaExcedente, travaBrinde, travaPre, aguardaContaN, semCompN, condicionaisDoKit(kitSel).length, (((s.confBip||{})[kitSel && kitSel.id]||{}).sel||[]).length, !!(((s.confBip||{})[kitSel && kitSel.id]||{}).fim)]);   // eslint-disable-line react-hooks/exhaustive-deps
  // Assinatura da reposição (03/11/2026): mesmo desenho do acerto: botão das regras, check de leitura e assinatura da revendedora
  var telaAssinarRepos = kitSel && kitSel.tipoKit==="reposicao" && (function(){ var tk = totaisKit(condicionaisDoKit(kitSel)), kcR = kitConfDe(kitSel.id);
    return e(TelaAssinatura,{titulo:"Assinatura da reposição", nome:sel.rev, modo:"unico", regras:[], rotuloBotao:"Concluir reposição",
      resumo:[["Condicionais", String(tk.condicionais)], ["Peças", String(tk.pecas)], ["Valor total", BK(tk.valor)], ["Peças conferidas", kcR ? kcR.lidas+" de "+kcR.esperadas : "—"]],
      onVoltar:function(){ setTela("reposicao"); },
      onAbrirRegras:function(){ setRegrasDaAssinatura("assinarrepos"); setTela("regrascom"); },
      onConcluir:function(r){ d({type:"REPOSICAO_ENTREGAR", id:kitSel.id, assinatura:r.assinatura, regrasLidas:true}); setReposAss(true); setTela("resumokn"); }}); })();
  // Fechar atendimento / Resumo: textos e botões de cópia saem do acerto GRAVADO (domain/resumo-acerto.js). Nada é recalculado.
  // sem permissão de copiar, o texto fica aberto embaixo dos botões para copiar à mão
  var copiarMsg = function(chave, txt){ try{ var pr = navigator.clipboard.writeText(txt); if(pr && pr.catch) pr.catch(function(){}); }catch(x){} setMsgCopiada(chave); setMsgVer(chave); setTimeout(function(){ setMsgCopiada(null); }, 1600); };
  var COR_RES = {ok:"text-[#16803D]", erro:"text-[#B91C1C]", espera:"text-[#B45309]", ouro:"text-[#806421]"};
  var entregaDoKit = kitSel ? (kitSel.kitNovoEntregue ? {estado:"entregue", conds:kitSel.kitNovoEntregue.condicionais||[]} : regDoKit && regDoKit.semNovoKit ? {estado:"nao", motivo:regDoKit.semNovoKit.motivo, texto:regDoKit.semNovoKit.texto} : {estado:"pendente"}) : {estado:"pendente"};
  var rsGravado = kitSel && regDoKit ? resumoDoRegistro(regDoKit, {estPag:function(p0){ var es0 = estPag(p0); return es0 && es0.conta ? Object.assign({}, es0, {conta:contaCurta(nomeConta(es0))}) : es0; }, entrega:entregaDoKit}) : null;
  // RESUMO PARA WHATSAPP (07/12/2026, Marcus): UMA mensagem para representante, revendedora e empresa; sem caixa de texto embaixo (toca e copia) e botão direto para o WhatsApp da revendedora (texto já escrito)
  var botoesCopiar = function(rs){ var txt = textoResumo(rs), ok = msgCopiada==="resumo", dg = String((sel && sel.fone) || "").replace(/\D/g, ""), wa = dg.length>=10 ? "https://wa.me/"+(dg.length>11 && dg.indexOf("55")===0 ? dg : "55"+dg)+"?text="+encodeURIComponent(txt) : "";
    return e("div",{className:"grid "+(wa ? "grid-cols-2" : "grid-cols-1")+" gap-2"},
      e("button",{type:"button", onClick:function(){ copiarMsg("resumo", txt); setMsgVer(null); }, className:"flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#C9A13B] bg-white px-2 text-[13px] font-semibold text-[#806421]"}, e(Icon,{n:ok ? "check" : "copy", s:14}), ok ? "Copiado" : "Copiar resumo"),
      wa && e("a",{href:wa, target:"_blank", rel:"noreferrer", "aria-label":"Enviar o resumo no WhatsApp de "+((sel && sel.rev) || "revendedora"), className:"flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#16A34A] px-2 text-[13px] font-semibold text-white"}, e(Icon,{n:"whats", s:15}), "WhatsApp")); };
  // RETIRADA DE EXPOSITORES (07/12/2026, diretoria): só sem novo kit. Tabela Material · Qtd · Situação com os expositores CEDIDOS da DevMaster; a representante marca o que recolheu.
  // Sem expositor = a etapa não aparece. Não recolhido = "Pendente" (o acerto fica como está). A baixa no estoque continua no setor Expositores, quando o material chega.
  var retGrav = regDoKit && regDoKit.retiradaExpositores, expOk = expRet.chave===chaveExp && expRet.est==="ok", expPend = expOk && expRet.itens.length>0 && !retGrav;
  var blocoRetirada = chaveExp && regDoKit && regDoKit.semNovoKit && (expRet.chave!==chaveExp || expRet.est==="carregando" ? avisoClaro("Conferindo os expositores da revendedora...", false)
    : expRet.est==="erro" || expRet.est==="semcod" ? avisoClaro("Não foi possível consultar os expositores. A retirada fica pendente.", false)
    : expRet.itens.length===0 ? null
    : e("div",{className:"overflow-hidden rounded-lg border border-[#C9A13B]/60 bg-white"},
        e("p",{className:"flex min-h-8 items-center justify-between border-b border-[#C9A13B]/40 bg-[#F3EAD3] px-2 text-[13px] font-semibold text-[#8A6A12]"}, e("span",null,"Retirada de expositores"),
          retGrav && e("span",{className:"text-[11px] font-semibold "+(retGrav.situacao==="Completa" ? "text-[#16803D]" : "text-[#B45309]")}, retGrav.retirados+" de "+retGrav.qtd+" recolhidos")),
        e("div",{className:"grid grid-cols-[minmax(0,1fr)_3rem_6.5rem] bg-[#F3EAD3] text-center text-[11px] font-semibold text-[#8A6A12]"}, ["Material", "Qtd", "Situação"].map(function(t, i){ return e("span",{key:t, className:"flex min-h-7 items-center justify-center border-t border-[#C9A13B]/40"+(i ? " border-l" : "")}, t); })),
        expRet.itens.map(function(x, i){ var rt = expRet.ret[i]||0, tudo = rt>=x.qtd;
          var muda = function(v){ var nv = Object.assign({}, expRet.ret); nv[i] = v; setExpRet(Object.assign({}, expRet, {ret:nv})); };
          return e("div",{key:i, className:"grid grid-cols-[minmax(0,1fr)_3rem_6.5rem] items-center border-t border-[#C9A13B]/40 text-[13px] text-[#171717]"},
            e("span",{className:"flex min-h-8 items-center px-2 leading-tight"}, x.material),
            e("span",{className:"flex min-h-8 items-center justify-center border-l border-[#C9A13B]/40"}, String(x.qtd)),
            e("span",{className:"flex min-h-8 items-center justify-center border-l border-[#C9A13B]/40 px-1"},
              x.qtd===1 ? e("button",{type:"button", "aria-pressed":tudo, onClick:function(){ muda(tudo ? 0 : 1); }, className:"h-7 w-full rounded-md text-[11px] font-semibold "+(tudo ? "bg-[#16A34A] text-white" : "bg-[#FBF5E3] text-[#B45309] ring-1 ring-[#C9A13B]/60")}, tudo ? "Retirado" : "Pendente")
                : e("select",{value:rt, "aria-label":"Retirados de "+x.material, onChange:function(ev){ muda(Number(ev.target.value)); }, className:"h-7 w-full rounded-md bg-white px-1 text-[11px] font-semibold text-[#171717] ring-1 ring-[#C9A13B]/60"},
                    Array.from({length:x.qtd+1}, function(_, n){ return e("option",{key:n, value:n}, n===0 ? "Pendente" : n+" retirado"+(n>1 ? "s" : "")); })))); }),
        e("div",{className:"border-t border-[#C9A13B]/40 p-1.5"},
          e("button",{type:"button", onClick:function(){ d({type:"EXPOSITORES_RETIRADA", id:kitSel.id, por:(l && l.rep) || "", itens:expRet.itens.map(function(x, i){ return {condicional:x.condicional, material:x.material, qtd:x.qtd, retirado:expRet.ret[i]||0}; })}); },
            className:"h-8 w-full rounded-lg text-[13px] font-semibold "+ouro}, retGrav ? "Atualizar retirada" : "Registrar retirada"))));
  // ATENDIMENTO CONCLUÍDO (30/11/2026): última tela. Mostra a situação do acerto e do novo kit e deixa copiar as duas mensagens de novo (agora com o estado final da entrega).
  var telaFechamento = rsGravado && e("div",{className:"flex flex-col gap-2 !m-0 !rounded-none !bg-transparent !px-0 !pt-0 !pb-4 !text-[#171717]"},
    cabecaClara("Atendimento concluído", function(){ setTela("rev"); }, sel.rev),
    avisoClaro("✓ Atendimento de "+sel.rev+" concluído.", true),
    tabClara("Situação", null, [["Acerto", "Gravado", COR_RES.ok], ["Total do acerto", BK(rsGravado.total), "", true], ["Pendência financeira", rsGravado.pendente ? BK(rsGravado.saldo) : "R$ 0,00 · quitado", rsGravado.pendente ? COR_RES.erro : COR_RES.ok], ["Novo kit", entregaDoKit.estado==="nao" ? "Não entregue" : rsGravado.entregaTxt, entregaDoKit.estado==="entregue" ? COR_RES.ok : entregaDoKit.estado==="nao" ? COR_RES.erro : COR_RES.espera],
      entregaDoKit.estado==="nao" && regDoKit && regDoKit.semNovoKit ? ["Motivo", regDoKit.semNovoKit.motivo, "", false, true] : null,   // 07/12/2026: motivo em linha própria, que pode quebrar (em 360 px não cabe numa linha)
      retGrav ? ["Expositores", (retGrav.situacao==="Completa" ? "Retirados · " : "Pendente · ")+retGrav.retirados+" de "+retGrav.qtd, retGrav.situacao==="Completa" ? COR_RES.ok : COR_RES.espera] : null].filter(Boolean)),
    entregaDoKit.estado==="nao" && blocoRetirada,
    botoesCopiar(rsGravado),
    e("button",{onClick:function(){ setTela("rev"); }, className:BT_OURO2}, "Concluir"));
  // RESUMO GERAL DO ACERTO (30/11/2026, Marcus): tela independente, aberta só depois de o servidor confirmar a gravação. Lê SÓ o acerto gravado (memória de cálculo), nunca o formulário da tela.
  var verificarSrv = function(){ setConfSrv({est:"verificando", local:false}); confirmarGravacao(null).then(function(r){ setConfSrv({est:r.ok ? "ok" : "pend", local:!!r.local}); }); };
  var telaResumo = rsGravado && (function(){
    var tabs = tabelasDoResumo(rsGravado);
    return e("div",{className:"flex flex-col gap-2 !m-0 !rounded-none !bg-transparent !px-0 !pt-0 !pb-4 !text-[#171717]"},
      cabecaClara("Resumo do acerto", function(){ setTela("rev"); }, sel.rev),
      confSrv.est==="pend" ? e(React.Fragment,{key:"cs"}, avisoErro("Acerto salvo neste aparelho. O servidor ainda não confirmou."), e("button",{type:"button", onClick:verificarSrv, className:BT_BORDA2}, "Confirmar de novo"))
        : avisoClaro(confSrv.est==="verificando" ? "Confirmando com o servidor..." : confSrv.local ? "✓ Acerto gravado (exemplo: só em memória)." : "✓ Acerto gravado e confirmado pelo servidor.", confSrv.est==="ok"),
      tabs.map(function(t, i){ return e(React.Fragment,{key:"t"+i}, tabClara(t.titulo, t.cab||null, t.linhas.map(function(x){ return [x[0], x[1], COR_RES[x[2]]||"", x[3]]; }))); }),
      botoesCopiar(rsGravado),
      blocoReabrir,
      e("button",{onClick:function(){ setTela("proxkit"); }, className:BT_OURO2}, "Continuar")); })();
  // ATENDIMENTOS REGISTRADOS (07/12/2026, diretoria): histórico da revendedora, do mais recente para o mais antigo, lido SÓ dos registros gravados (s.acertosConsignado).
  // Acerto com novo kit entregue = um registro só (a entrega fica dentro do acerto, entregaKit): nada é somado duas vezes e nada é gravado aqui.
  var NOME_ATD = {acerto:"Acerto", kit_novo_entrega:"Entrega de novo kit", reposicao:"Reposição", reposicao_especial:"Reposição especial"};
  var verAtd = tela==="atendimentos" || tela==="atendimento";
  var ordemAtd = function(r0){ return (r0.data||"")+(r0.hora||"")+String(r0.em || String(r0.id||"").replace(/\D/g, "")).padStart(15, "0"); };
  var atdsRev = !sel || !verAtd ? [] : (s.acertosConsignado||[]).filter(function(r0){ return r0.rev===sel.rev && !r0.cancelado; }).sort(function(a, b){ return ordemAtd(b).localeCompare(ordemAtd(a)); });
  var dataAtd = function(r0){ return r0.data ? String(r0.data).slice(0, 10).split("-").reverse().join("/")+(r0.hora ? " · "+r0.hora : "") : "—"; };
  var rsAtd = function(r0){ var ek = r0.entregaKit || r0.kitNovoOk ? {estado:"entregue"} : r0.semNovoKit ? {estado:"nao", motivo:r0.semNovoKit.motivo, texto:r0.semNovoKit.texto} : {estado:"pendente"};
    return resumoDoRegistro(r0, {estPag:function(p0){ var es0 = estPag(p0); return es0 && es0.conta ? Object.assign({}, es0, {conta:contaCurta(nomeConta(es0))}) : es0; }, entrega:ek}); };
  var linhasAtd = function(r0){
    if(r0.tipo==="acerto"){ var x = rsAtd(r0), ek = r0.entregaKit;
      return [["Venda líquida", BK(x.vendaLiquida)], ["Comissão ("+(x.comissaoPct||0)+"%)", BK(x.comissao)], ["Valor do acerto", BK(x.valorAcerto)], ["Pagamentos", BK(x.pago)],
        ["Situação", x.pendente ? "Pendente "+BK(x.saldo) : "Quitado", x.pendente ? COR_RES.erro : COR_RES.ok, true],
        ek ? ["Novo kit", "Entregue · "+(ek.pecasTotal||0)+" peças"+(ek.valorTotal ? " · "+BK(ek.valorTotal) : ""), COR_RES.ok] : r0.kitNovoOk ? ["Novo kit", "Entregue", COR_RES.ok] : r0.semNovoKit ? ["Novo kit", "Não entregue", COR_RES.erro] : null,
        !ek && !r0.kitNovoOk && r0.semNovoKit ? ["Motivo", r0.semNovoKit.motivo, "", false, true] : null,
        r0.retiradaExpositores ? ["Expositores", (r0.retiradaExpositores.situacao==="Completa" ? "Retirados · " : "Pendente · ")+r0.retiradaExpositores.retirados+" de "+r0.retiradaExpositores.qtd, r0.retiradaExpositores.situacao==="Completa" ? COR_RES.ok : COR_RES.espera] : null]; }
    var k0 = s.kits.find(function(x0){ return x0.id===r0.kitId; }), tk = k0 ? totaisKit(condicionaisDoKit(k0)) : null;
    var conds = r0.condicionais || r0.condicionaisSelecionadas || [], pecas = r0.pecasTotal || (tk ? tk.pecas : 0), valor = r0.valorTotal || (tk ? tk.valor : 0);
    return [["Condicionais", conds.length ? conds.join(", ") : "—"], ["Peças", pecas ? String(pecas) : "—"], [r0.tipo==="kit_novo_entrega" ? "Valor do kit" : "Valor", valor ? BK(valor) : "—"],
      ["Entrega", "Entregue"+(r0.pecasFaltaram ? " · "+r0.pecasFaltaram+" em falta" : ""), r0.pecasFaltaram ? COR_RES.espera : COR_RES.ok, true],
      ["Assinatura", r0.assinatura ? "Assinada" : "Sem assinatura", r0.assinatura ? COR_RES.ok : COR_RES.espera]]; };
  var TELA_CLARA = "flex flex-col gap-2 !m-0 !rounded-none !bg-transparent !px-0 !pt-0 !pb-4 !text-[#171717]";
  var telaAtendimentos = sel && tela==="atendimentos" && e("div",{className:TELA_CLARA},
    cabecaClara("Atendimentos registrados", function(){ setTela("rev"); }, sel.rev, null),
    atdsRev.length===0 ? avisoClaro("Nenhum atendimento registrado.", false)
      : atdsRev.map(function(r0){ return e("div",{key:r0.id, className:"flex flex-col gap-1"},
          tabClara((NOME_ATD[r0.tipo] || "Atendimento")+" · "+dataAtd(r0), null, linhasAtd(r0)),
          e("button",{type:"button", onClick:function(){ setAtdId(r0.id); setTela("atendimento"); }, className:"h-8 w-full rounded-lg border border-[#DCC99A] bg-white text-[13px] font-semibold text-[#806421]"}, "Ver resumo completo"),
          regDoKit && r0.id===regDoKit.id ? blocoReabrir : null); }));   // 07/12/2026 (caso Thalita/Larissa): o bloco verde saiu da ficha e o Reabrir ficou sem caminho; agora fica aqui, no acerto do kit de hoje
  var atdSel = tela==="atendimento" && atdId ? atdsRev.find(function(r0){ return r0.id===atdId; }) : null;
  var telaAtendimento = sel && atdSel && (function(){ var voltar = function(){ setTela("atendimentos"); };
    if(atdSel.tipo==="acerto"){ var x = rsAtd(atdSel);
      return e("div",{className:TELA_CLARA}, cabecaClara("Resumo do acerto", voltar, sel.rev, atdSel.kitId || null),
        tabelasDoResumo(x).map(function(t, i){ return e(React.Fragment,{key:"t"+i}, tabClara(t.titulo, t.cab||null, t.linhas.map(function(y){ return [y[0], y[1], COR_RES[y[2]]||"", y[3]]; }))); }),
        x.vendidasLista && x.vendidasLista.length>0 && tabClara("Peças vendidas", ["Código", "Valor"], x.vendidasLista.map(function(i){ return [i.codigo, BK(i.valor)]; })),
        botoesCopiar(x), regDoKit && atdSel.id===regDoKit.id ? blocoReabrir : null); }
    return e("div",{className:TELA_CLARA}, cabecaClara(NOME_ATD[atdSel.tipo] || "Atendimento", voltar, sel.rev, null),
      tabClara(null, ["Descrição", "Valor"], [["Data", dataAtd(atdSel)]].concat(linhasAtd(atdSel), [
        atdSel.metodoConferencia && ["Conferência", atdSel.metodoConferencia==="contagem_manual" ? "Contagem manual" : "Bipagem"],
        atdSel.obsDivergencia && ["Divergência", atdSel.obsDivergencia]]))); })();
  // PRÓXIMO KIT (Marcus, 30/11/2026): tela INDEPENDENTE, aberta depois que o acerto foi gravado. O acerto nunca depende do kit novo.
  // Duas saídas: entregar (conferência → assinatura → entrega registrada em KITNOVO_ENTREGAR renovacao, sem duplicar o acerto) ou não entregar (motivo gravado no acerto). Comissão de entrega só existe com entrega efetiva.
  var telaProxKit = kitSel && jaAcertado && previaAcerto && (function(){
    var confFim = !!((s.confBip||{})[kitSel.id]||{}).fim, entregue = !!kitSel.kitNovoEntregue, semNK = regDoKit && regDoKit.semNovoKit, ant = acertoForm.vendasAnteriores||[], comMedia = dv.novas && dv.minimo && dv.minimo.regra;
    var situacao = dv.blocoDivida ? dv.blocoDivida : dv.novas && dv.kitNovoRegra && !dv.kitNovoRegra.liberado ? dv.kitNovoRegra.texto
      : kitNovoLiberado ? "Liberado" : previaBase && !previaBase.podeRenovar ? "Vendas abaixo de "+BK(versaoSel.gerais.minRenovar)+": novo kit não liberado" : "Não liberado: "+N1(pctPagoAcerto)+"% pago, mínimo "+kitNovoMin+"%";
    var motivos = ["Revendedora não quis o novo kit", "Kit indisponível", "Kit não liberado", "Entrega posterior", "Outro"];
    var motivoSel = semKit.motivo || (!kitNovoLiberado ? "Kit não liberado" : ""), faltaTxt = motivoSel==="Outro" && !(semKit.texto||"").trim();
    var entregar = function(){ if(confFim) setTela("assinarentrega"); else setTela("selentrega"); };   // 30/11/2026: primeiro a seleção das condicionais, depois o método de conferência
    return e("div",{className:"flex flex-col gap-2 !m-0 !rounded-none !bg-transparent !px-0 !pt-0 !pb-4 !text-[#171717]"},
      cabecaClara("Próximo kit", function(){ setTela("resumoacerto"); }, sel.rev),
      avisoClaro("✓ Acerto gravado. O novo kit é uma etapa à parte.", true),
      comMedia && tabClara(null, ["Histórico de vendas", "Valor"], [
        ["Antepenúltima venda", ant[0]>0 ? BK(ant[0]) : "—"], ["Penúltima venda", ant[1]>0 ? BK(ant[1]) : "—"], ["Última venda", ant[2]>0 ? BK(ant[2]) : "—"],
        ["Venda atual", BK(dv.vendaEfetiva!=null ? dv.vendaEfetiva : acertoForm.vendaBruta)],
        ["Média das últimas 4 vendas", BK(dv.minimo.media), dv.minimo.abaixo ? "text-[#B91C1C]" : "text-[#171717]", true],
        ["Média mínima exigida", BK(dv.minimo.ref)]]),
      tabClara("Liberação", null, [
        ["Percentual pago", N1(pctPagoAcerto)+"% (mínimo "+kitNovoMin+"%)"],
        ["Situação", situacao, kitNovoLiberado ? "text-[#16803D]" : "text-[#B91C1C]", true],
        dv.novaChanceAplicada && ["Nova chance", "Dada (uma vez só)", "text-[#806421]"]]),
      dv.novaChanceDisponivel && !dv.novaChanceAplicada && !entregue && !semNK && e("button",{type:"button", onClick:function(){ setAcertoForm(Object.assign({}, acertoForm, {novaChance:true})); d({type:"ACERTO_NOVA_CHANCE", id:kitSel.id}); }, className:BT_BORDA2}, "Dar nova chance (uma vez só)"),
      e("div",{className:"overflow-hidden rounded-lg border border-[#DCC99A] bg-white"},
        e("p",{className:"flex min-h-8 items-center border-b border-[#DCC99A] bg-[#F0E7D0] px-2 text-[13px] font-semibold text-[#806421]"}, "Condicionais e expositores em aberto"),
        condAbertasFicam.length+expFicam.length===0 ? e("p",{className:"px-2 py-1.5 text-[12px] text-[#64748B]"}, "Nada em aberto: tudo foi conferido neste acerto.")
          : e("table",{className:"w-full table-fixed border-collapse text-[12px] leading-[16px] tabular-nums"}, e("tbody",null,
              condAbertasFicam.map(function(c){ return e("tr",{key:"c"+c.numero}, e("td",{className:"border border-[#DCC99A] px-2 py-1"}, "Condicional "+c.numero), e("td",{className:"border border-[#DCC99A] px-2 py-1 text-right font-medium"}, c.pecas+" peças")); }).concat(
                expFicam.map(function(x){ return e("tr",{key:"x"+x.id}, e("td",{className:"border border-[#DCC99A] px-2 py-1", colSpan:2}, x.qtd+" "+x.nome.toLowerCase())); }))))),
      entregue
        ? avisoClaro("Novo kit entregue e assinado.", true)
        : semNK ? avisoClaro("Novo kit não entregue: "+semNK.motivo+(semNK.texto ? " ("+semNK.texto+")" : ""), false)
        : !kitNovoLiberado && avisoClaro("Kit não liberado pelas regras: "+situacao, false),
      !entregue && kitNovoLiberado && e("button",{onClick:entregar, className:BT_OURO2}, confFim ? "Assinar a entrega do novo kit" : semNK ? "Entregar novo kit agora" : "Entregar novo kit"),
      !entregue && !semNK && !semKit.aberto && e("button",{onClick:function(){ setSemKit({aberto:true, motivo:"", texto:""}); }, className:BT_BORDA2}, "Não entregar novo kit"),
      !entregue && !semNK && semKit.aberto && e("div",{className:"flex flex-col gap-2 overflow-hidden rounded-lg border border-[#DCC99A] bg-white"},
        e("p",{className:"flex min-h-8 items-center border-b border-[#DCC99A] bg-[#F0E7D0] px-2 text-[13px] font-semibold text-[#806421]"}, "Motivo de não entregar o novo kit"),
        e("div",{className:"flex flex-col gap-2 p-2"},
          e("select",{value:motivoSel, "aria-label":"Motivo", onChange:function(ev){ setSemKit(Object.assign({}, semKit, {motivo:ev.target.value})); }, className:"h-10 w-full rounded-lg border border-[#DCC99A] bg-white px-2 text-[12px] text-[#171717] outline-none"},
            [e("option",{key:"m0", value:""}, "Selecione o motivo")].concat(motivos.map(function(m){ return e("option",{key:m, value:m}, m==="Outro" ? "Outro motivo" : m); }))),
          motivoSel==="Outro" && e("input",{value:semKit.texto||"", placeholder:"Escreva o motivo", maxLength:140, onChange:function(ev){ setSemKit(Object.assign({}, semKit, {texto:ev.target.value})); }, className:"h-10 rounded-lg border border-[#DCC99A] !bg-white px-2 text-[12px] text-[#171717] outline-none"}),
          e("button",{disabled:!motivoSel || faltaTxt, onClick:function(){ d({type:"KITNOVO_NAO_ENTREGAR", id:kitSel.id, motivo:motivoSel, texto:(semKit.texto||"").trim()}); setSemKit({aberto:false, motivo:"", texto:""}); }, className:BT_OURO2}, "Registrar motivo"))),   // 07/12/2026: fica nesta tela para a Retirada de expositores (sem expositor, só "Encerrar atendimento")
      semNK && blocoRetirada,
      (entregue || (semNK && !expPend)) && e("button",{onClick:function(){ setTela("fechamento"); }, className:BT_BORDA2}, "Encerrar atendimento")); })();
  // SELEÇÃO DAS CONDICIONAIS DA ENTREGA (30/11/2026, Marcus): a representante confirma quais condicionais saem de fato (nada entra sozinho); depois escolhe como conferir: bipar as peças ou contagem manual.
  // Materiais de apoio (MP/MU) já vêm dentro das condicionais e entram na conferência junto. Maletas e expositores em aberto continuam com a revendedora: não há vínculo deles com o novo kit nos dados (ver decisão do dia).
  var CAIXA_TAB = "overflow-hidden rounded-lg border border-[#DCC99A] bg-white", TH_TAB = "border border-[#DCC99A] px-1 py-1 text-[11px] font-semibold text-[#806421] ", TD_TAB = "border border-[#DCC99A] px-2 py-1 align-middle ";
  var contadores = function(lista){ return e("div",{className:"grid grid-cols-3 overflow-hidden rounded-lg border border-[#DCC99A] bg-white text-center text-[#171717]"}, lista.map(function(x, k){
    return e("div",{key:x[0], className:"flex flex-col "+(k ? "border-l border-[#DCC99A]" : "")}, e("span",{className:"bg-[#F0E7D0] py-0.5 text-[11px] font-semibold text-[#806421]"}, x[0]), e("b",{className:"whitespace-nowrap py-1 text-[13px] font-semibold tabular-nums"}, String(x[1]))); })); };
  var telaSelEntrega = kitSel && jaAcertado && sel && (function(){
    var cfS = (s.confBip||{})[kitSel.id]||{}, conds = condicionaisDoKit(kitSel), marcadas = Array.isArray(cfS.sel) ? cfS.sel : [];
    // REVERSIBILIDADE (06/12/2026, Marcus): nada trava depois de começar a bipar. Trocar condicional, método ou refazer: sempre possível; confirmação só quando há peças conferidas a perder. Só a entrega já assinada fecha.
    var escolhidas = conds.filter(function(c){ return marcadas.indexOf(c.numero)>=0; }), tot = totaisKit(escolhidas), semEsc = escolhidas.length===0;
    var lidasDe = function(c){ return itensDe(c).reduce(function(t, i){ return t+Math.min(i.qtd, (cfS.lidos||{})[c.numero+"|"+i.codigo]||0); }, 0); };
    var lidasEsc = escolhidas.reduce(function(t, c){ return t+lidasDe(c); }, 0), emConf = !!cfS.ini && !cfS.fim;
    var aplicarSel = function(n){ d({type:"CONF_SELECIONAR", kitId:kitSel.id, sel:marcadas.indexOf(n)>=0 ? marcadas.filter(function(x){ return x!==n; }) : marcadas.concat([n])}); setPedeCorte(null); };
    var marcar = function(n){ var tira = marcadas.indexOf(n)>=0, c0 = conds.filter(function(c){ return c.numero===n; })[0], pcs = tira && c0 ? lidasDe(c0) : 0;
      if(pcs>0 || (cfS.fim && !entregueSel)){ setPedeCorte({tipo:"cond", n:n, tira:tira, pecas:pcs}); return; } aplicarSel(n); };
    var entregueSel = !!kitSel.kitNovoEntregue;
    var bipar = function(){ if(!cfS.lib) d({type:"CONF_LIBERAR", kitId:kitSel.id}); if(!cfS.ini && !cfS.fim) d({type:"CONF_INICIAR", kitId:kitSel.id}); setConfVolta("assinarentrega"); setTela("confkit"); };   // a câmera abre sozinha na tela de bipagem
    var irContagem = function(){ if(cfS.ini || cfS.fim) d({type:"CONF_REINICIAR", kitId:kitSel.id}); setConfirmaContagem(false); setPedeCorte(null); setTela("contagem"); };   // trocar a bipagem pela contagem manual: a bipagem parcial sai; as condicionais escolhidas ficam
    var contar = function(){ if(emConf && lidasEsc>0){ setPedeCorte({tipo:"metodo", pecas:lidasEsc}); return; } irContagem(); };
    var corrigir = function(){ var contagemFim = cfS.metodo==="contagem_manual" || (cfS.resultado||{}).porQuantidade; d({type:"CONF_REABRIR", kitId:kitSel.id});
      if(contagemFim){ var m = {}; (cfS.contagem||[]).forEach(function(x){ m[x.cond] = String(x.contado); }); setContMan(m); setConfirmaContagem(false); setTela("contagem"); } else { setConfVolta("assinarentrega"); setTela("confkit"); } };
    var refazer = function(){ d({type:"CONF_REINICIAR", kitId:kitSel.id}); setContMan({}); setConfirmaContagem(false); setPedeCorte(null); };
    return e("div",{className:"flex flex-col gap-2 !m-0 !rounded-none !bg-transparent !px-0 !pt-0 !pb-4 !text-[#171717]"},
      cabecaClara("Entrega do próximo kit", function(){ setTela("proxkit"); }, sel.rev),
      conds.length===0 ? e(CarregaConds,{s:s, d:d, k:kitSel})
        : avisoClaro(cfS.fim ? "Conferência registrada. Se mudar as condicionais, a conferência reabre." : "Marque as condicionais que ficam com a revendedora.", false),
      conds.length>0 && e("div",{className:CAIXA_TAB},
        e("table",{className:"w-full table-fixed border-collapse text-[12px] leading-[16px] tabular-nums"},
          e("colgroup",null, e("col",{style:{width:"17%"}}), e("col",{style:{width:"33%"}}), e("col",{style:{width:"18%"}}), e("col",{style:{width:"32%"}})),
          e("thead",null, e("tr",{className:"bg-[#F0E7D0]"}, [["Seleção","text-center"],["Condicional","text-left"],["Peças","text-right"],["Valor","text-right"]].map(function(h){ return e("th",{key:h[0], className:TH_TAB+h[1]}, h[0]); }))),
          e("tbody",null, conds.map(function(c){ var t = totaisDe(c), on = marcadas.indexOf(c.numero)>=0;
            return e("tr",{key:c.numero, onClick:function(){ marcar(c.numero); }, className:"min-h-7 "+(on ? "bg-[#F5F1E6]" : "")},
              e("td",{className:TD_TAB+"text-center"}, e("input",{type:"checkbox", checked:on, disabled:entregueSel, onChange:function(){ marcar(c.numero); }, onClick:function(ev){ ev.stopPropagation(); }, "aria-label":"Condicional "+c.numero, className:"size-5 accent-[#C9A13B]"})),
              e("td",{className:TD_TAB+"font-medium"}, c.numero), e("td",{className:TD_TAB+"text-right"}, String(t.pecas)), e("td",{className:TD_TAB+"whitespace-nowrap text-right font-medium"}, BK(t.valor))); }),
            e("tr",{className:"bg-[#F5F1E6] font-semibold"}, e("td",{className:TD_TAB}), e("td",{className:TD_TAB+"text-[13px]"}, "Total"), e("td",{className:TD_TAB+"text-right text-[13px]"}, String(tot.pecas)), e("td",{className:TD_TAB+"whitespace-nowrap text-right text-[13px]"}, BK(tot.valor)))))),
      conds.length>0 && contadores([["Condicionais", escolhidas.length], ["Peças", tot.pecas], ["Valor", BK(tot.valor)]]),
      conds.length>0 && (emConf || cfS.fim) && e("p",{className:"px-1 text-[12px] font-semibold text-[#806421]"}, "Conferidas: "+(cfS.fim ? ((cfS.resultado||{}).lidas||0) : lidasEsc)+" de "+tot.pecas+" peças"),
      pedeCorte && e("div",{className:"flex flex-col gap-1.5 rounded-lg border border-[#C9A13B] bg-[#FBF7EC] px-3 py-2 text-[13px] text-[#3B2F0B]", role:"alertdialog"},
        e("b",{className:"font-semibold"}, pedeCorte.tipo==="metodo" ? "Trocar para contagem manual? "+(pedeCorte.pecas===1 ? "A peça já bipada sai" : "As "+pedeCorte.pecas+" peças já bipadas saem")+" da conferência."
          : pedeCorte.tipo==="refazer" ? "Conferir de novo? A conferência registrada é apagada; as condicionais escolhidas ficam."
          : pedeCorte.pecas>0 ? (pedeCorte.tira ? "Retirar a condicional "+pedeCorte.n+"? "+(pedeCorte.pecas===1 ? "A peça já conferida dela sai" : "As "+pedeCorte.pecas+" peças já conferidas dela saem")+" da conferência. As demais ficam." : "Incluir a condicional "+pedeCorte.n+"? A conferência reabre.")
          : (pedeCorte.tira ? "Retirar a condicional "+pedeCorte.n+"? A conferência registrada reabre. As peças conferidas das demais ficam." : "Incluir a condicional "+pedeCorte.n+"? A conferência registrada reabre.")),
        e("div",{className:"grid grid-cols-2 gap-[6px]"},
          e("button",{type:"button", onClick:function(){ setPedeCorte(null); }, className:"h-10 rounded-lg border border-[#C9A13B] bg-white text-[13px] font-semibold"}, "Voltar"),
          e("button",{type:"button", onClick:function(){ if(pedeCorte.tipo==="metodo") irContagem(); else if(pedeCorte.tipo==="refazer") refazer(); else aplicarSel(pedeCorte.n); }, className:"h-10 rounded-lg bg-[#C9A13B] text-[13px] font-semibold text-[#1F1B0E]"}, pedeCorte.tipo==="metodo" ? "Trocar" : pedeCorte.tipo==="refazer" ? "Conferir de novo" : pedeCorte.tira ? "Retirar" : "Incluir"))),
      conds.length>0 && e("p",{className:"px-1 text-[12px] font-semibold text-[#806421]"}, "Como conferir as peças"),
      conds.length>0 && (cfS.fim
        ? e(React.Fragment,null,
            e("button",{type:"button", onClick:function(){ setTela("assinarentrega"); }, className:BT_OURO2}, "Assinar a entrega"),
            e("div",{className:"grid grid-cols-2 gap-2"},
              e("button",{type:"button", disabled:entregueSel, onClick:corrigir, className:BT_BORDA2+" !min-h-[44px] !text-[13px] !font-semibold"}, "Corrigir conferência"),
              e("button",{type:"button", disabled:entregueSel, onClick:function(){ setPedeCorte({tipo:"refazer"}); }, className:BT_BORDA2+" !min-h-[44px] !text-[13px] !font-semibold"}, "Conferir de novo")))
        : e("div",{className:"grid grid-cols-2 gap-2"},
            e("button",{type:"button", disabled:semEsc, onClick:bipar, className:BT_OURO2}, cfS.ini ? "Continuar bipagem" : "Bipar peças"),
            e("button",{type:"button", disabled:semEsc, onClick:contar, className:BT_BORDA2+" !min-h-[44px] !text-[13px] !font-semibold"}, "Contagem manual"))),
      conds.length>0 && semEsc && e("p",{className:"px-1 text-[11px] text-[#64748B]"}, "Marque ao menos uma condicional para conferir.")); })();
  // CONTAGEM MANUAL (30/11/2026): só a quantidade física por condicional. Não gera bipagem individual; o método fica gravado como contagem manual.
  var telaContagem = kitSel && jaAcertado && sel && (function(){
    var cfC = (s.confBip||{})[kitSel.id]||{}, escolhidas = condicionaisConf(kitSel, cfC), tot = totaisKit(escolhidas);
    var val = function(c){ var v = contMan[c.numero]; return v===undefined || v==="" ? null : Math.max(0, parseInt(v, 10)||0); };
    var completo = escolhidas.length>0 && escolhidas.every(function(c){ return val(c)!==null; }), dif = completo && escolhidas.some(function(c){ return val(c)!==totaisDe(c).pecas; });
    var contadoTot = escolhidas.reduce(function(t, c){ return t+(val(c)||0); }, 0), muda = function(c, v){ var o = Object.assign({}, contMan); o[c.numero] = v==="" ? "" : String(Math.max(0, parseInt(v, 10)||0)); setContMan(o); setConfirmaContagem(false); };
    var situacao = function(c){ var v = val(c), ex = totaisDe(c).pecas; return v===null ? ["—", ""] : v===ex ? ["Confere", COR_RES.ok] : v<ex ? ["Faltam "+(ex-v), COR_RES.erro] : ["Sobram "+(v-ex), COR_RES.espera]; };
    var confirmar = function(){ if(dif && !confirmaContagem){ setConfirmaContagem(true); return; } var o = {}; escolhidas.forEach(function(c){ o[c.numero] = val(c); }); d({type:"CONF_CONTAGEM", kitId:kitSel.id, contagem:o}); setConfirmaContagem(false); setTela("assinarentrega"); };
    return e("div",{className:"flex flex-col gap-2 !m-0 !rounded-none !bg-transparent !px-0 !pt-0 !pb-4 !text-[#171717]"},
      cabecaClara("Contagem manual", function(){ setTela("selentrega"); }, sel.rev),
      cfC.fim ? avisoClaro("Conferência já registrada ("+(cfC.metodo==="contagem_manual" ? "contagem manual" : "bipagem")+"). Siga para a assinatura.", true)
        : avisoClaro("Conte as peças de cada condicional e informe a quantidade. O método fica registrado como contagem manual.", false),
      escolhidas.length===0 ? avisoErro("Nenhuma condicional escolhida. Volte e marque as condicionais da entrega.")
        : e("div",{className:CAIXA_TAB},
            e("table",{className:"w-full table-fixed border-collapse text-[12px] leading-[16px] tabular-nums"},
              e("colgroup",null, e("col",{style:{width:"30%"}}), e("col",{style:{width:"18%"}}), e("col",{style:{width:"22%"}}), e("col",{style:{width:"30%"}})),
              e("thead",null, e("tr",{className:"bg-[#F0E7D0]"}, [["Condicional","text-left"],["Esperado","text-right"],["Contado","text-center"],["Situação","text-right"]].map(function(h){ return e("th",{key:h[0], className:TH_TAB+h[1]}, h[0]); }))),
              e("tbody",null, escolhidas.map(function(c){ var ex = totaisDe(c).pecas, sit = situacao(c);
                return e("tr",{key:c.numero, className:"min-h-7"},
                  e("td",{className:TD_TAB+"font-medium"}, c.numero), e("td",{className:TD_TAB+"text-right"}, String(ex)),
                  e("td",{className:"border border-[#DCC99A] p-0.5 text-center"}, e("input",{value:contMan[c.numero]===undefined ? "" : contMan[c.numero], inputMode:"numeric", placeholder:"0", disabled:!!cfC.fim, "aria-label":"Peças contadas da condicional "+c.numero, onChange:function(ev){ muda(c, ev.target.value.replace(/\D/g, "")); }, className:"h-8 w-full rounded-md border border-[#C9A13B] !bg-white px-1 text-center text-[13px] font-semibold tabular-nums text-[#171717] outline-none"})),
                  e("td",{className:TD_TAB+"whitespace-nowrap text-right font-medium "+sit[1]}, sit[0])); }),
                e("tr",{className:"bg-[#F5F1E6] font-semibold"}, e("td",{className:TD_TAB+"text-[13px]"}, "Total"), e("td",{className:TD_TAB+"text-right text-[13px]"}, String(tot.pecas)), e("td",{className:TD_TAB+"text-center text-[13px]"}, completo ? String(contadoTot) : "—"), e("td",{className:TD_TAB}))))),
      dif && !cfC.fim && avisoErro(confirmaContagem ? "Confirme de novo: a falta vira erro de quem bipou o kit na empresa e a diferença fica registrada." : "Há diferença. Corrija o número contado ou confirme assim mesmo."),
      cfC.fim ? e("button",{type:"button", onClick:function(){ setTela("assinarentrega"); }, className:BT_OURO2}, "Continuar")
        : e("button",{type:"button", disabled:!completo, onClick:confirmar, className:BT_OURO2}, dif && confirmaContagem ? "Confirmar mesmo com diferença" : "Confirmar conferência"),
      e("button",{type:"button", onClick:function(){ setTela("selentrega"); }, className:BT_BORDA2}, "Voltar")); })();
  // ENTREGA DO NOVO KIT NA RENOVAÇÃO (Marcus, 28/11/2026; fluxo de 30/11/2026): assinatura SÓ depois de a conferência (bipagem ou contagem manual) estar confirmada. A entrega só vale depois da gravação confirmada pelo servidor.
  // Comissão: continua a regra de 02/11/2026 (domain/comissoes.js). A renovação paga só a comissão do acerto; o valor de kit novo é só da revendedora nova. Sem assinatura o kit não sai. Nada de comissão antes deste evento.
  var telaAssinarEntrega = kitSel && jaAcertado && sel && (function(){ var cfE = (s.confBip||{})[kitSel.id]||{}, rE = cfE.fim ? (cfE.resultado||{}) : null, cdE = condicionaisConf(kitSel, cfE), tkE = totaisKit(cdE), kidE = kitSel.id;
    var metodoE = rE ? (rE.metodo==="contagem_manual" ? "contagem_manual" : rE.porQuantidade ? "quantidade" : "bipagem") : "", metodoTxt = {contagem_manual:"Contagem manual", quantidade:"Contagem por quantidade", bipagem:"Bipagem"}[metodoE] || "—";
    var obsE = !rE || !rE.erros ? "" : rE.porQuantidade ? (cfE.nota || (rE.faltas||[]).map(function(f){ return Array(Math.max(1, f.qtd||1)).fill(f.codigo).join(", "); }).join(", ")) : "Faltaram: "+(rE.faltas||[]).map(function(f){ return Array(Math.max(1, f.qtd||1)).fill(f.codigo).join(", "); }).join(", ");
    return e(TelaAssinatura,{titulo:"Assinatura da entrega", nome:sel.rev, modo:"unico", regras: versaoBaseSel ? textoRegras(versaoBaseSel, modalidadeKit) : [], rotuloBotao:"Concluir entrega do novo kit", antesOk:!!rE && !kitSel.kitNovoEntregue, erro:gravEntrega.est==="erro" ? gravEntrega.msg : "",
      resumo:[["Condicionais entregues", cdE.map(function(c){ return c.numero; }).join(", ") || "—"], ["Peças", String(tkE.pecas)], ["Valor total", BK(tkE.valor)], ["Conferência", metodoTxt], ["Peças conferidas", rE ? (rE.lidas||0)+" de "+(rE.esperadas||0) : "Falta conferir"]].concat(rE && rE.nFaltas>0 ? [["Peças em falta", String(rE.nFaltas), "text-[#B91C1C]"]] : []),
      onVoltar:function(){ setTela(cfE.fim ? "selentrega" : "proxkit"); },
      onAbrirRegras:function(){ setRegrasDaAssinatura("assinarentrega"); setTela("regrascom"); },
      onConcluir:function(r){ if(!rE || !r.assinatura) return;
        if(!kitSel.kitNovoEntregue) d({type:"KITNOVO_ENTREGAR", id:kidE, renovacao:true, condicionais:(rE.conds && rE.conds.length ? rE.conds : cdE.map(function(c){ return c.numero; })), pecasTotal:rE.esperadas||tkE.pecas, pecasFaltaram:rE.nFaltas||0, obsDivergencia:obsE, metodo:metodoE, valorTotal:tkE.valor, regrasLidas:r.regrasLidas||[], assinatura:r.assinatura});   // nova tentativa depois de falha não entrega de novo
        setGravEntrega({est:"gravando", msg:""});
        confirmarGravacao(function(st){ var k2 = (st.kits||[]).find(function(x){ return x.id===kidE; }); return !!(k2 && k2.kitNovoEntregue); }).then(function(r2){
          if(r2.ok){ setGravEntrega({est:"", msg:""}); setTela("proxkit"); }
          else setGravEntrega({est:"erro", msg:r2.motivo==="nao-gravou" ? "Não consegui gravar a entrega. Confira os avisos e tente de novo." : "O servidor ainda não confirmou a entrega. Ela está salva neste aparelho. Confira a internet e toque em Concluir de novo."}); }); }}); })();
  var blocoClaro = "rounded-2xl border "+LINHA_CARD+" bg-white p-3 text-[13px] text-[#111827]";
  var perfilAtual = sel ? perfilDaRev(s.perfisRev, sel) : {};
  var fone1 = perfilAtual.fone1!==undefined ? perfilAtual.fone1 : (sel && sel.fone) || "";
  var fone2 = perfilAtual.fone2 || "";
  var refsBase = [];
  var refsAtuais = (perfilAtual.refs || refsBase).slice(0,3);
  var salvarPerfil = function(patch){ if(sel) d({type:"SALVAR_PERFIL_REV", chave:sel.rev, patch:Object.assign({}, patch, (sel.cod || sel.codRev) ? {revCod:String(sel.cod || sel.codRev)} : {})}); };
  var setRef = function(i, campo, valor){ var novo = [0,1,2].map(function(j){ return Object.assign({nome:"",rel:"",fone:""}, refsAtuais[j]); });
    novo[i][campo] = valor; salvarPerfil({refs:novo}); };
  var enderecoCasa = perfilAtual.enderecoCasa!==undefined ? perfilAtual.enderecoCasa : (sel && sel.bairro) || "";
  var enderecoTrabalho = perfilAtual.enderecoTrabalho || "";
  var profissao = perfilAtual.profissao || "";
  var formatarFone = function(v){
    var d = (v||"").replace(/\D/g,"").slice(0,11);
    if(d.length<=2) return d.length ? "("+d : d;
    if(d.length<=6) return "("+d.slice(0,2)+") "+d.slice(2);
    if(d.length<=10) return "("+d.slice(0,2)+") "+d.slice(2,6)+"-"+d.slice(6);
    return "("+d.slice(0,2)+") "+d.slice(2,7)+"-"+d.slice(7);
  };
  var campoEdit = function(label, chave, placeholder, defaultVal, formatador){
    var val = perfilAtual[chave]!==undefined ? perfilAtual[chave] : (defaultVal||"");
    return e("div",{key:chave, className:"py-1.5"},
      e("p",{className:"mb-1 text-[10.5px] font-semibold uppercase tracking-wide text-[#9A8B63]"}, label),
      e("input",{value:val, placeholder:placeholder||"", inputMode: formatador?"tel":undefined,
        onChange:function(ev){ var o={}; o[chave]= formatador ? formatador(ev.target.value) : ev.target.value; salvarPerfil(o); },
        className:"h-9 w-full rounded-lg bg-[#F4F5F7] px-2 text-[13px] text-[#111827] outline-none ring-1 ring-black/10"}));
  };
  var linhaInfo = function(label, valor, opts){ opts = opts||{};
    return e("div",{key:label, className:"flex items-start justify-between gap-2 py-1"+(opts.primeiro?"":" border-t "+LINHA_CARD)},
      e("div",{className:"min-w-0 flex-1"},
        e("p",{className:"text-[11px] font-semibold", style:{color:opts.cor||"#9A8B63"}}, label),
        valor ? e("p",{className:"text-[13px] font-medium leading-snug text-[#111827]"}, valor)
              : e("p",{className:"text-[13px] font-medium text-amber-700"}, "Pendente")),
      e("div",{className:"flex shrink-0 items-center gap-1.5"},
        opts.favKey && valor && e("button",{onClick:function(){ salvarPerfil({enderecoFavorito: opts.favAtivo ? null : opts.favKey}); },
          "aria-label": opts.favAtivo ? "Tirar "+label+" dos favoritos" : "Marcar "+label+" como favorito", title: opts.favAtivo ? "Favorito (aparece na lista)" : "Marcar como favorito",
          className:"grid size-7 shrink-0 place-items-center rounded-full "+(opts.favAtivo ? "bg-amber-400 text-white" : "bg-black/5 text-[#9CA3AF]")},
          e(Icon,{n:"star", s:13, peso: opts.favAtivo ? "fill" : undefined})),
        opts.copiar && valor && e("button",{onClick:function(){ copiarEndereco(opts.id, valor); }, "aria-label":"Copiar "+label,
          className:"grid size-7 shrink-0 place-items-center rounded-full "+(copiadoId===opts.id ? "bg-emerald-500 text-white" : "bg-black/5 text-[#4B5563]")},
          e(Icon,{n: copiadoId===opts.id ? "check" : "copiar", s:13}))));
  };
  var vdSel = sel ? vendMes(sel) : 0;
  // 07/12/2026 (auditoria D): prévia com centavos (antes arredondava para reais inteiros). É comissão PREVISTA, não a liberada (essa só sai em Comissões, por pagamento conferido).
  var acertoSel = sel ? Math.round(vdSel*(1-((comissaoRev(vdSel, s.cfg)||{pct:0}).pct/100))*100)/100 : 0;
  var comissaoRepSel = Math.round(acertoSel*PCT_COMISSAO_REP_CARD*100)/100;
  var linhaFone = function(fone, id, label){ return e("div",{className:"flex items-center justify-between gap-2"},
    e("span",{className:MONO+" text-[13px] font-medium text-[#4B3B14]"}, fone),
    e("div",{className:"flex shrink-0 items-center gap-1"},
      e("button",{onClick:function(){ copiarEndereco(id, fone); }, "aria-label":"Copiar "+label,
        className:"grid size-8 shrink-0 place-items-center rounded-full "+(copiadoId===id ? "bg-emerald-500 text-white" : "bg-black/10 text-[#6B5A2E]")},
        e(Icon,{n: copiadoId===id ? "check" : "copiar", s:13})),
      e("button",{type:"button", onClick:function(){ abrirChat(sel.rev); }, "aria-label":"Conversar no chat", title:"Conversar no chat", className:"grid size-8 shrink-0 place-items-center rounded-full bg-emerald-500 text-white"}, e(Icon,{n:"whats", s:14})))); };
  var blocoNome = sel && e("div",{className:"overflow-hidden rounded-2xl border "+LINHA_CARD, style:{background:"linear-gradient(135deg,#FFFFFF 0%,#F5E6BE 100%)"}},
    e("div",{className:"flex items-center justify-between gap-2 px-2.5 py-0.5"},
      e("b",{className:"min-w-0 text-[13px] font-semibold text-[#111827]"}, sel.rev),
      e("button",{onClick:function(){ setEditandoPerfil(!editandoPerfil); }, "aria-label":editandoPerfil?"Concluir edição":"Editar dados",
        className:"grid size-8 shrink-0 place-items-center rounded-full "+(editandoPerfil?"bg-emerald-500 text-white":"bg-black/10 text-[#6B5A2E]")},
        e(Icon,{n: editandoPerfil?"check":"pencil", s:14}))),
    e("div",{className:"flex flex-col gap-0.5 border-t "+LINHA_CARD+" px-2.5 py-0.5"},
      editandoPerfil
        ? e(React.Fragment,null,
            campoEdit("Telefone (WhatsApp)","fone1","(41) 90000-0000", sel.fone, formatarFone),
            campoEdit("2º telefone (opcional)","fone2","(41) 90000-0000", null, formatarFone))
        : e(React.Fragment,null,
            fone1 && linhaFone(fone1, "fone1-"+sel.id, "WhatsApp de "+sel.rev),
            fone2 && e("div",{className:"border-t "+LINHA_CARD+" pt-1.5"}, linhaFone(fone2, "fone2-"+sel.id, "2º WhatsApp de "+sel.rev)))),
    // 07/12/2026 (diretoria): tabela no padrão da calculadora (cabeçalho bege, fundo branco, borda dourada fina, 3 colunas iguais, tudo centralizado, cores discretas).
    // Venda APP = só a venda do app da revendedora no ciclo atual (sel.vendaApp), nunca a informada, a média nem a considerada. Acerto e Comissão Rep. seguem a conta de antes.
    e("div",{className:"border-t "+LINHA_CARD+" bg-white p-1.5"},
      e("div",{className:"grid grid-cols-3 overflow-hidden rounded-lg border border-[#C9A13B]/60 text-center"},
        ["Venda APP", "Acerto", "Comissão Rep."].map(function(t, i){ return e("span",{key:t, className:"flex min-h-7 items-center justify-center bg-[#F3EAD3] px-1 text-[11px] font-semibold text-[#8A6A12] "+(i ? "border-l border-[#C9A13B]/40" : "")}, t); }),
        [[BK(vendaAppFicha && vendaAppFicha.id===sel.id ? vendaAppFicha.v : (sel.vendaApp || 0)), "text-[#15803D]"], [BK(acertoSel), "text-[#1D4ED8]"], [BK(comissaoRepSel), "text-[#8A6A12]"]].map(function(c, i){
          return e("span",{key:i, className:MONO+" flex min-h-8 items-center justify-center whitespace-nowrap border-t border-[#C9A13B]/40 px-1 text-[13px] font-medium "+c[1]+(i ? " border-l" : "")}, c[0]); }))));
  var GRAD_OURO = "linear-gradient(135deg,#FFFFFF 0%,#F5E6BE 100%)";
  var CorEnd = "#A67C12";
  var blocoEnderecos = sel && e("div",{className:"rounded-2xl border "+LINHA_CARD+" px-3 py-1", style:{background:GRAD_OURO}},
    editandoPerfil
      ? e(React.Fragment,null,
          campoEdit("Endereço residencial","enderecoCasa","Rua, número - bairro, cidade - UF", sel.bairro),
          campoEdit("Endereço de trabalho","enderecoTrabalho","Rua, número - bairro, cidade - UF"),
          campoEdit("Profissão","profissao","Ex.: Cabeleireira"))
      : e(React.Fragment,null,
          linhaInfo("Endereço residencial", enderecoCasa, {copiar:true, id:"end-"+sel.id, primeiro:true, cor:CorEnd, favKey:"casa", favAtivo:perfilAtual.enderecoFavorito==="casa"}),
          linhaInfo("Endereço de trabalho", enderecoTrabalho, {copiar:true, id:"endtrab-"+sel.id, cor:CorEnd, favKey:"trabalho", favAtivo:perfilAtual.enderecoFavorito==="trabalho"}),
          linhaInfo("Profissão", profissao, {cor:CorEnd})));
  var CorRef = "#A67C12";
  var blocoRefs = sel && e("div",{className:"flex flex-col gap-1 rounded-2xl border "+LINHA_CARD+" px-3 py-2", style:{background:GRAD_OURO}},
    e("p",{className:"text-[11px] font-semibold", style:{color:CorRef}},"Contatos de referência"),
    [0,1,2].map(function(i){
      var r = Object.assign({nome:"",rel:"",fone:""}, refsAtuais[i]); var vazio = !r.nome && !r.rel && !r.fone;
      if(editandoPerfil) return e("div",{key:i, className:"flex flex-col gap-1.5 rounded-xl bg-white p-2.5"},
        e("div",{className:"flex gap-1.5"},
          e("input",{value:r.nome, placeholder:"Nome", onChange:function(ev){setRef(i,"nome",ev.target.value);},
            className:"h-9 flex-1 rounded-lg bg-[#F4F5F7] px-2 text-[13px] text-[#111827] outline-none ring-1 ring-black/10"}),
          e("input",{value:r.rel, placeholder:"Relação", onChange:function(ev){setRef(i,"rel",ev.target.value);},
            className:"h-9 w-24 rounded-lg bg-[#F4F5F7] px-2 text-[13px] text-[#111827] outline-none ring-1 ring-black/10"})),
        e("input",{value:r.fone, placeholder:"Telefone", onChange:function(ev){setRef(i,"fone",ev.target.value);},
          className:"h-9 w-full rounded-lg bg-[#F4F5F7] px-2 text-[13px] text-[#111827] outline-none ring-1 ring-black/10"}));
      return e("div",{key:i, className:"flex items-center gap-2 rounded-xl bg-white px-2.5 py-1"},
        e("span",{className:"grid size-7 shrink-0 place-items-center rounded-full text-white", style:{background:CorRef}}, e(Icon,{n:"user", s:13})),
        e("div",{className:"min-w-0 flex-1"},
          vazio
            ? e("p",{className:"text-[13px] font-medium text-amber-700"},"Pendente")
            : e(React.Fragment,null,
                e("p",{className:"text-[13px] font-medium text-[#111827]"}, r.nome+(r.rel?" · "+r.rel:"")),
                e("p",{className:"text-[11px] text-[#5B4410]"}, r.fone||"—"))),
        !vazio && r.fone && e("a",{href:"https://wa.me/55"+r.fone.replace(/\D/g,""), target:"_blank", rel:"noreferrer", "aria-label":"WhatsApp de "+r.nome,
          className:"grid size-8 shrink-0 place-items-center rounded-full bg-emerald-500 text-white"}, e(Icon,{n:"whats", s:14}))); }));
  // 03/12/2026 (Marcus): o botão "Condicionais" saiu da página da revendedora (não abria nada; as condicionais ficam no admin)
  var blocoStatusHoje = sel && sel.hoje && e("div",{className:"flex flex-col gap-2"},
    // 05/11/2026 (Marcus): bloco compacto, uma linha só (listagem de hoje · tipo do kit · situação)
    e("div",{className:"flex min-h-8 items-center justify-between gap-2 rounded-2xl border "+LINHA_CARD+" bg-white px-3 py-1"},
      e("span",{className:"min-w-0 flex-1 text-[13px] leading-tight text-[#111827]"}, e("b",null,"Hoje"), " · "+(TIPO_KIT[sel.tipoKit]||TIPO_KIT.acerto_kit)[0]),
      sel.status==="acertado" ? badge("Realizado", "info") : badge(STATUS_REP[sel.status]||STATUS_LB[sel.status]||"", STATUS_TP[sel.status])));   // 07/12/2026 (diretoria): atendimento finalizado = "Realizado", em azul
  // 07/12/2026 (diretoria): os blocos verdes "Acerto registrado", "Kit novo entregue" e "Reposição entregue" saíram da ficha: o atendimento concluído fica em "Atendimentos registrados" (fim da página), lido dos mesmos registros
  var botaoAtendimentos = sel && e("button",{type:"button", onClick:function(){ setTela("atendimentos"); setAtdId(null); }, className:"flex h-8 w-full items-center justify-center gap-2 rounded-xl border border-[#C9A13B]/50 bg-white text-[13px] font-semibold text-[#8A6A12]"},
    e(Icon,{n:"calendario", s:13}), "Atendimentos registrados");
  // Marcus, 24/11/2026: quando a representante já agendou o atendimento, o botão vira "Atendimento agendado · Mudar data" (leva ao pedido de mudança de data, que pergunta o motivo); o botão "Alterar data do acerto" saiu.
  var hojeAg = isoDia(new Date());
  var kitAgendado = sel && !sel.realizado && (sel.hoje || s.kits.some(function(k){ return k.rev===sel.rev && k.status!=="retirado" && minhasL.some(function(x){ return x.id===k.lid && (x.data||"")>=hojeAg; }); }));
  // 07/12/2026 (diretoria): os dois botões do atendimento têm o mesmo formato (BT_ATEND: 32 px, uma linha, 13 px negrito, dourado).
  // Ajuste fino (07/12/2026): 50% cada, mesma altura e fonte; o 1º bege secundário ("Mudar agendamento" quando já agendado), o 2º dourado principal.
  var BT_BASE = "relative flex h-8 w-full min-w-0 items-center justify-center whitespace-nowrap rounded-lg px-5 text-center text-[13px] font-semibold ";
  var BT_ATEND = BT_BASE+ouro;
  var botaoAgendar = sel && e("button",{onClick:function(){ setAgendarAberto(!agendarAberto); setMenuAberto(false); }, className:BT_BASE+"border border-[#C9A13B]/60 bg-[#F3EAD3] text-[#8A6A12]"},
    kitAgendado ? "Mudar agendamento" : "Agendar atendimento");
  // limite de reposições por semana da representante (Encomendas e reposições → Regras, padrão 10; semana de segunda a domingo)
  var limiteReposSemana = limiteReposSemanaDe(s);   // 03/12/2026: o mesmo limite e a mesma contagem do reducer (domain/listagem-inclusao.js)
  var reposSemana = reposicoesNaSemana(s, l.rep, agendaForm.data || isoDia(new Date()));
  var reposCheia = reposSemana>=limiteReposSemana;
  var listagensNaData = sel && agendaForm.data ?s.listagens.filter(function(x){return x.rep===l.rep && !x.fechada && x.data===agendaForm.data;}) : [];
  useEffect(function(){ if(!autoAg) return; if(listagensNaData.length>0){ setAutoAg(false); if(!(tipoAgenda==="reposicao" && reposCheia)){ pedir(tipoAgenda, {lid:listagensNaData[0].id, hora:agendaForm.hora||null, ficarNaTela:true}); setAgendarAberto(false); } return; } var tm = setTimeout(function(){ setAutoAg(false); }, 4000); return function(){ clearTimeout(tm); }; }, [autoAg, listagensNaData.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(function(){ if(!semAg) return; var hojeI = isoDia(new Date()), lh = s.listagens.find(function(x){ return x.rep===l.rep && x.data===hojeI && !x.fechada; });
    if(lh){ setSemAg(false); setAbrirSemAg(true); pedir("acerto_kit", {lid:lh.id, hora:new Date().toTimeString().slice(0,5), ficarNaTela:true, semAgendamento:true}); return; }
    var tm = setTimeout(function(){ setSemAg(false); }, 4000); return function(){ clearTimeout(tm); }; }, [semAg, s.listagens.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  // 07/12/2026 (diretoria): Agendar atendimento e Mudar data abrem o bloco na PRÓPRIA ficha (mobile/agenda-ficha-rep.js): média, venda do app, venda informada,
  // venda considerada, renovação, valor do próximo kit, observações e o destino (listagem existente, nova montagem ou somente acerto), nos mesmos registros da Listagem.
  // O formulário antigo (data, horário e listagens do dia) saiu daqui: a mesma inclusão agora passa por esse bloco.
  var agFicha = sel ? kitAgendadoDe(s, l.rep, sel.rev, sel.cod) : null;
  var blocoAgendaForm = sel && agendarAberto && e(AgendaFicha,{key:"ag"+sel.id+":"+(agFicha ? agFicha.k.id : ""), s:s, d:d, l:l, rev:sel, exemplo:EXEMPLO, codRep:codigoRep(s, l.rep), ag:agFicha, ouro:ouro, fechar:function(){ setAgendarAberto(false); }});
  var blocoHistorico = sel && e(HistoricoFicha,{key:"hc"+sel.id, s:s, rep:l.rep, codRep:codigoRep(s, l.rep), rev:sel, exemplo:EXEMPLO, kit:agFicha ? agFicha.k : null, aoVendaApp:function(v){ setVendaAppFicha({id:sel.id, v:v}); }});
  var blocoSolicitar = sel && !sel.hoje && mostrarSolicitar && e("div",{className:"flex flex-col gap-2 "+blocoClaro},
    e("p",{className:"text-[12px] font-bold uppercase tracking-wide text-[#6B7280]"},"Solicitar kit pra retirada"),
    minhasL.length===0
      ? e("div",{className:"flex flex-col gap-2"},
          e("p",{className:"text-[12px] text-[#6B7280]"},"Nenhuma listagem aberta ainda. Crie uma para continuar."),
          e(NovaListagemRep,{s:s, d:d, rep:l.rep, ouro:ouro}))
      : e(React.Fragment,null,
          novaListagemAberta && e(NovaListagemRep,{s:s, d:d, rep:l.rep, ouro:ouro, aoCancelar:function(){ setNovaListagemAberta(false); }, aoCriar:function(){ setNovaListagemAberta(false); }}),
          !novaListagemAberta && e("button",{type:"button", onClick:function(){ setNovaListagemAberta(true); }, className:"flex h-8 items-center justify-center gap-1.5 rounded-xl bg-[#F3F4F6] text-[13px] font-semibold text-[#111827]"}, e(Icon,{n:"plus", s:14}), "Nova listagem"),
          e("select",{value:lPed.id, onChange:function(ev){setLidPed(ev.target.value);}, "aria-label":"Listagem",
            className:"h-10 rounded-xl bg-[#F4F5F7] px-3 text-sm font-semibold text-[#111827] outline-none ring-1 ring-black/10"},
            minhasL.map(function(x){ var cheiaX = listagemCheia(s, x.id);
              return e("option",{key:x.id, value:x.id, disabled:cheiaX}, "Retirada "+x.horario+" · "+x.destino+" ("+kitsNaListagem(s,x.id)+"/"+capacidadeListagem(x)+")"+(cheiaX?" · Lotada":"")); })),
          passouPrazo(lPed, Date.now(), s.cfg) && e("p",{className:"text-[12px] font-semibold text-rose-600"},"Prazo encerrado ("+prazoDaListagem(lPed, s.cfg).texto+"). Só a Deysiane libera."),
          listagemCheia(s, lPed.id) && e("p",{className:"text-[12px] font-semibold text-rose-600"},"Essa listagem já está cheia. Escolha outra."),
          e("button",{disabled:listagemCheia(s, lPed.id) || passouPrazo(lPed, Date.now(), s.cfg), onClick:function(){pedir("acerto_kit"); setMostrarSolicitar(false);},
            className:"h-10 rounded-xl text-[13px] font-bold disabled:opacity-40 "+ouro},"Confirmar: acerto + kit")));
  var abrirAcertoNovo = function(){
    // Andrielle Taborda vem com o exemplo que o Marcus pediu já preenchido (condicionais + venda + 1 remarcação), pra testar o resto.
    var demoAndrielle = sel.rev==="Andrielle Taborda", demoMarcia = sel.rev==="Márcia Camargo";   // Márcia: acerto normal de R$ 12.268,00, sem kit novo
    var pgsTodos = pagamentosDoPedido(s.lancFin, kitSel.id, s), hojeAc = isoDia(new Date()), pgsPedidos = pagamentosRecentes(pgsTodos, hojeAc);   // pagamentos que ela já lançou e pediu conta antes de sair da tela
    if(pgsPedidos.length<pgsTodos.length) d({type:"AVISO", txt:"Pagamento de um atendimento anterior deste kit ficou fora deste acerto. Lance só o que a revendedora paga agora."});   // 18/12/2026 (Bruna, caso Beatriz): o Pix de 25/11 voltava no acerto de 18/12
    if(apiAtiva()){ var kidB = kitSel.id; chamar("GET", "/representante/rascunho?rep="+encodeURIComponent(l.rep)+"&kitId="+encodeURIComponent(kidB)).then(function(j){ var x = j && j.rascunho; if(!x) return; var dnB = donoRev(sel), deOutra = function(z){ return !!z && ((z.dono && !mesmoDono(z.dono, dnB)) || (!z.dono && condsDeOutra(z.acertoForm, condicionaisRev))); };   // 04/12/2026: rascunho com o acerto de outra revendedora não volta
      var c = maisCompleto(deOutra(x.dados) ? null : x.dados, deOutra(x.melhor) ? null : x.melhor); if(!c || pontosAcerto(c.acertoForm)<=0) return;
      setAcertoForm(function(f0){ if(reinicioDe(f0)>reinicioDe(c.acertoForm) || pontosAcerto(f0)>=pontosAcerto(c.acertoForm)) return f0; var f = Object.assign({}, FORM_ACERTO_VAZIO, c.acertoForm||{}); var ps = pagamentosRecentes(pagamentosDoProprioAtendimento(s.acertosConsignado, kidB, f.pagamentos||[]), hojeAc); f.condicionaisSelecionadas = condicionaisDoProprioAtendimento(s.acertosConsignado, kidB, f.condicionaisSelecionadas||[]); (f0.pagamentos||[]).forEach(function(z){ if(!ps.some(function(y){ return y.pid===z.pid; })) ps = ps.concat([z]); }); f.pagamentos = ps; d({type:"AVISO", txt:"Acerto recuperado do servidor: continua de onde parou.", tom:"ok"}); return f; }); }).catch(function(){}); }
    setAcertoForm(Object.assign({}, FORM_ACERTO_VAZIO, demoAndrielle ? {vendaBruta:3000, condicionaisSelecionadas:["091719","092240"]} : demoMarcia ? {vendaBruta:12268, condicionaisSelecionadas:["093801","093802"]} : {}, {vendasAnteriores:vendasAntSistema()}, pgsPedidos.length ? {pagamentos:pgsPedidos} : {}));
    if(demoAndrielle && !(kitSel.remarcacoesLista||[]).length) d({type:"KIT_REMARCAR", id:kitSel.id, isenta:false, motivo:""});
    setRegEscolha(null); setBrindeIn(BRINDE_IN_VAZIO); setLancAberto(false); setNegociarAberto(false); setBlocoAberto(0); setTela("calcacerto"); };
  var previstaTxt = ((l && l.data) || isoDia(new Date())).split("-").reverse().join("/");
  var opcoesAtendimento = [
    {lb: jaAcertado ? "Ver acerto (já registrado)" : "Realizar acerto + kit novo", icone:"calc", cor:"#16A34A", ativo:true, onClick:function(){ setMenuAberto(false);
      if(sel.hoje && jaAcertado && kitSel){
        var regVer = (s.acertosConsignado||[]).find(function(r){ return r.kitId===kitSel.id && r.tipo==="acerto"; });
        setAcertoForm(Object.assign({}, FORM_ACERTO_VAZIO, regVer && regVer.formSnapshot ? regVer.formSnapshot : {}));
        setRegEscolha(null); setBrindeIn(BRINDE_IN_VAZIO); setLancAberto(false); setNegociarAberto(false); setBlocoAberto(3); setTela("calcacerto"); return; }
      if(sel.hoje){ if(!jaAcertado && kitSel) abrirAcertoNovo(); }   // 26/11/2026 (Marcus): sem a pergunta "atualizar remarcações e multas?"; as multas já vêm calculadas no topo do acerto
      else { setMostrarSolicitar(true); } }}];
  // 05/11/2026 (Marcus): o botão é sempre "Realizar atendimento". Ao tocar, o app já sabe a situação da revendedora (pelo tipo do kit que o sistema trouxe) e deixa SÓ a opção dela ligada; as outras ficam cinza.
  var soRepos = !!kitSel && kitSel.tipoKit==="reposicao" && !kitSel.reposicaoEntregue;   // reposição: o atendimento é só a entrega (contar as peças + condicional assinada)
  var soKitNovo = !!kitSel && (ehKitNovoHoje || !!kitSel.demoKitNovo) && !kitSel.kitNovoEntregue;   // revendedora de kit novo: o atendimento é só a entrega do kit novo
  var situacaoAtend = soRepos ? "repos" : soKitNovo ? "kitnovo" : "acerto";
  var opcoesAtend = [
    {id:"acerto", lb: jaAcertado ? "Ver acerto (já registrado)" : "Realizar acerto + kit", icone:"calc", cor:"#16A34A", onClick:function(){ opcoesAtendimento[0].onClick(); }},
    {id:"kitnovo", lb: kitSel && kitSel.kitNovoEntregue ? "Kit novo (já entregue)" : "Entregar kit novo", icone:"novas", cor:"#DB2777", onClick:function(){ setMenuAberto(false); setTela("entregakit"); }},
    {id:"repos", lb: kitSel && kitSel.reposicaoEntregue ? "Reposição (já entregue)" : "Entregar reposição", icone:"caixa", cor:"#0891B2", onClick:function(){ setMenuAberto(false); setTela("reposicao"); }}];
  var botaoRealizar = sel && e("button",{onClick:function(){ if(!sel.hoje && !sel.realizado){ acertoSemAgenda(); return; } setMenuAberto(!menuAberto); setAgendarAberto(false); }, className:BT_ATEND},   // revendedora sem atendimento hoje: "Realizar atendimento" já faz o acerto sem agendamento (o botão "Acerto sem agendamento" saiu)
    e(Icon,{n: menuAberto?"chevrondown":"chevron", s:11, className:"absolute right-1 top-1/2 -translate-y-1/2 opacity-80"}), "Realizar atendimento");
  var painelRealizar = sel && menuAberto && e("div",{className:"overflow-hidden rounded-2xl border "+LINHA_CARD+" bg-white shadow-sm"},
    opcoesAtend.map(function(op, i){ var on = op.id===situacaoAtend;
      return e("button",{key:op.id, disabled:!on, onClick:op.onClick,
        className:"flex min-h-8 w-full items-center gap-2.5 px-3 py-1.5 text-left text-[13px] font-semibold text-[#111827] disabled:opacity-50 "+(i>0?"border-t "+LINHA_CARD:"")+(on?" bg-[#FBF5E3]":"")},
        e("span",{className:"grid size-8 shrink-0 place-items-center rounded-xl", style:{background:op.cor+"1F", color:op.cor}}, e(Icon,{n:op.icone, s:15})),
        e("span",{className:"min-w-0 flex-1 leading-tight"}, op.lb),
        e("span",{className:"shrink-0 text-[11px] font-bold "+(on?"text-[#8A6A12]":"text-[#6B7280]")}, on ? "Situação dela" : "Não se aplica")); }));
  var acertoSemAgenda = function(){ if(appCarregando()) return; var hojeI = isoDia(new Date()), lh = s.listagens.find(function(x){ return x.rep===l.rep && x.data===hojeI && !x.fechada; });
    if(!lh){ var m = new Date(); var hh = String(m.getHours()).padStart(2,"0")+":"+(m.getMinutes()<30 ? "00" : "30"); d({type:"CRIAR_LISTAGEM", rep:l.rep, destino:"Curitiba", viagem:false, horario:hh, data:hojeI, porRep:true, semKit:true, semAgendamento:true}); }
    setSemAg(true); };
  useEffect(function(){ if(!abrirSemAg || !sel || !sel.hoje || !kitSel || !kitSel.semAgendamento) return; setAbrirSemAg(false); opcoesAtendimento[0].onClick(); }, [abrirSemAg, sel && sel.hoje, kitSel && kitSel.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  var linhaAtendimento = sel && e("div",{className:"flex flex-col gap-1.5"},
    e("div",{className:"grid grid-cols-2 gap-1.5"}, botaoAgendar, botaoRealizar),
    blocoAgendaForm, painelRealizar);
  // Pré-acerto: a representante preenche antes (remarcações e dias de atraso); no acerto chegam travados
  var MOSTRAR_PRE_ACERTO = false;   // 04/12/2026: o botão Pré-acerto continua oculto, mas a multa agora é livre no acordeão "Multas do acerto" (substitui a regra de 26/11/2026)
  // BLOCO DE MULTAS no topo do acerto (26/11/2026, Marcus): o sistema já trouxe o atraso e as remarcações; ela só confirma. Depois de confirmar, fica fixo, sem botão à vista.
  // Toque duplo no bloco abre a edição escondida: só dá para ZERAR os dias de atraso ou as remarcações (sem motivo); cada edição fica anotada em preAcerto.edicoes.
  var blocoPre = (function(){
    if(!kitSel || jaAcertado || tela!=="calcacerto" || !dv.novas || multasCarregando) return null;
    var pend = !multasConferidas; if(!pend) return null;   // confirmado: nenhum bloco extra; o resultado fica em Multas do acerto, no começo da calculadora
    var aberto = true;   // pendente: abre sozinho. Confirmado: recolhe e não pede de novo.
    return e("div",{key:"pre", className:"mb-1.5 overflow-hidden rounded-xl border border-[#C9A13B]/60 bg-white text-[#1F1A10]"},
      !pend && e("button",{type:"button", "aria-expanded":aberto, onClick:function(){ if(!pend) setPreAberto(function(v){ return !v; }); }, className:"flex h-8 w-full items-center justify-between bg-[#F3EAD3] px-3 text-[13px] font-semibold text-[#8A6A12]"},
        e("span",null,"Pré-acerto"), e("span",{className:pend ? "text-[#92400E]" : "text-[#15803D]"}, pend ? "Pendente" : "Confirmado")),
      // 07/12/2026: SEMPRE o pré-acerto simples (o modelo antigo de várias tabelas saiu deste caminho). "+ Adicionar" abre a nova remarcação no próprio bloco.
      aberto && pen && e(PreAcertoSimples,{nome:sel.rev, vencimento:pen.vencimento, sugestoes:pen.sugestoes, estado:pen.estado, versao:versaoSel || versaoVigente(s), aoDecidir:decidePen, aoNaoAplicarTodas:naoAplicaPendentes,
          responsaveis:RESPONSAVEIS, hoje:hojeIso(), manuais:(kitSel.remarcacoesLista||[]).filter(function(r0){ return r0.origem==="manual"; }), aoRemarcar:novaRemarcacao,
          aoIniciar:function(){ d({type:"KIT_PENALIDADES", id:kitSel.id, estado:pen.estado, confirmar:true, por:(l && l.rep) || ""}); setPreAberto(false); setBlocoAberto(0); }}));
  })();
  var botaoPreAcerto = MOSTRAR_PRE_ACERTO && sel && sel.hoje && kitSel && !jaAcertado && !soRepos && !soKitNovo && e("button",{onClick:function(){ setTela("preacerto"); }, className:"flex h-8 w-full items-center justify-center gap-2 rounded-xl border border-[#C9A13B]/50 bg-white text-[13px] font-extrabold text-[#8A6A12]"},
    e(Icon,{n:"calendario", s:13}), "Pré-acerto", (kitSel.remarcacoesLista||[]).length>0 || (kitSel.preAcerto && kitSel.preAcerto.atrasoDias>0) ? e("span",{className:"rounded-full bg-[#C9A13B] px-2 text-[11px] font-bold txt-branco"}, "Preenchido") : null);
  var janelaPergunta = sel && perguntaPre && e("div",{role:"dialog", "aria-label":"Atualizar remarcações e multas", className:"absolute inset-0 z-30 grid place-items-center bg-black/60 p-4"},   // absolute, não fixed: a janela fica DENTRO do celular (05/11/2026)
    e("div",{className:"flex w-full max-w-[300px] flex-col gap-3 rounded-2xl bg-[#1C1C1E] p-4"},
      e("p",{className:"text-center text-[13px] font-bold"}, "Você gostaria de atualizar remarcações e multas?"),
      e("p",{className:"text-center text-[11px]"}, "Você pode mudar remarcações e multas a qualquer momento, até depois do acerto."),
      e("button",{onClick:function(){ setPerguntaPre(false); setTela("preacerto"); }, className:"h-8 rounded-xl text-[13px] font-bold "+ouro}, "Sim, atualizar"),
      e("button",{onClick:function(){ setPerguntaPre(false); abrirAcertoNovo(); }, className:"h-8 rounded-xl bg-white/10 text-[13px] font-semibold text-white"}, "Não, seguir para o acerto")));
  var telaRev = sel && e("div",{className:"mt-2 flex flex-col gap-1.5"},
    janelaPergunta, blocoNome, blocoStatusHoje, linhaAtendimento, botaoPreAcerto, blocoHistorico, blocoEnderecos, blocoRefs, botaoAtendimentos, blocoSolicitar);
  var ponto = function(k){ return e("span",{className:"size-2 shrink-0 rounded-full "+PONTO_CEL[STATUS_TP[k.status]]}); };
  var fmtDataISO = function(iso){ if(!iso) return ""; var p = iso.split("-"); return p[2]+"/"+p[1]; };
  var hojeISOStr = isoDia(new Date());
  var minhasLOrdenadas = minhasL.slice().sort(function(a,b){ return (a.data||"").localeCompare(b.data||"") || a.horario.localeCompare(b.horario); });
  var listagemVista = minhasLOrdenadas.find(function(x){return x.id===lidVista;}) || minhasLOrdenadas.find(function(x){return x.data===hojeISOStr;}) || minhasLOrdenadas[0];
  var kitsVista = listagemVista ? s.kits.filter(function(k){return k.lid===listagemVista.id;}).sort(function(a,b){return ETAPA[a.status]-ETAPA[b.status] || a.ordem-b.ordem;}) : [];
  var buscaLNorm = buscaListagem.trim().toLowerCase();
  var kitsVistaFiltrados = buscaLNorm ? kitsVista.filter(function(k){return k.rev.toLowerCase().indexOf(buscaLNorm)>=0;}) : kitsVista;
  var resultadosForaDaVista = buscaLNorm ? s.kits.filter(function(k){ return (!listagemVista || k.lid!==listagemVista.id) && minhasL.some(function(x){return x.id===k.lid;}) && k.rev.toLowerCase().indexOf(buscaLNorm)>=0; }) : [];
  // 09/11/2026 (Marcus): Listagens em Lista/Calendário, toca no dia e abre a tela do dia (mobile/listagens-rep.js). Seta ‹ da barra preta volta uma tela por vez (lgSub).
  var adicionarDireto = function(r, lid, x){ if(!r || !lid) return; x = x || {}; d({type:"ADD_KIT", lid:lid, rev:r.rev, bairro:r.bairro||"", vendas:r.vendas, prio:false, atrasado:false, tipoKit:x.tipoKit||"acerto_kit", obs:x.obs||"", conds:[], fone:r.fone, cod:r.cod, hora:r.hora||null, semAgendamento:false, porRepNome:l.rep, porRep:true}); if(x.modalidade) d({type:"SET_MODALIDADE", chave:r.rev, modalidade:x.modalidade, por:l.rep, origem:"listagem"}); };
  var telaListagens = e("div",{className:"mt-3"}, e(ListagensRep,{s:s, d:d, rep:l.rep, ouro:ouro, minhas:minhasL, sub:lgSub, setSub:setLgSub,
    carteira:cart, adicionar:adicionarDireto, aoAceitarNova:aceitouKitNovo,
    irAdicionar:function(lid){ if(lid) setLidPed(lid); setTela("revs"); },
    abrirRev:function(k){ var alvo = cart.find(function(r){return r.rev===k.rev;}); if(alvo){ setSel(alvo.id); setTela("rev"); } }}));
  var estrelas = function(k){ var n = (notas[k.id]||{}).nota || 0;
    return e("div",{className:"flex gap-0.5"}, [1,2,3,4,5].map(function(i){ return e("button",{key:i, "aria-label":i+" estrelas",
      onClick:function(){ var o = Object.assign({}, notas); o[k.id] = Object.assign({faltas:0}, o[k.id], {nota:i}); setNotas(o); },
      className:"text-lg leading-none "+(i<=n?"text-amber-300":"text-white/25")}, "★"); })); };
  var faltasDe = function(k){ return (notas[k.id]||{}).faltas || 0; };
  var mudaFalta = function(k, dlt){ var o = Object.assign({}, notas); var at = Object.assign({nota:0, faltas:0}, o[k.id]); at.faltas = Math.max(0, at.faltas+dlt); o[k.id] = at; setNotas(o); };
  var dataChave = function(r){ var p = (r.data||"").split("/"); return p.length===2 ? (+p[1])*100+(+p[0]) : 0; };
  var nrmBusca = function(t){ return String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); };   // busca sem acento e sem maiúscula: nome, telefone e cidade/endereço (Marcus, 24/11/2026)
  // filtro por período do acerto previsto (de/até) e por cidade/bairro da DevMaster; sem data prevista, a revendedora sai quando há período escolhido
  var filtroAtivo = !!(filtroRev.de || filtroRev.ate || filtroRev.cidade || filtroRev.bairro);
  var cidadeDe = function(r){ return String(r.cidade||"").trim(); }, bairroDe = function(r){ return String(r.bairroR||"").trim(); };
  var contar = function(lista, fn){ var m = {}; lista.forEach(function(r){ var v = fn(r); if(v) m[v] = (m[v]||0)+1; }); return Object.keys(m).sort(function(a,b){ return a.localeCompare(b, "pt-BR"); }).map(function(k){ return {v:k, n:m[k]}; }); };
  var cidadesRev = contar(cart, cidadeDe), bairrosRev = contar(cart.filter(function(r){ return !filtroRev.cidade || cidadeDe(r)===filtroRev.cidade; }), bairroDe);
  var filtradas = cart.filter(function(r){
    if(filtroRev.de && !(r.prevISO && r.prevISO>=filtroRev.de)) return false;
    if(filtroRev.ate && !(r.prevISO && r.prevISO<=filtroRev.ate)) return false;
    if(filtroRev.cidade && cidadeDe(r)!==filtroRev.cidade) return false;
    if(filtroRev.bairro && bairroDe(r)!==filtroRev.bairro) return false;
    if(!busca) return true;
    var q = nrmBusca(busca), dq = busca.replace(/\D/g, ""), pf = s.perfisRev[r.rev] || {};
    return nrmBusca(r.rev).indexOf(q)>=0 || nrmBusca(r.bairro).indexOf(q)>=0 || nrmBusca(r.cidade).indexOf(q)>=0 || nrmBusca(r.bairroR).indexOf(q)>=0 || nrmBusca(pf.enderecoCasa).indexOf(q)>=0 || nrmBusca(pf.enderecoTrabalho).indexOf(q)>=0 || (dq.length>=3 && (String(r.fone||"").replace(/\D/g, "").indexOf(dq)>=0 || String(r.cod||"").replace(/\D/g, "").indexOf(dq)>=0));   // 07/12/2026: também pelo código da DevMaster (ex.: 010634)
  }).sort(function(a,b){
    if(sortBy==="vendasMais") return vendMes(b)-vendMes(a);
    if(sortBy==="vendasMenos") return vendMes(a)-vendMes(b);
    var hj = function(r){ return r.hoje && r.diaRel!=="futuro" && r.diaRel!=="passado" ? 0 : 1; }, ph = hj(a)-hj(b); if(ph) return ph;   // primeiro só as da listagem de HOJE (01/12/2026); as outras seguem pela data
    var pd = dataChave(a)-dataChave(b); if(pd) return pd;
    return (a.hora||"").localeCompare(b.hora||""); });
  var flameLogo = e("svg",{viewBox:"0 0 24 30", width:13, height:16, "aria-hidden":true},
    e("defs",null, e("linearGradient",{id:"repFlame", x1:"0%", y1:"0%", x2:"0%", y2:"100%"},
      e("stop",{offset:"0%", stopColor:"#F1E4C6"}), e("stop",{offset:"55%", stopColor:"#E8B84B"}), e("stop",{offset:"100%", stopColor:"#B8862B"}))),
    e("path",{fill:"url(#repFlame)", d:"M12 0c2 4-3 6-3 10a3 3 0 0 0 6 0c0-1-.4-2-.4-2 2 1.5 3.4 4.2 3.4 7a6 6 0 1 1-12 0c0-6 4-8 6-15Z"}));
  var headerInicio = e("div",{className:"relative -mx-4 -mt-2 rounded-b-[34px] bg-[#0B0B0D] px-5 pb-5 pt-4"},
    e("div",{className:"pointer-events-none absolute inset-0 overflow-hidden rounded-b-[34px]", "aria-hidden":true},
    e("svg",{viewBox:"0 0 380 190", preserveAspectRatio:"none", className:"absolute inset-0 h-full w-full", style:{transform:"scaleX(-1)"}, "aria-hidden":true},   // ondas douradas viradas para o lado esquerdo (Marcus, 23/11/2026)
      e("defs",null, e("linearGradient",{id:"repGoldA", x1:"0%", y1:"0%", x2:"100%", y2:"100%"},
        e("stop",{offset:"0%", stopColor:"#B8862B", stopOpacity:0.9}),
        e("stop",{offset:"55%", stopColor:"#E8B84B", stopOpacity:0.5}),
        e("stop",{offset:"100%", stopColor:"#F1E4C6", stopOpacity:0}))),
      e("path",{d:"M80 -30 C 200 15 250 65 410 35 L 410 -30 Z", fill:"url(#repGoldA)"}),
      e("path",{d:"M-30 140 C 90 95 220 175 410 105 L 410 210 L -30 210 Z", fill:"url(#repGoldA)", opacity:.35}))),
    e("div",{className:"relative z-10 flex items-center justify-between gap-2"},
      e("button",{type:"button", onClick:function(){ setMenuConta(!menuConta); }, "aria-label":"Abrir o menu da conta", "aria-expanded":menuConta, className:"flex min-w-0 cursor-pointer items-center gap-2 text-left outline-none"},
        fotoRep ? e("span",{className:"block size-[5.75rem] shrink-0 rounded-full bg-cover bg-center", style:{backgroundImage:"url("+fotoRep+")"}}) : e(Avatar,{nome:l.rep, i:0, className:"size-[5.75rem] shrink-0 text-5xl"}),   // avatar grande: vai ser a foto da representante (Marcus, 23/11/2026)
        e("span",{className:"flex min-w-0 items-center gap-1"},
          e("b",{className:"whitespace-nowrap text-[16px] font-bold leading-tight "+BR}, nomeBonito(l.rep)),
          e(Icon,{n:"chevrondown", s:12, className:"shrink-0 text-white/50"}))),
      menuConta && e("div",{className:"fixed inset-0 z-40 cursor-default", onClick:function(){ setMenuConta(false); }}),
      e("img",{src:"/logo-sorelly.png", alt:"Sorelly", draggable:false, className:"mr-4 h-20 w-auto shrink-0 select-none"})),   // a logo da Sorelly de verdade, no lado direito (Marcus, 23/11/2026)
      menuConta && e("div",{className:"absolute left-[7.5rem] top-[4.9rem] z-50 flex w-44 flex-col gap-0.5 rounded-xl bg-white p-1 text-[#111827] shadow-[0_12px_32px_rgba(0,0,0,.45)] ring-1 ring-[#C9A13B]/40"},
        repCodDaConta() && e("button",{type:"button", onClick:function(){ var inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.onchange = function(){ var fl = inp.files && inp.files[0]; if(!fl) return; setMsgFoto("Enviando foto");
            reduzirFoto(fl).then(function(url){ return chamar("PATCH", "/perfil/eu", {foto:url}).then(function(r){ setFotoRep((r.pessoa && r.pessoa.foto) || url); setMsgFoto(""); setMenuConta(false); }); }).catch(function(x){ setMsgFoto(x.message || "Não consegui trocar a foto."); }); }; inp.click(); }, className:"flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg px-1.5 text-left text-[13px] font-semibold hover:bg-[#FBF5E3]"},
          e("span",{className:"grid size-6 place-items-center rounded-md bg-[#F6EBCB] text-[#8A6A12]"}, e(Icon,{n:"pencil", s:14})), "Trocar foto"),
        repCodDaConta() && e("button",{type:"button", onClick:function(){ sairDaConta(); }, className:"flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg px-1.5 text-left text-[13px] font-semibold hover:bg-[#FEE2E2]"},
          e("span",{className:"grid size-6 place-items-center rounded-md bg-[#FEE2E2] text-[#B91C1C]"}, e(Icon,{n:"logout", s:14})), "Sair da conta"),
        !repCodDaConta() && e("p",{className:"px-2 pb-1 text-[12px] text-[#6B7280]"}, "Visualização da Diretoria: a foto e a saída são da conta dela."),
        msgFoto && e("p",{className:"px-2 pb-1 text-[12px] font-semibold text-[#B45309]"}, msgFoto)),
    e("div",{className:"relative mt-3 flex flex-col gap-1.5"},
      [{lb:"Vendido Total", v:carregandoCarteira ? "…" : BK(painelApp && painelApp.vendido!=null ? painelApp.vendido : usaCarteira ? somaCarteiraV : vendidoTotal), ic:"grafico", cor:"#F3D8A0"},
        {lb:"Acerto Total", v:carregandoCarteira ? "…" : BK(painelApp && painelApp.valorAcerto!=null ? painelApp.valorAcerto : usaCarteira ? somaCarteiraA : acertoTotal), ic:"wallet", cor:"#C6DFF8"},
        {lb:"Comissão Rep.", v:carregandoCarteira ? "…" : BK(painelApp && painelApp.valorAcerto!=null ? Math.round(painelApp.valorAcerto*PCT_COMISSAO_REP_CARD*100)/100 : usaCarteira ? Math.round(somaCarteiraA*PCT_COMISSAO_REP_CARD*100)/100 : comissaoRepTotal), ic:"coins", cor:"#C1EDD1"}].map(function(m){
        return e("div",{key:m.lb, className:"flex items-center justify-between gap-2 rounded-2xl bg-white/8 px-3 py-2.5"},
          e("span",{className:"flex min-w-0 items-center gap-2"},
            e("span",{className:"grid size-10 shrink-0 place-items-center rounded-xl", style:{color:m.cor, background:m.cor+"26", boxShadow:"inset 0 0 0 1px "+m.cor+"55"}}, e(Icon,{n:m.ic, s:22, peso:"duotone"})),
            e("b",{className:"text-[15px] font-semibold "+BR}, m.lb)),
          e("span",{className:MONO+" shrink-0 whitespace-nowrap text-[20px] font-extrabold text-amber-200"}, m.v));
      })));
  // lista da tela inicial no MESMO desenho do app da revendedora (cartão compacto, ícone 32 px, título 13 px e legenda 11 px) — padronização de 29/10/2026
  var listaInicio = e("div",{className:"mt-4 flex flex-col gap-3"}, LISTA_INICIO.map(function(m){
    var conteudo = [
      e("span",{key:"ic", className:"grid size-10 shrink-0 place-items-center rounded-xl", style:m.logo ? {background:"#24180a"} : {background:m.cor+"1F", color:m.cor}}, m.logo ? e(LogoChat,{s:22}) : e(Icon,{n:m.icone, s:20, peso:"fill"})),
      e("div",{key:"tx", className:"min-w-0 flex-1"}, e("b",{className:"block text-[16px] leading-tight text-[#111827]"}, m.titulo), e("span",{className:"block text-[13px] leading-tight text-[#6B7280]"}, m.sub)),
      m.ativo ? e(Icon,{key:"ch", n:"chevron", s:16, className:"shrink-0 text-[#9CA3AF]"})
        : e("span",{key:"ch", className:"shrink-0 rounded-full bg-[#F3F4F6] px-1.5 py-px text-[10px] font-semibold text-[#9CA3AF]"}, "Em breve")];
    return m.ativo
      ? e("button",{key:m.tela, onClick:function(){ if(m.tela==="mensagens") efem({conversaSel:null}); setTela(m.tela); }, style:{background:FUNDO_BARRA}, className:"flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left shadow-sm active:scale-[.99]"}, conteudo)
      : e("div",{key:m.tela, style:{background:FUNDO_BARRA}, className:"flex w-full items-center gap-3 rounded-2xl px-3 py-3 opacity-70"}, conteudo); }));
  // ── Tela de regras: as mesmas regras da calculadora, lidas da versão do kit (ou da vigente). Quem edita é o admin (Regras do consignado). ──
  var vr = versaoVigente(s) || versaoSel;
  var kitComRegraAntiga = versaoSel && vr && versaoSel.id!==vr.id;
  var headerRegras = e("div",{className:"sticky -top-2 z-20 -mx-4 -mt-2 flex items-center gap-2 bg-[#0B0B0D] px-4 pb-3 pt-4"},
    e("button",{onClick:function(){ setTela(telaAntes||"inicio"); }, "aria-label":"Voltar", className:douradoArrow}, e(Icon,{n:"chevron", s:15, className:"rotate-180"})),
    e("b",{className:douradoTitulo}, "Regras"));
  var cartaoRegra = function(chave, titulo, cor, icone, filhos){
    return e("div",{key:chave, className:"overflow-hidden rounded-2xl border shadow-sm "+LINHA_CARD, style:{background:claro(cor,.12)}},
      e("div",{className:"flex items-center gap-2 px-3 py-2", style:{background:cor+"1F"}},
        e("span",{className:"grid size-7 shrink-0 place-items-center rounded-lg", style:{background:cor+"33", color:cor}}, e(Icon,{n:icone, s:15})),
        e("b",{className:"text-[13.5px] text-[#111827]"}, titulo)),
      e("div",{className:"flex flex-col gap-1.5 p-3 text-[12.5px] leading-snug text-[#374151]"}, filhos));
  };
  var linhaRegra = function(k, a, b, cor){ return e("div",{key:k, className:"flex items-center justify-between gap-2 rounded-lg bg-[#F4F5F7] px-2.5 py-1.5"},
    e("span",null,a), e("b",{style:cor?{color:cor}:null}, b)); };
  var BK0 = function(n){ return "R$ "+Number(n||0).toLocaleString("pt-BR",{minimumFractionDigits:2, maximumFractionDigits:2}); };
  var telaRegras = vr && e("div",{className:"mt-3 flex flex-col gap-3 pb-4"},
    kitComRegraAntiga && e("div",{key:"aviso", className:"rounded-2xl border border-amber-300 bg-amber-50 p-3 text-[12px] leading-snug text-amber-900"},
      e("b",null,"Este acerto usa as regras de "+versaoSel.vigenciaDesde.split("-").reverse().join("/")+"."),
      " As regras abaixo foram atualizadas depois e valem a partir do próximo kit."),
    cartaoRegra("regua","Régua de comissão e brinde","#16A34A","grafico",(function(){
      var asc = vr.faixas.slice().sort(function(a,b){return a.min-b.min;});
      var linha = function(k, a, c, n, sl){ return e("div",{key:k, className:"grid grid-cols-[2.1fr_.6fr_.7fr_.7fr] items-center gap-1 rounded-lg bg-[#F4F5F7] px-2 py-1.5 text-[10.5px] leading-tight"},
        e("span",{className:"font-semibold"}, a), e("b",{className:"text-[#15803D]"}, c), e("span",{className:MONO}, n), e("span",{className:MONO}, sl)); };
      return [e("div",{key:"cab", className:"grid grid-cols-[2.1fr_.6fr_.7fr_.7fr] gap-1 px-2 text-[9px] font-bold uppercase tracking-wide text-[#9A8B63]"},
          e("span",null,"Venda líquida"), e("span",null,"Comissão"), e("span",null,"Normal"), e("span",null,"Select")),
        linha("zero","Abaixo de "+BK0(vr.gerais.minRenovar).replace(",00",""),"0%","R$ 0","R$ 0")]
        .concat(asc.map(function(f,i){ var prox = asc[i+1];
          return linha("f"+i, prox ? BK0(f.min).replace(",00","")+" a "+BK0(prox.min-0.01) : BK0(f.min).replace(",00","")+" ou mais", f.pct+"%", "R$ "+f.bn, "R$ "+f.bb); }))
        .concat([e("p",{key:"nota"},"Abaixo de "+BK0(vr.gerais.minRenovar).replace(",00","")+" de venda líquida não existe faixa: a comissão é zero. O teto de cada faixa inclui o centavo.")]);
    })()),
    cartaoRegra("taxa","Taxa de deslocamento","#F59E0B","caminhao",(function(){
      var asc = (vr.taxaBaixa||[]).slice().sort(function(a,b){return a.min-b.min;}), teto = vr.gerais.taxaAbaixoDe;
      return [e("p",{key:"t0"},"Venda líquida abaixo de "+BK0(teto).replace(",00","")+" paga uma taxa fixa, que soma no valor que ela paga:")]
        .concat(asc.map(function(t,i){ var prox = asc[i+1], fim = (prox ? prox.min : teto)-0.01;
          return linhaRegra("t"+i, (t.min<=0 ? "Até " : BK0(t.min)+" a ")+BK0(fim), BK0(t.taxa), "#B45309"); }));
    })()),
    cartaoRegra("remarc","Remarcação","#7C3AED","calendario",
      vr.remarcacao.map(function(t,i,arr){ return e("div",{key:"r"+i, className:"flex flex-col gap-0.5 rounded-lg bg-[#F4F5F7] px-2.5 py-1.5"}, e("span",{className:"whitespace-nowrap font-semibold"}, (i+1)+"ª remarcação"+(i===arr.length-1?" em diante":"")), e("b",{className:"whitespace-nowrap text-[#B91C1C]"}, "comissão −"+t.comissaoPct+"% · brinde −"+t.brindePct+"%")); })
        .concat([e("p",{key:"rn"},"Remarcação isenta (motivo justificado, como falecimento na família) não conta. O desconto no brinde vale proporcional em cada categoria, Normal e Select.")])),
    cartaoRegra("pag","Pagamento e brindes","#DB2777","banco",
      (vr.pagamentoBrinde||[]).map(function(t,i,arr){ var ant = i>0 ? arr[i-1].max : null;
          return linhaRegra("p"+i, t.max===0 ? "Pagou tudo" : "Faltou "+(ant ? "de "+ant+"% até " : "até ")+t.max+"%", Math.round(t.fator*100)+"% dos brindes", t.fator<1 ? "#B45309" : "#15803D"); })
        .concat([linhaRegra("pz", "Faltou mais de "+((vr.pagamentoBrinde||[]).slice(-1)[0]||{max:10}).max+"%", "sem brindes", "#B91C1C"),
          e("p",{key:"pn1"},"O pagamento tem que ser integral e o brinde só é entregue depois do pagamento. Negociar o que falta em parcelas libera o kit novo, mas não libera o brinde: o brinde segue o valor em aberto."),
          vr.novas ? e("p",{key:"pn2"},(multaPendenteVale() ? "Qualquer valor pendente tem multa de "+vr.novas.multaPendentePct+"% sobre o pendente. " : "")+textoNegociacao(vr.novas)+(multaPendenteVale() ? " Parcela atrasada soma "+vr.novas.atrasoQuitacaoPctDia+"% ao dia, até "+vr.novas.atrasoQuitacaoTetoPct+"%." : "")+" O próximo kit só sai depois de quitar.")
            : e("p",{key:"pn2"},"Se a revendedora não quiser negociar o que falta: sem brinde. O jurídico entra em contato; sem negociação em 48 horas depois do aviso final, a nota promissória vai para execução no valor pendente.")])),
    vr.novas && cartaoRegra("atraso","Acerto atrasado","#DC2626","calendario",
      linhasAtraso(vr.novas).map(function(l,i){ return linhaRegra("ar"+i, l[0], l[1], i===0 ? "#15803D" : "#B91C1C"); })
        .concat([e("p",{key:"arn"},"O desconto vale sobre o total da venda. Acerto no dia não perde nada.")])),
    vr.novas && cartaoRegra("media","Venda mínima","#0891B2","grafico",[
      e("p",{key:"m1"},"Média das últimas "+MEDIA_N+" vendas (3 anteriores e a de hoje): mínimo de "+BK0(vr.novas.minimoRepresentante)+" no acerto com a representante e "+BK0(vr.novas.minimoInterno)+" no acerto na Sorelly."),
      e("p",{key:"m2"},"Média abaixo: o kit novo não é liberado e o cadastro fica bloqueado. A representante pode dar uma nova chance na data do acerto.")]),
    cartaoRegra("brinde","Como lançar os brindes","#A855F7","presente",[
      e("p",{key:"b1"},e("b",null,"Normal: "),"peças comuns do kit. Aceita código normal ou BB."),
      e("p",{key:"b2"},e("b",null,"Select (BB): "),AVISO_BB+" O código só pode começar com BB: BB ou BB + 1 ou 2 letras (BBA, BBCL, BBP, BBT) e sempre 4 números no final. Ex.: BB0001, BBA0001."),
      e("p",{key:"b3"},"Cada peça é lançada com o código e o valor. Passou do Select: o que sobrar abate do saldo do Normal. Passou de tudo: o excedente entra no total a pagar.")]),
    cartaoRegra("kit","Kit novo","#16A34A","novas",[
      e("p",{key:"k1"},"Com "+(vr.gerais.kitNovoMinPct||80)+"% ou mais do acerto pago"+(vr.novas ? " e média de vendas acima do mínimo" : "")+", o kit novo é liberado sem autorização do financeiro."),
      e("p",{key:"k2"},"Abaixo disso, a liberação exige autorização do financeiro.")]),
    vr.prata && cartaoRegra("prata","Kit 100% Prata","#475569","star",(function(){
      var pr = vr.prata, asc = pr.faixas.slice().sort(function(a,b){return a.min-b.min;});
      var linha = function(k, a, c, n, sl){ return e("div",{key:k, className:"grid grid-cols-[2.1fr_.6fr_.7fr_.7fr] items-center gap-1 rounded-lg bg-[#F4F5F7] px-2 py-1.5 text-[10.5px] leading-tight"},
        e("span",{className:"font-semibold"}, a), e("b",{className:"text-[#15803D]"}, c), e("span",{className:MONO}, n), e("span",{className:MONO}, sl)); };
      return [e("div",{key:"cab", className:"grid grid-cols-[2.1fr_.6fr_.7fr_.7fr] gap-1 px-2 text-[9px] font-bold uppercase tracking-wide text-[#9A8B63]"},
          e("span",null,"Venda líquida"), e("span",null,"Comissão"), e("span",null,"Normal"), e("span",null,"Select"))]
        .concat(asc.map(function(f,i){ var prox = asc[i+1];
          return linha("pf"+i, prox ? BK0(f.min).replace(",00","")+" a "+BK0(prox.min-0.01) : BK0(f.min).replace(",00","")+" ou mais", f.pct+"%", "R$ "+f.bn, "R$ "+f.bb); }))
        .concat(textoRegrasPrata(vr).map(function(r,i){ return e("p",{key:"pr"+i}, e("b",null,r.t+": "), r.x); }));
    })()));
  var telaPropria = ["pedidodata","preacerto","calcacerto","regras","assinaracerto","assinarentrega","selentrega","contagem","entregakit","confkit","confdev","assinarrepos","fechamento","resumoacerto","proxkit","resumokn","reposicao","mensagens","regrascom","atendimentos","atendimento"].indexOf(tela)>=0;   // telas com cabeçalho e conteúdo próprios
  return e(IPhone17ProMax,{semMoldura:p.semMoldura || false},
    tela==="preacerto" && kitSel && e(PreAcertoRep,{key:"pre"+kitSel.id, kit:kitSel, versao:versaoSel || versaoVigente(s), rev:sel.rev, prevista:previstaTxt, previstaIso:(l && l.data) || "", por:(l && l.rep) || "", d:d,
      onVoltar:function(){ if(preVolta.current){ preVolta.current = false; setTela("calcacerto"); } else setTela("rev"); },   // aberto de dentro do acerto: volta para o MESMO acerto, sem abrir outro
      onSalvar:function(){ if(preVolta.current){ preVolta.current = false; setTela("calcacerto"); } else abrirAcertoNovo(); }, textoSalvar:"Salvar e ir para o acerto"}),
    tela==="calcacerto" && (etapaPre ? headerPre : headerCalc),
    tela==="calcacerto" && multasCarregando && e("p",{key:"carregaPre", className:"py-3 text-center text-[11px] font-semibold text-[#1F1A10]"}, "Carregando as penalidades..."),
    tela==="calcacerto" && blocoPre,
    tela==="calcacerto" && avisoConta && e("button",{key:"avisoConta", type:"button", role:"alert", onClick:function(){ setAvisoConta(null); },
      className:"absolute inset-x-3 top-16 z-50 flex items-center gap-2 rounded-xl bg-[#16A34A] px-3 py-2 text-left text-white shadow-xl ring-1 ring-black/30"},
      e("span",{className:"text-[18px]"}, "💳"), e("span",{className:"min-w-0 flex-1 text-[12px] leading-tight"}, e("b",{className:"block"}, "Conta recebida: "+BK(avisoConta.valor)), e("span",{className:"block truncate"}, avisoConta.conta))),
    tela==="calcacerto" && !etapaPre && calcAcertoScreen,
    tela==="assinarrepos" && telaAssinarRepos,
    tela==="assinarentrega" && telaAssinarEntrega,
    tela==="selentrega" && telaSelEntrega,
    tela==="contagem" && telaContagem,
    tela==="fechamento" && telaFechamento,
    tela==="resumoacerto" && telaResumo,
    tela==="atendimentos" && telaAtendimentos,
    tela==="atendimento" && telaAtendimento,
    tela==="proxkit" && telaProxKit,
    tela==="entregakit" && kitSel && e(EntregaKNRep,{key:kitSel.id, s:s, d:d, k:kitSel, versao:versaoSel || versaoVigente(s),
      onVoltar:function(){ setTela("rev"); }, onConcluido:function(){ setTela("resumokn"); }, onConferir:function(){ setConfVolta("entregakit"); setTela("confkit"); }, onAbrirRegras:function(){ setRegrasDaAssinatura("entregakit"); setTela("regrascom"); }}),
    tela==="reposicao" && kitSel && (function(){
      // 03/11/2026 (Marcus): igual à calculadora de acertos: cabeçalho escuro em cima e cartões claros embaixo (cabeçalho e corpo são blocos separados)
      var kc = kitConfDe(kitSel.id), valorRep = (s.comis||{}).reposicao!=null ? s.comis.reposicao : 15, tkR = totaisKit(condicionaisDoKit(kitSel));
      var cartao = function(chave, icone, titulo, ok, filhos){ return e("div",{key:chave, className:"overflow-hidden rounded-2xl bg-[#1C1C1E]"},
        e("div",{className:"flex w-full items-center gap-3 p-3"},
          e("span",{className:"grid size-9 shrink-0 place-items-center rounded-xl", style:{background:"#CA8A0426", color:"#CA8A04"}}, e(Icon,{n:icone, s:18})),
          e("b",{className:"block min-w-0 flex-1 text-[14px]"}, titulo), ok ? checkOk : badgeTxt("—","#374151")),
        e("div",{className:"flex flex-col gap-2.5 border-t border-white/5 p-3"}, filhos)); };
      return e(React.Fragment,{key:"rep"},
        e("div",{className:"sticky -top-2 z-20 -mx-4 -mt-2 flex flex-col gap-1.5 bg-[#0B0B0D] px-4 pb-3 pt-3 shadow-[0_6px_10px_rgba(0,0,0,.35)]"},
          e("div",{className:"flex items-center gap-2"},
            e("button",{onClick:function(){ setTela("rev"); }, "aria-label":"Voltar", className:douradoArrow}, e(Icon,{n:"chevron", s:15, className:"rotate-180"})),
            e("b",{className:douradoTitulo+" min-w-0 flex-1"}, "Entregar reposição")),
          e("div",{className:"flex flex-col gap-0.5 rounded-2xl bg-[#1C1C1E] px-3 py-2 ring-1 ring-amber-200/25"},
            e("p",{className:"text-[13.5px] font-extrabold "+BR}, kitSel.rev),
            e("div",{className:"mt-1 flex flex-col"},
              [["Condicionais", String(tkR.condicionais)], ["Peças", String(tkR.pecas)], ["Comissão da entrega", BK(valorRep)]].map(function(l, n){
                return e("div",{key:l[0], className:"flex min-h-8 items-center justify-between gap-3 "+(n ? "border-t border-white/10" : "")}, e("span",{className:"text-[13px] "+BR}, l[0]), e("b",{className:MONO+" text-[13px] "+BR}, l[1])); })))),
        e("div",{className:"-mx-3 flex flex-col gap-2.5 pb-10"},
          cartao("c1", "caixa", "Contar as peças", !!kc, (kitSel.condsReais||[]).length ? [e(ContagemTotal,{key:"ct", s:s, d:d, k:kitSel})]
            : buscaRepos.est==="semcpf" ? [
                e("p",{key:"t", className:"text-[13px]"},"Informe o CPF da revendedora para buscar as peças na DevMaster."),
                e("input",{key:"i", value:cpfReposIn, inputMode:"numeric", placeholder:"CPF (só números)", "aria-label":"CPF da revendedora", onChange:function(ev){ setCpfReposIn(ev.target.value.replace(/\D/g,"").slice(0,11)); }, className:"h-8 rounded-lg bg-white px-3 text-center text-[13px] text-[#111827] outline-none ring-1 ring-[#E5E7EB]"}),
                e("button",{key:"b", disabled:cpfReposIn.length!==11, onClick:function(){ d({type:"SALVAR_PERFIL_REV", chave:kitSel.rev, patch:{cpf:cpfReposIn}}); }, className:"h-8 rounded-xl text-[13px] font-bold disabled:opacity-40 "+BR2, style:{background:"#C9A13B"}},"Buscar as peças")]
            : [e("p",{key:"t", className:"text-[13px]"}, buscaRepos.est==="carregando" ? "Buscando as condicionais na DevMaster..." : (buscaRepos.aviso || "Sem condicional da DevMaster para esta reposição.")),
               buscaRepos.est!=="carregando" && e("button",{key:"b", onClick:function(){ setCpfReposIn(""); d({type:"SALVAR_PERFIL_REV", chave:kitSel.rev, patch:{cpf:""}}); }, className:"h-8 rounded-xl bg-[#3F3F46] text-[13px] font-bold "+BR2},"Trocar o CPF")]),
          cartao("c2", "cadastro", "Condicional assinada", !!reposAss || !!kitSel.reposicaoEntregue, [
            e("p",{key:"t", className:"text-[13px]"},"A revendedora assina a condicional. Ela sobe nas condicionais em aberto dela."),
            e("button",{key:"b", disabled:!kc, onClick:function(){ setTela("assinarrepos"); }, className:"h-10 rounded-xl text-[13px] font-bold disabled:opacity-40 "+BR2, style:{background:"#C9A13B"}}, kc ? "Assinar e concluir a reposição" : "Primeiro conte as peças")]),
          e("p",{className:"px-3 text-center text-[13px]"}, "A comissão aparece no Consolidado e em Comissões."))); })(),
    tela==="resumokn" && kitSel && (function(){
      var txt = mensagemEntrega({tipo:(kitSel.tipoKit||"").indexOf("repos")===0 ? "reposicao" : "kit_novo", nome:sel.rev, rep:l.rep, data:isoDia(new Date()), kitConf:kitConfDe(kitSel.id), condicionaisAssinadas:kitSel.tipoKit==="reposicao" ? !!kitSel.reposicaoEntregue : !!(s.entregasKN||{})[kitSel.id], comissao:kitSel.tipoKit==="reposicao" ? (kitSel.comissaoFixa||0) : 0});
      return e("div",{key:"rkn", className:"flex flex-col gap-3 pb-4"},
        e("div",{className:"sticky -top-2 z-20 -mx-4 -mt-2 flex items-center gap-2 bg-[#0B0B0D] px-4 pb-3 pt-4"}, e("button",{onClick:function(){ setTela("rev"); }, "aria-label":"Voltar", className:douradoArrow}, e(Icon,{n:"chevron", s:15, className:"rotate-180"})), e("b",{className:douradoTitulo},"Resumo da entrega")),
        e("div",{className:"flex flex-col gap-2 rounded-2xl bg-[#1C1C1E] p-3"},
          e("textarea",{readOnly:true, value:txt, rows:Math.min(18, txt.split("\n").length+1), className:"w-full resize-none rounded-xl bg-black/50 p-2.5 text-[12px] leading-snug text-white outline-none ring-1 ring-white/10"}),
          e("button",{onClick:function(){ copiarMsg("kn", txt); }, className:"h-10 w-full rounded-xl text-[13px] font-bold "+BR2, style:{background:"#C9A13B"}}, msgCopiada==="kn" ? "✓ Copiado" : "Copiar mensagem"),
          e("button",{onClick:function(){ abrirPdfAcerto((kitSel.tipoKit==="reposicao" ? "Reposição de " : "Kit novo de ")+sel.rev, txt); }, className:"grid h-10 w-full place-items-center rounded-xl text-[13px] font-semibold "+BR2, style:{background:"#3F3F46"}}, "Baixar PDF")),
        e("button",{onClick:function(){ setTela("rev"); }, className:"h-11 rounded-2xl text-[14px] font-bold "+ouro}, "Concluir")); })(),
    tela==="confkit" && kitSel && e("div",{key:"ckb", className:"!static !-mx-4 !-mt-2 !-mb-10 !flex !h-[calc(100%+3rem)] min-h-0 !flex-col gap-1.5 !rounded-none !bg-[#F0F1F3] !px-2 [&_*:focus:not(:focus-visible)]:!outline-none !pb-3 !pt-2 !text-[#111827]"},
      e("div",{className:"flex shrink-0 flex-col rounded-2xl bg-[#0B0B0D] px-3 py-2"},
        e("div",{className:"flex items-center gap-2"}, e("button",{onClick:function(){ setTela(confVolta==="assinarentrega" ? "selentrega" : confVolta); }, "aria-label":"Voltar", className:"grid size-8 shrink-0 place-items-center rounded-full bg-amber-200/10 text-amber-200"}, e(Icon,{n:"chevron", s:15, className:"rotate-180"})),
          e("b",{className:"min-w-0 flex-1 text-[13px] font-black uppercase tracking-[.18em] text-amber-200"},"Entrega do próximo kit"))),
      e("div",{className:"min-h-0 flex-1 overflow-hidden"}, e(ConfEntregaKit,{key:kitSel.id, s:s, d:d, k:kitSel, onContinuar:function(){ setTela(confVolta); }}))),
    tela==="confdev" && kitSel && e("div",{key:"cdv", className:"!static !-mx-4 !-mt-2 !-mb-10 !flex !h-[calc(100%+3rem)] min-h-0 !flex-col gap-1.5 !rounded-none !bg-[#F0F1F3] !px-2 [&_*:focus:not(:focus-visible)]:!outline-none !pb-3 !pt-2 !text-[#111827]"},
      e("div",{className:"flex shrink-0 flex-col rounded-2xl bg-[#0B0B0D] px-3 py-2"},
        e("div",{className:"flex items-center gap-2"}, e("button",{onClick:function(){ setTela("calcacerto"); }, "aria-label":"Voltar ao acerto", className:"grid size-8 shrink-0 place-items-center rounded-full bg-amber-200/10 text-amber-200"}, e(Icon,{n:"chevron", s:15, className:"rotate-180"})),
          e("b",{className:"min-w-0 flex-1 text-[13px] font-black uppercase tracking-[.18em] text-amber-200"},"Peças que voltaram"))),
      e("div",{className:"min-h-0 flex-1 overflow-hidden"}, e(ConfDevolucao,{key:kitSel.id, rev:kitSel.rev, cod:codDm, numeros:acertoForm.condicionaisSelecionadas, disponiveis:condicionaisRev, inicial:acertoForm.devolucaoBip||{}, pre:(pecasCarga.cod===codDm ? pecasCarga.dados : null), calcFin:function(vb, mat){ return derivarAcerto({finalizado:!!jaAcertado, dividaSoExplicita:!jaAcertado, versaoBase:versaoBaseSel, modalidade:modalidadeKit, especial:especialSel, vez:vezAtual, form:Object.assign({}, formBase, {kitApoio:null, vendaBruta:vb, materiaisValor:mat}), condicionais:condicionaisRev, autoPecas:true, dividaAnterior:sel ? totalDividaAnterior(s.acertosConsignado, sel.rev, regDoKit && regDoKit.id) : 0}); },
        aoAlternar:function(n){ setAcertoForm(function(f){ var o = (f.condicionaisSelecionadas||[]).slice(), i = o.indexOf(n); if(i>=0) o.splice(i, 1); else o.push(n); return Object.assign({}, f, {condicionaisSelecionadas:o}); }); },
        aoAdicionar:function(n, q){ d({type:"REV_COND_ADD", rev:sel.rev, numero:n, pecas:q}); setAcertoForm(function(f){ var o = (f.condicionaisSelecionadas||[]).filter(function(x){ return x!==n; }); return Object.assign({}, f, {condicionaisSelecionadas:o.concat([n])}); }); },
        aoSalvar:function(dados){ setAcertoForm(function(f){ return Object.assign({}, f, {devolucaoBip:Object.assign({}, f.devolucaoBip||{}, dados)}, dados.resumo ? {pecasVendidas:dados.resumo.vendidas, vendaBruta:dados.resumo.valorVendido, materiaisValor:dados.resumo.materiais||0} : dados.resumo===null ? {pecasVendidas:null, vendaBruta:null, materiaisValor:0} : {}); }); }, aoVoltar:function(){ setTela("calcacerto"); }}))),
    tela==="pedidodata" && sel && e(PedidoDataRep,{key:"pd"+sel.id, s:s, d:d, l:l, rev:sel, onVoltar:function(){ setTela("rev"); }}),
    tela==="mensagens" && e(MensagensRep,{rep:l.rep, revendedoras:cart.map(function(r){ return r.rev; }), onInicio:function(){ setTela("inicio"); }}),
    tela==="regrascom" && e(TelaRegrasComissoes,{key:"rc", publico:"representante", inicio:regrasDaAssinatura ? "revendedora" : undefined, onVoltar:function(){ var volta = regrasDaAssinatura; setRegrasDaAssinatura(""); setTela(volta || "inicio"); }}),
    tela==="regras" && headerRegras,
    tela==="regras" && telaRegras,
    tela==="inicio" && headerInicio,
    !telaPropria && tela!=="inicio" && tela!=="revs" && tela!=="rev" && tela!=="novos" && tela!=="listagens" && tela!=="comissoes" && e("div",null,
      e("div",{className:"flex items-center gap-3"},
        e(Avatar,{nome:l.rep, i:0}),
        e("div",{className:"min-w-0 flex-1"}, e("p",{className:"text-[12px] text-[#8E8E93]"},"Olá, representante"), e("p",{className:"truncate text-xl font-bold"}, nomeBonito(l.rep))),
        e("span",{className:"rounded-full bg-[#1C1C1E] px-2.5 py-1 text-[11px] font-semibold text-amber-200"}, "Retirada "+l.horario)),
      e("div",{className:"mt-3 flex gap-1.5"}, meses.map(function(m,i){ return e("button",{key:m, onClick:function(){setMes(i);},
        className:"flex-1 rounded-full py-1.5 text-[12px] font-bold "+(mes===i ? ouro : "bg-[#1C1C1E] text-[#8E8E93]")}, m+(i===0?" (atual)":"")); })),
      e("div",{className:"mt-2.5 grid grid-cols-2 gap-2"},
        e("div",{className:"rounded-xl bg-[#1C1C1E] px-3 py-2"}, e("p",{className:"text-[11px] text-[#8E8E93]"},"Total vendido"), e("p",{className:MONO+" text-lg font-bold"}, BK(tot))),
        e("div",{className:"rounded-xl bg-[#1C1C1E] px-3 py-2"}, e("p",{className:"text-[11px] text-[#8E8E93]"},"Comissão prevista"), e("p",{className:MONO+" text-lg font-bold text-amber-200"}, BK(tot*PCT_REPRESENTANTE))))),
    tela==="revs" && e("div",{className:"sticky -top-2 z-20 -mx-4 -mt-2 flex flex-col gap-3 bg-[#0B0B0D] px-4 pb-3 pt-4"},
      e("div",{className:"flex items-center gap-2"},
        e("button",{onClick:function(){setTela("inicio");}, "aria-label":"Voltar ao início", className:douradoArrow},
          e(Icon,{n:"chevron", s:15, className:"rotate-180"})),
        e("b",{className:douradoTitulo}, "Revendedoras"),
        e("span",{className:"ml-auto whitespace-nowrap text-[13px] font-semibold tabular-nums text-amber-200"}, reais===null ? "Carregando…" : ((busca || filtroAtivo) && filtradas.length!==cart.length ? filtradas.length+" de "+cart.length : String(cart.length))+(cart.length===1 && !busca && !filtroAtivo ? " revendedora" : " revendedoras"))),
      e("div",{className:"flex items-center gap-2"},
        e("input",{value:busca, onChange:function(ev){setBusca(ev.target.value);}, placeholder:"Buscar revendedora",
          className:"h-10 flex-1 rounded-xl bg-white px-3 text-sm text-[#111827] outline-none ring-1 ring-black/5 placeholder:text-[#9CA3AF]"}),
        e("button",{onClick:function(){setFiltrosAbertos(!filtrosAbertos);}, "aria-label":"Filtros",
          className:"grid size-10 shrink-0 place-items-center rounded-xl "+(filtrosAbertos || filtroAtivo ? "bg-amber-200 text-[#1B1409]" : "bg-white/10 "+BR)},
          e(Icon,{n:"settings", s:16}))),
      filtrosAbertos && e("div",{className:"flex items-center gap-1.5"}, [
        {k:"data", lb:"Data"}, {k:"vendasMais", lb:"+ Vendas"}, {k:"vendasMenos", lb:"− Vendas"}].map(function(o){
        return e("button",{key:o.k, onClick:function(){setSortBy(o.k);},
          className:"rounded-full px-2.5 py-1 text-[11px] font-semibold "+(sortBy===o.k ? "bg-amber-200 text-[#1B1409]" : "bg-white/8 "+BR)}, o.lb); })),
      filtrosAbertos && (function(){
        var muda = function(o){ setFiltroRev(Object.assign({}, filtroRev, o)); };
        var hj = new Date(), iso = function(dt){ return isoDia(dt); };
        var atalhos = [
          {lb:"Hoje", de:iso(hj), ate:iso(hj)},
          {lb:"Próximos 7 dias", de:iso(hj), ate:iso(new Date(hj.getFullYear(), hj.getMonth(), hj.getDate()+6))},
          {lb:"Este mês", de:iso(new Date(hj.getFullYear(), hj.getMonth(), 1)), ate:iso(new Date(hj.getFullYear(), hj.getMonth()+1, 0))}];
        var campo = "h-9 min-w-0 flex-1 rounded-xl bg-white px-2 text-[13px] text-[#111827] outline-none ring-1 ring-black/5";
        return e("div",{className:"flex flex-col gap-2"},
          e("p",{className:"text-[11px] font-semibold "+BR}, "Acerto previsto"),
          e("div",{className:"flex flex-wrap items-center gap-1.5"}, atalhos.map(function(a){ var on = filtroRev.de===a.de && filtroRev.ate===a.ate;
            return e("button",{key:a.lb, type:"button", onClick:function(){ muda(on ? {de:"", ate:""} : {de:a.de, ate:a.ate}); },
              className:"rounded-full px-2.5 py-1 text-[11px] font-semibold "+(on ? "bg-amber-200 text-[#1B1409]" : "bg-white/8 "+BR)}, a.lb); })),
          e("div",{className:"flex items-center gap-2"},
            e("input",{type:"date", "aria-label":"Acerto previsto a partir de", value:filtroRev.de, onChange:function(ev){ muda({de:ev.target.value}); }, className:campo}),
            e("span",{className:"text-[11px] "+BR}, "até"),
            e("input",{type:"date", "aria-label":"Acerto previsto até", value:filtroRev.ate, onChange:function(ev){ muda({ate:ev.target.value}); }, className:campo})),
          e("p",{className:"text-[11px] font-semibold "+BR}, "Região"),
          e("div",{className:"flex items-center gap-2"},
            e("select",{"aria-label":"Cidade", value:filtroRev.cidade, onChange:function(ev){ muda({cidade:ev.target.value, bairro:""}); }, className:campo},
              e("option",{value:""}, "Todas as cidades"),
              cidadesRev.map(function(c){ return e("option",{key:c.v, value:c.v}, c.v+" ("+c.n+")"); })),
            e("select",{"aria-label":"Bairro", value:filtroRev.bairro, onChange:function(ev){ muda({bairro:ev.target.value}); }, className:campo},
              e("option",{value:""}, "Todos os bairros"),
              bairrosRev.map(function(c){ return e("option",{key:c.v, value:c.v}, c.v+" ("+c.n+")"); }))),
          filtroAtivo && e("button",{type:"button", onClick:function(){ setFiltroRev({de:"", ate:"", cidade:"", bairro:""}); },
            className:"self-start rounded-full bg-white/8 px-2.5 py-1 text-[11px] font-semibold "+BR}, "Limpar filtros"));
      })()),
    tela==="rev" && sel && e("div",{className:"sticky -top-2 z-20 -mx-4 -mt-2 flex items-center gap-2 bg-[#0B0B0D] px-4 pb-3 pt-4"},
      e("button",{onClick:function(){setTela("revs");}, "aria-label":"Voltar pra Revendedoras", className:douradoArrow},
        e(Icon,{n:"chevron", s:15, className:"rotate-180"})),
      e("b",{className:douradoTitulo}, "Revendedora")),
    tela==="novos" && e("div",{className:"sticky -top-2 z-20 -mx-4 -mt-2 flex items-center gap-2 bg-[#0B0B0D] px-4 pb-3 pt-4"},
      e("button",{onClick:function(){setTela("inicio");}, "aria-label":"Voltar ao início", className:douradoArrow},
        e(Icon,{n:"chevron", s:15, className:"rotate-180"})),
      e("b",{className:douradoTitulo}, "Kits novos")),
    tela==="listagens" && e("div",{className:"sticky -top-2 z-20 -mx-4 -mt-2 flex items-center gap-2 bg-[#0B0B0D] px-4 pb-3 pt-4"},
      e("button",{onClick:function(){ if(lgSub.t==="excluir") setLgSub(Object.assign({}, lgSub, {t:"dia"})); else if(lgSub.t==="nova" || lgSub.t==="minhas") setLgSub(Object.assign({}, lgSub, {t:lgSub.dia ? "dia" : "lista"})); else setTela("inicio"); }, "aria-label":lgSub.t==="lista" || lgSub.t==="dia" ? "Voltar ao início" : "Voltar", className:douradoArrow},
        e(Icon,{n:"chevron", s:15, className:"rotate-180"})),
      e("b",{className:douradoTitulo}, "Listagens")),
    tela==="comissoes" && e("div",{className:"sticky -top-2 z-20 -mx-4 -mt-2 flex items-center gap-2 bg-[#0B0B0D] px-4 pb-3 pt-4"},
      e("button",{onClick:function(){setTela("inicio");}, "aria-label":"Voltar ao início", className:douradoArrow},
        e(Icon,{n:"chevron", s:15, className:"rotate-180"})),
      e("b",{className:douradoTitulo}, "Comissões")),
    !telaPropria && e(RecebimentoRep,{l:l}),
    !telaPropria && tela!=="inicio" && tela!=="revs" && tela!=="rev" && tela!=="novos" && tela!=="listagens" && tela!=="comissoes" && e("div",{className:"mb-3"}, voltar),
    tela==="inicio" && listaInicio,
    tela==="revs" && e("div",{className:"mt-3 flex flex-col gap-2.5"},
      filtradas.map(cartao)),
    tela==="rev" && telaRev,
    tela==="novos" && e("div",{className:"mt-3"}, e(KitsNovosRep,{l:l, onAceitou:aceitouKitNovo})),
    tela==="comissoes" && e(ComissoesRep,{s:s, d:d, l:l}),    tela==="listagens" && telaListagens,
    tela==="retirada" && e("div",{className:"flex flex-col gap-2.5"},
      e("div",{className:"flex flex-col items-center rounded-2xl p-4 text-center "+ouro},
        e("p",{className:"text-[12px] font-semibold opacity-80"},"Código de retirada"),
        e("p",{className:"font-mono text-4xl font-bold tracking-[.35em]"}, codigoRetirada(l)),
        e("p",{className:"mt-1 text-[12px]"},"Informe este código no balcão e assine na tela. Ele muda a cada retirada.")),
      e("p",{className:"px-1 text-[13px] font-semibold"}, bip.length ? bip.length+(bip.length>1?" kits prontos para retirar":" kit pronto para retirar") : "Nenhum kit pronto ainda"),
      bip.length>0 && e("div",{className:"overflow-hidden rounded-2xl bg-[#1C1C1E]"}, bip.map(function(k){ return e("div",{key:k.id, className:"flex items-center gap-2 border-b border-white/5 px-3 py-2 text-[13px] last:border-0"},
        ponto(k), e("span",{className:"flex-1 truncate"}, k.rev), e("span",{className:MONO+" text-amber-200"}, BK(k.valor))); })),
      l.retiradas.length>0 && e("div",{className:"rounded-2xl bg-[#1C1C1E] p-3"},
        e("p",{className:"mb-1 text-[12px] font-semibold text-[#8E8E93]"},"Comprovantes"),
        l.retiradas.map(function(r,i){ return e("p",{key:i, className:"text-[13px]"}, "✓ "+hora(r.em)+" · "+r.qtd+(r.qtd>1?" kits":" kit")+" · entregue por "+nomeDe(r.por)+(r.sozinha?" · retirou sozinha":"")+(r.codigo?" · código e assinatura":"")); }))),
    tela==="avaliar" && e("div",{className:"flex flex-col gap-2.5"},
      e("p",{className:"px-1 text-[12px] text-[#8E8E93]"},"Avalie cada kit depois de conferir com a revendedora. Peça faltando desconta de quem bipou."),
      ret.length===0 ? e("div",{className:"rounded-2xl bg-[#1C1C1E] p-4 text-center text-[13px] text-[#8E8E93]"},"Nenhum kit retirado ainda.")
      : ret.map(function(k){
          if(k.aval) return e("div",{key:k.id, className:"flex items-center gap-2 rounded-2xl bg-[#1C1C1E] px-3 py-2.5 text-[13px]"},
            e("span",{className:"flex-1 truncate"}, k.rev), e("span",{className:"text-amber-300"}, "★".repeat(k.aval.nota)),
            k.aval.faltas>0 && e("span",{className:"text-[11px] text-rose-300"}, k.aval.faltas+" faltando"), e("span",{className:"text-[11px] text-emerald-300"},"enviada"));
          var nt = (notas[k.id]||{}).nota || 0;
          return e("div",{key:k.id, className:"flex flex-col gap-2 rounded-2xl bg-[#1C1C1E] p-3"},
            e("div",{className:"flex items-center justify-between gap-2"}, e("b",{className:"truncate text-[14px]"}, k.rev), estrelas(k)),
            ((s.confBip||{})[k.id]||{}).fim ? e("p",{className:"text-[13px]"}, "Peças faltando: "+(k.errosBip||0)+" (já registrado na conferência das peças)")
            : e("div",{className:"flex items-center justify-between gap-2 text-[13px]"},
              e("span",{className:"text-[#8E8E93]"},"Peças faltando"),
              e("div",{className:"flex items-center gap-2"},
                e("button",{onClick:function(){mudaFalta(k,-1);}, className:"size-7 rounded-lg bg-white/10 font-bold"},"−"),
                e("b",{className:MONO+" w-5 text-center"}, faltasDe(k)),
                e("button",{onClick:function(){mudaFalta(k,1);}, className:"size-7 rounded-lg bg-white/10 font-bold"},"+"))),
            e("button",{disabled:!nt, onClick:function(){ d({type:"AVALIAR", id:k.id, nota:nt, faltas:faltasDe(k)}); },
              className:"h-9 rounded-xl text-[13px] font-semibold disabled:opacity-40 "+ouro},"Enviar avaliação"));
        })));
}

export { MESES_ABR, mesesApp, PCT_REVENDEDORA, CARTEIRA_DEMO, carteiraRep, condProximoCiclo, donoRev, mesmoDono, condsDeOutra, AppRepresentante };
