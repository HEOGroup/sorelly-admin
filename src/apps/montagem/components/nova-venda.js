// Sorelly Admin — components/nova-venda.js
// ALERTA ALTO DE "NOVA VENDA" (Marcus, 12/11/2026): quando entra um pedido novo na fila do Direcionar (atendimento interno ou representante), quem confere pagamentos (o Lucas e quem a autorização
// financeiro_confere marcar) ouve um som forte e uma voz dizendo "Nova venda", e vê um aviso grande no lado direito da tela, em QUALQUER tela em que estiver. O aviso fica até clicar; o som e a voz tocam só 3 vezes (a cada 4 s) e depois o aviso fica calado na tela. Clicar leva ao Direcionar. Lê a fila que já vem do servidor (módulo pag), então chega em todos os computadores. Toca sempre, mesmo com as notificações do admin desligadas (é alerta de trabalho: o Lucas precisa ouvir).
// Só avisa pedido que chegou depois de a pessoa abrir o sistema (ou até 2 minutos antes), para não gritar com a fila antiga a cada recarga.
// Teste: o botão "Testar alerta" do Direcionar dispara o mesmo aviso com um pedido de mentira (nada é gravado).
import { Botao } from "@/apps/montagem/components/padrao-fin";
import { podeConferirPag } from "@/apps/montagem/domain/equipe";
import { BK } from "@/apps/montagem/lib/format";
import * as sons from "@/apps/montagem/lib/sons";
import { use } from "@/apps/montagem/state/context";
import { MONO } from "@/apps/montagem/ui/input";
import { vigiarPagamentos } from "@/apps/montagem/lib/sync-modulos";
import { e, useEffect, useRef, useState } from "@/shared/react";

var EVENTO_TESTE = "sorelly:teste-nova-venda";
var REPETE_MS = 4000, TOLERANCIA_MS = 120000, VEZES = 3;   // 19/11/2026 (Marcus): sirene + voz tocam SÓ 3 vezes (a cada 4 s); depois só o aviso fica na tela, calado, até alguém clicar
var CANAL = "sorelly:nova-venda";
// avisa as outras abas abertas do sistema neste computador que o alerta foi atendido (todas calam ao mesmo tempo)
function avisarAbas(){ try{ if(window.BroadcastChannel){ var c = new BroadcastChannel(CANAL); c.postMessage("atendido"); c.close(); } }catch(x){} }

// sirene curta e forte, feita pelo próprio navegador
function sirene(){
  try{ var ac = sons.contextoAudio(); if(!ac) return; var t0 = ac.currentTime;   // um contexto de áudio só para o sistema todo (30/11/2026)
    [[880,0,0.22],[1175,0.24,0.22],[880,0.48,0.22],[1175,0.72,0.22],[1568,0.96,0.5]].forEach(function(n){ var o = ac.createOscillator(), g = ac.createGain(); o.type = "square"; o.frequency.value = n[0]; o.connect(g); g.connect(ac.destination);
      var ini = t0+n[1]; g.gain.setValueAtTime(0.0001, ini); g.gain.exponentialRampToValueAtTime(0.6, ini+0.02); g.gain.exponentialRampToValueAtTime(0.0001, ini+n[2]); o.start(ini); o.stop(ini+n[2]+0.05); });
  }catch(x){}
}
// voz do navegador dizendo "Nova venda!" (depois da sirene). Escolhe a MELHOR voz em português que o computador tem: as "Natural"/"Online" (Edge) e as do Google (Chrome) soam bem mais humanas que as antigas do Windows.
function melhorVoz(){
  try{ var lista = window.speechSynthesis.getVoices().filter(function(v){ return /^pt/i.test(v.lang); });
    var nota = function(v){ var n = v.name, p = 0; if(/natural|neural|online/i.test(n)) p += 100; if(/google/i.test(n)) p += 50; if(/pt-?BR/i.test(v.lang)) p += 20; if(/francisca|maria|vit[oó]ria|thalita|camila|luciana|fernanda|female|feminin/i.test(n)) p += 10; return p; };
    return lista.sort(function(a, b){ return nota(b)-nota(a); })[0] || null;
  }catch(x){ return null; }
}
// Voz gravada: se existir o arquivo public/audio/nova-venda.mp3 (voz de uma pessoa ou voz neural gerada uma vez), toca ele em qualquer computador; sem o arquivo, cai na voz do navegador.
function falarNavegador(){
  try{ if(!window.speechSynthesis) return; window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance("Nova venda!"), v = melhorVoz(); if(v) u.voice = v; u.lang = "pt-BR"; u.volume = 1; u.rate = 1.05; u.pitch = 1.1; window.speechSynthesis.speak(u);
  }catch(x){}
}
function falar(){
  setTimeout(function(){
    var caiu = false, voltar = function(){ if(caiu) return; caiu = true; falarNavegador(); };
    try{ var a = new Audio("/audio/nova-venda.mp3"); a.volume = 1; a.addEventListener("error", voltar, {once:true}); var pr = a.play(); if(pr && pr.catch) pr.catch(voltar); }catch(x){ voltar(); }
  }, 1300);
}
// Botão "Som" do menu da conta (Marcus, 16/11/2026): com o som desligado, só o quadro aparece; sirene e voz calam (mesma chave "mudo" dos sons do sistema, lib/sons.js).
var chamar = function(){ if(sons.config().mudo){ try{ window.speechSynthesis && window.speechSynthesis.cancel(); }catch(x){} return; } sirene(); falar(); };

function NovaVendaAlerta(p){
  var cx = use(), s = cx.state;
  var recebe = podeConferirPag(s.usuario);
  var fila = ((s.dp && s.dp.pix) || []).filter(function(x){ return x && x.status==="fila"; });
  var idsFila = fila.map(function(x){ return x.id; }).join("|");
  var aberturaRef = useRef(Date.now()), vistosRef = useRef({}), usuarioRef = useRef(null);
  var pend = useState([]), pendentes = pend[0], setPendentes = pend[1];   // pedidos novos ainda sem clique: {id, nome, valor, origem, teste}
  // 08/12/2026 (Leonardo): quem confere pagamentos recebe o pedido novo em até 10 s, em qualquer tela (lib/sync-modulos.js, vigiarPagamentos)
  useEffect(function(){ return recebe ? vigiarPagamentos() : undefined; }, [recebe]);
  // chegou pedido novo na fila
  useEffect(function(){
    if(usuarioRef.current!==s.usuario){ usuarioRef.current = s.usuario; vistosRef.current = {}; setPendentes([]); }
    if(!recebe){ return; }
    var novos = [];
    // 02/12/2026 (Lucas): quem pediu trocou a forma de pagamento com o pedido na fila: o aviso toca de novo ("Forma alterada")
    // 07/12/2026 (Marcus): pagamento COMPLEMENTAR (o acerto já tinha outro pedido antes) não é venda nova: não toca
    var todos = (s.dp && s.dp.pix) || [], complementar = function(x){ var ac = x.internoId || x.kitId; return !!ac && todos.some(function(y){ return y && y.id!==x.id && y.status!=="cancelado" && (y.internoId || y.kitId)===ac && (y.recebidoEm||0)<(x.recebidoEm||0); }); };
    fila.forEach(function(x){ var chv = x.id+"@"+(x.formaMudouEm||0); if(vistosRef.current[chv]) return; vistosRef.current[chv] = true; if(!x.formaMudouEm && complementar(x)) return;
      var quando = Math.max(x.recebidoEm||0, x.formaMudouEm||0);
      if(quando >= aberturaRef.current-TOLERANCIA_MS) novos.push({id:x.id, nome:x.origem==="rep" ? (x.revendedora || x.quem) : x.quem, valor:x.valor||0, origem:x.origem, mudou:!!x.formaMudouEm && x.formaMudouEm>(x.recebidoEm||0), valorMudou:x.mudouTipo==="valor"}); });
    if(novos.length) setPendentes(function(l){ return l.filter(function(y){ return !novos.some(function(n){ return n.id===y.id; }); }); });
    if(novos.length){ setPendentes(function(l){ return novos.concat(l); }); chamar(); }
  }, [idsFila, recebe, s.usuario]);   // eslint-disable-line react-hooks/exhaustive-deps
  // pedido que saiu da fila (alguém já direcionou) sai do aviso
  useEffect(function(){ setPendentes(function(l){ var vivos = l.filter(function(x){ return x.teste || fila.some(function(f){ return f.id===x.id; }); }); return vivos.length===l.length ? l : vivos; }); }, [idsFila]);   // eslint-disable-line react-hooks/exhaustive-deps
  // teste (botão do Direcionar)
  useEffect(function(){ var f = function(){ setPendentes(function(l){ return [{id:"teste"+Date.now(), nome:"Pedido de teste", valor:1234.5, origem:"interno", teste:true}].concat(l); }); chamar(); };
    window.addEventListener(EVENTO_TESTE, f); return function(){ window.removeEventListener(EVENTO_TESTE, f); }; }, []);
  // outra aba do mesmo computador atendeu o alerta: esta cala também
  useEffect(function(){ if(!window.BroadcastChannel) return undefined; var c = new BroadcastChannel(CANAL);
    c.onmessage = function(){ try{ window.speechSynthesis && window.speechSynthesis.cancel(); }catch(x){} setPendentes([]); };
    return function(){ c.close(); }; }, []);
  // repete som e voz até completar 3 vezes (a 1ª já tocou quando o pedido chegou); depois cala e o aviso continua na tela
  useEffect(function(){ if(!pendentes.length) return undefined; var vezes = 1, t = setInterval(function(){ if(vezes>=VEZES){ clearInterval(t); return; } vezes++; chamar(); }, REPETE_MS); return function(){ clearInterval(t); }; }, [pendentes.length]);
  if(!recebe || !pendentes.length) return null;
  var ultimo = pendentes[0], mais = pendentes.length-1;
  var fechar = function(){ try{ window.speechSynthesis && window.speechSynthesis.cancel(); }catch(x){} setPendentes([]); avisarAbas(); };
  // 19/11/2026 (Marcus: "os avisos tampam a tela"): faixa fina no TOPO, no meio, em uma linha só; antes era um cartão grande no canto de baixo, em cima dos valores do Acerto
  return e("div",{role:"alert", "aria-live":"assertive", className:"fixed left-1/2 top-1.5 z-[60] flex max-w-[min(52rem,calc(100vw-1rem))] -translate-x-1/2 flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg bg-popover px-3 py-1.5 shadow-2xl ring-2 ring-[var(--bloco-titulo)]"},
    e("b",{className:"text-[11px]"}, ultimo.teste ? "Nova venda · teste" : ultimo.mudou ? (ultimo.valorMudou ? "Valor do pagamento alterado" : "Forma de pagamento alterada") : "Nova venda"),
    e("span",{className:"min-w-0 text-[13px] font-semibold text-foreground"}, ultimo.nome+(mais>0 ? " e mais "+mais : "")),
    e("b",{className:MONO+" whitespace-nowrap text-[13px] text-foreground"}, BK(ultimo.valor)),
    e("span",{className:"flex gap-2"},
      e(Botao,{principal:true, onClick:function(){ fechar(); if(!ultimo.teste && p.abrir) p.abrir(); }}, ultimo.teste ? "Entendi" : "Ir para o Direcionar"),
      !ultimo.teste && e(Botao,{onClick:fechar}, "Entendi")));
}

var testarNovaVenda = function(){ try{ window.dispatchEvent(new Event(EVENTO_TESTE)); }catch(x){} };

export { NovaVendaAlerta, testarNovaVenda };
