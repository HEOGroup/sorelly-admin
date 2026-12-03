// Sorelly Admin · montagem — pages/expositores/Entregas.js
// Aba "Entregas" (chamado da Agatha, 16/11/2026; feita em 23/11/2026): registra COMO a entrega do expositor foi feita — pela representante ou pelo João.
// Se foi o João, anexa o comprovante do Pix da entrega (pode salvar sem ele: fica "Falta comprovante" até alguém anexar). Uma chave por entrega em ex["ent_"+id] (ações entrega_set e entrega_del).
// O arquivo do comprovante fica no servidor (/api/anexos, módulo ex); o registro guarda só a chave. A lista de revendedoras é a mesma da aba Com revendedoras (/api/expositores/revendedoras).
import { Botao } from "@/apps/montagem/components/padrao-fin";
import { TabelaPlanilha } from "@/apps/montagem/components/tabela-planilha";
import { apiAtiva, chamar } from "@/apps/montagem/lib/api";
import { abrirAnexo, enviarAnexo, lerArquivo } from "@/apps/montagem/lib/anexo";
import { useEx } from "@/apps/montagem/pages/expositores/comum";
import { e, useEffect, useState } from "@/shared/react";

var CAMPO = "h-6 w-full rounded-md border border-border bg-card px-2 text-center text-[13px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary";
var ROTULO_POR = {representante:"Representante", joao:"João"};
var dataBr = function(iso){ return iso ? iso.slice(8, 10)+"/"+iso.slice(5, 7)+"/"+iso.slice(0, 4) : "—"; };
var rotuloRev = function(r){ return r.nome+" · "+r.cod; };
var novoId = function(){ return "e"+Date.now().toString(36)+Math.random().toString(36).slice(2, 6); };

// entregas guardadas (chaves ent_*), da mais nova para a mais antiga; as apagadas não entram
function entregasDe(ex){
  var l = []; Object.keys(ex || {}).forEach(function(k){ if(k.indexOf("ent_")===0 && ex[k] && !ex[k].apagado && ex[k].cod) l.push(ex[k]); });
  return l.sort(function(a, b){ return String(b.data || "")<String(a.data || "") ? -1 : String(b.data || "")>String(a.data || "") ? 1 : String(b.em || "")<String(a.em || "") ? -1 : 1; });
}

function JanelaEntrega(p){
  var cx = p.cx, ini = p.ent, st = useState({txt:ini ? ini.nome+" · "+ini.cod : "", data:ini ? ini.data : cx.hoje, por:ini ? ini.por : "", arq:null, ocupado:false}), f = st[0];
  var set = function(k, v){ var o = Object.assign({}, f); o[k] = v; st[1](o); };
  useEffect(function(){ var esc = function(ev){ if(ev.key==="Escape") p.fechar(); }; document.addEventListener("keydown", esc); return function(){ document.removeEventListener("keydown", esc); }; }, []);
  var rev = ini ? {cod:ini.cod, nome:ini.nome} : p.itens.filter(function(r){ return rotuloRev(r)===f.txt; })[0] || null;
  var temComp = !!(ini && ini.comp);
  var salvar = function(){
    if(!rev) return cx.aviso("Escolha a revendedora na lista.");
    if(!f.por) return cx.aviso("Escolha quem fez a entrega.");
    set("ocupado", true);
    var envia = f.por==="joao" && f.arq ? lerArquivo(f.arq).then(function(a){ return enviarAnexo("ex", a); }) : Promise.resolve(null);
    envia.then(function(an){
      var ac = {op:"entrega_set", id:ini ? ini.id : novoId(), cod:rev.cod, nome:rev.nome, data:f.data, entregaPor:f.por};
      if(an) ac.comp = {key:an.key, nome:an.nome};
      if(cx.exec(ac)) p.fechar(); else set("ocupado", false);
    }, function(err){ set("ocupado", false); cx.aviso(err && err.message ? err.message : "Não consegui enviar o comprovante."); });
  };
  var campo = function(rot, filho){ return e("label",{className:"flex min-w-0 flex-col gap-1 text-center text-[11px] font-bold"}, rot, filho); };
  return e("div",{className:"fixed inset-0 z-50 grid place-items-center bg-black/60 p-3", onClick:p.fechar},
    e("div",{onClick:function(ev){ ev.stopPropagation(); }, className:"flex w-full max-w-md flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-white/20"},
      e("div",{className:"flex items-start justify-between gap-3"},
        e("h2",{className:"text-[13px] font-bold"}, ini ? "Entrega de "+ini.nome : "Registrar entrega"),
        e("button",{type:"button", "aria-label":"Fechar", onClick:p.fechar, className:"grid size-8 place-items-center rounded-md border border-border bg-card text-[13px] hover:bg-white/10"}, "×")),
      campo("Revendedora", ini ? e("div",{className:"flex h-8 items-center justify-center text-[13px] font-normal"}, rotuloRev(ini))
        : e("div",{className:"flex flex-col gap-1"},
          e("input",{type:"text", list:"lista-rev-entrega", value:f.txt, placeholder:p.carregando ? "Carregando a lista" : "Escreva o nome ou o código", "aria-label":"Revendedora", onChange:function(ev){ set("txt", ev.target.value); }, className:CAMPO+" font-normal"}),
          e("datalist",{id:"lista-rev-entrega"}, p.itens.map(function(r){ return e("option",{key:r.cod, value:rotuloRev(r)}); })))),
      e("div",{className:"grid grid-cols-2 gap-3"},
        campo("Data da entrega", e("input",{type:"date", value:f.data, "aria-label":"Data da entrega", onChange:function(ev){ set("data", ev.target.value); }, className:CAMPO+" font-normal"})),
        campo("Entregue por", e("select",{value:f.por, "aria-label":"Entregue por", onChange:function(ev){ set("por", ev.target.value); }, className:CAMPO+" font-normal"},
          e("option",{value:""}, "Escolha"), e("option",{value:"representante"}, "Representante"), e("option",{value:"joao"}, "João")))),
      f.por==="joao" && campo("Comprovante do Pix da entrega", e("div",{className:"flex flex-col items-center gap-1.5 font-normal"},
        temComp && !f.arq && e("button",{type:"button", onClick:function(){ abrirAnexo(ini.comp.key).catch(function(){ cx.aviso("Não consegui abrir o comprovante."); }); }, className:"h-6 cursor-pointer text-[13px] underline"}, "Ver comprovante já anexado"),
        e("input",{type:"file", accept:"image/*,application/pdf", "aria-label":"Comprovante do Pix", onChange:function(ev){ set("arq", ev.target.files && ev.target.files[0] ? ev.target.files[0] : null); }, className:"w-full text-[13px] text-foreground"}),
        e("span",{className:"text-[11px]"}, temComp ? "Escolha outro arquivo só se quiser trocar." : "Pode salvar sem o comprovante e anexar depois."))),
      e("div",{className:"flex flex-wrap items-center justify-center gap-2 border-t border-white/10 pt-3"},
        e(Botao,{onClick:p.fechar}, "Fechar"),
        ini && e(Botao,{onClick:function(){ if(window.confirm("Apagar este registro de entrega?") && cx.exec({op:"entrega_del", id:ini.id})) p.fechar(); }}, "Apagar"),
        e(Botao,{principal:true, desabilitado:f.ocupado, onClick:salvar}, f.ocupado ? "Salvando" : "Salvar"))));
}

function AbaExEntregas(){
  var cx = useEx(), lista = entregasDe(cx.ex);
  var sd = useState({carregando:true, itens:[]}), dados = sd[0], sj = useState(null), jan = sj[0];
  useEffect(function(){
    if(!apiAtiva()){ sd[1]({carregando:false, itens:[]}); return; }
    chamar("GET", "/expositores/revendedoras").then(function(d){ sd[1]({carregando:false, itens:((d && d.itens) || []).filter(function(r){ return r.cod && r.nome; })}); }, function(){ sd[1]({carregando:false, itens:[]}); });
  }, []);
  var COLS = [
    {k:"data", t:"Data", fmt:dataBr}, {k:"cod", t:"Código"}, {k:"nome", t:"Revendedora"},
    {k:"porTxt", t:"Entregue por"},
    {k:"comp", t:"Comprovante do Pix", render:function(v, l){
      if(l.por!=="joao") return "Não precisa";
      return l.comp ? e("button",{type:"button", onClick:function(ev){ ev.stopPropagation(); abrirAnexo(l.comp.key).catch(function(){ cx.aviso("Não consegui abrir o comprovante."); }); }, className:"cursor-pointer text-[13px] font-semibold underline hover:text-primary"}, "Ver") : e("span",{className:"font-semibold text-warning"}, "Falta comprovante"); }},
    {k:"quem", t:"Registrado por"},
    {k:"abrir", t:"Ação", render:function(v, l){ return e("button",{type:"button", onClick:function(ev){ ev.stopPropagation(); sj[1](l.ent); }, className:"cursor-pointer text-[13px] font-semibold underline hover:text-primary"}, "Abrir"); }}
  ];
  var linhas = lista.map(function(x){ return {id:x.id, ent:x, data:x.data, cod:x.cod, nome:x.nome, por:x.por, porTxt:ROTULO_POR[x.por] || "—", comp:x.comp, quem:x.quem || "—", abrir:""}; });
  return e("div",{className:"flex flex-col gap-2"},
    e("div",{className:"flex justify-end"}, e(Botao,{principal:true, onClick:function(){ sj[1]({novo:true}); }}, "+ Registrar entrega")),
    e(TabelaPlanilha,{cols:COLS, linhas:linhas, chave:"id", centro:true, vazio:"Nenhuma entrega registrada ainda."}),
    jan && e(JanelaEntrega,{key:jan.id || "novo", cx:cx, ent:jan.novo ? null : jan, itens:dados.itens, carregando:dados.carregando, fechar:function(){ sj[1](null); }}));
}
export { AbaExEntregas };
