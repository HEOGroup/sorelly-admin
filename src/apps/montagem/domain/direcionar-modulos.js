// Sorelly Admin · montagem — domain/direcionar-modulos.js
// DIRECIONAR: O QUE O PIX CONFIRMADO PRECISA TER CARREGADO (20/12/2026, falha de integridade).
// Confirmar um Pix no Direcionar cria sozinho o lançamento em Negociações (módulo pf) e o Pix ou o repasse da Família (módulo ff). O destino sai das Contas (módulo cp).
// Se um desses módulos ainda não veio do servidor na hora do clique, a confirmação gravava o Pix como "direcionado" e NENHUM lançamento nascia, sem aviso
// (o que nascia ficava só na memória da tela e a primeira leitura do servidor passava por cima).
// Regra: a confirmação inteira é recusada ANTES de mudar qualquer coisa. Nada de confirmação pela metade. O mesmo vale para Reabrir (senão o lançamento ficava órfão).
// Os critérios abaixo são os MESMOS que o reducer usa para criar cada lançamento (state/reducer.js, case "DP"): ele chama estas funções, então a trava e a ponte não divergem.
import { estadoModulo } from "@/apps/montagem/lib/sync-modulos";
import { destinoSocioDaParte } from "@/apps/montagem/domain/pix-ja-pago-familia";
import { partesJaPagas, destinosJaPagos } from "@/apps/montagem/domain/pix-ja-pago-fornecedor";

// ---------- critérios (puros) ----------
/** destino que vira lançamento em Negociações (pf): fornecedor, representante ou prestador da EMPRESA (prestador da família tem caminho próprio). Vale para Pix, link e maquininha. */
function destinoVaiParaNegociacoes(dest){ return !!dest && (dest.tipo==="FORNECEDOR" || dest.tipo==="REPRESENTANTE" || (dest.tipo==="PRESTADOR" && !dest.prestFamId)); }
/** só Pix abate dívida da Família: link e maquininha não */
function divisaoEhPix(d){ return !(d && d.via && d.via!=="pix"); }
/** divisão que vira repasse do prestador da FAMÍLIA (ff.repasses) */
function divisaoViraRepasseFamilia(dest, d){ return !!dest && !!dest.prestFamId && divisaoEhPix(d); }
/** divisão que vira Pix do sócio na FAMÍLIA (ff.pix). Pedido de demonstração (pix.demo) não lança. */
function divisaoViraPixFamilia(dest, d){ return !!dest && dest.tipo==="FAMILIA" && !!dest.personaId && !dest.prestFamId && divisaoEhPix(d); }

/** módulos que este pedido usa ao ser confirmado (ou reaberto): {cp, pf, ff}. destinos = cp.destinos. */
function modulosDoPix(pix, destinos){
  var o = {cp:false, pf:false, ff:false};
  ((pix && pix.divisoes) || []).forEach(function(d){ if(!d || !d.destinoId) return; o.cp = true;   // sem as Contas não dá para saber o tipo do destino
    var dest = (destinos || []).filter(function(z){ return z && z.id===d.destinoId; })[0]; if(!dest) return;
    if(destinoVaiParaNegociacoes(dest)) o.pf = true;
    if(divisaoViraRepasseFamilia(dest, d) || (!pix.demo && divisaoViraPixFamilia(dest, d))) o.ff = true; });
  return o;
}

var NOME = {cp:"As contas ainda não carregaram", pf:"Negociações ainda não carregou", ff:"A Família ainda não carregou"};
var SEM_ACESSO = {cp:"Sua conta não abre as Contas", pf:"Sua conta não abre Negociações", ff:"Sua conta não abre a Família"};
/**
 * O que falta para confirmar (ou reabrir) este pedido. null = pode seguir. Senão {modulo, estado, msg}.
 *  estadoDe(modulo) → "ok" | "carregando" | "sem_acesso". acao = "confirme" (padrão) ou "reabra".
 *  As Contas vêm primeiro: sem elas o tipo do destino é desconhecido e nada pode ser decidido.
 */
function faltaParaDirecionar(pix, destinos, estadoDe, acao){
  var precisa = modulosDoPix(pix, destinos), ordem = ["cp", "pf", "ff"], verbo = acao==="reabra" ? "reabra" : "confirme";
  for(var i = 0; i<ordem.length; i++){ var m = ordem[i]; if(!precisa[m]) continue; var est = estadoDe(m);
    if(est==="carregando") return {modulo:m, estado:est, msg:NOME[m]+". Espere a tela atualizar e "+verbo+" de novo."};
    if(est==="sem_acesso") return {modulo:m, estado:est, msg:SEM_ACESSO[m]+". Este Pix precisa de quem abre. Nada foi gravado."}; }
  return null;
}

// ---------- leitura do estado dos módulos ----------
// A marca "já veio do servidor" fica na sincronização (lib/sync-modulos.js, estadoModulo): sem servidor ou sem login conta como carregado (o estado da tela é o próprio dado).
// Ela não fica no estado nem no navegador: uma chave nova no estado iria para o servidor dentro do módulo "nav" e marcaria os outros computadores como carregados.
var leitor = null;
function estadoDoModulo(c){ if(leitor) return leitor(c); return estadoModulo(c).pronto ? "ok" : "carregando"; }
/** SÓ PARA TESTE: troca quem responde o estado de cada módulo (null volta à sincronização de verdade). */
function trocarLeitorDeModulos(fn){ leitor = typeof fn==="function" ? fn : null; }
/** atalho do reducer: o que falta para confirmar ou reabrir, lendo o estado real dos módulos */
function faltaCarregar(pix, destinos, acao){ return faltaParaDirecionar(pix, destinos, estadoDoModulo, acao); }
/** PIX JÁ PAGO (22/12/2026): sem divisão, o destino está na parte do acerto. Mensagem se Negociações ainda não carregou e este Pix mexe nela; "" = pode seguir. */
function faltaParaPixJaPago(dps, lf, destinos, acao){
  if(estadoDoModulo("ff")==="carregando" && (dps || []).some(function(p){ return partesJaPagas(p, lf).some(function(x){ return !!destinoSocioDaParte(x.pt, destinos); }); })) return NOME.ff+". Espere a tela atualizar e "+(acao==="reabra" ? "reabra" : "faça")+" de novo.";   // 22/12/2026: conta de sócio lança na Família
  if(!destinosJaPagos(dps, lf, destinos).some(destinoVaiParaNegociacoes)) return "";
  var est = estadoDoModulo("pf"); return est==="carregando" ? NOME.pf+". Espere a tela atualizar e "+(acao==="reabra" ? "reabra" : "faça")+" de novo." : est==="sem_acesso" ? SEM_ACESSO.pf+". Este Pix precisa de quem abre. Nada foi gravado." : ""; }

export { faltaParaPixJaPago, destinoVaiParaNegociacoes, divisaoEhPix, divisaoViraRepasseFamilia, divisaoViraPixFamilia, modulosDoPix, faltaParaDirecionar, estadoDoModulo, trocarLeitorDeModulos, faltaCarregar };
