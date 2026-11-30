// Sorelly Admin · montagem — lib/pago-por-revendedora.js
// UM PAGAMENTO, DUAS TELAS (Marcus, 30/11/2026): quando a REVENDEDORA paga uma conta da Sorelly (ex.: Karine fez o Pix de R$ 72,00 para a Michele), o mesmo registro nasce de dois lados:
//   1) Contas a receber: o Pix da revendedora (módulo contasreceber, com comprovante). É o que abate o saldo dela no acerto.
//   2) Contas a pagar: a baixa da conta (s.cpe.baixas) e, se existir, a parcela do pedido do Financeiro (pf). Não mexe em conta bancária da Sorelly.
// Os dois lados levam o MESMO pgId. Segundo clique ou nova tentativa não duplica: o servidor e o reducer devolvem o que já existe e só completam o lado que faltou.
import { chamar } from "@/apps/montagem/lib/api";
import { enviarAnexo, lerArquivo } from "@/apps/montagem/lib/anexo";
import { pfReduz } from "@/apps/montagem/domain/pf";
import { nomeDe } from "@/apps/montagem/domain/equipe";

var r2 = function(n){ return Math.round((Number(n)||0)*100)/100; };
var dmy4 = function(iso){ return iso ? iso.slice(8, 10)+"/"+iso.slice(5, 7)+"/"+iso.slice(0, 4) : ""; };

function novoPgId(){ return "pg"+Date.now().toString(36)+Math.random().toString(36).slice(2, 7); }

// o pedido do Financeiro (pf) que a conta "prod-casa|Nome|data" representa: mesmo texto do número do pedido
function pedidoDaConta(pf, lanc){
  if(!pf || !lanc || String(lanc.id).indexOf("prod-casa|")!==0) return null;
  var num = "Produção externa · "+lanc.forn+" · "+dmy4(lanc.venc);
  return ((pf.pedidos) || []).filter(function(q){ return q.numero===num; })[0] || null;
}

// o: {pgId, lanc:{id, nome, valor, forn, venc}, rev:{cod, nome}, data, valor, arq (File) ou anexo ({key, nome, tipo}) }
// devolve Promise de {anexo, pedido: "baixado"|"ja"|"sem"}; o chamador guarda o anexo para a nova tentativa não enviar o arquivo duas vezes
function pagarPorRevendedora(cx, o){
  var s = cx.state, chave = "l|"+o.lanc.id, valor = r2(o.valor);
  var pre = o.anexo ? Promise.resolve(o.anexo) : o.arq ? lerArquivo(o.arq).then(function(a){ return enviarAnexo("contasreceber", a); }).then(function(sv){ return {key:sv.key, nome:sv.nome, tipo:sv.mime}; }) : Promise.resolve(null);
  return pre.then(function(an){
    return chamar("POST", "/contas-receber/antecipados", {acao:"lancar", pgId:o.pgId, data:o.data, valor:valor, cod:o.rev.cod, tipo:o.tipo==="outro" ? "outro" : "antes", acerto:o.acerto || null, pagador:o.pagador || "", forma:"pix", semDestino:true, destinoNome:o.lanc.nome, obrigacao:{chave:chave, desc:o.lanc.nome}, key:an ? an.key : "", nome:an ? an.nome : "", compTipo:an ? an.tipo : ""})
      .then(function(r){
        cx.dispatch({type:"CPE_BAIXA", baixas:[{id:"bx"+o.pgId, pgId:o.pgId, chave:chave, data:o.data, forma:"PIX", conta:"", contaNome:"Pix de "+o.rev.nome+" (acerto dela)", principal:valor, juros:0, multa:0, desc:0, obs:"Pago pela revendedora "+o.rev.nome+" · abate o acerto dela", pagoPor:{cod:String(o.rev.cod), nome:o.rev.nome}, antecipadoId:r.id, comprovante:null, por:s.usuario, em:Date.now(), desc_txt:o.lanc.nome}]});
        var ped = pedidoDaConta(s.pf, o.lanc), ix = ped ? (ped.parcelas || []).findIndex(function(q){ return q.status!=="Pago"; }) : -1, pedido = "sem";
        if(ped){ pedido = "ja"; if(ix>=0){ var d2 = {type:"PF", op:"parcela_baixa", por:nomeDe(s.usuario), pedId:ped.id, idx:ix}, rr = pfReduz(s, d2); if(rr.patch && rr.patch.pf){ cx.dispatch(d2); pedido = "baixado"; } } }
        return {anexo:an, pedido:pedido, id:r.id};
      });
  });
}

export { novoPgId, pedidoDaConta, pagarPorRevendedora };
