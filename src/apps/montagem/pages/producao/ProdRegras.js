// Sorelly Admin · montagem — pages/producao/ProdRegras.js
// Produção › REGRAS (Marcus, 03/12/2026): aba SÓ DE CONSULTA, com as regras de cada modalidade lado a lado: Sorelly, Serenity e Externa. Nenhum valor é digitado aqui: tudo vem das regras oficiais de domain/producao.js (preço da peça, faixas do bônus,
// supervisora, dia mínimo, ciclo e prazos). Mudou a regra no código, esta tela muda junto. O Fechamento não mostra mais regras.
import { BlocoPainel } from "@/apps/montagem/components/bloco-painel";
import { TAB_PAL } from "@/apps/montagem/components/visual-consolidado";
import { BONUS_PAGA_DIA, DIA_MINIMO, META_DIA_PADRAO, SUPERVISORAS, faixasDe, formatarDia, formatarReais, periodoCasa, precoPecaCasa } from "@/apps/montagem/domain/producao";
import { Indicadores } from "@/apps/montagem/pages/producao/ProdFechamento"; // performance-ok: reaproveita o bloco de indicadores do Fechamento (mesmo desenho, sem copiar); as duas telas são do mesmo setor
import { Aviso, emCasca, usePr } from "@/apps/montagem/pages/producao/visualProd";
import { e } from "@/shared/react";

var cap = function(t){ return t ? t.charAt(0).toUpperCase()+t.slice(1) : t; };

function AbaProdRegras(props){
  var x = usePr();
  if(!x.admin && !x.leitura) return emCasca(props && props.semRaiz, "", e(BlocoPainel,{titulo:"Regras", compacto:true}, e(Aviso,null, "Somente a diretoria e quem consulta a produção acessam.")));
  var ciclo = periodoCasa("2026-12-05") || {};
  var supers = Object.keys(SUPERVISORAS).map(cap).join(", "), supNome = Object.keys(SUPERVISORAS)[0] || "";
  var normais = faixasDe(""), reduzidas = faixasDe(supNome);
  var sorelly = [["Modalidade", "Produção interna Sorelly"], ["Remuneração por produção", "Não paga; só anota as peças"], ["Salário e verbas", "Folha do RH"], ["Lançamento", "Peças por dia, na tela Produção"], ["Bônus", "Não se aplica"], ["Ciclo", "Mês"], ["Pagamento", "Pela folha do RH"]];
  var serenity = [["Modalidade", "Interna Serenity"], ["Remuneração", "Bônus em dinheiro por dia trabalhado"], ["Dia trabalhado", "A partir de "+DIA_MINIMO+" peças no dia"], ["Meta por dia", META_DIA_PADRAO+" peças"]]
    .concat(normais.slice().reverse().map(function(z){ return ["Faixa de "+z.min+" peças", formatarReais(z.valor)+" por dia"]; }))
    .concat([["Abaixo da primeira faixa", "Sem bônus no dia"], ["Bônus do mês", "Soma dos dias"], ["Exceção individual", supers+": faixas de "+reduzidas.slice().reverse().map(function(z){ return z.min; }).join(", ")+" peças"], ["Ciclo", "Mês fechado"], ["Pagamento", "Dia "+BONUS_PAGA_DIA+" do mês seguinte, em dinheiro; fim de semana vai para a segunda"]]);
  var externa = [["Modalidade", "Produção domiciliar (externa)"], ["Valor por peça até 30/11/2026", formatarReais(precoPecaCasa("", "2026-11-30"))], ["Valor por peça desde 01/12/2026", formatarReais(precoPecaCasa("zz", "2026-12-01"))], ["Exceção individual", formatarReais(precoPecaCasa("davila", "2026-12-01"))+": só Dávila e Ligia (Didi); todas as demais, inclusive a Leci, seguem em "+formatarReais(precoPecaCasa("zz", "2026-12-01"))], ["Preço vale pela", "Data da entrega (histórico preservado)"],
    ["Período do ciclo", "Entrega do dia 21 ao dia 20"], ["Primeiro ciclo", ciclo.de ? formatarDia(ciclo.de)+" a "+formatarDia(ciclo.ate) : "—"], ["Disponível para pagamento", "Na hora em que a entrega é lançada, sem conferência nem liberação"], ["Fechamento", "Dia 20 encerra a competência; não cria nem duplica a dívida"], ["Vencimento", "Dia 29 de cada mês ("+(ciclo.paga ? formatarDia(ciclo.paga) : "—")+" no primeiro ciclo); antecipa se não for dia útil"], ["Entregue até 30/11/2026", "Pago em 08/12/2026"]];
  var barra = e(BlocoPainel,{key:"barra", titulo:"Regras de produção · só consulta", compacto:true});
  var tres = e("div",{key:"tres", className:"grid grid-cols-1 items-stretch gap-0 md:grid-cols-3"},
    e(Indicadores,{key:"sor", titulo:"Sorelly", cab:["Regra", "Aplicação"], itens:sorelly}),
    e(Indicadores,{key:"ser", titulo:"Serenity", cab:["Regra", "Aplicação"], itens:serenity}),
    e(Indicadores,{key:"ext", titulo:"Externa", cab:["Regra", "Aplicação"], itens:externa}));
  return emCasca(props && props.semRaiz, "", e("div",{key:"tudo", style:{"--lh":"22px"}, className:"flex flex-col gap-0 border-l border-t border-white [&_*]:!normal-case [&_section]:!rounded-none [&_section]:!border-0 [&_section]:!border-b [&_section]:!border-r [&_section]:!border-solid [&_section]:!border-white"+TAB_PAL}, barra, tres));
}

export { AbaProdRegras };
