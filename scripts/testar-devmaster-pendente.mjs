// Teste da marca "DevMaster · Pendente de conciliação" (20/12/2026). Dados 100% sintéticos: nenhum nome, valor ou código real.
// Rodar: node --import ./scripts/lib/alias-src.mjs scripts/testar-devmaster-pendente.mjs
import { pendentesDevmaster, pendentesDoFornecedor, pagoComPendentes, movimentosDeBaixas, idMovimento, MARCA_DEVMASTER_PENDENTE } from "../src/apps/montagem/domain/devmaster-pendente.js";
let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if(cond){ ok++; console.log("  OK  ", nome); } else { falha++; console.log("  FALHA", nome, extra !== undefined ? JSON.stringify(extra) : ""); } };
const copia = (o) => JSON.parse(JSON.stringify(o));

// fornecedores de teste: 901 (caixa próprio, Pix), 902 (caixa próprio, cartão). Movimentos M1..M6.
const movs = [
  {id:"dm:CXT/01/001:G1:PX1:C10", fornId:901, valor:1000, data:"2026-11-05", natureza:"Pix", conta:"Caixa teste A", documento:"ORC-1"},
  {id:"dm:CXT/01/001:G2:PX1:C11", fornId:901, valor:250.5, data:"2026-11-06", natureza:"Pix", conta:"Caixa teste A"},
  {id:"dm:CXT/01/002:G3:CC1:C12:A777", fornId:902, valor:300, data:"2026-11-07", natureza:"Cartão/maquininha", conta:"Caixa teste B"},
  {id:"dm:CXT/01/001:G4:PX1:C13", fornId:901, valor:80, data:"2026-11-08", natureza:"Pix", estornado:true},
  {id:"dm:CXT/09/009:G5:PX9:C14", fornId:null, valor:500, data:"2026-11-09", natureza:"Pix", conta:"Caixa compartilhado teste"},
  {id:"dm:CXT/01/001:G6:PX1:C15", fornId:901, valor:40, data:"2026-10-20", natureza:"Pix"},
];
const lancs = [
  {id:1, fornId:901, valor:700},                       // lançamento sem vínculo: não mexe na pendência
  {id:2, fornId:901, valor:250.5, dmMov:"dm:CXT/01/001:G2:PX1:C11"},
];
const A = copia(movs), B = copia(lancs);

// 1) pendência básica
const r = pendentesDevmaster(movs, lancs, {desde:"2026-11-01"});
t("1a. marca escrita certa", r.marca==="DevMaster · Pendente de conciliação" && MARCA_DEVMASTER_PENDENTE===r.marca);
t("1b. movimento sem lançamento ligado vira pendente (2 itens, R$ 1.300,00)", r.itens.length===2 && r.total===1300, r.itens);
t("1c. movimento com lançamento ligado não é pendente", !r.itens.some(i => /G2/.test(i.movId)) && r.vinculados.length===1 && r.vinculados[0].diferenca===0, r.vinculados);
t("1d. total por fornecedor", r.porFornecedor[901].valor===1000 && r.porFornecedor[902].valor===300 && r.porFornecedor[901].n===1, r.porFornecedor);
t("1e. chave do item é estável", r.itens[0].chave==="dmp:dm:CXT/01/001:G1:PX1:C10");
t("1f. a peça não altera a entrada", JSON.stringify(movs)===JSON.stringify(A) && JSON.stringify(lancs)===JSON.stringify(B));

// 2) pendente não liquida nada
t("2a. todo item sai com abate 0 e liquida false", r.itens.every(i => i.abate===0 && i.liquida===false) && r.abate===0);
const pg = pagoComPendentes(lancs, r);
t("2b. pago = só lançamentos (950,50); pendente fica à parte (1.300,00)", pg.pago===950.5 && pg.totalQueAbate===950.5 && pg.pendenteDevmaster===1300, pg);

// 3) vinculação posterior retira a pendência sem repetir o pagamento
const lancs2 = lancs.concat([{id:3, fornId:901, valor:1000, dmMov:"dm:CXT/01/001:G1:PX1:C10"}]);
const r2 = pendentesDevmaster(movs, lancs2, {desde:"2026-11-01"});
t("3a. depois do vínculo o movimento sai da lista", r2.itens.length===1 && r2.total===300, r2.itens);
t("3b. o pago sobe uma vez só (pelo lançamento): 1.950,50", pagoComPendentes(lancs2, r2).totalQueAbate===1950.5 && pagoComPendentes(lancs2, r2).pago+r2.total===2250.5);
const r2b = pendentesDevmaster(movs, lancs2, {desde:"2026-11-01"});
t("3c. rodar de novo dá o mesmo resultado (idempotente)", JSON.stringify(r2)===JSON.stringify(r2b));
const r2c = pendentesDevmaster(movs, lancs, {desde:"2026-11-01", vinculos:{"dm:CXT/01/001:G1:PX1:C10":1}});
t("3d. vínculo guardado fora do lançamento também retira a pendência", r2c.itens.length===1 && r2c.vinculados.length===2, r2c.itens);
const r2d = pendentesDevmaster(movs, lancs.concat([{id:3, fornId:901, valor:1000, dmMov:"dm:CXT/01/001:G1:PX1:C10", retirado:true}]), {desde:"2026-11-01"});
t("3e. lançamento retirado não segura o vínculo: a pendência volta", r2d.itens.length===2 && r2d.total===1300);

// 4) estorno, repetição e filtros
t("4a. movimento estornado não é pendência", !r.itens.some(i => /G4/.test(i.movId)) && r.ignorados.estornados===1, r.ignorados);
const comEst = movs.concat([{id:"dm:EST1", fornId:901, valor:1000, data:"2026-11-10", estornoDe:"dm:CXT/01/001:G1:PX1:C10"}]);
const r4 = pendentesDevmaster(comEst, lancs, {desde:"2026-11-01"});
t("4b. movimento desfeito por estorno posterior sai junto com o estorno", r4.itens.length===1 && r4.total===300 && r4.ignorados.estornados===3, r4.ignorados);
const r4c = pendentesDevmaster(movs.concat([copia(movs[0])]), lancs, {desde:"2026-11-01"});
t("4c. mesmo movimento lido duas vezes conta uma vez", r4c.itens.length===2 && r4c.total===1300 && r4c.ignorados.repetidos===1);
t("4d. filtro de data deixa fora o que é anterior", r.ignorados.foraDoFiltro===1 && pendentesDevmaster(movs, lancs).itens.length===3);
t("4e. filtro por fornecedor", pendentesDevmaster(movs, lancs, {fornId:902}).itens.length===1 && pendentesDoFornecedor(r, 901).total===1000 && pendentesDoFornecedor(r, 903).total===0);

// 5) atribuição não segura não é forçada
t("5a. movimento sem fornecedor seguro vai para ambíguos, fora do total", r.ambiguos.length===1 && r.ambiguos[0].valor===500 && !r.itens.some(i => i.fornId==null), r.ambiguos);
const r5 = pendentesDevmaster(movs, lancs.concat([{id:9, fornId:950, valor:500, dmMov:"dm:CXT/09/009:G5:PX9:C14"}]), {desde:"2026-11-01"});
t("5b. vínculo manual resolve o ambíguo", r5.ambiguos.length===0 && r5.vinculados.length===2);

// 6) fonte indisponível nunca parece zero
[null, undefined, {indisponivel:true, motivo:"tempo esgotado"}, "erro"].forEach((fonte, i) => { const x = pendentesDevmaster(fonte, lancs); t("6a."+i+" fonte indisponível devolve indisponivel:true, sem lista e sem total", x.indisponivel===true && x.itens===null && x.total===null, x); });
t("6b. opção indisponivel vale mesmo com lista", pendentesDevmaster([], lancs, {indisponivel:true}).indisponivel===true);
const vazio = pendentesDevmaster([], lancs);
t("6c. fonte lida e sem movimento = lista vazia de verdade", vazio.indisponivel===false && Array.isArray(vazio.itens) && vazio.itens.length===0 && vazio.total===0);
t("6d. tela de um fornecedor repassa a indisponibilidade", pendentesDoFornecedor(pendentesDevmaster(null, lancs), 901).indisponivel===true && pendentesDoFornecedor(null, 901).total===null);
t("6e. soma com fonte indisponível não mostra zero", pagoComPendentes(lancs, pendentesDevmaster(null, lancs)).pendenteDevmaster===null && pagoComPendentes(lancs, pendentesDevmaster(null, lancs)).indisponivel===true);
const parc = pendentesDevmaster(movs, lancs, {desde:"2026-11-01", fornIndisponiveis:[902]});
t("6f. falha só em um fornecedor: ele fica indisponível, os outros seguem", parc.parcial===true && parc.porFornecedor[902].indisponivel===true && parc.porFornecedor[902].valor===null && parc.total===1000 && pendentesDoFornecedor(parc, 902).indisponivel===true && pendentesDoFornecedor(parc, 901).total===1000, parc.porFornecedor);

// 7) avisos de vínculo (não mudam valor, só sinalizam)
const r7 = pendentesDevmaster(movs, [{id:5, fornId:901, valor:990, dmMov:"dm:CXT/01/001:G1:PX1:C10"}], {desde:"2026-11-01"});
t("7a. valor do lançamento diferente do movimento gera aviso, sem pendência", r7.avisos.some(a => a.tipo==="valor" && a.diferenca===-10) && !r7.itens.some(i => /G1/.test(i.movId)), r7.avisos);
const r7b = pendentesDevmaster(movs, [{id:5, fornId:901, valor:600, dmMov:"dm:CXT/01/001:G1:PX1:C10"}, {id:6, fornId:901, valor:400, dmMov:"dm:CXT/01/001:G1:PX1:C10"}], {desde:"2026-11-01"});
t("7b. duas partes que somam o movimento não geram aviso", r7b.avisos.length===0 && r7b.vinculados[0].lancIds.length===2 && r7b.vinculados[0].diferenca===0, r7b.avisos);
const r7c = pendentesDevmaster(movs, [{id:5, fornId:901, valor:1000, dmMov:"dm:CXT/01/001:G1:PX1:C10"}, {id:6, fornId:901, valor:1000, dmMov:"dm:CXT/01/001:G1:PX1:C10"}], {desde:"2026-11-01"});
t("7c. dois lançamentos cheios no mesmo movimento = possível repetição (aviso de valor +1.000)", r7c.avisos.some(a => a.tipo==="valor" && a.diferenca===1000), r7c.avisos);
const r7d = pendentesDevmaster(movs, [{id:5, fornId:901, valor:1250.5, dmMov:["dm:CXT/01/001:G1:PX1:C10", "dm:CXT/01/001:G2:PX1:C11"]}], {desde:"2026-11-01"});
t("7d. um lançamento que cobre dois movimentos confere pela soma", r7d.avisos.length===0 && r7d.vinculados.length===2 && r7d.itens.length===1, r7d.avisos);
const r7e = pendentesDevmaster(movs, [{id:5, fornId:902, valor:1000, dmMov:"dm:CXT/01/001:G1:PX1:C10"}], {desde:"2026-11-01"});
t("7e. lançamento de outro fornecedor ligado ao movimento é sinalizado", r7e.avisos.some(a => a.tipo==="fornecedor"), r7e.avisos);
const r7f = pendentesDevmaster(movs, [{id:5, fornId:901, valor:10, dmMov:"dm:NAO-EXISTE"}], {desde:"2026-11-01"});
t("7f. vínculo para movimento que não veio na leitura só avisa", r7f.avisos.some(a => a.tipo==="vinculo_sem_movimento") && r7f.itens.length===3);

// 8) das linhas de baixa (uma por parcela) para o movimento com id estável
const caixas = {"CXT/01/001":{fornId:901, natureza:"Pix", nome:"Caixa teste A"}, "CXT/01/002":{fornId:902, natureza:"Cartão/maquininha", nome:"Caixa teste B"}, "CXT/09/009":{fornId:null, natureza:"Pix", nome:"Caixa compartilhado teste"}};
const L = (o) => Object.assign({abf_tipo:"E", abf_tpclifor:"C", abf_banco:"CXT", abf_agencia:"01", abf_conta:"001", abf_grupobx:"G1", abf_numerario:"PX1", abf_clifor:"C10", abf_datapgto:"2026-11-05T00:00:00", abf_valorreais:0, abf_estornado:"N", abf_prefixo:"ORC", abf_numero:"1"}, o);
const linhas = [
  L({abf_codigo:"1001", abf_valorreais:600}), L({abf_codigo:"1002", abf_valorreais:400}),                      // mesma baixa, duas parcelas
  L({abf_codigo:"1003", abf_conta:"002", abf_grupobx:"G3", abf_numerario:"CC1", abf_clifor:"C12", abf_nsu:"A777", abf_valorreais:150}),
  L({abf_codigo:"1004", abf_conta:"002", abf_grupobx:"G3", abf_numerario:"CC1", abf_clifor:"C12", abf_nsu:"A777", abf_valorreais:150}),
  L({abf_codigo:"1005", abf_conta:"002", abf_grupobx:"G3", abf_numerario:"CC1", abf_clifor:"C12", abf_nsu:"B888", abf_valorreais:90}),   // outro cartão na mesma baixa
  L({abf_codigo:"1006", abf_grupobx:"G4", abf_clifor:"C13", abf_valorreais:80, abf_estornado:"S"}),
  L({abf_codigo:"1007", abf_agencia:"09", abf_conta:"009", abf_grupobx:"G5", abf_numerario:"PX9", abf_clifor:"C14", abf_valorreais:500}),
  L({abf_codigo:"1008", abf_tipo:"S", abf_tpclifor:"F", abf_valorreais:1000}),                                   // saída a fornecedor: não é entrada de cliente
  L({abf_codigo:"1009", abf_banco:"BCO", abf_valorreais:70}),                                                    // conta que não é caixa de trânsito
];
const mv = movimentosDeBaixas(linhas, caixas);
t("8a. parcelas da mesma baixa viram um movimento (1.000,00)", mv.length===5 && mv[0].valor===1000 && mv[0].parcelas===2 && mv[0].codigos.join()==="1001,1002", mv);
t("8b. id estável igual ao de idMovimento", mv[0].id===idMovimento({conta:"CXT/01/001", grupo:"G1", numerario:"PX1", cliente:"C10"}) && mv[0].id==="dm:CXT/01/001:G1:PX1:C10");
t("8c. cartão separa por autorização", mv[1].id==="dm:CXT/01/002:G3:CC1:C12:A777" && mv[1].valor===300 && mv[2].valor===90);
t("8d. estorno e caixa compartilhado seguem marcados", mv[3].estornado===true && mv[4].fornId===null);
t("8e. ordem das linhas não muda o id nem o valor", JSON.stringify(movimentosDeBaixas(linhas.slice().reverse(), caixas).map(m => [m.id, m.valor]).sort())===JSON.stringify(mv.map(m => [m.id, m.valor]).sort()));
t("8f. leitura que falhou (null) continua indisponível até o fim", movimentosDeBaixas(null, caixas)===null && pendentesDevmaster(movimentosDeBaixas(null, caixas), []).indisponivel===true);
const fim = pendentesDevmaster(mv, [{id:1, fornId:901, valor:1000, dmMov:mv[0].id}]);
t("8g. ponta a ponta: 1 vinculado, 2 pendentes de cartão (390,00), 1 ambíguo, 1 estornado", fim.vinculados.length===1 && fim.itens.length===2 && fim.total===390 && fim.ambiguos.length===1 && fim.ignorados.estornados===1, fim);

console.log("\n"+ok+" ok, "+falha+" com falha"); process.exit(falha ? 1 : 0);
