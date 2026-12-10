// Sorelly Admin · montagem — mobile/links-pagamento-app.js
// Link de pagamento nos apps de celular (19/10/2026; regras em docs/negocio/LINK-DE-PAGAMENTO.md, lógica em domain/link-pagamento.js):
//  · TelaLinksRev: app da REVENDEDORA — botão "Solicitar link" (valor + parcelas) e "Meus links" com o andamento de cada pedido.
//  · LinksDoAcerto: app da REPRESENTANTE — mostra os links PAGOS da revendedora e avisa dos cancelados/com erro (o botão "Usar como pagamento" saiu em 26/11/2026: o link entra sozinho).
//  · useLinksPagos + comprovanteDoLink (26/11/2026): os links pagos da revendedora vêm do SERVIDOR (/api/representante/links), porque a conta de representante não abre o módulo lp.
//    A linha "Link" do acerto recebe sozinha o comprovante que o setor de links anexou (a representante não anexa nada).
// Dados reais ficam no estado s.lp (nunca neste arquivo). Estilo do app: cartões brancos, cores sólidas, sem degradê.
import { BANDEIRAS, agoraSP, hojeSP, formatarDia, formatarDataHora, formatarReais, linksDaRevendedora, linksParaAcerto, linksParaAcertoPorNome, meioDe, nomeMeio, parcelasPermitidas, situacaoParaRevendedora, textoFaixas, validarSolicitacao } from "@/apps/montagem/domain/link-pagamento";
import { listagemDe } from "@/apps/montagem/domain/regras";
import { chamar } from "@/apps/montagem/lib/api";
import { abaVisivel, aoVoltarParaAba } from "@/apps/montagem/lib/aba-visivel";
import { fotoPequenaDeUrl } from "@/apps/montagem/lib/comprovante";
import { CampoDinheiro } from "@/apps/montagem/mobile/campos";
import { use } from "@/apps/montagem/state/context";
import { Icon } from "@/apps/montagem/ui/icon";
import { e, useEffect, useState } from "@/shared/react";

var TOM = {espera:["#FEF3C7", "#B45309"], info:["#DBEAFE", "#1D4ED8"], ok:["#DCFCE7", "#15803D"], ruim:["#FEE2E2", "#B91C1C"], neutro:["#F3F4F6", "#374151"]};
var ETAPAS = ["Solicitado", "Link pronto", "Pago"];
var BR = "txt-branco";

function copiar(txt){ try{ if(navigator.clipboard) navigator.clipboard.writeText(txt); }catch(x){} }

// uma linha de andamento (3 bolinhas): solicitado → link pronto → pago
function Andamento(p){
  var alcancou = p.etapa===0 ? 1 : p.etapa===1 ? 2 : 3, corFinal = {ok:"#16A34A", espera:"#F59E0B", info:"#2563EB", ruim:"#DC2626", neutro:"#9CA3AF"}[p.tom];
  return e("div",{className:"flex items-center gap-1"}, ETAPAS.map(function(nome, i){
    var cor = i<alcancou-1 ? "#16A34A" : i===alcancou-1 ? corFinal : "#D1D5DB";
    return e("div",{key:nome, className:"flex flex-1 flex-col items-center gap-0.5"},
      e("span",{className:"h-1.5 w-full rounded-full", style:{background:cor}}),
      e("span",{className:"text-[9.5px] font-semibold", style:{color:i<alcancou ? "#374151" : "#9CA3AF"}}, nome)); }));
}

function CartaoLink(p){
  var x = p.x, s = p.s, sit = situacaoParaRevendedora(x, p.agora), t = TOM[sit.tom], n = x.parcelas || 1, m = meioDe(s, x.meioId), pronto = x.status==="gerado" && sit.titulo==="Link pronto";
  var cs = useState(false), copiado = cs[0], setCopiado = cs[1];
  return e("div",{className:"flex flex-col gap-1.5 rounded-xl bg-white p-2.5 shadow-sm ring-1 ring-[#E5E7EB]"},
    e("div",{className:"flex items-start justify-between gap-2"},
      e("div",{className:"min-w-0"}, e("b",{className:"block text-[16px] leading-tight text-[#111827]"}, formatarReais(x.valor)+(x.cliente ? " · "+x.cliente : "")), e("span",{className:"text-[11.5px] text-[#6B7280]"}, n+"x de "+formatarReais(Math.round(x.valor/n*100)/100)+" · "+formatarDataHora(x.criadoEm))),
      e("span",{className:"shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold", style:{background:t[0], color:t[1]}}, sit.titulo)),
    e(Andamento,{etapa:sit.etapa, tom:sit.tom}),
    e("p",{className:"text-[12px] leading-snug text-[#374151]"}, sit.detalhe),
    pronto && (x.linkUrl
      ? e("div",{className:"flex items-center gap-1.5 rounded-lg bg-[#EFF6FF] p-1.5"},
          e("span",{className:"min-w-0 flex-1 truncate text-[11.5px] font-semibold text-[#1D4ED8]"}, x.linkUrl),
          e("button",{onClick:function(){ copiar(x.linkUrl); setCopiado(true); setTimeout(function(){ setCopiado(false); }, 2000); }, className:"flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[#1D4ED8] px-2.5 text-[12px] font-bold "+BR}, e(Icon,{n:"copiar", s:13}), copiado ? "Copiado" : "Copiar"))
      : e("p",{className:"rounded-lg bg-[#F3F4F6] px-2 py-1 text-[11.5px] text-[#6B7280]"}, "O endereço do link aparece aqui assim que a Sorelly enviar.")),
    m && x.status!=="solicitado" && e("span",{className:"text-[10.5px] text-[#9CA3AF]"}, nomeMeio(m)));
}

// Tela "Link de pagamento" do app da revendedora. k = kit/cadastro da revendedora logada; onVoltar volta à tela inicial.
function TelaLinksRev(p){
  var cx = use(), s = cx.state, d = cx.dispatch, k = p.k, lp = s.lp, cfg = lp.config;
  var vs = useState(null), valor = vs[0], setValor = vs[1], bd = useState(""), bandeira = bd[0], setBandeira = bd[1], cn = useState(""), cliente = cn[0], setCliente = cn[1], ps = useState(1), parc = ps[0], setParc = ps[1], en = useState(""), enviado = en[0], setEnviado = en[1];
  var tk = useState(0), setTick = tk[1];
  useEffect(function(){ var t = setInterval(function(){ if(abaVisivel()) setTick(function(n){ return n+1; }); }, 30000); return function(){ clearInterval(t); }; }, []);   // performance-ok: só o relógio da tela (prazo do link); não busca nada no servidor; aba escondida não redesenha
  var perfil = (s.perfisRev||{})[k.rev] || {}, hoje = hojeSP(), agora = agoraSP();
  var rep = k.interno ? "" : (k.rep || (listagemDe(s, k) || {}).rep || "");
  var dataAcerto = /^\d{4}-\d{2}-\d{2}$/.test(perfil.dataAcerto || "") && perfil.dataAcerto>=hoje ? perfil.dataAcerto : "";
  var permitidas = valor ? parcelasPermitidas(cfg, valor) : cfg.maxParcelasSemJuros;
  if(valor && parc>permitidas) parc = permitidas;   // o valor mudou e a escolha anterior deixou de valer: usa o maior permitido
  var dados = {revendedora:k.rev, canal:"app", valor:valor||0, parcelas:parc, representante:rep, dataAcerto:dataAcerto, emissor:"atendimento", semMeio:true, bandeira:bandeira, cliente:cliente.trim()};
  var recusa = valor ? validarSolicitacao(s, dados, agora) : "";
  var lista = linksDaRevendedora(s, k.rev), maxP = cfg.maxParcelasSemJuros, parcs = []; for(var i = 1; i<=maxP; i++) parcs.push(i);
  var enviar = function(){
    if(!valor || recusa) return;
    d(Object.assign({type:"LP", op:"sol_criar", por:k.rev+" (app)"}, dados));
    setEnviado("Pedido enviado! Acompanhe abaixo em \"Meus links\"."); setValor(null); setParc(1); setBandeira(""); setCliente(""); setTimeout(function(){ setEnviado(""); }, 6000);
  };
  var cabeca = e("div",{key:"h", className:"flex items-center gap-2 "+BR},
    e("button",{onClick:p.onVoltar, "aria-label":"Voltar", className:"grid size-8 place-items-center rounded-full bg-[#2A2A2E]"}, e(Icon,{n:"chevron", s:15, className:"rotate-180"})),
    e("b",{className:"text-[16px]"}, "Link de pagamento"));
  var form = e("div",{key:"f", className:"flex flex-col gap-2 rounded-2xl bg-[#FFF7E0] p-3 ring-1 ring-[#E8D9A8]"},
    e("b",{className:"text-[14px] text-[#5B4A1E]"}, "Solicitar link de pagamento"),
    e("p",{className:"text-[12px] leading-snug text-[#7A6730]"}, "Para a sua cliente pagar no cartão de crédito, sem juros. O valor pago entra como pagamento no seu acerto."),
    e(CampoDinheiro,{value:valor, label:"Valor do link", onChange:setValor, className:"h-12 w-full rounded-xl bg-white px-3 text-left text-[18px] font-bold text-[#111827] outline-none ring-1 ring-[#E8D9A8]"}),
    e("div",{className:"grid grid-cols-5 gap-1"}, parcs.map(function(n){ var ok = !valor || n<=parcelasPermitidas(cfg, valor);
      return e("button",{key:n, disabled:!ok, onClick:function(){ setParc(n); }, className:"h-9 rounded-lg text-[13px] font-bold disabled:opacity-35 "+(parc===n ? "bg-[#C9A13B] "+BR : "bg-white text-[#374151] ring-1 ring-[#E8D9A8]")}, n+"x"); })),
    e("span",{className:"text-[12px] font-semibold text-[#5B4A1E]"}, "Bandeira do cartão"),
    e("div",{className:"grid grid-cols-3 gap-1"}, BANDEIRAS.map(function(b){ return e("button",{key:b, onClick:function(){ setBandeira(b); }, className:"h-9 rounded-lg text-[12.5px] font-bold "+(bandeira===b ? "bg-[#C9A13B] "+BR : "bg-white text-[#374151] ring-1 ring-[#E8D9A8]")}, b); })),
    e("input",{value:cliente, maxLength:30, onChange:function(ev){ setCliente(ev.target.value); }, placeholder:"Nome da cliente (opcional)", "aria-label":"Nome da cliente, opcional", className:"h-11 w-full rounded-xl bg-white px-3 text-[14px] text-[#111827] outline-none ring-1 ring-[#E8D9A8]"}),
    valor>0 && e("p",{className:"text-center text-[13px] font-semibold text-[#5B4A1E]"}, parc+"x de "+formatarReais(Math.round(valor/parc*100)/100)+" sem juros"),
    recusa && e("p",{className:"rounded-lg px-2.5 py-1.5 text-[12px] font-semibold "+(/bandeira/.test(recusa) ? "bg-[#FEF3C7] text-[#92400E]" : "bg-[#FEE2E2] text-[#B91C1C]")}, recusa),   // faltar a bandeira é uma dica (amarelo), não um erro (vermelho)
    enviado && e("p",{className:"rounded-lg bg-[#DCFCE7] px-2.5 py-1.5 text-[12px] font-bold text-[#15803D]"}, enviado),
    e("button",{disabled:!valor || !!recusa || !bandeira, onClick:enviar, className:"flex h-11 items-center justify-center gap-2 rounded-xl text-[14px] font-bold disabled:opacity-40 "+BR, style:{background:"#C9A13B"}}, e(Icon,{n:"send", s:15}), "Solicitar link"),
    e("p",{className:"text-center text-[11px] leading-snug text-[#7A6730]"}, "Mínimo "+formatarReais(cfg.minimo)+" · parcela mínima "+formatarReais(cfg.parcelaMinima)+" · o link vale "+(cfg.avisoHoras || 12)+" h · até "+cfg.tentativasDia+" pedidos por dia. Atendimento em horário comercial."),
    e("div",{className:"flex flex-col gap-0.5 rounded-lg bg-white/70 p-2"}, textoFaixas(cfg).map(function(f){ return e("div",{key:f[0], className:"flex items-center justify-between text-[11.5px] text-[#5B4A1E]"}, e("span",null, f[0]), e("b",null, f[1])); })));
  var meus = e("div",{key:"m", className:"flex flex-col gap-2"},
    e("p",{className:"px-1 text-[11px] font-bold uppercase tracking-wider text-[#6B7280]"}, "Meus links · "+lista.length),
    lista.length===0 ? e("p",{className:"rounded-xl bg-white p-4 text-center text-[13px] text-[#6B7280] ring-1 ring-[#E5E7EB]"}, "Você ainda não solicitou nenhum link.")
      : lista.slice(0, 12).map(function(x){ return e(CartaoLink,{key:x.id, x:x, s:s, agora:agora}); }));
  return [cabeca, e("div",{key:"c"}, e("div",{className:"-mx-4 -mb-10 flex min-h-[calc(100%-3.5rem)] flex-col gap-2 bg-white px-4 pb-10 pt-3"}, [form, meus]))];
}

// Bloco da calculadora de acertos da representante. rev = nome da revendedora; usados = pagamentos já lançados (para não repetir); falta = quanto ainda falta pagar;
// 26/11/2026 (Leonardo): o botão "Usar como pagamento" saiu. O link pago até ontem entra SOZINHO no acerto (mobile/representante.js, com o saldo vindo do servidor); este bloco só informa.
function LinksDoAcerto(p){
  var s = use().state, lp = s.lp; if(!lp) return null;
  var info = linksParaAcertoPorNome(s, p.rev), jaNoAcerto = {}; (p.pagamentos || []).forEach(function(x){ if(x.linkSolId) jaNoAcerto[x.linkSolId] = 1; });
  var pagos = info.pagos.filter(function(x){ return !jaNoAcerto[x.sol.id]; });
  if(!pagos.length && !info.avisos.length && !info.aguardando.length) return null;
  // 26/11/2026 (Marcus): mesma identidade de "Vendas e pagamentos" (dourado, bege claro, texto escuro); 2 linhas agrupadas; links pagos hoje num bloco à parte
  var linha = function(k, l1, l2){
    return e("div",{key:k, className:"flex items-center justify-start gap-2 rounded-lg px-2 py-1 ring-1 ring-[#CA8A04]/60", style:{background:"#F6EFDF", color:"#3B2F0B"}},
      e("div",{className:"min-w-0 leading-tight"}, e("p",{className:"text-[13px]"}, l1), l2 && e("p",{className:"text-[11px]", style:{color:"#7A5D12"}}, l2))); };
  var cartaoPago = function(x){ var sol = x.sol, sobra = Math.max(0, sol.valor-Math.max(0, p.falta||0)), n = sol.parcelas>1 ? sol.parcelas : 1;
    return linha(sol.id, ["Pago por link · ", e("b",{key:"v"}, formatarReais(sol.valor)), " · "+n+"x"], "Pago em "+formatarDia(sol.pagoEm)+(x.usavel && sobra>0 ? " · sobram "+formatarReais(sobra)+" de crédito" : "")); };
  var pagosHoje = pagos.filter(function(x){ return !x.usavel; }), pagosOk = pagos.filter(function(x){ return x.usavel; });
  var titulo = function(t){ return e("p",{className:"text-[13px] font-semibold"}, t); };
  return e("div",{className:"flex flex-col gap-1 rounded-xl border border-[#C9A13B]/70 p-1.5"},
    titulo("Links de pagamento da revendedora"),
    pagosOk.map(cartaoPago),
    pagosHoje.length>0 && titulo("Pagos hoje"),
    pagosHoje.map(cartaoPago),
    info.avisos.map(function(x){ var sit = situacaoParaRevendedora(x);
      return linha(x.id, ["Link: "+sit.titulo+" · não conta · ", e("b",{key:"v"}, formatarReais(x.valor))], formatarDia(x.criadoEm)+" · "+sit.detalhe); }),
    info.aguardando.map(function(x){
      return linha(x.id, ["Link aguardando pagamento · ", e("b",{key:"v"}, formatarReais(x.valor))], "Ainda não pago: só conta depois de pago."); }),
    e("p",{className:"text-[11px] leading-snug"}, "Só valem links emitidos e pagos até o dia anterior ao acerto. O valor não é devolvido em dinheiro: o que passar do acerto vira crédito."));}

// Links pagos de UMA revendedora, do servidor. Lê ao abrir o acerto e quando a pessoa volta para a aba (30/11/2026: sem relógio): o setor de links pode anexar o comprovante durante o acerto.
// Devolve {links:[{id, valor, parcelas, pagoEm, acertoId, comprovante:{nome, mime} | null}], versao} (versao muda só quando a lista muda).
// cod (10/12/2026) = código da revendedora na DevMaster: o servidor marca "anterior" o link pago antes do kit deste acerto (já usado no acerto passado).
function useLinksPagos(rev, cod){
  var st = useState({links:[], versao:0, txt:"[]"}), set = st[1], c = String(cod || "").replace(/\D/g, "");
  useEffect(function(){
    if(!rev){ set({links:[], versao:0, txt:"[]"}); return undefined; }
    var vivo = true;
    var busca = function(){ chamar("GET", "/representante/links?rev="+encodeURIComponent(rev)+(c ? "&cod="+c : "")).then(function(r){ if(!vivo) return; var l = (r && r.itens) || [], t = JSON.stringify(l);
      set(function(o){ return o.txt===t ? o : {links:l, versao:o.versao+1, txt:t}; }); }, function(){}); };
    busca(); var desligar = aoVoltarParaAba(busca);
    return function(){ vivo = false; desligar(); };
  }, [rev, c]);   // eslint-disable-line react-hooks/exhaustive-deps
  return st[0];
}
// Baixa o comprovante do link e devolve o anexo no formato do acerto ({nome, tipo, dados, tamanho, link}), igual ao que a representante anexaria: foto vira JPEG pequeno; PDF até ~1 MB.
function comprovanteDoLink(rev, id){
  return chamar("GET", "/representante/links?rev="+encodeURIComponent(rev)+"&comprovante="+encodeURIComponent(id)).then(function(r){
    return new Promise(function(res, rej){
      var pronto = function(nome, tipo, dados){ res({nome:nome, tipo:tipo, dados:dados, tamanho:Math.round(dados.length*0.75), link:id}); };
      if(/^data:image\//.test(r.url || "")) return fotoPequenaDeUrl(r.url, r.nome || "comprovante.jpg", function(c){ if(c) pronto(c.nome, "image/jpeg", c.url); else rej(new Error("Não consegui abrir o comprovante.")); });
      if(/^data:application\/pdf/.test(r.url || "") && r.url.length<=1400000) return pronto(r.nome || "comprovante.pdf", "application/pdf", r.url);
      rej(new Error("Comprovante grande demais para o celular."));
    });
  });
}

export { TelaLinksRev, LinksDoAcerto, useLinksPagos, comprovanteDoLink };
