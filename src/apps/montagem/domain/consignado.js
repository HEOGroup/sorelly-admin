import { tabelaFuncDoDia, tabelaFuncAnterior } from "@/apps/montagem/domain/comissao-funcionarias";
// Sorelly Admin · montagem e bipagem — domain/consignado.js
// Regras de comissão, brinde e remarcação do consignado (revendedoras) e cálculo do acerto.
// Cada kit "carimba" a versão de regras vigente no momento em que é criado (ver reducer ADD_KIT);
// o acerto daquele kit sempre usa a versão carimbada, mesmo que as regras já tenham mudado.
// Tudo que é número de regra mora dentro da versão (editável na tela admin "Regras do consignado" e lido pelo app).

// Régua oficial de comissão e brinde: faixa de venda líquida → comissão e brindes. O teto de cada faixa inclui o centavo.
var FAIXAS_OFICIAIS = [
  {min:300,  pct:15, bn:0,   bb:0},
  {min:500,  pct:25, bn:44,  bb:32},   // 26/10/2026 (Marcus): brinde da faixa de R$ 500 a 699 era 48/68
  {min:700,  pct:30, bn:88,  bb:96},
  {min:1000, pct:35, bn:118, bb:122},
  {min:1600, pct:40, bn:196, bb:144},
  {min:2500, pct:40, bn:312, bb:188},
  {min:5000, pct:45, bn:368, bb:232},
  {min:7000, pct:45, bn:442, bb:282}
];

// Remarcação: desconto na comissão (pontos percentuais) e no brinde (% proporcional em cada categoria, Normal e BB).
// "Vez" reinicia a cada kit novo e só conta remarcações SEM isenção (cada remarcação pode ser marcada isenta, com motivo —
// ex.: falecimento na família — e nesse caso não pesa nem avança a escada abaixo). Da última linha em diante repete.
var REMARCACAO = [
  {comissaoPct:5, brindePct:15},
  {comissaoPct:8, brindePct:50},
  {comissaoPct:15, brindePct:100}
];

// Pagamento do acerto: tem que ser integral. "max" = % que faltou pagar até o qual aquele fator de brinde vale;
// acima da última linha não tem direito a brindes.
var FATOR_BRINDE_PAGAMENTO = [{max:0, fator:1}, {max:5, fator:0.8}, {max:10, fator:0.5}];
function fatorBrindePagamento(pctFaltante, tabela){
  var f = (tabela || FATOR_BRINDE_PAGAMENTO).find(function(x){ return pctFaltante<=x.max; });
  return f ? f.fator : 0;
}

// Taxa de deslocamento: cobrada em venda líquida abaixo de "taxaAbaixoDe" (gerais), pela faixa. Soma no que ela paga.
var TAXA_BAIXA_VENDA = [{min:0, taxa:35}];   // 07/10/2026 (Marcus): taxa só abaixo de R$ 300, R$ 35 fixo; a faixa de R$ 20 saiu
function taxaBaixaVenda(vendaLiquida, versao){
  var g = (versao && versao.gerais) || REGRAS_GERAIS_OFICIAIS;
  if(vendaLiquida >= (g.taxaAbaixoDe!=null ? g.taxaAbaixoDe : REGRAS_GERAIS_OFICIAIS.taxaAbaixoDe)) return 0;   // venda 0 (informada) também paga a taxa; quem não informou venda nem chega aqui (ver calcularAcerto)
  var tab = ((versao && versao.taxaBaixa) || TAXA_BAIXA_VENDA).slice().sort(function(a,b){return b.min-a.min;});
  var f = tab.find(function(x){ return vendaLiquida>=x.min; });
  return f ? f.taxa : 0;
}

// Contas usadas pra registrar como a revendedora pagou o acerto — a "Descrição" é o código oficial da conta, vira coluna
// no Consolidado. Lista oficial passada pela Sorelly (uma por forma de pagamento, na tela "Lançar um pagamento").
var CONTAS_PAGAMENTO = {
  pix: ["PIX - POINT","PIX - ITAÚ - 59","PIX H&O","PIX - SAFRA - SERENITY - 59","PIX - DEVMASTER","PIX - CAIXA - 46",
    "PIX - BANHO","PIX - SAFRA - SHOPPING - 46","PIX - TUCANO","PIX - STONE - 46","PIX - 3D ACRILICOS","PIX - UNICRED - 46",
    "PIX CHARME","PIX - SICREDI - SHOPPING 46","PIX ELLOS BRUTOS","PIX - CAIXA ECONÔMICA - ANAMARIA","PIX ART ELLO",
    "PIX - SANTANDER - ANAMARIA","PIX - MADEIRA COR","PIX - LUCAS - PF","PIX PRESTADORES DE SERVIÇOS","PIX - ANA BEATRIZ - PF",
    "PIX LINDA","PIX - MARCUS HESS - PF","PIX - OFFICE GRAF LTDA","PIX - ITAÚ PJ - MARCO","PIX REPRESENTANTES",
    "PIX - ITAÚ PF - MARCO ANTÔNIO","PIX - SICREDI - AXIS","PIX SAFRA 34","PIX - SICREDI - SERENITY - 59","CAIXA ECONÔMICA HABITAÇÃO",
    // 12/11/2026: contas que estavam em Chaves Pix dos bancos e faltavam na calculadora
    "PIX - ITAÚ - 34","PIX - CAIXA - 34","PIX - UNICRED - 34","PIX - BRADESCO - 46","PIX - BRADESCO - SERENITY - 59"].map(function(l){return {id:l, label:l};}),
  // Pix que a revendedora mandou direto para a representante: sem conta da empresa. O financeiro diz de qual representante é (Comissões) e já dá como pago.
  pix_representante: ["PIX REPRESENTANTE"].map(function(l){return {id:l, label:l};}),
  link: ["LINK - SICREDI - SERENITY - 59","LINK - SICREDI - SORELLY - 46","LINK - SICREDI - SORELLY - 34"].map(function(l){return {id:l, label:l};}),
  credito: ["CRÉDITO - SICREDI - SERENITY - 59","CRÉDITO - BRADESCO CIELO - SERENITY - 59","CRÉDITO - SAFRA - SERENITY 59",
    "CRÉDITO - ITAÚ - SERENITY","CRÉDITO - SAFRA - 46","CRÉDITO - GETNET - P","CRÉDITO - CIELO - P",
    "CRÉDITO - SICREDI - SORELLY - 34","CRÉDITO - SAFRA - SORELLY - 34","CRÉDITO - SICREDI - AXIS - 67"].map(function(l){return {id:l, label:l};}),
  debito: ["DÉBITO - CIELO - P","DÉBITO - SICREDI - SERENITY - 59","DÉBITO - BRADESCO CIELO - SERENITY - 59",
    "DÉBITO - ITAÚ - SERENITY","DÉBITO - SAFRA - SERENITY 59","DÉBITO - SAFRA - 46","DÉBITO - GETNET - P",
    "DÉBITO - SAFRA - SORELLY - 34"].map(function(l){return {id:l, label:l};}),
  dinheiro: ["DINHEIRO"].map(function(l){return {id:l, label:l};}),
  acerto_loja: ["ACERTO - LOJA","ACERTO - LOJA INTERNO"].map(function(l){return {id:l, label:l};})
};
var FORMA_LABEL = {pix:"Pix", pix_representante:"Pix representante", link:"Link de pagamento", credito:"Cartão de crédito", debito:"Cartão de débito", dinheiro:"Dinheiro", acerto_loja:"Acerto com loja"};
var PARCELAS_CARTAO = [1,2,3,4,5,6]; // só pro Cartão de crédito; o valor lançado entra inteiro, o app não divide pelas parcelas

// Formas de pagamento no formato que o estado guarda (editável em Representantes → Configurações): cada forma tem nome,
// se pede parcelas (só cartão de crédito) e a lista de descrições (códigos oficiais das contas).
function formasPagamentoPadrao(){
  return Object.keys(FORMA_LABEL).map(function(k){
    return {k:k, label:FORMA_LABEL[k], parcelas:k==="credito", descricoes:CONTAS_PAGAMENTO[k].map(function(c){ return c.label; })};
  });
}
function reais(n){ return "R$ "+Number(n||0).toLocaleString("pt-BR",{minimumFractionDigits:2, maximumFractionDigits:2}); }

function contasLista(){
  var out = [];
  Object.keys(CONTAS_PAGAMENTO).forEach(function(forma){
    CONTAS_PAGAMENTO[forma].forEach(function(c){ out.push({forma:forma, id:c.id, label:FORMA_LABEL[forma]+" · "+c.label}); });
  });
  return out;
}
function totalPago(pagamentos){ return (pagamentos||[]).reduce(function(t,p){return t+(p.valor||0);}, 0); }

var REGRAS_GERAIS_OFICIAIS = {
  minRenovar:300,          // abaixo disso não existe faixa: comissão zero
  taxaAbaixoDe:300,        // venda líquida abaixo disso paga taxa de deslocamento (ver TAXA_BAIXA_VENDA)
  kitNovoMinPct:80,        // % do acerto já pago a partir do qual o kit novo sai sem autorização do financeiro
  taxaTagExtraviada:5,     // por tag riscada ou extraviada
  pecaSemEtiquetaVendida:true // peça sem etiqueta é considerada vendida
};

// ── REGRAS NOVAS (valem para kits recebidos pela revendedora a partir de 27/10/2026; Marcus, 26/10/2026) ──
// Ficam em versao.novas. Versão SEM "novas" é antiga e calcula como sempre calculou (kits recebidos antes de 27/10).
// Valem igual para acerto com representante e atendimento interno, Kit Normal e Kit Prata.
var NOVAS_PADRAO = {
  minimoRepresentante:500, minimoInterno:700,   // referência da MÉDIA das vendas (não é corte de comissão: a faixa de 15% continua)
  mediaVendas:4,                                // 3 vendas anteriores + a venda de hoje (Marcus, 03/11/2026: média das últimas 4 vendas)
  // venda do acerto abaixo de minimoRepresentante (R$ 500, Marcus 29/10/2026): a representante precisa registrar o MOTIVO antes de finalizar; "Outro" pede texto livre
  motivosVendaBaixa:["Não tem muitos clientes", "Pouca habilidade com vendas", "Não teve tempo", "Problema de saúde ou pessoal", "Não gostou das peças", "Outro"],
  multaPendentePct:10,                          // multa sobre o VALOR PENDENTE do acerto, qualquer valor
  prazoQuitarDias:30,                           // prazo máximo para quitar o que faltou: 30 dias corridos e antes do próximo acerto (regra de 11/11/2026, 2ª parte)
  parcelasMax:2, parcelaMinima:200, parcelaUnicaAbaixo:400,   // negociação na hora: até 2 parcelas de no mínimo R$ 200,00; dívida abaixo de R$ 400,00 = parcela única
  atrasoQuitacaoPctDia:1, atrasoQuitacaoTetoPct:10,   // depois do prazo: +1% do pendente por dia, teto 10%
  // REGRA DE 11/11/2026 (Marcus): o atraso do acerto conta em DIAS ÚTEIS (segunda a sexta, sem feriado) desde o primeiro dia marcado. Até prazoAcertoDiasUteis não há acréscimo;
  // depois, atrasoPctDiaUtil por dia a mais (comissão e brinde, SOMANDO à multa da remarcação); passou de juridicoDiasUteis: perde tudo, Jurídico, sem kit.
  // 28/11/2026 (Marcus: seguir o folder oficial, sem regra antiga): a escada em dias corridos (5 a 25%) e o Jurídico de 60 dias SAÍRAM do código. Só existe esta regra.
  prazoAcertoDiasUteis:5, atrasoPctDiaUtil:1, juridicoDiasUteis:30
};
// 11/12/2026 (Leonardo): A MULTA SOBRE O VALOR PENDENTE ACABOU. Acerto feito a partir desta data não gera multa automática sobre o que ficou sem pagar,
// nem a de atraso na quitação (+1% ao dia). Acerto de antes continua com a conta da data dele (o registro e a conferência usam a data do acerto).
// A multa lançada à mão pela representante (multa livre, form.multaEdit) continua possível; o automático é que fica zerado.
var SEM_MULTA_PENDENTE_DESDE = "2026-12-11";
function multaPendenteVale(dataIso){ return String(dataIso || hojeIso()).slice(0, 10) < SEM_MULTA_PENDENTE_DESDE; }
// Motivos que isentam a multa da remarcação (02/11/2026, Marcus: a representante marca um deles; a lista cresce aqui)
var MOTIVOS_ISENCAO = ["Falecimento na família", "Doença da revendedora", "Doença na família", "Internação ou cirurgia", "Acidente", "Parto ou maternidade", "Chuva forte ou alagamento", "Feriado ou data comemorativa", "Atraso da própria Sorelly", "Pedido da representante autorizado pela empresa", "Outro"];
function r2n(n){ return Math.round(n*100)/100; }
function hojeIso(){ var d = new Date(); return d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2); }
// perda por dias de acerto atrasado: {comissaoPct, brindePct, tudo}
function atrasoAcerto(dias, N){
  dias = Math.max(0, Math.floor(dias||0)); if(!N || dias<=0) return {comissaoPct:0, brindePct:0, tudo:false, uteis:true};
  var P = NOVAS_PADRAO, prazo = N.prazoAcertoDiasUteis!=null ? N.prazoAcertoDiasUteis : P.prazoAcertoDiasUteis, jur = N.juridicoDiasUteis||P.juridicoDiasUteis, pc = N.atrasoPctDiaUtil||P.atrasoPctDiaUtil;
  if(dias>jur) return {comissaoPct:100, brindePct:100, tudo:true, uteis:true};
  var extra = Math.max(0, dias-prazo)*pc; return {comissaoPct:extra, brindePct:extra, tudo:false, uteis:true};
}
// COMISSÃO ANTIGA (Marcus, 16/11/2026): se a revendedora questionar, a funcionária usa a tabela de antes (folder "Atualização das regras de comissão e brindes").
// Só muda o brinde da faixa de R$ 500,00 a R$ 699,99 (antiga: Normal R$ 48 e Select R$ 68; nova: Normal R$ 44 e Select R$ 32); as % de comissão são as mesmas. Multas e atraso seguem as novas. Vale só no acerto marcado; o próximo volta à regra nova.
var BRINDE_FAIXA_500_ANTIGA = {bn:48, bb:68};
function versaoComissaoAntiga(v){
  if(!v || !v.faixas) return v;
  return Object.assign({}, v, {faixas:v.faixas.map(function(f){ return f.min===500 ? Object.assign({}, f, BRINDE_FAIXA_500_ANTIGA) : f; })});
}
// Linhas [rótulo, texto] do atraso do acerto, para qualquer tela mostrar a regra em vigor (dias úteis, igual ao folder oficial)
function linhasAtraso(N){
  if(!N) return [];
  var P = NOVAS_PADRAO, p = N.prazoAcertoDiasUteis!=null ? N.prazoAcertoDiasUteis : P.prazoAcertoDiasUteis, j = N.juridicoDiasUteis||P.juridicoDiasUteis, pc = N.atrasoPctDiaUtil||P.atrasoPctDiaUtil;
  return [["Até o "+p+"º dia útil","sem acréscimo"], ["Do "+(p+1)+"º ao "+j+"º dia útil","−"+pc+"% de comissão e −"+pc+"% de brinde por dia"], ["Depois do "+j+"º dia útil","perde tudo · Jurídico"]];
}
// Negociação do valor pendente (regra de 11/11/2026): até 2 parcelas de no mínimo R$ 200,00; abaixo de R$ 400,00 é parcela única; tudo em até 30 dias corridos e antes do próximo acerto
function textoNegociacao(N){
  var m = N.parcelasMax||2, pm = N.parcelaMinima||200, un = N.parcelaUnicaAbaixo||400;
  return "Para levar o kit novo, pague "+(N.kitNovoMinPct||80)+"% ou mais e negocie o resto na hora, em até "+m+" parcelas de no mínimo "+reais(pm)+" (dívida abaixo de "+reais(un)+" é parcela única), tudo em até "+N.prazoQuitarDias+" dias corridos e antes do próximo acerto.";
}
// média das últimas vendas = (n-1) vendas anteriores (a lista vem da mais antiga para a mais nova) + a venda do dia do acerto
var MEDIA_N = 4;   // média das últimas 4 vendas (3 anteriores + a de hoje); vale mesmo para regras salvas com 3
function mediaVendas(anteriores, vendaDoDia, n){
  n = n || MEDIA_N; var ant = (anteriores||[]).filter(function(v){ return v!=null && !isNaN(v); }).slice(-(n-1));
  var lista = vendaDoDia!=null && !isNaN(vendaDoDia) ? ant.concat([vendaDoDia]) : ant;
  return {qtd:lista.length, media:lista.length ? r2n(lista.reduce(function(t,v){ return t+v; }, 0)/lista.length) : 0};
}
// compara a média com a referência (R$ 500 representante, R$ 700 interno). Versão antiga: nunca bloqueia.
function avaliarMinimo(anteriores, vendaDoDia, versao, interno){
  var N = versao && versao.novas; if(!N) return {media:0, qtd:0, ref:0, abaixo:false, regra:false};
  var m = mediaVendas(anteriores, vendaDoDia, MEDIA_N), ref = interno ? N.minimoInterno : N.minimoRepresentante;
  return {media:m.media, qtd:m.qtd, ref:ref, abaixo:m.qtd>0 && m.media<ref, regra:true};
}
// kit novo: precisa de 80% do acerto pago (senão só com o financeiro) e média acima da referência (senão bloqueado; a representante pode dar nova chance)
function kitNovoLiberado(res, minimo, versao, novaChance){
  var pagoPct = 100-(res.pctFaltante||0), min = (versao && versao.gerais && versao.gerais.kitNovoMinPct!=null) ? versao.gerais.kitNovoMinPct : 80;
  // 28/11/2026 (Marcus): média abaixo bloqueia o kit novo; a NOVA CHANCE libera uma única vez por revendedora (quem chama confere se ela já foi usada e só então manda novaChance = true)
  if(minimo && minimo.abaixo && !novaChance) return {liberado:false, motivo:"media", texto:"Média das vendas abaixo de "+reais(minimo.ref)+": kit novo bloqueado"};
  if(pagoPct+1e-9<min) return {liberado:false, motivo:"pagamento", texto:"Pagou menos de "+min+"% do acerto: só com autorização do financeiro"};
  return {liberado:true, motivo:"", texto:"", novaChance:!!(minimo && minimo.abaixo && novaChance)};
}

// ── KIT 100% PRATA: segunda modalidade, com régua, brindes e regras próprias (+5% de comissão em todas as faixas) ──
// Fica dentro da versão (v.prata) e é editada na mesma tela do Kit padrão. O Kit padrão não muda.
var PRATA_FAIXAS_LEGADO = [
  {min:300,  pct:20, bn:0,   bb:38},
  {min:500,  pct:30, bn:44,  bb:56},
  {min:700,  pct:35, bn:74,  bb:82},
  {min:1000, pct:40, bn:112, bb:96},
  {min:1600, pct:45, bn:188, bb:122},
  {min:2500, pct:45, bn:282, bb:168},
  {min:5000, pct:50, bn:344, bb:224},
  {min:7000, pct:50, bn:422, bb:262}
];
var PRATA_FAIXAS = [
  {min:300,  pct:20, bn:0,   bb:38},
  {min:500,  pct:30, bn:44,  bb:32},   // 26/10/2026: a Prata acompanha o brinde novo (Select R$ 32)
  {min:700,  pct:35, bn:74,  bb:82},
  {min:1000, pct:40, bn:112, bb:96},
  {min:1600, pct:45, bn:188, bb:122},
  {min:2500, pct:45, bn:282, bb:168},
  {min:5000, pct:50, bn:344, bb:224},
  {min:7000, pct:50, bn:422, bb:262}
];
var PRATA_LEGADO = {
  faixas:PRATA_FAIXAS_LEGADO,
  remarcacao:[{comissaoPct:5, brindePct:0}],
  pagamentoBrinde:[{max:0, fator:1}],
  taxaBaixa:[{min:0, taxa:35}],
  gerais:{minRenovar:300, taxaAbaixoDe:300, atrasoPctDia:1, parcelaMinimaCredito:80, exigeMinimoRenovar:true, acordoLiberaBrinde:false,
    agendarAntecedenciaDias:5, reagendarAntecedenciaDias:10, trocaModalidadeDias:10}
};
var PRATA_PADRAO = {
  faixas:PRATA_FAIXAS,
  // 26/10/2026 (Marcus): TODAS as regras são iguais no Kit Normal e no Kit Prata (remarcação, pagamento do brinde, atraso, multas, mínimo); só a tabela de comissão e brinde é própria
  remarcacao:REMARCACAO.map(function(x){ return {comissaoPct:x.comissaoPct, brindePct:x.brindePct}; }),
  pagamentoBrinde:FATOR_BRINDE_PAGAMENTO.map(function(x){ return {max:x.max, fator:x.fator}; }),
  taxaBaixa:[{min:0, taxa:35}],
  gerais:{minRenovar:300, taxaAbaixoDe:300, atrasoPctDia:0, parcelaMinimaCredito:80, exigeMinimoRenovar:false, acordoLiberaBrinde:false,
    agendarAntecedenciaDias:5, reagendarAntecedenciaDias:10, trocaModalidadeDias:10}
};
var MODALIDADE_LB = {padrao:"Kit padrão", prata:"Kit 100% Prata"};
// modalidade da revendedora (fica no cadastro dela, não precisa marcar a cada acerto)
// 12/11/2026: quem é Kit 100% Prata fica em s.prataRev (módulo "rc", igual em todos os computadores); a marca antiga da ficha (perfisRev) só vale quando não há marca nova.
function modalidadeDe(s, rev){ var m = (s.prataRev||{})[rev]; if(m==="prata" || m==="padrao") return m; return ((s.perfisRev||{})[rev]||{}).modalidade === "prata" ? "prata" : "padrao"; }

// Peças liberadas para o próximo mês: quantidade-base pelo VALOR DA VENDA, reduzida pelo % do acerto que ficou em aberto.
// O valor das peças escolhidas não entra na conta, só a quantidade.
var PECAS_PROX_PADRAO = {
  faixas:[{min:1000, qtd:10}, {min:2000, qtd:15}, {min:3000, qtd:20}, {min:5000, qtd:35}],
  reducao:[{ate:5, fator:0.75}, {ate:10, fator:0.5}]   // quitado (≤ R$ 0,01 em aberto) = 100%; acima da última linha = 0 peças
};
// 100 PEÇAS ACIMA DE R$ 5.000,00 (07/12/2026, Marcus): "Vendas acima de R$ 5.000,00 liberam até 100 peças para o próximo mês". Mesma base de venda das outras faixas; as faixas de baixo continuam.
// R$ 5.000,00 exatos seguem a faixa antiga; R$ 5.000,01 em diante = 100 (a faixa de R$ 7.000,00 das condições novas também passa a 100). Não é retroativa: vale para acerto com data a partir de VIGENCIA_PECAS_100.
// Teto: nenhum acerto libera mais de PECAS_PROX_MAX peças (tela, reducer e servidor).
var PECAS_PROX_MAX = 100, VIGENCIA_PECAS_100 = "2026-12-07", FAIXA_PECAS_100 = {min:5000, qtd:100, acima:true};
// 15 PEÇAS A PARTIR DE R$ 750,00 (12/12/2026, Marcus): a faixa de 15 começa em R$ 750,00; a de R$ 1.000,00 (10 peças) deixa de existir. Não é retroativa.
var VIGENCIA_PECAS_750 = "2026-12-12", FAIXA_PECAS_750 = {min:750, qtd:15};
function pecasProxDaData(cfg, dataIso){
  cfg = cfg || PECAS_PROX_PADRAO;
  if((dataIso || hojeIso()) >= VIGENCIA_PECAS_750 && !cfg.faixas.some(function(f){ return f.min===FAIXA_PECAS_750.min; })) cfg = Object.assign({}, cfg, {faixas:[Object.assign({}, FAIXA_PECAS_750)].concat(cfg.faixas.filter(function(f){ return f.min<FAIXA_PECAS_750.min || f.qtd>FAIXA_PECAS_750.qtd; }))});
  if((dataIso || hojeIso()) < VIGENCIA_PECAS_100 || cfg.faixas.some(function(f){ return f.acima; })) return cfg;
  return Object.assign({}, cfg, {faixas:cfg.faixas.filter(function(f){ return f.min<=FAIXA_PECAS_100.min; }).concat([Object.assign({}, FAIXA_PECAS_100)])});
}
function pecasProximoMes(venda, valorAcerto, emAberto, cfg, dataIso){
  cfg = pecasProxDaData(cfg, dataIso);
  var faixa = cfg.faixas.slice().sort(function(a,b){return (b.min-a.min) || ((b.acima?1:0)-(a.acima?1:0));}).find(function(f){return f.acima ? venda>f.min+0.004 : venda>=f.min;});
  var base = faixa ? Math.min(PECAS_PROX_MAX, faixa.qtd) : 0;
  var pct = valorAcerto>0 ? Math.max(0, emAberto)/valorAcerto*100 : 0;
  var fator = emAberto<=0.01 ? 1 : 0;
  if(emAberto>0.01){ var r = cfg.reducao.slice().sort(function(a,b){return a.ate-b.ate;}).find(function(x){return pct<=x.ate;}); fator = r ? r.fator : 0; }
  return {base:base, pctAberto:pct, fator:fator, liberadas:Math.min(PECAS_PROX_MAX, Math.floor(base*fator+1e-9))};
}
// Trava do registro (reducer e servidor): liberadas nunca passa do teto e os códigos escolhidos nunca passam das liberadas.
function limitarPecasProx(reg){
  if(!reg || typeof reg!=="object") return reg;
  var lib = Math.max(0, Math.min(PECAS_PROX_MAX, Math.floor(Number(reg.pecasProxLiberadas)||0))), cods = Array.isArray(reg.pecasProxCodigos) ? reg.pecasProxCodigos : [];
  if(lib===reg.pecasProxLiberadas && cods.length<=lib) return reg;
  return Object.assign({}, reg, {pecasProxLiberadas:lib, pecasProxCodigos:cods.slice(0, lib)});
}
var SCHEMA_REGRAS = 10;   // 10 = prazo de quitar 30 dias e negociação em até 2 parcelas (16/11/2026)   // 9 = atraso do acerto em dias úteis (11/11/2026)   // 8 = regras de 27/10/2026 (campo novas); 7 = taxa só abaixo de R$ 300 (R$ 35); antes 6 = faixa de R$ 20 de 300 a 499,99

function copia(x){ return JSON.parse(JSON.stringify(x)); }
function novaVersaoRegras(campos, anteriorId){
  return Object.assign({
    id:"rv"+Date.now(),
    schema:SCHEMA_REGRAS,
    vigenciaDesde:new Date().toISOString().slice(0,10),
    anteriorId:anteriorId||null,
    faixas:copia(FAIXAS_OFICIAIS),
    remarcacao:copia(REMARCACAO),
    pagamentoBrinde:copia(FATOR_BRINDE_PAGAMENTO),
    taxaBaixa:copia(TAXA_BAIXA_VENDA),
    gerais:copia(REGRAS_GERAIS_OFICIAIS),
    novas:copia(NOVAS_PADRAO),
    prata:copia(PRATA_PADRAO),
    pecasProx:copia(PECAS_PROX_PADRAO)
  }, campos||{});
}
// Versão guardada por uma tela antiga (localStorage) não tem os campos novos: completa com o padrão oficial.
// Schema 3 já tinha o Kit padrão (possivelmente editado no admin): só ganha o bloco do Kit 100% Prata.
// Antes disso as versões eram só o padrão, então são trocadas inteiras pelo padrão atual.
function normalizarVersao(v){
  if(v && v.schema===SCHEMA_REGRAS) return v;
  if(v && v.schema===9) return Object.assign({}, v, {schema:SCHEMA_REGRAS, novas:v.novas ? Object.assign({}, v.novas, {prazoQuitarDias:NOVAS_PADRAO.prazoQuitarDias, parcelasMax:NOVAS_PADRAO.parcelasMax, parcelaMinima:NOVAS_PADRAO.parcelaMinima, parcelaUnicaAbaixo:NOVAS_PADRAO.parcelaUnicaAbaixo}) : v.novas});
  if(v && v.schema===8) return Object.assign({}, v, {schema:SCHEMA_REGRAS, novas:v.novas ? Object.assign({}, v.novas, {prazoAcertoDiasUteis:NOVAS_PADRAO.prazoAcertoDiasUteis, atrasoPctDiaUtil:NOVAS_PADRAO.atrasoPctDiaUtil, juridicoDiasUteis:NOVAS_PADRAO.juridicoDiasUteis, prazoQuitarDias:NOVAS_PADRAO.prazoQuitarDias, parcelasMax:NOVAS_PADRAO.parcelasMax, parcelaMinima:NOVAS_PADRAO.parcelaMinima, parcelaUnicaAbaixo:NOVAS_PADRAO.parcelaUnicaAbaixo}) : v.novas});   // versão sem 'novas' continua no cálculo antigo
  var corrigeTaxa = function(x){ return Object.assign({}, x, {taxaBaixa:copia(TAXA_BAIXA_VENDA), gerais:Object.assign({}, x.gerais, {taxaAbaixoDe:300})}); };
  if(v && v.schema===7) return Object.assign({}, v, {schema:SCHEMA_REGRAS});   // versão antiga: continua sem 'novas' (cálculo antigo)
  if(v && v.schema===6) return corrigeTaxa(Object.assign({}, v, {schema:SCHEMA_REGRAS}));
  if(v && v.schema===5) return corrigeTaxa(Object.assign({}, v, {schema:SCHEMA_REGRAS}));
  if(v && v.schema===4) return corrigeTaxa(Object.assign({}, v, {schema:SCHEMA_REGRAS, pecasProx:copia(PECAS_PROX_PADRAO)}));
  if(v && v.schema===3) return corrigeTaxa(Object.assign({}, v, {schema:SCHEMA_REGRAS, prata:copia(PRATA_LEGADO), pecasProx:copia(PECAS_PROX_PADRAO)}));
  var d = novaVersaoRegras();
  return Object.assign({}, v, {schema:SCHEMA_REGRAS, faixas:d.faixas, remarcacao:d.remarcacao, pagamentoBrinde:d.pagamentoBrinde, taxaBaixa:d.taxaBaixa, gerais:d.gerais, prata:d.prata, pecasProx:d.pecasProx});
}
// ── CONDIÇÕES DE 28/11/2026 (direção; texto em docs/regras/CALCULADORA-DE-ACERTOS.md, seção "Condições novas") ──
// Valem para os PRÓXIMOS ACERTOS a partir da data efetiva, com kit novo ou com kit em circulação (não só para kits novos).
// VIGENCIA_CONDICOES_2 = null → NÃO ATIVADAS. A ativação depende da homologação jurídica e da autorização do Marcus: é só escrever a data aqui ("AAAA-MM-DD"). Nenhuma tela liga isto.
// O que muda: brinde das três primeiras faixas (Ouro e Prata), arredondamento do brinde (matemático, por categoria), multa do valor pendente (5%),
// base da pendência (acerto completo: joias, taxa, materiais e tags), diferença de brinde proibida com valor pendente e 50 peças do próximo mês a partir de R$ 7.000,00.
// Comissão, remarcação, atraso em dias úteis, negociação e venda mínima são os mesmos das regras de 27/10/2026.
var VIGENCIA_CONDICOES_2 = null;
var ID_CONDICOES_2 = "rv2-condicoes-2026-11-28";
var brinde2 = function(f, semAte500){ return f.min<500 ? (semAte500 ? {bn:0, bb:0} : {}) : f.min===500 ? {bn:0, bb:44} : f.min===700 ? {bn:68, bb:82} : {}; };   // abaixo de R$ 500 sem brinde · R$ 500 a 699,99 só R$ 44 de BB · R$ 700 a 999,99 R$ 68 Normal e R$ 82 BB · demais faixas iguais
var FAIXAS_2 = FAIXAS_OFICIAIS.map(function(f){ return Object.assign({}, f, brinde2(f, true)); });
var PRATA_FAIXAS_2 = PRATA_FAIXAS.map(function(f){ return Object.assign({}, f, brinde2(f, true)); });
var NOVAS_2 = Object.assign({}, NOVAS_PADRAO, {multaPendentePct:5, baseCompleta:true, brindeArredondamento:"matematico", semExcedenteComPendencia:true});
var PECAS_PROX_2 = {faixas:PECAS_PROX_PADRAO.faixas.concat([{min:7000, qtd:50}]), reducao:PECAS_PROX_PADRAO.reducao.slice()};
function versaoCondicoes2(){
  return novaVersaoRegras({id:ID_CONDICOES_2, condicoes:2, vigenciaDesde:VIGENCIA_CONDICOES_2, faixas:copia(FAIXAS_2), novas:copia(NOVAS_2),
    prata:Object.assign(copia(PRATA_PADRAO), {faixas:copia(PRATA_FAIXAS_2)}), pecasProx:copia(PECAS_PROX_2)});
}
function condicoes2Ativas(dataIso){ return !!VIGENCIA_CONDICOES_2 && (dataIso || hojeIso())>=VIGENCIA_CONDICOES_2; }
// Versão que vale para um ACERTO feito numa data (padrão: hoje). Condições novas ativas na data = valem para todo acerto, qualquer que seja o carimbo do kit.
// Antes da data efetiva (ou sem ela) vale a versão recebida, a carimbada no kit, como sempre. Versão que já é a das condições novas volta como está (acerto já feito com ela, ou teste).
function versaoDoAcerto(v, dataIso){ if(!v || v.condicoes===2) return v; return condicoes2Ativas(dataIso) ? versaoCondicoes2() : v; }

// Versão "efetiva" para a modalidade: monta, no mesmo formato que o cálculo já usa, a régua/brindes/taxa/remarcação da modalidade.
// Kit padrão devolve a versão como está.
// especial (opcional): COMISSÃO ESPECIAL da revendedora (Edna, 09/11/2026), {"300":40, "1000":50}: porcentagem de comissão por faixa (chave = valor inicial da faixa). Só a comissão muda; os brindes, a taxa e as multas seguem a tabela normal.
// Tabela de funcionária (11/11/2026): {tabela:[{de, pct}]}. Cada faixa da régua normal recebe a comissão da faixa da tabela com o maior "de" que cabe nela; ponto de corte que não é início de faixa vira faixa nova (mesmos brindes da faixa em que cai); abaixo da primeira faixa vale a comissão normal.
function aplicarTabelaFuncionaria(ef, especial){
  var tb = especial.tabela.slice().sort(function(a, b){ return a.de-b.de; }), base = ef.faixas.slice().sort(function(a, b){ return a.min-b.min; }), todas = base.slice();
  tb.forEach(function(x){ if(base.some(function(f){ return f.min===x.de; })) return; var dentro = base.filter(function(f){ return f.min<=x.de; }).pop(); if(dentro) todas.push(Object.assign({}, dentro, {min:x.de, extraEspecial:true})); });
  todas.sort(function(a, b){ return a.min-b.min; });
  return Object.assign({}, ef, {comissaoEspecial:true, funcionaria:true, faixas:todas.map(function(f){ var x = tb.filter(function(y){ return y.de<=f.min; }).pop(); return x ? Object.assign({}, f, {pct:x.pct, pctNormal:f.pct}) : f; })});
}
function aplicarComissaoEspecial(ef, especial){
  if(!ef || !especial) return ef;
  if(Array.isArray(especial.tabela) && especial.tabela.length) return aplicarTabelaFuncionaria(ef, especial);
  var chaves = Object.keys(especial).filter(function(k){ var n = Number(especial[k]); return k!=="mais" && especial[k]!=="" && especial[k]!=null && isFinite(n) && n>=0 && n<=100 && isFinite(Number(k)); });
  // "mais": pontos a mais de comissão em todas as faixas que não têm valor próprio (ex.: mais 5 = 15% vira 20%); vale no Kit Normal e no Prata
  var mais = Number(especial.mais); mais = isFinite(mais) && mais>0 && mais<=50 ? mais : 0;
  if(!chaves.length && !mais) return ef;
  var base = ef.faixas.slice().sort(function(a,b){ return a.min-b.min; }), todas = base.slice();
  // ponto de corte que não é o início de uma faixa da tabela (ex.: acima de R$ 1.500,00): vira uma faixa nova, com os MESMOS brindes da faixa em que cai
  chaves.forEach(function(k){ var m = Number(k); if(base.some(function(f){ return f.min===m; })) return; var dentro = base.filter(function(f){ return f.min<=m; }).pop(); if(dentro) todas.push(Object.assign({}, dentro, {min:m, extraEspecial:true})); });
  todas.sort(function(a,b){ return a.min-b.min; });
  return Object.assign({}, ef, {comissaoEspecial:true, faixas:todas.map(function(f){
    var k = String(f.min); return chaves.indexOf(k)>=0 ? Object.assign({}, f, {pct:Number(especial[k]), pctNormal:f.pct}) : (mais && f.pct>0 ? Object.assign({}, f, {pct:Math.min(100, f.pct+mais), pctNormal:f.pct}) : f); })});
}
function versaoEfetiva(v, modalidade, especial){
  if(!v) return v;
  if(modalidade==="prata" && v.prata){
    return aplicarComissaoEspecial(Object.assign({}, v, {faixas:v.prata.faixas, remarcacao:v.prata.remarcacao, pagamentoBrinde:v.prata.pagamentoBrinde, taxaBaixa:v.prata.taxaBaixa,
      gerais:Object.assign({}, v.gerais, v.prata.gerais), modalidade:"prata"}), especial);
  }
  return aplicarComissaoEspecial(Object.assign({}, v, {modalidade:"padrao"}), especial);
}
// comissão especial guardada na ficha da revendedora do Atendimento interno (s.revInternas[].comissaoEspecial); sem ela, null
// Funcionária ativa no RH (s.funcionarias vem de /api/funcionarias: RH ativa x CPF na DevMaster) ganha a tabela de funcionária da DATA do acerto (hoje, se não vier data); a comissão especial da ficha (Edna) vale mais. Saiu do RH, volta sozinha para a normal.
// antiga = botão "Comissão antiga" do acerto: a funcionária fica na tabela de funcionária anterior (09/12/2026)
function comissaoEspecialDe(s, nome, hoje, antiga){
  var nm = function(t){ return String(t||"").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); }, n = nm(nome);
  if(!n) return null;
  var r = (s && s.revInternas || []).find(function(x){ return nm(x.nome)===n; });
  if(r && r.comissaoEspecial) return r.comissaoEspecial;
  var fu = s && s.funcionarias, cod = String((r && r.devmaster) || "").replace(/\D/g, "").replace(/^0+/, "");
  if(fu && ((cod && fu.codigos && fu.codigos[cod]) || (fu.nomes && fu.nomes[n]))){ var tb = antiga ? tabelaFuncAnterior(s, hoje) : tabelaFuncDoDia(s, hoje); return {tabela:tb.faixas, _origem:"funcionaria", _nome:tb.nome}; }
  return null;
}

// Vigente = a versão de vigenciaDesde mais recente que já começou (empate: a criada por último). Sem data válida, vale a marcada em atualId.
function versaoVigente(s, hoje){
  var rc = s.regrasConsignado; if(!rc) return null; hoje = hoje || hojeIso(); var vig = null;
  if(condicoes2Ativas(hoje)) return versaoCondicoes2();   // condições de 28/11/2026 ativas na data: valem para tudo que lê a regra vigente (aba de regras, prévias da revendedora, informativos e kits novos)
  (rc.versoes||[]).forEach(function(v){ if((v.vigenciaDesde||"")<=hoje && (!vig || (v.vigenciaDesde||"")>=(vig.vigenciaDesde||""))) vig = v; });
  return vig || (rc.versoes||[]).find(function(v){return v.id===rc.atualId;}) || null;
}
// A última versão ANTIGA (sem as regras de 27/10): vale para quem ainda não recebeu kit novo depois de 27/10.
function versaoLegada(s){
  var rc = s.regrasConsignado; if(!rc) return null; var l = null;
  (rc.versoes||[]).forEach(function(v){ if(!v.novas) l = v; });
  return l || versaoVigente(s);
}
// Regras de uma revendedora = as da entrega do último kit dela (carimbo perfisRev[rev].regrasEntregaId, feito na ENTREGA à revendedora). Sem carimbo: regras antigas.
function versaoDaRevendedora(s, rev){
  var rc = s.regrasConsignado; if(!rc) return null; var p = (s.perfisRev||{})[rev] || {};
  var v = p.regrasEntregaId ? (rc.versoes||[]).find(function(x){ return x.id===p.regrasEntregaId; }) : null;
  return v || versaoLegada(s);
}
// Regras que valem para um kit entregue numa data (padrão: hoje).
function versaoDaEntrega(s, iso){ return versaoVigente(s, iso || hojeIso()); }

function versaoDoKit(s, kit){
  var rc = s.regrasConsignado; if(!rc) return versaoVigente(s);
  return (rc.versoes||[]).find(function(v){return v.id===kit.regrasVersaoId;}) || versaoVigente(s);
}

function faixaPor(vendaLiquida, versao){
  if(!versao || !vendaLiquida || vendaLiquida < versao.gerais.minRenovar) return null;
  return versao.faixas.slice().sort(function(a,b){return b.min-a.min;}).find(function(f){return vendaLiquida>=f.min;}) || null;
}

// vez: quantas remarcações SEM isenção este kit já teve (remarcações isentas não contam nem avançam a escada).
function descontoRemarcacao(vez, versao){
  if(!vez || vez<1) return {comissaoPct:0, brindePct:0};
  var lista = versao.remarcacao;
  return lista[Math.min(vez, lista.length)-1];
}
// Conta quantas remarcações de uma lista (ver kit.remarcacoesLista) pesam multa, ou seja, não foram marcadas isentas.
function vezCobravel(remarcacoesLista){ return (remarcacoesLista||[]).filter(function(r){ return !r.isenta; }).length; }

// Calcula o acerto de um kit de revenda normal (não vale para reposição/expositor, que têm comissão fixa/manual).
// entrada: {vendaBruta, devolvida, garantia, vez, valorPago}. vez = vezCobravel(kit.remarcacoesLista).
// valorPago null/undefined = assume pago integral (ainda não informado); pra bloquear brinde de verdade, informe o valor realmente pago.
// valorDevido = valorAcerto + taxa de deslocamento: é o que a revendedora precisa pagar (base de falta, % pago e brinde).
function calcularAcerto(entrada, versao){
  var N = versao.novas || null;   // regras de 27/10/2026; versão antiga (sem novas) calcula como sempre calculou
  var vendaLiquida = Math.max(0, (entrada.vendaBruta||0) - (entrada.devolvida||0) - (entrada.garantia||0));
  var faixa = faixaPor(vendaLiquida, versao);
  var desc = faixa ? descontoRemarcacao(entrada.vez||0, versao) : {comissaoPct:0, brindePct:0};
  // acerto atrasado. Versão antiga (kit recebido antes de 27/10/2026): só Prata, −atrasoPctDia% de comissão por dia. Regra vigente: dias úteis (atrasoAcerto)
  var dias = Math.max(0, entrada.atrasoDias||0);
  var atr = N ? atrasoAcerto(dias, N) : {comissaoPct:dias*(versao.gerais.atrasoPctDia||0), brindePct:0, tudo:false};
  var atrasoPct = faixa ? atr.comissaoPct : 0;
  var comissaoPct = faixa ? (atr.tudo ? 0 : Math.max(0, faixa.pct - desc.comissaoPct - atrasoPct)) : 0;
  var comissao = Math.round(vendaLiquida * comissaoPct / 100 * 100)/100;
  var valorAcerto = Math.round((vendaLiquida-comissao)*100)/100;
  var taxa = (entrada.semTaxa || entrada.vendaBruta==null) ? 0 : taxaBaixaVenda(vendaLiquida, versao);   // atendimento interno: sem taxa de deslocamento (ela vem até a empresa)
  var valorDevido = Math.round((valorAcerto+taxa)*100)/100;
  // CONDIÇÕES DE 28/11/2026 (N.baseCompleta): a pendência que define brinde, multa, kit novo e peças do próximo mês é medida sobre o ACERTO COMPLETO =
  // joias e taxa + materiais, tags e kit de apoio (entrada.cobrancas). A diferença de brinde e a própria multa ficam FORA da base (sem conta circular).
  // Sem baseCompleta a base é o valorDevido (joias e taxa), como sempre foi.
  var cobrancas = N && N.baseCompleta ? r2n(Math.max(0, entrada.cobrancas||0)) : 0, baseAcerto = r2n(valorDevido+cobrancas);
  var valorPago = entrada.valorPago!=null ? entrada.valorPago : baseAcerto;
  var pendente = r2n(Math.max(0, baseAcerto - valorPago));
  // 6 casas (28/11/2026): no limite exato de 5% e de 10% a divisão em ponto flutuante dava 5,000000000000001 e a revendedora caía na faixa de baixo do brinde
  var pctFaltante = baseAcerto>0 ? Math.round(Math.max(0, (baseAcerto-valorPago)/baseAcerto*100)*1e6)/1e6 : 0;
  var fatorPagamento = fatorBrindePagamento(pctFaltante, versao.pagamentoBrinde);
  var fatorBrinde = atr.uteis ? fatorPagamento * (atr.tudo ? 0 : Math.max(0, 1 - (desc.brindePct+atr.brindePct)/100))
    : fatorPagamento * Math.max(0, 1 - desc.brindePct/100);
  // Brinde é em reais inteiros, por categoria, depois de todas as penalidades. Regras de 27/10/2026: para cima. Condições de 28/11/2026: arredondamento matemático (R$ 162,68 = R$ 163,00; R$ 162,49 = R$ 162,00).
  var inteiro = N && N.brindeArredondamento==="matematico" ? function(v){ return Math.round(r2n(v)); } : function(v){ return Math.max(0, Math.ceil(v - 1e-9)); };
  var brindeNormal = faixa ? inteiro(faixa.bn * fatorBrinde) : 0;
  var brindeSelect = faixa ? inteiro(faixa.bb * fatorBrinde) : 0;
  // multas sobre o valor pendente (só versão nova): N.multaPendentePct do pendente (10% nas regras de 27/10; 5% nas condições de 28/11, sobre tudo que ficou pendente); depois do prazo de quitação, +1% ao dia (teto 10%). A multa nunca entra na própria base.
  // 11/12/2026: sem multa automática para acerto feito a partir de SEM_MULTA_PENDENTE_DESDE (entrada.dataAcerto; sem data = hoje)
  var multaPendente = 0, multaAtrasoQuitacao = 0;
  if(N && pendente>0.01 && multaPendenteVale(entrada.dataAcerto)){
    multaPendente = r2n(pendente * N.multaPendentePct/100);
    var diasAtrasoQ = Math.max(0, (entrada.diasQuitacao||0) - N.prazoQuitarDias);
    multaAtrasoQuitacao = r2n(pendente * Math.min(N.atrasoQuitacaoTetoPct, diasAtrasoQ*N.atrasoQuitacaoPctDia)/100);
  }
  var multas = r2n(multaPendente + multaAtrasoQuitacao);
  return {vendaLiquida:vendaLiquida, faixa:faixa, comissaoPct:comissaoPct, comissao:comissao,
    brindeNormal:brindeNormal, brindeSelect:brindeSelect, valorAcerto:valorAcerto, taxaDeslocamento:taxa, valorDevido:valorDevido, cobrancas:cobrancas, baseAcerto:baseAcerto,
    descontoRemarcacao:desc, atrasoPct:atrasoPct, atrasoBrindePct:atr.brindePct, atrasoTudo:atr.tudo, juridico:atr.tudo,
    pendente:pendente, multaPendente:multaPendente, multaAtrasoQuitacao:multaAtrasoQuitacao, multas:multas,
    comissaoFinal:Math.max(0, r2n(comissao-multas)), valorFinal:r2n(valorDevido+multas),
    pctFaltante:pctFaltante, fatorPagamento:fatorPagamento, semFaixa:!faixa,
    // versão antiga da Prata: abaixo do mínimo só cobra as peças vendidas e NÃO fornece kit novo
    podeRenovar: !(versao.gerais.exigeMinimoRenovar) || !!faixa};
}

// BB NÃO é só brinco: é o PREFIXO do código. Toda peça que começa com BB (brinco, anel, colar, pulseira...) é brinde Select. Frase única, usada em todas as telas.
var AVISO_BB = "BB não é só brinco: toda peça cujo código começa com BB (brinco, anel, colar, pulseira…) é brinde Select.";

// Código de brinde. Select (BB) só aceita BB, ou BB + 1 ou 2 letras (BBA, BBCL, BBP, BBT...), e sempre 4 números no final.
// Normal aceita qualquer código (pode ser peça normal ou BB).
function normalizarCodigo(c){ return String(c||"").toUpperCase().replace(/[^A-Z0-9]/g,""); }
// Código de peça: letras e números, até 12 caracteres, com pelo menos uma letra e um número (o que passar disso é cortado enquanto digita).
// 02/12/2026 (Leonardo, caso Michely): a DevMaster tem código que começa com número (2B0010) e que termina com letra (CL2723J); a regra antiga (letras + números) cortava esses códigos e não deixava lançar como brinde.
function limitarCodigo(c){ return normalizarCodigo(c).slice(0, 12); }
function codigoPecaValido(c){ return /^(?=.*[A-Z])(?=.*[0-9])[A-Z0-9]{3,12}$/.test(normalizarCodigo(c)); }
// 09/12/2026 (Marcus, aviso "Rifas, materiais de apoio e bolsinhas de presente"): esses materiais NUNCA podem ser brinde (e já não têm comissão no acerto).
// São os códigos MP e MU (rifa, kit apoio, bolsinhas MP0063, suporte...), a mesma regra de ehMaterialCobrado (domain/conferencia-pecas.js). A flanela MP0062 é peça vendida e continua valendo.
var AVISO_MATERIAL_BRINDE = "Rifa, material de apoio e bolsinha de presente não podem ser brinde.";
function materialNaoBrinde(codigo){ var c = normalizarCodigo(codigo); return /^(MP|MU)/.test(c) && c!=="MP0062"; }
function codigoBrindeValido(cat, codigo){
  var c = normalizarCodigo(codigo);
  if(materialNaoBrinde(c)) return false;
  if(cat==="bb") return /^BB(?=[A-Z0-9]*\d)[A-Z0-9]{1,10}$/.test(c);   // 06/12/2026 (Marcus): BB também pode terminar com letra (BB1234L) e ter tamanhos diferentes; antes exigia terminar em número e a peça não lançava
  return codigoPecaValido(c);
}
// Confere os brindes lançados contra o que foi liberado. O que passa do liberado é excedente e entra no total a pagar.
// REGRA VIGENTE (0.21.285, 28/11/2026; reafirmada em 03/12/2026): o crédito Normal vale para peça Normal e BB; o crédito BB só vale para peça BB.
// O BB consome primeiro o crédito BB; o que passar dele consome o Normal que sobrou depois das peças Normal. Excedente = só o que o Normal inteiro não cobre.
// A regra "os saldos nunca se compensam" (0.21.284) foi REVOGADA no mesmo dia. compensa=false só refaz acerto gravado por ela (memoria.brindeSeparado). Padrão: compensa.
function conferirBrindes(lancados, libNormal, libSelect, compensa){
  var soma = function(cat){ return (lancados||[]).filter(function(b){return b.cat===cat;}).reduce(function(t,b){return t+(b.valor||0);}, 0); };
  var r2 = function(n){ return Math.round(n*100)/100; };
  var sumN = soma("normal"), sumB = soma("bb");
  if(compensa===false){
    var exN = Math.max(0, sumN-libNormal), exB = Math.max(0, sumB-libSelect);
    return {lancadoNormal:r2(sumN), lancadoSelect:r2(sumB), usadoNormal:r2(sumN), saldoNormal:r2(Math.max(0, libNormal-sumN)),
      restanteNormal:r2(Math.max(0, libNormal-sumN)), restanteSelect:r2(Math.max(0, libSelect-sumB)),
      excedenteNormal:r2(exN), excedenteSelect:r2(exB), excedente:r2(r2(exN)+r2(exB)), separado:true};
  }
  var passouSelect = Math.max(0, sumB-libSelect);
  var usadoNormal = sumN + passouSelect;
  var saldoNormal = Math.max(0, libNormal - sumN);
  return {lancadoNormal:r2(sumN), lancadoSelect:r2(sumB), usadoNormal:r2(usadoNormal), saldoNormal:r2(saldoNormal),
    restanteNormal:r2(Math.max(0, libNormal-usadoNormal)), restanteSelect:r2(Math.max(0, libSelect+saldoNormal-sumB)),
    excedenteNormal:r2(Math.max(0, usadoNormal-libNormal)), excedenteSelect:0, excedente:r2(Math.max(0, usadoNormal-libNormal)), separado:false};
}

// Regras em frases curtas, geradas da versão em vigor (nunca digitadas à mão): é o que a representante lê pra revendedora,
// regra por regra, na entrega do kit novo, e o que aparece resumido na assinatura do acerto.
function textoRegras(v, modalidade){
  if(v.novas) return textoRegrasNovas(v, modalidade);
  if(modalidade==="prata" && v.prata) return textoRegrasPrata(v);
  var g = v.gerais, asc = v.faixas.slice().sort(function(a,b){return a.min-b.min;});
  var pcts = asc.map(function(f){return f.pct;}), minP = Math.min.apply(null, pcts), maxP = Math.max.apply(null, pcts);
  var taxas = (v.taxaBaixa||[]).slice().sort(function(a,b){return a.min-b.min;});
  var taxaTxt = taxas.map(function(t,i){ var prox = taxas[i+1], fim = (prox ? prox.min : g.taxaAbaixoDe)-0.01;
    return (t.min<=0 ? "até "+reais(fim) : "de "+reais(t.min)+" a "+reais(fim))+": "+reais(t.taxa); }).join(" · ");
  var rem = v.remarcacao.map(function(t,i,arr){ return (i+1)+"ª vez"+(i===arr.length-1?" em diante":"")+": comissão −"+t.comissaoPct+"% e brinde −"+t.brindePct+"%"; }).join(" · ");
  var tab = v.pagamentoBrinde || [];
  var parc = tab.filter(function(t){return t.max>0;});
  var pag = parc.map(function(t,i){ var ant = i>0 ? parc[i-1].max : null;
    return "faltou "+(ant ? "de "+ant+"% até " : "até ")+t.max+"%: "+Math.round(t.fator*100)+"% do brinde"; }).join(" · ");
  var teto = tab.length ? tab[tab.length-1].max : 10;
  return [
    {t:"Comissão", x:"A comissão vai de "+minP+"% a "+maxP+"% conforme a venda líquida (a partir de "+reais(g.minRenovar)+"). Abaixo disso não tem comissão."},
    {t:"Taxa de deslocamento", x:"Venda abaixo de "+reais(g.taxaAbaixoDe)+" paga uma taxa fixa, que soma no valor do acerto — "+taxaTxt+"."},
    {t:"Remarcação", x:"Remarcar o acerto tira comissão e brinde — "+rem+". Remarcação com motivo justificado não conta."},
    {t:"Pagamento", x:"O acerto precisa ser pago por inteiro. Se faltar, o brinde diminui — "+(pag||"sem desconto")+" · faltou mais de "+teto+"%: sem brinde."},
    {t:"Negociação", x:"Faltando valor, dá para negociar parcelas que fechem o valor exato. Se não quiser negociar: sem brinde; o jurídico entra em contato; sem negociação em 24 h depois do contato com o setor, a nota promissória vai para execução no valor pendente."},
    {t:"Brinde", x:"Existem o brinde Normal e o Select (BB). BB não é só brinco: toda peça cujo código começa com BB (brinco, anel, colar, pulseira…) é Select. O brinde só é entregue depois do pagamento e precisa ser retirado com a representante NA HORA DO ACERTO: peça que não estiver nesse momento é considerada vendida. O que passar do valor liberado soma no total a pagar."},
    {t:"Kit novo", x:"Com "+g.kitNovoMinPct+"% ou mais do acerto pago, o kit novo é liberado. Abaixo disso precisa de autorização do financeiro."},
    {t:"Peças", x:(g.pecaSemEtiquetaVendida ? "Peça sem etiqueta é considerada vendida. " : "")+"Cada tag riscada ou extraviada custa "+reais(g.taxaTagExtraviada)+". O que não foi vendido volta para a empresa."}
  ];
}

// Frase das peças do próximo mês, gerada das faixas da versão (com a faixa de 100 peças da data de hoje).
function textoPecasProx(cfg){
  var fx = pecasProxDaData(cfg).faixas.slice().sort(function(a,b){ return (a.min-b.min) || ((a.acima?1:0)-(b.acima?1:0)); });
  var lin = fx.map(function(f, i){ var p = fx[i+1];
    return (f.acima ? "acima de "+reais(f.min)+": até "+f.qtd : (p && p.acima && p.min===f.min ? reais(f.min) : p ? reais(f.min)+" a "+reais(p.min-0.01) : reais(f.min)+" ou mais")+": "+f.qtd)+" peças"; }).join(" · ");
  return "Quantidade de peças que ela separa para o próximo mês, pela venda: "+lin+". Com valor em aberto a quantidade diminui."; }
// Regras de 27/10/2026 (versão com 'novas'): mesmas frases para Kit Normal e Kit 100% Prata, só a tabela de comissão muda. Tudo vem da versão, nada digitado.
function textoRegrasNovas(v, modalidade){
  var N = v.novas, ef = versaoEfetiva(v, modalidade), g = ef.gerais, asc = ef.faixas.slice().sort(function(a,b){return a.min-b.min;});
  var pcts = asc.map(function(f){return f.pct;}), minP = Math.min.apply(null, pcts), maxP = Math.max.apply(null, pcts);
  var taxas = (ef.taxaBaixa||[]).slice().sort(function(a,b){return b.taxa-a.taxa;}), taxa = taxas.length ? taxas[0].taxa : 0;
  var rem = ef.remarcacao.map(function(t,i,arr){ return (i+1)+"ª vez"+(i===arr.length-1?" em diante":"")+": comissão −"+t.comissaoPct+"% e "+(t.brindePct>=100 ? "sem brinde" : "brinde −"+t.brindePct+"%"); }).join(" · ");
  var uP = N.prazoAcertoDiasUteis!=null ? N.prazoAcertoDiasUteis : NOVAS_PADRAO.prazoAcertoDiasUteis, uJ = N.juridicoDiasUteis||NOVAS_PADRAO.juridicoDiasUteis, uPc = N.atrasoPctDiaUtil||NOVAS_PADRAO.atrasoPctDiaUtil;
  var tab = ef.pagamentoBrinde || [], parc = tab.filter(function(t){return t.max>0;});
  var pag = parc.map(function(t,i){ var a = i>0 ? parc[i-1].max : null; return "faltou "+(a ? "de "+a+"% até " : "até ")+t.max+"%: "+Math.round(t.fator*100)+"% do brinde"; }).join(" · ");
  var teto = tab.length ? tab[tab.length-1].max : 10;
  var nova = [
    {t:"Comissão", x:"A comissão vai de "+minP+"% a "+maxP+"% conforme a venda líquida (a partir de "+reais(g.minRenovar)+"). Abaixo disso não tem comissão."},
    {t:"Taxa de deslocamento", x:"Venda abaixo de "+reais(g.taxaAbaixoDe)+" paga uma taxa fixa de "+reais(taxa)+", que soma no valor do acerto. Cancelar o kit com venda abaixo desse valor também paga a taxa."},
    {t:"Venda mínima", x:"A média das suas últimas "+MEDIA_N+" vendas precisa ser de pelo menos "+reais(N.minimoRepresentante)+" no acerto com a representante e "+reais(N.minimoInterno)+" no acerto na Sorelly. Com média abaixo, o kit novo não é liberado e o cadastro fica bloqueado. Venda do acerto abaixo de "+reais(N.minimoRepresentante)+" pede uma justificativa da representante."},
    {t:"Acerto na data", x:"O acerto e a devolução são na data marcada. Depois dela a revendedora tem "+uP+" dias úteis (segunda a sexta, sem feriado) para fazer o acerto. Do "+(uP+1)+"º ao "+uJ+"º dia útil perde "+uPc+"% de comissão e "+uPc+"% de brinde por dia. Depois do "+uJ+"º dia útil perde toda a comissão e todo o brinde, não recebe novo kit, e o valor integral do kit pode ser cobrado pela nota promissória."},
    {t:"Remarcação", x:"Remarcar em cima da hora, cancelar ou não vir tira comissão e brinde — "+rem+". Pedido feito com 10 dias ou mais de antecedência não tem multa (uma vez por kit). A nova data fica em até 5 dias úteis. Motivo sério com prova não conta."},
    {t:"Pagamento", x:"O acerto precisa ser pago por inteiro. "+(multaPendenteVale() ? "Qualquer valor pendente tem multa de "+N.multaPendentePct+"% sobre o valor pendente. " : "")+textoNegociacao(N)+(multaPendenteVale() ? " Parcela atrasada soma "+N.atrasoQuitacaoPctDia+"% ao dia sobre ela, até "+N.atrasoQuitacaoTetoPct+"%." : "")+" Quem está devendo um acerto anterior só recebe novo kit depois de quitar tudo, e o que pagar no acerto seguinte quita primeiro a dívida mais antiga."},
    {t:"Brinde", x:"Existem o brinde Normal e o Select (BB). BB não é só brinco: toda peça cujo código começa com BB (brinco, anel, colar, pulseira…) é Select. O brinde só é entregue depois do pagamento e precisa ser retirado NA HORA DO ACERTO: peça que não estiver nesse momento é considerada vendida. Com valor pendente o brinde diminui — "+(pag||"sem desconto")+" · faltou mais de "+teto+"%: sem brinde. O que passar do valor liberado soma no total a pagar."},
    {t:"Kit novo", x:"Com "+g.kitNovoMinPct+"% ou mais do acerto pago e média de vendas acima do mínimo, o kit novo é liberado. Abaixo disso precisa de autorização do financeiro."},
    {t:"Peças", x:(g.pecaSemEtiquetaVendida ? "Peça sem etiqueta é considerada vendida. " : "")+"Cada tag riscada ou extraviada custa "+reais(g.taxaTagExtraviada)+". O que não foi vendido volta para a empresa."},
    {t:"Peças do próximo mês", x:textoPecasProx(v.pecasProx)}   // 07/12/2026: acima de R$ 5.000,00 = até 100 peças
  ];
  return nova;
}

// Regulamento do Kit 100% Prata, em frases geradas da versão (mesma ideia do textoRegras do Kit padrão).
function textoRegrasPrata(v){
  var p = v.prata, g = p.gerais, asc = p.faixas.slice().sort(function(a,b){return a.min-b.min;});
  var pcts = asc.map(function(f){return f.pct;});
  var rem = (p.remarcacao[0]||{}).comissaoPct || 0;
  return [
    {t:"Kit 100% Prata", x:"Modalidade só com peças de prata. Comissão "+Math.min.apply(null,pcts)+"% a "+Math.max.apply(null,pcts)+"% conforme a venda líquida, a partir de "+reais(g.minRenovar)+"."},
    {t:"Peças fora do acerto", x:"Toda peça que não estiver no acerto é considerada vendida. Peça sem etiqueta também. Tag riscada ou extraviada: "+reais(v.gerais.taxaTagExtraviada)+" cada."},
    {t:"Mínimo para renovar", x:"Com vendas abaixo de "+reais(g.minRenovar)+" cobra só as peças vendidas e não fornece kit novo."},
    {t:"Taxa de deslocamento", x:"Vendas abaixo de "+reais(g.taxaAbaixoDe)+" pagam taxa fixa de "+reais(((p.taxaBaixa||[])[0]||{}).taxa)+"."},
    {t:"Brindes e prêmios", x:"Brindes só depois da confirmação do pagamento integral. Prêmios só para revendedoras sem pendências e em dia."},
    {t:"Formas de acerto", x:"Dinheiro, transferência, Pix, cartão de débito ou crédito em até 6x sem juros, com parcela mínima de "+reais(g.parcelaMinimaCredito)+"."},
    // com a regra de 11/11/2026 (v.novas com dias úteis), prazo, remarcação, cancelamento e valor pendente do Kit Prata são IGUAIS aos do Kit Normal; as frases antigas só valem para kit de versão antiga
    v.novas && v.novas.prazoAcertoDiasUteis!=null ? {t:"Agendamento e remarcação", x:"Remarcar ou cancelar com "+g.reagendarAntecedenciaDias+" dias ou mais de antecedência não tem multa (uma vez por kit). Em cima da hora, ou se não vier, vale a multa da remarcação, igual ao Kit Normal."}
      : {t:"Agendamento", x:"O acerto deve ser agendado com no mínimo "+g.agendarAntecedenciaDias+" dias de antecedência. Reagendar: pelo menos "+g.reagendarAntecedenciaDias+" dias antes da data original, sujeito a disponibilidade."},
    v.novas && v.novas.prazoAcertoDiasUteis!=null ? {t:"Prazo do acerto", x:"Igual ao Kit Normal: depois da data marcada há "+v.novas.prazoAcertoDiasUteis+" dias úteis sem acréscimo; do "+(v.novas.prazoAcertoDiasUteis+1)+"º ao "+v.novas.juridicoDiasUteis+"º dia útil perde "+v.novas.atrasoPctDiaUtil+"% de comissão e de brinde por dia; depois disso perde tudo."}
      : {t:"Cancelamento e atraso", x:"Cancelar no dia do acerto: −"+rem+"% da comissão. Atraso: −"+g.atrasoPctDia+"% de comissão por dia."},
    {t:"Troca de modalidade", x:"Para trocar de modalidade, avise com pelo menos "+g.trocaModalidadeDias+" dias de antecedência."}
  ];
}

// Diff simples entre duas versões, para o folder virtual marcar "atualizado em" por item.
function diffVersoes(atual, anterior){
  if(!anterior) return {faixas:atual.faixas.map(function(){return true;}), gerais:{}};
  var faixas = atual.faixas.map(function(f){
    var ant = anterior.faixas.find(function(a){return a.min===f.min;});
    return !ant || ant.pct!==f.pct || ant.bn!==f.bn || ant.bb!==f.bb;
  });
  var gerais = {};
  Object.keys(atual.gerais).forEach(function(k){ gerais[k] = anterior.gerais[k]!==atual.gerais[k]; });
  return {faixas:faixas, gerais:gerais};
}

export { SEM_MULTA_PENDENTE_DESDE, multaPendenteVale, VIGENCIA_CONDICOES_2, ID_CONDICOES_2, FAIXAS_2, PRATA_FAIXAS_2, NOVAS_2, PECAS_PROX_2, versaoCondicoes2, condicoes2Ativas, versaoDoAcerto,
  MEDIA_N, MOTIVOS_ISENCAO, NOVAS_PADRAO, hojeIso, atrasoAcerto, linhasAtraso, textoNegociacao, versaoComissaoAntiga, BRINDE_FAIXA_500_ANTIGA, mediaVendas, avaliarMinimo, kitNovoLiberado, versaoLegada, versaoDaRevendedora, versaoDaEntrega, AVISO_BB, FAIXAS_OFICIAIS, PRATA_FAIXAS, REMARCACAO, FATOR_BRINDE_PAGAMENTO, TAXA_BAIXA_VENDA, REGRAS_GERAIS_OFICIAIS, CONTAS_PAGAMENTO, FORMA_LABEL, PARCELAS_CARTAO, novaVersaoRegras, normalizarVersao, versaoVigente, versaoDoKit,
  faixaPor, descontoRemarcacao, vezCobravel, fatorBrindePagamento, taxaBaixaVenda, calcularAcerto, normalizarCodigo, limitarCodigo, codigoPecaValido, codigoBrindeValido, materialNaoBrinde, AVISO_MATERIAL_BRINDE, conferirBrindes, diffVersoes, contasLista, totalPago,
  formasPagamentoPadrao, reais, textoRegras, textoRegrasPrata, pecasProximoMes, pecasProxDaData, limitarPecasProx, PECAS_PROX_MAX, VIGENCIA_PECAS_100, PECAS_PROX_PADRAO, versaoEfetiva, aplicarComissaoEspecial, comissaoEspecialDe, modalidadeDe, MODALIDADE_LB, PRATA_PADRAO };
