import { trocadoAgora } from "@/apps/montagem/lib/lista-segura";
import { globLocal } from "@/lib/glob-local";
// Sorelly Admin · montagem — domain/pf.js
// Pagamentos a Fornecedores (portado do app HTML "PAG FORNECEDORES"): só cálculo e regras, nada de tela.
// Estado: um objeto `pf` (s.pf) com a mesma forma das variáveis do HTML. Todas as funções recebem o `pf` e NÃO mexem nele, exceto as marcadas "muda o pf" (sincronizar*, semear*, pt*Sync, tokenAcerto).
// As telas leem as funções puras; qualquer mudança passa por pfReduz(s, {op, ...}) (copia o pf, muda, sincroniza e devolve {patch, msg}).
// Dados reais (valores, revendedoras) ficam em pf-dados.local.js (gitignored); sem esse arquivo o estado nasce vazio.
// Funções que no HTML devolviam HTML (badge, prazoTxt...) aqui devolvem DADOS ({texto, cor}); cor: gray|green|red|orange|blue|purple|cyan|yellow.

import { impactoPedido, motivoImpacto, pendenteReal } from "@/apps/montagem/domain/pf-limite";
import { temAutorizacao } from "@/apps/montagem/domain/autorizacoes";
import { ehArquivo } from "@/apps/montagem/lib/arquivo";
import { aplicarReconcPassadas, conferirNovaPassada, extrasPassada, marcaDoItem, passadaRepetida } from "@/apps/montagem/domain/passada-identidade";
import { cicloMensal } from "@/apps/montagem/domain/producao-ciclo";
import { contaPoint, validarUsoCredito } from "@/apps/montagem/domain/point-conta";
import { procurarMesmoPagamento, cadastroExiste, vincularPagamento, registrarExcecao } from "@/apps/montagem/domain/pix-identidade";
import { aplicarRevisao } from "@/apps/montagem/domain/revisao-financeira";

// pagamentos novos que estão na planilha "Pag. Fornecedores Nova 2026" e ainda não estavam no sistema (arquivo local gitignored)
var ATU_PF = (function(){ try { var m = globLocal("apps/montagem/domain/pf-atualizacao.local.js"); var k = Object.keys(m)[0]; return k ? m[k].default : null; } catch(e){ return null; } })();
var TEM_ATU_PF = !!(ATU_PF && ATU_PF.lancamentos && ATU_PF.lancamentos.length);
var LOCAL = (function(){ try { var m = globLocal("apps/montagem/domain/pf-dados.local.js"); var k = Object.keys(m)[0]; return k ? m[k].default : null; } catch(e){ return null; } })();

// ---------- constantes (HTML 1300-1307, 3111-3116, 4045, 4152-4163, 4791, 5366, 5613) ----------
var FORMAS = {
  boleto:          {label:"Boleto",          nf:"com", cor:"blue"},
  pix_empresa:     {label:"Pix empresa",     nf:"com", cor:"cyan"},
  cartao:          {label:"Cartão",          nf:"com", cor:"purple"},
  cheque:          {label:"Cheque",          nf:"com", cor:"yellow"},
  pix_revendedora: {label:"Pix revendedora", nf:"sem", cor:"orange"}
};
var NF_LABEL = {com:"Com NF", sem:"Sem NF"};
var MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
var PERIODICIDADES = {
  d10:    {label:"A cada 10 dias", cortes:function(m){ return [10,20,ultDia(m)]; }},
  d15:    {label:"A cada 15 dias", cortes:function(m){ return [15,ultDia(m)]; }},
  mensal: {label:"Mensal",         cortes:function(m){ return [ultDia(m)]; }},
  custom: {label:"Livre",          cortes:function(m){ return [ultDia(m)]; }},
  venc:   {label:"No vencimento da parcela", cortes:function(m){ return [ultDia(m)]; }}   // Lucas, 24/11/2026: cada parcela é paga na própria data de vencimento
};
var F_TIPO = [["tudo","Tudo"],["sem","Só SEM NF (o que pagamos)"],["com","Só COM NF (controle)"]];
var F_PER  = [["3","3 meses"],["6","6 meses"],["12","12 meses"],["all","Todos"]];
var F_SIT  = [["tudo","Tudo"],["aberto","Em aberto"],["atraso","Em atraso"],["quitado","Quitado"]];
var FILTRO_PADRAO = {tipo:"tudo", per:"12", sit:"tudo"};
var LIMIAR_MES = 1.5, LIMIAR_JANELA = 1.6, DIAS_ALERTA_PROXIMO = 7;   // limiares dos alertas
var MQ_MAQUINAS = ["Cielo","Getnet","Link de pagamento Cielo","Link de pagamento Getnet"];
var PT_FORN = 2;   // a Point funciona como conta corrente (tela própria)
// prestador de serviço (pessoa que presta serviço e recebe por fora; pode ser funcionário ou sócio) é separado do fornecedor
// PRODUÇÃO DE PEÇAS (09/12/2026, Lucas: "aonde está produção externa vai ficar como Produção de peças, igual ao sistema DevMaster"). O nome antigo "Produção externa" continua reconhecido.
var CAT_PROD_PECAS = "Produção de peças", SUF_PROD_PECAS = " - Produção de peças";
function ehProdPecas(f){ return !!f && (f.cat===CAT_PROD_PECAS || f.cat==="Produção externa"); }
var PREST_CATS = ["Segurança","Valor extra","Consultoria / assessoria","Serviço pontual",CAT_PROD_PECAS,"Outros"];
var VINCULOS = [["funcionario","Funcionário(a)"],["socio","Sócio / família"],["dentro","Prestador dentro da empresa"],["externo","Externo"]];
function ehPrestador(f){ return !!f && (f.tipo==="prestador" || /^Prestador/.test(f.cat||"")); }
// REPRESENTANTE (Lucas, 02/12/2026): terceiro tipo do Cadastro. Continua sendo prestador (tipo "prestador", entra em tudo que soma prestadores); a categoria "Representante" separa na tela.
var REP_CAT = "Representante";
function ehRepresentante(f){ return ehPrestador(f) && f.cat===REP_CAT; }
var FORN_CATS = ["Fornecedor de peças","Galvânica / banho","Gráfica","Maquininha / cartão","Tecnologia / sistema","Outros"];
var CAMPOS_BUSCA = [["","Tudo","Buscar nome, conta ou valor"],["n","Nome","Buscar pelo nome da revendedora"],["c","Conta","Buscar pela conta"],["v","Valor","Buscar pelo valor — ex.: 1.914,00"]];

// ---------- helpers de texto/data (HTML 3093-3121, 4046, 4174-4175, 4836) ----------
function brl(v){ return (v||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"}); }
function nbr(v){ return (v||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2}); }
function dbr(d){ return d ? d.split("-").reverse().join("/") : "—"; }
function p2(n){ return String(n).padStart(2,"0"); }
function isoLocal(d){ return d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate()); }   // sem fuso (o HTML usava toISOString)
function hojeData(){ var d = new Date(); d.setHours(0,0,0,0); return d; }
function hojeIso(){ return isoLocal(hojeData()); }
function dias(d){ return d ? Math.round((new Date(d+"T00:00:00") - hojeData())/86400000) : null; }
function prazoTxt(d){   // HTML prazoTxt -> dados
  var n = dias(d);
  if(n===null) return {texto:"—", cor:"gray", dias:null};
  if(n<0)   return {texto:Math.abs(n)+" dias em atraso", cor:"red", dias:n};
  if(n===0) return {texto:"vence hoje", cor:"red", dias:n};
  if(n<=7)  return {texto:"em "+n+" dias", cor:"orange", dias:n};
  return {texto:"em "+n+" dias", cor:"gray", dias:n};
}
function ultDia(mes){ var a = mes.split("-").map(Number); return new Date(a[0],a[1],0).getDate(); }
function diaISO(mes, dia){ return mes+"-"+p2(Math.min(dia,ultDia(mes))); }
function addDias(iso, n){ var d = new Date(iso+"T00:00:00"); d.setDate(d.getDate()+n); return isoLocal(d); }
// Mesmo dia no mês seguinte; se o mês é mais curto, cai no ÚLTIMO dia dele (31/01 + 1 mês = 28/02; 31/03 + 1 mês = 30/04). Antes (regra do HTML, setMonth) 31/01 + 1 mês virava 03/03 e o Nickolas digitava à mão (Marcus, 29/10/2026).
function addMeses(iso, n){
  var p = String(iso).split("-"), dia = parseInt(p[2], 10), alvo = new Date(parseInt(p[0], 10), parseInt(p[1], 10)-1+n, 1);
  var ultimo = new Date(alvo.getFullYear(), alvo.getMonth()+1, 0).getDate();
  alvo.setDate(Math.min(dia, ultimo));
  return isoLocal(alvo);
}
// data "AAAA-MM-DD" que existe de verdade (31/04 não existe)
function dataValida(iso){ var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso||"")); if(!m) return false; var d = new Date(+m[1], +m[2]-1, +m[3]); return d.getFullYear()===+m[1] && d.getMonth()===+m[2]-1 && d.getDate()===+m[3]; }
function mesLabel(iso){ var a = iso.split("-"); return MESES[parseInt(a[1],10)-1]+"/"+a[0]; }
function mesCurto(m){ var a = m.split("-"); return MESES[parseInt(a[1],10)-1].slice(0,3)+"/"+a[0].slice(2); }
function mesAtual(){ return hojeIso().slice(0,7); }
function mesMais(mes, n){ var a = mes.split("-").map(Number), d = new Date(a[0], a[1]-1+n, 1); return isoLocal(d).slice(0,7); }
function r2(v){ return Math.round(((+v)||0)*100)/100; }
function num(v){ var x = parseFloat(v); return isNaN(x) ? 0 : x; }
function soma(ls, f){ return ls.reduce(function(s,x){ return s+f(x); }, 0); }
function semanaAtual(){   // segunda a domingo da semana de hoje (HTML renderAlertas)
  var h = hojeData(), ini = new Date(h); ini.setDate(h.getDate()-((h.getDay()+6)%7));
  var fim = new Date(ini); fim.setDate(ini.getDate()+6);
  return {ini:isoLocal(ini), fim:isoLocal(fim)};
}

// ---------- cache por objeto pf (substitui _janCache/_mqMapa). Quem muda o pf à mão deve chamar invalidar(pf). ----------
var CACHES = new WeakMap();
function cache(pf){ var c = CACHES.get(pf); if(!c){ c = {jan:{}, mq:null}; CACHES.set(pf, c); } return c; }
function invalidar(pf){ CACHES.delete(pf); }
// 20/12/2026: número da próxima passada de maquininha SEMPRE acima do maior já usado. Em 14/12/2026 uma tela atrasada gravou o contador para trás e 13 passadas
// nasceram com número repetido (a lista deixou de ser gravada item a item). O contador gravado pode estar atrasado; o maior número da lista manda.
function proxIdPassada(pf){
  var mx = (pf.mqPassadas||[]).reduce(function(m, p){ return typeof p.id==="number" && p.id>m ? p.id : m; }, 0);
  if(!(pf.seq.mqP>mx)) pf.seq.mqP = mx+1;
  return pf.seq.mqP++;
}

// ---------- estado ----------
function pfVazio(){
  return {fornecedores:[], pedidos:[], acertos:{}, pagamentos:[], lancamentos:[], tokensAcerto:{}, mqPassadas:[], mqFech:{}, mqBaixas:[], mqDist:{},
    ptSaldoIni:0, ptBoleto:{}, ptAberto:{}, mqFornId:1, seq:{L:1, F:1, P:1, Pg:1, mqP:1, mqB:1}};
}
function pfDeDados(d){   // converte o formato do arquivo local (seqL, seqF...) para o pf
  d = JSON.parse(JSON.stringify(d||{}));
  var v = pfVazio();
  ["fornecedores","pedidos","pagamentos","lancamentos","mqPassadas","mqBaixas"].forEach(function(k){ if(Array.isArray(d[k])) v[k] = d[k]; });
  ["acertos","tokensAcerto","mqFech","mqDist","ptBoleto","ptAberto","ajustesPed","linksPedido"].forEach(function(k){ if(d[k] && typeof d[k]==="object") v[k] = d[k]; });
  if(d.ptSaldoIni!=null) v.ptSaldoIni = d.ptSaldoIni;
  if(d.mqFornId) v.mqFornId = d.mqFornId;
  v.seq = {L:d.seqL||1, F:d.seqF||1, P:d.seqP||d.seqPedidoInicial||1, Pg:d.seqPg||1, mqP:d.mqSeqP||1, mqB:d.mqSeqB||1};
  return v;
}
// separa fornecedor de prestador e cadastra quem recebe por fora (idempotente: roda em estado novo e antigo)
var PRESTADORES_INI = [["Amanda de Miranda","funcionario"],["Priscila","funcionario"],["Nickolas","socio"],["Lucas","socio"],["Lucas Castilho","dentro"]];
// Charme e Linda (25/11/2026): sem marca de "já feito". Confere pelo conteúdo e põe de volta o que faltar, porque o que chega do servidor pode trazer a lista antiga de pedidos.
function semearCharmeLinda(pf){
  var mudou = false;
  var semear = function(nome, numero, total, comNF, semNF, chave, favorecido, folha){
    var fo = pf.fornecedores.filter(function(f){ return f.nome.toLowerCase()===nome.toLowerCase(); })[0];
    if(!fo){ fo = {id:pf.seq.F++, nome:nome, tipo:"fornecedor", cat:"Fornecedor de peças · bruto SP", cnpj:"A confirmar", tipoNeg:"Bruto", formas:Object.keys(FORMAS), ciclo:{periodicidade:"mensal", cortes:[31], prazoDias:0}}; pf.fornecedores.push(fo); }
    // 26/11/2026 (Marcus): a chave do pedido vira CAMPO da parcela (favorecido, banco, chavePix, folha), para o Direcionar ler sem decifrar o texto da conta. Charme e Linda são "até o final de cada pedido".
    var dados = {favorecido:favorecido.replace(/\s*\(.*\)\s*$/, ""), banco:(favorecido.match(/\(([^)]+)\)/) || [])[1] || "", chavePix:chave, folha:folha};
    var feito = pf.pedidos.filter(function(p){ return p.fornId===fo.id && p.numero===numero; })[0];
    if(feito){ (feito.parcelas || []).forEach(function(pc){ if(!pc.chavePix){ Object.assign(pc, dados); mudou = true; } }); return; }
    mudou = true;
    fo.ciclo = {periodicidade:"venc", cortes:[31], prazoDias:0}; fo.formas = Object.keys(FORMAS);
    pf.pedidos.push({id:pf.seq.P++, fornId:fo.id, numero:numero, data:"2026-11-25", total:total, nfTipo:"misto", comNF:comNF, semNF:semNF, cnpj:"CNPJ 67 · Axis", nfNum:"", ref:"",
      descricao:"Pedido de 25/11/2026: R$ "+total.toFixed(2).replace(".", ",")+" = R$ "+comNF.toFixed(2).replace(".", ",")+" em Pix do CNPJ 67 Axis (com nota) até sexta, 27/11 + R$ "+semNF.toFixed(2).replace(".", ",")+" em Pix revendedora até sábado, 28/11. Favorecido: "+favorecido+" · chave Pix "+chave+". Na folha, anotar: "+folha+".",
      parcelas:[Object.assign({forma:"pix_empresa", venc:"2026-11-27", valor:comNF, conta:"Pix CNPJ 67 Axis · "+favorecido+" · "+chave, status:"Pendente"}, dados), Object.assign({forma:"pix_revendedora", venc:"2026-11-28", valor:semNF, conta:"Pix revendedora · "+favorecido+" · "+chave+" · folha: "+folha, status:"Pendente"}, dados)]});
  };
  semear("Charme", "Charme · 25/11/2026", 3576, 357.6, 3218.4, "31.921.691/0001-90", "DAVIP Comércio de Presentes (Santander)", "PIX CHARME");
  semear("Linda", "Linda · 25/11/2026", 6967, 1967, 5000, "(11) 96359-2891", "STAND ACESSORIOS LTDA", "PIX LINDA");
  if(mudou) invalidar(pf);
  return mudou;
}
function pfMigrar(pf){
  pf.fornecedores.forEach(function(f){ if(!f.tipo){ f.tipo = /^Prestador/.test(f.cat||"") ? "prestador" : "fornecedor"; if(f.tipo==="prestador"){ f.vinculo = f.vinculo || "funcionario"; var resto = (f.cat||"").split("·").slice(1).join("").trim().toLowerCase(); f.cat = PREST_CATS.filter(function(x){ return x.toLowerCase()===resto; })[0] || "Outros"; } } });
  pf.fornecedores.forEach(function(f){ if(f.nome==="Lucas Castilho" && f.vinculo==="externo" && !pf.lcAjustado){ f.vinculo = "dentro"; } });
  pf.lcAjustado = true;
  if(!pf.prestSemeados){
    PRESTADORES_INI.forEach(function(x){
      if(pf.fornecedores.some(function(f){ return f.nome.toLowerCase()===x[0].toLowerCase(); })) return;
      pf.fornecedores.push({id:pf.seq.F++, nome:x[0], tipo:"prestador", vinculo:x[1], cat:"Outros", cnpj:"", formas:Object.keys(FORMAS), ciclo:{periodicidade:"mensal", cortes:[31], prazoDias:0}});
    });
    pf.prestSemeados = true;
  }
  // Helcio (serviço do fim de semana de 17-18/10/2026): R$ 990,00, já entrou R$ 618,80 de pix de revendedora; pagar até 25/10, pix mínimo R$ 200,00
  if(!pf.helcioSemeado){
    var hel = pf.fornecedores.filter(function(f){ return f.nome.toLowerCase()==="helcio"; })[0];
    if(!hel){ hel = {id:pf.seq.F++, nome:"Helcio", tipo:"prestador", vinculo:"externo", cat:"Serviço pontual", cnpj:"", formas:Object.keys(FORMAS), ciclo:{periodicidade:"mensal", cortes:[31], prazoDias:0}}; pf.fornecedores.push(hel); }
    pf.pedidos.push({id:pf.seq.P++, fornId:hel.id, numero:"Helcio · 10/2026", data:"2026-10-19", total:990, nfTipo:"sem", comNF:0, semNF:990, cnpj:"Sem NF", nfNum:"",
      descricao:"Serviço prestado no fim de semana (17 e 18/10/2026). Combinado: R$ 990,00 em pix de revendedora, pagar até 25/10/2026, com pix de no mínimo R$ 200,00.", limite:"2026-10-25", pixMin:200,
      parcelas:[{forma:"pix_revendedora", venc:"2026-10-19", valor:618.8, conta:"Pix de revendedora (lançado pelo Lucas)", status:"Pago"}, {forma:"pix_revendedora", venc:"2026-10-25", valor:371.2, conta:"", status:"Pendente"}]});
    var hPd = pf.pedidos[pf.pedidos.length-1]; invalidar(pf);
    hPd.parcelas.forEach(function(p){ if(p.status==="Pago"){ logPagamento(pf, hPd, p, FORMAS[p.forma], p.conta); lancarBaixaAuto(pf, hPd, p); } });
    pf.helcioSemeado = true;
  }
  // Ello Print (tintas da impressora, 19/10/2026): R$ 3.600,00 = 30% com NF no cartão à vista (CNPJ 46) + 70% sem NF por pix de revendedora até 01/11
  if(!pf.elloSemeado){
    var ello = pf.fornecedores.filter(function(f){ return f.nome.toLowerCase()==="ello print"; })[0];
    if(!ello){ ello = {id:pf.seq.F++, nome:"Ello Print", tipo:"fornecedor", cat:"Outros", cnpj:"", formas:Object.keys(FORMAS), ciclo:{periodicidade:"mensal", cortes:[31], prazoDias:0}}; pf.fornecedores.push(ello); }
    pf.pedidos.push({id:pf.seq.P++, fornId:ello.id, numero:"Ello Print · 20/10/2026", data:"2026-10-20", total:3600, nfTipo:"misto", comNF:1080, semNF:2520, cnpj:"CNPJ 46 · Sorelly Comércio", nfNum:"",
      descricao:"Refil de tinta Epson T544122 Preto (3 un, R$ 207,00); bolsas de tinta C5390/C5810/C5890: Preta 10K (3 un, R$ 1.197,00), Ciano 5K (2 un, R$ 732,00), Yellow 5K (2 un, R$ 732,00) e Magenta 5K (2 un, R$ 732,00). Faturado na Mayz (CNPJ 46): 30% com nota (R$ 1.080,00) no cartão de crédito à vista em 20/10; 70% sem nota (R$ 2.520,00) em pix de revendedora para a conta PF informada, quitando até 01/11/2026.",
      parcelas:[{forma:"cartao", venc:"2026-10-20", valor:1080, conta:"Cartão de crédito à vista · CNPJ 46 Mayz", status:"Pendente"}, {forma:"pix_revendedora", venc:"2026-11-01", valor:2520, conta:"", status:"Pendente"}]});
    invalidar(pf); pf.elloSemeado = true;
  }
  // Charme e Linda (pedidos de 25/11/2026, pedido do Marcus): cada um se divide em Pix do CNPJ 67 Axis (com nota, até sexta 27/11) e Pix revendedora (até sábado 28/11).
  // O ciclo "No vencimento da parcela" faz o Direcionar mostrar cada valor com a sua data limite. Roda uma vez (idempotente pela marca).
  semearCharmeLinda(pf);
  // pagamentos novos da planilha (Pontual, setembro e outubro/2026): entra só o que ainda não existe (mesmo fornecedor, data e valor), sem duplicar
  if(!pf.atuV1 && ATU_PF && Array.isArray(ATU_PF.lancamentos)){
    var temL = {}; pf.lancamentos.forEach(function(l){ var k = l.fornId+"|"+l.data+"|"+l.valor.toFixed(2); temL[k] = (temL[k]||0)+1; });
    ATU_PF.lancamentos.forEach(function(x){ var k = x.fornId+"|"+x.data+"|"+x.valor.toFixed(2); if(temL[k]>0){ temL[k]--; return; }
      pf.lancamentos.push({id:pf.seq.L++, fornId:x.fornId, mes:x.limite.slice(0,7), limite:x.limite, chave:x.fornId+"|"+x.limite, data:x.data, revendedora:x.revendedora, valor:x.valor, conta:x.conta||"", arqNome:"", arqTipo:"", arqData:"", conferido:false, conferidoEm:""}); });
    if(Array.isArray(ATU_PF.mqPassadas)){ var temP = {}; pf.mqPassadas.forEach(function(p){ var k = p.rev.toLowerCase().trim()+"|"+p.valor; temP[k] = (temP[k]||0)+1; });
      ATU_PF.mqPassadas.forEach(function(x){ var k = x.rev.toLowerCase().trim()+"|"+x.valor; if(temP[k]>0){ temP[k]--; return; } pf.mqPassadas.push(Object.assign({id:pf.seq.mqP++}, x)); }); }
    if(ATU_PF.mqFech) Object.keys(ATU_PF.mqFech).forEach(function(m){ if(!pf.mqFech[m]) pf.mqFech[m] = Object.assign({}, ATU_PF.mqFech[m]); });
    // o desconto de cartão de setembro (R$ 37.537,50) nasceu como "baixado" e por isso não entrava nas janelas; a planilha o conta como pago na 1ª dezena e no resto: tira a baixa automática para ele se distribuir sozinho
    pf.mqBaixas = pf.mqBaixas.filter(function(b){ return !(b.mes==="2026-09" && b.forma==="Desconto em conta" && b.conta==="Abatido na conta do banho" && !b.arqNome); });
    pf.atuV1 = true; invalidar(pf);
  }
  // Pontual, de nov/2026 em diante: a planilha "Pontual - Negociações PAG. 1.0" tem a relação completa de Pix e boleto por dia; troca as parcelas que ainda estão pendentes (as já pagas ficam)
  if(!pf.atuV2c && ATU_PF && Array.isArray(ATU_PF.parcelasPontualV2)){
    var pontF = pf.fornecedores.filter(function(f){ return f.nome==="Pontual"; })[0], MMM = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
    if(pontF){
      var porMes = {}; ATU_PF.parcelasPontualV2.forEach(function(x){ (porMes[x.mes] = porMes[x.mes]||[]).push(x); });
      Object.keys(porMes).sort().forEach(function(m){
        var num = "Pontual "+MMM[parseInt(m.slice(5), 10)-1]+"/"+m.slice(0,4), pd = pf.pedidos.filter(function(p){ return p.fornId===pontF.id && p.numero===num; })[0];
        if(!pd){ var molde = pf.pedidos.filter(function(p){ return p.fornId===pontF.id && /^Pontual /.test(p.numero); }).pop();
          pd = Object.assign({}, molde, {id:pf.seq.P++, numero:num, data:m+"-01", total:0, comNF:0, semNF:0, parcelas:[], obs:"Acerto mensal "+num+" (planilha de negociação da Pontual). Nao inclui desconto de cartao (aba maquininhas)"}); pf.pedidos.push(pd); }
        var fica = pd.parcelas.filter(function(q){ return q.status!=="Pendente"; }), novas = porMes[m].filter(function(x){ var i = fica.findIndex(function(q){ return q.venc===x.venc && Math.abs(q.valor-x.valor)<0.005 && (q.forma==="boleto")===(x.forma==="boleto"); }); if(i>=0){ fica.splice(i, 1); return false; } return true; });
        var mantidas = pd.parcelas.filter(function(q){ return q.status!=="Pendente"; });
        pd.parcelas = mantidas.concat(novas.map(function(x){ return {forma:x.forma, venc:x.venc, valor:x.valor, conta:x.forma==="boleto" ? "Boleto — CNPJ 46" : "Pix revendedora", status:"Pendente"}; })).sort(function(a, b){ return a.venc.localeCompare(b.venc); });
        pd.comNF = r2(soma(pd.parcelas.filter(function(q){ return q.forma==="boleto"; }), function(q){ return q.valor; })); pd.semNF = r2(soma(pd.parcelas.filter(function(q){ return q.forma!=="boleto"; }), function(q){ return q.valor; })); pd.total = r2(pd.comNF+pd.semNF);
        pd.obs = "Acerto mensal "+num+" — "+pd.parcelas.filter(function(q){ return q.forma!=="boleto"; }).length+" pix revendedora + "+pd.parcelas.filter(function(q){ return q.forma==="boleto"; }).length+" boletos (planilha de negociação da Pontual, 20/10/2026). Nao inclui desconto de cartao (aba maquininhas)";
      });
    }
    // parcelas soltas (ex.: Pix de junho que estava com data inexistente na planilha e já tinha sido pago) e cartões passados depois
    (ATU_PF.parcelasPontualExtra||[]).forEach(function(x){
      var pd = pf.pedidos.filter(function(p){ return p.fornId===(pontF && pontF.id) && p.numero==="Pontual "+MMM[parseInt(x.mes.slice(5), 10)-1]+"/"+x.mes.slice(0,4); })[0]; if(!pd) return;
      if(pd.parcelas.some(function(q){ return q.venc===x.venc && Math.abs(q.valor-x.valor)<0.005 && (q.forma==="boleto")===(x.forma==="boleto"); })) return;
      pd.parcelas.push({forma:x.forma, venc:x.venc, valor:x.valor, conta:x.forma==="boleto" ? "Boleto — CNPJ 46" : "Pix revendedora", status:x.status||"Pendente"});
      pd.parcelas.sort(function(a, b){ return a.venc.localeCompare(b.venc); });
      pd.comNF = r2(soma(pd.parcelas.filter(function(q){ return q.forma==="boleto"; }), function(q){ return q.valor; })); pd.semNF = r2(soma(pd.parcelas.filter(function(q){ return q.forma!=="boleto"; }), function(q){ return q.valor; })); pd.total = r2(pd.comNF+pd.semNF);
    });
    if(Array.isArray(ATU_PF.mqPassadasV4)){ var temP4 = {}; pf.mqPassadas.forEach(function(p){ var k = p.rev.toLowerCase().trim()+"|"+p.valor; temP4[k] = (temP4[k]||0)+1; });
      ATU_PF.mqPassadasV4.forEach(function(x){ var k = x.rev.toLowerCase().trim()+"|"+x.valor; if(temP4[k]>0){ temP4[k]--; return; } pf.mqPassadas.push(Object.assign({id:pf.seq.mqP++}, x)); }); }
    pf.atuV2c = true; invalidar(pf);
  }
  // Prestadores de outubro/2026 (resumo do mês da planilha): Higor, Lucas Castilho, Izadora e Priscila, tudo em pix de revendedora. Dados reais só no arquivo local.
  if(!pf.atuV3 && ATU_PF && Array.isArray(ATU_PF.prestadoresOut)){
    ATU_PF.prestadoresOut.forEach(function(x){
      var fo = pf.fornecedores.filter(function(g){ return g.nome.toLowerCase().indexOf(x.nome.toLowerCase())===0; })[0];
      if(!fo){ fo = {id:pf.seq.F++, nome:x.nome, tipo:"prestador", vinculo:x.vinculo||"externo", cat:x.cat||"Prestador de serviço", cnpj:"", formas:Object.keys(FORMAS), ciclo:{periodicidade:"mensal", cortes:[31], prazoDias:0}}; pf.fornecedores.push(fo); }
      var num = fo.nome+" · "+x.mes.slice(5)+"/"+x.mes.slice(0,4);
      if(pf.pedidos.some(function(p){ return p.fornId===fo.id && p.numero===num; })) return;
      var pd = {id:pf.seq.P++, fornId:fo.id, numero:num, data:x.mes+"-01", total:r2(soma(x.parcelas, function(q){ return q.valor; })), nfTipo:"sem", comNF:0, semNF:r2(soma(x.parcelas, function(q){ return q.valor; })), cnpj:"Sem NF", nfNum:"", descricao:x.obs||"", limite:x.parcelas[x.parcelas.length-1].venc, pixMin:0,
        parcelas:x.parcelas.map(function(q){ return {forma:"pix_revendedora", venc:q.venc, valor:q.valor, conta:"Pix revendedora", status:q.pago ? "Pago" : "Pendente"}; })};
      pf.pedidos.push(pd); invalidar(pf);
      pd.parcelas.forEach(function(q){ if(q.status==="Pago"){ logPagamento(pf, pd, q, FORMAS[q.forma], q.conta); lancarBaixaAuto(pf, pd, q); } });
    });
    pf.atuV3 = true; invalidar(pf);
  }
  // Point (planilha, 20/10/2026): pedidos de setembro (conta corrente), boleto e Pix pagos e os Pix de revendedora de setembro e outubro; entra só o que ainda não existe
  if(!pf.atuV5 && ATU_PF && (ATU_PF.pointSep || ATU_PF.lancamentosPoint)){
    var ptF = pf.fornecedores.filter(function(g){ return g.nome==="Point"; })[0];
    if(ptF){
      var S = ATU_PF.pointSep, pdS = S && pf.pedidos.filter(function(p){ return p.fornId===ptF.id && p.numero==="Point set/2026"; })[0];
      if(pdS && !(pdS.itens||[]).length){ pdS.itens = S.itens.map(function(i){ return {cod:i.cod, data:i.data, valor:i.valor}; }); if(S.pix && pdS.parcelas[0]) pdS.parcelas[0].valor = S.pix; pf.ptAberto[pdS.id] = false; ptSync(pdS); }
      if(S && S.boleto) Object.keys(S.boleto).forEach(function(m){ if(!pf.ptBoleto[m]) pf.ptBoleto[m] = S.boleto[m]; });
      var temPt = {}; pf.lancamentos.filter(function(l){ return l.fornId===ptF.id; }).forEach(function(l){ var k = l.data+"|"+l.valor.toFixed(2); temPt[k] = (temPt[k]||0)+1; });
      (ATU_PF.lancamentosPoint||[]).forEach(function(x){ var k = x.data+"|"+x.valor.toFixed(2); if(temPt[k]>0){ temPt[k]--; return; }
        pf.lancamentos.push({id:pf.seq.L++, fornId:ptF.id, mes:x.limite.slice(0,7), limite:x.limite, chave:ptF.id+"|"+x.limite, data:x.data, revendedora:x.revendedora, valor:x.valor, conta:x.conta||"", arqNome:"", arqTipo:"", arqData:"", conferido:false, conferidoEm:""}); });
    }
    pf.atuV5 = true; invalidar(pf);
  }
  // pedidos novos lançados à mão pelo Marcus (ex.: Pontual NF 11660): entram como pedido próprio; se o Pix já estava dentro do pedido do mês, sai de lá para não contar duas vezes
  if(!pf.atuV10 && ATU_PF && Array.isArray(ATU_PF.pedidosNovos)){
    (ATU_PF.removerParcelas||[]).forEach(function(r){ var fo0 = pf.fornecedores.filter(function(g){ return g.nome===r.fornNome; })[0]; if(!fo0) return;
      for(var pi = 0; pi<pf.pedidos.length; pi++){ var p0 = pf.pedidos[pi]; if(p0.fornId!==fo0.id) continue; var i0 = p0.parcelas.findIndex(function(z){ return z.status==="Pendente" && z.forma===r.forma && z.venc===r.venc && Math.abs(z.valor-r.valor)<0.005; });
        if(i0>=0){ p0.parcelas.splice(i0, 1); p0.comNF = r2(soma(p0.parcelas.filter(function(z){ return z.forma!=="pix_revendedora" && z.forma!=="pix_empresa"; }), function(z){ return z.valor; })); p0.semNF = r2(soma(p0.parcelas.filter(function(z){ return z.forma==="pix_revendedora" || z.forma==="pix_empresa"; }), function(z){ return z.valor; })); p0.total = r2(p0.comNF+p0.semNF); break; } } });
    ATU_PF.pedidosNovos.forEach(function(x){
      var fo = pf.fornecedores.filter(function(g){ return g.nome===x.fornNome; })[0]; if(!fo) return;
      if(pf.pedidos.some(function(p){ return p.fornId===fo.id && p.numero===x.numero; })) return;
      if(!x.semDedupe) x.parcelas.filter(function(q){ return q.forma!=="boleto"; }).forEach(function(q){
        pf.pedidos.forEach(function(p){ if(p.fornId!==fo.id || /^(NF|Pontual NF)/.test(p.numero)) return;
          var i = p.parcelas.findIndex(function(z){ return z.forma!=="boleto" && z.status==="Pendente" && z.venc===q.venc && Math.abs(z.valor-q.valor)<0.005; }); if(i<0 || q.__tirou) return;
          p.parcelas.splice(i, 1); q.__tirou = true;
          p.comNF = r2(soma(p.parcelas.filter(function(z){ return z.forma==="boleto"; }), function(z){ return z.valor; })); p.semNF = r2(soma(p.parcelas.filter(function(z){ return z.forma!=="boleto"; }), function(z){ return z.valor; })); p.total = r2(p.comNF+p.semNF); }); });
      pf.pedidos.push({id:pf.seq.P++, fornId:fo.id, numero:x.numero, data:x.data, total:x.total, nfTipo:"misto", comNF:x.comNF, semNF:x.semNF, cnpj:x.cnpj, nfNum:x.nfNum||"", descricao:x.descricao||"", limite:x.parcelas[x.parcelas.length-1].venc,
        parcelas:x.parcelas.map(function(q){ return {forma:q.forma, venc:q.venc, valor:q.valor, conta:q.forma==="boleto" ? "Boleto — "+x.cnpj : (q.forma==="cheque" ? "Cheque — "+x.cnpj : "Pix revendedora"), status:"Pendente"}; })});
    });
    pf.atuV10 = true; invalidar(pf);
  }
  // Pix de revendedora pagos a outros fornecedores (Mega Sul, Office Graf, Devmaster...) que a planilha tem e o sistema não; cai na dezena/quinzena do mês do pagamento
  if(!pf.atuV11 && ATU_PF && Array.isArray(ATU_PF.lancamentosForn)){
    invalidar(pf);
    var temF = {}; pf.lancamentos.forEach(function(l){ var k = l.fornId+"|"+l.data+"|"+l.valor.toFixed(2); temF[k] = (temF[k]||0)+1; });
    ATU_PF.lancamentosForn.forEach(function(x){
      var fo2 = pf.fornecedores.filter(function(g){ return g.nome===x.fornNome; })[0]; if(!fo2) return;
      var k = fo2.id+"|"+x.data+"|"+x.valor.toFixed(2); if(temF[k]>0){ temF[k]--; return; }
      var js = janelasDoForn(pf, fo2.id).filter(function(j){ return j.mes===x.mes; }), hint = x.limiteHint || x.data, jj = js.filter(function(j){ return j.limite>=hint; })[0] || js[js.length-1];
      var lim = jj ? jj.limite : diaISO(x.mes, 31);
      pf.lancamentos.push({id:pf.seq.L++, fornId:fo2.id, mes:x.mes, limite:lim, chave:fo2.id+"|"+lim, data:x.data, revendedora:x.revendedora, valor:x.valor, conta:x.conta||"", arqNome:"", arqTipo:"", arqData:"", conferido:false, conferidoEm:""}); });
    pf.atuV11 = true; invalidar(pf);
  }
  corrigirParcelasAlteradas(pf);
  // passadas da maquininha de setembro e outubro (planilha "Pag. Fornecedores 2026", colunas L a Q, 19/10/2026): entra só o que ainda não existe (mesma revendedora e valor), sem duplicar
  if(!pf.mqImp2 && LOCAL && Array.isArray(LOCAL.mqExtra)){
    var chavesX = {}; LOCAL.mqExtra.forEach(function(x){ var k = x.rev.toLowerCase()+"|"+x.valor; chavesX[k] = (chavesX[k]||0)+1; });
    pf.mqPassadas = pf.mqPassadas.filter(function(p){ if(p.id>388 || p.data.slice(5,7)<"09") return true; var k = p.rev.toLowerCase()+"|"+p.valor; if(chavesX[k]>0){ chavesX[k]--; return true; } return false; });   // tira a passada antiga de set/out que não está na planilha (ex.: 341 no lugar de 314)
    var jaTem = {}; pf.mqPassadas.forEach(function(p){ var k = p.rev.toLowerCase()+"|"+p.valor; jaTem[k] = (jaTem[k]||0)+1; });
    var max = pf.mqPassadas.reduce(function(m, p){ return Math.max(m, p.id); }, 0); if(!(pf.seq.mqP>max)) pf.seq.mqP = max+1;
    LOCAL.mqExtra.forEach(function(x){ var k = x.rev.toLowerCase()+"|"+x.valor; if(jaTem[k]>0){ jaTem[k]--; return; } pf.mqPassadas.push(Object.assign({id:pf.seq.mqP++}, x)); });
    pf.mqImp2 = true; invalidar(pf);
  }
  // prestador de serviço não passa por aprovação de limite: o que já estava pendente vira lançado (Marcus, 09/11/2026)
  var libPrest = false; pf.pedidos.forEach(function(pd){ if(pd.aprov==="pendente" && ehPrestador(forn(pf, pd.fornId))){ delete pd.aprov; delete pd.aprovMotivo; libPrest = true; } });
  if(libPrest) invalidar(pf);
  // chamado do Lucas (09/11/2026): o teto mensal não retém mais nenhum pedido. O que estava "pendente" entra como lançado e guarda só o aviso; parcela paga que não foi registrada entra no registro de pagamentos (sem duplicar).
  var libTeto = false;
  pf.pedidos.forEach(function(pd){ if(pd.aprov!=="pendente") return;
    if(pd.aprovMotivo) pd.avisoLimite = pd.aprovMotivo; delete pd.aprov; delete pd.aprovMotivo; libTeto = true;
    pd.parcelas.forEach(function(p){ if(p.status!=="Pago" || !FORMAS[p.forma]) return;
      var F9 = FORMAS[p.forma], jaTem9 = pf.pagamentos.some(function(g){ return g.fornId===pd.fornId && g.data===p.venc && Math.abs(g.valor-p.valor)<0.005 && g.desc.indexOf("Pedido "+pd.numero)===0; });
      if(!jaTem9){ logPagamento(pf, pd, p, F9, p.conta); if(F9.nf==="sem") lancarBaixaAuto(pf, pd, p); } }); });
  if(libTeto) invalidar(pf);
  return pf;
}
// negociações em aberto dos prestadores de serviço (para o bloco "O que estamos pagando" e o botão "Ver negociação")
function pendentesPrestadores(pf, hoje){
  return pf.pedidos.map(function(pd){
    var f = forn(pf, pd.fornId); if(!ehPrestador(f)) return null;
    var pago = soma(pd.parcelas.filter(function(p){ return p.status==="Pago"; }), function(p){ return p.valor; }), falta = pd.total-pago;
    if(falta<=0.005) return null;
    var dias = pd.limite ? Math.round((new Date(pd.limite+"T12:00:00")-new Date((hoje||"")+"T12:00:00"))/86400000) : null;
    return {pd:pd, f:f, pago:pago, falta:falta, dias:dias, atrasado:dias!==null && dias<0};
  }).filter(Boolean).sort(function(a, b){ return (a.pd.limite||"9999").localeCompare(b.pd.limite||"9999"); });
}
function pfInicial(dados){
  var base = dados || LOCAL;
  var pf = base ? pfDeDados(base) : pfVazio();
  pfMigrar(pf);
  semearLancamentos(pf); semearBaixasMq(pf); sincronizarTudo(pf);
  return pf;
}

// ---------- fornecedor e ciclo (HTML 3117-3170, 3209) ----------
function forn(pf, id){ return pf.fornecedores.find(function(f){ return f.id===id; }); }
function eSem(l){ return FORMAS[l.p.forma].nf==="sem"; }   // só o sem NF tem controle de baixa
function cicloDe(f){
  var c = f && f.ciclo;
  if(c && c.cortes && c.cortes.length) return c;
  return {periodicidade:"mensal", cortes:[31], prazoDias:0};
}
function cicloLabel(f){
  var c = cicloDe(f), base = (PERIODICIDADES[c.periodicidade]||PERIODICIDADES.custom).label;
  if(c.periodicidade==="venc") return base+(c.prazoDias>0 ? " +"+c.prazoDias+"d" : "");
  return base+" · "+c.cortes.join("/")+(c.prazoDias>0 ? " +"+c.prazoDias+"d" : "");
}
function cicloCor(f){ var p = cicloDe(f).periodicidade; return p==="d10" ? "purple" : p==="d15" ? "cyan" : p==="mensal" ? "blue" : "yellow"; }
function blocosDoMes(pf, fornId, mes){   // sobrescrita manual em `acertos` vale mais que o ciclo
  if(cicloDe(forn(pf, fornId)).periodicidade==="venc") return blocosDoVenc(pf, fornId, mes);   // "no vencimento": vale mais que as datas feitas à mão
  var ov = pf.acertos[fornId+"|"+mes];
  if(ov && ov.length) return ov.map(function(b){ return Object.assign({}, b); });
  var c = cicloDe(forn(pf, fornId));
  return c.cortes.slice().sort(function(a,b){ return a-b; }).map(function(d){
    var fim = diaISO(mes, d);
    return {fim:fim, limite: c.prazoDias>0 ? addDias(fim, c.prazoDias) : fim};
  });
}
// ciclo "No vencimento da parcela" (Lucas, 24/11/2026): uma data de pagamento para cada vencimento do mês (+ o último dia, para o que vier adiado)
function blocosDoVenc(pf, fornId, mes){
  var pz = cicloDe(forn(pf, fornId)).prazoDias||0, vs = {};
  pf.pedidos.forEach(function(pd){ if(pd.fornId!==fornId) return; pd.parcelas.forEach(function(p){ if(p.venc && p.venc.slice(0,7)===mes) vs[p.venc] = 1; }); });
  vs[diaISO(mes, ultDia(mes))] = 1;
  return Object.keys(vs).sort().map(function(fim){ return {fim:fim, limite: pz>0 ? addDias(fim, pz) : fim}; });
}
function temOverride(pf, fornId, mes){ if(cicloDe(forn(pf, fornId)).periodicidade==="venc") return false; var o = pf.acertos[fornId+"|"+mes]; return !!(o && o.length); }
function distribuir(blocos, linhas){   // cada parcela cai na 1ª janela cujo corte >= vencimento; depois do último corte vai para a última
  var out = blocos.map(function(b){ return Object.assign({}, b, {itens:[]}); });
  if(!out.length) return out;
  linhas.forEach(function(l){
    var i = out.findIndex(function(b){ return l.p.venc <= b.fim; });
    if(i<0) i = out.length-1;
    out[i].itens.push(l);
  });
  out.forEach(function(b){
    var sem = b.itens.filter(eSem), com = b.itens.filter(function(l){ return !eSem(l); });
    b.total = soma(sem, function(l){ return l.p.valor; });                                                   // SEM NF (a pagar)
    b.pago = soma(sem.filter(function(l){ return l.p.status==="Pago"; }), function(l){ return l.p.valor; });
    b.aberto = b.total-b.pago;
    b.comNF = soma(com, function(l){ return l.p.valor; });                                                   // COM NF (registro)
    b.divida = b.aberto+b.comNF;
  });
  return out;
}
function chipClasse(b){   // '' | 'ok' | 'late' | 'soon'
  if(b.total<=0.005) return "";
  if(b.aberto<=0.005) return "ok";
  var n = dias(b.limite);
  return n<0 ? "late" : (n<=7 ? "soon" : "");
}

// ---------- janelas de pagamento (HTML 3311-3356) ----------
function calcJanelasDoForn(pf, fid){
  var f = forn(pf, fid); if(!f) return [];
  var porMes = {};
  pf.pedidos.forEach(function(pd){
    if(pd.fornId!==fid || pendenteReal(pf, pd)) return;   // pendente de aprovação (limite mensal) ainda não está lançado
    pd.parcelas.forEach(function(p, idx){
      if(FORMAS[p.forma].nf!=="sem") return;   // só sem NF / Pix entra na conta
      var mes = p.venc.slice(0,7);
      (porMes[mes] = porMes[mes]||[]).push({pd:pd, f:f, idx:idx, p:p});
    });
  });
  var out = [];
  Object.keys(porMes).forEach(function(mes){
    distribuir(blocosDoMes(pf, fid, mes), porMes[mes]).forEach(function(b){
      if(!b.itens.length) return;
      out.push(Object.assign({}, b, {fornId:fid, mes:mes, chave:fid+"|"+b.limite}));
    });
  });
  return out.sort(function(a,b){ return a.limite.localeCompare(b.limite); });
}
function janelasDoForn(pf, fid){
  var c = cache(pf);
  if(!c.jan[fid]) c.jan[fid] = calcJanelasDoForn(pf, fid);
  return c.jan[fid];
}
// CONFERIDO = TEM COMPROVANTE (Marcus, 20/11/2026: "se está com comprovante, já está conferido"). Não existe mais o passo de conferir à mão; o Pix do Direcionar só passa a valer depois de anexar o comprovante.
// conferido = o FINANCEIRO conferiu na tela (botão Conferir). Ter o comprovante não basta (Lucas, 23/11/2026: "ali o financeiro vai verificar se está tudo correto")
function temComprovante(l){ return !l.aguardaComp && !!(l.arqKey || l.arqId || l.arqNome || ehArquivo(l.arqData)); }   // arqData: data URL ou link /api/arquivo/... (30/11/2026)
function conferidoDe(l){ return !!l.conferido; }
function lancDaJanela(pf, chave){ return pf.lancamentos.filter(function(l){ return l.chave===chave; }).sort(function(a,b){ return a.data.localeCompare(b.data); }); }
// Pix do Direcionar (17/11/2026): só conta como pago com o comprovante anexado (aguardaComp). Os lançamentos antigos não têm essa marca e contam como sempre.
// 30/11/2026 (Marcus): Pix direcionado já CONFIRMA e abate o saldo (aguardaComp = ainda sem comprovante); com o comprovante vira Pago sozinho. Só "retirado" (revisão do Financeiro) deixa de abater, sem apagar o histórico.
// REGRA ÚNICA do Pix que vale (09/12/2026, Lucas: "todas as telas sem divergência de valores"). Toda tela e toda soma usam pixVale: o retirado aparece riscado e fica fora do total em TODO lugar.
function pixVale(l){ return !!l && !l.retirado; }
// TRAVA (09/12/2026): apagou o Pix original? A cópia retirada por duplicidade DELE volta a valer, senão o mesmo Pix some das duas formas (caso Pontual 1784/1785 e 1819/1821).
function voltaDuplicata(pf, idsApagados, por){ var ids = idsApagados.map(Number), volta = [];
  pf.lancamentos.forEach(function(x){ var ref = Number(x.dupDe || (x.rev && x.rev.motivo==="duplicidade" && x.rev.ref) || 0); if(!x.retirado || !ref || ids.indexOf(ref)<0) return;
    delete x.retirado; delete x.retiradoEm; delete x.retiradoPor; delete x.retiradoMotivo; delete x.dupDe; if(x.rev && x.rev.motivo==="duplicidade") delete x.rev;
    (x.hist = x.hist||[]).push({em:hojeIso(), por:por||"", antes:"O nº "+ref+" (original) foi apagado: este Pix volta a valer"}); volta.push(x.id); });
  return volta.join(", "); }
function pagoPix(pf, chave){ return soma(lancDaJanela(pf, chave).filter(function(l){ return pixVale(l); }), function(l){ return l.valor; }); }   // só o dinheiro que saiu por Pix
// 16/12/2026 (Lucas): destino que já guarda o código do cadastro (fornId) usa esse cadastro; o nome só vale sem código (Telma: destino "Telma - Fotografia Confraternização", cadastro "Telma - Fotógrafa")
function cadastroPorId(lista, fornId){ var id = Number(fornId); return id>0 ? lista.find(function(f){ return f.id===id; }) || null : null; }
function fornDoDestino(pf, nomeDestino, fornId){   // destino do Direcionar (tipo FORNECEDOR) -> fornecedor do pf, pelo código ligado ou pelo nome
  var lista = pf.fornecedores.filter(function(f){ return f.tipo!=="prestador"; }), porId = cadastroPorId(lista, fornId); if(porId) return porId;
  var n = normBusca(nomeDestino); if(!n) return null;
  return lista.find(function(f){ return normBusca(f.nome)===n; }) || lista.find(function(f){ var m = normBusca(f.nome); return m.indexOf(n+" ")===0 || n.indexOf(m+" ")===0; }) || null;
}
// destino do Direcionar (FORNECEDOR ou PRESTADOR) -> fornecedor ou prestador do pf, pelo nome (ex.: "Dávila (produção externa)" acha a Dávila) (Lucas, 26/11/2026; o Direcionar usa: não apagar)
function contaDoDestino(pf, nomeDestino, fornId){
  var lista = pf.fornecedores || [], porId = cadastroPorId(lista, fornId); if(porId) return porId;
  var n = normBusca(nomeDestino); if(!n) return null;
  return lista.find(function(f){ return normBusca(f.nome)===n; }) || lista.find(function(f){ var m = normBusca(f.nome); return m && (m.indexOf(n+" ")===0 || n.indexOf(m+" ")===0); }) || null;
}
// janela (data de pagamento) MAIS ANTIGA com valor em aberto; sem nenhuma aberta, a última
function janelaMaisAntigaAberta(pf, fid){
  var js = janelasDoForn(pf, fid).slice().sort(function(a,b){ return a.limite.localeCompare(b.limite); });
  return js.find(function(j){ return j.total-pagoJanela(pf, j.chave) > 0.005; }) || js[js.length-1] || null;
}
function pagoJanela(pf, chave){ return pagoPix(pf, chave)+mqAplicado(pf, chave); }                     // Pix + desconto da maquininha
function janelaPorChave(pf, chave){
  var fid = parseInt((chave||"").split("|")[0]);
  return fid ? janelasDoForn(pf, fid).find(function(x){ return x.chave===chave; }) : null;
}
// ---------- PRODUÇÃO CASA: UMA obrigação por pessoa e ciclo (Marcus, 20/12/2026) ----------
// A obrigação é o conjunto dos pedidos/parcelas da pessoa no ciclo de produção (entrega do dia 22 ao dia 21; o primeiro ciclo, de 01/12 a 21/12/2026: regra de 20/12/2026 em domain/producao-ciclo.js), qualquer que seja o vencimento gravado em cada parcela.
// Pedido do ciclo = (a) pedido criado pelo reconhecimento automático (pd.prodCasa.ciclo) ou (b) pedido lançado à mão "Produção externa · … · levou …", cujo ciclo vem da MAIOR data de entrega citada na descrição.
// Nada aqui muda dado: são leituras. A chave da janela de cada parcela continua a de sempre (fornId|limite), então nenhum pagamento já feito perde o vínculo.
var RE_PROD_CASA = /^Produção (externa|em casa)\s*·/;
function ehPedidoProdCasa(pd){ return !!(pd && (pd.prodCasa || RE_PROD_CASA.test(String(pd.numero||"")))); }
/** Datas de entrega citadas na descrição do pedido manual ("entregou em 01/12, 02/12"), em ISO e em ordem; o ano segue o "Levou … em DD/MM/AAAA" (vira o ano quando o mês volta). */
function datasEntregaDoPedido(pd){
  var d = String(pd && pd.descricao || ""), m = /entregou em ([^·]+?)(?:\s*·|$)/.exec(d); if(!m) return [];
  var lv = /Levou as peças em (\d{2})\/(\d{2})\/(\d{4})/.exec(d), ano = lv ? Number(lv[3]) : Number(String(pd.data||"").slice(0, 4)), mesLv = lv ? Number(lv[2]) : 0;
  return m[1].split(",").map(function(t){ var x = /(\d{2})\/(\d{2})/.exec(t); if(!x) return ""; var a2 = mesLv && Number(x[2])<mesLv ? ano+1 : ano; return a2+"-"+x[2]+"-"+x[1]; }).filter(Boolean).sort();
}
/** Ciclo ("AAAA-MM", o mês do vencimento da regra) do pedido; "" quando não é Produção Casa de ciclo mensal (pedido antigo semanal, outra modalidade). */
function cicloDoPedido(pd){
  if(!pd) return "";
  if(pd.prodCasa && pd.prodCasa.ciclo) return pd.prodCasa.ciclo;
  if(!RE_PROD_CASA.test(String(pd.numero||""))) return "";
  var ds = datasEntregaDoPedido(pd); if(!ds.length) return "";
  var c = cicloMensal(ds[ds.length-1]); return c ? c.mes : "";
}
/** Janelas do fornecedor que têm parcelas do ciclo, com o valor do ciclo em cada uma. [{j, itens, valor}] da mais antiga para a mais nova. */
function janelasDoCiclo(pf, fornId, ciclo){
  return janelasDoForn(pf, fornId).map(function(j){ var it = j.itens.filter(function(l){ return cicloDoPedido(l.pd)===ciclo; }); return it.length ? {j:j, itens:it, valor:r2(soma(it, function(l){ return l.p.valor; }))} : null; })
    .filter(Boolean).sort(function(a, b){ return a.j.limite.localeCompare(b.j.limite); });
}
/** Reparte um pagamento da obrigação do ciclo pelas janelas reais dela, da mais antiga para a mais nova, sem passar do que falta em cada uma. A sobra (pagamento maior que o saldo) fica na última. */
function alocarNoCiclo(pf, fornId, ciclo, valor){
  var resto = r2(valor), out = [], js = janelasDoCiclo(pf, fornId, ciclo);
  js.forEach(function(x){ if(resto<=0.004) return; var aberto = r2(Math.max(0, x.j.total-pagoJanela(pf, x.j.chave))), cap = Math.min(aberto, x.valor), v = Math.min(resto, cap); if(v>0.004){ out.push({j:x.j, valor:r2(v)}); resto = r2(resto-v); } });
  if(resto>0.004){ if(out.length) out[out.length-1].valor = r2(out[out.length-1].valor+resto); else if(js.length) out.push({j:js[js.length-1].j, valor:resto}); }
  return out;
}
/** Chave "virtual" da obrigação do ciclo, usada no Direcionar: pc|<fornId>|<AAAA-MM>. */
function chaveDoCiclo(fornId, ciclo){ return "pc|"+fornId+"|"+ciclo; }
function leChaveDoCiclo(chave){ var m = /^pc\|(\d+)\|(\d{4}-\d{2})$/.exec(String(chave||"")); return m ? {fornId:Number(m[1]), ciclo:m[2]} : null; }
function sincronizarJanela(pf, j){   // muda o pf: marca/desmarca as parcelas da janela conforme o total lançado, por ordem de vencimento
  var saldo = pagoJanela(pf, j.chave);
  j.itens.slice().sort(function(a,b){ return (a.p.valor<0)!==(b.p.valor<0) ? (a.p.valor<0 ? -1 : 1) : a.p.venc.localeCompare(b.p.venc); }).forEach(function(l){
    var cobre = saldo >= l.p.valor-0.005;
    if(cobre) saldo -= l.p.valor;
    if(cobre && l.p.status!=="Pago") l.p.status = "Pago";
    if(!cobre && l.p.status==="Pago") l.p.status = "Pendente";
  });
}
function sincronizarForn(pf, fid){   // muda o pf
  janelasDoForn(pf, fid).forEach(function(j){ sincronizarJanela(pf, j); });
  delete cache(pf).jan[fid];   // o pago/aberto das janelas muda junto com o status das parcelas
}
function ptSomaItens(pd){ return r2(soma(pd.itens||[], function(i){ return (+i.valor)||0; })); }
function ptSync(pd){   // HTML ptSync (muda o pedido da Point): mantém total / semNF / parcela coerentes
  pd.itens = pd.itens||[];
  var s = ptSomaItens(pd);
  if(!pd.parcelas.length) pd.parcelas = [{forma:"pix_revendedora", venc:pd.data.slice(0,7)+"-28", valor:0, conta:"Pix revendedora", status:"Pendente"}];
  var pix = r2(pd.parcelas[0].valor);
  pd.total = s>0 ? s : pix; pd.comNF = 0; pd.semNF = pix;
  pd.obs = pd.itens.length
    ? "Pedidos de "+mesLabel(pd.data)+": "+pd.itens.length+" pedido(s) = "+brl(s)+". Códigos: "+pd.itens.map(function(i){ return i.cod+" ("+brl(i.valor)+")"; }).join(" + ")+". O pix é o acerto mensal negociado, definido à parte."
    : "Sem pedidos lançados em "+mesLabel(pd.data)+". O pix é o acerto mensal negociado.";
}
function sincronizarTudo(pf){   // muda o pf. Ordem do renderAll: conta da maquininha primeiro, depois os demais; Point mantém a conta corrente em dia
  invalidar(pf);
  pf.pedidos.forEach(function(pd){ if(pd.fornId===PT_FORN) ptSync(pd); });
  invalidar(pf);
  var ids = pf.fornecedores.map(function(f){ return f.id; });
  if(ids.indexOf(pf.mqFornId)>=0) sincronizarForn(pf, pf.mqFornId);
  ids.forEach(function(id){ if(id!==pf.mqFornId) sincronizarForn(pf, id); });
  invalidar(pf);
  return pf;
}
// Carga: transforma parcelas pagas em lançamentos (fornecedores sem lançamentos reais). `iniciais` = lançamentos reais opcionais.
function semearLancamentos(pf, iniciais){   // muda o pf
  if(pf.lancamentos.length) return;
  iniciais = iniciais||[];
  var reais = {}; iniciais.forEach(function(l){ reais[l.fornId] = true; });
  iniciais.forEach(function(l){ pf.lancamentos.push(Object.assign({id:pf.seq.L++}, l, {arqNome:"", arqTipo:"", arqData:"", conferido:false, conferidoEm:""})); });
  invalidar(pf);
  Object.keys(reais).forEach(function(fid){ sincronizarForn(pf, +fid); });
  pf.fornecedores.forEach(function(f){
    if(reais[f.id]) return;
    janelasDoForn(pf, f.id).forEach(function(j){
      j.itens.filter(function(l){ return l.p.status==="Pago"; }).forEach(function(l){
        pf.lancamentos.push({id:pf.seq.L++, chave:j.chave, fornId:f.id, mes:j.mes, limite:j.limite, data:l.p.venc, revendedora:"—", valor:l.p.valor, conta:l.p.conta||"—", arqNome:"", arqTipo:"", arqData:"", conferido:false, conferidoEm:""});
      });
    });
  });
  invalidar(pf);
}
function statusJanela(j, pago){   // HTML statusJan -> {texto, cor}
  if(j.total-pago<=0.005) return {texto:"Quitado", cor:"green"};
  var n = dias(j.limite);
  if(n<0) return {texto:"Em atraso", cor:"red"};
  if(n<=7) return {texto:"Vence em breve", cor:"orange"};
  return {texto:"Em aberto", cor:"gray"};
}

// ---------- conta do fornecedor (HTML 3173-3205) ----------
function contaForn(pf, fid, mes){   // só a parte SEM NF, pelas janelas do ciclo
  var js = janelasDoForn(pf, fid).filter(function(j){ return !mes || j.mes===mes; });
  var total = 0, pago = 0, desc = 0, datas = [];
  js.forEach(function(j){
    var pg = Math.min(pagoJanela(pf, j.chave), j.total), ab = j.total-pg;
    total += j.total; pago += pg;
    desc += Math.min(mqAplicado(pf, j.chave), j.total);
    datas.push({venc:j.limite, valor:j.total, aberto:ab});
  });
  datas.sort(function(a,b){ return a.venc.localeCompare(b.venc); });
  var bruto = soma(pf.pedidos.filter(function(p){ return p.fornId===fid; }), function(p){ return p.total; });
  var emAberto = datas.filter(function(d){ return d.aberto>0.005; });
  return {total:total, pago:pago, desc:desc, aberto:total-pago, bruto:bruto, qtdDatas:js.length, datas:datas,
    dMin: emAberto.length ? emAberto[0].venc : null, dMax: datas.length ? datas[datas.length-1].venc : null};
}
function chipDesc(v){ return v>0.005 ? {texto:"💳", dica:"Inclui "+brl(v)+" de desconto da maquininha"} : null; }
function statusConta(c){   // -> {texto, cor}
  if(c.total<=0.005) return {texto:"Só com NF", cor:"gray"};
  if(c.aberto<=0.005) return {texto:"Quitado", cor:"green"};
  if(!c.dMax) return {texto:"Sem parcela lançada", cor:"gray"};
  var n = dias(c.dMax);
  if(n<0) return {texto:"Em atraso", cor:"red"};
  if(n<=7) return {texto:"Vence em breve", cor:"orange"};
  return {texto:"Em aberto", cor:"gray"};
}

// ---------- telas de Resumo e Lançamento (cálculo do renderResumo / renderCards, HTML 3233-3290 e 3404-3543) ----------
function mesesComLanc(pf, mesSel){   // meses com janela sem NF + o mês atual (+ o selecionado)
  var set = {}; set[mesAtual()] = 1; if(mesSel) set[mesSel] = 1;
  pf.fornecedores.forEach(function(f){ janelasDoForn(pf, f.id).forEach(function(j){ set[j.mes] = 1; }); });
  return Object.keys(set).sort();
}
function resumoMes(pf, mes){   // renderResumo: linhas por fornecedor + totais
  var contas = pf.fornecedores.map(function(f){ return {f:f, c:contaForn(pf, f.id, mes)}; }).filter(function(x){ return x.c.qtdDatas; });
  var abertas = contas.filter(function(x){ return x.c.aberto>0.005; });
  var total = soma(contas, function(x){ return x.c.total; }), pago = soma(contas, function(x){ return x.c.pago; });
  var ord = contas.slice().sort(function(a,b){
    var fa = a.c.aberto>0.005, fb = b.c.aberto>0.005;
    if(fa!==fb) return fa ? -1 : 1;
    return (a.c.dMin||"9999").localeCompare(b.c.dMin||"9999");
  });
  return {mes:mes, linhas:ord.map(function(x){ return {fornId:x.f.id, nome:x.f.nome, c:x.c, pct: x.c.total>0 ? x.c.pago/x.c.total*100 : 0, prazo: x.c.dMin ? prazoTxt(x.c.dMin) : null, status:statusConta(x.c), chip:chipDesc(x.c.desc)}; }),
    total:total, pago:pago, falta:total-pago, pct: total>0 ? pago/total*100 : 0, nDatas:soma(contas, function(x){ return x.c.qtdDatas; }),
    descTot:soma(contas, function(x){ return x.c.desc; }), nFornecedores:contas.length, nAbertas:abertas.length};
}
function mqRefTxt(pf, chave){
  var refs = [];
  mqMesesComSaldo(pf).sort().forEach(function(m){ mqDistribuicao(pf, m).forEach(function(d){ if(d.chave===chave) refs.push("saldo de "+mesCurto(m)); }); });
  return refs.join(" + ");
}
function cartoesLancamento(pf, mes){   // renderCards: grupos por fornecedor, com um card por janela
  var grupos = pf.fornecedores.map(function(f){ return {f:f, js:janelasDoForn(pf, f.id).filter(function(j){ return j.mes===mes; })}; }).filter(function(g){ return g.js.length; });
  grupos.forEach(function(g){
    g.cards = g.js.map(function(j){
      var pagoBruto = pagoJanela(pf, j.chave), pago = Math.min(pagoBruto, j.total), aberto = j.total-pago, n = dias(j.limite);
      var lancs = lancDaJanela(pf, j.chave), mq = mqAplicado(pf, j.chave);
      return {j:j, chave:j.chave, limite:j.limite, fim:j.fim, mes:j.mes, total:j.total, pagoBruto:pagoBruto, pago:pago, aberto:aberto, excesso:pagoBruto-pago, dias:n,
        pct: j.total>0 ? pago/j.total*100 : 0, situacao: aberto<=0.005 ? "" : (n<0 ? "late" : (n<=7 ? "soon" : "")), status:statusJanela(j, pago), prazo: aberto<=0.005 ? "" : prazoTxt(j.limite),
        lancs:lancs, aguardando:lancs.filter(function(l){ return pixVale(l) && !conferidoDe(l); }).length, mq:mq, mqRef: mq>0.005 ? mqRefTxt(pf, j.chave) : "",
        passou:transfSaiu(pf, j.chave), veio:transfVeio(pf, j.chave), excPix: mq>0.005 ? 0 : r2(pagoBruto-pago), excAntigo: j.limite<PASSA_DESDE,
        saldoSaiu:saldoSaiu(pf, j), saldoVeio:saldoVeio(pf, j), ajuste:ajusteValor(ajusteDaChave(pf, j.chave)), descSaiu:descontoSaiu(pf, j), descVeio:descontoVeio(pf, j),
        saldoDst: pago>0.005 && aberto>0.005 && n<0 ? destinoSaldo(pf, j.chave) : null};   // só depois de vencida (Lucas, 18/11/2026)   // pagou parte: a tela oferece passar o que falta (só com aceite)
    });
    g.total = soma(g.js, function(j){ return j.total; });
    g.pago = soma(g.js, function(j){ return Math.min(pagoJanela(pf, j.chave), j.total); });
    g.aberto = g.total-g.pago; g.pct = g.total>0 ? g.pago/g.total*100 : 0;
    var emAberto = g.js.filter(function(j){ return j.total-pagoJanela(pf, j.chave)>0.005; });
    g.prox = emAberto.length ? emAberto[0].limite : null;
    g.cicloTxt = cicloLabel(g.f);
  });
  grupos.sort(function(a,b){
    if(!!a.prox!==!!b.prox) return a.prox ? -1 : 1;
    return (a.prox||"9999").localeCompare(b.prox||"9999");
  });
  var tot = soma(grupos, function(g){ return g.total; }), pg = soma(grupos, function(g){ return g.pago; });
  return {mes:mes, grupos:grupos, ativos:grupos.filter(function(g){ return g.aberto>0.005; }), finalizados:grupos.filter(function(g){ return g.aberto<=0.005; }), total:tot, pago:pg, falta:tot-pg};
}
// busca na lista de pagamentos lançados (só dados; o filtro de tela guarda o f)
function normBusca(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/r\$/g,"").replace(/\s+/g," ").trim(); }
function buscaValor(l){ var v = (+l.valor).toFixed(2); return normBusca(brl(l.valor)+" "+v+" "+v.replace(".",",")+" "+String(+l.valor)); }
function buscaTxt(l){ return normBusca((l.revendedora||"")+" "+(l.conta||""))+" "+buscaValor(l); }
function filtrarLancamentos(lancs, f){   // f = {q, campo:''|n|c|v, d1, d2, st:''|'0'|'1'}
  f = f||{}; var termos = normBusca(f.q).split(" ").filter(Boolean);
  var lista = lancs.filter(function(l){
    var alvo = f.campo==="n" ? normBusca(l.revendedora) : f.campo==="c" ? normBusca(l.conta) : f.campo==="v" ? buscaValor(l) : buscaTxt(l);
    return (!f.d1 || l.data>=f.d1) && (!f.d2 || l.data<=f.d2) && (!f.st || (conferidoDe(l)?"1":"0")===f.st) && termos.every(function(t){ return alvo.indexOf(t)>=0; });
  });
  return {lista:lista, n:lista.length, total:lancs.length, soma:soma(lista, function(l){ return +l.valor||0; })};
}
function lancExcedente(pf, chave, valor){   // quanto o valor passa do que falta na janela (0 se couber)
  var fid = parseInt(chave.split("|")[0]), j = janelasDoForn(pf, fid).find(function(x){ return x.chave===chave; });
  var aberto = j ? Math.max(0, j.total-pagoJanela(pf, chave)) : 0;
  return {aberto:aberto, excesso:Math.max(0, valor-aberto), passa:valor-aberto>0.005};
}
// valor pago a mais vai para as próximas datas em aberto do mesmo fornecedor, por ordem de data (Lucas, 17/11/2026)
// devolve {partes:[{chave, limite, valor}], sobra}: sobra = o que passou e não tem mais data em aberto (fica na data escolhida)
function lancDistribuir(pf, chave, valor){
  var fid = parseInt(chave.split("|")[0]), limite = chave.split("|")[1], js = janelasDoForn(pf, fid);
  var abertoDe = function(j){ return Math.max(0, Math.round((j.total-pagoJanela(pf, j.chave))*100)/100); };
  var j0 = js.find(function(x){ return x.chave===chave; }), resto = Math.round(valor*100)/100, partes = [];
  var usa = j0 ? Math.min(resto, abertoDe(j0)) : resto;
  if(usa>0.005){ partes.push({chave:chave, limite:limite, valor:usa}); resto = Math.round((resto-usa)*100)/100; }
  js.forEach(function(j){
    if(resto<=0.005 || j.chave===chave || j.limite<=limite) return;
    var ab = abertoDe(j); if(ab<=0.005) return;
    var v = Math.min(resto, ab); partes.push({chave:j.chave, limite:j.limite, valor:v}); resto = Math.round((resto-v)*100)/100;
  });
  var sobra = resto>0.005 ? resto : 0, falta = j0 ? Math.round((valor-abertoDe(j0))*100)/100 : 0;
  if(sobra){ var p0 = partes.find(function(x){ return x.chave===chave; }); if(p0) p0.valor = Math.round((p0.valor+sobra)*100)/100; else partes.unshift({chave:chave, limite:limite, valor:sobra}); }
  return {partes:partes, sobra:sobra, falta:Math.min(0, falta)};
}
// saldo passado entre datas (aviso na linha): lançamentos com deChave = parte que veio de outra data (Pix dividido ou saldo pago a mais)
function somaPorChave(ls, campo){ var m = {}; ls.forEach(function(l){ m[l[campo]] = r2((m[l[campo]]||0)+l.valor); }); return Object.keys(m).sort().map(function(k){ return {chave:k, limite:k.split("|")[1], valor:m[k]}; }); }
function transfVeio(pf, chave){ return somaPorChave(pf.lancamentos.filter(function(l){ return l.chave===chave && l.deChave && l.valor>0; }), "deChave"); }
// saldo que faltou e passou para outra data (parcela com adiadaDe): de qual data saiu e em qual entrou
function limiteDoVenc(pf, fid, venc){ var bs = blocosDoMes(pf, fid, venc.slice(0,7)), b = bs.find(function(x){ return venc<=x.fim; }) || bs[bs.length-1]; return b ? b.limite : venc; }
function saldoVeio(pf, j){ return somaPorChave(j.itens.filter(function(l){ return l.p.adiadaDe; }).map(function(l){ return {de:j.fornId+"|"+limiteDoVenc(pf, j.fornId, l.p.adiadaDe), valor:l.p.valor}; }), "de"); }
function saldoSaiu(pf, j){
  var out = [];
  janelasDoForn(pf, j.fornId).forEach(function(j2){ j2.itens.forEach(function(l){ if(l.p.adiadaDe && limiteDoVenc(pf, j.fornId, l.p.adiadaDe)===j.limite) out.push({para:j2.chave, valor:l.p.valor}); }); });
  return somaPorChave(out, "para");
}
function transfSaiu(pf, chave){ return somaPorChave(pf.lancamentos.filter(function(l){ return l.deChave===chave && l.valor>0; }), "chave"); }
// pago a mais numa data (de novembro/2026 em diante) AUMENTA A DÍVIDA DA PRÓPRIA DATA e a mesma diferença SAI DA PRÓXIMA (Lucas, 18/11/2026).
// Vira um ajuste automático nas Negociações, "Diferença enviada a mais": uma parcela Pix de +X na data e parcela(s) de −X nas datas seguintes
// do fornecedor que ainda têm saldo em aberto (por ordem de data; o total do ajuste fica zero). Sem data seguinte em aberto, fica só o +X.
// O ajuste é refeito a cada ação: estornou um Pix ou entrou parcela nova, o ajuste diminui ou sai.
// Fora: Point (conta corrente) e datas com desconto da maquininha (a sobra se divide na aba Maquininha Banho). Datas antes de novembro/2026: só o aviso.
var PASSA_DESDE = "2026-11-01";   // o sistema começou a ser usado em novembro/2026 (Lucas, 18/11/2026)
var AJUSTE_NOME = "Diferença enviada a mais";
function dmy(d){ d = String(d||""); return d.slice(8,10)+"/"+d.slice(5,7)+"/"+d.slice(0,4); }
function ajusteDaChave(pf, chave){ return pf.pedidos.find(function(pd){ return pd.ajusteChave===chave; }) || null; }
function ajusteValor(pd){ return pd ? r2(pd.parcelas.filter(function(p){ return p.valor>0; }).reduce(function(s, p){ return s+p.valor; }, 0)) : 0; }
// Produção de peças: entra na regra nas datas de DEZEMBRO/2026 em diante (Lucas, 22/12/2026; SUBSTITUI a exclusão de 26/11/2026). Desde 20/12 a entrega vira conta direto no Financeiro e não passa mais
// por pr.saldoExterna: o Pix a mais ficava sem desconto. Novembro/2026 não muda (Lucas: "não mexe nos de novembro").
var PROD_PASSA_DESDE = "2026-12-01";
function ajustaExcesso(pf, chave){ var l = String(chave).split("|"), fo = pf.fornecedores.find(function(f){ return f.id===+l[0]; }); return +l[0]!==PT_FORN && l[1]>=(ehProdPecas(fo) ? PROD_PASSA_DESDE : PASSA_DESDE) && !(mqAplicado(pf, chave)>0.005); }
// desconto que uma data recebeu de ajustes de datas anteriores: [{chave (de onde veio), limite, valor}]
function descontoVeio(pf, j){ var out = []; j.itens.forEach(function(l){ if(l.pd.ajusteChave && l.pd.ajusteChave!==j.chave && l.p.valor<0) out.push({chave:l.pd.ajusteChave, valor:-l.p.valor}); }); return somaPorChave(out, "chave"); }
function descontoSaiu(pf, j){ var aj = ajusteDaChave(pf, j.chave), fid = j.fornId, out = []; if(!aj) return [];
  janelasDoForn(pf, fid).forEach(function(k){ k.itens.forEach(function(l){ if(l.pd===aj && l.p.valor<0) out.push({chave:k.chave, valor:-l.p.valor}); }); });
  return somaPorChave(out, "chave"); }
function ajustarExcessos(pf){
  var vencDe = function(j){ return j.itens.filter(function(l){ return eSem(l) && !l.pd.ajusteChave; }).reduce(function(m, l){ return l.p.venc>m ? l.p.venc : m; }, "") || j.fim; };
  var dbr = function(d){ return d.slice(8,10)+"/"+d.slice(5,7)+"/"+d.slice(0,4); }, dm = function(c){ var l = c.split("|")[1]; return l.slice(8,10)+"/"+l.slice(5,7); };
  var antesPd = JSON.stringify(pf.pedidos.filter(function(pd){ return pd.ajusteChave; }));
  // 1) tira os pares automáticos e os ajustes e refaz a conta do zero (o que não mudar volta igual, com o mesmo id)
  var paresVelhos = {}; pf.lancamentos.forEach(function(l){ if(l.auto && l.par && (l.paraChave || l.deChave)){ var k = l.paraChave ? l.chave+">"+l.paraChave : l.deChave+">"+l.chave; (paresVelhos[k] = paresVelhos[k]||[]).push(l); } });
  var antesL = pf.lancamentos.length;
  pf.lancamentos = pf.lancamentos.filter(function(l){ return !(l.auto && (l.paraChave || l.deChave)); });
  var velhos = {}; pf.pedidos.forEach(function(pd){ if(pd.ajusteChave) velhos[pd.ajusteChave] = pd; });
  pf.pedidos = pf.pedidos.filter(function(pd){ return !pd.ajusteChave; }); invalidar(pf);
  var novos = [], pares = [];
  pf.fornecedores.forEach(function(f){
    var paresMes = {}, prod = ehProdPecas(f);   // Produção de peças (22/12/2026): o Pix NÃO muda de data dentro do mês (conta já paga não reabre); só a sobra de verdade vira desconto (passo 3)
    if(f.id===PT_FORN) return;
    var js = janelasDoForn(pf, f.id), desc = {}, entra = {}, sai = {};   // desc = desconto de ajuste; entra/sai = pago passado entre datas do MESMO mês
    var totalDe = function(j){ return r2(j.total-(desc[j.chave]||0)); }, pagoDe = function(j){ return r2(pagoJanela(pf, j.chave)+(entra[j.chave]||0)-(sai[j.chave]||0)); };
    var abertoDe = function(j){ return r2(Math.max(0, totalDe(j)-pagoDe(j))); }, semMq = function(k){ return !(mqAplicado(pf, k.chave)>0.005); };
    // 2) o MÊS manda (Lucas, 19/11/2026: "se coloquei 2.000 em novembro, vai ser 2.000 em novembro"): tudo o que foi pago no mês quita primeiro a data MAIS ANTIGA
    //    do mês (regra da casa: o Pix quita a parcela aberta mais antiga), sem mudar nenhum valor cadastrado. O que sobra do mês fica na última data e vira o passo 3.
    var porMes = {}; js.forEach(function(j){ if(!prod && ajustaExcesso(pf, j.chave)) (porMes[j.mes] = porMes[j.mes]||[]).push(j); });
    // 21/12/2026 (Lucas, Office Graf): a conta do mês usa o total JÁ COM o desconto da data (totalDe). Antes usava o total cheio: uma data quitada com desconto reabria quando entrava Pix na data seguinte,
    // tomava parte desse Pix e o desconto pulava para a data nova. Quando um mês recebe desconto (passo 3), a conta dele é refeita.
    var fechaMes = function(mes){
      paresMes[mes] = []; porMes[mes].forEach(function(j){ delete entra[j.chave]; delete sai[j.chave]; });
      // Pix com fixaData (Lucas, 18/12/2026, caso Allany Galdino 1931,20 em 31/12): fica inteiro na data dele e não entra nessa conta do mês
      var fixo = function(j){ return r2(lancDaJanela(pf, j.chave).filter(function(l){ return l.fixaData && pixVale(l); }).reduce(function(t, l){ return t+l.valor; }, 0)); };
      var movel = function(j){ return r2(pagoJanela(pf, j.chave)-fixo(j)); };
      var g = porMes[mes].slice().sort(function(a, b){ return a.limite.localeCompare(b.limite); }), resto = r2(g.reduce(function(t, j){ return t+movel(j); }, 0));
      var dif = g.map(function(j, i){ var alvo = i===g.length-1 ? resto : r2(Math.min(resto, Math.max(0, totalDe(j)-fixo(j)))); resto = r2(resto-alvo); return {j:j, d:r2(alvo-movel(j))}; });
      var sobra = dif.filter(function(x){ return x.d<-0.005; }), falta = dif.filter(function(x){ return x.d>0.005; });
      falta.forEach(function(fx){ sobra.forEach(function(sx){
        var v = r2(Math.min(fx.d, -sx.d)); if(v<=0.005) return;
        sai[sx.j.chave] = r2((sai[sx.j.chave]||0)+v); entra[fx.j.chave] = r2((entra[fx.j.chave]||0)+v); fx.d = r2(fx.d-v); sx.d = r2(sx.d+v); paresMes[mes].push({de:sx.j, para:fx.j, valor:v, fid:f.id});
      }); });
    };
    Object.keys(porMes).forEach(fechaMes);
    // quanto a data k aceita de desconto vindo de outro mês: o que estava em aberto nela ANTES de mover Pix dentro do mês, até o que falta no mês inteiro (o mês nunca fica pago a mais por causa do desconto)
    var doMes = function(k){ return (porMes[k.mes]||[]).indexOf(k)>=0; };
    var aceita = function(j, k){ if(k.mes===j.mes || !doMes(k)) return abertoDe(k);
      return r2(Math.min(Math.max(0, totalDe(k)-pagoJanela(pf, k.chave)), porMes[k.mes].reduce(function(t, x){ return t+abertoDe(x); }, 0))); };
    js.forEach(function(j){
      if(!ajustaExcesso(pf, j.chave)) return;
      var exc = r2(pagoDe(j)-totalDe(j));
      if(exc<=0.005) return;
      // 3) o mês inteiro pago e ainda sobra: a dívida da data sobe (ajuste "Diferença enviada a mais") e o mesmo valor sai das próximas datas em aberto
      var parcelas = [{forma:"pix_revendedora", venc:vencDe(j), valor:exc, conta:"—", status:"Pendente"}], resto = exc, para = [];
      var tira = function(k, v){ parcelas.push({forma:"pix_revendedora", venc:vencDe(k), valor:-v, conta:"—", status:"Pendente"});
        desc[k.chave] = r2((desc[k.chave]||0)+v); resto = r2(resto-v); para.push(brl(v)+" descontado em "+dbr(k.limite)); if(k.mes!==j.mes && doMes(k)) fechaMes(k.mes); };
      // 3a) primeiro desconta na data que RECEBEU o saldo desta (parcela "passou de"), mesmo com Maquininha nela (08/12/2026, Pontual 30/11 → 10/12)
      var veio = {}; saldoSaiu(pf, j).forEach(function(s){ veio[s.chave] = s.valor; });
      js.forEach(function(k){
        if(resto<=0.005 || k.limite<=j.limite || !veio[k.chave]) return;
        var v = r2(Math.min(resto, veio[k.chave], aceita(j, k))); if(v>0.005) tira(k, v);
      });
      // 3b) o que sobrar: próximas datas em aberto sem Maquininha (regra de antes)
      js.forEach(function(k){
        var antesNoMes = prod && k.mes===j.mes && k.limite<j.limite;   // Produção: a sobra de 31/12 também cobre a conta aberta de 29/12
        if(resto<=0.005 || (k.limite<=j.limite && !antesNoMes) || !semMq(k)) return;
        var v = r2(Math.min(resto, aceita(j, k))); if(v>0.005) tira(k, v);
      });
      var pd = velhos[j.chave] || {id:pf.seq.P++};
      Object.assign(pd, {fornId:f.id, numero:AJUSTE_NOME, data:parcelas[0].venc, total:resto, nfTipo:"sem", comNF:0, semNF:resto, cnpj:"Sem NF", nfNum:"",
        descricao:"Ajuste automático: os pagamentos de "+mesLabel(j.mes+"-01")+" passaram do total do mês em "+brl(exc)+". A dívida da data "+dbr(j.limite)+" subiu "+brl(exc)+(para.length ? "; "+para.join("; ") : "; não há data seguinte em aberto para descontar")+".",
        limite:j.limite, pixMin:0, ajusteChave:j.chave, auto:true, parcelas:parcelas});
      novos.push(pd);
    });
    Object.keys(porMes).forEach(function(mes){ pares = pares.concat(paresMes[mes]); });
  });
  // pares do mesmo mês: −X na data que passou e +X na data que recebeu ("Crédito", conferido, automático). Igual ao que já existia = volta o mesmo
  var hoje = hojeIso();
  pares.forEach(function(x){
    var k = x.de.chave+">"+x.para.chave, v = paresVelhos[k];
    if(v && v.length===2 && v.every(function(l){ return Math.abs(Math.abs(l.valor)-x.valor)<0.005; })){ pf.lancamentos = pf.lancamentos.concat(v); return; }
    var par = "t"+pf.seq.L, base = {fornId:x.fid, data:hoje, conta:"Crédito", arqNome:"", arqTipo:"", arqData:"", conferido:true, conferidoEm:hoje, par:par, auto:true};
    pf.lancamentos.push(Object.assign({id:pf.seq.L++, chave:x.de.chave, mes:x.de.mes, limite:x.de.limite, revendedora:"Pago do mês → quita "+dm(x.para.chave)+" (data mais antiga)", valor:-x.valor, paraChave:x.para.chave}, base));
    pf.lancamentos.push(Object.assign({id:pf.seq.L++, chave:x.para.chave, mes:x.para.mes, limite:x.para.limite, revendedora:"Pago do mês ← veio de "+dm(x.de.chave), valor:x.valor, deChave:x.de.chave}, base));
  });
  pf.pedidos = pf.pedidos.concat(novos); invalidar(pf);
  return pf.lancamentos.length!==antesL || JSON.stringify(novos)!==antesPd;
}
// mudou o ciclo (ou as datas do mês) de um fornecedor: os Pix lançados nas datas antigas passam para a data nova onde caem (Lucas, 19/11/2026: Higor, dia 5 → dia 6)
function religarLancamentos(pf, fid){
  invalidar(pf);
  var js = janelasDoForn(pf, fid), tem = {}, n = 0, mapa = {}; js.forEach(function(j){ tem[j.chave] = j; });
  pf.lancamentos.forEach(function(l){
    if(l.fornId!==fid || tem[l.chave]) return;
    var lim = String(l.chave).split("|")[1]; if(!/^\d{4}-\d{2}-\d{2}$/.test(lim||"")) return;
    var novo = fid+"|"+limiteDoVenc(pf, fid, lim), j = tem[novo]; if(!j) return;
    mapa[l.chave] = novo; l.chave = novo; l.limite = j.limite; l.mes = j.mes; n++;
  });
  pf.lancamentos.forEach(function(l){ if(l.fornId!==fid) return; if(l.deChave && mapa[l.deChave]) l.deChave = mapa[l.deChave]; if(l.paraChave && mapa[l.paraChave]) l.paraChave = mapa[l.paraChave]; });
  invalidar(pf);
  return n;
}
// saldo que falta numa data passa para a 1ª data do mês seguinte (Lucas, 17/11/2026): move/divide as parcelas Pix da data,
// da mais nova para a mais antiga, sem mudar o total do pedido. Point fica fora (conta corrente com tela própria).
function adiarDestino(pf, chave){   // {mes, venc, limite} da 1ª data do mês seguinte, ou null
  var fid = parseInt(chave.split("|")[0]), j = janelasDoForn(pf, fid).find(function(x){ return x.chave===chave; });
  if(!j || fid===PT_FORN) return null;
  // o mês da parcela decide em que mês ela cai: a data tem de ser do mês seguinte e depois da data atual (datas feitas à mão podem fugir disso)
  var mes = mesMais(j.limite.slice(0,7), 1), bs = blocosDoMes(pf, fid, mes).filter(function(x){ return x.fim.slice(0,7)===mes && x.fim>j.limite; }).sort(function(a,b){ return a.fim.localeCompare(b.fim); });
  var venc = bs.length ? bs[0].fim : diaISO(mes, ultDia(mes));
  // mesma regra do distribuir: cai no 1º bloco do mês com fim >= vencimento, senão no último; data de pagamento antes da atual = não oferece
  var todos = blocosDoMes(pf, fid, mes), alvo = todos.find(function(x){ return venc<=x.fim; }) || todos[todos.length-1];
  var limite = alvo ? alvo.limite : venc;
  return limite>j.limite ? {mes:mes, venc:venc, limite:limite} : null;
}
// destino do saldo que falta (Lucas, 18/11/2026): a PRÓXIMA data de pagamento do fornecedor; sem data depois, a 1ª do mês seguinte
function destinoSaldo(pf, chave){
  var fid = parseInt(chave.split("|")[0]); if(fid===PT_FORN) return null;
  var js = janelasDoForn(pf, fid), j = js.find(function(x){ return x.chave===chave; }); if(!j) return null;
  var prox = js.filter(function(x){ return x.limite>j.limite; });
  for(var i = 0; i<prox.length; i++){
    var j2 = prox[i], venc = j2.fim; if(venc.slice(0,7)!==j2.mes) continue;
    var bs = blocosDoMes(pf, fid, j2.mes), alvo = bs.find(function(b){ return venc<=b.fim; }) || bs[bs.length-1];
    if(alvo && alvo.limite===j2.limite) return {mes:j2.mes, venc:venc, limite:j2.limite};
  }
  return adiarDestino(pf, chave);
}
// SALDO TRANSFERIDO IDENTIFICADO (Lucas, 07/12/2026: "qualquer valor passado ao próximo mês tem que ter discriminado que era referente a um saldo do mês que foi transferido"):
// cada parcela movida ou criada guarda saldoTransf {de: data de pagamento de origem, valor, em}; parcela antiga sem o campo usa adiadaDe
// sem o nome de quem passou (Lucas, 07/12/2026: "pode só remover a parte de quem passou")
// parcelas antigas (antes de 07/12/2026, sem saldoTransf): dia em que o saldo foi passado, pela 1ª vez que a parcela aparece no histórico do módulo (sorelly.estado_modulo_log, Lucas, 07/12/2026: "ajuste as antigas")
var SALDO_ANTIGO_EM = {"2026-10-15":"2026-11-18", "2026-11-03":"2026-12-07", "2026-11-06":"2026-11-19", "2026-11-16":"2026-11-25", "2026-11-23":"2026-11-30", "2026-11-30":"2026-12-07", "2026-12-03":"2026-12-04"};
// texto da parcela nas telas: referência própria (NF, fatura, desconto), saldo que SAIU desta data e saldo que VEIO de outra data
function origemSaldoTxt(p){
  if(!p) return "";
  var dm = function(d){ d = String(d||""); return d.slice(8,10)+"/"+d.slice(5,7); }, partes = [];
  if(p.ref) partes.push(p.ref);
  if(p.saldoSaida) partes.push("Saldo passado para "+dm(p.saldoSaida.para)+"/"+String(p.saldoSaida.para).slice(0,4)+(p.saldoSaida.em ? " em "+dm(p.saldoSaida.em) : ""));
  if(p.saldoTransf || p.adiadaDe){
    var st = p.saldoTransf || {}, d = String(st.de || p.adiadaDe || ""), em = st.em || (!p.saldoTransf ? SALDO_ANTIGO_EM[d] : "");
    partes.push("Saldo de "+dm(d)+"/"+d.slice(0,4)+" transferido"+(em ? " em "+dm(em) : "")+(st.via ? " (passou por "+dm(st.via)+")" : ""));
  }
  return partes.join(" · ");
}
// PARCELA NÃO MUDA (Lucas, 16/12/2026: "não pode ter parcelas alteradas; preciso que seja informado quando é passado de outro mês"):
// o saldo que passa para outra data NÃO diminui nem move a parcela. A data de origem ganha uma linha negativa "Saldo passado para DD/MM"
// (saldoSaida) e a data de destino ganha a parcela do saldo (saldoTransf). O total de cada data fica igual ao de antes da regra.
// CORREÇÃO DAS PARCELAS ALTERADAS (Lucas, 16/12/2026; roda uma vez, marca atuV12). O total de cada data de pagamento fica IGUAL; só aparece o que estava escondido.
// Pontual 30/11: R$ 4.145,51 era Fatura 12777 (R$ 5.246,28) + NF 11595 (R$ 909,73) − desconto especial do Valdir (R$ 1.600,00) − saldo passado (R$ 410,50).
// Pontual 10/12: a parcela volta a R$ 6.818,30; os R$ 690,07 que faltaram ficam como "Saldo passado para 20/12". Pontual 26/11: R$ 7.123,33 → R$ 7.123,23 (valor dos outros meses).
// Depois, todo saldo passado pela regra antiga (parcela diminuída ou movida) vira o par novo: parcela inteira na origem + linha negativa "Saldo passado".
function totaisPedido(pd){ pd.comNF = r2(soma(pd.parcelas.filter(function(q){ return q.forma==="boleto"; }), function(q){ return q.valor; })); pd.semNF = r2(soma(pd.parcelas.filter(function(q){ return q.forma!=="boleto"; }), function(q){ return q.valor; })); pd.total = r2(pd.comNF+pd.semNF); }
// 16/12/2026: sem marca "feito" (a v0.21.573 gravou atuV12 rodando no estado vazio do começo, antes dos dados do banco): a correção roda enquanto os próprios dados ainda tiverem o que corrigir
function pontualSemCorrigir(pf){ var ponF = (pf.fornecedores || []).find(function(f){ return f.nome==="Pontual"; }); if(!ponF) return false;
  return (pf.pedidos || []).some(function(pd){ return pd.fornId===ponF.id && !pd.ajusteChave && (pd.parcelas || []).some(function(q){ return !q.saldoSaida && !q.adiadaDe && !q.ref && ((q.venc==="2026-11-30" && Math.abs(q.valor-4145.51)<0.005) || (q.venc==="2026-12-10" && Math.abs(q.valor-6128.23)<0.005) || (q.venc==="2026-11-26" && Math.abs(q.valor-7123.33)<0.005)); }); }); }
function saldoSemPar(pf){ return (pf.pedidos || []).some(function(pd){ return !pd.ajusteChave && (pd.parcelas || []).some(function(p){ return p.adiadaDe && p.valor>0 && !pd.parcelas.some(function(q){ return q.saldoSaida && q.venc===p.adiadaDe && q.forma===p.forma && q.saldoSaida.para===p.venc && Math.abs(q.valor+p.valor)<0.005; }); }); }); }
function precisaCorrigirParcelas(pf){ return !!pf && (pontualSemCorrigir(pf) || saldoSemPar(pf)); }
function corrigirParcelasAlteradas(pf){
  if(!precisaCorrigirParcelas(pf)) return;
  var hoje = hojeIso(), mexidos = [];
  var anota = function(pd, txt){ (pd.correcoes = pd.correcoes||[]).push({em:hoje, por:"Lucas", txt:txt}); if(mexidos.indexOf(pd)<0) mexidos.push(pd); };
  var ponF = pf.fornecedores.find(function(f){ return f.nome==="Pontual"; });
  var acha = function(venc, valor){ var r = null; pf.pedidos.forEach(function(pd){ if(r || !ponF || pd.fornId!==ponF.id || pd.ajusteChave) return; var p = pd.parcelas.find(function(q){ return q.venc===venc && Math.abs(q.valor-valor)<0.005 && !q.saldoSaida && !q.adiadaDe; }); if(p) r = {pd:pd, p:p}; }); return r; };
  var a1 = acha("2026-11-30", 4145.51);
  if(a1){
    var b = a1.p, base = {forma:b.forma, venc:b.venc, conta:b.conta, status:b.status};
    b.valor = 5246.28; b.ref = "Fatura 12777";   // a parcela fica no mesmo lugar (mesmo número); as outras entram no fim, para nenhum número de parcela mudar
    a1.pd.parcelas.push(
      Object.assign({}, base, {valor:909.73, ref:"NF 11595"}),
      Object.assign({}, base, {valor:-1600, conta:"Desconto", ref:"Desconto especial do Valdir"}),
      Object.assign({}, base, {valor:-410.5, conta:"Saldo passado", saldoSaida:{para:"2026-12-20", valor:410.5, em:"2026-12-07"}}));
    var s1 = a1.pd.parcelas.find(function(q){ return q.adiadaDe && q.venc==="2026-12-20" && Math.abs(q.valor-410.5)<0.005; });
    if(s1){ s1.adiadaDe = "2026-11-30"; s1.saldoTransf = {de:"2026-11-30", valor:410.5, em:"2026-12-14", via:"2026-12-10"}; }
    anota(a1.pd, "30/11/2026: R$ 4.145,51 separado em Fatura 12777 R$ 5.246,28 + NF 11595 R$ 909,73 − desconto especial do Valdir R$ 1.600,00 − saldo passado para 20/12 R$ 410,50");
  }
  var a2 = acha("2026-12-10", 6128.23);
  if(a2){
    a2.p.valor = 6818.3;
    a2.pd.parcelas.push({forma:a2.p.forma, venc:"2026-12-10", valor:-690.07, conta:"Saldo passado", status:a2.p.status, saldoSaida:{para:"2026-12-20", valor:690.07, em:"2026-12-14"}});
    anota(a2.pd, "10/12/2026: parcela volta a R$ 6.818,30 (era R$ 6.128,23); R$ 690,07 ficam como saldo passado para 20/12");
  }
  var a3 = acha("2026-11-26", 7123.33);
  if(a3){ a3.p.valor = 7123.23; a3.p.corrigido = {de:7123.33, em:hoje, motivo:"Valor dos outros meses (R$ 7.123,23)"}; anota(a3.pd, "26/11/2026: R$ 7.123,33 → R$ 7.123,23 (valor dos outros meses)"); }
  // regra antiga em qualquer fornecedor: saldo transferido sem a linha "Saldo passado" na origem
  pf.pedidos.forEach(function(pd){ if(pd.ajusteChave) return;
    pd.parcelas.slice().forEach(function(p){
      if(!p.adiadaDe || !(p.valor>0)) return;
      var orig = p.adiadaDe, par = pd.parcelas.find(function(q){ return q.saldoSaida && q.venc===orig && q.forma===p.forma && q.saldoSaida.para===p.venc && Math.abs(q.valor+p.valor)<0.005; }); if(par) return;
      var irma = pd.parcelas.find(function(q){ return q!==p && q.venc===orig && q.forma===p.forma && !q.adiadaDe && !q.saldoSaida && q.valor>0; });
      var em = (p.saldoTransf && p.saldoTransf.em) || SALDO_ANTIGO_EM[orig] || "";
      if(irma) irma.valor = r2(irma.valor+p.valor);
      else pd.parcelas.push({forma:p.forma, venc:orig, valor:p.valor, conta:p.conta, status:p.status});
      pd.parcelas.push({forma:p.forma, venc:orig, valor:-p.valor, conta:"Saldo passado", status:p.status, saldoSaida:{para:p.venc, valor:p.valor, em:em}});
      anota(pd, dmy(orig)+": parcela volta ao valor original; "+brl(p.valor)+" ficam como saldo passado para "+dmy(p.venc));
    });
  });
  mexidos.forEach(totaisPedido);
  invalidar(pf);
}
function adiarSaldo(pf, chave, valor){   // muda o pf; devolve o destino ou null
  var fid = parseInt(chave.split("|")[0]), j = janelasDoForn(pf, fid).find(function(x){ return x.chave===chave; }), dst = destinoSaldo(pf, chave);
  var resto = r2(valor); if(!j || !dst || resto<=0.005) return null;
  var hoje = hojeIso(), marca = function(v){ return {de:j.limite, valor:r2(v), em:hoje}; };
  j.itens.filter(function(l){ return eSem(l) && l.p.valor>0; }).sort(function(a,b){ return b.p.venc.localeCompare(a.p.venc); }).forEach(function(l){
    if(resto<=0.005) return;
    var p = l.p, de = p.venc, jaSaiu = soma(l.pd.parcelas.filter(function(q){ return q.saldoSaida && q.venc===de && q.forma===p.forma; }), function(q){ return -q.valor; });
    var v = r2(Math.min(resto, Math.max(0, p.valor-jaSaiu))); if(v<=0.005) return; resto = r2(resto-v);
    l.pd.parcelas.push({forma:p.forma, venc:de, valor:-v, conta:"Saldo passado", status:"Pago", saldoSaida:{para:dst.venc, valor:v, em:hoje}});
    l.pd.parcelas.push({forma:p.forma, venc:dst.venc, valor:v, conta:p.conta, status:"Pendente", adiadaDe:de, saldoTransf:marca(v)});
  });
  invalidar(pf);
  return dst;
}
function tokenAcerto(pf, chave){   // muda o pf: token do link do extrato do fornecedor
  if(!pf.tokensAcerto[chave]) pf.tokensAcerto[chave] = Math.random().toString(36).slice(2,8)+Math.random().toString(36).slice(2,8);
  return pf.tokensAcerto[chave];
}

// ---------- negociações: agregação (HTML 4174-4240) ----------
function coletar(pf, filtro, fornFiltro){   // todas as parcelas {pd,f,idx,p}, filtradas por tipo/fornecedor/situação/período
  filtro = Object.assign({}, FILTRO_PADRAO, filtro||{});
  var out = [];
  pf.pedidos.forEach(function(pd){
    if(fornFiltro && pd.fornId!==fornFiltro) return;
    var f = forn(pf, pd.fornId);
    pd.parcelas.forEach(function(p, idx){
      var l = {pd:pd, f:f, idx:idx, p:p}, sem = eSem(l);
      if(filtro.tipo==="sem" && !sem) return;
      if(filtro.tipo==="com" && sem) return;
      if(filtro.sit!=="tudo"){
        if(filtro.sit==="quitado" && !(sem && p.status==="Pago")) return;
        if(filtro.sit==="aberto" && !(sem && p.status!=="Pago")) return;
        if(filtro.sit==="atraso" && !(sem && p.status!=="Pago" && dias(p.venc)<0)) return;
      }
      out.push(l);
    });
  });
  if(filtro.per!=="all"){
    var lim = mesMais(mesAtual(), parseInt(filtro.per));
    return out.filter(function(l){ return l.p.venc.slice(0,7) < lim; });   // passados continuam visíveis
  }
  return out;
}
function agregar(pf, linhas){   // por mês, com janelas e quebra por fornecedor
  var meses = {};
  linhas.forEach(function(l){ var m = l.p.venc.slice(0,7); (meses[m] = meses[m]||{mes:m, linhas:[]}).linhas.push(l); });
  Object.keys(meses).forEach(function(k){
    var M = meses[k];
    var sem = M.linhas.filter(eSem), com = M.linhas.filter(function(l){ return !eSem(l); });
    M.semTotal = soma(sem, function(l){ return l.p.valor; });
    M.semPago = soma(sem.filter(function(l){ return l.p.status==="Pago"; }), function(l){ return l.p.valor; });
    M.semAberto = M.semTotal-M.semPago;
    M.semAtraso = soma(sem.filter(function(l){ return l.p.status!=="Pago" && dias(l.p.venc)<0; }), function(l){ return l.p.valor; });
    M.comTotal = soma(com, function(l){ return l.p.valor; });
    M.divida = M.semAberto+M.comTotal;   // em aberto SEM NF + total COM NF
    M.janelas = [];
    var porF = {};
    M.linhas.forEach(function(l){ (porF[l.pd.fornId] = porF[l.pd.fornId]||[]).push(l); });
    Object.keys(porF).forEach(function(fid){
      distribuir(blocosDoMes(pf, parseInt(fid), M.mes), porF[fid]).forEach(function(b){
        if(!b.itens.length) return;
        M.janelas.push(Object.assign({}, b, {fornId:parseInt(fid), mes:M.mes}));
      });
    });
    M.janelas.sort(function(a,b){ return a.limite.localeCompare(b.limite); });
    M.porFornecedor = {};
    Object.keys(porF).forEach(function(fid){
      var ls = porF[fid], sm = ls.filter(eSem), cm = ls.filter(function(l){ return !eSem(l); });
      var t = soma(sm, function(l){ return l.p.valor; }), pg = soma(sm.filter(function(l){ return l.p.status==="Pago"; }), function(l){ return l.p.valor; }), c = soma(cm, function(l){ return l.p.valor; });
      M.porFornecedor[fid] = {semTotal:t, semPago:pg, semAberto:t-pg, comTotal:c, divida:(t-pg)+c};
    });
  });
  return Object.keys(meses).sort().map(function(k){ return meses[k]; });
}

// ---------- alertas (lógica do renderAlertas, HTML 4243-4325) -> dados ----------
// Ativos: acertos em aberto com pagamento na semana atual. opc.antigos=true liga também os avisos que o HTML deixou desligados (if(false)). opc.fornFiltro = id.
function alertasDe(pf, ags, opc){
  opc = opc||{}; var A = [], sem = semanaAtual();
  var nomeF = function(id){ return (forn(pf, id)||{}).nome; };
  ags.forEach(function(M){ M.janelas.forEach(function(j){
    if(j.aberto<=0.005 || j.limite<sem.ini || j.limite>sem.fim) return;
    var jl = janelasDoForn(pf, j.fornId).find(function(x){ return x.limite===j.limite; });
    var falta = jl ? jl.total-pagoJanela(pf, jl.chave) : j.aberto;
    if(falta<=0.005) return;
    var n = dias(j.limite);
    A.push({tipo: n<0 ? "venceu_semana" : (n===0 ? "vence_hoje" : "semana"), cor: n<0 ? "red" : "orange",
      titulo: n<0 ? "Venceu nesta semana" : (n===0 ? "Pagamento vence hoje" : "Pagamento da semana"),
      texto: nomeF(j.fornId)+" · pagar até "+dbr(j.limite)+(n<0 ? " · "+Math.abs(n)+" dia(s) em atraso" : (n===0 ? "" : " · em "+n+" dia(s)")),
      valor:falta, mes:M.mes, fornId:j.fornId, limite:j.limite, dias:n});
  }); });
  A.sort(function(a,b){ return a.texto.localeCompare(b.texto); });
  if(opc.antigos){
    var comDiv = ags.filter(function(M){ return M.divida>0.005; });
    if(comDiv.length>2){
      var media = soma(comDiv, function(M){ return M.divida; })/comDiv.length;
      comDiv.filter(function(M){ return M.divida>media*LIMIAR_MES; }).forEach(function(M){
        A.push({tipo:"mes_sobrecarregado", cor:"yellow", titulo:"Mês sobrecarregado", texto:mesLabel(M.mes+"-01")+" está "+Math.round((M.divida/media-1)*100)+"% acima da média dos demais meses", valor:M.divida, mes:M.mes}); });
    }
    ags.forEach(function(M){
      var js = M.janelas.filter(function(j){ return j.divida>0.005; });
      if(js.length>2){
        var md = soma(js, function(j){ return j.divida; })/js.length;
        js.filter(function(j){ return j.divida>md*LIMIAR_JANELA; }).forEach(function(j){
          A.push({tipo:"janela_concentrada", cor:"yellow", titulo:"Janela concentrada", texto:dbr(j.limite)+" · "+nomeF(j.fornId)+" concentra parte grande do mês", valor:j.divida, mes:M.mes, fornId:j.fornId, limite:j.limite}); });
      }
      M.janelas.forEach(function(j){
        if(j.aberto<=0.005) return;
        var n = dias(j.limite);
        if(n<0) A.push({tipo:"acerto_vencido", cor:"red", titulo:"Acerto vencido", texto:nomeF(j.fornId)+" · limite "+dbr(j.limite)+" · "+Math.abs(n)+" dias em atraso", valor:j.aberto, mes:M.mes, fornId:j.fornId, limite:j.limite, dias:n});
        else if(n<=DIAS_ALERTA_PROXIMO) A.push({tipo:"acerto_proximo", cor:"orange", titulo:n===0 ? "Acerto vence hoje" : "Acerto próximo", texto:nomeF(j.fornId)+" · pagar até "+dbr(j.limite)+(n===0 ? "" : " · em "+n+" dia(s)"), valor:j.aberto, mes:M.mes, fornId:j.fornId, limite:j.limite, dias:n});
      });
    });
    var fId = opc.fornFiltro||null;
    pf.pedidos.filter(function(pd){ return (!fId || pd.fornId===fId) && !pd.parcelas.length; }).forEach(function(pd){
      A.push({tipo:"pedido_sem_parcela", cor:"orange", titulo:"Pedido sem parcela", texto:nomeF(pd.fornId)+" · pedido "+pd.numero+" lançado sem nenhuma parcela alocada", valor:pd.total, pedId:pd.id}); });
    pf.pedidos.filter(function(pd){ return (!fId || pd.fornId===fId) && pd.parcelas.length; }).forEach(function(pd){
      var aC = soma(pd.parcelas.filter(function(x){ return FORMAS[x.forma].nf==="com"; }), function(x){ return x.valor; });
      var aS = soma(pd.parcelas.filter(function(x){ return FORMAS[x.forma].nf==="sem"; }), function(x){ return x.valor; });
      var d = Math.abs(pd.comNF-aC)+Math.abs(pd.semNF-aS);
      if(d>0.005) A.push({tipo:"parcelas_nao_fecham", cor:"yellow", titulo:"Parcelas não fecham", texto:nomeF(pd.fornId)+" · pedido "+pd.numero+" — parcelas não batem com a divisão COM/SEM NF", valor:d, pedId:pd.id});
    });
  }
  return A;
}
function resumoAlertas(A){   // barra fechada: cor pela severidade e partes do texto
  var nRed = A.filter(function(a){ return a.cor==="red"; }).length, nOra = A.filter(function(a){ return a.cor==="orange"; }).length, sem = semanaAtual();
  var partes = ["semana de "+dbr(sem.ini)+" a "+dbr(sem.fim)];
  if(nRed) partes.push(nRed+" em atraso");
  if(nOra) partes.push(nOra+" a pagar");
  return {total:A.length, nRed:nRed, nOra:nOra, cor: nRed ? "red" : (nOra ? "orange" : "yellow"), partes:partes, semana:sem};
}

// ---------- painel de endividamento (cálculo do renderPainel/viewTempo/tabelaJanelas/viewMatriz, HTML 4331-4448) ----------
function painelTotais(ags){
  var totSem = soma(ags, function(M){ return M.semTotal; }), totCom = soma(ags, function(M){ return M.comTotal; }), totAb = soma(ags, function(M){ return M.semAberto; });
  return {totSem:totSem, totCom:totCom, totAb:totAb, divida:totAb+totCom};
}
function viewTempo(ags){   // meses com Pix em aberto no topo; quitados descem
  var T = function(k){ return soma(ags, function(M){ return M[k]; }); };
  var linha = function(M){ return {mes:M.mes, nJanelas:M.janelas.length, semAtraso:M.semAtraso, atraso:M.semAtraso>0.005, quitado:M.semAberto<=0.005, semAberto:M.semAberto, comTotal:M.comTotal, divida:M.divida}; };
  return {abertos:ags.filter(function(M){ return M.semAberto>0.005; }).map(linha), quitados:ags.filter(function(M){ return M.semAberto<=0.005; }).map(linha),
    totais:{nJanelas:soma(ags, function(M){ return M.janelas.length; }), semAberto:T("semAberto"), comTotal:T("comTotal"), divida:T("divida")}};
}
function tabelaJanelas(pf, ags){   // janelas agrupadas por fornecedor (maior dívida primeiro) + totais
  var grupos = {};
  ags.forEach(function(M){ M.janelas.forEach(function(j){ (grupos[j.fornId] = grupos[j.fornId]||[]).push(Object.assign({}, j, {mes:M.mes})); }); });
  var fids = Object.keys(grupos).map(Number).sort(function(a,b){ return soma(grupos[b], function(j){ return j.divida; })-soma(grupos[a], function(j){ return j.divida; }); });
  var out = fids.map(function(fid){
    var js = grupos[fid].slice().sort(function(a,b){ return a.limite.localeCompare(b.limite); }), f = forn(pf, fid);
    return {fornId:fid, nome:f ? f.nome : "—", ciclo:cicloLabel(f), sT:soma(js, function(j){ return j.total; }), sP:soma(js, function(j){ return j.pago; }), sA:soma(js, function(j){ return j.aberto; }), sC:soma(js, function(j){ return j.comNF; }),
      janelas:js.map(function(j){
        var n = dias(j.limite), quit = j.aberto<=0.005;
        return Object.assign({}, j, {nParcelas:j.itens.length, dias:n, cor: quit ? "green" : (n<0 ? "red" : (n<=DIAS_ALERTA_PROXIMO ? "orange" : "gray")),
          nota: quit ? "quitado" : (n<0 ? Math.abs(n)+"d em atraso" : (n===0 ? "vence hoje" : "em "+n+"d"))});
      })};
  });
  var T = function(k){ return soma(fids, function(fid){ return soma(grupos[fid], function(j){ return j[k]; }); }); };
  return {grupos:out, totais:{total:T("total"), pago:T("pago"), aberto:T("aberto"), comNF:T("comNF"), divida:T("divida")}};
}
function viewMatriz(pf, ags){   // fornecedor × mês (dívida)
  var set = {}; ags.forEach(function(M){ Object.keys(M.porFornecedor).forEach(function(k){ set[k] = 1; }); });
  var fids = Object.keys(set).map(Number);
  var todos = []; ags.forEach(function(M){ Object.keys(M.porFornecedor).forEach(function(k){ todos.push(M.porFornecedor[k].divida); }); });
  var max = Math.max.apply(null, todos.concat([1]));
  return {meses:ags.map(function(M){ return M.mes; }), max:max, fornecedores:fids.map(function(fid){
    var cels = ags.map(function(M){ var v = (M.porFornecedor[fid]||{}).divida||0; return {mes:M.mes, valor:v, vazio:v<=0.005, alto:v>0.005 && v>max*0.6}; });
    return {fornId:fid, nome:(forn(pf, fid)||{}).nome, celulas:cels, total:soma(cels, function(c){ return c.valor; })};
  }), totaisMes:ags.map(function(M){ return M.divida; }), totalGeral:soma(ags, function(M){ return M.divida; })};
}

// ---------- negociações: resumo por fornecedor e relação por mês (HTML 4049-4148, 4479-4626) ----------
function resumoNegociacao(pf, filtroId){
  var alvos = filtroId ? pf.fornecedores.filter(function(f){ return f.id===filtroId; }) : pf.fornecedores;
  var comPedido = alvos.filter(function(f){ return pf.pedidos.some(function(p){ return p.fornId===f.id; }); });
  // Regra da planilha (a mesma da Geral da Pontual): parcela COM NF (boleto, sem baixa no sistema) que venceu antes do mês atual conta como paga. Chamado do Nickolas, 12/11/2026 (Art Ello).
  var paga = function(x){ return x.status==="Pago" || (FORMAS[x.forma].nf==="com" && x.venc.slice(0,7)<mesAtual()); };
  var pagoDe = function(ps){ return soma(ps, function(p){ return soma(p.parcelas.filter(paga), function(x){ return x.valor; }); }); };
  var alocDe = function(ps){ return soma(ps, function(p){ return soma(p.parcelas, function(x){ return x.valor; }); }); };
  if(!filtroId){
    var linhas = comPedido.map(function(f){
      var meus = pf.pedidos.filter(function(p){ return p.fornId===f.id; });
      var totalPed = soma(meus, function(p){ return p.total; }), pagoT = pagoDe(meus);
      return {fornId:f.id, nome:f.nome, nPedidos:meus.length, total:totalPed, comNF:soma(meus, function(p){ return p.comNF; }), semNF:soma(meus, function(p){ return p.semNF; }), pago:pagoT, divida:totalPed-pagoT, semParcela:totalPed-alocDe(meus), excedente:creditoExterna(pf, f)};
    });
    var tot = function(k){ return soma(pf.pedidos, function(p){ return p[k]; }); };
    return {modo:"todos", linhas:linhas, totais:{nPedidos:pf.pedidos.length, total:tot("total"), comNF:tot("comNF"), semNF:tot("semNF"), pago:pagoDe(pf.pedidos), divida:tot("total")-pagoDe(pf.pedidos), semParcela:tot("total")-alocDe(pf.pedidos)}};
  }
  return {modo:"um", itens:comPedido.map(function(f){
    var meus = pf.pedidos.filter(function(p){ return p.fornId===f.id; });
    var totalPed = soma(meus, function(p){ return p.total; }), pagoT = 0, abertoT = 0, semParc = 0, mensal = {};
    meus.forEach(function(p){
      var aloc = 0;
      p.parcelas.forEach(function(pc){
        aloc += pc.valor;
        var mes = pc.venc.slice(0,7);
        mensal[mes] = mensal[mes]||{com:0, sem:0, pago:0, aberto:0};
        mensal[mes][FORMAS[pc.forma].nf==="com" ? "com" : "sem"] += pc.valor;
        if(paga(pc)){ mensal[mes].pago += pc.valor; pagoT += pc.valor; } else { mensal[mes].aberto += pc.valor; abertoT += pc.valor; }
      });
      semParc += (p.total-aloc);
    });
    var chaves = Object.keys(mensal).sort();
    return {fornId:f.id, nome:f.nome, cat:f.cat, nPedidos:meus.length, total:totalPed, comNF:soma(meus, function(p){ return p.comNF; }), semNF:soma(meus, function(p){ return p.semNF; }),
      pago:pagoT, aberto:abertoT, divida:totalPed-pagoT, semParcela:semParc,
      mensal:chaves.map(function(m){ var d = mensal[m]; return {mes:m, com:d.com, sem:d.sem, total:d.com+d.sem, pago:d.pago, aberto:d.aberto}; }),
      totaisMensal:{com:soma(chaves, function(m){ return mensal[m].com; }), sem:soma(chaves, function(m){ return mensal[m].sem; }), total:soma(chaves, function(m){ return mensal[m].com+mensal[m].sem; }), pago:pagoT, aberto:abertoT}};
  })};
}
function parcelaSituacao(l){   // situação de uma parcela na lista (linhaParcela do HTML)
  var n = l.p.status==="Pago" ? null : dias(l.p.venc), late = (n!==null && n<0);
  return {dias:n, atrasada:late, cor: n===null ? "" : (n<0 ? "red" : (n<=7 ? "orange" : "")), statusTexto:l.p.status, statusCor: l.p.status==="Pago" ? "green" : (late ? "red" : "orange"), forma:FORMAS[l.p.forma], nfLabel:NF_LABEL[FORMAS[l.p.forma].nf]};
}
function pedidosSemParcela(pf, fornId){ return (fornId ? pf.pedidos.filter(function(p){ return p.fornId===fornId; }) : pf.pedidos).filter(function(pd){ return !pd.parcelas.length; }); }
function relacaoPorMes(pf, linhas, fornId){   // "Relação detalhada por mês": sem NF (controle), com NF (registro) e, com fornecedor filtrado, os blocos por data limite
  var porMes = {};
  linhas.forEach(function(l){ var mes = l.p.venc.slice(0,7); (porMes[mes] = porMes[mes]||[]).push(l); });
  return Object.keys(porMes).sort().map(function(mes){
    var todas = porMes[mes].slice().sort(function(a,b){ return a.p.venc.localeCompare(b.p.venc); });
    var ls = todas.filter(eSem), lsC = todas.filter(function(l){ return !eSem(l); });
    var total = soma(ls, function(l){ return l.p.valor; }), pago = soma(ls.filter(function(l){ return l.p.status==="Pago"; }), function(l){ return l.p.valor; });
    var r = {mes:mes, sem:ls, com:lsC, total:total, pago:pago, aberto:total-pago, registro:soma(lsC, function(l){ return l.p.valor; })};
    if(fornId){
      r.custom = temOverride(pf, fornId, mes);
      r.cicloTxt = cicloLabel(forn(pf, fornId)); r.cicloCor = cicloCor(forn(pf, fornId));
      r.blocos = distribuir(blocosDoMes(pf, fornId, mes), ls).map(function(b, i){
        var n = dias(b.limite);
        return Object.assign({}, b, {ordem:i+1, usado:b.itens.length>0, chip:chipClasse(b), dias:n, cor: b.aberto<=0.005 ? "green" : (n<0 ? "red" : (n<=7 ? "orange" : "gray")), prazo:prazoTxt(b.limite)});
      });
    }
    return r;
  });
}
// PAGAMENTOS POR MÊS (Lucas, 17/12/2026: "em todas as negociações, um resumo dos pagamentos realizados em cada mês e a relação de pedido que entrou naquela parcela paga").
// Um mês = as datas de pagamento (janelas) daquele mês; cada data traz o que vencia (pedidos e parcelas), o pago (Pix que vale + maquininha) e os Pix.
function pagamentosPorMes(pf, fid){
  var porMes = {};
  janelasDoForn(pf, fid).forEach(function(j){
    var pix = lancDaJanela(pf, j.chave).filter(pixVale), mq = mqAplicado(pf, j.chave), pago = soma(pix, function(l){ return l.valor; })+mq;
    var m = porMes[j.mes] = porMes[j.mes] || {mes:j.mes, total:0, pago:0, nPix:0, mq:0, janelas:[], pedidos:{}};
    m.total += j.total; m.pago += pago; m.nPix += pix.length; m.mq += mq;
    m.janelas.push({chave:j.chave, limite:j.limite, total:j.total, pago:pago, pix:pix, mq:mq, itens:j.itens});
    j.itens.forEach(function(it){ m.pedidos[it.pd.id] = 1; });
  });
  return Object.keys(porMes).sort().map(function(k){ var m = porMes[k];
    return Object.assign(m, {nPedidos:Object.keys(m.pedidos).length, falta:Math.round((m.total-m.pago)*100)/100}); });
}
function pedidoDetalhe(pf, pedId){   // modal de detalhe do pedido
  var pd = pf.pedidos.find(function(p){ return p.id===pedId; }); if(!pd) return null;
  var comAloc = soma(pd.parcelas.filter(function(p){ return FORMAS[p.forma].nf==="com"; }), function(p){ return p.valor; });
  var semAloc = soma(pd.parcelas.filter(function(p){ return FORMAS[p.forma].nf==="sem"; }), function(p){ return p.valor; });
  var pagoT = soma(pd.parcelas.filter(function(p){ return p.status==="Pago"; }), function(p){ return p.valor; });
  return {pd:pd, forn:forn(pf, pd.fornId), comAloc:comAloc, semAloc:semAloc, pago:pagoT, aberto:pd.total-pagoT, restCom:pd.comNF-comAloc, restSem:pd.semNF-semAloc,
    nfTipo:pd.nfTipo, parcelas:pd.parcelas.map(function(p, i){ var F = FORMAS[p.forma]; return {i:i, p:p, forma:F, nfLabel:NF_LABEL[F.nf], registro:F.nf==="com"}; })};
}
function dividirNF(tipo, total, editado, com, sem){   // recalcSplit: divisão do pedido em com/sem NF
  var t = num(total), c = num(com), s = num(sem);
  if(tipo==="com"){ c = t; s = 0; }
  else if(tipo==="sem"){ c = 0; s = t; }
  else if(editado==="com") s = Math.max(t-c, 0);
  else if(editado==="sem") c = Math.max(t-s, 0);
  return {total:t, com:c, sem:s, dif:t-(c+s), fecha:Math.abs(t-(c+s))<0.005};
}
function gerarParcelas(alvo, n, dataBase, forma){   // divide o valor em N parcelas mensais iguais (a última leva o resto)
  n = parseInt(n)||1; alvo = num(alvo); if(alvo<=0) return [];
  var unit = Math.floor(alvo/n*100)/100, resto = Math.round((alvo-unit*n)*100)/100, out = [];
  for(var i=0; i<n; i++) out.push({forma:forma||"pix_revendedora", venc:addMeses(dataBase||hojeIso(), i+1), valor: i===n-1 ? unit+resto : unit});
  return out;
}
function expandirParcelas(linhas){   // lerLinhas: cartão vira N parcelas mensais; conta ganha " · i/N"
  var out = [];
  (linhas||[]).forEach(function(r){
    var v = num(r.valor); if(v<=0) return;
    var forma = r.forma||"pix_revendedora", qtd = forma==="cartao" ? (parseInt(r.qtd)||1) : 1;
    for(var i=0; i<qtd; i++){ var np = {forma:forma, venc:addMeses(r.venc, i), valor:v, conta:(r.conta||"—")+(qtd>1 ? " · "+(i+1)+"/"+qtd : ""), status:r.status||"Pendente"}; if(r.arq && i===0) np.arq = r.arq; out.push(np); }
  });
  return out;
}
function saldoParcela(pf, pedId, forma, valor, qtd){   // renderSaldoParc
  var pd = pf.pedidos.find(function(p){ return p.id===pedId; }); if(!pd || !FORMAS[forma]) return null;
  var F = FORMAS[forma], alvo = F.nf==="com" ? pd.comNF : pd.semNF;
  var usado = soma(pd.parcelas.filter(function(p){ return FORMAS[p.forma].nf===F.nf; }), function(p){ return p.valor; });
  var q = F.nf==="com" && forma==="cartao" ? (parseInt(qtd)||1) : 1, val = num(valor)*q, sobra = alvo-usado-val;
  return {alvo:alvo, usado:usado, qtd:q, val:val, sobra:sobra, fecha:Math.abs(sobra)<0.005, excede:sobra<-0.005};
}
function formasDoPedido(pd){ return Object.keys(FORMAS).filter(function(k){ var nf = FORMAS[k].nf; return !(nf==="com" && pd.comNF<=0.005) && !(nf==="sem" && pd.semNF<=0.005); }); }

// ---------- datas limite do mês (HTML 4628-4721) ----------
function acertoPreset(pf, fornId, mes, r){   // blocos do preset (mensal/d15/d10) respeitando o prazo do ciclo
  var pz = cicloDe(forn(pf, fornId)).prazoDias||0;
  return PERIODICIDADES[r].cortes(mes).map(function(d){ var fim = diaISO(mes, d); return {fim:fim, limite: pz>0 ? addDias(fim, pz) : fim}; });
}
function acertoPresetAtivo(pf, fornId, mes, blocos){
  var pz = cicloDe(forn(pf, fornId)).prazoDias||0, b = blocos.slice().sort(function(a,c){ return a.fim.localeCompare(c.fim); });
  var rs = ["mensal","d15","d10"];
  for(var k=0; k<rs.length; k++){
    var alvo = PERIODICIDADES[rs[k]].cortes(mes).map(function(d){ return diaISO(mes, d); });
    if(b.length===alvo.length && b.every(function(x, i){ return x.fim===alvo[i] && x.limite===(pz>0 ? addDias(alvo[i], pz) : alvo[i]); })) return rs[k];
  }
  return "custom";
}
function acertoResumo(pf, fornId, mes, blocos){   // renderResumoAcerto: quanto cai em cada data
  blocos = blocos.filter(function(b){ return b.fim && b.limite; }).sort(function(a,b){ return a.fim.localeCompare(b.fim); });
  var ls = [];
  pf.pedidos.filter(function(p){ return p.fornId===fornId; }).forEach(function(pd){ pd.parcelas.forEach(function(p, idx){ if(p.venc.slice(0,7)===mes && FORMAS[p.forma].nf==="sem") ls.push({pd:pd, idx:idx, p:p}); }); });
  var dist = blocos.length ? distribuir(blocos, ls) : [];
  var totalMes = soma(ls, function(l){ return l.p.valor; }), alocado = soma(dist, function(b){ return b.total; });
  return {blocos:dist.map(function(b){ return {fim:b.fim, limite:b.limite, total:b.total, nParcelas:b.itens.length}; }), totalMes:totalMes, alocado:alocado, fecha:Math.abs(totalMes-alocado)<0.005, semDatas:!blocos.length};
}
function cortesDoPreset(r, mesRef){ return PERIODICIDADES[r].cortes(mesRef).map(function(d){ return d===ultDia(mesRef) ? 31 : d; }); }   // setPeriodicidade
function previewCiclo(cortes, prazo, mes){   // previewCiclo do cadastro de fornecedor
  mes = mes||mesAtual(); prazo = parseInt(prazo)||0;
  return cortes.map(function(d, i){ var fim = diaISO(mes, d); return {ordem:i+1, fim:fim, limite: prazo>0 ? addDias(fim, prazo) : fim}; });
}
function limpaCortes(lista){ return (lista||[]).map(function(x){ return parseInt(x); }).filter(function(n){ return n>=1 && n<=31; }).sort(function(a,b){ return a-b; }).filter(function(v, i, a){ return a.indexOf(v)===i; }); }

// ---------- MAQUININHA BANHO (HTML 4791-5350) ----------
function mqPassadasDoMes(pf, m){ return pf.mqPassadas.filter(function(p){ return p.data.slice(0,7)===m; }).sort(function(a,b){ return a.data.localeCompare(b.data); }); }
function mqSomaPassadas(pf, m){ return soma(mqPassadasDoMes(pf, m), function(p){ return p.valor; }); }
function mqBruto(pf, m){ var f = pf.mqFech[m]; return (f && f.bruto!=null) ? f.bruto : mqSomaPassadas(pf, m); }
function mqParcela(pf, m){ var f = pf.mqFech[m]; return (f && f.parcelas>0) ? f.liquido/f.parcelas : 0; }
function mqMesesDesconto(pf, m){ var f = pf.mqFech[m]; if(!f || !(f.parcelas>0)) return []; return Array.from({length:f.parcelas}, function(_, i){ return mesMais(m, i+1); }); }
function mqDescontoNoMes(pf, alvo){ var t = 0; Object.keys(pf.mqFech).forEach(function(m){ if(mqMesesDesconto(pf, m).indexOf(alvo)>=0) t += mqParcela(pf, m); }); return t; }
function mqOrigensDoMes(pf, alvo){
  var out = [];
  Object.keys(pf.mqFech).sort().forEach(function(m){ var ms = mqMesesDesconto(pf, m); if(ms.indexOf(alvo)>=0) out.push({comp:m, valor:mqParcela(pf, m), i:ms.indexOf(alvo)+1, n:pf.mqFech[m].parcelas}); });
  return out;
}
function mqBaixasDoMes(pf, m){ return pf.mqBaixas.filter(function(b){ return b.mes===m; }).sort(function(a,b){ return a.data.localeCompare(b.data); }); }
function mqBaixado(pf, m){ return soma(mqBaixasDoMes(pf, m), function(b){ return b.valor; }); }
function mqLinhas(pf, mesSel){   // meses que aparecem como linhas (competências); mesSel = mês escolhido na tela (opcional)
  var s = {}; Object.keys(pf.mqFech).forEach(function(m){ s[m] = 1; });
  pf.mqPassadas.forEach(function(p){ s[p.data.slice(0,7)] = 1; });
  s[mesAtual()] = 1; if(mesSel) s[mesSel] = 1;
  return Object.keys(s).sort();
}
function mqColunas(pf, mesSel){
  var s = {};
  mqLinhas(pf, mesSel).forEach(function(m){ mqMesesDesconto(pf, m).forEach(function(x){ s[x] = 1; }); });
  pf.mqBaixas.forEach(function(b){ s[b.mes] = 1; });
  s[mesAtual()] = 1; if(mesSel) s[mesSel] = 1;
  return Object.keys(s).sort();
}
function mqMesesSel(pf, mesSel){ var s = {}; mqLinhas(pf, mesSel).forEach(function(m){ s[m] = 1; }); mqColunas(pf, mesSel).forEach(function(m){ s[m] = 1; }); return Object.keys(s).sort(); }
function semearBaixasMq(pf){   // muda o pf. Na carga: meses de desconto já vencidos nascem baixados
  if(pf.mqBaixas.length) return;
  mqColunas(pf).filter(function(m){ return m<mesAtual(); }).forEach(function(m){
    var v = mqDescontoNoMes(pf, m); if(v<=0.005) return;
    pf.mqBaixas.push({id:pf.seq.mqB++, mes:m, data:diaISO(m, ultDia(m)), valor:v, forma:"Desconto em conta", conta:"Abatido na conta do banho", arqNome:"", arqData:""});
  });
}
function mqEhAuto(pf, m){ return !pf.mqDist[m]; }
function mqDisponivel(pf, m){ return mqDescontoNoMes(pf, m)-mqBaixado(pf, m); }   // baixas manuais saem do bolo
function mqJanelasDoMes(pf, m){ return janelasDoForn(pf, pf.mqFornId).filter(function(j){ return j.mes===m; }).sort(function(a,b){ return a.limite.localeCompare(b.limite); }); }
function mqOrdinal(pf, chave){
  var p = chave.split("|"), fid = parseInt(p[0]), lim = p[1];
  var j = janelasDoForn(pf, fid).find(function(x){ return x.chave===chave; });
  if(!j) return {txt:dbr(lim), mes:lim.slice(0,7)};
  var irmas = mqJanelasDoMes(pf, j.mes), i = irmas.findIndex(function(x){ return x.chave===chave; });
  var nome = (cicloDe(forn(pf, fid)).periodicidade==="d10" ? "ª dezena" : "º acerto");
  return {txt:(i+1)+nome+" · "+dbr(j.limite), mes:j.mes, j:j};
}
function mqManualNaJanela(pf, chave, exceto){   // soma personalizada aplicada na janela por QUALQUER mês
  var t = 0;
  Object.keys(pf.mqDist).forEach(function(m){ if(m===exceto) return; pf.mqDist[m].forEach(function(d){ if(d.chave===chave) t += d.valor; }); });
  return t;
}
function mqDistribuicao(pf, m){   // personalizada ou cascata automática (1ª dezena primeiro; o que passar desce)
  if(pf.mqDist[m]) return pf.mqDist[m].filter(function(d){ return d.valor>0.005 && d.chave && janelaPorChave(pf, d.chave); });
  var saldo = mqDisponivel(pf, m), out = [];
  mqJanelasDoMes(pf, m).forEach(function(j){
    if(saldo<=0.005) return;
    var devido = j.total-pagoPix(pf, j.chave)-mqManualNaJanela(pf, j.chave, m), v = Math.min(saldo, devido);
    if(v>0.005){ out.push({chave:j.chave, valor:v}); saldo -= v; }
  });
  return out;
}
function excedenteJanela(pf, chave, total){ return Math.max(0, pagoJanela(pf, chave)-total); }
// SALDO CREDOR DA PRODUÇÃO EXTERNA (08/12/2026, Marcus: "não limitar a dívida a zero nem perder o valor excedente"). Produção externa fica fora do ajuste "Diferença enviada a mais"
// (ajustaExcesso); o Pix pago acima da data ficava só como excedente da janela e a coluna Falta mostrava zero. Aqui ele volta como crédito: Falta = dívida − crédito (negativa = saldo a favor).
// 22/12/2026: só conta a data em que o ajuste automático NÃO vale (novembro/2026); de dezembro em diante a sobra já sai da próxima parcela e não pode virar crédito de novo.
function creditoExterna(pf, f){ if(!ehProdPecas(f)) return 0; var c = 0;
  janelasDoForn(pf, f.id).forEach(function(j){ if(j.limite<PASSA_DESDE || ajustaExcesso(pf, j.chave)) return; var tot = soma(j.itens, function(x){ return x.p.valor||0; }); c += excedenteJanela(pf, j.chave, tot); });
  return r2(c); }
function mqDistribuido(pf, m){ return soma(mqDistribuicao(pf, m), function(d){ return d.valor; }); }
function mqSobra(pf, m){ return mqDisponivel(pf, m)-mqDistribuido(pf, m); }
function mqMesesComSaldo(pf){
  var s = {}; Object.keys(pf.mqDist).forEach(function(m){ s[m] = 1; });
  mqColunas(pf).forEach(function(m){ if(mqDescontoNoMes(pf, m)>0.005) s[m] = 1; });
  return Object.keys(s);
}
function mqMapaAplicado(pf){   // desconto que entrou em cada janela (todos os meses), em cache por pf
  var c = cache(pf); if(c.mq) return c.mq;
  var mapa = {};
  mqMesesComSaldo(pf).forEach(function(m){ mqDistribuicao(pf, m).forEach(function(d){ mapa[d.chave] = (mapa[d.chave]||0)+d.valor; }); });
  c.mq = mapa; return mapa;
}
function mqAplicado(pf, chave){ return mqMapaAplicado(pf)[chave]||0; }
function mqCandidatas(pf, m){ return janelasDoForn(pf, pf.mqFornId).filter(function(j){ return j.mes>=mesMais(m,-2) && j.mes<=mesMais(m,3); }).sort(function(a,b){ return a.limite.localeCompare(b.limite); }); }
function mqSincronizarBruto(pf, mes, somaAntes){   // muda o pf: o bruto segue a soma das passadas, a menos que tenha sido ajustado à mão
  var f = pf.mqFech[mes]; if(!f || f.bruto==null) return;
  if(Math.abs(f.bruto-somaAntes)<0.005) f.bruto = mqSomaPassadas(pf, mes);
}
function mqPreviewFech(pf, mes, bruto, liquido, parcelas){   // previewFech
  var b = num(bruto), l = num(liquido), n = parseInt(parcelas)||0;
  if(!l || !n) return null;
  var p = l/n, atual = pf.mqFech[mes] && mqMesesDesconto(pf, mes);
  return {taxas:b-l, taxaPct: b>0 ? (b-l)/b*100 : null, parcela:p, meses:Array.from({length:n}, function(_, i){ var m = mesMais(mes, i+1); return {i:i+1, mes:m, totalMes:mqDescontoNoMes(pf, m)-(atual && atual.indexOf(m)>=0 ? mqParcela(pf, mes) : 0)+p}; })};
}
function mqPreviewDist(pf, mes, linhas){   // previewDist
  var ls = (linhas||[]).filter(function(d){ return d.chave && num(d.valor)>0.005; }).map(function(d){ return {chave:d.chave, valor:num(d.valor)}; });
  var disp = mqDisponivel(pf, mes), tot = soma(ls, function(d){ return d.valor; });
  return {disponivel:disp, distribuido:tot, passou:tot-disp>0.005, diferenca:Math.abs(disp-tot), linhas:ls.map(function(d){
    var j = janelaPorChave(pf, d.chave); if(!j) return null;
    var restante = j.total-pagoPix(pf, j.chave)-mqManualNaJanela(pf, d.chave, mes)-d.valor;
    return {chave:d.chave, txt:mqOrdinal(pf, d.chave).txt, valor:d.valor, restante:restante, quitada:restante<=0.005, sobra:restante<-0.005 ? -restante : 0};
  }).filter(Boolean)};
}

// ---------- POINT · conta corrente (HTML 5366-5529) ----------
function ptMeses(pf){ return pf.pedidos.filter(function(p){ return p.fornId===PT_FORN; }).sort(function(a,b){ return a.data.localeCompare(b.data); }); }
// MÊS ÚNICO (Nickolas, 12/11/2026): a Point tem só UM registro por mês e ano. Dois registros no mesmo mês duplicavam a linha nas duas partes e contavam o boleto do mês duas vezes.
// "fora" = o próprio registro que está sendo editado (não conta como repetido).
function ptMesTem(pf, mes, fora){ return pf.pedidos.some(function(p){ return p.fornId===PT_FORN && p!==fora && String(p.data||"").slice(0,7)===mes; }); }
var ptMsgRepetido = function(data){ return "A Point já tem o mês de "+mesLabel(data.slice(0,7)+"-01")+". Só pode existir um mês de cada. Lance o pedido dentro dele: escolha a Point no filtro Fornecedor, abra o mês pela seta e use “+ pedido”."; };
function ptPed(pf, id){ return pf.pedidos.find(function(p){ return p.id===id; }); }
function ptDados(pf){   // cálculo do renderPoint: bloco de pedidos (saldo) e bloco do pix mensal
  var lista = ptMeses(pf), acum = pf.ptSaldoIni, tPed = 0, nPed = 0;
  var ped = lista.map(function(pd){
    var s = ptSomaItens(pd), itens = pd.itens||[];
    acum = r2(acum+s); tPed += s; nPed += itens.length;
    return {id:pd.id, mes:pd.data.slice(0,7), data:pd.data, nItens:itens.length, itens:itens, soma:s, acumulado:acum, aberto:!!pf.ptAberto[pd.id]};
  });
  var saldo = pf.ptSaldoIni, tPix = 0, tBol = 0, tPago = 0, tAberto = 0;
  var pix = lista.map(function(pd){
    var mes = pd.data.slice(0,7), p = pd.parcelas[0]||{valor:0, venc:mes+"-28", status:"Pendente"};
    var s = ptSomaItens(pd), x = r2(p.valor), bol = r2(pf.ptBoleto[mes]||0);
    saldo = r2(saldo+s-x-bol); tPix += x; tBol += bol;
    if(p.status==="Pago") tPago += x; else tAberto += x;
    return {id:pd.id, mes:mes, data:pd.data, pix:x, venc:p.venc, status:p.status, boleto:bol, saldo:saldo};
  });
  return {saldoIni:pf.ptSaldoIni, pedidos:ped, totaisPedidos:{soma:tPed, nItens:nPed, saldo:acum}, pix:pix, totaisPix:{pix:tPix, boleto:tBol, pago:tPago, aberto:tAberto, saldo:saldo},
    jaPago:tPago+tBol, nMeses:lista.length, nPendentes:lista.filter(function(pd){ return pd.parcelas[0] && pd.parcelas[0].status!=="Pago"; }).length,
    conta:contaPoint(pf, PT_FORN, {hoje:hojeIso()})};   // 29/12/2026: pagamento real, pago a mais e crédito (domain/point-conta.js); os campos antigos não mudam
}

// ---------- ações (mutam o pf copiado; chamadas só pelo pfReduz) ----------
function acharJanelaDaParcela(pf, pd, p){
  var j = janelasDoForn(pf, pd.fornId).find(function(x){ return x.itens.some(function(l){ return l.p===p; }); });
  return j||null;
}
function lancarBaixaAuto(pf, pd, p){   // baixa de parcela sem NF vira um lançamento automático ('—'), porque o status vem dos lançamentos
  var j = acharJanelaDaParcela(pf, pd, p); if(!j) return false;
  pf.lancamentos.push({id:pf.seq.L++, chave:j.chave, fornId:pd.fornId, mes:j.mes, limite:j.limite, data:p.venc, revendedora:"—", valor:p.valor, conta:p.conta||"—", arqNome:"", arqTipo:"", arqData:"", conferido:false, conferidoEm:""});
  invalidar(pf); return true;
}
function estornarBaixaAuto(pf, pd, p){
  var j = acharJanelaDaParcela(pf, pd, p); if(!j) return false;
  var l = pf.lancamentos.find(function(x){ return x.chave===j.chave && x.revendedora==="—" && Math.abs(x.valor-p.valor)<0.005; });
  if(!l) return false;
  pf.lancamentos = pf.lancamentos.filter(function(x){ return x.id!==l.id; }); invalidar(pf); return true;
}
function logPagamento(pf, pd, p, F, conta){ pf.pagamentos.push({id:pf.seq.Pg++, fornId:pd.fornId, data:p.venc, desc:"Pedido "+pd.numero+" · "+F.label+" ("+NF_LABEL[F.nf]+")", conta:conta, valor:p.valor}); }
var DATA_OK = /^\d{4}-\d{2}-\d{2}$/;

// próximo número livre de uma lista (maior id + 1)
function proxNumero(lista){ return (lista || []).reduce(function(m, x){ return Math.max(m, Number(x && x.id)||0); }, 0)+1; }
// QUAL passada: há números repetidos (até 23/12/2026). ref = {data, valor, rev, origemPix} de como a tela mostrou. Sem ref e com mais de uma igual, nada é mexido.
function passadaAlvo(pf, a){ var R = a.ref, l = pf.mqPassadas.filter(function(x){ return x.id===a.id && (!a.origemPix || x.origemPix===a.origemPix) && (!R || (x.data===R.data && Math.abs(Number(x.valor)-Number(R.valor))<0.005 && String(x.origemPix||"")===String(R.origemPix||"") && (R.rev===undefined || String(x.rev||"")===String(R.rev||"")))); });
  return l.length===1 ? {p:l[0]} : {p:null, erro:l.length ? "Há mais de uma passada com o número "+a.id+". Nada foi alterado." : "Passada não encontrada. Ela pode ter mudado em outra tela."}; }
// número que acabou de passar para outra pessoa (lib/lista-segura.js): a janela aberta antes da troca não mexe no item dela
function deOutraPessoa(tr, a){ if(!tr) return false; var o = String(a.op||""), l = /^(pedido_(?!add)|limite_set|pt_toggle|pt_item_|pt_mes_del)/.test(o) ? "pedidos" : /^(lanc_(?!add|pedidos_lote)|saldo_)/.test(o) && !a.mq ? "lancamentos" : /^(forn_(?!add)|mq_forn_set)/.test(o) ? "fornecedores" : /^mq_baixa_del/.test(o) ? "mqBaixas" : "";
  return (l && trocadoAgora(tr, l, a.id)) || trocadoAgora(tr, "pedidos", a.pedId) || trocadoAgora(tr, "fornecedores", a.fornId) || (a.alocs||[]).some(function(x){ return x && trocadoAgora(tr, "pedidos", x.pedidoId); }); }
// DEPOIS DE JUNTAR O QUE OUTRA PESSOA LANÇOU (23/12/2026): a mesma conta que toda ação de Negociações já faz (parcela paga ou pendente, ajuste da diferença). Sem ela a parcela ficava "Pendente" com o Pix das duas pessoas lá.
function recalcularPf(pf){ var n = JSON.parse(JSON.stringify(pf)), r = pf; invalidar(n); ajustarExcessos(n); invalidar(n); sincronizarTudo(n);   // performance-ok: só na tela que acabou de lançar e recebeu mudança de outra pessoa
  ["pedidos", "lancamentos", "seq"].forEach(function(k){ if(JSON.stringify(n[k])!==JSON.stringify(pf[k])){ if(r===pf) r = Object.assign({}, pf); r[k] = n[k]; } }); return r; }
function pfReduz(s, a){
  var pf = JSON.parse(JSON.stringify(s.pf||pfVazio())), msgAviso = "";
  var recusa = function(t, confirmar){ return {patch:{}, msg:t, confirmar:!!confirmar}; };   // confirmar:true = repita com forcar:true se o usuário concordar
  var ok = function(msg){ invalidar(pf); ajustarExcessos(pf); invalidar(pf); sincronizarTudo(pf); return {patch:{pf:pf}, msg:msg||"Salvo"}; };
  var F = function(id){ return forn(pf, id); };
  var ped = function(id){ return pf.pedidos.find(function(p){ return p.id===id; }); };
  // número do próximo pedido sempre acima do maior já usado (12/11/2026): o "Novo mês" da Point usava ++seq e deixava o próximo pedido nascer com o mesmo número de um mês
  if(pf.seq && Array.isArray(pf.pedidos)){ var maxP = pf.pedidos.reduce(function(m, p){ return Math.max(m, Number(p.id)||0); }, 0); if(!(pf.seq.P > maxP)) pf.seq.P = maxP+1; }
  // o mesmo para fornecedor, lançamento e pagamento (08/12/2026, Lucas): o seq.F ficou para trás e o João Guilherme nasceu com o mesmo número 49 da Nicole
  if(pf.seq){ [["F", "fornecedores"], ["L", "lancamentos"], ["Pg", "pagamentos"]].forEach(function(x){ if(!Array.isArray(pf[x[1]])) return; var mx = proxNumero(pf[x[1]]); if(!(pf.seq[x[0]] >= mx)) pf.seq[x[0]] = mx; }); }
  if(deOutraPessoa(s.pfTrocas, a)) return recusa("Outra pessoa criou um item no mesmo instante e ele ficou com este número. Feche esta janela e abra o seu item de novo. Se quer mesmo mexer no item da outra pessoa, espere 3 minutos.");
  invalidar(pf);
  switch(a.op){
    case "mut": { var r = a.fn(pf); invalidar(pf); return ok(typeof r==="string" ? r : "Salvo"); }

    // ---- lançamento de Pix (salvarLancamento / toggleConferido / estornarLancamento)
    case "lanc_add": {
      var v = num(a.valor); if(!(v>0)) return recusa("Informe o valor pago.");
      if(!a.data) return recusa("Informe a data do pagamento.");
      var rev = String(a.revendedora||"").trim(); if(!rev) return recusa("Informe o nome da revendedora.");
      if(!a.chave || a.chave.indexOf("|")<0) return recusa("Escolha a data de pagamento (janela).");
      var fid = parseInt(a.chave.split("|")[0]);
      // o Pix fica todo na data escolhida (18/11/2026): o que passar do total vira o ajuste "Diferença enviada a mais" (ajustarExcessos)
      var jL = janelaPorChave(pf, a.chave), abL = jL ? r2(Math.max(0, jL.total-pagoJanela(pf, a.chave))) : 0, excL = r2(v-abL);
      var alL = null; if(a.alocs && a.alocs.length){ if(!porPedidoAtivo(pf, fid)) return recusa("Este fornecedor não usa a identificação por pedido."); alL = lerAlocs(pf, fid, v, a.alocs, null); if(alL.erro) return recusa(alL.erro); }   // por pedido (19/11/2026)
      pf.lancamentos.push({id:pf.seq.L++, chave:a.chave, fornId:fid, mes: jL ? jL.mes : a.data.slice(0,7), limite:a.chave.split("|")[1], data:a.data, revendedora:rev, valor:v, conta:String(a.conta||"").trim()||"—",
        arqNome:a.arqNome||"", arqTipo:a.arqTipo||"", arqData:a.arqData||"", arqKey:a.arqKey||"", chavePix:String(a.chavePix||"").trim(), pagoPor:String(a.pagoPor||"").trim(), conferido:false, conferidoEm:""});
      if(alL && alL.alocs.length){ var lN = pf.lancamentos[pf.lancamentos.length-1]; lN.alocs = alL.alocs; lN.pedHist = [{em:hojeIso(), por:a.por||"", antes:"sem identificação", depois:textoAlocs(pf, alL.alocs)}]; }
      var txtExc = excL>0.005 ? (ajustaExcesso(pf, a.chave) ? " · "+brl(excL)+" a mais: a dívida da data subiu ("+AJUSTE_NOME+")" : " · passou do total em "+brl(excL)) : "";
      // pagou menos que o que falta: escolha "passar a diferença para o mês seguinte"
      var difA = r2(abL-v);
      if(a.adiar && difA>0.005){ invalidar(pf); var dA = adiarSaldo(pf, a.chave, difA); if(!dA) return recusa("Não há próxima data de pagamento para passar o saldo."); return ok("Pagamento lançado — "+brl(v)+" para "+rev+" · "+brl(difA)+" passou para "+dA.limite.slice(8,10)+"/"+dA.limite.slice(5,7)+(a.arqNome ? " · comprovante anexado" : "")); }
      return ok("Pagamento lançado — "+brl(v)+" para "+rev+txtExc+(a.arqNome ? " · comprovante anexado" : ""));
    }
    // Pix confirmado no Direcionar vira pagamento do fornecedor (17/11/2026). a.itens = [{origemPix (id#n, evita duplicar), fornId, valor, data, revendedora, conta, por}]
    case "pix_dir": { var nNovos = 0, nVinc = 0, nRev = 0;
      (a.itens||[]).forEach(function(it){
        var mesmoF = function(x){ return String(x.fornId)===String(it.fornId); };
        var jaP = it.origemPix ? (pf.lancamentos.find(function(x){ return x.origemPix===it.origemPix && mesmoF(x); }) || pf.lancamentos.find(function(x){ return x.origemPix===it.origemPix; })) : null;
        // DESTINO TROCADO DEPOIS DO PAGAMENTO (20/12/2026, beneficiários Pix): o lançamento que este Pix já gerou é de OUTRO fornecedor. Ele nunca volta a abater por uma confirmação nova
        // (antes a reabertura + nova confirmação devolvia o abatimento ao fornecedor antigo, com o valor antigo, e o novo ficava sem nada). Se o antigo ainda abate, não entra um segundo (nunca em dobro):
        // quem corrige o antigo é a direção (lanc_destino) ou a edição do acerto. Se o antigo já está retirado, ele fica retirado e o Pix entra para o fornecedor de agora.
        if(jaP && !mesmoF(jaP)){ if(!jaP.retirado) return; it = Object.assign({}, it, {hist:it.hist || "Destino trocado depois do pagamento: o lançamento nº "+jaP.id+" continua retirado e o Pix entra para este cadastro"}); jaP = null; }
        if(jaP && jaP.retirado && jaP.retiradoMotivo==="reabertura" && leChaveDoCiclo(it.chave)){ pf.lancamentos.forEach(function(x){ if(x.origemPix && mesmoF(x) && (x.origemPix===it.origemPix || x.origemPix.indexOf(it.origemPix+"~")===0) && x.retirado && x.retiradoMotivo==="reabertura"){ delete x.retirado; (x.hist = x.hist||[]).push({em:hojeIso(), por:it.por||"", antes:"Pix confirmado de novo no Direcionar: o mesmo lançamento volta a abater (nunca em dobro)"}); } }); nNovos++; return; }
        if(jaP && jaP.retirado && jaP.retiradoMotivo==="reabertura"){ delete jaP.retirado; if(!jaP.conferido && it.valor>0 && Math.abs(jaP.valor-it.valor)>0.005){ (jaP.hist = jaP.hist||[]).push({em:hojeIso(), por:it.por||"", antes:"Direcionado de novo com outro valor: "+brl(jaP.valor)+" → "+brl(it.valor)}); jaP.valor = r2(it.valor); } /* 22/12/2026: volta com o valor da escolha de agora */ (jaP.hist = jaP.hist||[]).push({em:hojeIso(), por:it.por||"", antes:"Pix confirmado de novo no Direcionar: o mesmo lançamento volta a abater (nunca em dobro)"}); nNovos++; return; }   // 05/12/2026: reabertura e nova confirmação não duplicam o abatimento
        if(!it.origemPix || !(it.valor>0) || jaP) return;
        if(!cadastroExiste(pf, it.fornId)) return;   // destino que não é cadastro de Negociações (repasse da família, conta da empresa): nunca vira lançamento de fornecedor
        // IDENTIDADE DO PAGAMENTO (29/12/2026, domain/pix-identidade.js): mesmo arquivo ou mesmo E2E de um lançamento que já existe = liga a origem a ele (nada novo); indício fraco = exceção para revisão (não cria, não vincula)
        var mesmoPg = procurarMesmoPagamento(pf, it, {leituras:a.leituras, hoje:hojeIso()});
        if(mesmoPg){ if(mesmoPg.tipo==="excecao"){ if(registrarExcecao(pf, it, mesmoPg, hojeIso())) nRev++; } else if(vincularPagamento(mesmoPg.lanc, it, mesmoPg, hojeIso())) nVinc++; return; }
        var primD = function(t){ return normBusca(t).split(" ")[0]; }, diasD = function(a, b){ return Math.abs((Date.parse(a+"T12:00:00")-Date.parse(b+"T12:00:00"))/864e5); };
        if(!it.liberado && pf.lancamentos.some(function(x){ return (x.retirado || x.auto) && !x.origemPix && x.fornId===it.fornId && Math.round(x.valor*100)===Math.round(it.valor*100) && diasD(x.data, it.data||hojeIso())<=5 && primD(x.revendedora)===primD(it.revendedora); })) return;   // já lançado à mão: vale o manual (Lucas, 26/11/2026). 29/12/2026: o manual que vale (não retirado) é visto acima, pela identidade do pagamento, e vira exceção para revisão; esta linha segue segurando o retirado e o automático
        // Pix de representante já usado pela parte do acerto (origemPix "LF:…", domain/rep-creditos): a confirmação no Direcionar não repete (10/12/2026)
        if(it.lf && it.lf.pid && pf.lancamentos.some(function(x){ return /^LF:/.test(x.origemPix||"") && !x.retirado && x.fornId===it.fornId && Math.abs(x.valor-it.valor)<0.01 && x.lf && x.lf.pid===it.lf.pid; })) return;
        var kc = leChaveDoCiclo(it.chave);
        if(kc && kc.fornId===it.fornId){   // obrigação do ciclo (Produção Casa): o Pix é repartido pelas janelas reais, da mais antiga para a mais nova; cada fatia guarda a origem + "~n"
          invalidar(pf); var partesC = alocarNoCiclo(pf, kc.fornId, kc.ciclo, it.valor); if(!partesC.length) return;
          partesC.forEach(function(pt, k){ pf.lancamentos.push({id:pf.seq.L++, chave:pt.j.chave, fornId:it.fornId, mes:pt.j.mes, limite:pt.j.limite, data:it.data||hojeIso(), revendedora:String(it.revendedora||"").trim()||"Pix do Direcionar", valor:pt.valor, conta:String(it.conta||"").trim()||"—", lf:it.lf||null,
            arqNome:it.arqNome||"", arqTipo:"", arqData:it.arqData||"", chavePix:"", conferido:false, conferidoEm:"", origemPix:it.origemPix+(k ? "~"+(k+1) : ""), aguardaComp:!(it.arqData||it.arqNome), direcionadoPor:it.por||"", ciclo:kc.ciclo});
            if(it.hist) pf.lancamentos[pf.lancamentos.length-1].hist = [{em:hojeIso(), por:it.por||"", antes:it.hist+" · "+brl(pt.valor)}]; });
          nNovos++; invalidar(pf); return; }
        invalidar(pf); var jEsc = it.chave ? janelaPorChave(pf, it.chave) : null, jn2 = jEsc && jEsc.fornId===it.fornId ? jEsc : janelaMaisAntigaAberta(pf, it.fornId); if(!jn2) return;   // adiantamento: cai na data escolhida no Direcionar (30/11/2026)
        pf.lancamentos.push({id:pf.seq.L++, chave:jn2.chave, fornId:it.fornId, mes:jn2.mes, limite:jn2.limite, data:it.data||hojeIso(), revendedora:String(it.revendedora||"").trim()||"Pix do Direcionar", valor:r2(it.valor), conta:String(it.conta||"").trim()||"—", lf:it.lf||null,
          arqNome:it.arqNome||"", arqTipo:"", arqData:it.arqData||"", chavePix:"", conferido:false, conferidoEm:"", origemPix:it.origemPix, aguardaComp:!(it.arqData||it.arqNome), direcionadoPor:it.por||""});
        if(it.hist) pf.lancamentos[pf.lancamentos.length-1].hist = [{em:hojeIso(), por:it.por||"", antes:it.hist+" · "+brl(it.valor)}];
        nNovos++; invalidar(pf); });
      // cartão ou link direcionado ao fornecedor da maquininha (23/11/2026, Lucas): vira passada na Maquininha Banho; bandeira e parcela ficam "A informar" para o financeiro completar
      var nMq = 0; (a.mq||[]).forEach(function(it){ if(!it.origemPix || !(it.valor>0) || !DATA_OK.test(it.data||"") || passadaRepetida(pf.mqPassadas, it)) return;   // 29/12/2026: mesma origem OU mesma autorização/NSU + adquirente + data não entra de novo (domain/passada-identidade.js)
        var mI = marcaDoItem(it); if(!mI) return;   // destino de outra empresa não vira passada da Pontual (antes: "não é Cielo, então é Getnet")
        var marca = mI.marca, mesMq = it.data.slice(0,7), antesMq = mqSomaPassadas(pf, mesMq);
        pf.mqPassadas.push(Object.assign({id:proxIdPassada(pf), data:it.data, rev:String(it.rev||"").trim()||"Direcionar", valor:r2(it.valor), band:it.band||"A informar", parc:it.parc||"A informar", maq:it.via==="link" ? "Link de pagamento "+marca : marca, origemPix:it.origemPix, lf:it.lf||null}, extrasPassada(it, mI)));
        mqSincronizarBruto(pf, mesMq, antesMq); nMq++; });
      if(!nNovos && !nMq && !nVinc && !nRev) return recusa("");
      return ok([nNovos ? nNovos+" Pix confirmado(s) · já abate(m) o saldo; o comprovante pode vir depois" : "", nVinc ? nVinc+" Pix ligado(s) ao lançamento que já existia" : "", nRev ? nRev+" Pix para revisão: pode ser pagamento já lançado" : "", nMq ? nMq+" cartão(ões) lançado(s) na Maquininha Banho" : ""].filter(Boolean).join(" · ")); }
    // Pix reaberto no Direcionar: o pagamento que ainda não tem comprovante sai da lista
    // a.sobra (22/12/2026, Lucas, acerto 1260): limpa o que sobrou de um direcionamento que NÃO ficou gravado (o servidor recusou). O que o Financeiro já conferiu não muda.
    case "pix_dir_desfaz": { var antes = pf.lancamentos.length, meuDir = function(x){ return !!x.origemPix && x.origemPix.indexOf(a.id+"#")===0 && !(a.sobra && x.conferido); };
      var txtDir = a.sobra ? "Direcionamento que não ficou gravado: o valor voltou ao saldo em aberto · " : "Pix reaberto, rejeitado ou estornado no Direcionar: o valor voltou ao saldo em aberto · ";
      pf.lancamentos = pf.lancamentos.filter(function(x){ return !(meuDir(x) && x.aguardaComp); });
      var nRet = 0; pf.lancamentos.forEach(function(x){ if(meuDir(x) && !x.aguardaComp && !x.retirado){ x.retirado = true; x.retiradoEm = hojeIso(); x.retiradoPor = a.por||""; x.retiradoMotivo = "reabertura"; (x.hist = x.hist||[]).push({em:hojeIso(), por:a.por||"", antes:txtDir+brl(x.valor)}); nRet++; } });   // 05/12/2026: com comprovante também sai do abatimento (antes ficava abatendo); o histórico e o comprovante ficam
      var tiraMq = pf.mqPassadas.filter(function(x){ return meuDir(x) && !(a.sobra && x.band && x.band!=="A informar"); });   // cartão que o Direcionar lançou na Maquininha Banho sai junto
      tiraMq.forEach(function(p){ var mM = p.data.slice(0,7), anM = mqSomaPassadas(pf, mM); pf.mqPassadas = pf.mqPassadas.filter(function(x){ return x!==p; }); mqSincronizarBruto(pf, mM, anM); });   // só ela, nunca pelo número (23/12/2026)
      if(pf.lancamentos.length===antes && !tiraMq.length && !nRet) return recusa(""); return ok("Pagamento do Direcionar retirado"); }
    // comprovante anexado: o pagamento passa a contar como pago
    case "lanc_comp": { var l3 = pf.lancamentos.find(function(x){ return x.id===a.id; }); if(!l3) return recusa("Pagamento não encontrado.");
      l3.arqNome = a.arqNome||""; l3.arqTipo = a.arqTipo||""; l3.arqKey = a.arqKey||""; l3.arqData = a.arqData || hojeIso(); if(l3.aguardaComp) l3.aguardaComp = false;
      // 20/12/2026 (beneficiários Pix): só a retirada por FALTA de comprovante (lanc_retirar, sem motivo) volta com o comprovante. Retirado por destino corrigido, edição do acerto, reabertura ou
      // duplicidade continua retirado: o comprovante fica guardado, mas não devolve o abatimento ao fornecedor de quem o Pix saiu (antes voltava a abater sozinho quando o comprovante chegava).
      var motR = l3.retirado ? (l3.retiradoMotivo || (l3.dupDe || (l3.rev && l3.rev.motivo==="duplicidade") ? "duplicidade" : "")) : "";
      if(motR){ (l3.hist = l3.hist||[]).push({em:hojeIso(), por:"comprovante", antes:"Comprovante chegou; o lançamento continua retirado ("+motR+")"}); return ok("Comprovante anexado — o pagamento continua retirado ("+motR+")"); }
      if(l3.retirado){ delete l3.retirado; (l3.hist = l3.hist||[]).push({em:hojeIso(), por:"comprovante", antes:"Confirmação retirada; comprovante chegou"}); }   // volta a abater, o mesmo lançamento (nunca em dobro)
      return ok("Comprovante anexado — pagamento de "+brl(l3.valor)+" agora conta como pago"); }
    // Revisão do Financeiro (30/11/2026): constatou que o Pix ficou sem comprovante → retira a confirmação e devolve SÓ o valor dele ao saldo. Guarda o histórico; repetir não faz nada.
    case "lanc_retirar": { var lR = pf.lancamentos.find(function(x){ return x.id===a.id; }); if(!lR) return recusa("Pagamento não encontrado.");
      if(!lR.aguardaComp || lR.retirado) return recusa("");   // só Pix confirmado ainda sem comprovante, e só uma vez
      lR.retirado = true; lR.retiradoEm = hojeIso(); lR.retiradoPor = a.por||""; (lR.hist = lR.hist||[]).push({em:hojeIso(), por:a.por||"", antes:"Confirmação retirada: sem comprovante · "+brl(lR.valor)});
      return ok("Confirmação retirada — "+brl(lR.valor)+" voltou ao saldo em aberto"); }
    // DESTINO CORRIGIDO (direção, 08/12/2026): o Pix não foi para este fornecedor. O registro fica (com comprovante e histórico), sai do total e guarda o destino certo
    case "lanc_destino": { var lD = pf.lancamentos.find(function(x){ return x.id===a.id; }), dsD = String(a.destino||"").trim(); if(!lD || lD.auto) return recusa("Pagamento não encontrado.");
      if(!dsD) return recusa("Informe o destino certo."); if(lD.retirado && lD.destino===dsD) return recusa("");
      (lD.hist = lD.hist||[]).push({em:hojeIso(), por:a.por||"", antes:"Destino corrigido: "+brl(lD.valor)+" · conta "+(lD.conta||"—")+" → "+dsD});
      lD.retirado = true; lD.retiradoMotivo = "destino"; lD.retiradoEm = hojeIso(); lD.retiradoPor = a.por||""; lD.destino = dsD; lD.conta = dsD;
      lD.rev = {motivo:"destino", txt:dsD, em:hojeIso(), por:a.por||"", ok:true, okPor:a.por||"", okEm:hojeIso()};
      return ok(brl(lD.valor)+" saiu desta negociação — destino: "+dsD); }
    // DESFAZER SALDO TRANSFERIDO (direção, 08/12/2026): as parcelas que passaram da data "de" para a data "chave" voltam à data de origem.
    // Parcela dividida volta a somar na parcela original (nunca em dobro); o pedido guarda o histórico em saldoDesfeito
    case "saldo_desfazer": { var jX = janelaPorChave(pf, a.chave); if(!jX) return recusa("Data não encontrada.");
      var nX = 0, vX = 0;
      jX.itens.filter(function(l){ return l.p.adiadaDe && (!a.de || limiteDoVenc(pf, jX.fornId, l.p.adiadaDe)===a.de); }).forEach(function(l){
        var p = l.p, orig = p.adiadaDe, irma = l.pd.parcelas.find(function(q){ return q!==p && q.venc===orig && q.forma===p.forma && !q.adiadaDe && !q.saldoSaida && q.valor>0; });
        var saida = l.pd.parcelas.find(function(q){ return q.saldoSaida && q.venc===orig && q.forma===p.forma && q.saldoSaida.para===p.venc && Math.abs(q.valor+p.valor)<0.005; });   // regra de 16/12/2026: a parcela ficou inteira; sai o par (−X na origem, +X no destino)
        (l.pd.saldoDesfeito = l.pd.saldoDesfeito||[]).push({de:orig, para:p.venc, valor:p.valor, transf:p.saldoTransf||null, em:hojeIso(), por:a.por||""});
        if(saida){ l.pd.parcelas = l.pd.parcelas.filter(function(q){ return q!==p && q!==saida; }); }
        else if(irma){ irma.valor = r2(irma.valor+p.valor); l.pd.parcelas = l.pd.parcelas.filter(function(q){ return q!==p; }); }
        else { p.venc = orig; delete p.adiadaDe; delete p.saldoTransf; }
        nX++; vX = r2(vX+p.valor);
      });
      if(!nX) return recusa("Esta data não tem saldo transferido para desfazer.");
      return ok("Transferência desfeita — "+brl(vX)+" voltou para "+String(a.de||"").slice(8,10)+"/"+String(a.de||"").slice(5,7)); }
    // comprovante que estava SÓ no navegador de quem lançou (arqId) sobe para o servidor (18/11/2026): assim o link do fornecedor mostra.
    // Só acrescenta a cópia do servidor (arqKey); não muda valor nem conferência. a.itens = [{id, arqKey}]
    case "lanc_comp_srv": { var nS = 0;
      (a.itens||[]).forEach(function(it){ var lS = pf.lancamentos.find(function(x){ return x.id===it.id; }); if(!lS || lS.arqKey || !lS.arqId || !/^an_[a-z0-9]{6,40}$/.test(it.arqKey||"")) return; lS.arqKey = it.arqKey; nS++; });
      if(!nS) return recusa("");
      return ok(nS+" comprovante(s) guardado(s) neste computador agora estão no servidor"); }
    case "saldo_passar": {   // só com o aceite de quem lança: o que falta numa data passa para a próxima data de pagamento
      var jS = janelaPorChave(pf, a.chave); if(!jS) return recusa("Data não encontrada.");
      var falS = r2(jS.total-pagoJanela(pf, a.chave)); if(falS<=0.005) return recusa("Esta data não tem saldo a pagar.");
      var dS = adiarSaldo(pf, a.chave, falS); if(!dS) return recusa("Não há próxima data de pagamento para este fornecedor.");
      return ok(brl(falS)+" passou para "+dS.limite.slice(8,10)+"/"+dS.limite.slice(5,7));
    }
    case "lanc_del": { var l1 = pf.lancamentos.find(function(x){ return x.id===a.id; }); if(!l1) return recusa("Pagamento não encontrado.");
      if(l1.par){ var nP = pf.lancamentos.filter(function(x){ return x.par===l1.par; }).length; pf.lancamentos = pf.lancamentos.filter(function(x){ return x.par!==l1.par; }); return ok(nP>1 ? "Estornado junto com as "+(nP-1)+" parte(s) ligada(s)" : "Pagamento estornado"); }
      pf.lancamentos = pf.lancamentos.filter(function(x){ return x.id!==a.id; }); var nV = voltaDuplicata(pf, [a.id], a.por); return ok("Pagamento estornado"+(nV ? "; o nº "+nV+" volta a valer" : "")); }
    // editar o pagamento depois de lançado (Lucas, 18/11/2026): só enquanto NÃO estiver conferido
    case "lanc_set": { var lE = pf.lancamentos.find(function(x){ return x.id===a.id; }); if(!lE) return recusa("Pagamento não encontrado.");
      if(lE.auto) return recusa("Este lançamento é automático e não pode ser alterado.");
      var pE = a.patch||{}, vE = pE.valor!==undefined ? num(pE.valor) : lE.valor;
      if(!(vE>0)) return recusa("Informe o valor pago.");
      if(pE.data!==undefined && !DATA_OK.test(pE.data)) return recusa("Informe a data do pagamento.");
      if(pE.revendedora!==undefined && !String(pE.revendedora).trim()) return recusa("Informe o nome da revendedora.");
      var jE = null;
      if(pE.chave!==undefined && pE.chave!==lE.chave){
        jE = janelaPorChave(pf, pE.chave);
        if(!jE || jE.fornId!==lE.fornId) return recusa("Escolha uma data de pagamento deste fornecedor.");
      }
      if(alocado(lE)>r2(vE)+0.005) return recusa("Este pagamento tem "+brl(alocado(lE))+" destinado a pedidos. Ajuste a identificação dos pedidos antes de diminuir o valor.");
      var antesE = brl(lE.valor)+" · "+lE.revendedora+" · "+dmy(lE.data);
      if(pE.data!==undefined) lE.data = pE.data;
      if(pE.revendedora!==undefined) lE.revendedora = String(pE.revendedora).trim();
      if(pE.conta!==undefined) lE.conta = String(pE.conta).trim()||"—";
      if(pE.contaConfirmada) lE.contaOk = {por:a.por||"", em:hojeIso()};   // conta indicada pela direção (08/12/2026): a auditoria por IA mostra como certa quando não há leitura
      if(pE.chavePix!==undefined) lE.chavePix = String(pE.chavePix).trim();
      lE.valor = r2(vE);
      if(jE){ lE.chave = jE.chave; lE.mes = jE.mes; lE.limite = jE.limite; delete lE.deChave; }
      if(pE.fixaData!==undefined){ if(pE.fixaData) lE.fixaData = true; else delete lE.fixaData; }   // Pix preso à data escolhida: não quita outra data do mês (Lucas, 18/12/2026)
      if(pE.arqKey){ lE.arqKey = pE.arqKey; lE.arqNome = pE.arqNome||""; lE.arqTipo = pE.arqTipo||""; lE.arqData = hojeIso(); if(lE.aguardaComp) lE.aguardaComp = false; }
      (lE.hist = lE.hist||[]).push({em:hojeIso(), por:a.por||"", antes:antesE});
      return ok("Pagamento alterado — "+brl(lE.valor)+" para "+lE.revendedora);
    }
    // REVISÃO DO LUCAS (Marcus, 06/12/2026): só marca que o Financeiro olhou o registro sinalizado em vermelho. Não cria abatimento, não muda valor nem a situação financeira
    case "lanc_rev": { var lV = a.mq ? passadaAlvo(pf, a).p : pf.lancamentos.find(function(x){ return x.id===a.id; }); var cR = a.mq ? "revisao" : "rev"; if(!lV || !lV[cR] || typeof lV[cR]!=="object") return recusa("Registro sem revisão pendente.");
      lV[cR] = Object.assign({}, lV[cR], {ok:!lV[cR].ok, okPor:a.por||"", okEm:hojeIso()}); if(!a.mq) (lV.hist = lV.hist||[]).push({em:hojeIso(), por:a.por||"", antes:lV[cR].ok ? "Revisado pelo Financeiro: "+(REV_MOTIVOS[lV[cR].motivo]||"revisão") : "Revisão reaberta"});
      return ok(lV[cR].ok ? "Marcado como revisado" : "Revisão reaberta"); }
    case "lanc_conferido": { var l2 = pf.lancamentos.find(function(x){ return x.id===a.id; }); if(!l2) return recusa("Pagamento não encontrado.");
      var novo = (a.conferido===undefined) ? !l2.conferido : !!a.conferido;
      if(novo===!!l2.conferido) return recusa("");   // 08/12/2026: nunca confere duas vezes o mesmo pagamento
      l2.conferido = novo; l2.conferidoEm = novo ? (a.em||hojeIso()) : "";
      (l2.hist = l2.hist||[]).push({em:hojeIso(), por:a.por||"", antes:novo ? "Conferido · "+brl(l2.valor) : "Conferência desfeita · "+brl(l2.valor)});   // histórico da conferência (08/12/2026)
      return ok(novo ? "Pagamento conferido — "+brl(l2.valor)+" · "+(l2.revendedora||"") : "Conferência desfeita — voltou para Aguardando"); }
    case "token_acerto": { tokenAcerto(pf, a.chave); return ok("Link gerado"); }

    // ---- CONTROLE POR PEDIDO (19/11/2026) ----
    case "forn_por_pedido": {   // liga/desliga por fornecedor; desligar NÃO apaga vínculos nem histórico
      var fP = F(a.id); if(!fP) return recusa("Fornecedor não encontrado."); var liga = !!a.ativo; if(!!fP.porPedido===liga) return recusa("");
      fP.porPedido = liga; (fP.porPedidoHist = fP.porPedidoHist||[]).push({em:hojeIso(), por:a.por||"", ativo:liga});
      return ok(liga ? "Identificação por pedido ativada para "+fP.nome : "Identificação por pedido desativada para "+fP.nome+" (os vínculos ficam guardados)");
    }
    case "lanc_pedidos": {   // identifica ou corrige para quais pedidos foi o dinheiro de um pagamento já lançado. Não confere e não muda valor
      var lP = pf.lancamentos.find(function(x){ return x.id===a.id; }); if(!lP) return recusa("Pagamento não encontrado.");
      if(!porPedidoAtivo(pf, lP.fornId)) return recusa("Este fornecedor não usa a identificação por pedido.");
      var alP = lerAlocs(pf, lP.fornId, lP.valor, a.alocs||[], lP.id); if(alP.erro) return recusa(alP.erro);
      var antesP = textoAlocs(pf, lP.alocs), depoisP = textoAlocs(pf, alP.alocs); if(antesP===depoisP) return recusa("");
      if(alP.alocs.length) lP.alocs = alP.alocs; else delete lP.alocs;
      (lP.pedHist = lP.pedHist||[]).push({em:hojeIso(), por:a.por||"", antes:antesP, depois:depoisP});
      return ok("Pagamento de "+brl(lP.valor)+": "+depoisP+(alP.resto>0.005 ? " · "+brl(alP.resto)+" sem identificação de pedido" : ""));
    }
    case "lanc_pedidos_lote": {   // confirma a sugestão de divisão: vários pagamentos de uma vez; se um não passar, NADA é gravado
      var itL = a.itens||[]; if(!itL.length) return recusa("Escolha pelo menos um pagamento.");
      for(var iL = 0; iL<itL.length; iL++){
        var lL = pf.lancamentos.find(function(x){ return x.id===itL[iL].id; }); if(!lL) return recusa("Pagamento não encontrado.");
        if(!porPedidoAtivo(pf, lL.fornId)) return recusa("Este fornecedor não usa a identificação por pedido.");
        var alL2 = lerAlocs(pf, lL.fornId, lL.valor, itL[iL].alocs||[], lL.id); if(alL2.erro) return recusa("Pix de "+brl(lL.valor)+" ("+(lL.revendedora||"")+"): "+alL2.erro+" Nada foi gravado.");
        var antL = textoAlocs(pf, lL.alocs), depL = textoAlocs(pf, alL2.alocs); if(antL===depL) continue;
        if(alL2.alocs.length) lL.alocs = alL2.alocs; else delete lL.alocs;
        (lL.pedHist = lL.pedHist||[]).push({em:hojeIso(), por:a.por||"", antes:antL, depois:depL, sugestao:true});
      }
      return ok(itL.length+" pagamento(s) identificado(s) pela sugestão confirmada");
    }
    case "ajuste_pedido": {   // desconto da maquininha de uma data: do pedido X ou do acerto geral. Só identifica (não abate de novo)
      var jA = janelaPorChave(pf, a.chave); if(!jA) return recusa("Data não encontrada."); if(!porPedidoAtivo(pf, jA.fornId)) return recusa("Este fornecedor não usa a identificação por pedido.");
      if(!(mqAplicado(pf, a.chave)>0.005)) return recusa("Esta data não tem desconto para identificar.");
      var pidA = a.pedidoId==null || a.pedidoId==="" || a.pedidoId==="geral" ? "geral" : parseInt(a.pedidoId);
      if(pidA!=="geral" && !jA.itens.some(function(l){ return l.pd.id===pidA; })) return recusa("Escolha um pedido deste acerto.");
      pf.ajustesPed = pf.ajustesPed||{}; pf.ajustesPed["mq|"+a.chave] = {pedidoId:pidA, por:a.por||"", em:hojeIso()};
      return ok(pidA==="geral" ? "Desconto marcado como do acerto geral" : "Desconto identificado no pedido");
    }
    case "pedido_info": {   // dados do pedido para o controle por pedido: descrição, condições, observações e vínculo com a compra. NÃO mexe em valores
      var pI = ped(a.id); if(!pI) return recusa("Pedido não encontrado.");
      ["descricao","condicoes","obs"].forEach(function(k){ if(a[k]!==undefined){ var t = String(a[k]||"").trim(); if(t) pI[k] = t; else delete pI[k]; } });
      if(a.compraId!==undefined){ if(a.compraId==null || a.compraId==="") delete pI.compraId; else pI.compraId = a.compraId; }
      return ok("Dados do pedido "+pI.numero+" salvos");
    }
    case "link_pedidos": {   // link só dos pedidos escolhidos (somente leitura)
      var fL = F(a.fornId); if(!fL || !fL.porPedido) return recusa("Este fornecedor não usa a identificação por pedido.");
      var idsL = (a.pedidos||[]).map(Number).filter(function(id){ var p = ped(id); return p && p.fornId===fL.id && !p.ajusteChave && !p.auto; });
      if(!idsL.length) return recusa("Escolha pelo menos um pedido.");
      tokenPedidos(pf, fL.id, idsL, a.por, !!a.boleto, a.token); return ok("Link dos pedidos gerado");
    }

    // ---- fornecedor (salvarFornecedor / excluirFornecedor / addFornRapido)
    case "forn_add": {
      var nome = String(a.nome||"").trim(); if(!nome) return recusa("Informe o nome do fornecedor.");
      if(a.rapido && pf.fornecedores.some(function(f){ return f.nome.toLowerCase()===nome.toLowerCase(); })) return recusa("Já existe um fornecedor com esse nome.");
      var cic = a.ciclo ? {periodicidade:a.ciclo.periodicidade||"custom", cortes:limpaCortes(a.ciclo.cortes).length ? limpaCortes(a.ciclo.cortes) : [31], prazoDias:parseInt(a.ciclo.prazoDias)||0} : {periodicidade:"mensal", cortes:[31], prazoDias:0};
      var ePrest = a.tipo==="prestador";
      var novoF = {id:pf.seq.F++, nome:nome, tipo:ePrest ? "prestador" : "fornecedor", cat:a.cat||(ePrest ? "Outros" : "Fornecedor de peças"), cnpj:a.cnpj||"", formas:Object.keys(FORMAS), ciclo:cic};
      if(ePrest) novoF.vinculo = a.vinculo||"externo";
      if(a.identidade) novoF.identidade = String(a.identidade);   // 15/12/2026: negociação nova de quem já tem cadastro (Central de cadastros)
      pf.fornecedores.push(novoF); return ok(a.rapido ? "Fornecedor "+nome+" cadastrado · ciclo mensal (ajuste na aba Fornecedores)" : (ePrest ? "Prestador cadastrado" : "Fornecedor cadastrado"));
    }
    case "forn_set": {
      var f1 = F(a.id); if(!f1) return recusa("Fornecedor não encontrado.");
      var p1 = a.patch||{};
      if(p1.nome!==undefined){ p1.nome = String(p1.nome).trim(); if(!p1.nome) return recusa("Informe o nome do fornecedor."); }
      if(p1.ciclo){ p1.ciclo = {periodicidade:p1.ciclo.periodicidade||"custom", cortes:limpaCortes(p1.ciclo.cortes).length ? limpaCortes(p1.ciclo.cortes) : [31], prazoDias:parseInt(p1.ciclo.prazoDias)||0}; }
      Object.assign(f1, p1);
      var nRel = p1.ciclo ? religarLancamentos(pf, f1.id) : 0;
      return ok("Fornecedor atualizado"+(nRel ? " · "+nRel+" Pix passaram para as datas novas" : ""));
    }
    case "forn_del": {
      var f2 = F(a.id); if(!f2) return recusa("Fornecedor não encontrado.");
      if(pf.pedidos.some(function(p){ return p.fornId===a.id; })) return recusa("Este fornecedor tem pedidos lançados. Exclua os pedidos primeiro.");
      if(a.id===pf.mqFornId) return recusa("Este fornecedor recebe o desconto da maquininha. Troque a conta da maquininha antes de excluir.");   // trava a mais (o HTML deixava excluir)
      pf.fornecedores = pf.fornecedores.filter(function(f){ return f.id!==a.id; });
      pf.pagamentos = pf.pagamentos.filter(function(p){ return p.fornId!==a.id; });
      return ok("Fornecedor excluído");
    }

    // ---- pedido (salvarPedido / excluirPedido) e parcela (salvarParcela / togglePago)
    case "pedido_add": {
      var tipo = a.nfTipo||"misto", tot = num(a.total), c = num(a.comNF), s2 = num(a.semNF);
      if(tipo==="com"){ c = tot; s2 = 0; } else if(tipo==="sem"){ c = 0; s2 = tot; }
      if(tot<=0) return recusa("Informe o valor total do pedido.");
      if(Math.abs(tot-(c+s2))>0.005) return recusa('A soma de "com NF" + "sem NF" precisa fechar com o valor total do pedido.');
      var fid2 = parseInt(a.fornId); if(!F(fid2)) return recusa("Escolha o fornecedor.");
      if(!a.data || !DATA_OK.test(a.data)) return recusa("Informe a data do pedido.");
      if(fid2===PT_FORN && ptMesTem(pf, a.data.slice(0,7))) return recusa(ptMsgRepetido(a.data));
      var ePrest2 = ehPrestador(F(fid2)), pixMin = num(a.pixMin);
      // 19/11/2026 (Lucas): a "Negociação do prestador" (data limite e Pix mínimo) saiu da janela do pedido; não é mais obrigatória
      var todas = expandirParcelas(a.linhas);
      if(todas.some(function(p){ return !FORMAS[p.forma] || !DATA_OK.test(p.venc); })) return recusa("Há parcela com forma de pagamento ou data inválida.");
      var pCom = c>0.005 ? todas.filter(function(p){ return FORMAS[p.forma].nf==="com"; }) : [], pSem = s2>0.005 ? todas.filter(function(p){ return FORMAS[p.forma].nf==="sem"; }) : [];
      var aCom = soma(pCom, function(p){ return p.valor; }), aSem = soma(pSem, function(p){ return p.valor; }), avisos = [];
      if(c>0.005 && Math.abs(c-aCom)>0.005) avisos.push("Com NF: alocado "+brl(aCom)+" de "+brl(c));
      if(s2>0.005 && Math.abs(s2-aSem)>0.005) avisos.push("Sem NF: alocado "+brl(aSem)+" de "+brl(s2));
      if(avisos.length && !a.forcar) return recusa("As parcelas não fecham com a divisão do pedido: "+avisos.join(" · ")+". Salvar mesmo assim?", true);
      var num1 = a.numero||"---", parcelas = pCom.concat(pSem).sort(function(x,y){ return x.venc.localeCompare(y.venc); });
      if(a.semNota && c>0.005) return recusa("Pedido \"Sem nota\" não pode ter valor com nota.");   // opção "Sem nota" da janela Lançar pedido (25/11/2026)
      var novoPd = {id:pf.seq.P++, fornId:fid2, numero:num1, ref:String(a.ref||"").trim(), fornBruto:String(a.fornBruto||"").trim(), notaForn:String(a.notaForn||"").trim(), nfArq:a.nfArq || null, cpcId:String(a.cpcId||""), data:a.data, total:tot, nfTipo:tipo, comNF:c, semNF:s2, cnpj: c<=0.005 ? "Sem NF" : (a.cnpj||""), nfNum: c<=0.005 ? "" : String(a.nfNum||"").trim(), parcelas:parcelas};
      if(a.descricao) novoPd.descricao = String(a.descricao).trim();
      if(a.semNota){ novoPd.semNota = true; novoPd.nfArq = null; }
      if(ePrest2){ if(a.limite && DATA_OK.test(a.limite)) novoPd.limite = a.limite; if(pixMin>0) novoPd.pixMin = pixMin; }
      // Teto mensal (chamado do Lucas, 09/11/2026): passar do teto NÃO retém mais o pedido. Ele entra direto nos totais e só aparece um AVISO (avisoLimite).
      var impLim = a.semLimite ? [] : impactoPedido(pf, novoPd);
      if(impLim.length) novoPd.avisoLimite = motivoImpacto(impLim);
      pf.pedidos.push(novoPd); invalidar(pf);
      parcelas.forEach(function(p){ if(p.status==="Pago"){ logPagamento(pf, novoPd, p, FORMAS[p.forma], p.conta); if(FORMAS[p.forma].nf==="sem") lancarBaixaAuto(pf, novoPd, p); } });
      return ok("Pedido lançado — "+brl(tot)+" e "+parcelas.length+" parcela(s) em "+F(fid2).nome+(impLim.length ? ". Aviso: "+novoPd.avisoLimite : ""));
    }
    case "pedido_editar": {   // chamado do Lucas, 09/11/2026: editar o pedido depois de lançado. Parcela paga fica travada (estornar a baixa antes); fica o histórico do que mudou.
      var pe = ped(a.id); if(!pe) return recusa("Pedido não encontrado.");
      var tipoE = a.nfTipo||"misto", totE = num(a.total), cE = num(a.comNF), sE = num(a.semNF);
      if(tipoE==="com"){ cE = totE; sE = 0; } else if(tipoE==="sem"){ cE = 0; sE = totE; }
      if(totE<=0) return recusa("Informe o valor total do pedido.");
      if(Math.abs(totE-(cE+sE))>0.005) return recusa('A soma de "com NF" + "sem NF" precisa fechar com o valor total do pedido.');
      var fidE = parseInt(a.fornId); if(!F(fidE)) return recusa("Escolha o fornecedor.");
      if(!a.data || !DATA_OK.test(a.data)) return recusa("Informe a data do pedido.");
      if(fidE===PT_FORN && ptMesTem(pf, a.data.slice(0,7), pe)) return recusa(ptMsgRepetido(a.data));
      var pagasE = pe.parcelas.filter(function(p){ return p.status==="Pago"; });
      if(fidE!==pe.fornId && pagasE.length) return recusa("Este pedido já tem parcela paga: não dá para trocar o fornecedor. Estorne as baixas antes.");
      var ePrestE = ehPrestador(F(fidE));
      var todasE = expandirParcelas(a.linhas);
      if(todasE.some(function(p){ return !FORMAS[p.forma] || !DATA_OK.test(p.venc); })) return recusa("Há parcela com forma de pagamento ou data inválida.");
      var sobraE = todasE.slice(), mantidas = [];
      for(var ip=0; ip<pagasE.length; ip++){
        var pg = pagasE[ip], ix = sobraE.findIndex(function(x){ return x.status==="Pago" && x.forma===pg.forma && x.venc===pg.venc && Math.abs(x.valor-pg.valor)<0.005 && (x.conta||"—")===(pg.conta||"—"); });
        if(ix<0) return recusa("A parcela paga de "+pg.venc.slice(8, 10)+"/"+pg.venc.slice(5, 7)+" ("+brl(pg.valor)+") não pode ser alterada nem removida. Estorne a baixa dela antes de editar.");
        sobraE.splice(ix, 1); mantidas.push(pg);
      }
      if(sobraE.some(function(x){ return x.status==="Pago"; })) return recusa('Para marcar uma parcela como paga use "Dar baixa" no detalhe do pedido.');
      var novasE = sobraE.map(function(x){ return Object.assign({}, x, {status:"Pendente"}); });
      var todasParc = mantidas.concat(novasE).sort(function(x, y){ return x.venc.localeCompare(y.venc); });
      var pComE = cE>0.005 ? todasParc.filter(function(p){ return FORMAS[p.forma].nf==="com"; }) : [], pSemE = sE>0.005 ? todasParc.filter(function(p){ return FORMAS[p.forma].nf==="sem"; }) : [];
      var aComE = soma(pComE, function(p){ return p.valor; }), aSemE = soma(pSemE, function(p){ return p.valor; }), avisosE = [];
      if(cE>0.005 && Math.abs(cE-aComE)>0.005) avisosE.push("Com NF: alocado "+brl(aComE)+" de "+brl(cE));
      if(sE>0.005 && Math.abs(sE-aSemE)>0.005) avisosE.push("Sem NF: alocado "+brl(aSemE)+" de "+brl(sE));
      if(avisosE.length && !a.forcar) return recusa("As parcelas não fecham com a divisão do pedido: "+avisosE.join(" · ")+". Salvar mesmo assim?", true);
      var mud = [];
      if(fidE!==pe.fornId) mud.push("fornecedor: "+((F(pe.fornId)||{}).nome||"—")+" → "+F(fidE).nome);
      if((a.numero||"s/nº")!==pe.numero) mud.push("número: "+pe.numero+" → "+(a.numero||"s/nº"));
      if(a.data!==pe.data) mud.push("data: "+pe.data.split("-").reverse().join("/")+" → "+a.data.split("-").reverse().join("/"));
      if(Math.abs(totE-pe.total)>0.005) mud.push("valor: "+brl(pe.total)+" → "+brl(totE));
      if(Math.abs(cE-pe.comNF)>0.005 || Math.abs(sE-pe.semNF)>0.005) mud.push("divisão com/sem NF: "+brl(pe.comNF)+" / "+brl(pe.semNF)+" → "+brl(cE)+" / "+brl(sE));
      if(String(a.descricao||"").trim()!==String(pe.descricao||"")) mud.push("descrição");
      if(String(a.nfNum||"")!==String(pe.nfNum||"")) mud.push("nota fiscal");
      var antesP = JSON.stringify(pe.parcelas.map(function(p){ return [p.forma, p.venc, p.valor, p.conta||"", p.status]; })), depoisP = JSON.stringify(todasParc.map(function(p){ return [p.forma, p.venc, p.valor, p.conta||"", p.status]; }));
      if(antesP!==depoisP) mud.push("parcelas: "+pe.parcelas.length+" → "+todasParc.length);
      if(!mud.length) return ok("Nada mudou no pedido.");
      pe.fornId = fidE; pe.numero = a.numero||"---"; if(a.ref!==undefined) pe.ref = String(a.ref||"").trim(); if(a.fornBruto!==undefined) pe.fornBruto = String(a.fornBruto||"").trim(); if(a.notaForn!==undefined) pe.notaForn = String(a.notaForn||"").trim(); if(a.nfArq!==undefined) pe.nfArq = a.nfArq || null; if(a.cpcId!==undefined) pe.cpcId = String(a.cpcId||""); pe.data = a.data; pe.total = totE; pe.nfTipo = tipoE; pe.comNF = cE; pe.semNF = sE;
      pe.cnpj = cE<=0.005 ? "Sem NF" : (a.cnpj||pe.cnpj||""); pe.nfNum = cE<=0.005 ? "" : String(a.nfNum||"").trim();
      if(a.semNota!==undefined){ if(a.semNota && cE<=0.005){ pe.semNota = true; pe.nfArq = null; } else delete pe.semNota; }   // "Sem nota" (25/11/2026): marca própria; o arquivo da nota sai do pedido (não é apagado do sistema)
      if(a.descricao) pe.descricao = String(a.descricao).trim(); else delete pe.descricao;
      if(!ePrestE){ delete pe.limite; delete pe.pixMin; }   // prestador: a data limite e o Pix mínimo antigos ficam como estão (19/11/2026)
      pe.parcelas = todasParc;
      var impE = a.semLimite ? [] : impactoPedido(pf, pe); if(impE.length) pe.avisoLimite = motivoImpacto(impE); else delete pe.avisoLimite;
      pe.historico = (pe.historico||[]).concat([{em:new Date().toISOString().slice(0, 16).replace("T", " "), por:a.por||"", mudou:mud.join(" · ")}]);
      invalidar(pf);
      return ok("Pedido atualizado — "+mud.join(" · "));
    }
    case "pedido_set": {
      var pd1 = ped(a.id); if(!pd1) return recusa("Pedido não encontrado.");
      var q = a.patch||{}; if(q.fornId!==undefined && q.fornId!==pd1.fornId) return recusa("Não dá para trocar o fornecedor de um pedido. Exclua e lance de novo.");
      var t2 = q.total!==undefined ? num(q.total) : pd1.total, c2 = q.comNF!==undefined ? num(q.comNF) : pd1.comNF, s3 = q.semNF!==undefined ? num(q.semNF) : pd1.semNF;
      if(t2<=0) return recusa("Informe o valor total do pedido.");
      if(Math.abs(t2-(c2+s3))>0.005) return recusa('A soma de "com NF" + "sem NF" precisa fechar com o valor total do pedido.');
      if(q.data!==undefined && !DATA_OK.test(q.data)) return recusa("Informe a data do pedido.");
      if(q.data!==undefined && pd1.fornId===PT_FORN && ptMesTem(pf, q.data.slice(0,7), pd1)) return recusa(ptMsgRepetido(q.data));
      ["numero","data","cnpj","nfNum","nfTipo","obs","descricao","limite","pixMin"].forEach(function(k){ if(q[k]!==undefined) pd1[k] = q[k]; });
      pd1.total = t2; pd1.comNF = c2; pd1.semNF = s3; return ok("Pedido atualizado");
    }
    case "pedido_aprovar": { var pda = ped(a.id); if(!pda) return recusa("Pedido não encontrado."); if(!temAutorizacao("pf_limite_aprova", s.usuario)) return recusa("Só quem tem a autorização de aprovar o limite pode aprovar."); pda.aprov = "aprovado"; pda.aprovPor = a.por||""; pda.aprovEm = hojeIso(); return ok("Pedido aprovado e lançado — "+brl(pda.total)); }
    case "limite_set": { if(!temAutorizacao("pf_limite_aprova", s.usuario)) return recusa("Só quem tem a autorização de aprovar o limite pode mudar o limite."); var lim = pf.limite = pf.limite || {}, pa = a.patch||{}; if(pa.teto!==undefined) lim.teto = num(pa.teto); if(pa.cat) lim.cat = Object.assign({}, lim.cat||{}, pa.cat); if(pa.classe) lim.classe = Object.assign({}, lim.classe||{}, pa.classe); return ok("Limite salvo"); }
    case "pedido_del": { if(!ped(a.id)) return recusa("Pedido não encontrado."); pf.pedidos = pf.pedidos.filter(function(p){ return p.id!==a.id; }); return ok("Pedido excluído — conta recalculada"); }
    // RECONHECIMENTO DA PRODUÇÃO CASA (Marcus, 20/12/2026): cada entrega lançada entra UMA vez na obrigação da pessoa no ciclo. Cria o pedido do ciclo na primeira entrega e acrescenta uma parcela nas seguintes (nunca um pedido por dia).
    // Idempotente: a origem de cada entrega (casa|pessoa|dia) fica gravada na parcela; origem já gravada em qualquer pedido do fornecedor não entra de novo (duas execuções ao mesmo tempo acrescentam zero na segunda).
    case "prod_casa_reconhecer": {
      var fidC = parseInt(a.fornId), fC = F(fidC); if(!fC) return recusa("Fornecedor não encontrado.");
      if(!/^\d{4}-\d{2}$/.test(a.ciclo||"") || !DATA_OK.test(a.venc||"")) return recusa("Ciclo ou vencimento inválido.");
      var jaOrig = {}; pf.pedidos.forEach(function(pdz){ if(pdz.fornId!==fidC) return; (pdz.parcelas||[]).forEach(function(pz){ (pz.orig||[]).forEach(function(o){ jaOrig[o.k] = 1; }); }); });
      var novasO = (a.origens||[]).filter(function(o){ return o && o.k && num(o.valor)>0.004 && !jaOrig[o.k]; }), vistoO = {}; novasO = novasO.filter(function(o){ if(vistoO[o.k]) return false; vistoO[o.k] = 1; return true; });
      if(!novasO.length) return recusa("");
      // 20/12/2026 (revisão): a entrega pertence ao ciclo da SUA data (regra do dia 21). (1) Complemento de quantidade ("origem+n") de uma entrega já gravada entra no MESMO pedido dela,
      // mesmo que uma tela antiga a tenha gravado em outro ciclo: a entrega nunca fica dividida em dois vencimentos. (2) Entrega nova com data de outro ciclo é recusada com o motivo.
      var pedDaOrig = {}; pf.pedidos.forEach(function(pdz){ if(pdz.fornId!==fidC || !pdz.prodCasa) return; (pdz.parcelas||[]).forEach(function(pz){ (pz.orig||[]).forEach(function(o){ if(!pedDaOrig[o.k]) pedDaOrig[o.k] = pdz; }); }); });
      var compl = [], foraC = ""; novasO = novasO.filter(function(o){ var b = String(o.k).split("+")[0], pb = b!==o.k ? pedDaOrig[b] : null;
        if(pb && pb.prodCasa.ciclo!==a.ciclo){ compl.push({o:o, pd:pb}); return false; }
        var cz = !pb && DATA_OK.test(o.dia||"") ? cicloMensal(o.dia) : null; if(cz && cz.mes!==a.ciclo && !foraC) foraC = "Entrega de "+String(o.dia).split("-").reverse().join("/")+" pertence ao ciclo "+cz.mes.slice(5)+"/"+cz.mes.slice(0, 4)+", não ao "+a.ciclo.slice(5)+"/"+a.ciclo.slice(0, 4)+". Atualize a tela.";
        return true; });
      if(foraC) return recusa(foraC);
      var totCompl = 0; compl.forEach(function(x){ var vz = r2(num(x.o.valor)), vn = x.pd.prodCasa.vencimento || x.pd.limite; totCompl = r2(totCompl+vz);
        x.pd.parcelas.push({forma:"pix_revendedora", venc:vn, valor:vz, conta:"Pix revendedora", status:"Pendente", orig:[{k:x.o.k, dia:x.o.dia||"", qtd:num(x.o.qtd), valor:vz}]}); x.pd.total = r2(x.pd.total+vz); x.pd.semNF = r2(num(x.pd.semNF)+vz); x.pd.pixMin = x.pd.total; });
      if(!novasO.length) return ok("Produção Casa reconhecida — "+brl(totCompl)+" em "+fC.nome);
      var totC = r2(soma(novasO, function(o){ return num(o.valor); })), pdC = pf.pedidos.filter(function(pdz){ return pdz.fornId===fidC && pdz.prodCasa && pdz.prodCasa.ciclo===a.ciclo; }).sort(function(x, y){ return x.id-y.id; })[0];
      var parcC = {forma:"pix_revendedora", venc:a.venc, valor:totC, conta:"Pix revendedora", status:"Pendente", orig:novasO.map(function(o){ return {k:o.k, dia:o.dia||"", qtd:num(o.qtd), valor:r2(num(o.valor))}; })};
      if(pdC){ pdC.parcelas.push(parcC); pdC.total = r2(pdC.total+totC); pdC.semNF = r2(num(pdC.semNF)+totC); pdC.pixMin = pdC.total; pdC.limite = pdC.limite && pdC.limite>a.venc ? pdC.limite : a.venc; }
      else { pf.pedidos.push({id:pf.seq.P++, fornId:fidC, numero:"Produção externa · "+(a.pessoa||fC.nome)+" · ciclo "+a.ciclo.slice(5)+"/"+a.ciclo.slice(0, 4), ref:"", fornBruto:"", notaForn:"", nfArq:null, cpcId:"", data:a.data||hojeIso(), total:totC, nfTipo:"sem", comNF:0, semNF:totC, cnpj:"Sem NF", nfNum:"", parcelas:[parcC], limite:a.venc, pixMin:totC,
        descricao:"Produção Casa · reconhecida pelas entregas lançadas na Produção (uma parcela por reconhecimento)", prodCasa:{ciclo:a.ciclo, pessoaId:a.pessoaId||"", pessoa:a.pessoa||fC.nome, vencimento:a.venc, criadoPor:a.por||""}}); }
      return ok("Produção Casa reconhecida — "+brl(totC)+" em "+fC.nome); }
    // AJUSTE DA PRODUÇÃO CASA (29/12/2026; domain/producao-reconciliar.js decide quando cabe): a entrega já reconhecida diminuiu ou foi cancelada na Produção. O registro original NÃO é apagado:
    // entra uma origem NEGATIVA ("<origem>+n", ajuste:true) na parcela ainda aberta do mesmo pedido, e o pedido guarda o histórico (antes, depois, motivo, quem, quando) em prodCasa.ajustes.
    // Idempotente e seguro com duas execuções: a chave do ajuste entra uma vez só e o valor reconhecido hoje tem de ser o `antes` que a conta leu; parcela paga nunca é mexida (recusa e fica pendente).
    case "prod_casa_ajustar": {
      var fidA = parseInt(a.fornId), fA = F(fidA), baseA = String(a.origem||""), kA = String(a.k||""), vA = r2(num(a.valor)), qA = num(a.qtd);
      if(!fA || !baseA || kA.indexOf(baseA+"+")!==0 || !(vA<-0.004)) return recusa("Ajuste da Produção Casa inválido.");
      var regA = 0, jaA = false, pdA = null, pzA = null;
      pf.pedidos.forEach(function(pdz){ if(pdz.fornId!==fidA || !pdz.prodCasa) return; (pdz.parcelas||[]).forEach(function(pz){ (pz.orig||[]).forEach(function(o){
        if(o.k===kA) jaA = true; if(o.k!==baseA && String(o.k).indexOf(baseA+"+")!==0) return; regA = r2(regA+num(o.valor)); if(o.k===baseA){ pdA = pdz; pzA = pz; } }); }); });
      if(jaA || !pdA || Math.abs(regA-r2(num(a.antes && a.antes.valor)))>0.005) return recusa("");   // já aplicado, ou o estado mudou depois da leitura: a conta é refeita na próxima execução
      var alvoA = [pzA].concat(pdA.parcelas).filter(function(pz){ return pz.status!=="Pago" && (pz.orig||[]).length && r2(num(pz.valor)+vA)>-0.005; })[0];
      if(!alvoA) return recusa("Entrega já paga: o ajuste fica pendente para decisão.");
      alvoA.valor = r2(num(alvoA.valor)+vA); alvoA.orig.push({k:kA, dia:a.dia||"", qtd:qA, valor:vA, ajuste:true});
      pdA.total = r2(pdA.total+vA); pdA.semNF = r2(num(pdA.semNF)+vA); pdA.pixMin = pdA.total;
      (pdA.prodCasa.ajustes = pdA.prodCasa.ajustes||[]).push({k:kA, origem:baseA, dia:a.dia||"", antes:a.antes||null, depois:a.depois||null, motivo:String(a.motivo||""), em:a.data||hojeIso(), por:a.por||""});
      return ok("Produção Casa ajustada — "+brl(vA)+" em "+fA.nome); }
    case "parcela_add": {
      var pd2 = ped(a.pedId); if(!pd2) return recusa("Pedido não encontrado.");
      var forma = a.forma, Fm = FORMAS[forma]; if(!Fm) return recusa("Escolha a forma de pagamento.");
      if(formasDoPedido(pd2).indexOf(forma)<0) return recusa("Este pedido não tem parte "+NF_LABEL[Fm.nf].toLowerCase()+".");
      var vv = num(a.valor); if(!(vv>0)) return recusa("Informe o valor da parcela.");
      if(!a.venc || !DATA_OK.test(a.venc)) return recusa("Informe o vencimento.");
      var qtd = forma==="cartao" ? (parseInt(a.qtd)||1) : 1, sp = saldoParcela(pf, a.pedId, forma, vv, qtd);
      if(sp.val-(sp.alvo-sp.usado)>0.005 && !a.forcar) return recusa("O valor ultrapassa a parte "+NF_LABEL[Fm.nf].toLowerCase()+" deste pedido (saldo de "+brl(sp.alvo-sp.usado)+"). Lançar mesmo assim?", true);
      var st = a.status||"Pendente", novas = [];
      for(var i=0; i<qtd; i++){
        var ct = (a.conta||"—")+(qtd>1 ? " · "+(i+1)+"/"+qtd : ""), np = {forma:forma, venc:addMeses(a.venc, i), valor:vv, conta:ct, status:st};
        pd2.parcelas.push(np); novas.push(np);
      }
      invalidar(pf);
      novas.forEach(function(np){ if(st==="Pago"){ logPagamento(pf, pd2, np, Fm, np.conta); if(Fm.nf==="sem") lancarBaixaAuto(pf, pd2, np); } });
      return ok(qtd>1 ? qtd+" parcelas lançadas" : "Parcela lançada");
    }
    case "parcela_set": {
      var pd3 = ped(a.pedId), pc = pd3 && pd3.parcelas[a.idx]; if(!pc) return recusa("Parcela não encontrada.");
      var pt = a.patch||{};
      if(pt.forma!==undefined && !FORMAS[pt.forma]) return recusa("Forma de pagamento inválida.");
      if(pt.valor!==undefined && !(num(pt.valor)>0)) return recusa("Informe o valor da parcela.");
      if(pt.venc!==undefined && !DATA_OK.test(pt.venc)) return recusa("Informe o vencimento.");
      ["forma","venc","conta"].forEach(function(k){ if(pt[k]!==undefined) pc[k] = pt[k]; });
      if(pt.valor!==undefined) pc.valor = num(pt.valor);
      if(pt.arq!==undefined) pc.arq = pt.arq || null;   // boleto anexado à parcela (21/11/2026)
      return ok("Parcela atualizada");
    }
    case "parcela_del": {
      var pd4 = ped(a.pedId); if(!pd4 || !pd4.parcelas[a.idx]) return recusa("Parcela não encontrada.");
      pd4.parcelas.splice(a.idx, 1); return ok("Parcela excluída");
    }
    case "parcela_baixa": {   // togglePago: 'Dar baixa' / 'Estornar'. Sem NF vira lançamento automático; com NF é só registro
      var pd5 = ped(a.pedId), pc5 = pd5 && pd5.parcelas[a.idx]; if(!pc5) return recusa("Parcela não encontrada.");
      var F5 = FORMAS[pc5.forma];
      if(F5.nf==="com") return recusa("Parcela com NF é apenas registro — não tem controle de baixa");
      if(pc5.status==="Pago"){
        if(!estornarBaixaAuto(pf, pd5, pc5)) return recusa("Esta parcela foi paga por Pix lançado. Estorne o Pix na tela de Conferência de pagamentos.");
        return ok("Parcela estornada — "+brl(pc5.valor)+" devolvido ao saldo");
      }
      if(!lancarBaixaAuto(pf, pd5, pc5)) return recusa("Não achei a data de pagamento desta parcela.");
      logPagamento(pf, pd5, pc5, F5, pc5.conta||"—");
      return ok("Baixa lançada — "+brl(pc5.valor)+" em "+((F(pd5.fornId)||{}).nome||""));
    }

    // ---- datas limite do mês (salvarAcerto / acertoVoltarPadrao)
    case "acerto_set": {
      var bl = (a.blocos||[]).filter(function(b){ return b.fim && b.limite; }).map(function(b){ return {fim:b.fim, limite:b.limite}; }).sort(function(x,y){ return x.fim.localeCompare(y.fim); });
      if(!bl.length) return recusa("Defina ao menos uma data limite.");
      if(!F(a.fornId) || !a.mes) return recusa("Escolha o fornecedor e o mês.");
      if(bl.some(function(b){ return b.fim.slice(0,7)!==a.mes; }) && !a.forcar) return recusa("Há data(s) de fechamento fora de "+mesLabel(a.mes+"-01")+". Salvar assim mesmo?", true);
      pf.acertos[a.fornId+"|"+a.mes] = bl;
      religarLancamentos(pf, a.fornId);   // Pix das datas antigas passam para as novas (19/11/2026)
      return ok(bl.length===1 ? "Data limite definida — pagamento único no mês" : bl.length+" datas limite definidas para o mês");
    }
    case "acerto_reset": { delete pf.acertos[a.fornId+"|"+a.mes]; religarLancamentos(pf, a.fornId); return ok("Mês voltou ao ciclo do cadastro — "+cicloLabel(F(a.fornId))); }

    // ---- maquininha (salvarPassada / excluirPassada / salvarFechamento / limparFechamento / salvarDist / voltarAuto / salvarBaixa / estornarBaixa / setMqForn)
    case "mq_passada_add": case "mq_passada_set": {
      var edit = a.op==="mq_passada_set", alE = edit ? passadaAlvo(pf, a) : null, atual = alE && alE.p;   // 22/12/2026: há passadas antigas com o mesmo número; quem sabe a origem manda junto. 23/12/2026: a tela manda também a data e o valor (ref)
      if(edit && !atual) return recusa(alE.erro);
      var src = Object.assign({}, atual||{}, edit ? (a.patch||{}) : a);
      var dados = {data:src.data, rev:String(src.rev||"").trim(), valor:num(src.valor), band:src.band||"MASTERCARD", parc:src.parc||"1x", maq:src.maq||MQ_MAQUINAS[0]};
      if(!dados.data || !DATA_OK.test(dados.data)) return recusa("Informe a data.");
      if(!dados.rev) return recusa("Informe o nome da revendedora.");
      if(!(dados.valor>0)) return recusa("Informe o valor passado.");
      // 29/12/2026: lançamento à mão com a mesma autorização/NSU + adquirente + data é recusado; mesmo comprovante pede confirmação; só nome, valor e data iguais NÃO bloqueia (grava o aviso)
      var cfP = edit ? {} : conferirNovaPassada(pf.mqPassadas, dados, a); if(cfP.recusa) return recusa(cfP.recusa, cfP.confirmar);
      var mes = dados.data.slice(0,7), antes = mqSomaPassadas(pf, mes), mesAnt = edit && atual.data ? atual.data.slice(0,7) : mes, antesAnt = mesAnt!==mes ? mqSomaPassadas(pf, mesAnt) : 0;
      if(edit) Object.assign(atual, dados); else pf.mqPassadas.push(Object.assign({id:proxIdPassada(pf)}, dados, cfP.idf && cfP.idf.length ? {idf:cfP.idf} : {}, cfP.aviso ? {aviso:cfP.aviso} : {}));
      mqSincronizarBruto(pf, mes, antes); if(mesAnt!==mes) mqSincronizarBruto(pf, mesAnt, antesAnt);
      return ok(edit ? "Passada atualizada" : "Passada lançada — "+brl(dados.valor)+" · "+dados.rev+(cfP.aviso ? " · atenção: "+cfP.aviso : ""));
    }
    // reconciliação da maquininha única (29/12/2026, domain/passada-identidade.js): a passada acompanha a linha do acerto; nunca mexe em passada lançada à mão
    case "mq_passada_reconc": {
      var rRec = aplicarReconcPassadas(pf, a, {hoje:hojeIso(), soma:mqSomaPassadas, sincBruto:mqSincronizarBruto});
      return rRec.n ? ok(rRec.msg) : recusa("");
    }
    // REVISÃO DO FINANCEIRO (29/12/2026, domain/revisao-financeira.js): resolver o que as travas de duplicidade seguraram. Permissão, alvo, histórico e desfazer ficam lá
    case "rev_passada_manter": case "rev_passada_manter_desfaz": case "rev_passada_restaurar": case "rev_passada_restaurar_desfaz": case "rev_pix_mesmo": case "rev_pix_outro": case "rev_pix_desfaz": {
      var rRv = aplicarRevisao(pf, s, a, {hoje:hojeIso(), soma:mqSomaPassadas, sincBruto:mqSincronizarBruto, proxId:proxIdPassada, brl:brl});
      return rRv.erro ? recusa(rRv.erro) : ok(rRv.msg);
    }
    case "mq_passada_del": {
      var alD = passadaAlvo(pf, a), pp = alD.p; if(!pp) return recusa(alD.erro);
      var m3 = pp.data.slice(0,7), an = mqSomaPassadas(pf, m3);
      pf.mqPassadas = pf.mqPassadas.filter(function(x){ return x!==pp; }); mqSincronizarBruto(pf, m3, an);   // só ela, nunca as outras com o mesmo número (23/12/2026)
      return ok("Passada excluída");
    }
    case "mq_fech_set": {
      var b2 = num(a.bruto), l3 = parseFloat(a.liquido), n2 = parseInt(a.parcelas);
      if(!a.mes) return recusa("Escolha o mês.");
      if(!l3 || l3<=0) return recusa("Informe o valor líquido informado pelo fornecedor.");
      if(!n2 || n2<1) return recusa("Informe a média de parcelamento (Nx).");
      if(l3-b2>0.005 && !a.forcar) return recusa("O líquido é maior que o valor total passado. Salvar mesmo assim?", true);
      pf.mqFech[a.mes] = {bruto:b2, liquido:l3, parcelas:n2};
      return ok("Retorno salvo — "+brl(l3)+" em "+n2+"x de "+brl(l3/n2));
    }
    case "mq_fech_del": { if(!pf.mqFech[a.mes]) return recusa("Não há retorno nesse mês."); delete pf.mqFech[a.mes]; return ok("Retorno apagado"); }
    case "mq_baixa_add": {
      var vb = parseFloat(a.valor); if(!vb || vb<=0) return recusa("Informe o valor.");
      if(!a.data) return recusa("Informe a data."); if(!a.mes) return recusa("Escolha o mês.");
      var falta = Math.max(0, mqSobra(pf, a.mes));
      if(vb-falta>0.005 && !a.forcar) return recusa("O valor ultrapassa a sobra deste mês ("+brl(falta)+"). Lançar mesmo assim?", true);
      pf.mqBaixas.push({id:pf.seq.mqB++, mes:a.mes, data:a.data, valor:vb, forma:a.forma||"Desconto em conta", conta:String(a.conta||"").trim()||"—", arqNome:a.arqNome||"", arqData:a.arqData||""});
      return ok("Pagamento lançado — "+brl(vb)+(a.arqNome ? " · comprovante anexado" : ""));
    }
    case "mq_baixa_del": { var bx = pf.mqBaixas.find(function(x){ return x.id===a.id; }); if(!bx) return recusa("Lançamento não encontrado.");
      pf.mqBaixas = pf.mqBaixas.filter(function(x){ return x.id!==a.id; }); return ok("Lançamento estornado"); }
    case "mq_dist_set": {
      if(!a.mes) return recusa("Escolha o mês.");
      var ls = (a.linhas||[]).map(function(d){ return {chave:d.chave, valor:num(d.valor)}; }).filter(function(d){ return d.chave && d.valor>0.005; });
      var disp = mqDisponivel(pf, a.mes), tt = soma(ls, function(d){ return d.valor; });
      if(tt-disp>0.005 && !a.forcar) return recusa("A distribuição ("+brl(tt)+") passa do saldo do mês ("+brl(disp)+"). Salvar mesmo assim?", true);
      var juntas = {}; ls.forEach(function(d){ juntas[d.chave] = (juntas[d.chave]||0)+d.valor; });
      pf.mqDist[a.mes] = Object.keys(juntas).map(function(k){ return {chave:k, valor:juntas[k]}; });
      return ok("Desconto distribuído — "+brl(tt)+" em "+pf.mqDist[a.mes].length+" dezena(s)");
    }
    case "mq_dist_reset": { delete pf.mqDist[a.mes]; return ok("Desconto voltou ao automático"); }
    case "mq_forn_set": {
      var novoId = parseInt(a.id); if(!novoId || novoId===pf.mqFornId) return {patch:{}, msg:""};
      if(!F(novoId)) return recusa("Fornecedor não encontrado.");
      if(Object.keys(pf.mqDist).length && !a.forcar) return recusa("Trocar a conta apaga as distribuições personalizadas, que apontam para as dezenas da conta atual. Continuar?", true);
      pf.mqFornId = novoId; pf.mqDist = {};
      return ok("Desconto passa a abater na conta "+F(novoId).nome);
    }

    // ---- Point (ptSetIni / ptSetBoleto / ptSetAcerto / ptAddItem / ptSetItem / ptDelItem / ptNovoMes)
    case "pt_ini_set": { pf.ptSaldoIni = r2(a.valor); return ok("Saldo de abertura salvo"); }
    case "pt_boleto_set": { if(!a.mes) return recusa("Escolha o mês."); pf.ptBoleto[a.mes] = r2(a.valor); return ok("Boleto do mês salvo"); }
    case "pt_toggle": { pf.ptAberto[a.id] = !pf.ptAberto[a.id]; return ok(""); }
    // CRÉDITO DA POINT (29/12/2026): o pago a mais só é consumido por registro explícito {chave, deMes, paraMes ("AAAA-MM" ou "saldo"), valor, por, obs}. Mesma chave = não repete; soma dos usos nunca passa do crédito do mês.
    case "pt_credito_usar": { var vU = validarUsoCredito(pf, PT_FORN, a, {hoje:hojeIso()}); if(!vU.ok) return recusa(vU.motivo); if(vU.repetido) return recusa("");
      (pf.ptCreditoUsos = Array.isArray(pf.ptCreditoUsos) ? pf.ptCreditoUsos : []).push({chave:String(a.chave), deMes:a.deMes, paraMes:a.paraMes, valor:r2(a.valor), por:String(a.por).trim(), em:hojeIso(), obs:String(a.obs||"").trim()});
      return ok("Crédito de "+brl(r2(a.valor))+" de "+mesLabel(a.deMes+"-01")+" registrado em "+(a.paraMes==="saldo" ? "saldo da conta corrente" : mesLabel(a.paraMes+"-01"))); }
    case "pt_credito_desfaz": { var uD = (pf.ptCreditoUsos||[]).find(function(x){ return x.chave===a.chave && !x.desfeito; }); if(!uD) return recusa(""); if(!String(a.por||"").trim()) return recusa("Falta quem desfez o uso do crédito.");
      uD.desfeito = true; uD.desfeitoEm = hojeIso(); uD.desfeitoPor = String(a.por).trim(); return ok("Uso do crédito desfeito: "+brl(uD.valor)+" voltou a ficar disponível"); }
    case "pt_acerto_set": {   // campo: valor | venc | status
      var pdp = ped(a.id); if(!pdp || pdp.fornId!==PT_FORN) return recusa("Mês da Point não encontrado.");
      if(!pdp.parcelas.length) ptSync(pdp);
      var pa = pdp.parcelas[0];
      if(a.campo==="valor") pa.valor = r2(a.valor);
      else if(a.campo==="venc"){ if(!DATA_OK.test(a.valor||"")) return recusa("Informe a data."); pa.venc = a.valor; }
      else if(a.campo==="status"){
        ptSync(pdp); invalidar(pf);
        if(a.valor==="Pago" && pa.status!=="Pago"){ if(!lancarBaixaAuto(pf, pdp, pa)) return recusa("Não achei a data de pagamento desta parcela."); }
        else if(a.valor!=="Pago" && pa.status==="Pago"){ if(!estornarBaixaAuto(pf, pdp, pa)) return recusa("Este Pix foi pago por lançamento. Estorne o lançamento na tela de Conferência de pagamentos."); }
      } else return recusa("Campo inválido.");
      ptSync(pdp);
      return ok(a.campo==="valor" ? "Pix de "+mesLabel(pdp.data)+" definido em "+brl(pa.valor) : "Salvo");
    }
    case "pt_item_add": { var pdi = ped(a.id); if(!pdi) return recusa("Mês da Point não encontrado."); pdi.itens = pdi.itens||[];
      pdi.itens.push({cod:a.cod||"", data:a.data||pdi.data.slice(0,7)+"-01", valor:r2(a.valor)}); pf.ptAberto[a.id] = true; ptSync(pdi); return ok("Pedido adicionado"); }
    case "pt_item_set": { var pds = ped(a.id); if(!pds || !pds.itens || !pds.itens[a.i]) return recusa("Pedido não encontrado.");
      pds.itens[a.i][a.campo] = (a.campo==="valor") ? r2(a.valor) : a.valor; ptSync(pds); return ok("Salvo"); }
    case "pt_item_del": { var pdd = ped(a.id); if(!pdd || !pdd.itens || !pdd.itens[a.i]) return recusa("Pedido não encontrado.");
      var cod = pdd.itens[a.i].cod||"sem código"; pdd.itens.splice(a.i, 1); ptSync(pdd); return ok("Pedido "+cod+" removido"); }
    case "pt_mes_novo": {
      var ms = ptMeses(pf), prox;
      if(ms.length){ var u = ms[ms.length-1].data.slice(0,7).split("-").map(Number); prox = isoLocal(new Date(u[0], u[1], 1)).slice(0,7); } else prox = mesAtual();
      if(ms.some(function(p){ return p.data.slice(0,7)===prox; })) return recusa("O mês "+mesLabel(prox+"-01")+" já existe");
      var nv = {id:pf.seq.P++, fornId:PT_FORN, numero:"Point "+mesLabel(prox+"-01"), data:prox+"-01", total:0, nfTipo:"sem", comNF:0, semNF:0, cnpj:(F(PT_FORN)||{}).cnpj||"", nfNum:"", obs:"", itens:[],
        parcelas:[{forma:"pix_revendedora", venc:prox+"-28", valor:0, conta:"Pix revendedora", status:"Pendente"}]};
      pf.pedidos.push(nv); ptSync(nv); pf.ptAberto[nv.id] = true;
      return ok("Mês "+mesLabel(prox+"-01")+" criado");
    }
    case "pt_mes_del": {   // APAGAR O MÊS (Nickolas, 12/11/2026): pedidos sem NF e acerto mensal são o mesmo registro, então o mês sai das duas partes de uma vez
      var ixD = pf.pedidos.findIndex(function(p){ return p.id===a.id && p.fornId===PT_FORN && (!a.data || p.data===a.data); });   // id + data: acha o registro certo mesmo com id repetido de antes
      if(ixD<0) return recusa("Mês da Point não encontrado.");
      var pdM = pf.pedidos[ixD], mesD = String(pdM.data||"").slice(0,7), nItD = (pdM.itens||[]).length;
      if((pdM.parcelas||[]).some(function(q){ return q.status==="Pago" && Math.abs(Number(q.valor)||0)>0.005; })) return recusa("O pix de "+mesLabel(pdM.data)+" está Pago. Volte o pix para Pendente antes de apagar o mês.");
      if(!a.forcar) return recusa("O mês de "+mesLabel(pdM.data)+" vai sair das duas partes: "+(nItD ? nItD+" pedido(s) sem NF e " : "")+"o acerto mensal.", true);
      pf.pedidos.splice(ixD, 1);
      if(!ptMesTem(pf, mesD)) delete pf.ptBoleto[mesD];   // o boleto é do mês: só sai se não sobrou outro registro do mesmo mês
      delete pf.ptAberto[pdM.id];
      return ok("Mês de "+mesLabel(pdM.data)+" apagado");
    }
  }
  return recusa("Ação desconhecida: "+a.op);
}

// ---------- CONTROLE E RELATÓRIO POR PEDIDO (19/11/2026; ativado por fornecedor: f.porPedido, começa só na Xangai) ----------
// Os PEDIDOS são as Negociações já lançadas (pf.pedidos): é delas que sai a dívida de cada acerto. Nada aqui soma dívida de novo.
// Cada Pix (lançamento) continua UM registro com UM comprovante; só ganha l.alocs = [{pedidoId, valor, adiant}] dizendo para qual pedido foi o dinheiro.
// O que não foi identificado fica "Valor sem identificação de pedido". Nada é distribuído sozinho. Identificar não confere o Pix nem marca parcela paga.
// Ajuste (desconto da maquininha numa data) pode ser marcado como do pedido ou do acerto geral (pf.ajustesPed["mq|"+chave]); isso não cria abatimento novo.
function porPedidoAtivo(pf, fid){ var f = forn(pf, fid); return !!(f && f.porPedido); }
function pedidosDoForn(pf, fid){ return pf.pedidos.filter(function(pd){ return pd.fornId===fid && !pd.ajusteChave && !pd.auto; }).sort(function(a, b){ return String(a.data).localeCompare(String(b.data)) || a.id-b.id; }); }
function alocado(l){ return r2(soma(l.alocs||[], function(x){ return x.valor; })); }
function semIdent(l){ return r2(Math.max(0, l.valor-alocado(l))); }
// pagamentos ligados a um pedido (de qualquer acerto ou mês): [{l, valor (destinado), total (da transferência), adiant}]
function pagosDoPedido(pf, pedidoId){
  var out = [];
  pf.lancamentos.forEach(function(l){ if(!pixVale(l)) return; (l.alocs||[]).forEach(function(x){ if(x.pedidoId===pedidoId) out.push({l:l, valor:x.valor, total:l.valor, adiant:!!x.adiant}); }); });
  return out.sort(function(a, b){ return String(a.l.data).localeCompare(String(b.l.data)) || a.l.id-b.l.id; });
}
function ajustesDoPedido(pf, pedidoId){
  var out = [], m = pf.ajustesPed||{};
  Object.keys(m).forEach(function(k){ if(m[k] && m[k].pedidoId===pedidoId && k.indexOf("mq|")===0){ var ch = k.slice(3), v = r2(mqAplicado(pf, ch)); if(v>0.005) out.push({chave:k, rotulo:"Desconto da maquininha (acerto de "+dbr(ch.split("|")[1])+")", valor:v}); } });
  return out;
}
// resumo de um pedido: valor original, parte Pix e parte com NF, ajustes identificados, pago identificado e saldo em aberto
function resumoPedidoPf(pf, pedidoId){
  var pd = pf.pedidos.find(function(x){ return x.id===pedidoId; }); if(!pd) return null;
  var parc = pd.parcelas.map(function(p, idx){ return {p:p, idx:idx, sem:!!(FORMAS[p.forma] && FORMAS[p.forma].nf==="sem")}; });
  var pix = r2(soma(parc.filter(function(x){ return x.sem; }), function(x){ return x.p.valor; })), nf = r2(soma(parc.filter(function(x){ return !x.sem; }), function(x){ return x.p.valor; }));
  var nfPago = r2(soma(parc.filter(function(x){ return !x.sem && x.p.status==="Pago"; }), function(x){ return x.p.valor; }));
  var pagos = pagosDoPedido(pf, pedidoId), pagoPixId = r2(soma(pagos, function(x){ return x.valor; })), ajs = ajustesDoPedido(pf, pedidoId), ajTot = r2(soma(ajs, function(x){ return x.valor; }));
  var saldoPix = r2(pix-ajTot-pagoPixId), saldoNf = r2(nf-nfPago), datas = [pd.data].concat(pagos.map(function(x){ return x.l.data; })).filter(Boolean).sort();
  return {pd:pd, valor:r2(pd.total), pix:pix, nf:nf, nfPago:nfPago, ajustes:ajs, ajustesTotal:ajTot, pagos:pagos, pagoIdentificado:r2(pagoPixId+nfPago), pagoPix:pagoPixId,
    saldoPix:saldoPix, saldoNf:saldoNf, saldo:r2(saldoPix+saldoNf), periodo:{de:datas[0]||"", ate:datas[datas.length-1]||""},
    acertos:janelasDoForn(pf, pd.fornId).filter(function(j){ return j.itens.some(function(l){ return l.pd.id===pedidoId; }); }).map(function(j){ return {chave:j.chave, limite:j.limite, valor:r2(soma(j.itens.filter(function(l){ return l.pd.id===pedidoId; }), function(l){ return l.p.valor; }))}; })};
}
// um acerto (data) por pedido: o que cada pedido tem nesta data, o que foi identificado e o que ainda não foi
function acertoPorPedido(pf, chave){
  var j = janelaPorChave(pf, chave); if(!j) return null;
  var ids = []; j.itens.forEach(function(l){ if(!l.pd.ajusteChave && !l.pd.auto && ids.indexOf(l.pd.id)<0) ids.push(l.pd.id); });
  var ls = lancDaJanela(pf, chave).filter(function(l){ return pixVale(l); }), pago = r2(soma(ls, function(l){ return l.valor; })), ident = r2(soma(ls, alocado));
  var ajuste = r2(soma(j.itens.filter(function(l){ return l.pd.ajusteChave; }), function(l){ return l.p.valor; })), mq = r2(mqAplicado(pf, chave)), mqDe = (pf.ajustesPed||{})["mq|"+chave] || null;
  return {j:j, pedidos:ids.map(function(id){ var r = resumoPedidoPf(pf, id); r.nesteAcerto = r2(soma(j.itens.filter(function(l){ return l.pd.id===id; }), function(l){ return l.p.valor; })); return r; }),
    pago:pago, identificado:ident, naoIdentificado:r2(pago-ident), semPedido:ls.filter(function(l){ return semIdent(l)>0.005; }).length, ajuste:ajuste, mq:mq, mqDe:mqDe};
}
// confere a divisão de um pagamento entre pedidos. lancId = lançamento que está sendo identificado (fica fora da conta do saldo)
function lerAlocs(pf, fid, valorPix, alocs, lancId){
  var out = [], vistos = {};
  for(var i = 0; i<(alocs||[]).length; i++){
    var x = alocs[i], pid = parseInt(x.pedidoId), v = r2(num(x.valor)); if(!(v>0)) continue;
    var pd = pf.pedidos.find(function(p){ return p.id===pid; });
    if(!pd || pd.fornId!==fid || pd.ajusteChave || pd.auto) return {erro:"Pedido não encontrado neste fornecedor."};
    if(vistos[pid]) return {erro:"O pedido "+pd.numero+" aparece duas vezes."}; vistos[pid] = 1;
    var r = resumoPedidoPf(pf, pid), jaOutros = r2(soma(pagosDoPedido(pf, pid).filter(function(y){ return y.l.id!==lancId; }), function(y){ return y.valor; })), saldo = r2(r.pix-r.ajustesTotal-jaOutros);
    if(v>saldo+0.005 && !x.adiant) return {erro:"O pedido "+pd.numero+" tem "+brl(Math.max(0, saldo))+" em aberto. Para destinar "+brl(v)+", marque o excedente como adiantamento/crédito.", saldo:true};
    out.push({pedidoId:pid, valor:v, adiant:!!x.adiant && v>saldo+0.005});
  }
  var tot = r2(soma(out, function(x){ return x.valor; }));
  if(tot>r2(valorPix)+0.005) return {erro:"A soma destinada aos pedidos ("+brl(tot)+") passa do valor do pagamento ("+brl(valorPix)+")."};
  return {alocs:out, total:tot, resto:r2(valorPix-tot)};
}
function textoAlocs(pf, alocs){ return (alocs||[]).length ? alocs.map(function(x){ var pd = pf.pedidos.find(function(p){ return p.id===x.pedidoId; }); return (pd ? pd.numero : "pedido "+x.pedidoId)+" "+brl(x.valor)+(x.adiant ? " (adiantamento)" : ""); }).join(" + ") : "sem identificação"; }
// SUGESTÃO DE DIVISÃO (19/11/2026, pedido do Nickolas): propõe para quais pedidos foi o dinheiro dos Pix SEM identificação de um acerto,
// enchendo os pedidos pela ordem do vencimento da parte Pix deles NESTE acerto (depois pela data do pedido), até o saldo de cada um. Nunca passa do saldo
// (nada vira adiantamento sozinho) e não mexe no que já foi identificado. É só PROPOSTA: a tela mostra e grava só o que a pessoa confirmar (op lanc_pedidos_lote).
// Devolve [{l, alocs (as que já tinha + as novas), novas:[{pedidoId, valor}], resto (continua sem identificação)}]
function sugerirDivisao(pf, chave){
  var j = janelaPorChave(pf, chave); if(!j || !porPedidoAtivo(pf, j.fornId)) return [];
  var venc = {}; j.itens.forEach(function(l){ if(l.pd.ajusteChave || l.pd.auto || !(FORMAS[l.p.forma] && FORMAS[l.p.forma].nf==="sem")) return; if(!venc[l.pd.id] || l.p.venc<venc[l.pd.id]) venc[l.pd.id] = l.p.venc; });
  var ids = Object.keys(venc).map(Number).sort(function(a, b){ var pa = pf.pedidos.find(function(x){ return x.id===a; }), pb = pf.pedidos.find(function(x){ return x.id===b; }); return venc[a].localeCompare(venc[b]) || String(pa.data).localeCompare(String(pb.data)) || a-b; });
  var saldo = {}; ids.forEach(function(id){ var r = resumoPedidoPf(pf, id); saldo[id] = r2(r.pix-r.ajustesTotal-r.pagoPix); });
  var out = [];
  lancDaJanela(pf, chave).filter(function(l){ return !l.aguardaComp && !l.auto && pixVale(l) && semIdent(l)>0.005; }).forEach(function(l){
    var livre = semIdent(l), novas = [];
    ids.forEach(function(id){ if(livre<=0.005 || saldo[id]<=0.005) return; var v = r2(Math.min(livre, saldo[id])); novas.push({pedidoId:id, valor:v}); saldo[id] = r2(saldo[id]-v); livre = r2(livre-v); });
    if(!novas.length) return;
    var alocs = (l.alocs||[]).map(function(x){ return Object.assign({}, x); });
    novas.forEach(function(n){ var ja = alocs.find(function(x){ return x.pedidoId===n.pedidoId; }); if(ja) ja.valor = r2(ja.valor+n.valor); else alocs.push({pedidoId:n.pedidoId, valor:n.valor, adiant:false}); });
    out.push({l:l, alocs:alocs, novas:novas, resto:livre});
  });
  return out;
}
function novoCodigoLink(){ var b = new Uint8Array(20); globalThis.crypto.getRandomValues(b); return Array.from(b, function(n){ return "abcdefghijkmnpqrstuvwxyz23456789".charAt(n%32); }).join(""); }
// link do relatório por pedido: um código por escopo (fornecedor + pedidos escolhidos). Muda o pf.
function tokenPedidos(pf, fid, ids, por, boleto, sugerido){
  var lista = ids.map(Number).filter(function(x){ return x>0; }).sort(function(a, b){ return a-b; }); pf.linksPedido = pf.linksPedido||{};
  var ja = Object.keys(pf.linksPedido).find(function(t){ var x = pf.linksPedido[t]; return x.fornId===fid && x.pedidos.join(",")===lista.join(",") && !!x.boleto===!!boleto; });
  if(ja) return ja;
  var t = typeof sugerido==="string" && /^[a-z0-9]{20}$/.test(sugerido) && !pf.linksPedido[sugerido] ? sugerido : novoCodigoLink();
  pf.linksPedido[t] = {fornId:fid, pedidos:lista, boleto:!!boleto, em:hojeIso(), por:por||""};
  return t;
}

// REVISÃO DO LUCAS (Marcus, 06/12/2026): lançamento corrigido, incorporado ou identificado como duplicado pela auditoria fica em vermelho, com o motivo, até o Financeiro marcar Revisado.
// l.rev = {motivo, txt, ref (nº do registro válido), em, por, ok}. Duplicidade comprovada usa também l.retirado (já não abate: pagoPix) e continua na lista, com o comprovante.
var REV_MOTIVOS = {duplicidade:"Duplicidade", novo:"Novo abatimento identificado pela IA", valor:"Correção de valor", conta:"Correção de conta", recuperado:"Pagamento recuperado", vinculo:"Vinculado a lançamento manual existente", revisar:"Pendente de revisão", destino:"Destino corrigido pela direção"};
// Na passada da maquininha "rev" é o nome da revendedora: lá a revisão fica em "revisao".
function revDe(l){ var r = l && (l.revisao || (l.rev && typeof l.rev==="object" ? l.rev : null)); if(!r) return null; return {txt:(REV_MOTIVOS[r.motivo] || "Revisão")+(r.ref ? " do nº "+r.ref : "")+(r.txt ? " · "+r.txt : "")+(l.retirado ? " · fora do total" : "")+(r.ok ? " · revisado"+(r.okPor ? " por "+r.okPor : "") : ""), pendente:!r.ok, dup:r.motivo==="duplicidade", vermelho:!r.ok || r.motivo==="duplicidade"}; }
// EXTRATO DA MAQUININHA (Marcus, 06/12/2026): comprovante da revendedora não é extrato da adquirente. Sem extrato, o pagamento pode estar confirmado, mas a conciliação fica pendente
var EXTRATO_MQ = {localizado:"Extrato localizado", sem:"Sem extrato", aguardando:"Aguardando conciliação", divergencia:"Divergência"};
function extratoMq(x){ return EXTRATO_MQ[x && x.extrato && x.extrato.st] || EXTRATO_MQ.sem; }
export { REV_MOTIVOS, revDe, extratoMq };
export { ehPedidoProdCasa, datasEntregaDoPedido, cicloDoPedido, janelasDoCiclo, alocarNoCiclo, chaveDoCiclo, leChaveDoCiclo };
export { creditoExterna };
export { pagamentosPorMes };
export {
  conferidoDe, temComprovante, corrigirParcelasAlteradas, precisaCorrigirParcelas, adiarSaldo, TEM_ATU_PF, fornDoDestino, contaDoDestino, janelaMaisAntigaAberta,
  FORMAS, NF_LABEL, MESES, PERIODICIDADES, F_TIPO, F_PER, F_SIT, FILTRO_PADRAO, LIMIAR_MES, LIMIAR_JANELA, DIAS_ALERTA_PROXIMO, MQ_MAQUINAS, PT_FORN, FORN_CATS, PREST_CATS, VINCULOS, ehPrestador, ehRepresentante, ehProdPecas, CAT_PROD_PECAS, SUF_PROD_PECAS, REP_CAT, pfMigrar, semearCharmeLinda, pendentesPrestadores, CAMPOS_BUSCA,
  brl, nbr, dbr, dias, prazoTxt, ultDia, diaISO, addDias, addMeses, dataValida, mesLabel, mesCurto, mesAtual, mesMais, hojeIso, semanaAtual, invalidar,
  pfVazio, pfInicial, pfDeDados, forn, eSem, cicloDe, cicloLabel, cicloCor, blocosDoMes, temOverride, distribuir, chipClasse,
  calcJanelasDoForn, janelasDoForn, lancDaJanela, pixVale, voltaDuplicata, pagoPix, pagoJanela, janelaPorChave, sincronizarJanela, sincronizarForn, sincronizarTudo, semearLancamentos, statusJanela,
  contaForn, chipDesc, statusConta, mesesComLanc, resumoMes, mqRefTxt, cartoesLancamento, normBusca, buscaValor, buscaTxt, filtrarLancamentos, lancDistribuir, ajustaExcesso, AJUSTE_NOME, adiarDestino, destinoSaldo, origemSaldoTxt, lancExcedente, tokenAcerto,
  proxNumero, recalcularPf, coletar, agregar, alertasDe, resumoAlertas, painelTotais, viewTempo, tabelaJanelas, viewMatriz, resumoNegociacao, parcelaSituacao, pedidosSemParcela, relacaoPorMes, pedidoDetalhe,
  dividirNF, gerarParcelas, expandirParcelas, saldoParcela, formasDoPedido, acertoPreset, acertoPresetAtivo, acertoResumo, cortesDoPreset, previewCiclo, limpaCortes,
  mqPassadasDoMes, mqSomaPassadas, mqBruto, mqParcela, mqMesesDesconto, mqDescontoNoMes, mqOrigensDoMes, mqBaixasDoMes, mqBaixado, mqLinhas, mqColunas, mqMesesSel, semearBaixasMq,
  mqEhAuto, mqDisponivel, mqJanelasDoMes, mqOrdinal, mqManualNaJanela, mqDistribuicao, excedenteJanela, mqDistribuido, mqSobra, mqMesesComSaldo, mqMapaAplicado, mqAplicado, mqCandidatas,
  mqSincronizarBruto, mqPreviewFech, mqPreviewDist,
  ptMeses, ptPed, ptSomaItens, ptSync, ptDados, pfReduz,
  porPedidoAtivo, pedidosDoForn, alocado, semIdent, pagosDoPedido, ajustesDoPedido, resumoPedidoPf, acertoPorPedido, lerAlocs, textoAlocs, tokenPedidos, sugerirDivisao, novoCodigoLink
};
