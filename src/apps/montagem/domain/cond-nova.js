// CONDICIONAL NOVA DO PRÓXIMO MÊS (22/12/2026, Marcus): a bipagem do retorno só fecha com o número da condicional nova,
// e o sistema confere na DevMaster se ela traz as mesmas peças e o mesmo valor das peças do próximo mês do acerto.
// Conta pura (sem tela e sem rede): recebe as peças do acerto e a lista da DevMaster (rota /api/consolidado/pecas-condicionais).
function r2(n){ return Math.round((Number(n)||0)*100)/100; }
function chave(c){ return String(c||"").trim().toUpperCase(); }

// prox = códigos das peças do próximo mês (pode repetir o código); valores = valor de cada uma, na mesma ordem (ou null);
// itens = [{codigo, qtd, valor}] da condicional nova na DevMaster
function conferirCondNova(prox, valores, itens){
  var esp = {}, dm = {}, i;
  (prox||[]).forEach(function(c){ var k = chave(c); if(k) esp[k] = (esp[k]||0)+1; });
  (itens||[]).forEach(function(x){ var k = chave(x.codigo); if(k) dm[k] = (dm[k]||0)+(Number(x.qtd)||0); });
  var faltam = [], sobram = [];
  Object.keys(esp).forEach(function(k){ var f = esp[k]-(dm[k]||0); for(i=0;i<f;i++) faltam.push(k); });
  Object.keys(dm).forEach(function(k){ var s = dm[k]-(esp[k]||0); for(i=0;i<s;i++) sobram.push(k); });
  var nPecas = Object.keys(dm).reduce(function(t,k){ return t+dm[k]; }, 0);
  var valorDm = r2((itens||[]).reduce(function(t,x){ return t+(Number(x.qtd)||0)*(Number(x.valor)||0); }, 0));
  var temValores = Array.isArray(valores) && valores.length===(prox||[]).length && valores.length>0;
  var valorEsp = temValores ? r2(valores.reduce(function(t,v){ return t+(Number(v)||0); }, 0)) : null;
  var vazia = nPecas===0;
  var codigosOk = !vazia && faltam.length===0 && sobram.length===0;
  var valorOk = valorEsp==null ? true : Math.abs(valorDm-valorEsp)<0.01;
  var motivo = "";
  if(vazia) motivo = "A DevMaster não tem peças nessa condicional. Confira o número.";
  else if(!codigosOk) motivo = "As peças não batem."+(faltam.length ? " Faltam: "+faltam.join(", ")+"." : "")+(sobram.length ? " A mais: "+sobram.join(", ")+"." : "");
  else if(!valorOk) motivo = "O valor não bate: DevMaster "+valorDm+" e acerto "+valorEsp+".";
  return {ok:codigosOk && valorOk, vazia:vazia, faltam:faltam, sobram:sobram, pecas:nPecas, valorDm:valorDm, valorEsp:valorEsp, motivo:motivo};
}

// a bipagem do retorno pode fechar? (acerto com peças do próximo mês exige a condicional nova conferida)
function bipagemLiberada(r, rec){
  var prox = (r && r.pecasProxCodigos) || [];
  if(!rec || !rec.ok) return {ok:false, motivo:"Termine a conferência antes de bipar o retorno"};
  if(prox.length>0 && !(rec.condNova && rec.condNova.numero)) return {ok:false, motivo:"Gere a condicional nova na DevMaster e coloque o número na aba Próximo mês"};
  return {ok:true, motivo:""};
}

export { conferirCondNova, bipagemLiberada };
