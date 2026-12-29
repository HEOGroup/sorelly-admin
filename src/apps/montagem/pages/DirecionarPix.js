// Sorelly Admin · montagem — pages/DirecionarPix.js
// Financeiro → Contas → Pagamentos → "Direcionar" e "Regras" (23/10/2026, layout 3 aprovado pelo Marcus, ampliado). O Lucas recebe os pedidos de conta do Pix, os de DENTRO da Sorelly (nunca têm conta fixa)
// e os das REPRESENTANTES (chegam do app), divide cada um em vários destinos e CONFIRMA sempre. O sistema sugere com o motivo escrito (regras em lista, com liga/desliga). Lógica em domain/direcionar-pix.js.
// Quando um destino tem orientação aberta (aba Orientações), confirmar também lança o Pix nela.
import { BlocoBarra } from "@/apps/montagem/components/equipe-blocos";
import { guardarLeituras } from "@/apps/montagem/lib/leituras-guardadas";
import { BlocoPainel, PADRAO_BLOCOS } from "@/apps/montagem/components/bloco-painel";
import { GRUPOS_CONTA } from "@/apps/montagem/domain/contas-grupos";
import { extrasSeed } from "@/apps/montagem/domain/pix-regras";
import { nomeMaquininha, nomeContaEmpresa, bancoDeConta, formaPagamento, nomeCurto, nomePropio, rotuloContaPadrao, rotuloDestino, rotuloPrestadorFamilia, nomeRepPadrao } from "@/apps/montagem/lib/nome-conta";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { orientacaoCaixa } from "@/apps/montagem/domain/orientacao-pix";
import { RoboComprovantesBarra } from "@/apps/montagem/components/robo-comprovantes-barra";
import { Botao, CAMPO, FaixaTotais, Rotulo, TabelaP, Td, Tr } from "@/apps/montagem/components/padrao-fin";
import { BarraTabela, CelulaBarra, CampoMini } from "@/apps/montagem/components/planilha-cheia";
import { setBaixas, setClasse, setLancamentos, setPf, filtrar } from "@/apps/montagem/domain/contas-empresa";
import { estadoModulo, ouvirModulos, recarregarModulos } from "@/apps/montagem/lib/sync-modulos";
import { abaVisivel } from "@/apps/montagem/lib/aba-visivel";
import { TIPOS_DESTINO, destinoDoPrestFam, direcionado, faltaDe, hojeIsoCp, numerarioDoDestino } from "@/apps/montagem/domain/controle-pagamentos";
import { ROTULO_ORIGEM, tipoDoPedido } from "@/apps/montagem/domain/contas-automaticas";
import { etapaPedidoFila } from "@/apps/montagem/domain/etapa-fila";
import { linhasDoConfirmar, recusaAoDirecionar, contaSemRepetir, recusaDaAcao, parteComContaEscolhida } from "@/apps/montagem/domain/direcionar-confirmar";   // 20/12/2026 (rodada DIRECIONAR): linhas do Confirmar de um pagamento, recusa perguntada antes de despachar e conta antiga "X · X" mostrada uma vez só
import { REGRAS0, sugerir, dpReduz, duplicadosNaFila, LIMITE_ALTO_PADRAO, saldoPedido, vivos, dpPreviaAuto } from "@/apps/montagem/domain/direcionar-pix";
import { chavesDoDestino } from "@/apps/montagem/lib/chave-do-destino";
import { podeEditarAcerto } from "@/apps/montagem/domain/permissao-editar-acerto";
import { PedidosKit } from "@/apps/montagem/pages/dp/PedidosKit";
import { EditorAcerto } from "@/apps/montagem/pages/dp/EditorAcerto";   // performance-ok: o editor do acerto é parte desta tela (pasta dp), abre na janela do Direcionar
import { foraDoLancamento, semLancamento } from "@/apps/montagem/domain/edicao-acerto";
import { maqsDaRep, destinoMaqRep } from "@/apps/montagem/domain/maquininha-rep";
import { parteEditavel } from "@/apps/montagem/domain/edicao-acerto";
import { lerComp } from "@/apps/montagem/components/pagamento-conta";
import { createPortal } from "react-dom";
import { MenuAcoesLinha } from "@/apps/montagem/components/menu-acoes-linha";
import { lerArquivo, abrirAnexo } from "@/apps/montagem/lib/anexo";
import { menuMini } from "@/apps/montagem/pages/ContasReceberLista";
import { pessoaCasa, pessoaDaProducao, hojeSP as hojeProd } from "@/apps/montagem/domain/producao";
import { situacaoDoReconhecimento } from "@/apps/montagem/domain/producao-obrigacao";
import { destinoGetnetInterno } from "@/apps/montagem/domain/getnet-pontual";
import { NUMERARIO_REP } from "@/apps/montagem/domain/rep-mei";
import { nomeCurtoPessoa, adiantaveisPf, DIAS_FORN, MIN_ADIANTE, fimDoMes, limiteListaFornecedor, descontoCartao, fornecedoresDoMesPf, geradoEm, limiteFornecedor, prestadoresAbertosPf, prestadoresProducaoPf, prestadoresServicoPf } from "@/apps/montagem/domain/pf-mes";
import { ehProdPecas, SUF_PROD_PECAS } from "@/apps/montagem/domain/pf";
import { composicaoTexto, avisosDivergencia, pedidoConfirmadoNoResumo } from "@/apps/montagem/domain/posicao-fornecedor";
import { posicoesPorChave, posDeLinha, dispDaLinha, dispDasLinhas } from "@/apps/montagem/domain/posicao-estado";
import { etapasDirecionar, divisaoDoLanc } from "@/apps/montagem/domain/etapas-direcionar";   // mesma leitura de etapas do Resumo de pagamentos
import { linkVivo, solDoPagamento, vinculoDeRep, solDoLinkPago, confirmacaoDoSetor, dadosDoLink } from "@/apps/montagem/domain/link-pagamento";
import { nomeDe, podeConferirPag, podeFinanceiro } from "@/apps/montagem/domain/equipe";
import { ACESSO_FF, CASAS_PIX, baixaDividas, contaDePrestador, diasEntre, parcelasDe, prazoDaDivida } from "@/apps/montagem/domain/financeiro-familiar";
import { dataReferencia, posicaoEm } from "@/apps/montagem/domain/saldos-contas";
import { orientacaoDoDia } from "@/apps/montagem/domain/cerebro-financeiro";
import { BKC } from "@/apps/montagem/lib/format";
import { ehImagemArquivo } from "@/apps/montagem/lib/arquivo";
import { FORMA_LABEL } from "@/apps/montagem/domain/consignado";
import { contasDefinidas, lancamentoConferido } from "@/apps/montagem/domain/atendimento-interno";   // nomes das formas de pagamento como foram cadastradas
// ACERTO PRESO EM CONFERÊNCIA (Marcus, 06/12/2026): quando TODAS as linhas já estão confirmadas (ok ou isenta), o acerto é Confirmado sozinho, sem pedir novo clique. A etapa nasce do estado real das partes, não só da marca "conferido" (que só era gravada em alguns caminhos). Pendência real (parte sem ok) continua em Conferência.
function derivaConf(x){ return x && !x.conferido && !x.cancelado && !x.demo && Array.isArray(x.linhas) && lancamentoConferido(x.linhas.filter(function(q){ return q && (q.tipo==="pagamento" || q.tipo==="brinde" || (q.partes||[]).length); })) && x.linhas.some(function(q){ return q && !q.isento; }) ? Object.assign({}, x, {conferido:true, conferidoAuto:true}) : x; }
import { SeletorConta } from "@/apps/montagem/components/seletor-conta";
import { contaTempVenceu, resolverContaRep } from "@/apps/montagem/domain/validade-conta";
import { SeletorContaAbas } from "@/apps/montagem/components/seletor-conta-abas";
import { CampoDinheiro } from "@/apps/montagem/mobile/campos";
import { use, Ctx } from "@/apps/montagem/state/context";
import { conciliar, acoesDaConciliacao } from "@/apps/montagem/domain/conciliar-devmaster";
import { apiBase, chamar, pessoaDaConta, token } from "@/apps/montagem/lib/api";
import { NumeroAcerto } from "@/apps/montagem/lib/numero-acerto";
import { ValorCorrigido, MarcaIA } from "@/apps/montagem/components/valor-corrigido";
import { situacaoComprovantes, partesSemComprovante, compValido, formaExigeComprovante, pedidoSemLinhaNoLancamento, verificacaoComprovante } from "@/apps/montagem/domain/comprovante-vinculo";   // 20/12/2026 (Marcus): confirmar exige comprovante válido
import { ehMarcus, dataHora } from "@/apps/montagem/domain/correcao-valor";
import { podeConfirmarPagamento } from "@/apps/montagem/domain/permissao-confirmar";
import { conferir, nomeDaConta, ORDEM_ESTADO, ROTULO } from "@/apps/montagem/domain/comprovante-conferir";
import { opcoesConferir } from "@/apps/montagem/domain/beneficiarios-pix";
import { JanelaVincularBeneficiario } from "@/apps/montagem/components/beneficiario-vincular";
import { CabFiltro, passaTexto, passaValor } from "@/apps/montagem/components/cab-filtro";   // análise do comprovante (05/12/2026): a IA só lê, o código compara; nunca confirma
import { e, Fragment, useEffect, useRef, useState } from "@/shared/react";
import { useNumerariosDados } from "@/apps/montagem/lib/numerarios";
import { chaveDaContaFamilia } from "@/apps/montagem/lib/conta-escolhida";
import { posicaoPrestFam } from "@/apps/montagem/domain/limite-prestador-familia";
import { contaEmpresaPix, contasPessoaisDoSocio, contextoDoDestino, definirNumerariosPix, destinoPix, dividaNaJanela, mapaNumerarios, nomeContaEmpresaPix, nomePrestCurto, prestFamDoDestinoPix, proximoMesLiberado, rotuloPixPadrao, SEP as SEP_PIX } from "@/apps/montagem/domain/elegibilidade-pix";   // 18/12/2026 (rodada 9): elegibilidade, nomes e grupos do Pix novo, uma regra só
import { comprovantesDe } from "@/apps/montagem/domain/comprovantes-pagamento";   // 29/12/2026: comprovante é da transação (busca central)

var r2 = function(n){ return Math.round((n||0)*100)/100; };
var hm = function(ts){ var d = new Date(ts); return String(d.getHours()).padStart(2, "0")+":"+String(d.getMinutes()).padStart(2, "0"); };
var hmH = function(ts){ var d = new Date(ts); return String(d.getHours()).padStart(2, "0")+"h"+String(d.getMinutes()).padStart(2, "0"); };
var ateNomes = function(n, k){ var w = String(n||"").trim().split(/\s+/), q = 0, out = [], part = /^(de|da|do|dos|das|e)$/i; for(var i = 0; i<w.length; i++){ var nome = !part.test(w[i]); if(nome && q===k) break; if(nome) q++; out.push(w[i]); } while(out.length && part.test(out[out.length-1])) out.pop(); return out.join(" "); };   // só os primeiros nomes (Direcionados)
var curto = function(ts){ var m = Math.max(0, Math.floor((Date.now()-ts)/60000)); return m<1 ? "agora" : m<60 ? m+" min" : Math.floor(m/60)+" h "+String(m%60).padStart(2, "0"); };
var haQuanto = function(ts){ var m = Math.max(0, Math.floor((Date.now()-ts)/60000)); return m<1 ? "agora" : m<60 ? "há "+m+" min" : "há "+Math.floor(m/60)+" h "+(m%60)+" min"; };
// urgência pela espera do Pix: até 30 min verde, até 1 h amarelo, depois vermelho (pedido do Marcus 24/10/2026: bater o olho e saber o que é urgente)
var COR_ESPERA = ["var(--positivo)", "#f5c14b", "var(--negativo)"];
var nivelEspera = function(ts){ var m = (Date.now()-ts)/60000; return m<30 ? 0 : m<60 ? 1 : 2; };
var SELO_ORIGEM = {interno:["Interno", "#38bdf8"], rep:["Representante", "#c084fc"]};
var Selo = function(o){ var s = SELO_ORIGEM[o]; return e("span",{className:"inline-flex h-5 shrink-0 items-center rounded px-1.5 text-[11px] font-bold uppercase tracking-[.04em]", style:{background:s[1]+"26", color:s[1], border:"1px solid "+s[1]+"66"}}, s[0]); };
var SeloAlto = function(){ return e("span",{className:"inline-flex h-5 shrink-0 items-center rounded px-1.5 text-[11px] font-bold uppercase tracking-[.04em]", style:{background:"#f8717126", color:"var(--negativo)", border:"1px solid #f8717166"}}, "Valor alto"); };
// CNPJ (34, 46, 59, 67) da maquininha ou do link que a representante tem, vindo do Link de pagamento
var nmRep = function(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim(); };
var mesmaRep = function(a, b){ a = nmRep(a); b = nmRep(b); return a===b || a.indexOf(b+" ")===0 || b.indexOf(a+" ")===0; };
var cnpjDaRep = function(s, rep){ var lp = s.lp; if(!lp) return ""; var v = vinculoDeRep(lp, rep) || (lp.vinculos||[]).filter(function(x){ return mesmaRep(x.representante, rep); })[0]; if(!v) return ""; var m = (lp.meios||[]).find(function(x){ return x.id===v.maquininhaId || x.id===v.linkId; }); var q = m ? String(m.cnpjId||"").match(/(34|46|59|67)/) : null; return q ? q[1] : ""; };
// maquininha cadastrada para a representante (Link de pagamento → vínculo) com o CNPJ dela; sem maquininha no vínculo devolve null (01/12/2026, Marcus)
var maqDaRep = function(s, rep){ var lp = s.lp; if(!lp) return null; var v = vinculoDeRep(lp, rep) || (lp.vinculos||[]).filter(function(x){ return mesmaRep(x.representante, rep); })[0]; if(!v || !v.maquininhaId) return null; var m = (lp.meios||[]).find(function(x){ return x.id===v.maquininhaId; }); if(!m) return null; var q = String(m.cnpjId||"").match(/(34|46|59|67)/); return {nome:m.nome||"Maquininha", cnpj:q ? q[1] : ""}; };
// contas bancárias do CNPJ que podem receber Pix (Saldo das contas: sem bloqueada, caixa nem rotativo)
var contasPixDoCnpj = function(s, cnpjId){ var sc = s.saldosContas; if(!sc) return []; var ref = dataReferencia(sc, hojeIsoCp()); if(!ref) return []; var b = posicaoEm(sc, ref).blocos.filter(function(x){ return x.id===cnpjId; })[0]; return b ? b.contas.filter(function(x){ return contaEmpresaPix(s, x.conta).ok; }).map(function(x){ return x.conta.nome; }) : []; };   // 18/12/2026 (rodada 9): elegibilidade central (domain/elegibilidade-pix.js)
// rótulo de um destino + conta já gravados: o nome padrão da rodada 9 quando é conta da empresa ou da família; senão o rótulo de sempre
var rotuloD = function(s, d, conta){ return rotuloPixPadrao(s, d, conta) || rotuloDestino(d, conta); };   // Conta Garantida é limite de crédito, não recebe Pix
var formaNome = function(f){ return f==="maquininha" ? "Maquininha" : f==="link" ? "Link" : "Pix"; };
// MAQUININHA PADRONIZADA (Marcus, 08/12/2026, acerto 000485): todo cartão passado na máquina é "Maquininha" na coluna Pagamento (crédito, débito ou Getnet); Crédito ou Débito vai no Modo;
// as parcelas informadas vão em Parcelas (débito = 1x; crédito sem número informado = "—", nunca presumido). Link de pagamento NÃO é maquininha.
var ehCartao = function(f){ return f==="maquininha" || f==="credito" || f==="debito" || f==="getnet"; };
var modoCartao = function(m){ return m==="debito" ? "Débito" : m==="credito" || m==="getnet" ? "Crédito" : "—"; };
var numBR = function(t){ var s0 = String(t==null ? "" : t).trim().replace(/[^0-9,.\-]/g, ""); if(s0.indexOf(",")>=0) s0 = s0.replace(/\./g, "").replace(",", "."); return parseFloat(s0) || 0; };   // "1.234,56" → 1234.56
var reaisBR = function(n){ return (Number(n)||0).toFixed(2).replace(".", ","); };
var parcCartao = function(m, n){ if(m==="debito") return "1x"; n = Math.floor(Number(n)||0); return n>=1 && (m==="credito" || m==="getnet") ? n+"x" : "—"; };
// PARTES (Marcus, 26/10/2026): a revendedora decide COMO paga (ex.: R$ 1.500 no cartão, R$ 1.000 no Pix e R$ 500 em dinheiro). Dinheiro já está pago (pagos). Cada parte que falta (cartão, Pix, link) precisa do seu próprio destino. Sem partes no pedido, vale uma parte só: a forma dele.
var partesDe = function(p){ var l = (p.partes && p.partes.length) ? p.partes : [{forma:p.forma||"pix", valor:p.valor}]; return l.map(function(x, i){ var f = x.forma||"pix"; return {id:f+"#"+i, forma:f, valor:r2(x.valor), brinde:!!x.brinde, isenta:!!x.isenta, pedida:x.formaPedida||""}; }); };   // pedida = forma que quem pediu informou, quando o Direcionar trocou (02/12/2026)
var formaLonga = function(f){ return f==="maquininha" ? "Cartão (maquininha)" : f==="link" ? "Link de pagamento" : "Pix"; };
var formaPalavra = function(f){ return f==="maquininha" ? "Cartão" : f==="link" ? "Link" : "Pix"; };
// célula de nome: nunca abrevia, quebra em outra linha
var TdN = function(p){ return e("td",{title:p.title, className:"h-8 whitespace-normal break-words border-b border-border px-2.5 py-1 text-center leading-snug "+(p.forte ? "font-semibold " : "")+(p.cor||"")}, p.children); };
// TabelaP com linha de total no fim (03/11/2026): rodape entra depois das linhas
var TabelaT = function(p){ return e(TabelaP,{minW:p.minW, cols:p.cols}, p.children, p.rodape); };
var tipoNome = function(t){ return (TIPOS_DESTINO[t] || ["—"])[0]; };
var FORMA = {dinheiro:"Dinheiro", link:"Link de pagamento", getnet:"Crédito à vista (Getnet)", credito:"Crédito", pix:"Pix"};
var textoPago = function(p){ return (FORMA[p.forma] || p.forma)+(p.cnpj ? " · CNPJ "+p.cnpj : "")+(p.parc ? " em "+p.parc+"x" : ""); };
var soma = function(l){ return r2((l||[]).reduce(function(t, x){ return t+(x.valor||0); }, 0)); };
// Painel: bloco neutro com borda em linha normal (Marcus, 12/11/2026: tirou a borda dourada de 3 px; antes, 26/10/2026, era dourada). Título centralizado e resumo embaixo do título (cor só no valor). Sem barra de rolagem por dentro.
var FAIXA_CTRL = "flex h-11 items-center justify-between gap-2 border-b border-border px-3";
// titulo pode ser {t, acao}: acao = botão no canto esquerdo da barra (Marcus, 12/11/2026)
var Painel = function(titulo, rotulo, valor, cor, filhos){ var acao = titulo && titulo.acao, centro = !!(titulo && titulo.centro), acaoDir = centro ? titulo.acaoDir : null, sub = centro ? titulo.sub : null; if(titulo && titulo.acao!==undefined) titulo = titulo.t;   // 20/12/2026 (rodada Direcionar): com centro:true (só o painel do acerto) o título fica no centro exato (laterais iguais), com ação à esquerda, ação à direita e linha secundária (sub) abaixo da barra; os outros blocos seguem como eram
  return e("section",{"data-painel-acerto":centro ? "1" : undefined, className:"flex min-w-0 flex-col overflow-hidden rounded-lg border-2 border-[var(--bloco-titulo)] bg-card/60 [&_.overflow-x-auto]:!rounded-none [&_.overflow-x-auto]:!border-0"},
  e("div",{className:(centro ? "grid min-h-6 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-2" : acao ? "grid min-h-6 grid-cols-[1fr_auto_1fr] items-center gap-2 px-2" : "relative flex min-h-6 flex-col items-center justify-center px-4")+" border-b border-border bg-[var(--bloco-titulo)] text-center text-white"},
    centro ? e("div",{className:"flex min-w-0 items-center justify-self-start"}, acao) : acao && e("div",{className:"flex min-w-max items-center justify-self-start"}, acao),
    e("h2",{className:"py-0.5 text-[13px] font-bold uppercase leading-tight text-foreground"}, titulo),
    centro && e("div",{className:"flex min-w-0 items-center justify-self-end"}, acaoDir),
    valor ? e("div",{className:"flex items-baseline justify-center gap-2"}, rotulo ? e("span",{className:"text-[11px] font-medium uppercase tracking-[.05em] text-foreground"}, rotulo) : null, e("b",{className:"text-[16px] font-bold tabular-nums", style:{color:cor}}, valor)) : null),
  sub || null,
  e("div",{className:"flex min-h-0 flex-1 flex-col"}, filhos)); };
var Secao = function(t, dir, filhos, p){ return e(BlocoBarra,{t:dir ? t+" · "+dir : t, compacto:true, fixo:true, cor:"azul", borda:"normal"}, filhos); };   // borda em linha normal (Marcus, 12/11/2026: sem borda colorida nos blocos do Direcionar)
// só o primeiro e o segundo nome na fila (o nome inteiro aparece no pedido aberto); "de/da/do" não conta como nome
var doisNomes = function(n){ var w = String(n||"").trim().split(/\s+/); var k = (w.length>2 && /^(de|da|do|dos|das|e)$/i.test(w[1])) ? 3 : 2; return w.slice(0, k).join(" "); };

// Nome da revendedora: no máximo os 4 primeiros nomes ("de/da/do" não conta como nome), regra do Marcus de 12/11/2026

var AUTO_TENT = {};   // pagamentos já enviados para a correção automática nesta sessão (o servidor também é idempotente)
// CORRIGIR PAGAMENTO NA PRÓPRIA LINHA (Marcus, 07/12/2026): sem janela. Valor novo + motivo + Salvar/Cancelar na célula do valor. A rota é a mesma (só a conta do Marcus; guarda quem, quando, motivo, de e para).
function CorrigeValorLinha(p){
  var s1 = useState(""), valor = s1[0], setValor = s1[1], s2 = useState(""), motivo = s2[0], setMotivo = s2[1], s3 = useState(""), msg = s3[0], setMsg = s3[1], s4 = useState(false), salvando = s4[0], setSalvando = s4[1];
  var num = parseFloat(String(valor).replace(/\./g, "").replace(",", ".")), valido = num>0 && Math.round(num*100)!==Math.round((Number(p.atual)||0)*100) && motivo.trim().length>=3;
  var salvar = function(ev){ ev.stopPropagation(); setSalvando(true); setMsg(""); chamar("POST", "/pagamentos/corrigir-valor", {modo:"manual", pid:p.pid, valor:num, motivo:motivo.trim()}).then(function(r){ if(r && r.itens) p.aplicar(r.itens); p.fechar(); }, function(err){ setMsg((err && err.message) || "Não consegui salvar."); setSalvando(false); }); };
  var CP = "h-6 rounded-md border border-[#5b7db5] bg-[#2a4272] px-1 text-center text-[11px] text-white outline-none", BT = "grid h-6 place-items-center whitespace-nowrap rounded-md border px-1.5 text-[11px] leading-none disabled:opacity-50 ";
  return e("span",{className:"inline-flex min-w-0 flex-wrap items-center justify-center gap-1 py-0.5", onClick:function(ev){ ev.stopPropagation(); }},
    e("input",{type:"text", inputMode:"decimal", autoFocus:true, value:valor, placeholder:"Novo valor", "aria-label":"Novo valor", onChange:function(ev){ setValor(ev.target.value); }, className:CP+" w-[4.5rem]"}),
    e("input",{type:"text", value:motivo, maxLength:300, placeholder:"Motivo", "aria-label":"Motivo da correção", onChange:function(ev){ setMotivo(ev.target.value); }, className:CP+" w-24"}),
    e("button",{type:"button", disabled:!valido || salvando, onClick:salvar, title:"Salva o valor corrigido. Fica registrado quem corrigiu, quando, o motivo e o valor anterior", className:BT+"border-[#93C5FD] bg-[#3B82F6] font-semibold text-white"}, salvando ? "Salvando" : "Salvar"),
    e("button",{type:"button", disabled:salvando, onClick:function(ev){ ev.stopPropagation(); p.fechar(); }, className:BT+"border-border bg-card text-white hover:bg-white/10"}, "Cancelar"),
    msg ? e("span",{role:"alert", className:"w-full text-center text-[11px] text-[#F87171]"}, msg) : null);
}
function useDP(){ var cx = use(), s = cx.state; return {s:s, exemplo:!!cx.exemplo, d:cx.dispatch, dp:s.dp, cp:s.cp, por:nomeDe(s.usuario), edita:podeConferirPag(s.usuario) || podeFinanceiro(s.usuario)}; }

// contas a pagar de cada CNPJ (atrasadas, hoje, amanhã) e quanto há disponível nas contas dele
// contas bancárias NEGATIVAS agora (uma linha por conta, sem agrupar por CNPJ): para o Lucas saber quem precisa receber Pix
function contasNegativas(s){
  var sc = s.saldosContas; if(!sc) return [];
  var ref = dataReferencia(sc, hojeIsoCp()); if(!ref) return [];
  var pos = posicaoEm(sc, ref), l = [];
  pos.blocos.forEach(function(b){ b.contas.forEach(function(x){ if(!x.conta.bloqueada && x.conta.tipo!=="CAIXA" && x.saldo<-0.005) l.push({id:x.conta.id, nome:x.conta.nome, bloco:b.id, saldo:r2(x.saldo), limite:x.conta.limite||0, disp:r2(x.disp)}); }); });
  // contas do mesmo banco e do mesmo CNPJ ficam juntas (ex.: Sicredi Sorelly 34 e Sicredi Rotativo 34); os grupos seguem do mais negativo para o menos
  var chaveG = function(x){ return String(x.nome).split(" ")[0].toLowerCase()+"|"+x.bloco; }, tot = {}, minimo = {};
  l.forEach(function(x){ var k = chaveG(x); tot[k] = (tot[k]||0)+1; minimo[k] = Math.min(minimo[k]===undefined ? 0 : minimo[k], x.saldo); x.grupo = k; });
  l.forEach(function(x){ x.junto = tot[x.grupo]>1; });
  return l.sort(function(a, b){ return (minimo[a.grupo]-minimo[b.grupo]) || (a.grupo<b.grupo ? -1 : a.grupo>b.grupo ? 1 : 0) || a.saldo-b.saldo; });
}
// todas as contas por CNPJ (sem bloqueadas e sem aplicações), para o botão "Ver todas as contas" e para trocar o Rotativo pela conta Sicredi do mesmo CNPJ
function contasTodas(s){
  var sc = s.saldosContas; if(!sc) return [];
  var ref = dataReferencia(sc, hojeIsoCp()); if(!ref) return [];
  return posicaoEm(sc, ref).blocos.map(function(b){ return {id:b.id, contas:b.contas.filter(function(x){ return !x.conta.bloqueada && x.conta.tipo!=="CAIXA"; }).map(function(x){ return {id:x.conta.id, nome:x.conta.nome, saldo:r2(x.saldo), limite:x.conta.limite||0, disp:r2(x.disp)}; })}; }).filter(function(b){ return b.contas.length; });
}
var ehRotativo = function(n){ return /rotativo/i.test(String(n||"")); };
// Pix não vai para o Rotativo (Marcus, 26/10/2026): ele fica dentro do Sicredi do mesmo CNPJ; para liquidar o Rotativo o Pix vai para o Sicredi
function contaPixDe(blocos, bloco, nome){ if(!ehRotativo(nome)) return nome; var b = blocos.filter(function(z){ return z.id===bloco; })[0], alvo = b && b.contas.filter(function(x){ return /sicredi/i.test(x.nome) && !ehRotativo(x.nome); })[0]; return alvo ? alvo.nome : nome; }
function contextoCnpj(s){
  setClasse((s.cpe||{}).classe); setLancamentos((s.cpe||{}).lanc); setBaixas((s.cpe||{}).baixas); setPf(s.pf);
  var hoje = hojeIsoCp(), amanha = (function(){ var d = new Date(hoje+"T12:00:00"); d.setDate(d.getDate()+1); return d.toISOString().slice(0, 10); })();
  var abertos = filtrar("", "", "", "apagar", "sorelly", ""), sc = s.saldosContas, ref = sc ? dataReferencia(sc, hoje) : null, pos = ref ? posicaoEm(sc, ref) : {blocos:[]};
  return ["34", "46", "59", "67"].map(function(id){
    var l = abertos.filter(function(i){ return i.filial===id; }), b = pos.blocos.filter(function(x){ return x.id===id; })[0] || {real:0, disp:0};
    return {id:id, atras:soma(l.filter(function(i){ return i.venc<hoje; }).map(function(i){ return {valor:i.valor}; })), hoje:soma(l.filter(function(i){ return i.venc===hoje; }).map(function(i){ return {valor:i.valor}; })),
      amanha:soma(l.filter(function(i){ return i.venc===amanha; }).map(function(i){ return {valor:i.valor}; })), disp:r2(b.disp), saldo:r2(b.real)};
  });
}

// CÉREBRO DO FINANCEIRO v1 (18/11/2026): os avisos do dia por CNPJ (saldos + contas a pagar dia a dia). SÓ SUGERE; quem confirma é o Lucas. Regras: domain/cerebro-financeiro.js e docs/negocio/cerebro-financeiro/.
function avisosCerebro(s){
  setClasse((s.cpe||{}).classe); setLancamentos((s.cpe||{}).lanc); setBaixas((s.cpe||{}).baixas); setPf(s.pf);
  var itens = filtrar("", "", "", "apagar", "sorelly", "").filter(function(i){ return i.venc && i.venc>="2020-01-01" && i.venc<="2100-12-31"; }).map(function(i){ return {filial:i.filial, venc:i.venc, valor:i.valor}; });
  return orientacaoDoDia(s.saldosContas, itens, hojeIsoCp());
}

// Dívidas da família com PRAZO e saldo em aberto (Financeiro familiar, aba Prestadores). Só quem abre o Financeiro familiar vê (sócios). O destino é o prestador de mesmo nome em Controle de pagamentos.
// Aba Família (12/11/2026, chamado do Marcus: "da família tudo errado"): mostrava só 2 dívidas de prestadores, uma delas de agosto. Agora traz o que a família tem a pagar: as CONTAS da casa não pagas do mês atual e do mês anterior (Financeiro familiar, fora pró-labore) mais as dívidas de prestadores com prazo no mesmo período (até o fim do mês atual: as parcelas dos próximos meses ficam no Financeiro familiar). Parcela mais velha fica no Financeiro familiar (muitas são de importação, pagas sem baixa).
function dividasDaFamilia(ff, cp, hoje){
  var out = [], ate = String(hoje).slice(0, 7)+"-31", desde = String(hoje).slice(0, 7);
  var a0 = desde.split("-").map(Number), t = a0[0]*12+a0[1]-2; desde = Math.floor(t/12)+"-"+String(t%12+1).padStart(2, "0")+"-01";   // 1º dia do mês anterior
  var destDe = function(nome, tipos){ return (cp.destinos||[]).filter(function(z){ return z.ativo && tipos.indexOf(z.tipo)>=0 && nmRep(z.nome)===nmRep(nome); })[0]; };
  (ff.dividas||[]).forEach(function(d){
    var prz = prazoDaDivida(d, hoje);   // sem prazo gravado vale o fim do mês, igual ao Contas a pagar
    if(!(d.valor>0) || prz<desde || prz>ate) return;
    var pr = (ff.prest||[]).find(function(x){ return x.id===d.prestId; }); if(!pr || !pr.ativo) return;
    var bx = baixaDividas(ff, d.prestId).porId[d.id], falta = bx ? bx.falta : 0; if(!(falta>0.005)) return;
    var dest = destDe(pr.nome, ["PRESTADOR", "FAMILIA"]);
    out.push({id:d.id, nome:pr.nome, titulo:d.titulo || d.descricao || d.codigo || "", falta:r2(falta), prazo:prz, dias:diasEntre(hoje, prz), destinoId:dest ? dest.id : ""}); });
  parcelasDe(ff, {}, hoje).forEach(function(x){
    if(x.status==="PAGO" || !(x.restante>0.005) || x.venc<desde || x.venc>ate || x.conta.categoria==="PRO_LABORE") return;
    var pes = (ff.personas||[]).find(function(p){ return p.id===x.conta.personaId; }), dest = pes ? destDe(pes.nome, ["FAMILIA"]) : null;
    out.push({id:"cf"+x.chave, nome:x.conta.descricao, titulo:pes ? pes.nome : "", falta:r2(x.restante), prazo:x.venc, dias:diasEntre(hoje, x.venc), destinoId:dest ? dest.id : ""}); });
  return out.sort(function(a, b){ return a.prazo.localeCompare(b.prazo) || b.falta-a.falta; });
}

// LEVEZA NO CELULAR (17/12/2026, Leonardo: "na tela do direcionar o celular fica quente"). A leitura de 5 s redesenhava a tela INTEIRA (~3 vezes a cada 5 s) mesmo sem nada novo:
// pelo aviso de módulo lido, pela hora "Atualizado às" e pela lista de quem está com cada acerto. Agora só a hora se redesenha (HoraSync, abaixo); a tela só redesenha quando chega dado novo.
var ULT_SYNC = {t:0, falha:false, fns:[]};
function marcaSync(t){ ULT_SYNC.t = t; ULT_SYNC.falha = false; ULT_SYNC.fns.slice().forEach(function(f){ f(t); }); }
function marcaFalhaSync(){ if(ULT_SYNC.falha) return; ULT_SYNC.falha = true; ULT_SYNC.fns.slice().forEach(function(f){ f(-Date.now()); }); }   // 20/12/2026 (rodada Direcionar): leitura que falhou não muda a hora; a tela avisa que o servidor não respondeu
// ÚLTIMA ATUALIZAÇÃO REAL (20/12/2026): a hora é a da última leitura do servidor que DEU CERTO (marcaSync só roda com a resposta do servidor), nunca o relógio. Se a leitura seguinte falha, a hora fica parada e o texto muda de cor.
function HoraSync(){ var st = useState(ULT_SYNC.t), set = st[1], t = ULT_SYNC.t, falha = ULT_SYNC.falha;
  useEffect(function(){ ULT_SYNC.fns.push(set); return function(){ ULT_SYNC.fns = ULT_SYNC.fns.filter(function(f){ return f!==set; }); }; }, []);
  if(!t && !falha) return null;
  var hora = t ? new Date(t).toLocaleTimeString("pt-BR") : "";
  return e("span",{"data-ultima-leitura":t || "", className:"whitespace-nowrap text-[11px] font-normal tabular-nums", style:falha ? {color:"#f5c14b"} : undefined, title:falha ? "A última leitura do servidor falhou. A tela tenta de novo a cada 2 segundos" : "Hora da última leitura do servidor que deu certo (a tela lê a cada 2 segundos)"}, falha ? (t ? "Sem resposta do servidor · última leitura às "+hora : "Sem resposta do servidor") : "Atualizado às "+hora); }
var DEST_CRIADOS = {};   // nome do fornecedor → destino já pedido nesta sessão (não cria duas vezes enquanto o servidor responde)
function AbaDirecionarReal(){
  var c = useDP(), s = c.s, cp = c.cp, dp = c.dp, ctxCnpj = contextoCnpj(s);
  var so = useState("todos"), orig = so[0], setOrig = so[1], ss = useState(null), selId = ss[0], setSelId = ss[1], sd = useState({}), drafts = sd[0], setDrafts = sd[1], se = useState("");
  var erro = se[0], setErro = se[1];
  var spr = useState("hoje"), perSol = spr[0], setPerSol = spr[1];   // período das Solicitações de pagamento (Marcus, 30/11/2026): abre em Hoje
  // CARGA DOS DADOS (Marcus, 01/12/2026): fornecedores (pf), saldos das contas (sc) e fila (pag) chegam do servidor em tempos diferentes. Antes de chegarem, a tela mostrava "Nenhuma conta negativa agora" e um total parcial
  // vindo do resumo antigo da planilha (Linda, Charme e Ello Print = R$ 10.738,40). Agora a estrutura fica e cada bloco mostra "Carregando pagamentos…"; falha mostra "Tentar novamente". A tela atualiza sozinha.
  var stk = useState(0), setTk = stk[1], mCar = ["pf", "sc", "pag"].map(estadoModulo), carregandoDados = mCar.some(function(m){ return !m.pronto; }), falhouDados = mCar.some(function(m){ return !m.pronto && m.falhou; });
  var numsDados = useNumerariosDados(); definirNumerariosPix(mapaNumerarios(numsDados));   // 18/12/2026 (rodada 9): numerário ativo e visível no PDV entra na elegibilidade assim que a cópia chega; o servidor confere de novo na gravação
  var contasSc = (s.saldosContas && s.saldosContas.contas) || [], nomeC = function(t){ return nomeContaEmpresa(t, contasSc); };   // 07/12/2026 (Marcus): conta da empresa = Banco + final do CNPJ (Sicredi 59), só na tela; o nome gravado não muda
  useEffect(function(){ return ouvirModulos(function(){ setTk(function(n){ return n+1; }); }); }, []);
  // ATUALIZAÇÃO A CADA 2 s (Marcus, 07/12/2026; 19/12/2026): só com esta tela aberta e a aba visível. Lê só o que mudou no módulo pag (desde a última versão), pelo mesmo caminho da sincronização.
  var sUlt = useState(0), ultSync = sUlt[0], setUltSync = sUlt[1];
  // 19/12/2026 (Marcus, URGENTE: pedido da representante demorava e exigia F5): a fila (pag) é lida a cada 2 s e NUNCA para por causa de campo em edição ou janela aberta
  // (a mudança ainda não enviada, a seleção, a rolagem e a vez do acerto são preservadas: a sincronização reaplica a diferença local e o estado de tela fica no componente). Os saldos (sc) seguem a cada 10 s e esperam a digitação.
  // Uma resposta pendurada não bloqueia mais a leitura seguinte (lib/sync-modulos.js, 30 s) e a leitura leve tem limite de 25 s (lib/api.js). Ao voltar para a aba, lê na hora.
  useEffect(function(){ var vivo = true, n = 0, ler = function(){ if(!abaVisivel()) return; n++;
      var a = document.activeElement, editando = !!(a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !/^(checkbox|radio|button)$/i.test(a.type || "") && a.closest && a.closest("main")) || !!document.querySelector("[role=dialog]");
      var cs = (n % 5 === 1 && !editando) ? ["pag", "sc"] : ["pag"];   // 07/12/2026 (Marcus): os saldos (sc) também, para a atualização do Financeiro aparecer sem recarregar
      var p = recarregarModulos(cs); if(p && p.then) p.then(function(ok){ if(vivo && ok){ marcaSync(estadoModulo("pag").lidoOk || Date.now()); setUltSync(function(v){ return v || 1; }); } else if(vivo && ok===false) marcaFalhaSync(); }); };   // 17/12/2026: só a 1ª leitura redesenha a tela; a hora fica no HoraSync
    var aoVoltar = function(){ if(abaVisivel()) ler(); };
    ler(); var t = setInterval(ler, 2000); document.addEventListener("visibilitychange", aoVoltar); return function(){ vivo = false; clearInterval(t); document.removeEventListener("visibilitychange", aoVoltar); }; }, []);   // performance-ok: pedido do Marcus (07/12/2026, 19/12/2026); resposta mínima ({igual:true}) sem mudança, só com a tela do Direcionar aberta e visível
  var msgCarga = e("div",{className:"flex flex-1 flex-col items-center justify-center gap-1 px-3 py-4 text-center text-[13px] text-foreground"}, e("p",null, falhouDados ? "Não consegui carregar os pagamentos." : "Carregando pagamentos…"), falhouDados ? e("button",{type:"button", onClick:function(){ recarregarModulos(["pf", "sc", "pag"]); }, className:"h-6 whitespace-nowrap rounded-md border border-border bg-card px-3 text-[13px] leading-none hover:bg-white/10"}, "Tentar novamente") : null);
  var sfm = useState(null), edFm = sfm[0], setEdFm = sfm[1];   // 08/12/2026 (Marcus): Corrigir tipo e parcelas na própria linha
  var scc = useState(""), corrCt = scc[0], setCorrCt = scc[1];   // 08/12/2026 (Marcus): linha com a conta em correção (menu ⋯), antes de confirmar
  var srb = useState(false), roboAb = srb[0], setRoboAb = srb[1];   // 20/12/2026 (rodada Direcionar): linha secundária do robô de comprovantes, fechada ao abrir a tela
  var sia = useState(null), isenAb = sia[0], setIsenAb = sia[1];   // isenção aberta numa linha: {pk, valor} (Marcus, 05/12/2026: isentar é uma forma de pagamento da tabela)
  var srz = useState(null), rzAb = srz[0], setRzAb = srz[1];   // pagamento já realizado aberto NA LINHA da tabela: {pk, valor, data, comp} (Marcus, 05/12/2026: nada de formulário no resumo da esquerda)
  var sjn = useState(null), juntaAb = sjn[0], setJuntaAb = sjn[1];   // Juntar aberto numa linha da tabela: {de, l, b} = pedido da linha e posição do menu (Marcus, 05/12/2026: escolher com QUAL pagamento juntar)
  var scn = useState(null), canc = scn[0], setCanc = scn[1];   // cancelar com histórico (01/12/2026): {motivo, ref}
  var scn = useState(null), conc = scn[0], setConc = scn[1];
  // LAYOUT SEM ROLAGEM DA PÁGINA (Marcus, 07/12/2026): em tela de computador (1280 px ou mais) a tela ocupa do topo até o fim da janela; os blocos de baixo dividem a sobra e rolam por dentro
  var sAlt = useState(0), altDir = sAlt[0], setAltDir = sAlt[1];
  useEffect(function(){ var mede = function(){ var el = document.querySelector("[data-direcionar-raiz]"); if(!el || window.innerWidth<1280){ setAltDir(0); return; } var topo = el.getBoundingClientRect().top+window.scrollY; setAltDir(Math.max(560, Math.floor(window.innerHeight-topo))); }; mede(); var t0 = setTimeout(mede, 400); window.addEventListener("resize", mede); return function(){ clearTimeout(t0); window.removeEventListener("resize", mede); }; }, []);   // Conciliar pendências (Marcus, 05/12/2026): {rodando} | {ok, valor, pend, motivos} | {erro}
  // LINHAS INTEIRAS (Marcus, 09/12/2026): as seis tabelas de baixo mostram só linhas inteiras; a altura visível = cabeçalho + Total + N linhas, refeita a cada render e ao redimensionar. A rolagem encaixa por linha. Dados, filtros e ordem não mudam.
  // 09/12/2026 (Marcus): a caixa não encolhe (nada de espaço embaixo do Total); a sobra menor que uma linha vai para a altura da linha do Total. Lista curta: o Total desce até o fim da caixa.
  var encaixaLinhas = function(){ document.querySelectorAll("[data-linhas-inteiras] .overflow-x-auto").forEach(function(sc){ var t = sc.querySelector("table"), trs = t ? t.querySelectorAll(":scope > tbody > tr") : []; if(!t || trs.length<2) return;
    var tot = trs[trs.length-1], tds = tot.querySelectorAll(":scope > td"), ths = t.querySelectorAll("thead th");
    ["height", "max-height", "--lh"].forEach(function(p){ sc.style.removeProperty(p); }); tot.style.removeProperty("background"); tds.forEach(function(td){ ["height", "vertical-align", "background", "line-height"].forEach(function(p){ td.style.removeProperty(p); }); }); ths.forEach(function(th){ ["height", "line-height"].forEach(function(p){ th.style.removeProperty(p); }); });
    // 09/12/2026 (Marcus, correção da rolagem): cabeçalho e Total ficam na altura natural (nada é mexido neles). A sobra menor que uma linha é dividida igualmente entre as linhas de conteúdo (variável --lh); lista curta: o Total desce até o fim da caixa.
    var sf = sc.offsetHeight ? sc.getBoundingClientRect().height/sc.offsetHeight : 1, alt = function(el){ return el.getBoundingClientRect().height/sf; };
    var H = alt(sc), cab = alt(ths[0]), faixa = alt(tot), lin = alt(trs[0]), n = trs.length-1; if(!lin || !cab) return;
    var livre = H-cab-faixa, cheio = Math.floor(livre/lin+0.001);
    if(cheio>0 && n>=cheio){ var r = livre/cheio, v = r, k = 0; sc.style.setProperty("--lh", v+"px"); while(k++<3 && Math.abs(alt(trs[0])-r)>0.1){ v += r-alt(trs[0]); sc.style.setProperty("--lh", v+"px"); } }
    else if(cheio>0){ var alvo = H-cab-n*lin, h = alvo, q = 0, poe = function(x){ tds.forEach(function(td){ td.style.setProperty("height", x+"px", "important"); td.style.setProperty("line-height", (faixa-1)+"px", "important"); td.style.setProperty("vertical-align", "bottom", "important"); td.style.setProperty("background", "linear-gradient(to top, #1F3358 "+faixa+"px, transparent "+faixa+"px)", "important"); }); tot.style.setProperty("background", "transparent", "important"); };
      poe(h); while(q++<3 && Math.abs(alt(tot)-alvo)>0.2){ h += alvo-alt(tot); poe(h); } }
    sc.style.scrollPaddingTop = cab+"px"; sc.style.scrollPaddingBottom = faixa+"px"; }); };  var roLin = useRef(null);
  var sigLin = useRef("");   // 17/12/2026 (celular quente): o encaixe mede e mexe na altura das linhas; antes rodava a CADA redesenho. Agora só quando muda o número de linhas ou a janela (tamanho: ResizeObserver)
  useEffect(function(){ var sg = window.innerWidth+"x"+window.innerHeight+":"+Array.prototype.map.call(document.querySelectorAll("[data-linhas-inteiras] table"), function(t){ return t.rows.length; }).join(",");
    if(sg!==sigLin.current){ sigLin.current = sg; encaixaLinhas(); } if(typeof ResizeObserver==="undefined") return; if(!roLin.current) roLin.current = new ResizeObserver(function(){ setTimeout(encaixaLinhas, 0); }); document.querySelectorAll("[data-linhas-inteiras], [data-linhas-inteiras] table, [data-direcionar-raiz]").forEach(function(el){ roLin.current.observe(el); }); });
  useEffect(function(){ window.addEventListener("resize", encaixaLinhas); return function(){ window.removeEventListener("resize", encaixaLinhas); if(roLin.current) roLin.current.disconnect(); }; }, []);
  // Cruza TODOS os pagamentos pendentes com as baixas da DevMaster e confirma sozinho só o vínculo inequívoco em conta da empresa (regra em domain/conciliar-devmaster.js).
  // Grava pela operação oficial (FIN_ETAPA + FIN_LINHA), com a origem e a referência da baixa na própria parte. Repetir não duplica.
  var conciliarPend = function(){ if(conc && conc.rodando) return; setConc({rodando:true});
    var lerDm = function(tab, campos, ordem, filtro, ate){ var todas = [], pg = 1;
      var prox = function(){ return chamar("GET", "/devmaster2/"+tab+"?registros=500&pagina="+pg+"&campos="+campos+"&ordem="+encodeURIComponent(ordem)+"&filtro="+encodeURIComponent(JSON.stringify(filtro))).then(function(r){ var it = (r && r.itens) || []; todas = todas.concat(it); pg++;
        return it.length<500 || pg>120 || (ate && ate(it[it.length-1])) ? todas : prox(); }); };
      return prox(); };
    var pend = (s.lancFin||[]).map(derivaConf).filter(function(x){ return x && !x.conferido && !x.demo; }), d0 = new Date(Date.now()-120*864e5).toISOString().slice(0, 10);
    var limpaN = function(n){ return String(n||"").toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z ]/g, " ").replace(/\s+/g, " ").trim(); };
    Promise.all([lerDm("dmabf", "abf_codigo,abf_tipo,abf_tipodoc,abf_prefixo,abf_numero,abf_clifor,abf_datapgto,abf_valor,abf_numerario,abf_estornado", "abf_codigo desc", {abf_tipo:"E"}, function(u){ return u && String(u.abf_datapgto||"").slice(0, 10)<d0; }),
      lerDm("dmaam", "aam_codigo,aam_nome", "aam_codigo", {}, null)]).then(function(r){
      var porNome = {}; r[1].forEach(function(x){ var k = limpaN(x.aam_nome); (porNome[k] = porNome[k] || []).push(x.aam_codigo); });
      var acs = {}; (s.acertosConsignado||[]).forEach(function(a){ if(a && a.revCod){ acs[a.id] = a.revCod; if(a.kitId) acs["k"+a.kitId] = a.revCod; } });
      var codDe = function(x){ var m = x.internoId && String(x.internoId).match(/RD(\d+)/); if(m) return ("000000"+m[1]).slice(-6);
        var cd = acs[x.repAcertoId] || acs["k"+x.pedidoRep]; if(cd) return ("000000"+String(cd).replace(/\D/g, "")).slice(-6);
        var u = porNome[limpaN(x.nome)]; return u && u.length===1 ? u[0] : ""; };   // nome só serve para achar o CÓDIGO (nome inteiro e único no cadastro); o vínculo é por código, conta e valor
      var res = conciliar(s.lancFin, r[0], codDe), agora = Date.now(), n = 0, v = 0;
      res.seguros.forEach(function(sg){ var lf = (s.lancFin||[]).find(function(x){ return x.id===sg.lf; });
        acoesDaConciliacao(sg, lf, agora).forEach(function(a){ c.d(a); if(a.type==="FIN_LINHA"){ n += sg.partes.filter(function(p){ return p.i===a.i; }).length; v += sg.partes.filter(function(p){ return p.i===a.i; }).reduce(function(t, p){ return t+p.c; }, 0); } }); });
      var mot = {}; res.pendentes.forEach(function(p){ mot[p.motivo] = (mot[p.motivo]||0)+1; });
      setConc({ok:n, valor:v/100, pend:res.pendentes.length, lancs:pend.length, motivos:Object.keys(mot).sort(function(a, b){ return mot[b]-mot[a]; }).map(function(k){ return mot[k]+" · "+k; })});
    }).catch(function(er){ setConc({erro:(er && er.message) || "Não consegui ler a DevMaster."}); }); };
  var barraConc = !c.edita || c.exemplo ? null : e("div",{className:"flex items-center gap-2 whitespace-nowrap"},   // 07/12/2026 (Marcus): sem linha própria; fica no título do bloco Direcionar pagamento
    e("button",{type:"button", disabled:!!(conc && conc.rodando), onClick:conciliarPend, title:"Cruza todos os pagamentos pendentes com as baixas da DevMaster e confirma os de conta da empresa com vínculo seguro", className:"h-[18px] whitespace-nowrap rounded border border-[#B8862B] px-2 text-[10px] font-semibold leading-none hover:bg-[#B8862B]/30 disabled:opacity-60"}, conc && conc.rodando ? "Conciliando…" : "Conciliar pendências"),
    conc && conc.erro ? e("span",{style:{color:"var(--negativo)"}}, conc.erro) : null,
    conc && conc.ok!=null ? e("span",{title:conc.motivos.join(" | ")}, (conc.ok===0 ? "Nenhuma baixa nova" : conc.ok+(conc.ok===1 ? " pagamento confirmado" : " pagamentos confirmados")+" · "+BKC(conc.valor))+" · "+conc.pend+" seguem pendentes"+(conc.motivos.length ? " ("+conc.motivos.slice(0, 3).join("; ")+")" : "")) : null);
  var srt = useState(""), rejTxt = srt[0], setRejTxt = srt[1];   // motivo da rejeição, texto livre e obrigatório (Marcus, 05/12/2026)
  var sgp = useState({}), grpAb = sgp[0], setGrpAb = sgp[1];   // Pix agrupado aberto (composição visível): id do grupo (05/12/2026)
  var sun = useState(null), uniAb = sun[0], setUniAb = sun[1];
  var srt = useState(""), retAb = srt[0], setRetAb = srt[1], srm = useState(""), retTxt = srm[0], setRetTxt = srm[1];   // 07/12/2026: confirmação de Retirar comprovante
  var sev = useState(null), edValor = sev[0], setEdValor = sev[1], souMarcus = ehMarcus({pessoaId:pessoaDaConta()}), souEditor = podeEditarAcerto({pessoaId:pessoaDaConta()}), sea = useState("")   /* 19/12/2026 (Marcus): Editar acerto também para Nickolas, Lucas, Nayale, Anamaria, Bruna e Ana Beatriz (por id oficial, domain/permissao-editar-acerto.js); as outras ações só do Marcus seguem em souMarcus */, edAc = sea[0], setEdAc = sea[1], spe = useState({todas:souEditor, conferencia:souEditor}), permEd = spe[0], setPermEd = spe[1];   // edAc (08/12/2026) = id do acerto aberto no Editar acerto   // 05/12/2026: Editar pagamento (valor) só na conta do Marcus Hess; o servidor confere de novo
  useEffect(function(){ if(!uniAb) return; var esc = function(ev){ if(ev.key==="Escape") setUniAb(null); }; window.addEventListener("keydown", esc); return function(){ window.removeEventListener("keydown", esc); }; }, [uniAb]);   // Unificar aberto: {ids:{idDoPedido:true}} (Marcus, 05/12/2026)
  var srj = useState(""), rejAb = srj[0], setRejAb = srj[1];   // Rejeitar aberto numa linha (dois cliques): id do pedido (Marcus, 05/12/2026)
  var lts = useState({}), leit = lts[0], setLeit = lts[1], ias = useState(false), iaLigada = ias[0], setIaLigada = ias[1], lds = useState(""), lendo = lds[0], setLendo = lds[1], fs0 = useState({}), fes = fs0[0], setFes = fs0[1], hs0 = useState([]), hom = hs0[0], setHom = hs0[1];   // leituras de comprovante já feitas (cache do servidor), IA ligada?, arquivo em leitura
  var vcs = useState(null), verComp = vcs[0], setVerComp = vcs[1]; var sIE = useState({}), imgErro = sIE[0], setImgErro = sIE[1];   // 06/12/2026: comprovante que não abre como imagem (PDF salvo sem .pdf no nome) abre no leitor de PDF
     // comprovante aberto para conferir (Marcus, 12/11/2026: a conferência fica no Direcionar)
  // 02/12/2026: destino novo (H&O, prestadores, fornecedores sem destino) só é criado depois que fornecedores, saldos, fila, destinos e família chegaram do banco; antes a tela criava em cima dos dados de exemplo do código e depois não criava mais
  var podeCriar = !carregandoDados && ["cp", "ff"].every(function(k){ return estadoModulo(k).pronto; });
  // H&O também recebe Pix (Marcus, 26/10/2026): cria o destino uma vez, se ainda não existir (o estado vem do servidor e não passa pela migração)
  var semHO = podeCriar && c.edita && !cp.destinos.some(function(d){ return d.cnpjId==="HO"; });
  useEffect(function(){ if(semHO) c.d({type:"CP", op:"destino_add", nome:"CNPJ H&O · H&O Apps", tipo:"CNPJ", cnpjId:"HO"}); }, [semHO]);   // eslint-disable-line react-hooks/exhaustive-deps
  // prestadores da família com dívida em aberto viram destino (18/11/2026)
  var semPrestFam = podeCriar && c.edita && s.ff && (s.ff.prest||[]).some(function(pr){ if(!pr.ativo || !(s.ff.dividas||[]).some(function(y){ return y.prestId===pr.id && y.valor>0; })) return false; return !destinoDoPrestFam(cp, pr).pronto; });   // 15/12/2026: a mesma regra de quem cria (vínculo guardado antes do nome)
  useEffect(function(){ if(semPrestFam) c.d({type:"CP", op:"destinos_prest"}); }, [semPrestFam]);   // eslint-disable-line react-hooks/exhaustive-deps
  var limAlto = dp.limiteAlto || LIMITE_ALTO_PADRAO;
  // valor alto passa na frente da fila; depois, o mais antigo (24/10/2026)
  var fila = dp.pix.filter(function(x){ return x.status==="fila" && !/^pexemplo/.test(x.pid || "") && (orig==="todos" || x.origem===orig); }).sort(function(a, b){ var ra = a.origem==="rep", rb = b.origem==="rep"; if(ra!==rb) return ra ? -1 : 1; var ha = a.valor>=limAlto, hb = b.valor>=limAlto; if(ha!==hb) return ha ? -1 : 1; return a.recebidoEm-b.recebidoEm; });   // representante sempre na frente (Marcus, 04/11/2026)
  var feitos = dp.pix.filter(function(x){ return x.status==="direcionado"; }).sort(function(a, b){ return (b.confirmadoEm||0)-(a.confirmadoEm||0); });
  var todosFila = dp.pix.filter(function(x){ return x.status==="fila" && !/^pexemplo/.test(x.pid || ""); });   // demonstração (botão "Abrir acerto já preenchido") fica guardada, mas fora da fila e dos totais (Marcus, 28/11/2026)
  // AUTOMÁTICOS (Lucas, 24/11/2026): o que o sistema resolveu sozinho e o que o Financeiro lançou direto não passa pela fila. Marcus, 05/12/2026: entram nos quatro blocos como acerto já direcionado, para conferir no mesmo lugar (a tabela Solicitações saiu).
  var cobertosA = {}; dp.pix.forEach(function(x){ if(x.status!=="fila" && x.status!=="direcionado") return;
    if(x.internoId){ if(Array.isArray(x.linhas)) x.linhas.forEach(function(i){ cobertosA[x.internoId+"#"+i] = 1; }); else cobertosA[x.internoId+"#*"] = 1; }
    if(x.pid) cobertosA["pid#"+x.pid] = 1; });
  // VENDA DO ACERTO AUTOMÁTICO (Marcus, 06/12/2026): o item automático nascia com venda zero. Agora vem do vínculo que já existe: a venda gravada no lançamento (vendaAcerto),
  // o acerto da representante (repAcertoId) ou o pedido do mesmo kit ou atendimento (em qualquer situação). Sem vínculo fica "—": nunca se inventa venda.
  var acPorIdA = {}; (s.acertosConsignado||[]).forEach(function(a){ if(a && a.id) acPorIdA[a.id] = a; });
  var pedKitA = {}, pedIntA = {}; dp.pix.forEach(function(x){ if(!(x.vendas>0) || x.status==="cancelado") return; if(x.kitId) pedKitA[x.kitId] = x; if(x.internoId) pedIntA[x.internoId] = x; });
  var vendaAuto = function(lf){ var v = lf.vendaAcerto; if(v && v.vendas>0) return v; var ac = lf.repAcertoId ? acPorIdA[lf.repAcertoId] : null;
    if(ac && ac.vendaBruta>0) return {vendas:Number(ac.vendaBruta), aPagar:r2((ac.pagamentos||[]).reduce(function(t, p){ return t+(Number(p.valor)||0); }, 0))};
    var pd = (lf.pedidoRep && pedKitA[String(lf.pedidoRep)]) || (ac && ac.kitId && pedKitA[ac.kitId]) || (lf.internoId && pedIntA[lf.internoId]) || null; return pd ? {vendas:pd.vendas, aPagar:pd.aPagar||0} : {vendas:0, aPagar:0}; };
  // ACERTO COM DOIS LANÇAMENTOS (Marcus, 07/12/2026, caso Diovana): o LFR_AC… pode trazer pagamentos que o pedido do kit (LFR_P…) não tem (links pagos no acerto).
  // Sai só o que já está no pedido (mesmo pid, ou mesma forma e valor); o resto aparece no mesmo atendimento. espelhoDe (regularização em lote) continua escondido inteiro.
  var puDoKitA = {}; (s.lancFin||[]).forEach(function(l){ if(l && l.pedidoRep && !l.cancelado) puDoKitA[l.pedidoRep] = l; });
  var jaNoPedido = function(lf){ var ac = !lf.pedidoRep && lf.repAcertoId ? acPorIdA[lf.repAcertoId] : null, pu = ac && ac.kitId ? puDoKitA[ac.kitId] : null, usados = {};
    if(!pu || pu.id===lf.id) return function(){ return false; };
    return function(q){ var j = (pu.linhas||[]).findIndex(function(x, i){ return !usados[i] && x && x.tipo==="pagamento" && ((q.pid && x.pid===q.pid) || (x.forma===q.forma && Math.abs((Number(x.valor)||0)-(Number(q.valor)||0))<0.01)); }); if(j>=0){ usados[j] = 1; return true; } return false; }; };
  var autoPed = []; (s.lancFin||[]).map(derivaConf).forEach(function(lf){ if(!lf || lf.cancelado || lf.origem==="func" || !Array.isArray(lf.linhas) || (lf.internoId && cobertosA[lf.internoId+"#*"])) return;
    var noPed = jaNoPedido(lf), ls = lf.linhas.filter(function(q, i){ return q && q.tipo==="pagamento" && !q.isento && contasDefinidas(q) && !(lf.internoId && cobertosA[lf.internoId+"#"+i]) && !(q.pid && cobertosA["pid#"+q.pid]) && !noPed(q); });
    if(!ls.length) return;
    var ord = [], cts = []; ls.forEach(function(q){ var f = FORMA_LABEL[q.forma] || q.forma || "Pix"; if(ord.indexOf(f)<0) ord.push(f); (q.partes||[]).forEach(function(p){ if(p.descricao) cts.push(nomeMaquininha(p.descricao) || nomePropio(contaSemRepetir(String(p.descricao).replace(/\s*-\s*/g, " · ")))); }); });   // 08/12/2026 (Marcus): "GETNET - P" vira Getnet · Pontual, nunca "GETNET · P"
    var tot = r2(ls.reduce(function(t0, q){ return t0+(Number(q.valor)||0); }, 0)), ts0 = lf.enviadoTs || 0;
    autoPed.push({id:"AUTO_"+lf.id, auto:true, lf:lf, ls:ls, internoId:lf.internoId, origem:lf.origem || "interno", status:"direcionado", quem:lf.nome || "", revendedora:lf.nome || "", atendente:(lf.origem==="rep" ? "" : (lf.por || "")), repOrigem:(lf.origem==="rep" ? (lf.por || "") : ""), vendas:vendaAuto(lf).vendas, aPagar:vendaAuto(lf).aPagar, pagos:[], valor:tot, divisoes:[], partes:[], recebimentos:[], isencoes:[], recebidoEm:ts0, confirmadoEm:ts0,
      formaTxt:ord.join(" + ") || "Pix", contasTxt:cts.filter(function(v, i){ return cts.indexOf(v)===i; }).join(" + ") || "—", quemDir:ls.every(function(q){ return q.auto; }) ? "Automático" : "Controle de pagamentos"}); });
  var sel = dpPreviaAuto(dp.pix.filter(function(x){ return x.id===selId && x.status==="fila"; })[0]) || dp.pix.filter(function(x){ return x.id===selId && x.status==="direcionado" && !/^pexemplo/.test(x.pid || ""); })[0] || (c.exemplo ? dp.pix.filter(function(x){ return x.exemplo && x.status==="direcionado"; })[0] : null) || autoPed.filter(function(x){ return x.id===selId; })[0] || null;   // modo ?exemplo=: o acerto já direcionado também abre na tela, só para ver as linhas juntas
  // UMA LINHA POR ACERTO (Marcus, 28/11/2026): pagamentos do mesmo acerto (representante: kitId; interno: o próprio pedido) ficam juntos; o vínculo é o kitId, nunca nome, valor ou hora
  // 05/12/2026 (Marcus): UMA LINHA POR ACERTO nos quatro blocos. Chave = identificador real do acerto + origem (nunca o nome): representante = kit (K); interno = internoId (I); o pagamento automático
  // (lançamento) usa o kit ou o internoId do próprio lançamento. Só sobra o id do pedido quando não há vínculo.
  var kitDoAcerto = {}; (s.acertosConsignado||[]).forEach(function(a){ if(a && a.id && a.kitId) kitDoAcerto[a.id] = a.kitId; });
  var kitDe = function(x){ if(x.origem==="rep" && x.kitId) return x.kitId; var l = x.auto && x.lf; return l ? (l.pedidoRep || kitDoAcerto[l.repAcertoId] || "") : ""; };
  var chaveDe = function(x){ var k = kitDe(x); if(k) return "K"+k; var i = x.internoId || (x.auto && x.lf && x.lf.internoId); return i ? "I"+i : x.id; };
  // lançamento automático criado do acerto (LFR_AC…) marcado como espelho do pedido (LFR_P…): é a mesma cobrança vista duas vezes. Não entra na soma; o registro financeiro fica como está.
  // O AC sem a marca já chega aqui só com os pagamentos que o pedido do kit não tem (jaNoPedido, 07/12/2026).
  var repetidoAuto = function(x){ var l = x.auto && x.lf; return !!(l && l.espelhoDe); };
  var grupos = []; var gPorChave = {};
  fila.forEach(function(x){ var ch = chaveDe(x), g = gPorChave[ch];
    if(!g){ g = {chave:ch, itens:[], valor:0, recebidoEm:x.recebidoEm}; gPorChave[ch] = g; grupos.push(g); }
    g.itens.push(x); g.valor = r2(g.valor + x.valor); if(x.recebidoEm<g.recebidoEm) g.recebidoEm = x.recebidoEm; });
  grupos.sort(function(a, b){ var ra = a.itens[0].origem==="rep", rb = b.itens[0].origem==="rep"; if(ra!==rb) return ra ? -1 : 1; var ha = a.valor>=limAlto, hb = b.valor>=limAlto; if(ha!==hb) return ha ? -1 : 1; return a.recebidoEm-b.recebidoEm; });
  grupos.forEach(function(g){ g.itens.sort(function(a, b){ return a.recebidoEm-b.recebidoEm; }); });
  // 30/11/2026 (Marcus): a fila não tem lote nem botão de encaminhar; o encaminhamento dos acertos antigos será combinado à parte (a ação "encaminhar" do estado continua pronta)
  // 30/11/2026: o acerto aberto em cima mostra TODOS os pagamentos dele (já direcionados e os que ainda esperam); a fila tem uma linha só por acerto
  var irmaosTopo = function(a){ var k = chaveDe(a), ex = /^pexemplo/.test(a.pid || ""); return dp.pix.concat(autoPed).filter(function(y){ return y.id!==a.id && (y.status==="fila" || y.status==="direcionado") && !repetidoAuto(y) && chaveDe(y)===k && /^pexemplo/.test(y.pid || "")===ex; }).sort(function(x, y){ return x.recebidoEm-y.recebidoEm; }); };
  var irmaosDe = function(a){ return a.origem==="rep" && a.kitId ? dp.pix.filter(function(y){ return y.id!==a.id && y.origem==="rep" && y.kitId===a.kitId && (y.status==="fila" || y.status==="direcionado") && !/^pexemplo/.test(y.pid || "") === !/^pexemplo/.test(a.pid || ""); }).sort(function(x, y){ return x.recebidoEm-y.recebidoEm; }) : []; };   // outros pagamentos do MESMO acerto (kitId): já direcionados e os que ainda esperam; encaminhados ao Agendamento saem
  var irmaosSel = sel ? fila.filter(function(y){ return y.id!==sel.id && chaveDe(y)===chaveDe(sel); }) : [];
  // DIRECIONADOR (Marcus, 07/12/2026): um funcionário por vez em cada acerto. A trava é do SERVIDOR (POST/GET /api/pagamentos/direcionador, src/server/direcionador.js), lida por todos os computadores.
  // Quem abre o acerto pega a vez e renova a cada 15 s; trocar de acerto, sair da tela ou fechar a aba solta. Navegador fechado ou sem conexão: a vez vence sozinha em 45 s.
  // Com a vez de outra pessoa, o acerto fica só para ver: nenhuma alteração nem envio (c.edita = false). Quem não edita o Direcionar só lê quem está com o acerto.
  // 08/12/2026 (Marcus: "quando um abrir ter um botão, direcionar esse pagamento, dai ele fica com outra cor ali, quem clicar antes clicou"): ABRIR o acerto só mostra; a vez é pega no botão "Direcionar" do Resumo.
  // Sem a vez, o acerto fica só para ver. As quatro tabelas pintam de âmbar o acerto que outra pessoa está direcionando (nome na dica) e marcam com borda dourada o seu.
  // EDITAR ACERTO, QUEM PODE (Marcus, 20/12/2026): o servidor diz o que esta conta pode. todas = lista individual (qualquer etapa); conferencia = equipe do setor Financeiro (só na Conferência). Uma leitura ao abrir a tela; o salvar confere de novo.
  useEffect(function(){ var vivo = true; chamar("GET", "/pagamentos/editar-acerto").then(function(r){ if(vivo && r) setPermEd({todas:!!r.todas, conferencia:!!r.conferencia}); }, function(){}); return function(){ vivo = false; }; }, []);
  var trId = sel && !c.exemplo ? chaveDe(sel) : "", editaBase = !!c.edita;
  var sTr = useState(null), trava = sTr[0], setTrava = sTr[1];
  var sQr = useState(""), quero = sQr[0], setQuero = sQr[1], pegou = !!trId && editaBase && quero===trId;
  var sTL = useState({}), travasLista = sTL[0], setTravasLista = sTL[1], idsTravas = useState({v:[]})[0];   // idsTravas.v = acertos das quatro tabelas (preenchido mais abaixo, no render)
  useEffect(function(){ if(!pegou){ setTrava(null); return; } var vivo = true;
    var vez = function(){ if(!abaVisivel()) return; chamar("POST", "/pagamentos/direcionador", {acao:"pegar", id:trId}).then(function(r){ if(!vivo) return; var ok = !!(r && r.ok), por = (r && r.por) || "Outro funcionário";
        setTrava({id:trId, ok:ok, por:por}); setTravasLista(function(m){ var n = Object.assign({}, m); n[trId] = {por:por, minha:ok}; return n; }); if(!ok) setQuero(""); }, function(){}); };   // outra pessoa clicou antes: volta a só ver
    var solta = function(){ try { var h = {"content-type":"application/json"}; if(token()) h.authorization = "Bearer "+token(); fetch(apiBase()+"/pagamentos/direcionador", {method:"POST", keepalive:true, headers:h, body:JSON.stringify({acao:"soltar", id:trId})}).catch(function(){}); } catch(x){ /* fechou a aba: a vez vence sozinha */ } };
    vez(); var t = setInterval(vez, 15000);   // performance-ok: pedido do Marcus (07/12/2026); uma chamada pequena a cada 15 s só com a vez pega e a aba visível; sem isso a vez de quem fechou o navegador não venceria
    window.addEventListener("pagehide", solta); document.addEventListener("visibilitychange", vez);   // 20/12/2026: voltou para a aba = renova na hora (a vez não pode faltar no Salvar do Editar acerto)
    return function(){ vivo = false; clearInterval(t); window.removeEventListener("pagehide", solta); document.removeEventListener("visibilitychange", vez); solta(); setTravasLista(function(m){ if(!m[trId] || !m[trId].minha) return m; var n = Object.assign({}, m); delete n[trId]; return n; }); }; }, [trId, pegou]);
  useEffect(function(){ var vivo = true, ler = function(){ if(!abaVisivel() || !idsTravas.v.length) return;
      chamar("GET", "/pagamentos/direcionador?ids="+encodeURIComponent(idsTravas.v.slice(0, 200).join(","))).then(function(r){ if(vivo && r && r.travas){ var nv = JSON.stringify(r.travas); setTravasLista(function(m){ return JSON.stringify(m)===nv ? m : r.travas; }); } }, function(){}); };   // 17/12/2026: igual ao que já está = não redesenha
    var t0 = setTimeout(ler, 300), t = setInterval(ler, 5000);   // performance-ok: pedido do Marcus (08/12/2026); uma leitura pequena a cada 5 s (só quem está com cada acerto), com o Direcionar aberto e a aba visível; não para com campo em edição
    return function(){ vivo = false; clearTimeout(t0); clearInterval(t); }; }, []);
  var tl = trId ? travasLista[trId] : null;
  useEffect(function(){ if(quero && quero!==trId) setQuero(""); }, [trId]);   // trocou de acerto: a vez do anterior foi solta; voltar a ele pede o botão de novo
  var tlMinha = !!(tl && tl.minha);
  useEffect(function(){ if(trId && editaBase && tlMinha && quero!==trId) setQuero(trId); }, [trId, editaBase, tlMinha]);   // a vez ainda é sua (ex.: recarregou a página): continua com ela
  var travaAqui = !trId ? null : pegou && trava && trava.id===trId ? trava : tl ? {ok:!!tl.minha && pegou, por:tl.por, minha:!!tl.minha} : {livre:true};
  var travaOutro = !!(travaAqui && !travaAqui.livre && !travaAqui.ok && !travaAqui.minha), semVez = !!trId && editaBase && !(travaAqui && travaAqui.ok);
  var souConfirma = souMarcus || (podeConfirmarPagamento({pessoaId:pessoaDaConta()}) && !!trId && !semVez);   // 29/12/2026 (Marcus): a equipe autorizada confirma, mas só o acerto que assumiu (o servidor confere a vez e carimba quem, quando e a origem); reabrir, isentar, excluir e corrigir valor seguem só do Marcus
  if(semVez && c.edita) c = Object.assign({}, c, {edita:false});
  var direcionadorTxt = !travaAqui || travaAqui.livre ? "Disponível" : travaAqui.por || "Outro funcionário";
  var pegarVez = function(){ if(!trId) return; setQuero(trId); recarregarModulos(["pag"]); };
  var ehDemoPix = function(x){ return /^pexemplo/.test(x.pid || ""); };   // pedido criado pelo botão "Abrir acerto já preenchido" (demonstração), não por uma revendedora real
  var hojeDir = r2(feitos.filter(function(x){ return (x.confirmadoEm||0) > new Date().setHours(0, 0, 0, 0); }).reduce(function(t, x){ return t+x.valor; }, 0));
  var destinoDe = function(id){ return cp.destinos.filter(function(d){ return d.id===id; })[0] || {nome:"(removido)", tipo:"CNPJ"}; };
  var escritaDm = function(d){ var nu = numerarioDoDestino(d); if(nu) return nu.nome; return d && d.tipo==="FORNECEDOR" && /^Pontual/i.test(d.nome || "") ? "PIX - BANHO" : ""; };   // como a DevMaster escreve este destino (a forma PIX - BANHO baixa em CAIXA PIX PONTUAL): a funcionária precisa dessa palavra para lançar o acerto lá
  // 30/11/2026 (Marcus): a opção do fornecedor diz FORNECEDOR · FAVORECIDO · FORMA da DevMaster (campo próprio); sem chave Pix cadastrada, avisa o Financeiro antes de confirmar
  var comDica = function(txt, d){ var w = escritaDm(d), ch = d && d.tipo==="FORNECEDOR" ? (chavesDoDestino(s, d)[0] || null) : null, fav = ch && ch.fav ? " · favorecido "+ch.fav : (d && d.tipo==="FORNECEDOR" && !/^Pontual/i.test(d.nome||"") && !ch ? " · sem chave Pix cadastrada" : ""); return txt; };   // 01/12/2026 (Marcus): o seletor mostra só o nome curto cadastrado (ex.: Sorelly · Pontual); favorecido, chave Pix e forma DevMaster seguem no cadastro e vão no envio e no lançamento, fora do rótulo   // 30/11/2026: "Pontual" é o fornecedor; "Pix - Banho" é só a forma de pagamento da DevMaster, não outro fornecedor
  var optDest = [["", "Escolha para quem enviar"]]; Object.keys(TIPOS_DESTINO).forEach(function(t){ cp.destinos.filter(function(d){ return d.ativo && d.tipo===t; }).forEach(function(d){ optDest.push([d.id, comDica(rotuloDestino(d, ""), d)]); }); });
  // fornecedores: o que FALTA para fechar o mês atual e a data limite (planilha, aba RESUMO MÊS; Marcus 24/10/2026). Clicar adiciona o fornecedor como destino.
  var limForn = limiteFornecedor();   // vencidos + até hoje+15 dias (inclusive)
  var fornAbertos = fornecedoresDoMesPf(s.pf, cp, false, DIAS_FORN).map(function(f){ return {id:f.id, nome:f.nome, total:f.saldo, dMin:f.ate, obs:f.obs, destinoId:f.destinoId}; });
  // TODO fornecedor com conta em aberto aparece na lista "Fornecedor" da conta (Lucas, 18/11/2026): quem ainda não tem destino (ex.: Madalosso, Ello Print) ganha o destino uma vez, com o nome do cadastro
  // e o PRESTADOR de serviço com conta em aberto no Lançamento de pagamentos também (Lucas, 18/11/2026: a Dávila, R$ 520,00, não aparecia para direcionar)
  var prestAbertos = prestadoresAbertosPf(s.pf, cp);
  var adiant = adiantaveisPf(s.pf, cp, limForn);   // Adiantar próximo mês (Lucas, 30/11/2026): datas de pagamento depois de hoje+15 dias, até o fim do mês seguinte
  // PRODUÇÃO EXTERNA (Marcus, 25/11/2026: "tem valor a Leci e a Dávila a pagar, sempre integrado"): o que falta pagar de cada uma (Produção > Pagamento por produção) aparece aqui com a quinta-feira do pagamento
  var prodRows = (function(){
    if(!s.pr) return [];
    var porNome = {}, sa = function(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim(); };
    // 20/12/2026 (Marcus): a entrega lançada já é obrigação e o reconhecimento (Produção > rotina automática) a leva ao Financeiro, onde aparece na linha da pessoa no ciclo (prestadoresProducaoPf).
    // Aqui só sobra a entrega que AINDA não foi reconhecida (rotina não rodou ainda); depois de reconhecida ela some desta lista e nunca soma duas vezes.
    situacaoDoReconhecimento(s.pr, s.pf).acoes.forEach(function(q){ var nq = pessoaDaProducao(q.pessoa), x = porNome[nq] || (porNome[nq] = {valor:0, ate:""}); x.valor = r2(x.valor+q.total); if(!x.ate || q.venc<x.ate) x.ate = q.venc; });
    return Object.keys(porNome).map(function(n){
      // 01/12/2026 (Marcus): o primeiro nome só vale se um nome couber dentro do outro (Michele = Michele Brito). Sobrenome diferente é OUTRA pessoa: Amanda de Oliveira saía com o nome e o destino da Amanda de Miranda.
      var pri = sa(n).split(" ")[0], dentro = function(x, y){ return x.every(function(t){ return y.indexOf(t)>=0; }); }, mesmaPessoa = function(nm){ var a0 = sa(nm).split(" "), b0 = sa(n).split(" "); return sa(nm)===sa(n) || (a0[0]===pri && (dentro(a0, b0) || dentro(b0, a0))); };
      var pfsP = (s.pf && s.pf.fornecedores || []).filter(function(f0){ return ehProdPecas(f0) && mesmaPessoa(f0.nome); }), d = cp.destinos.filter(function(z){ return z.ativo && z.tipo==="PRESTADOR" && mesmaPessoa(z.nome); })[0];
      // 11/12/2026 (rodada 1 dos cadastros): pessoa da produção em casa com ligação gravada (pr.pessoasCasa) usa o destino e o prestador pelo CÓDIGO; o nome só vale para quem ainda não tem ligação
      var pcR = pessoaCasa(s.pr, n), dR = pcR && pcR.destinoId ? cp.destinos.filter(function(z){ return z.id===pcR.destinoId && z.ativo; })[0] : null, fR = pcR && pcR.fornId!=="" && pcR.fornId!=null ? (s.pf && s.pf.fornecedores || []).filter(function(f0){ return String(f0.id)===String(pcR.fornId); })[0] : null;
      if(dR) d = dR; if(fR) pfsP = [fR];
      return {id:"pr-"+n, nome:(pfsP[0] || {nome:n}).nome+SUF_PROD_PECAS, nomePainel:nomeCurtoPessoa((pfsP[0] || {nome:n}).nome), nomeCompleto:(pfsP[0] || {nome:n}).nome, tipoPainel:"Produção Casa", aPagar:porNome[n].valor, pago:0, saldo:porNome[n].valor, ate:porNome[n].ate, obs:"", destinoId:d ? d.id : "", pontual:false};
    });
  })();
  fornAbertos = fornAbertos.concat(prodRows.map(function(f){ return {id:f.id, nome:f.nome, total:f.saldo, dMin:f.ate, obs:f.obs, destinoId:f.destinoId}; })).filter(function(f){ return !f.dMin || f.dMin<=limForn; });
  var semDestino = podeCriar && c.edita ? fornAbertos.filter(function(f){ return !f.destinoId && String(f.id).indexOf("pr-")!==0; }).map(function(f){ return ["FORNECEDOR", String(f.nome).replace(/ \d{2}\/\d{2} à \d{2}\/\d{2}$/, "")]; })
    .concat(prestAbertos.filter(function(f){ return !f.destinoId; }).map(function(f){ return [f.representante ? "REPRESENTANTE" : "PRESTADOR", f.nome]; }))
    .concat(adiant.filter(function(f){ return !f.destinoId; }).map(function(f){ return f.prestador ? [f.representante ? "REPRESENTANTE" : "PRESTADOR", f.nome] : ["FORNECEDOR", String(f.nome).replace(/ \d{2}\/\d{2} à \d{2}\/\d{2}$/, "")]; }))
    .filter(function(x, i, a){ return x[1] && a.findIndex(function(y){ return y[1]===x[1]; })===i && !DEST_CRIADOS[x[1]]; }) : [];
  // 08/12/2026 (Marcus): representante de Negociações sem destino ganha destino REPRESENTANTE com o numerário único da DevMaster (RP · Pix Representantes), nunca PRESTADOR sem numerário
  useEffect(function(){ semDestino.forEach(function(x){ DEST_CRIADOS[x[1]] = true; c.d(Object.assign({type:"CP", op:"destino_add", nome:x[1], tipo:x[0]}, x[0]==="REPRESENTANTE" ? {numerario:NUMERARIO_REP.codigo, numerarioNome:"Pix Representantes"} : null)); }); }, [semDestino.map(function(x){ return x[1]; }).join("|")]);   // eslint-disable-line react-hooks/exhaustive-deps
  // 02/12/2026: pedido repetido de um já direcionado sai da fila com histórico (só depois da carga completa, para não agir sobre dados velhos)
  useEffect(function(){ if(!carregandoDados && c.edita && !c.exemplo && duplicadosNaFila(dp).length) c.d({type:"DP", op:"dup_fila", por:c.por}); }, [carregandoDados, c.edita, dp.pix]);   // eslint-disable-line react-hooks/exhaustive-deps
  var totalFalta = r2(fornAbertos.reduce(function(tt, f){ return tt+f.total; }, 0));
  var lfSel = sel && sel.internoId ? (s.lancFin||[]).filter(function(x){ return x.internoId===sel.internoId; })[0] : null;   // pedido antigo, sem a marca: a diferença do brinde se reconhece pela linha do lançamento (Marcus, 16/11/2026)
  var partesBase = (sel && sel.status!=="direcionado" ? partesDe(sel) : []).map(function(z, i){ var ln = lfSel && sel.linhas && lfSel.linhas[sel.linhas[i]]; return z.brinde || (ln && ln.tipo==="brinde") ? Object.assign({}, z, {brinde:true}) : z; });
  // JUNTAR / SEPARAR (Marcus, 02/12/2026): com "Pix juntos", todos os Pix do pedido (acerto + diferença do brinde) viram UMA parte, de valor somado, com uma conta só; ao enviar, a tela devolve uma divisão por parte original (expande)
  var pixAgr = partesBase.filter(function(z){ return z.forma==="pix"; }), podeJuntar = pixAgr.length>1, junto = !!(sel && sel.junto) && podeJuntar;
  var partes = junto ? partesBase.filter(function(z){ return z.forma!=="pix" || z===pixAgr[0]; }).map(function(z){ return z===pixAgr[0] ? {id:z.id, forma:"pix", valor:r2(pixAgr.reduce(function(t, y){ return t+y.valor; }, 0)), brinde:false, junto:true} : z; }) : partesBase, temPix = partes.some(function(z){ return z.forma==="pix"; });
  // JUNTAR NA LINHA (Marcus, 05/12/2026): cada Pix elegível do acerto tem o botão Juntar; ele abre a lista dos OUTROS Pix elegíveis (valor, tipo e conta) e só junta o que a pessoa escolher, depois de confirmar.
  // Elegível = Pix de representante, mesmo acerto, na fila, sem recebimento nem isenção (as mesmas regras do reducer, que ainda confere tudo de novo).
  var elegJ = function(y){ return c.edita && !c.exemplo && y.origem==="rep" && !!y.kitId && y.status==="fila" && (y.forma||"pix")==="pix" && partesDe(y).every(function(z){ return (z.forma||"pix")==="pix"; }) && !vivos(y.recebimentos).length && !vivos(y.isencoes).length; };
  var grupoJ = sel && sel.origem==="rep" && sel.kitId ? [sel].concat(irmaosDe(sel)).filter(elegJ) : [];
  var opcoesJ = function(de){ return grupoJ.filter(function(y){ return y.id!==de.id && y.kitId===de.kitId; }); };
  var contaPixJ = function(y){ if(sel && y.id===sel.id && div.length) return rotuloD(s, destinoDe(div[0].destinoId), div[0].conta||"")+(div.length>1 ? " + "+(div.length-1) : "");
    var np = notaPlano; notaPlano = ""; var pj = planoDe("pix", y.valor, y), sj = pj[0] || null; notaPlano = np; return sj ? rotuloD(s, destinoDe(sj.destinoId), sj.conta||"") : "Escolha a conta"; };
  var juntaPix = function(de, com){ var prin = (de.recebidoEm||0)<=(com.recebidoEm||0) ? de : com, outro = prin===de ? com : de;
    if(!window.confirm("Juntar o Pix de "+BKC(outro.valor)+" ao Pix de "+BKC(prin.valor)+"? Viram um Pix só de "+BKC(r2(prin.valor+outro.valor))+". O histórico fica guardado.")) return;
    c.d({type:"DP", op:"juntar_pedidos", id:prin.id, ids:[outro.id], por:c.por}); setJuntaAb(null); setSelId(prin.id); setErro(""); };
  var BTN_J = "grid h-[22px] place-items-center whitespace-nowrap px-1.5 text-[13px] leading-none ";
  var pagoLinhaOutro = function(y){ var pt = partesDe(y)[0]; if(!pt || !c.edita || c.exemplo) return null;   // "Pago" numa linha de outro Pix do acerto: abre esse Pix e já deixa o recebimento aberto nele
    var tot = r2([sel].concat(irmaosDe(sel)).filter(function(z){ return z.status==="fila"; }).reduce(function(t, z){ return t+saldoPedido(z).saldo; }, 0));
    return e("button",{key:"pg", type:"button", title:"A revendedora já pagou: registra o valor, a data, a conta que recebeu e o comprovante, aqui na linha", onClick:function(){ setSelId(y.id); setErro(""); setRzAb({pk:y.id+"|"+pt.id, valor:tot, data:hojeIsoCp(), comp:null}); }, className:BTN_J+"w-[3rem] hover:bg-white/10"}, "Pago"); };
  var juntarBtn = function(de){ return elegJ(de) && opcoesJ(de).length ? e("button",{key:"jn", type:"button", title:"Juntar este Pix com outro Pix do mesmo acerto: você escolhe com qual", onClick:function(ev){ var rb = ev.currentTarget.getBoundingClientRect(); setJuntaAb({de:de.id, l:rb.left, b:rb.bottom}); }, className:BTN_J+"w-[3.5rem] hover:bg-white/10"}, "Juntar") : null; };
  var painelJuntar = function(de){ if(!juntaAb || juntaAb.de!==de.id) return null; var ops = opcoesJ(de), larg = 400;
    return createPortal(e(Fragment,null, e("div",{className:"fixed inset-0 z-[90]", onClick:function(){ setJuntaAb(null); }}),
      e("div",{role:"dialog", "aria-label":"Juntar com qual pagamento", className:"fixed z-[95] overflow-hidden border-2 border-white/60 bg-[#15213a] text-center text-white shadow-lg", style:{left:Math.max(4, Math.min(juntaAb.l, window.innerWidth-larg-4)), top:juntaAb.b+2, width:larg}, onClick:function(ev){ ev.stopPropagation(); }},
        e("div",{className:"flex min-h-[26px] items-center justify-center border-b border-white/30 bg-[var(--bloco-titulo)] px-2 text-[13px] font-semibold"}, "Juntar o Pix de "+BKC(de.valor)+" com qual pagamento?"),
        e("div",{className:"grid grid-cols-[6rem_4rem_minmax(0,1fr)] border-b border-white/30 bg-[var(--bloco-colunas)] text-[11px] font-semibold"}, ["Valor", "Tipo", "Conta"].map(function(h, k){ return e("span",{key:h, className:"flex min-h-6 items-center justify-center px-1"+(k>0 ? " border-l border-white/30" : "")}, h); })),
        ops.length ? ops.map(function(y){ return e("button",{key:y.id, type:"button", title:"Juntar com este Pix", onClick:function(){ juntaPix(de, y); }, className:"grid w-full grid-cols-[6rem_4rem_minmax(0,1fr)] items-stretch border-b border-white/30 text-[13px] leading-tight last:border-b-0 hover:bg-[#B8862B]"},
          e("span",{className:"flex min-h-[26px] items-center justify-center whitespace-nowrap px-1 tabular-nums"}, BKC(y.valor)), e("span",{className:"flex min-h-[26px] items-center justify-center border-l border-white/30 px-1"}, "Pix"), e("span",{className:"flex min-h-[26px] items-center justify-center whitespace-nowrap border-l border-white/30 px-1"}, contaPixJ(y))); })
        : e("p",{className:"px-3 py-2 text-[13px]"}, "Nenhum outro Pix deste acerto pode ser juntado."))), document.body); };
  var iReal = function(p){ for(var k = 0; k<partesBase.length; k++){ if(partesBase[k].id===p.id) return k; } return -1; };   // posição da parte no pedido, mesmo com os Pix juntos
  var expande = function(l){ if(!junto) return l; var ids = pixAgr.map(function(z){ return z.id; }), fora = l.filter(function(x){ return x.parte!==pixAgr[0].id; }), resto = l.filter(function(x){ return x.parte===pixAgr[0].id; }).map(function(x){ return Object.assign({}, x); });
    pixAgr.forEach(function(z){ var falta = z.valor; while(falta>0.004 && resto.length){ var x = resto[0], v = r2(Math.min(x.valor, falta)); fora.push(Object.assign({}, x, {valor:v, parte:z.id})); falta = r2(falta-v); if(x.valor-v>0.004) x.valor = r2(x.valor-v); else resto.shift(); } }); return ids.length ? fora : l; };
  var junta2 = function(l){ var ids = pixAgr.map(function(z){ return z.id; }), fora = l.filter(function(x){ return ids.indexOf(x.parte)<0; }), mix = [];
    l.filter(function(x){ return ids.indexOf(x.parte)>=0; }).forEach(function(x){ var k = mix.findIndex(function(y){ return y.destinoId===x.destinoId && (y.conta||"")===(x.conta||"") && (y.janela||"")===(x.janela||""); }); if(k>=0) mix[k] = Object.assign({}, mix[k], {valor:r2(mix[k].valor+x.valor)}); else mix.push(Object.assign({}, x, {parte:pixAgr[0].id})); }); return fora.concat(mix); };
  var ctxSug = {pontual:fornAbertos.filter(function(f){ return /^Pontual/.test(f.nome); }), cp:cp, regras:dp.regras, cnpjs:ctxCnpj, contasRep:dp.contasRep||{}, contasRepExtra:dp.contasRepExtra||{}, regrasPx:(s.px && s.px.regras)||[], limiteAlto:dp.limiteAlto||LIMITE_ALTO_PADRAO, cnpjDaRep:function(rep){ return cnpjDaRep(s, rep); }};
  var fazDe = function(forma, valor, ps){ return sugerir(Object.assign({}, ps || sel, {valor:valor, forma:forma}), ctxSug); };
  var notaPlano = "";   // 01/12/2026: texto da sugestão quando o plano não fecha uma conta só (várias contas do CNPJ ou CNPJ indefinido)
  var div = sel ? (drafts[sel.id] || []) : [], restante = sel ? r2(sel.valor-soma(div)) : 0;
  var setDiv = function(l){ var n = Object.assign({}, drafts); n[sel.id] = l; setDrafts(n); setErro(""); };
  var divDe = function(id){ return div.filter(function(x){ return x.parte===id; }); };
  var jaTemComp = !!sel && sel.status==="fila" && !!lfSel && situacaoComprovantes(sel, lfSel).todas;   // 19/12/2026 (Marcus): pagamento que já tem comprovante não pede direcionamento de conta de novo; a conta se identifica na Conferência
  var restDe = function(id){ var p = partes.filter(function(z){ return z.id===id; })[0]; return p && p.forma!=="desconto" && !jaTemComp ? r2(p.valor-soma(divDe(id))) : 0; };   // diferença do brinde em desconto não espera conta (Lucas, 01/12/2026)
  var aDirecionar = r2(partes.reduce(function(t, z){ return t+Math.max(0, restDe(z.id)); }, 0));   // o que ainda espera conta (não é o saldo devedor)
  var setDivDe = function(id, l){ setDiv(div.filter(function(x){ return x.parte!==id; }).concat(l)); };
  var parteDe = function(forma){ var l = partes.filter(function(z){ return z.forma===forma; }); return l.filter(function(z){ return restDe(z.id)>0.004; })[0] || l[0] || null; };
  var parteAlvo = function(pref){ if(pref){ var q = partes.filter(function(z){ return z.id===pref; })[0] || parteDe(pref); if(q) return q; } return partes.filter(function(z){ return restDe(z.id)>0.004; })[0] || partes[0] || null; };
  var restPix = function(){ var q = parteDe("pix"); return q ? restDe(q.id) : 0; };
  var rotuloParte = function(p){ if(p.junto) return "Pix juntos"; if(p.brinde) return "Diferença do brinde"; var mesmas = partes.filter(function(z){ return z.forma===p.forma && !z.brinde; }); return formaLonga(p.forma)+(mesmas.length>1 && p.forma!=="pix" ? " "+(mesmas.indexOf(p)+1) : ""); };
  // 01/12/2026 (Marcus): a forma já vem escolhida no acerto; a tela só mostra o que foi registrado (Pix, Cartão crédito 3x, Débito), sem trocar
  var formaReg = function(p){ var i = iReal(p), ln = lfSel && sel.linhas && i>=0 ? lfSel.linhas[sel.linhas[i]] : null;
    if(p.forma==="desconto") return "Desconto";
    if(p.forma==="maquininha" && ln && ln.forma==="credito") return "Cartão crédito"+(ln.parcelas>1 ? " "+ln.parcelas+"x" : "");   // forma trocada no Direcionar (02/12/2026): a linha do acerto só vale se continua cartão
    if(p.forma==="maquininha" && ln && ln.forma==="debito") return "Cartão débito";
    if(p.forma==="maquininha" && sel.origem==="rep" && sel.obs) return String(sel.obs).split(" · ")[0];
    return formaLonga(p.forma); };
  var addDest = function(destinoId, valor, regra, conta, motivo, pref, extra){ if(!sel) return; var pt = parteAlvo(pref); if(!pt) return; var l = divDe(pt.id), rest = restDe(pt.id), i = l.findIndex(function(x){ return x.destinoId===destinoId && (x.conta||"")===(conta||""); }), v = r2(Math.min(valor==null ? rest : valor, Math.max(rest, 0)));
    if(!(v>0)) return; if(i>=0) l[i] = Object.assign({}, l[i], {valor:r2(l[i].valor+v)}, extra || {}); else l.push(Object.assign({destinoId:destinoId, valor:v, regra:regra||0, conta:conta||"", via:pt.forma, parte:pt.id, motivo:motivo||""}, extra || {})); setDivDe(pt.id, l); };
  // Pix para a conta de um sócio (não prestador) pede a casa: o Direcionar lança na Família sozinho (Marcus, 23/11/2026)
  var ehSocio = function(x){ var d = destinoDe(x.destinoId); return (x.via||"pix")==="pix" && d.tipo==="FAMILIA" && !!d.personaId && !d.prestFamId && !contaDePrestador(s.ff||{}, d.personaId, x.conta); };
  var temSocio = div.some(ehSocio), casaDiv = (div.filter(ehSocio)[0] || {}).casa || "";
  var setCasa = function(v){ setDiv(div.map(function(x){ return ehSocio(x) ? Object.assign({}, x, {casa:v}) : x; })); };
  // PEDIR LINK (07/12/2026, Marcus): o Direcionar pede o link ao setor Link de pagamento (Ana) com os dados do pagamento; a Ana não digita nada de novo.
  // Um pedido por pagamento (dpId + pid): pedido vivo não se repete (trava no domain/link-pagamento.js, sol_pedir_acerto). O CNPJ e a conta ficam só para uso interno.
  var solLink = function(x){ return s.lp && x ? solDoPagamento(s.lp, x.id, x.pid || "") : null; };
  var ROT_LINK = {solicitado:["Link solicitado", "Aguardando a geração do link (setor Link de pagamento)"], gerado:["Link gerado", "Link gerado: aguardando o pagamento da revendedora"]};
  var pedirLink = function(y, pt, ln, conta){ if(!y || !pt || !c.edita || c.exemplo || linkVivo(solLink(y))) return;
    var vin = y.origem==="rep" && s.lp ? vinculoDeRep(s.lp, y.repOrigem) : null, l0 = lfDe(y);
    c.d({type:"LP", op:"sol_pedir_acerto", dpId:y.id, pid:y.pid || (y.id+"|"+pt.id), kitId:y.kitId || "", lfId:l0 ? l0.id : "", revendedora:nomePropio(y.revendedora || y.quem || ""), representante:y.origem==="rep" ? (y.repOrigem || "") : "",
      valor:pt.valor, parcelas:(ln && Number(ln.parcelas)>0) ? Number(ln.parcelas) : 1, bandeira:(ln && ln.bandeira) || "", meioId:vin && vin.linkId ? vin.linkId : "", conta:conta || "", por:c.por}); };
  var confirmar = function(){
    if(!sel) return; if(!div.length && !partes.some(function(p){ return p.forma==="desconto"; })){ setErro("Defina o destino de cada forma de pagamento."); return; }
    var semCasa = div.filter(function(x){ return ehSocio(x) && !x.casa; })[0]; if(semCasa){ setErro("Escolha para quê é o Pix do sócio."); return; }
    var aberta = partes.filter(function(p){ return Math.abs(restDe(p.id))>0.009; })[0];
    if(aberta){ var rr = restDe(aberta.id); setErro("Falta definir "+rotuloParte(aberta)+": "+(rr>0 ? "falta "+BKC(rr) : "passou "+BKC(-rr))+"."); return; }
    // 20/12/2026 (rodada DIRECIONAR): pergunta ANTES de despachar (domain/direcionar-confirmar.js: a mesma conta do reducer, numa cópia). Recusa = mostra o motivo e para aqui:
    // o rascunho e o pedido selecionado ficam. Antes, a orientação era lançada, o rascunho apagado e a tela pulava de pedido mesmo com a recusa (módulo sem ler, conta que não recebe Pix novo, soma que não fecha).
    var recDp = recusaAoDirecionar(s, sel.id, expande(div), c.por); if(recDp){ setErro(recDp); return; }
    c.d({type:"DP", op:"divisao", id:sel.id, divisoes:expande(div)}); c.d({type:"DP", op:"confirma", id:sel.id, por:c.por});
    div.forEach(function(x){ if((x.via||"pix")!=="pix") return; var o = cp.orientacoes.filter(function(z){ return z.destinoId===x.destinoId && z.status==="aberta" && faltaDe(z)>0; })[0]; if(o) c.d({type:"CP", op:"orient_lanc", id:o.id, valor:Math.min(x.valor, faltaDe(o)), origem:sel.quem, por:c.por}); });
    var n = Object.assign({}, drafts); delete n[sel.id]; setDrafts(n); setSelId(irmaosSel[0] ? irmaosSel[0].id : null); setErro("");
  };
  // JUNTAR / SEPARAR os Pix do pedido (Marcus, 02/12/2026): as contas já escolhidas são convertidas, não se perdem
  var alternaJunto = function(j){ if(!sel || !podeJuntar) return; var novo = Object.assign({}, drafts); novo[sel.id] = j ? junta2(div) : expande(div); setDrafts(novo);
    var t2 = Object.assign({}, travados), p2 = Object.assign({}, pendV); Object.keys(t2).forEach(function(k){ if(k.indexOf(sel.id+"|")===0) delete t2[k]; }); Object.keys(p2).forEach(function(k){ if(k.indexOf(sel.id+"|")===0) delete p2[k]; }); setTravados(t2); setPendV(p2); setDividindo(""); setEdKey(""); setErro("");
    c.d({type:"DP", op:"junta", id:sel.id, junto:j, por:c.por}); };
  // destinos que ainda faltam: orientações abertas + CNPJs com contas vencendo
  var faltam = cp.orientacoes.filter(function(o){ return o.status==="aberta" && faltaDe(o)>0; }).map(function(o){ var d = destinoDe(o.destinoId); return {id:d.id, nome:d.nome, tipo:d.tipo, falta:faltaDe(o), atrasada:!!(o.ate && o.ate<hojeIsoCp())}; });
  ctxCnpj.forEach(function(x){ var d = cp.destinos.filter(function(z){ return z.cnpjId===x.id; })[0]; if(d && (x.hoje+x.amanha)>0) faltam.push({id:d.id, nome:d.nome, tipo:"CNPJ", falta:r2(x.hoje+x.amanha), info:"vencem hoje e amanhã"}); });
  var sfm = useState("falta"), modoForn = sfm[0], setModoForn = sfm[1];
  var veFam = ACESSO_FF.indexOf(s.usuario)>=0 && !!(s.ff && s.ff.dividas), dividasFam = veFam ? dividasDaFamilia(s.ff, cp, hojeIsoCp()) : [], totalFam = r2(dividasFam.reduce(function(tt, x){ return tt+x.falta; }, 0)), famVenc = dividasFam.filter(function(x){ return x.dias<0; }).length;
  var fornLista = (function(){
    var ordF = function(x, y){ return (x.ate||"9999").localeCompare(y.ate||"9999") || y.saldo-x.saldo; }, hojeF = hojeIsoCp();
    if(modoForn==="mes") return fornecedoresDoMesPf(s.pf, cp, true).concat(prodRows, prestadoresProducaoPf(s.pf, cp, true), prestadoresServicoPf(s.pf, cp, true)).filter(function(x){ return !x.ate || x.ate.slice(0, 7)===hojeF.slice(0, 7); }).sort(ordF);
    // 29/12/2026 (Marcus): do dia 20 em diante a lista sobe até o fim do mês seguinte e sempre mostra, no mínimo, 10 dívidas em aberto à frente (as próximas por data entram se faltar). Além do horizonte do Pix a linha é só de leitura.
    var largo = fimDoMes(hojeF, 4), limLista = limiteListaFornecedor(hojeF);
    var pool = fornecedoresDoMesPf(s.pf, cp, false, DIAS_FORN, largo).concat(prodRows, prestadoresProducaoPf(s.pf, cp, false), prestadoresServicoPf(s.pf, cp, false, largo.slice(0, 7))).filter(function(x){ return !x.ate || x.ate<=largo; }).sort(ordF);
    var base = pool.filter(function(x){ return !x.ate || x.ate<=limLista; }), abertas = base.filter(function(x){ return x.saldo>0.005; }).length;
    if(abertas<MIN_ADIANTE) base = base.concat(pool.filter(function(x){ return x.ate && x.ate>limLista && x.saldo>0.005; }).slice(0, MIN_ADIANTE-abertas)).sort(ordF);
    return base; })(), negativas = contasNegativas(s), todasC = contasTodas(s), totalNeg = r2(negativas.reduce(function(tt, x){ return tt+x.saldo; }, 0));
  totalFalta = r2(fornLista.reduce(function(tt, x){ return tt+(x.saldo>0.005 ? x.saldo : 0); }, 0));   // o rodapé soma exatamente o que a lista mostra
  var stt = useState({}), travados = stt[0], setTravados = stt[1];   // pagamentos confirmados (travados) até apertar Editar (Marcus, 12/11/2026)
  var sdv = useState(""), dividindo = sdv[0], setDividindo = sdv[1], sek = useState(""), edKey = sek[0], setEdKey = sek[1], spv = useState({}), pendV = spv[0], setPendV = spv[1], sva = useState(false), verTodas = sva[0], setVerTodas = sva[1], sab = useState({}), abertosC = sab[0], setAbertosC = sab[1];   // dividindo = forma que está dividindo; edKey = linha aberta para editar o valor
  // POSIÇÃO REAL (Marcus, 20/12/2026): disponível para direcionar = saldo devedor − conferência − direcionados (domain/posicao-fornecedor.js). A mesma leitura de etapas do Resumo de pagamentos; só leitura.
  var estPos = {pf:s.pf, cp:cp, dp:(dp && dp.pix) || [], lancFin:s.lancFin || [], meios:(s.lp && s.lp.meios) || [], contas:(s.saldosContas && s.saldosContas.contas) || []};   // a MESMA conta roda no servidor (domain/posicao-estado.js, trava de saldo)
  var posPorChave = posicoesPorChave(estPos, fornLista);
  var posDe = function(x){ return posDeLinha(posPorChave, x); };
  var dispSv = dispDasLinhas(estPos, fornLista, posPorChave), dispDe = function(x){ var v = dispSv[x.id]; return v!=null ? v : dispDaLinha(posPorChave, x); };   // já sem o Pix direcionado que ainda não virou lançamento (a mesma conta do servidor)
  var totalDisp = r2(fornLista.reduce(function(tt, x){ return tt+dispDe(x); }, 0));
  // SALDO EFETIVO = dívida − só o que está CONFIRMADO; RESERVADO = Conferência + Direcionados (+ pago ainda sem confirmar); DISPONÍVEL = efetivo − reservado (Marcus, 20/12/2026)
  var efDe = function(x){ var p0 = posDe(x); return p0 ? Math.max(0, p0.saldoDevedor, x.saldo) : Math.max(0, x.saldo); };
  var resDe = function(x){ return r2(Math.max(0, efDe(x)-dispDe(x))); };
  var totalEf = r2(fornLista.reduce(function(tt, x){ return tt+(x.saldo>0.005 ? efDe(x) : 0); }, 0)), totalRes = r2(fornLista.reduce(function(tt, x){ return tt+(x.saldo>0.005 ? resDe(x) : 0); }, 0));
  var optsDe = function(f){ var l = [["", f==="pix" ? "Escolha a conta" : "Escolha o CNPJ", ""]];
    if(f==="pix") Object.keys(TIPOS_DESTINO).forEach(function(tp){ cp.destinos.filter(function(d){ return d.ativo && d.tipo===tp; }).forEach(function(d){ l.push([d.id, comDica(rotuloDestino(d, ""), d), tipoNome(tp)]); }); });
    else cp.destinos.filter(function(d){ return d.ativo && d.tipo==="CNPJ"; }).forEach(function(d){ l.push([d.id, rotuloDestino(d, ""), f==="link" ? "Link de pagamento do CNPJ" : "Maquininha do CNPJ"]); });
    return l; };
  var opcoesSel = function(lista, primeiro){ var gs = [], m = {}; lista.slice(1).forEach(function(o){ if(!m[o[2]]){ m[o[2]] = []; gs.push(o[2]); } m[o[2]].push(o); }); return [e("option",{key:"_", value:""}, primeiro)].concat(gs.map(function(g){ return e("optgroup",{key:g, label:g}, m[g].map(function(o){ return e("option",{key:o[0], value:o[0]}, o[1]); })); })); };
  // PLANO SUGERIDO (Marcus, 24/10/2026), agora POR PARTE: cada forma de pagamento recebe a sua sugestão de destino.
  var planoBase = function(forma, valor, ps){ ps = ps || sel;
    var fz = fazDe(forma, valor, ps), rest = valor, rows = [], hoje = hojeIsoCp();
    // cartão e link da REPRESENTANTE: o CNPJ é o da maquininha ou do link dela (Marcus, 09/11/2026; não existe "maquininha do CNPJ mais negativo")
    if(forma && forma!=="pix" && ps.origem==="rep"){ var cnR = cnpjDaRep(s, ps.repOrigem), dR = cnR ? cp.destinos.filter(function(z){ return z.cnpjId===cnR; })[0] : null;
      if(dR){ rows.push({destinoId:dR.id, valor:valor, motivo:(forma==="link" ? "Link" : "Maquininha")+" de "+ps.repOrigem+": CNPJ "+cnR, regra:12, conta:"", via:forma}); return rows; } }
    if(forma && forma!=="pix"){ var n0 = negativas.filter(function(x){ return cp.destinos.some(function(z){ return z.cnpjId===x.bloco; }); })[0], dN = n0 ? cp.destinos.filter(function(z){ return z.cnpjId===n0.bloco; })[0] : cp.destinos.filter(function(z){ return z.cnpjId; })[0];
      if(dN) rows.push({destinoId:dN.id, valor:valor, motivo:(forma==="link" ? "Link" : "Maquininha")+" do CNPJ "+dN.cnpjId+(n0 ? ": a conta mais no negativo é "+n0.nome : ""), regra:0, conta:"", via:forma}); return rows; }
    var push = function(destinoId, valor, motivo, regra, conta){ var v = r2(Math.min(valor, rest)); if(!destinoId || !(v>0.004)) return; rows.push({destinoId:destinoId, valor:v, motivo:motivo, regra:regra||0, conta:conta||"", via:"pix"}); rest = r2(rest-v); };
    // REGRA (Marcus, 24/10/2026): o que FATURA (conta de CNPJ) não se mistura com o que NÃO fatura (fornecedor, representante, família...). O que é 34 fica no 34; venda no link de um CNPJ volta para esse CNPJ.
    var link = (ps.pagos||[]).filter(function(q){ return q.forma==="link" && q.cnpj; })[0];
    if(link){ var dl = cp.destinos.filter(function(z){ return z.cnpjId===link.cnpj; })[0]; if(dl){ push(dl.id, rest, "Venda paga no link do CNPJ "+link.cnpj+": o dinheiro volta para o mesmo CNPJ", 1); return rows; } }
    // 01/12/2026 (Marcus): o Pix da representante vai para a conta cadastrada dela (Contas para pagamentos de acertos) ou para o CNPJ da maquininha usada na venda. Nunca cai no CNPJ 34 por padrão: sem CNPJ definido, o Financeiro escolhe.
    if(ps.origem==="rep" && !(valor>=(dp.limiteAlto||LIMITE_ALTO_PADRAO))){
      var cartaoV = (ps.pagos||[]).some(function(q){ return q.forma==="credito" || q.forma==="debito" || q.forma==="getnet"; }), mqR = cartaoV ? maqDaRep(s, ps.repOrigem) : null;
      var chF = Object.keys(dp.contasRep||{}).filter(function(k){ return mesmaRep(k, ps.repOrigem); })[0], idF = chF ? dp.contasRep[chF] : "", xF = (dp.contasRepExtra||{})[chF] || {};
      var rcF = resolverContaRep(idF, xF);   // conta temporária válida vale primeiro; vencida, volta à fixa (domain/validade-conta.js)
      var dFix = rcF.id ? cp.destinos.filter(function(z){ return z.id===rcF.id && z.ativo; })[0] : null;
      if(dFix && (xF.limite>0 && rcF.origem==="fixa" && valor>xF.limite)) dFix = null; xF = Object.assign({}, xF, {conta:rcF.conta});
      var cnX = mqR && mqR.cnpj ? mqR.cnpj : "", dCn = cnX ? cp.destinos.filter(function(z){ return z.ativo && z.cnpjId===cnX; })[0] : dFix;
      if(dCn){ var csP = dCn.cnpjId ? contasPixDoCnpj(s, dCn.cnpjId) : [], cF = xF.conta && csP.indexOf(xF.conta)>=0 ? xF.conta : (csP.length===1 ? csP[0] : "");
        var porQue = cnX ? "Maquininha "+mqR.nome+" de "+ps.repOrigem+": CNPJ "+cnX : "Conta cadastrada de "+ps.repOrigem+(xF.de ? " ("+xF.de+")" : "");
        if(csP.length>1 && !cF){ notaPlano = "Escolha a conta Pix do CNPJ "+dCn.cnpjId+": "+csP.join(" ou "); return rows; }
        push(dCn.id, rest, porQue+(cF ? " · conta "+cF : ""), 12, cF); return rows; }
      if(cartaoV){ notaPlano = "CNPJ da maquininha indefinido: escolha a conta Pix"; return rows; }
    }
    // 02/12/2026 (Marcus): a Getnet do atendimento interno é da Pontual; cartão nela + Pix abaixo de R$ 1.000 no acerto: o Pix prefere a Pontual ou um fornecedor com dívida em aberto
    var mqU = (s.px || {}).maquininha, gn = destinoGetnetInterno({origem:ps.origem, cartaoGetnet:!!mqU && mqU.ativa!==false && /getnet/i.test(mqU.nome||"") && (ps.pagos||[]).some(function(q){ return q.forma==="credito" || q.forma==="debito" || q.forma==="getnet"; }), valor:valor, pixAcerto:r2(partesDe(ps).filter(function(z){ return z.forma==="pix"; }).reduce(function(t, z){ return t+z.valor; }, 0)), fornAbertos:fornAbertos, hoje:hoje});
    if(gn.aplica && (gn.rows.length || gn.nota)){ if(gn.nota) notaPlano = gn.nota; gn.rows.forEach(function(r0){ push(r0.destinoId, r0.valor, r0.motivo, r0.regra); }); return rows; }
    // 1) o que NÃO fatura: metas das representantes, fornecedores pontuais e vencidos
    if(ps.origem==="rep") (cp.orientacoes||[]).filter(function(o){ return o.status==="aberta" && faltaDe(o)>0; }).forEach(function(o){ var d = destinoDe(o.destinoId); if(rest>0.004 && d.tipo==="REPRESENTANTE" && d.nome!==ps.repOrigem) push(d.id, faltaDe(o), "Fecha a meta de Pix direto de "+d.nome, 3); });
    var getnet = (ps.pagos||[]).some(function(q){ return q.forma==="getnet"; });
    if(rest>0.004 && (valor>3000 || (getnet && valor>750))) fornAbertos.filter(function(f){ return /^Pontual/.test(f.nome); }).forEach(function(f){ push(f.destinoId, f.total, "Fecha "+f.nome+(f.dMin ? " (até "+f.dMin.slice(8,10)+"/"+f.dMin.slice(5,7)+")" : ""), valor>3000 ? 4 : 5); });
    if(rest>0.004) fornAbertos.filter(function(f){ return f.destinoId && !/^Pontual/.test(f.nome) && f.dMin && f.dMin<hoje && f.total<=rest; }).slice(0, 2).forEach(function(f){ push(f.destinoId, f.total, "Fecha "+f.nome+" (vencido em "+f.dMin.slice(8,10)+"/"+f.dMin.slice(5,7)+")", 0); });
    if(rows.length){
      // sobrou valor: continua só em quem não fatura (paga parte do próximo fornecedor aberto)
      fornAbertos.filter(function(f){ return f.destinoId && !rows.some(function(r){ return r.destinoId===f.destinoId; }); }).sort(function(x, y){ return String(x.dMin||"9").localeCompare(String(y.dMin||"9")); }).forEach(function(f){ if(rest>0.004) push(f.destinoId, f.total, "Paga parte de "+f.nome+" (falta "+BKC(f.total)+")", 0); });
      return rows;
    }
    // 2) 05/12/2026 (Marcus): nada disso serviu = Pix sem conta definida: vem pré-selecionado na conta oficial do CNPJ 34 (Sorelly · Sicredi; nunca o Rotativo). Só pré-seleciona: o Financeiro confirma e envia.
    var d34 = cp.destinos.filter(function(z){ return z.ativo && z.cnpjId==="34"; })[0], c34 = contasPixDoCnpj(s, "34").filter(function(n){ return /sicredi/i.test(n); })[0];
    if(d34 && c34) push(d34.id, rest, "Conta oficial do CNPJ 34 · Sicredi", 7, c34);
    else if(fz && fz.opcoes[0]) push(fz.opcoes[0].destinoId, rest, fz.opcoes[0].motivo, fz.opcoes[0].regra);
    return rows;
  };
  // regra (Marcus, 26/10/2026): a intenção é UM pagamento só. A sugestão é sempre uma conta só, com o valor inteiro (a conta que mais receberia na sugestão); dividir é escolha do Lucas.
  var planoDe = function(forma, valor, ps){ var rows = planoBase(forma, valor, ps);
    if(rows.length>1){ var mx = rows.reduce(function(a, b){ return b.valor>a.valor ? b : a; }, rows[0]); rows = [Object.assign({}, mx, {valor:valor})]; }
    return rows; };
  var porTipo = {interno:0, rep:0}; todosFila.forEach(function(x){ porTipo[x.origem] += x.valor; });
  var maisAntigo = todosFila.length ? Math.min.apply(null, todosFila.map(function(x){ return x.recebidoEm; })) : null;
  // ── LAYOUT D1 (Marcus, 26/10/2026): pedido aberto em cima (3 colunas) e, embaixo, Vendas | Contas negativas | Contas a pagar. Cada bloco só ocupa a altura do que tem; sem pedido, os 3 blocos sobem. (03/11/2026: Vendas à esquerda, onde entram todos os recebimentos; Contas a pagar à direita; coluna Forma tirada.)
  var ROT = "mb-1 text-[11px] font-medium uppercase tracking-[.05em]", OURO = {color:"#f5c14b"};
  var estado = !div.length ? "" : restante>0.009 ? "falta "+BKC(restante) : restante<-0.009 ? "passou "+BKC(-restante) : "fechado";
  // Linha de total no fim de cada tabela (03/11/2026, Marcus: o resumo sai do título do bloco; as tabelas ficam como eram)
  // o Total fica GRUDADO NO FUNDO do bloco (Marcus, 12/11/2026): uma linha de enchimento (altura 100%) absorve a sobra e empurra o Total para baixo
  var linhaTotal = function(cels){ return [e(Tr,{key:"total", total:true}, cels.map(function(c, i){ return e(Td,{key:i, n:c.d, forte:true}, c.t); }))]; };
  // Vendas: linhas aparecem conforme os pedidos chegam
  var blocoVendas = Painel("Aguardando na Fila", "", "", "var(--positivo)", grupos.length ? e("div",{className:"flex min-w-0 flex-1 flex-col [&_.overflow-x-auto]:flex-1 [&_table]:h-full"}, e(TabelaT,{rodape:linhaTotal([{t:"Total"}, {t:grupos.length+(grupos.length===1 ? " acerto" : " acertos")}, {t:BKC(soma(fila.map(function(x){ return {valor:x.valor}; }))), d:true}, {t:""}]), minW:0, cols:[{t:"Revendedora"},{t:"Origem", w:"24%"},{t:"Direcionar", w:"24%"},{t:"Espera", w:"18%"}]}, grupos.map(function(g){ var x = Object.assign({}, g.itens[0], {valor:g.valor, recebidoEm:g.recebidoEm}), on = !!sel && g.itens.some(function(i){ return i.id===sel.id; }), esp = COR_ESPERA[nivelEspera(x.recebidoEm)];
    var semVinculo = x.origem==="rep" && !x.kitId, demoG = g.itens.every(ehDemoPix);
    var linhaG = e("tr",{key:g.chave, onClick:function(){ if(!on){ setSelId(g.itens[0].id); setErro(""); } },className:"cursor-pointer "+(on ? "bg-[#1f3a6e]" : "hover:bg-white/10"), title:"Chegou às "+hm(x.recebidoEm)+" · "+(x.origem==="interno" ? "Interno Sorelly · atendida por "+x.atendente : "Representante"+(x.maq ? " · "+x.maq : ""))+(x.vendas>0 ? " · vendas "+BKC(x.vendas) : "")+(x.valor>=limAlto ? " · valor alto" : "")},
      e("td",{className:"h-8 whitespace-nowrap border-b border-border px-2.5 text-center font-semibold", title:g.itens.length>1 ? g.itens.length+" pagamentos" : undefined}, (x.origem==="rep" ? (x.revendedora ? doisNomes(nomePropio(x.revendedora)) : "—") : doisNomes(x.quem))+(x.valor>=limAlto ? " ↑" : "")+(demoG ? " · demonstração" : "")+(semVinculo ? " · verificar vínculo" : "")),
      e("td",{className:"h-8 whitespace-nowrap border-b border-border px-2.5 text-center font-semibold", title:x.origem==="rep" ? "Representante "+(x.repOrigem||"") : "Interno Sorelly"}, x.origem==="rep" ? doisNomes(nomeRepPadrao(x.repOrigem || (x.auto ? "" : String(x.quem).replace(/^Representante\s+/, "")) || "A definir")) : "Sorelly"),
      e("td",{className:"h-8 whitespace-nowrap border-b border-border px-2.5 text-center font-bold tabular-nums", style:{color:"#f5c14b"}}, BKC(x.valor)),
      e("td",{className:"h-8 whitespace-nowrap border-b border-border px-2.5 text-center font-semibold tabular-nums", style:{color:esp}}, curto(x.recebidoEm))); return linhaG; })))
    : carregandoDados ? msgCarga : e("p",{className:"px-3 py-4 text-center text-[13px] text-foreground"}, "Nenhuma venda na fila."));
  // ── QUATRO ETAPAS (Marcus, 05/12/2026): Na fila | Direcionados | Conferência | Confirmados, lado a lado. Cada acerto aparece UMA vez, na primeira etapa que ainda está pendente; ao selecionar, o resumo e todos os pagamentos dele abrem em cima.
  var lancEt = (s.lancFin || []).map(derivaConf);
  var lfEt = function(x){ if(x.lf) return x.lf; return lancEt.filter(function(q){ return x.internoId ? q.internoId===x.internoId : (x.origem==="rep" && (q.id==="LFR_P"+x.kitId || q.id==="LFR_"+x.kitId || q.repAcertoId===x.kitId)); })[0] || null; };
  // ETAPA AUTOMÁTICA (Marcus, 05/12/2026): o acerto avança sozinho para Conferência quando TODO pagamento ainda pendente já tem comprovante (parte já confirmada conta como informada; linha isenta não pede nada).
  // Só parte com comprovante: o acerto fica na primeira etapa pendente, e o Confirmar de cada pagamento continua valendo. O comprovante sozinho NUNCA confirma.
  var informadoEt = function(x, l){ if(!l || !Array.isArray(l.linhas)) return false; var pays = l.linhas.filter(function(q){ return q.tipo==="pagamento" && !q.isento && !(x && x.origem==="rep" && x.pid && q.pid && q.pid!==x.pid); });
    return pays.every(function(q){ var ps = q.partes || []; return ps.length>0 && ps.every(function(p){ return !!p.ok || !!p.comprovante; }); }); };
  var temOkEt = function(l){ return !!l.viaConfere; };   // lançamento finalizado só porque o Financeiro confirmou um pagamento (não porque o atendente fechou): os demais pagamentos ainda precisam do próprio comprovante
  // 06/12/2026 (Marcus): pedido que já veio com o comprovante (arquivo no pedido) e linha de UMA parte só conta como informado: vai para Conferência sem esperar a parte ser preenchida à mão (antes ficava preso em Direcionados).
  var temCompMq = function(x, l){ if(x.comprovante && x.comprovante.nome) return true; var qs = l && x.pid ? (l.linhas||[]).filter(function(q){ return q.pid===x.pid && !q.isento; }) : []; return qs.length>0 && qs.every(function(q){ return (q.partes||[]).length>0 && q.partes.every(function(p){ return !!p.ok || !!p.comprovante; }); }); };   // 08/12/2026: comprovante da maquininha (no pedido ou em todas as partes da linha)
  // MOVER ETAPA À MÃO (Marcus, 08/12/2026): a etapa que o Marcus escolheu no menu Ações (etapaManual, gravada no pedido) vale sobre a automática, para o comprovante que chega depois não desfazer a decisão.
  // Confirmado de verdade (3) sempre vence: Confirmados só entra e sai pelas operações oficiais (Confirmar, Reabrir conferência).
  var etapaDe = function(x){ var a = etapaAuto(x), m = x && x.etapaManual; return m && a!==3 && m.et>=0 && m.et<=2 ? m.et : a; };
  var NOMES_ET = ["Na fila", "Direcionados", "Conferência", "Confirmados"];
  var jaDir = function(y){ return !!y && (y.status==="direcionado" || (y.status==="fila" && etapaDe(y)>=2 && !!lfDe(y))); };   // 08/12/2026 (Marcus): ações pela mesma regra da etapa (Conferência = Confirmar, nunca Direcionar)
  var idxPfRef = {v:null};   // uma montagem por renderização (antes zerava a cada pedido e refazia as etapas de tudo)
  var etapaAuto = function(x){ var l = lfEt(x);
    var sLk = (x.forma==="link" || (x.partes||[]).some(function(z){ return z.forma==="link"; })) ? solLink(x) : null;   // 07/12/2026: pedido de link do Direcionar
  // Resumo → Direcionar (Marcus, 20/12/2026): pedido ligado ao Financeiro por origemPix (id#parte); só vale com correspondência inequívoca (mesmo valor) e todas as partes conferidas.
  var pfIdx = function(){ if(idxPfRef.v) return idxPfRef.v; var idxPf = idxPfRef.v = {lanc:{}, av:{}, ff:{}}, vi = {};
    ((s.ff && s.ff.pix) || []).forEach(function(q){ if(q && q.origemDirecionar){ var oq = String(q.origemDirecionar).split("~")[0]; (idxPf.ff[oq] = idxPf.ff[oq] || []).push(q); } });   // livro da Família (20/12/2026)
    (s.pf && s.pf.lancamentos || []).forEach(function(q){ if(q && !q.retirado && q.origemPix){ var o = String(q.origemPix).split("~")[0]; vi[q.origemPix] = 1; (idxPf.lanc[o] = idxPf.lanc[o] || []).push(q); } });
    var eD = etapasDirecionar({vinc:vi, dp:(dp && dp.pix) || [], destinos:cp.destinos, lancFin:s.lancFin || [], meios:[], contas:[], mq:[]});
    Object.keys(idxPf.lanc).forEach(function(o){ idxPf.av[o] = [].concat.apply([], idxPf.lanc[o].map(function(q){ var dq = divisaoDoLanc(q, eD); return dq ? avisosDivergencia(q, dq) : []; })); }); return idxPf; };
  var confirmadoNoResumo = function(x){ var di = x.divisoes || []; if(!di.some(function(d0){ return d0 && Number(d0.valor)>0; }) || !x.id) return false; var ix = pfIdx(); return pedidoConfirmadoNoResumo(di, ix.lanc, x.id, ix.av, ix.ff); };
    if(sLk && linkVivo(sLk) && !(l && l.conferido)) return /^(pago|comprovante)$/.test(sLk.status) ? 2 : 1;
    if(x.status==="fila"){   // 06/12/2026 (Marcus): pedido que ficou na fila mas cujo pagamento já está confirmado (ou já tem comprovante) não volta a pedir direcionamento
      // 19/12/2026 (Marcus, acerto 001143): regra em domain/etapa-fila.js (atendimento interno sem pid, parte do brinde isentável fora, comprovante leva à Conferência mesmo sem conta)
      return etapaPedidoFila(x, l, x.pid ? null : dpPreviaAuto(x)); }
    if(l && l.conferido && !pedidoSemLinhaNoLancamento(x, l)) return 3;   // 20/12/2026 (Marcus, caso Bruna): pedido sem linha no lançamento não herda o Confirmado do acerto. Mesma leitura da coluna Situação das Solicitações: "Conferir" = comprovante pronto esperando o Financeiro
    // 14/12/2026 (Marcus, Ana Claudia): a parte automática do acerto (ex.: cartão já confirmado) vale pelas linhas DELA; os Pix do pedido, sem comprovante, não a seguram em Direcionados.
    if(x.auto && (x.ls||[]).length && x.ls.every(function(q){ return (q.partes||[]).length>0 && q.partes.every(function(p){ return !!p.ok; }); })) return 2;
    if(x.status==="direcionado" && confirmadoNoResumo(x)) return 3;   // 20/12/2026: confirmado no Resumo de pagamentos (todas as partes ligadas, sem divergência) vale aqui também
    if(x.semDirecionamento) return x.forma==="maquininha" && !temCompMq(x, l) ? 1 : 2;   // 07/12/2026 (Marcus): maquininha já paga na máquina não passa pela fila. 08/12/2026: sem comprovante = Direcionados; com comprovante (agora ou depois) = Conferência
    var pronto = x.internoId || x.auto ? !!(l && (informadoEt(x, l) || (l.etapaComprovantes && l.finalizado && !temOkEt(l)))) : !!(l && x.pid && l.linhas.some(function(q){ return q.tipo==="pagamento" && !q.isento && q.pid===x.pid; }) ? (informadoEt(x, l) || !!(x.comprovante && x.comprovante.nome && l.linhas.some(function(q){ return q.pid===x.pid && (q.partes||[]).length===1 && !(q.partes[0].ok); }))) : (x.comprovante || informadoEt(x, l))); if(pronto && l && x.status==="direcionado"){ var ssE = subsDe(x); if(ssE && !ssE.every(function(z){ return z.inf; })) pronto = false; }   // nenhuma linha do topo pode estar sem informação
    return pronto ? 2 : 1; };
  // CONFERÊNCIA NO TOPO (Marcus, 05/12/2026): as funções da antiga tabela Solicitações (ver comprovante, confirmar, desfazer, reabrir, juntar/separar) agora valem em qualquer linha do acerto aberto em cima
  var lfDe = lfEt, lancs = lancEt;
  // ANÁLISE DE COMPROVANTE (Marcus, 05/12/2026): só mostra o que a leitura já guardada no servidor diz (sem custo); recomenda, nunca confirma nem muda conta ou valor
  var arqsComp = []; lancs.forEach(function(l){ (l.linhas||[]).forEach(function(q){ (q.partes||[]).forEach(function(p){ var u = p.comprovante && p.comprovante.url; if(/^\/api\/arquivo\/ar_/.test(u||"")) arqsComp.push(String(u).split("/").pop()); }); }); });
  var chaveArq = arqsComp.length+"|"+arqsComp[0]+"|"+arqsComp[arqsComp.length-1];
  var recarregaLeit = function(vivo){ if(!arqsComp.length) return;   // uma chamada só: devolve tudo que já foi lido (cache, sem custo) e a lista dos casos de homologação (só 3110)
    chamar("GET", "/comprovantes/leitura?todas=1").then(function(r){ if(vivo && !vivo.on) return; setLeit(r && r.leituras || {}); guardarLeituras(r && r.leituras || null); setIaLigada(!!(r && r.iaLigada)); setHom(r && r.homologacao || []); }).catch(function(){}); };
  useEffect(function(){ var vivo = {on:true}; recarregaLeit(vivo); return function(){ vivo.on = false; }; }, [chaveArq]);   // eslint-disable-line react-hooks/exhaustive-deps
  // CORREÇÃO AUTOMÁTICA DE VALOR (Marcus, 05/12/2026): quando a leitura do comprovante mostra valor diferente do informado, pede ao SERVIDOR que avalie. Quem decide e grava é o servidor (autorização própria, leitura guardada,
  // só o valor divergindo, sem agrupado/duplicado/confirmado). A tela só pede, uma vez por pagamento, e mostra o que voltou. Não confirma nada.
  useEffect(function(){ if(!c.edita || c.exemplo || !Object.keys(leit).length) return;
    var pids = []; lancs.forEach(function(l){ if(l.conferido) return; (l.linhas||[]).forEach(function(q){ var p0 = (q.partes||[])[0]; if(!q.pid || q.tipo!=="pagamento" || q.isento || (q.partes||[]).length!==1 || !p0 || p0.ok || !(p0.comprovante && p0.comprovante.url) || AUTO_TENT[q.pid]) return;
      var L = leit[String(p0.comprovante.url).split("/").pop()]; if(!L || !L.leitura || !L.leitura.legivel) return; var lido = Math.round((Number(L.leitura.valor)||0)*100); if(lido>0 && lido!==Math.round((Number(q.valor)||0)*100)) pids.push(q.pid); }); });
    if(!pids.length) return; pids = pids.slice(0, 40); pids.forEach(function(p){ AUTO_TENT[p] = 1; });
    chamar("POST", "/pagamentos/corrigir-valor", {modo:"auto", pids:pids}).then(function(r){ var it = {}; ((r && r.feitas) || []).forEach(function(x){ Object.assign(it, x.itens || {}); }); if(Object.keys(it).length) c.d({type:"SYNC_MODULO", chave:"pag", conteudo:it}); }).catch(function(){});
  }, [leit, lancs.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  var opcConf = opcoesConferir(cp, s.px);   // 29/12/2026: e as chaves das contas da empresa (PF x PJ). 20/12/2026: cadastro único de beneficiários Pix (cp.benef) e destinos; vem do estado, então vincular um beneficiário refaz a conferência do acerto aberto sozinha
  var svb = useState(null), vincBenef = svb[0], setVincBenef = svb[1];   // janela "Vincular beneficiário" aberta a partir do alerta (o acerto selecionado não muda)
  var vistosTx = {}; Object.keys(leit).forEach(function(a){ var t = leit[a] && leit[a].leitura && leit[a].leitura.txid; if(t){ t = String(t).replace(/\s/g, ""); (vistosTx[t] = vistosTx[t] || []).push(a); } });
  var analiseDe = function(y, sb, cm){ if(!sb || !cm || !cm.url) return null; var arq = String(cm.url).split("/").pop(), L = leit[arq]; if(!L || !L.leitura) return null;
    var grupo = [];   // todas as partes de QUALQUER acerto que usam este mesmo arquivo (Pix agrupado, repetido ou de duas revendedoras)
    lancs.forEach(function(l){ (l.linhas||[]).forEach(function(q, i){ (q.partes||[]).forEach(function(p, j){ if(p.comprovante && p.comprovante.url===cm.url) grupo.push({id:l.id+"|"+i+"."+j, valorCent:Math.round((Number(p.valor)||0)*100)}); }); }); });
    var l0 = lfDe(y);
    return conferir({id:(l0 ? l0.id : "")+"|"+sb.k, arq:arq, valorCent:Math.round((Number(sb.valor)||0)*100), forma:sb.fq, descricao:sb.dc||"", parcelas:sb.par||0, data:sb.dt||"", destinoId:sb.did||""}, L.leitura, grupo, vistosTx, opcConf); };   // 20/12/2026: a referência do destino guardada na parte vai junto (o texto só vale quando a parte não tem referência)
  var BTN_CEL = "h-6 whitespace-nowrap border-0 bg-transparent px-1 text-[11px] leading-none text-white underline underline-offset-2 hover:text-primary";
  // 20/12/2026 (Marcus, beneficiários Pix): o texto abaixo do comprovante é o estado REAL da conferência, o mesmo do robô e dos lotes (rótulo do motor, uma linha). O clique abre o motivo e como resolver.
  // 20/12/2026 (rodada Direcionar): a pendência do comprovante mostra a próxima ação em poucas palavras, logo abaixo do selo; a frase completa de como resolver segue na dica.
  var PROX_ACAO = {valor_divergente:"Conferir valor", parcelas_divergente:"Conferir parcelas", conta_divergente:"Conferir conta", conta_sugerida:"Escolher conta", duplicidade:"Conferir duplicidade", beneficiario_nao_cadastrado:"Vincular beneficiário", revisao:"Conferir comprovante"};
  var proxAcao = function(an){ var t = an.invalido ? "Anexar comprovante" : PROX_ACAO[an.estado]; return t ? e("span",{key:"px", "data-proxima-acao":"1", title:an.resolver || undefined, className:"basis-full whitespace-nowrap text-center font-semibold text-white"}, t) : null; };
  var seloAnalise = function(y, sb, comps, nome){ if(!sb || !comps.length) return null; var cm = comps[0], an = analiseDe(y, sb, cm), arq = String(cm.url||"").split("/").pop();
    // 29/12/2026 (Marcus): na coluna Comprovante fica UM botão (o link). O selo da leitura só aparece quando há divergência real que pede ação (conta, valor, parcelas, duplicidade, beneficiário); compatível, conta sugerida e revisão ficam dentro da visualização do comprovante.
    if(an && /^(conta_divergente|valor_divergente|parcelas_divergente|duplicidade|beneficiario_nao_cadastrado)$/.test(an.estado)) return [e("button",{key:"an", type:"button", title:an.achados.map(function(x){ return x.t; }).join(" · ")+(an.estado!=="compativel" && an.resolver ? " · Como resolver: "+an.resolver : "")+" (leitura do comprovante: só recomenda, não confirma)", onClick:function(ev){ ev.stopPropagation(); setVerComp({nome:nome, lista:comps, analises:comps.map(function(z){ return analiseDe(y, sb, z); })}); }, className:BTN_CEL, style:{color:COR_ANALISE[an.estado]}}, an.rotulo || ROTULO[an.estado]), proxAcao(an)];
    if(lendo && lendo===arq) return e("span",{key:"an"}, "Lendo…");   // 07/12/2026: "Analisar com IA" foi para o ⋯ do comprovante
    return null; };
  var lerComIa = function(cm){ var arq = String(cm.url).split("/").pop(); setLendo(arq); chamar("POST", "/comprovantes/leitura", {arquivo:arq, confirmo:true}).then(function(){ setLendo(""); recarregaLeit(null); }).catch(function(x){ setLendo(""); setErro(String(x && x.message || "Não consegui ler o comprovante.")); }); };
  var COR_ANALISE = {compativel:"var(--positivo)", conta_sugerida:"#7cc4ff", conta_divergente:"#f5c14b", valor_divergente:"#f5c14b", parcelas_divergente:"#f5c14b", duplicidade:"var(--negativo)", beneficiario_nao_cadastrado:"#f5c14b", revisao:"#f5c14b"};
  var pagLinhas = function(l, x){ return l.linhas.filter(function(q){ return q.tipo==="pagamento" && !q.isento && !(x && x.origem==="rep" && x.pid && q.pid && q.pid!==x.pid) && !(x && x.internoId && Array.isArray(x.linhas) && x.linhas.indexOf(l.linhas.indexOf(q))<0); }); };   // 20/12/2026 (Marcus): confirmar um pagamento do atendimento interno só confirma as linhas DELE, nunca as outras do acerto
  var situ = function(x){ var l = lfDe(x);   // [situação, com quem]: Conferido / Conferir / Comprovante / Aguarda OK / Finalizar
    if(l && l.conferido) return ["Conferido", "—"];
    if(x.internoId){ if(!l) return ["Comprovante", "Atendente"];
      if(informadoEt(x, l) || (l.etapaComprovantes && l.finalizado && !temOkEt(l))) return ["Conferir", "Financeiro"];
      var temComp = (l.linhas||[]).filter(function(q){ return q.tipo==="pagamento" && !q.isento; }).every(function(q){ return (q.partes||[]).every(function(p){ return !!p.comprovante; }); });
      if(!l.etapaComprovantes) return temComp ? ["Aguarda OK", "Atendente"] : ["Comprovante", "Atendente"];
      if(!l.finalizado) return ["Finalizar", "Atendente"];
      return ["Conferir", "Financeiro"]; }
    return (x.comprovante || (l && l.finalizado)) ? ["Conferir", "Financeiro"] : ["Comprovante", "Representante"]; };
  // 29/12/2026 (comprovante é da transação): a lista vem da busca central (partes, extras, recebimentos, Negociações e Família; substituído não volta). A parte dá a conta e o valor.
  var compsDe = function(x){ var achou = comprovantesDe(c.s, "pedido", x).arqs.filter(function(a){ return a.url || a.key; }); if(!achou.length) return [];
    var l = lfDe(x), dono = {}; if(l) pagLinhas(l, x).forEach(function(q){ (q.partes||[]).forEach(function(p){ [p.comprovante].concat(p.extras||[]).forEach(function(z){ if(z && z.url) dono[z.url] = p; }); }); });
    return achou.map(function(a){ var p = dono[a.url]; return Object.assign({}, a, {nome:a.nome || "Comprovante", conta:p ? contaSemRepetir(p.descricao) : "", valor:p ? p.valor||0 : a.valorDaParte || Number(x.valor) || 0}); }); };
  var temComp = function(y){ return !!(y && ((y.comprovante && y.comprovante.nome) || comprovantesDe(c.s, "pedido", y).estado==="ver")); };
  // COMPROVANTE SEM "Anexado" MORTO (Marcus, 09/12/2026): o pedido guarda só o NOME do comprovante (dp.comprovante = {nome}); o arquivo mora nos pagamentos do lançamento, nos recebimentos ou no histórico. Procura por todos esses lugares (casando pelo nome) e abre no visualizador de sempre; se for só uma chave de anexo, abre pelo anexo; sem arquivo nenhum, mostra "Comprovante indisponível" (nunca esconde).
  var normNomeArq = function(s){ return String(s||"").toLowerCase().replace(/\s*\(\d+\)(?=\.[^.]+$|$)/,"").trim(); };
  var pendComp = function(y){ var l = y ? lfDe(y) : null; if(!l) return ""; var rc = recupArqs(y); return verificacaoComprovante(pagLinhas(l, y), rc.arqs.length>0 || rc.keys.length>0, y.comprovanteIncorreto && y.comprovanteIncorreto.nome); };   // 20/12/2026 (Marcus): confirmado sem comprovante ou com comprovante que não abre = pendência de verificação
  var recupArqs = function(y, cmp0){ var c0 = cmp0 || (y && y.comprovante) || {}, nome = String(c0.nome || ""), arqs = [], keys = [], vistos = {};
    if(y && !cmp0){ comprovantesDe(c.s, "pedido", y).arqs.forEach(function(a){ if(a.url) arqs.push(Object.assign({}, a, {nome:a.nome || nome || "Comprovante"})); else if(a.key) keys.push(a.key); }); return {arqs:arqs, keys:keys, nome:nome}; }
    var poe = function(c){ if(!c) return; var u = c.url, k = c.key || c.anexoKey; if(u){ if(!vistos[u]){ vistos[u] = 1; arqs.push(Object.assign({}, c)); } } else if(k && keys.indexOf(k)<0) keys.push(k); };
    poe(c0); ((y && y.recebimentos) || []).forEach(function(r){ poe(r && r.comprovante); });
    var l = y ? lfDe(y) : null; if(l) (l.linhas||[]).forEach(function(q){ (q.partes||[]).forEach(function(p){ [p.comprovante].concat(p.extras || [], [p.compOriginal], (p.compHist||[]).map(function(h){ return h.para || h.de; })).forEach(function(c){ if(c && (!nome || c.nome===nome || normNomeArq(c.nome)===normNomeArq(nome))) poe(c); }); }); });
    return {arqs:arqs, keys:keys, nome:nome}; };
  var anexadoCel = function(y, cmp0){ var rc = recupArqs(y, cmp0), nomeV = nomePropio(String((y && (y.revendedora || y.quem)) || ""));
    var todos = rc.arqs.concat(rc.keys.map(function(k){ return {key:k, nome:rc.nome || "Comprovante"}; }));   // 29/12/2026: anexo por chave não some quando há outro arquivo
    if(rc.arqs.length) return e("button",{type:"button", onClick:function(ev){ ev.stopPropagation(); setVerComp({nome:nomeV, lista:todos, analises:todos.map(function(){ return null; })}); }, className:BTN_CEL}, todos.length>1 ? "Comprovante ("+todos.length+")" : "Comprovante");
    if(rc.keys.length) return e("button",{type:"button", onClick:function(ev){ ev.stopPropagation(); abrirAnexo(rc.keys[0]).catch(function(er){ window.alert((er && er.message) || "Não consegui abrir o comprovante."); }); }, className:BTN_CEL}, "Comprovante");
    return e("span",{style:{color:"#f5c14b"}, title:"Há registro do comprovante"+(rc.nome ? " ("+rc.nome+")" : "")+", mas o arquivo não foi encontrado em nenhum lugar do acerto. Peça o arquivo de novo."}, "Comprovante indisponível"); };
  // 19/12/2026 (Marcus): confirmar exige comprovante válido em Pix, maquininha e link (dinheiro e isenção ficam de fora). Sem ele, nada é confirmado e o aviso diz qual falta.
  var avisaSemComp = function(l, linhas, x){ var inc = x && x.comprovanteIncorreto ? x.comprovanteIncorreto.nome : "", falta = []; linhas.forEach(function(q){ if(partesSemComprovante(q, inc).length) falta.push(q); }); if(!falta.length) return false; setErro("Falta comprovante válido: "+falta.map(function(q){ return (FORMA_PG[q.forma] || q.forma || "Pagamento")+" "+BKC(q.valor); }).join(", ")+". Anexe o comprovante antes de confirmar."); return true; };
  var conferirAqui = function(x){ var l = lfDe(x); if(!l) return; if(pedidoSemLinhaNoLancamento(x, l)){ setErro("Este pagamento não tem linha no lançamento do acerto: não dá para confirmar. Vincule ou retire pelo Editar acerto."); return; } var idxAq = linhasDoConfirmar(x, l, dpPreviaAuto(x), cobertosA); if(avisaSemComp(l, idxAq.map(function(i){ return l.linhas[i]; }), x)) return; if(x.status==="fila" && x.internoId) c.d({type:"DP", op:"efetiva_isencao", id:x.id, por:c.por});   // 19/12/2026: confirmar sem direcionar também efetiva a isenção do brinde
    c.d({type:"FIN_ETAPA", id:l.id, patch:Object.assign({etapaComprovantes:true, finalizado:true, finalizadoTs:Date.now()}, l.finalizado ? {} : {viaConfere:true})});
    // 20/12/2026 (rodada DIRECIONAR): só as linhas DESTE pagamento (domain/direcionar-confirmar.js, linhasDoConfirmar). Antes, confirmar um pagamento confirmava junto toda linha de brinde do acerto, mesmo a de outro pedido.
    // Continua valendo (19/12/2026): a parte do brinde que a isenção automática isenta não é confirmada como pagamento. O aviso de comprovante (acima) e a confirmação usam a mesma lista.
    idxAq.forEach(function(i){ var q = l.linhas[i]; c.d({type:"FIN_LINHA", id:l.id, i:i, patch:{partes:(q.partes||[]).map(function(p){ return Object.assign({}, p, {ok:true, confPor:c.por||"", confEm:Date.now()}); })}, por:c.por}); }); };   // 05/12/2026: guarda quem e quando confirmou; não depende da DevMaster
  var desfazerAqui = function(x){ var l = lfDe(x); if(!l) return;   // volta a conferência para pendente (o comprovante e as etapas ficam)
    pagLinhas(l, x).forEach(function(q){ c.d({type:"FIN_LINHA", id:l.id, i:l.linhas.indexOf(q), patch:{partes:(q.partes||[]).map(function(p){ return Object.assign({}, p, {ok:false}); })}, por:c.por}); }); };
  // REJEITAR (Marcus, 05/12/2026): o Financeiro não aceita o pagamento. O comprovante e o histórico ficam guardados; a conferência volta a pendente e o pedido da representante volta à fila para direcionar de novo. Nada de baixa.
  var rejeitarAqui = function(x, motivo){ var l = lfDe(x), mot = String(motivo!=null ? motivo : rejTxt||"").trim(); if(!mot) return; desfazerAqui(x); if(l) c.d({type:"FIN_ETAPA", id:l.id, patch:{finalizado:false, finalizadoTs:null, viaConfere:false, rejeicoes:(l.rejeicoes||[]).concat([{motivo:mot, por:c.por, em:Date.now(), pedido:x.auto ? null : x.id}])}}); setRejTxt(""); if(!x.auto) c.d({type:"DP", op:"reabre", id:x.id}); setRejAb(""); setSelId(x.id); setErro(""); };
  // 07/12/2026 (Marcus, P0): o Direcionar não anexa comprovante (anexaComp e anexaSub saíram). Comprovante novo só pelo admin das representantes e pelo Atendimento Interno.
  var contaDiv = function(d){ var dd = cp.destinos.filter(function(z){ return z.id===d.destinoId; })[0], ct = String(d.conta||"");
    if(dd && dd.tipo==="FORNECEDOR" && ct) return rotuloDestino(dd, "")+" · "+ct;
    var padR9 = dd ? rotuloPixPadrao(s, dd, ct) : ""; if(padR9) return padR9;
    return dd ? nomeC(rotuloDestino(dd, ct)) : nomeC(ct); };
  var unicos = function(l){ l = l.filter(Boolean); return l.length ? l.filter(function(v, i){ return l.indexOf(v)===i; }).join(" + ") : "—"; };
  // 07/12/2026 (Marcus, correções operacionais): na tabela de pagamentos a conta da empresa sai como no cadastro de contas (Sicredi 34, Safra 34, Sicredi 59) e "DINHEIRO" sai "Dinheiro". Só o texto da tela muda.
  var contaCurta = function(t){ return typeof t!=="string" ? t : t.split(" + ").map(function(x){ var m = /^CNPJ\s+(\S+)\s+·\s+[^·]+?\s+·\s+([^·]+)$/.exec(x.trim()), b = m ? bancoDeConta(m[2]) : "";
    if(m && b && b===m[2].trim()) return b+" "+m[1]; return /^[A-ZÀ-Ý]+( [A-ZÀ-Ý]+)?$/.test(x.trim()) ? nomePropio(x.trim()) : x; }).join(" + "); };
  var contasDir = function(x){ return x.auto ? x.contasTxt : unicos((x.divisoes||[]).map(contaDiv)); };
  var BTN_CLARO = "h-[18px] max-w-full whitespace-normal rounded-md border border-white/50 bg-white/20 px-1.5 text-[10px] leading-none text-white hover:bg-white/30";
  var BTN_PEQ = "h-[18px] whitespace-nowrap rounded-md border px-2 text-[11px] hover:bg-white/10 ";
  var modalComp = verComp && e("div",{className:"fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4", role:"dialog", "aria-modal":"true", onClick:function(){ setVerComp(null); }},
    e("div",{className:"flex max-h-full w-full max-w-3xl flex-col gap-2 overflow-auto rounded-lg border border-border bg-card p-3", onClick:function(ev){ ev.stopPropagation(); }},
      e("div",{className:"flex items-center justify-between gap-2 text-[13px] font-semibold"}, e("span",null, (verComp.dados ? "Link de " : "Comprovante de ")+verComp.nome), e("button",{type:"button", onClick:function(){ setVerComp(null); }, className:BTN_PEQ+"border-border"}, "Fechar")),
      // 08/12/2026 (Marcus): link confirmado pelo setor sem arquivo = dados da transação original; com arquivo, o botão abre o comprovante anexado no setor
      verComp.dados ? e("div",{className:"flex flex-col items-center gap-1 border-t border-border pt-2 text-[13px]"}, verComp.dados.map(function(d0, k){ return e("span",{key:k}, d0[0]+": "+d0[1]); }),
        verComp.anexoKey ? e("button",{type:"button", onClick:function(){ abrirAnexo(verComp.anexoKey).catch(function(er){ window.alert((er && er.message) || "Não consegui abrir o comprovante."); }); }, className:BTN_CLARO}, "Abrir comprovante") : null) : null,
      verComp.lista.map(function(cm, k){ var an = verComp.analises && verComp.analises[k], pdf = /pdf/i.test(cm.nome||"") || /\.pdf$/i.test(cm.url||"") || /^data:application\/pdf/.test(cm.url||"") || !!imgErro[cm.url]; return e("div",{key:k, className:"flex flex-col gap-1 border-t border-border pt-2"},
        e("span",{className:"text-center text-[13px] font-semibold"}, "Comprovante "+(k+1)+" de "+verComp.lista.length+(cm.conta ? " · "+cm.conta : "")+(cm.valor>0 ? " · "+BKC(cm.valor) : "")),
        !cm.url && cm.key ? e("button",{type:"button", className:"self-center text-[13px] font-semibold text-primary underline", onClick:function(){ abrirAnexo(cm.key).catch(function(er){ window.alert((er && er.message) || "Não consegui abrir o comprovante."); }); }}, "Abrir "+(cm.nome||"comprovante"))
        : (/^data:image|^https?:/.test(cm.url||"") || ehImagemArquivo(cm.url)) && !pdf
          ? e("img",{loading:"lazy", decoding:"async", onError:function(){ var x = Object.assign({}, imgErro); x[cm.url] = true; setImgErro(x); }, src:cm.url, alt:"Comprovante "+(k+1), className:"max-h-[75vh] w-full rounded-md object-contain"})
          : pdf && /^\/api\/arquivo\/|^data:application\/pdf|^https?:/.test(cm.url||"") ? [e("iframe",{key:"pdf", src:cm.url, title:"Comprovante "+(k+1), className:"h-[75vh] w-full rounded-md border border-border bg-white"}), e("a",{key:"bx", href:cm.url, target:"_blank", rel:"noopener", className:"text-center text-[11px] text-primary underline"}, "Abrir em outra aba")]
          : e("a",{href:cm.url, download:cm.nome||"comprovante", className:"text-center text-[13px] font-semibold text-primary underline"}, "Baixar "+(cm.nome||"comprovante")),
        an ? e("div",{className:"flex flex-col items-center gap-px text-[13px]", style:{color:COR_ANALISE[an.estado]}}, e("span",{className:"font-semibold"}, "Leitura: "+(an.rotulo || ROTULO[an.estado])+" · valor "+(an.leitura.valorCent!=null ? BKC(an.leitura.valorCent/100) : "—")+(an.leitura.modalidade ? " · "+an.leitura.modalidade+(an.leitura.parcelas>1 ? " "+an.leitura.parcelas+"x" : "") : "")+(an.contaSug && an.contas.length===1 ? " · conta "+nomeDaConta(an.contas[0]) : "")), an.achados.map(function(x, n){ return e("span",{key:n}, x.t); }),
          an.estado!=="compativel" && an.resolver ? e("span",{key:"rs", className:"text-white"}, "Como resolver: "+an.resolver) : null,
          // 20/12/2026 (Marcus): beneficiário fora do cadastro abre a vinculação daqui mesmo; o acerto selecionado continua aberto e a conferência se refaz depois de salvar
          an.estado==="beneficiario_nao_cadastrado" && an.pendente && editaBase ? e("button",{key:"vb", type:"button", onClick:function(){ var pe = an.pendente, dg = String(pe.doc||""); setVincBenef({sugestao:{nome:pe.nome||"", doc:dg.length===11 || dg.length===14 ? dg : "", banco:pe.banco||"", data:pe.data||""}, donoSugerido:pe.donoSugerido||null}); setVerComp(null); }, className:BTN_PEQ+"border-white/50 text-white"}, "Vincular beneficiário") : null) : null); })));
  var modalVinc = vincBenef && e(JanelaVincularBeneficiario,{sugestao:vincBenef.sugestao, donoSugerido:vincBenef.donoSugerido, aoFechar:function(){ setVincBenef(null); }, aoSalvar:function(){ setVincBenef(null); }});
  var FORMA_PG = {pix:"Pix", link:"Link", maquininha:"Maquininha"};
  var bancoLink = function(txt){ var t0 = String(txt||"").toLowerCase(), m0 = ((s.lp||{}).meios||[]).filter(function(x){ return x.tipo==="LINK" && x.nome && t0.indexOf(String(x.nome).toLowerCase())>=0; })[0], a0 = m0 ? (m0.adquirente || m0.adq) : ""; return a0 && a0!=="Outro" ? a0 : ""; };   // instituição efetivamente cadastrada do link (nunca presumida)
  var linhasDoInterno = function(y, l){ var pv = y.status==="fila" ? dpPreviaAuto(y) : y, pts = (pv && pv.partes) || []; return y.linhas.map(function(i, n){ return pts[n] && pts[n].forma==="desconto" && y.status==="fila" ? null : l.linhas[i]; }); };   // 19/12/2026: a parte que a isenção automática do brinde isenta não aparece como pagamento a confirmar
  var subsDe = function(y){ var l = lfDe(y), pts = partesDe(y), out = [];
    if(pts.length && pts.every(function(z){ return z.forma==="desconto"; })) return [{k:"is", isento:true, forma:"Isenção", modo:"Brinde", conta:"—", valor:y.valor, ok:false, inf:true, ps:[]}];   // 07/12/2026 (Marcus): Isenção · Brinde · — · sem comprovante · Isentado
    var fl = function(q){ return ehCartao(q.forma) ? "Maquininha" : FORMA_PG[q.forma] || formaPagamento(q.forma); };
    if(l && Array.isArray(l.linhas)){
      var linhas = y.auto ? (y.ls || []) : (y.internoId && Array.isArray(y.linhas) ? linhasDoInterno(y, l).filter(function(q){ return q && (q.tipo==="pagamento" || (q.tipo==="brinde" && (q.partes||[]).length>0)) && !q.isento; })   /* 06/12/2026: a diferença do brinde paga à parte (linha "brinde" com parte) é um pagamento do pedido: mostra conta, comprovante e confirmação reais */ : pagLinhas(l, y));
      var leg = !!(l.etapaComprovantes && l.finalizado && !temOkEt(l));
      var usLkY = {};   // 08/12/2026 (Marcus, acerto 000474): cada linha "Link" acha a solicitação original do setor de links (parcelas, data, comprovante e confirmação)
      linhas.forEach(function(q){ var li = l.linhas.indexOf(q); (q.partes||[]).forEach(function(p, pj){
        var solL = q.forma==="link" ? solDoLinkPago(s.lp, {forma:"link", valor:p.valor, linkSolId:p.linkSolId || q.linkSolId || ""}, y.revendedora || y.quem || l.nome, l.repAcertoId || "", usLkY) : null, setL = solL ? confirmacaoDoSetor(solL) : null;
        out.push({k:li+"."+pj, fq:q.forma, forma:fl(q), modo:ehCartao(q.forma) ? modoCartao(q.forma) : y.auto ? "Automático" : "Inteiro", conta:nomeC(rotuloContaPadrao(p.descricao, q.forma==="link" ? bancoLink(p.descricao) : "") || nomePropio(String(p.descricao||"")) || "—"), dc:p.descricao||"", did:p.destinoId||"", ia:p.iaConta||null, iaConf:p.ok && p.confOrigem==="robo" ? Object.assign({em:p.confEm || 0}, p.ia || {}) : null, par:(solL && Number(solL.parcelas)) || Number(q.parcelas)||0, band:String(q.bandeira || (solL && solL.bandeira) || ""), valor:Number(p.valor)||0, comp:p.comprovante || null, lkSol:solL, setor:setL, dt:p.dataPagamento || (solL && solL.pagoEm ? String(solL.pagoEm).slice(0,10) : "") || q.data || "", dtConf:p.confEm || p.confTs || 0, xb:(!p.ok && p.extratoBusca && p.extratoBusca.resultado==="nao-encontrado") ? (p.extratoBusca.fonte||"extrato")+" · "+(p.extratoBusca.periodo||"") : "", xp:(!p.ok && p.extratoBusca && p.extratoBusca.resultado==="pendente") ? (p.extratoBusca.fonte||"extrato")+" · "+(p.extratoBusca.periodo||"")+(p.extratoBusca.obs ? ". "+p.extratoBusca.obs : "") : "", ok:!!p.ok, inf:!!(p.ok || p.comprovante || leg), ps:[{li:li, pj:pj}]}); }); }); }
    if(!out.length) (y.divisoes||[]).forEach(function(d, i){ out.push({k:"d"+i, fq:y.forma, forma:y.auto ? y.formaTxt : (FORMA_PG[y.forma] || "Pix"), modo:(y.divisoes||[]).length>1 ? "Dividido" : "Inteiro", conta:contaDiv(d) || "—", valor:Number(d.valor)||0, comp:null, ok:false, inf:false, ps:[]}); });
    var c100 = function(v){ return Math.round((Number(v)||0)*100); };
    if(!y.auto && out.length && (y.divisoes||[]).length && c100(out.reduce(function(t0, z){ return t0+z.valor; }, 0))!==c100(y.valor) && c100((y.divisoes||[]).reduce(function(t0, d){ return t0+(Number(d.valor)||0); }, 0))===c100(y.valor)){
      var livres = out.slice();   // as linhas do lançamento não somam o pedido: valem as divisões do pedido (soma = total), cada uma ligada à parte do lançamento de mesmo valor
      out = (y.divisoes||[]).map(function(d, i){ var ix = livres.findIndex(function(z){ return c100(z.valor)===c100(d.valor); }), mp = ix>=0 ? livres.splice(ix, 1)[0] : null;
        return {k:"d"+i, fq:mp ? mp.fq : y.forma, forma:mp ? mp.forma : (FORMA_PG[y.forma] || "Pix"), modo:"Dividido", conta:contaDiv(d) || "—", valor:Number(d.valor)||0, comp:mp ? mp.comp : null, dt:mp ? mp.dt : "", ok:mp ? mp.ok : false, inf:mp ? mp.inf : false, ps:mp ? mp.ps : []}; }); }
    if(y.junto && !y.auto){ var px = out.filter(function(z){ return z.fq==="pix"; });
      if(px.length>1){ var m = {k:"junto", fq:"pix", forma:"Pix", modo:"Pix juntos", conta:unicos(px.map(function(z){ return z.conta; })), valor:r2(px.reduce(function(t0, z){ return t0+z.valor; }, 0)), comp:(px.filter(function(z){ return z.comp; })[0] || {}).comp || null,
          ok:px.every(function(z){ return z.ok; }), inf:px.every(function(z){ return z.inf; }), ps:px.reduce(function(a, z){ return a.concat(z.ps); }, [])};
        out = [m].concat(out.filter(function(z){ return z.fq!=="pix"; })); } }
    return out.length ? out : null; };
  // ENTRADA NA ETAPA (Marcus, 07/12/2026): o acerto que acabou de entrar numa tabela aparece no topo dela. Fila = pedido recebido; Direcionados = direcionado;
  // Conferência = comprovante chegou (comprovanteEm, gravado pelo servidor) ou já entrou pago; sem essa hora vale a do direcionamento.
  var entradaEt = function(x, et){ var rec = x.recebidoEm || 0, dir = x.confirmadoEm || rec; return et===0 ? rec : et===1 ? dir : Math.max(dir, x.comprovanteEm || 0); };
  var porAcerto = {}, acertosEt = [];
  dp.pix.concat(autoPed).forEach(function(x){ if((x.status!=="fila" && x.status!=="direcionado") || ehDemoPix(x) || repetidoAuto(x) || (orig!=="todos" && x.origem!==orig)) return;
    var ch = chaveDe(x), g = porAcerto[ch]; if(!g){ g = {chave:ch, itens:[], total:0, ts:0}; porAcerto[ch] = g; acertosEt.push(g); }
    g.itens.push(x); g.total = r2(g.total+(x.auto ? x.valor : saldoPedido(x).devido)); g.ts =Math.max(g.ts, x.status==="fila" ? (x.recebidoEm||0) : (x.confirmadoEm||x.recebidoEm||0)); });
  acertosEt.forEach(function(g){ g.itens.sort(function(a, b){ return a.recebidoEm-b.recebidoEm; }); g.et = Math.min.apply(null, g.itens.map(etapaDe));
    if(g.et===3) g.ts = Math.max(g.ts, Math.max.apply(null, g.itens.map(function(x){ var l0 = lfEt(x); return (l0 && l0.finalizadoTs) || 0; })));   // Confirmados: vale o dia em que o Financeiro confirmou (finalizadoTs é regravado ao confirmar), para o acerto recém-confirmado não sumir da lista Hoje
    var aqui = g.itens.filter(function(x){ return etapaDe(x)===g.et; }); g.pri = aqui[0];
    g.tsEt = g.et===3 ? g.ts : Math.max.apply(null, [0].concat(aqui.map(function(x){ return entradaEt(x, g.et); })));   // hora real de entrada nesta etapa (a coluna Data continua com o dia do atendimento)
    g.pend = g.et===3 ? 0 : r2(aqui.reduce(function(t0, x){ return t0+(g.et===0 ? saldoPedido(x).saldo : x.valor); }, 0)); });
  idsTravas.v = acertosEt.filter(function(g){ return g.et<3; }).map(function(g){ return g.chave; }).concat(trId ? [trId] : []);   // quem está com cada acerto (leitura de 5 s acima); Confirmados só pelo acerto aberto
  // Marcus, 05/12/2026: o período (abre em Hoje) vale SÓ para Confirmados; Na fila, Direcionados e Conferência mostram toda pendência, de qualquer data
  var agEt = new Date(), d0Et = new Date(agEt.getFullYear(), agEt.getMonth(), agEt.getDate()).getTime();
  var pDeEt = perSol==="hoje" ? d0Et : perSol==="ontem" ? d0Et-864e5 : perSol==="7" ? d0Et-6*864e5 : perSol==="mes" ? new Date(agEt.getFullYear(), agEt.getMonth(), 1).getTime() : 0, pAteEt = perSol==="ontem" ? d0Et : Infinity;
  var PER_ET = [["hoje", "Hoje"], ["ontem", "Ontem"], ["7", "Últimos 7 dias"], ["mes", "Este mês"], ["tudo", "Tudo"]];
  var repDoGrupo = function(x){ return x.origem==="rep" ? nomeRepPadrao(x.repOrigem || (x.auto ? "" : String(x.quem||"").replace(/^Representante\s+/, "")) || "A definir") : "Sorelly"; };   // 06/12/2026: item automático sem representante nunca usa o nome da revendedora como fallback
  var revDoGrupo = function(x){ var nv = x.origem==="rep" ? (x.revendedora || "—") : (x.quem || "—"); return nv && nv===nv.toUpperCase() && nv!=="—" ? nomePropio(nv) : nv; };   // 06/12/2026: nome que veio em caixa alta do admin das representantes aparece em escrita normal
  var TD_ET = "h-6 whitespace-nowrap border-b border-border px-1 py-0 text-center leading-tight ";   // 07/12/2026: px-1 para caber em 1366 px sem cortar nome nem valor
  // DATA DO ATENDIMENTO (Marcus, 06/12/2026): primeira coluna das quatro tabelas, em DD/MM. Vale o dia em que o acerto chegou (o mais antigo dos pagamentos do grupo), nunca o dia da confirmação. Sem data gravada a célula fica vazia: não se inventa data.
  var tsAtend = function(g){ var t = Math.min.apply(null, g.itens.map(function(i){ return i.recebidoEm || Infinity; })); return isFinite(t) ? t : 0; };
  var diaAtend = function(g){ var t = tsAtend(g); if(!t) return ""; var d = new Date(t); return String(d.getDate()).padStart(2, "0")+"/"+String(d.getMonth()+1).padStart(2, "0"); };
  // Resultado da IA por acerto (só leitura já guardada): o pior resultado entre os pagamentos com comprovante lido; "nao" = nenhum comprovante lido
  var estadoIaDe = function(g){ var pior = -1, tem = false;
    g.itens.forEach(function(x){ (subsDe(x) || []).forEach(function(sb){ if(!sb.comp) return; var an = analiseDe(x, sb, sb.comp); if(!an) return; var i = ORDEM_ESTADO.indexOf(an.estado); if(!tem || i<pior) pior = i; tem = true; }); });
    return tem ? ORDEM_ESTADO[pior] : "nao"; };
  var IA_OPS = [["todos", "IA: todos"], ["compativel", "Compatíveis"], ["conta_sugerida", "Conta identificada"], ["conta_divergente", "Conta divergente"], ["valor_divergente", "Valor divergente"], ["parcelas_divergente", "Parcelas divergentes"], ["duplicidade", "Possíveis duplicidades"], ["beneficiario_nao_cadastrado", "Beneficiário não cadastrado"], ["revisao", "Revisão manual"], ["nao", "Não analisados"]].concat(hom.length ? [["hom", "10 casos de homologação"]] : []);
  var mudaIa = function(v){ var o = Object.assign({}, fes), x = Object.assign({}, o[2] || {}); x.ia = v; o[2] = x; setFes(o); };
  var blocoEtapa = function(titulo, n, cor){ var nomeEt = titulo && titulo.t ? titulo.t : titulo;
    var lista = acertosEt.filter(function(g){ return g.et===n && (n!==3 || (g.ts>=pDeEt && g.ts<pAteEt)); }).sort(function(a, b){ return (b.tsEt||0)-(a.tsEt||0); });   // 07/12/2026: a última entrada fica no topo, nas quatro tabelas
    // FILTROS E ORDEM (Marcus, 05/12/2026): Representante, Revendedora e Valor total, no cabeçalho, combináveis; "Limpar filtros" no rodapé. IA e homologação só alteram a lista, nunca os dados.
    var f = fes[n] || {}, fd = f.dat || {}, fr = f.rep || {}, fv = f.rev || {}, fl = f.val || {}, homLig = (fes[2] || {}).ia==="hom", iaSel = (fes[2] || {}).ia;
    var iaOk = function(g){ if(homLig) return g.itens.some(function(x){ var l0 = lfEt(x); return !!l0 && hom.indexOf(l0.id)>=0; }); if(n!==2 || !iaSel || iaSel==="todos") return true; return estadoIaDe(g)===iaSel; };
    var temFiltro = !!(fd.q || fd.dir || fr.q || fv.q || fl.min || fl.max || fr.dir || fv.dir || fl.dir ||(n===2 && iaSel && iaSel!=="todos") || homLig);
    lista = lista.filter(function(g){ return passaTexto(diaAtend(g), fd) && passaTexto(repDoGrupo(g.pri), fr) && (!fv.q || g.itens.some(function(x){ return passaTexto(revDoGrupo(x), fv); })) && passaValor(g.total, fl) && iaOk(g); });   // 08/12/2026 (P0 Sabrina): Revendedora busca o nome COMPLETO de qualquer pagamento do acerto (a célula mostra só dois nomes)
    var colOrd = fd.dir ? "dat" : fr.dir ? "rep" : fv.dir ? "rev" : fl.dir ? "val" : "", dirOrd = colOrd==="dat" ? fd.dir : colOrd==="rep" ? fr.dir : colOrd==="rev" ? fv.dir : fl.dir;
    if(colOrd) lista = lista.slice().sort(function(a, b){ var d = colOrd==="val" ? a.total-b.total : colOrd==="dat" ? tsAtend(a)-tsAtend(b) : String(colOrd==="rep" ? repDoGrupo(a.pri) : revDoGrupo(a.pri)).localeCompare(String(colOrd==="rep" ? repDoGrupo(b.pri) : revDoGrupo(b.pri)), "pt-BR"); return dirOrd==="desc" ? -d : d; });
    var setCol = function(col){ return function(nf){ var o = Object.assign({}, fes), x = Object.assign({}, o[n] || {}); x[col] = nf; if(nf.dir) ["dat", "rep", "rev", "val"].forEach(function(k){ if(k!==col && x[k]) x[k] = Object.assign({}, x[k], {dir:""}); }); o[n] = x; setFes(o); }; };
    var limpaCol = function(col){ return function(){ var o = Object.assign({}, fes), x = Object.assign({}, o[n] || {}); delete x[col]; o[n] = x; setFes(o); }; };
    var limpaTudo = function(){ var o = Object.assign({}, fes); o[n] = {}; if(n===2) o[2] = {}; else if(homLig) o[2] = {}; setFes(o); };
    var totVal = r2(lista.reduce(function(t0, g){ return t0+g.total; }, 0));
    // mesma revendedora com acertos diferentes no bloco: a linha leva a data do acerto (e a hora, se a data também repetir). Colunas e layout não mudam.
    var tx = function(g){ return doisNomes(repDoGrupo(g.pri))+"|"+doisNomes(revDoGrupo(g.pri)); }, vezes = {}, vezesD = {}, dd = function(g){ var d = new Date(Math.min.apply(null, g.itens.map(function(i){ return i.recebidoEm || Infinity; }))); return isFinite(d) ? String(d.getDate()).padStart(2, "0")+"/"+String(d.getMonth()+1).padStart(2, "0") : ""; };
    lista.forEach(function(g){ var k = tx(g); vezes[k] = (vezes[k]||0)+1; var k2 = k+"|"+dd(g); vezesD[k2] = (vezesD[k2]||0)+1; });
    var refDe = function(g){ var k = tx(g); if(vezes[k]<2) return ""; var d = dd(g); if(vezesD[k+"|"+d]<2 || !g.pri.recebidoEm) return d; return d+" "+hm(g.pri.recebidoEm); };
    return Painel(titulo, nomeEt==="Na fila" ? "" : "", "", cor, carregandoDados ? msgCarga : e("div",{className:"flex min-w-0 flex-1 flex-col [&_.overflow-x-auto]:flex-1 [&_th]:!whitespace-nowrap"},   // 09/12/2026 (Marcus): linha de altura fixa (sem esticar); encaixe por linha vem da grade (seis tabelas)
      e(TabelaT,{rodape:linhaTotal([{t:"Total"}, {t:temFiltro ? e("button",{type:"button", onClick:limpaTudo, className:"underline"}, "Limpar filtros") : ""}, {t:lista.length+(lista.length===1 ? " acerto" : " acertos")}, {t:BKC(totVal), d:true}]), minW:0, cols:[{t:e(CabFiltro,{rotulo:"Data", tipo:"data", f:fd, onChange:setCol("dat"), onLimpar:limpaCol("dat")}), d:"Data do atendimento", w:"14%"},{t:e(CabFiltro,{rotulo:"Rep.", f:fr, onChange:setCol("rep"), onLimpar:limpaCol("rep")}), d:"Representante", w:"27%"},{t:e(CabFiltro,{rotulo:"Revendedora", f:fv, onChange:setCol("rev"), onLimpar:limpaCol("rev")}), d:"Revendedora", w:"35%"},{t:e(CabFiltro,{rotulo:"Valor", tipo:"valor", f:fl, onChange:setCol("val"), onLimpar:limpaCol("val")}), d:"Valor", w:"24%"}]},
        !lista.length ? e("tr",{key:"vazio"}, e("td",{colSpan:4, className:TD_ET}, "Nenhum acerto nesta etapa.")) : lista.map(function(g){ var x = g.pri, on = !!sel && g.itens.some(function(i){ return i.id===sel.id; }), tv = travasLista[g.chave], outro = !!(tv && !tv.minha), meu = !!(tv && tv.minha);   // 09/12/2026 (Marcus): bloco vazio também mostra cabeçalho e Total
          return e("tr",{key:g.chave, onClick:function(){ if(!on){ setSelId(x.id); setErro(""); } }, className:"cursor-pointer "+(on ? "bg-[#1f3a6e]" : outro ? "bg-[#5c4410] hover:bg-[#6e5214]" : "hover:bg-white/10"), style:meu || outro ? {boxShadow:"inset 4px 0 0 "+(meu ? "#f5c14b" : "#f59e0b")} : null, title:(outro ? (tv.por || "Outro funcionário")+" está direcionando este acerto · " : meu ? "Você está direcionando este acerto · " : "")+g.itens.length+(g.itens.length===1 ? " pagamento" : " pagamentos")+" · clique para abrir o acerto em cima"},
            e("td",{className:TD_ET+"font-semibold tabular-nums", title:diaAtend(g) ? "Atendimento em "+diaAtend(g) : "Sem data gravada"}, diaAtend(g)),
            e("td",{className:TD_ET+"font-semibold", title:repDoGrupo(x)}, doisNomes(repDoGrupo(x))), e("td",{className:TD_ET+"font-semibold", title:revDoGrupo(x)+(refDe(g) ? " · acerto de "+refDe(g) : "")}, doisNomes(revDoGrupo(x))),   // 06/12/2026 (Marcus): só o nome na célula; a data do acerto repetido fica na dica, nunca colada ao nome
            e("td",{className:TD_ET+"font-bold tabular-nums", style:{color:n===0 ? COR_ESPERA[nivelEspera(x.recebidoEm)] : "#f5c14b"}}, BKC(g.total))); })))); };
  var etapasQuatro = [blocoEtapa("Na fila", 0, "var(--positivo)"), blocoEtapa("Direcionados", 1, "#60A5FA"), blocoEtapa({t:"Conferência", acao:menuMini(IA_OPS, (fes[2] || {}).ia || "todos", mudaIa, "IA")}, 2, "#E879F9"), blocoEtapa({t:"Confirmados", acao:menuMini(PER_ET, perSol, setPerSol, "Período")}, 3, "var(--positivo)")];
  // Contas a pagar (fornecedores): no modo "o que falta" só Falta, Limite e Situação; em "todos do mês" entram A pagar e Pago
  var ddmm = function(iso){ return iso ? iso.slice(8,10)+"/"+iso.slice(5,7) : "—"; };
  var tabelaFam = dividasFam.length ? e("div",{className:"flex min-w-0 flex-1 flex-col [&_.overflow-x-auto]:flex-1 [&_table]:h-full"}, e(TabelaT,{rodape:linhaTotal([{t:"Total"}, {t:BKC(totalFam), d:true}, {t:""}, {t:""}]), minW:340, cols:[{t:"Dívida"},{t:"Falta", n:true, w:104},{t:"Prazo", w:64},{t:"Situação", w:88}]}, dividasFam.map(function(x){ var venc = x.dias<0, perto = x.dias>=0 && x.dias<=7, pode = c.edita && x.destinoId && sel && temPix && restPix()>0.004;
      return e(Tr,{key:x.id, onClick:pode ? function(){ addDest(x.destinoId, Math.min(restPix(), x.falta), 8, "", "Dívida da família · prazo "+ddmm(x.prazo), "pix"); } : undefined, title:pode ? "Adicionar "+x.nome+" como destino do Pix aberto" : (x.destinoId ? undefined : "Sem destino cadastrado para "+x.nome+" em Controle de pagamentos")},
        e(TdN,{forte:true, title:x.nome+(x.titulo ? " · "+x.titulo : "")}, x.nome+(x.titulo ? " · "+x.titulo : "")), e(Td,{n:true, forte:true, cor:venc ? "text-warning" : ""}, BKC(x.falta)), e(Td,{cor:venc ? "text-warning" : ""}, ddmm(x.prazo)),
        e("td",{className:"h-8 border-b border-border px-2.5 text-left"}, e("span",{className:"inline-block whitespace-nowrap rounded px-2 py-0.5 text-[13px] font-bold "+(venc ? "bg-warning/25 text-warning" : perto ? "bg-warning/15 text-warning" : "bg-white/10 text-foreground")}, venc ? "Vencido" : perto ? "Em "+x.dias+" d" : "Aberto"))); })))
    : e("p",{className:"px-3 py-4 text-center text-[13px] text-foreground"}, "Nenhuma dívida da família com prazo em aberto.");
  // 01/12/2026 (Marcus): Fornecedor | Tipo / período | Falta | Limite; "Nome - tipo" vira duas colunas (o nome do cadastro não leva hífen)
  var colsForn = modoForn==="mes" ? [{t:"Fornecedor", w:"18%"},{t:"Tipo / período", w:"18%"},{t:"A pagar", w:"13%"},{t:"Pago", w:"11%"},{t:"Saldo efetivo", w:"12%"},{t:"Reservado", w:"11%"},{t:"Disponível", w:"11%"},{t:"Limite", w:"7%"}] : [{t:"Fornecedor", w:"24%"},{t:"Tipo / período", w:"20%"},{t:"Saldo efetivo", w:"15%"},{t:"Reservado", w:"15%"},{t:"Disponível", w:"16%"},{t:"Limite", w:"10%"}];
  var partesForn = function(x){ if(x.nomePainel!=null) return [x.nomePainel, x.tipoPainel || "", x.nomeCompleto || x.nomePainel];   // campos estruturados (20/12/2026): nome curto, tipo/período e nome completo para o title
    var tx = x.rotuloPainel || x.nome || "", i = tx.lastIndexOf(" - "); return i>0 ? [tx.slice(0, i), tx.slice(i+3), tx.slice(0, i)] : [tx, "", tx]; };
  var TDT = "h-6 whitespace-nowrap border-r border-border px-2.5 py-0 leading-tight ";
  // 29/12/2026 (Marcus): as linhas ficam sempre no tamanho normal e o Total desce para o fim do bloco; esta linha vazia absorve a altura que sobra (antes cada linha esticava)
  var enche = function(n){ return e("tr",{key:"enche", "aria-hidden":true, style:{height:"100%"}}, e("td",{colSpan:n, className:"border-r border-border p-0"})); };
  var rodapeForn = function(){ var som = function(k){ return BKC(r2(fornLista.reduce(function(tt, x){ return tt+(x[k]||0); }, 0))); }, mes = modoForn==="mes";
    return [enche(colsForn.length), e("tr",{key:"total", className:"border-t-2 border-border bg-white/5"}, e("td",{colSpan:2, className:TDT+"c-nome"}, "Total"), mes ? e("td",{className:TDT+"c-val tabular-nums"}, som("aPagar")) : null, mes ? e("td",{className:TDT+"c-val tabular-nums"}, som("pago")) : null, e("td",{className:TDT+"c-val tabular-nums"}, BKC(totalEf)), e("td",{className:TDT+"c-val tabular-nums"}, BKC(totalRes)), e("td",{className:TDT+"c-val tabular-nums"}, BKC(totalDisp)), e("td",{className:TDT}, ""))]; };
  var blocoContas = Painel("Fornecedores e prestadores", "", "", "#f5c14b", e("div",{className:"flex flex-1 flex-col"},
    carregandoDados ? msgCarga : modoForn==="familia" ? tabelaFam : fornLista.length ? e("div",{className:"flex min-w-0 flex-1 flex-col [&_.overflow-x-auto]:flex-1 [&_table]:h-full [&_td]:!text-center [&_td]:!font-normal [&_th]:border-r [&_th]:border-border [&_th:last-child]:border-r-0"}, e(TabelaT,{rodape:rodapeForn(), minW:0, cols:colsForn}, fornLista.map(function(x, ix){ var viraMes = ix>0 && x.ate && fornLista[ix-1].ate && x.ate.slice(0, 7)!==fornLista[ix-1].ate.slice(0, 7);   // 29/12/2026 (Marcus): cada mês novo começa com uma linha de outra cor, só isso (antes: linha branca só no primeiro mês seguinte)
        var foraHorizonte = !!x.ate && x.ate>limForn, mJanela = /^fp(\d+)-(\d{4}-\d{2}-\d{2})$/.exec(String(x.id)), janelaExtra = foraHorizonte && mJanela ? mJanela[1]+"|"+mJanela[2] : "";   // 29/12/2026: a dívida visível além do horizonte (as "10 à frente") vai com a própria data (janela); o servidor a aceita como no Adiantar. Produção e serviço além do horizonte seguem só de leitura   // além do horizonte do Pix a linha é só de leitura; o Pix dessas datas segue pelo Adiantar próximo mês
        var venc =x.saldo>0.005 && x.ate && x.ate<hojeIsoCp(), breve = !venc && x.saldo>0.005 && x.ate && (new Date(x.ate+"T12:00:00")-new Date(hojeIsoCp()+"T12:00:00"))/864e5<=3, pode = c.edita && x.destinoId && sel && temPix && restPix()>0.004 && x.saldo>0.005 && (!foraHorizonte || !!janelaExtra);
        // 01/12/2026 (Marcus): linhas compactas, sem negrito; nome à esquerda, Falta à direita, Limite ao centro
        var TDF = "h-6 whitespace-nowrap border-b border-r border-border px-2.5 py-0 leading-tight ", corX = venc ? "text-destructive" : breve ? "text-warning" : "";
        var falta = e("td",{className:TDF+"c-val tabular-nums "+(x.saldo>0.005 ? corX : "text-success")}, x.saldo>0.005 ? BKC(efDe(x)) : "—");
        var resTd = function(xx, TD0){ var p0 = posDe(xx), rv = resDe(xx); return e("td",{title:p0 ? composicaoTexto(p0) : "Sem composição: fornecedor ainda sem janela de pagamento ligada", className:TD0+"c-val tabular-nums "+(rv>0.005 ? "text-warning" : "")}, xx.saldo>0.005 ? BKC(rv) : "—"); };
        var dispTd = function(xx, TD0){ var p0 = posDe(xx), dv = dispDe(xx); return e("td",{title:p0 ? composicaoTexto(p0) : "Sem composição: fornecedor ainda sem janela de pagamento ligada", className:TD0+"c-val tabular-nums "+(xx.saldo<=0.005 ? "" : dv>0.005 ? "text-success" : "text-warning")}, xx.saldo>0.005 ? (dv>0.005 ? BKC(dv) : "R$ 0,00") : "—"); };
        var limite = e("td",{title:x.obs||undefined, className:TDF.replace("border-r ", "")+"tabular-nums "+corX}, x.ate ? x.ate.slice(8,10)+"/"+x.ate.slice(5,7) : (x.obs ? "ver" : "—"));
        var linhaF = e(Tr,{key:x.id, cls:viraMes ? "[&>td]:!border-t-2 [&>td]:!border-t-[#2DD4BF]" : "", apagado:x.saldo<=0.005, onClick:pode ? function(){ var dv = dispDe(x), v = Math.min(restPix(), x.saldo);   // 20/12/2026: acima do disponível só com autorização explícita
            var acima = null; if(dv>0.005) v = Math.min(v, dv); else { if(!souMarcus){ window.alert("Disponível para direcionar: R$ 0,00. Só a direção autoriza passar do saldo."); return; } var mot = String(window.prompt("Disponível para direcionar: R$ 0,00 ("+x.nome+").\n\nPara mandar "+BKC(v)+" mesmo assim, escreva o motivo:") || "").trim(); if(mot.length<3) return; acima = {acimaDoSaldo:{por:s.usuario || "", em:Date.now(), motivo:mot}}; }   // o servidor só aceita a autorização da direção
            addDest(x.destinoId, v, 0, "", "Conta a pagar · falta "+BKC(x.saldo)+" · disponível "+BKC(dv), "pix", janelaExtra ? Object.assign({}, acima || {}, {janela:janelaExtra}) : acima); } : undefined, title:pode ? "Adicionar "+x.nome+" como destino do Pix aberto" : foraHorizonte ? "Só leitura: produção e serviço desta data ainda não entram no Pix." : undefined},
          e("td",{title:partesForn(x)[2], className:TDF+"c-nome "+corX}, partesForn(x)[0]), e("td",{title:partesForn(x)[1], className:TDF+"c-nome "+corX}, partesForn(x)[1]), modoForn==="mes" && e("td",{className:TDF+"c-val tabular-nums"}, BKC(x.aPagar)), modoForn==="mes" && e("td",{className:TDF+"c-val tabular-nums "+(x.pago>0.005 ? "text-success" : "")}, BKC(x.pago)), falta, resTd(x, TDF), dispTd(x, TDF), limite);
        return linhaF; })))
      : e("p",{className:"px-3 py-4 text-center text-[13px] text-foreground"}, "Nenhuma dívida de fornecedor em aberto"),
    null));
  // Contas negativas
  var dinheiroC = function(v){ return v<0 ? "−"+BKC(-v) : BKC(v); };
  var nomeCnpj = function(id){ if(id==="PF") id = "ITM";  var d = cp.destinos.filter(function(z){ return z.cnpjId===id; })[0]; return d ? rotuloDestino(d, "") : id==="HO" ? "CNPJ H&O · Apps" : id; };
  var linhaConta = function(x, blocoId, negativa){ var d = cp.destinos.filter(function(z){ return z.cnpjId===blocoId; })[0], pode = c.edita && d && sel && restante>0.004, conta = contaPixDe(todasC, blocoId, x.nome), v = negativa ? Math.min(restante, -x.saldo) : restante, bloco = blocoId==="ITM" || blocoId==="PART" ? "PF" : blocoId;   // coluna CNPJ: conta de pessoa física mostra PF (Marcus, 04/11/2026), não o código interno
    return e("tr",{key:x.id, onClick:pode ? function(){ addDest(d.id, v, 7, conta, (negativa ? "Conta negativa · saldo −"+BKC(-x.saldo) : "Conta de "+nomeCnpj(bloco))+(conta!==x.nome ? " · Pix vai para "+conta+" (liquida o Rotativo)" : "")); } : undefined, title:(pode ? "Enviar Pix para "+nomeC(conta)+" · " : "")+"Limite "+(x.limite ? BKC(x.limite) : "—"), className:pode ? "cursor-pointer hover:bg-white/10" : ""},
      negativa && e(Td,{forte:true, title:nomeCnpj(bloco)}, bloco), e(TdN,{forte:true, title:nomeC(x.nome)}, nomeC(x.nome)), e(Td,{cor:x.saldo<0 ? "text-[var(--negativo)]" : x.saldo>0 ? "text-[var(--positivo)]" : ""}, dinheiroC(x.saldo)), e(Td,{cor:x.disp<0 ? "text-[var(--negativo)]" : x.disp>0 ? "text-[var(--positivo)]" : ""}, dinheiroC(x.disp))); };
  var emSc = estadoModulo("sc").em, dSc = emSc ? new Date(emSc) : null, hSc = dSc && !isNaN(dSc) ? " · atualizado "+dSc.toLocaleDateString("pt-BR", {day:"2-digit", month:"2-digit"})+" "+dSc.toLocaleTimeString("pt-BR", {hour:"2-digit", minute:"2-digit"}) : "";   // 07/12/2026 (Marcus): hora da última gravação dos saldos pelo Financeiro
  var blocoNegativas = Painel("Contas negativas"+hSc, "", "", "var(--negativo)", e("div",{className:"flex flex-1 flex-col"}, carregandoDados ? msgCarga : negativas.length ? e("div",{className:"flex min-w-0 flex-1 flex-col [&_.overflow-x-auto]:flex-1 [&_table]:h-full"}, e(TabelaT,{rodape:[enche(4)].concat(linhaTotal([{t:"Total"}, {t:negativas.length+(negativas.length===1 ? " conta" : " contas")}, {t:dinheiroC(totalNeg), d:true}, {t:dinheiroC(r2(negativas.reduce(function(tt, x){ return tt+x.disp; }, 0))), d:true}])), minW:0, cols:[{t:"CNPJ", w:"12%"},{t:"Conta"},{t:"Saldo", w:"27%"},{t:"Disponível", w:"27%"}]}, negativas.map(function(x){ return linhaConta(x, x.bloco, true); })))
    : e("p",{className:"px-3 py-4 text-center text-[13px] text-foreground"}, "Nenhuma conta negativa agora.")));
  // Pedido aberto: cabeçalho, 4 valores em uma linha e 3 colunas (Sugestão | Para onde vai | Confirmar)
  // ── PEDIDO ABERTO · modelo 3B (Marcus, 26/10/2026): Valores em linhas | Para onde enviar (sugestão do sistema ou lista fechada com Editar e ✕) | Confirmar
  // ── PEDIDO ABERTO · versão 2 (Marcus, 26/10/2026): resumo dos valores à esquerda e, à direita, uma linha baixa por pagamento (destino numa seleção, motivo embaixo, estado à direita). Dividir e Editar só aparecem quando precisam.
  // ── PEDIDO ABERTO · versão B final (Marcus, 26/10/2026): resumo numa coluna só, compacto e mais largo (cada pagamento já feito em uma linha) | tabela de pagamentos: Pagamento · Conta · Valor · Motivo · ações. Cada pagamento: Inteiro (uma conta) ou Dividir (várias contas); a sugestão é a etiqueta dentro do motivo.
  var NOME = "text-[13px] font-semibold leading-snug break-words";
  var mistura = div.some(function(x){ return destinoDe(x.destinoId).tipo==="CNPJ"; }) && div.some(function(x){ return destinoDe(x.destinoId).tipo!=="CNPJ"; });
  var podeEnviar = div.length>0 || partes.some(function(p){ return p.forma==="desconto"; });   // pedido só com a diferença do brinde em desconto envia sem conta (Lucas, 01/12/2026)
  var fechado = (div.length>0 || partes.some(function(p){ return p.forma==="desconto"; })) && partes.every(function(p){ return Math.abs(restDe(p.id))<=0.009; });
  var planos = {}, notasPlano = {}; partes.forEach(function(p){ notaPlano = ""; if(p.forma==="desconto"){ planos[p.id] = []; return; } planos[p.id] = planoDe(p.forma, p.valor); if(notaPlano) notasPlano[p.id] = notaPlano; });
  var temSugestao = partes.some(function(p){ return !divDe(p.id).length && (planos[p.id]||[]).length>0; });
  var usarTodas = function(){ var novo = div.slice(); partes.forEach(function(p){ if(divDe(p.id).length) return; (planos[p.id]||[]).forEach(function(x){ novo.push({destinoId:x.destinoId, valor:x.valor, regra:x.regra, conta:x.conta, via:p.forma, parte:p.id, motivo:x.motivo}); }); }); setDiv(novo); setDividindo(""); };
  var btn = "h-7 rounded-md border border-border px-2.5 text-[13px] hover:bg-white/10";
  // BLOCO EM GRADE COM LINHAS (Marcus, 11/11/2026: "nada escrito no meio do nada, tem que ter linhas"): cada informação fica numa célula com título; as linhas vêm do gap-px sobre o fundo da cor da linha.
  // DATA DO PAGAMENTO (Marcus, 06/12/2026): dia em que o dinheiro saiu, lido do comprovante ou do extrato do banco (nunca a data de hoje); a confirmação e o acerto ficam só na dica
  var dtBr = function(iso){ var m = String(iso||"").match(/^([0-9]{4})-([0-9]{2})-([0-9]{2})/); return m ? m[3]+"/"+m[2]+"/"+m[1] : "—"; };
  // 20/12/2026 (rodada Direcionar, corte de Status e Ações): os mínimos antigos somavam 53,1rem + a coluna Ações inteira (max-content); com o Resumo ao lado passavam da largura útil e o bloco cortava o lado direito (overflow-hidden).
  // A letra da tela é 11 px, então os mínimos podem ser menores; Ações usa min-content (os botões descem de linha em vez de empurrar a grade). A proporção (fr) de cada coluna não mudou.
  var GR = "minmax(5.5rem,9fr) minmax(4.75rem,10fr) minmax(7rem,26fr) minmax(5.25rem,9fr) minmax(5rem,9fr) minmax(5.25rem,8fr) minmax(8rem,13fr) minmax(6rem,10fr) minmax(min-content,max-content)";   // Ações: cabe inteira numa linha quando há espaço e encolhe até o maior botão (os botões quebram de linha) quando falta; mínimos medidos na tela: cabeçalho "Pagamento" 88 px, data de 10 dígitos 84 px, "Comprovante inválido" 128 px, "Confirmado" + marca IA 96 px   // 07/12/2026: Modo e Status maiores (Pix já pago, Dívida anterior, Isentado); Parcelas e Ações menores   // 05/12/2026 (Marcus): Pagamento | Modo | Conta | Valor | Comprovante | Status | Ações   // 27/11/2026: coluna Status entre Valor e Sugestão   // Conta larga: nenhuma conta quebra; Sugestão e Ação mais à direita (Marcus, 12/11/2026)
  var CEL = "flex min-h-[24px] min-w-0 items-center justify-center bg-card px-1.5 py-0 text-center text-[13px] leading-tight [overflow-wrap:anywhere]";   // 07/12/2026: texto maior que a coluna desce de linha, nunca passa por cima da vizinha
  var CABC = "flex min-h-[22px] items-center justify-center bg-[var(--bloco-colunas)] px-2.5 text-center text-[11px] font-semibold uppercase tracking-[.05em] text-white";
  var linha = function(k, a, b, c2, d2, e2){ return {k:k, b:b, c2:c2, d2:d2, e2:e2}; };
  // contas bancárias de cada sócio vêm do Financeiro familiar (só quem abre o Financeiro familiar vê); a lista abre em cascata: grupo > nome > conta
  var contasDe = function(d){ if(!veFam || d.tipo!=="FAMILIA" || !d.personaId) return []; return contasPessoaisDoSocio(s, d).map(function(x){ return x.cb.nome; }); };   // 11/12/2026: conta marcada "não recebe Pix" (Itaú Black M2) não é destino de Pix
  // contas bancárias de cada CNPJ (Saldo das contas); clicar no CNPJ abre as contas dele
  var contasPorCnpj = (function(){ var m = {}, sc = s.saldosContas; if(!sc) return m; var ref = dataReferencia(sc, hojeIsoCp()); if(!ref) return m; posicaoEm(sc, ref).blocos.forEach(function(b){ m[b.id] = b.contas.filter(function(x){ return contaEmpresaPix(s, x.conta).ok; }).map(function(x){ return x.conta.nome; }); }); return m; })();   // 18/12/2026 (rodada 9): só conta elegível para Pix novo
  // saldo de cada conta do CNPJ (Marcus, 12/11/2026: ao abrir as contas, mostrar o saldo)
  var saldoPorConta = (function(){ var m = {}, sc = s.saldosContas; if(!sc) return m; var ref = dataReferencia(sc, hojeIsoCp()); if(!ref) return m; posicaoEm(sc, ref).blocos.forEach(function(bl){ m[bl.id] = {}; bl.contas.forEach(function(x){ m[bl.id][x.conta.nome] = x.saldo; }); }); return m; })();
  // largura do box de contas: do tamanho da conta de nome MAIS COMPRIDO + o maior saldo (Marcus, 12/11/2026: "compacte um pouco mais")
  var largConta = (function(){ var mx = 0; Object.keys(contasPorCnpj).forEach(function(k){ contasPorCnpj[k].forEach(function(n){ mx = Math.max(mx, String(n).length); }); }); cp.destinos.forEach(function(x){ if(x.tipo==="CNPJ") mx = Math.max(mx, String(x.nome).length); }); var nome = mx*7.8+20, saldo = 15*7.8+20; return {larg:Math.max(300, Math.min(580, Math.round(nome+saldo+40))), w0:Math.round(100*nome/(nome+saldo))}; })();
  var comContas = function(d, cs){ var sd = saldoPorConta[d.cnpjId] || {}, bancos = cs.map(bancoDeConta), rotC = function(n){ var cR9 = contasSc.filter(function(z){ return String(z.bloco)===String(d.cnpjId) && z.nome===n; })[0]; return cR9 ? nomeContaEmpresaPix(cR9) : n; }; return cs.length ? {nome:rotuloDestino(d, ""), itens:cs.map(function(n, i){ return {nome:n, id:d.id, conta:n, cols:[rotC(n, i), sd[n]==null ? "—" : (sd[n]<0 ? "−"+BKC(-sd[n]) : BKC(sd[n]))], w:[largConta.w0, 100-largConta.w0], heads:["Conta", "Saldo"], cores:[null, sd[n]>0 ? "var(--positivo)" : sd[n]<0 ? "var(--negativo)" : null]}; })} : {nome:rotuloDestino(d, ""), id:d.id, conta:""}; };
  // lista em níveis: grupo > nome > conta (cresce sozinha com o que for cadastrado)
  var arvoreDe = function(f, todas){   // todas (07/12/2026): na Conferência da maquininha, a máquina da representante vem primeiro e as demais também aparecem (máquina não identificada)
    var cnpjs = cp.destinos.filter(function(d){ return d.ativo && d.tipo==="CNPJ"; }).map(function(d){ return f==="pix" ? comContas(d, contasPorCnpj[d.cnpjId] || []) : {nome:d.nome, id:d.id, conta:""}; });
    if(f!=="pix"){
      // cartão: Maquininha ou Link de pagamento (meios cadastrados em Link de pagamento; Getnet é da Pontual)
      var lpm = ((s.lp||{}).meios||[]).filter(function(m){ return m.ativo!==false; });
      var pont = cp.destinos.filter(function(d){ return d.ativo && /^Pontual/.test(d.nome); })[0];
      var destDe = function(m){ if(m.cnpjId) return cp.destinos.filter(function(d){ return d.ativo && d.tipo==="CNPJ" && d.cnpjId===m.cnpjId; })[0]; return m.dono ? pont : null; };
      var folhaC = function(rot, m){ var d = destDe(m); return d ? {nome:d.nome+" "+m.nome, cols:[d.nome, m.nome], w:[40, 60], heads:["Destino", rot], id:d.id, conta:rot+" · "+m.nome} : null; };
      var porNome = function(a, b2){ return a.cols[0].localeCompare(b2.cols[0]) || a.cols[1].localeCompare(b2.cols[1]); };
      // regra (Marcus, 26/10/2026): acerto de representante só mostra a maquininha e o link DELA (Link de pagamento → vínculo); acerto interno só as maquininhas de uso interno (Sorelly)
      var rep = !todas && sel && sel.origem==="rep", lpAll = s.lp || {}, vin = (sel && sel.origem==="rep") ? (vinculoDeRep(lpAll, sel.repOrigem) || (lpAll.vinculos||[]).filter(function(x){ return mesmaRep(x.representante, sel.repOrigem); })[0]) : null;
      var daRep = function(m){ return !!vin && (m.id===vin.maquininhaId || m.id===vin.linkId); }, interna = function(m){ return /sorelly|interno/i.test(String(m.uso||"")); };
      var maqs = lpm.filter(function(m){ return m.tipo==="MAQUININHA" && (rep ? daRep(m) : (todas || interna(m))); }).map(function(m){ var fo = folhaC("Maquininha", m); if(fo && todas && daRep(m)){ fo.cols = [fo.cols[0], fo.cols[1]+" · da representante"]; fo.daRep = true; } return fo; }).filter(Boolean).sort(function(a, b2){ return (b2.daRep ? 1 : 0)-(a.daRep ? 1 : 0) || porNome(a, b2); });
      var links = lpm.filter(function(m){ return m.tipo==="LINK" && (rep ? daRep(m) : true); }).map(function(m){ return folhaC("Link", m); }).filter(Boolean).sort(porNome);
      if(pont && !rep) links.push({nome:pont.nome+" Getnet link", cols:[pont.nome, "Getnet · pedir valor, parcelas e bandeira"], w:[40, 60], heads:["Destino", "Link"], id:pont.id, conta:"Link · Getnet"});
      return [{nome:"Maquininha", itens:maqs}, {nome:"Link de pagamento", itens:links}].filter(function(g){ return g.itens.length; });
    }
    // só aparece quem tem valor pendente (Marcus, 26/10/2026): orientações abertas e fornecedores com saldo; mostra o devido e o prazo
    var pend = {};
    cp.orientacoes.forEach(function(o){ if(o.status!=="aberta") return; var fl = faltaDe(o); if(!(fl>0)) return; var q = pend[o.destinoId] || (pend[o.destinoId] = {valor:0, prazo:""}); q.valor = r2(q.valor+fl); if(o.ate && (!q.prazo || o.ate<q.prazo)) q.prazo = o.ate; });
    fornAbertos.forEach(function(x){ if(x.destinoId && x.total>0) pend[x.destinoId] = {valor:x.total, prazo:x.dMin||""}; });
    // prestador com conta em aberto no Lançamento de pagamentos (18/11/2026): soma ao que já vem das orientações
    prestAbertos.forEach(function(x){ if(!x.destinoId || !(x.saldo>0)) return; var q = pend[x.destinoId] || (pend[x.destinoId] = {valor:0, prazo:""}); q.valor = r2(q.valor+x.saldo); if(x.ate && (!q.prazo || x.ate<q.prazo)) q.prazo = x.ate; });
    var dm = function(iso){ return iso ? iso.slice(8, 10)+"/"+iso.slice(5, 7) : "—"; };
    var folhaDev = function(nome, valor, prazo, id, conta, extra){ return {nome:nome, cols:[nome+(extra ? " · "+extra : ""), BKC(valor), dm(prazo)], w:[46, 30, 24], heads:["Nome", "Devido", "Prazo"], id:id, conta:conta||""}; };
    var ff = s.ff || {}, prestNoSocio = {};
    // sócio: um divisor "Contas" e um divisor "Prestadores de serviço" (só os que têm valor devido), vindos do Financeiro familiar
    var socio = function(d){
      if(!veFam || !d.personaId) return {nome:d.nome, id:d.id, conta:""};
      var curto = d.nome.replace(/\s+PF$/i, "");
      var contas = contasPessoaisDoSocio(s, d).map(function(x){ return {nome:x.nome, id:d.id, conta:x.cb.nome}; });   // 18/12/2026 (rodada 9): só conta elegível, com o nome padrão (Nubank • Marcus), e uma opção só quando duas contas dão a mesma instrução   // 11/12/2026: conta que não recebe Pix fica fora da escolha; a chave sai da conta escolhida (lib/conta-escolhida.js)
      var prests = (ff.prest||[]).filter(function(pr){ return pr.ativo && !pr.encerrado && pr.responsavelId===d.personaId; }).map(function(pr){
        // 18/12/2026 (rodada 9): atrasadas (todas) e do mês; o próximo mês só nos últimos 10 dias do mês atual. Nome: sócio responsável • prestador. Sem chave: aparece com o aviso.
        var bx = baixaDividas(ff, pr.id), abertas = (ff.dividas||[]).filter(function(dv){ var b = bx.porId[dv.id]; return dv.valor>0 && b && b.falta>0.005 && dividaNaJanela(dv.prazo || "", hojeIsoCp()); });
        var falta = r2(abertas.reduce(function(tt, dv){ return tt+bx.porId[dv.id].falta; }, 0)); if(!(falta>0.005)) return null;
        falta = posicaoPrestFam(ff, (s.dp && s.dp.pix) || [], cp.destinos, pr.id, {hoje:hojeIsoCp()}).disponivel; if(!(falta>0.005)) return null;   // 29/12/2026: o valor mostrado é o que ainda pode ser direcionado (a mesma conta da trava); zerado sai da lista
        var prazo = abertas.filter(function(dv){ return dv.prazo; }).map(function(dv){ return dv.prazo; }).sort()[0] || "";
        var cb = (ff.contasBanc||[]).filter(function(c){ return c.prestadorId===pr.id && c.ativo!==false; })[0];
        var chF = chaveDaContaFamilia(s, d, cb ? {contaId:cb.id, contaOrigem:"ff.cb"} : {contaId:pr.id, contaOrigem:"ff.prest"}), semCh = !chF || !!chF.semChave;
        prestNoSocio[pr.id] = true;
        return folhaDev(nomePropio(d.nome.replace(/\s+PF$/i, ""))+SEP_PIX+nomePrestCurto(pr, d), falta, prazo, d.id, cb ? cb.nome : pr.nome, semCh ? "chave pendente" : ""); }).filter(Boolean);
      var itens = []; if(contas.length) itens.push({nome:"Contas "+curto, itens:contas}); if(prests.length) itens.push({nome:"Prestadores de serviço", itens:prests});
      var devTit = r2(prests.reduce(function(tt, x){ return tt+(parseFloat(String(x.cols[1]).replace(/[^0-9,]/g, "").replace(",", "."))||0); }, 0));
      return itens.length ? {nome:d.nome, itens:itens, saldo:devTit>0.005 ? devTit : null} : {nome:d.nome, id:d.id, conta:""}; };
    // 18/12/2026 (rodada 9): grupos pelo CONTEXTO financeiro (domain/elegibilidade-pix.js), não só pelo tipo do cadastro. Cadastro encerrado ou repetido não aparece. Sem chave: aparece com o aviso "chave pendente".
    var vivosD = cp.destinos.filter(function(d){ return d.ativo && !d.duplicadoDe; }), ctxD = function(d){ return contextoDoDestino(s, d); }, avisoD = function(d){ return destinoPix(s, d).semChave ? "chave pendente" : ""; };
    var devedores = function(ctx){ return vivosD.filter(function(d){ return ctxD(d)===ctx && pend[d.id]; }).map(function(d){ return folhaDev(d.nome, pend[d.id].valor, pend[d.id].prazo, d.id, "", avisoD(d)); }); };   // 01/12/2026: nome curto, sem "DevMaster:" no rótulo
    // REPRESENTANTE (Lucas, 26/11/2026): toda representante ativa aparece, com ou sem meta aberta; o devido e o prazo só quando há orientação aberta. 18/12/2026: entra também a representante paga por um cadastro de prestador (numerário RP).
    var reps = function(){ return vivosD.filter(function(d){ return ctxD(d)==="representante"; }).sort(function(x, y){ return String(x.nome).localeCompare(String(y.nome)); }).map(function(d){ var av = avisoD(d); return pend[d.id] ? folhaDev(d.nome, pend[d.id].valor, pend[d.id].prazo, d.id, "", av) : {nome:d.nome, cols:[d.nome+(av ? " · "+av : ""), "—", "—"], w:[46, 30, 24], heads:["Nome", "Devido", "Prazo"], id:d.id, conta:""}; }); };
    // ADIANTAR PRÓXIMO MÊS (Lucas, 30/11/2026): fornecedor ou prestador com data de pagamento mais à frente; o Pix cai nessa data (janela), não na mais antiga em aberto
    var adiantar = adiant.filter(function(x){ return x.destinoId; }).map(function(x){ return Object.assign(folhaDev(x.nome, x.saldo, x.ate, x.destinoId, "Adiantamento · vence "+dm(x.ate)), {janela:x.chave}); });
    var socios = cp.destinos.filter(function(d){ return d.ativo && d.tipo==="FAMILIA"; }).map(socio);   // primeiro: marca os prestadores da família que já aparecem dentro do sócio
    // prestador da família que TAMBÉM tem destino próprio: é o mesmo vínculo. Aparece uma vez só, dentro do sócio responsável.
    var famSoltos = veFam ? vivosD.filter(function(d){ var prF = ctxD(d)==="prestador-familia" ? prestFamDoDestinoPix(s, d) : null; return ctxD(d)==="prestador-familia" && pend[d.id] && !(prF && prestNoSocio[prF.id]); }).map(function(d){ return folhaDev(d.nome, pend[d.id].valor, pend[d.id].prazo, d.id, "", avisoD(d)); }) : [];
    return [{nome:"Empresa", itens:cnpjs}, {nome:"Sócios e família", itens:socios}, {nome:"Prestadores da família", itens:famSoltos}, {nome:"Fornecedores", itens:devedores("fornecedor")}, {nome:"Prestadores da empresa", itens:devedores("prestador")}, {nome:"Produção Casa", itens:devedores("producao")}, {nome:"Representantes", itens:reps()}]
      .concat(proximoMesLiberado(hojeIsoCp()) ? [{nome:"Adiantar próximo mês", itens:adiantar}] : []).filter(function(g){ return g.itens.length; }); };   // o próximo mês só nos últimos 10 dias do mês atual
  // aba Pagamentos do seletor (Marcus, 01/12/2026): tudo que vence até o fim do mês atual, vencidas em aberto e quitadas do mês incluídas; o painel principal segue com vencidos + 15 dias
  // 01/12/2026 (Lucas): os prestadores de serviço (fora da Produção externa) também entram; na lista, fornecedores em cima e prestadores embaixo, com uma linha separando
  var marcaPrest = function(l){ return l.map(function(x){ return Object.assign({}, x, {prestador:true}); }); };
  var fornMesAba = fornecedoresDoMesPf(s.pf, cp, true).concat(marcaPrest(prodRows), marcaPrest(prestadoresProducaoPf(s.pf, cp, true)), prestadoresServicoPf(s.pf, cp, true)).filter(function(x){ return !x.ate || x.ate<=hojeIsoCp().slice(0, 7)+"-31"; }).sort(function(x, y){ return (x.ate||"9999").localeCompare(y.ate||"9999") || y.saldo-x.saldo; });
  var renderParte = function(p){
    var id = p.id, f = p.forma, ld = divDe(id), rest = restDe(id), pl = planos[id] || [], dest = optsDe(f), sug = !ld.length;
    var toDiv = function(x, valor){ return {destinoId:x.destinoId, valor:valor==null ? x.valor : valor, regra:x.regra, conta:x.conta, via:f, parte:id, motivo:x.motivo}; };
    // lista de contas mostrada: o que já foi definido; se nada foi definido e o sistema sugere várias contas, as sugestões aparecem como linhas editáveis
    var lista = ld.length ? ld : (pl.length>1 ? pl.map(function(x){ return toDiv(x); }) : []);
    var restL = r2(p.valor-soma(lista));
    var pk = sel.id+"|"+id, pv = pendV[pk] || [], trava = !!travados[pk], setTrava = function(v){ var n = Object.assign({}, travados); if(v) n[pk] = true; else delete n[pk]; setTravados(n); };   // pv = valores das linhas de conta nova que ainda não têm conta escolhida
    var setPv = function(a){ var n = Object.assign({}, pendV); n[pk] = a; setPendV(n); };
    var dividir = lista.length>1 || dividindo===id;
    var rzHere = !!rzAb && rzAb.pk===pk, rzTot = r2(saldoPedido(sel).saldo+irmaosSel.filter(function(z){ return z.status==="fila"; }).reduce(function(t0, z){ return t0+saldoPedido(z).saldo; }, 0)), hojeRz = hojeIsoCp();
    var isenHere = !!isenAb && isenAb.pk===pk, ROT_ISEN = "Isentar - Vender como Brinde";
    var estadoP = sug ? (pl.length ? "" : "falta definir") : rest>0.009 ? "falta "+BKC(rest) : rest<-0.009 ? "passou "+BKC(-rest) : "";
    var corP = (sug || Math.abs(rest)>0.009) ? "#f5c14b" : "var(--positivo)";
    var aceita = function(){ setDivDe(id, pl.map(function(x){ return toDiv(x); })); setDividindo(""); };
    var aceitaBtn = function(){ var semBk = f==="pix" && (lista.length ? lista : pl).some(function(x){ return semBanco(destinoDe(x.destinoId), x.conta); }), semCt = !(lista.length || pl.length); return e("button",{key:"ok", type:"button", disabled:semBk || semCt, onClick:function(){ if(sug && pl.length) aceita(); setTrava(true); }, title:semCt ? "Escolha a conta antes de confirmar" : semBk ? "Escolha o banco antes de confirmar" : "Confirmar este pagamento", className:"grid h-[22px] w-[5.25rem] place-items-center px-1.5 text-[13px] leading-none text-primary hover:bg-primary/20 disabled:opacity-40"}, "Confirmar"); };
    var BTN_L = "grid h-[22px] place-items-center whitespace-nowrap px-1.5 text-[13px] leading-none ";
    var pagoBtn = function(){ return !ehDesc && !p.isenta && !isenHere && c.edita && !c.exemplo ? e("button",{key:"pg", type:"button", title:"A revendedora já pagou: registra o valor, a data, a conta que recebeu e o comprovante, aqui na linha", onClick:function(){ setRzAb({pk:pk, valor:rzTot, data:hojeRz, comp:null}); }, className:BTN_L+"w-[3rem] hover:bg-white/10"}, "Pago") : null; };
    var rzOk = function(un){ return !!rzAb && rzAb.valor>0 && rzAb.valor<=rzTot+0.009 && !!rzAb.data && !!un && !!un.destinoId; };
    var rzBtns = function(un){ var irmIds = irmaosSel.filter(function(z){ return z.status==="fila"; }).map(function(z){ return z.id; });
      return grupoBtn(   // 07/12/2026 (Marcus, P0): sem anexo no Direcionar
        e("button",{key:"rg", type:"button", disabled:!rzOk(un), title:rzOk(un) ? "Registra o recebimento. Não é nova cobrança" : "Escolha a conta que recebeu, o valor e a data", onClick:function(){ var aRz = {op:"realizado", id:sel.id, ids:irmIds.length ? [sel.id].concat(irmIds) : undefined, valor:rzAb.valor, data:rzAb.data, destinoId:un.destinoId, conta:un.conta||"", via:f, comprovante:rzAb.comp ? {nome:rzAb.comp.nome, url:rzAb.comp.url} : null, por:c.por}; var mRz = recusaDaAcao(s, aRz); if(mRz){ setErro(mRz); return; } setErro(""); c.d(Object.assign({type:"DP"}, aRz)); setRzAb(null); }, className:BTN_L+"text-primary hover:bg-primary/20 disabled:opacity-40"}, "Registrar"),
        e("button",{key:"rx", type:"button", "aria-label":"Voltar", title:"Voltar sem registrar", onClick:function(){ setRzAb(null); }, className:BTN_L+"hover:bg-white/10"}, "✕")); };
    var sLkP = f==="link" ? solLink(sel) : null;   // 07/12/2026: pedido de link deste pagamento
    var linkBtn = function(){ if(f!=="link" || !c.edita || c.exemplo || p.isenta || linkVivo(sLkP)) return null; var lnK = (function(){ var i = iReal(p); if(lfSel && sel.linhas && i>=0) return lfSel.linhas[sel.linhas[i]]; var l0 = lfDe(sel); return (l0 && sel.pid) ? (l0.linhas||[]).filter(function(q){ return q.pid===sel.pid && q.forma==="link"; })[0] || null : null; })();
      var lsK = lista.length ? lista : pl, ctK = lsK[0] ? rotuloD(s, destinoDe(lsK[0].destinoId), lsK[0].conta||"") : "";
      return e("button",{key:"lk", type:"button", title:sLkP ? "O link anterior não vale mais: pede outro link para este mesmo pagamento" : "Pede o link ao setor Link de pagamento com os dados deste pagamento", onClick:function(){ var dirLk = partes.length===1 && lsK.length && Math.abs(soma(lsK)-p.valor)<0.01, divLk = dirLk ? expande(lsK.map(function(x){ return toDiv(x); })) : null;
        if(dirLk){ var mLk = recusaAoDirecionar(s, sel.id, divLk, c.por); if(mLk){ setErro(mLk); return; } }   // 20/12/2026: recusa perguntada ANTES de pedir o link e de despachar (antes o link era pedido e o pedido ficava na fila sem a conta)
        setErro(""); pedirLink(sel, p, lnK, ctK);
        if(dirLk){ c.d({type:"DP", op:"divisao", id:sel.id, divisoes:divLk}); c.d({type:"DP", op:"confirma", id:sel.id, por:c.por}); } }, className:BTN_L+"w-[4.5rem] text-primary hover:bg-primary/20"}, sLkP ? "Novo link" : "Pedir link"); };
    var editarBtn = function(){ return e("button",{key:"ed", type:"button", onClick:function(){ setTrava(false); }, title:"Abrir para editar de novo", className:"grid h-[22px] place-items-center px-1.5 text-[13px] leading-none hover:bg-white/10"}, "Editar"); };
    var grupoBtn = function(){ return e("div",{className:"inline-flex h-[22px] items-stretch divide-x divide-border overflow-hidden rounded-md border border-border bg-card"}, Array.prototype.slice.call(arguments)); };   // botões juntos numa caixa com borda (Marcus, 12/11/2026: nada de botão avulso)
    // DESCONTO NA DIFERENÇA DO BRINDE (Lucas, 01/12/2026): quem direciona escolhe Desconto; a diferença não é cobrada, não leva conta e o atendimento não pede comprovante
    var ehDesc = f==="desconto";
    var formaOrig = function(){ var i = iReal(p), ln = lfSel && sel.linhas && i>=0 ? lfSel.linhas[sel.linhas[i]] : null, fl = ln && ln.forma; return fl==="link" ? "link" : (fl==="credito" || fl==="debito") ? "maquininha" : "pix"; };
    var poeForma = function(fm){ setDivDe(id, []); setPv([]); setDividindo(""); setEdKey(""); c.d({type:"DP", op:"parte_forma", id:sel.id, n:iReal(p), forma:fm, brinde:!!p.brinde, por:c.por}); };
    var muda = function(m){
      if(m==="isentar"){ setIsenAb({pk:pk, valor:p.valor}); return; }
      if(m==="desconto"){ poeForma("desconto"); return; }
      if(/^f:/.test(m)){ poeForma(m.slice(2)); return; }   // 02/12/2026 (Lucas): quem responde troca a forma de qualquer pagamento (Pix, cartão, link)
      if(ehDesc){ poeForma(formaOrig()); return; }
      if(m==="inteiro"){ if(lista.length>1) setDivDe(id, [Object.assign({}, lista[0], {valor:p.valor})]); setPv([]); setDividindo(""); setEdKey(""); return; }
      var base = lista.length ? lista : (pl.length ? [toDiv(pl[0], p.valor)] : []);
      if(base.length===1){ var meio = r2(base[0].valor/2); setDivDe(id, [Object.assign({}, base[0], {valor:r2(base[0].valor-meio)})]); setPv([meio]); }
      else if(base.length>1) setDivDe(id, base);
      else { var m1 = r2(p.valor/2); setPv([m1, r2(p.valor-m1)]); }
      setDividindo(id); };
    // 02/12/2026 (Lucas: "não consigo alterar a forma de pagamento"): a forma é um menu próprio na coluna Pagamento (antes ficava escondida dentro do menu Inteiro/Dividir)
    var formaOrigP = p.pedida || (ehDesc ? formaOrig() : f), nosForma = [[formaOrigP, {pix:"Pix", maquininha:"Cartão (maquininha)", link:"Link de pagamento"}[formaOrigP] || "Pix"]].concat(c.edita && !p.junto && p.brinde ? [["isentar", "Isentar - Vender como Brinde"]] : []).map(function(o){ return {nome:o[1], id:(o[0]==="desconto" || o[0]==="isentar") ? o[0] : "f:"+o[0], conta:""}; });
    var podeForma = c.edita && !trava && !p.junto && !(p.isenta && vivos(sel.isencoes).some(function(z){ return z.auto && z.n===iReal(p); }));
    var nosChave = [{nome:"Inteiro", id:"inteiro", conta:""}, {nome:"Dividir", id:"dividir", conta:""}], txtChave = p.isenta || isenHere ? "—" : ehDesc ? "Desconto" : dividir ? "Dividir" : "Inteiro";
    var chave = p.brinde ? e("span",{className:NOME+" whitespace-nowrap"}, "Diferença do brinde") : c.edita && !trava && !ehDesc && !isenHere ? e(SeletorConta,{nos:nosChave, texto:txtChave, rotulo:"Inteiro ou dividir "+rotuloParte(p), titulo:"Contas", centro:true, larg:150, compacto:true, onEscolher:function(v){ muda(v); }}) : e("span",{className:NOME}, txtChave);
    // 01/12/2026 (Marcus): forma fixa, só texto. Diferença do brinde: a forma registrada em cima e "Diferença do brinde" menor embaixo
    var celPag = e("div",{title:(p.pedida && p.pedida!==p.forma ? "Pedido em "+formaLonga(p.pedida)+". " : "")+(sel.formaMudouEm && iReal(p)===0 ? (sel.mudouTipo==="valor" ? "Valor alterado por " : "Forma trocada por ")+nomePropio(sel.formaMudouPor||"quem pediu") : ""), className:"flex w-full flex-col items-center justify-center whitespace-nowrap text-center"}, e("div",{className:(podeForma ? "flex w-full" : "inline-flex")+" flex-wrap items-center justify-center gap-x-1.5"}, podeForma ? e(SeletorConta,{nos:nosForma, texto:p.isenta || isenHere ? ROT_ISEN : ehDesc ? "Desconto" : p.brinde ? formaReg(p) : rotuloParte(p), rotulo:"Forma de pagamento de "+rotuloParte(p), titulo:"Forma de pagamento", semQuebra:true, centro:true, larg:180, compacto:true, onEscolher:function(v){ if(v==="isentar"){ muda(v); return; } setIsenAb(null); if(v!=="f:"+f && !(v==="desconto" && ehDesc)) muda(v); }}) : e("span",{className:"whitespace-nowrap text-[13px] leading-snug"}, p.isenta ? ROT_ISEN : p.brinde ? formaReg(p) : rotuloParte(p))));
    var semBanco = function(d, conta){ return !!d && d.tipo==="CNPJ" && String(d.cnpjId).toUpperCase()!=="ITM" && (contasPorCnpj[d.cnpjId]||[]).length>0 && !(bancoDeConta(conta) || bancoDeConta(d.banco) || d.banco); };
    var rotuloEscolha = function(d, conta){ var padE = rotuloPixPadrao(s, d, conta); if(padE) return padE; var ffx = s.ff || {}; if(d.tipo==="FAMILIA" && conta){ var cbx = (ffx.contasBanc||[]).filter(function(z){ return z.nome===conta && z.prestadorId; })[0], prx = cbx ? (ffx.prest||[]).filter(function(z){ return z.id===cbx.prestadorId; })[0] : (ffx.prest||[]).filter(function(z){ return z.nome===conta && z.responsavelId===d.personaId; })[0]; if(prx) return rotuloPrestadorFamilia(d.nome, prx.nome, cbx ? cbx.nome : ""); } var tx = comDica(rotuloDestino(d, conta), d); if(d.tipo==="CNPJ") tx = String(tx).replace(/ · /g, " - "); return f==="pix" && semBanco(d, conta) ? tx+" - Escolher banco" : tx; };
    var seletor = function(valorAtual, contaAtual, onEscolher, primeiro, rotulo){ var d = valorAtual ? destinoDe(valorAtual) : null, txt = d ? rotuloEscolha(d, contaAtual) : primeiro;
      // 01/12/2026 (Marcus): rótulo só com o nome curto; favorecido e forma da DevMaster ficam na dica; sem chave Pix cadastrada, a linha diz qual cadastro falta
      var chv = d && d.tipo==="FORNECEDOR" ? (chavesDoDestino(s, d)[0] || null) : null, dicaX = (chv && chv.fav ? "Favorecido: "+chv.fav+". " : "")+(d && escritaDm(d) ? "Forma na DevMaster: "+escritaDm(d) : ""), faltaChv = !!d && d.tipo==="FORNECEDOR" && !/^Pontual/i.test(d.nome||"") && !chv;
      // 05/12/2026 (Marcus): a aba Sugestões saiu do seletor (só Pagamentos e Contas); a sugestão do sistema continua pré-selecionada na célula e só vale quando o Financeiro confirma
      var pagAbas = fornMesAba.map(function(x){ return {id:x.id, nome:x.nome, total:x.aPagar, pago:x.pago, falta:x.saldo, limite:x.ate ? x.ate.slice(8,10)+"/"+x.ate.slice(5,7) : "", destinoId:x.destinoId, prestador:!!x.prestador, representante:!!x.representante, janela:x.janela||""}; }).concat(adiant.filter(function(x){ return x.destinoId && x.saldo>0.005 && x.ate && x.ate>hojeIsoCp().slice(0, 7)+"-31"; }).map(function(x){ return {id:"adi|"+(x.chave||x.nome+x.ate), nome:x.nome+" · adiantamento", total:x.saldo, pago:0, falta:x.saldo, limite:x.ate.slice(8,10)+"/"+x.ate.slice(5,7), destinoId:x.destinoId, prestador:!!x.prestador, representante:false, janela:x.chave||""}; }));   // 05/12/2026 (Marcus): também o que vence no mês seguinte (Adiantar próximo mês), sem repetir o que já está acima
      var ctsAbas = f==="pix" ? arvoreDe("pix").reduce(function(t, g){ return /^empresa$/i.test(g.nome) ? t.concat(g.itens) : /fam[ií]lia/i.test(g.nome) ? t.concat([g]) : t; }, []) : [];
      var base = c.edita && !trava && f==="pix" ? e("div",{title:dicaX, className:"w-full"}, e(SeletorContaAbas,{pagamentos:pagAbas, contas:ctsAbas, carregando:!s.saldosContas, fmt:BKC, texto:txt, rotulo:rotulo, onEscolher:onEscolher, vazio:!d}))
        : c.edita && !trava ? e("div",{title:dicaX, className:"w-full"}, e(SeletorConta,{nos:arvoreDe(f), centro:true, larg:580, texto:txt, rotulo:rotulo, onEscolher:onEscolher, vazio:!d, compacto:true})) : e("span",{className:NOME, title:dicaX}, d ? txt : "—");
      return faltaChv ? e("div",{className:"flex w-full flex-col items-center gap-0.5"}, base, e("span",{className:"text-[11px]", style:{color:"#f5c14b"}}, "Falta a chave Pix no cadastro de "+d.nome)) : base; };
    var txtValor = function(v){ var cr = sel && sel.corr && (sel.divisoes||[]).length<=1 ? sel.corr : null, cn = "whitespace-nowrap text-[13px] tabular-nums";   // 05/12/2026: valor corrigido (IA ou Marcus) em vermelho com tooltip
      return e("div",{className:"flex justify-center"}, cr ? e(ValorCorrigido,{texto:BKC(v), corr:cr, informadoPor:(lfDe(sel)||{}).por || "", className:cn}) : e("span",{className:cn}, BKC(v))); };
    // Sugestão (Marcus, 12/11/2026: "ruim de ler, organize"): uma caixa com borda por sugestão: o NOME da conta em negrito e o motivo embaixo, em linhas separadas
    var fmtSug = function(x, k){ var nm = String(destinoDe(x.destinoId).nome||""), ix = nm.indexOf(" · "), l1 = ix>=0 ? nm.slice(0, ix) : nm, l2 = ix>=0 ? nm.slice(ix+3) : ""; return e("div",{key:k, title:String(x.motivo||""), className:"flex w-full items-center justify-center gap-1 whitespace-nowrap text-center text-[13px] leading-snug"}, e("span",null, l1), l2 ? e("span",null, "· "+l2) : null); };   // sempre o CNPJ em cima e o nome embaixo (Marcus, 16/11/2026); o motivo inteiro fica na dica
    var sugTxt = pl.length ? e("div",{className:"flex w-full flex-col"}, pl.map(function(x, k){ return fmtSug(x, k); })) : e("div",{title:"Nenhuma sugestão serviu. Escolha a conta.", className:"w-full text-center text-[13px] leading-snug"}, notasPlano[id] || "Sem sugestão");
    var txtSug = function(s){ return s ? e("div",{className:"w-full text-center text-[13px] leading-snug"}, s) : null; };
    var primeiroRot = f==="pix" ? "Escolha a conta" : "Escolha o CNPJ";
    var linhas = [];
    var isenDe = p.isenta ? vivos(sel.isencoes).filter(function(z){ return z.total && z.n===iReal(p); })[0] : null;
    if(p.isenta){ celPag = e("span",{className:NOME}, "Isenção"); chave = e("span",{className:NOME}, "Brinde"); }   // 07/12/2026 (Marcus): pedido ainda na fila com a parte isenta mostra o mesmo da linha confirmada: Isenção · Brinde · — · — · Isentado
    if(isenHere){
      linhas.push(linha("u", celPag, e("span",{className:NOME}, "Não se aplica"), e(CampoDinheiro,{value:isenAb.valor || null, label:"Valor a isentar", className:CAMPO+" text-right tabular-nums", onChange:function(v){ setIsenAb({pk:pk, valor:Math.min(v||0, p.valor)}); }}), txtSug(""),
        grupoBtn(e("button",{key:"oi", type:"button", disabled:!(isenAb.valor>0), title:"Confirma a isenção deste valor: não é dinheiro recebido", onClick:function(){ var aIs = {op:"isentar", id:sel.id, n:iReal(p), brinde:!!p.brinde, valor:isenAb.valor, motivo:"Vender como brinde", por:c.por}; var mIs = recusaDaAcao(s, aIs); if(mIs){ setErro(mIs); return; } setErro(""); c.d(Object.assign({type:"DP"}, aIs)); setIsenAb(null); }, className:"grid h-[22px] place-items-center whitespace-nowrap px-1.5 text-[13px] leading-none text-primary hover:bg-primary/20 disabled:opacity-40"}, "Confirmar"), e("button",{key:"vi", type:"button", "aria-label":"Voltar", title:"Voltar sem isentar", onClick:function(){ setIsenAb(null); }, className:"grid h-[22px] place-items-center px-1.5 text-[13px] leading-none hover:bg-white/10"}, "✕"))));
    } else if(p.isenta){
      linhas.push(linha("u", celPag, e("span",{className:NOME}, "—"), txtValor(p.valor), txtSug(""), c.edita && isenDe && !isenDe.auto ? grupoBtn(e("button",{key:"df", type:"button", title:"Desfaz a isenção: o valor volta a ser cobrado e o histórico fica guardado", onClick:function(){ c.d({type:"DP", op:"isenta_desfaz", id:sel.id, iid:isenDe.id, por:c.por}); }, className:"grid h-[22px] place-items-center whitespace-nowrap px-1.5 text-[13px] leading-none hover:bg-white/10"}, "Desfazer")) : null));
    } else if(ehDesc){
      linhas.push(linha("u", celPag, e("span",{className:NOME}, "Sem conta: a revendedora não paga a diferença"), txtValor(p.valor), txtSug(""), null));
    } else if(!dividir){
      var un = ld.length ? ld[0] : (pl.length ? pl[0] : null);
      linhas.push(linha("u", celPag, seletor(un ? un.destinoId : "", un ? (un.conta||"") : "", function(v, cta, no){ setDivDe(id, [{destinoId:v, valor:p.valor, regra:0, conta:cta, via:f, parte:id, janela:(no && no.janela) || "", obrigacaoId:(no && no.obrigacaoId) || "", motivo:(un && un.destinoId===v && !cta) ? un.motivo : "Escolhida por você"}]); }, primeiroRot, "Conta para "+rotuloParte(p)),
        rzHere ? e(CampoDinheiro,{value:rzAb.valor || null, label:"Valor recebido", className:CAMPO+" text-right tabular-nums", onChange:function(v){ setRzAb(Object.assign({}, rzAb, {valor:v})); }}) : txtValor(p.valor), rzHere ? {st:e("input",{type:"date", value:rzAb.data, max:hojeRz, "aria-label":"Data do pagamento", className:CAMPO+" w-full min-w-0 text-center", onChange:function(ev){ setRzAb(Object.assign({}, rzAb, {data:ev.target.value})); }})} : txtSug(sugTxt),
        rzHere ? rzBtns(un) : c.edita ? e(Fragment,null, grupoBtn.apply(null, trava ? [editarBtn()] : [juntarBtn(sel), linkBtn(), aceitaBtn()].filter(Boolean)), painelJuntar(sel)) : null));
    } else {
      // Dividir: cada linha tem conta e valor editável; a linha nova já nasce com valor, mesmo sem conta. O + fica só na última linha.
      var rs = lista.map(function(x){ return {x:x, val:x.valor}; }).concat(pv.map(function(v){ return {val:v}; }));
      var grava = function(a){ setDivDe(id, a.filter(function(q){ return q.x; }).map(function(q){ return Object.assign({}, q.x, {valor:q.val}); })); setPv(a.filter(function(q){ return !q.x; }).map(function(q){ return q.val; })); };
      var copia = function(){ return rs.map(function(q){ return {x:q.x, val:q.val}; }); };
      var tira = function(k){ var a = copia(), saiu = a[k].val; a.splice(k, 1);
        if(a.length<2){ if(a.length && a[0].x) setDivDe(id, [Object.assign({}, a[0].x, {valor:p.valor})]); else setDivDe(id, []); setPv([]); setDividindo(""); setEdKey(""); return; }
        a[a.length-1].val = r2(a[a.length-1].val+saiu); grava(a); };
      var mais = function(){ var a = copia(), falta = r2(p.valor-a.reduce(function(tt, q){ return tt+q.val; }, 0));
        if(falta>0.004) a.push({val:falta}); else { var u = a[a.length-1], meio = r2(u.val/2); u.val = r2(u.val-meio); a.push({val:meio}); } grava(a); };
      var muda1 = function(k, v){ var a = copia(), nv = r2(Math.min(v || 0, p.valor)); a[k].val = nv; if(a.length===2) a[1-k].val = r2(p.valor-nv); grava(a); };
      rs.forEach(function(q, k){ var x = q.x, d = x ? destinoDe(x.destinoId) : null, ultima = k===rs.length-1, rotC = "Conta "+(k+1)+" de "+rotuloParte(p);
        var contaCel = x ? seletor(x.destinoId, x.conta||"", function(v, cta, no){ var a = copia(); a[k].x = Object.assign({}, x, {destinoId:v, conta:cta, janela:(no && no.janela) || "", obrigacaoId:(no && no.obrigacaoId) || "", motivo:"Escolhida por você"}); grava(a); }, primeiroRot, rotC)
          : seletor("", "", function(v, cta, no){ var a = copia(); a[k].x = {destinoId:v, valor:q.val, regra:0, conta:cta, via:f, parte:id, janela:(no && no.janela) || "", obrigacaoId:(no && no.obrigacaoId) || "", motivo:"Escolhida por você"}; grava(a); }, primeiroRot, rotC);
        var valCel = c.edita && !trava ? e(CampoDinheiro,{value:q.val || null, label:"Valor da conta "+(k+1), disabled:!c.edita, className:CAMPO+" text-right tabular-nums", onChange:function(v){ muda1(k, v); }}) : txtValor(q.val);
        var acoes = !c.edita ? null : trava ? (k===0 ? grupoBtn(editarBtn()) : null) : (sug && x && k===0) ? grupoBtn(aceitaBtn()) : grupoBtn(e("button",{key:"x", type:"button", "aria-label":"Tirar a conta "+(k+1), title:"Tirar esta conta", onClick:function(){ tira(k); }, className:"grid h-6 w-6 place-items-center text-[13px] hover:bg-white/10"}, "✕"),
          ultima ? e("button",{key:"m", type:"button", title:"Adicionar mais uma conta", "aria-label":"Adicionar mais uma conta", onClick:mais, className:"grid h-6 w-6 place-items-center text-[13px] text-primary hover:bg-primary/20"}, "+") : null, ultima && x ? aceitaBtn() : null);
        linhas.push(linha(sel.id+"|"+id+"|"+k, null, contaCel, valCel, txtSug(k===0 ? sugTxt : ""), acoes)); });
    }
    var span = {gridRow:"span "+linhas.length};
    // 07/12/2026 (Marcus): toda linha tem as nove células; Parcelas e Data vêm da linha do acerto (cartão e link) ou do dia do pagamento informado
    var lnP = (function(){ var i = iReal(p); if(lfSel && sel.linhas && i>=0) return lfSel.linhas[sel.linhas[i]]; var l0 = lfDe(sel); return (l0 && sel.pid) ? (l0.linhas||[]).filter(function(q){ return q.pid===sel.pid && (f==="link" ? q.forma==="link" : /credito|debito/.test(q.forma||"")); })[0] || null : null; })();
    var parTxt = (f==="maquininha" || f==="link") ? ((lnP && Number(lnP.parcelas)>1) ? lnP.parcelas+"x" : (lnP && lnP.forma==="debito") ? "Débito" : "1x") : "—";
    var datTxt = p.isenta ? (isenDe ? dMs(isenDe.ts) : "—") : sel.dataPagamento ? dtBr(sel.dataPagamento) : (lnP && lnP.data) ? dtBr(lnP.data) : "—";
    var CELP = CEL.replace("bg-card", p.brinde ? "bg-[#2b2414]" : "bg-[#15213a]");   // Pagamento e Modo ocupam todas as linhas da parte quando ela é dividida
    return e(Fragment,{key:id}, e("div",{className:CELP, style:span}, celPag), e("div",{className:CELP, style:span}, chave),
      linhas.map(function(L){ return [e("div",{key:L.k+"c", className:CELP}, L.b), e("div",{key:L.k+"v", className:CELP}, (linhas.length===1 && edLinha(sel, null)) || L.c2), e("div",{key:L.k+"q", className:CELP+" whitespace-nowrap tabular-nums"}, parTxt), e("div",{key:L.k+"d", className:CELP+" tabular-nums"}, datTxt), e("div",{key:L.k+"m", className:CELP, title:sel.comprovanteIncorreto ? (sel.comprovanteIncorreto.motivo || "O arquivo enviado não é deste pagamento") : "Comprovante do acerto", style:sel.comprovanteIncorreto ? {color:"#f5c14b"} : undefined}, sel.comprovanteIncorreto ? e("button",{type:"button", className:"underline", title:"Abre o arquivo original que a representante anexou (está no rascunho dela; marcado como incorreto)", onClick:function(ev){ ev.stopPropagation(); chamar("GET", "/comprovantes/original?kit="+encodeURIComponent(sel.kitId||"")+"&pid="+encodeURIComponent(sel.pid||"")).then(function(r){ setVerComp({nome:nomePropio(String(sel.revendedora||""))+" · arquivo original, incorreto", lista:[{nome:r.nome, url:r.url}], analises:[null]}); }).catch(function(){ setErro("Arquivo original não encontrado no rascunho da representante."); }); }}, "Comprovante incorreto · ver") : (p.brinde || p.isenta || ehDesc) ? "—" : celCompSel(), linhas.length===1 && !(p.brinde || p.isenta || ehDesc) ? editarSel() : null), e("div",{key:L.k+"t", className:CELP, style:{color:p.isenta ? "#7cc4ff" : trava || ehDesc ? "var(--positivo)" : "#f5c14b"}}, (L.d2 && L.d2.st) ? L.d2.st : (sLkP && linkVivo(sLkP) && ROT_LINK[sLkP.status]) ? ROT_LINK[sLkP.status][0] : p.isenta ? (vivos(sel.isencoes).some(function(z){ return z.auto && z.n===iReal(p); }) ? "Isentado" : "Isentado") : isenHere ? "A isentar" : ehDesc ? "Desconto" : trava ? "Direcionada" : "A direcionar"), e("div",{key:L.k+"a", className:CELP+" right-0 z-10 border-l border-border"}, souMarcus && linhas.length===1 && sel.pid && lfDe(sel) ? e("div",{className:"inline-flex items-center gap-1"}, L.e2, e(MenuAcoesLinha,{itens:itensMarcus(sel, null), perigo:[]})) : L.e2)]; }));   // Corrigir pagamento: edita o valor na própria linha   // coluna Confirmar fixa à direita: em tela estreita o botão nunca some (Marcus, 12/11/2026)
  };
  var dividaSel = !sel ? 0 : r2([sel].concat(irmaosTopo(sel)).filter(function(y, i, a){ return a.indexOf(y)===i && y.status!=="cancelado"; }).reduce(function(t, y){ return t+(Number(y.divida)||0); }, 0));   // 07/12/2026: dívida anterior paga neste acerto
  var RL = function(rot, val, cor, quebra){ return e(Fragment,{key:"rl"+rot}, e("div",{className:CEL+" col-span-1 justify-center whitespace-nowrap border-b border-border text-center !text-[11px]"}, rot), e("div",{className:CEL+" justify-center "+(quebra ? "min-w-0 whitespace-normal break-words leading-tight" : "whitespace-nowrap")+" border-b border-border text-center tabular-nums !text-[11px]", style:cor ? {color:cor} : undefined}, val)); };
  var FORMA_ROT = {pix:"Pix", link:"Link", maquininha:"Maquininha"};   // Resumo: linhas todas da mesma espessura e Falta pagar na cor normal (Marcus, 12/11/2026)
  var corFalta = !div.length ? "#f5c14b" : fechado ? "var(--positivo)" : "#f5c14b";
  var avisoTxt = erro ? {t:erro, cor:"var(--negativo)"} : mistura ? {t:"Atenção: mistura conta que fatura (CNPJ) com conta que não fatura.", cor:"#f5c14b"} : {t:"—", cor:""};
  // PEDIDO ABERTO em grade com linhas (Marcus, 11/11/2026, layout A): tudo em células com título; nenhum texto solto. Quem e quando | Resumo e Pagamentos | Rodapé de envio.
  var BOTAO_OK = "h-6 whitespace-nowrap rounded-md border px-3 text-[13px] leading-none ";
  var botaoAtend = null;   // os botões Atendimentos e Testar alerta saíram do topo (Marcus, 26/11/2026)
  // DESTINO DO PIX JÁ PAGO (Marcus, 01/12/2026): 1) o que o próprio pagamento guarda (obs = conta decidida; destinoId/conta); 2) o lançamento original do acerto (mesma forma e valor, na ordem);
  // 3) outro pedido já direcionado do mesmo acerto; 4) "Destino a conferir". Nunca usa a sugestão de hoje e nunca gera baixa.
  var destinoPago = function(q, n){
    var d0 = String(q.obs||"").trim(); if(d0) return d0;
    if(q.destinoId) return rotuloD(s, destinoDe(q.destinoId), q.conta||"");
    var ig = function(z){ return z.forma===q.forma && Math.abs((z.valor||0)-(q.valor||0))<0.005; }, k = (sel.pagos||[]).slice(0, n).filter(ig).length;
    var lf = lfDe(sel);   // 12/12/2026 (acerto 749): a mesma busca do resto da tela (o lançamento da representante é "LFR_P"+kit)
    var ls = lf ? (q.linha!=null && lf.linhas[q.linha] ? [lf.linhas[q.linha]] : lf.linhas.filter(function(l){ return l.tipo==="pagamento" && !l.isento && ig(l); })) : [], lx = q.linha!=null ? ls[0] : ls[k];
    var dl = lx ? (lx.partes||[]).map(function(z){ return String(z.descricao||"").trim(); }).filter(Boolean).join(" + ") : ""; if(dl) return dl;
    var od = dp.pix.filter(function(y){ return y.id!==sel.id && y.status==="direcionado" && ((sel.internoId && y.internoId===sel.internoId) || (sel.kitId && y.kitId===sel.kitId)) && Math.abs((y.valor||0)-(q.valor||0))<0.005; })[k];
    var dd = od ? (od.divisoes||[]).map(function(z){ return rotuloD(s, destinoDe(z.destinoId), z.conta||""); }).filter(Boolean).join(" + ") : ""; if(dd) return dd;
    return "Destino a conferir"; };
  var ROTS_VAZIO = ["Direcionador", "Revendedora", "Origem", "Responsável", "Vendas", "A pagar", "Já pago", "Falta pagar", "A direcionar"];   // sem pedido selecionado o painel continua inteiro, com os campos em branco (Marcus, 30/11/2026)
  // UMA LINHA POR PAGAMENTO DO ACERTO ABERTO (Marcus, 05/12/2026): qualquer acerto dos quatro blocos abre inteiro em cima, sem modo só leitura. As ações seguem a situação de cada pagamento:
  // na fila = Direcionar, Juntar, Pago, Isentar; direcionado ou em conferência = Confirmar (com ou sem comprovante), Rejeitar, Editar (reabre), Pago, Isentar, Juntar/Separar; confirmado = só consulta e Reabrir confirmação.
  var confSel = !!sel && (function(){ var l0 = lfDe(sel); return !!(l0 && l0.conferido); })();
  // UMA LINHA POR PAGAMENTO NO TOPO (Marcus, 05/12/2026): cada pagamento ou divisão efetiva (parte do lançamento = forma + conta + valor + comprovante) é uma linha, com status e ações próprios.
  // Só o Pix juntado pelo Juntar Pix divide uma transferência e um comprovante. Isenção (brinde) é uma linha à parte, sem comprovante. Nenhum valor muda: a soma das linhas é o total do pedido.
  var mudaPartes = function(l, ps, fn){ var por = {}; ps.forEach(function(p){ (por[p.li] = por[p.li] || []).push(p.pj); });
    Object.keys(por).forEach(function(li){ var q = l.linhas[li]; if(!q || !q.partes) return; c.d({type:"FIN_LINHA", id:l.id, i:Number(li), patch:{partes:q.partes.map(function(p, k){ return por[li].indexOf(k)>=0 ? fn(p) : p; })}, por:c.por}); }); };
  var confirmaSub = function(y, sb){ var l = lfDe(y); if(!l || !sb.ps || !sb.ps.length) return; if(avisaSemComp(l, sb.ps.map(function(p){ return l.linhas[p.li]; }).filter(function(q, i, a){ return q && a.indexOf(q)===i; }), y)) return; if(y.status==="fila" && y.internoId) c.d({type:"DP", op:"efetiva_isencao", id:y.id, por:c.por}); c.d({type:"FIN_ETAPA", id:l.id, patch:Object.assign({etapaComprovantes:true, finalizado:true, finalizadoTs:Date.now()}, l.finalizado ? {} : {viaConfere:true})}); mudaPartes(l, sb.ps, function(p){ return Object.assign({}, p, {ok:true, confPor:c.por||"", confEm:Date.now()}); }); };   // 05/12/2026: guarda quem e quando confirmou; não depende da DevMaster
  var desfazSub = function(y, sb){ var l = lfDe(y); if(!l || !sb.ps) return; mudaPartes(l, sb.ps, function(p){ return Object.assign({}, p, {ok:false}); }); };
  // COMPROVANTES PELA DIREÇÃO (Marcus, 07/12/2026): menu "Ações" da linha, só a conta do Marcus. Grava pela rota do servidor (POST /api/pagamentos/comprovantes), que confere o ID de novo,
  // guarda o original e o histórico e não muda valor, conta, confirmação nem baixa. Adicionar e Substituir abrem direto a escolha do arquivo; Retirar pede confirmação na própria linha.
  var alvoComp = function(y, sb){ var l = lfDe(y); if(!l) return null; if(sb && sb.ps && sb.ps.length) return {l:l, i:sb.ps[0].li, j:sb.ps[0].pj};
    var t = null, vazio = null; pagLinhas(l, y).forEach(function(q){ (q.partes||[]).forEach(function(p, k){ var x = {l:l, i:l.linhas.indexOf(q), j:k, p:p}; if(!t) t = x; if(!vazio && !p.comprovante) vazio = x; }); });
    if(!t && y.internoId && Array.isArray(y.linhas)) y.linhas.forEach(function(i){ var q = l.linhas[i]; if(!t && q && !q.isento && (q.partes||[]).length) t = {l:l, i:i, j:0}; });   // diferença do brinde paga à parte
    return vazio || t; };
  var compDirecao = function(y, sb, acao, cm, motivo){ var a0 = alvoComp(y, sb); if(!a0) return; setErro("");
    chamar("POST", "/pagamentos/comprovantes", {lfId:a0.l.id, i:a0.i, j:a0.j, acao:acao, alvo:0, comp:cm ? {nome:cm.nome, url:cm.url} : null, motivo:motivo || ""}).then(function(r){ if(r && r.itens) c.d({type:"SYNC_MODULO", chave:"pag", conteudo:r.itens}); if(r && r.revisar) setErro("Comprovante alterado em pagamento já confirmado: ficou marcado para revisão."); },
      function(err){ setErro((err && err.message) || "Não consegui alterar o comprovante."); }); };
  // 07/12/2026 (Marcus, organização das ações): coluna Ações = só financeiro (Corrigir pagamento é só do Marcus); coluna Comprovante = ⋯ só de arquivo.
  // EDITAR PAGAMENTO (Marcus, 08/12/2026): uma edição só, na própria linha: Pagamento, Modo, Conta, Valor, Parcelas e Data, com Salvar e Cancelar. Não confirma nada. Confirmados: reabrir a conferência antes.
  var EDICAO_POR_LINHA = false;   // 08/12/2026 (Marcus): a edição é uma só, pelo botão "Editar acerto" do cabeçalho (pages/dp/EditorAcerto.js)
  var itensMarcus = function(y, sb, conf){ return EDICAO_POR_LINHA && souMarcus && !conf && y.pid && lfDe(y) && qDaLinha(y, sb) && !(sb && sb.grp) ? [{rot:"Editar pagamento", onClick:function(){ var q0 = qDaLinha(y, sb), f0 = sb ? sb.fq : (y.modo || (q0 && q0.forma) || y.forma), t0 = ehCartao(f0) ? "maquininha" : f0==="link" ? "link" : "pix";
    var pt0 = sb && sb.ps && sb.ps.length ? (q0.partes||[])[sb.ps[0].pj] : (q0.partes||[])[0];
    setErro(""); setCorrCt(""); setEdFm({rk:y.id+(sb ? "|"+sb.k : ""), tipo:t0, modo:t0==="maquininha" && (f0==="credito" || f0==="debito") ? f0 : "", par:Number(y.parcelas || q0.parcelas) || 0, valor:reaisBR(q0.valor), data:String((pt0 && pt0.dataPagamento) || q0.data || "").slice(0, 10), conta:null}); }}] : []; };
  // linha do lançamento (lf_) deste pagamento: a da parte (sb) ou a do mesmo código (pid)
  var qDaLinha = function(y, sb){ var l = lfDe(y); if(!l) return null; if(sb && sb.ps && sb.ps.length) return l.linhas[sb.ps[0].li] || null; return y.pid ? (l.linhas||[]).filter(function(q){ return q && q.pid===y.pid; })[0] || null : null; };
  // grava a correção de tipo e parcelas: no lançamento (fonte do acerto da representante e do Consolidado) e no pedido do Direcionar, cada um com orig + histórico {ts, por, de, para}.
  // Valor, conta, comprovante, confirmação e baixas ficam como estavam. O servidor devolve se vier de outra conta (src/server/trava-etapa-isencao.js).
  // Salvar da edição. Ordem: valor pela rota da correção (guarda original, quem, quando e motivo; sincroniza o acerto), depois tipo, conta e data na linha do lançamento (edPag com o histórico)
  // e no pedido. Pagamento dividido com valor novo: as partes se juntam numa conta e o valor é corrigido em seguida. Nada confirma, baixa ou abate.
  var salvaEd = function(y, sb){ var d0 = edFm, l = lfDe(y), q = qDaLinha(y, sb), i = l && q ? l.linhas.indexOf(q) : -1; if(!d0 || i<0) return;
    var vNum = numBR(d0.valor), mudaV = vNum>0 && Math.round(vNum*100)!==Math.round((Number(q.valor)||0)*100), junta = mudaV && ((q.partes||[]).length>1 || (y.divisoes||[]).length>1);
    if(junta && !d0.conta){ setErro("Pagamento dividido com valor novo: escolha a conta que recebeu o valor inteiro."); return; }
    if(junta && (q.partes||[]).some(function(p){ return p.ok; })){ setErro("Parte já confirmada: reabra a conferência antes de juntar."); return; }
    var fLf = d0.tipo==="maquininha" ? d0.modo : d0.tipo, par = d0.tipo==="maquininha" ? (d0.modo==="debito" ? 1 : d0.par) : d0.tipo==="link" ? (d0.par || 1) : 1;
    var mudaT = fLf!==String(q.forma||"pix") || Number(par||0)!==Number(q.parcelas||0), por0 = c.por, ts = Date.now();
    var resto = function(lX){ var qX = (lX && lX.linhas && lX.linhas[i] && lX.linhas[i].pid===q.pid) ? lX.linhas[i] : q, ps0 = qX.partes || [];
      var alvo = !junta && sb && sb.ps && sb.ps.length ? sb.ps.filter(function(z){ return z.li===i; }).map(function(z){ return z.pj; }) : ps0.map(function(p, k){ return k; });
      var dt0 = String(((ps0[alvo[0]] || {}).dataPagamento) || qX.data || "").slice(0, 10), mudaD = !!d0.data && d0.data!==dt0, mudaC = !!d0.conta;
      if(!mudaT && !mudaD && !mudaC && !junta) return;
      var de = {forma:qX.forma || "", parcelas:qX.parcelas || null, valor:Number(qX.valor)||0, data:dt0, contas:ps0.map(function(p){ return p.descricao || ""; })};
      var pN = junta ? [Object.assign({}, ps0[0], {descricao:d0.conta.rot, valor:Number(qX.valor)||0, ok:false, extras:(ps0[0].extras || []).concat(ps0.slice(1).map(function(p){ return p.comprovante; }).filter(function(cm){ return cm && cm.url; }))}, mudaD ? {dataPagamento:d0.data} : {})]
        : ps0.map(function(p, k){ return alvo.indexOf(k)<0 ? p : Object.assign({}, mudaC ? parteComContaEscolhida(p, d0.conta.id, d0.conta.rot) : p, mudaD ? {dataPagamento:d0.data} : {}); });
      var para = {forma:fLf, parcelas:par, valor:Number(qX.valor)||0, data:mudaD ? d0.data : dt0, contas:pN.map(function(p){ return p.descricao || ""; })};
      if(junta) de.partes = ps0;
      c.d({type:"FIN_LINHA", id:l.id, i:i, patch:Object.assign({partes:pN, edPag:{orig:(qX.edPag && qX.edPag.orig) || de, hist:((qX.edPag && qX.edPag.hist) || []).concat([{ts:ts, por:por0, de:de, para:para}])}}, mudaT ? {forma:fLf, parcelas:par} : {}), por:por0});
      if(mudaT || junta) c.d({type:"DP", op:"edita_pag", id:y.id, forma:d0.tipo, modo:d0.tipo==="maquininha" ? d0.modo : "", parcelas:par, divisoes:junta ? [{destinoId:d0.conta.id, conta:d0.conta.cta, via:d0.tipo}] : null, por:por0}); };
    var corrV = function(n, depois){ chamar("POST", "/pagamentos/corrigir-valor", {modo:"manual", pid:y.pid, valor:vNum, motivo:"Editado pelo Marcus no Direcionar"}).then(function(r){ if(r && r.itens) c.d({type:"SYNC_MODULO", chave:"pag", conteudo:r.itens}); if(depois) depois(r && r.itens ? r.itens["lf_"+l.id] : null); },
      function(err){ var m = (err && err.message) || ""; if(junta && n<6 && /fracionado|dividido/i.test(m)) setTimeout(function(){ corrV(n+1, null); }, 2500); else setErro(m || "Não consegui corrigir o valor."); }); };
    setEdFm(null);
    if(mudaV && !junta) corrV(0, resto); else { resto(null); if(mudaV) setTimeout(function(){ corrV(0, null); }, 2500); } };
  var salvaFm = function(y, sb){ var d0 = edFm, l = lfDe(y), q = qDaLinha(y, sb), i = l && q ? l.linhas.indexOf(q) : -1; if(!d0) return;
    var fLf = d0.tipo==="maquininha" ? d0.modo : d0.tipo, par = d0.tipo==="maquininha" ? (d0.modo==="debito" ? 1 : d0.par) : d0.tipo==="link" ? (d0.par || 1) : 1, ts = Date.now();
    if(i>=0){ var deL = {forma:q.forma || "", parcelas:q.parcelas || null}; c.d({type:"FIN_LINHA", id:l.id, i:i, patch:{forma:fLf, parcelas:par, edPag:{orig:(q.edPag && q.edPag.orig) || deL, hist:((q.edPag && q.edPag.hist) || []).concat([{ts:ts, por:c.por, de:deL, para:{forma:fLf, parcelas:par}}])}}, por:c.por}); }
    c.d({type:"DP", op:"edita_pag", id:y.id, forma:d0.tipo, modo:d0.tipo==="maquininha" ? d0.modo : "", parcelas:par, por:c.por}); setEdFm(null); };
  var partesAlvo = function(y, sb){ var l = lfDe(y); if(!l) return []; return (sb && sb.ps && sb.ps.length ? sb.ps : pagLinhas(l, y).map(function(q){ return {li:l.linhas.indexOf(q), pj:0}; })).map(function(z){ return l.linhas[z.li] && (l.linhas[z.li].partes||[])[z.pj]; }).filter(Boolean); };
  var histComp = function(y, sb){ var out = [], dh = function(ts){ var d = new Date(Number(ts)-3*3600e3).toISOString(); return d.slice(8,10)+"/"+d.slice(5,7)+" "+d.slice(11,16); };
    partesAlvo(y, sb).forEach(function(p){ if(!(p.compHist||[]).length) return; if(p.compOriginal) out.push(Object.assign({}, p.compOriginal, {conta:"Original"}));
      p.compHist.forEach(function(h){ var cm = h.para || h.de; if(cm) out.push(Object.assign({}, cm, {conta:dh(h.ts)+" · "+({adicionado:"Anexado", substituido:"Substituído", removido:"Removido", principal:"Mantido como principal", revisado:"Revisado"}[h.acao] || h.acao)+" por "+h.por+(h.motivo ? " · "+h.motivo : "")})); }); });
    return out; };
  // ⋯ do comprovante: Anexar, Substituir, Analisar com IA, Remover anexo, Histórico. Marcus = rota do servidor (a qualquer momento); equipe = fluxo de sempre, só antes de confirmar.
  var itensComp = function(y, sb, rk, comps, time){ if(sb && sb.grp) return []; var it = [], idA = "cda"+String(rk).replace(/[^a-zA-Z0-9]/g, ""), anxId = "anx"+String(rk).replace(/[^a-zA-Z0-9]/g, ""), mq = souMarcus && !!alvoComp(y, sb);
    var abre = function(id){ return function(){ var el = document.getElementById(id); if(el) el.click(); }; };
    // 07/12/2026 (Marcus, P0): sem "Substituir" no Direcionar (arquivo novo só na origem)
    var cm0 = comps[0]; if(sb && cm0 && iaLigada && String(cm0.url||"").indexOf("/api/arquivo/")===0 && lendo!==String(cm0.url).split("/").pop()) it.push({rot:"Analisar com IA", onClick:function(){ lerComIa(cm0); }});
    // 08/12/2026 (Marcus): a conta do Marcus anexa, substitui ou retira em qualquer etapa (rota do servidor: guarda o original e o histórico). A equipe segue sem arquivo novo aqui.
    var a0C = mq ? alvoComp(y, sb) : null, p0C = a0C && a0C.l.linhas[a0C.i] ? (a0C.l.linhas[a0C.i].partes||[])[a0C.j] : null, temArq = !!(p0C && p0C.comprovante && p0C.comprovante.url);
    if(mq) it.push({rot:temArq ? "Substituir comprovante" : "Anexar comprovante", onClick:abre(idA+(temArq ? "s" : "a"))});
    if(temArq) it.push({rot:"Retirar comprovante", onClick:function(){ setRetTxt(""); setRetAb(rk); }});
    var hs = histComp(y, sb); if(hs.length) it.push({rot:"Histórico do comprovante", onClick:function(){ setVerComp({nome:nomePropio(y.auto ? y.quem : (y.revendedora || y.quem))+" · histórico", lista:hs, analises:hs.map(function(){ return null; })}); }});
    return it; };
  var btnAnexar = function(){ return null; };   // 07/12/2026 (Marcus, P0): o Direcionar NÃO recebe comprovante novo. Só o admin das representantes e o Atendimento Interno anexam; aqui o Financeiro vê e confere.
  var edLinha = function(y, sb){ return edValor && edValor.y && edValor.y.id===y.id && ((edValor.sb && edValor.sb.k) || "")===((sb && sb.k) || "") ? e(CorrigeValorLinha,{key:"cv"+y.id, pid:y.pid, atual:sb ? sb.valor : y.valor, fechar:function(){ setEdValor(null); }, aplicar:function(itens){ c.d({type:"SYNC_MODULO", chave:"pag", conteudo:itens}); }}) : null; };
  var revisarComp = function(y, sb){ var l = lfDe(y); if(!l) return null; var rv = null; (sb && sb.ps && sb.ps.length ? sb.ps : pagLinhas(l, y).map(function(q){ return {li:l.linhas.indexOf(q), pj:0}; })).forEach(function(z){ var p = l.linhas[z.li] && (l.linhas[z.li].partes||[])[z.pj]; if(!rv && p && p.compRevisar) rv = p.compRevisar; });
    return rv ? e("span",{key:"rv", title:rv.motivo+" ("+rv.por+")", style:{color:"#f5c14b"}}, "Revisar") : null; };   // 07/12/2026: comprovante mudado depois da confirmação
  // 08/12/2026 (Marcus): só a conta do Marcus escolhe arquivo novo no Direcionar (anexar ou substituir). Os campos ficam escondidos; o menu do comprovante abre a escolha.
  var arqsMarcus = function(y, sb, rk){ if(!souMarcus || (sb && sb.grp) || !alvoComp(y, sb)) return null; var idA = "cda"+String(rk).replace(/[^a-zA-Z0-9]/g, "");
    return ["a", "s"].map(function(t){ return e("input",{key:"fa"+t, id:idA+t, type:"file", accept:"image/*,application/pdf,.pdf", className:"hidden", "aria-label":t==="s" ? "Escolher o arquivo que substitui o comprovante" : "Escolher o arquivo do comprovante",
      onChange:function(ev){ var fl = ev.target.files && ev.target.files[0]; ev.target.value = ""; if(!fl) return; lerArquivo(fl).then(function(a){ compDirecao(y, sb, t==="s" ? "substituir" : "adicionar", {nome:a.nome, url:a.url}, t==="s" ? "Substituído pela direção" : ""); }, function(err){ setErro((err && err.message) || "Não consegui ler o arquivo."); }); }}); }); };
  var confRetirar = function(rk, y, sb){ return e("span",{key:"rt", className:"inline-flex min-w-0 flex-wrap justify-center gap-1"}, 
    e("button",{type:"button", onClick:function(){ compDirecao(y, sb, "remover", null, ""); setRetAb(""); }, title:"Retira o comprovante. O arquivo fica no histórico", className:"grid h-6 place-items-center whitespace-nowrap rounded-md border border-[var(--negativo)] bg-card px-1.5 text-[13px] leading-none text-[var(--negativo)] disabled:opacity-50"}, "Retirar"),
    e("button",{type:"button", onClick:function(){ setRetAb(""); }, className:"grid h-6 place-items-center whitespace-nowrap rounded-md border border-border bg-card px-1.5 text-[13px] leading-none hover:bg-white/10"}, "Cancelar")); };
  // PEDIDO ABERTO (ainda na fila), coluna Comprovante (Marcus, 07/12/2026): "Comprovante" quando há arquivo e o mesmo "✎ Editar" das outras linhas (anexar, trocar, retirar e Corrigir pagamento). Só a conta do Marcus.
  var rkSel = sel ? "top"+sel.id : "", compsSel = sel ? compsDe(sel) : [];
  var celCompSel = function(){ if(retAb===rkSel) return confRetirar(rkSel, sel, null); return compsSel.length ? e("button",{type:"button", onClick:function(ev){ ev.stopPropagation(); setVerComp({nome:nomePropio(String(sel.revendedora||sel.quem||"")), lista:compsSel, analises:compsSel.map(function(){ return null; })}); }, className:BTN_CEL}, compsSel.length>1 ? "Comprovante ("+compsSel.length+")" : "Comprovante") : temComp(sel) ? anexadoCel(sel) : "—"; };
  var editarSel = function(){ if(!sel || !souMarcus || !lfDe(sel) || !c.edita || c.exemplo) return null; return e("span",{className:"ml-1 inline-flex items-center gap-1"}, btnAnexar(sel, null, rkSel, compsSel, false), arqsMarcus(sel, null, rkSel)); };
  var jaUni = {}; (sel ? [sel].concat(irmaosTopo(sel)) : []).forEach(function(y){ if(y.uni && y.uni.gid) jaUni[y.id] = true; });
  var uniElegiveis = !sel ? [] : [sel].concat(irmaosTopo(sel)).filter(function(y){ return y.status==="direcionado" && !y.auto && !jaUni[y.id] && !vivos(y.recebimentos).some(function(z){ return z.grupo; }) && (y.divisoes||[]).length && partesDe(y).every(function(z){ return (z.forma||"pix")==="pix"; }); });
  var dicaDt = function(y, sb){ var t = sb ? sb.dtConf : y.confirmadoEm, k = y.recebidoEm; var f = function(ms){ return ms ? new Date(Number(ms)-3*3600e3).toISOString().slice(8,10)+"/"+new Date(Number(ms)-3*3600e3).toISOString().slice(5,7)+"/"+new Date(Number(ms)-3*3600e3).toISOString().slice(0,4) : "—"; }; return "Data do pagamento. Confirmação financeira: "+f(t)+" · Acerto lançado: "+f(k); };
  // data da linha (Marcus, 07/12/2026): só data EFETIVA: data do pagamento ou, na isenção, a data em que foi isentada
  var dMs = function(ms){ if(!ms) return "—"; var d = new Date(Number(ms)-3*3600e3).toISOString(); return d.slice(8,10)+"/"+d.slice(5,7)+"/"+d.slice(0,4); };
  var dataLinha = function(y, sb){ var iso = sb ? sb.dt : y.dataPagamento; if(iso) return dtBr(iso); if(sb && sb.isento){ var iz = vivos(y.isencoes); return dMs(iz.length ? iz[iz.length-1].ts : 0); } return "—"; };   // 07/12/2026 (Marcus): só data efetiva; envio do acerto e chegada do pedido ficam na dica, nunca como data do pagamento
  var linhaAcerto = function(y, sb){
    var etY = etapaDe(y), ja = jaDir(y), st = ja ? situ(y) : ["—", "—"], conf = st[0]==="Conferido", ly = ja ? lfDe(y) : null, comps = ja ? compsDe(y) : [];
    var cel = CEL+(ja ? "" : " cursor-pointer hover:bg-white/10"), ab = ja ? undefined : function(){ setSelId(y.id); setErro(""); };
    // 07/12/2026 (Marcus): o status da linha usa a MESMA etapa das tabelas de baixo. 08/12/2026 (acerto 000485): vale também para pedido na fila, que com comprovante já está em Conferência (nunca "A direcionar")
    var rotSt = (conf || etY===3) ? "Confirmado" : etY===2 ? "Conferência" : etY===1 ? (y.status==="fila" ? "Aguardando comprovante" : "Direcionado") : "A direcionar";   // 19/12/2026 (Marcus): acerto finalizado sem comprovante = Aguardando comprovante (sem conta inventada); em andamento = A direcionar; com comprovante = Conferência
    var corSt = (conf || etY===3) ? "var(--positivo)" : etY===2 ? "#E879F9" : etY===1 ? "#60A5FA" : "#f5c14b";
    if(sb){ conf = !!sb.ok; st = sb.ok ? ["Conferido", "—"] : sb.inf ? ["Conferir", "Financeiro"] : ["Comprovante", "Representante ou atendente"]; comps = sb.comp ? [Object.assign({}, sb.comp, {conta:sb.conta, valor:sb.valor})] : [];
      rotSt = sb.isento ? "Isentado" : sb.setor ? (compValido(sb.comp) ? "Confirmado" : "Sem comprovante") : sb.ok ? "Confirmado" : sb.inf ? "Conferência" : "Direcionado"; corSt = sb.setor && !compValido(sb.comp) ? "#f5c14b" : sb.ok || sb.setor ? "var(--positivo)" : sb.isento ? "#7cc4ff" : sb.inf ? "#E879F9" : "#60A5FA"; }   // 19/12/2026 (Marcus): o setor de links vira dica; "Confirmado" só com comprovante válido, senão "Sem comprovante"   // 08/12/2026 (Marcus): link com prova do setor de links = Confirmado Setor Link
    var ROT_ET = ["A direcionar", "Direcionado", "Conferência"], COR_ET = ["#f5c14b", "#60A5FA", "#E879F9"];
    var etL = (conf || etY===3) ? 3 : etY; if(sb) etL = (sb.isento || sb.ok) ? 3 : sb.inf ? 2 : 1;   // 08/12/2026 (Marcus): etapa da LINHA = a do Status; decide a ação principal
    if(sb && y.etapaManual && etY<3 && !sb.isento && !sb.ok){ rotSt = ROT_ET[etY]; corSt = COR_ET[etY]; etL = etY; }   // 08/12/2026: etapa movida à mão pelo Marcus vale também nas linhas de cada parte
    var sLkY = !conf && (y.forma==="link" || (sb && sb.fq==="link")) ? solLink(y) : null, rlY = sLkY && linkVivo(sLkY) ? ROT_LINK[sLkY.status] : null;   // 07/12/2026: estado do link pedido pelo Direcionar
    if(rlY){ rotSt = rlY[0]; corSt = "#60A5FA"; }
    if(rotSt==="Confirmado"){ var pvC = pendComp(y); if(pvC){ rotSt = pvC; corSt = "#f5c14b"; } }   // 20/12/2026
    var rk = y.id+(sb ? "|"+sb.k : ""), semIs = !(sb && sb.isento);
    var dicaSt = !ja ? (etY>=2 ? "Comprovante recebido: aguarda a direção conferir" : etY===1 ? "Acerto finalizado: aguarda o comprovante. A conta ainda não foi identificada" : "Aguarda a conta: clique para abrir") : conf ? "Conferido pelo Financeiro" : st[0]==="Conferir" ? "Comprovante pronto: aguarda o Financeiro confirmar" : "Direcionado. Falta: "+st[0]+" · com "+st[1];
    if(rlY) dicaSt = rlY[1];
    if(sb && sb.setor) dicaSt = (compValido(sb.comp) ? "Confirmado pelo setor de links: " : "O setor de links registrou o pagamento, mas falta o comprovante. Registro: ")+(sb.setor.por || "")+(sb.setor.nota ? " · "+sb.setor.nota : "");
    var isY = sb && sb.isento ? vivos(y.isencoes) : [];
    if(sb && sb.setor) dicaSt = (compValido(sb.comp) ? "Confirmado pelo setor de links: " : "O setor de links registrou o pagamento, mas falta o comprovante. Registro: ")+(sb.setor.por || "")+(sb.setor.nota ? " · "+sb.setor.nota : "");
    if(sb && sb.isento) dicaSt = isY.length ? isY.map(function(z){ return z.motivo+" · "+(z.auto ? "automático" : z.por); }).join(" · ") : "Isenção do brinde";
    notaPlano = ""; var pY = ja ? [] : planoDe(y.forma||"pix", y.valor, y), sgY = pY[0] || null;
    var contaY = ja ? contasDir(y) : sgY ? rotuloD(s, destinoDe(sgY.destinoId), sgY.conta||"") : "Escolha a conta";
    var forma = y.auto ? y.formaTxt : (FORMA_ROT[y.forma] || "Pix");
    var modo = !ja ? "—" : y.auto ? "Automático" : y.junto ? "Pix juntos" : (y.divisoes||[]).length>1 ? "Dividido" : "Inteiro";
    if(sb){ forma = sb.forma; modo = sb.modo; contaY = sb.conta; }
    var lq0 = qDaLinha(y, sb), mkY = sb ? sb.fq : (y.modo || (lq0 && lq0.forma) || y.forma), ehC = !y.auto && ehCartao(sb ? sb.fq : y.forma); if(ehC && !sb){ forma = "Maquininha"; modo = modoCartao(mkY); }
    contaY = contaCurta(contaY);
    // 07/12/2026 (Marcus): cartão na maquininha sem conta: o Financeiro escolhe a máquina (CNPJ) aqui, na Conferência. Sem conta, o Confirmar não aparece.
    var semContaMq = !!(ja && sb && !sb.ok && !sb.grp && !sb.dc && (/credito|debito|link/.test(sb.fq||"") || ((y.semDirecionamento || (y.status==="fila" && sb.inf)) && (sb.fq||"pix")==="pix")) && (sb.ps||[]).length), pixSD = semContaMq && (sb.fq||"pix")==="pix";   // 07/12/2026: Pix já pago sem conta: o Financeiro escolhe a conta aqui
    if(semContaMq && sb.fq!=="link" && pixSD) modo = "Pix já pago";   // 08/12/2026: cartão mostra Crédito ou Débito no Modo
    var corrAqui = !!(souMarcus && sb && corrCt===rk && !sb.ok && !sb.grp && ly && (sb.ps||[]).length); if(corrAqui && !semContaMq) pixSD = (sb.fq||"pix")==="pix";
    // 20/12/2026 (rodada DIRECIONAR): a conta escolhida aqui grava o texto E a referência do destino (parteComContaEscolhida); antes só o texto mudava e a referência antiga ficava na parte.
    if((semContaMq || corrAqui) && c.edita && !c.exemplo){ var lyM = lfDe(y), vinM = y.origem==="rep" ? cnpjDaRep(s, y.repOrigem) : "";
      contaY = e("div",{className:"w-full", title:pixSD ? "Pix já pago: escolha a conta que recebeu" : vinM ? "Máquina da representante no cadastro: CNPJ "+vinM : (y.maqExcecao ? y.maqExcecao+": escolha a conta" : "Máquina não identificada no cadastro: escolha a conta")}, e(SeletorConta,{nos:arvoreDe(pixSD ? "pix" : "maquininha", true), centro:true, larg:580, texto:pixSD ? "Escolha a conta" : sb.fq==="link" ? "Escolha o link" : "Escolha a maquininha", rotulo:pixSD ? "Conta que recebeu o Pix" : sb.fq==="link" ? "Conta do link" : "Conta da maquininha", vazio:true, compacto:true, onEscolher:function(v, cta){ var dM = destinoDe(v); if(!lyM || !dM) return; setCorrCt(""); mudaPartes(lyM, sb.ps, function(p){ return parteComContaEscolhida(p, dM.id, rotuloDestino(dM, cta||"")); }); }})); }
    // ORIGEM do direcionamento (Contas Automáticas 2.0, 07/12/2026), discreta: o Modo diz "Automático" e a dica traz a origem, a regra e o saldo usado. Nada muda no pagamento.
    var tipoY = ja && !y.auto && y.origem==="rep" ? tipoDoPedido(y) : "", aDY = y.autoDirecionamento || {};
    var dicaOrig = !tipoY ? undefined : tipoY==="manual" ? "Manual"+(y.confirmadoPor ? " · direcionado por "+y.confirmadoPor : "") : ROTULO_ORIGEM[tipoY]+(aDY.motivo || y.autoRegra ? " · "+(aDY.motivo || y.autoRegra) : "");
    if(tipoY && tipoY!=="manual" && !sb) modo = "Automático";
    if(Number(y.divida)>0.009 && !(sb && sb.grp)){ var vY = sb ? sb.valor : y.valor; modo = Number(y.divida)>=vY-0.009 ? "Dívida anterior" : "Dívida anterior "+BKC(y.divida); dicaOrig = "Pagamento de dívida anterior: "+BKC(y.divida)+" deste pagamento vai para a obrigação de origem"; }   // 07/12/2026 (Marcus): não é "Dividido"
    if(ja && y.semDirecionamento){ var pxS = (y.forma||"pix")==="pix"; modo = pxS ? "Pix já pago" : ehC ? modoCartao(mkY) : "Sem direcionamento"; dicaOrig = pxS ? "Pix já pago, com comprovante: não precisa de direcionamento nem de nova instrução" : "Cartão já pago na maquininha: não precisa de direcionamento"; }   // 07/12/2026
    if(!ja && y.ca2Falha){ dicaSt = "Passou de 10 minutos e nenhuma conta da empresa pôde ser usada: "+(y.ca2Falha.motivo || "confira as contas bancárias")+". Direcione agora."; corSt = "var(--negativo)"; }
    var podeEd = ja && c.edita && !c.exemplo, nomeV = nomePropio(y.auto ? y.quem : (y.revendedora || y.quem));
    var BA = "grid h-6 place-items-center whitespace-nowrap rounded-md border border-border bg-card px-1.5 text-[13px] leading-none hover:bg-white/10";
    var BP = "grid h-6 place-items-center whitespace-nowrap border-0 bg-transparent px-1.5 text-[13px] leading-none text-primary underline underline-offset-2 hover:text-white";
    var ptBr = partesDe(y).filter(function(z){ return z.brinde && !z.isenta; })[0] || null;   // 08/12/2026 (Marcus, acerto 000485): Isentar só na diferença do brinde; Pix, crédito ou maquininha comum nunca, de qualquer valor
    // MOVER ETAPA (Marcus, 08/12/2026): só a conta do Marcus, pelo menu Ações. Na fila, Direcionados e Conferência: grava a etapa escolhida, com histórico (o servidor devolve se vier de outra conta).
    // Confirmados entra e sai só pelas operações oficiais (Confirmar e Reabrir conferência): mover nunca confirma, baixa ou abate de novo.
    var podeConfE = !conf && !!ly && semIs && !semContaMq;
    var itensEt = !(souMarcus && c.edita && !c.exemplo && !y.auto && !(sb && sb.grp)) ? [] : (function(){ var atual = (conf || etY===3) ? 3 : etY, out = [];
      [0, 1, 2].forEach(function(et){ if(et===atual || (atual===3 && !(ly && semIs))) return; out.push({rot:"Mover para "+NOMES_ET[et], onClick:function(){ if(atual===3){ if(sb) desfazSub(y, sb); else desfazerAqui(y); } c.d({type:"DP", op:"etapa_manual", id:y.id, et:et, de:atual, por:c.por}); }}); });
      if(atual<3 && podeConfE) out.push({rot:"Mover para Confirmados", onClick:function(){ if(sb) confirmaSub(y, sb); else conferirAqui(y); if(y.etapaManual) c.d({type:"DP", op:"etapa_manual", id:y.id, et:null, de:atual, por:c.por}); }});
      if(y.etapaManual && etapaAuto(y)!==3) out.push({rot:"Voltar à etapa automática", onClick:function(){ c.d({type:"DP", op:"etapa_manual", id:y.id, et:null, de:atual, por:c.por}); }});
      return out; })();
    var bots = [];
    if(!ja){
      var isenta = c.edita && !c.exemplo && ptBr ? e("button",{key:"is", type:"button", title:"Isentar - Vender como Brinde: abre este pagamento já com a isenção aberta", onClick:function(){ setSelId(y.id); setErro(""); setIsenAb({pk:y.id+"|"+ptBr.id, valor:ptBr.valor}); }, className:BTN_J+"hover:bg-white/10"}, "Isentar") : null;
      bots = [e("div",{key:"gr", className:"inline-flex h-[22px] items-stretch divide-x divide-border overflow-hidden rounded-md border border-border bg-card"}, juntarBtn(y), e("button",{key:"dr", type:"button", onClick:ab, title:"Abrir este pagamento para escolher a conta e confirmar", className:"grid h-[22px] w-[5.25rem] place-items-center px-1.5 text-[13px] leading-none text-primary hover:bg-primary/20"}, "Direcionar"), isenta), painelJuntar(y)];
    } else if(podeEd){
      var itensM = [], perigoM = [], anxId = "anx"+String(rk).replace(/[^a-zA-Z0-9]/g, ""), podeConf = !conf && ly && semIs, emEd = !conf && !y.auto && !(sb && sb.grp);
      itensM = itensM.concat(itensMarcus(y, sb, conf), itensEt);   // 07/12/2026: Corrigir pagamento (só Marcus)
      // 07/12/2026 (Marcus): Pedir novo link, Reabrir direcionamento e Juntar/Separar Pix saíram deste menu
      if(!(sb && sb.grp) && uniElegiveis.length>1 && uniElegiveis.some(function(z){ return z.id===y.id; })) itensM.push({rot:"Unificar pagamentos", onClick:function(){ var ids = {}; ids[y.id] = true; var cps = uniElegiveis.map(function(z){ return z.comprovante && z.comprovante.nome ? z.comprovante.nome : ""; }); if(uniElegiveis.length===2 && cps[0] && cps[0]===cps[1]) uniElegiveis.forEach(function(z){ ids[z.id] = true; }); setUniAb({de:y.id, ids:ids}); }});
      if(sb && sb.grp && sb.uni) itensM.push({rot:"Desagrupar pagamentos", onClick:function(){ c.d({type:"DP", op:"desagrupa", gid:sb.gid, por:c.por}); }});
      if(emEd && ptBr && semIs){
        itensM.push({rot:"Isentar", onClick:function(){ c.d({type:"DP", op:"reabre", id:y.id}); setSelId(y.id); setErro(""); setIsenAb({pk:y.id+"|"+ptBr.id, valor:ptBr.valor}); }});
      }
      if(false && souMarcus && sb && !sb.grp && !conf && ly && (sb.ps||[]).length && !semContaMq) itensM.push(corrCt===rk ? {rot:"Cancelar correção da conta", onClick:function(){ setCorrCt(""); }} : {rot:"Corrigir conta", onClick:function(){ setCorrCt(rk); }});   // 08/12/2026 (Marcus): conta divergente corrigida aqui, sem voltar à fila
      if(podeConf) perigoM.push({rot:"Rejeitar pagamento", onClick:function(){ setRejAb(rk); }});
      if(conf && ly && semIs) perigoM.push({rot:"Reabrir conferência", onClick:function(){ if(sb) desfazSub(y, sb); else desfazerAqui(y); }});
      if(rejAb===rk && podeConf) bots.push(e("span",{key:"rj", className:"inline-flex min-w-0 flex-nowrap justify-center gap-1"}, e("input",{type:"text", autoFocus:true, value:rejTxt, placeholder:"Motivo", "aria-label":"Motivo da rejeição", onChange:function(ev){ setRejTxt(ev.target.value); }, className:"h-6 w-24 rounded-md border border-[#5b7db5] bg-[#2a4272] px-1 text-[11px] text-white outline-none"}), e("button",{type:"button", disabled:!String(rejTxt||"").trim(), onClick:function(){ rejeitarAqui(y); }, title:"Rejeita o pagamento: volta à fila para direcionar de novo. O comprovante e o histórico ficam guardados", className:BA+" !border-[var(--negativo)] text-[var(--negativo)] disabled:opacity-50"}, "Rejeitar"), e("button",{type:"button", onClick:function(){ setRejAb(""); setRejTxt(""); }, className:BA}, "Voltar")));
      else {
        if(podeConf && !semContaMq && etL!==2 && souConfirma && !(sb ? sb.ps||[] : []).some(function(p){ return partesSemComprovante(ly && ly.linhas[p.li], y.comprovanteIncorreto && y.comprovanteIncorreto.nome).length; }) && !(!sb && ly && ly.linhas.some(function(q){ return partesSemComprovante(q).length; }))) itensM.push({rot:"Confirmar sem comprovante", onClick:function(){ if(sb) confirmaSub(y, sb); else conferirAqui(y); }});   // 08/12/2026 (Marcus): Direcionados não mostra Confirmar como botão principal
        if(podeConf && !semContaMq && etL===2 && souConfirma) bots.push(e("button",{key:"cf", type:"button", onClick:function(){ if(sb) confirmaSub(y, sb); else conferirAqui(y); }, title:comps.length ? "Confirma o pagamento: o comprovante já está anexado" : "Confirma o pagamento SEM comprovante (conta da empresa ou caso autorizado). Fica registrado quem confirmou", className:BP}, "Confirmar"));
        // 05/12/2026 (Marcus, Kenia): a diferença do brinde (linha fora de "pagamento") com comprovante ficava sem botão: o acerto nunca virava Conferido. Mesmo registro de quem e quando; só linha com comprovante.
        var brPend = conf && ly && !ly.conferido ? ly.linhas.map(function(q, i){ return {q:q, i:i}; }).filter(function(z){ return z.q.tipo!=="pagamento" && z.q.tipo!=="brinde" && !z.q.isento && (z.q.partes||[]).length>0 && (z.q.partes||[]).some(function(p){ return !p.ok; }) && (z.q.partes||[]).every(function(p){ return !!p.comprovante; }); }) : [];
        if(brPend.length && souConfirma) bots.push(e("button",{key:"cb", type:"button", onClick:function(){ brPend.forEach(function(z){ c.d({type:"FIN_LINHA", id:ly.id, i:z.i, patch:{partes:z.q.partes.map(function(p){ return Object.assign({}, p, {ok:true, confPor:c.por||"", confEm:Date.now()}); })}, por:c.por}); }); }, title:"Confirma a diferença do brinde que ainda faltava ("+brPend.length+" linha): o comprovante já está anexado. Fica registrado quem confirmou", className:BP}, "Confirmar brinde"));
        if(!souMarcus) bots.push(e(MenuAcoesLinha,{key:"mn", itens:itensM, perigo:perigoM}));   // 09/12/2026 (Marcus): sem os três pontos no modo normal; as ações ficam no Editar acerto   // financeiro: Corrigir pagamento (na linha), Isentar, Rejeitar, Reabrir conferência
      }
    }
    if(!comps.length && semIs && y.comprovante && y.comprovante.url) comps = [Object.assign({}, y.comprovante)];   // 08/12/2026: arquivo do próprio pedido também abre no Ver
    var compsF = ja ? [] : compsDe(y); if(!compsF.length && y.comprovante && y.comprovante.url) compsF = [Object.assign({}, y.comprovante)];   // 08/12/2026 (Marcus, acerto 000485): pedido na fila com arquivo mostra Ver, nunca só "Anexado"
    var anxY = podeEd ? btnAnexar(y, sb, rk, comps, !conf && ly && semIs) : null;
    var cmp = ja && retAb===rk ? confRetirar(rk, y, sb) : ja ? e("div",{className:"flex min-w-0 flex-wrap items-center justify-center gap-1"},
      comps.length ? e("button",{type:"button", onClick:function(ev){ ev.stopPropagation(); setVerComp({nome:nomeV, lista:comps, analises:comps.map(function(cm){ return analiseDe(y, sb, cm); })}); }, className:BTN_CEL}, comps.length>1 ? "Comprovante ("+comps.length+")" : "Comprovante")
        : sb && sb.lkSol && (sb.setor || sb.lkSol.comprovante) ? e("button",{type:"button", title:"Dados da transação no setor de links", onClick:function(ev){ ev.stopPropagation(); setVerComp({nome:nomeV, lista:[], dados:dadosDoLink(s.lp, sb.lkSol), anexoKey:(sb.lkSol.comprovante && sb.lkSol.comprovante.key) || ""}); }, className:BTN_CEL}, "Comprovante")   // 08/12/2026 (Marcus): link do setor sem arquivo no acerto = dados da transação original (a representante não anexa de novo)
        : y.comprovanteIncorreto ? e("span",{title:y.comprovanteIncorreto.motivo || "O arquivo enviado não é deste pagamento", style:{color:"#f5c14b"}}, "Comprovante incorreto")   // 07/12/2026 (Marcus, Fabiana): arquivo de outra revendedora nunca aparece como anexo
        : e("span",{title:sb && sb.xp ? "Possível correspondência no "+sb.xp+" Falta a direção confirmar." : sb && sb.xb ? "Busca feita no "+sb.xb+". Não significa que o pagamento não aconteceu." : undefined, style:conf || !semIs || (y.comprovante && y.comprovante.nome) ? undefined : {color:"#f5c14b"}}, temComp(y) ? anexadoCel(y) : conf || !semIs ? "—" : sb && sb.xp ? "Correspondência pendente" : sb && sb.xb ? "Não encontrado no extrato" : anxY ? null : etL>=2 ? "Sem comprovante" : "Aguardando comprovante"),   // 08/12/2026 (Marcus): Direcionado sem arquivo = Aguardando comprovante (Pix, maquininha ou link)
      seloAnalise(y, sb, comps, nomeV), revisarComp(y, sb), anxY, podeEd && !souMarcus ? e(MenuAcoesLinha,{key:"mc", itens:itensComp(y, sb, rk, comps, !conf && ly && semIs), perigo:[]}) : null, podeEd ? arqsMarcus(y, sb, rk) : null)
      : (y.comprovanteIncorreto ? e("span",{title:y.comprovanteIncorreto.motivo || "O arquivo enviado não é deste pagamento", style:{color:"#f5c14b"}}, "Comprovante incorreto") : compsF.length ? e("button",{type:"button", onClick:function(ev){ ev.stopPropagation(); setVerComp({nome:nomeV, lista:compsF, analises:compsF.map(function(cm){ return analiseDe(y, null, cm); })}); }, className:BTN_CEL}, compsF.length>1 ? "Comprovante ("+compsF.length+")" : "Comprovante") : temComp(y) ? anexadoCel(y) : "—");
    if(sb && sb.isento) cmp = "—";   // isenção não tem comprovante nem menu de arquivo: cada comprovante fica só no pagamento dele
    var fqY = sb ? sb.fq : y.forma, parTxt = ehC ? parcCartao(mkY, sb ? sb.par : (y.parcelas || (lq0 && lq0.parcelas) || 0)) : fqY==="link" ? ((sb && sb.par>0) ? (sb.band ? sb.band+" · " : "")+sb.par+"x" : "—") : "";
    if(!ja && souMarcus && lfDe(y) && !(sb && sb.grp)){ var anxM = btnAnexar(y, sb, rk, compsDe(y), false); cmp = e("div",{className:"flex min-w-0 flex-wrap items-center justify-center gap-1"}, anxM && cmp==="—" ? null : cmp, anxM, arqsMarcus(y, sb, rk)); } else if(!ja && itensEt.length && !souMarcus) bots.push(e(MenuAcoesLinha,{key:"mne", itens:itensEt, perigo:[]}));   // 07/12/2026 (Marcus): arquivo na coluna Comprovante; Corrigir pagamento em Ações
    var corrY = !(sb && sb.grp) && y.corr ? y.corr : null, lfY = corrY ? lfDe(y) : null, valTxt = BKC(sb ? sb.valor : y.valor);
    var valNo = edLinha(y, sb) || (corrY ? e(ValorCorrigido,{texto:valTxt, corr:corrY, informadoPor:lfY ? lfY.por : ""}) : valTxt);   // corrigido (IA ou Marcus): vermelho + tooltip, mesmo em Confirmados
    var formaCel = sb && sb.grp ? e("span",{className:"inline-flex items-center gap-1"}, e("button",{type:"button", "aria-expanded":!!grpAb[sb.gid], "aria-label":"Mostrar ou esconder a composição", title:"Mostra ou esconde os pagamentos desta transferência. Os valores não somam de novo", onClick:function(ev){ ev.stopPropagation(); var x = Object.assign({}, grpAb); x[sb.gid] = !x[sb.gid]; setGrpAb(x); }, className:"grid h-6 w-5 place-items-center rounded-md hover:bg-white/10"}, grpAb[sb.gid] ? "▾" : "▸"), forma) : forma;
    // CORRIGIR TIPO E PARCELAS (Marcus, 08/12/2026): só a conta do Marcus, em qualquer etapa. Pagamento, Modo e Parcelas viram menus na própria linha; Salvar grava com o histórico.
    var dataCel = dataLinha(y, sb);
    if(edFm && edFm.rk===rk){ var qE = qDaLinha(y, sb), vE = numBR(edFm.valor), juntaE = vE>0 && qE && Math.round(vE*100)!==Math.round((Number(qE.valor)||0)*100) && ((qE.partes||[]).length>1 || (y.divisoes||[]).length>1);
      var CPE = "h-6 rounded-md border border-[#5b7db5] bg-[#2a4272] px-1 text-center text-[11px] text-white outline-none", paraE = function(ev){ ev.stopPropagation(); };
      contaY = e("div",{className:"w-full", onClick:paraE, title:juntaE ? "Pagamento dividido com valor novo: as partes se juntam nesta conta" : "Conta de destino"}, e(SeletorConta,{nos:arvoreDe(edFm.tipo==="maquininha" ? "maquininha" : edFm.tipo==="link" ? "link" : "pix", true), centro:true, larg:580, texto:edFm.conta ? edFm.conta.rot : juntaE ? "Escolha a conta (junta as partes)" : (sb ? sb.conta : "Conta de destino"), rotulo:"Conta de destino", vazio:true, compacto:true,
        onEscolher:function(v, cta){ var dM = destinoDe(v); if(dM) setEdFm(Object.assign({}, edFm, {conta:{id:v, cta:cta || "", rot:rotuloDestino(dM, cta || "")}})); }}));
      valNo = e("input",{type:"text", inputMode:"decimal", value:edFm.valor, "aria-label":"Valor do pagamento", title:qE && (qE.partes||[]).length>1 ? "Total do pagamento, dividido em "+(qE.partes||[]).length+" partes. Valor novo junta as partes na conta escolhida." : "Valor do pagamento", onClick:paraE, onChange:function(ev){ setEdFm(Object.assign({}, edFm, {valor:ev.target.value})); }, className:CPE+" w-[5.5rem] tabular-nums"});
      dataCel = e("input",{type:"date", value:edFm.data || "", "aria-label":"Data do pagamento", onClick:paraE, onChange:function(ev){ setEdFm(Object.assign({}, edFm, {data:ev.target.value})); }, className:CPE+" w-[7.5rem] [color-scheme:dark]"}); }
    if(edFm && edFm.rk===rk){ var dF = edFm, upd = function(x){ setEdFm(Object.assign({}, dF, x)); }, selF = function(nos, txt, rot, fn){ return e(SeletorConta,{nos:nos.map(function(o){ return {nome:o[1], id:String(o[0]), conta:""}; }), texto:txt, rotulo:rot, titulo:rot, semQuebra:true, centro:true, larg:180, compacto:true, onEscolher:fn}); };
      formaCel = selF([["pix", "Pix"], ["maquininha", "Maquininha"], ["link", "Link"]], {pix:"Pix", maquininha:"Maquininha", link:"Link"}[dF.tipo], "Pagamento", function(v){ upd({tipo:v, modo:v==="maquininha" ? (dF.modo || "credito") : "", par:v==="pix" ? 1 : dF.par}); });
      modo = dF.tipo==="maquininha" ? selF([["credito", "Crédito"], ["debito", "Débito"]], modoCartao(dF.modo), "Modo", function(v){ upd({modo:v, par:v==="debito" ? 1 : dF.par}); }) : "—";
      parTxt = (dF.tipo==="maquininha" && dF.modo==="credito") || dF.tipo==="link" ? selF([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function(n){ return [n, n+"x"]; }), dF.par>=1 ? dF.par+"x" : "Parcelas", "Parcelas", function(v){ upd({par:Number(v)}); }) : dF.tipo==="maquininha" ? "1x" : "";
      bots = [e("button",{key:"sf", type:"button", disabled:(dF.tipo==="maquininha" && (!dF.modo || (dF.modo==="credito" && !(dF.par>=1)))) || !(numBR(dF.valor)>0) || (juntaE && !dF.conta), onClick:function(ev){ ev.stopPropagation(); salvaEd(y, sb); }, className:BP+" disabled:opacity-50"}, "Salvar"), e("button",{key:"cf0", type:"button", onClick:function(ev){ ev.stopPropagation(); setEdFm(null); }, className:BA}, "Cancelar")]; }
    // 20/12/2026 (rodada 3): confirmação e finalização feitas pelo robô de comprovantes levam a mesma marca IA no status. Pagamento: parte.confOrigem "robo". Acerto: lf.ia de finalização. A dica diz o que foi feito, quando, e o excedente ou o saldo.
    var lfIaY = sb ? null : lfDe(y), iaSt = sb ? (rotSt==="Confirmado" ? sb.iaConf : null) : (rotSt==="Confirmado" && lfIaY && lfIaY.ia && lfIaY.ia.tipo==="finalizacao" ? lfIaY.ia : null);
    var stNo = iaSt ? e("span",{className:"inline-flex items-center justify-center"}, rotSt, e(MarcaIA,{ia:iaSt, titulo:(sb && iaSt.tipo==="juntar" ? "Pagamentos agrupados pela IA" : sb ? "Pagamento confirmado pela IA a partir do comprovante" : "Acerto finalizado pela IA: todos os pagamentos conferem com os comprovantes")+(iaSt.em ? " em "+dataHora(iaSt.em) : "")+(iaSt.excedenteCent>0 ? ". Pago a mais: "+BKC(iaSt.excedenteCent/100)+" (crédito de pagamento a mais; o valor devido não mudou)" : "")+(iaSt.saldoCent>0 ? ". Pago a menos: saldo de "+BKC(iaSt.saldoCent/100)+" continua em aberto" : "")})) : rotSt;
    var iaCt = sb && sb.ia ? sb.ia : null;   // 19/12/2026: conta preenchida pelo robô de comprovantes leva a marca IA
    if(iaCt) contaY = e("span",{className:"inline-flex items-center justify-center"}, contaY, e(MarcaIA,{ia:iaCt}));
    return e(Fragment,{key:"mesmo"+rk}, e("div",{className:cel, onClick:ab}, formaCel), e("div",{className:cel, onClick:ab, title:dicaOrig}, modo), e("div",{className:cel, onClick:ab}, contaY || "—"), e("div",{className:cel+" tabular-nums", onClick:ab}, valNo), e("div",{className:cel+" whitespace-nowrap", onClick:ab}, parTxt), e("div",{className:cel+" tabular-nums", title:dicaDt(y, sb), onClick:ab}, dataCel), e("div",{className:cel, onClick:ab}, cmp), e("div",{className:cel+" whitespace-nowrap font-semibold", title:dicaSt, style:{color:corSt}, onClick:ab}, stNo),
      e("div",{className:cel+" right-0 z-10 border-l border-border"}, bots.length ? e("div",{className:"flex min-w-0 flex-wrap items-center justify-center gap-1 whitespace-nowrap py-px"}, bots) : "—")); };   // 20/12/2026: vários botões descem de linha em tela estreita (antes empurravam a coluna para fora do bloco)
  // PIX AGRUPADO (Marcus, 05/12/2026): uma transferência que pagou dois ou mais pedidos do mesmo acerto (Pagamento já realizado dividido: mesmo grupo de recebimento) vira UMA linha com a composição; os componentes originais ficam guardados e nada soma duas vezes.
  // As linhas do lançamento (Conferência) desses mesmos Pix saem da lista, porque o recebimento já os cobre; Confirmar na linha agrupada confirma todas as partes ligadas. Transferências diferentes nunca se juntam.
  var gruposRc = (function(){ var m = {}, ord = [], ocultas = {}; if(!sel || sel.status!=="direcionado") return {l:ord, ocultas:ocultas};
    [sel].concat(irmaosTopo(sel)).filter(function(y){ return y.status==="direcionado"; }).forEach(function(y){ vivos(y.recebimentos).forEach(function(z){ if(!z.grupo) return; var g = m[z.grupo] || (m[z.grupo] = {id:z.grupo, comps:[], total:0}); if(g.comps.length===0) ord.push(g); g.comps.push({y:y, z:z}); g.total = r2(g.total+z.valor); }); });
    [sel].concat(irmaosTopo(sel)).filter(function(y){ return y.status==="direcionado" && y.uni && y.uni.gid; }).forEach(function(y){ var g = m[y.uni.gid] || (m[y.uni.gid] = {id:y.uni.gid, comps:[], total:0, uni:true}); if(g.comps.length===0) ord.push(g); var dv = (y.divisoes||[]).filter(function(d){ return (d.via||"pix")==="pix"; }), v = r2(dv.reduce(function(t, d){ return t+d.valor; }, 0)); g.comps.push({y:y, z:{id:"un"+y.id, uni:true, valor:v, destinoId:(dv[0]||{}).destinoId, conta:(dv[0]||{}).conta||"", comprovante:y.comprovante||null}}); g.total = r2(g.total+v); });
    var l = ord.filter(function(g){ return g.comps.length>1; });
    l.forEach(function(g){ var sbs = []; g.comps.forEach(function(q){ (subsDe(q.y) || []).forEach(function(z){ if(z.fq==="pix" && !z.isento) sbs.push({y:q.y, z:z}); }); });
      var z0 = g.comps[0].z, compRc = (g.comps.filter(function(q){ return q.z.comprovante && q.z.comprovante.url; })[0] || {z:{}}).z.comprovante || null, compLf = (sbs.filter(function(q){ return q.z.comp; })[0] || {z:{}}).z.comp || null;
      g.y0 = g.comps[0].y; g.sb = {k:"grp"+g.id, grp:true, uni:!!g.uni, gid:g.id, fq:"pix", forma:"Pix", modo:"Agrupado", conta:(sbs.length ? unicos(sbs.map(function(q){ return q.z.conta; })) : rotuloD(s, destinoDe(z0.destinoId), z0.conta||"")), dc:sbs.map(function(q){ return q.z.dc; }).join(" + "), valor:g.total,
        comp:compLf || compRc, ok:sbs.length>0 && sbs.every(function(q){ return q.z.ok; }), inf:sbs.length>0 && sbs.every(function(q){ return q.z.inf; }), ps:sbs.reduce(function(a, q){ return a.concat(q.z.ps); }, [])};
      sbs.forEach(function(q){ ocultas[q.y.id+"|"+q.z.k] = true; }); });
    return {l:l, ocultas:ocultas}; })();
  var emGrupo = {}; gruposRc.l.forEach(function(g){ g.comps.forEach(function(q){ emGrupo[q.z.id] = true; }); });
  var autoVistos = []; (sel ? [sel].concat(irmaosTopo(sel)) : []).filter(function(y){ return y.auto && y.status==="direcionado"; }).forEach(function(y){ (subsDe(y) || []).forEach(function(z){ if(!z.isento) autoVistos.push((z.fq||"pix")+"|"+Math.round(z.valor*100)); }); });
  // 07/12/2026 (Marcus, P0 Isabele 000455): o pedido complementar (~2) guarda em "pagos" um RESUMO das linhas já direcionadas (pagId LF<internoId>#<linha>).
  // Se a mesma linha do lançamento já aparece por outro pedido do acerto nesta tabela, o resumo não vira outra linha nem entra no Já pago. Identidade = pagId/linha, nunca o valor.
  var linhaDoPago = function(q){ var m = /^LF(.+)#(\d+)$/.exec(String(q.pagId||"")); if(m) return m[1]===String(sel.internoId||"") ? Number(m[2]) : -1; return !q.pagId && typeof q.linha==="number" ? q.linha : -1; };
  var linhasNaTela = {}; (sel && sel.internoId ? irmaosTopo(sel) : []).forEach(function(y){ if(y.internoId===sel.internoId && (y.status==="fila" || y.status==="direcionado")) (y.linhas||[]).forEach(function(k){ linhasNaTela[k] = true; }); });
  var pagoRepetido = function(q){ var k = sel && sel.internoId ? linhaDoPago(q) : -1; return k>=0 && !!linhasNaTela[k]; };
  var pagosSel = sel ? (sel.pagos||[]).filter(function(q){ return !pagoRepetido(q); }) : [];
  // 08/12/2026 (Marcus, acerto 000474): cada "Link" já pago acha a solicitação ORIGINAL do setor de links (parcelas, data, CNPJ, comprovante e quem confirmou).
  // Status sem "Pago": Confirmado Setor Link (só com prova do setor), ou a etapa do pedido irmão (A direcionar, Direcionado, Conferência, Confirmado).
  // EDITAR ACERTO, QUANDO (Marcus, 20/12/2026): a lista individual edita em qualquer etapa; a equipe do Financeiro só o acerto que está na Conferência. Todos assumem antes; com outra pessoa no acerto ninguém edita.
  // motivoEdAc = por que a edição está bloqueada agora ("" = liberada). Aparece no aviso da tela e dentro do editor. O servidor confere tudo de novo (domain/permissao-editar-acerto.js).
  var gSel = sel ? porAcerto[chaveDe(sel)] : null, etSel = !sel ? -1 : sel.status==="confirmado" ? 3 : gSel ? gSel.et : etapaDe(sel);
  var motivoEdAc = !sel || !trId ? "" : !permEd.todas && etSel!==2 ? "Sua conta edita só o acerto que está na Conferência. Este está em "+NOMES_ET[etSel]+"."
    : travaOutro ? direcionadorTxt+" está com este acerto. Só uma pessoa edita por vez." : travaAqui && travaAqui.ok ? "" : editaBase ? "Clique em Assumir antes de editar este acerto." : permEd.todas ? "" : "Sua conta não assume acertos no Direcionar. Peça a liberação à direção.";
  // EXCLUIR (10/12/2026): pagamentos do acerto aberto que não são linha do lançamento, para o Editar acerto mostrar com "Excluir" (a mesma regra que o servidor confere)
  var foraDaEdicao = function(l0){ if(!l0) return []; var outros = (s.lancFin||[]).filter(function(x){ return x.id!==l0.id && (l0.internoId ? x.internoId===l0.internoId : !!l0.pedidoRep && (x.pedidoRep===l0.pedidoRep || x.repAcertoId===l0.pedidoRep)); });
    return foraDoLancamento(l0, dp.pix, outros).map(function(it){ var y = it.tipo==="pedido" ? dp.pix.filter(function(z){ return z.id===it.id; })[0] : null, et = y ? (y.status==="confirmado" ? 3 : etapaDe(y)) : 0;
      var conta = it.tipo==="pedido" ? (it.divisoes||[]).map(function(d){ return rotuloD(s, destinoDe(d.destinoId), d.conta || ""); }).filter(Boolean).join(" + ") : it.obs;
      var dia = it.data ? String(typeof it.data==="number" ? new Date(it.data-3*3600e3).toISOString() : it.data).slice(0, 10) : "";
      var arqY = y && !(it.comp && it.comp.url) ? recupArqs(y).arqs[0] : null;   // 11/12/2026: o pedido guarda só o nome; o arquivo é procurado como na tabela normal
      return Object.assign({}, it, {comp:arqY || it.comp, contaTxt:conta ? nomeC(contaCurta(conta)) : (it.tipo==="pago" ? "Destino a conferir" : "—"), dataTxt:/^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia.split("-").reverse().join("/") : "", status:it.tipo==="pago" ? "Já pago" : et===3 ? "Confirmado" : et===2 ? "Conferência" : "Direcionado", travado:et===3}); }); };
  var lfSel = sel ? (lfDe(sel) || (s.lancFin||[]).filter(function(x){ return sel.internoId ? x.internoId===sel.internoId : !!sel.kitId && (x.id==="LFR_"+sel.kitId || x.repAcertoId===sel.kitId); })[0]) : null;
  var usLk = {}, solsPg = sel ? (sel.pagos||[]).map(function(q){ return q.forma==="link" ? solDoLinkPago(s.lp, q, sel.revendedora || sel.quem, (lfSel && lfSel.repAcertoId) || "", usLk) : null; }) : [];
  var stPago = function(q, n){ if(q && q.forma==="dinheiro") return ["Confirmado", "var(--positivo)", "Dinheiro: confirmado automaticamente; a conferência física é de outro setor"];   // 20/12/2026 (Marcus): dinheiro registrado no acerto nunca fica pendente
  var sl = solsPg[n], cs = sl ? confirmacaoDoSetor(sl) : null;
    if(cs) return compValido(q.comp) || compValido(sl && sl.comprovante) ? ["Confirmado", "var(--positivo)", "Confirmado pelo setor de links: "+cs.por+(cs.nota ? " · "+cs.nota : "")] : ["Sem comprovante", "#f5c14b", "O setor de links registrou ("+cs.por+(cs.nota ? " · "+cs.nota : "")+"), mas falta o comprovante"];   // 19/12/2026
    var y = q.pid ? dp.pix.concat(autoPed).filter(function(z){ return z.pid===q.pid && z.status!=="cancelado"; })[0] : null;
    if(y){ var ey = etapaDe(y); if((jaDir(y) && situ(y)[0]==="Conferido") || ey===3){ var pvS = pendComp(y); if(pvS) return [pvS, "#f5c14b", pvS==="Sem comprovante" ? "Confirmado sem comprovante: verificar" : "Há registro do comprovante, mas o arquivo não abre: verificar"]; return ["Confirmado", "var(--positivo)", ""]; } return ey===2 ? ["Conferência", "#E879F9", ""] : ey===1 ? ["Direcionado", "#60A5FA", ""] : ["A direcionar", "#f5c14b", ""]; }
    var lx = lfSel && q.linha!=null ? (lfSel.linhas||[])[q.linha] : null, pts = lx ? (lx.partes||[]) : [];
    if(pts.length && pts.every(function(z){ return z.ok; })) return ["Confirmado", "var(--positivo)", ""];
    return q.comp || pts.some(function(z){ return z.comprovante; }) ? ["Conferência", "#E879F9", "Comprovante recebido: aguarda a direção conferir"] : ["Direcionado", "#60A5FA", "Sem comprovante"]; };
  var vLinkSetor = r2(pagosSel.reduce(function(t, q){ var n = (sel.pagos||[]).indexOf(q); return t+(solsPg[n] && confirmacaoDoSetor(solsPg[n]) ? Number(q.valor)||0 : 0); }, 0));
  var uniModal = (function(){ if(!uniAb || !sel) return null;
    var vl = function(y){ return r2((y.divisoes||[]).reduce(function(u, d){ return u+d.valor; }, 0)); };
    var lst = uniElegiveis.slice().sort(function(a, b){ return (a.id===uniAb.de ? 0 : 1)-(b.id===uniAb.de ? 0 : 1); });
    var esc = lst.filter(function(y){ return uniAb.ids[y.id]; }), tot = r2(esc.reduce(function(t, y){ return t+vl(y); }, 0));
    var CH = "bg-[var(--bloco-colunas)] px-1.5 py-1 text-center text-[11px] font-semibold", CC = "flex min-h-[32px] items-center justify-center bg-[#15213a] px-1.5 text-center text-[13px]";
    var BA2 = "grid h-7 place-items-center whitespace-nowrap rounded-md border border-border bg-card px-3 text-[13px] leading-none hover:bg-white/10", BP2 = "grid h-7 place-items-center whitespace-nowrap rounded-md border border-primary bg-primary/20 px-3 text-[13px] leading-none text-primary hover:bg-primary/30";
    return e("div",{className:"fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4", role:"dialog", "aria-modal":"true", onClick:function(){ setUniAb(null); }},
      e("div",{className:"flex w-full max-w-xl flex-col gap-2 rounded-lg border border-border bg-card p-3", onClick:function(ev){ ev.stopPropagation(); }},
        e("div",{className:"text-[13px] font-semibold"}, "Unificar pagamentos"),
        e("div",{className:"grid grid-cols-[2.5rem_4.5rem_minmax(0,1fr)_6.5rem_3rem] gap-px bg-border"},
          ["Selecionar", "Pagamento", "Conta", "Valor", "Ver"].map(function(t){ return e("div",{key:"h"+t, className:CH}, t); }),
          lst.map(function(y){ var cs = compsDe(y); return e(Fragment,{key:"u"+y.id},
            e("div",{className:CC}, e("input",{type:"checkbox", "aria-label":"Selecionar "+BKC(vl(y)), checked:!!uniAb.ids[y.id], onChange:function(ev){ var x = Object.assign({}, uniAb.ids); if(ev.target.checked) x[y.id] = true; else delete x[y.id]; setUniAb(Object.assign({}, uniAb, {ids:x})); }})),
            e("div",{className:CC}, "Pix"), e("div",{className:CC}, contasDir(y)), e("div",{className:CC+" tabular-nums"}, BKC(vl(y))),
            e("div",{className:CC}, cs.length ? e("button",{type:"button", onClick:function(){ setVerComp({nome:nomePropio(y.revendedora || y.quem), lista:cs, analises:cs.map(function(cm){ return analiseDe(y, null, cm); })}); }, className:BTN_CEL}, "Comprovante") : "—")); })),
        e("div",{className:"text-[13px]"}, "Total selecionado: ", e("b",{className:"tabular-nums"}, BKC(tot))),
        e("div",{className:"flex justify-end gap-2"}, e("button",{type:"button", onClick:function(){ setUniAb(null); }, className:BA2}, "Cancelar"),
          e("button",{type:"button", disabled:esc.length<2, onClick:function(){ c.d({type:"DP", op:"unifica", ids:esc.map(function(y){ return y.id; }), por:c.por}); setUniAb(null); }, title:"Junta os selecionados em uma linha. Não confirma nada", className:BP2+" disabled:opacity-50"}, "Unificar"))));
  })();
  // DATAS DO PAGAMENTO no resumo (Marcus, 06/12/2026): todas as datas distintas do acerto, compactas ("27/11 e 02/12/2026"); desconhecida = traço, nunca a de hoje
  var datasSel = (function(){ if(!sel) return []; var m = {}, l0 = lfDe(sel); (l0 ? l0.linhas||[] : []).forEach(function(q){ if(q.pid && sel.pid && q.pid!==sel.pid && !sel.internoId) return; (q.partes||[]).forEach(function(p){ if(/^[0-9]{4}-[0-9]{2}-[0-9]{2}/.test(p.dataPagamento||"")) m[p.dataPagamento.slice(0, 10)] = 1; }); }); (sel.pagos||[]).forEach(function(q){ if(/^[0-9]{4}-[0-9]{2}-[0-9]{2}/.test(q.data||"")) m[q.data.slice(0, 10)] = 1; }); if(/^[0-9]{4}-[0-9]{2}-[0-9]{2}/.test(sel.dataPagamento||"")) m[sel.dataPagamento.slice(0, 10)] = 1; return Object.keys(m).sort(); })();
  var datasTxt = function(ds){ if(!ds.length) return "—"; if(ds.length===1) return dtBr(ds[0]); var ult = dtBr(ds[ds.length-1]), anoU = ult.slice(6); var corpo = ds.slice(0, -1).map(function(d){ return d.slice(0, 4)===anoU ? dtBr(d).slice(0, 5) : dtBr(d); }); return corpo.join(", ")+" e "+ult; };
  var horaSync = e(HoraSync);   // 17/12/2026: a hora se atualiza sozinha (componente próprio); a tela inteira não redesenha a cada 5 s. 20/12/2026: fica sempre montada (mostra também quando o servidor não respondeu)
  // TOPO (Marcus, 20/12/2026, rodada Direcionar): só o título no centro e a última leitura real à esquerda. O texto do robô e o "Executar agora" saíram do topo: ficam numa linha secundária, fechada, aberta pelo botão "Robô" (só Financeiro).
  // Nada do robô foi desligado: a leitura, a marca IA de cada linha e o agendamento rodam no servidor e não dependem desta linha.
  var podeRobo = podeConferirPag(s.usuario) || podeFinanceiro(s.usuario);
  var roboBotao = podeRobo ? e("button",{type:"button", "aria-expanded":roboAb, onClick:function(){ setRoboAb(!roboAb); }, title:roboAb ? "Esconde a situação do robô de comprovantes" : "Mostra a situação do robô de comprovantes e o Executar agora", className:"inline-flex h-[18px] items-center whitespace-nowrap rounded-sm border border-white/30 bg-white/10 px-1.5 text-[11px] font-normal normal-case leading-none tracking-normal text-white hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white"}, roboAb ? "Fechar robô" : "Robô") : null;
  var roboLinha = podeRobo && roboAb ? e("div",{className:"flex min-h-6 flex-wrap items-center justify-center gap-2 border-b border-border bg-card px-2 py-0.5 text-white"}, e(RoboComprovantesBarra)) : null;
  var pedido = Painel({t:"Direcionar pagamento", centro:true, acao:horaSync || botaoAtend, acaoDir:roboBotao, sub:roboLinha}, "", "", "", e("div",{className:"@container overflow-x-auto"}, e("div",{className:"flex flex-col gap-px bg-border @[68rem]:grid @[68rem]:[grid-template-columns:var(--gtopo)]", style:{"--gtopo":"7.5rem minmax(9.5rem,14rem) "+GR}},   // 20/12/2026: lado a lado a partir de 68rem de largura útil (antes 78rem: em 1366 com o menu aberto o Resumo ia para cima e o painel passava da altura); colunas com mínimo menor; se ainda assim não couber, a rolagem é interna (antes o lado direito era cortado)   // tela larga: cabeçalho, Resumo e Pagamento usam as MESMAS colunas, então toda linha vertical continua na de baixo (Marcus, 26/11/2026)
    e("div",{className:"grid grid-cols-2 gap-px bg-border @[68rem]:col-span-11 @[68rem]:grid-cols-subgrid"}, e("div",{className:CABC+" @[68rem]:col-span-2"}, "Resumo financeiro"), e("div",{className:CABC+" gap-2 @[68rem]:col-span-9"}, "Pagamentos do acerto", (permEd.todas || permEd.conferencia) && sel && edAc!==sel.id? e("button",{type:"button", "aria-disabled":motivoEdAc ? true : undefined, onClick:function(){ if(motivoEdAc){ setErro(motivoEdAc); return; } setErro(""); setEdAc(sel.id); }, title:motivoEdAc || "Edita todos os pagamentos não confirmados deste acerto. Não confirma nenhum pagamento", className:"inline-flex h-[18px] items-center whitespace-nowrap rounded-sm border-[0.5px] border-primary bg-primary/20 px-1.5 text-[11px] font-semibold normal-case leading-none tracking-normal text-primary hover:bg-primary/30"+(motivoEdAc ? " opacity-60" : "")}, "Editar acerto") : null)),   // 20/12/2026 (Marcus): botão para a lista individual e para a equipe do Financeiro (antes exigia souMarcus); bloqueado = clicar mostra o motivo
    e("div",{className:"grid grid-cols-1 gap-px bg-border @[68rem]:col-span-11 @[68rem]:grid-cols-subgrid"},
      e("div",{className:"grid min-w-0 grid-cols-[7.5rem_minmax(0,1fr)] content-start bg-card @[68rem]:col-span-2 @[68rem]:grid-cols-subgrid @[68rem]:gap-x-0"},
        !sel ? ROTS_VAZIO.map(function(r){ return RL(r, r==="Direcionador" ? "Disponível" : ""); }) : [
                // QUEM ESTÁ COM O ACERTO (Marcus, 20/12/2026, rodada Direcionar): três estados que não se confundem. Outra pessoa = "Nome está atuando" (âmbar, para todo mundo, inclusive quem só vê);
                // a vez é sua = "Sua vez" (verde) + Soltar; livre = botão Assumir (azul vivo, texto branco, 20 px no meio da linha de 24 px, área de clique de 24 px, foco de teclado com contorno branco).
                RL("Direcionador", travaOutro ? e("span",{"data-vez":"outro", className:"inline-flex flex-wrap items-center justify-center gap-x-1", title:direcionadorTxt+" está com este acerto. Só uma pessoa edita por vez"}, e("b",null, direcionadorTxt), "está atuando")
                  : !editaBase || !trId ? direcionadorTxt
                  : travaAqui && travaAqui.ok ? e("span",{"data-vez":"minha", className:"inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5"}, e("b",{style:{color:"var(--positivo)"}, title:"Só você edita e envia este acerto até soltar ou trocar de acerto"}, "Sua vez"), e("span",null, direcionadorTxt), e("button",{type:"button", onClick:function(){ setQuero(""); }, title:"Libera o acerto para outra pessoa direcionar", className:"inline-flex h-[20px] items-center whitespace-nowrap rounded-sm border border-border bg-card px-2 text-[11px] leading-none hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white"}, "Soltar"))
                  : e("button",{type:"button", "data-vez":"livre", onClick:pegarVez, title:"Assume a responsabilidade por este acerto: só você edita e envia até soltar ou trocar de acerto. Quem clicar antes fica com ele", className:"relative inline-flex h-[20px] min-w-[5rem] items-center justify-center whitespace-nowrap rounded-sm border border-[#93C5FD] bg-[#2563EB] px-3 text-[11px] font-semibold leading-none text-white after:absolute after:-inset-x-1 after:-inset-y-[3px] after:content-[''] hover:bg-[#1D4ED8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white"}, "Assumir"),   // 19/12/2026 (Marcus): o botão de cima se chama Assumir; "Enviar" continua sendo o que direciona
                  travaOutro ? "#f59e0b" : null, true),   // 07/12/2026 (Marcus): quem está direcionando este acerto agora (trava do servidor). 08/12/2026: a vez é pega no botão Direcionar; abrir só mostra
                RL("Revendedora", nomePropio(String(sel.origem==="rep" ? (sel.revendedora || sel.quem) : sel.quem)), null, true),   // 07/12/2026 (Marcus): só o nome cadastrado; a dívida anterior tem linha própria e o nome quebra a linha em vez de invadir a coluna ao lado
                dividaSel>0.009 ? RL("Dívida anterior", BKC(dividaSel), "#f5c14b") : null,   // 30/11/2026: pagamento de dívida anterior chega identificado (a parte da dívida pode ser só uma fatia do Pix)   // só o nome completo da revendedora (Marcus, 30/11/2026): sem linha Representante, Atendimento nem Observação
                RL("Origem", sel.origem==="rep" ? "Representante" : "Interno"),
                RL("Responsável", sel.origem==="rep" ? nomeRepPadrao(sel.repOrigem || (sel.auto ? "" : String(sel.quem||"").replace(/^Representante\s+/, "")) || "A definir") : nomePropio(String(sel.atendente || "—"))),   // 01/12/2026 (Marcus): quem trouxe o acerto, logo abaixo da revendedora: representante ou funcionária do atendimento interno
                RL("Acerto nº", e(NumeroAcerto,{chaves:[sel.kitId || (sel.lf && sel.lf.pedidoRep), sel.internoId || (sel.lf && sel.lf.internoId)], fixo:sel.numeroAcerto || (sel.lf && sel.lf.numeroAcerto), soNumero:true})),   // 07/12/2026 (Marcus): número do acerto numa linha do Resumo, logo acima de Vendas
                RL("Vendas", sel.vendas>0 ? BKC(sel.vendas) : "—"), RL("A pagar", sel.vendas>0 ? BKC(sel.aPagar) : "—"), RL("Já pago", BKC(soma(pagosSel)), "var(--positivo)"), RL(datasSel.length>1 ? "Pagamentos" : "Pagamento", datasTxt(datasSel)),
                saldoPedido(sel).recebido>0.009 ? RL("Recebido", BKC(saldoPedido(sel).recebido), "var(--positivo)") : null,
                saldoPedido(sel).isentado>0.009 ? RL("Valor isentado", BKC(saldoPedido(sel).isentado), "#7cc4ff") : null,
        (function(){ var vb = r2(partes.filter(function(z){ return z.brinde; }).reduce(function(t, z){ return t+z.valor; }, 0));
          var vi = r2(irmaosTopo(sel).filter(function(y){ return y.status==="fila" && etapaDe(y)<2; }).reduce(function(t, y){ return t+y.valor; }, 0)), viC = r2([sel].concat(irmaosTopo(sel)).filter(function(y){ return y.status==="fila" && etapaDe(y)===2; }).reduce(function(t, y){ var dsc = ((dpPreviaAuto(y) || y).partes || []).reduce(function(t2, z){ return t2+(z.forma==="desconto" ? z.valor : 0); }, 0); return t+y.valor-dsc; }, 0))   /* 19/12/2026: a parte do brinde isentada não é valor a confirmar (Giovanna: R$ 2.076,00, não R$ 2.084,00) */, selC = sel.status==="fila" && etapaDe(sel)>=2;   // 08/12/2026 (Marcus, acerto 000485): com comprovante = Conferência, entra em Aguarda confirmação   // 30/11/2026 (Marcus): outro pagamento do mesmo acerto que ainda espera (ex.: Pix de R$ 100,00 ao lado do cartão) entra em Falta pagar e A direcionar
          var ehDirS = sel.status==="direcionado" || selC, grpS = [sel].concat(irmaosTopo(sel)).filter(function(y){ return y.status==="direcionado"; });   // 05/12/2026: acerto já direcionado mostra o que já está confirmado e o que aguarda; Falta pagar e A direcionar contam só o que ainda está na fila
          var totG = r2(grpS.reduce(function(t, y){ return t+y.valor-(saldoPedido(y).isentado||0); }, 0)), subsG = []; grpS.forEach(function(y){ (subsDe(y) || []).forEach(function(z){ if(!z.isento) subsG.push(z); }); });   // 06/12/2026 (Marcus, Caroline): o resumo somava o pedido inteiro como pendente quando só uma parte aguardava
          var vSetSb = r2(subsG.filter(function(z){ return z.setor; }).reduce(function(t, z){ return t+z.valor; }, 0)), vSetT = r2(vSetSb+vLinkSetor);   // 08/12/2026 (Marcus): link confirmado pelo setor fica numa linha só dele, sem somar de novo em Confirmado
          var vConf = subsG.length ? Math.min(totG, r2(subsG.filter(function(z){ return z.ok && !z.setor; }).reduce(function(t, z){ return t+z.valor; }, 0))) : r2(grpS.filter(function(y){ return situ(y)[0]==="Conferido"; }).reduce(function(t, y){ return t+y.valor; }, 0)), vPend = r2(totG-vConf-vSetSb+viC);
          var fp = ehDirS ? vi : vb>0 ? r2(sel.valor-vb+vi) : r2(sel.valor+vi), ad = ehDirS ? vi : r2(aDirecionar+vi);
          return [vConf>0.009 ? RL("Confirmado", BKC(vConf), "var(--positivo)") : null, vSetT>0.009 ? RL("Confirmado pelo setor de links", BKC(vSetT), "var(--positivo)") : null, vPend>0.009 ? RL("Aguarda confirmação", BKC(vPend), "#E879F9") : null, RL(vb>0 && !ehDirS ? "Falta pagar do acerto" : "Falta pagar", BKC(fp), "#f5c14b"), RL("A direcionar", BKC(ad), "#f5c14b")]; })()],
        // 07/12/2026 (Marcus): o bloco de envio só existe quando há o que direcionar ou um aviso; acerto já direcionado não deixa espaço vazio embaixo de "A direcionar"
        sel && ((c.edita && (!jaDir(sel) || temSocio)) || avisoTxt.t!=="—") && e("div",{className:CEL+" col-span-2 flex-col gap-1 py-1.5"},
          c.edita && podeJuntar && !jaDir(sel) ? e("button",{type:"button", onClick:function(){ alternaJunto(!junto); }, title:junto ? "Volta a dar uma conta para cada Pix" : "A revendedora pagou tudo em um Pix só: uma conta para os Pix somados", className:"h-6 w-full whitespace-nowrap rounded-md border border-border bg-card px-3 text-[13px] leading-none hover:bg-white/10"}, junto ? "Separar os Pix" : "Juntar os Pix") : null,
          c.edita && temSocio ? e("select",{value:casaDiv, "aria-label":"Para quê é o Pix do sócio", title:"Para quê é o Pix do sócio: uma das casas ou pessoal", onChange:function(ev){ setCasa(ev.target.value); }, className:CAMPO+" w-full text-center"}, e("option",{value:""}, "Escolha para quê"), e("option",{value:"pessoal"}, "Pessoal (sem casa)"), CASAS_PIX.map(function(k){ return e("option",{key:k[0], value:k[0]}, k[1]); })) : null,
          // 07/12/2026 (Marcus): Cancelar pedido à esquerda e Enviar à direita, na mesma linha; Enviar sempre em azul (apagado enquanto falta a conta)
          // CANCELAR COM HISTÓRICO (Marcus, 01/12/2026): o pedido sai da fila sem apagar nada; guarda motivo, quem e quando, e passa o comprovante para o pedido mantido
          c.edita && !jaDir(sel) ? e("div",{className:"flex w-full items-center gap-1"},
            !canc ? e("button",{type:"button", onClick:function(){ setCanc({motivo:"Pedido repetido", ref:""}); }, className:"h-6 min-w-0 flex-1 whitespace-nowrap rounded-md border border-border bg-card px-2 text-[13px] leading-none hover:bg-white/10"}, "Cancelar pedido") : null,
            e("button",{type:"button", onClick:confirmar, disabled:!podeEnviar, title:podeEnviar ? "Envia o direcionamento" : "Escolha a conta antes de enviar", className:BOTAO_OK+"min-w-0 flex-1 border-[#93C5FD] bg-[#3B82F6] font-semibold text-white "+(podeEnviar ? "shadow-[0_0_0_1px_#93C5FD] hover:bg-[#60A5FA]" : "cursor-not-allowed opacity-75")}, "Enviar")) : null,
          c.edita && canc ? e("div",{className:"flex w-full flex-col gap-1"},
            e("select",{value:canc.motivo, "aria-label":"Motivo do cancelamento", onChange:function(ev){ setCanc(Object.assign({}, canc, {motivo:ev.target.value})); }, className:CAMPO+" w-full text-center"}, ["Pedido repetido", "Lançado por engano", "Valor incorreto", "Retirado da fila por ordem do Marcus"].map(function(m){ return e("option",{key:m, value:m}, m); })),
            irmaosDe(sel).length ? e("select",{value:canc.ref, "aria-label":"Pedido que fica", onChange:function(ev){ setCanc(Object.assign({}, canc, {ref:ev.target.value})); }, className:CAMPO+" w-full text-center"}, e("option",{value:""}, "Nenhum pedido fica"), irmaosDe(sel).map(function(y){ return e("option",{key:y.id, value:y.id}, "Fica: "+BKC(y.valor)+" · "+(y.status==="direcionado" ? "Direcionado" : "Na fila")+" · "+hm(y.recebidoEm)); })) : null,
            e("button",{type:"button", onClick:function(){ c.d({type:"DP", op:"cancelar", id:sel.id, ref:canc.ref || undefined, motivo:canc.motivo, por:c.por}); setCanc(null); setSelId(null); }, className:"h-6 w-full whitespace-nowrap rounded-md border border-[var(--negativo)] px-3 text-[13px] leading-none text-[var(--negativo)] hover:bg-white/10"}, "Cancelar com histórico"),
            e("button",{type:"button", onClick:function(){ setCanc(null); }, className:"h-6 w-full whitespace-nowrap rounded-md border border-border px-3 text-[13px] leading-none hover:bg-white/10"}, "Voltar")) : null,
          avisoTxt.t!=="—" ? e("span",{className:"text-center text-[13px] font-semibold", style:avisoTxt.cor ? {color:avisoTxt.cor} : undefined}, avisoTxt.t) : null)),
      e("div",{"data-pagamentos-acerto":"1", className:"min-w-0 overflow-x-auto bg-[#0f1829] @[68rem]:col-span-9 @[68rem]:grid @[68rem]:grid-cols-subgrid"}, sel && edAc===sel.id ? e(EditorAcerto,{key:"ed"+sel.id, lf:lfDe(sel), dpId:sel.id, vez:trId, bloqueio:motivoEdAc, por:c.por, linkSetor:function(v){ var sl = solDoLinkPago(s.lp, {valor:v}, sel.revendedora || sel.quem, (lfSel && lfSel.repAcertoId) || "", {}); return !!(sl && confirmacaoDoSetor(sl)); }, curta:function(t){ return t ? nomeC(contaCurta(t)) : t; }, gr:GR, cel:CEL, cab:CABC, ver:function(lista){ setVerComp({nome:nomePropio(String(sel.revendedora || sel.quem || "")), lista:lista}); }, maqs:sel.origem!=="rep" ? [] : maqsDaRep(s.lp, sel.repOrigem).filter(function(m){ return m.ativo; }).map(function(m){ var dM = destinoMaqRep(Object.assign({}, s, {cp:cp}), sel.repOrigem, m.nome); return dM.ok ? {nome:m.nome, conta:{id:dM.destinoId, cta:dM.conta || "", rot:m.nome+" · "+rotuloD(s, destinoDe(dM.destinoId), dM.conta || "")}} : null; }).filter(Boolean), arvore:function(fA){ return arvoreDe(fA, true); }, rotulo:function(vA, ctaA){ return rotuloD(s, destinoDe(vA), ctaA); }, aplicar:function(itens){ c.d({type:"SYNC_MODULO", chave:"pag", conteudo:itens}); }, fora:foraDaEdicao(lfDe(sel) || semLancamento(sel)), acoes:!souMarcus ? null : function(){ var l0 = lfDe(sel), etS = sel.status==="confirmado" ? 3 : etapaDe(sel), it = [], per = [], ptS = partesDe(sel).filter(function(z){ return z.brinde && !z.isenta; })[0] || null; if(!l0) return {itens:it, perigo:per};
        if(etS<3) [0, 1, 2].forEach(function(et){ if(et!==etS) it.push({rot:"Mover para "+NOMES_ET[et], onClick:function(){ setEdAc(""); c.d({type:"DP", op:"etapa_manual", id:sel.id, et:et, de:etS, por:c.por}); }}); });
        if(etS<3 && sel.etapaManual) it.push({rot:"Voltar à etapa automática", onClick:function(){ setEdAc(""); c.d({type:"DP", op:"etapa_manual", id:sel.id, et:null, de:etS, por:c.por}); }});
        if(etS<3 && !(lfDe(sel) && lfDe(sel).linhas.some(function(q){ return q && partesSemComprovante(q).length; }))) it.push({rot:"Confirmar sem comprovante", onClick:function(){ setEdAc(""); conferirAqui(sel); }});
        if(etS<3 && ptS) it.push({rot:"Isentar", onClick:function(){ setEdAc(""); c.d({type:"DP", op:"reabre", id:sel.id}); setErro(""); setIsenAb({pk:sel.id+"|"+ptS.id, valor:ptS.valor}); }});
        if(etS<3) per.push({rot:"Rejeitar pagamento", onClick:function(){ var m = window.prompt("Motivo da rejeição:"); if(m && String(m).trim()){ setEdAc(""); rejeitarAqui(sel, m); } }});
        if(etS===3) per.push({rot:"Reabrir conferência", onClick:function(){ setEdAc(""); desfazerAqui(sel); }});
        return {itens:it, perigo:per}; }, fechar:function(){ setEdAc(""); }}) : e("div",{className:"grid min-w-[46rem] content-start self-start gap-px bg-border pb-px [grid-template-columns:var(--gr)] @[68rem]:col-span-9 @[68rem]:!min-w-0 @[68rem]:grid-cols-subgrid", style:{"--gr":GR, gridTemplateRows:"30px"}},   // content-start (Marcus, 16/11/2026): 1 ou 2 pagamentos ficam em cima, do tamanho deles; 3, 4, 5... vão descendo

        ["Pagamento", "Modo", "Conta", "Valor", "Parcelas", "Data", "Comprovante", "Status", "Ações"].map(function(t, i){ return e("div",{key:"p"+i, className:CABC+(i===8 ? " right-0 z-10" : "")}, t); }),
        !sel || jaDir(sel) ? null : partes.map(renderParte),
        !sel ? null : gruposRc.l.map(function(g){ var cl = CEL.replace("bg-card", "bg-[#15213a]");
          return e(Fragment,{key:"gr"+g.id}, linhaAcerto(g.y0, g.sb), grpAb[g.id] ? g.comps.map(function(q){ return e(Fragment,{key:"gc"+q.z.id}, e("div",{className:cl}, "↳ Pix"), e("div",{className:cl}, "Componente"), e("div",{className:cl}, contaCurta(rotuloD(s, destinoDe(q.z.destinoId), q.z.conta||""))), e("div",{className:cl+" tabular-nums"}, BKC(q.z.valor)), e("div",{className:cl}), e("div",{className:cl+" tabular-nums"}, dtBr(q.z.data)), e("div",{className:cl}, "Mesmo comprovante"), e("div",{className:cl}, q.z.uni ? "Direcionado" : "Já recebido"), e("div",{className:cl+" right-0 z-10 border-l border-border"}, c.edita && !confSel && !q.z.uni ? e("button",{type:"button", title:"Estorna este recebimento: o valor volta ao saldo e o histórico fica guardado", onClick:function(){ c.d({type:"DP", op:"estorna_recebimento", id:q.y.id, rid:q.z.id, motivo:"Estornado no Direcionar", por:c.por}); }, className:"h-[22px] whitespace-nowrap rounded-md border border-border bg-card px-1.5 text-[13px] leading-none hover:bg-white/10"}, "Estornar") : null)); }) : null); }),
        !sel ? null : vivos(sel.recebimentos).filter(function(z){ return !emGrupo[z.id]; }).map(function(z){ var cl = CEL.replace("bg-card", "bg-[#15213a]");
          return e(Fragment,{key:"rc"+z.id}, e("div",{className:cl}, "Pix"), e("div",{className:cl}, "Já recebido"), e("div",{className:cl, title:z.comprovante ? "Com comprovante" : ""}, contaCurta(rotuloD(s, destinoDe(z.destinoId), z.conta||""))), e("div",{className:cl+" tabular-nums"}, BKC(z.valor)), e("div",{className:cl}), e("div",{className:cl+" tabular-nums"}, dtBr(z.data)), e("div",{className:cl}, z.comprovante && z.comprovante.url ? e("button",{type:"button", onClick:function(){ setVerComp({nome:nomePropio(sel.revendedora || sel.quem), lista:[Object.assign({}, z.comprovante, {conta:rotuloD(s, destinoDe(z.destinoId), z.conta||""), valor:z.valor})]}); }, className:BTN_CLARO}, "Comprovante") : (z.comprovante ? "Anexado" : "—")), e("div",{className:cl, style:{color:"var(--positivo)"}}, "Recebido "+String(z.data||"").slice(8,10)+"/"+String(z.data||"").slice(5,7)),
            e("div",{className:cl+" right-0 z-10 border-l border-border"}, c.edita && !confSel ? e("button",{type:"button", title:"Estorna este recebimento: o valor volta ao saldo e o histórico fica guardado", onClick:function(){ c.d({type:"DP", op:"estorna_recebimento", id:sel.id, rid:z.id, motivo:"Estornado no Direcionar", por:c.por}); }, className:"h-[22px] whitespace-nowrap rounded-md border border-border bg-card px-1.5 text-[13px] leading-none hover:bg-white/10"}, "Estornar") : null)); }),
        !sel ? null : vivos(sel.isencoes).filter(function(z){ return !z.total; }).map(function(z){ var cl = CEL.replace("bg-card", "bg-[#15213a]");   // isenção parcial: linha própria, "Isentado" em azul, sem conta
          return e(Fragment,{key:"isp"+z.id}, e("div",{className:cl}, "Isenção"), e("div",{className:cl}, "Brinde"), e("div",{className:cl}, "—"), e("div",{className:cl+" tabular-nums"}, BKC(z.valor)), e("div",{className:cl}), e("div",{className:cl+" tabular-nums"}, dMs(z.ts)), e("div",{className:cl}, "—"), e("div",{className:cl, style:{color:"#7cc4ff"}, title:z.motivo+" · "+z.por}, "Isentado"),
            e("div",{className:cl+" right-0 z-10 border-l border-border"}, c.edita && !z.auto && !confSel ? e("button",{type:"button", title:"Desfaz a isenção: o valor volta a ser cobrado e o histórico fica guardado", onClick:function(){ c.d({type:"DP", op:"isenta_desfaz", id:sel.id, iid:z.id, por:c.por}); }, className:"h-[22px] whitespace-nowrap rounded-md border border-border bg-card px-1.5 text-[13px] leading-none hover:bg-white/10"}, "Desfazer") : null)); }),   // 01/12/2026 (Marcus): escolher ou confirmar uma conta mantém o Pix na mesma posição; a outra linha não se mexe
        sel && (sel.pagos||[]).map(function(q, n){ if(pagoRepetido(q)) return null; var ixA = autoVistos.indexOf((q.forma||"pix")+"|"+Math.round((Number(q.valor)||0)*100)); if(ixA>=0){ autoVistos.splice(ixA, 1); return null; }   // mesmo pagamento já mostrado pelo lançamento automático: não repete
          var lk = q.forma==="link", cel = CEL;   // mesma altura e mesmo padding das outras linhas (Marcus, 05/12/2026: linhas uniformes)   // já pagos (inclusive links): só consulta, sem pedir direcionamento
          var cartao = q.forma==="credito" || q.forma==="debito" || q.forma==="getnet", mq = cartao && sel.origem==="rep" ? maqDaRep(s, sel.repOrigem) : null, mu = cartao && sel.origem!=="rep" ? (s.px || {}).maquininha : null;   // 01/12/2026 (Marcus): Pagamento = como pagou (Cartão crédito 3x); Conta = a maquininha usada e o CNPJ; Status = Pago
          var ehPix = q.forma==="pix";   // 01/12/2026 (Marcus): todo Pix já pago aparece com "Pix", o valor, o destino e "Pago"; sem destino achado, "Destino a conferir" (nunca a sugestão de hoje)
          var nome = ehPix ? "Pix" : lk ? "Link" : cartao ? "Maquininha" : textoPago(q), mkP = q.modo || (q.forma==="getnet" ? (sel.origem==="rep" ? "debito" : "credito") : q.forma);   // 08/12/2026: Getnet da representante = débito; do Interno = crédito à vista   // 05/12/2026 (Marcus): a coluna Pagamento mostra só a forma; banco, CNPJ e parcelas ficam na Conta
          var contaPg = ehPix ? destinoPago(q, n) : lk ? (rotuloContaPadrao(q.obs||"", bancoLink(q.obs)) || ("CNPJ "+(q.cnpj||"a definir"))) : cartao ? (q.cnpj ? "Maquininha · CNPJ "+q.cnpj : mq ? nomeMaquininha({nome:mq.nome, cnpjId:mq.cnpj, adquirente:mq.adquirente}) || mq.nome+(mq.cnpj ? " · "+((cp.destinos.filter(function(z){ return z.tipo==="CNPJ" && z.cnpjId===mq.cnpj; })[0] || {nome:""}).nome || "CNPJ "+mq.cnpj) : "") : sel.origem==="rep" ? "Falta vincular a maquininha de "+sel.repOrigem+" em Contas para pagamentos de acertos" : mu && mu.ativa!==false && mu.nome ? nomeMaquininha(mu) || mu.nome+(/getnet/i.test(mu.nome) ? " · Pontual · "+(((s.pf && s.pf.fornecedores) || []).filter(function(f0){ return /^pontual$/i.test(f0.nome); })[0] || {cnpj:""}).cnpj : mu.cnpj ? " · CNPJ "+mu.cnpj : " · CNPJ a definir") : "—") : "—";   // a Getnet do atendimento interno é da Pontual: empresa e CNPJ vêm do cadastro da Pontual   // atendimento interno: a maquininha única (Chaves Pix) e o CNPJ dela (Marcus, 02/12/2026: cartão sem CNPJ não serve)
          contaPg = nomeC(contaPg);   // 07/12/2026: Banco + final do CNPJ
          // 08/12/2026 (Marcus): parcelas e data aparecem aqui como no Editar acerto; o link usa o registro do setor; sem informação = "Não informado" (nunca inventado)
          var slP = solsPg[n], stP = stPago(q, n), lxP = lfSel ? (lfSel.linhas||[]).filter(function(l){ return l && l.tipo==="pagamento" && !l.isento && Math.abs((Number(l.valor)||0)-(Number(q.valor)||0))<0.005 && (l.forma===q.forma || (cartao && (l.forma==="credito" || l.forma==="debito"))); })[0] : null;   // acerto antigo: parcelas e data vêm do lançamento (o mesmo que o Editar acerto lê)
          if(cartao && !q.modo && lxP && (lxP.forma==="credito" || lxP.forma==="debito")) mkP = lxP.forma;
          var nLk = lk ? (Number(slP && slP.parcelas) || Number(q.parcInf) || Number(q.parc) || Number(lxP && lxP.parcelas) || 0) : 0, pcC = cartao ? parcCartao(mkP, q.parcInf || q.parc || (lxP && lxP.parcelas) || (q.forma==="getnet" ? 1 : 0)) : "";
          var parcPg = cartao ? (pcC==="—" ? "Não informado" : pcC) : lk ? (nLk>=1 ? nLk+"x" : "Não informado") : "", dtPg = (lk && slP && slP.pagoEm) || q.data || (lxP && (((lxP.partes||[])[0] || {}).dataPagamento || lxP.data)) || "";
          var verPg = lk && slP && (confirmacaoDoSetor(slP) || slP.comprovante) ? e("button",{type:"button", title:"Dados da transação no setor de links", onClick:function(){ setVerComp({nome:nomePropio(sel.revendedora || sel.quem), lista:[], dados:dadosDoLink(s.lp, slP), anexoKey:slP.comprovante && slP.comprovante.key || ""}); }, className:BTN_CLARO}, "Comprovante")
            : q.comp && q.comp.url ? e("button",{type:"button", onClick:function(){ setVerComp({nome:nomePropio(sel.revendedora || sel.quem), lista:[Object.assign({}, q.comp, {conta:contaPg, valor:q.valor})]}); }, className:BTN_CLARO}, "Comprovante") : q.comp ? anexadoCel(sel, q.comp) : "—";
          return e(Fragment,{key:"pg"+n}, e("div",{className:cel}, nome), e("div",{className:cel}, cartao ? modoCartao(mkP) : "—"), e("div",{className:cel, style:cartao && !q.cnpj && !(mq && mq.cnpj) && !(mu && mu.cnpj) ? {color:"#f5c14b"} : undefined}, contaPg), e("div",{className:cel+" tabular-nums"}, BKC(q.valor)), e("div",{className:cel}, parcPg), e("div",{className:cel+" tabular-nums"}, dtPg ? dtBr(String(dtPg).slice(0,10)) : "Não informada"), e("div",{className:cel}, verPg), e("div",{className:cel+" whitespace-nowrap", style:{color:stP[1]}, title:stP[2] || undefined}, stP[0]), e("div",{className:cel+" right-0 z-10 border-l border-border"}, "—")); }),
        // mesmo acerto: pagamentos já direcionados (só consulta) e os que ainda esperam (um clique troca o pagamento aberto)
        sel && (jaDir(sel) ? [sel] : []).concat(irmaosTopo(sel)).filter(function(y){ return !y.pid || !(sel.pagos||[]).some(function(q){ return q.pid===y.pid; }); }).sort(function(a, b){ return (Number(a.divida)>0.009 ? 1 : 0)-(Number(b.divida)>0.009 ? 1 : 0); }).reduce(function(a, y){ var ss0 = jaDir(y) ? subsDe(y) : null, ss = ss0 ? ss0.filter(function(sb){ return !gruposRc.ocultas[y.id+"|"+sb.k]; }) : null; return a.concat(ss ? ss.map(function(sb){ return linhaAcerto(y, sb); }) : [linhaAcerto(y)]); }, []),
        ))),
    )));
  return e("div",{"data-direcionar-raiz":"1", style:altDir ? {height:altDir} : undefined, className:"[&>section[data-painel-acerto]]:shrink-0 "+(edAc ? "[&>section:first-child]:shrink-0 " : "")+"[--topo-tabela:var(--bloco-colunas)] [--border:rgba(255,255,255,0.3)] [--color-border:rgba(255,255,255,0.3)] [--color-success:var(--positivo)] [--color-destructive:var(--negativo)] [--color-card:#15213a] -mx-4 -mb-4 -mt-4 flex flex-col gap-0 md:-mx-6 md:-mb-6 md:-mt-6 [&_section]:!rounded-none [&_section]:!border-x-0 [&_section]:!border-t-0 [&_section]:!border-b-2 [&_section]:!border-b-white [&_*]:!text-[11px] [&_td]:!text-center [&_th]:!text-center [&_input]:!text-center [&_select]:!text-center"},
    e(PedidosKit),
    !editaBase && e("span",{className:"px-2 text-[13px] text-foreground"}, "Só quem direciona Pix confirma. Você pode ver."),   // 08/12/2026: sem a vez do acerto (botão Direcionar) não aparece este aviso; o Resumo mostra o botão ou quem está direcionando
    pedido,
    (avisosCerebro(s), null),   // os Avisos do dia saíram da tela (Marcus, 25/11/2026); a chamada só carrega as contas no cálculo
    e("div",{"data-linhas-inteiras":"1", className:"[&_.overflow-x-auto]:snap-y [&_.overflow-x-auto]:snap-mandatory [&_tbody_tr:not(:last-child)]:snap-start grid grid-cols-1 items-stretch gap-0 min-[1280px]:grid-cols-4 [&_th]:!px-0.5 [&_td]:!px-0.5 [&_td]:!text-[10px] [&_th]:!text-[10px] [&_th_*]:!text-[10px] [&_td_*]:!text-[10px] min-[1280px]:[&>section:not(:last-child)]:!border-r-2 min-[1280px]:[&>section:not(:last-child)]:!border-r-white [&_table]:!min-w-0 [&_table]:!w-full [&_.overflow-x-auto]:!overflow-x-hidden [&_.overflow-x-auto]:!h-[352px] [&_.overflow-x-auto]:!max-h-[352px] [&_.overflow-x-auto]:!overflow-y-auto min-[1280px]:min-h-[150px] min-[1280px]:flex-1 min-[1280px]:basis-0 min-[1280px]:[&_section]:min-h-0 min-[1280px]:[&_section_.flex-1]:min-h-0 min-[1280px]:[&_.overflow-x-auto]:!h-auto min-[1280px]:[&_.overflow-x-auto]:!max-h-none min-[1280px]:[&_.overflow-x-auto]:!min-h-0 min-[1280px]:[&_.overflow-x-auto]:!flex-1 [&_table]:!border-separate [&_table]:![border-spacing:0] [&_th]:sticky [&_th]:top-0 [&_th]:!z-30 [&_th]:!bg-[#1F3358] [&_th]:![background-image:none] [&_tr:last-child_td]:sticky [&_tr:last-child_td]:bottom-0 [&_tr:last-child_td]:!z-20 [&_tr:last-child_td]:!bg-[#1F3358] [&_td]:!whitespace-nowrap [&_td_span]:!whitespace-nowrap [&_td_span]:!text-[11px] [&_td_span]:!leading-tight [&_td]:!font-normal [&_td_*]:!font-normal [&_tbody_tr:not(:last-child)_td]:!h-[var(--lh,20px)] [&_tbody_tr:last-child_td]:!h-5 [&_td]:!py-0 [&_td]:!leading-tight [&_th]:!py-0 [&_th]:!leading-none [&_th_button]:!h-[18px] [&_th_button]:!min-h-0 [&_th_button]:!py-0"}, etapasQuatro[0], etapasQuatro[1], etapasQuatro[2], etapasQuatro[3]),
    e("div",{"data-linhas-inteiras":"1", className:"[&_.overflow-x-auto]:snap-y [&_.overflow-x-auto]:snap-mandatory [&_tbody_tr:not(:last-child)]:snap-start grid grid-cols-1 items-stretch gap-0 min-[1280px]:grid-cols-2 min-[1280px]:[&>section:not(:last-child)]:!border-r-2 min-[1280px]:[&>section:not(:last-child)]:!border-r-white [&_table]:!min-w-0 [&_table]:!w-full [&_.overflow-x-auto]:!overflow-x-hidden [&_.overflow-x-auto]:!h-[352px] [&_.overflow-x-auto]:!max-h-[352px] [&_.overflow-x-auto]:!overflow-y-auto min-[1280px]:min-h-[150px] min-[1280px]:flex-1 min-[1280px]:basis-0 min-[1280px]:[&_section]:min-h-0 min-[1280px]:[&_section_.flex-1]:min-h-0 min-[1280px]:[&_.overflow-x-auto]:!h-auto min-[1280px]:[&_.overflow-x-auto]:!max-h-none min-[1280px]:[&_.overflow-x-auto]:!min-h-0 min-[1280px]:[&_.overflow-x-auto]:!flex-1 [&_table]:!border-separate [&_table]:![border-spacing:0] [&_th]:sticky [&_th]:top-0 [&_th]:!z-30 [&_th]:!bg-[#1F3358] [&_th]:![background-image:none] [&_tr:last-child_td]:sticky [&_tr:last-child_td]:bottom-0 [&_tr:last-child_td]:!z-20 [&_tr:last-child_td]:!bg-[#1F3358] [&_td]:!whitespace-nowrap [&_td_span]:!whitespace-nowrap [&_td_span]:!text-[11px] [&_td_span]:!leading-tight [&_td]:!font-normal [&_td_*]:!font-normal [&_tbody_tr:not(:last-child)_td]:!h-[var(--lh,20px)] [&_tbody_tr:last-child_td]:!h-5 [&_td]:!py-0 [&_td]:!leading-tight [&_th]:!py-0 [&_th]:!leading-none [&_th_button]:!h-[18px] [&_th_button]:!min-h-0 [&_th_button]:!py-0 [&>section:last-child_td]:!border-r-0 [&>section:last-child_th]:!border-r-0"}, blocoNegativas, blocoContas),
    // 19/11/2026 (Marcus): o bloco "Pagamentos da Família" saiu do Direcionar da Sorelly (Financeiro familiar e empresa ficam separados; a família fica só no Financeiro familiar)
    uniModal, modalComp, modalVinc);   // 07/12/2026 (Marcus): a janela "Editar pagamento" saiu; a correção é na própria linha (CorrigeValorLinha)
}

// ── Regras do Pix: lista em ordem de prioridade, com liga/desliga
function AbaRegrasPix(){
  var c = useDP(), regras = (c.dp.regras||[]).map(function(r){ var v = REGRAS0.find(function(z){ return z.n===22; }); return r.n===22 && v ? Object.assign({}, r, {se:v.se, entao:v.entao}) : r; }); if(!regras.some(function(r){ return r.n===22; })) regras = regras.concat(REGRAS0.filter(function(z){ return z.n===22; }));
  return e("div",{className:"flex flex-col gap-3"},
    e("p",{className:"text-[13px] text-foreground"}, "O sistema olha as regras de cima para baixo. A primeira que serve vira a sugestão, com o motivo escrito. O Lucas confirma sempre."),
    e(TabelaP,{minW:720, cols:[{t:"#", w:50},{t:"Se"},{t:"Então"},{t:"Ativa", w:100}]}, regras.map(function(r){ return e(Tr,{key:r.id, apagado:!r.ativa}, e(Td,null, String(r.n)), e(Td,{title:r.se}, r.se), e(Td,{title:r.entao}, r.entao),
      e("td",{className:"h-8 border-b border-border px-2.5"}, e("button",{type:"button", disabled:!c.edita, onClick:function(){ c.d({type:"DP", op:"regra", id:r.id, patch:{ativa:!r.ativa}}); }, className:"h-7 w-16 rounded-md border px-2 text-[13px] "+(r.ativa ? "border-success text-success" : "border-border text-foreground")+(c.edita ? " hover:bg-white/10" : "")}, r.ativa ? "Sim" : "Não"))); })),
    c.edita && e("div",{className:"flex justify-end"}, e(Botao,{onClick:function(){ c.d({type:"DP", op:"demo"}); }, title:"Volta os pedidos de teste para a fila"}, "Recarregar pedidos de teste")));
}

// ── Contas das representantes (Marcus, 02/11/2026): o Lucas deixa definida a conta de cada representante (à noite, no fim de semana). Planilha com a barra dourada inteira: conta fixa, vale até e limite de valor.
// Sem marca, vale o CNPJ da maquininha ou do link dela. A fila do Direcionar usa esta lista; o que as regras mandam perguntar cai lá.
function useContasRep(){   // 06/12/2026: a tabela virou um gancho para a tela única Regras automáticas reaproveitar as mesmas linhas e colunas (nada foi copiado)
  var c = useDP(), s = c.s, cp = c.cp, dp = c.dp, fixas = dp.contasRep || {}, extra = dp.contasRepExtra || {};
  useEffect(function(){ if(c.edita && dp.limiteAlto && dp.limiteAlto!==LIMITE_ALTO_PADRAO && !dp.limite3000) c.d({type:"DP", op:"limite", valor:LIMITE_ALTO_PADRAO, marca:true}); }, [dp.limiteAlto, dp.limite3000, c.edita]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(function(){ if(c.edita && dp.maqV!==1) c.d({type:"DP", op:"aplicar_maq", por:c.por}); }, [dp.maqV, c.edita]);   // aplica uma vez a conta fixa das maquininhas e links (o Lucas confere) // eslint-disable-line react-hooks/exhaustive-deps
  var o = s.saldosContas ? orientacaoCaixa(s.saldosContas, hojeIsoCp(), 10) : null;
  var vistos = {}, reps = [];
  var junta = function(n){ n = String(n||"").replace(/^Representante\s+/i, "").trim(); if(!n) return; var ja = reps.filter(function(r){ return mesmaRep(r.nome, n); })[0]; if(ja){ if(n.length>ja.nome.length){ ja.nome = n; ja.id = n; } return; } reps.push({id:n, nome:n}); };
  ((s.lp && s.lp.vinculos) || []).forEach(function(v){ junta(v.representante); });
  cp.destinos.filter(function(d){ return d.tipo==="REPRESENTANTE" && d.ativo; }).forEach(function(d){ junta(d.nome); });
  dp.pix.forEach(function(x){ if(x.origem==="rep") junta(x.repOrigem); });
  reps.sort(function(a, b){ return a.nome.localeCompare(b.nome); });
  var contas = cp.destinos.filter(function(d){ return d.ativo && (d.tipo==="CNPJ" || d.tipo==="FORNECEDOR" || d.tipo==="PRESTADOR"); });
  var chave = function(r){ return r.nome.replace(/^Representante\s+/i, ""); };
  var fixaDe = function(r){ return fixas[chave(r)] || fixas[r.nome] || ""; };
  var chaveDe = function(r){ return fixas[chave(r)] ? chave(r) : fixas[r.nome] ? r.nome : chave(r); };
  var nFix = reps.filter(function(r){ return fixaDe(r); }).length;
  var meiosDoRep = function(nome){ var lp = s.lp, v = lp ? (vinculoDeRep(lp, nome) || (lp.vinculos||[]).filter(function(x){ return mesmaRep(x.representante, nome); })[0] || null) : null; return v ? (lp.meios||[]).filter(function(m){ return m.id===v.maquininhaId || m.id===v.linkId; }) : []; };
  var meioDoRep = function(nome){ var l = meiosDoRep(nome); return l.filter(function(m){ return m.tipo!=="LINK"; })[0] || l[0] || null; };   // um só por representante: maquininha OU link (se houver os dois no cadastro, vale a maquininha)
  var meiosDe = function(nome){ var m = meioDoRep(nome); return m ? (m.tipo==="LINK" ? "Link" : "Maquininha") : "—"; };
  var destinoCnpj = function(m){ return cp.destinos.filter(function(z){ return z.ativo && z.tipo==="CNPJ" && z.cnpjId===m.cnpjId; })[0]; };
  // Conta maquininha: SEMPRE na regra CNPJ · Nome · Banco. Banco = o adquirente, quando é banco (Sicredi); senão o banco da conta principal do CNPJ (Marcus, 12/11/2026).
  var contaDosMeios = function(nome){ var m = meioDoRep(nome), d = m ? (destinoCnpj(m) || (m.cnpjId ? {tipo:"CNPJ", cnpjId:m.cnpjId, nome:"CNPJ "+m.cnpjId} : null)) : null; if(!d) return "—"; return rotuloDestino(d, bancoDeConta(m.adquirente || m.adq) ? (m.adquirente || m.adq) : contaPadraoDe(d, {nome:nome})); };   // o cadastro do meio guarda o banco em "adquirente" (antes lia "adq", que não existe: a conta saía sempre a principal do CNPJ)
  // cor da Conta maquininha = a mesma cor do CNPJ que a Nova conta usa (grupos de conta)
  var corDoMeio = function(nome){ var m = meioDoRep(nome), g = m && m.cnpjId ? GRUPOS_CONTA.filter(function(z){ return z.id===String(m.cnpjId).toLowerCase(); })[0] : null; return g ? g.cor : "#3B82F6"; };
  // célula só de leitura da conta (a mesma para Conta maquininha e Conta fixa): SÓ a letra na cor do CNPJ, sem bloco; só o que se edita (Nova conta, Vale até) tem cara de menu colorido (Marcus, 12/11/2026)
  var celulaConta = function(v, l){ if(v==="—") return "—"; return e("span",{style:{color:l.corConta}, className:"whitespace-nowrap text-[11px] font-semibold"}, v); };
  var bancoDaRep = function(nome){ var x = extrasSeed().filter(function(z){ return z[1]==="rep" && z[3] && mesmaRep(z[2], nome); })[0]; if(x) return x[3]; var d = cp.destinos.filter(function(z){ return z.tipo==="REPRESENTANTE" && z.banco && mesmaRep(z.nome, nome); })[0]; return d ? d.banco : ""; };
  var autoDe = function(r){ var cn = cnpjDaRep(s, chave(r)), d = cn ? cp.destinos.filter(function(z){ return z.ativo && z.nome.indexOf("CNPJ "+cn)===0; })[0] : null; return d ? d.nome : "Perguntar"; };
  var extraDe = function(r){ return extra[chaveDe(r)] || {}; };
  var sitDe = function(r){ var x = extraDe(r); return !fixaDe(r) ? "Automático" : x.auto && !x.conferida ? "Conferir" : "Fixa"; };
  var sugerirCaixa = function(r){ var alvo = cnpjDaRep(s, chave(r)) || (o && o.cnpjs.length ? o.cnpjs[0].id : ""), d = alvo ? cp.destinos.find(function(x){ return x.ativo && x.nome.indexOf("CNPJ "+alvo)===0; }) : null; if(d) c.d({type:"DP", op:"fixa", rep:chave(r), destinoId:d.id}); };
  // Nova conta vale só até a data do Vale até; vencida, a representante volta para a CONTA FIXA (Marcus, 12/11/2026: "deixe todos em conta fixa sempre que expira a data")
  var venceu = function(r){ return contaTempVenceu(extraDe(r)); };
  var fixaNome = function(r){ var id = venceu(r) ? "" : fixaDe(r), d = id ? contas.filter(function(z){ return z.id===id; })[0] : null, cta = (extraDe(r) || {}).conta || (d && d.tipo==="CNPJ" ? contaPadraoDe(d, r) : ""); return d ? rotuloDestino(d, cta) : "Conta fixa"; };
  // árvore do mesmo box do Direcionar: Empresa → CNPJ → contas com saldo; Fornecedores; Prestadores (Marcus, 12/11/2026: "faz igual ao Direcionar")
  var sc0 = s.saldosContas, ref0 = sc0 ? dataReferencia(sc0, hojeIsoCp()) : null, blocos0 = ref0 ? posicaoEm(sc0, ref0).blocos : [];
  var contaPadraoDe = function(d, r){ var bl = blocos0.filter(function(z){ return z.id===d.cnpjId; })[0], cs = bl ? bl.contas.filter(function(x){ return contaEmpresaPix(s, x.conta).ok; }) : [], mm = r ? meiosDoRep(chave(r)).filter(function(m){ return m.cnpjId===d.cnpjId && bancoDeConta(m.adquirente || m.adq); })[0] : null, doMeio = mm ? cs.filter(function(x){ return bancoDeConta(x.conta.nome)===bancoDeConta(mm.adquirente || mm.adq); })[0] : null; return doMeio ? doMeio.conta.nome : (cs.length ? cs[0].conta.nome : ""); };
  // cor da célula Conta fixa: a do CNPJ (a mesma dos grupos de conta); sem CNPJ, o azul do sistema
  var corDaFixa = function(r){ var id = venceu(r) ? "" : fixaDe(r), dd = id ? contas.filter(function(z){ return z.id===id; })[0] : null, g = dd && dd.cnpjId ? GRUPOS_CONTA.filter(function(z){ return z.id===String(dd.cnpjId).toLowerCase(); })[0] : null; return g ? g.cor : "#3B82F6"; };
  // nome de uma conta (destino + conta) como o Direcionar escreve: usado pela conta temporária de Regras automáticas
  var nomeDeConta = function(id, cta){ var d = id ? contas.filter(function(z){ return z.id===id; })[0] : null; return d ? rotuloDestino(d, cta || (d.tipo==="CNPJ" ? contaPadraoDe(d, null) : "")) : ""; };
  var saldoTxt = function(v){ return v==null ? "—" : v<0 ? "−"+BKC(-v) : BKC(v); };
  var nosFixa = [{nome:"Conta fixa", id:"", conta:""}].concat([
    {nome:"Empresa", itens:cp.destinos.filter(function(d){ return d.ativo && d.tipo==="CNPJ"; }).map(function(d){ var bl = blocos0.filter(function(z){ return z.id===d.cnpjId; })[0], cs = bl ? bl.contas.filter(function(x){ return contaEmpresaPix(s, x.conta).ok; }) : [];
      var bks = cs.map(function(x){ return bancoDeConta(x.conta.nome); }); return cs.length ? {nome:rotuloDestino(d, ""), itens:cs.map(function(x, i){ return {nome:x.conta.nome, id:d.id, conta:x.conta.nome, cols:[bks[i] && bks.filter(function(z){ return z===bks[i]; }).length===1 ? bks[i] : x.conta.nome, saldoTxt(x.saldo)], w:[62, 38], heads:["Conta", "Saldo"], cores:[null, x.saldo>0 ? "var(--positivo)" : x.saldo<0 ? "var(--negativo)" : null]}; })} : {nome:rotuloDestino(d, ""), id:d.id, conta:""}; })},
    {nome:"Fornecedores", itens:cp.destinos.filter(function(d){ return d.ativo && d.tipo==="FORNECEDOR"; }).map(function(d){ return {nome:d.nome, id:d.id, conta:""}; })},
    {nome:"Prestadores de serviço", itens:cp.destinos.filter(function(d){ return d.ativo && d.tipo==="PRESTADOR"; }).map(function(d){ return {nome:d.nome, id:d.id, conta:""}; })}].filter(function(g){ return g.itens.length; }));
  var linhas = reps.map(function(r){ var x = extraDe(r); return {rep:nomePropio(chave(r)), meio:meiosDe(chave(r)), conta:contaDosMeios(chave(r)), contaFixa:contaDosMeios(chave(r)), corConta:corDoMeio(chave(r)), fixa:fixaNome(r), ate:x.ate || "", sit:sitDe(r), r:r}; });
  var cols = [
      {k:"rep", t:"Representante"},
      {k:"meio", t:"Maquininha ou link", render:function(v){ if(v==="—") return "—"; return e("span",{style:{color:v==="Link" ? "#A78BFA" : "#22D3EE"}, className:"text-[11px] font-semibold"}, v); }},
      {k:"conta", t:"Conta maquininha ou link", render:celulaConta},
      {k:"contaFixa", t:"Conta fixa", render:celulaConta},   // repete a conta da maquininha (Marcus, 12/11/2026), lado a lado
      {k:"fixa", t:"Nova conta", render:function(v, l){ var r = l.r; return e("div",{className:"mx-auto w-[220px] py-1"}, c.edita ? e(SeletorConta,{nos:nosFixa, texto:fixaNome(r), rotulo:"Conta fixa de "+chave(r), titulo:"Nova conta", centro:true, semQuebra:true, cor:corDaFixa(r), vazio:!fixaDe(r), onEscolher:function(idd, cta){ c.d({type:"DP", op:"fixa", rep:chave(r), destinoId:idd, conta:cta}); }}) : e("span",{className:"text-[11px]"}, fixaNome(r))); }},
      {k:"ate", t:"Vale até", render:function(v, l){ var r = l.r, k = chaveDe(r), iso = (extra[k]||{}).ate || "", podeEd = c.edita && !!fixaDe(r); return e("div",{className:"flex justify-center py-1"}, e("label",{style:{background:iso ? "color-mix(in srgb, #3B82F6 60%, transparent)" : "color-mix(in srgb, #94A3B8 38%, transparent)"}, className:"relative flex h-[18px] w-[110px] items-center justify-center rounded-[14px] text-[11px] font-semibold hover:brightness-125 "+(podeEd ? "cursor-pointer" : "")}, e("span",{className:"pointer-events-none"}, iso ? iso.slice(8, 10)+"/"+iso.slice(5, 7)+"/"+iso.slice(0, 4) : "dd/mm/aaaa"), e("input",{type:"date", value:iso, disabled:!podeEd, "aria-label":"Conta fixa vale até, "+chave(r), onChange:function(ev){ c.d({type:"DP", op:"fixa_extra", rep:k, patch:{ate:ev.target.value}}); }, onClick:function(ev){ try { ev.currentTarget.showPicker(); } catch(x){} }, className:"absolute inset-0 h-full w-full cursor-pointer opacity-0"}))); }},
  ];
  // extras para a tela única Regras automáticas montar o seu desenho sem copiar nada (06/12/2026)
  return {c:c, linhas:linhas, cols:cols, nosFixa:nosFixa, corDaFixa:corDaFixa, nomeDeConta:nomeDeConta, fixaNome:fixaNome, fixaDe:fixaDe, extraDe:extraDe, chaveDe:chaveDe, chave:chave, extra:extra, venceu:venceu, meioDoRep:meioDoRep, meiosDoRep:meiosDoRep, mesmaRep:mesmaRep, destinos:cp.destinos};
}
// Bloco no padrão do Direcionar (Marcus, 12/11/2026): título azul, linhas brancas, tabela da peça única, botões juntos numa caixa com borda
function AbaContasRep(props){
  var t = useContasRep();
  return e("div",{className:PADRAO_BLOCOS+" flex flex-col gap-3"},
    e(BlocoPainel,{titulo:"Contas para pagamentos de acertos - representantes", compacto:true, acao:props && props.acao}, e(TabelaPlanilha,{semContagem:true, grade:true, vazio:"Nenhuma representante.", linhas:t.linhas, cols:t.cols})),
  );
}

// Quantidades para o Regras & Condições (Marcus, 12/11/2026: a quantidade de maquininhas, de links, representantes sem nada): lista escrita, rótulo e quantidade, sem mais nada.
// A lista de representantes é a mesma da tabela de Contas das representantes (vínculos do Link de pagamento, destinos de representante e pedidos do app).
function BlocoQuantidades(){
  var c = useDP(), s = c.s, cp = c.cp, dp = c.dp, lp = s.lp || {}, reps = [];
  var junta = function(n){ n = String(n||"").replace(/^Representante\s+/i, "").trim(); if(!n) return; if(reps.filter(function(r){ return mesmaRep(r, n); })[0]!==undefined) return; reps.push(n); };
  (lp.vinculos || []).forEach(function(v){ junta(v.representante); });
  cp.destinos.filter(function(d){ return d.tipo==="REPRESENTANTE" && d.ativo; }).forEach(function(d){ junta(d.nome); });
  dp.pix.forEach(function(x){ if(x.origem==="rep") junta(x.repOrigem); });
  var tipoDe = function(nome){ var v = vinculoDeRep(lp, nome), l = v ? (lp.meios || []).filter(function(m){ return m.id===v.maquininhaId || m.id===v.linkId; }) : [], mq = l.filter(function(m){ return m.tipo!=="LINK"; })[0]; return mq ? "M" : l[0] ? "L" : ""; };
  var nM = reps.filter(function(n){ return tipoDe(n)==="M"; }).length, nL = reps.filter(function(n){ return tipoDe(n)==="L"; }).length;
  var meios = (lp.meios || []).filter(function(m){ return m.ativo!==false; });
  var linhas = [["Maquininhas cadastradas", meios.filter(function(m){ return m.tipo!=="LINK"; }).length], ["Links cadastrados", meios.filter(function(m){ return m.tipo==="LINK"; }).length], ["Representantes", reps.length], ["Representantes com maquininha", nM], ["Representantes com link", nL], ["Representantes sem nada", reps.length-nM-nL]];
  return e(BlocoPainel,{titulo:"Quantidades", esquerda:true}, e("div",{className:"grid grid-cols-[minmax(0,1fr)_auto]"}, linhas.map(function(x){ return e(Fragment,{key:x[0]}, e("div",{className:"border-b border-border px-3 py-1.5 text-[13px]"}, x[0]), e("div",{className:"border-b border-l border-border px-4 py-1.5 text-center text-[13px] font-semibold tabular-nums"}, String(x[1]))); })));
}

// Valor fora do normal (Marcus, 12/11/2026: fica EMBAIXO das Regras do Pix, na tela Contas das representantes): um Pix desse valor, de qualquer representante, não usa a conta fixa e sobe para a fila do Direcionar.
function BlocoValorFora(){
  var c = useDP(), dp = c.dp;
  return e(BlocoPainel,{titulo:"Valor fora do normal", esquerda:true}, e("div",{className:"flex flex-col gap-2 p-3"},
    e("div",{className:"flex items-center gap-3"}, e("span",{className:"whitespace-nowrap text-[11px] font-semibold uppercase tracking-[.05em]"}, "A partir de (R$)"), e("div",{className:"w-[170px]"}, e(CampoDinheiro,{value:dp.limiteAlto || LIMITE_ALTO_PADRAO, label:"Valor fora do normal", disabled:!c.edita, className:CAMPO+" text-left tabular-nums", onChange:function(v){ if(v>0) c.d({type:"DP", op:"limite", valor:v}); }}))),
    e("p",{className:"text-[13px] leading-snug"}, "Pix desse valor ou maior, de qualquer representante, não usa a conta fixa: cai na fila do Direcionar e o Lucas escolhe a conta.")));
}

// MODO EXEMPLO (Marcus, 01/12/2026): /financeiro/direcionar-pix?exemplo=1 (acerto A, representante Thaina) e ?exemplo=2 (acerto B, atendimento interno).
// Abre o MESMO bloco real, com um acerto inventado só na memória desta tela: nenhuma gravação, nenhum aviso, nenhum pedido no servidor. Sem ?exemplo= a tela abre na fila real.
function estadoExemplo(real, qual, pixEx){
  var cp = real.cp || {destinos:[]}, agora = Date.now(), dest59 = (cp.destinos||[]).filter(function(z){ return z.ativo && z.cnpjId==="59"; })[0];
  var contas59 = contasPixDoCnpj(real, "59"), conta59 = contas59.filter(function(x){ return /serenity/i.test(x); })[0] || contas59[0] || "";
  var A = {id:"pexA1", exemplo:true, origem:"rep", repOrigem:"Thaina", revendedora:"Cliente Exemplo A", quem:"Representante Thaina", atendente:"", kitId:"EXA", pid:"pexA1", vendas:1000, aPagar:1000, pagos:[{forma:"credito", valor:300, parc:2, cnpj:"59"}], valor:700, divida:0, maq:"", obs:"", recebidoEm:agora-3600000, status:"direcionado", confirmadoPor:"Exemplo", confirmadoEm:agora,
    divisoes:dest59 ? [{destinoId:dest59.id, valor:700, regra:12, conta:conta59, via:"pix", parte:"pix#0", casa:""}] : [], forma:"pix", divisoesAutoExemplo:true};
  var B = {id:"pexB1", exemplo:true, origem:"interno", atendente:"Funcionária Exemplo", quem:"Cliente Exemplo B", internoId:"EXB", vendas:2300, aPagar:2300, pagos:[{forma:"link", valor:800, cnpj:"34"}, {forma:"credito", valor:300, parc:1, cnpj:"59"}], partes:[{forma:"pix", valor:600}, {forma:"pix", valor:600}], valor:1200, obs:"", recebidoEm:agora-1800000, status:"fila", divisoes:[], forma:"pix"};
  // Exemplo C (01/12/2026): o caso de ontem. Pix pago de R$ 485,00 (destino guardado no pagamento) e Pix pago de R$ 429,00 (sem destino no pagamento: vem do pedido já direcionado do mesmo acerto) + diferença de brinde de R$ 22,00 a direcionar.
  var d34 = (cp.destinos||[]).filter(function(z){ return z.ativo && z.cnpjId==="34"; })[0], c34 = contasPixDoCnpj(real, "34")[0] || "";
  var C = {id:"pexC1", exemplo:true, origem:"interno", atendente:"Funcionária Exemplo", quem:"Cliente Exemplo C", internoId:"EXC", vendas:3000, aPagar:2000, pagos:[{forma:"pix", valor:485, obs:dest59 ? dest59.nome+" · "+conta59 : "", pagId:"LFEXC#0", linha:0}, {forma:"pix", valor:429, obs:"", pagId:"LFEXC#1", linha:1}], partes:[{forma:"pix", valor:22, brinde:true}], valor:22, obs:"", recebidoEm:agora-1800000, status:"fila", divisoes:[], forma:"pix"};
  var C0 = {id:"pexC0", exemplo:true, origem:"interno", atendente:"Funcionária Exemplo", quem:"Cliente Exemplo C", internoId:"EXC", vendas:3000, aPagar:2000, pagos:[], partes:[{forma:"pix", valor:429}], valor:429, obs:"", recebidoEm:agora-3600000, status:"direcionado", confirmadoPor:"Exemplo", confirmadoEm:agora, divisoes:d34 ? [{destinoId:d34.id, valor:429, regra:12, conta:c34, via:"pix", parte:"pix#0", casa:""}] : [], forma:"pix"};
  var cel = /^c$/i.test(qual) || qual==="3";
  return Object.assign({}, real, {lancFin:[], dp:Object.assign({}, real.dp, {pix:pixEx || (cel ? [C, C0] : [qual==="2" || /^b$/i.test(qual) ? B : A])})});
}
function AbaDirecionar(){
  var cx = use(), qual = typeof window!=="undefined" ? new URLSearchParams(window.location.search).get("exemplo") : null, sp = useState(null), pixEx = sp[0], setPixEx = sp[1];
  if(!qual || !cx || !cx.state || !cx.state.dp) return e(AbaDirecionarReal);
  var st = estadoExemplo(cx.state, qual, pixEx);
  var disp = function(a){ if(!a || a.type!=="DP" || a.op==="limpar_fila") return; var r = dpReduz(st, a); if(r.patch && r.patch.dp) setPixEx(r.patch.dp.pix); };   // só as ações do Direcionar mexem na memória; o resto é ignorado (nada vai ao estado nem ao servidor)
  return e(Ctx.Provider,{value:Object.assign({}, cx, {state:st, dispatch:disp, exemplo:true})}, e("div",{className:"px-2 py-1 text-center text-[13px]", style:{color:"#f5c14b"}}, "Exemplo "+(qual==="3" || /^c$/i.test(qual) ? "C" : qual==="2" || /^b$/i.test(qual) ? "B" : "A")+": só na memória, nada é gravado."), e(AbaDirecionarReal));
}

export { AbaDirecionar, AbaContasRep, useContasRep, AbaRegrasPix, BlocoValorFora, BlocoQuantidades };
