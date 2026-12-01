// Sorelly Admin · montagem — domain/getnet-pontual.js
// Regra do Marcus (02/12/2026): a Getnet do atendimento interno é da Pontual (CNPJ 46). Acerto com cartão nessa Getnet e Pix menor que R$ 1.000:
// o Pix prefere a conta da Pontual ou um fornecedor com dívida em aberto. Se duas opções servem e as regras não decidem, o Financeiro escolhe.
// R$ 1.000 ou mais: vale a regra de antes (este arquivo não decide). Função pura, sem import, para testar com dados isolados.
var r2 = function(v){ return Math.round(v*100)/100; };
var LIMITE_PIX = 1000;

// fornAbertos: [{nome, total, dMin:"AAAA-MM-DD", destinoId}] · hoje: "AAAA-MM-DD"
// devolve {aplica, rows:[{destinoId, valor, motivo, regra}], nota}
function destinoGetnetInterno(p){
  var out = {aplica:false, rows:[], nota:""};
  if(!p || p.origem!=="interno" || !p.cartaoGetnet) return out;
  var pix = r2(p.pixAcerto==null ? p.valor : p.pixAcerto);
  if(!(pix>0) || pix>=LIMITE_PIX-0.004) return out;   // R$ 1.000 exatos ou mais: regra vigente
  out.aplica = true;
  var valor = r2(p.valor), hoje = p.hoje || "", lista = (p.fornAbertos || []).filter(function(f){ return f.destinoId && f.total>0.004; });
  var ehPontual = function(f){ return /^Pontual/i.test(f.nome||""); };
  var data = function(f){ return f.dMin || "9999-12-31"; };
  // Pontual: a janela mais antiga em aberto; Pix grande o bastante (R$ 500 ou mais; na reta final, saldo até R$ 700 aceita R$ 300)
  var pont = lista.filter(ehPontual).sort(function(a, b){ return data(a).localeCompare(data(b)); })[0] || null;
  var opcoes = [];
  if(pont && (valor>=500-0.004 || (pont.total<=700+0.004 && valor>=300-0.004))) opcoes.push({f:pont, tipo:"pontual"});
  // outro fornecedor: quita a dívida inteira com este Pix (vencida ou valor exato)
  var outros = lista.filter(function(f){ return !ehPontual(f) && f.total<=valor+0.005 && ((f.dMin && f.dMin<hoje) || Math.abs(f.total-valor)<0.005); }).sort(function(a, b){ return data(a).localeCompare(data(b)); });
  if(outros.length){
    var primeiro = outros[0], empatados = outros.filter(function(f){ return data(f)===data(primeiro); });
    if(empatados.length===1) opcoes.push({f:primeiro, tipo:"outro"});
    else empatados.forEach(function(f){ opcoes.push({f:f, tipo:"outro"}); });
  }
  if(opcoes.length===1){
    var o = opcoes[0], f = o.f;
    out.rows.push({destinoId:f.destinoId, valor:valor, regra:5, motivo:"Cartão na Getnet (Pontual) e Pix de "+pix.toLocaleString("pt-BR", {style:"currency", currency:"BRL"})+": "+(o.tipo==="pontual" ? "conta da Pontual" : "fecha a dívida de "+f.nome)});
  } else if(opcoes.length>1){
    out.nota = "Mais de uma conta serve: "+opcoes.map(function(o){ return o.f.nome; }).join(" ou ")+". O Financeiro escolhe.";
  }
  return out;
}

export { destinoGetnetInterno, LIMITE_PIX };
