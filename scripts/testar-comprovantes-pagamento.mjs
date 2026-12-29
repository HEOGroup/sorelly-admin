// Teste permanente: COMPROVANTE É DA TRANSAÇÃO (29/12/2026). Dados inventados; não lê banco nem grava nada.
// Rodar: node scripts/testar-comprovantes-pagamento.mjs
import { comprovantesDe } from "../src/apps/montagem/domain/comprovantes-pagamento.js";
var ok = 0, falhas = [];
var t = function(nome, v){ if(v) ok++; else falhas.push(nome); };
var f = function(n){ return {nome:n + ".jpg", url:"/api/arquivo/ar_" + n + ".jpg"}; };
var urls = function(r){ return r.arqs.map(function(a){ return (a.url || a.key).replace("/api/arquivo/ar_", "").replace(".jpg", ""); }).join(","); };
var lfRep = function(partes){ return {id:"LFR_PK1", linhas:[{tipo:"pagamento", pid:"p1", partes:partes}]}; };
var dpRep = function(divs, extra){ return Object.assign({id:"d1", pid:"p1", kitId:"K1", comprovante:{nome:"a.jpg"}, divisoes:divs}, extra || {}); };
var S = function(o){ return Object.assign({lancFin:[], dp:{pix:[]}, ff:{pix:[], repasses:[]}, pf:{lancamentos:[]}, lp:{solicitacoes:[]}}, o); };
var div = function(v){ return {valor:v, destinoId:"x"}; };

// 1. o arquivo da parte aparece no pedido, na divisão, no repasse da família e no lançamento de Negociações
var s = S({lancFin:[lfRep([{valor:100, comprovante:f("a")}])], dp:{pix:[dpRep([div(100)])]}});
t("pedido", urls(comprovantesDe(s, "pedido", s.dp.pix[0])) === "a");
t("repasse por origemDirecionar", urls(comprovantesDe(s, "repasse", {origemDirecionar:"d1#0", valor:100})) === "a");
t("negociações por origemPix", urls(comprovantesDe(s, "pf", {origemPix:"d1#0", valor:100, arqData:""})) === "a");
t("fatia de ciclo (~2)", urls(comprovantesDe(s, "pf", {origemPix:"d1#0~2", valor:50})) === "a");

// 2. Pix repartido em duas dívidas (uma parte só): mesmo arquivo nas duas, com valor original e aplicado
s = S({lancFin:[lfRep([{valor:1700, comprovante:f("a")}])], dp:{pix:[dpRep([div(700), div(1000)])]}});
var r0 = comprovantesDe(s, "divisao", {id:"d1", n:0}), r1 = comprovantesDe(s, "divisao", {id:"d1", n:1});
t("repartido: mesmo arquivo", urls(r0) === "a" && urls(r1) === "a");
t("repartido: rateio", r0.rateio && r0.rateio.original === 1700 && r0.rateio.aplicado === 700 && r1.rateio.aplicado === 1000);

// 3. dois Pix, duas divisões: cada uma mostra só o seu
s = S({lancFin:[lfRep([{valor:300, comprovante:f("a")}, {valor:500, comprovante:f("b")}])], dp:{pix:[dpRep([div(300), div(500)])]}});
t("partes: divisão 1 só o dela", urls(comprovantesDe(s, "divisao", {id:"d1", n:0})) === "a");
t("partes: divisão 2 só o dela", urls(comprovantesDe(s, "divisao", {id:"d1", n:1})) === "b");
// ordem que os valores não confirmam: não escolhe sozinho
s = S({lancFin:[lfRep([{valor:500, comprovante:f("b")}, {valor:300, comprovante:f("a")}])], dp:{pix:[dpRep([div(300), div(500)], {comprovante:null})]}});
var rv = comprovantesDe(s, "divisao", {id:"d1", n:0});
t("ambíguo: revisar, nunca atribuir", rv.estado === "revisar" && !rv.arqs.length && rv.revisar.length === 2);

// 4. nada por coincidência: mesmo valor, nome e data, sem identificador = sem comprovante
s = S({lancFin:[lfRep([{valor:100, comprovante:f("a")}])], dp:{pix:[dpRep([div(100)])]}});
t("sem vínculo não puxa (pf)", comprovantesDe(s, "pf", {valor:100, fornId:"z", revendedora:"a"}).estado === "sem");
t("sem vínculo não puxa (repasse)", comprovantesDe(s, "repasse", {valor:100, origem:"a"}).estado === "sem");
t("outro pid não puxa", comprovantesDe(s, "pedido", {id:"d9", pid:"p9", kitId:"K1"}).estado === "sem");

// 5. substituído não volta como principal, mesmo com cópia antiga no registro
s = S({lancFin:[lfRep([{valor:100, comprovante:f("novo"), compHist:[{de:f("velho"), para:f("novo")}]}])], dp:{pix:[dpRep([div(100)])]}});
t("substituído", urls(comprovantesDe(s, "pf", {origemPix:"d1#0", valor:100, arqData:"/api/arquivo/ar_velho.jpg"})) === "novo");
// trocou e voltou: o atual vale
s = S({lancFin:[lfRep([{valor:100, comprovante:f("a"), compTrocas:[{de:f("a"), para:f("b")}, {de:f("b"), para:f("a")}]}])], dp:{pix:[dpRep([div(100)])]}});
t("trocou e voltou", urls(comprovantesDe(s, "pedido", s.dp.pix[0])) === "a");

// 6. extras, vários comprovantes e arquivo com nome diferente do gravado no pedido
s = S({lancFin:[lfRep([{valor:100, comprovante:f("outro"), extras:[f("x")]}])], dp:{pix:[dpRep([div(100)])]}});
t("extras e nome diferente", urls(comprovantesDe(s, "pedido", s.dp.pix[0])) === "outro,x");

// 7. sentido contrário: anexado em Negociações ou na Família volta para o acerto
s = S({lancFin:[lfRep([{valor:100, comprovante:null}])], dp:{pix:[dpRep([div(100)], {comprovante:null})]}, pf:{lancamentos:[{origemPix:"d1#0", arqKey:"an_abc123def", arqNome:"n.pdf"}]}});
t("anexado em Negociações aparece no acerto", comprovantesDe(s, "parte", s.lancFin[0].linhas[0].partes[0]).arqs[0].key === "an_abc123def");
t("e no Direcionar", comprovantesDe(s, "pedido", s.dp.pix[0]).estado === "ver");
s = S({lancFin:[lfRep([{valor:100, comprovante:null}])], dp:{pix:[dpRep([div(100)], {comprovante:null})]}, pf:{lancamentos:[{origemPix:"d1#0", arqKey:"an_abc123def", retirado:true}]}});
t("retirado não devolve", comprovantesDe(s, "pedido", s.dp.pix[0]).estado === "sem");

// 8. Pix pago antes e link já pago: o acerto enxerga o arquivo de origem
s = S({lancFin:[{id:"L1", internoId:"I1", linhas:[{tipo:"pagamento", pixFfId:"px1", partes:[{valor:10, comprovante:null}]}, {tipo:"pagamento", linkSolId:"s1", partes:[{valor:20, comprovante:null}]}]}], ff:{pix:[{id:"px1", compKey:"an_pix000001"}], repasses:[]}, lp:{solicitacoes:[{id:"s1", comprovante:{key:"an_lnk000001"}}]}});
t("pix pago antes", comprovantesDe(s, "parte", s.lancFin[0].linhas[0].partes[0]).estado === "ver");
t("link já pago", comprovantesDe(s, "parte", s.lancFin[0].linhas[1].partes[0]).estado === "ver");

// 9. interno: a divisão segue a linha (d.parte) do lançamento
s = S({lancFin:[{id:"L2", internoId:"I2", linhas:[{tipo:"pagamento", partes:[{valor:1, comprovante:f("um")}]}, {tipo:"pagamento", partes:[{valor:2, comprovante:f("dois")}]}]}],
  dp:{pix:[{id:"d2", internoId:"I2", linhas:[0, 1], divisoes:[{valor:1, parte:"d2#0"}, {valor:2, parte:"d2#1"}]}]}});
t("interno: linha certa", urls(comprovantesDe(s, "divisao", {id:"d2", n:1})) === "dois" && urls(comprovantesDe(s, "divisao", {id:"d2", n:0})) === "um");

// 10. estados e arquivo perdido
t("só o nome = indisponível", comprovantesDe(S({dp:{pix:[{id:"d3", comprovante:{nome:"perdido.jpg"}, divisoes:[div(5)]}]}}), "divisao", {id:"d3", n:0}).estado === "indisponivel");
t("sem nada = sem", comprovantesDe(S({}), "repasse", {valor:1}).estado === "sem");
t("sem estado não quebra", comprovantesDe(null, "pedido", null).estado === "sem");

// 10b. o registro guarda um arquivo que o acerto retirou, sem outro: Revisar (não some e não vale como certo)
s = S({lancFin:[lfRep([{valor:100, comprovante:null, comprovanteRemovido:[f("velho")]}])], dp:{pix:[dpRep([div(100)], {comprovante:null})]}});
var rr = comprovantesDe(s, "pf", {origemPix:"d1#0", valor:100, arqData:"/api/arquivo/ar_velho.jpg"});
t("retirado no acerto = revisar", rr.estado === "revisar" && rr.motivo === "retirado" && !rr.arqs.length);

// 11. não altera os dados recebidos
s = S({lancFin:[lfRep([{valor:100, comprovante:f("a")}])], dp:{pix:[dpRep([div(100)])]}});
var antes = JSON.stringify(s); comprovantesDe(s, "divisao", {id:"d1", n:0});
t("só lê", JSON.stringify(s) === antes);

// 12. casos da revisão independente (29/12/2026)
var dv = function(v, d){ return {valor:v, destinoId:d}; };
var pedido = function(divs){ return dpRep(divs, {comprovante:null}); };
var cit = function(r){ return r.revisar.map(function(a){ return a.url.replace("/api/arquivo/ar_", "").replace(".jpg", ""); }).join(","); };
// dois fornecedores e os dois arquivos juntos na 1ª parte: ninguém fica com o do outro
s = S({lancFin:[lfRep([{valor:300, comprovante:f("A"), extras:[Object.assign(f("B"), {rep:true})]}, {valor:500, comprovante:null}])], dp:{pix:[pedido([dv(300, "a"), dv(500, "b")])]}});
t("extras juntos: fornecedor A revisar", comprovantesDe(s, "divisao", {id:"d1", n:0}).estado === "revisar");
t("extras juntos: fornecedor B revisar", comprovantesDe(s, "divisao", {id:"d1", n:1}).estado === "revisar");
// cópia antiga: o pagamento do fornecedor B guardou o arquivo da parte de A
var copia = {fornId:"b", origemPix:"d1#1", valor:500, arqData:f("A").url};
s = S({lancFin:[lfRep([{valor:300, comprovante:f("A")}, {valor:500, comprovante:f("B")}])], dp:{pix:[pedido([dv(300, "a"), dv(500, "b")])]}, pf:{lancamentos:[copia]}});
t("cópia errada: só o do B no pagamento", urls(comprovantesDe(s, "pf", copia)) === "B");
t("cópia errada: não volta pelo pedido", urls(comprovantesDe(s, "divisao", {id:"d1", n:1})) === "B" && urls(comprovantesDe(s, "divisao", {id:"d1", n:0})) === "A");
s = S({lancFin:[lfRep([{valor:300, comprovante:f("A")}, {valor:500, comprovante:null}])], dp:{pix:[pedido([dv(300, "a"), dv(500, "b")])]}, pf:{lancamentos:[copia]}});
var rc = comprovantesDe(s, "pf", copia);
t("cópia errada sem arquivo próprio: revisar", rc.estado === "revisar" && !rc.arqs.length);
// retirado e divisão que sumiu não puxam o arquivo de outro
s = S({lancFin:[lfRep([{valor:100, comprovante:f("NOVO")}])], dp:{pix:[pedido([dv(100, "b")])]}});
t("retirado não mostra o novo", comprovantesDe(s, "pf", {retirado:true, origemPix:"d1#0", valor:100, arqData:""}).estado === "sem");
s = S({lancFin:[lfRep([{valor:300, comprovante:f("A")}, {valor:500, comprovante:f("B")}])], dp:{pix:[pedido([dv(300, "a"), dv(500, "b")])]}});
t("divisão que não existe: nada", comprovantesDe(s, "origem", "d1#2").estado === "sem");
// substituído não volta, mesmo quando não se sabe qual parte é qual
s = S({lancFin:[lfRep([{valor:500, comprovante:f("novo"), compHist:[{de:f("velho"), para:f("novo")}]}, {valor:300, comprovante:f("B")}])], dp:{pix:[pedido([dv(300, "a"), dv(500, "b")])]}});
var rv2 = comprovantesDe(s, "pf", {origemPix:"d1#0", valor:300, arqData:f("velho").url});
t("substituído não vale", !rv2.arqs.length && cit(rv2).indexOf("velho") < 0 && rv2.estado === "revisar");
// duas divisões do mesmo destino viram uma parte: o outro fornecedor continua certo
s = S({lancFin:[lfRep([{valor:300, comprovante:f("A")}, {valor:500, comprovante:f("B")}])], dp:{pix:[pedido([dv(100, "a"), dv(200, "a"), dv(500, "b")])]}});
t("divisões agrupadas", urls(comprovantesDe(s, "divisao", {id:"d1", n:2})) === "B" && urls(comprovantesDe(s, "divisao", {id:"d1", n:0})) === "A");
// maquininha da representante: LF:lançamento#código
s = S({lancFin:[lfRep([{valor:100, comprovante:f("A")}])]});
t("origem pelo código do pagamento", urls(comprovantesDe(s, "origem", "LF:LFR_PK1#p1")) === "A");

console.log(ok + " ok · " + falhas.length + " falhas" + (falhas.length ? "\n- " + falhas.join("\n- ") : ""));
process.exit(falhas.length ? 1 : 0);
