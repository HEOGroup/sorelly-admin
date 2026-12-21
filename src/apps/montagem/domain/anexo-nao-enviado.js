// Sorelly Admin · montagem — domain/anexo-nao-enviado.js
// COMPROVANTE ANEXADO QUE AINDA NÃO SAIU DO APARELHO (20/12/2026, rodada do Direcionar, causa do defeito "anexo preso na origem").
// A representante anexa o comprovante e, antes de o envio sair (sinal fraco, envio que falhou e vai ser repetido, ou os 0,3 s entre o toque e o envio), a leitura do servidor
// traz o MESMO pagamento mudado por outra pessoa (o Financeiro enviou a conta). A sincronização fica com a cópia do servidor (lib/sync-modulos.js, função receber): certo para conta,
// valor, divisão e confirmação, mas o arquivo dela saía da tela e nunca chegava ao Financeiro.
// Esta peça devolve a cópia do SERVIDOR com o anexo dela reaplicado. Regras:
//   - só o que ela mudou desde a última cópia confirmada (base): arquivo principal novo, trocado ou tirado, e os comprovantes a mais que ela juntou (rep:true);
//   - conta, valor, divisão, confirmação e tudo o mais ficam como vieram do servidor;
//   - quem aplica é a mesma regra da ação da tela (domain/comprovantes-rep.js): parte confirmada não muda; troca só quando o pagamento ainda pode trocar;
//   - se o arquivo do servidor já é outro (não é o que ela tinha visto), nada é reaplicado: vale o servidor e ela é avisada;
//   - pedido cancelado ou apagado não é tocado.
// Devolve null quando não há anexo dela para manter; senão {valor, soAnexo, faltou}:
//   valor   = o que a tela passa a ter (e envia no próximo envio, porque fica diferente da cópia confirmada);
//   soAnexo = a mudança dela era SÓ anexo (não há mais nada dela para avisar que se perdeu);
//   faltou  = parte do anexo dela não pôde entrar (pagamento já confirmado, arquivo já trocado no servidor, pagamento que saiu).
// Peça pura: serve à sincronização da tela e aos testes. Não grava nada.
import { comprovantePrincipal, comprovantesDaLinha, extrasRepDaLinha, comExtrasRep, repComprovante, mesmoArq, linhaDefinida } from "./comprovantes-rep.js";
import { anexosPresosNaOrigem } from "./anexo-rep-lancamento.js";

var ehObj = function(v){ return v!==null && typeof v==="object" && !Array.isArray(v); };
var canon = function(v){ if(Array.isArray(v)) return v.map(canon); if(ehObj(v)){ var o = {}; Object.keys(v).sort().forEach(function(k){ if(v[k]!==undefined) o[k] = canon(v[k]); }); return o; } return v; };
var igual = function(a, b){ try { return JSON.stringify(canon(a===undefined ? null : a))===JSON.stringify(canon(b===undefined ? null : b)); } catch(x){ return false; } };
var mesmo = function(a, b){ return (!a && !b) || (!!a && !!b && mesmoArq(a, b)); };
var linhaDoPid = function(lf, pid){ return ((lf && lf.linhas) || []).find(function(l){ return l && l.pid===pid; }) || null; };
// campos da parte que a ação "anexar comprovante" pode mexer (o arquivo, os arquivos a mais e as marcas de leitura e de troca que seguem o arquivo)
var CAMPOS_ANEXO = ["comprovante", "extras", "ia", "iaConta", "iaAviso", "leituraVelha", "compTrocas"];
var lancamentoSemAnexo = function(lf){
  if(!ehObj(lf)) return lf;
  return Object.assign({}, lf, {linhas:(lf.linhas || []).map(function(l){ if(!l) return l;
    return Object.assign({}, l, {partes:(l.partes || []).map(function(q){ if(!q) return q; var o = Object.assign({}, q); CAMPOS_ANEXO.forEach(function(f){ delete o[f]; });
      var fixos = (q.extras || []).filter(function(x){ return !(x && x.rep); }); if(fixos.length) o.extras = fixos; return o; })}); })});
};

// lançamento da representante (lf_LFR_P<kit>). opc.dpDe(pid) = o pedido do Direcionar desse pagamento (para a regra "pode trocar")
function manterNoLancamento(base, local, srv, opc){
  if(!ehObj(local) || !ehObj(srv) || srv.origem!=="rep" || local.origem!=="rep" || String(srv.id || "").indexOf("LFR_P")!==0 || srv.id!==local.id) return null;
  var kitId = String(srv.id).slice(5), atual = srv, mexeu = false, faltou = false, tinha = false;
  (local.linhas || []).forEach(function(l){
    if(!l || !l.pid) return;
    var b = linhaDoPid(base, l.pid), cL = comprovantePrincipal(l), cB = b ? comprovantePrincipal(b) : null, exL = extrasRepDaLinha(l), exB = b ? extrasRepDaLinha(b) : [];
    var novoArq = !!cL && !mesmo(cL, cB), tirou = !cL && !!cB && !!b;
    var mais = exL.filter(function(x){ return !exB.some(function(y){ return y.url===x.url; }); }), menos = exB.filter(function(x){ return !exL.some(function(y){ return y.url===x.url; }); });
    if(!novoArq && !tirou && !mais.length && !menos.length) return;
    tinha = true;
    var s0 = linhaDoPid(atual, l.pid); if(!s0){ faltou = true; return; }   // o pagamento saiu no servidor: nada a reaplicar
    var dp = opc && opc.dpDe ? opc.dpDe(l.pid) : null;
    if(dp && (dp._apagado || dp.status==="cancelado")){ faltou = true; return; }
    if(novoArq || tirou){
      var cS = comprovantePrincipal(s0);
      if(novoArq && mesmo(cS, cL)){ /* o arquivo dela já está no servidor */ }
      else if(!mesmo(cS, cB)) faltou = true;                                   // o arquivo do servidor não é o que ela tinha visto: vale o servidor
      else if(tirou && linhaDefinida(s0)) faltou = true;                       // conta já definida: o arquivo não sai mais pela tela dela
      else {
        var r = repComprovante([atual], kitId, l.pid, novoArq ? {nome:cL.nome, dados:cL.url || null} : null, dp), l2 = linhaDoPid(r.lancFin[0], l.pid);
        var entrou = novoArq ? comprovantesDaLinha(l2).some(function(c){ return mesmo(c, cL); }) : !comprovantePrincipal(l2);
        if(entrou){ atual = r.lancFin[0]; mexeu = true; } else faltou = true;
      }
    }
    if(mais.length || menos.length){
      var s1 = linhaDoPid(atual, l.pid), lista = extrasRepDaLinha(s1).filter(function(x){ return !menos.some(function(y){ return y.url===x.url; }); });
      mais.forEach(function(x){ if(!lista.some(function(y){ return y.url===x.url; })) lista.push(x); });
      var l3 = comExtrasRep(s1, lista), tem = extrasRepDaLinha(l3);
      if(mais.some(function(x){ return !tem.some(function(y){ return y.url===x.url; }); })) faltou = true;
      if(l3!==s1){ atual = Object.assign({}, atual, {linhas:atual.linhas.map(function(z){ return z===s1 ? l3 : z; })}); mexeu = true; }
    }
  });
  if(!tinha) return null;
  return {valor:mexeu ? atual : srv, soAnexo:!base || igual(lancamentoSemAnexo(base), lancamentoSemAnexo(local)), faltou:faltou};
}
// pedido do Direcionar (dp_r<pid>): a tela dela só grava ali o NOME do comprovante (reducer, rep_comp)
function manterNoPedido(base, local, srv){
  if(!ehObj(local) || !ehObj(srv) || !local.pid || local.origem!=="rep" || srv.pid!==local.pid) return null;
  var nome = function(x){ return (x && x.comprovante && x.comprovante.nome) || ""; }, nL = nome(local), nB = nome(base), nS = nome(srv);
  if(nL===nB) return null;
  var semComp = function(x){ if(!ehObj(x)) return x; var o = Object.assign({}, x); delete o.comprovante; delete o.comprovanteEm; return o; }, soAnexo = !base || igual(semComp(base), semComp(local));
  if(srv._apagado || srv.status==="cancelado") return {valor:srv, soAnexo:soAnexo, faltou:true};
  if(nS===nL) return {valor:srv, soAnexo:soAnexo, faltou:false};
  if(nS!==nB) return {valor:srv, soAnexo:soAnexo, faltou:true};   // o servidor já tem outro nome de arquivo: vale o servidor
  return {valor:Object.assign({}, srv, {comprovante:nL ? Object.assign({}, local.comprovante) : null}), soAnexo:soAnexo, faltou:false};
}
// COMPROVANTE QUE ESTÁ NO FORMULÁRIO DO ACERTO E NÃO ESTÁ NO LANÇAMENTO (20/12/2026, mesma causa). A tela dela (mobile/representante.js) só reenviava no "Finalizar" e só com a conta já recebida.
// Agora reenvia quando acontece: a conta chegou, o acerto foi aberto de novo, ou a leitura do servidor trouxe o pagamento sem o arquivo. É a MESMA ação de anexar (REP_PAG comprovante):
// não cria pedido, não pede novo pagamento, não muda conta nem valor; a tela mostra "Comprovante enviado ao financeiro".
// pagamentos = os do formulário do acerto | estadoDe(p) = estadoPagRep do pagamento | feitos = {pid: marca} do que esta tela já reenviou (um reenvio automático por arquivo:
// se o servidor recusar o arquivo, a tela não fica reenviando). Fica de fora: pagamento sem linha no lançamento, já com comprovante, já confirmado, juntado a outro, e anexo sem arquivo (só o nome ou só a marca do link).
// opc.lf = o lançamento dela (lf_LFR_P<kit>) e opc.dpDe(pid) = o pedido do Direcionar: com eles vale também a regra do servidor (domain/anexo-rep-lancamento.js, origem "rascunho"):
// o formulário só COMPLETA parte sem arquivo, nunca troca; pedido cancelado, arquivo marcado como incorreto, arquivo já substituído e comprovante tratado pela direção não voltam.
export function marcaDoAnexo(kitId, p){ var a = (p && p.anexo) || {}, d = String(a.dados || ""); return String(kitId || "")+"|"+String((p && p.pid) || "")+"|"+String(a.nome || "")+"|"+d.length+"|"+d.slice(-64); }
export function anexosParaReenviar(pagamentos, estadoDe, feitos, kitId, opc){
  var out = [], pode = null;
  if(opc && opc.lf){ var dps = {}; (pagamentos || []).forEach(function(p){ if(p && p.pid && opc.dpDe){ var x = opc.dpDe(p.pid); if(x) dps[p.pid] = x; } });
    pode = {}; anexosPresosNaOrigem(opc.lf, pagamentos || [], {de:"rascunho", dps:dps}).levar.forEach(function(x){ pode[x.pid] = 1; }); }
  (pagamentos || []).forEach(function(p){
    if(!p || !p.pid || p.juntadoA || !p.anexo || typeof p.anexo.dados!=="string" || !p.anexo.dados) return;
    var es = estadoDe(p); if(!es || es.comp || es.pago) return;
    if(pode && !pode[p.pid]) return;
    var marca = marcaDoAnexo(kitId, p); if(feitos && feitos[p.pid]===marca) return;
    out.push({pid:p.pid, anexo:p.anexo, marca:marca});
  });
  return out;
}
// k = chave do módulo pag | base = última cópia confirmada pelo servidor (null se nunca houve) | local = o que a tela tem | srv = o que a leitura trouxe
export function manterAnexoNaoEnviado(k, base, local, srv, opc){
  var c = String(k || "");
  if(c.indexOf("lf_LFR_P")===0) return manterNoLancamento(base, local, srv, opc);
  if(c.indexOf("dp_")===0) return manterNoPedido(base, local, srv);
  return null;
}
