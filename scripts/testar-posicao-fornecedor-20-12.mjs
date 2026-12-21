// Teste da regra comum de fornecedores e prestadores (20/12/2026): posição, reserva, divergência, conciliação Direcionar × Resumo.
// Rodar: node --import ./scripts/lib/alias-src.mjs scripts/testar-posicao-fornecedor-20-12.mjs
import { posicaoCiclo, somarPosicoes, composicaoTexto, avaliarDirecionamento, avisosDivergencia, etapaConciliada, pedidoConfirmadoNoResumo, estadoPartes } from "../src/apps/montagem/domain/posicao-fornecedor.js";
import { nomeCurtoPessoa } from "../src/apps/montagem/domain/pf-mes.js";
let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if(cond){ ok++; console.log("  OK  ", nome); } else { falha++; console.log("  FALHA", nome, extra !== undefined ? JSON.stringify(extra) : ""); } };
// 1) exemplo obrigatório
const p = posicaoCiclo({negociado:1000, confirmados:300, conferencia:200, direcionados:150});
t("1a. dívida 1.000, confirmados 300 → saldo devedor 700", p.saldoDevedor===700, p);
t("1b. conferência 200 + direcionados 150 reservam → disponível 350", p.disponivel===350 && p.reservado===350, p);
// 2) ajustes e maquininha (compensação da Pontual continua abatendo a dívida)
const q = posicaoCiclo({negociado:1000, ajustes:50, maquininha:200, confirmados:100});
t("2a. dívida = negociado − ajustes − maquininha", q.divida===750 && q.saldoDevedor===650 && q.disponivel===650, q);
// 3) reserva recalcula: cancelar o direcionado devolve o valor
const q2 = posicaoCiclo({negociado:1000, confirmados:300, conferencia:200, direcionados:0});
t("3a. cancelar os Direcionados recalcula a reserva (disponível 500)", q2.disponivel===500, q2);
// confirmar a parte em Conferência: abate a dívida e a reserva sai (uma única vez)
const q3 = posicaoCiclo({negociado:1000, confirmados:500, conferencia:0, direcionados:150});
t("3b. parte confirmada abate uma só vez: saldo 500, disponível 350", q3.saldoDevedor===500 && q3.disponivel===350, q3);
// 4) limite de direcionamento
t("4a. dentro do disponível passa", avaliarDirecionamento(p, 350).ok===true);
t("4b. acima do disponível recusa sem autorização", avaliarDirecionamento(p, 351).ok===false && avaliarDirecionamento(p, 351).excesso===1);
t("4c. acima do disponível passa com autorização explícita", avaliarDirecionamento(p, 400, true).ok===true && avaliarDirecionamento(p, 400, true).excesso===50);
t("4d. valor zero ou negativo recusa", avaliarDirecionamento(p, 0).ok===false && avaliarDirecionamento(p, -5, true).ok===false);
// 5) crédito e reserva acima do saldo
const c = posicaoCiclo({negociado:100, confirmados:130});
t("5a. pago a mais vira crédito e não deixa disponível", c.credito===30 && c.disponivel===0, c);
t("5b. reserva acima do saldo é sinalizada", posicaoCiclo({negociado:100, conferencia:80, direcionados:50}).acimaDoSaldo===true);
// 6) soma de janelas
const s2 = somarPosicoes([p, q3]);
t("6a. soma das janelas usa a mesma conta", s2.negociado===2000 && s2.saldoDevedor===1200 && s2.disponivel===700, s2);
t("6b. composição escrita traz saldo e disponível", /Saldo devedor R\$ 700,00/.test(composicaoTexto(p)) && /Disponível para direcionar R\$ 350,00/.test(composicaoTexto(p)), composicaoTexto(p));
// 7) divergência de valor entre o Direcionar e Negociações (valores sintéticos: diferença grande, de reais e de centavos)
const casos = [["A", 1500, 1494], ["B", 700.2, 698.2], ["C", 2000.4, 1978.8], ["D", 1000.08, 1000]];
casos.forEach(([id, pfv, dpv]) => { const av = avisosDivergencia({valor:pfv, conta:"—"}, {valor:dpv, et:2}); t("7. caso "+id+": diferença de valor Direcionar × Negociações é sinalizada", av.length===1 && av[0].tipo==="valor", av); });
t("7b. mesmo valor não sinaliza", avisosDivergencia({valor:899}, {valor:899, et:3}).length===0);
const benef = (l) => (l.beneficiario && (String(l.beneficiario.doc)==="DOC-FORNECEDOR") );
t("7c. beneficiário diferente do fornecedor é sinalizado", avisosDivergencia({valor:1200}, null, {valor:1200, beneficiario:{doc:"DOC-OUTRA-EMPRESA", nome:"Outra Empresa Sintetica Ltda"}}, benef).some(a => a.tipo==="beneficiario"));
t("7d. beneficiário igual não sinaliza", avisosDivergencia({valor:899}, null, {valor:899, beneficiario:{doc:"DOC-FORNECEDOR", nome:"Fornecedor Sintetico Alfa"}}, benef).length===0);
t("7e. valor do comprovante diferente do lançamento é sinalizado", avisosDivergencia({valor:1010.4}, null, {valor:1020.4}).length===1);
// 8) etapa conciliada: nunca simplesmente a mais avançada
t("8a. Direcionar confirmou, valor bate, Resumo ainda não conferiu → Confirmado nas duas", etapaConciliada({valor:899}, {et:3, valor:899}, []).etapa===3);
const av = avisosDivergencia({valor:854.2}, {et:3, valor:852.2});
t("8b. Direcionar confirmou mas o valor diverge → Conferência sinalizada", etapaConciliada({valor:854.2}, {et:3, valor:852.2}, av).etapa===2 && etapaConciliada({valor:854.2}, {et:3, valor:852.2}, av).avisos.length===1);
t("8c. conferência explícita do Financeiro continua valendo, sinalizada", etapaConciliada({valor:854.2, conferido:true}, {et:2, valor:852.2}, av).etapa===3);
t("8d. Direcionado sem comprovante fica em Direcionados", etapaConciliada({valor:100}, {et:1, valor:100}, []).etapa===1);
// 9) pagamento dividido: o pedido só confirma com todas as partes conferidas
const lanc = {"A#0":[{conferido:true}], "A#1":[{conferido:false}], "B#0":[{conferido:true}], "B#1":[{conferido:true}]};
t("9a. duas partes, uma sem conferir → pedido fica em Conferência", pedidoConfirmadoNoResumo([{}, {}], lanc, "A", {})===false);
t("9b. todas as partes conferidas → confirmado", pedidoConfirmadoNoResumo([{}, {}], lanc, "B", {})===true);
t("9c. parte sem lançamento ligado → não confirma", pedidoConfirmadoNoResumo([{}, {}, {}], lanc, "B", {})===false);
t("9d. parte com divergência → não confirma", pedidoConfirmadoNoResumo([{}, {}], lanc, "B", {"B#1":[{tipo:"valor"}]})===false);
// 9e) pagamento dividido entre fornecedor (pf), família (ff) e empresa (sem livro no Resumo)
{ const dv = [{valor:500}, {valor:300}, {valor:200}], pfL = {"M#0":[{conferido:true}]}, ffL = {"M#1":[{auditoria:"CONFIRMADO"}]};
  let ps = estadoPartes(dv, pfL, "M", {}, ffL);
  t("9e. três partes: fornecedor e família confirmadas, empresa sem livro", ps.length===3 && ps[0].livro==="pf" && ps[0].confirmada && ps[1].livro==="ff" && ps[1].confirmada && ps[2].livro==="sem" && !ps[2].confirmada, ps);
  t("9f. a parte da empresa só o Direcionar confirma: o conjunto fica em Conferência", pedidoConfirmadoNoResumo(dv, pfL, "M", {}, ffL)===false);
  t("9g. só fornecedor + família (sem empresa): fecha pelo Resumo", pedidoConfirmadoNoResumo(dv.slice(0, 2), pfL, "M", {}, ffL)===true);
  t("9h. família aguardando: o conjunto não fecha", pedidoConfirmadoNoResumo(dv.slice(0, 2), pfL, "M", {}, {"M#1":[{auditoria:"PENDENTE"}]})===false);
  t("9i. família com divergência de valor: sinalizada e não fecha", (ps = estadoPartes(dv.slice(0, 2), pfL, "M", {}, {"M#1":[{auditoria:"DIVV"}]}))[1].aviso===true && !ps[1].confirmada);
  t("9j. Pix cortado em dois lançamentos (~2) vale uma parte só", estadoPartes([{valor:100}], {"N#0":[{conferido:true}, {conferido:true}]}, "N", {}, {}).length===1);
  t("9k. um dos lançamentos da parte sem conferir: parte não confirma", estadoPartes([{valor:100}], {"N#0":[{conferido:true}, {conferido:false}]}, "N", {}, {})[0].confirmada===false);
  t("9l. divisão zerada não é parte e o índice das demais não muda", (ps = estadoPartes([{valor:0}, {valor:50}], {"P#1":[{conferido:true}]}, "P", {}, {})).length===1 && ps[0].k===1 && ps[0].confirmada, ps); }
// 10) nomes do painel
t("10a. nome com preposição e 4 componentes", nomeCurtoPessoa("Fulana de Tal dos Santos")==="Fulana Tal Santos");
t("10b. nome curto não muda", nomeCurtoPessoa("Fulana")==="Fulana" && nomeCurtoPessoa("Empresa")==="Empresa");
t("10c. nome comercial de empresa não é cortado", nomeCurtoPessoa("Empresa de Seguranca e Vigilancia Alfa Ltda")==="Empresa de Seguranca e Vigilancia Alfa Ltda" && nomeCurtoPessoa("Alfa Servicos de Limpeza e Conservacao")==="Alfa Servicos de Limpeza e Conservacao");
t("11. aviso de valor escreve o milhar com ponto (R$ 1.700,00)", /R\$ 1\.700,00/.test(avisosDivergencia({valor:1650.5}, {valor:1700, et:2})[0].txt) && /R\$ 1\.650,50/.test(avisosDivergencia({valor:1650.5}, {valor:1700, et:2})[0].txt));
console.log("\n"+ok+" ok, "+falha+" com falha"); process.exit(falha ? 1 : 0);
