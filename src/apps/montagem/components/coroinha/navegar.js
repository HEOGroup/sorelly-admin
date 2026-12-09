// Sorelly Admin · montagem — components/coroinha/navegar.js
// "Mostrar onde clicar" do Coroinha (09/12/2026, pedido do Leonardo): ponte entre o Coroinha e o menu do sistema.
// O App registra aqui as telas que a pessoa pode abrir (o mesmo filtro de acesso do menu) e como abrir cada uma.
// O Coroinha só ABRE telas (como se a pessoa clicasse no menu); nunca grava nada.
var nav = null;   // {telas: () => [{caminho:"Setor › Grupo › Tela", no, setorId}], abrir: (item) => void}

export function registrarNavegacao(n){ nav = n; }

var norm = function(t){ return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s*(›|>|\/|»)\s*/g, " › ").replace(/[▾▸]/g, "").replace(/\s+/g, " ").trim(); };

function todas(){ try { return nav ? nav.telas() : []; } catch(x){ return []; } }

// caminhos de todas as telas que a pessoa pode abrir (vão para o Coroinha saber o nome exato de cada uma)
export function listarTelas(){ return todas().map(function(x){ return x.caminho; }); }

// acha a tela pelo caminho que o Coroinha mandou (exato, final do caminho, nome da tela ou parte do nome)
export function acharTela(caminho){
  var q = norm(caminho); if(!q) return null;
  var l = todas().map(function(x){ var c = norm(x.caminho); return {x:x, c:c, ult:c.split(" › ").pop()}; });
  var ultQ = q.split(" › ").pop();
  var r = l.find(function(t){ return t.c===q; })
    || l.find(function(t){ return t.c.slice(-(q.length+3))===" › "+q; })
    || l.find(function(t){ return t.ult===ultQ; })
    || l.find(function(t){ return ultQ.length>=4 && t.ult.indexOf(ultQ)>=0; });
  return r ? r.x : null;
}

// abre a tela; devolve o nome dela ou null se a pessoa não tem essa tela
export function abrirTelaPorCaminho(caminho){
  var t = acharTela(caminho);
  if(!t || !nav) return null;
  try { nav.abrir(t); } catch(x){ return null; }
  return t.no.nome;
}
