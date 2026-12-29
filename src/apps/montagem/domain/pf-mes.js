// Sorelly Admin · montagem — domain/pf-mes.js
// Saldo de cada fornecedor para FECHAR O MÊS ATUAL e a data limite (A PAGAR menos PAGO), lido da planilha "Pag Fornecedores" (aba RESUMO MÊS) por scripts/planilha-fornecedores.mjs.
// Dados reais ficam em domain/pf-mes.local.js (fora do GitHub). Usado pela faixa "Fornecedores em aberto" do Direcionar Pix (24/10/2026).
// Regras do Marcus (REGRAS-DE-PIX.md, 11 a 13): Pix do dia quita a parcela aberta mais antiga da Pontual; o que passa no cartão quita o 1 a 10 do mês seguinte, com desconto estimado pela média dos últimos meses.
import { globLocal } from "@/lib/glob-local";
import { addDias, blocosDoMes, ehPrestador, ehProdPecas, ehRepresentante, hojeIso, SUF_PROD_PECAS, janelasDoForn, mesAtual, mesMais, pagoJanela, cicloDoPedido, chaveDoCiclo } from "@/apps/montagem/domain/pf";
import { pagamentoDoCiclo } from "@/apps/montagem/domain/producao-ciclo";

// nome do fornecedor com o período junto, igual em Resumo, Direcionar e Lançamento de pagamentos (Marcus, 21/11/2026): "Pontual 11/11 à 20/11"; fornecedor com uma data só no mês fica só com o nome
// js = janelas do fornecedor NO MÊS, em ordem de data; j = a janela do nome
function nomeJanela(base, js, j){
  var ordem = js.slice().sort(function(a, b){ return String(a.fim).localeCompare(String(b.fim)); }), k = ordem.indexOf(j);
  if(ordem.length<2 || k<0) return base;
  var dm = function(iso){ return iso.slice(8, 10)+"/"+iso.slice(5, 7); };
  return base+" "+dm(k===0 ? j.mes+"-01" : addDias(ordem[k-1].fim, 1))+" à "+dm(j.fim);
}

// 01/12/2026 (Marcus): painel Pagamentos para fornecedores, uma linha por obrigação: "Nome - 01/12 a 10/12" (ciclo com mais de um fechamento no mês) ou "Nome - Mensal" (um fechamento por mês)
function tipoObrigacao(pf, fid, j){
  var bl = blocosDoMes(pf, fid, j.mes).slice().sort(function(a, b){ return String(a.fim).localeCompare(String(b.fim)); }), k = bl.findIndex(function(b){ return b.fim===j.fim; });
  if(bl.length<2 || k<0) return "Mensal";
  var dm = function(iso){ return iso.slice(8, 10)+"/"+iso.slice(5, 7); };
  return dm(k===0 ? j.mes+"-01" : addDias(bl[k-1].fim, 1))+" a "+dm(j.fim);
}
function rotuloObrigacao(pf, fid, base, j){ return base+" - "+tipoObrigacao(pf, fid, j); }
// 20/12/2026 (Marcus): a coluna Fornecedor do Direcionar leva SÓ o nome; categoria, ciclo e período vão na coluna Tipo / período. A abreviação é só visual (o nome completo fica no title).
// Pessoa: no máximo três componentes relevantes, sem preposição (de, da, do, das, dos, e). Nome comercial de empresa não é cortado.
var PREPOSICOES = /^(de|da|do|das|dos|e)$/i;
var NOME_DE_EMPRESA = /(^|\s)(ltda|eireli|epp|mei|me|s\.?\/?a|cia|companhia|empresa|servi[cç]os|com[eé]rcio|ind[uú]stria)\.?(\s|$)/i;
function nomeCurtoPessoa(nome){
  if(NOME_DE_EMPRESA.test(String(nome||""))) return String(nome||"").replace(/\s+/g, " ").trim();   // nome comercial de empresa nunca é cortado
  var t =String(nome||"").replace(/\s+/g, " ").trim().split(" ").filter(Boolean), rel = t.filter(function(w){ return !PREPOSICOES.test(w); });
  return (rel.length>3 ? rel.slice(0, 3) : rel.length ? rel : t).join(" ");
}

var SERV = null;   // resumo vindo do servidor (módulo pfmes): vale no lugar do arquivo local, que só existe no computador do Marcus
function definirPfMes(d){ SERV = d && d.itens ? d : null; }
var LOCAL_ARQ = (function(){ try { var m = globLocal("apps/montagem/domain/pf-mes.local.js"); var k = Object.keys(m)[0]; return k ? m[k].default : null; } catch(x){ return null; } })();
var LOCAL = null;   // atualizado por trazer(): servidor primeiro, arquivo local depois
function trazer(){ LOCAL = SERV || LOCAL_ARQ; }
trazer();
var ALIAS = [[/pontual/i, "Pontual"], [/offi?c+e/i, "Office Graf"], [/point/i, "Point"], [/mega ?sul/i, "Mega Sul"], [/art ello/i, "Art Ello"], [/ellos/i, "Ellos"], [/dev ?master/i, "Devmaster"], [/\blin\b|linda/i, "Linda"], [/tucano/i, "Tucano"], [/charme/i, "Charme"]];

// "PONTUAL 11/10 á 20/10" → "Pontual · 11 a 20"; "EDSON OFFICCE GRAF 16/10 A 30/10" → "Office Graf · 16 a 30"; o resto fica como veio, com a primeira letra de cada palavra em maiúscula
function rotulo(nome){
  var d = String(nome).match(/(\d{1,2})\/\d{1,2}\s*[aáAÁ]\s*(\d{1,2})\/\d{1,2}/), base = ALIAS.filter(function(a){ return a[0].test(nome); })[0];
  if(base && d) return base[1]+" · "+d[1]+" a "+d[2];
  if(base) return base[1];
  return String(nome).toLowerCase().replace(/(^|\s)(\S)/g, function(m, a, b){ return a+b.toUpperCase(); });
}
// só o que falta (saldo maior que zero), fornecedores e prestadores (sócios não), pela data limite
function fornecedoresDoMes(cp, todos){   // todos = true: também os já pagos do mês (botão "Todos do mês")
  trazer(); if(!LOCAL) return [];
  return LOCAL.itens.filter(function(i){ return i.tipo==="fornecedor" && (todos || i.saldo>0.005) && ALIAS.some(function(a){ return a[0].test(i.nome); }); }).map(function(i, k){
    var al = ALIAS.filter(function(a){ return a[0].test(i.nome); })[0], d = al && cp ? cp.destinos.filter(function(z){ return z.ativo && z.nome.indexOf(al[1])===0; })[0] : null;
    return {id:"fm"+k, nome:rotulo(i.nome), aPagar:i.aPagar||0, pago:i.pago||0, saldo:i.saldo, ate:i.ate||"", obs:i.obs||"", destinoId:d ? d.id : "", pontual:/pontual/i.test(i.nome)};
  }).sort(function(a, b){ return (a.ate||"9999").localeCompare(b.ate||"9999") || b.saldo-a.saldo; });
}
// AO VIVO (12/11/2026, chamado do Marcus: o Direcionar mostrava outubro vencido e nenhum fornecedor de novembro): a lista de Contas a pagar sai dos pedidos e pagamentos do próprio sistema (pf), a mesma conta da tela Pagamentos a fornecedores. O resumo da planilha (acima) fica só como reserva quando o pf ainda não chegou.
// Mostra as janelas do mês atual e as dos 3 meses anteriores que ainda têm saldo (atrasadas). todos = true: também as já pagas do mês atual.
// 30/11/2026 (Marcus): ateDias (ex.: 15) troca o corte por mês pelo corte por DATA da Negociações: tudo que já venceu e ainda falta + o que vence de hoje até hoje+ateDias (inclusive); só o saldo que falta de cada janela
function fornecedoresDoMesPf(pf, cp, todos, ateDias, limiteExtra){
  if(!pf || !pf.fornecedores || !pf.pedidos) return fornecedoresDoMes(cp, todos);
  var atual = mesAtual(), desde = mesMais(atual, -3), out = [], porData = typeof ateDias==="number", limiteIso = porData ? (limiteExtra || limiteFornecedor()) : "";   // limiteExtra (29/12/2026): só a lista de leitura do Direcionar vai além do horizonte do Pix   // 01/12/2026: porData usa a regra "fim do mês ou hoje + 10 dias, o que for mais distante"
  pf.fornecedores.forEach(function(f){
    if(f.tipo!=="fornecedor" || ehPrestador(f)) return;
    var al = ALIAS.filter(function(a){ return a[0].test(f.nome); })[0], base = al ? al[1] : f.nome, dest = cp && cp.destinos ? cp.destinos.filter(function(z){ return z.ativo && z.nome.toLowerCase().indexOf(base.toLowerCase())===0; })[0] : null;
    var js = janelasDoForn(pf, f.id).filter(function(j){ return porData ? j.limite<=limiteIso : (j.mes<=atual && j.mes>=desde); }).sort(function(a, b){ return a.limite.localeCompare(b.limite); });
    js.forEach(function(j){
      var pago = Math.min(pagoJanela(pf, j.chave), j.total), falta = Math.max(0, j.total-pago), doMes = j.mes===atual;
      if(!(falta>0.005) && !(todos && doMes && !porData)) return;
      var doMesJs = (porData ? janelasDoForn(pf, f.id) : js).filter(function(x){ return x.mes===j.mes; });
      out.push({id:"fp"+f.id+"-"+j.limite, nome:nomeJanela(base, doMesJs, j), rotuloPainel:rotuloObrigacao(pf, f.id, base, j), nomePainel:base, nomeCompleto:f.nome, tipoPainel:tipoObrigacao(pf, f.id, j), aPagar:j.total, pago:pago, saldo:falta, ate:j.limite, obs:"", destinoId:dest ? dest.id : "", pontual:/pontual/i.test(f.nome)});
    });
  });
  return out.sort(function(a, b){ return (a.ate||"9999").localeCompare(b.ate||"9999") || b.saldo-a.saldo; });
}
// Prestadores de serviço com conta em aberto (Lucas, 18/11/2026: a Dávila tinha R$ 520,00 para pagar e não aparecia no Direcionar).
// Mesma conta e mesmo período dos fornecedores (mês atual e 3 meses antes); um item por prestador, com a soma do que falta e a data mais próxima.
// O destino (Controle de pagamentos, tipo PRESTADOR) é achado pelo nome (destinoPrestadorOuPrimeiro): "Dávila Aline Freire de Araujo" = "Dávila Aline", "Higor Segurança" = "Higor (segurança)".
// 08/12/2026 (suporte, auditoria das chaves Pix): o primeiro nome sozinho ligava Amanda de Miranda e Amanda de Oliveira Silva ao destino da Amanda Souza.
// Agora as listas usam destinoDoPrestador (sobrenomes que não se contradizem); o primeiro nome sozinho só vale quando há UM destino com ele (Telma - Fotógrafa = Telma - Fotografia Confraternização).
// 08/12/2026 (Marcus, alinhar Pix das representantes): representante de Negociações (categoria Representante) usa o destino REPRESENTANTE dela (numerário RP · Pix Representantes na DevMaster),
// quando há UM só com o nome; a baixa em Negociações já sai por esse destino (ponte pix_dir, reducer). Antes o Direcionar só olhava PRESTADOR e criava um segundo destino (Marciane, Mayara, Thalita, Nagela).
function destinoPrestadorOuPrimeiro(cp, nome, rep){
  var rs = rep ? destinosDoNome(cp, nome, "REPRESENTANTE") : []; if(rs.length===1) return rs[0];
  var d = destinoDoPrestador(cp, nome); if(d) return d;
  var pri = normNome(nome).split(" ")[0], ds = cp && cp.destinos ? cp.destinos.filter(function(z){ return z.ativo && z.tipo==="PRESTADOR" && normNome(z.nome).split(" ")[0]===pri; }) : [];
  return ds.length===1 ? ds[0] : null;
}
function prestadoresAbertosPf(pf, cp){
  if(!pf || !pf.fornecedores || !pf.pedidos) return [];
  var atual = mesAtual(), desde = mesMais(atual, -3), corte = limiteFornecedor(), out = [];
  pf.fornecedores.forEach(function(f){
    if(!ehPrestador(f)) return;
    var falta = 0, ate = "";
    janelasDoForn(pf, f.id).forEach(function(j){
      if(j.limite>corte) return;   // 18/12/2026 (rodada 9): todo atrasado entra, sem o limite de 3 meses   // 30/11/2026 (Lucas: "por que não aparece o Madalosso?"): mesmo corte dos fornecedores, vencidos + até hoje+15 dias; antes parava no fim do mês atual e a parcela de 07/12 do Madalosso (prestador) sumia
      var fl = Math.max(0, j.total-Math.min(pagoJanela(pf, j.chave), j.total)); if(!(fl>0.005)) return;
      falta += fl; if(!ate || j.limite<ate) ate = j.limite;
    });
    if(!(falta>0.005)) return;
    var dest = destinoPrestadorOuPrimeiro(cp, f.nome, ehRepresentante(f));
    out.push({nome:f.nome, saldo:Math.round(falta*100)/100, ate:ate, destinoId:dest ? dest.id : "", representante:ehRepresentante(f)});
  });
  return out.sort(function(a, b){ return a.ate.localeCompare(b.ate); });
}
// PRESTADORES DA PRODUÇÃO EXTERNA COM PEDIDO NO FINANCEIRO (Marcus, 01/12/2026: "as prestadoras de 08/12 não aparecem"). Uma linha por PARCELA do pedido (pf.pedidos), não por pessoa nem por janela:
// duas pessoas podem dividir o mesmo fornId (Amanda de Miranda e Amanda de Oliveira = 14) e o ciclo mensal junta tudo na janela do dia 31. O vencimento mostrado é o da parcela (08/12).
// As baixas e os Pix já direcionados (pagoJanela) são distribuídos pelas parcelas da janela, da mais antiga para a mais nova (vencimento, depois número do pedido); restante = valor - baixa.
// Não depende de pr.envios (a chave antiga 03/12 e o pedId vazio não importam) nem da liberação do RH: o pedido já está no Financeiro.
var normNome = function(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[()]/g, " ").replace(/\s+/g, " ").trim(); };
function destinosDoNome(cp, nome, tipo){
  // primeiro nome igual e sobrenomes que não se contradizem ("Davila Aline" = "Dávila (produção externa)"; "Amanda de Oliveira" ≠ "Amanda de Miranda")
  var ruido = {de:1, da:1, do:1, dos:1, das:1, producao:1, externa:1, prod:1, exter:1}, partes = function(t){ return normNome(t).split(" ").filter(function(w){ return w && !ruido[w]; }); };
  var n = partes(nome), dentro = function(x, y){ return x.every(function(t){ return y.indexOf(t)>=0; }); };
  return cp && cp.destinos ? cp.destinos.filter(function(z){ if(!z.ativo || z.tipo!==tipo) return false; var m = partes(z.nome); return m.length && n.length && m[0]===n[0] && (dentro(m.slice(1), n.slice(1)) || dentro(n.slice(1), m.slice(1))); }) : [];
}
function destinoDoPrestador(cp, nome){ return destinosDoNome(cp, nome, "PRESTADOR")[0] || null; }
// Linhas de produção em casa/externa por PARCELA, com o quanto já foi pago (as baixas e os Pix já direcionados, pagoJanela, são distribuídos pelas parcelas da janela, da mais antiga para a mais nova).
// Cada linha leva o ciclo de produção do pedido (cicloDoPedido); pedido antigo semanal ou de outra modalidade fica sem ciclo e continua uma linha por parcela.
function linhasProducaoPf(pf, cp){
  var out = [];
  pf.fornecedores.forEach(function(f){
    if(!ehPrestador(f) || !ehProdPecas(f)) return;
    janelasDoForn(pf, f.id).forEach(function(j){
      // 22/12/2026: "Diferença enviada a mais" não é conta da pessoa. O desconto (parcela negativa) entra como já pago nas contas da data; sem isso o Direcionar mostraria o valor cheio.
      var desconto = j.itens.reduce(function(t, l){ return l.pd.ajusteChave && l.p.valor<0 ? t-l.p.valor : t; }, 0), left = Math.round((Math.min(pagoJanela(pf, j.chave), j.total)+desconto)*100)/100;
      j.itens.filter(function(l){ return !l.pd.ajusteChave; }).sort(function(a, b){ return String(a.p.venc).localeCompare(String(b.p.venc)) || (a.pd.id-b.pd.id) || (a.idx-b.idx); }).forEach(function(l){
        var v = l.p.valor, pg = Math.min(left, v), falta = Math.round((v-pg)*100)/100; left = Math.round((left-pg)*100)/100;
        var m = /Produ[çc][ãa]o externa\s*·\s*(.+?)\s*·\s*\d{2}\/\d{2}\/\d{4}/.exec(l.pd.numero||""), pessoa = (l.pd.prodCasa && l.pd.prodCasa.pessoa) || (m ? m[1] : f.nome), d = destinoDoPrestador(cp, pessoa), comp = /complemento/i.test(l.pd.numero||"");
        out.push({id:"pp"+l.pd.id+"-"+l.idx, nome:pessoa+SUF_PROD_PECAS+(comp ? " (comp)" : ""), aPagar:v, pago:Math.round(pg*100)/100, saldo:falta, ate:l.p.venc, obs:"", destinoId:d ? d.id : "", pontual:false,
          fornId:f.id, pessoa:pessoa, janela:j.chave, pedidoId:l.pd.id, parcela:l.idx, numero:l.pd.numero||"", complemento:comp, ciclo:cicloDoPedido(l.pd), orig:(l.p.orig||[]).length});
      });
    });
  });
  return out;
}
// UMA produtora, UM ciclo, UM valor (Marcus, 20/12/2026): as linhas por parcela do mesmo fornecedor e do mesmo CICLO de produção viram UMA obrigação, qualquer que seja o vencimento gravado em cada pedido (29, 30 ou 31).
// Só LÊ: não cria, não apaga nem funde pedido; cada pedido e parcela original continua em itens[]. A soma do grupo é sempre a soma dos itens. Complemento do mesmo ciclo entra no total e fica identificado no detalhe.
// O vencimento mostrado é o da regra da Produção Casa (pagamentoDoCiclo); o vencimento gravado em cada parcela fica no detalhe. Linha sem fornecedor ou sem ciclo não é fundida.
// O Pix da obrigação usa a chave pc|fornId|ciclo e o reducer reparte pelas janelas reais (domain/pf.js, pix_dir): nenhum pagamento antigo perde o vínculo e o valor entra uma só vez.
function consolidarProducaoPf(linhas){
  var r2 = function(n){ return Math.round(n*100)/100; }, ordem = [], porChave = {};
  (linhas || []).forEach(function(l){
    if(l.fornId==null || !l.ciclo){ ordem.push({id:"pc-"+l.id, nome:l.nome, nomePainel:nomeCurtoPessoa(l.pessoa || String(l.nome||"").replace(SUF_PROD_PECAS, "")), nomeCompleto:l.pessoa || String(l.nome||"").replace(SUF_PROD_PECAS, ""), tipoPainel:"Produção Casa", aPagar:l.aPagar, pago:l.pago, saldo:l.saldo, ate:l.ate, destinoId:l.destinoId, obs:l.obs||"", pontual:false, registros:1, itens:[l]}); return; }
    var k = l.fornId+"|"+l.ciclo, g = porChave[k];
    if(!g){ var ano = Number(l.ciclo.slice(0, 4)), mes = Number(l.ciclo.slice(5, 7));
      g = porChave[k] = {id:chaveDoCiclo(l.fornId, l.ciclo), nome:l.pessoa+SUF_PROD_PECAS, rotuloPainel:l.pessoa+" · Produção Casa "+l.ciclo.slice(5)+"/"+l.ciclo.slice(0, 4), nomePainel:nomeCurtoPessoa(l.pessoa), nomeCompleto:l.pessoa, tipoPainel:"Produção Casa", aPagar:0, pago:0, saldo:0, ate:pagamentoDoCiclo(ano, mes), obs:"", destinoId:l.destinoId, pontual:false, fornId:l.fornId, pessoa:l.pessoa, ciclo:l.ciclo, janela:chaveDoCiclo(l.fornId, l.ciclo), registros:0, itens:[]}; ordem.push(g); }
    g.aPagar = r2(g.aPagar+l.aPagar); g.pago = r2(g.pago+l.pago); g.saldo = r2(g.saldo+l.saldo); g.registros++; g.itens.push(l); if(!g.destinoId && l.destinoId) g.destinoId = l.destinoId; });
  return ordem.sort(function(a, b){ return (a.ate||"9999").localeCompare(b.ate||"9999") || b.saldo-a.saldo; });
}
function prestadoresProducaoPf(pf, cp, todos){
  if(!pf || !pf.fornecedores || !pf.pedidos) return [];
  var atual = mesAtual();
  return consolidarProducaoPf(linhasProducaoPf(pf, cp)).filter(function(g){ return g.saldo>0.005 || (todos && String(g.ate).slice(0, 7)===atual); })
    .sort(function(a, b){ return (a.ate||"9999").localeCompare(b.ate||"9999") || b.saldo-a.saldo; });
}
// PRESTADORES DE SERVIÇO NA ABA PAGAMENTOS DO DIRECIONAR (Lucas, 01/12/2026: "não aparece todos com conta em aberto para dezembro"): os prestadores que NÃO são da Produção externa
// (segurança, serviço pontual, outros) entram com uma linha por data de pagamento (janela), com o que falta. Mesmo período dos fornecedores: mês atual e 3 meses antes.
// janela = chave da data, para o Pix abater essa data (Higor tem 06/12 e 20/12). Destino PRESTADOR achado pelo nome (destinoDoPrestador; sem ele, pelo primeiro nome).
function prestadoresServicoPf(pf, cp, todos, mesAte){
  if(!pf || !pf.fornecedores || !pf.pedidos) return [];
  var atual = mesAtual(), desde = mesMais(atual, -3), out = [], topo = mesAte || atual;   // mesAte (29/12/2026): a lista de leitura do Direcionar também mostra os meses seguintes
  pf.fornecedores.forEach(function(f){
    if(!ehPrestador(f) || ehProdPecas(f)) return;
    var d = destinoPrestadorOuPrimeiro(cp, f.nome, ehRepresentante(f));
    janelasDoForn(pf, f.id).forEach(function(j){
      if(j.mes>topo || j.mes<desde) return;
      var pago = Math.min(pagoJanela(pf, j.chave), j.total), falta = Math.round(Math.max(0, j.total-pago)*100)/100;
      if(!(falta>0.005) && !(todos && j.mes===atual)) return;
      out.push({id:"ps"+f.id+"-"+j.limite, nome:f.nome, nomePainel:nomeCurtoPessoa(f.nome), nomeCompleto:f.nome, tipoPainel:tipoObrigacao(pf, f.id, j), aPagar:j.total, pago:pago, saldo:falta, ate:j.limite, obs:"", destinoId:d ? d.id : "", pontual:false, janela:j.chave, prestador:true, representante:ehRepresentante(f)});   // representante: bloco próprio no seletor (Lucas, 02/12/2026)
    });
  });
  return out.sort(function(a, b){ return (a.ate||"9999").localeCompare(b.ate||"9999") || b.saldo-a.saldo; });
}
// Devedores (24/10/2026): quem mais recebe da Sorelly no mês e ainda falta pagar — prestadores pequenos e sócios. Mesma planilha, linhas que não são fornecedor de peça.
function devedoresDoMes(cp){
  trazer(); if(!LOCAL) return [];
  var cap = function(n){ return String(n).toLowerCase().replace(/(^|\s)(\S)/g, function(m, a, b){ return a+b.toUpperCase(); }); };
  return LOCAL.itens.filter(function(i){ return i.saldo>0.005 && !(i.tipo==="fornecedor" && ALIAS.some(function(a){ return a[0].test(i.nome); })); }).map(function(i, k){
    var pri = String(i.nome).toLowerCase().split(" ")[0], d = cp ? cp.destinos.filter(function(z){ return z.ativo && z.tipo!=="FORNECEDOR" && z.tipo!=="CNPJ" && String(z.nome).toLowerCase().split(" ")[0]===pri; })[0] : null;
    return {id:"dv"+k, nome:cap(i.nome), grupo:i.tipo==="socio" ? "Sócio" : "Prestador", saldo:i.saldo, ate:i.ate||"", obs:i.obs||"", destinoId:d ? d.id : ""};
  }).sort(function(a, b){ return a.grupo.localeCompare(b.grupo) || b.saldo-a.saldo; });
}
var mesDosDados = function(){ trazer(); return LOCAL ? LOCAL.mes : ""; };
var geradoEm = function(){ trazer(); return LOCAL ? LOCAL.geradoEm : ""; };
// desconto estimado do cartão da Pontual (média dos 3 últimos meses da aba de negociações)
var descontoCartao = function(){ trazer(); return LOCAL && LOCAL.cartao ? LOCAL.cartao.mediaUltimos3 : 10; };
// ADIANTAR PRÓXIMO MÊS (Lucas, 30/11/2026: "consiga escolher adiantar algum fornecedor"): datas de pagamento com saldo em aberto DEPOIS do corte da lista normal (hoje+15 dias) até o fim do mês seguinte.
// Fornecedores e prestadores de serviço; um item por data de pagamento (chave da janela), para o Pix cair nessa data e não na mais antiga em aberto.
function adiantaveisPf(pf, cp, depoisDe){
  if(!pf || !pf.fornecedores || !pf.pedidos) return [];
  var ate = mesMais(mesAtual(), 1), out = [];
  pf.fornecedores.forEach(function(f){
    var prest = ehPrestador(f); if(f.tipo!=="fornecedor" && !prest) return;
    var dest = null;
    if(prest) dest = destinoPrestadorOuPrimeiro(cp, f.nome, ehRepresentante(f));
    else { var al = ALIAS.filter(function(a){ return a[0].test(f.nome); })[0], base0 = al ? al[1] : f.nome; dest = cp && cp.destinos ? cp.destinos.filter(function(z){ return z.ativo && z.nome.toLowerCase().indexOf(base0.toLowerCase())===0; })[0] : null; }
    var base = prest ? f.nome : ((ALIAS.filter(function(a){ return a[0].test(f.nome); })[0] || [0, f.nome])[1]), todas = janelasDoForn(pf, f.id);
    todas.filter(function(j){ return j.limite>depoisDe && j.mes<=ate; }).forEach(function(j){
      var falta = Math.max(0, j.total-Math.min(pagoJanela(pf, j.chave), j.total)); if(!(falta>0.005)) return;
      out.push({nome:nomeJanela(base, todas.filter(function(x){ return x.mes===j.mes; }), j), saldo:Math.round(falta*100)/100, ate:j.limite, chave:j.chave, destinoId:dest ? dest.id : "", prestador:prest, representante:prest && ehRepresentante(f)});
    });
  });
  return out.sort(function(a, b){ return a.ate.localeCompare(b.ate) || a.nome.localeCompare(b.nome); });
}
// Pagamentos para fornecedores (Marcus, 01/12/2026, troca a regra de 15 dias): vencidos em aberto + tudo até a data MAIS DISTANTE entre o último dia do mês atual e hoje + 10 dias corridos (inclusive). Data de São Paulo.
// 01/12 vai até 31/12; 21/11 até 01/12; 22/12 até 01/01.
var DIAS_FORN = 10;
function hojeSP(){ try { return new Intl.DateTimeFormat("en-CA", {timeZone:"America/Sao_Paulo", year:"numeric", month:"2-digit", day:"2-digit"}).format(new Date()); } catch(x){ return hojeIso(); } }
function limiteFornecedor(hoje){
  var h = hoje || hojeSP(), a = h.split("-").map(Number), fim = a[0]+"-"+String(a[1]).padStart(2, "0")+"-"+String(new Date(a[0], a[1], 0).getDate()).padStart(2, "0"), mais = addDias(h, DIAS_FORN);
  // 29/12/2026 (Marcus): do dia 20 em diante o horizonte do Pix sobe até o FIM do mês seguinte (29/12 vai até 31/01); a tela, a posição e a trava do servidor usam esta mesma função.
  var fimSeg = "";
  if(a[2]>=20){ var m2 = a[1]===12 ? 1 : a[1]+1, a2 = a[1]===12 ? a[0]+1 : a[0]; fimSeg = a2+"-"+String(m2).padStart(2, "0")+"-"+String(new Date(a2, m2, 0).getDate()).padStart(2, "0"); }
  var lim = mais>fim ? mais : fim;
  return fimSeg>lim ? fimSeg : lim;
}
// LISTA DE LEITURA do bloco "Fornecedores e prestadores" (Marcus, 29/12/2026): do dia 20 em diante a lista sobe até o FIM do mês seguinte (29/12 vai até 31/01); antes do dia 20 vai até o fim do mês atual.
// Nunca fica abaixo do horizonte do Pix (limiteFornecedor). Além do horizonte a linha é só para ler: o Pix dessas datas segue pelo Adiantar próximo mês.
// MIN_ADIANTE: a lista sempre mostra pelo menos 10 dívidas em aberto à frente; se faltar, entram as próximas por data (até 4 meses).
var MIN_ADIANTE = 10;
function limiteListaFornecedor(hoje){
  var h = hoje || hojeSP(), a = h.split("-").map(Number), p2 = function(n){ return String(n).padStart(2, "0"); };
  var mesFim = a[2]>=20 ? (a[1]===12 ? [a[0]+1, 1] : [a[0], a[1]+1]) : [a[0], a[1]], fim = mesFim[0]+"-"+p2(mesFim[1])+"-"+p2(new Date(mesFim[0], mesFim[1], 0).getDate()), base = limiteFornecedor(h);
  return fim>base ? fim : base;
}
function fimDoMes(iso, mais){ var a = iso.split("-").map(Number), d = new Date(a[0], a[1]+mais, 0); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2, "0")+"-"+String(d.getDate()).padStart(2, "0"); }
export { MIN_ADIANTE, limiteListaFornecedor, fimDoMes, nomeCurtoPessoa, adiantaveisPf, DIAS_FORN, hojeSP, limiteFornecedor, nomeJanela, prestadoresProducaoPf, consolidarProducaoPf, linhasProducaoPf, prestadoresServicoPf, definirPfMes, devedoresDoMes, fornecedoresDoMes, fornecedoresDoMesPf, prestadoresAbertosPf, descontoCartao, mesDosDados, geradoEm };
