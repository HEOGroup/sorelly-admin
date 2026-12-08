import { globLocal } from "@/lib/glob-local";
// Sorelly Admin · montagem — domain/compras-estoque.js
// Materiais & Estoque: "Compras" + "Estoque interno (materiais)", trazidos do SorellyAdmin (docs/modulos/compras.md e estoque-interno.md) e ampliados por decisão do Marcus (16/10/2026).
// NÃO é o "Estoque Sorelly" (estoque geral de joias mês a mês): esse é outro módulo e vai para o Financeiro.
// COMPRAS vale para TUDO da empresa (cadeira, material, consumo, insumo, serviço...). Cada item tem uma CLASSIFICAÇÃO (config.classificacoes): material e consumo/insumo ENTRAM no estoque de material; patrimônio e serviço NÃO.
// FLUXO: quem negocia (ex.: Nickolas) cria a SOLICITAÇÃO (fornecedor, itens, valor, CNPJ pagador, prazos, condições) → FINANCEIRO (quem tem a autorização "compra_aprova") aprova ou reprova (com motivo)
//   → (acima do limite, autorização extra) → FINANCEIRO LIBERA PARA COMPRA (pedido_liberar: "ok" = só liberação, o comprador decide como comprar; "plano" = o financeiro já definiu COMO comprar, com plano de pagamento fechado; atalho: pedido_aprovar com liberar:true)
//   → COMPRADOR (autorização "compra_efetua": Nayale, Lucas, Marcus; o aprovador também pode) marca "compra efetuada" (só com o plano de pagamento fechado) → recebida (parcial ou total, por item) → entrada no estoque quando a classificação pedir → entregue. Pode ser cancelada antes de receber algo.
//   Status: NAO_VERIFICADA (solicitada) · AGUARDANDO · AGUARDANDO_ORCAMENTO · AGUARDANDO_AUTORIZACAO · AGUARDANDO_CNPJ · AGUARDANDO_FORMA_PAGAMENTO · APROVADA · LIBERADA (liberada para compra) · COMPRADA (efetuada) · EM_TRANSITO · RECEBIDA_PARCIAL · RECEBIDA · ENTREGUE · NEGADA (reprovada) · CANCELADA. Cada passo grava quem e quando em p.eventos.
// PLANO DE PAGAMENTO dentro da compra (p.plano): partes com forma (Pix revendedora, Pix empresa, boleto, cartão, outro), valor e vencimento; a soma tem que fechar o total (tolerância config.toleranciaPlano = R$ 0,01), senão aviso.
// Ligação PREPARADA (nada é gravado lá): compraParaPedidoPagamentos(compra) → formato do pf.js "pedido_add"; compraParaOrientacoes(compra) → formato das orientações do controle-pagamentos.js; p.enviadaPagamentos = {em, por, destino} marca o envio.
// ESTOQUE = materiais de uso interno em abas (tipos), contagem periódica, mínimo, status Crítico/Atenção/OK, solicitação de compra por item, consumo do mês. Todo movimento (contagem, entrada, saída, ajuste) fica com quem/quando/motivo.
// Integrações externas NÃO existem: tudo entra à mão. Anexos (nota fiscal, assinatura) não existem aqui: só guardamos número/nome do arquivo em texto.
// Estado s.ce (só neste navegador). Nasce VAZIO (repositório é público). Dados reais, se existirem, vêm só de domain/compras-estoque.local.js (gitignored):
//   export default {config:{}, fornecedores:[], setores:[], categorias:[], catalogo:[], contas:[], motivosNegativa:[], regras:"", pedidos:[], matCategorias:[], materiais:[], movimentos:[], solicitacoes:[]}
// Datas ISO no fuso America/Sao_Paulo ("2026-10-16" ou "2026-10-16T14:30:00"). Dinheiro em reais. Números e prazos moram em s.ce.config.
// ceReduz(s,a) → {patch,msg}: patch vazio + msg = recusado. Toda ação guarda a.por (nome) e, nas decisões do financeiro, a.porId (id da pessoa, para checar a autorização). Papéis de tela (papelCompras/capacidadesEstoque) a tela confere.

import { hojeSP, agoraSP, somaDias, diasEntre, ultimoDiaDoMes } from "./cadastro-leads";
import { listaDe, temAutorizacao } from "./autorizacoes";
import { CNPJS0 } from "./cnpjs";
import { gfOp, ehCategoriaGrafica, descricao as descricaoOrc } from "./material-grafico";
import { validarProduto, normalizarOpcao, diferencas, usoDoProduto, usoDaOpcao, numero as numeroBr, reais as reaisBr, rotuloDe as rotuloLista, UNIDADES_PRECO } from "./tabela-precos";

var LOCAL = (function(){ try { var m = globLocal("apps/montagem/domain/compras-estoque.local.js"); var k = Object.keys(m)[0]; return k ? m[k].default : null; } catch(e){ return null; } })();

var SYNC = (function(){ try { var m = globLocal("apps/montagem/domain/compras-estoque-sync.local.js"); var k = Object.keys(m)[0]; return k ? m[k].default : []; } catch(e){ return []; } })();   // atualização dos pedidos do admin antigo (22/10/2026)

var r2 = function(n){ return Math.round((n||0)*100)/100; };
var num = function(v){ var n = Number(v); return isFinite(n) ? n : 0; };
var clone = function(o){ return JSON.parse(JSON.stringify(o)); };
var trim = function(v){ return String(v==null ? "" : v).trim(); };
var diaDe = function(iso){ return iso ? String(iso).slice(0,10) : ""; };
var norm = function(t){ return String(t==null ? "" : t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); };
var vazio = function(v){ return v===undefined || v===null || v===""; };
var mesmoId = function(a, b){ return String(a)===String(b); };
var digitos = function(v){ return String(v==null ? "" : v).replace(/\D/g, ""); };
// dia que existe de verdade ("2026-02-31" não vale)
function ehDia(v){ var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v||"")); if(!m) return false; var d = new Date(Date.UTC(+m[1], +m[2]-1, +m[3])); return d.getUTCFullYear()===+m[1] && d.getUTCMonth()===+m[2]-1 && d.getUTCDate()===+m[3]; }
// minutos desde 1970 de um ISO local (sem fuso): serve só para diferenças
function minutosDe(iso){ var m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String(iso||"")); if(!m) return null; return Date.UTC(+m[1], +m[2]-1, +m[3], +(m[4]||0), +(m[5]||0), +(m[6]||0))/60000; }
var horasEntre = function(de, ate){ var a = minutosDe(de), b = minutosDe(ate); return a==null || b==null ? null : (b-a)/60; };
var ehInt = function(v){ var n = Number(v); return vazio(v) ? false : (isFinite(n) && n===Math.floor(n)); };

// ---------- formatação ----------
function formatarReais(v){ return "R$ "+Number(v||0).toLocaleString("pt-BR", {minimumFractionDigits:2, maximumFractionDigits:2}); }
function formatarDia(dia){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dia||"")); return m ? m[3]+"/"+m[2]+"/"+m[1] : ""; }
function formatarDataHora(iso){ var m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(String(iso||"")); return m ? m[3]+"/"+m[2]+"/"+m[1]+(m[4] ? " "+m[4]+":"+m[5] : "") : ""; }
// 36.5 → "1 dia e 12h"; 5 → "5h"; null → "—"
function formatarHoras(h){ if(h==null) return "—"; var t = Math.round(h); if(t<1) return "menos de 1h"; if(t<24) return t+"h"; var d = Math.floor(t/24), r = t%24; return d+" "+(d===1 ? "dia" : "dias")+(r ? " e "+r+"h" : ""); }

// ---------- vocabulário: compras ----------
var STATUS_PEDIDO = ["NAO_VERIFICADA", "AGUARDANDO", "AGUARDANDO_ORCAMENTO", "AGUARDANDO_AUTORIZACAO", "AGUARDANDO_CNPJ", "AGUARDANDO_FORMA_PAGAMENTO", "APROVADA", "LIBERADA", "COMPRADA", "EM_TRANSITO", "RECEBIDA_PARCIAL", "RECEBIDA", "ENTREGUE", "NEGADA", "CANCELADA"];
var ROTULO_STATUS = {NAO_VERIFICADA:"Solicitada", AGUARDANDO:"Aguardando", AGUARDANDO_ORCAMENTO:"Novo orçamento", AGUARDANDO_AUTORIZACAO:"Aguard. autorização", AGUARDANDO_CNPJ:"Definição do CNPJ", AGUARDANDO_FORMA_PAGAMENTO:"Definição de pagamento", APROVADA:"Definição do CNPJ", LIBERADA:"Liberada para compra", COMPRADA:"Compra efetuada", EM_TRANSITO:"Em transporte", RECEBIDA_PARCIAL:"Chegou em parte", RECEBIDA:"Na logística", ENTREGUE:"Entregue ao solicitante", NEGADA:"Reprovada", CANCELADA:"Cancelada"};
var TOM_STATUS = {NAO_VERIFICADA:"primary", AGUARDANDO:"muted", AGUARDANDO_ORCAMENTO:"warning", AGUARDANDO_AUTORIZACAO:"warning", AGUARDANDO_CNPJ:"info", AGUARDANDO_FORMA_PAGAMENTO:"info", APROVADA:"info", LIBERADA:"primary", COMPRADA:"info", EM_TRANSITO:"info", RECEBIDA_PARCIAL:"warning", RECEBIDA:"success", ENTREGUE:"success", NEGADA:"danger", CANCELADA:"muted"};
var FUNIL_STATUS = ["NAO_VERIFICADA", "AGUARDANDO", "AGUARDANDO_ORCAMENTO", "AGUARDANDO_AUTORIZACAO", "AGUARDANDO_CNPJ", "AGUARDANDO_FORMA_PAGAMENTO", "APROVADA", "LIBERADA", "COMPRADA", "EM_TRANSITO", "RECEBIDA_PARCIAL", "RECEBIDA"];   // sai do funil ao ficar ENTREGUE, NEGADA ou CANCELADA
var HISTORICO_STATUS = ["ENTREGUE", "NEGADA", "CANCELADA"];
var PAGAVEL_STATUS = ["COMPRADA", "EM_TRANSITO", "RECEBIDA_PARCIAL", "RECEBIDA", "ENTREGUE"];   // compra efetuada em diante
var ETIQUETA_ELEGIVEL = ["APROVADA", "LIBERADA", "COMPRADA", "EM_TRANSITO", "RECEBIDA_PARCIAL", "RECEBIDA", "ENTREGUE"];
var ETIQUETAS = ["RETIRADO_ESTOQUE", "CONFIRMAR_ENTREGA", "ENTREGUE"];
var ROTULO_ETIQUETA = {RETIRADO_ESTOQUE:"Retirado do estoque", CONFIRMAR_ENTREGA:"Confirmar entrega", ENTREGUE:"Entregue"};
// UNIDADES DE MEDIDA, UMA LISTA SÓ (Marcus, 17/11/2026: "padronizar as unidades: tem un e UN, G, unidades e unidade; deixar um negócio só"). Vale para as compras (itens e catálogo) e para o estoque de material.
// O nome é escrito inteiro, no singular e com a primeira letra maiúscula (nada abreviado). O material guarda o nome (ex.: "Unidade"); a compra guarda o código (ex.: UNID) e mostra o mesmo nome.
var UNIDADES = ["UNID", "CX", "PACOTE", "ROLO", "PAR", "KIT", "GRAMA"];
var ROTULO_UNIDADE = {UNID:"Unidade", CX:"Caixa", PACOTE:"Pacote", ROLO:"Rolo", PAR:"Par", KIT:"Kit", GRAMA:"Grama"};
// FORNECEDOR, UM NOME SÓ (Marcus, 17/11/2026: "Office graf, Office graff... junta tudo nos nomes padrão"). O mesmo fornecedor aparecia escrito de vários jeitos (Office graff, OfficeGraf, Offci graf, Edson - Office Graff...).
// padronizarFornecedor junta as variações no nome padrão; nome desconhecido fica como foi digitado (espaços acertados, e se estava todo em CAIXA ALTA vira Primeira Letra Maiúscula). Vale na leitura, na gravação e na ação fornecedores_padronizar.
function padronizarFornecedor(txt){
  var cru = String(txt==null ? "" : txt).replace(/\s+/g, " ").trim(); if(!cru) return "";
  var k = cru.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if(!k || k==="semfornecedor") return "";
  if(k.indexOf("officegra")>=0 || k.indexOf("offcigra")>=0 || k.indexOf("officegar")>=0 || k.indexOf("officgra")>=0) return "Office Graff";
  if(k==="mercado" || k==="mercados" || k.indexOf("mercadolivre")===0) return "Mercado Livre";
  if(k.indexOf("dclinica")===0) return "D Clínica";
  if(k.indexOf("eloprint")===0) return "Elo Print";
  if(k.indexOf("jhonathan")===0 || k.indexOf("jonathan")===0) return "Jonathan";
  if(k.indexOf("naturalle")===0) return "Naturalle";
  if(k.indexOf("millifabrica")===0) return "Milli Fábrica";
  if(k==="distribuidorasantaana") return "Distribuidora Santa Ana";
  return /[a-zà-ÿ]/.test(cru) ? cru : cru.toLowerCase().replace(/(^|\s)([a-zà-ÿ])/g, function(m, a, b){ return a+b.toUpperCase(); });
}
// qualquer jeito de escrever vira o nome padrão: un, UN, Un, und, unid, unidade, UNIDADES → Unidade; cx, CAIXA → Caixa; pct → Pacote; g, gr → Grama; UNIDADE-ROLO → Rolo. Texto desconhecido fica como foi digitado (só com a primeira letra maiúscula).
function padronizarUnidade(txt){
  var cru = String(txt==null ? "" : txt).trim(); if(!cru) return "";
  var t = cru.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[.\s]+/g, " ").trim();
  if(/\brolos?\b/.test(t) || /^bobinas?$/.test(t)) return ROTULO_UNIDADE.ROLO;
  if(/^(un|und|unid|unids|unidade|unidades)$/.test(t)) return ROTULO_UNIDADE.UNID;
  if(/^(cx|caixa|caixas)$/.test(t)) return ROTULO_UNIDADE.CX;
  if(/^(pct|pcte|pacote|pacotes)$/.test(t)) return ROTULO_UNIDADE.PACOTE;
  if(/^(par|pares)$/.test(t)) return ROTULO_UNIDADE.PAR;
  if(/^(kit|kits)$/.test(t)) return ROTULO_UNIDADE.KIT;
  if(/^(g|gr|grs|grama|gramas)$/.test(t)) return ROTULO_UNIDADE.GRAMA;
  return cru.charAt(0).toUpperCase()+cru.slice(1);
}
var URGENCIAS = ["BAIXA", "MEDIA", "ALTA"];
var ROTULO_URGENCIA = {BAIXA:"Baixa", MEDIA:"Média", ALTA:"Alta"};
var TIPOS_ENTREGA = ["PADRAO", "FINANCEIRO", "RETIRADA"];
var ROTULO_ENTREGA = {PADRAO:"Padrão", FINANCEIRO:"Financeiro", RETIRADA:"Retirada"};   // ASSUMIDO: o doc não explica os três; confirmar com o Marcus
var FORMAS_PAGAMENTO = ["CARTAO", "PIX", "DINHEIRO", "BOLETO"];   // tipo das contas pagadoras (cadastro de contas)
var ROTULO_FORMA = {CARTAO:"Cartão", PIX:"Pix", DINHEIRO:"Dinheiro", BOLETO:"Boleto"};
// forma de cada PARTE do plano de pagamento (mesmas chaves do pf.js, mais "outro")
var FORMAS_PLANO = ["pix_revendedora", "pix_empresa", "boleto", "cartao", "dinheiro", "outro"];   // dinheiro: 18/11/2026 (forma do fornecedor; não vai para Pagamentos a fornecedores, como "outro")
var ROTULO_FORMA_PLANO = {pix_revendedora:"Pix REV (revendedora)", pix_empresa:"Pix", boleto:"Boleto", cartao:"Cartão", dinheiro:"Dinheiro", outro:"Outro"};
// FORMAS DE PAGAMENTO DISPONÍVEIS (Nickolas, 18/11/2026): na solicitação, quem pede marca as formas que o FORNECEDOR aceita (várias), com as condições de cada uma.
// A escolha definitiva é da análise financeira (etapa 2). Mesmas chaves do plano de pagamento: Pix (pix_empresa) e Pix REV (pix_revendedora) são opções distintas.
// p.formasDisp = {semNF:bool, opcoes:{cartao:{juros:true|false|null, parcelasMax, taxa}, boleto:{parcelas, prazos:"30/60/90", ref}, pix_empresa:{condicao}, pix_revendedora:{condicao}, dinheiro:{condicao}}}
// "Sem NF" é separado das formas; com ele, só Dinheiro e Pix REV ficam disponíveis.
var FORMAS_DISP = ["cartao", "boleto", "pix_empresa", "pix_revendedora", "dinheiro"];
var ROTULO_FORMA_DISP = {cartao:"Cartão", boleto:"Boleto", pix_empresa:"Pix", pix_revendedora:"Pix REV", dinheiro:"Dinheiro"};
var FORMAS_SEM_NF = ["dinheiro", "pix_revendedora"];
var REF_PRAZO = [["emissao_nf", "da emissão da nota"], ["entrega", "da entrega"], ["pedido", "do pedido"]];
var ETAPA_ANALISE = ["APROVADA", "AGUARDANDO_CNPJ", "AGUARDANDO_FORMA_PAGAMENTO"];
// ETAPAS 2 E 3 SEPARADAS (Nickolas, 26/11/2026): o status continua APROVADA (pedidos antigos não mudam); a ETAPA vem do CNPJ:
// sem CNPJ pagador = "2 — Definição do CNPJ"; com CNPJ = "3 — Definição de pagamento" (forma + sugestão de negociação, sem valor nem vencimento)
function etapaFinanceira(p){ if(ETAPA_ANALISE.indexOf(p.status)<0) return null; return p.status==="AGUARDANDO_CNPJ" || !p.cnpjId ? "cnpj" : "pagamento"; }
function rotuloStatusDe(p){ if(p.status==="AGUARDANDO_ORCAMENTO" && p.reanalise) return "Reanálise financeira"; if(p.status==="ENTREGUE" && p.confirmacao) return p.confirmacao.situacao==="aguardando" ? "Entregue — aguardando confirmação do solicitante" : p.confirmacao.situacao==="problema" ? "Entregue — problema informado pelo solicitante" : "Entregue — recebimento confirmado pelo solicitante"; var et = etapaFinanceira(p); return et==="cnpj" ? "Definição do CNPJ" : et==="pagamento" ? "Definição de pagamento" : ROTULO_STATUS[p.status]; }   // etapa 2 — Análise financeira (os dois últimos só em pedidos antigos)
var NF_DA_FORMA = {pix_revendedora:"sem", pix_empresa:"com", boleto:"com", cartao:"com"};   // igual ao pf.js; "outro" não tem: não vai para Pagamentos a fornecedores
var MOTIVOS_ORCAMENTO = ["PRECO_ACIMA_ESPERADO", "ESPECIFICACAO_INCOMPLETA", "FORNECEDOR_NAO_APROVADO", "OUTRO"];
var ROTULO_MOTIVO_ORC = {PRECO_ACIMA_ESPERADO:"Preço acima do esperado", ESPECIFICACAO_INCOMPLETA:"Especificação incompleta", FORNECEDOR_NAO_APROVADO:"Fornecedor não aprovado", OUTRO:"Outro"};
var PAPEIS_COMPRAS = ["SOLICITANTE", "FINANCEIRO", "AUTORIZADOR", "FATURAMENTO", "LOGISTICA"];   // SOLICITANTE = sem papel (só pede e acompanha os próprios); ADMIN = diretoria
var ROTULO_PAPEL = {SOLICITANTE:"Solicitante", FINANCEIRO:"Financeiro", AUTORIZADOR:"Autorizador", FATURAMENTO:"Faturamento", LOGISTICA:"Logística", ADMIN:"Diretoria"};
// quem pode cada capacidade (igual ao original: lib/compras/access.ts)
var CAPS_COMPRAS = {operar:["ADMIN", "AUTORIZADOR", "FINANCEIRO"], autorizar:["ADMIN", "AUTORIZADOR"], faturar:["ADMIN", "FATURAMENTO"], logistica:["ADMIN", "AUTORIZADOR", "FINANCEIRO", "LOGISTICA"], contas:["ADMIN", "AUTORIZADOR", "FINANCEIRO", "FATURAMENTO"], admin:["ADMIN"]};
// ações do pedido: de onde pode sair e quem pode (cap). O original só escondia botão na tela; aqui o reducer também recusa.
// "decide": exige a autorização "compra_aprova" (a.porId). A tela mostra a ação se podeCompras(papel, cap) e, para decide, podeAprovarCompra(s, id).
var TODOS_ATIVOS = ["NAO_VERIFICADA", "AGUARDANDO", "AGUARDANDO_ORCAMENTO", "AGUARDANDO_AUTORIZACAO", "AGUARDANDO_CNPJ", "AGUARDANDO_FORMA_PAGAMENTO", "APROVADA", "LIBERADA", "COMPRADA", "EM_TRANSITO", "RECEBIDA_PARCIAL", "RECEBIDA"];
var TRANSICOES = {
  aprovar:{rotulo:"Aprovar", de:["NAO_VERIFICADA", "AGUARDANDO", "AGUARDANDO_ORCAMENTO"], cap:"operar", decide:true},
  ajustar_orcamento:{rotulo:"Ajustar orçamento e aprovar", de:["NAO_VERIFICADA"], cap:"operar", decide:true},
  autorizar:{rotulo:"Autorizar", de:["AGUARDANDO_AUTORIZACAO"], cap:"autorizar"},
  cnpj:{rotulo:"Definir CNPJ pagador", de:["AGUARDANDO_CNPJ"], cap:"faturar"},
  cnpj_desfazer:{rotulo:"Voltar ao CNPJ", de:["AGUARDANDO_FORMA_PAGAMENTO", "APROVADA"], cap:"contas"},
  pagamento:{rotulo:"Conta pagadora", de:["AGUARDANDO_FORMA_PAGAMENTO"], cap:"operar"},
  liberar:{rotulo:"Liberar para compra", de:ETAPA_ANALISE, cap:"operar", decide:true},   // 18/11/2026: só com a decisão financeira completa (CNPJ, forma escolhida e condições); a opção "só liberar" saiu
  decisao:{rotulo:"Salvar análise financeira", de:ETAPA_ANALISE, cap:"operar", decide:true},   // guarda CNPJ e plano escolhidos SEM liberar (o cartão do quadro mostra o que falta)
  comprar:{rotulo:"Marcar compra efetuada", de:["LIBERADA"], cap:"membro", decide:"efetua"},
  // REANÁLISE DE VALOR (26/11/2026): valor final acima do aprovado. Quem compra envia a proposta (fica em "Novo orçamento / ajustes", dependendo do financeiro); o financeiro aprova (novo limite, volta para Liberada) ou mantém o valor aprovado
  reanalise:{rotulo:"Enviar para reanálise", de:["LIBERADA"], cap:"membro", decide:"efetua"},
  reanalise_aprovar:{rotulo:"Aprovar novo valor", de:["AGUARDANDO_ORCAMENTO"], cap:"operar", decide:true},
  reanalise_recusar:{rotulo:"Manter valor aprovado", de:["AGUARDANDO_ORCAMENTO"], cap:"operar", decide:true},   // quem tem a autorização "compra_efetua" (ou aprova)
  negar:{rotulo:"Reprovar", de:["NAO_VERIFICADA", "AGUARDANDO", "AGUARDANDO_ORCAMENTO", "AGUARDANDO_AUTORIZACAO", "AGUARDANDO_CNPJ", "AGUARDANDO_FORMA_PAGAMENTO", "APROVADA", "LIBERADA"], cap:"operar", decide:true},   // depois de efetuada só cancelando
  cancelar:{rotulo:"Cancelar", de:["NAO_VERIFICADA", "AGUARDANDO", "AGUARDANDO_ORCAMENTO", "AGUARDANDO_AUTORIZACAO", "AGUARDANDO_CNPJ", "AGUARDANDO_FORMA_PAGAMENTO", "APROVADA", "LIBERADA", "COMPRADA", "EM_TRANSITO"], cap:"membro", decide:"depois_de_solicitada"},   // solicitante cancela a própria solicitação ainda não aprovada; depois precisa da autorização. Sem nada recebido.
  novo_orcamento:{rotulo:"Pedir novo orçamento", de:["NAO_VERIFICADA", "AGUARDANDO", "AGUARDANDO_AUTORIZACAO"], cap:"operar", decide:true},   // ASSUMIDO: o doc não lista os status de origem
  reenviar:{rotulo:"Reenviar para aprovação", de:["AGUARDANDO_ORCAMENTO"], cap:"operar_ou_solicitante"},   // 18/11/2026: o solicitante corrige (Editar compra) e reenvia o MESMO pedido para "1 — Solicitada"
  esperar:{rotulo:"Colocar em espera", de:["NAO_VERIFICADA", "AGUARDANDO_AUTORIZACAO"], cap:"operar", decide:true},                      // ASSUMIDO; 18/11/2026: exige motivo e responsável pelo próximo passo
  vincular:{rotulo:"Vincular solicitante", de:TODOS_ATIVOS.concat(["ENTREGUE", "NEGADA", "CANCELADA"]), cap:"operar"},   // pedido antigo sem a conta do solicitante: quem opera liga à pessoa certa (nunca pelo nome)
  itens_set:{rotulo:"Editar itens", de:["NAO_VERIFICADA", "AGUARDANDO", "AGUARDANDO_ORCAMENTO"], cap:"operar_ou_solicitante"},
  plano_set:{rotulo:"Plano de pagamento", de:TODOS_ATIVOS, cap:"operar"},
  enviar_pagamentos:{rotulo:"Enviar aos pagamentos", de:PAGAVEL_STATUS, cap:"operar"},
  transito:{rotulo:"Em trânsito", de:["COMPRADA"], cap:"logistica"},
  receber:{rotulo:"Registrar recebimento", de:["COMPRADA", "EM_TRANSITO", "RECEBIDA_PARCIAL"], cap:"logistica"},
  entregar:{rotulo:"Confirmar entrega", de:["RECEBIDA"], cap:"logistica"},
  etiqueta:{rotulo:"Etiqueta de logística", de:ETIQUETA_ELEGIVEL, cap:"membro"},
  transporte_set:{rotulo:"Editar transporte", de:["EM_TRANSITO", "RECEBIDA_PARCIAL"], cap:"logistica"},
  // CONFIRMAÇÃO DO SOLICITANTE (26/11/2026): depois da entrega, quem pediu confirma ou informa problema (separado do registro da logística; não mexe em estoque nem pagamento)
  confirmar_recebimento:{rotulo:"Confirmar recebimento", de:["ENTREGUE"], cap:"membro"},
  informar_problema:{rotulo:"Informar problema", de:["ENTREGUE"], cap:"membro"},
  encerrar_saldo:{rotulo:"Encerrar saldo não entregue", de:["COMPRADA", "EM_TRANSITO", "RECEBIDA_PARCIAL"], cap:"membro", decide:"depois_de_solicitada"}   // 26/11/2026: mesma permissão do cancelar; exige motivo
};

// ---------- vocabulário: estoque ----------
var SITUACOES = ["NAO_PRECISA_COMPRAR", "SOLICITADO", "AGUARDANDO_APROVACAO", "AGUARDAR", "AGUARDANDO_ENTREGA", "VERIFICAR", "VERIFICAR_UNIDADE"];
var ROTULO_SITUACAO = {NAO_PRECISA_COMPRAR:"Não precisa comprar", SOLICITADO:"Solicitado", AGUARDANDO_APROVACAO:"Aguardando aprovação", AGUARDAR:"Aguardar", AGUARDANDO_ENTREGA:"Aguardando entrega", VERIFICAR:"Verificar", VERIFICAR_UNIDADE:"Verificar unidade"};
var STATUS_SOLICITACAO = ["SOLICITADO", "APROVADO", "RECUSADO", "SEGURAR", "RECEBIDO"];
var ROTULO_SOL = {SOLICITADO:"Solicitado", APROVADO:"Aprovado", RECUSADO:"Recusado", SEGURAR:"Segurar", RECEBIDO:"Recebido"};
var SITUACAO_APOS_DECISAO = {APROVADO:"AGUARDANDO_ENTREGA", RECUSADO:"NAO_PRECISA_COMPRAR", SEGURAR:"AGUARDAR"};
var STATUS_MATERIAL = ["CRITICO", "ATENCAO", "OK"];
var ROTULO_STATUS_MAT = {CRITICO:"Crítico", ATENCAO:"Atenção", OK:"OK"};
var TIPOS_MOV = ["contagem", "entrada", "saida", "ajuste"];
var ROTULO_MOV = {contagem:"Contagem", entrada:"Entrada", saida:"Saída", ajuste:"Ajuste"};
var CAPS_ESTOQUE = ["CONTAGEM", "COMPRA", "APROVACAO"];   // contar · cadastrar/solicitar compra/situação · decidir compra e marcar parado. Diretoria tem as três.
var ROTULO_CAP_ESTOQUE = {CONTAGEM:"Contagem", COMPRA:"Compra", APROVACAO:"Aprovação"};

// ---------- estado ----------
var CONFIG_PADRAO = {
  // compras
  limiteAutorizacao:3000, autorizacoesNecessarias:1,         // pedido ≥ R$ 3.000 pede autorização extra; o original libera com 1 autorizador (o texto da tela dizia "dupla": confirmar)
  aprovadores:[],                                            // ids de quem aprova/reprova/efetua compras; vazio = vale a autorização "compra_aprova" (domain/autorizacoes.js, padrão 16, 28, 29)
  classificacoes:[{id:"material", nome:"Material", entraEstoque:true}, {id:"consumo_insumo", nome:"Consumo / insumo", entraEstoque:true}, {id:"patrimonio", nome:"Patrimônio", entraEstoque:false}, {id:"servico", nome:"Serviço", entraEstoque:false}],
  pularFormaPagamento:true,                                  // com CNPJ pagador e plano de pagamento, a aprovação não pede mais a "conta pagadora" do original
  toleranciaPlano:0.01,                                      // a soma do plano de pagamento pode diferir do total em até R$ 0,01
  orcFaixa1Min:500, orcFaixa2Min:2000,                       // 500–2.000 = 2 orçamentos · acima de 2.000 = 3 (só informativo, como no original; antes o texto era fixo na tela)
  slaHoras:24, parcelasMax:12, opcaoSemNota:"Sem Nota Fiscal", motivoMax:300, paginaPedidos:50,
  retiradaPor:"João",
  stcAguardandoEntregaId:null,                               // id do Status comprador "Aguardando entrega" (30/11/2026): material CRÍTICO com esse status aparece "Crítico — aguardando entrega" em amarelo (só a apresentação)                                        // quem retira compras (Em transporte › "Retirada por ..."): nomes separados por vírgula, editável em Configurações (26/11/2026)
  // estoque
  atencaoPct:130,                                            // Atenção: até 130% do mínimo
  diasContagem:[1, 3, 5],                                    // seg/qua/sex (0 = domingo); só lembrete para a tela
  entradaAoReceber:true,                                     // recebimento (pedido ou solicitação) dá entrada no estoque do material
  bloquearContagemRetroativa:true,                           // contagem com data anterior à última contagem "voltava" o estoque no original
  permitirSaldoNegativo:false, topConsumo:10,
  tipos:[{id:"materiais_embalagens", nome:"Materiais e Embalagens", aprovador:"Financeiro"}, {id:"limpeza", nome:"Limpeza", aprovador:"Financeiro"}, {id:"materiais_producao", nome:"Materiais de Produção", aprovador:"Diretoria"}]};   // no original: Anamaria nas duas primeiras, Marcus em Produção (só exibição)
function ceDemo(){
  var s = {v:3, seq:0, config:clone(CONFIG_PADRAO), acessos:{compras:{}, estoque:{}}, regras:"", fornecedores:[], setores:[], categorias:[], catalogo:[], contas:[], motivosNegativa:[], statusComprador:[],
    pedidos:[], matCategorias:[], materiais:[], movimentos:[], solicitacoes:[], logMateriais:[], precos:[], logPrecos:[], orcamentos:[], catalogoLig:{}};   // orcamentos: funil do Material gráfico (17/11/2026, domain/material-grafico.js); precos/logPrecos: Tabela de preços (16/11/2026, domain/tabela-precos.js)
  if(LOCAL){
    if(LOCAL.config) Object.assign(s.config, LOCAL.config);
    s.regras = LOCAL.regras||""; s.motivosNegativa = (LOCAL.motivosNegativa||[]).slice();
    ["fornecedores", "setores", "categorias", "catalogo", "contas", "matCategorias", "materiais", "movimentos", "solicitacoes", "logMateriais"].forEach(function(k){ (LOCAL[k]||[]).forEach(function(d){ var o = clone(d); o.id = proximoId(s, o); s[k].push(o); }); });
    (LOCAL.pedidos||[]).forEach(function(d){ s.pedidos.push(novoPedido(s, d, agoraSP(), "arquivo", true)); });
    s.syncV = 1; aplicarSync(s);
  }
  return s;
}
// atualização do admin antigo: acha o pedido pelo título e dia da solicitação; só troca se ninguém mexeu nele aqui (todo o histórico veio do admin antigo); o que não existe entra como novo
function aplicarSync(s){
  (SYNC||[]).forEach(function(d){
    var k = norm(d.titulo), dia = diaDe(d.solicitadoEm), i = s.pedidos.findIndex(function(p){ return norm(p.titulo)===k && diaDe(p.solicitadoEm)===dia; });
    if(i<0){ s.pedidos.push(novoPedido(s, d, agoraSP(), "arquivo", true)); return; }
    var ex = s.pedidos[i]; if(!(ex.eventos||[]).every(function(e){ return e.por==="Admin antigo" || e.por==="arquivo"; })) return;
    s.pedidos[i] = novoPedido(s, Object.assign({}, d, {id:ex.id}), agoraSP(), "arquivo", true);
  });
}
// confere o estado salvo (migração: campos novos entram com o padrão)
function ceMigrar(ce){
  if(!ce) return ceDemo(); var base = ceDemo();
  Object.keys(base).forEach(function(k){ if(ce[k]===undefined) ce[k] = base[k]; });
  Object.keys(CONFIG_PADRAO).forEach(function(k){ if(ce.config[k]===undefined) ce.config[k] = clone(CONFIG_PADRAO[k]); });
  ce.acessos = ce.acessos||{}; ce.acessos.compras = ce.acessos.compras||{}; ce.acessos.estoque = ce.acessos.estoque||{};
  // 30/11/2026: liga UMA VEZ a regra "crítico aguardando entrega" ao status já cadastrado com esse nome; depois vale o id (trocar o nome não quebra)
  if(ce.config.stcAguardandoEntregaId==null && !ce.config.stcAguardandoLigado){ var ae = (ce.statusComprador||[]).filter(function(x){ return norm(x.nome)==="aguardando entrega"; })[0]; if(ae){ ce.config.stcAguardandoEntregaId = ae.id; ce.config.stcAguardandoLigado = true; } }
  // v3 (16/10/2026): etapa "Liberada para compra". Pedidos antigos em APROVADA continuam APROVADA (o financeiro libera); só ganham o campo liberacao vazio
  (ce.pedidos||[]).forEach(function(p){ if(p.liberacao===undefined) p.liberacao = null; });
  // carga do admin antigo (arquivo local, 21/10/2026): entra uma vez no estado salvo, sem apagar o que já foi lançado aqui
  if(LOCAL && ce.importV!==1){
    ["setores", "categorias", "contas"].forEach(function(k){ (base[k]||[]).forEach(function(x){ if(!(ce[k]||[]).some(function(y){ return mesmoId(y.id, x.id); })) ce[k].push(x); }); });
    (base.motivosNegativa||[]).forEach(function(m){ if(ce.motivosNegativa.indexOf(m)<0) ce.motivosNegativa.push(m); });
    (base.pedidos||[]).forEach(function(p){ if(!ce.pedidos.some(function(q){ return q.titulo===p.titulo && q.solicitadoEm===p.solicitadoEm; })){ var n = clone(p); n.id = ++ce.seq; ce.pedidos.push(n); } });
    ce.importV = 1;
  }
  if(SYNC && SYNC.length && ce.syncV!==1){ aplicarSync(ce); ce.syncV = 1; }
  ce.v = 3;
  return ce;
}
function proximoId(s, d){ var id = d && d.id!=null ? d.id : (++s.seq); if(typeof id==="number" && id>s.seq) s.seq = id; return id; }
function evento(p, por, texto, agora){ p.eventos.push({em:agora, por:por, texto:texto}); }
var classif = function(cfg, id){ return (cfg.classificacoes||[]).find(function(c){ return c.id===id; })||null; };
// "34" → "CNPJ 34 · Sorelly Atacadista (34.753.252/0001-03)"; "outro" usa o texto digitado
function rotuloCnpj(id, outro, cfg){
  if(!id) return ""; if(id==="outro") return trim(outro)||"Outro CNPJ"; if(id==="sem_nota") return (cfg && cfg.opcaoSemNota) || "Sem Nota Fiscal";
  var c = CNPJS0.find(function(x){ return x.id===id; }); if(!c) return String(id); return (c.num ? "CNPJ "+c.num+" · " : "")+c.nome+(c.cnpj ? " ("+c.cnpj+")" : "");
}
function novoItem(ce, d){
  var cfg = ce.config, vu = vazio(d.valorUnitario) ? null : r2(num(d.valorUnitario)), qtd = Math.max(1, Math.round(num(d.quantidade)||1)), un = trim(d.unidade).toUpperCase();
  var tot = !vazio(d.valorTotal) ? r2(num(d.valorTotal)) : (vu!=null ? r2(vu*qtd) : 0), cl = d.classificacao || "material";
  return {id:proximoId(ce, d.id!=null ? {id:d.id} : null), titulo:trim(d.titulo), catalogoId:d.catalogoId||null, marca:trim(d.marca), quantidade:qtd, unidade:UNIDADES.indexOf(un)>=0 ? un : "UNID", valorUnitario:vu, valorTotal:tot,
    classificacao:cl, materialId:d.materialId||null, fatorEntrada:Math.max(1, Math.round(num(d.fatorEntrada)||1)), qtdRecebida:Math.max(0, Math.round(num(d.qtdRecebida)||0))};   // fatorEntrada = unidades de estoque por unidade comprada (caixa com 100 = 100)
}
var somaItens = function(its){ return r2(its.reduce(function(t, i){ return t+i.valorTotal; }, 0)); };
function nomeDoPedido(its, titulo){ var t = trim(titulo); if(t) return t; if(!its.length) return ""; return its[0].titulo+(its.length>1 ? " + "+(its.length-1)+(its.length===2 ? " item" : " itens") : ""); }
function novoPedido(s, d, agora, por, doArquivo){
  var criado = d.solicitadoEm||agora, cond = d.condicoes||{};
  var itens = (d.itens && d.itens.length ? d.itens : (d.titulo ? [{titulo:d.titulo, quantidade:d.quantidade, unidade:d.unidade, valorUnitario:d.valorUnitario, catalogoId:d.catalogoId, materialId:d.materialId, classificacao:d.classificacao}] : [])).map(function(i){ return novoItem(s, i); });
  var ve = !vazio(d.valorEstimado) ? r2(num(d.valorEstimado)) : somaItens(itens);
  var cnpjId = d.cnpjId||null;
  var p = {id:proximoId(s, d), titulo:nomeDoPedido(itens, d.titulo), itens:itens, categoriaId:d.categoriaId||null, link:trim(d.link), observacao:trim(d.observacao),
    setorId:d.setorId||null, urgencia:URGENCIAS.indexOf(d.urgencia)>=0 ? d.urgencia : "MEDIA", tipoEntrega:TIPOS_ENTREGA.indexOf(d.tipoEntrega)>=0 ? d.tipoEntrega : "PADRAO",
    valorEstimado:ve, solicitante:trim(d.solicitante)||por,
    condicoes:{formasAceitas:(cond.formasAceitas||[]).filter(function(f){ return FORMAS_PAGAMENTO.indexOf(f)>=0; }), temJuros:cond.temJuros==null ? null : !!cond.temJuros, parcelas:vazio(cond.parcelas) ? null : Math.round(num(cond.parcelas)), valorJuros:vazio(cond.valorJuros) ? null : r2(num(cond.valorJuros)), valorParcela:vazio(cond.valorParcela) ? null : r2(num(cond.valorParcela))},
    condicoesTxt:trim(d.condicoesTxt), prazoPagamentoDias:vazio(d.prazoPagamentoDias) ? null : Math.round(num(d.prazoPagamentoDias)), previsaoEntrega:d.previsaoEntrega||null, numeroFornecedor:trim(d.numeroFornecedor),
    fornecedorId:d.fornecedorId||null, fornecedorNome:trim(d.fornecedorNome), cnpjId:cnpjId, cnpjOutro:trim(d.cnpjOutro), cnpj:d.cnpj || rotuloCnpj(cnpjId, d.cnpjOutro, s.config) || null,
    plano:(d.plano||[]).map(function(x){ return Object.assign({id:proximoId(s), obs:"", pago:false, pagoEm:null, parcelas:null}, x); }), enviadaPagamentos:d.enviadaPagamentos||null,
    status:d.status||"NAO_VERIFICADA", liberacao:d.liberacao||null, etiqueta:d.etiqueta||null, aprovadoPor:d.aprovadoPor||null, aprovadoEm:d.aprovadoEm||null, motivoNegativa:d.motivoNegativa||null, canceladoPor:d.canceladoPor||null, canceladoEm:d.canceladoEm||null, motivoCancelamento:d.motivoCancelamento||null,
    esperaAte:d.esperaAte||null, autorizadoPor:(d.autorizadoPor||[]).slice(), orcamentoMotivo:d.orcamentoMotivo||null, orcamentoDetalhe:d.orcamentoDetalhe||null,
    contaId:d.contaId||null, tipoPagamento:d.tipoPagamento||null, parcelas:d.parcelas==null ? null : d.parcelas,
    valorCompra:d.valorCompra==null ? null : r2(num(d.valorCompra)), comprador:d.comprador||null, palavraChave:d.palavraChave||null, vencimento:d.vencimento||null, pago:!!d.pago, pagoEm:d.pagoEm||null, notaFiscal:trim(d.notaFiscal),
    recebimentos:(d.recebimentos||[]).slice(), recebidoPor:d.recebidoPor||null, entregueParaNome:d.entregueParaNome||null, assinaturaConfirmada:!!d.assinaturaConfirmada,
    solicitadoEm:criado, solicitadoOriginalEm:d.solicitadoOriginalEm||criado, respondidoEm:d.respondidoEm||null, compradoEm:d.compradoEm||null, recebidoEm:d.recebidoEm||null, entregueEm:d.entregueEm||null,
    eventos:(d.eventos||[]).slice(), mensagens:(d.mensagens||[]).slice()};
  if(!doArquivo && !d.eventos) evento(p, por, "Solicitação enviada ao financeiro", criado);
  return p;
}

// ---------- papéis e autorização ----------
// papel de quem está logado em Compras: diretoria = "ADMIN"; senão o que foi dado em Acessos (s.ce.acessos.compras[quem]); sem vínculo = null (só pede e acompanha os próprios)
// Anamaria (29) e Leonardo (44): papel total em Compras, pedido do Marcus em 12/11/2026
function papelCompras(s, quem, diretoria){ if(diretoria || String(quem)==="29" || String(quem)==="44") return "ADMIN"; var p = s.ce.acessos.compras[quem]; return p && p!=="SOLICITANTE" ? p : null; }
// cap: "membro" (qualquer um), operar, autorizar, faturar, logistica, contas, admin
function podeCompras(papel, cap){ if(cap==="membro") return true; return !!papel && (CAPS_COMPRAS[cap]||[]).indexOf(papel)>=0; }
// vê o funil inteiro? quem opera, define CNPJ ou faz logística; os demais só os próprios pedidos
function veFunilCompleto(papel){ return podeCompras(papel, "operar") || podeCompras(papel, "faturar") || podeCompras(papel, "logistica"); }
// quem APROVA/REPROVA e marca compra efetuada: lista de config.aprovadores, ou (vazia) a autorização "compra_aprova" do projeto (domain/autorizacoes.js)
function podeAprovarCompra(s, id){ if(id==null || id==="") return false; if(String(id)==="29" || String(id)==="44") return true; var l = s.ce.config.aprovadores||[]; return l.length ? l.map(String).indexOf(String(id))>=0 : temAutorizacao("compra_aprova", id); }
// quem EFETUA a compra liberada: a autorização "compra_efetua" (Nayale, Lucas, Marcus) ou quem aprova (podeAprovarCompra)
function podeEfetuarCompra(s, id){ if(id==null || id==="") return false; return temAutorizacao("compra_efetua", id) || podeAprovarCompra(s, id); }
// quem pode mexer no plano de pagamento: depois de LIBERADA, se o financeiro definiu o plano (modo "plano") só quem aprova; se liberou só com OK, também quem efetua. Nas outras etapas vale o papel "operar" (a tela confere)
function podeEditarPlano(s, p, id, papel){
  if(!podeAcaoPedido(p, "plano_set")) return false;
  if(p.status==="LIBERADA"){ var modo = p.liberacao && p.liberacao.modo; return modo==="plano" ? podeAprovarCompra(s, id) : (podeEfetuarCompra(s, id) || podeAprovarCompra(s, id)); }
  return podeCompras(papel, "operar");
}
// capacidades do estoque ["CONTAGEM","COMPRA","APROVACAO"]; diretoria tem as três
function capacidadesEstoque(s, quem, diretoria){ return diretoria ? CAPS_ESTOQUE.slice() : (s.ce.acessos.estoque[quem]||[]).slice(); }
function podeEstoque(caps, cap){ return caps.indexOf(cap)>=0; }

// ---------- leituras: cadastros ----------
var porId = function(lista, id){ return (lista||[]).find(function(x){ return mesmoId(x.id, id); })||null; };
var nomeDe = function(lista, id, vazioTxt){ var x = porId(lista, id); return x ? x.nome : (vazioTxt||""); };
// "Cartão · Itaú · 34.xxx · final 1234"
function rotuloConta(c){ return c ? [ROTULO_FORMA[c.tipo]||c.tipo, c.banco, c.documento||c.titular, c.finalOuChave ? "final/chave "+c.finalOuChave : ""].filter(Boolean).join(" · ") : ""; }
// opções do CNPJ pagador: os CNPJs da empresa (domain/cnpjs.js: 34, 46, 59, 67, H&O), "Outro" (com texto) e "Sem Nota Fiscal". [{id, rotulo}]
function opcoesCnpj(s){ var cfg = s ? s.ce.config : null; return CNPJS0.map(function(c){ return {id:c.id, rotulo:rotuloCnpj(c.id, "", cfg)}; }).concat([{id:"outro", rotulo:"Outro CNPJ"}, {id:"sem_nota", rotulo:rotuloCnpj("sem_nota", "", cfg)}]); }
var cnpjIdValido = function(id){ return id==="outro" || id==="sem_nota" || CNPJS0.some(function(c){ return c.id===id; }); };
// contas ativas daquele CNPJ (por cnpjId da conta ou pelo número do documento)
function contasDoCnpj(s, cnpjId){ var c0 = CNPJS0.find(function(c){ return c.id===cnpjId; }), dg = c0 ? digitos(c0.cnpj) : ""; return s.ce.contas.filter(function(c){ return c.ativa!==false && (c.cnpjId===cnpjId || (dg && digitos(c.documento)===dg)); }); }
// quantos orçamentos pedir pelo valor (informativo): abaixo da faixa 1 = 0 (livre), faixa 1 até a 2 = 2, acima = 3
function orcamentosExigidos(cfg, valor){ var v = num(valor); return v>cfg.orcFaixa2Min ? 3 : v>=cfg.orcFaixa1Min ? 2 : 0; }
function textoOrcamentos(cfg){ return "R$ "+cfg.orcFaixa1Min.toLocaleString("pt-BR")+" a "+cfg.orcFaixa2Min.toLocaleString("pt-BR")+": 2 orçamentos · acima de R$ "+cfg.orcFaixa2Min.toLocaleString("pt-BR")+": 3 orçamentos"; }
var entraNoEstoque = function(cfg, classificacaoId){ var c = classif(cfg, classificacaoId); return !!(c && c.entraEstoque); };

// ---------- leituras: plano de pagamento ----------
// total de referência da compra: o valor da compra efetuada ou, antes disso, o estimado
var totalDaCompra = function(p){ return p.valorCompra!=null ? p.valorCompra : p.valorEstimado; };
// {total, soma, diferenca (soma - total), fecha, vazio, aviso}. fecha = diferença dentro da tolerância
function planoSituacao(p, cfg){
  var tol = cfg && cfg.toleranciaPlano!=null ? cfg.toleranciaPlano : 0.01, total = r2(totalDaCompra(p)), soma = r2((p.plano||[]).reduce(function(t, x){ return t+x.valor; }, 0)), dif = r2(soma-total), fecha = Math.abs(dif)<=tol+1e-9;
  return {total:total, soma:soma, diferenca:dif, fecha:fecha && (p.plano||[]).length>0, vazio:!(p.plano||[]).length, aviso:!(p.plano||[]).length ? "Sem plano de pagamento." : fecha ? "" : (dif<0 ? "Faltam "+formatarReais(-dif)+" para fechar o total." : "Passou "+formatarReais(dif)+" do total.")};
}
var vencimentoDe = function(p){ var v = (p.plano||[]).filter(function(x){ return !x.pago && x.vencimento; }).map(function(x){ return x.vencimento; }).sort(); return v.length ? v[0] : p.vencimento||null; };

// ---------- formas disponíveis (solicitação) e análise financeira (etapa 2), 18/11/2026 ----------
// lê o que veio da tela; devolve {formas} (já limpo) ou {erro}. Nada vazio vira zero.
function leFormasDisp(x, parcelasMax){
  if(!x || typeof x!=="object") return {erro:"Marque as formas de pagamento que o fornecedor aceita."};
  var semNF = !!x.semNF, op = x.opcoes || {}, ks = Object.keys(op).filter(function(k){ return op[k]; }), out = {semNF:semNF, opcoes:{}};
  if(!ks.length) return {erro:"Marque pelo menos uma forma de pagamento que o fornecedor aceita."};
  for(var i = 0; i<ks.length; i++){
    var k = ks[i], o = op[k] || {}; if(FORMAS_DISP.indexOf(k)<0) return {erro:"Forma de pagamento desconhecida."};
    if(semNF && FORMAS_SEM_NF.indexOf(k)<0) return {erro:"Sem NF: só Dinheiro e Pix REV ficam disponíveis (tire "+ROTULO_FORMA_DISP[k]+")."};
    if(k==="cartao"){
      var pm = vazio(o.parcelasMax) ? null : Math.round(num(o.parcelasMax)); if(pm!=null && (!(pm>=1) || pm>(parcelasMax||12))) return {erro:"Cartão: parcelas de 1 a "+(parcelasMax||12)+"."};
      var ju = o.juros===true || o.juros==="sim" ? true : o.juros===false || o.juros==="nao" ? false : null;
      if(ju===true && !trim(o.taxa)) return {erro:"Cartão com juros: informe a taxa ou a condição."};
      out.opcoes.cartao = {juros:ju, parcelasMax:pm, taxa:ju ? trim(o.taxa) : ""};
    } else if(k==="boleto"){
      var bp = vazio(o.parcelas) ? null : Math.round(num(o.parcelas)); if(bp!=null && !(bp>=1)) return {erro:"Boleto: a quantidade de parcelas precisa ser de 1 em diante."};
      var pz = trim(o.prazos).replace(/\s+/g, ""); if(pz && !/^\d+(\/\d+)*$/.test(pz)) return {erro:"Boleto: escreva os prazos em dias separados por barra (ex.: 30/60/90)."};
      var rf = REF_PRAZO.some(function(r){ return r[0]===o.ref; }) ? o.ref : (pz ? "emissao_nf" : null);
      out.opcoes.boleto = {parcelas:bp, prazos:pz, ref:rf};
    } else out.opcoes[k] = {condicao:trim(o.condicao)};
  }
  return {formas:out};
}
var rotuloRefPrazo = function(r){ var x = REF_PRAZO.find(function(i){ return i[0]===r; }); return x ? x[1] : ""; };
// texto curto de uma forma disponível: "Cartão até 6x sem juros", "Boleto 3x · 30/60/90 dias da emissão da nota", "Pix · à vista"
function textoFormaDisp(k, o){
  o = o || {}; var r = ROTULO_FORMA_DISP[k] || k;
  if(k==="cartao") return r+(o.parcelasMax ? " até "+o.parcelasMax+"x" : "")+(o.juros===true ? " com juros"+(o.taxa ? " ("+o.taxa+")" : "") : o.juros===false ? " sem juros" : "");
  if(k==="boleto") return r+(o.parcelas ? " "+o.parcelas+"x" : "")+(o.prazos ? " · "+o.prazos+" dias "+rotuloRefPrazo(o.ref) : "");
  return r+(o.condicao ? " · "+o.condicao : "");
}
// ---------- AVISOS DO SORELLYCHAT (Mudança 2, 18/11/2026) ----------
// Cada ação que muda a etapa marca UM evento do histórico com {aviso}: código fixo (aid), título, texto pronto, etapa anterior e nova, quem fez (porId), motivo e próxima ação.
// O SERVIDOR (src/server/compras-chat.js) lê o pedido JÁ GRAVADO e entrega o aviso no grupo do pedido no SorellyChat. O aid vira o id da mensagem: clicar de novo, recarregar ou tentar de novo nunca duplica.
// O aviso só informa: não aprova nem move nada. "Aprovar e liberar" marca só o evento da liberação (um aviso só).
var AVISA = {confirmar_recebimento:1, informar_problema:1, reanalise:1, reanalise_aprovar:1, reanalise_recusar:1, aprovar:1, ajustar_orcamento:1, autorizar:1, liberar:1, negar:1, cancelar:1, novo_orcamento:1, esperar:1, reenviar:1, comprar:1, transito:1, receber:1, entregar:1};
var TITULO_AVISO = {confirmar_recebimento:"Recebimento confirmado pelo solicitante", informar_problema:"Problema informado pelo solicitante", reanalise:"Valor acima do aprovado: reanálise", reanalise_aprovar:"Novo valor aprovado", reanalise_recusar:"Valor aprovado mantido", aprovar:"Aprovado", ajustar_orcamento:"Orçamento ajustado e aprovado", autorizar:"Autorizado", liberar:"Liberado para compra", negar:"Reprovado", cancelar:"Cancelado", novo_orcamento:"Novo orçamento solicitado",
  esperar:"Colocado em espera", reenviar:"Reenviado para aprovação", comprar:"Compra efetuada", transito:"Em transporte", receber:"Recebido", entregar:"Entregue"};
function proximaAcao(p, acao){
  if(acao==="entregar") return "Quem pediu: abra o pedido e clique em Confirmar recebimento ou Informar problema.";
  if(acao==="reanalise") return "Aguarde a reanálise do financeiro (a compra não foi confirmada).";
  if(acao==="reanalise_aprovar" && p.status==="AGUARDANDO_AUTORIZACAO") return "Aguarde a autorização (valor acima do limite).";
  if(acao==="novo_orcamento") return "Revise o pedido, corrija o que foi pedido e clique em \"Reenviar para aprovação\".";
  if(acao==="reenviar") return "Aguarde a nova análise do pedido.";
  if(acao==="esperar") return p.espera ? "Próximo passo com "+p.espera.responsavel+(p.espera.ate ? ", revisão em "+formatarDia(p.espera.ate) : "")+"." : "";
  if(p.status==="AGUARDANDO_AUTORIZACAO") return "Aguarde a autorização (compra acima do limite).";
  if(ETAPA_ANALISE.indexOf(p.status)>=0) return "Aguarde a análise financeira (CNPJ pagador e forma de pagamento).";
  if(p.status==="LIBERADA") return "Aguarde a compra ser efetuada.";
  if(p.status==="COMPRADA" || p.status==="EM_TRANSITO" || p.status==="RECEBIDA_PARCIAL") return "Aguarde a chegada na empresa.";
  if(p.status==="RECEBIDA") return "Aguarde a entrega para quem pediu.";
  return "";
}
// AVISOS PESSOAIS (26/11/2026): além do grupo da compra, cada aviso vai para quem precisa agir (pessoaIds em aviso.pessoas; o servidor entrega na conversa "Avisos de compras" da pessoa, criada só quando há aviso para ela).
// Solicitante: ajustes, aprovação, entrega e pedido de confirmação. Comprador (autorização "Efetuar compras"): liberação e resultado da reanálise. Financeiro (quem liberou; sem isso, quem aprova): valor acima do limite e compra efetuada. Logística (papel em Compras): transporte e compra efetuada.
// Quem fez a ação não recebe o próprio aviso.
var cfgAviso = null;
function destinatariosAviso(p, chave, a, ctx){
  var sol = p.solicitanteId!=null ? [p.solicitanteId] : [], fin = p.liberacao && p.liberacao.porId!=null ? [p.liberacao.porId] : p.decisao && p.decisao.porId!=null ? [p.decisao.porId] : listaDe("compra_aprova").slice(), comp = listaDe("compra_efetua").slice();
  var log = ctx && ctx.acessos ? Object.keys(ctx.acessos.compras||{}).filter(function(k){ return ctx.acessos.compras[k]==="LOGISTICA"; }) : [];
  var M = {novo_orcamento:[sol], aprovar:[sol], aprovar_aut:[sol], aprovar_liberar:[sol, comp], ajustar_orcamento:[sol], autorizar:[sol], liberar:[comp], reanalise:[fin], reanalise_aprovar:[comp], reanalise_recusar:[comp],
    comprar:[fin, log], transito:[sol, log], entregar:[sol], informar_problema:[fin, log, comp]};
  var out = []; (M[chave]||[]).forEach(function(l){ l.forEach(function(id){ var n = String(id); if(n && n!==String(a.porId) && out.indexOf(n)<0) out.push(n); }); });
  return out;
}
function marcaAviso(p, acao, stAntes, evAntes, a, agora){
  if(!AVISA[acao] || p.eventos.length<=evAntes) return;
  if(acao==="autorizar" && p.status===stAntes) return;   // autorização parcial (falta outra pessoa): sem aviso
  var juntos = acao==="aprovar" && a.liberar, idx = juntos ? p.eventos.length-1 : evAntes, ev = p.eventos[idx]; if(!ev || ev.aviso) return;
  var tit = juntos ? "Aprovado e liberado para compra" : acao==="aprovar" && p.status==="AGUARDANDO_AUTORIZACAO" ? "Enviado para autorização" : acao==="aprovar" ? "Aprovado e encaminhado para a análise financeira" : acao==="receber" && p.status==="RECEBIDA_PARCIAL" ? "Recebido em parte" : TITULO_AVISO[acao];
  var motivo = acao==="negar" ? p.motivoNegativa : acao==="cancelar" ? p.motivoCancelamento : acao==="novo_orcamento" ? (ROTULO_MOTIVO_ORC[p.orcamentoMotivo]||"")+": "+p.orcamentoDetalhe : acao==="esperar" && p.espera ? p.espera.motivo : (acao==="liberar" || juntos) && p.decisao ? p.decisao.nota : acao==="reenviar" ? trim(a.nota) : "";
  var prox = proximaAcao(p, acao), etapa = rotuloStatusDe(p)||p.status;
  var chave = juntos ? "aprovar_liberar" : acao==="aprovar" && p.status==="AGUARDANDO_AUTORIZACAO" ? "aprovar_aut" : acao==="receber" && p.status==="RECEBIDA_PARCIAL" ? "receber_parte" : acao;
  var linhas = [tit+" — Pedido #"+p.id, ev.por+" "+FRASE_AVISO[chave]+" \""+p.titulo+"\".", "Situação: "+etapa+"."];
  if(trim(motivo)) linhas.push((acao==="novo_orcamento" ? "Ajustes pedidos: " : acao==="liberar" || juntos || acao==="reenviar" ? "Observação: " : "Motivo: ")+trim(motivo));
  if((acao==="liberar" || juntos) && p.decisao) linhas.push("Pagamento: "+(p.decisao.cnpj||"")+" · "+(p.decisao.formas||[]).map(function(x){ return ROTULO_FORMA_DISP[x]||x; }).join(" + ")+" · "+formatarReais(p.decisao.total));
  if(acao==="reanalise" && p.reanalise) linhas.push("Valor aprovado: "+formatarReais(p.reanalise.valorAnterior)+" · Novo valor: "+formatarReais(p.reanalise.valorNovo)+" · Diferença: "+formatarReais(p.reanalise.diferenca)+"\nJustificativa: "+p.reanalise.justificativa);
  if(acao==="comprar" && p.ajustesPlano && p.ajustesPlano.length && p.ajustesPlano[p.ajustesPlano.length-1].em===agora){ var ajU = p.ajustesPlano[p.ajustesPlano.length-1]; linhas.push("Valor aprovado: "+formatarReais(ajU.aprovado)+" · Valor final: "+formatarReais(ajU.final)+" · Redução: "+formatarReais(ajU.reducao)+"\nPlano ajustado por "+ajU.por+", mantendo as condições aprovadas."); }
  if((acao==="liberar" || juntos) && p.decisao && p.decisao.sugestao) linhas.push("Sugestão de negociação: "+p.decisao.sugestao);
  if(acao==="informar_problema" && p.confirmacao) linhas.push("Problema: "+p.confirmacao.descricao);
  if(acao==="transito" && p.transporte) linhas.push("Transporte: "+textoTransporte(p.transporte));
  if(prox) linhas.push("Próxima ação: "+prox);
  var para = destinatariosAviso(p, chave, a, cfgAviso);
  ev.aviso = {pessoas:para, aid:"cpa_"+p.id+"_"+idx+"_"+String(agora).replace(/\D/g, "").slice(-12), acao:juntos ? "aprovar_liberar" : acao, titulo:tit, de:ROTULO_STATUS[stAntes]||stAntes, para:etapa, porId:a.porId==null ? null : a.porId, motivo:trim(motivo)||"", proxima:prox, texto:linhas.join("\n")};
}
var FRASE_AVISO = {confirmar_recebimento:"confirmou o recebimento do pedido", informar_problema:"informou um problema no pedido", reanalise:"enviou para reanálise do financeiro o pedido", reanalise_aprovar:"aprovou o novo valor do pedido", reanalise_recusar:"manteve o valor aprovado do pedido", aprovar:"aprovou e encaminhou para a análise financeira o pedido", aprovar_aut:"aprovou e enviou para autorização o pedido", aprovar_liberar:"aprovou e liberou para compra o pedido", ajustar_orcamento:"ajustou o orçamento e aprovou o pedido",
  autorizar:"autorizou o pedido", liberar:"liberou para compra o pedido", negar:"reprovou o pedido", cancelar:"cancelou o pedido", novo_orcamento:"solicitou um ajuste no pedido", esperar:"colocou em espera o pedido", reenviar:"corrigiu e reenviou para aprovação o pedido",
  comprar:"efetuou a compra do pedido", transito:"marcou em transporte o pedido", receber:"registrou o recebimento do pedido", receber_parte:"registrou o recebimento de parte do pedido", entregar:"confirmou a entrega do pedido"};
// avisos de um pedido (para a tela e o servidor): [{aid, ...aviso, em, por}]
function avisosDoPedido(p){ return (p.eventos||[]).filter(function(x){ return x.aviso && x.aviso.aid; }).map(function(x){ return Object.assign({em:x.em, por:x.por}, x.aviso); }); }
// pendências da etapa 2 (cartão do quadro): ["Falta definir CNPJ", "Falta definir pagamento"] ou ["Pronto para liberar"]
function pendenciasAnalise(p, cfg){
  if(ETAPA_ANALISE.indexOf(p.status)<0) return [];
  var out = []; if(!p.cnpjId) out.push("Falta definir CNPJ"); if(!(p.formasPag||[]).length && !planoSituacao(p, cfg).fecha) out.push("Falta definir pagamento");
  return out.length ? out : ["Pronto para liberar"];
}
// Para o módulo "Pagamentos a fornecedores" (pf.js, op "pedido_add"). Função pura: não grava nada.
// opts = {fornecedores:[s.ce.fornecedores], pfFornecedores:[{id,nome} de s.pf.fornecedores]} (para achar o fornId pelo nome). Devolve o objeto do pedido_add:
//   {fornId (null se não achou: a tela escolhe), fornecedorNome, numero, data, total, nfTipo ("com"|"sem"|"misto"), comNF, semNF, cnpj, nfNum, linhas:[{forma, venc, valor, qtd, conta, status}], obs, avisos:[], pronto:boolean}
// pronto = plano fecha com o total e não há parte "outro" (sem forma no pf.js). Cartão: valor da linha = valor de CADA parcela (o pf.js repete pela qtd). Parte já paga vai como "Pendente" (o pf.js lança baixa ao receber "Pago"): confirmar.
function compraParaPedidoPagamentos(p, opts){
  opts = opts||{}; var avisos = [], nome = p.fornecedorId && opts.fornecedores ? nomeDe(opts.fornecedores, p.fornecedorId, p.fornecedorNome) : trim(p.fornecedorNome), cfg = opts.config||null, linhas = [], comNF = 0, semNF = 0;
  var pf = (opts.pfFornecedores||[]).find(function(f){ return norm(f.nome)===norm(nome); });
  if(!nome) avisos.push("Compra sem fornecedor."); else if(!pf && opts.pfFornecedores) avisos.push("Fornecedor \""+nome+"\" não está em Pagamentos a fornecedores.");
  var plano = p.plano||[]; if(!plano.length) avisos.push("Compra sem plano de pagamento.");
  plano.forEach(function(x){
    if(!NF_DA_FORMA[x.forma]){ avisos.push("Parte de "+formatarReais(x.valor)+" em \"Outro\" não tem forma em Pagamentos a fornecedores: lance à mão."); return; }
    var qtd = x.forma==="cartao" ? Math.max(1, x.parcelas||1) : 1; linhas.push({forma:x.forma, venc:x.vencimento, valor:r2(x.valor/qtd), qtd:qtd, conta:p.contaId ? "—" : "—", status:"Pendente"});
    if(NF_DA_FORMA[x.forma]==="com") comNF += x.valor; else semNF += x.valor;
    if(x.forma==="cartao" && qtd>1 && Math.abs(r2(x.valor/qtd)*qtd-x.valor)>0.005) avisos.push("Cartão em "+qtd+"x: o centavo da divisão não fecha (confira).");
  });
  var sit = planoSituacao(p, cfg); if(plano.length && !sit.fecha) avisos.push(sit.aviso);
  var total = r2(totalDaCompra(p)), tipo = comNF>0 && semNF>0 ? "misto" : semNF>0 ? "sem" : "com";
  return {fornId:pf ? pf.id : null, fornecedorNome:nome, numero:p.numeroFornecedor||("C"+p.id), data:diaDe(p.compradoEm||p.solicitadoEm), total:total, nfTipo:tipo, comNF:r2(comNF), semNF:r2(semNF), cnpj:p.cnpj||"", nfNum:p.notaFiscal||"", linhas:linhas, obs:"Compra #"+p.id+": "+p.titulo, avisos:avisos, pronto:!!plano.length && sit.fecha && !plano.some(function(x){ return !NF_DA_FORMA[x.forma]; })};
}
// Para o Controle de pagamentos (cp.orientacoes, op "orient_add" {destinoId, valor, ate, obs}): uma orientação por parte "Pix revendedora" ainda não paga, destino = o fornecedor.
// opts = {destinos:[s.cp.destinos]} (acha o destino pelo nome do fornecedor; destinoId null se não houver). Devolve [{destinoId, destinoNome, destinoTipo:"FORNECEDOR", valor, ate (vencimento), obs}]
function compraParaOrientacoes(p, opts){
  opts = opts||{}; var nome = p.fornecedorId && opts.fornecedores ? nomeDe(opts.fornecedores, p.fornecedorId, p.fornecedorNome) : trim(p.fornecedorNome), d = (opts.destinos||[]).find(function(x){ return x.ativo!==false && norm(x.nome)===norm(nome); });
  return (p.plano||[]).filter(function(x){ return x.forma==="pix_revendedora" && !x.pago; }).map(function(x){ return {destinoId:d ? d.id : null, destinoNome:nome, destinoTipo:"FORNECEDOR", valor:r2(x.valor), ate:x.vencimento||"", obs:"Compra #"+p.id+" · "+p.titulo}; });
}

// ---------- leituras: pedidos de compra ----------
function pedidoAtrasado(p, agora, cfg){ if(p.status!=="NAO_VERIFICADA") return false; var h = horasEntre(p.solicitadoEm, agora||agoraSP()); return h!=null && h>cfg.slaHoras; }
// ações possíveis neste status (a tela filtra por papel com podeCompras(papel, a.cap) e, se a.decide, podeAprovarCompra; "operar_ou_solicitante" vale para quem opera ou é o solicitante do pedido)
// durante a reanálise o pedido fica em "Novo orçamento / ajustes", mas a pendência é do FINANCEIRO: só as ações da reanálise (e cancelar). Fora dela, as da reanálise não aparecem
var NA_REANALISE = {reanalise_aprovar:1, reanalise_recusar:1, cancelar:1, vincular:1, etiqueta:1};
var NA_AUTORIZACAO_REANALISE = {autorizar:1, negar:1, cancelar:1, vincular:1, etiqueta:1};   // novo valor aprovado esperando a autorização extra (R$ 3.000 ou mais)
function permitidaNoPedido(p, k){ var tr = TRANSICOES[k]; if(!tr || tr.de.indexOf(p.status)<0) return false; if(k==="confirmar_recebimento" || k==="informar_problema") return !!(p.confirmacao && p.confirmacao.situacao==="aguardando"); var em = p.status==="AGUARDANDO_ORCAMENTO" && !!p.reanalise; if(k==="reanalise_aprovar" || k==="reanalise_recusar") return em; if(p.reanalise && p.status==="AGUARDANDO_AUTORIZACAO") return !!NA_AUTORIZACAO_REANALISE[k]; return em ? !!NA_REANALISE[k] : true; }
// LIMITE AUTORIZADO (26/11/2026): o valor aprovado na solicitação. Guardado à parte do valor final; pedido antigo usa o total da decisão financeira
// NF PENDENTE (26/11/2026): compra efetuada sem o número OU sem o arquivo da nota fica "Aguardando documento — NF" até completar. Compra sem NF (CNPJ "Sem Nota" ou fornecedor sem NF) não tem pendência
function semNotaFiscal(p){ return p.cnpjId==="sem_nota" || !!(p.formasDisp && p.formasDisp.semNF); }
function nfPendente(p){ return PAGAVEL_STATUS.indexOf(p.status)>=0 && !semNotaFiscal(p) && !(trim(p.notaFiscal) && p.nfArquivo && p.nfArquivo.key); }
// TRANSPORTE OU RETIRADA (26/11/2026): como o material chega. modo = fornecedor | retirada | uber | transportadora | outro; responsável, previsão de chegada e observação (nada obrigatório, só "outro" pede a identificação)
var MODOS_TRANSPORTE = ["fornecedor", "retirada", "uber", "transportadora", "outro"];
var ROTULO_TRANSPORTE = {fornecedor:"Entrega pelo fornecedor", retirada:"Retirada", uber:"Uber", transportadora:"Transportadora", outro:"Outro responsável"};
function quemRetira(cfg){ return String((cfg && cfg.retiradaPor!=null ? cfg.retiradaPor : "João")||"").split(",").map(function(x){ return x.trim(); }).filter(Boolean); }
function textoTransporte(t){ if(!t || !t.modo) return ""; return (t.modo==="retirada" ? "Retirada por "+(t.responsavel||"Não informado") : ROTULO_TRANSPORTE[t.modo]+(t.responsavel ? " · "+t.responsavel : ""))+(t.previsao ? " · chega "+formatarDia(t.previsao) : "")+(t.obs ? " · "+t.obs : ""); }
// CONFERÊNCIA NA LOGÍSTICA (26/11/2026): falta = pedido − aceito − saldo encerrado (o que não será mais entregue). Recusado/pendente de aceitação não conta como recebido nem entra no estoque
function faltaItem(i){ return Math.max(0, i.quantidade-(i.qtdRecebida||0)-(i.qtdEncerrada||0)); }
// PLANO NA JANELA "COMPRA EFETUADA" (27/11/2026, caso #2789): a tela e o teste usam ESTAS funções (antes ficavam só na tela).
// rowsDe: plano → linhas da tela; linhasDoPlano: linhas → o que vai para a regra; planoDoEnvio: o plano vai junto da confirmação SEMPRE que a tela mudou (quem pode mudar o quê é a regra que decide).
function rowsDe(plano){ return (plano || []).map(function(x){ return {id:x.id, forma:x.forma, valor:x.valor, vencimento:x.vencimento || "", prazo:x.prazo || "", parcelas:x.parcelas || null, juros:x.juros==null ? null : x.juros, taxa:x.taxa || "", pago:!!x.pago}; }); }
// Parcelar (08/12/2026, Nickolas): divide o valor em N partes iguais (centavos na última) e calcula cada vencimento a partir da data base.
// prazos = "30" (a cada 30) ou "30/45/60"; faltando prazo, segue o último intervalo. Prazo múltiplo de 30 soma meses (mesmo dia do mês), o resto soma dias.
function lerPrazos(txt){ return String(txt || "").split(/[^0-9]+/).map(function(x){ return parseInt(x, 10); }).filter(function(n){ return n>=0 && n<=3650; }); }
function somaMeses(dia, m){ var a = +dia.slice(0, 4), b = +dia.slice(5, 7)-1+m, d = +dia.slice(8, 10); var y = a+Math.floor(b/12), mm = ((b%12)+12)%12, ult = new Date(Date.UTC(y, mm+1, 0)).getUTCDate(); return y+"-"+String(mm+1).padStart(2, "0")+"-"+String(Math.min(d, ult)).padStart(2, "0"); }
function gerarParcelasPlano(o){
  var n = Math.floor(Number(o.n) || 0), total = Math.round((Number(o.valor) || 0)*100), base = /^\d{4}-\d{2}-\d{2}$/.test(o.base || "") ? o.base : hojeSP(), pz = lerPrazos(o.prazos);
  if(n<1 || n>60 || total<=0 || !pz.length) return [];
  var dias = []; for(var i=0; i<n; i++){ if(i<pz.length) dias.push(pz[i]); else { var passo = pz.length>1 ? pz[pz.length-1]-pz[pz.length-2] : pz[0]; dias.push(dias[i-1]+(passo>0 ? passo : 30)); } }
  var un = Math.floor(total/n), out = [];
  for(var k=0; k<n; k++){ var dd = dias[k]; out.push({forma:o.forma || "boleto", valor:(k===n-1 ? total-un*(n-1) : un)/100, vencimento:dd>0 && dd%30===0 ? somaMeses(base, dd/30) : somaDias(base, dd), prazo:"", parcelas:o.forma==="cartao" ? 1 : null, juros:null, taxa:"", pago:false}); }
  return out;
}
function linhasDoPlano(rows){ return rows.map(function(x){ return {id:x.id, forma:x.forma, valor:x.valor, vencimento:x.vencimento, prazo:x.prazo || "", parcelas:x.forma==="cartao" ? (Number(x.parcelas) || 1) : x.forma==="boleto" && Number(x.parcelas)>0 ? Number(x.parcelas) : undefined, juros:x.forma==="cartao" ? x.juros : undefined, taxa:x.forma==="cartao" ? x.taxa : undefined}; }); }
function planoDoEnvio(rows, base){ return JSON.stringify(rows)!==JSON.stringify(base) ? linhasDoPlano(rows) : undefined; }
// reduz o plano ao valor final, em CENTAVOS: uma única parte não paga absorve a redução ({rows}); várias partes = quem compra escolhe ({escolher:true}); nada a reduzir = {rows} igual
function ajustarPlanoAoValor(rows, valor){
  var cent = function(v){ return Math.round((Number(v) || 0)*100); }, sobra = rows.reduce(function(t, x){ return t+cent(x.valor); }, 0)-cent(valor);
  if(sobra<=0) return {rows:rows, sobra:0};
  var livres = rows.map(function(x, i){ return i; }).filter(function(i){ return !rows[i].pago && cent(rows[i].valor)>sobra; });
  if(rows.filter(function(x){ return !x.pago; }).length===1 && livres.length===1) return {rows:rows.map(function(x, i){ return i===livres[0] ? Object.assign({}, x, {valor:(cent(x.valor)-sobra)/100}) : x; }), sobra:sobra/100};
  return {escolher:true, sobra:sobra/100};
}
// apresentação da coluna Estoque (30/11/2026): CRÍTICO + Status comprador "Aguardando entrega" (pelo id em config) = "Crítico — aguardando entrega" em amarelo.
// Só o texto e a cor mudam: o status do material continua CRITICO para contadores, filtros e cálculos
function aguardandoEntrega(m, cfg){ return !!(m && cfg && cfg.stcAguardandoEntregaId!=null && m.statusCompradorId!=null && String(m.statusCompradorId)===String(cfg.stcAguardandoEntregaId)); }
// NF NAS COMPRAS (07/12/2026, Nickolas): "Baixar NF" só com o PAGAMENTO FINALIZADO no admin (todas as partes do plano pagas; sem plano, a compra marcada paga).
// Compra efetuada sem o ARQUIVO da NF = "SEM NF" em vermelho (aviso, não trava nada). Compra sem nota (CNPJ Sem Nota ou fornecedor sem NF) = "Compra sem nota", sem vermelho.
function pagamentoFinalizado(p){ var pl = p.plano || []; return pl.length ? pl.every(function(x){ return !!x.pago; }) : !!p.pago; }
function semArquivoNF(p){ return PAGAVEL_STATUS.indexOf(p.status)>=0 && !semNotaFiscal(p) && !(p.nfArquivo && p.nfArquivo.key); }
function limiteDe(p){ var v = p.limiteAprovado!=null ? p.limiteAprovado : p.decisao && p.decisao.total!=null ? p.decisao.total : null; return v>0 ? r2(v) : null; }   // sem valor na solicitação (A definir) = sem limite
function acoesDoPedido(p){ return Object.keys(TRANSICOES).filter(function(k){ return permitidaNoPedido(p, k); }).map(function(k){ return {op:k, rotulo:TRANSICOES[k].rotulo, cap:TRANSICOES[k].cap, decide:TRANSICOES[k].decide||false}; }); }
function podeAcaoPedido(p, op){ return permitidaNoPedido(p, op); }
// quem está logado (uid = pessoa da conta, nome = nome da conta) é o solicitante do pedido? Pedido com a conta ligada (solicitanteId, desde 18/11/2026): vale a conta.
// Pedido antigo, sem conta: vale o nome sem acento, sem maiúscula e sem letra dobrada ("Hellen Garmier" = "Helen Garmier"; chamado da Helen, compra #927, 26/11/2026)
var nomeSolic = function(t){ return norm(t).replace(/\s+/g, " ").replace(/([a-z])\1+/g, "$1"); };
function ehSolicitante(p, uid, nome){
  if(!p) return false;
  if(p.solicitanteId!=null && p.solicitanteId!=="") return uid!=null && String(p.solicitanteId)===String(uid);
  var a = nomeSolic(p.solicitante); return !!a && a===nomeSolic(nome);
}
var temEntradaVigente = function(ce, p){ return (p.recebimentos||[]).some(function(r){ return r.itens.some(function(i){ return i.entradaId && ce.movimentos.some(function(m){ return mesmoId(m.id, i.entradaId) && !m.estornado; }); }); }); };
// item pronto para a tela
function itemVisto(s, i){ var m = i.materialId ? porId(s.ce.materiais, i.materialId) : null, c = classif(s.ce.config, i.classificacao); return Object.assign({}, i, {rotuloUnidade:ROTULO_UNIDADE[i.unidade]||i.unidade, materialNome:m ? m.material : "", classificacaoNome:c ? c.nome : i.classificacao, entraEstoque:!!(c && c.entraEstoque), pendente:faltaItem(i), semMaterial:!!(c && c.entraEstoque && !i.materialId)}); }
// pedido pronto para a tela: com nomes, atraso, itens, plano, ações e se está no funil
function pedidoVista(s, p, agora){
  var a = agora||agoraSP(), c = s.ce, its = p.itens.map(function(i){ return itemVisto(s, i); }), pedida = p.itens.reduce(function(t, i){ return t+i.quantidade; }, 0), recebida = p.itens.reduce(function(t, i){ return t+i.qtdRecebida+(i.qtdEncerrada||0); }, 0);
  return Object.assign({}, p, {itens:its, rotuloStatus:rotuloStatusDe(p), etapaFin:etapaFinanceira(p), tom:TOM_STATUS[p.status], noFunil:FUNIL_STATUS.indexOf(p.status)>=0, atrasado:pedidoAtrasado(p, a, c.config), horasParado:p.status==="NAO_VERIFICADA" ? Math.round(horasEntre(p.solicitadoEm, a)||0) : 0,
    setorNome:nomeDe(c.setores, p.setorId, "Sem setor"), setorCor:(porId(c.setores, p.setorId)||{}).cor||null, categoriaNome:nomeDe(c.categorias, p.categoriaId, "Sem categoria"), rotuloUrgencia:ROTULO_URGENCIA[p.urgencia],
    classificacoesTxt:its.map(function(i){ return i.classificacaoNome; }).filter(function(x, k, l){ return l.indexOf(x)===k; }).join(" · "), entraEstoque:its.some(function(i){ return i.entraEstoque; }),
    rotuloEtiqueta:p.etiqueta ? ROTULO_ETIQUETA[p.etiqueta] : null, rotuloConta:rotuloConta(porId(c.contas, p.contaId)), fornecedor:padronizarFornecedor(p.fornecedorId ? nomeDe(c.fornecedores, p.fornecedorId, p.fornecedorNome) : p.fornecedorNome),
    plano:p.plano.map(function(x){ return Object.assign({}, x, {rotuloForma:ROTULO_FORMA_PLANO[x.forma]||x.forma, vencido:!x.pago && !!x.vencimento && x.vencimento<diaDe(a)}); }), planoInfo:planoSituacao(p, c.config), proximoVencimento:vencimentoDe(p),
    recebimento:{pedida:pedida, recebida:recebida, pendente:Math.max(0, pedida-recebida), completo:pedida>0 && recebida>=pedida}, acoes:acoesDoPedido(p), valorFinal:totalDaCompra(p), vencido:!!vencimentoDe(p) && !p.pago && vencimentoDe(p)<diaDe(a), enviada:!!p.enviadaPagamentos});
}
// escopo: "funil" (não finalizados, o mais antigo primeiro) · "historico" (entregue/reprovada/cancelada, o mais recente primeiro) · "minhas" (o.solicitante, qualquer status) · "todos".
// o = {escopo, solicitante, status, setorId, categoriaId, urgencia, classificacao, atrasada:true, q, pagina (0 = primeira), limite, agora}
function listarPedidos(s, o){
  o = o||{}; var agora = o.agora||agoraSP(), cfg = s.ce.config, esc = o.escopo||"funil", alvo = norm(o.q), lim = Math.max(1, o.limite||cfg.paginaPedidos), pg = Math.max(0, o.pagina||0);
  var lista = s.ce.pedidos.filter(function(p){
    if(esc==="funil" && FUNIL_STATUS.indexOf(p.status)<0) return false; if(esc==="historico" && HISTORICO_STATUS.indexOf(p.status)<0) return false; if(esc==="minhas" && norm(p.solicitante)!==norm(o.solicitante)) return false;
    if(o.status && p.status!==o.status) return false; if(o.setorId && !mesmoId(p.setorId, o.setorId)) return false; if(o.categoriaId && !mesmoId(p.categoriaId, o.categoriaId)) return false; if(o.urgencia && p.urgencia!==o.urgencia) return false;
    if(o.classificacao && !p.itens.some(function(i){ return i.classificacao===o.classificacao; })) return false; if(o.atrasada && !pedidoAtrasado(p, agora, cfg)) return false;
    if(!alvo) return true; return norm([p.titulo, p.itens.map(function(i){ return i.titulo+" "+i.marca; }).join(" "), p.solicitante, "#"+p.id, p.fornecedorNome, nomeDe(s.ce.fornecedores, p.fornecedorId, ""), nomeDe(s.ce.setores, p.setorId, ""), p.cnpj, p.numeroFornecedor].join(" ")).indexOf(alvo)>=0;
  });
  var fim = function(p){ return p.entregueEm||p.canceladoEm||p.respondidoEm||p.solicitadoEm; };
  if(esc==="historico") lista.sort(function(a, b){ return fim(b).localeCompare(fim(a)) || (Number(b.id)-Number(a.id)); });
  else if(esc==="minhas" || esc==="todos") lista.sort(function(a, b){ return b.solicitadoEm.localeCompare(a.solicitadoEm) || (Number(b.id)-Number(a.id)); });
  else lista.sort(function(a, b){ return a.solicitadoEm.localeCompare(b.solicitadoEm) || (Number(a.id)-Number(b.id)); });
  return {itens:lista.slice(pg*lim, (pg+1)*lim).map(function(p){ return pedidoVista(s, p, agora); }), paginacao:{total:lista.length, limit:lim, offset:pg*lim, hasMore:(pg+1)*lim<lista.length}};
}
function pedidoDe(s, id, agora){ var p = porId(s.ce.pedidos, id); return p ? pedidoVista(s, p, agora) : null; }
// contagem por status do funil + indicadores do topo
function indicadoresPedidos(s, agora){
  var a = agora||agoraSP(), cfg = s.ce.config, c = {}; STATUS_PEDIDO.forEach(function(st){ c[st] = 0; }); s.ce.pedidos.forEach(function(p){ c[p.status]++; });
  var funil = s.ce.pedidos.filter(function(p){ return FUNIL_STATUS.indexOf(p.status)>=0; });
  return {porStatus:c, noFunil:funil.length, atrasadas:s.ce.pedidos.filter(function(p){ return pedidoAtrasado(p, a, cfg); }).length, aguardandoAutorizacao:c.AGUARDANDO_AUTORIZACAO, aprovadasParaComprar:c.APROVADA, aprovadasALiberar:c.APROVADA, liberadasParaComprar:c.LIBERADA, aguardandoNovoOrcamento:c.AGUARDANDO_ORCAMENTO,
    valorNoFunil:r2(funil.reduce(function(t, p){ return t+totalDaCompra(p); }, 0)), recebidasEmParte:c.RECEBIDA_PARCIAL, entregues:c.ENTREGUE, negadas:c.NEGADA, canceladas:c.CANCELADA,
    planoNaoFecha:s.ce.pedidos.filter(function(p){ return FUNIL_STATUS.indexOf(p.status)>=0 && p.plano.length && !planoSituacao(p, cfg).fecha; }).length, naoEnviadasAosPagamentos:s.ce.pedidos.filter(function(p){ return PAGAVEL_STATUS.indexOf(p.status)>=0 && !p.enviadaPagamentos; }).length};
}
function periodoDe(periodo, agora){ var h = diaDe(agora||agoraSP()); switch(periodo){ case "hoje": return {de:h, ate:h, rotulo:"hoje"}; case "7d": return {de:somaDias(h, -7), ate:h, rotulo:"últimos 7 dias"}; case "30d": return {de:somaDias(h, -30), ate:h, rotulo:"últimos 30 dias"}; case "mes": return {de:h.slice(0, 7)+"-01", ate:h, rotulo:"mês atual"}; default: return {de:null, ate:h, rotulo:"todo o período"}; } }
var noPeriodo = function(dia, per){ var d = diaDe(dia); return !!d && (!per.de || d>=per.de) && d<=per.ate; };
var media = function(xs){ return xs.length ? xs.reduce(function(t, x){ return t+x; }, 0)/xs.length : null; };
// Visão geral das compras (só quem opera). periodo: "hoje"|"7d"|"30d"|"mes"|"tudo". Datas no fuso de São Paulo (o original usava o relógio do servidor)
function dashboardCompras(s, periodo, agora){
  var a = agora||agoraSP(), c = s.ce, cfg = c.config, per = periodoDe(periodo, a), P = c.pedidos;
  var comprados = P.filter(function(p){ return p.valorCompra!=null && p.status!=="CANCELADA" && noPeriodo(p.compradoEm, per); }), gasto = r2(comprados.reduce(function(t, p){ return t+p.valorCompra; }, 0));
  var resp = P.filter(function(p){ return p.respondidoEm; }).map(function(p){ return horasEntre(p.solicitadoOriginalEm||p.solicitadoEm, p.respondidoEm); }).filter(function(h){ return h!=null; });
  var compra = P.filter(function(p){ return p.compradoEm && p.respondidoEm; }).map(function(p){ return horasEntre(p.respondidoEm, p.compradoEm); }).filter(function(h){ return h!=null; });
  var entrega = P.filter(function(p){ return (p.entregueEm||p.recebidoEm) && p.compradoEm; }).map(function(p){ return horasEntre(p.compradoEm, p.entregueEm||p.recebidoEm); }).filter(function(h){ return h!=null; });
  var hr = media(resp), hc = media(compra), he = media(entrega), etapas = [["Resposta", hr], ["Compra", hc], ["Entrega", he]].filter(function(x){ return x[1]!=null; }).sort(function(x, y){ return y[1]-x[1]; });
  var pedidosNoPeriodo = P.filter(function(p){ return noPeriodo(p.solicitadoEm, per); });
  var agrupa = function(chave, nomeDoId){
    var m = {}; pedidosNoPeriodo.forEach(function(p){ var k = nomeDoId(p[chave]); m[k] = m[k]||{nome:k, pedidos:0, valorPedido:0, gasto:0}; m[k].pedidos++; m[k].valorPedido = r2(m[k].valorPedido+p.valorEstimado); if(p.valorCompra!=null && p.status!=="CANCELADA" && noPeriodo(p.compradoEm, per)) m[k].gasto = r2(m[k].gasto+p.valorCompra); });
    return Object.keys(m).map(function(k){ return m[k]; }).sort(function(x, y){ return y.valorPedido-x.valorPedido; });
  };
  var contas = {}; comprados.forEach(function(p){ var k = rotuloConta(porId(c.contas, p.contaId)) || rotuloCnpj(p.cnpjId, p.cnpjOutro, cfg) || "Sem conta"; contas[k] = contas[k]||{rotulo:k, compras:0, gasto:0}; contas[k].compras++; contas[k].gasto = r2(contas[k].gasto+p.valorCompra); });
  var cls = {}; comprados.forEach(function(p){ var tot = somaItens(p.itens) || 0; p.itens.forEach(function(i){ var n = (classif(cfg, i.classificacao)||{nome:i.classificacao}).nome, parte = tot>0 ? i.valorTotal/tot : 1/Math.max(1, p.itens.length); cls[n] = r2((cls[n]||0)+p.valorCompra*parte); }); });
  return {periodo:{rotulo:per.rotulo, de:per.de, ate:per.ate}, atrasadasNoSla:P.filter(function(p){ return pedidoAtrasado(p, a, cfg); }).length, aguardandoAutorizacao:P.filter(function(p){ return p.status==="AGUARDANDO_AUTORIZACAO"; }).length, aprovadasParaComprar:P.filter(function(p){ return p.status==="APROVADA"; }).length, liberadasParaComprar:P.filter(function(p){ return p.status==="LIBERADA"; }).length,
    gastoTotal:gasto, qtdCompras:comprados.length, leadTime:{respostaHoras:hr, compraHoras:hc, entregaHoras:he, gargalo:etapas.length ? etapas[0][0] : null},
    maisParadas:P.filter(function(p){ return p.status==="NAO_VERIFICADA"; }).sort(function(x, y){ return x.solicitadoEm.localeCompare(y.solicitadoEm); }).slice(0, 10).map(function(p){ return pedidoVista(s, p, a); }),
    porCategoria:agrupa("categoriaId", function(id){ return nomeDe(c.categorias, id, "Sem categoria"); }), porSetor:agrupa("setorId", function(id){ return nomeDe(c.setores, id, "Sem setor"); }),
    porClassificacao:Object.keys(cls).map(function(k){ return {nome:k, gasto:cls[k]}; }).sort(function(x, y){ return y.gasto-x.gasto; }),
    porConta:Object.keys(contas).map(function(k){ var x = contas[k]; return {rotulo:x.rotulo, compras:x.compras, gasto:x.gasto, parte:gasto>0 ? x.gasto/gasto : 0}; }).sort(function(x, y){ return y.gasto-x.gasto; })};
}
// o que ficou a pagar. Compra efetuada com plano: uma linha por PARTE não paga; sem plano: uma linha (valor da compra, não paga). Solicitação do estoque aprovada com valor e não paga.
// Devolve [{origem:"compra"|"estoque", id, parteId, descricao, fornecedor, valor, vencimento, forma, cnpj, conta, compradoEm, vencido, enviada}] — vencimento mais antigo primeiro, sem data por último
function pagamentosAPagar(s, hoje){
  var h = hoje||hojeSP(), c = s.ce, out = [];
  c.pedidos.forEach(function(p){ if(p.valorCompra==null || PAGAVEL_STATUS.indexOf(p.status)<0) return; var forn = p.fornecedorId ? nomeDe(c.fornecedores, p.fornecedorId, p.fornecedorNome) : p.fornecedorNome;
    var base = {origem:"compra", id:p.id, descricao:p.titulo, fornecedor:forn, cnpj:p.cnpj, conta:rotuloConta(porId(c.contas, p.contaId)), compradoEm:p.compradoEm, enviada:!!p.enviadaPagamentos};
    if(p.plano.length){ p.plano.forEach(function(x){ if(!x.pago) out.push(Object.assign({}, base, {parteId:x.id, valor:x.valor, vencimento:x.vencimento, forma:x.forma, vencido:!!x.vencimento && x.vencimento<h})); }); }
    else if(!p.pago) out.push(Object.assign({}, base, {parteId:null, valor:p.valorCompra, vencimento:p.vencimento, forma:p.tipoPagamento, vencido:!!p.vencimento && p.vencimento<h})); });
  c.solicitacoes.forEach(function(x){ if(x.valor==null || x.pago || ["APROVADO", "RECEBIDO"].indexOf(x.status)<0) return; var m = porId(c.materiais, x.materialId);
    out.push({origem:"estoque", id:x.id, parteId:null, descricao:(m ? m.material : "Material")+" ("+x.quantidade+")", fornecedor:x.fornecedorId ? nomeDe(c.fornecedores, x.fornecedorId, "") : (m ? m.fornecedor : ""), valor:x.valor, vencimento:x.vencimento, forma:x.formaPagamento, cnpj:null, conta:"", compradoEm:x.dataCompra, vencido:!!x.vencimento && x.vencimento<h, enviada:false}); });
  return out.sort(function(x, y){ return (x.vencimento||"9999").localeCompare(y.vencimento||"9999"); });
}

// ---------- leituras: estoque de materiais ----------
function saldoMaterial(m){ return m.estoqueAtual-m.estoqueMinimo; }
// Crítico: abaixo do mínimo · Atenção: até atencaoPct% do mínimo · OK: acima
function statusMaterial(m, cfg){ var pct = (cfg && cfg.atencaoPct) || 130; if(m.estoqueAtual<m.estoqueMinimo) return "CRITICO"; if(m.estoqueAtual<=m.estoqueMinimo*pct/100) return "ATENCAO"; return "OK"; }
var solicitacoesDoMaterial = function(s, id){ return s.ce.solicitacoes.filter(function(x){ return mesmoId(x.materialId, id); }); };

// ---------- ANDAMENTO DA COMPRA (Nickolas, 16/11/2026) ----------
// O cartão do estoque mostra a situação do ESTOQUE (Crítico/Atenção/OK, pelo saldo e mínimo) e, ao lado, o ANDAMENTO da compra.
// O andamento NÃO é guardado no material: é lido sempre da compra ligada (pedido de Compras com item materialId, ou a solicitação antiga do estoque, s.ce.solicitacoes). Assim não tem como divergir.
// As etapas só agrupam os status que já existem em Compras (STATUS_PEDIDO); a tela de Compras continua mostrando o status completo.
var ANDAMENTOS = ["SOLICITADO", "COTACAO", "APROVACAO", "ANALISE", "A_COMPRAR", "ENTREGA", "RECEBIDO"];   // ANALISE = etapa 2, Análise financeira (18/11/2026)
var ROTULO_ANDAMENTO = {SOLICITADO:"Solicitado", COTACAO:"Em cotação", APROVACAO:"Aguardando aprovação", ANALISE:"Análise financeira", A_COMPRAR:"Liberado · a comprar", ENTREGA:"Aguardando entrega", RECEBIDO:"Recebido"};
var ANDAMENTO_DO_PEDIDO = {NAO_VERIFICADA:"SOLICITADO", AGUARDANDO:"SOLICITADO", AGUARDANDO_ORCAMENTO:"COTACAO", AGUARDANDO_AUTORIZACAO:"APROVACAO", AGUARDANDO_CNPJ:"ANALISE", AGUARDANDO_FORMA_PAGAMENTO:"ANALISE",
  APROVADA:"ANALISE", LIBERADA:"A_COMPRAR", COMPRADA:"ENTREGA", EM_TRANSITO:"ENTREGA", RECEBIDA_PARCIAL:"ENTREGA", RECEBIDA:"RECEBIDO"};   // ENTREGUE, NEGADA e CANCELADA = compra encerrada
var ANDAMENTO_DA_SOL = {SOLICITADO:"SOLICITADO", SEGURAR:"APROVACAO", APROVADO:"ENTREGA"};   // solicitações antigas do estoque (RECEBIDO e RECUSADO = encerrada)
var ANDAMENTO_DECISAO = ["SOLICITADO", "COTACAO", "APROVACAO", "ANALISE"];   // "Aguardando aprovação" do topo da aba
var SITUACOES_NOTA = ["VERIFICAR", "VERIFICAR_UNIDADE"];   // anotações manuais antigas que não são etapa de compra: continuam como nota pequena no cartão
// todas as compras do material (abertas e encerradas), da mais nova para a mais antiga
// unidade do material ("un", "caixa", "pct"...) → unidade das Compras (UNIDADES); o que não casa vira UNID
function unidadeDoMaterial(u){ var t = norm(u).replace(/[^a-z]/g, ""); if(/^(cx|caixa|caixas)$/.test(t)) return "CX"; if(/^(pct|pc|pacote|pacotes)$/.test(t)) return "PACOTE"; if(/^(rolo|rolos|rl)$/.test(t)) return "ROLO"; if(/^(par|pares)$/.test(t)) return "PAR"; if(/^(kit|kits)$/.test(t)) return "KIT"; return "UNID"; }
function comprasDoMaterial(s, id){
  var out = [];
  s.ce.pedidos.forEach(function(p){
    var its = p.itens.filter(function(i){ return mesmoId(i.materialId, id); }); if(!its.length) return;
    var qtd = its.reduce(function(t, i){ return t+i.quantidade; }, 0), falta = its.reduce(function(t, i){ return t+faltaItem(i); }, 0), et = ANDAMENTO_DO_PEDIDO[p.status]||null;
    out.push({tipo:"pedido", id:p.id, etapa:et, aberta:!!et, status:p.status, rotuloStatus:rotuloStatusDe(p), rotuloEtapa:et ? ROTULO_ANDAMENTO[et] : ROTULO_STATUS[p.status], quantidade:qtd, falta:p.status==="RECEBIDA_PARCIAL" ? falta : 0, em:p.solicitadoEm, doEstoque:!!(p.origem && p.origem.tipo==="estoque")});
  });
  s.ce.solicitacoes.forEach(function(x){ if(!mesmoId(x.materialId, id)) return; var et = ANDAMENTO_DA_SOL[x.status]||null;
    out.push({tipo:"sol", id:x.id, etapa:et, aberta:!!et, status:x.status, rotuloStatus:ROTULO_SOL[x.status], rotuloEtapa:et ? ROTULO_ANDAMENTO[et] : ROTULO_SOL[x.status], quantidade:x.quantidade, falta:0, em:x.solicitadoEm, doEstoque:true}); });
  return out.sort(function(a, b){ return String(b.em).localeCompare(String(a.em)); });
}
// andamento para o selo: a compra aberta mais atrasada no fluxo é a principal; as outras viram "+N" (nenhuma fica escondida: a lista completa está no histórico)
function andamentoMaterial(s, id){
  var todas = comprasDoMaterial(s, id), abertas = todas.filter(function(c){ return c.aberta; }).sort(function(a, b){ return (ANDAMENTOS.indexOf(a.etapa)-ANDAMENTOS.indexOf(b.etapa)) || String(a.em).localeCompare(String(b.em)); });
  var p = abertas[0]||null;
  return {todas:todas, abertas:abertas, principal:p, etapa:p ? p.etapa : null, rotulo:p ? ROTULO_ANDAMENTO[p.etapa]+(p.falta ? " · falta "+p.falta : "") : "Sem compra em andamento", extra:Math.max(0, abertas.length-1)};
}
function materialVisto(s, m){
  var sol = solicitacoesDoMaterial(s, m.id), cat = porId(s.ce.matCategorias, m.categoriaId), and = andamentoMaterial(s, m.id);
  return Object.assign({}, m, {unidade:padronizarUnidade(m.unidade) || m.unidade, fornecedor:padronizarFornecedor(m.fornecedor), status:statusMaterial(m, s.ce.config), rotuloStatus:ROTULO_STATUS_MAT[statusMaterial(m, s.ce.config)], saldo:saldoMaterial(m), rotuloSituacao:ROTULO_SITUACAO[m.situacao], categoriaNome:cat ? cat.nome : "", tipoId:cat ? cat.tipoId : null, solicitacoes:sol,
    andamento:and, nota:SITUACOES_NOTA.indexOf(m.situacao)>=0 ? ROTULO_SITUACAO[m.situacao] : "",
    aguardandoDecisao:and.abertas.some(function(c){ return ANDAMENTO_DECISAO.indexOf(c.etapa)>=0; }), comprasChegando:and.abertas.filter(function(c){ return c.etapa==="ENTREGA"; }).length});
}
var materiaisDoTipo = function(s, tipoId){ var ids = s.ce.matCategorias.filter(function(c){ return c.tipoId===tipoId; }).map(function(c){ return String(c.id); }); return s.ce.materiais.filter(function(m){ return ids.indexOf(String(m.categoriaId))>=0; }); };
// cartões de alerta do topo de uma aba. Parados ficam fora. "Aguardando aprovação" = itens com solicitação ainda sem decisão (o original contava a situação manual, o que deixava a solicitação nova de fora: corrigido)
function alertasDoTipo(s, tipoId){
  var r = {criticosOuZerados:0, atencao:0, comprasChegando:0, aguardandoAprovacao:0};
  materiaisDoTipo(s, tipoId).forEach(function(m){ if(m.parado) return; var v = materialVisto(s, m);
    if(v.status==="CRITICO" || m.estoqueAtual===0) r.criticosOuZerados++; else if(v.status==="ATENCAO") r.atencao++;
    if(v.aguardandoDecisao) r.aguardandoAprovacao++; r.comprasChegando += v.comprasChegando; });
  return r;
}
// filtro "Andamento da compra" (16/11/2026): "SEM" = sem compra aberta · "DECISAO" = alguma compra esperando decisão · etapa (SOLICITADO, COTACAO...) = alguma compra aberta nessa etapa · VERIFICAR/VERIFICAR_UNIDADE = a nota manual antiga
function casaAndamento(v, k){
  var ab = v.andamento.abertas;
  if(k==="SEM") return !ab.length; if(k==="DECISAO") return ab.some(function(c){ return ANDAMENTO_DECISAO.indexOf(c.etapa)>=0; });
  if(ANDAMENTOS.indexOf(k)>=0) return ab.some(function(c){ return c.etapa===k; });
  return v.situacao===k;
}
// tabela da aba: por categoria (na ordem), itens ativos e "Materiais Parados" separados. o = {q, status:"CRITICO"|"ATENCAO"|"OK", situacao}
function agruparPorStatus(s, tipoId, o){
  o = o||{}; var alvo = norm(o.q);
  var filtra = function(v){ if(o.status && v.status!==o.status) return false; if(o.situacao && !casaAndamento(v, o.situacao)) return false; return !alvo || norm([v.material, v.fornecedor, v.observacoes, v.unidade].join(" ")).indexOf(alvo)>=0; };
  return s.ce.matCategorias.filter(function(c){ return c.tipoId===tipoId; }).sort(function(a, b){ return (a.ordem-b.ordem) || (Number(a.id)-Number(b.id)); }).map(function(c){
    var itens = s.ce.materiais.filter(function(m){ return mesmoId(m.categoriaId, c.id); }).sort(function(a, b){ return a.numero-b.numero; }).map(function(m){ return materialVisto(s, m); }).filter(filtra);
    return {categoria:c, ativos:itens.filter(function(i){ return !i.parado; }), parados:itens.filter(function(i){ return i.parado; })};
  });
}
function resumoAba(s, tipoId){
  var r = {tipoId:tipoId, nome:nomeDe(s.ce.config.tipos, tipoId, tipoId), totalItens:0, criticos:0, atencao:0, ok:0, aguardandoAprovacao:0, comprasChegando:0};
  materiaisDoTipo(s, tipoId).forEach(function(m){ r.totalItens++; if(m.parado) return; var v = materialVisto(s, m); if(v.status==="CRITICO") r.criticos++; else if(v.status==="ATENCAO") r.atencao++; else r.ok++; if(v.aguardandoDecisao) r.aguardandoAprovacao++; r.comprasChegando += v.comprasChegando; });
  return r;
}
// Dashboard Geral: totais das abas, aguardando aprovação por responsável, comparação por aba e ranking de consumo do mês por aba
function dashboardGeral(s, mes){
  var tipos = s.ce.config.tipos, porAba = tipos.map(function(t){ return resumoAba(s, t.id); }), resp = {};
  porAba.forEach(function(a, i){ var r = tipos[i].aprovador||"—"; resp[r] = (resp[r]||0)+a.aguardandoAprovacao; });
  var soma = function(k){ return porAba.reduce(function(t, a){ return t+a[k]; }, 0); }, m = mes||hojeSP().slice(0, 7);
  return {mes:m, porAba:porAba, totalItens:soma("totalItens"), criticos:soma("criticos"), atencao:soma("atencao"), aguardandoAprovacao:soma("aguardandoAprovacao"), comprasChegando:soma("comprasChegando"),
    porResponsavel:Object.keys(resp).map(function(k){ return {responsavel:k, aguardandoAprovacao:resp[k]}; }), consumoPorAba:tipos.map(function(t){ return {tipoId:t.id, nome:t.nome, ranking:consumoDoMes(s, t.id, m)}; })};
}
// consumo do mês de uma aba: soma das saídas + quedas na contagem (contado menor que o saldo esperado) com data dentro do mês. Reposição não conta. "Vezes comprado" = compras com data de compra no mês.
// Devolve [{materialId, material, categoria, consumoMes, vezesComprado}] do maior para o menor (só quem consumiu); top = quantos (padrão config.topConsumo; 0 = todos)
function consumoDoMes(s, tipoId, mes, top){
  var m = mes||hojeSP().slice(0, 7), de = m+"-01", ate = ultimoDiaDoMes(m), c = s.ce, n = top===undefined ? c.config.topConsumo : top;
  var rk = materiaisDoTipo(s, tipoId).map(function(mat){
    var cons = 0; c.movimentos.forEach(function(mv){ if(!mesmoId(mv.materialId, mat.id) || mv.estornado || mv.data<de || mv.data>ate) return; if((mv.tipo==="saida" || mv.tipo==="contagem") && mv.delta<0) cons += -mv.delta; });
    var vezes = c.solicitacoes.filter(function(x){ return mesmoId(x.materialId, mat.id) && x.dataCompra && x.dataCompra>=de && x.dataCompra<=ate; }).length + c.pedidos.filter(function(p){ return p.itens.some(function(i){ return mesmoId(i.materialId, mat.id); }) && p.compradoEm && diaDe(p.compradoEm)>=de && diaDe(p.compradoEm)<=ate; }).length;
    return {materialId:mat.id, material:mat.material, categoria:nomeDe(c.matCategorias, mat.categoriaId, ""), consumoMes:cons, vezesComprado:vezes};
  }).filter(function(x){ return x.consumoMes>0; }).sort(function(x, y){ return y.consumoMes-x.consumoMes; });
  return n>0 ? rk.slice(0, n) : rk;
}
// movimentos de um material, do mais novo para o mais antigo (com rótulos)
function movimentosDe(s, materialId){ return s.ce.movimentos.filter(function(x){ return mesmoId(x.materialId, materialId); }).sort(function(a, b){ return b.em.localeCompare(a.em) || (Number(b.id)-Number(a.id)); }).map(function(x){ return Object.assign({}, x, {rotuloTipo:ROTULO_MOV[x.tipo]}); }); }
// histórico do item: log de cadastro + movimentos (contagens, entradas, saídas, ajustes), do mais novo para o mais antigo
function historicoMaterial(s, materialId){
  var l = s.ce.logMateriais.filter(function(x){ return mesmoId(x.materialId, materialId); }).map(function(x){ return {tipo:"log", acao:x.acao, em:x.em, por:x.por, texto:x.detalhe||"", id:"log:"+x.id}; });
  var mv = movimentosDe(s, materialId).map(function(x){ return {tipo:"movimento", acao:x.tipo, em:x.em, por:x.quem||x.por, texto:(x.tipo==="contagem" ? "Contagem: "+x.qtd+" (era "+x.saldoAntes+")" : ROTULO_MOV[x.tipo]+": "+(x.delta>0 ? "+" : "")+x.delta+" → saldo "+x.saldoApos)+(x.motivo ? " · "+x.motivo : "")+(x.estornado ? " · estornado" : ""), id:"mov:"+x.id}; });
  return l.concat(mv).sort(function(a, b){ return b.em.localeCompare(a.em); });
}
// solicitações de compra de estoque. o = {status, materialId, tipoId}
function listarSolicitacoes(s, o){
  o = o||{}; return s.ce.solicitacoes.filter(function(x){ if(o.status && x.status!==o.status) return false; if(o.materialId && !mesmoId(x.materialId, o.materialId)) return false; if(o.tipoId){ var m = porId(s.ce.materiais, x.materialId), c = m && porId(s.ce.matCategorias, m.categoriaId); if(!c || c.tipoId!==o.tipoId) return false; } return true; })
    .sort(function(a, b){ return b.solicitadoEm.localeCompare(a.solicitadoEm) || (Number(b.id)-Number(a.id)); }).map(function(x){ var m = porId(s.ce.materiais, x.materialId); return Object.assign({}, x, {rotuloStatus:ROTULO_SOL[x.status], material:m ? m.material : "(material excluído)", unidade:m ? m.unidade : ""}); });
}
// próxima contagem prevista: o próximo dia de config.diasContagem a partir de hoje (inclui hoje)
function proximaContagem(cfg, hoje){ var h = hoje||hojeSP(), dias = cfg.diasContagem||[]; if(!dias.length) return null; for(var i=0; i<8; i++){ var d = somaDias(h, i), w = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7)-1, +d.slice(8, 10))).getUTCDay(); if(dias.indexOf(w)>=0) return d; } return null; }
// itens para o relatório "o que comprar": críticos/zerados e atenção, sem os parados e sem os já solicitados/aguardando entrega
function listaParaComprar(s, tipoId){
  return (tipoId ? materiaisDoTipo(s, tipoId) : s.ce.materiais).filter(function(m){ return !m.parado; }).map(function(m){ return materialVisto(s, m); }).filter(function(v){ return (v.status==="CRITICO" || v.status==="ATENCAO") && !v.andamento.abertas.length; })   // sem nenhuma compra aberta (pedido de Compras ou solicitação antiga)
    .sort(function(a, b){ return (a.status===b.status ? 0 : a.status==="CRITICO" ? -1 : 1) || (a.saldo-b.saldo); });
}

// ---------- ações ----------
// movimenta o estoque de um material. tipo: contagem (qtd = valor contado) | entrada | saida (qtd > 0) | ajuste (qtd com sinal, diferente de 0). o = {data, agora, por, quem, motivo, ref}. Devolve {erro} ou {mov}
function movimenta(ce, m, tipo, qtd, o){
  var cfg = ce.config, antes = m.estoqueAtual, delta = tipo==="contagem" ? qtd-antes : tipo==="saida" ? -qtd : qtd, depois = antes+delta;
  if(depois<0 && !cfg.permitirSaldoNegativo) return {erro:"Saldo insuficiente: há "+antes+" e a saída é de "+qtd+"."};
  m.estoqueAtual = depois; m.atualizadoEm = o.agora; if(tipo==="contagem") m.ultimaContagem = o.data;
  var mv = {id:proximoId(ce), materialId:m.id, tipo:tipo, qtd:qtd, delta:delta, saldoAntes:antes, saldoApos:depois, data:o.data, em:o.agora, por:o.por, quem:trim(o.quem)||o.por, motivo:trim(o.motivo), ref:o.ref||null, estornado:false};
  ce.movimentos.push(mv); return {mov:mv};
}
// ESTOQUE NO MOMENTO DA SOLICITAÇÃO (Nickolas, 17/11/2026): o que o estoque era quando a compra foi pedida, ao lado do que é hoje. Calculado do histórico, sem campo novo (vale também para as solicitações antigas):
// saldo no momento = saldo ANTES da primeira movimentação depois da solicitação (cada movimentação guarda saldoAntes); sem movimentação depois, é o saldo de hoje.
// mínimo no momento = o valor ANTIGO da primeira edição do estoque mínimo depois da solicitação (a linha do tempo do material guarda "Estoque mínimo: antes → depois"); sem edição depois, é o de hoje.
function estoqueDaSolicitacao(s, sol){
  var m = porId(s.ce.materiais, sol.materialId); if(!m) return null; var T = String(sol.solicitadoEm || "");
  var mv = s.ce.movimentos.filter(function(x){ return mesmoId(x.materialId, m.id) && !x.estornado && String(x.em)>T; }).sort(function(a, b){ return String(a.em).localeCompare(String(b.em)) || (Number(a.id)-Number(b.id)); })[0];
  var ed = s.ce.logMateriais.filter(function(l){ return mesmoId(l.materialId, m.id) && l.acao==="EDITADO" && String(l.em)>T && /Estoque mínimo: "/.test(l.detalhe || ""); }).sort(function(a, b){ return String(a.em).localeCompare(String(b.em)) || (Number(a.id)-Number(b.id)); })[0];
  var minAntes = ed ? /Estoque mínimo: "([^"]*)"/.exec(ed.detalhe) : null;
  return {material:m.material, unidade:padronizarUnidade(m.unidade), saldoMomento:mv ? mv.saldoAntes : m.estoqueAtual, minimoMomento:minAntes && minAntes[1]!=="—" && !isNaN(Number(minAntes[1])) ? Number(minAntes[1]) : m.estoqueMinimo,
    quantidade:sol.quantidade, origem:"Estoque de material", em:sol.solicitadoEm, por:sol.solicitadoPor, saldoAtual:m.estoqueAtual, minimoAtual:m.estoqueMinimo};
}
function logMat(ce, m, acao, detalhe, por, agora){ ce.logMateriais.push({id:proximoId(ce), materialId:m.id, numero:m.numero, material:m.material, acao:acao, detalhe:detalhe||"", por:por, em:agora}); }
// entrada automática ao receber (pedido ou solicitação). Devolve {erro} ou {mov}
function entradaDeRecebimento(ce, m, qtd, dia, por, agora, ref, custoUnit){
  if(!(qtd>0)) return {erro:"Informe a quantidade que entrou no estoque."}; var r = movimenta(ce, m, "entrada", qtd, {data:dia, agora:agora, por:por, motivo:"Recebimento de compra", ref:ref}); if(r.erro) return r;
  if(custoUnit!=null) m.ultimoCusto = r2(custoUnit); return {mov:r.mov};
}
var NUMS_CONFIG = {limiteAutorizacao:0, autorizacoesNecessarias:1, orcFaixa1Min:0, orcFaixa2Min:0, slaHoras:0, parcelasMax:1, motivoMax:20, paginaPedidos:1, atencaoPct:100, topConsumo:1};
var CAMPOS_PEDIDO = ["titulo", "link", "observacao", "urgencia", "tipoEntrega", "setorId", "categoriaId", "fornecedorId", "fornecedorNome", "valorEstimado", "vencimento", "previsaoEntrega", "prazoPagamentoDias", "condicoesTxt", "numeroFornecedor", "cnpjId", "cnpjOutro"];
var DECIDE_MSG = "Só quem tem a autorização \"Aprovar, reprovar e liberar para compra\" pode fazer isso.";
var EFETUA_MSG = "Só quem tem a autorização \"Efetuar compras liberadas\" pode efetuar a compra.";

function ceReduz(s, a){
  var ce = clone(s.ce), cfg = ce.config, por = a.por||"—", agora = a.agora||agoraSP(), hoje = diaDe(agora);
  var recusa = function(t){ return {patch:{}, msg:t}; }, ok = function(msg){ logaAndamento(); return {patch:{ce:ce}, msg:msg}; };
  var ped = function(){ return porId(ce.pedidos, a.id); }, mat = function(id){ return porId(ce.materiais, id!=null ? id : a.id); }, sol = function(){ return porId(ce.solicitacoes, a.id); };
  // HISTÓRICO DO MATERIAL (16/11/2026): toda mudança de status de uma compra ligada a um material (por qualquer tela) e todo recebimento entram na linha do tempo do material.
  // Compara com o estado de antes desta ação; não muda nada na compra nem no saldo (a entrada no estoque continua só no "Registrar recebimento").
  var antes = {}, solAntes = {};
  (s.ce.pedidos||[]).forEach(function(p){ antes[p.id] = {st:p.status, rec:(p.recebimentos||[]).length}; });
  (s.ce.solicitacoes||[]).forEach(function(x){ solAntes[x.id] = x.status; });
  var logaAndamento = function(){
    ce.pedidos.forEach(function(p){
      var b = antes[p.id]; if(!b) return;   // compra nova: quem cria registra
      var recebeu = (p.recebimentos||[]).length>b.rec; if(b.st===p.status && !recebeu) return;
      var ids = []; p.itens.forEach(function(i){ if(i.materialId!=null && !ids.some(function(z){ return mesmoId(z, i.materialId); })) ids.push(i.materialId); });
      ids.forEach(function(id){
        var m = porId(ce.materiais, id); if(!m) return;
        var its = p.itens.filter(function(i){ return mesmoId(i.materialId, id); }), falta = its.reduce(function(t, i){ return t+faltaItem(i); }, 0), et = ANDAMENTO_DO_PEDIDO[p.status];
        if(recebeu){
          var ult = p.recebimentos[p.recebimentos.length-1], q = (ult.itens||[]).filter(function(x){ return its.some(function(i){ return mesmoId(i.id, x.itemId); }); }).reduce(function(t, x){ return t+x.qtd; }, 0);
          logMat(ce, m, "RECEBIMENTO", "Compra #"+p.id+": recebido "+q+(falta ? " · ainda falta "+falta : " · recebimento completo"), por, agora);
        } else logMat(ce, m, "ANDAMENTO", "Compra #"+p.id+": "+ROTULO_STATUS[b.st]+" → "+ROTULO_STATUS[p.status]+(et ? " ("+ROTULO_ANDAMENTO[et]+")" : " (compra encerrada)"), por, agora);
      });
    });
    ce.solicitacoes.forEach(function(x){ var b = solAntes[x.id]; if(b===undefined || b===x.status) return; var m = porId(ce.materiais, x.materialId); if(!m) return;
      logMat(ce, m, x.status==="RECEBIDO" ? "RECEBIMENTO" : "ANDAMENTO", "Pedido de material #"+x.id+": "+ROTULO_SOL[b]+" → "+ROTULO_SOL[x.status], por, agora); });
  };
  var emUso = function(txt){ return recusa(txt); };
  // data opcional (YYYY-MM-DD): vazio → padrão; inválida → undefined
  var dataOu = function(v, padrao){ if(vazio(v)) return padrao; return ehDia(trim(v)) ? trim(v) : undefined; };
  var fornNome = function(id, txt){ return id!=null && id!=="" ? nomeDe(ce.fornecedores, id, padronizarFornecedor(txt)) : padronizarFornecedor(txt); };
  var nomeRepetido = function(lista, nome, exceto){ return lista.some(function(x){ return !mesmoId(x.id, exceto) && norm(x.nome)===norm(nome); }); };
  var setaTexto = function(o, k){ if(a[k]!==undefined){ o[k] = trim(a[k]); } };
  // próximo status depois que o financeiro aprova/autoriza: sem CNPJ pagador pede o CNPJ; com CNPJ vai direto para APROVADA (ou pede a conta, se config.pularFormaPagamento for falso)
  // 18/11/2026: aprovar SEMPRE leva à etapa 2 (Análise financeira, status APROVADA). CNPJ e forma de pagamento são decididos lá (não há mais o passo AGUARDANDO_CNPJ; pedidos antigos nele continuam e também liberam pela análise)
  var statusDepoisDeAprovar = function(){ return "APROVADA"; };
  var textoDepois = function(){ return "aprovado, segue para a análise financeira."; };
  // aprovação com limite de autorização: usada em "aprovar" e "ajustar_orcamento"
  var aprovaOuTrava = function(p, sujeito){
    if(!p.respondidoEm) p.respondidoEm = agora;
    if(p.valorEstimado>=cfg.limiteAutorizacao && !a.podeAutorizar){ p.status = "AGUARDANDO_AUTORIZACAO"; evento(p, por, sujeito+" enviado para autorização (acima de "+formatarReais(cfg.limiteAutorizacao)+")", agora); return "enviado para autorização (acima de "+formatarReais(cfg.limiteAutorizacao)+")."; }
    p.status = statusDepoisDeAprovar(p); p.limiteAprovado = totalDaCompra(p)>0 ? r2(totalDaCompra(p)) : null; p.aprovadoPor = por; p.aprovadoEm = agora; if(a.podeAutorizar && p.autorizadoPor.indexOf(por)<0) p.autorizadoPor.push(por); evento(p, por, sujeito+" aprovado por "+por, agora); return textoDepois(p.status);
  };
  // DECISÃO FINANCEIRA (etapa 2, 18/11/2026): CNPJ pagador + forma escolhida e condições, guardadas no PLANO DE PAGAMENTO (uma parte por forma; dividir entre formas continua valendo).
  // a.cnpjId/a.cnpjOutro e a.plano (opcionais: sem eles vale o que já está no pedido). exigir = true confere tudo (para liberar); false só guarda (salvar análise).
  // Não marca nada como pago, não dá baixa, não recebe e não mexe no estoque. Devolve {erro} ou {resumo}
  var aplicaDecisao = function(p, exigir){
    var cid = a.cnpjId!==undefined ? (a.cnpjId||null) : p.cnpjId, cout = a.cnpjOutro!==undefined ? trim(a.cnpjOutro) : (p.cnpjOutro||"");
    if(cid && !cnpjIdValido(cid)) return {erro:"CNPJ pagador desconhecido."}; if(cid==="outro" && !cout) return {erro:"Digite qual é o outro CNPJ pagador."};
    var plano = p.plano; if(a.plano){ var lq = lePlano(a.plano, p.plano); if(lq.erro) return {erro:lq.erro}; plano = lq.plano; }
    var disp = p.formasDisp && p.formasDisp.opcoes ? Object.keys(p.formasDisp.opcoes) : [], semNF = !!(p.formasDisp && p.formasDisp.semNF);
    // etapa 3 (26/11/2026): forma(s) de pagamento que o financeiro quer + sugestão de negociação ("cartão em até 3x", "3 boletos"). O plano real (valores, vencimentos) é feito na compra efetuada
    var formas = a.formas!==undefined ? (Array.isArray(a.formas) ? a.formas : []).filter(function(x, k, l){ return l.indexOf(x)===k; }) : (p.formasPag||[]).slice();
    var sug = a.sugestao!==undefined ? trim(a.sugestao) : (p.sugestaoPag||""); if(sug.length>cfg.motivoMax) return {erro:"A sugestão de negociação passou de "+cfg.motivoMax+" caracteres."};
    for(var fi = 0; fi<formas.length; fi++){
      if(FORMAS_DISP.indexOf(formas[fi])<0) return {erro:"Forma de pagamento desconhecida."};
      if(disp.length && disp.indexOf(formas[fi])<0) return {erro:"A forma "+ROTULO_FORMA_DISP[formas[fi]]+" não está entre as que o fornecedor aceita ("+disp.map(function(k){ return ROTULO_FORMA_DISP[k]; }).join(", ")+")."};
      if(semNF && FORMAS_SEM_NF.indexOf(formas[fi])<0) return {erro:"Compra sem NF: só Dinheiro ou Pix REV."};
    }
    for(var i = 0; i<plano.length; i++){
      var fz = plano[i].forma;
      if(disp.length && disp.indexOf(fz)<0) return {erro:"A forma "+(ROTULO_FORMA_DISP[fz]||ROTULO_FORMA_PLANO[fz]||fz)+" não está entre as que o fornecedor aceita ("+disp.map(function(k){ return ROTULO_FORMA_DISP[k]; }).join(", ")+")."};
      if(semNF && FORMAS_SEM_NF.indexOf(fz)<0) return {erro:"Compra sem NF: só Dinheiro ou Pix REV."};
      if(exigir && fz==="cartao" && plano[i].juros==null) return {erro:"Cartão (parte "+(i+1)+"): diga se tem juros."};
      if(exigir && fz==="cartao" && plano[i].juros===true && !trim(plano[i].taxa)) return {erro:"Cartão com juros (parte "+(i+1)+"): informe a taxa ou a condição."};
    }
    if(exigir){
      if(!cid) return {erro:"Escolha o CNPJ pagador."};
      if(!formas.length && !plano.length) return {erro:"Escolha a forma de pagamento."};
      if(!formas.length){ var sq = planoSituacao(Object.assign({}, p, {plano:plano}), cfg); if(!sq.fecha) return {erro:"O pagamento precisa fechar com o total antes de liberar: "+sq.aviso}; }
    }
    var mud = []; if(cid!==p.cnpjId || cout!==(p.cnpjOutro||"")) mud.push("CNPJ: "+(p.cnpj||"Não informado")+" → "+(rotuloCnpj(cid, cout, cfg)||"Não informado"));
    if(JSON.stringify(plano)!==JSON.stringify(p.plano)) mud.push("pagamento: "+resumoPlano(p.plano)+" → "+resumoPlano(plano));
    if(JSON.stringify(formas)!==JSON.stringify(p.formasPag||[])) mud.push("forma de pagamento: "+(nomesFormasDisp(p.formasPag)||"Não informado")+" → "+(nomesFormasDisp(formas)||"Não informado"));
    if(sug!==(p.sugestaoPag||"")) mud.push("sugestão de negociação: "+(sug||"Não informado"));
    p.formasPag = formas; p.sugestaoPag = sug;
    p.cnpjId = cid; p.cnpjOutro = cout; p.cnpj = rotuloCnpj(cid, cout, cfg) || null; p.plano = plano;
    return {mudou:mud};
  };
  var nomesFormasDisp = function(l){ return (l||[]).map(function(k){ return ROTULO_FORMA_DISP[k]||k; }).join(" + "); };
  var resumoPlano = function(pl){ return (pl||[]).length ? pl.map(function(x){ return (ROTULO_FORMA_DISP[x.forma]||ROTULO_FORMA_PLANO[x.forma]||x.forma)+" "+formatarReais(x.valor)+(x.parcelas>1 ? " em "+x.parcelas+"x" : "")+(x.vencimento ? " venc. "+formatarDia(x.vencimento) : x.prazo ? " ("+x.prazo+")" : ""); }).join(" + ") : "Não informado"; };
  // libera para compra: decisão financeira completa e conferida. A decisão anterior (se houver) vai para o histórico. Devolve {erro} ou {}
  var liberaPedido = function(p){
    var nota = trim(a.nota); if(nota.length>cfg.motivoMax) return {erro:"A observação passou de "+cfg.motivoMax+" caracteres."};
    var r = aplicaDecisao(p, true); if(r.erro) return r;
    if(p.decisao){ p.decisoesHist = (p.decisoesHist||[]).concat([p.decisao]); }
    var porForma = (p.formasPag||[]).length>0;
    p.decisao = {cnpjId:p.cnpjId, cnpjOutro:p.cnpjOutro||"", cnpj:p.cnpj, formas:porForma ? p.formasPag.slice() : p.plano.map(function(x){ return x.forma; }).filter(function(x, k, l){ return l.indexOf(x)===k; }), sugestao:p.sugestaoPag||"", total:porForma ? (limiteDe(p)!=null ? limiteDe(p) : r2(totalDaCompra(p))) : planoSituacao(p, cfg).soma, plano:clone(p.plano), por:por, porId:a.porId==null ? null : a.porId, em:agora, nota:nota};
    p.status = "LIBERADA"; p.liberacao = {por:por, porId:a.porId==null ? null : a.porId, em:agora, modo:porForma ? "forma" : "plano", nota:nota};
    evento(p, por, "Pagamento definido e liberada para compra por "+por+" — "+p.cnpj+" · "+(porForma ? nomesFormasDisp(p.formasPag)+(p.sugestaoPag ? " ("+p.sugestaoPag+")" : "") : resumoPlano(p.plano))+(nota ? ". Observação: "+nota : ""), agora);
    return {};
  };
  // MUDANÇA DEPOIS DE LIBERAR (18/11/2026): fornecedor, CNPJ, forma de pagamento ou total maior que o aprovado.
  // Liberada e ainda não comprada → volta para a análise financeira (a decisão vai para o histórico). Já comprada → só registra a DIVERGÊNCIA (nada é desfeito).
  // campos = lista do que mudou; motivo obrigatório. Devolve "" ou a mensagem de recusa
  var STATUS_COMPRADA = ["COMPRADA", "EM_TRANSITO", "RECEBIDA_PARCIAL", "RECEBIDA", "ENTREGUE"];
  var depoisDeLiberar = function(p, campos){
    if(!campos.length || !p.decisao) return "";
    if(p.status!=="LIBERADA" && STATUS_COMPRADA.indexOf(p.status)<0) return "";
    var mot = trim(a.motivo); if(!mot) return "A compra já tinha sido liberada: diga o motivo da mudança ("+campos.join(", ")+").";
    if(p.status==="LIBERADA"){
      p.decisoesHist = (p.decisoesHist||[]).concat([Object.assign({}, p.decisao, {substituidaEm:agora, substituidaPor:por, motivo:mot})]); p.decisao = null; p.liberacao = null; p.status = "APROVADA";
      evento(p, por, "Voltou para a análise financeira ("+campos.join(", ")+"). Motivo: "+mot+". A liberação anterior ficou no histórico.", agora);
    } else {
      p.divergencias = (p.divergencias||[]).concat([{em:agora, por:por, campos:campos, motivo:mot}]);
      evento(p, por, "Divergência depois da compra efetuada ("+campos.join(", ")+"). Motivo: "+mot+". Nada foi desfeito: analisar.", agora);
    }
    return "";
  };
  // lê e confere a lista de itens da solicitação. Devolve {itens} ou {erro}
  var leItens = function(lista, classPadrao){
    var out = []; if(!lista || !lista.length) return {erro:"Coloque pelo menos um item na compra."};
    for(var i = 0; i<lista.length; i++){
      var d = lista[i], ct = d.catalogoId ? porId(ce.catalogo, d.catalogoId) : null, rot = trim(d.titulo) ? "\""+trim(d.titulo)+"\"" : "item "+(i+1);
      if(d.catalogoId && !ct) return {erro:"Item do catálogo não encontrado ("+rot+")."}; if(!trim(d.titulo)) return {erro:"Informe o nome do item "+(i+1)+"."};
      if(!vazio(d.quantidade) && (!ehInt(d.quantidade) || num(d.quantidade)<1)) return {erro:"A quantidade de "+rot+" precisa ser um número inteiro de 1 em diante."};
      if(!vazio(d.valorUnitario) && num(d.valorUnitario)<0) return {erro:"O valor de "+rot+" não pode ser negativo."}; if(!vazio(d.valorTotal) && num(d.valorTotal)<0) return {erro:"O valor de "+rot+" não pode ser negativo."};
      var un = trim(d.unidade).toUpperCase() || (ct ? ct.unidade : "UNID"); if(UNIDADES.indexOf(un)<0) return {erro:"Unidade desconhecida em "+rot+"."};
      var cl = d.classificacao || (ct && ct.classificacao) || classPadrao; if(!cl) return {erro:"Escolha a classificação de "+rot+" (material, consumo, patrimônio ou serviço)."}; if(!classif(cfg, cl)) return {erro:"Classificação desconhecida em "+rot+"."};
      if(d.materialId && !mat(d.materialId)) return {erro:"Material do estoque não encontrado ("+rot+")."}; if(!vazio(d.fatorEntrada) && (!ehInt(d.fatorEntrada) || num(d.fatorEntrada)<1)) return {erro:"O fator de entrada de "+rot+" precisa ser um inteiro de 1 em diante."};
      out.push(novoItem(ce, Object.assign({}, d, {id:undefined, unidade:un, classificacao:cl, quantidade:vazio(d.quantidade) ? 1 : d.quantidade, qtdRecebida:0})));
    }
    return {itens:out};
  };
  // lê e confere as partes do plano de pagamento (mantém "pago" das partes que já existiam, pelo id). Devolve {plano} ou {erro}
  var lePlano = function(lista, antigo){
    var out = []; for(var i = 0; i<(lista||[]).length; i++){
      var x = lista[i], v = num(x.valor); if(FORMAS_PLANO.indexOf(x.forma)<0) return {erro:"Escolha a forma da parte "+(i+1)+" do pagamento."}; if(!(v>0)) return {erro:"Informe o valor da parte "+(i+1)+" do pagamento."};
      // vencimento exato OU prazo combinado (ex.: "30 dias após a emissão da nota"), 18/11/2026
      var venc = trim(x.vencimento), prz = trim(x.prazo); if(venc && !ehDia(venc)) return {erro:"Vencimento inválido na parte "+(i+1)+"."}; if(!venc && !prz) return {erro:"Informe o vencimento ou o prazo da parte "+(i+1)+" (ex.: 30 dias após a nota)."};
      var par = vazio(x.parcelas) ? null : Math.round(num(x.parcelas)); if(par!=null && x.forma!=="cartao" && x.forma!=="boleto") return {erro:"Parcelas só valem no cartão e no boleto (parte "+(i+1)+")."}; if(par!=null && (par<1 || par>cfg.parcelasMax)) return {erro:"Parcelas de 1 a "+cfg.parcelasMax+" (parte "+(i+1)+")."};
      var ant = x.id!=null ? (antigo||[]).find(function(y){ return mesmoId(y.id, x.id); }) : null;
      var ju = x.forma==="cartao" ? (x.juros===true || x.juros==="sim" ? true : x.juros===false || x.juros==="nao" ? false : null) : null;
      out.push({id:ant ? ant.id : proximoId(ce), forma:x.forma, valor:r2(v), vencimento:venc, prazo:prz, parcelas:x.forma==="cartao" ? (par||1) : x.forma==="boleto" ? par : null, juros:ju, taxa:ju ? trim(x.taxa) : "", obs:trim(x.obs), pago:ant ? ant.pago : false, pagoEm:ant ? ant.pagoEm : null});
    }
    return {plano:out};
  };
  // fecha a reanálise: "aprovada" = o novo valor vira o limite (e o total da decisão); "mantida" = limite antigo. Sempre volta para Liberada e vai para o histórico
  var fechaReanalise = function(p, res){ var ra = p.reanalise; if(res==="aprovada"){ p.limiteAprovado = ra.valorNovo; if(p.decisao) p.decisao.total = ra.valorNovo; }
    p.reanalisesHist = (p.reanalisesHist||[]).concat([Object.assign({}, ra, {resultado:res, fechadaEm:agora})]); p.reanalise = null; p.status = "LIBERADA"; };
  // o plano novo só muda VALORES? (mesmas partes, mesma forma, vencimento, prazo, parcelas e juros; parte paga sem mudança). Devolve "" ou o motivo da recusa
  var soValores = function(antigo, novo){
    if((antigo||[]).length!==novo.length || !novo.length) return "O plano foi definido pelo financeiro: só os valores das partes podem ser ajustados ao valor final.";
    for(var i = 0; i<novo.length; i++){ var x = antigo[i], y = novo[i];
      if(!mesmoId(x.id, y.id) || x.forma!==y.forma || (x.vencimento||"")!==(y.vencimento||"") || (x.prazo||"")!==(y.prazo||"") || (x.parcelas||null)!==(y.parcelas||null) || (x.juros==null ? null : x.juros)!==(y.juros==null ? null : y.juros) || (x.taxa||"")!==(y.taxa||"")) return "O plano foi definido pelo financeiro: só os valores das partes podem ser ajustados ao valor final (forma, vencimento, parcelas e juros ficam iguais).";
      if(x.pago && r2(x.valor)!==r2(y.valor)) return "A parte "+(i+1)+" já está paga: o valor dela não muda. Peça o ajuste ao financeiro.";
      if(r2(y.valor)>r2(x.valor)+0.005) return "Ajuste ao valor final só reduz valores: a parte "+(i+1)+" aumentou.";
    }
    return "";
  };
  // dados do transporte: {t} (null = nada informado) ou {erro}
  var leTransporte = function(x){
    var modo = trim(x.modoEntrega); if(!modo) return {t:null}; if(MODOS_TRANSPORTE.indexOf(modo)<0) return {erro:"Escolha como o material chega."};
    var resp = trim(x.responsavel), prev = trim(x.previsaoChegada), obs = trim(x.obsTransporte);
    if(modo==="outro" && !resp) return {erro:"Identifique o outro responsável pela entrega ou retirada."}; if(prev && !ehDia(prev)) return {erro:"Previsão de chegada inválida."}; if(obs.length>cfg.motivoMax) return {erro:"A observação passou de "+cfg.motivoMax+" caracteres."};
    return {t:{modo:modo, responsavel:resp, previsao:prev||null, obs:obs}};
  };
  var avisoPlano = function(p){ var si = planoSituacao(p, cfg); return p.plano.length && !si.fecha ? " Atenção: o plano de pagamento não fecha com o total ("+si.aviso+")" : ""; };

  switch(a.op){
    // ---------------- configuração e cadastros ----------------
    case "config_set": {
      var kk = Object.keys(NUMS_CONFIG);
      for(var i = 0; i<kk.length; i++){ var k = kk[i]; if(a[k]===undefined) continue; var v = num(a[k]); if(!isFinite(v) || v<NUMS_CONFIG[k]) return recusa("Valor inválido em "+k+" (mínimo "+NUMS_CONFIG[k]+")."); cfg[k] = k==="limiteAutorizacao" || k.indexOf("orcFaixa")===0 ? r2(v) : Math.round(v); }
      if(a.toleranciaPlano!==undefined){ var tl = num(a.toleranciaPlano); if(tl<0) return recusa("A tolerância não pode ser negativa."); cfg.toleranciaPlano = r2(tl); }
      if(cfg.orcFaixa2Min<cfg.orcFaixa1Min) return recusa("A segunda faixa de orçamento não pode ser menor que a primeira.");
      ["entradaAoReceber", "bloquearContagemRetroativa", "permitirSaldoNegativo", "pularFormaPagamento"].forEach(function(b){ if(a[b]!==undefined) cfg[b] = !!a[b]; });
      if(a.retiradaPor!==undefined) cfg.retiradaPor = trim(a.retiradaPor);
      if(a.opcaoSemNota!==undefined){ if(!trim(a.opcaoSemNota)) return recusa("Informe o texto da opção sem nota fiscal."); cfg.opcaoSemNota = trim(a.opcaoSemNota); }
      if(a.aprovadores!==undefined) cfg.aprovadores = (a.aprovadores||[]).filter(function(x){ return !vazio(x); }).map(function(x){ return isFinite(Number(x)) ? Number(x) : x; });
      if(a.diasContagem!==undefined){ var dc = (a.diasContagem||[]).map(Number).filter(function(d){ return d>=0 && d<=6 && d===Math.floor(d); }); cfg.diasContagem = dc.filter(function(d, j){ return dc.indexOf(d)===j; }).sort(); }
      if(a.classificacoes!==undefined){
        var cl = (a.classificacoes||[]).map(function(c){ return {id:trim(c.id)||norm(c.nome).replace(/[^a-z0-9]+/g, "_"), nome:trim(c.nome), entraEstoque:!!c.entraEstoque}; });
        if(!cl.length || cl.some(function(c){ return !c.nome || !c.id; })) return recusa("Cada classificação precisa de nome."); if(cl.some(function(c, j){ return cl.findIndex(function(u){ return u.id===c.id; })!==j; })) return recusa("Duas classificações com o mesmo nome.");
        var usada = cfg.classificacoes.filter(function(c){ return !cl.some(function(u){ return u.id===c.id; }) && (ce.catalogo.some(function(x){ return x.classificacao===c.id; }) || ce.pedidos.some(function(p){ return p.itens.some(function(it){ return it.classificacao===c.id; }); })); });
        if(usada.length) return recusa("A classificação \""+usada[0].nome+"\" está em uso: não dá para remover."); cfg.classificacoes = cl;
      }
      if(a.tipos!==undefined){
        var tp = (a.tipos||[]).map(function(t){ return {id:trim(t.id)||norm(t.nome).replace(/[^a-z0-9]+/g, "_"), nome:trim(t.nome), aprovador:trim(t.aprovador)}; });
        if(!tp.length || tp.some(function(t){ return !t.nome || !t.id; })) return recusa("Cada aba precisa de nome."); if(tp.some(function(t, j){ return tp.findIndex(function(u){ return u.id===t.id; })!==j; })) return recusa("Duas abas com o mesmo nome.");
        var emUsoTipo = cfg.tipos.filter(function(t){ return !tp.some(function(u){ return u.id===t.id; }) && ce.matCategorias.some(function(c){ return c.tipoId===t.id; }); }); if(emUsoTipo.length) return recusa("A aba \""+emUsoTipo[0].nome+"\" tem categorias: esvazie antes de remover.");
        cfg.tipos = tp;
      }
      return ok("Configuração salva.");
    }
    case "regras_set": ce.regras = String(a.texto==null ? "" : a.texto); return ok("Regras salvas.");
    case "acesso_set": {   // papel de uma pessoa/perfil. setor "compras": papel (null/"" remove) · setor "estoque": papeis [CONTAGEM,COMPRA,APROVACAO] ([] remove). Quem aprova compras vem de autorizacoes.js / config.aprovadores
      var q = trim(a.quem); if(!q) return recusa("Escolha a pessoa.");
      if(a.setor==="compras"){ if(!a.papel){ delete ce.acessos.compras[q]; return ok("Acesso removido."); } if(PAPEIS_COMPRAS.indexOf(a.papel)<0) return recusa("Papel desconhecido."); ce.acessos.compras[q] = a.papel; return ok("Papel de "+q+": "+ROTULO_PAPEL[a.papel]+"."); }
      if(a.setor==="estoque"){ var ps = (a.papeis||[]).filter(function(c){ return CAPS_ESTOQUE.indexOf(c)>=0; }); if(!ps.length){ delete ce.acessos.estoque[q]; return ok("Acesso removido."); } ce.acessos.estoque[q] = ps; return ok("Acesso de "+q+" salvo."); }
      return recusa("Escolha Compras ou Estoque.");
    }
    case "forn_add": case "forn_set": {
      var novo = a.op==="forn_add", f = novo ? null : porId(ce.fornecedores, a.id); if(!novo && !f) return recusa("Fornecedor não encontrado.");
      var nm = padronizarFornecedor(novo || a.nome!==undefined ? a.nome : f.nome); if(!nm) return recusa("Informe o nome do fornecedor."); if(nomeRepetido(ce.fornecedores, nm, novo ? null : f.id)) return recusa("Já existe um fornecedor com esse nome.");
      if(novo){ f = {id:proximoId(ce, a), nome:nm, documento:"", telefone:"", email:"", contato:"", observacao:"", ativo:true}; ce.fornecedores.push(f); } f.nome = nm;
      ["documento", "telefone", "email", "contato", "observacao"].forEach(function(k){ setaTexto(f, k); }); if(a.ativo!==undefined) f.ativo = !!a.ativo;
      return ok(novo ? nm+" cadastrado." : "Fornecedor atualizado.");
    }
    case "forn_del": {
      var fd = porId(ce.fornecedores, a.id); if(!fd) return recusa("Fornecedor não encontrado.");
      if((ce.precos||[]).some(function(x){ return mesmoId(x.fornecedorId, fd.id); })) return emUso("Fornecedor com produtos na Tabela de preços: marque como inativo em vez de excluir.");
      if(ce.pedidos.some(function(p){ return mesmoId(p.fornecedorId, fd.id); }) || ce.solicitacoes.some(function(x){ return mesmoId(x.fornecedorId, fd.id); }) || ce.materiais.some(function(m){ return mesmoId(m.fornecedorId, fd.id); })) return emUso("Fornecedor em uso: marque como inativo em vez de excluir.");
      ce.fornecedores = ce.fornecedores.filter(function(x){ return x!==fd; }); return ok("Fornecedor removido.");
    }
    case "setor_add": case "setor_set": case "cat_add": case "cat_set": {   // setor (com cor) e categoria do módulo de compras
      var ehSetor = a.op.indexOf("setor")===0, lista = ehSetor ? ce.setores : ce.categorias, novoS = a.op.slice(-3)==="add", it = novoS ? null : porId(lista, a.id); if(!novoS && !it) return recusa((ehSetor ? "Setor" : "Categoria")+" não encontrado.");
      var ns = trim(novoS || a.nome!==undefined ? a.nome : it.nome); if(!ns) return recusa("Informe o nome."); if(nomeRepetido(lista, ns, novoS ? null : it.id)) return recusa("Já existe com esse nome.");
      if(novoS){ it = {id:proximoId(ce, a), nome:ns, ordem:lista.length}; if(ehSetor) it.cor = null; lista.push(it); } it.nome = ns; if(a.ordem!==undefined) it.ordem = Math.round(num(a.ordem)); if(ehSetor && a.cor!==undefined) it.cor = trim(a.cor)||null;
      return ok(novoS ? ns+" criado." : "Salvo.");
    }
    // STATUS COMPRADOR (30/11/2026, Nickolas): marcação MANUAL do comprador em cada material (nome e cor livres). Não mexe em compra, saldo, mínimo, situação, movimentos nem avisos.
    // stc_add / stc_set {nome, cor, ativo}; stc_del só sem uso (em uso: desativar); mat_stc {id, statusId|null}: só status ativo (null = Sem status)
    case "stc_add": case "stc_set": {
      var lstc = ce.statusComprador = ce.statusComprador || [], novoT = a.op==="stc_add", itT = novoT ? null : porId(lstc, a.id); if(!novoT && !itT) return recusa("Status não encontrado.");
      var nt = trim(novoT || a.nome!==undefined ? a.nome : itT.nome); if(!nt) return recusa("Informe o nome do status."); if(nomeRepetido(lstc, nt, novoT ? null : itT.id)) return recusa("Já existe um status com esse nome.");
      var corT = a.cor!==undefined ? trim(a.cor) : (itT ? itT.cor : ""); if(corT && !/^#[0-9a-f]{6}$/i.test(corT)) return recusa("Cor inválida."); if(!corT) return recusa("Escolha a cor do status.");
      if(novoT){ itT = {id:proximoId(ce, a), nome:nt, cor:corT, ativo:true}; lstc.push(itT); }
      itT.nome = nt; itT.cor = corT; if(a.ativo!==undefined) itT.ativo = !!a.ativo;
      return ok(novoT ? "Status "+nt+" criado." : "Status salvo.");
    }
    case "stc_del": {
      var lsd = ce.statusComprador || [], xt = porId(lsd, a.id); if(!xt) return recusa("Status não encontrado.");
      var usoT = ce.materiais.filter(function(m){ return mesmoId(m.statusCompradorId, xt.id); }).length; if(usoT) return emUso("Status em uso em "+usoT+(usoT===1 ? " material" : " materiais")+": desative em vez de excluir.");
      ce.statusComprador = lsd.filter(function(x){ return x!==xt; }); return ok("Status excluído.");
    }
    case "mat_qtdped": {   // QTD. PEDIDA (30/11/2026): quantidade informada à mão do pedido feito; null limpa. Não mexe em saldo, compra nem entrada
      var mQ = mat(); if(!mQ) return recusa("Material não encontrado.");
      if(a.qtd==null || a.qtd===""){ if(mQ.qtdPedida==null) return ok("Nada mudou."); mQ.qtdPedida = null; return ok("Quantidade pedida limpa."); }
      var qP = num(a.qtd); if(!isFinite(qP) || qP<=0) return recusa("A quantidade pedida precisa ser maior que zero."); mQ.qtdPedida = r2(qP); return ok("Quantidade pedida: "+mQ.qtdPedida+".");
    }
    case "mat_stc": {
      var mT = mat(); if(!mT) return recusa("Material não encontrado.");
      if(a.statusId==null || a.statusId===""){ if(mT.statusCompradorId==null) return ok("Nada mudou."); mT.statusCompradorId = null; return ok("Sem status."); }
      var sT = porId(ce.statusComprador || [], a.statusId); if(!sT) return recusa("Status não encontrado."); if(sT.ativo===false) return recusa("Esse status está desativado.");
      mT.statusCompradorId = sT.id; return ok("Status: "+sT.nome+".");
    }
    case "setor_del": case "cat_del": {
      var ehS = a.op==="setor_del", lst = ehS ? ce.setores : ce.categorias, xd = porId(lst, a.id); if(!xd) return recusa("Não encontrado.");
      if(ce.pedidos.some(function(p){ return mesmoId(ehS ? p.setorId : p.categoriaId, xd.id); }) || (!ehS && ce.catalogo.some(function(c){ return mesmoId(c.categoriaId, xd.id); }))) return emUso((ehS ? "Setor" : "Categoria")+" em uso por solicitações.");
      if(ehS) ce.setores = ce.setores.filter(function(x){ return x!==xd; }); else ce.categorias = ce.categorias.filter(function(x){ return x!==xd; }); return ok("Removido.");
    }
    case "catalogo_add": case "catalogo_set": {   // item do catálogo de compras: guarda a CLASSIFICAÇÃO (decide se entra no estoque) e, se for material de estoque, o material ligado
      var novoC = a.op==="catalogo_add", ci = novoC ? null : porId(ce.catalogo, a.id); if(!novoC && !ci) return recusa("Item do catálogo não encontrado.");
      var nc = trim(novoC || a.nome!==undefined ? a.nome : ci.nome); if(!nc) return recusa("Informe o item."); if(nomeRepetido(ce.catalogo, nc, novoC ? null : ci.id)) return recusa("Já existe um item com esse nome.");
      var un = a.unidade!==undefined ? trim(a.unidade).toUpperCase() : (ci ? ci.unidade : "UNID"); if(UNIDADES.indexOf(un)<0) return recusa("Unidade desconhecida.");
      var clz = a.classificacao!==undefined ? a.classificacao : (ci ? ci.classificacao : "material"); if(!classif(cfg, clz)) return recusa("Escolha a classificação (material, consumo, patrimônio ou serviço).");
      if(a.categoriaId && !porId(ce.categorias, a.categoriaId)) return recusa("Categoria não encontrada."); if(a.materialId && !mat(a.materialId)) return recusa("Material do estoque não encontrado."); if(a.precoRef!==undefined && !vazio(a.precoRef) && num(a.precoRef)<0) return recusa("O preço de referência não pode ser negativo.");
      if(novoC){ ci = {id:proximoId(ce, a), nome:nc, categoriaId:null, unidade:un, classificacao:clz, materialId:null, precoRef:null, apelidos:[]}; ce.catalogo.push(ci); } ci.nome = nc; ci.unidade = un; ci.classificacao = clz; if(a.categoriaId!==undefined) ci.categoriaId = a.categoriaId||null; if(a.materialId!==undefined) ci.materialId = a.materialId||null; if(a.precoRef!==undefined) ci.precoRef = vazio(a.precoRef) ? null : r2(num(a.precoRef));
      if(a.apelidos!==undefined) ci.apelidos = (a.apelidos||[]).map(trim).filter(Boolean); return ok(novoC ? nc+" adicionado ao catálogo." : "Catálogo atualizado.");
    }
    case "catalogo_del": { var cd = porId(ce.catalogo, a.id); if(!cd) return recusa("Item não encontrado."); if(ce.pedidos.some(function(p){ return p.itens.some(function(i){ return mesmoId(i.catalogoId, cd.id); }); })) return emUso("Item em uso por solicitações."); ce.catalogo = ce.catalogo.filter(function(x){ return x!==cd; }); return ok("Item removido do catálogo."); }
    case "conta_add": case "conta_set": {   // conta pagadora (por CNPJ)
      var novoK = a.op==="conta_add", ct = novoK ? null : porId(ce.contas, a.id); if(!novoK && !ct) return recusa("Conta não encontrada.");
      var tipo = a.tipo!==undefined ? a.tipo : (ct ? ct.tipo : null); if(FORMAS_PAGAMENTO.indexOf(tipo)<0) return recusa("Escolha o tipo (cartão, Pix, dinheiro ou boleto)."); var tit = trim(a.titular!==undefined ? a.titular : (ct ? ct.titular : "")); if(!tit) return recusa("Informe o titular.");
      if(a.cnpjId && !cnpjIdValido(a.cnpjId)) return recusa("CNPJ desconhecido.");
      if(novoK){ ct = {id:proximoId(ce, a), tipo:tipo, rotulo:"", cnpjId:null, documento:"", banco:"", titular:tit, finalOuChave:"", ativa:true}; ce.contas.push(ct); } ct.tipo = tipo; ct.titular = tit; if(a.cnpjId!==undefined) ct.cnpjId = a.cnpjId||null; ["rotulo", "documento", "banco", "finalOuChave"].forEach(function(k){ setaTexto(ct, k); }); if(a.ativa!==undefined) ct.ativa = !!a.ativa;
      return ok(novoK ? "Conta adicionada." : "Conta atualizada.");
    }
    case "conta_del": { var kd = porId(ce.contas, a.id); if(!kd) return recusa("Conta não encontrada."); ce.pedidos.forEach(function(p){ if(mesmoId(p.contaId, kd.id)) p.contaId = null; }); ce.contas = ce.contas.filter(function(x){ return x!==kd; }); return ok("Conta removida (as solicitações ficaram sem conta)."); }
    case "motivo_add": { var mt = trim(a.nome); if(!mt) return recusa("Informe o motivo."); if(ce.motivosNegativa.some(function(x){ return norm(x)===norm(mt); })) return ok("Esse motivo já existe."); ce.motivosNegativa.push(mt); return ok("Motivo adicionado."); }
    case "motivo_del": { var mi = ce.motivosNegativa.findIndex(function(x){ return norm(x)===norm(a.nome); }); if(mi<0) return recusa("Motivo não encontrado."); ce.motivosNegativa.splice(mi, 1); return ok("Motivo removido."); }

    // ---------------- compras (solicitações de compra) ----------------
    // ---------------- MATERIAL GRÁFICO (17/11/2026): orçamentos, rodadas de negociação e o pedido que sai deles ----------------
    case "cat_lig": case "orc_add": case "orc_rodada": case "orc_fechar": case "orc_cancelar": case "orc_reabrir": {
      var rg = gfOp(ce, a, {por:por, agora:agora, proximoId:proximoId}); if(rg.erro) return recusa(rg.erro); return ok(rg.msg);
    }
    case "orc_pedido": {   // orçamento fechado vira compra (pedido_add) e fica ligado a ela
      var oq = porId(ce.orcamentos, a.id); if(!oq) return recusa("Orçamento não encontrado."); if(oq.etapa!=="FECHADO" || !oq.final) return recusa("Feche o orçamento antes de criar o pedido.");
      var fo = oq.fornecedorId ? porId(ce.fornecedores, oq.fornecedorId) : null;
      var rp = ceReduz(Object.assign({}, s, {ce:ce}), {type:"CE", op:"pedido_add", por:por, agora:agora, porId:a.porId, fornecedorId:oq.fornecedorId||null, classificacao:"material", observacao:"Orçamento #"+oq.id+" (Material gráfico)",
        previsaoEntrega:oq.final.prazoDias!=null ? somaDias(hoje, Math.round(oq.final.prazoDias)) : undefined, itens:[{titulo:descricaoOrc(oq), quantidade:oq.quantidade, unidade:"UNID", valorUnitario:oq.final.valorUnit, classificacao:"material"}]});
      if(!rp.patch || !rp.patch.ce) return recusa(rp.msg || "Não foi possível criar o pedido.");
      var ce2 = rp.patch.ce, oq2 = porId(ce2.orcamentos, a.id), pn = ce2.pedidos[ce2.pedidos.length-1]; oq2.pedidoId = pn.id; oq2.etapa = "PEDIDO";
      return {patch:{ce:ce2}, msg:"Pedido #"+pn.id+" criado em Materiais e estoque."};
    }
    case "pedido_add": {   // quem negocia cria a solicitação. itens:[{titulo, quantidade, unidade, valorUnitario|valorTotal, catalogoId, classificacao, materialId, fatorEntrada, marca}] (ou, para um item só, titulo/quantidade/... soltos)
      var itensIn = Array.isArray(a.itens) && a.itens.length ? a.itens : [{titulo:a.titulo, quantidade:a.quantidade, unidade:a.unidade, valorUnitario:a.valorUnitario, valorTotal:a.valorItem, catalogoId:a.catalogoId, materialId:a.materialId, classificacao:a.classificacao, marca:a.marca, fatorEntrada:a.fatorEntrada}];
      var li = leItens(itensIn, a.classificacao); if(li.erro) return recusa(li.erro);
      if(!vazio(a.valorEstimado) && num(a.valorEstimado)<0) return recusa("O valor não pode ser negativo."); if(a.categoriaId && !porId(ce.categorias, a.categoriaId)) return recusa("Categoria não encontrada."); if(a.setorId && !porId(ce.setores, a.setorId)) return recusa("Setor não encontrado.");
      if(a.fornecedorId && !porId(ce.fornecedores, a.fornecedorId)) return recusa("Fornecedor não encontrado."); if(a.urgencia && URGENCIAS.indexOf(a.urgencia)<0) return recusa("Urgência desconhecida.");
      if(a.cnpjId && !cnpjIdValido(a.cnpjId)) return recusa("CNPJ pagador desconhecido."); if(a.cnpjId==="outro" && !trim(a.cnpjOutro)) return recusa("Digite qual é o outro CNPJ pagador.");
      if(a.previsaoEntrega && !ehDia(a.previsaoEntrega)) return recusa("Prazo de entrega inválido."); if(!vazio(a.prazoPagamentoDias) && (!ehInt(a.prazoPagamentoDias) || num(a.prazoPagamentoDias)<0)) return recusa("O prazo de pagamento precisa ser um número de dias (0 em diante).");
      var lp = lePlano(a.plano, []); if(lp.erro) return recusa(lp.erro);
      var np = novoPedido(ce, Object.assign({}, a, {id:undefined, itens:li.itens.map(function(x){ return Object.assign({}, x); }), status:"NAO_VERIFICADA", solicitadoEm:agora, eventos:undefined, plano:[], fornecedorNome:fornNome(a.fornecedorId, a.fornecedorNome)}), agora, por, false);
      if(a.formasDisp!==undefined){ var lfd = leFormasDisp(a.formasDisp, cfg.parcelasMax); if(lfd.erro) return recusa(lfd.erro); np.formasDisp = lfd.formas; }   // formas que o fornecedor aceita (18/11/2026)
      np.solicitanteId = a.solicitanteId!==undefined ? (a.solicitanteId==null ? null : a.solicitanteId) : (a.porId==null ? null : a.porId);   // conta de quem pediu (18/11/2026): avisos do SorellyChat vão pelo id, nunca pelo nome
      np.itens = li.itens; np.plano = lp.plano; ce.pedidos.push(np); return ok("Pedido #"+np.id+" enviado ao financeiro."+avisoPlano(np));
    }
    case "pedido_set": {   // operador corrige dados (o original não gravava na linha do tempo; aqui grava). Itens: pedido_itens_set. Plano: pedido_plano_set
      var pe = ped(); if(!pe) return recusa("Pedido não encontrado."); if(["NEGADA", "CANCELADA", "ENTREGUE"].indexOf(pe.status)>=0) return recusa("Esse pedido já foi finalizado.");
      var mud = [];
      if(a.titulo!==undefined && !trim(a.titulo)) return recusa("Informe o título."); if(a.valorEstimado!==undefined && !vazio(a.valorEstimado) && num(a.valorEstimado)<0) return recusa("O valor não pode ser negativo.");
      if(a.vencimento && !ehDia(a.vencimento)) return recusa("Vencimento inválido."); if(a.previsaoEntrega && !ehDia(a.previsaoEntrega)) return recusa("Prazo de entrega inválido."); if(a.urgencia && URGENCIAS.indexOf(a.urgencia)<0) return recusa("Urgência desconhecida.");
      if(a.tipoEntrega && TIPOS_ENTREGA.indexOf(a.tipoEntrega)<0) return recusa("Tipo de entrega desconhecido."); if(a.fornecedorId && !porId(ce.fornecedores, a.fornecedorId)) return recusa("Fornecedor não encontrado.");
      if(a.cnpjId && !cnpjIdValido(a.cnpjId)) return recusa("CNPJ pagador desconhecido."); if(a.prazoPagamentoDias!==undefined && !vazio(a.prazoPagamentoDias) && (!ehInt(a.prazoPagamentoDias) || num(a.prazoPagamentoDias)<0)) return recusa("O prazo de pagamento precisa ser um número de dias.");
      CAMPOS_PEDIDO.forEach(function(k){ if(a[k]===undefined) return; var nv = a[k];
        if(k==="valorEstimado") nv = vazio(nv) ? 0 : r2(num(nv)); else if(k==="prazoPagamentoDias") nv = vazio(nv) ? null : Math.round(num(nv)); else if(["setorId", "categoriaId", "fornecedorId", "vencimento", "previsaoEntrega", "cnpjId"].indexOf(k)>=0) nv = nv||null; else nv = trim(nv);
        if(nv!==pe[k]){ mud.push(k); pe[k] = nv; } });
      if(a.fornecedorId) pe.fornecedorNome = nomeDe(ce.fornecedores, a.fornecedorId, pe.fornecedorNome);
      if(a.cnpjId!==undefined || a.cnpjOutro!==undefined){ if(pe.cnpjId==="outro" && !trim(pe.cnpjOutro)) return recusa("Digite qual é o outro CNPJ pagador."); pe.cnpj = rotuloCnpj(pe.cnpjId, pe.cnpjOutro, cfg) || null; }
      if(a.formasDisp!==undefined){ var lfd2 = leFormasDisp(a.formasDisp, cfg.parcelasMax); if(lfd2.erro) return recusa(lfd2.erro); if(JSON.stringify(lfd2.formas)!==JSON.stringify(pe.formasDisp||null)){ mud.push("formas de pagamento disponíveis"); pe.formasDisp = lfd2.formas; } }
      if(!mud.length) return ok("Nada mudou."); evento(pe, por, "Dados alterados por "+por+": "+mud.join(", "), agora);
      var crit = []; if(mud.indexOf("fornecedorId")>=0 || mud.indexOf("fornecedorNome")>=0) crit.push("fornecedor"); if(mud.indexOf("cnpjId")>=0 || mud.indexOf("cnpjOutro")>=0) crit.push("CNPJ pagador");
      var rDep = depoisDeLiberar(pe, crit); if(rDep) return recusa(rDep);   // mudou depois de liberar: volta para a análise (ou registra divergência se já comprou)
      return ok("Pedido atualizado."+(pe.status==="APROVADA" && crit.length ? " Voltou para a análise financeira." : "")+avisoPlano(pe));
    }
    case "pedido_del": { var pd = ped(); if(!pd) return recusa("Pedido não encontrado."); if(temEntradaVigente(ce, pd)) return emUso("Esse pedido já deu entrada no estoque: estorne o lançamento antes de excluir."); ce.pedidos = ce.pedidos.filter(function(x){ return x!==pd; }); return ok("Pedido excluído (a linha do tempo e a conversa foram junto)."); }
    case "pedido_msg": { var pm = ped(); if(!pm) return recusa("Pedido não encontrado."); var tx = trim(a.texto); if(!tx) return recusa("Escreva a mensagem."); pm.mensagens.push({em:agora, por:por, texto:tx}); return ok("Mensagem enviada."); }
    case "pedido_nf": {   // número da NF e/ou arquivo (26/11/2026: o arquivo vai como anexo do módulo; a.arquivo = {key, nome, mime}). Atualiza a pendência "Aguardando documento — NF"
      var pn = ped(); if(!pn) return recusa("Pedido não encontrado."); var pendAntes = nfPendente(pn), msgs = [];
      if(a.notaFiscal!==undefined && trim(a.notaFiscal)!==(pn.notaFiscal||"")){ pn.notaFiscal = trim(a.notaFiscal); evento(pn, por, pn.notaFiscal ? "Nota fiscal informada: "+pn.notaFiscal : "Nota fiscal removida", agora); msgs.push(pn.notaFiscal ? "Nota fiscal anotada." : "Nota fiscal removida."); }
      if(a.arquivo){ if(!a.arquivo.key || !/^an_[a-z0-9]+$/i.test(String(a.arquivo.key))) return recusa("Arquivo da nota fiscal inválido."); pn.nfArquivo = {key:a.arquivo.key, nome:trim(a.arquivo.nome)||"Nota fiscal", mime:a.arquivo.mime||"", em:agora, por:por}; evento(pn, por, "Nota fiscal anexada por "+por+": "+pn.nfArquivo.nome, agora); msgs.push("Arquivo da nota fiscal anexado."); }
      if(!msgs.length) return ok("Nada mudou.");
      if(pendAntes && !nfPendente(pn)) evento(pn, por, "Documento da NF completo (número e arquivo): pendência resolvida.", agora);
      return ok(msgs.join(" ")+(nfPendente(pn) ? " Continua aguardando documento — NF." : ""));
    }
    case "pedido_pago": {   // marca como paga a compra SEM plano de pagamento (com plano, use pedido_plano_pago)
      var pg = ped(); if(!pg) return recusa("Pedido não encontrado."); if(pg.valorCompra==null) return recusa("Registre a compra antes de marcar como paga."); if(pg.plano.length) return recusa("Esta compra tem plano de pagamento: marque cada parte paga.");
      var dpg = dataOu(a.pagoEm, hoje); if(!dpg) return recusa("Data do pagamento inválida."); pg.pago = a.pago!==false; pg.pagoEm = pg.pago ? dpg : null; evento(pg, por, pg.pago ? "Pagamento registrado por "+por+" em "+formatarDia(dpg) : "Pagamento desmarcado por "+por, agora); return ok(pg.pago ? "Marcada como paga." : "Marcada como a pagar.");
    }
    case "pedido_plano_pago": {   // marca uma parte do plano como paga/não paga; a compra fica paga quando todas as partes estão pagas
      var pp = ped(); if(!pp) return recusa("Pedido não encontrado."); if(PAGAVEL_STATUS.indexOf(pp.status)<0) return recusa("Só dá para marcar pagamento depois da compra efetuada.");
      var parte = (pp.plano||[]).find(function(x){ return mesmoId(x.id, a.parteId); }); if(!parte) return recusa("Parte do pagamento não encontrada."); var dpp = dataOu(a.pagoEm, hoje); if(!dpp) return recusa("Data do pagamento inválida.");
      parte.pago = a.pago!==false; parte.pagoEm = parte.pago ? dpp : null; pp.pago = pp.plano.every(function(x){ return x.pago; }); pp.pagoEm = pp.pago ? dpp : null;
      evento(pp, por, (parte.pago ? "Pago" : "Pagamento desmarcado")+": "+(ROTULO_FORMA_PLANO[parte.forma]||parte.forma)+" "+formatarReais(parte.valor)+" ("+formatarDia(parte.vencimento)+") por "+por, agora); return ok(parte.pago ? "Parte paga." : "Parte voltou a pagar.");
    }
    case "pedido_aprovar": case "pedido_liberar": case "pedido_ajustar_orcamento": case "pedido_autorizar": case "pedido_cnpj": case "pedido_cnpj_desfazer": case "pedido_pagamento": case "pedido_comprar": case "pedido_reanalise": case "pedido_reanalise_aprovar": case "pedido_reanalise_recusar": case "pedido_negar": case "pedido_cancelar": case "pedido_novo_orcamento": case "pedido_reenviar": case "pedido_esperar": case "pedido_vincular":
    case "pedido_transporte_set": case "pedido_encerrar_saldo": case "pedido_confirmar_recebimento": case "pedido_informar_problema": case "pedido_decisao": case "pedido_itens_set": case "pedido_plano_set": case "pedido_enviar_pagamentos": case "pedido_transito": case "pedido_receber": case "pedido_entregar": case "pedido_etiqueta": {
      var p = ped(); if(!p) return recusa("Pedido não encontrado."); var acao = a.op.slice(7), tr = TRANSICOES[acao];
      if(!permitidaNoPedido(p, acao)) return recusa("Não dá para \""+tr.rotulo.toLowerCase()+"\" com o pedido em \""+rotuloStatusDe(p)+"\".");
      if((tr.decide===true || (tr.decide==="depois_de_solicitada" && p.status!=="NAO_VERIFICADA")) && !podeAprovarCompra(s, a.porId)) return recusa(DECIDE_MSG);
      if(tr.decide==="efetua" && !podeEfetuarCompra(s, a.porId)) return recusa(EFETUA_MSG);
      var stAntes = p.status, evAntes = p.eventos.length;   // avisos do SorellyChat (18/11/2026): comparados depois da ação
      if(acao==="plano_set" && p.status==="LIBERADA" && !podeEditarPlano(s, p, a.porId, null)) return recusa(p.liberacao && p.liberacao.modo==="plano" ? "O plano de pagamento foi definido pelo financeiro: só quem tem a autorização \"Aprovar, reprovar e liberar para compra\" pode alterá-lo." : "Só quem tem a autorização \"Efetuar compras liberadas\" (ou a de aprovar) pode definir o plano de pagamento.");
      var resT = (function(){ switch(acao){
        case "aprovar": {   // a.liberar:true = atalho "Aprovar e liberar": aprova e, se ficou APROVADA (sem pendência de CNPJ/autorização), já libera. Os dois passos entram na linha do tempo
          var m0 = aprovaOuTrava(p, "Pedido");
          // "Aprovar e liberar" (18/11/2026): tudo ou nada. Se não der para liberar (autorização acima do limite ou decisão incompleta), NADA muda: nem a aprovação
          if(a.liberar){ if(p.status!=="APROVADA") return recusa("Acima de "+formatarReais(cfg.limiteAutorizacao)+" a compra precisa de autorização antes: use \"Aprovar\". Nada foi alterado."); var l0 = liberaPedido(p); if(l0.erro) return recusa(l0.erro+" Nada foi alterado: o pedido continua como estava."); m0 = "aprovado e liberado para compra."; }
          return ok("Pedido #"+p.id+": "+m0);
        }
        case "liberar": {
          var l1 = liberaPedido(p); if(l1.erro) return recusa(l1.erro); return ok("Pedido #"+p.id+": liberado para compra ("+p.cnpj+" · "+resumoPlano(p.plano)+").");
        }
        case "decisao": {   // salvar a análise financeira sem liberar (pode ficar incompleta: o quadro mostra o que falta)
          var dz = aplicaDecisao(p, false); if(dz.erro) return recusa(dz.erro);
          // 08/12/2026: pedido antigo no status AGUARDANDO_CNPJ ficava preso na etapa 2 mesmo com o CNPJ definido; com CNPJ, passa ao status novo (etapa 3, pagamento)
          if(p.status==="AGUARDANDO_CNPJ" && p.cnpjId){ p.status = "APROVADA"; dz.mudou.push("CNPJ definido: segue para a definição de pagamento"); }
          if(!dz.mudou.length) return ok("Nada mudou.");
          evento(p, por, "Análise financeira salva por "+por+": "+dz.mudou.join(" · "), agora); var pend = pendenciasAnalise(p, cfg);
          return ok("Análise financeira salva. "+pend.join(" · ")+".");
        }
        case "ajustar_orcamento": {   // "Orçamento Anamaria": troca item/valor pelo que o financeiro achou e aprova na mesma ação; o solicitante continua o mesmo. Itens novos (a.itens) são opcionais
          if(a.itens){ if(p.recebimentos.length) return recusa("Já houve recebimento: não dá para trocar os itens."); var la = leItens(a.itens, a.classificacao); if(la.erro) return recusa(la.erro); p.itens = la.itens; }
          var novoVal = !vazio(a.valorEstimado) ? num(a.valorEstimado) : (a.itens ? somaItens(p.itens) : null); if(novoVal==null || novoVal<0) return recusa("Informe o valor.");
          if(a.titulo!==undefined || a.itens) p.titulo = nomeDoPedido(p.itens, a.titulo); if(a.categoriaId && !porId(ce.categorias, a.categoriaId)) return recusa("Categoria não encontrada."); if(a.categoriaId!==undefined) p.categoriaId = a.categoriaId||null;
          if(a.link!==undefined) p.link = trim(a.link); if(a.observacao!==undefined) p.observacao = trim(a.observacao); p.valorEstimado = r2(novoVal);
          var m1 = aprovaOuTrava(p, "Orçamento ajustado por "+por+" — pedido"); return ok("Pedido #"+p.id+": "+m1);
        }
        case "autorizar": {
          var ap = trim(a.autorizador||por); if(!ap) return recusa("Informe quem autorizou."); if(p.autorizadoPor.indexOf(ap)>=0) return recusa(ap+" já autorizou este pedido."); if(!p.respondidoEm) p.respondidoEm = agora; p.autorizadoPor.push(ap);
          if(p.autorizadoPor.length>=cfg.autorizacoesNecessarias && p.reanalise && p.reanalise.aprovadoPor){ fechaReanalise(p, "aprovada"); evento(p, por, "Autorizada por "+ap+": novo valor "+formatarReais(p.limiteAprovado)+" liberado para compra", agora); return ok("Autorizada: novo valor liberado para compra."); }   // reanálise acima do limite de autorização
          if(p.autorizadoPor.length>=cfg.autorizacoesNecessarias){ p.status = statusDepoisDeAprovar(p); p.limiteAprovado = totalDaCompra(p)>0 ? r2(totalDaCompra(p)) : null; p.aprovadoPor = p.autorizadoPor.join(", "); p.aprovadoEm = agora; evento(p, por, "Autorizada por "+ap, agora); return ok("Autorizada: "+textoDepois(p.status).replace(/^aprovado, /, "")); }
          evento(p, por, "Autorização de "+ap+" ("+p.autorizadoPor.length+" de "+cfg.autorizacoesNecessarias+")", agora); return ok("Autorização registrada: faltam "+(cfg.autorizacoesNecessarias-p.autorizadoPor.length)+".");
        }
        case "cnpj": {   // define o CNPJ pagador (ids de domain/cnpjs.js: 34, 46, 59, 67, ho; ou "outro" com texto; ou "sem_nota")
          if(!a.cnpjId || !cnpjIdValido(a.cnpjId)) return recusa("Selecione o CNPJ pagador."); if(a.cnpjId==="outro" && !trim(a.cnpjOutro)) return recusa("Digite qual é o outro CNPJ pagador.");
          p.cnpjId = a.cnpjId; p.cnpjOutro = trim(a.cnpjOutro); p.cnpj = rotuloCnpj(p.cnpjId, p.cnpjOutro, cfg); p.status = cfg.pularFormaPagamento ? "APROVADA" : "AGUARDANDO_FORMA_PAGAMENTO";
          evento(p, por, "CNPJ pagador definido por "+por+": "+p.cnpj, agora); return ok(cfg.pularFormaPagamento ? "CNPJ definido: pode comprar." : "CNPJ definido: falta a conta pagadora.");
        }
        case "cnpj_desfazer": { var tinha = p.status==="APROVADA" && !!p.contaId; p.status = "AGUARDANDO_CNPJ"; p.cnpjId = null; p.cnpjOutro = ""; p.cnpj = null; p.contaId = null; p.tipoPagamento = null; p.parcelas = null; evento(p, por, "CNPJ desfeito por "+por+(tinha ? " — conta pagadora removida" : ""), agora); return ok(tinha ? "CNPJ desfeito (a conta pagadora foi apagada)." : "CNPJ desfeito."); }
        case "pagamento": {   // só quando config.pularFormaPagamento é falso
          var cta = porId(ce.contas, a.contaId); if(!a.contaId) return recusa("Selecione a conta pagadora."); if(!cta) return recusa("Conta pagadora não encontrada.");
          var par = vazio(a.parcelas) ? null : Math.round(num(a.parcelas)); if(par!=null && cta.tipo!=="CARTAO") return recusa("Parcelas só valem no cartão."); if(par!=null && (par<1 || par>cfg.parcelasMax)) return recusa("Parcelas de 1 a "+cfg.parcelasMax+".");
          p.contaId = cta.id; p.tipoPagamento = cta.tipo; p.parcelas = par; p.status = "APROVADA"; evento(p, por, "Conta pagadora definida por "+por+": "+(ROTULO_FORMA[cta.tipo]||cta.tipo), agora); return ok("Pedido #"+p.id+" aprovado para comprar.");
        }
        case "comprar": {   // "compra efetuada": valor real, comprador, datas. O plano de pagamento é montado em pedido_plano_set
          if(vazio(a.valorCompra) || num(a.valorCompra)<0) return recusa("Informe o valor da compra."); if(!p.itens.length) return recusa("A compra não tem itens.");
          var vcNovo = r2(num(a.valorCompra)), lim = limiteDe(p), ajusteValores = null, planoAntes = clone(p.plano||[]);
          if(lim!=null && vcNovo>lim+0.005) return recusa("O valor final ("+formatarReais(vcNovo)+") passou do valor aprovado ("+formatarReais(lim)+"). Envie para reanálise do financeiro: a compra não foi confirmada.");
          // valor final menor que o aprovado (26/11/2026): quem compra ajusta SÓ os valores do plano definido pelo financeiro (forma, vencimento, prazo, parcelas e juros iguais; parte paga não muda)
          if(a.plano && !podeEditarPlano(s, p, a.porId, null) && podeEfetuarCompra(s, a.porId)){ var lv = lePlano(a.plano, p.plano); if(lv.erro) return recusa(lv.erro); var sv = soValores(p.plano, lv.plano); if(sv) return recusa(sv); ajusteValores = {antes:clone(p.plano), depois:lv.plano}; p.plano = lv.plano; a = Object.assign({}, a, {plano:undefined}); }
          if(a.plano){ if(!podeEditarPlano(s, p, a.porId, null)) return recusa(p.liberacao && p.liberacao.modo==="plano" ? "O plano de pagamento foi definido pelo financeiro: só quem aprova pode alterá-lo." : "Sem autorização para definir o plano de pagamento."); var lc = lePlano(a.plano, p.plano); if(lc.erro) return recusa(lc.erro); p.plano = lc.plano; }
          if(!vazio(a.tipoPagamento) && FORMAS_PAGAMENTO.indexOf(a.tipoPagamento)<0) return recusa("Tipo de pagamento desconhecido.");
          var dcp = dataOu(a.compradoEm, hoje), dpv = dataOu(a.previsaoEntrega, null), dvc = dataOu(a.vencimento, null); if(!dcp) return recusa("Data da compra inválida."); if(dpv===undefined) return recusa("Previsão de entrega inválida."); if(dvc===undefined) return recusa("Vencimento inválido.");
          if(a.contaId && !porId(ce.contas, a.contaId)) return recusa("Conta pagadora não encontrada."); if(a.fornecedorId && !porId(ce.fornecedores, a.fornecedorId)) return recusa("Fornecedor não encontrado.");
          var pagoJa = !!a.pago && !p.plano.length, dpa = dataOu(a.pagoEm, dcp); if(!dpa) return recusa("Data do pagamento inválida.");
          p.valorCompra = vcNovo; var sc = planoSituacao(p, cfg);
          if(!ajusteValores && lim!=null && vcNovo<lim-0.005 && planoAntes.length && JSON.stringify(planoAntes)!==JSON.stringify(p.plano)) ajusteValores = {antes:planoAntes, depois:p.plano};
          if(!sc.fecha){ var dfn = p.liberacao && p.liberacao.modo==="plano"; return recusa(sc.vazio ? "Não é possível efetuar a compra sem o plano de pagamento. Preencha o plano (forma, valor e vencimento de cada parte) antes de efetuar." : "Não é possível efetuar a compra com o plano de pagamento em aberto: "+sc.aviso+(dfn ? " O plano foi definido pelo financeiro: peça a ele o ajuste ou informe o valor que fecha com o plano." : " Ajuste o plano de pagamento ou o valor da compra.")); }
          p.status = "COMPRADA"; p.comprador = trim(a.comprador)||por; if(a.tipoPagamento) p.tipoPagamento = a.tipoPagamento; if(a.contaId) p.contaId = a.contaId; p.compradoEm = dcp; if(dpv) p.previsaoEntrega = dpv; p.palavraChave = trim(a.palavraChave)||null; if(dvc) p.vencimento = dvc;
          if(a.fornecedorId){ p.fornecedorId = a.fornecedorId; p.fornecedorNome = nomeDe(ce.fornecedores, a.fornecedorId, p.fornecedorNome); } else if(a.fornecedorNome!==undefined) p.fornecedorNome = trim(a.fornecedorNome); if(!p.plano.length){ p.pago = pagoJa; p.pagoEm = pagoJa ? dpa : null; }
          evento(p, por, "Compra efetuada por "+p.comprador+" — "+formatarReais(p.valorCompra), agora);
          if(nfPendente(p)) evento(p, por, "Aguardando documento — NF (falta "+[!trim(p.notaFiscal) ? "o número" : "", !(p.nfArquivo && p.nfArquivo.key) ? "o arquivo" : ""].filter(Boolean).join(" e ")+" da nota fiscal).", agora);
          if(ajusteValores){ var aj = {em:agora, por:por, porId:a.porId==null ? null : a.porId, aprovado:lim, final:p.valorCompra, reducao:r2((lim||0)-p.valorCompra), antes:ajusteValores.antes, depois:clone(p.plano)}; p.ajustesPlano = (p.ajustesPlano||[]).concat([aj]);
            evento(p, por, "Plano ajustado ao valor final por "+por+": aprovado "+formatarReais(aj.aprovado)+", final "+formatarReais(aj.final)+", redução "+formatarReais(aj.reducao)+". Condições aprovadas mantidas.", agora); }
          // valor da compra acima do total liberado (18/11/2026): não bloqueia (já comprou), registra a divergência para o financeiro analisar
          if(p.decisao && p.valorCompra>r2(p.decisao.total)+0.01){ var dv = {em:agora, por:por, campos:["valor da compra "+formatarReais(p.valorCompra)+" acima do liberado "+formatarReais(p.decisao.total)], motivo:trim(a.motivo)||"Compra efetuada com valor maior que o liberado"}; p.divergencias = (p.divergencias||[]).concat([dv]); evento(p, por, "Divergência: "+dv.campos[0]+". Nada foi desfeito: analisar.", agora); }
          return ok("Compra efetuada: "+formatarReais(p.valorCompra)+"."+avisoPlano(p)+(p.divergencias && p.divergencias.length && p.divergencias[p.divergencias.length-1].em===agora ? " Atenção: valor acima do liberado, divergência registrada." : ""));
        }
        case "reanalise": {   // quem compra: valor final acima do aprovado → proposta para o financeiro (não confirma a compra)
          var vn = r2(num(a.valorNovo)), la = limiteDe(p), jus = trim(a.justificativa); if(vazio(a.valorNovo) || !(vn>0)) return recusa("Informe o novo valor.");
          if(la!=null && vn<=la+0.005) return recusa("O novo valor não passou do aprovado ("+formatarReais(la)+"): marque a compra efetuada normalmente.");
          if(!jus) return recusa("Escreva a justificativa do novo valor."); if(jus.length>cfg.motivoMax) return recusa("A justificativa passou de "+cfg.motivoMax+" caracteres.");
          p.reanalise = {valorAnterior:la, valorNovo:vn, diferenca:r2(vn-(la||0)), justificativa:jus, por:por, porId:a.porId==null ? null : a.porId, em:agora}; p.status = "AGUARDANDO_ORCAMENTO";
          evento(p, por, "Enviada para reanálise do financeiro por "+por+": aprovado "+formatarReais(la)+", novo valor "+formatarReais(vn)+" (+"+formatarReais(p.reanalise.diferenca)+"). Justificativa: "+jus, agora);
          return ok("Enviada para reanálise do financeiro. A compra não foi confirmada.");
        }
        case "reanalise_aprovar": {   // financeiro: novo limite; volta para Liberada (CNPJ e forma mantidos). R$ 3.000 ou mais pede a autorização extra, como na aprovação
          var ra = p.reanalise; if(!ra) return recusa("Este pedido não está em reanálise.");
          ra.aprovadoPor = por; ra.aprovadoPorId = a.porId==null ? null : a.porId; ra.aprovadoEm = agora; ra.nota = trim(a.nota);
          if(ra.valorNovo>=cfg.limiteAutorizacao && !a.podeAutorizar){ p.status = "AGUARDANDO_AUTORIZACAO"; p.autorizadoPor = []; evento(p, por, "Novo valor "+formatarReais(ra.valorNovo)+" aprovado por "+por+" e enviado para autorização (acima de "+formatarReais(cfg.limiteAutorizacao)+")", agora); return ok("Novo valor aprovado: falta a autorização (acima de "+formatarReais(cfg.limiteAutorizacao)+")."); }
          fechaReanalise(p, "aprovada"); evento(p, por, "Novo valor aprovado por "+por+": "+formatarReais(p.limiteAprovado)+" (antes "+formatarReais(ra.valorAnterior)+"). Voltou para Liberada para compra."+(ra.nota ? " Observação: "+ra.nota : ""), agora);
          return ok("Novo valor aprovado: "+formatarReais(p.limiteAprovado)+". Voltou para Liberada para compra.");
        }
        case "reanalise_recusar": {   // financeiro mantém o valor aprovado: volta para Liberada com o limite antigo
          var rr = p.reanalise; if(!rr) return recusa("Este pedido não está em reanálise."); rr.recusadoPor = por; rr.recusadoEm = agora; rr.nota = trim(a.nota);
          fechaReanalise(p, "mantida"); evento(p, por, "Reanálise: "+por+" manteve o valor aprovado de "+formatarReais(limiteDe(p))+" (proposta de "+formatarReais(rr.valorNovo)+" não aprovada)."+(rr.nota ? " Motivo: "+rr.nota : ""), agora);
          return ok("Valor aprovado mantido: voltou para Liberada para compra.");
        }
        case "negar": {   // reprovar (só antes de efetuada; depois, cancelar)
          var mn = trim(a.motivo); if(!mn) return recusa("Motivo é obrigatório para reprovar."); if(mn.length>cfg.motivoMax) return recusa("O motivo passou de "+cfg.motivoMax+" caracteres."); if(!p.respondidoEm) p.respondidoEm = agora; p.status = "NEGADA"; p.motivoNegativa = mn; if(!ce.motivosNegativa.some(function(x){ return norm(x)===norm(mn); }) && a.salvarMotivo!==false) ce.motivosNegativa.push(mn);
          evento(p, por, "Reprovada por "+por+": "+mn, agora); return ok("Pedido #"+p.id+" reprovado.");
        }
        case "cancelar": {
          var mc2 = trim(a.motivo); if(!mc2) return recusa("Diga o motivo do cancelamento."); if(p.recebimentos.length) return recusa("Já houve recebimento: não dá para cancelar."); var jaEnviada = !!p.enviadaPagamentos;
          p.status = "CANCELADA"; p.canceladoPor = por; p.canceladoEm = agora; p.motivoCancelamento = mc2; evento(p, por, "Cancelada por "+por+": "+mc2, agora); return ok("Pedido #"+p.id+" cancelado."+(jaEnviada ? " Atenção: já tinha sido enviado aos pagamentos, avise o financeiro." : ""));
        }
        case "novo_orcamento": {
          var det = trim(a.detalhe); if(MOTIVOS_ORCAMENTO.indexOf(a.motivo)<0 || !det) return recusa("Selecione o motivo e detalhe o que precisa ajustar no orçamento."); if(!p.respondidoEm) p.respondidoEm = agora;
          p.status = "AGUARDANDO_ORCAMENTO"; p.orcamentoMotivo = a.motivo; p.orcamentoDetalhe = det; p.devolucao = {por:por, porId:a.porId==null ? null : a.porId, em:agora, motivo:a.motivo, detalhe:det, etapa:ROTULO_STATUS[stAntes]||stAntes}; evento(p, por, "Devolvida para novo orçamento — "+ROTULO_MOTIVO_ORC[a.motivo]+": "+det, agora); return ok("Devolvida para novo orçamento.");
        }
        case "reenviar": {   // reabre o MESMO pedido (não duplica); volta a contar o prazo do financeiro a partir de agora
          // 18/11/2026: o valor novo é opcional (a correção é feita em "Editar compra"); confere o obrigatório; mantém número, conversa, histórico e a data ORIGINAL da solicitação
          if(!vazio(a.valorEstimado)){ if(num(a.valorEstimado)<0) return recusa("O valor não pode ser negativo."); p.valorEstimado = r2(num(a.valorEstimado)); } if(a.link!==undefined) p.link = trim(a.link); if(a.observacao!==undefined) p.observacao = trim(a.observacao);
          if(!(p.fornecedorId || trim(p.fornecedorNome))) return recusa("Informe o fornecedor antes de reenviar."); if(!p.itens.length || p.itens.some(function(i){ return !(i.quantidade>0) || !trim(i.titulo); })) return recusa("Confira os itens (descrição e quantidade) antes de reenviar.");
          if(!(totalDaCompra(p)>0)) return recusa("Informe o valor dos itens (ou o valor estimado) antes de reenviar.");
          var nota = trim(a.nota); if(nota.length>cfg.motivoMax) return recusa("A observação passou de "+cfg.motivoMax+" caracteres.");
          if(p.devolucao) p.devolucoes = (p.devolucoes||[]).concat([Object.assign({}, p.devolucao, {resolvidaEm:agora, resolvidaPor:por})]);
          p.devolucao = null; p.status = "NAO_VERIFICADA"; p.solicitadoEm = agora; p.reenviadoEm = agora; p.reenvios = (p.reenvios||0)+1;
          evento(p, por, "Reenviada para aprovação por "+por+" ("+p.reenvios+"º reenvio, "+formatarReais(totalDaCompra(p))+")"+(nota ? ". Observação: "+nota : ""), agora); return ok("Pedido #"+p.id+" reenviado para aprovação: voltou para \"1 — Solicitada\".");
        }
        case "esperar": {   // 18/11/2026: motivo e responsável pelo próximo passo obrigatórios; data de revisão opcional. Não vai para "Novo orçamento / ajustes"
          var ate = dataOu(a.ate, null); if(ate===undefined) return recusa("Data inválida."); var mesp = trim(a.motivo), resp = trim(a.responsavel);
          if(!mesp) return recusa("Diga o motivo da espera."); if(mesp.length>cfg.motivoMax) return recusa("O motivo passou de "+cfg.motivoMax+" caracteres."); if(!resp) return recusa("Diga quem é o responsável pelo próximo passo.");
          if(!p.respondidoEm) p.respondidoEm = agora; p.status = "AGUARDANDO"; p.esperaAte = ate||null; p.espera = {motivo:mesp, responsavel:resp, ate:ate||null, por:por, em:agora};
          evento(p, por, "Colocada em espera por "+por+": "+mesp+". Próximo passo: "+resp+(ate ? ", revisão em "+formatarDia(ate) : ""), agora); return ok(ate ? "Em espera até "+formatarDia(ate)+"." : "Colocado em espera.");
        }
        case "vincular": {   // liga o pedido à pessoa do sistema (id); o nome do solicitante continua o que estava, a menos que venha outro
          if(a.solicitanteId==null || a.solicitanteId==="") return recusa("Escolha a pessoa."); var ant = p.solicitanteId; p.solicitanteId = a.solicitanteId; if(trim(a.solicitante)) p.solicitante = trim(a.solicitante);
          evento(p, por, "Solicitante vinculado por "+por+": "+p.solicitante+(ant!=null ? " (antes: pessoa "+ant+")" : ""), agora); return ok("Solicitante vinculado: os avisos do SorellyChat vão para "+p.solicitante+".");
        }
        case "itens_set": {   // troca a lista de itens (antes de aprovar) e, por padrão, refaz o valor estimado pela soma
          var lt = leItens(a.itens, a.classificacao); if(lt.erro) return recusa(lt.erro); var tituloAuto = p.titulo===nomeDoPedido(p.itens, ""); p.itens = lt.itens; if(a.titulo!==undefined || tituloAuto || !trim(p.titulo)) p.titulo = nomeDoPedido(p.itens, a.titulo); var sm = somaItens(p.itens); if(a.recalcular!==false && sm>0) p.valorEstimado = sm;
          evento(p, por, "Itens alterados por "+por+" ("+p.itens.length+" itens, "+formatarReais(p.valorEstimado)+")", agora); return ok("Itens atualizados: "+formatarReais(p.valorEstimado)+".");
        }
        case "plano_set": {   // plano de pagamento: partes {id?, forma, valor, vencimento, parcelas (cartão), obs}. Salva mesmo que não feche (com aviso)
          if(p.enviadaPagamentos && !a.forcar) return recusa("Já foi enviado aos pagamentos: mudar o plano aqui não muda lá. Confirme para mudar mesmo assim.");
          var lpl = lePlano(a.plano, p.plano); if(lpl.erro) return recusa(lpl.erro);
          // depois de liberar (18/11/2026): trocar a forma ou passar do total aprovado exige motivo e volta para a análise (ou vira divergência se já comprou)
          var critP = []; if(p.decisao){ var fAnt = (p.decisao.formas||[]).slice().sort().join(","), fNova = lpl.plano.map(function(x){ return x.forma; }).filter(function(x, k, l){ return l.indexOf(x)===k; }).sort().join(",");
            if(fAnt!==fNova) critP.push("forma de pagamento"); if(r2(lpl.plano.reduce(function(t, x){ return t+x.valor; }, 0))>r2(p.decisao.total)+0.01) critP.push("total acima do aprovado"); }
          p.plano = lpl.plano; var sit = planoSituacao(p, cfg); var rDp = depoisDeLiberar(p, critP); if(rDp) return recusa(rDp);
          evento(p, por, "Plano de pagamento salvo por "+por+" ("+p.plano.length+" parte"+(p.plano.length===1 ? "" : "s")+", "+formatarReais(sit.soma)+(sit.fecha || !p.plano.length ? "" : " — não fecha com "+formatarReais(sit.total))+")", agora);
          return ok(!p.plano.length ? "Plano de pagamento limpo." : sit.fecha ? "Plano salvo e fechando com o total." : "Plano salvo. Atenção: "+sit.aviso);
        }
        case "enviar_pagamentos": {   // o financeiro manda a compra para Pagamentos a fornecedores / Controle de pagamentos (a tela usa compraParaPedidoPagamentos / compraParaOrientacoes)
          if(p.enviadaPagamentos) return recusa("Já foi enviada em "+formatarDataHora(p.enviadaPagamentos.em)+" por "+p.enviadaPagamentos.por+"."); if(!p.plano.length) return recusa("Monte o plano de pagamento antes de enviar.");
          if(!(p.fornecedorId || trim(p.fornecedorNome))) return recusa("Informe o fornecedor antes de enviar."); var st2 = planoSituacao(p, cfg); if(!st2.fecha && !a.forcar) return recusa("O plano não fecha com o total ("+st2.aviso+"). Corrija ou confirme para enviar mesmo assim.");
          var dest = ["pagamentos", "orientacoes", "ambos"].indexOf(a.destino)>=0 ? a.destino : "ambos"; p.enviadaPagamentos = {em:agora, por:por, destino:dest}; evento(p, por, "Enviada aos pagamentos por "+por+" ("+dest+")", agora); return ok("Compra enviada aos pagamentos.");
        }
        case "transito": case "transporte_set": {   // Em transporte (26/11/2026): como chega, responsável, previsão e observação. Pedido antigo sem esses dados continua valendo
          var lt = leTransporte(a); if(lt.erro) return recusa(lt.erro);
          if(acao==="transito"){ p.status = "EM_TRANSITO"; if(lt.t) p.transporte = Object.assign(lt.t, {por:por, em:agora}); evento(p, por, "Marcada como em trânsito"+(lt.t ? ": "+textoTransporte(p.transporte) : ""), agora); return ok("Em trânsito."); }
          if(!lt.t) return recusa("Escolha como o material chega."); p.transporte = Object.assign(lt.t, {por:por, em:agora}); evento(p, por, "Transporte atualizado por "+por+": "+textoTransporte(p.transporte), agora); return ok("Transporte atualizado.");
        }
        case "receber": {   // recebimento total ou parcial. a.itens:[{itemId, qtd}]; sem a.itens recebe tudo que falta. Dá entrada no estoque dos itens cuja classificação entra no estoque e têm material ligado
          var dre = dataOu(a.recebidoEm, hoje); if(!dre) return recusa("Data de recebimento inválida."); if(dre>hoje) return recusa("O recebimento não pode ter data no futuro.");
          var fila = [];
          // a.itens:[{itemId, qtd (aceita), recusada (recusada ou pendente de aceitação, opcional)}]; a.conferencia = {situacao:"conforme"|"divergencia", descricao, fotos:[{key, nome}]} (26/11/2026)
          if(Array.isArray(a.itens) && a.itens.length){ for(var ri = 0; ri<a.itens.length; ri++){ var x = a.itens[ri], it0 = p.itens.find(function(y){ return mesmoId(y.id, x.itemId); }); if(!it0) return recusa("Item não encontrado."); if(fila.some(function(f){ return f.it===it0; })) return recusa("Item repetido: "+it0.titulo+".");
            var q0 = vazio(x.qtd) ? 0 : num(x.qtd), qr = vazio(x.recusada) ? 0 : num(x.recusada); if(!ehInt(q0) || q0<0 || !ehInt(qr) || qr<0) return recusa("Quantidades de "+it0.titulo+" precisam ser números inteiros (0 em diante)."); if(q0+qr<1) continue;
            if(q0+qr>faltaItem(it0)) return recusa("De "+it0.titulo+" só faltam "+faltaItem(it0)+" (aceita + recusada passou disso)."); fila.push({it:it0, q:Math.round(q0), r:Math.round(qr)}); } }
          else p.itens.forEach(function(i){ if(faltaItem(i)>0) fila.push({it:i, q:faltaItem(i), r:0}); });
          if(!fila.length) return recusa(p.itens.some(function(i){ return faltaItem(i)>0; }) ? "Informe a quantidade de pelo menos um item." : "Não falta nada a receber.");
          var cf = a.conferencia || {}, sitC = cf.situacao==="divergencia" || fila.some(function(f){ return f.r>0; }) ? "divergencia" : "conforme", descC = trim(cf.descricao);
          if(sitC==="divergencia" && !descC) return recusa("Com divergência: descreva o que veio diferente."); if(descC.length>cfg.motivoMax) return recusa("A descrição passou de "+cfg.motivoMax+" caracteres.");
          var fotosC = (Array.isArray(cf.fotos) ? cf.fotos : []).filter(function(f){ return f && /^an_[a-z0-9]+$/i.test(String(f.key)); }).map(function(f){ return {key:f.key, nome:trim(f.nome)||"Foto"}; });
          var rec = {id:proximoId(ce), dia:dre, em:agora, por:por, itens:[], conferencia:{situacao:sitC, descricao:descC, fotos:fotosC}}, avisos = [], entrou = 0;
          for(var fi = 0; fi<fila.length; fi++){
            var f1 = fila[fi], i1 = f1.it, eid = null; i1.qtdRecebida += f1.q; if(f1.r) i1.qtdRecusada = (i1.qtdRecusada||0)+f1.r;
            if(f1.q>0 && entraNoEstoque(cfg, i1.classificacao)){   // só a quantidade ACEITA entra no estoque
              var mm = i1.materialId ? mat(i1.materialId) : null;
              if(!mm) avisos.push(i1.titulo+": sem material do estoque ligado, não deu entrada"); else if(cfg.entradaAoReceber){ var qe = f1.q*i1.fatorEntrada, en = entradaDeRecebimento(ce, mm, qe, dre, por, agora, {pedidoId:p.id, itemId:i1.id}, i1.valorUnitario!=null ? i1.valorUnitario/i1.fatorEntrada : null); if(en.erro) return recusa(en.erro); eid = en.mov.id; entrou++; }
            }
            rec.itens.push({itemId:i1.id, qtd:f1.q, recusada:f1.r||0, entradaId:eid});
          }
          p.recebimentos.push(rec); var completo = p.itens.every(function(i){ return faltaItem(i)===0; }); p.status = completo ? "RECEBIDA" : "RECEBIDA_PARCIAL"; p.recebidoPor = por; if(completo) p.recebidoEm = dre;
          evento(p, por, (completo ? "Recebida (total)" : "Recebida em parte")+" por "+por+" em "+formatarDia(dre)+": "+fila.map(function(f){ return f.q+" de "+f.it.titulo+(f.r ? " ("+f.r+" recusada(s) ou pendente(s))" : ""); }).join(", ")+(entrou ? " · entrada no estoque: "+entrou+" item(ns)" : "")+" · conferência: "+(sitC==="conforme" ? "conforme" : "com divergência — "+descC)+(fotosC.length ? " · "+fotosC.length+" foto(s)" : ""), agora);
          return ok((completo ? "Recebida por completo." : "Recebida em parte: ainda falta "+p.itens.reduce(function(t, i){ return t+faltaItem(i); }, 0)+".")+(entrou ? " "+entrou+" item(ns) deram entrada no estoque." : "")+(avisos.length ? " Atenção: "+avisos.join("; ")+"." : ""));
        }
        case "confirmar_recebimento": case "informar_problema": {   // só quem pediu (ou quem aprova compras); registro separado do da logística, com quem e quando
          if(!(p.solicitanteId!=null && mesmoId(a.porId, p.solicitanteId)) && !podeAprovarCompra(s, a.porId)) return recusa("Só quem pediu a compra confirma o recebimento.");
          if(acao==="confirmar_recebimento"){ p.confirmacao = Object.assign({}, p.confirmacao, {situacao:"confirmado", por:por, porId:a.porId==null ? null : a.porId, em:agora}); evento(p, por, "Recebimento confirmado pelo solicitante ("+por+").", agora); return ok("Recebimento confirmado."); }
          var dP = trim(a.descricao); if(!dP) return recusa("Descreva o problema."); if(dP.length>cfg.motivoMax) return recusa("A descrição passou de "+cfg.motivoMax+" caracteres.");
          p.confirmacao = Object.assign({}, p.confirmacao, {situacao:"problema", descricao:dP, por:por, porId:a.porId==null ? null : a.porId, em:agora}); evento(p, por, "Problema informado pelo solicitante ("+por+"): "+dP+". Nada foi desfeito: analisar.", agora);
          return ok("Problema registrado. Os responsáveis foram avisados.");
        }
        case "encerrar_saldo": {   // quantidade que não será mais entregue: sai do que falta, NÃO conta como recebida, exige motivo (26/11/2026)
          var mE = trim(a.motivo); if(!mE) return recusa("Diga o motivo de encerrar o saldo."); if(mE.length>cfg.motivoMax) return recusa("O motivo passou de "+cfg.motivoMax+" caracteres.");
          var alvo = vazio(a.itemId) ? p.itens.filter(function(i){ return faltaItem(i)>0; }) : p.itens.filter(function(i){ return mesmoId(i.id, a.itemId); }); if(!alvo.length) return recusa(vazio(a.itemId) ? "Não falta nada a receber." : "Item não encontrado.");
          var qE = vazio(a.qtd) ? null : num(a.qtd); if(qE!=null && (!ehInt(qE) || qE<1)) return recusa("A quantidade a encerrar precisa ser um número inteiro de 1 em diante.");
          var enc = []; for(var ei = 0; ei<alvo.length; ei++){ var iE = alvo[ei], fE = faltaItem(iE); if(!fE) continue; var qq = qE==null ? fE : qE; if(qq>fE) return recusa("De "+iE.titulo+" só faltam "+fE+"."); iE.qtdEncerrada = (iE.qtdEncerrada||0)+qq; enc.push(qq+" de "+iE.titulo); }
          if(!enc.length) return recusa("Não falta nada a receber.");
          p.saldosEncerrados = (p.saldosEncerrados||[]).concat([{em:agora, por:por, itens:enc, motivo:mE}]);
          var compE = p.itens.every(function(i){ return faltaItem(i)===0; }); if(compE && p.recebimentos.length){ p.status = "RECEBIDA"; if(!p.recebidoEm) p.recebidoEm = hoje; }
          evento(p, por, "Saldo encerrado por "+por+" (não será entregue): "+enc.join(", ")+". Motivo: "+mE+(compE && p.recebimentos.length ? ". Nada mais a receber." : ""), agora);
          return ok("Saldo encerrado: "+enc.join(", ")+".");
        }
        case "entregar": {
          var para = trim(a.entregueParaNome); if(!para) return recusa("Informe quem recebeu e assinou."); var den = dataOu(a.entregueEm, hoje); if(!den) return recusa("Data de entrega inválida.");
          p.status = "ENTREGUE"; p.confirmacao = {situacao:"aguardando", pedidaEm:agora}; p.entregueEm = den; p.entregueParaNome = para; p.assinaturaConfirmada = !!a.assinaturaConfirmada; evento(p, por, "Entrega confirmada por "+por+" — recebido por "+para+" em "+formatarDia(den), agora); return ok("Entrega confirmada.");
        }
        case "etiqueta": {
          var et = vazio(a.etiqueta) ? null : a.etiqueta; if(et!=null && ETIQUETAS.indexOf(et)<0) return recusa("Etiqueta desconhecida."); p.etiqueta = et; evento(p, por, et ? "Marcada como \""+ROTULO_ETIQUETA[et]+"\" por "+por : "Etiqueta de logística removida por "+por, agora); return ok(et ? "Etiqueta: "+ROTULO_ETIQUETA[et]+"." : "Etiqueta removida.");
        }
      }
      return recusa("Ação desconhecida.");
      })();
      if(resT.patch && resT.patch.ce){ cfgAviso = {acessos:ce.acessos}; marcaAviso(p, acao, stAntes, evAntes, a, agora); cfgAviso = null; }   // só a ação que deu certo vira aviso
      return resT;
    }

    // ---------------- estoque: categorias e materiais ----------------
    case "mcat_add": case "mcat_set": {
      var novoM = a.op==="mcat_add", mc = novoM ? null : porId(ce.matCategorias, a.id); if(!novoM && !mc) return recusa("Categoria não encontrada.");
      var tipoId = a.tipoId!==undefined ? a.tipoId : (mc ? mc.tipoId : null); if(!cfg.tipos.some(function(t){ return t.id===tipoId; })) return recusa("Escolha a aba."); var nmc = trim(novoM || a.nome!==undefined ? a.nome : mc.nome); if(!nmc) return recusa("Informe o nome da categoria.");
      if(ce.matCategorias.some(function(c){ return (!mc || !mesmoId(c.id, mc.id)) && c.tipoId===tipoId && norm(c.nome)===norm(nmc); })) return recusa("Já existe uma categoria com esse nome nesta aba.");
      if(novoM){ mc = {id:proximoId(ce, a), tipoId:tipoId, nome:nmc, ordem:ce.matCategorias.filter(function(c){ return c.tipoId===tipoId; }).length+1}; ce.matCategorias.push(mc); } else if(tipoId!==mc.tipoId && ce.materiais.some(function(m){ return mesmoId(m.categoriaId, mc.id); })) return recusa("A categoria tem itens: não dá para mudar de aba.");
      mc.nome = nmc; mc.tipoId = tipoId; if(a.ordem!==undefined) mc.ordem = Math.round(num(a.ordem)); return ok(novoM ? nmc+" criada." : "Categoria atualizada.");
    }
    case "mcat_del": { var mcd = porId(ce.matCategorias, a.id); if(!mcd) return recusa("Categoria não encontrada."); if(ce.materiais.some(function(m){ return mesmoId(m.categoriaId, mcd.id); })) return emUso("A categoria tem itens: mova ou exclua os itens antes."); ce.matCategorias = ce.matCategorias.filter(function(x){ return x!==mcd; }); return ok("Categoria removida."); }
    case "mat_add": {
      var cat = porId(ce.matCategorias, a.categoriaId); if(!cat) return recusa("Escolha a categoria."); var nmm = trim(a.material); if(!nmm) return recusa("Informe o material."); var unm = padronizarUnidade(a.unidade); if(!unm) return recusa("Informe a unidade (ex.: unid, caixa, pacote).");
      if(!ehInt(a.estoqueMinimo===undefined ? 0 : a.estoqueMinimo) || num(a.estoqueMinimo===undefined ? 0 : a.estoqueMinimo)<0) return recusa("O estoque mínimo precisa ser um inteiro de 0 em diante."); if(a.fornecedorId && !porId(ce.fornecedores, a.fornecedorId)) return recusa("Fornecedor não encontrado.");
      var numero = ce.materiais.filter(function(m){ return mesmoId(m.categoriaId, cat.id); }).reduce(function(t, m){ return Math.max(t, m.numero); }, 0)+1;
      var nm2 = {id:proximoId(ce, a), categoriaId:cat.id, numero:numero, material:nmm, unidade:unm, fornecedorId:a.fornecedorId||null, fornecedor:fornNome(a.fornecedorId, a.fornecedor), estoqueMinimo:Math.round(num(a.estoqueMinimo)), estoqueAtual:0, atualizadoEm:null, ultimaContagem:null, ultimoCusto:null, parado:false, situacao:"NAO_PRECISA_COMPRAR", observacoes:trim(a.observacoes)};
      ce.materiais.push(nm2); logMat(ce, nm2, "CRIADO", "", por, agora);
      if(a.foto && a.foto.key && /^an_[a-z0-9]{6,40}$/.test(String(a.foto.key))){ nm2.foto = {key:String(a.foto.key), nome:trim(a.foto.nome)||"foto.jpg", em:agora, por:por}; logMat(ce, nm2, "FOTO_INCLUIDA", nm2.foto.nome, por, agora); }   // foto já no cadastro (16/11/2026)
      return ok(nmm+" cadastrado (nº "+numero+"). O estoque começa em 0 até a primeira contagem.");
    }
    case "mat_set": {
      var m2 = mat(); if(!m2) return recusa("Material não encontrado."); var dif = [], rot = {material:"Material", unidade:"Unidade", fornecedor:"Fornecedor", estoqueMinimo:"Estoque mínimo", observacoes:"Observações", categoria:"Categoria"};
      if(a.material!==undefined && !trim(a.material)) return recusa("Informe o material."); if(a.unidade!==undefined && !trim(a.unidade)) return recusa("Informe a unidade."); if(a.estoqueMinimo!==undefined && (!ehInt(a.estoqueMinimo) || num(a.estoqueMinimo)<0)) return recusa("O estoque mínimo precisa ser um inteiro de 0 em diante.");
      if(a.fornecedorId && !porId(ce.fornecedores, a.fornecedorId)) return recusa("Fornecedor não encontrado."); var nova = a.categoriaId!==undefined && !mesmoId(a.categoriaId, m2.categoriaId) ? porId(ce.matCategorias, a.categoriaId) : null; if(a.categoriaId!==undefined && !mesmoId(a.categoriaId, m2.categoriaId) && !nova) return recusa("Categoria não encontrada.");
      var troca = function(k, nv){ if(nv!==m2[k]){ dif.push(rot[k]+": \""+(m2[k]===""||m2[k]==null ? "—" : m2[k])+"\" → \""+(nv===""||nv==null ? "—" : nv)+"\""); m2[k] = nv; } };
      if(a.material!==undefined) troca("material", trim(a.material)); if(a.unidade!==undefined) troca("unidade", padronizarUnidade(a.unidade)); if(a.estoqueMinimo!==undefined) troca("estoqueMinimo", Math.round(num(a.estoqueMinimo))); if(a.observacoes!==undefined) troca("observacoes", trim(a.observacoes));
      if(a.fornecedorId!==undefined || a.fornecedor!==undefined){ m2.fornecedorId = a.fornecedorId||null; troca("fornecedor", fornNome(a.fornecedorId, a.fornecedor!==undefined ? a.fornecedor : m2.fornecedor)); }
      if(nova){ var antigaNome = nomeDe(ce.matCategorias, m2.categoriaId, ""); m2.categoriaId = nova.id; m2.numero = ce.materiais.filter(function(m){ return m!==m2 && mesmoId(m.categoriaId, nova.id); }).reduce(function(t, m){ return Math.max(t, m.numero); }, 0)+1; dif.push("Categoria: \""+antigaNome+"\" → \""+nova.nome+"\" (novo nº "+m2.numero+")"); }   // o original mantinha o nº antigo e podia repetir: aqui renumera
      if(!dif.length) return ok("Nada mudou."); logMat(ce, m2, "EDITADO", dif.join("; "), por, agora); return ok("Material atualizado.");
    }
    case "fornecedores_padronizar": {   // 17/11/2026: idempotente. Renomeia o cadastro para o nome padrão, cadastra quem falta (materiais e compras) e liga cada material e cada compra ao cadastro. O nome antigo do material fica na linha do tempo.
      var alt = 0, novosF = 0;
      var achaF = function(n){ var k = norm(n); return ce.fornecedores.filter(function(z){ return norm(z.nome)===k; })[0] || null; };
      ce.fornecedores.forEach(function(f0){ var n0 = padronizarFornecedor(f0.nome); if(n0 && n0!==f0.nome){ var outro = achaF(n0); if(!outro || outro===f0){ f0.nome = n0; alt++; } } });
      var garanteF = function(txt){ var n1 = padronizarFornecedor(txt); if(!n1) return null; var f1 = achaF(n1); if(!f1){ f1 = {id:proximoId(ce), nome:n1, documento:"", telefone:"", email:"", contato:"", observacao:"", ativo:true}; ce.fornecedores.push(f1); novosF++; } return f1; };
      ce.materiais.forEach(function(mm){ var f2 = garanteF(mm.fornecedor); if(f2 && (mm.fornecedor!==f2.nome || !mesmoId(mm.fornecedorId, f2.id))){ if(mm.fornecedor!==f2.nome) logMat(ce, mm, "EDITADO", "Fornecedor padronizado: \""+(mm.fornecedor||"—")+"\" → \""+f2.nome+"\"", por, agora); mm.fornecedor = f2.nome; mm.fornecedorId = f2.id; alt++; } });
      ce.pedidos.forEach(function(pp){ var f3 = pp.fornecedorId ? porId(ce.fornecedores, pp.fornecedorId) : garanteF(pp.fornecedorNome); if(f3 && (pp.fornecedorNome!==f3.nome || !mesmoId(pp.fornecedorId, f3.id))){ pp.fornecedorNome = f3.nome; pp.fornecedorId = f3.id; alt++; } else if(!f3 && !pp.fornecedorId && trim(pp.fornecedorNome) && !padronizarFornecedor(pp.fornecedorNome)){ pp.fornecedorNome = ""; alt++; } });   // "SEM FORNECEDOR" escrito à mão vira vazio
      if(!alt && !novosF) return recusa("Os fornecedores já estão padronizados."); return ok(alt+(alt===1 ? " registro ajustado" : " registros ajustados")+(novosF ? " e "+novosF+(novosF===1 ? " fornecedor cadastrado." : " fornecedores cadastrados.") : "."));
    }
    case "mat_unidades_padronizar": {   // 17/11/2026: regrava a unidade de TODOS os materiais no padrão. Idempotente: o que já está certo não muda. O texto antigo fica na linha do tempo de cada material.
      var mudou = 0; ce.materiais.forEach(function(mm){ var nova2 = padronizarUnidade(mm.unidade); if(nova2 && nova2!==mm.unidade){ logMat(ce, mm, "EDITADO", "Unidade padronizada: \""+mm.unidade+"\" → \""+nova2+"\"", por, agora); mm.unidade = nova2; mudou++; } });
      if(!mudou) return recusa("Todas as unidades já estão no padrão."); return ok(mudou+(mudou===1 ? " material teve" : " materiais tiveram")+" a unidade padronizada.");
    }
    case "mat_parado": { var m3 = mat(); if(!m3) return recusa("Material não encontrado."); m3.parado = a.parado!==false; logMat(ce, m3, "EDITADO", m3.parado ? "Marcado como parado" : "Voltou a ser ativo", por, agora); return ok(m3.parado ? "Material parado: sai dos alertas." : "Material voltou a ser ativo."); }
    case "mat_situacao": { var m4 = mat(); if(!m4) return recusa("Material não encontrado."); if(SITUACOES.indexOf(a.situacao)<0) return recusa("Situação desconhecida."); m4.situacao = a.situacao; return ok("Situação: "+ROTULO_SITUACAO[a.situacao]+"."); }
    case "mat_obs": { var m5 = mat(); if(!m5) return recusa("Material não encontrado."); var ob = trim(a.texto); if(!ob) return recusa("Escreva a observação."); logMat(ce, m5, "OBSERVACAO", ob+(a.autor ? " ("+trim(a.autor)+")" : ""), por, agora); return ok("Observação anotada."); }
    case "mat_del": {
      var m6 = mat(); if(!m6) return recusa("Material não encontrado."); if(ce.solicitacoes.some(function(x){ return mesmoId(x.materialId, m6.id); })) return emUso("Esse material tem compra registrada: marque como parado em vez de excluir.");
      if(ce.pedidos.some(function(p){ return p.itens.some(function(i){ return mesmoId(i.materialId, m6.id); }); })) return emUso("Há pedidos de compra ligados a esse material: marque como parado em vez de excluir.");
      logMat(ce, m6, "EXCLUIDO", "", por, agora); ce.movimentos = ce.movimentos.filter(function(x){ return !mesmoId(x.materialId, m6.id); }); ce.materiais = ce.materiais.filter(function(x){ return x!==m6; }); return ok("Material excluído.");
    }

    // ---------------- estoque: contagem e movimentos ----------------
    case "estoque_contagem": {   // sobrescreve o estoque atual com o valor contado (o saldo esperado era outro: a diferença vira consumo ou sobra)
      var mc1 = mat(); if(!mc1) return recusa("Material não encontrado."); if(!ehInt(a.valor) || num(a.valor)<0) return recusa("A contagem precisa ser um número inteiro de 0 em diante."); var quem = trim(a.quem); if(!quem) return recusa("Informe quem contou.");
      var dct = dataOu(a.data, hoje); if(!dct) return recusa("Data da contagem inválida."); if(dct>hoje) return recusa("A contagem não pode ter data no futuro."); if(cfg.bloquearContagemRetroativa && mc1.ultimaContagem && dct<mc1.ultimaContagem) return recusa("Já existe contagem mais nova ("+formatarDia(mc1.ultimaContagem)+"): uma contagem antiga faria o estoque voltar.");
      var rc = movimenta(ce, mc1, "contagem", Math.round(num(a.valor)), {data:dct, agora:agora, por:por, quem:quem, motivo:a.motivo}); if(rc.erro) return recusa(rc.erro); var d1 = rc.mov.delta;
      return ok(mc1.material+": "+rc.mov.saldoApos+(d1<0 ? " (consumiu "+(-d1)+")" : d1>0 ? " (sobrou "+d1+" a mais)" : " (igual ao esperado)")+".");
    }
    case "estoque_mov": {   // entrada, saída ou ajuste avulso. qtd inteira; ajuste com sinal e motivo obrigatório
      var m7 = mat(a.materialId!==undefined ? a.materialId : a.id); if(!m7) return recusa("Material não encontrado."); if(["entrada", "saida", "ajuste"].indexOf(a.tipo)<0) return recusa("Escolha entrada, saída ou ajuste."); var q2 = num(a.qtd);
      if(!ehInt(a.qtd) || (a.tipo==="ajuste" ? q2===0 : q2<1)) return recusa(a.tipo==="ajuste" ? "Informe o ajuste (inteiro, diferente de 0; use sinal de menos para tirar)." : "A quantidade precisa ser um inteiro de 1 em diante."); if(a.tipo==="ajuste" && !trim(a.motivo)) return recusa("Diga o motivo do ajuste.");
      if(trim(a.motivo).length>cfg.motivoMax) return recusa("O motivo passou de "+cfg.motivoMax+" caracteres."); var dmv = dataOu(a.data, hoje); if(!dmv) return recusa("Data inválida."); if(dmv>hoje) return recusa("A data não pode ser no futuro.");
      var rm = movimenta(ce, m7, a.tipo, Math.round(q2), {data:dmv, agora:agora, por:por, quem:a.quem, motivo:a.motivo}); if(rm.erro) return recusa(rm.erro); if(a.tipo==="entrada" && a.custoUnit!==undefined && !vazio(a.custoUnit) && num(a.custoUnit)>=0) m7.ultimoCusto = r2(num(a.custoUnit));
      return ok(ROTULO_MOV[a.tipo]+" lançada: "+m7.material+" agora com "+rm.mov.saldoApos+".");
    }
    case "estoque_mov_estornar": {   // não apaga: cria o lançamento contrário (ajuste) e marca o original
      var mo = ce.movimentos.find(function(x){ return mesmoId(x.id, a.id); }); if(!mo) return recusa("Lançamento não encontrado."); if(mo.tipo==="contagem") return recusa("Contagem não se estorna: faça uma nova contagem."); if(mo.estornado) return recusa("Esse lançamento já foi estornado.");
      var m8 = mat(mo.materialId); if(!m8) return recusa("Material não encontrado."); var re = movimenta(ce, m8, "ajuste", -mo.delta, {data:hoje, agora:agora, por:por, motivo:"Estorno do lançamento nº "+mo.id+(trim(a.motivo) ? ": "+trim(a.motivo) : ""), ref:{estornoDe:mo.id}}); if(re.erro) return recusa(re.erro);
      mo.estornado = true; return ok("Lançamento estornado: "+m8.material+" agora com "+re.mov.saldoApos+".");
    }

    // ---------------- estoque: solicitação de compra por item ----------------
    // ---------------- TABELA DE PREÇOS (etapa 1, 16/11/2026; regras e contas em domain/tabela-precos.js) ----------------
    // Só quem opera Compras grava (a tela manda a.opera, como o podeAutorizar). Toda mudança vai para ce.logPrecos com campo, valor anterior e novo.
    case "preco_salvar": case "preco_situacao": case "preco_del": case "forn_condicoes": {
      if(!a.opera) return recusa("Só quem opera as Compras (Diretoria, Financeiro e Autorizador) cadastra e altera preços.");
      ce.precos = ce.precos || []; ce.logPrecos = ce.logPrecos || [];
      var nomeF = function(id){ return nomeDe(ce.fornecedores, id, "—"); }, nomeC = function(id){ return nomeDe(ce.categorias, id, "—"); };
      var registra = function(prodId, fornId, linhas){ linhas.forEach(function(l){ ce.logPrecos.push({id:proximoId(ce), produtoId:prodId, fornecedorId:fornId, opcaoId:l.opcaoId||null, campo:l.campo, antes:l.antes, depois:l.depois, por:por, em:agora}); }); };
      if(a.op==="forn_condicoes"){   // valor mínimo do pedido: condição ÚNICA do fornecedor
        var fc = porId(ce.fornecedores, a.id); if(!fc) return recusa("Fornecedor não encontrado.");
        var pm = numeroBr(a.pedidoMinimo); if(pm!==null && !(pm>0)) return recusa("O valor mínimo do pedido precisa ser maior que zero (ou fique vazio).");
        var obsC = trim(a.obsComercial), antesPm = fc.pedidoMinimo==null ? null : fc.pedidoMinimo, linhasC = [];
        if(antesPm!==pm) linhasC.push({campo:"Valor mínimo do pedido", antes:antesPm==null ? "—" : reaisBr(antesPm), depois:pm==null ? "—" : reaisBr(pm)});
        if(trim(fc.obsComercial)!==obsC) linhasC.push({campo:"Condições comerciais", antes:trim(fc.obsComercial)||"—", depois:obsC||"—"});
        if(!linhasC.length) return ok("Nada mudou.");
        fc.pedidoMinimo = pm; fc.obsComercial = obsC; registra(null, fc.id, linhasC); return ok("Condições de "+fc.nome+" salvas.");
      }
      if(a.op==="preco_situacao"){
        var ps = porId(ce.precos, a.id); if(!ps) return recusa("Produto não encontrado."); var at = a.ativo!==false; if(!!ps.ativo===at) return ok("Nada mudou.");
        registra(ps.id, ps.fornecedorId, [{campo:"Situação", antes:ps.ativo ? "Ativo" : "Arquivado", depois:at ? "Ativo" : "Arquivado"}]); ps.ativo = at;   // situação não muda a "última atualização comercial"
        return ok(at ? ps.nome+" reativado." : ps.nome+" arquivado.");
      }
      if(a.op==="preco_del"){
        var pdl = porId(ce.precos, a.id); if(!pdl) return recusa("Produto não encontrado.");
        if(usoDoProduto(ce, pdl.id)) return recusa("Esse produto já foi usado em compra: arquive em vez de excluir (o histórico fica guardado).");
        registra(pdl.id, pdl.fornecedorId, [{campo:"Produto excluído", antes:pdl.nome, depois:"—"}]); ce.precos = ce.precos.filter(function(x){ return x!==pdl; });
        return ok(pdl.nome+" excluído.");
      }
      // preco_salvar: a.id vazio = produto novo. a.opcoes traz TODAS as opções (as que têm id são as já gravadas; as sem id são novas)
      var velho = a.id!=null && a.id!=="" ? porId(ce.precos, a.id) : null; if(a.id!=null && a.id!=="" && !velho) return recusa("Produto não encontrado.");
      var modelo = a.modelo, faixa = modelo==="faixa";
      var ops = (a.opcoes||[]).map(function(o){ var n = normalizarOpcao(o, faixa); if(n.id==null || !velho || !(velho.opcoes||[]).some(function(x){ return mesmoId(x.id, n.id); })) n.id = proximoId(ce); return n; });
      if(velho) for(var vo = 0; vo<(velho.opcoes||[]).length; vo++){ var ov = velho.opcoes[vo]; if(!ops.some(function(o){ return mesmoId(o.id, ov.id); }) && usoDaOpcao(ce, ov.id)) return recusa("Uma opção de preço já foi usada em compra e não pode ser removida."); }
      var novoP = {id:velho ? velho.id : proximoId(ce), fornecedorId:a.fornecedorId, nome:trim(a.nome), codigo:trim(a.codigo), categoriaId:vazio(a.categoriaId) ? null : a.categoriaId, unidade:a.unidade,
        unidadesPorEmb:numeroBr(a.unidadesPorEmb), qtdMinima:numeroBr(a.qtdMinima), obs:trim(a.obs), ativo:velho ? (a.ativo===undefined ? velho.ativo : a.ativo!==false) : a.ativo!==false, modelo:modelo, opcoes:ops,
        materialId:velho ? (velho.materialId||null) : null, foto:velho ? (velho.foto||null) : null,   // etapa 2: preparados, sem tela
        criadoEm:velho ? velho.criadoEm : agora, criadoPor:velho ? velho.criadoPor : por, atualizadoEm:velho ? velho.atualizadoEm : agora, atualizadoPor:velho ? velho.atualizadoPor : por};
      if(novoP.categoriaId!=null && !porId(ce.categorias, novoP.categoriaId)) return recusa("Categoria não encontrada.");
      var erroV = validarProduto(novoP, ce.fornecedores); if(erroV) return recusa(erroV);
      if(ce.precos.some(function(x){ return x!==velho && mesmoId(x.fornecedorId, novoP.fornecedorId) && norm(x.nome)===norm(novoP.nome) && norm(x.codigo)===norm(novoP.codigo); })) return recusa("Esse produto já está cadastrado nesse fornecedor.");
      var dif = diferencas(velho, novoP, {forn:nomeF, cat:nomeC});
      if(velho && !dif.length) return ok("Nada mudou.");
      var soSituacao = dif.length && dif.every(function(l){ return l.campo==="Situação"; });
      if(!velho || !soSituacao){ novoP.atualizadoEm = agora; novoP.atualizadoPor = por; }   // última atualização COMERCIAL: muda só quando dado ou preço muda
      if(velho){ ce.precos[ce.precos.indexOf(velho)] = novoP; registra(novoP.id, novoP.fornecedorId, dif); }
      else { ce.precos.push(novoP); registra(novoP.id, novoP.fornecedorId, [{campo:"Produto cadastrado", antes:"—", depois:novoP.nome+" · "+rotuloLista(UNIDADES_PRECO, novoP.unidade)+" · "+ops.length+(ops.length===1 ? " opção de preço" : " opções de preço")}]); }
      return ok(velho ? "Produto e preços atualizados." : novoP.nome+" cadastrado na tabela de preços.");
    }
    case "estoque_pedir": {   // CARRINHO DO CARTÃO (16/11/2026): vira um PEDIDO da área de Compras ligado ao material (item.materialId), com o retrato do estoque congelado em p.origem
      var mp = mat(a.materialId); if(!mp) return recusa("Material não encontrado.");
      if(!ehInt(a.quantidade) || num(a.quantidade)<1) return recusa("A quantidade precisa ser um inteiro de 1 em diante.");
      if(a.fornecedorId && !porId(ce.fornecedores, a.fornecedorId)) return recusa("Fornecedor não encontrado.");
      var abM = andamentoMaterial({ce:ce}, mp.id).abertas;
      if(abM.length && !a.forcar) return recusa("Esse material já tem "+abM.length+(abM.length===1 ? " compra em andamento" : " compras em andamento")+". Confira antes de pedir outra.");
      var catM = porId(ce.matCategorias, mp.categoriaId), qtdM = Math.round(num(a.quantidade)), fidM = a.fornecedorId || mp.fornecedorId || null;
      var npM = novoPedido(ce, {titulo:mp.material, itens:[{titulo:mp.material, quantidade:qtdM, unidade:unidadeDoMaterial(mp.unidade), materialId:mp.id, classificacao:"material"}], observacao:trim(a.observacao),
        fornecedorId:fidM, fornecedorNome:fornNome(fidM, mp.fornecedor), urgencia:a.urgencia, status:"NAO_VERIFICADA", solicitadoEm:agora}, agora, por, false);
      // valores do momento do pedido: NUNCA mudam depois (o saldo e o mínimo de hoje aparecem à parte na tela). O mínimo não vira quantidade a comprar.
      npM.origem = {tipo:"estoque", materialId:mp.id, material:mp.material, unidade:mp.unidade||"", categoria:catM ? catM.nome : "", aba:catM ? nomeDe(cfg.tipos, catM.tipoId, "") : "", saldo:mp.estoqueAtual, minimo:mp.estoqueMinimo, quantidade:qtdM, em:agora, por:por, foto:mp.foto ? {key:mp.foto.key, nome:mp.foto.nome} : null};
      evento(npM, por, "Pedida pelo Estoque de material (saldo "+mp.estoqueAtual+", mínimo "+mp.estoqueMinimo+")", agora);
      npM.solicitanteId = a.porId==null ? null : a.porId; ce.pedidos.push(npM);
      logMat(ce, mp, "COMPRA_PEDIDA", "Compra #"+npM.id+": "+qtdM+(mp.unidade ? " "+mp.unidade : "")+" (saldo "+mp.estoqueAtual+", mínimo "+mp.estoqueMinimo+")"+(abM.length ? " · já havia "+abM.length+" em andamento" : "")+(trim(a.observacao) ? " · "+trim(a.observacao) : ""), por, agora);
      return ok("Compra #"+npM.id+" pedida: já aparece em Compras como Solicitada.");
    }
    case "mat_foto": {   // FOTO DO MATERIAL (16/11/2026): a.foto = {key, nome} (incluir ou trocar) ou null (remover). O arquivo fica no servidor (/api/anexos, módulo ce); aqui só a chave
      var mf = mat(); if(!mf) return recusa("Material não encontrado.");
      var fNova = a.foto && a.foto.key ? {key:String(a.foto.key), nome:trim(a.foto.nome)||"foto.jpg", em:agora, por:por} : null;
      if(fNova && !/^an_[a-z0-9]{6,40}$/.test(fNova.key)) return recusa("Foto inválida.");
      if(!fNova && !mf.foto) return recusa("Esse material não tem foto.");
      var acF = !fNova ? "FOTO_REMOVIDA" : mf.foto ? "FOTO_TROCADA" : "FOTO_INCLUIDA";
      mf.foto = fNova; logMat(ce, mf, acF, fNova ? fNova.nome : "", por, agora);
      return ok(!fNova ? "Foto removida." : acF==="FOTO_TROCADA" ? "Foto trocada." : "Foto incluída.");
    }
    case "sol_add": {
      var m9 = mat(a.materialId); if(!m9) return recusa("Material não encontrado."); if(!ehInt(a.quantidade) || num(a.quantidade)<1) return recusa("A quantidade precisa ser um inteiro de 1 em diante."); if(a.fornecedorId && !porId(ce.fornecedores, a.fornecedorId)) return recusa("Fornecedor não encontrado.");
      var ns2 = {id:proximoId(ce, a), materialId:m9.id, quantidade:Math.round(num(a.quantidade)), status:"SOLICITADO", solicitadoPor:por, solicitadoEm:agora, decididoPor:null, decididoEm:null, observacao:trim(a.observacao), dataCompra:null, dataPrevisaoChegada:null, dataRecebimento:null,
        valor:null, vencimento:null, formaPagamento:null, fornecedorId:a.fornecedorId||(m9.fornecedorId||null), pago:false, entradaId:null};
      ce.solicitacoes.push(ns2); m9.situacao = "SOLICITADO"; return ok("Compra solicitada: "+ns2.quantidade+" de "+m9.material+".");
    }
    case "sol_decidir": {   // decisão é única: só SOLICITADO pode ser decidida
      var x1 = sol(); if(!x1) return recusa("Solicitação não encontrada."); if(["APROVADO", "RECUSADO", "SEGURAR"].indexOf(a.status)<0) return recusa("Escolha aprovar, recusar ou segurar."); if(x1.status!=="SOLICITADO") return recusa("Essa solicitação já foi decidida: só dá para decidir uma vez.");
      var m10 = mat(x1.materialId); x1.status = a.status; if(a.observacao!==undefined && trim(a.observacao)) x1.observacao = trim(a.observacao); x1.decididoPor = por; x1.decididoEm = agora; if(m10) m10.situacao = SITUACAO_APOS_DECISAO[a.status];
      return ok("Solicitação "+ROTULO_SOL[a.status].toLowerCase()+".");
    }
    case "sol_set": {   // dados da compra: só com a solicitação APROVADO ou RECEBIDO. Preencher recebimento marca RECEBIDO e (config) dá entrada no estoque
      var x2 = sol(); if(!x2) return recusa("Solicitação não encontrada."); if(x2.status!=="APROVADO" && x2.status!=="RECEBIDO") return recusa("Só dá para preencher os dados da compra depois de aprovada.");
      if(a.quantidade!==undefined && (!ehInt(a.quantidade) || num(a.quantidade)<1)) return recusa("A quantidade precisa ser um inteiro de 1 em diante."); if(x2.entradaId && a.quantidade!==undefined && Math.round(num(a.quantidade))!==x2.quantidade) return recusa("A entrada no estoque já foi feita: estorne o lançamento antes de mudar a quantidade.");
      var dts = {}; var bad = ["dataCompra", "dataPrevisaoChegada", "dataRecebimento", "vencimento"].some(function(k){ if(a[k]===undefined) return false; var d = dataOu(a[k], null); if(d===undefined){ dts.erro = k; return true; } dts[k] = d||null; return false; }); if(bad) return recusa("Data inválida ("+dts.erro+").");
      if(a.valor!==undefined && !vazio(a.valor) && num(a.valor)<0) return recusa("O valor não pode ser negativo."); if(a.formaPagamento && FORMAS_PAGAMENTO.indexOf(a.formaPagamento)<0) return recusa("Forma de pagamento desconhecida."); if(a.fornecedorId && !porId(ce.fornecedores, a.fornecedorId)) return recusa("Fornecedor não encontrado.");
      var recebendo = dts.dataRecebimento!==undefined && dts.dataRecebimento!==null, m11 = mat(x2.materialId), aviso2 = "";
      if(dts.dataRecebimento===null && x2.entradaId) return recusa("A entrada no estoque já foi feita: estorne o lançamento antes de limpar o recebimento.");
      if(a.quantidade!==undefined) x2.quantidade = Math.round(num(a.quantidade)); ["dataCompra", "dataPrevisaoChegada", "vencimento"].forEach(function(k){ if(dts[k]!==undefined) x2[k] = dts[k]; });
      if(a.valor!==undefined) x2.valor = vazio(a.valor) ? null : r2(num(a.valor)); if(a.formaPagamento!==undefined) x2.formaPagamento = a.formaPagamento||null; if(a.fornecedorId!==undefined) x2.fornecedorId = a.fornecedorId||null; if(a.pago!==undefined) x2.pago = !!a.pago;
      if(dts.dataRecebimento===null){ x2.dataRecebimento = null; if(x2.status==="RECEBIDO") x2.status = "APROVADO"; }
      if(recebendo){
        x2.dataRecebimento = dts.dataRecebimento; x2.status = "RECEBIDO"; if(m11) m11.situacao = "NAO_PRECISA_COMPRAR";
        if(m11 && cfg.entradaAoReceber && !x2.entradaId){ var en2 = entradaDeRecebimento(ce, m11, x2.quantidade, dts.dataRecebimento, por, agora, {solicitacaoId:x2.id}, x2.valor!=null ? x2.valor/x2.quantidade : null); if(en2.erro) return recusa(en2.erro); x2.entradaId = en2.mov.id; aviso2 = " Entraram "+x2.quantidade+" no estoque de "+m11.material+"."; }
      }
      return ok(recebendo ? "Recebimento registrado."+aviso2 : "Dados da compra salvos.");
    }
    default: return recusa("Ação desconhecida.");
  }
}

export { ehCategoriaGrafica, ceDemo, ceMigrar, ceReduz, hojeSP, agoraSP, somaDias, diasEntre,
  CONFIG_PADRAO, STATUS_PEDIDO, ROTULO_STATUS, TOM_STATUS, FUNIL_STATUS, HISTORICO_STATUS, PAGAVEL_STATUS, ETIQUETA_ELEGIVEL, ETIQUETAS, ROTULO_ETIQUETA, UNIDADES, ROTULO_UNIDADE, URGENCIAS, ROTULO_URGENCIA, TIPOS_ENTREGA, ROTULO_ENTREGA,
  FORMAS_PAGAMENTO, ROTULO_FORMA, FORMAS_PLANO, ROTULO_FORMA_PLANO, MOTIVOS_ORCAMENTO, ROTULO_MOTIVO_ORC, PAPEIS_COMPRAS, ROTULO_PAPEL, CAPS_COMPRAS, TRANSICOES,
  FORMAS_DISP, ROTULO_FORMA_DISP, FORMAS_SEM_NF, REF_PRAZO, ETAPA_ANALISE, etapaFinanceira, rotuloStatusDe, faltaItem, limiteDe, aguardandoEntrega, pagamentoFinalizado, semArquivoNF, rowsDe, linhasDoPlano, gerarParcelasPlano, lerPrazos, planoDoEnvio, ajustarPlanoAoValor, nfPendente, semNotaFiscal, MODOS_TRANSPORTE, ROTULO_TRANSPORTE, quemRetira, textoTransporte, textoFormaDisp, pendenciasAnalise, rotuloRefPrazo, avisosDoPedido,
  SITUACOES, ROTULO_SITUACAO, ANDAMENTOS, ROTULO_ANDAMENTO, ANDAMENTO_DO_PEDIDO, andamentoMaterial, comprasDoMaterial, STATUS_SOLICITACAO, ROTULO_SOL, STATUS_MATERIAL, ROTULO_STATUS_MAT, TIPOS_MOV, ROTULO_MOV, CAPS_ESTOQUE, ROTULO_CAP_ESTOQUE,
  formatarReais, formatarDia, formatarDataHora, formatarHoras, padronizarUnidade, padronizarFornecedor, estoqueDaSolicitacao,
  papelCompras, podeCompras, veFunilCompleto, podeAprovarCompra, podeEfetuarCompra, podeEditarPlano, capacidadesEstoque, podeEstoque,
  rotuloConta, rotuloCnpj, opcoesCnpj, contasDoCnpj, orcamentosExigidos, textoOrcamentos, entraNoEstoque, planoSituacao, totalDaCompra, compraParaPedidoPagamentos, compraParaOrientacoes,
  pedidoAtrasado, acoesDoPedido, podeAcaoPedido, ehSolicitante, pedidoVista, listarPedidos, pedidoDe, indicadoresPedidos, dashboardCompras, pagamentosAPagar,
  saldoMaterial, statusMaterial, materialVisto, alertasDoTipo, agruparPorStatus, resumoAba, dashboardGeral, consumoDoMes, movimentosDe, historicoMaterial, listarSolicitacoes, proximaContagem, listaParaComprar };
