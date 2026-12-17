// Sorelly Admin · montagem — domain/montagem-avulsa.js
// MONTADORA 2.0 · MONTAGEM LIVRE (10/12/2026, Marcus). A montadora monta o kit de QUALQUER revendedora: sem listagem, agendamento, condicional nem situação na DevMaster.
// A montagem avulsa tem registro próprio (módulo mav, uma chave a_<id> por montagem): quem, quando, revendedora e peças por categoria.
// Ela NUNCA toca em s.kits, s.listagens, estoque, bipagem, venda ou acerto. Conta peças por categoria (não identifica unidade física, então não dá baixa nenhuma).
import { TIPOS } from "@/apps/montagem/domain/composicao-kit";
import { SEM_KIT } from "@/apps/montagem/domain/status";
import { calculoMediaKitComInformada } from "@/apps/montagem/domain/vendas";

// LISTAGENS FORA DA TELA DA MONTADORA enquanto o sistema de listagens não entra em operação. Nada foi apagado: true devolve a tela com listagens.
var LISTAGENS_ATIVAS = false;

var semAcento = function(x){ return String(x || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/\s+/g, " "); };
var cod6 = function(c){ var d = String(c || "").replace(/\D/g, ""); return d ? d.padStart(6, "0") : ""; };
var ddmm = function(iso){ var t = String(iso || "").slice(0, 10); return t.length===10 ? t.slice(8, 10)+"/"+t.slice(5, 7) : ""; };

// kits dela já registrados nas listagens abertas (de `desde` em diante, ainda não retirados nem acertados), do mais antigo para o mais novo
function kitsDela(s, r, desde){
  var ls = {}; (s.listagens || []).forEach(function(l){ if(l && !l.fechada && String(l.data || "").slice(0, 10) >= desde) ls[l.id] = l; });
  var nome = semAcento(r.nome);
  return (s.kits || []).filter(function(k){ return k && ls[k.lid] && k.status!=="retirado" && k.status!=="acertado" && (cod6(k.codRev) ? cod6(k.codRev)===r.cod : semAcento(k.rev)===nome); })
    .map(function(k){ return {k:k, l:ls[k.lid]}; })
    .sort(function(a, b){ return String(a.l.data || "").localeCompare(String(b.l.data || "")); });
}

// VALOR SUGERIDO, nesta ordem: 1) kit já registrado com valor · 2) histórico e média de vendas pelo critério oficial (calculoMediaKit) · 3) sem referência: a tela deixa informar à mão.
// m = entradaMedia(resposta de /api/media-kit) · undefined = ainda lendo · null = não leu. Nunca inventa: sem base, valor 0 e o motivo.
function sugestaoDeValor(en){
  var m = en.m, calc = m ? calculoMediaKitComInformada(m.acertos, m.vendaApp, null, en.cfg, m.info) : null;
  var media = calc && calc.media!==null ? Math.round(calc.media*100)/100 : null, vendas = calc ? calc.n : 0;
  var sai = function(estado, fonte, valor, texto){ return {estado:estado, fonte:fonte, valor:valor, texto:texto, media:media, vendas:vendas, manual:estado==="sem" || fonte==="padrao"}; };
  var reg = (en.kits || []).filter(function(x){ return !SEM_KIT[x.k.tipoKit] && x.k.valor>0; }).pop();
  if(reg) return sai("ok", "kit", reg.k.valor, "Valor do kit registrado na listagem"+(ddmm(reg.l.data) ? " de "+ddmm(reg.l.data) : ""));
  if(m===undefined) return {estado:"lendo", fonte:"", valor:0, texto:"Calculando o valor sugerido…", media:null, vendas:0, manual:false};
  if(!calc) return sai("sem", "", 0, "Sem referência: as vendas não carregaram agora");
  if(calc.primeiroCiclo) return sai("sem", "", 0, "Sem referência confiável: venda abaixo do mínimo");
  if(calc.histIncompleto) return sai("sem", "", 0, "Sem referência confiável: histórico incompleto");
  if(calc.fonte==="padrao" && !en.ativa) return sai("sem", "", 0, "Sem referência confiável: sem kit, sem condicional aberto e sem vendas");
  if((en.cfg || {}).valorAutomatico===false || !(calc.sugerido>0)) return sai("sem", "", 0, "Sem referência: o valor automático está desligado");
  if(calc.fonte==="padrao") return sai("ok", "padrao", calc.sugerido, "Sem histórico de vendas: valor padrão oficial");
  // o valor recomendado pelo motor (media-kit?ciclos=1) vem antes do valor da tabela; o da tabela fica de reserva para quando o motor não responder
  var txt = calc.fonte==="app" ? "Pela venda no app" : "Pela média de "+vendas+(vendas===1 ? " venda" : " vendas");
  if(m.robo && m.robo.valor>0) return Object.assign(sai("ok", calc.fonte, m.robo.valor, "Sugestão inteligente · "+txt.charAt(0).toLowerCase()+txt.slice(1)), {reserva:{valor:calc.sugerido, texto:txt}});
  return sai("ok", calc.fonte, calc.sugerido, calc.fonte==="app" ? "Pela venda no app" : "Pela média de "+vendas+(vendas===1 ? " venda" : " vendas"));
}

// montagens avulsas guardadas, da mexida mais recente para a mais antiga
function montagens(s){
  var o = s.mav || {};
  return Object.keys(o).filter(function(k){ return k.indexOf("a_")===0 && o[k] && o[k].id; }).map(function(k){ return o[k]; })
    .sort(function(a, b){ return (b.atualizadaEm || 0)-(a.atualizadaEm || 0); });
}
// total de peças (a flanela é fixa e não conta como peça)
function totalPecas(m){ var it = (m && m.itens) || {}; return Object.keys(it).reduce(function(n, k){ return k==="flanela" ? n : n+(Number(it[k]) || 0); }, 0); }

// ORDEM LIVRE: as categorias e quantidades sugeridas do motor de sempre, mais TODAS as outras categorias (sem sugestão), para a montadora colocar o que quiser. Sem teto e sem trava.
function ordemLivre(ordem){
  var base = ordem && ordem.tipos ? ordem.tipos.slice() : [], tem = {}; base.forEach(function(t){ tem[t.id] = 1; });
  TIPOS.forEach(function(t){ if(!tem[t.id]) base.push({id:t.id, nome:t.nome, fixo:!!t.fixo, par:!!t.par, q:0, min:0, max:0, linhas:[], prioridades:[], itens:[]}); });
  return Object.assign({}, ordem || {}, {ok:true, tipos:base, liberada:true, valor:ordem && ordem.valor!=null ? ordem.valor : null});
}

var novoIdAvulsa = function(){ return "av"+Date.now().toString(36)+Math.random().toString(36).slice(2, 6); };

export { LISTAGENS_ATIVAS, kitsDela, sugestaoDeValor, montagens, totalPecas, ordemLivre, novoIdAvulsa };
