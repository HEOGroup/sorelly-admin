// BASE DA SIMULAÇÃO (Marcus, 30/11/2026): as 3 condicionais abertas de uma revendedora real (lidas só em leitura na DevMaster) reproduzidas na Karine Teste, sem nenhum dado pessoal.
// Ficaram só códigos comerciais, preços e quantidades; números das condicionais são fictícios (990001 a 990003). Material de apoio (MU0086) e kit bolsinhas (MP0063) têm valor fictício (R$ 60 e R$ 40) para o teste.
// O grupo de cada peça foi deduzido pelo começo do código (a DevMaster não foi consultada para isso). Roda só no navegador; não grava nada.
import { descBonita, ehMaterialCobrado, ehMaterialVendido, itensDe, totaisKit, unir } from "@/apps/montagem/domain/conferencia-pecas";
var RAW = [["990001","2B0069:28 2B0086:32 2B0114:28 2B0122:28 A0387016:134 A1396019:122 A1579011:88 A1588014:122 A1768010:58 A1924012:44 A2108013:68 A2128017:88 A2144018:68 A2159020:144 A2162015:88 A2173016:88 AA0030:88 B2443:88 B2494:88 B2702:122 B2938:96 B3055:96 B3224:58 B3516:68 B3564:32 B3680:88 B3772:144 B3776:122 B3887:168 B4046:122 B4133:58 B4185:84 B4260:88 B4531:68 B4544:32 B4568:96 B4581:78 B4588:88 B4596:88 B4724:68 B4767:58 B4784:88 B4809:122 B4810:88 B4898:38 B4915:68 B4950:58 B5042:88 BB0100:20 BB0169:34 BB0706:78 BB0747:22 BB1105:28 BB1109:28 BB1169:48 BB1182:84 BB1306:56 BB1345:32 BB1349:44 BB1351:44 BB1351:44 BB1353:44 BB1355:48 BB1427:78 CC0148:112 CC0152:88 CC0267:88 CC0357:188 CK0115:112 CK0212:88 CK0335:212 CK0345:262 CK0414:212 CK0490:138 CK0505:128 CK0505:128 CK0520:88 CK0554:96 CK0562:168 CK0568:168 CK0587:58 CL0023:52 CL0080:68 CL1641:96 CL1862:168 CL2088:96 CL2240:88 CL2246:122 CL2388D:88 CL2451S:122 CL2456M:112 CL2501:112 CL2520:112 CL2571:144 CL2616:68 COL0021:144 I0614:58 I0637:68 M0795:188 M0799:168 M0889:132 M0892:132 MP0062:12 MP0062:12 MP0063:40 MU0086:60 MU0090:20 P0740:68 P0871:122 P1134:88 P1169:88 P1176:144 P1388:112 P1437:88 P1703:118 P1750:84 P1789:56 P1822:96 P1843:222 P1922:68 P1924:88 P1925:88 P1933:58 P1936:56 P1941:56 P1950:132 P1992:88 P2017:88 P2066:48 P2096:96 SP0474:212 T0146:44 T0203:44 T0299:56"],["990002","B3903:144 B4563:96 B4878:68 CL1711:44 CL1994:188 CL2456D:112 CL2623M:112 CL2630:148 M0709:138 M0755:212"],["990003","A1834019:68 A1912018:228 A2029015:122 A2113024:122 A2200018:68 A2201018:88 A2338018:58 A2345018:68 A2347018:44 B2757:88 B3552:88 B4471:68 B5073:98 B5075:88 B5156:68 BB1460:38 BB1468:56 BB1469:68 BBA0077018:44 CC0404:96 CC0405:88 CC0407:78 CL1616:96 CL1711:44 CL1711:44 CL1822:88 CL1988:112 CL2015:56 CL2387D:122 CL2497:112 CL2574:96 CL2629T:88 CL2722G:88 CL2723G:68 CL2731:68 COL0146:96 I0443:68 I0595:44 I0716:88 I0719:28 I0721:44 M0551:88 M0689:132 M0787:168 M0841:88 M0886:88 M0888:88 M0905:88 M0926:96"]];
// peças que NÃO voltaram (foram vendidas): chave "condicional|código" = quantidade. Somam R$ 2.110,00 com 1 flanela (MP0062).
var NAO_DEV = {"990003|A1912018":1,"990002|B4878":1,"990003|I0716":1,"990001|BB1306":1,"990001|CK0505":1,"990001|A1588014":1,"990001|BB1353":1,"990001|CK0554":1,"990001|BB1169":1,"990001|CL2520":1,"990003|A2029015":1,"990003|M0886":1,"990001|B4046":1,"990001|B4950":1,"990001|B4898":1,"990003|A2113024":1,"990001|BB1182":1,"990001|B4568":1,"990001|CK0562":1,"990001|B5042":1,"990003|CL2387D":1,"990001|MP0062":1,"990001|MU0086":1,"990001|MP0063":1};
var GRUPOS = [[/^BB/, "19", "Brincos Select"], [/^(2B|B\d)/, "02", "Brincos"], [/^(A\d|AA)/, "01", "Anéis"], [/^(CC|CK|CL|COL)/, "04", "Colares"], [/^I\d/, "05", "Infantil"], [/^M[0-9]/, "03", "Conjuntos"], [/^MP/, "08", "Suporte"], [/^MU/, "14", "Material de uso geral"], [/^P\d/, "06", "Pulseiras"], [/^SP/, "16", "Sorelly Premium"], [/^T\d/, "07", "Tornozeleiras"]];
var BARRAS = {}, SEQ = 0;
function barrasDe(c){ if(!BARRAS[c]) BARRAS[c] = "7890"+String(10000000+(++SEQ)); return BARRAS[c]; }   // um número de barras fixo por código
function iso(dias){ var d = new Date(); d.setDate(d.getDate()+dias); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function grupoDe(cod){ for(var i = 0; i<GRUPOS.length; i++) if(GRUPOS[i][0].test(cod)) return GRUPOS[i]; return [0, "00", "Outros"]; }
function montar(numero, itensRaw, emissao, previsao, vendedor){
  var porGrupo = {}, total = 0, valor = 0, ordem = [];
  itensRaw.forEach(function(t){ var p = t.split(":"), g = grupoDe(p[0]), cod = g[1];
    if(!porGrupo[cod]){ porGrupo[cod] = {cod:cod, nome:g[2], itens:[]}; ordem.push(cod); }
    var it = porGrupo[cod].itens.find(function(x){ return x.codigo===p[0]; });
    if(!it){ it = {codigo:p[0], barras:barrasDe(p[0]), desc:(g[2].replace(/s$/, "").toUpperCase()+" "+p[0]), valor:Number(p[1]), qtd:0}; porGrupo[cod].itens.push(it); }
    it.qtd++; total++; valor += Number(p[1]); });
  return {numero:numero, emissao:emissao, previsao:previsao, vendedor:vendedor, pecas:total, valor:Math.round(valor*100)/100, produtoQtd:0, grupos:ordem.map(function(c){ return porGrupo[c]; })};
}
// as 3 condicionais da simulação (formato da rota /api/representante/condicionais)
function condicionaisBase(){ return RAW.map(function(r, i){ return montar(r[0], r[1].split(" "), iso(-60+i*8), iso(0), ["Ana Maria", "Mayara Heloise", "Letícia Alves"][i]); }); }
// kit novo fictício: 60 peças para a conferência da entrega (rota com ?recente=1)
function kitNovoBase(){ var d1 = RAW[0][1].split(" ").filter(function(t){ return !/^(MP|MU)/.test(t); }), d3 = RAW[2][1].split(" ").filter(function(t){ return !/^(MP|MU)/.test(t); });
  return montar("990004", d1.slice(0, 40).concat(d3.slice(0, 20)), iso(-1), iso(30), "Ana Maria"); }
// o mesmo novo kit dividido em 3 condicionais (990004: 25 peças · 990005: 20 · 990006: 15), para a seleção da entrega mostrar mais de uma (30/11/2026)
function kitNovoCondicionais(){ var d1 = RAW[0][1].split(" ").filter(function(t){ return !/^(MP|MU)/.test(t); }), d3 = RAW[2][1].split(" ").filter(function(t){ return !/^(MP|MU)/.test(t); }), tags = d1.slice(0, 40).concat(d3.slice(0, 20));
  return [["990004", tags.slice(0, 25)], ["990005", tags.slice(25, 45)], ["990006", tags.slice(45, 60)]].map(function(x){ return montar(x[0], x[1], iso(-1), iso(30), "Ana Maria"); }); }
// conferência da bipagem já feita: tudo voltou, exceto as peças de NAO_DEV. Mesma conta da tela de bipagem (mobile/conf-devolucao.js): o valor vendido NASCE das peças.
// extra (07/12/2026, cenário M): mais peças que não voltaram, {"condicional|código": qtd}, somadas às de NAO_DEV (venda acima de R$ 5.000,00)
function devolucaoBase(numeros, extra){
  var conds = condicionaisBase().filter(function(c){ return !numeros || numeros.indexOf(c.numero)>=0; }).map(unir), lidos = {}, hist = [], naoDev = Object.assign({}, NAO_DEV, extra||{});
  conds.forEach(function(c){ itensDe(c).forEach(function(i){ var ch = c.numero+"|"+i.codigo, falta = Math.min(i.qtd, naoDev[ch]||0), ok = i.qtd-falta; if(ok>0){ lidos[ch] = ok; for(var q = 0; q<ok; q++) hist.push(ch); } }); });
  var tot = totaisKit(conds), voltaram = 0, vendidas = 0, vv = 0, vm = 0, matItens = [], vendaItens = [], vendidasItens = [];
  conds.forEach(function(c){ itensDe(c).forEach(function(i){ var l = Math.min(i.qtd, lidos[c.numero+"|"+i.codigo]||0), q = i.qtd-l; voltaram += l; vendidas += q; vv += q*i.valor;
    if(q>0 && !ehMaterialCobrado(i.codigo)) vendidasItens.push({codigo:i.codigo, qtd:q, valor:i.valor, cond:c.numero});
    if(q>0 && ehMaterialCobrado(i.codigo)){ vm += q*i.valor; matItens.push({codigo:i.codigo, desc:descBonita(i.desc)||"", qtd:q, valor:i.valor, cond:c.numero}); }
    if(q>0 && ehMaterialVendido(i.codigo)) vendaItens.push({codigo:i.codigo, desc:descBonita(i.desc)||"", qtd:q, valor:i.valor, cond:c.numero}); }); });
  return {lidos:lidos, erros:[], hist:hist, maleta:false, confirmou:true, ultimo:null, resumo:{voltaram:voltaram, saiu:tot.pecas, vendidas:vendidas, valorVendido:Math.round((vv-vm)*100)/100, materiais:Math.round(vm*100)/100, materiaisItens:matItens, vendaItens:vendaItens, vendidasItens:vendidasItens, conds:conds.map(function(c){ return c.numero; }), em:Date.now()}};
}
export { condicionaisBase, kitNovoBase, kitNovoCondicionais, devolucaoBase, iso };
