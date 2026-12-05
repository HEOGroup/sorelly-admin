// Teste da conciliação do Direcionar com a DevMaster (05/12/2026). Dados INVENTADOS, nada grava. Uso: node scripts/testar-conciliar-devmaster.mjs
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const cd = await jiti.import("@/apps/montagem/domain/conciliar-devmaster");
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
let ok = 0, falha = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { falha++; console.log("  FALHA "+n+(x ? " -> "+x : "")); } };
const E = "CNPJ 59 · Serenity · Sicredi Serenity";
const lin = (forma, valor, desc, comp, ok0) => ({tipo:"pagamento", forma, valor, isento:false, enviada:true, partes:[{descricao:desc, valor, ok:!!ok0, comprovante:comp ? {nome:"c.jpg", url:"/api/arquivo/x.jpg"} : null}]});
const lf = (id, cod, linhas, fin=true) => ({id, nome:"Teste "+id, cod, origem:"rep", finalizado:fin, etapaComprovantes:fin, conferido:false, linhas});
const bx = (codigo, cli, num, valor, tit, extra={}) => Object.assign({abf_codigo:codigo, abf_tipo:"E", abf_tipodoc:"REC", abf_prefixo:"ORC", abf_numero:tit, abf_clifor:cli, abf_numerario:num, abf_valor:valor, abf_datapgto:"2026-12-01T00:00:00", abf_estornado:"N"}, extra);
let lancFin = [
  lf("A", "000001", [lin("pix", 500.10, E)]),                                   // 1 empresa, vínculo seguro
  lf("B", "000002", [lin("pix", 300, E)]),                                      // 2 empresa, valor diferente
  lf("C", "000003", [lin("acerto_loja", 400, "")]),                             // 3 acerto com loja: dívida
  lf("D", "000004", [lin("pix", 700, "Pontual", true)]),                        // 4 fornecedor com comprovante: precisa do Financeiro
  lf("E", "000005", [lin("pix", 200, "Itaú Marco PJ · Itaú Marco PJ")]),        // 5 destino obrigatório sem comprovante
  lf("F", "000006", [lin("pix", 1105.60, E), lin("pix", 164, E), lin("dinheiro", 50, "DINHEIRO")]),   // 6 um Pix de 1.269,60 cobre acerto + diferença do brinde
  lf("G", "000007", [lin("pix", 100, E), lin("pix", 250, "Mega Sul", true)]),   // 7 acerto confirmado só em parte
  lf("H", "000008", [lin("pix", 80, E, false, true)]),                          // 8 parte já confirmada: nada novo
  lf("I1", "000009", [lin("pix", 90, E)]), lf("I2", "000009", [lin("pix", 90, E)]),   // duplicado no Admin
  lf("J", "000010", [lin("pix", 60, E)]),                                       // baixa estornada
  lf("K", "", [lin("pix", 70, E)]),                                             // cliente sem código
  lf("L", "000012", [lin("pix", 45, "")])];                                     // sem conta
const baixas = [bx("M1", "000001", "PSS", 500.10, "1"), bx("M2", "000002", "PSS", 300.01, "2"), bx("M3", "000003", "ACE", 400, "3"), bx("M4", "000004", "PXB", 700, "4"), bx("M5", "000005", "DBI", 200, "5"),
  bx("M6", "000006", "PSS", 1269.60, "6"), bx("M6d", "000006", "DIN", 50, "6"), bx("M7", "000007", "PSS", 100, "7"), bx("M8", "000008", "PSS", 80, "8"), bx("M9", "000009", "PSS", 90, "9"),
  bx("M10", "000010", "PSS", 60, "10", {abf_estornado:"S"}), bx("M11", "000001", "PIX", 500.10, "11")];
const codDe = (x) => x.cod;
const r = cd.conciliar(lancFin, baixas, codDe);
const seg = (id) => r.seguros.find((x) => x.lf===id), mot = (id) => (r.pendentes.find((x) => x.lf===id) || {}).motivo;
t("1 empresa com vínculo seguro", !!seg("A") && seg("A").mov[0]==="M1" && seg("A").c===50010);
t("2 empresa com valor diferente fica pendente", !seg("B") && mot("B")==="diferença de valor", mot("B"));
t("3 acerto com loja continua dívida", !seg("C") && mot("C")==="parcela de inadimplência", mot("C"));
t("4 fornecedor com comprovante espera o Financeiro", !seg("D") && mot("D")==="conferência financeira necessária", mot("D"));
t("5 sócio sem comprovante não confirma", !seg("E") && mot("E")==="conferência financeira necessária", mot("E"));
t("6 um Pix cobre acerto + diferença do brinde", !!seg("F") && seg("F").partes.length===2 && seg("F").c===126960 && mot("F")==="dinheiro: regra própria");
t("7 acerto parcial: só a conta da empresa", !!seg("G") && seg("G").partes.length===1 && mot("G")==="conferência financeira necessária");
t("8 parte já confirmada não repete", !seg("H"));
t("duplicado no Admin fica pendente", !seg("I1") && !seg("I2") && mot("I1")==="possível duplicidade", mot("I1"));
t("baixa estornada não conta", !seg("J") && mot("J")==="sem baixa na DevMaster nesta conta", mot("J"));
t("cliente sem código fica pendente", !seg("K") && /vínculo incerto/.test(mot("K")||""));
t("sem conta fica pendente", mot("L")==="conta não identificada", mot("L"));
// grava pelas ações oficiais (FIN_LINHA) no reducer de verdade
let s = {lancFin, acertosConsignado:[], dp:{pix:[]}, pf:null};
const aplica = (st) => { const rr = cd.conciliar(st.lancFin, baixas, codDe); let n = 0; rr.seguros.forEach((sg) => { cd.acoesDaConciliacao(sg, st.lancFin.find((x) => x.id===sg.lf), 1796500000000).forEach((a) => { st = reducer(st, a); n++; }); }); return [st, n]; };
let n1; [s, n1] = aplica(s);
const L = (id) => s.lancFin.find((x) => x.id===id);
t("gravou 4 linhas (A, F×2, G)", n1===4, String(n1));
t("A virou conferido com origem e referência", L("A").conferido===true && L("A").conferidoPor==="Conciliação DevMaster" && L("A").linhas[0].partes[0].conc.origem===cd.ORIGEM_CONC && L("A").linhas[0].partes[0].conc.mov[0]==="M1");
t("F: Pix confirmados, dinheiro pendente, acerto não conferido", L("F").linhas[0].partes[0].ok && L("F").linhas[1].partes[0].ok && !L("F").linhas[2].partes[0].ok && !L("F").conferido);
t("G: parcial (fornecedor segue pendente)", L("G").linhas[0].partes[0].ok && !L("G").linhas[1].partes[0].ok && !L("G").conferido);
t("valores e comprovantes intactos", L("G").linhas[1].partes[0].comprovante.url==="/api/arquivo/x.jpg" && L("F").linhas[0].valor===1105.60);
const antes = JSON.stringify(s.lancFin); let n2; [s, n2] = aplica(s);
t("repetir a conciliação não grava nada", n2===0 && JSON.stringify(s.lancFin)===antes, String(n2));
const s3 = JSON.parse(JSON.stringify(s)); const r3 = cd.conciliar(s3.lancFin, baixas, codDe);
t("depois de recarregar: baixa usada não serve a outro lançamento", r3.seguros.length===0);
t("ação não confirma parte alterada depois do cruzamento", cd.acoesDaConciliacao({lf:"B", numerario:"PSS", titulo:"x", mov:["Z"], cod:"000002", dataDm:"", partes:[{i:0, j:0, c:30001}]}, L("B"), 1).length===0);
console.log("\n"+ok+" OK, "+falha+" falha(s)"); process.exit(falha ? 1 : 0);
