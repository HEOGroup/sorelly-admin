// Sorelly Admin · montagem — components/acerto-manual.js
// JANELA DO ACERTO LANÇADO À MÃO (28/12/2026, Marcus): só os campos do dinheiro, sem peças. Usada no Consolidado dos representantes para lançar, ver e corrigir.
// Só desenha: as regras moram em domain/acerto-manual.js. As mesmas peças das outras janelas do Consolidado (JanelaFluxo, LinhaCampo, Sel).
import { Botao, CAMPO, JanelaFluxo, LinhaCampo, MSG, Pe, Sel } from "@/apps/montagem/components/janela-consolidado";
import { TIPOS_MANUAL, faltasDoManual, formDoManual, pagamentoDoManual, pedePromissoria, repetidoDoManual, temAcerto, temCondNova, temOkFinanceiro } from "@/apps/montagem/domain/acerto-manual";
import { fmtDataBR } from "@/apps/montagem/domain/comissoes";
import { BKC as BK, isoDia } from "@/apps/montagem/lib/format";
import { nomePropio } from "@/apps/montagem/lib/nome-conta";
import { MoneyInput } from "@/apps/montagem/ui/input";
import { e, useMemo, useState } from "@/shared/react";

var SEM_FORMA = ["acerto_loja"];   // "Acerto com loja" não é pagamento
var DIN = "[&&]:!h-[22px] [&&]:!w-full [&&]:!rounded [&&]:!border-white/40 [&&]:!bg-white/10 [&&]:!px-1 [&&]:!text-center [&&]:!text-[11px] [&&]:!text-white";
var limpa = function(t){ return String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); };
var r2 = function(n){ return Math.round((n||0)*100)/100; };

// p = {r (corrigir) | null, estado, usuario, pode, vc, reps:[{codigo,nome}], pessoas:[{id,nome}], fechar, salvar(f, ciente), excluir}
export function JanelaAcertoManual(p){
  var hoje = isoDia(new Date()), eu = p.pessoas.find(function(x){ return String(x.id)===String(p.usuario); });
  var fs = useState(function(){ return p.r ? formDoManual(p.r) : {data:hoje, recebeuId:eu ? eu.id : "", recebeuNome:eu ? eu.nome : "", rep:"", repCod:"", rev:"", tipo:"acerto", cond:"", condNova:"", prom:"", valor:0, pagamentos:[{forma:"", descricao:"", valor:0}]}; }), f = fs[0], setF = fs[1];
  var ts = useState(false), tentou = ts[0], setTentou = ts[1], xs = useState(false), excluir = xs[0], setExcluir = xs[1];
  var trava = !p.pode || (p.r && temOkFinanceiro(p.r)), muda = function(patch){ setF(Object.assign({}, f, patch)); };
  var formas = (p.estado.formasPagamento||[]).filter(function(x){ return SEM_FORMA.indexOf(x.k)<0 && (x.descricoes||[]).length; });
  var nomes = useMemo(function(){ var m = {}; (p.estado.acertosConsignado||[]).forEach(function(r){ if(r && r.rev) m[limpa(r.rev)] = nomePropio(r.rev); }); Object.keys(p.estado.perfisRev||{}).forEach(function(n){ m[limpa(n)] = nomePropio(n); }); return m; }, [p.estado.acertosConsignado, p.estado.perfisRev]);
  var busca = limpa(f.rev), sug = busca.length<3 ? [] : Object.keys(nomes).filter(function(k){ return k.indexOf(busca)>=0; }).slice(0, 12);
  var reps = p.reps.filter(function(x){ return limpa(x.nome)!=="sorelly"; }).slice().sort(function(a, b){ return a.nome.localeCompare(b.nome); });
  var ac = temAcerto(f.tipo), faltas = faltasDoManual(f, hoje), rep = trava ? null : repetidoDoManual(p.estado.acertosConsignado, f, p.r && p.r.id), paga = pagamentoDoManual(p.estado, f.rep, f.data);
  var soma = r2((f.pagamentos||[]).reduce(function(t, x){ return t+(x.valor||0); }, 0)), aberto = ac ? r2(f.valor-soma) : 0, um = f.pagamentos.length===1;
  var mudaValor = function(v){ muda({valor:v, pagamentos:um ? [Object.assign({}, f.pagamentos[0], {valor:v})] : f.pagamentos}); };   // uma forma só = o valor inteiro
  var mudaPag = function(i, patch){ muda({pagamentos:f.pagamentos.map(function(x, j){ return j===i ? Object.assign({}, x, patch) : x; })}); };
  var campoNum = function(k, rot){ return e("input",{value:f[k], inputMode:"numeric", maxLength:12, disabled:trava, "aria-label":rot, className:CAMPO, onChange:function(ev){ var o = {}; o[k] = ev.target.value.replace(/\D/g, ""); muda(o); }}); };
  var sel = function(rot, valor, ops, fn){ return trava ? e("span",{className:"block text-center"}, (ops.find(function(o){ return String(o[0])===String(valor); })||["", "—"])[1]) : e(Sel,{rotulo:rot, valor:valor, ops:ops, aoMudar:fn}); };
  var salvar = function(){ setTentou(true); if(faltas.length || (rep && rep.bloqueia)) return; p.salvar(Object.assign({}, f, {pagamentos:ac ? f.pagamentos : []}), !!rep); };
  var aviso = rep && rep.bloqueia ? rep.txt : tentou && faltas.length ? faltas[0] : "";
  if(excluir) return e(JanelaFluxo,{t:"Excluir lançamento", fechar:function(){ setExcluir(false); }}, e("div",{className:MSG+" font-semibold"}, nomePropio(f.rev)+" · "+fmtDataBR(f.data)+(ac ? " · "+BK(f.valor) : "")),
    Pe(e(Botao,{onClick:function(){ setExcluir(false); }}, "Voltar"), e(Botao,{principal:true, onClick:p.excluir}, "Excluir")));
  return e(JanelaFluxo,{t:p.r ? "Lançamento manual" : "Lançar acerto", fechar:p.fechar},
    LinhaCampo("Entrega do kit na Sorelly", e("input",{type:"date", value:f.data, max:hoje, disabled:trava, "aria-label":"Entrega do kit na Sorelly", className:CAMPO+" [color-scheme:dark]", onChange:function(ev){ muda({data:ev.target.value}); }})),
    LinhaCampo("Quem recebeu", sel("Quem recebeu", f.recebeuId, [["", "Escolha"]].concat(p.pessoas.filter(function(x, i, a){ return a.findIndex(function(y){ return y.id===x.id; })===i; }).concat(f.recebeuId!=="" && !p.pessoas.some(function(x){ return String(x.id)===String(f.recebeuId); }) ? [{id:f.recebeuId, nome:f.recebeuNome}] : []).sort(function(a, b){ return a.nome.localeCompare(b.nome); }).map(function(x){ return [String(x.id), nomePropio(x.nome)]; })),
      function(v){ var x = p.pessoas.find(function(y){ return String(y.id)===v; }); muda({recebeuId:x ? x.id : "", recebeuNome:x ? x.nome : ""}); })),
    LinhaCampo("Representante", sel("Representante", f.repCod, [["", "Escolha"]].concat(reps.map(function(x){ return [String(x.codigo), nomePropio(x.nome)+" · "+x.codigo]; })), function(v){ var x = reps.find(function(y){ return String(y.codigo)===v; }); muda({rep:x ? x.nome : "", repCod:x ? String(x.codigo) : ""}); })),
    LinhaCampo("Revendedora", e("div",null, e("input",{value:f.rev, list:"rev-manual", maxLength:90, autoComplete:"off", disabled:trava, "aria-label":"Revendedora", className:CAMPO, onChange:function(ev){ muda({rev:ev.target.value}); }}), e("datalist",{id:"rev-manual"}, sug.map(function(k){ return e("option",{key:k, value:nomes[k]}); })))),
    LinhaCampo("Tipo", sel("Tipo", f.tipo, TIPOS_MANUAL, function(v){ muda({tipo:v}); })),
    ac && LinhaCampo("Condicional do acerto", campoNum("cond", "Condicional do acerto")),
    temCondNova(f.tipo) && LinhaCampo("Condicional nova", campoNum("condNova", "Condicional nova")),
    pedePromissoria(f.tipo) && LinhaCampo("Promissória", sel("Promissória", f.prom, [["", "Escolha"], ["sim", "Assinada"], ["nao", "Não assinada"]], function(v){ muda({prom:v}); })),
    ac && LinhaCampo("Valor do acerto", e(MoneyInput,{value:f.valor, label:"Valor do acerto", disabled:trava, className:DIN, onChange:mudaValor})),
    ac && f.pagamentos.map(function(x, i){ var fo = formas.find(function(y){ return y.k===x.forma; });
      return e("div",{key:i}, LinhaCampo(um ? "Forma de pagamento" : "Pagamento "+(i+1), e("div",{className:"flex flex-col gap-1"},
        sel("Forma de pagamento", x.forma, [["", "Escolha"]].concat(formas.map(function(y){ return [y.k, y.label]; })), function(v){ var y = formas.find(function(z){ return z.k===v; }); mudaPag(i, {forma:v, descricao:y && y.descricoes.length===1 ? y.descricoes[0] : ""}); }),
        fo && fo.descricoes.length>1 && sel("Conta", x.descricao, [["", "Escolha a conta"]].concat(fo.descricoes.map(function(c){ return [c, c]; })), function(v){ mudaPag(i, {descricao:v}); }),
        !um && e("div",{className:"flex gap-1"}, e(MoneyInput,{value:x.valor, label:"Valor do pagamento "+(i+1), disabled:trava, className:DIN, onChange:function(v){ mudaPag(i, {valor:v}); }}),
          !trava && e("button",{type:"button", "aria-label":"Tirar o pagamento "+(i+1), title:"Tirar", onClick:function(){ var resto = f.pagamentos.filter(function(y, j){ return j!==i; }); muda({pagamentos:resto.length===1 ? [Object.assign({}, resto[0], {valor:f.valor})] : resto}); }, className:"grid h-[22px] w-6 shrink-0 place-items-center rounded border border-white/40 hover:bg-white/20"}, "×"))))); }),
    ac && !trava && e("div",{className:MSG}, e(Botao,{onClick:function(){ muda({pagamentos:f.pagamentos.concat([{forma:"", descricao:"", valor:Math.max(0, aberto)}])}); }}, "Dividir pagamento")),
    ac && aberto>0.009 && e("div",{className:MSG+" font-semibold text-warning"}, "Falta receber "+BK(aberto)),
    paga && e("div",{className:MSG+(paga<=hoje ? " font-semibold text-warning" : "")}, "Comissão no pagamento de "+fmtDataBR(paga)+(paga<=hoje ? ", que já passou" : "")),
    p.r && e("div",{className:MSG}, "Lançado por "+nomePropio(p.r.manual.por)+" em "+new Date(p.r.manual.em).toLocaleDateString("pt-BR")),
    p.r && temOkFinanceiro(p.r) && e("div",{className:MSG+" font-semibold text-success"}, "Com o OK do Financeiro"),
    aviso ? e("div",{role:"alert", className:MSG+" font-semibold text-destructive"}, aviso) : rep && e("div",{className:MSG+" font-semibold text-warning"}, rep.txt),
    Pe(e(Botao,{onClick:p.fechar}, trava ? "Fechar" : "Cancelar"), !trava && p.r && e(Botao,{onClick:function(){ setExcluir(true); }}, "Excluir"), !trava && e(Botao,{principal:true, onClick:salvar}, rep && !rep.bloqueia ? "Salvar mesmo assim" : "Salvar")));
}
