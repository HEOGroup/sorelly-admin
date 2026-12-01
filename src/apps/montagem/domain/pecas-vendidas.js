// Sorelly Admin — domain/pecas-vendidas.js
// PEÇAS VENDIDAS DO ACERTO (Marcus, 30/11/2026, urgente: "disponibilizar as peças vendidas no Consolidado"). Arquivo PURO (sem React): a ficha do Consolidado e o teste usam esta mesma função.
// Fonte oficial: o acerto GRAVADO (registro em s.acertosConsignado). A bipagem da devolução grava, por condicional, o que VOLTOU (formSnapshot.devolucaoBip.lidos = {"condicional|código": quantidade})
// e os totais (resumo.vendidas, resumo.valorVendido, resumo.materiais). A lista de peças de cada condicional (código, quantidade, valor unitário) vem da DevMaster, só leitura (rota /api/consolidado/pecas-condicionais).
// Conta: vendida = o que SAIU na condicional menos o que VOLTOU na bipagem (a mesma conta de mobile/conf-devolucao.js). Nada é recalculado fora disso.
//   - Material cobrado (MP e MU, menos a flanela MP0062) NÃO é venda: sai da lista e aparece só como "materiais" (a cobrança à parte do acerto). A flanela é peça vendida (decisão de 28/11/2026).
//   - Brinde e troca são lançamentos à parte do acerto: a peça só ganha a marca "Também brinde" ou "Também troca" quando o mesmo código aparece nas listas lançadas; nada é descontado aqui.
//   - O resultado é conferido com o que a bipagem gravou (valor vendido e quantidade): "confere" é true ou false, nunca escondido.
import { ehMaterialCobrado } from "@/apps/montagem/domain/conferencia-pecas";

var r2 = function(n){ return Math.round((Number(n)||0)*100)/100; };
var bipDe = function(reg){ return ((reg && reg.formSnapshot) || {}).devolucaoBip || null; };

// números das condicionais do acerto: as da bipagem; sem elas, as selecionadas no acerto
function condsDoAcerto(reg){
  var bip = bipDe(reg), rs = bip && bip.resumo, lista = rs && rs.conds && rs.conds.length ? rs.conds : ((reg && reg.condicionaisSelecionadas) || []);
  return lista.map(String).filter(function(c, i, a){ return c && a.indexOf(c)===i; });
}

// itens = {"095400": [{codigo, desc, valor, qtd}]} (resposta da rota). Sem o objeto: estado "carregando".
function pecasVendidasDoAcerto(reg, itens){
  var bip = bipDe(reg), rs = bip && bip.resumo, gravado = {vendidas:rs && rs.vendidas!=null ? Number(rs.vendidas) : null, valor:rs && rs.valorVendido!=null ? r2(rs.valorVendido) : null, materiais:rs && rs.materiais!=null ? r2(rs.materiais) : null};
  if(!bip || !bip.lidos){
    // acerto sem bipagem da devolução (acerto antigo ou digitado): só existem os totais digitados, sem lista de peças
    return {estado:"semBip", linhas:[], pecas:reg && reg.pecasVendidas!=null ? Number(reg.pecasVendidas) : null, valor:reg && reg.vendaBruta!=null ? r2(reg.vendaBruta) : null, materiais:{qtd:0, valor:0}, gravado:gravado, confere:null, dif:0, conds:[]};
  }
  var conds = condsDoAcerto(reg);
  if(!itens) return {estado:"carregando", linhas:[], pecas:null, valor:null, materiais:{qtd:0, valor:0}, gravado:gravado, confere:null, dif:0, conds:conds};
  var semLista = conds.filter(function(c){ return !(itens[c] && itens[c].length); });
  if(!conds.length || semLista.length) return {estado:"semItens", linhas:[], pecas:null, valor:null, materiais:{qtd:0, valor:0}, gravado:gravado, confere:null, dif:0, conds:conds, semLista:semLista};
  var brindes = {}, trocas = {};
  ((reg && reg.brindesLancados) || (reg && reg.formSnapshot && reg.formSnapshot.brindes) || []).forEach(function(b){ if(b && b.codigo) brindes[String(b.codigo).toUpperCase()] = true; });
  ((reg && reg.trocas) || []).forEach(function(t){ if(t){ if(t.antigaCod) trocas[String(t.antigaCod).toUpperCase()] = true; if(t.novaCod) trocas[String(t.novaCod).toUpperCase()] = true; } });
  // A conta se repete em até 3 regras de material, porque acertos de antes de 28/11/2026 foram gravados com a regra da época. Vale a PRIMEIRA que bate com o gravado; se nenhuma bate, vale a atual e o aviso de diferença aparece.
  //   atual: MP/MU (menos a flanela MP0062) é material cobrado; a flanela é venda | flanela-material: toda MP/MU é material, inclusive a flanela (antes de 28/11) | tudo-venda: o material ainda entrava no valor vendido (antes da separação)
  var calcula = function(regra){
    var por = {}, ordem = [], matQtd = 0, matValor = 0, matPor = {}, matOrdem = [];
    conds.forEach(function(c){
      var vistos = {};   // mesma regra de unir(): o mesmo código na mesma condicional vira um item só, com a quantidade somada e o valor da primeira linha
      itens[c].forEach(function(i){ var k = String(i.codigo||"").toUpperCase(); if(vistos[k]){ vistos[k].qtd += (Number(i.qtd)||0); } else vistos[k] = {codigo:i.codigo, desc:i.desc||"", valor:Number(i.valor)||0, qtd:Number(i.qtd)||0}; });
      Object.keys(vistos).forEach(function(k){
        var i = vistos[k], lido = Math.min(i.qtd, Number(bip.lidos[c+"|"+i.codigo])||0), q = i.qtd-lido;
        if(q<=0) return;
        var mat = regra==="tudo-venda" ? false : regra==="flanela-material" ? /^(MP|MU)/.test(String(i.codigo).toUpperCase()) : ehMaterialCobrado(i.codigo);
        if(mat){ matQtd += q; matValor += q*i.valor; var mk = k+"|"+i.valor; if(!matPor[mk]){ matPor[mk] = {codigo:i.codigo, desc:i.desc, valor:i.valor, qtd:0, conds:[]}; matOrdem.push(mk); } matPor[mk].qtd += q; if(matPor[mk].conds.indexOf(c)<0) matPor[mk].conds.push(c); return; }
        var ch = k+"|"+i.valor;
        if(!por[ch]){ por[ch] = {codigo:i.codigo, desc:i.desc, valor:i.valor, qtd:0, conds:[]}; ordem.push(ch); }
        por[ch].qtd += q; if(por[ch].conds.indexOf(c)<0) por[ch].conds.push(c);
      });
    });
    var linhas = ordem.map(function(ch){ var x = por[ch], cod = String(x.codigo).toUpperCase(); return {codigo:x.codigo, desc:x.desc, qtd:x.qtd, valor:r2(x.valor), total:r2(x.qtd*x.valor), conds:x.conds, cat:/bolsinha|sacolinha/i.test(x.desc||"") ? "Bolsinhas" : "Semijoias", marca:brindes[cod] ? "Também brinde" : trocas[cod] ? "Também troca" : ""}; })
      .sort(function(a, b){ return String(a.codigo).localeCompare(String(b.codigo)); });
    var mats = matOrdem.map(function(ch){ var x = matPor[ch]; return {codigo:x.codigo, desc:x.desc, qtd:x.qtd, valor:r2(x.valor), total:r2(x.qtd*x.valor), conds:x.conds, cat:"Materiais de apoio", marca:""}; }).sort(function(a, b){ return String(a.codigo).localeCompare(String(b.codigo)); });
    var pecas = linhas.reduce(function(t2, l){ return t2+l.qtd; }, 0), valor = r2(linhas.reduce(function(t2, l){ return t2+l.total; }, 0));
    var dif = gravado.valor!=null ? r2(valor-gravado.valor) : 0;
    return {regra:regra, linhas:linhas, mats:mats, pecas:pecas, valor:valor, matQtd:matQtd, matValor:r2(matValor), dif:dif,
      confere:gravado.valor==null ? null : Math.abs(dif)<0.01 && (gravado.vendidas==null || gravado.vendidas===pecas+matQtd)};
  };
  var tentativas = ["atual", "flanela-material", "tudo-venda"].map(calcula), c0 = tentativas.filter(function(x){ return x.confere; })[0] || tentativas[0];
  var linhas = c0.linhas, pecas = c0.pecas, valor = c0.valor, matQtd = c0.matQtd, matValor = c0.matValor, dif = c0.dif, confere = c0.confere;
  return {estado:"ok", linhas:linhas, materiaisLinhas:c0.mats, pecas:pecas, valor:valor, materiais:{qtd:matQtd, valor:matValor}, gravado:gravado, confere:confere, dif:dif, conds:conds, regra:c0.regra};
}

// condicionais que ainda faltam buscar na DevMaster para os acertos dados (sem repetir)
function condsParaBuscar(regs){
  var o = {}; (regs||[]).forEach(function(r){ if(bipDe(r) && bipDe(r).lidos) condsDoAcerto(r).forEach(function(c){ o[c] = true; }); });
  return Object.keys(o);
}

// PEÇAS RETORNADAS (30/11/2026): o que a bipagem da devolução marcou como voltou (formSnapshot.devolucaoBip.lidos), com o valor da condicional. Mesmos estados de pecasVendidasDoAcerto.
function pecasRetornadasDoAcerto(reg, itens){
  var bip = bipDe(reg);
  if(!bip || !bip.lidos) return {estado:"semBip", linhas:[], pecas:0, valor:0};
  var conds = condsDoAcerto(reg);
  if(!itens) return {estado:"carregando", linhas:[], pecas:0, valor:0};
  var por = {}, ordem = [];
  conds.forEach(function(c){
    var vistos = {};
    (itens[c]||[]).forEach(function(i){ var k = String(i.codigo||"").toUpperCase(); if(vistos[k]) vistos[k].qtd += (Number(i.qtd)||0); else vistos[k] = {codigo:i.codigo, desc:i.desc||"", valor:Number(i.valor)||0, qtd:Number(i.qtd)||0}; });
    Object.keys(vistos).forEach(function(k){
      var i = vistos[k], q = Math.min(i.qtd, Number(bip.lidos[c+"|"+i.codigo])||0); if(q<=0) return;
      var ch = k+"|"+i.valor; if(!por[ch]){ por[ch] = {codigo:i.codigo, desc:i.desc, valor:i.valor, qtd:0}; ordem.push(ch); } por[ch].qtd += q; });
  });
  var linhas = ordem.map(function(ch){ var x = por[ch]; return {codigo:x.codigo, desc:x.desc, qtd:x.qtd, valor:r2(x.valor), total:r2(x.qtd*x.valor)}; }).sort(function(a, b){ return String(a.codigo).localeCompare(String(b.codigo)); });
  return {estado:"ok", linhas:linhas, pecas:linhas.reduce(function(t, l){ return t+l.qtd; }, 0), valor:r2(linhas.reduce(function(t, l){ return t+l.total; }, 0))};
}

// VALOR DO ACERTO POR PEÇA (Marcus, 01/12/2026): a ficha mostra, em cada peça vendida, o valor da peça e o valor que a Sorelly recebe por ela. SEM motor financeiro novo: usa só o que o acerto GRAVADO já tem.
//   - Semijoia (e bolsinha que está dentro da venda): total da peça x (100 - comissão efetiva do atendimento)%, a MESMA conta de calcularAcerto (consignado.js): venda líquida - comissão. A comissão efetiva (reg.comissaoPct) já traz faixa, remarcação e atraso.
//   - Material cobrado à parte (MP/MU, menos a flanela): cobrança integral, sem comissão e fora da base de comissão.
//   - Cada linha é arredondada em centavos. Nada é rateado: trocas e crédito de garantia NÃO têm valor por peça, então ficam fora; a conferência usa o acerto gravado menos o efeito das trocas e da garantia.
//   - Sem comissão gravada (reg.comissaoPct vazio): disponivel=false e nenhum valor é inventado.
function acertoPorPeca(pvx, reg){
  var disponivel = !!reg && reg.comissaoPct!=null && pvx && pvx.estado==="ok", pct = Number((reg && reg.comissaoPct) || 0), f = (100-pct)/100;
  var soma = function(ls){ return r2(ls.reduce(function(t, x){ return t+(x.acerto||0); }, 0)); };
  var linhas = ((pvx && pvx.linhas) || []).map(function(x){ return Object.assign({}, x, {acerto:disponivel ? r2(x.total*f) : null}); });
  var mats = ((pvx && pvx.materiaisLinhas) || []).map(function(x){ return Object.assign({}, x, {acerto:disponivel ? x.total : null}); });
  var out = {disponivel:disponivel, pct:pct, linhas:linhas, materiaisLinhas:mats, acerto:disponivel ? soma(linhas) : null, acertoMateriais:disponivel ? soma(mats) : null, esperado:null, dif:0, confere:null, ajuste:0};
  if(!disponivel || reg.valorAcerto==null || reg.vendaLiquida==null || reg.vendaBruta==null) return out;
  out.ajuste = r2(reg.vendaLiquida-reg.vendaBruta);   // trocas e crédito de garantia (sem valor por peça)
  out.esperado = r2(reg.valorAcerto-out.ajuste*f);
  out.dif = r2(out.acerto-out.esperado);
  out.confere = Math.abs(out.dif) <= 0.005*(linhas.length+1)+0.001;   // só a folga dos centavos de cada linha
  return out;
}

export { acertoPorPeca, pecasVendidasDoAcerto, pecasRetornadasDoAcerto, condsDoAcerto, condsParaBuscar };
