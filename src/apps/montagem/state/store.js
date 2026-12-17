// Sorelly Admin · montagem e bipagem — state/store.js
// Extraído de sorelly_admin_montagem_bipagem.html sem alterar o corpo das funções.
import { CHAVES_SINCRONIZADAS } from "@/apps/montagem/lib/sync-modulos";
import { lerEstado } from "@/apps/montagem/lib/estado-comprimido";
import { aplicaFdFixos } from "@/apps/montagem/state/fd-patches";
import { aplicaAgendPatches } from "@/apps/montagem/state/agend-patches";
import { aplicaFila, filaRetornos } from "@/apps/montagem/domain/retornos";
import { VERSAO_DEMO, acertosDemo } from "@/apps/montagem/domain/acertos-demo";
import { rotDemo, rotMigrar } from "@/apps/montagem/domain/rotina";
import { pkSemearDemo } from "@/apps/montagem/domain/preferencias-rev";
import { VERSAO_INTERNOS, feitos19, internosDemo, termosDemo } from "@/apps/montagem/domain/internos-demo";
import { COMIS0 } from "@/apps/montagem/domain/comissoes";
import { CFG0, aplicaFaixas } from "@/apps/montagem/domain/config";
import { formasPagamentoPadrao, novaVersaoRegras, versaoVigente } from "@/apps/montagem/domain/consignado";
import { MONTADORAS, SUPERVISORA, nomeDe } from "@/apps/montagem/domain/equipe";
import { espelharAdmin, espelharRep } from "@/apps/montagem/domain/app-rep";
import { repCodDaConta, nomeRepDaConta } from "@/apps/montagem/lib/api";
import { NOVAS0, RECUSAS0, VIRADA0, avalRepDemo } from "@/apps/montagem/domain/representantes";
import { agendDemo, sincPrevistosAcertos } from "@/apps/montagem/domain/agendamento";
import { globLocal } from "@/lib/glob-local";
var AG_REAL = (function(){ var m = globLocal("apps/montagem/domain/agendamento-real.local.js"); var k = Object.keys(m)[0]; return k ? m[k].default : null; })();   // representantes, cotas e saldos reais do admin antigo (outubro/2026)
import { RH_STAMP, rhAplicarAdmin, rhDemo } from "@/apps/montagem/domain/rh";
import { metasPadrao } from "@/apps/montagem/domain/metas-setor";
import { cpAjustar, cpDemo } from "@/apps/montagem/domain/controle-pagamentos";
import { dpDemo } from "@/apps/montagem/domain/direcionar-pix";
import { TEM_CHAVES_ADMIN, cpAplicarExtras, pxAplicarChavesAdmin, pxDemo, pxMigrar } from "@/apps/montagem/domain/pix-regras";
import { TEM_ATU_PF, pfInicial, pfMigrar, precisaCorrigirParcelas } from "@/apps/montagem/domain/pf";
import { cfDemo, cfMigrar } from "@/apps/montagem/domain/cobranca-func";
import { clDemo, clSemear } from "@/apps/montagem/domain/cadastro-leads";
import { indDemo } from "@/apps/montagem/domain/indicacoes";
import { ceDemo, ceMigrar } from "@/apps/montagem/domain/compras-estoque";
import { gaDemo, gaMigrar } from "@/apps/montagem/domain/garantia";
import { melMigrar } from "@/apps/montagem/domain/melhorias";
import { mkDemo, mkMigrar } from "@/apps/montagem/domain/marketing";
import { tpMigrar } from "@/apps/montagem/domain/trafego";
import { modMigrar } from "@/apps/montagem/domain/modelas";
import { jpMigrar } from "@/apps/montagem/domain/joias-pagamento";
import { sgMigrar } from "@/apps/montagem/domain/seguranca-docs";
import { mrMigrar } from "@/apps/montagem/domain/relatorio-marketing";
import { inadMigrar, inadVazio } from "@/apps/montagem/domain/inadimplencia";
import { fcDemo, fcMigrar } from "@/apps/montagem/domain/fotos-catalogo";
import { fxDemo, fxMigrar } from "@/apps/montagem/domain/fiscal";
import { lpDemo, lpMigrar } from "@/apps/montagem/domain/link-pagamento";
import { erDemo, erMigrar } from "@/apps/montagem/domain/encomendas";
import { p45Migrar, p45Vazio } from "@/apps/montagem/domain/plano45-60";
import { exDemo, exMigrar } from "@/apps/montagem/domain/expositores";
import { eqDemo, eqMigrar } from "@/apps/montagem/domain/equipes";
import { infDemo, infMigrar } from "@/apps/montagem/domain/informativos";
import { pkDemo, pkMigrar } from "@/apps/montagem/domain/preferencias-kit";
import { grDemo, grMigrar } from "@/apps/montagem/domain/garantias-rev";
import { esDemo, esMigrar } from "@/apps/montagem/domain/estoque-sorelly";
import { avDemo, avMigrar } from "@/apps/montagem/domain/avaliacoes";
import { prDemo, prMigrar } from "@/apps/montagem/domain/producao";
import { cpcDemo, cpcMigrar } from "@/apps/montagem/domain/cadastro-pecas";
import { ppDemo, ppMigrar } from "@/apps/montagem/domain/pedidos-pecas";
import { bonusNickolas } from "@/apps/montagem/domain/contas-empresa";
import { ffDemo, ffLocal } from "@/apps/montagem/domain/financeiro-familiar";
import { HISTORICO0, PERFIL_MARCIA, REGISTROS0, histDemo, kitNormalDayanne, novoDia } from "@/apps/montagem/domain/seed";
import { ATU_DIAS, FAT_DIA_LOCAL, acumularFaturamento, FAT_NF_LOCAL, PAGOS_LOCAL, saldosContas0 } from "@/apps/montagem/domain/saldos-contas";
import { CONTAS_CNPJ0, FISCAL0 } from "@/apps/montagem/domain/cnpjs";
import { INAD_FIN0, COMPRAS_INT0 } from "@/apps/montagem/domain/inadimplencia-fin";
import { VERSAO_CPD, CONTAS_PAGAR_DEMO, CONTAS_PAGAS_DIARIO_DEMO, FATURAMENTO_DIARIO_DEMO, META_MENSAL_DEMO, VENDIDO_PONTA_DEMO } from "@/apps/montagem/domain/financeiro";
import { agendaHojeDemo, revInternasDemo } from "@/apps/montagem/domain/revendedoras-internas";
import { REVENDEDORAS_DIARIO_DEMO } from "@/apps/montagem/domain/revendedoras-diario";
import { media3 } from "@/apps/montagem/domain/vendas";
import { hoje, hora, isoDia } from "@/apps/montagem/lib/format";

// revendedoras internas de demonstração; quem é Kit 100% Prata já entra com a modalidade no cadastro (perfisRev)
var VERSAO_REVINT = 6; // 6 = lista vazia (28/10/2026): só entra o que vem da DevMaster; 5 = // 3 = sem os 4 atendimentos de demonstração de hoje (a agenda agora vem da lista de 14, 15 e 16/10)
function semearRevInternas(st){
  st.revInternas = revInternasDemo(); st.perfisRev = Object.assign({}, st.perfisRev); st.revIntV = VERSAO_REVINT;
  var vig = versaoVigente(st), agora = Date.now();
  var hojeDemo = [];   // agendaHojeDemo(...) desligada: a agenda de hoje vem de domain/internos-demo.js
  st.internos = hojeDemo.concat((st.internos||[]).filter(function(x){ return !x.demoHoje; }));
  if(hojeDemo.length){ st.intAbas = hojeDemo.slice(0,2).map(function(x){ return x.id; }); st.intSel = hojeDemo[0].id; }   // abre os dois primeiros de hoje, sem preenchimento
  st.revInternas.forEach(function(r){ if(r.prata && !(st.perfisRev[r.nome]||{}).modalidade) st.perfisRev[r.nome] = Object.assign({}, st.perfisRev[r.nome], {modalidade:"prata"}); });
}
var VERSAO_LISTAGENS = 12; // 9 = 4 representantes (Dayanne, Lysie, Jessica e Thalita), 3 acertos a realizar cada, nada bipado
var VERSAO_REPS = 2; // 2 = só 4 representantes (Dayanne, Lysie, Jessica e Thalita) nas avaliações, recusas e virada do mês
var CHAVE = "sorelly_montagem_v9"; // v4: tipos de item, condicionais, kit novo e retirada pelo app
// 20/10/2026 (Marcus): acumulado do mês dia 1 a 15 = 791 acertos e R$ 630.605,94; dia 1 a 16 = 868 e R$ 689.631,19; dia 19 = 1.008 e R$ 789.350,24 (17 e 18 foram fim de semana). O "Hoje" provisório sai: vale o fixado. Registro em docs/negocio/FATURAMENTO-DIARIO.md
function aplicaFat20(s){
  var rv = Object.keys(s.revendedorasDiario||{}).sort(), rvN = rv.length ? s.revendedorasDiario[rv[rv.length-1]] : 0, fd = Object.assign({}, s.faturamentoDiario), cpd = Object.assign({}, s.contasPagasDiario);
  var ACU = {"2026-10-15":[630605.94, 791], "2026-10-16":[689631.19, 868], "2026-10-17":[689631.19, 868], "2026-10-18":[689631.19, 868], "2026-10-19":[789350.24, 1008]}, DIA = {"2026-10-15":[100029.55, 123], "2026-10-16":[59025.25, 77], "2026-10-17":[0, 0], "2026-10-18":[0, 0], "2026-10-19":[99719.05, 140]};
  Object.keys(ACU).forEach(function(k){ fd[k] = Object.assign({}, fd[k], {recebido:ACU[k][0], acertos:ACU[k][1], revendedoras:(fd[k]||{}).revendedoras || rvN, fixadoEm:Date.now()}); cpd[k] = Object.assign({cnpjs:{}, contasPorFora:0}, cpd[k], {faturado:DIA[k][0], acertos:DIA[k][1]}); });
  s.faturamentoDiario = fd; s.contasPagasDiario = cpd; s.fatHoje = null; s.fatHoje19V = Math.max(s.fatHoje19V||0, 3); s.fechaMes = Object.assign({"2026-10":{aRealizar:908, carregar:16}}, s.fechaMes); s.metaPct = s.metaPct || 98;   // previstos do Marcus: 16 do Carregar + 908 a realizar; previsão a 97/98/99%, valendo 98 (27/10/2026)
  return s;
}
// 20/10/2026, "Hoje" (acompanhamento, passado pelo Marcus): 1.120 acertos, R$ 887.486,78 acumulado do mês, média R$ 792,40; 7 vendas no Carregar sem valor (contam como feitas, fora da média); 783 acertos a realizar. Total do mês = 1.120 + 7 + 783 = 1.910. Previsão a 97%. Registro em docs/negocio/FATURAMENTO-DIARIO.md
// 21/10/2026 (Marcus): 20/10 FIXADO = 1.124 acertos e R$ 888.787,53 acumulados no mês (média R$ 790,74); dia 20 = 116 acertos e R$ 99.437,29. O "Hoje" provisório de 20/10 sai. Carregar (7) e a realizar (783) seguem valendo até ele mandar outros.
// 22/10/2026 (Marcus): 21/10 FECHADO = 1.176 acertos e R$ 928.995,38 acumulados no mês (média R$ 789,96); dia 21 = 52 acertos e R$ 40.207,85. O "Hoje" provisório sai. Carregar (7) e a realizar (783) seguem os últimos que ele passou. Registro em docs/negocio/FATURAMENTO-DIARIO.md
function aplicaFat21(s){
  var rv = Object.keys(s.revendedorasDiario||{}).sort(), rvN = rv.length ? s.revendedorasDiario[rv[rv.length-1]] : 0, k = "2026-10-21";
  s.faturamentoDiario = Object.assign({}, s.faturamentoDiario); s.faturamentoDiario[k] = Object.assign({}, s.faturamentoDiario[k], {recebido:928995.38, acertos:1176, revendedoras:(s.faturamentoDiario[k]||{}).revendedoras || rvN, fixadoEm:Date.now()});
  s.contasPagasDiario = Object.assign({}, s.contasPagasDiario); s.contasPagasDiario[k] = Object.assign({cnpjs:{}, contasPorFora:0}, s.contasPagasDiario[k], {faturado:40207.85, acertos:52});
  if(s.fatHoje && s.fatHoje.data<=k) s.fatHoje = null;
  return s;
}
function aplicaFat20b(s){
  var rv = Object.keys(s.revendedorasDiario||{}).sort(), rvN = rv.length ? s.revendedorasDiario[rv[rv.length-1]] : 0, k = "2026-10-20";
  s.faturamentoDiario = Object.assign({}, s.faturamentoDiario); s.faturamentoDiario[k] = Object.assign({}, s.faturamentoDiario[k], {recebido:888787.53, acertos:1124, revendedoras:(s.faturamentoDiario[k]||{}).revendedoras || rvN, fixadoEm:Date.now()});
  s.contasPagasDiario = Object.assign({}, s.contasPagasDiario); s.contasPagasDiario[k] = Object.assign({cnpjs:{}, contasPorFora:0}, s.contasPagasDiario[k], {faturado:99437.29, acertos:116});
  if(s.fatHoje && s.fatHoje.data<=k) s.fatHoje = null;
  return s;
}
// 22/10/2026 (Marcus, à noite): "Hoje" (acompanhamento) = 1.241 acertos, R$ 982.434,43 acumulados no mês, média R$ 791,65 (dia 22 = 65 acertos e R$ 53.439,05 sobre o fechamento de 21/10). Vira o oficial do dia 22 quando o Marcus fechar. Carregar (7) e a realizar (783) seguem os últimos que ele passou. Registro em FATURAMENTO-DIARIO.md
// 24/10/2026 (Marcus): 22/10 FECHADO = 1.240 acertos e R$ 982.180,43 acumulados no mês (média R$ 792,08); dia 22 = 64 acertos e R$ 53.185,05. Substitui o "Hoje" provisório de 22/10 (1.241 e R$ 982.434,43).
function aplicaFat22(s){
  var rv = Object.keys(s.revendedorasDiario||{}).sort(), rvN = rv.length ? s.revendedorasDiario[rv[rv.length-1]] : 0, k = "2026-10-22";
  s.faturamentoDiario = Object.assign({}, s.faturamentoDiario); s.faturamentoDiario[k] = Object.assign({}, s.faturamentoDiario[k], {recebido:982180.43, acertos:1240, revendedoras:(s.faturamentoDiario[k]||{}).revendedoras || rvN, fixadoEm:Date.now()});
  s.contasPagasDiario = Object.assign({}, s.contasPagasDiario); s.contasPagasDiario[k] = Object.assign({cnpjs:{}, contasPorFora:0}, s.contasPagasDiario[k], {faturado:53185.05, acertos:64});
  if(s.fatHoje && s.fatHoje.data<=k) s.fatHoje = null;
  return s;
}
// 24/10/2026 (Marcus): 23/10 FECHADO = 1.330 acertos e R$ 1.049.731,83 acumulados no mês (média R$ 789,27); dia 23 = 90 acertos e R$ 67.551,40.
function aplicaFat23(s){
  var rv = Object.keys(s.revendedorasDiario||{}).sort(), rvN = rv.length ? s.revendedorasDiario[rv[rv.length-1]] : 0, k = "2026-10-23";
  s.faturamentoDiario = Object.assign({}, s.faturamentoDiario); s.faturamentoDiario[k] = Object.assign({}, s.faturamentoDiario[k], {recebido:1049731.83, acertos:1330, revendedoras:(s.faturamentoDiario[k]||{}).revendedoras || rvN, fixadoEm:Date.now()});
  s.contasPagasDiario = Object.assign({}, s.contasPagasDiario); s.contasPagasDiario[k] = Object.assign({cnpjs:{}, contasPorFora:0}, s.contasPagasDiario[k], {faturado:67551.40, acertos:90});
  if(s.fatHoje && s.fatHoje.data<=k) s.fatHoje = null;
  return s;
}
// 26/10/2026 (Marcus): acertos de outubro CORRIGIDOS (acumulado do mês). 20/10 = 1.120 e R$ 885.617,53; 21/10 = 1.175 e R$ 928.551,38; 22/10 = 1.240 e R$ 982.180,43; 23/10 = R$ 1.049.731,83 (ele escreveu 1.130 acertos, impossível porque o acumulado não cai; fica 1.330, o valor já fechado em 24/10). 24 e 25/10 (sábado e domingo): sem faturamento e sem contas pagas, o acumulado fica igual ao de 23/10. Dia = diferença entre os acumulados. Registro em FATURAMENTO-DIARIO.md
function aplicaFat26(s){
  var rv = Object.keys(s.revendedorasDiario||{}).sort(), rvN = rv.length ? s.revendedorasDiario[rv[rv.length-1]] : 0;
  var ACU = {"2026-10-20":[885617.53, 1120], "2026-10-21":[928551.38, 1175], "2026-10-22":[982180.43, 1240], "2026-10-23":[1049731.83, 1330], "2026-10-24":[1049731.83, 1330], "2026-10-25":[1049731.83, 1330]};
  var DIA = {"2026-10-20":[96267.29, 112], "2026-10-21":[42933.85, 55], "2026-10-22":[53629.05, 65], "2026-10-23":[67551.40, 90], "2026-10-24":[0, 0], "2026-10-25":[0, 0]};
  s.faturamentoDiario = Object.assign({}, s.faturamentoDiario); s.contasPagasDiario = Object.assign({}, s.contasPagasDiario);
  Object.keys(ACU).forEach(function(k){ s.faturamentoDiario[k] = Object.assign({}, s.faturamentoDiario[k], {recebido:ACU[k][0], acertos:ACU[k][1], revendedoras:(s.faturamentoDiario[k]||{}).revendedoras || rvN, fixadoEm:Date.now()}); s.contasPagasDiario[k] = Object.assign({cnpjs:{}, contasPorFora:0}, s.contasPagasDiario[k], {faturado:DIA[k][0], acertos:DIA[k][1]}); });
  if(s.fatHoje && s.fatHoje.data<="2026-10-25") s.fatHoje = null;
  return s;
}
// 26/10/2026 (Marcus), "Hoje" (acompanhamento): 1.347 acertos realizados e R$ 1.062.977,38 recebidos no mês; 513 acertos a realizar até 31/10; 34 vendas no Carregar (contam como feitas, sem valor, fora da média). Total do mês = 1.347 + 34 + 513 = 1.894; a 97% = 1.837. Trava no FATURAMENTO-DIARIO.md.
function aplicaHoje26(s){
  s.fatHoje = {data:"2026-10-26", recebido:1062977.38, acertos:1347, em:Date.now()};
  s.fechaMes = Object.assign({}, s.fechaMes, {"2026-10":{aRealizar:513, carregar:34}}); s.metaPct = s.metaPct || 98;
  s.carregarDia = Object.assign({}, s.carregarDia, {"2026-10-01":12, "2026-10-20":7, "2026-10-26":34}); s.carregarInicio = Object.assign({}, s.carregarInicio, {"2026-10":12}); s.revendedorasDiario = Object.assign({}, s.revendedorasDiario, {"2026-10-10":2064,"2026-10-11":2066,"2026-10-12":2072,"2026-10-14":2074,"2026-10-15":2077,"2026-10-16":2075,"2026-10-19":2069,"2026-10-20":2058,"2026-10-21":2081,"2026-10-22":2087,"2026-10-23":2106,"2026-10-24":2113,"2026-10-25":2113,"2026-10-26":2105,"2026-10-27":2106,"2026-10-01":2023,"2026-10-02":2033,"2026-10-03":2033,"2026-10-04":2033,"2026-10-05":2032,"2026-10-06":2022,"2026-10-07":2032,"2026-10-08":2044,"2026-10-09":2060});   /* admin antigo em 26/10; o dia 26 vale 2.105 (Marcus; o admin tinha 2.110) */   // 26/10: 2.105 revendedoras (Marcus)   // 01/10: 12 vendas no Carregar (Marcus, 26/10/2026)   // Carregar por dia (coluna no Dia a dia); o do início do mês entra em s.carregarInicio
  return s;
}
// 27/10/2026: contas a pagar lidas do admin antigo (faturamento_contas_mes, 27/10 21:03): outubro pagas R$ 1.330.288,27 e a pagar R$ 175.516,21; novembro a pagar R$ 1.466.105,48; dezembro a pagar R$ 1.500.381,39. O pago de outubro na tela segue a soma dos dias lançados.
function aplicaContas27(s){
  s.contasPagar = Object.assign({}, s.contasPagar); var a = Object.assign({}, s.contasPagar["2026"] || {});
  a[9] = {pago:1330288.27, apagar:175516.21, fixado:false}; a[10] = {pago:0, apagar:1466105.48, fixado:false}; a[11] = {pago:0, apagar:1500381.39, fixado:false};
  s.contasPagar["2026"] = a; s.contasPagarEm = "2026-10-27T21:03"; return s;
}
// 27/10/2026 (Marcus): 27/10 FIXADO = 1.583 acertos e R$ 1.252.742,52 acumulados no mês. Dia 27 = diferença para o último dia anterior lançado. O Carregar de 27/10 ainda NÃO foi informado (vale o de 26/10 = 34). Registro em docs/negocio/FATURAMENTO-DIARIO.md
function aplicaFat27(s){
  var rv = Object.keys(s.revendedorasDiario||{}).sort(), rvN = rv.length ? s.revendedorasDiario[rv[rv.length-1]] : 0, k = "2026-10-27";
  var ant = Object.keys(s.faturamentoDiario||{}).filter(function(d){ return d<k && d.slice(0,7)==="2026-10"; }).sort().pop(), a0 = ant ? s.faturamentoDiario[ant] : {recebido:0, acertos:0};
  s.faturamentoDiario = Object.assign({}, s.faturamentoDiario); s.faturamentoDiario[k] = Object.assign({}, s.faturamentoDiario[k], {recebido:1252742.52, acertos:1583, revendedoras:(s.faturamentoDiario[k]||{}).revendedoras || rvN, fixadoEm:Date.now(), parcial:false});
  s.contasPagasDiario = Object.assign({}, s.contasPagasDiario); s.contasPagasDiario[k] = Object.assign({cnpjs:{}, contasPorFora:0}, s.contasPagasDiario[k], {faturado:Math.round((1252742.52-(a0.recebido||0))*100)/100, acertos:1583-(a0.acertos||0)});
  if(s.fatHoje && s.fatHoje.data<=k) s.fatHoje = null;
  // 27/10/2026 (Marcus): Carregar = 0 vendas e 303 revendedoras ainda para realizar acerto no mês (a realizar = 303). Total do mês = 1.583 + 0 + 303 = 1.886; a 97% = 1.829.
  s.fechaMes = Object.assign({}, s.fechaMes, {"2026-10":{aRealizar:303, carregar:0}}); s.carregarDia = Object.assign({}, s.carregarDia, {"2026-10-27":0});
  // histórico do que falta realizar (aba Acertos do Faturamento) e meta do Agendamento/Financeiro = 1.583 + 0 + 303 = 1.886 (antes 1.976)
  s.restanteDia = Object.assign({}, s.restanteDia, {"2026-10-19":{feitos:997, carregar:16, aRealizar:908}, "2026-10-20":{feitos:1120, carregar:7, aRealizar:783}, "2026-10-26":{feitos:1347, carregar:34, aRealizar:513}, "2026-10-27":{feitos:1583, carregar:0, aRealizar:303}});
  var pv27 = sincPrevistosAcertos(s, "2026-10", 1886); s.metaMensal = pv27.metaMensal; if(pv27.agend) s.agend = pv27.agend;
  return s;
}
// 29/10/2026 (Marcus, DevMaster, sem funcionários): 28/10 FIXADO = 1.652 acertos e R$ 1.296.201,60 acumulados no mês. Dia 28 = diferença para o último dia anterior lançado (69 acertos e R$ 43.459,08). Carregar = 0 e 234 acertos que faltam no mês (previsão de devolução até 31/10): total do mês 1.652 + 0 + 234 = 1.886. Registro em docs/negocio/FATURAMENTO-DIARIO.md
function aplicaFat28(s){
  var rv = Object.keys(s.revendedorasDiario||{}).sort(), rvN = rv.length ? s.revendedorasDiario[rv[rv.length-1]] : 0, k = "2026-10-28";
  var ant = Object.keys(s.faturamentoDiario||{}).filter(function(d){ return d<k && d.slice(0,7)==="2026-10"; }).sort().pop(), a0 = ant ? s.faturamentoDiario[ant] : {recebido:0, acertos:0};
  s.faturamentoDiario = Object.assign({}, s.faturamentoDiario); s.faturamentoDiario[k] = Object.assign({}, s.faturamentoDiario[k], {recebido:1296201.60, acertos:1652, revendedoras:(s.faturamentoDiario[k]||{}).revendedoras || rvN, fixadoEm:Date.now(), parcial:false});
  s.contasPagasDiario = Object.assign({}, s.contasPagasDiario); s.contasPagasDiario[k] = Object.assign({cnpjs:{}, contasPorFora:0}, s.contasPagasDiario[k], {faturado:Math.round((1296201.60-(a0.recebido||0))*100)/100, acertos:1652-(a0.acertos||0)});
  if(s.fatHoje && s.fatHoje.data<=k) s.fatHoje = null;
  s.fechaMes = Object.assign({}, s.fechaMes, {"2026-10":{aRealizar:234, carregar:0}}); s.carregarDia = Object.assign({}, s.carregarDia, {"2026-10-28":0});
  s.restanteDia = Object.assign({}, s.restanteDia, {"2026-10-28":{feitos:1652, carregar:0, aRealizar:234}});
  var pv28 = sincPrevistosAcertos(s, "2026-10", 1886); s.metaMensal = pv28.metaMensal; if(pv28.agend) s.agend = pv28.agend;
  return s;
}
// 30/10/2026 (Marcus): 29/10 FIXADO = 1.731 acertos e R$ 1.363.799,00 acumulados (média R$ 787,87). Dia 29 = diferença para o dia anterior. O dia 30/10 NÃO entra: o Marcus vai mandar o número certo (os valores provisórios 1.829 e R$ 1.445.484,41 foram retirados). Carregar e "a realizar" não foram informados: Carregar segue 0 e a realizar = 1.886 - feitos (155) até o Marcus mandar. Registro em docs/negocio/FATURAMENTO-DIARIO.md
function aplicaFat30(s){
  var rv = Object.keys(s.revendedorasDiario||{}).sort(), rvN = rv.length ? s.revendedorasDiario[rv[rv.length-1]] : 0, k = "2026-10-29";
  var ant = Object.keys(s.faturamentoDiario||{}).filter(function(x){ return x<k && x.slice(0,7)==="2026-10"; }).sort().pop(), a0 = ant ? s.faturamentoDiario[ant] : {recebido:0, acertos:0};
  s.faturamentoDiario = Object.assign({}, s.faturamentoDiario); s.contasPagasDiario = Object.assign({}, s.contasPagasDiario);
  s.carregarDia = Object.assign({}, s.carregarDia); s.restanteDia = Object.assign({}, s.restanteDia);
  ["2026-10-30"].forEach(function(x){ delete s.faturamentoDiario[x]; delete s.carregarDia[x]; delete s.restanteDia[x]; if(s.contasPagasDiario[x]){ var c = Object.assign({}, s.contasPagasDiario[x]); delete c.faturado; delete c.acertos; s.contasPagasDiario[x] = c; } });
  s.faturamentoDiario[k] = Object.assign({}, s.faturamentoDiario[k], {recebido:1363799.00, acertos:1731, revendedoras:(s.faturamentoDiario[k]||{}).revendedoras || rvN, fixadoEm:Date.now(), parcial:false});
  s.contasPagasDiario[k] = Object.assign({cnpjs:{}, contasPorFora:0}, s.contasPagasDiario[k], {faturado:Math.round((1363799.00-(a0.recebido||0))*100)/100, acertos:1731-(a0.acertos||0)});
  s.carregarDia[k] = 0; s.restanteDia[k] = {feitos:1731, carregar:0, aRealizar:1886-1731};
  if(s.fatHoje && s.fatHoje.data<=k) s.fatHoje = null;
  s.fechaMes = Object.assign({}, s.fechaMes, {"2026-10":{aRealizar:1886-1731, carregar:0}});
  var pv30 = sincPrevistosAcertos(s, "2026-10", 1886); s.metaMensal = pv30.metaMensal; if(pv30.agend) s.agend = pv30.agend;
  return s;
}
// 01/11/2026 (Marcus): FECHAMENTO DE OUTUBRO/2026, relatório SEM FUNCIONÁRIOS (DevMaster): 30/10 = 1.835 acertos e R$ 1.430.877,71 (média R$ 779,77); 31/10 = 1.843 acertos e R$ 1.438.133,61 (média R$ 780,32). Carregar 0, nada a realizar, 2.047 revendedoras no fim do mês. O número antigo (1.839 / R$ 1.458.447,71) era de filtro errado e foi apagado em 01/11/2026. Registro em docs/negocio/FATURAMENTO-DIARIO.md
function aplicaFechaOut(s){
  var DIAS = [["2026-10-30", 1430877.71, 1835], ["2026-10-31", 1438133.61, 1843]];
  s.faturamentoDiario = Object.assign({}, s.faturamentoDiario); s.contasPagasDiario = Object.assign({}, s.contasPagasDiario);
  s.carregarDia = Object.assign({}, s.carregarDia); s.restanteDia = Object.assign({}, s.restanteDia);
  DIAS.forEach(function(d){
    var k = d[0], ant = Object.keys(s.faturamentoDiario).filter(function(x){ return x<k && x.slice(0,7)==="2026-10"; }).sort().pop(), a0 = ant ? s.faturamentoDiario[ant] : {recebido:0, acertos:0};
    s.faturamentoDiario[k] = Object.assign({}, s.faturamentoDiario[k], {recebido:d[1], acertos:d[2], revendedoras:2047, fixadoEm:Date.now(), parcial:false});
    s.contasPagasDiario[k] = Object.assign({cnpjs:{}, contasPorFora:0}, s.contasPagasDiario[k], {faturado:Math.round((d[1]-(a0.recebido||0))*100)/100, acertos:d[2]-(a0.acertos||0)});
    s.carregarDia[k] = 0; s.restanteDia[k] = {feitos:d[2], carregar:0, aRealizar:0};
  });
  s.revendedorasDiario = Object.assign({}, s.revendedorasDiario, {"2026-10-31":2047});
  s.fechaMes = Object.assign({}, s.fechaMes, {"2026-10":{aRealizar:0, carregar:0, fechado:true}});
  if(s.fatHoje && s.fatHoje.data<="2026-11-01") s.fatHoje = null;
  return s;
}
// 01/11/2026 (Marcus): ABERTURA DE NOVEMBRO/2026 = 2.047 revendedoras no início, 1.975 com acerto previsto, Carregar 0 (outubro fechou com 0 no Carregar, novembro começa com 0). Registro em docs/negocio/FATURAMENTO-DIARIO.md
function aplicaAbreNov(s){
  var mm = JSON.parse(JSON.stringify(s.metaMensal||{})); mm["2026"] = mm["2026"]||{};
  mm["2026"][10] = Object.assign({}, mm["2026"][10], {base:2047, previstos:1975, inicio:1975}); s.metaMensal = mm;
  s.carregarInicio = Object.assign({}, s.carregarInicio, {"2026-11":0}); s.carregarDia = Object.assign({}, s.carregarDia, {"2026-11-01":0});
  s.revendedorasDiario = Object.assign({}, s.revendedorasDiario, {"2026-11-01":2047});
  return s;
}
// 09/11/2026 (Marcus): FATURAMENTO DE NOVEMBRO, relatório de notas fiscais, ACUMULADO do mês dia a dia: 01 e 02/11 = 0 (domingo e Finados); 03/11 = 22 acertos e R$ 15.068,70; 04/11 = 58 e R$ 37.595,31; 05/11 = 99 e R$ 65.156,26; 06/11 = 208 e R$ 149.878,21; 07 e 08/11 repetem o dia 06 (fim de semana, sem acerto novo). O dia de cada data = diferença para o dia anterior. Previsto de novembro = 1.975 (aplicaAbreNov); Carregar não informado = 0. Registro em docs/negocio/FATURAMENTO-DIARIO.md
function aplicaFatNov(s){
  var DIAS = [["2026-11-01", 0, 0], ["2026-11-02", 0, 0], ["2026-11-03", 15068.70, 22], ["2026-11-04", 37595.31, 58], ["2026-11-05", 65156.26, 99], ["2026-11-06", 149878.21, 208], ["2026-11-07", 149878.21, 208], ["2026-11-08", 149878.21, 208], ["2026-11-09", 244095.26, 326]];
  s.faturamentoDiario = Object.assign({}, s.faturamentoDiario); s.contasPagasDiario = Object.assign({}, s.contasPagasDiario);
  s.carregarDia = Object.assign({}, s.carregarDia); s.restanteDia = Object.assign({}, s.restanteDia);
  var rv = Object.keys(s.revendedorasDiario||{}).sort(), rvN = rv.length ? s.revendedorasDiario[rv[rv.length-1]] : 2047, ant = {recebido:0, acertos:0};
  DIAS.forEach(function(d){
    var k = d[0];
    s.faturamentoDiario[k] = Object.assign({}, s.faturamentoDiario[k], {recebido:d[1], acertos:d[2], revendedoras:(s.faturamentoDiario[k]||{}).revendedoras || rvN, fixadoEm:Date.now(), parcial:false});
    s.contasPagasDiario[k] = Object.assign({cnpjs:{}, contasPorFora:0}, s.contasPagasDiario[k], {faturado:Math.round((d[1]-ant.recebido)*100)/100, acertos:d[2]-ant.acertos});
    var cg = k==="2026-11-09" ? 13 : 0;   // 09/11: 13 vendas no Carregar; faltam 1.634 contando elas (1.621 a realizar + 13), valor das 19h50
    s.carregarDia[k] = cg; s.restanteDia[k] = {feitos:d[2], carregar:cg, aRealizar:k==="2026-11-09" ? 1621 : 1975-d[2]};
    ant = {recebido:d[1], acertos:d[2]};
  });
  s.revendedorasDiario = Object.assign({}, s.revendedorasDiario, {"2026-11-09":2099}); s.faturamentoDiario["2026-11-09"] = Object.assign({}, s.faturamentoDiario["2026-11-09"], {revendedoras:2099});   // 09/11: 2.099 revendedoras ativas (Marcus, atualizado às 19h50)
  s.fechaMes = Object.assign({}, s.fechaMes, {"2026-11":{aRealizar:1621, carregar:13}});
  if(s.fatHoje && s.fatHoje.data<="2026-11-09") s.fatHoje = null;
  return s;
}
// 12/11/2026 (Marcus): PREVISTO e CARREGAR de cada dia de novembro. Previsto = acertos feitos + Carregar + a realizar. Dia 12: 646 feitos + 3 no Carregar + 1.312 a realizar = 1.961. Os outros dias repetem 1.961, menos o dia 10 (1.969, valor que o Marcus passou). Carregar informado: 09/11 = 13, 10/11 = 4, 12/11 = 3; nos demais dias não foi informado e fica 0 (11/11 ainda falta o Marcus informar). Os acertos e o recebido de cada dia entram por valor em state/fd-patches.js. Registro em docs/negocio/FATURAMENTO-DIARIO.md
function aplicaFatNov2(s){
  var DIAS = [["2026-11-03", 22, 0, 1961], ["2026-11-04", 58, 0, 1961], ["2026-11-05", 99, 0, 1961], ["2026-11-06", 207, 0, 1961], ["2026-11-07", 207, 0, 1961], ["2026-11-08", 207, 0, 1961], ["2026-11-09", 325, 13, 1961], ["2026-11-10", 467, 4, 1969], ["2026-11-11", 523, 0, 1961], ["2026-11-12", 646, 3, 1961]];
  s.carregarDia = Object.assign({}, s.carregarDia); s.restanteDia = Object.assign({}, s.restanteDia);
  DIAS.forEach(function(d){ s.carregarDia[d[0]] = d[2]; s.restanteDia[d[0]] = {feitos:d[1], carregar:d[2], aRealizar:d[3]-d[1]-d[2]}; });
  s.fechaMes = Object.assign({}, s.fechaMes, {"2026-11":{aRealizar:1312, carregar:3}});
  if(s.fatHoje && s.fatHoje.data<="2026-11-12") s.fatHoje = null;
  return s;
}
// 28/10/2026: Agendamento de outubro com as 28 representantes REAIS do admin antigo (cota e saldo dia a dia, preenchidos pela equipe até 26/10). Troca a lista de demonstração só no mês aberto; meses fechados ficam como estão.
function aplicaAgendReal(s){
  if(!AG_REAL || !s.agend || !s.agend.config) return s;
  var ag = JSON.parse(JSON.stringify(s.agend)), ym = AG_REAL.ym, norm = function(n){ return String(n||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim(); }, ant = {};
  (ag.config.representantes||[]).forEach(function(r){ ant[norm(r.nome)] = r; });
  ag.config.representantes = AG_REAL.reps.map(function(r){ var a = ant[norm(r[1])]; return {id:"ar-"+r[0], codigo:r[0], nome:r[1], ativo:true, grupo:(a && a.grupo) || ""}; });
  ag.cotas = ag.cotas || {}; ag.saldos = ag.saldos || {}; ag.cotas[ym] = {}; ag.saldos[ym] = {};
  AG_REAL.reps.forEach(function(r){ var id = "ar-"+r[0]; ag.cotas[ym][id] = r[2]; var d = {}; r[3].forEach(function(v, i){ d[i+1] = v; }); ag.saldos[ym][id] = d; });
  s.agend = ag; return s;
}
function aplicaHoje22(s){
  s.fatHoje = {data:"2026-10-22", recebido:982434.43, acertos:1241, em:Date.now()};
  return s;
}
// 22/10/2026: previsto de contas a pagar lido do admin antigo (faturamento_contas_mes, atualizado 22/10 20:21): outubro pagas R$ 1.141.034,30 + a pagar R$ 379.495,29; novembro a pagar R$ 1.451.402,56; dezembro a pagar R$ 1.500.553,11. O pago de outubro na tela continua sendo a soma dos dias lançados (regra de 09/10).
function aplicaContas22(s){
  s.contasPagar = Object.assign({}, s.contasPagar); var a = Object.assign({}, s.contasPagar["2026"] || {});
  a[9] = {pago:1141034.30, apagar:379495.29, fixado:false}; a[10] = {pago:0, apagar:1451402.56, fixado:false}; a[11] = {pago:0, apagar:1500553.11, fixado:false};
  s.contasPagar["2026"] = a; return s;
}
function aplicaHoje20(s){
  s.fatHoje = {data:"2026-10-20", recebido:887486.78, acertos:1120, em:Date.now()};
  s.fechaMes = Object.assign({}, s.fechaMes, {"2026-10":{aRealizar:783, carregar:7}}); s.metaPct = s.metaPct || 98;
  return s;
}
// 20/10/2026: contas pagas de TODOS os dias de outubro iguais à tela contas-diario do admin antigo (total R$ 810.459,59). Vale sobre o que veio de outras fontes.
function aplicaPagosAdmin(s){
  if(!PAGOS_LOCAL) return s;
  var cpd = Object.assign({}, s.contasPagasDiario);
  Object.keys(PAGOS_LOCAL).forEach(function(d){ var p = PAGOS_LOCAL[d]; cpd[d] = Object.assign({cnpjs:{}, contasPorFora:0}, cpd[d], {cnpjs:Object.assign({}, p.cnpjs), contasPorFora:p.contasPorFora}); });
  Object.keys(cpd).forEach(function(d){ if(d>"2026-10-19" && d<"2026-11" && !PAGOS_LOCAL[d]) delete cpd[d]; });   // dias de exemplo depois do último dia pago no admin (20 e 30/10) saem
  s.contasPagasDiario = cpd; return s;
}
function novo(){
  var d = novoDia();
  var rv0 = novaVersaoRegras();
  var st = {v:4, cfg:JSON.parse(JSON.stringify(CFG0)), montadoras:JSON.parse(JSON.stringify(MONTADORAS)),
    regrasConsignado:{versoes:[rv0], atualId:rv0.id}, acertosConsignado:[], entregasKN:{}, comis:JSON.parse(JSON.stringify(COMIS0)), internos:[], formasPagamento:formasPagamentoPadrao(),
    listagens:d.listagens, kits:d.kits, registros:REGISTROS0.slice(), historico:HISTORICO0.slice(), histListagens:histDemo(), histV:3, repsV:VERSAO_REPS, novas:JSON.parse(JSON.stringify(NOVAS0)), retPend:[],
    avalRep:avalRepDemo(), recusas:RECUSAS0.slice(), virada:JSON.parse(JSON.stringify(VIRADA0)), bloqueioNovas:{Jessica:true},
    perfisRev:{
      "Simone Prestes":{profissao:"Manicure", fone1:"(41) 00000-0041", agendado:{data:(function(){ var x = new Date(); x.setDate(x.getDate()+2); return isoDia(x); })(), hora:"10:00"}},
      "Andrielle Taborda":{profissao:"Nail Designer", enderecoTrabalho:"Studio Bella Nails · Rua Francisco Derosso, 2145 - Xaxim, Curitiba - PR",
        condicionaisAbertas:[{numero:"091719", pecas:131},{numero:"092240", pecas:6},{numero:"099999", pecas:100}],
        expositores:[{id:"exp-acrilico", nome:"Expositor acrílico grande", qtd:1},{id:"exp-pulseira", nome:"Expositor de pulseira", qtd:1}]},
      "Beatriz Nogueira":{profissao:"Nail Designer", enderecoCasa:"Rua Fictícia S, 210 - Centro, Curitiba - PR", enderecoTrabalho:"Studio Bella Nails · Rua Francisco Derosso, 2145 - Xaxim, Curitiba - PR", fone1:"(41) 00000-0088", fone2:"(41) 99900-0088", refs:[{nome:"Maria Aparecida", rel:"Mãe", fone:"(41) 99812-3344"}, {nome:"João Carlos", rel:"Esposo", fone:"(41) 98745-6120"}, {nome:"Rosângela Silva", rel:"Irmã", fone:"(41) 99133-8870"}]},
      "Márcia Camargo":JSON.parse(JSON.stringify(PERFIL_MARCIA)),
      "Silvana Ramos":{profissao:"Cabeleireira", enderecoTrabalho:"Studio Concept Hair · Rua Chile, 1670 - Rebouças, Curitiba - PR"},
      "Amanda Ribeiro":{profissao:"Gerente de Loja", enderecoTrabalho:"Boutique Maison · Avenida República Argentina, 2870 - Portão, Curitiba - PR"},
      "Daniela Moreira":{profissao:"Desempregada", enderecoTrabalho:"Não se aplica"}
    },
    contasPagar:JSON.parse(JSON.stringify(CONTAS_PAGAR_DEMO)), verFinanceiro:"total",
    faturamentoDiario:JSON.parse(JSON.stringify(FATURAMENTO_DIARIO_DEMO)), metaMensal:JSON.parse(JSON.stringify(META_MENSAL_DEMO)),
    revendedorasDiario:JSON.parse(JSON.stringify(REVENDEDORAS_DIARIO_DEMO)), vendidoPonta:JSON.parse(JSON.stringify(VENDIDO_PONTA_DEMO)),
    contasPagasDiario:JSON.parse(JSON.stringify(CONTAS_PAGAS_DIARIO_DEMO)), inadFin:JSON.parse(JSON.stringify(INAD_FIN0)), comprasInt:JSON.parse(JSON.stringify(COMPRAS_INT0)), cpdV:VERSAO_CPD, negPix:{Thalita:{modo:"pct", valor:100, vigencia:"fixo", mes:"", extra:0, extraTxt:""}}, fatHojeV:8, fatHoje:null, fat14FixV:2, rev14V:1, fatHoje14V:1, revAtualizadoEm:{"2026-10-14":1792022400000},
    saldosContas:saldosContas0(), saldosV:13,     fiscal:JSON.parse(JSON.stringify(FISCAL0)), contasCnpj:JSON.parse(JSON.stringify(CONTAS_CNPJ0)),
    avisosCfg:{media_alta:[11,16,17]}, alertas:[],
    mesFechado:null, visao:"supervisao", bipadora:9, usuario:16, logado:true, aba:"painel", celular:1, telaCel:"inicio",
    abertas:{L1:true, L2:true}, kitAberto:null, extrato:null, filtroReg:"todas", aviso:null, demoAcertos:VERSAO_DEMO, demoListagens:VERSAO_LISTAGENS, lysieDemoV:1, lysieNovasV:1, dayanneNormalV:1};
  st.acertosConsignado = acertosDemo(st);   // 10 acertos do mês (pedido do Marcus)
  if(FAT_DIA_LOCAL){ st.fatDiaV = 3; st.fatDia = Object.assign({}, FAT_DIA_LOCAL); st.faturamentoDiario = acumularFaturamento(st.fatDia, st.faturamentoDiario); }   // acertos e faturamento de 01 a 13/10 dia a dia, também no estado novo
  st.fatHoje = {data:"2026-10-15", recebido:603200.74, acertos:755, em:Date.now()}; st.fat15V = 1;   // hoje (15/10), acompanhamento do dia
  st.datasPag = {geral:15, setores:{}};   // dia do mês em que as comissões são pagas (Financeiro → Comissões → Datas de pagamento)
  st.pf = pfInicial();   // Pagamentos a fornecedores: dados reais do arquivo local (ou vazio)
  st.rot = rotDemo();   // Rotina do dia: combinados por pessoa e checks
  st.cf = cfDemo();   // Cobrança de funcionárias (vazio)
  st.cl = clDemo();   // Aprovação de cadastros (vazio; dados reais só no arquivo local)
  st.ind = indDemo();   // Indicações (vazio; dados reais só no arquivo local)
  st.ex = exDemo();   // Expositores (vazio; dados reais só no arquivo local)
  st.lp = lpDemo();   // Link de pagamento e maquininhas (vazio; dados reais só no arquivo local)
  st.er = erDemo();   // Encomendas e reposições (vazio; dados reais só no arquivo local)
  st.p45 = p45Vazio();   // Agendamento → Plano 45/60 (vazio; dados reais só no arquivo local)
  st.mel = {};   // Solicitações de melhorias (uma chave por pedido; vem do servidor)
  st.ga = gaDemo();   // Garantia (só o link do site externo)
  st.mk = mkDemo();   // Marketing (vazio; dados reais só no arquivo local)
  st.inad = inadVazio();   // Inadimplência (vazio; dados reais só no servidor)
  st.fc = fcDemo();   // Marketing › Fotos de catálogo (vazio; histórico da planilha só no arquivo local)
  st.ce = ceDemo();   // Compras e Estoque interno de materiais (vazio; dados reais só no arquivo local)
  st.fx = fxDemo();   // Fiscal (vazio; dados reais só no arquivo local)
  st.inf = infDemo();   // Folders e informativos dos apps da revendedora e da representante
  st.eq = eqDemo();   // Equipes: departamentos sem pessoas (pessoas reais só no arquivo local)
  st.gr = grDemo();   // Garantias e condicionais do app da revendedora (reclamações; chave das condicionais)
  st.pk = pkDemo();   // Preferências do Kit (vazio; dados reais só no arquivo local)
  st.av = avDemo();   // Avaliações (vazio; dados reais só no arquivo local)
  st.es = esDemo();   // Estoque Sorelly (geral de peças; vazio, dados reais só no arquivo local)
  st.cpc = cpcDemo();   // Cadastro de peças (lotes, custo e preço; vazio, dados de teste só no arquivo local)
  st.pp = ppDemo();   // Pedidos de peças da produção ao cadastro (vazio)
  st.pr = prDemo();   // Produção de peças (vazio; dados reais só no arquivo local)
  st.px = pxDemo();   // Chaves Pix e regras (contas automáticas do atendimento interno)
  st.dp = dpDemo(); st.dp.pix = []; st.dpZerado = 2; st.cp = cpAjustar(cpDemo()); st.cpV3 = 5;   // Controle de pagamentos (Financeiro): destinos e orientações
  st.cpe = {classe:{}, lanc:bonusNickolas()};   // Contas a pagar: o que o Marcus marcou como Sorelly ou Família em cada conta do DevMaster
  st.ff = ffDemo();   // Financeiro Familiar: vazio (só os sócios lançam)
  st.rh = rhDemo();   // Recursos Humanos: configurador padrão, sem presença lançada
  st.metasSet = metasPadrao();   // metas mensais do Cadastro e da Inadimplência (Financeiro → Comissões)
  st.agend = agendDemo(st); if(AG_REAL){ aplicaAgendReal(st); st.agRealV = 1; }   // setor de Agendamento: meses fechados, mês aberto, cotas e saldos de demonstração
  var di = internosDemo(st); st.internos = di.internos; st.acertosConsignado = st.acertosConsignado.concat(di.acertos); st.lancFin = di.lancFin; st.intAbas = []; st.intSel = null; st.demoInternos = VERSAO_INTERNOS; var tdn = termosDemo(st); Object.keys(tdn).forEach(function(n){ st.perfisRev[n] = Object.assign({}, st.perfisRev[n], tdn[n]); });   // listagem do atendimento interno (02/10 feita, 05/10 agenda)
  semearRevInternas(st);   // depois dos internos de demonstração: coloca 4 atendimentos marcados para hoje
  st.pk = pkSemearDemo(st).pk;   // Preferências do kit: ~65% das revendedoras já preenchidas (demonstração)
  if(TEM_CHAVES_ADMIN){ st.px = pxAplicarChavesAdmin(st.px, st.saldosContas.contas, "Marcus", Date.now()); st.pixAdminV = 3; st.cp = cpAplicarExtras(st.cp, "Marcus", Date.now()); st.pixExtrasV = 4; }   // chaves Pix lidas do admin antigo (bancos, pessoal, prestador e fornecedores)
  if(RH_STAMP){ st.rh = rhAplicarAdmin(st.rh); st.rhAdminStamp = RH_STAMP; }   // presença do RH lida do admin antigo
  aplicaPagosAdmin(st); st.cpdAdminV = 5; st.cpdLocalV = 5;
  aplicaFat20(st); st.fat20FixV = 1; aplicaHoje20(st); st.hoje20V = 1; aplicaFat20b(st); st.fat20bV = 1; aplicaFat21(st); st.fat21V = 1; aplicaHoje22(st); st.hoje22V = 1; aplicaFat22(st); st.fat22V = 1; aplicaFat23(st); st.fat23V = 1; aplicaContas22(st); st.cp22V = 1; aplicaFat26(st); st.fat26V = 1; aplicaHoje26(st); st.hoje26V = 6; aplicaContas27(st); st.cp27V = 1; aplicaFat27(st); st.fat27V = 3; aplicaFat28(st); st.fat28V = 1; aplicaFat30(st); st.fat30V = 2; aplicaFechaOut(st); st.fecha10V = 3; aplicaAbreNov(st); st.nov26V = 2; aplicaAgendPatches(st); aplicaFdFixos(st);   // faturamento fixado até 19/10 (também no estado novo)
  st.filaSimV = 3; st.filaSimulada = Math.max(0, 10 - filaRetornos(st).length); st.filaNivel = -1; st.alertas = (st.alertas||[]).filter(function(x){ return x.tipo!=="fila_retorno"; }); st = aplicaFila(st);   // 14/10/2026: só 10 kits aguardando bipagem (sem alerta)
  return st;
}
function inicial(){
  try { var j = localStorage.getItem(CHAVE); if(j){ var s = lerEstado(j); if(s && s.v===4){ s.aviso=null;
    s._rpoPronto = false; s._rpfPronto = false;   // app da representante: só espelha depois que o servidor mandar os dados nesta sessão (domain/app-rep.js)
    var base0 = novo(); CHAVES_SINCRONIZADAS.forEach(function(k){ if(s[k]===undefined && base0[k]!==undefined) s[k] = base0[k]; });   // módulos que já estão no servidor não vão para o navegador: entram com o padrão e o servidor troca logo depois (02/11/2026)
    // listagens de demonstração antigas são trocadas pelas novas (dias 6, 7 e 8, nada bipado)
    if(s.demoListagens!==VERSAO_LISTAGENS){ var dn = novoDia(); s.listagens = dn.listagens; s.kits = dn.kits; s.retPend = []; s.entregasKN = {}; s.abertas = {L1:true, L2:true}; s.kitAberto = null; s.demoListagens = VERSAO_LISTAGENS; s.perfisRev = Object.assign({}, s.perfisRev, {"Beatriz Nogueira":{profissao:"Nail Designer", enderecoCasa:"Rua Fictícia S, 210 - Centro, Curitiba - PR", enderecoTrabalho:"Studio Bella Nails · Rua Francisco Derosso, 2145 - Xaxim, Curitiba - PR", fone1:"(41) 00000-0088", fone2:"(41) 99900-0088", refs:[{nome:"Maria Aparecida", rel:"Mãe", fone:"(41) 99812-3344"}, {nome:"João Carlos", rel:"Esposo", fone:"(41) 98745-6120"}, {nome:"Rosângela Silva", rel:"Irmã", fone:"(41) 99133-8870"}]}}); }
    // campos novos da configuração entram com o padrão em dados já salvos
    ["tabelaAtiva","tabelaKitBaixo","minVendaApp","limiteMelhores","categorias","pecasKit","pecasSugCat","reposicaoMax","limiteMarcus","limiteAnaliseVendas","comissoesRev","limiteEncomendas","limiteMesaMaior"].forEach(function(f){ if(s.cfg[f]===undefined) s.cfg[f] = JSON.parse(JSON.stringify(CFG0[f])); });
    s.cfg.comissoesRev = JSON.parse(JSON.stringify(CFG0.comissoesRev));   // 12/11/2026: a régua de comissão e brinde vale só a do código (nenhuma cópia velha de R$ 48/68 salva no navegador)
    // 20/10/2026: setor Encomendas acabou; as 3 montam de R$ 3.000 para cima e a mesa maior (Agatha) fica com vendas acima de R$ 4.000 (uma vez só, depois o Configurador manda)
    if(!s.cfg.encMesa20){ s.cfg.limiteEncomendas = CFG0.limiteEncomendas; s.cfg.limiteMesaMaior = CFG0.limiteMesaMaior; s.cfg.encMesa20 = true; }
    aplicaFaixas(s.cfg);   // 20/10/2026: anéis em faixa (mínimo a máximo)
    // 20/10/2026: no estoque baixo, vendas a partir de R$ 4.000 mantêm o valor do estoque alto (uma vez só, depois o Configurador manda)
    if(!s.cfg.baixoAlto4000){ (s.cfg.tabelaKitBaixo||[]).forEach(function(b){ if(b.min>=4000){ var a = (s.cfg.tabelaKit||[]).find(function(x){ return x.min===b.min; }); if(a) b.kit = a.kit; } }); s.cfg.baixoAlto4000 = true; }
    // 19/10/2026: as 3 montadoras do setor Encomendas (Elen, Agatha, Eduarda Gabriela) entram em quem já tem estado salvo
    MONTADORAS.filter(function(m){ return m.encomendas; }).forEach(function(m){ var ex = (s.montadoras||[]).find(function(x){ return x.id===m.id; }); if(!ex) s.montadoras.push(JSON.parse(JSON.stringify(m))); else ex.encomendas = true; });
    ["valorBipNormal","valorBipEspecial","limiteBipEspecial","perdaFalta"].forEach(function(f){ if(s.cfg[f]===undefined) s.cfg[f] = CFG0[f]; });
    // histórico antigo (sem data completa e sem kits) é trocado pela demonstração nova; o que foi concluído de verdade fica
    // histórico de demonstração v2 (4 a 5 listagens por representante); o que foi concluído de verdade hoje fica
    if(s.histV!==3){ s.histListagens = (s.histListagens||[]).filter(function(h){return h.hoje && h.lid;}).concat(histDemo()); s.histV = 3; }
    if(!s.revInternas || s.revIntV!==VERSAO_REVINT) semearRevInternas(s);
    if(!s.avisosCfg) s.avisosCfg = {media_alta:[11,16,17]};
    if(!s.alertas) s.alertas = [];
    if(s.cfg.prazoPedidoHoras===undefined) s.cfg.prazoPedidoHoras = 48;
    ["perdaRecusa","recusasBloqueio","perdaDiaParado","diasParadosTolerancia"].forEach(function(f){ if(s.cfg[f]===undefined) s.cfg[f] = CFG0[f]; });
    if(s.repsV!==VERSAO_REPS){ s.repsV = VERSAO_REPS; s.avalRep = avalRepDemo(); s.recusas = RECUSAS0.slice(); s.virada = JSON.parse(JSON.stringify(VIRADA0)); s.bloqueioNovas = {Jessica:true}; }
    // 01/11/2026 (Marcus): tira SÓ os dados de teste de cada navegador (listagens L1 a L4 e os kits delas, kits novos N1 a N4, histórico H*, avaliações, fila simulada). O que as funcionárias criaram fica.
    if(s.zeraTesteV!==1){ s.zeraTesteV = 1; var TESTE_L = {L1:1, L2:1, L3:1, L4:1}, kitsFora = {};
      s.kits = (s.kits||[]).filter(function(k){ if(TESTE_L[k.lid]){ kitsFora[k.id] = 1; return false; } return true; });
      s.listagens = (s.listagens||[]).filter(function(l){ return !TESTE_L[l.id]; });
      s.novas = (s.novas||[]).filter(function(n){ return !/^N[1-4]$/.test(n.id); });
      s.histListagens = (s.histListagens||[]).filter(function(h){ return !(/^Hd+-/.test(h.id||"") && !h.lid); });
      s.retPend = (s.retPend||[]).filter(function(r){ return !TESTE_L[r.lid]; });
      s.entregasKN = Object.keys(s.entregasKN||{}).reduce(function(o, id){ if(!kitsFora[id]) o[id] = s.entregasKN[id]; return o; }, {});
      s.avalRep = []; s.recusas = []; s.virada = {}; s.bloqueioNovas = {}; s.filaSimulada = 0; s.abertas = {}; s.kitAberto = null; }
    // 16/11/2026: Só Encomendas e Mesa maior desligados também em quem já tem estado salvo no navegador (limite 0 = sem limite)
    if(s.encomendasOffV!==1){ s.encomendasOffV = 1; s.cfg.limiteEncomendas = 0; s.cfg.limiteMesaMaior = 0; }
    if(!s.avalRep){ s.avalRep = avalRepDemo(); s.recusas = RECUSAS0.slice(); s.virada = JSON.parse(JSON.stringify(VIRADA0)); s.bloqueioNovas = {Jessica:true}; }
    if(!s.contasPagar){ s.contasPagar = JSON.parse(JSON.stringify(CONTAS_PAGAR_DEMO)); s.verFinanceiro = "total"; }
    if(!s.faturamentoDiario) s.faturamentoDiario = JSON.parse(JSON.stringify(FATURAMENTO_DIARIO_DEMO));
    if(!s.revendedorasDiario) s.revendedorasDiario = JSON.parse(JSON.stringify(REVENDEDORAS_DIARIO_DEMO));
    if(!s.vendidoPonta) s.vendidoPonta = JSON.parse(JSON.stringify(VENDIDO_PONTA_DEMO));
    if(!s.metaMensal) s.metaMensal = JSON.parse(JSON.stringify(META_MENSAL_DEMO));
    if(!s.contasPagasDiario) s.contasPagasDiario = JSON.parse(JSON.stringify(CONTAS_PAGAS_DIARIO_DEMO));
    if(!s.inadFin) s.inadFin = JSON.parse(JSON.stringify(INAD_FIN0));
    if(!s.comprasInt) s.comprasInt = JSON.parse(JSON.stringify(COMPRAS_INT0));
    // dias de outubro passados pelo Marcus (contas pagas por CNPJ, faturado e acertos) e o registro oficial de 08/10 entram nos dados já salvos
    if(s.cpMesV!==2){ s.cpMesV = 2; s.contasPagar = s.contasPagar || {}; s.contasPagar["2026"] = JSON.parse(JSON.stringify(CONTAS_PAGAR_DEMO["2026"])); }   // outubro/2026 da Nayale
    if(s.setembroTravadoV!==1){ s.setembroTravadoV = 1; var r30 = (s.faturamentoDiario||{})["2026-09-30"] || {}; s.faturamentoDiario = Object.assign({}, s.faturamentoDiario, {"2026-09-30":Object.assign({}, r30, {recebido:1427724.88, acertos:1778, revendedoras:r30.revendedoras||2023, travado:true})}); }   // Setembro travado
    if(FAT_NF_LOCAL && s.fatNFV!==1){ s.fatNFV = 1; Object.keys(FAT_NF_LOCAL).forEach(function(d){ if(s.faturamentoDiario && s.faturamentoDiario[d]) s.faturamentoDiario[d] = Object.assign({}, s.faturamentoDiario[d], {recebido:FAT_NF_LOCAL[d]}); }); }   // faturamento de setembro = relatório de notas fiscais
    if(PAGOS_LOCAL && s.cpdLocalV!==5){ s.cpdLocalV = 5; s.contasPagasDiario = s.contasPagasDiario || {}; Object.keys(PAGOS_LOCAL).forEach(function(d){ s.contasPagasDiario[d] = Object.assign({cnpjs:{}, contasPorFora:0, faturado:0}, s.contasPagasDiario[d], {cnpjs:Object.assign({}, PAGOS_LOCAL[d].cnpjs), contasPorFora:PAGOS_LOCAL[d].contasPorFora}); }); }   // v3: contas pagas de 01/09 a 22/10 lidas direto do admin antigo
    if(s.cpdV!==VERSAO_CPD){ s.cpdV = VERSAO_CPD; Object.keys(CONTAS_PAGAS_DIARIO_DEMO).filter(function(k){ return k>="2026-10-01"; }).forEach(function(k){ s.contasPagasDiario[k] = JSON.parse(JSON.stringify(CONTAS_PAGAS_DIARIO_DEMO[k])); }); s.faturamentoDiario["2026-10-08"] = Object.assign({}, FATURAMENTO_DIARIO_DEMO["2026-10-08"]); }   // o faturamento de hoje NÃO é mexido aqui: vem da migração fatHojeV (13/10: R$ 355.743,30 e 473 acertos)
    // faturamento de hoje (13/10/2026, passado pelo Marcus): R$ 355.743,30 e 473 acertos (média R$ 752,10); provisório até fixar o dia
    if(s.fatHojeV!==8){ s.fatHojeV = 8; s.fatHoje = {data:"2026-10-14", recebido:475034.23, acertos:600, em:Date.now()}; s.revendedorasDiario = Object.assign({}, s.revendedorasDiario, {"2026-10-13":2069}); }   // 13/10 fechado: R$ 426.110,24, 526 acertos, 2.069 revendedoras
    if(FAT_DIA_LOCAL && s.fatDiaV!==3){ s.fatDiaV = 3; s.fatDia = Object.assign({}, s.fatDia, FAT_DIA_LOCAL); s.faturamentoDiario = acumularFaturamento(s.fatDia, s.faturamentoDiario); var ult = Object.keys(FAT_DIA_LOCAL).sort().pop(); s.fatHoje = {data:ult, recebido:s.faturamentoDiario[ult].recebido, acertos:s.faturamentoDiario[ult].acertos, em:Date.now()}; }   // faturamento de 01 a 13/10 dia a dia
    if(s.rev14V!==1){ s.rev14V = 1; s.revendedorasDiario = Object.assign({}, s.revendedorasDiario, {"2026-10-14":2077}); }   // 14/10/2026: 2.077 revendedoras (passado pelo Marcus)
    if(s.fatHoje14V!==1){ s.fatHoje14V = 1; s.fatHoje = {data:"2026-10-14", recebido:475034.23, acertos:600, em:Date.now()}; }   // "Hoje" de 14/10/2026 passado pelo Marcus: R$ 475.034,23 · 600 acertos · média R$ 791,72 (vem DEPOIS do faturamento dia a dia acima, que termina em 13/10)
    // 14/10/2026 FECHADO (passado pelo Marcus): R$ 530.573,39 acumulado do mês e 668 acertos; 2.077 revendedoras. Travado como registro oficial: a próxima atualização (hoje, 15/10) parte daqui.
    if(s.fat14FixV!==1){ s.fat14FixV = 1; var tf = Date.now(); s.faturamentoDiario = Object.assign({}, s.faturamentoDiario, {"2026-10-14":{recebido:530573.39, acertos:668, revendedoras:2077, fixadoEm:tf}}); s.revendedorasDiario = Object.assign({}, s.revendedorasDiario, {"2026-10-14":2077}); s.revAtualizadoEm = Object.assign({}, s.revAtualizadoEm||{}, {"2026-10-14":tf}); if(s.fatHoje && s.fatHoje.data==="2026-10-14") s.fatHoje = null; }
    // 15/10/2026 FECHADO (passado pelo Marcus): R$ 630.605,94 acumulado do mês, 791 acertos, média R$ 797,23; 2.078 revendedoras. O dia 15/10 sai pela diferença do 14/10 (R$ 100.032,55 e 123 acertos)
    if(s.fat15FixV!==1){ s.fat15FixV = 1; var tf15 = Date.now(); s.faturamentoDiario = Object.assign({}, s.faturamentoDiario, {"2026-10-15":{recebido:630605.94, acertos:791, revendedoras:2078, fixadoEm:tf15}}); s.revendedorasDiario = Object.assign({}, s.revendedorasDiario, {"2026-10-15":2078}); s.revAtualizadoEm = Object.assign({}, s.revAtualizadoEm||{}, {"2026-10-15":tf15}); s.contasPagasDiario = Object.assign({}, s.contasPagasDiario, {"2026-10-15":Object.assign({cnpjs:{}, contasPorFora:0}, (s.contasPagasDiario||{})["2026-10-15"], {faturado:100032.55, acertos:123})}); if(s.fatHoje && s.fatHoje.data<="2026-10-15") s.fatHoje = null; }
    // 19/10/2026 ATUAL ("Hoje", acompanhamento; passado pelo Marcus): R$ 733.699,19 acumulado do mês, 931 acertos, média R$ 788,08; 2.082 revendedoras
    // 19/10/2026, nova atualização do "Hoje" (passada pelo Marcus): R$ 776.012,44 · 980 acertos · média R$ 791,85
    if(!s.fatHoje19V){ s.fatHoje19V = 2; s.fatHoje = {data:"2026-10-19", recebido:776012.44, acertos:980, em:Date.now()}; s.revendedorasDiario = Object.assign({}, s.revendedorasDiario, {"2026-10-19":2082}); s.revAtualizadoEm = Object.assign({}, s.revAtualizadoEm||{}, {"2026-10-19":Date.now()}); }
    // 19/10/2026 (Marcus): 997 acertos, R$ 785.494,64, média R$ 787,86; 16 vendas do Carregar sem valor (contam como feitas) e 908 acertos a realizar no mês. Total do mês = 997+16+908 = 1.921 (no lugar dos 1.976 do Agendamento). Previsão por 96/97/98%, padrão 97.
    if(s.fatHoje19V!==3){ s.fatHoje19V = 3; s.fechaMes = Object.assign({}, s.fechaMes, {"2026-10":{aRealizar:908, carregar:16}}); s.metaPct = 98; }
    // 13/10/2026 fechou em R$ 426.110,24 e 526 acertos (passado pelo Marcus): vale este acumulado, e o dia 14/10 sai pela diferença (R$ 104.463,15 e 142 acertos)
    if(s.fat13FixV!==1){ s.fat13FixV = 1; var r13 = (s.faturamentoDiario||{})["2026-10-13"] || {}; s.faturamentoDiario = Object.assign({}, s.faturamentoDiario, {"2026-10-13":Object.assign({}, r13, {recebido:426110.24, acertos:526, revendedoras:2069})}); s.contasPagasDiario = Object.assign({}, s.contasPagasDiario, {"2026-10-14":Object.assign({cnpjs:{}, contasPorFora:0}, (s.contasPagasDiario||{})["2026-10-14"], {faturado:104463.15, acertos:142})}); }
    // 19/10/2026 (Marcus): acumulado do mês FIXADO até o dia 19: 1.008 acertos e R$ 789.350,24 (média R$ 783,09). Registro diário em docs/negocio/FATURAMENTO-DIARIO.md
    if(s.fat19FixV!==1){ s.fat19FixV = 1; var fd19 = Object.assign({}, s.faturamentoDiario), ant19 = Object.keys(fd19).filter(function(k){ return k>="2026-10-01" && k<"2026-10-19"; }).sort(), rv19 = Object.keys(s.revendedorasDiario||{}).sort(); fd19["2026-10-19"] = Object.assign({}, fd19["2026-10-19"], {recebido:789350.24, acertos:1008, revendedoras:rv19.length ? s.revendedorasDiario[rv19[rv19.length-1]] : ((fd19["2026-10-19"]||{}).revendedoras||0), fixadoEm:Date.now()}); s.faturamentoDiario = fd19; if(ant19.length){ var p19 = fd19[ant19[ant19.length-1]]; s.contasPagasDiario = Object.assign({}, s.contasPagasDiario, {"2026-10-19":Object.assign({cnpjs:{}, contasPorFora:0}, (s.contasPagasDiario||{})["2026-10-19"], {faturado:Math.round((789350.24-(p19.recebido||0))*100)/100, acertos:1008-(p19.acertos||0)})}); } }
    // 20/10/2026 (Marcus): acumulado do mês dia 1 a 15 = 791 acertos e R$ 630.605,94; dia 1 a 16 = 868 e R$ 689.631,19; dia 19 = 1.008 e R$ 789.350,24 (17 e 18 foram fim de semana). O "Hoje" provisório de 19/10 sai: vale o fixado.
    if(s.fat20FixV!==1){ s.fat20FixV = 1; aplicaFat20(s); }
    if(s.hoje20V!==1){ s.hoje20V = 1; aplicaHoje20(s); }
    if(s.fat20bV!==1){ s.fat20bV = 1; aplicaFat20b(s); }
    if(s.fat21V!==1){ s.fat21V = 1; aplicaFat21(s); }
    if(s.hoje22V!==1){ s.hoje22V = 1; aplicaHoje22(s); }
    if(s.fat22V!==1){ s.fat22V = 1; aplicaFat22(s); }
    if(s.fat23V!==1){ s.fat23V = 1; aplicaFat23(s); }
    if(s.cp22V!==1){ s.cp22V = 1; aplicaContas22(s); }
    if(s.fat26V!==1){ s.fat26V = 1; aplicaFat26(s); }
    if(s.cp27V!==2){ s.cp27V = 2; aplicaContas27(s); }
    if(s.hoje26V!==6){ s.hoje26V = 6; aplicaHoje26(s); }
    if(s.fat27V!==3){ s.fat27V = 3; aplicaFat27(s); }
    if(s.fat28V!==1){ s.fat28V = 1; aplicaFat28(s); }
    if(s.fat30V!==2){ s.fat30V = 2; aplicaFat30(s); }   // v2: só o dia 29 (o 30 sai até o Marcus mandar o certo)
    if(s.fecha10V!==3){ s.fecha10V = 3; aplicaFechaOut(s); }   // 01/11/2026: outubro fechado, sem funcionários (1.843 acertos, R$ 1.438.133,61)
    if(s.nov26V!==2){ s.nov26V = 2; aplicaAbreNov(s); }
    if(s.fatNov1V!==2){ s.fatNov1V = 2; aplicaFatNov(s); }   // 09/11/2026: faturamento de 01 a 09/11 (321 acertos e R$ 240.392,16 acumulados, 13 no Carregar)   // 01/11/2026: novembro abre com 2.047 revendedoras, 1.975 previstos e Carregar 0
    if(s.fatNov2V!==1){ s.fatNov2V = 1; aplicaFatNov2(s); }   // 12/11/2026: previsto e Carregar de cada dia de novembro (03 a 12/11)
    aplicaAgendPatches(s);   // 01/11/2026: abertura de novembro, metas 96/97/98% e viagens do Agendamento (ajustes guardados dentro do próprio agend: state/agend-patches.js)
    aplicaFdFixos(s);   // 01/11/2026: setembro e outubro fechados e abertura de novembro, por valor (state/fd-patches.js)
    if(s.metaPct99V!==1){ s.metaPct99V = 1; s.metaPct = 99; }   // 28/10/2026 (Marcus): os acertos estão sendo adiados, quase todos os que faltam vão acontecer: padrão 99%
    if(AG_REAL && s.agRealV!==1){ s.agRealV = 1; aplicaAgendReal(s); }
    if(s.cpdAdminV!==5){ s.cpdAdminV = 5; aplicaPagosAdmin(s); }   // v4: contas pagas de 01/09 a 26/10 lidas direto do admin antigo
    if(TEM_CHAVES_ADMIN && s.pixAdminV!==3 && s.px && s.saldosContas){ s.pixAdminV = 3; s.px = pxAplicarChavesAdmin(JSON.parse(JSON.stringify(s.px)), s.saldosContas.contas, "Marcus", Date.now()); }
    if(TEM_CHAVES_ADMIN && s.pixExtrasV!==4 && s.cp){ s.pixExtrasV = 4; s.cp = cpAplicarExtras(s.cp, "Marcus", Date.now()); }
    if(RH_STAMP && s.rhAdminStamp!==RH_STAMP && s.rh){ s.rh = rhAplicarAdmin(s.rh); s.rhAdminStamp = RH_STAMP; }
    // valor correto do fechamento de 14/10 (Marcus, 15/10): R$ 530.576,39 e 668 acertos, média R$ 794,28; o dia sai pela diferença do 13/10 (R$ 104.466,15 e 142 acertos). Sem arredondar.
    if(s.fat14FixV!==2){ s.fat14FixV = 2; var r14 = (s.faturamentoDiario||{})["2026-10-14"] || {}; s.faturamentoDiario = Object.assign({}, s.faturamentoDiario, {"2026-10-14":Object.assign({}, r14, {recebido:530576.39, acertos:668, revendedoras:2077, fixadoEm:r14.fixadoEm||Date.now()})}); s.contasPagasDiario = Object.assign({}, s.contasPagasDiario, {"2026-10-14":Object.assign({cnpjs:{}, contasPorFora:0}, (s.contasPagasDiario||{})["2026-10-14"], {faturado:104466.15, acertos:142})}); if(s.fatHoje && s.fatHoje.data==="2026-10-14") s.fatHoje = null; }
    if(s.fat15V!==1){ s.fat15V = 1; s.fatHoje = {data:"2026-10-15", recebido:603200.74, acertos:755, em:Date.now()}; }   // hoje (15/10): 755 acertos, R$ 603.200,74 recebido, média R$ 798,94 (o fechamento do dia 14 já está: 668 acertos, R$ 530.576,39)
    if(!s.rh) s.rh = rhDemo();
    if(!s.metasSet) s.metasSet = metasPadrao();
    if(!s.cpe) s.cpe = {classe:{}, lanc:[]}; if(!s.cpe.lanc) s.cpe.lanc = [];
    // Charme e Linda (25/11/2026, Marcus): o Pix do CNPJ 67 Axis (com nota) entra como dívida em Contas a pagar até sexta, 27/11. O Pix revendedora vive em Negociações e no Direcionar (domain/pf.js, charmeLindaSemeado).
    if(!s.cpeCharmeLinda){ s.cpeCharmeLinda = true; var jcl = s.cpe.lanc.map(function(x){ return x.id; });
      s.cpe = Object.assign({}, s.cpe, {lanc:s.cpe.lanc.concat([
        {id:"cl-charme-2026-11-27", filial:"67", nat:"5.01.01", natNome:"Bruto", pref:"PIX", forn:"Charme", nome:"Charme · Pix CNPJ 67 Axis (nota NF AXIS)", venc:"2026-11-27", valor:357.6, status:"apagar"},
        {id:"cl-linda-2026-11-27", filial:"67", nat:"5.01.01", natNome:"Bruto", pref:"PIX", forn:"Linda", nome:"Linda · Pix CNPJ 67 Axis (com nota)", venc:"2026-11-27", valor:1967, status:"apagar"}].filter(function(x){ return jcl.indexOf(x.id)<0; }))}); }
    if(!s.cpeNick){ s.cpeNick = true; var ja = s.cpe.lanc.map(function(x){ return x.id; }); s.cpe = Object.assign({}, s.cpe, {lanc:s.cpe.lanc.concat(bonusNickolas().filter(function(x){ return ja.indexOf(x.id)<0; }))}); }   // bônus mensal do Nickolas (19/10/2026)
    if(!s.cpeNick2){ s.cpeNick2 = true; var vn = s.cpe.lanc.filter(function(x){ return !/^nick-/.test(x.id); }), jn = vn.map(function(x){ return x.id; }); s.cpe = Object.assign({}, s.cpe, {lanc:vn.concat(bonusNickolas().filter(function(x){ return jn.indexOf(x.id)<0; }))}); }   // dia 10 e 23, e o de 10/10 pago em dinheiro (20/10/2026)
    if(s.ff && !s.ffImp4){ s.ffImp4 = true; var ffZ = ffLocal(); if(ffZ){ var tira = ffZ.removerDividas||[]; s.ff.dividas = (s.ff.dividas||[]).filter(function(x){ return tira.indexOf(x.id)<0; });
      (ffZ.dividas||[]).filter(function(x){ return /^x_/.test(x.id) && !s.ff.dividas.some(function(k){ return k.id===x.id; }); }).forEach(function(x){ s.ff.dividas.push(x); });
      (ffZ.repasses||[]).filter(function(x){ return /^x_/.test(x.id) && !(s.ff.repasses||[]).some(function(k){ return k.id===x.id; }); }).forEach(function(x){ s.ff.repasses.push(x); }); } }   // 68 Gang (3 orçamentos), Amanda e demais ajustes passados pelo Marcus
    if(s.ff && !s.ffImp6){ s.ffImp6 = true; var ffV = ffLocal(); if(ffV && ffV.sync1){ var sy = ffV.sync1;   // atualização do admin antigo (21/10/2026): pagamentos de agosto e outubro e o Pix do Marcus passam a bater com o admin antigo
      (ffV.contas||[]).forEach(function(c){ if((sy.novas||[]).indexOf(c.id)>=0 && !s.ff.contas.some(function(k){ return k.id===c.id; })) s.ff.contas.push(c); });
      (sy.pares||[]).forEach(function(pr){ (ffV.contas||[]).filter(function(c){ return c.personaId===pr[0]; }).forEach(function(c){ var par = (ffV.parcelas[c.id]||{})[pr[1]]; if(par){ s.ff.parcelas[c.id] = s.ff.parcelas[c.id]||{}; s.ff.parcelas[c.id][pr[1]] = par; } }); });
      Object.keys(sy.contaCat||{}).forEach(function(id){ var cc = s.ff.contas.find(function(k){ return k.id===id; }); if(cc) cc.categoria = sy.contaCat[id]; });
      (sy.remover||[]).forEach(function(r){ if(s.ff.parcelas[r[0]]) delete s.ff.parcelas[r[0]][r[1]]; });
      (sy.pixAdd||[]).forEach(function(x){ if(!s.ff.pix.some(function(k){ return k.id===x.id; })) s.ff.pix.push(x); });
      if(!(s.ff.categorias||[]).some(function(c){ return c.chave==="PIX_ITAU_BLACK"; })) s.ff.categorias.push({chave:"PIX_ITAU_BLACK", nome:"Pix Itaú Black"});
      (sy.pixSet||[]).forEach(function(x){ var p = s.ff.pix.find(function(k){ return k.id===x.id; }); if(p) p.valor = x.valor; }); } }
    if(s.ff && !s.ffImp5){ s.ffImp5 = true; var ffW = ffLocal(); if(ffW){   // 68 Gang por código do orçamento (21/10/2026): cada dívida ganha código/título e cada envio aponta para a sua dívida
      (ffW.dividas||[]).filter(function(x){ return x.codigo || x.divId; }).forEach(function(x){ var at = (s.ff.dividas||[]).find(function(k){ return k.id===x.id; }); if(at) Object.assign(at, x); else s.ff.dividas.push(x); });
      (ffW.repasses||[]).filter(function(x){ return x.divId; }).forEach(function(x){ var at = (s.ff.repasses||[]).find(function(k){ return k.id===x.id; }); if(at) at.divId = x.divId; else s.ff.repasses.push(x); }); } }
    if(s.ff && !s.ffImp3){ s.ffImp3 = true; s.ff.pixMeta =Object.assign({}, s.ff.pixMeta, {"anabeatriz|2026-10":7000}); }   // Marcus (19/10/2026): meta de Pix revendedoras da Ana Beatriz sobe para R$ 7.000
    if(s.ff && !s.ffImp7){ s.ffImp7 = true; var ffU = ffLocal(); if(ffU && ffU.sync2){ var sy2 = ffU.sync2;
      (ffU.pix||[]).filter(function(x){ return (sy2.pixAdd||[]).indexOf(x.id)>=0 && !s.ff.pix.some(function(k){ return k.id===x.id; }); }).forEach(function(x){ s.ff.pix.push(x); });
      (ffU.repasses||[]).filter(function(x){ return (sy2.repassesAdd||[]).indexOf(x.id)>=0 && !s.ff.repasses.some(function(k){ return k.id===x.id; }); }).forEach(function(x){ s.ff.repasses.push(x); }); } }   // atualização do admin antigo (26/10/2026): +16 Pix e +2 repasses até 26/10
    if(s.ff && !s.ffImp8){ s.ffImp8 = true; var ffT = ffLocal(); if(ffT && ffT.sync3){
      (ffT.sync3.contasNovas||[]).forEach(function(id){ if(!s.ff.contas.some(function(k){ return k.id===id; })){ var cv = ffT.contas.find(function(k){ return k.id===id; }); if(cv) s.ff.contas.push(cv); } });
      var MARCA = "Sync admin antigo (confirmado pelo Marcus 26/10)";
      Object.keys(ffT.parcelas||{}).forEach(function(cid){ Object.keys(ffT.parcelas[cid]).forEach(function(ym){ var pg = ffT.parcelas[cid][ym];
        var novos = (pg.pagamentos||[]).filter(function(x){ return x.por===MARCA; });
        if(!novos.length) return;
        s.ff.parcelas[cid] = s.ff.parcelas[cid] || {};
        var atual = s.ff.parcelas[cid][ym] = s.ff.parcelas[cid][ym] || {valor:pg.valor, pagamentos:[]};
        if(!atual.valor) atual.valor = pg.valor;
        novos.filter(function(x){ return !(atual.pagamentos||[]).some(function(k){ return k.id===x.id; }); }).forEach(function(x){ atual.pagamentos.push(x); }); }); }); } }   // atualização do admin antigo (26/10/2026): 36 pagamentos de 20 a 26/10 (18 em contas novas c149-c166)
    if(!s.ff) s.ff = ffDemo(); else if(!s.ffImp1){ s.ffImp1 = true; var ffR = ffLocal(); if(ffR && !(s.ff.contas||[]).length && !(s.ff.pix||[]).length) s.ff = ffR; }   // dados reais do familiar (só entra se o familiar ainda estiver vazio)
    if(s.ff && !s.ffImp3){ s.ffImp3 = true; var ffY = ffLocal(); if(ffY){ (ffY.dividas||[]).filter(function(x){ return /^x_/.test(x.id) && !(s.ff.dividas||[]).some(function(k){ return k.id===x.id; }); }).forEach(function(x){ s.ff.dividas.push(x); var pr = (s.ff.prest||[]).find(function(q){ return q.id===x.prestId; }); if(pr) pr.ativo = true; }); } }   // dívidas que o Marcus passou à mão (ex.: Amanda, total R$ 350)
    if(s.ff && !s.ffImp2){ s.ffImp2 = true; var ffX = ffLocal(); if(ffX){ ffX.contas.filter(function(c){ return /^x_/.test(c.id) && !s.ff.contas.some(function(k){ return k.id===c.id; }); }).forEach(function(c){ s.ff.contas.push(c); s.ff.parcelas[c.id] = ffX.parcelas[c.id]; }); } }   // contas que o Marcus passou e não existem no admin antigo (ex.: aluguel Uphills)
    if(!s.cp) s.cp = cpDemo();
    if(!s.dp || s.dpV!==8){ s.dp = dpDemo(); s.dp.pix = []; s.dpV = 8; }
    if(s.dpZerado!==2){ s.dp = Object.assign({}, s.dp, {pix:(s.dp.pix||[]).filter(function(x){ return x.internoId || x.pid; })}); s.dpZerado = 2; }   // 09/11/2026 (Marcus): a fila do Direcionar começa ZERADA (saem os pedidos de teste); a partir daqui os pedidos vêm do servidor (módulo "pag")   // v2 (24/10/2026): pedidos com forma Pix, Maquininha ou Link   // Direcionar Pix (23/10/2026): pedidos de teste vindos das mensagens das atendentes
    if(s.cp && s.cpV3!==5){ s.cp = cpAjustar(s.cp); s.cpV3 = 5; }
    if(!s.px) s.px = pxDemo();
    s.px = pxMigrar(s.px, s);   // traz as contas Pix reais (sem chave) do arquivo local, uma vez
    s.rot = rotMigrar(s.rot);   // Rotina do dia
    s.cf = cfMigrar(s.cf);   // Cobrança de funcionárias: cria ou completa com os dados do arquivo local
    if(!s.cl) s.cl = clDemo();
    s.cl = clSemear(s.cl);   // 20 candidatas de demonstração na fila de aprovação (uma vez só)
    if(!s.ind) s.ind = indDemo();
    s.ex = exMigrar(s.ex);   // Expositores: cria vazio ou completa campos novos
    s.lp = lpMigrar(s.lp);
    // meta do Link de pagamento de OUTUBRO/2026 (Helen): Bronze 70 mil = R$ 300 até Diamante 88 mil = R$ 1.000 (substitui as faixas antigas da planilha)
    if(s.lpMetaV!==1){ s.lpMetaV = 1; s.lp.config = Object.assign({}, s.lp.config, {bonus:{faixas:[{min:88000, valor:1000}, {min:82500, valor:800}, {min:78000, valor:600}, {min:75000, valor:450}, {min:70000, valor:300}], obs:"Meta de outubro/2026 (Bronze, Prata, Ouro, Platina e Diamante). A meta muda todo mês: ajuste aqui."}}); }   // Link de pagamento e maquininhas: cria vazio ou completa campos novos
    s.er = erMigrar(s.er);   // Encomendas e reposições: cria vazio ou completa campos novos
    s.p45 = p45Migrar(s.p45);   // Agendamento → Plano 45/60: cria vazio ou completa campos novos
    s.mel = melMigrar(s.mel);   // Solicitações de melhorias
    s.ga = gaMigrar(s.ga);   // Garantia: cria com o link padrão ou completa campos novos
    s.mk = mkMigrar(s.mk);   // Marketing: cria vazio ou completa campos novos
    s.fc = fcMigrar(s.fc);   // Fotos de catálogo: cria vazio (ou com o histórico local) ou completa campos novos
    s.inad = inadMigrar(s.inad);   // Inadimplência: cria vazio ou completa campos novos
    s.sg = sgMigrar(s.sg);   // PGR e PCMSO por CNPJ (17/11/2026): cria vazio
    s.jp = jpMigrar(s.jp);   // RH › Pagamento em joias (17/11/2026): cria vazio
    s.mr = mrMigrar(s.mr);   // Marketing › Relatório diário (17/11/2026): cria com as atividades de partida
    s.mod = modMigrar(s.mod);   // Encomendas › Modelos: cria vazio (ou com os dados reais locais)
    s.tp = tpMigrar(s.tp);   // Tráfego pago: cria vazio (ou com os dados reais locais) ou completa campos novos
    s.ce = ceMigrar(s.ce);   // Compras e Estoque de materiais: cria vazio ou completa campos novos
    s.fx = fxMigrar(s.fx);   // Fiscal: cria vazio ou completa campos novos
    s.inf = infMigrar(s.inf);   // Folders e informativos: cria com as regras do acerto ou completa campos novos
    s.eq = eqMigrar(s.eq);  // Equipes (organograma): cria com a estrutura ou completa campos novos
    s.gr = grMigrar(s.gr);   // Garantias do app da revendedora: cria vazio ou completa campos novos
    s.pk = pkMigrar(s.pk);   // Preferências do Kit: cria vazio ou completa campos novos
    s.av = avMigrar(s.av);   // Avaliações: cria vazio ou completa campos novos
    s.es = esMigrar(s.es);   // Estoque Sorelly: cria vazio ou completa campos novos
    s.cpc = cpcMigrar(s.cpc);   // Cadastro de peças: cria com os dados de teste ou completa campos novos
    s.pp = ppMigrar(s.pp);   // Pedidos de peças: cria vazio ou completa campos novos
    s.pr = prMigrar(s.pr);   // Produção de peças: cria vazio ou completa campos novos
    if(!s.pf) s.pf = pfInicial(); else if(!s.pf.prestSemeados || !s.pf.helcioSemeado || !s.pf.elloSemeado || !s.pf.charmeLindaSemeado || !s.pf.mqImp2 || (!s.pf.atuV1 && TEM_ATU_PF) || (!s.pf.atuV2c && TEM_ATU_PF) || (!s.pf.atuV5 && TEM_ATU_PF) || (!s.pf.atuV10 && TEM_ATU_PF) || (!s.pf.atuV11 && TEM_ATU_PF) || (!s.pf.atuV3 && TEM_ATU_PF) || !s.pf.lcAjustado || precisaCorrigirParcelas(s.pf) || s.pf.fornecedores.some(function(f){ return !f.tipo; })) s.pf = pfMigrar(JSON.parse(JSON.stringify(s.pf)));   // performance-ok: cópia só quando há migração pendente (rara), como já era antes
    if(s.rh && !s.rh.contratos){ s.rh.contratos = []; s.rh.modelos = []; s.rh.colunasRep = []; }   // Contratos do RH chegaram depois
    if(!s.datasPag) s.datasPag = {geral:15, setores:{}};
    if(!s.agend) s.agend = agendDemo(s);
    if(s.agend && !s.agend.remarc){ s.agend.remarc = []; s.agend.diario = undefined; s.agend.v = 2; }   // v2: acertos realizados vêm do faturamento; remarcações entram   // Agendamento (acertos) chegou depois: monta com o que já existe
    if(s.agend && s.agend.config && !s.agend.sabrinaSaiu){ s.agend.sabrinaSaiu = true; (s.agend.config.representantes||[]).forEach(function(r){ if(/^Sabrina da Silva/.test(r.nome)) r.ativo = false; }); }   // Sabrina saiu da empresa (19/10/2026): fica no histórico, sem cota
    if(s.reposV!==2){ s.reposV = 2; if(s.comis && s.comis.reposicao===20) s.comis.reposicao = 15; }   // reposição entregue = R$ 15 (decisão final do Marcus, 28/10/2026; o R$ 20 de 20/10 saiu); quem já salvou outro valor não muda
    if(s.dayanneNormalV!==1){ s.dayanneNormalV = 1; var lDay = (s.listagens||[]).find(function(x){ return x.rep==="Dayanne"; });
      if(lDay && !(s.kits||[]).some(function(k){ return k.rev==="Márcia Camargo"; })){ var lDay2 = Object.assign({}, lDay), kDay = kitNormalDayanne(lDay2); s.listagens = s.listagens.map(function(x){ return x.id===lDay.id ? lDay2 : x; }); s.kits = (s.kits||[]).concat([kDay]); }
      s.perfisRev = Object.assign({}, s.perfisRev, {"Márcia Camargo":Object.assign({}, PERFIL_MARCIA, (s.perfisRev||{})["Márcia Camargo"])}); }
    if(s.lysieNovasV!==1){ s.lysieNovasV = 1; var nv0 = (s.novas||[]).slice(); NOVAS0.filter(function(n){ return n.rep==="Lysie" && !nv0.some(function(x){ return x.id===n.id; }); }).forEach(function(n){ nv0.push(JSON.parse(JSON.stringify(n))); }); s.novas = nv0; }
    if(s.lysieDemoV!==1){ s.lysieDemoV = 1; var dSim = new Date(); dSim.setDate(dSim.getDate()+2); s.perfisRev = Object.assign({}, s.perfisRev, {"Simone Prestes":Object.assign({}, (s.perfisRev||{})["Simone Prestes"], {agendado:{data:isoDia(dSim), hora:"10:00"}, profissao:"Manicure", fone1:"(41) 00000-0041"})}); }
    if(!s.negPix) s.negPix = {Thalita:{modo:"pct", valor:100, vigencia:"fixo", mes:"", extra:0, extraTxt:""}};   // negociação do Pix direto: Thalita recebe 100% da comissão por Pix direto
    // REGRAS DO CONSIGNADO SÓ NO CÓDIGO (Marcus, 12/11/2026: "exclui essa tela, tudo para editar vai ser com código"): a cada abertura o sistema refaz a versão a partir de domain/consignado.js,
    // então todos os computadores usam a mesma tabela e nenhuma cópia velha salva no navegador manda mais. Versão carimbada em kit antigo que não existe mais cai na vigente (versaoDoKit).
    s.regrasConsignado = {versoes:[novaVersaoRegras({id:"rv20261027", vigenciaDesde:"2026-10-27"})], atualId:"rv20261027"};
    // quem é Kit 100% Prata vai para o servidor (módulo "rc"); marcas antigas da ficha deste computador sobem junto, sem apagar nada (12/11/2026)
    s.prataRev = Object.assign({}, s.prataRev);
    Object.keys(s.perfisRev || {}).forEach(function(n){ if(s.prataRev[n]===undefined && (s.perfisRev[n]||{}).modalidade==="prata") s.prataRev[n] = "prata"; });
    // exemplo de condicionais em aberto (demonstração) para a Andrielle, caso o estado salvo seja anterior a ele
    if(s.perfisRev && s.perfisRev["Andrielle Taborda"] && !s.perfisRev["Andrielle Taborda"].condicionaisAbertas)
      s.perfisRev["Andrielle Taborda"].condicionaisAbertas = [{numero:"091719", pecas:131},{numero:"092240", pecas:6},{numero:"099999", pecas:100}];
    if(s.perfisRev && s.perfisRev["Andrielle Taborda"] && !s.perfisRev["Andrielle Taborda"].expositores)
      s.perfisRev["Andrielle Taborda"].expositores = [{id:"exp-acrilico", nome:"Expositor acrílico grande", qtd:1},{id:"exp-pulseira", nome:"Expositor de pulseira", qtd:1}];
    if(!s.fiscal || !s.fiscal.hist) s.fiscal = JSON.parse(JSON.stringify(FISCAL0));
    if(!s.saldosContas || s.saldosV!==13){ var scAntes = s.saldosContas, scNovo = saldosContas0(); s.saldosV = 13; if(scAntes){ Object.keys(scAntes.saldos||{}).forEach(function(k){ if(k>"2026-10-23" && ATU_DIAS.indexOf(k)<0) scNovo.saldos[k] = scAntes.saldos[k]; }); scNovo.fechamentos = scAntes.fechamentos || {}; if(scAntes.contas){ var cSeed = scNovo.contas; scNovo.contas = scAntes.contas.slice(); cSeed.forEach(function(c){ if(!scNovo.contas.some(function(x){ return x.id===c.id; })) scNovo.contas.push(c); }); } if(scAntes.blocos){ var bSeed = scNovo.blocos; scNovo.blocos = scAntes.blocos.slice(); bSeed.forEach(function(b){ if(!scNovo.blocos.some(function(x){ return x.id===b.id; })){ var ib = scNovo.blocos.findIndex(function(x){ return x.id==="BLOQ"; }); scNovo.blocos.splice(ib<0 ? scNovo.blocos.length : ib, 0, b); } }); } scNovo.aportes = scAntes.aportes || {}; } s.saldosContas = scNovo; }   // v11: saldo do dia 23/10 lido do admin antigo
    if(!s.contasCnpj) s.contasCnpj = JSON.parse(JSON.stringify(CONTAS_CNPJ0));
    if(!s.ccNovV){ s.ccNovV = 1;   // 26/10/2026: a pagar de novembro, lido do admin antigo (relFin004_Filial, vencimento em 11/2026), confirmado pelo Marcus
      s.contasCnpj = JSON.parse(JSON.stringify(s.contasCnpj));
      s.contasCnpj["2026"] = s.contasCnpj["2026"] || {};
      var ccNov = {"34":281581.17, "46":272164.55, "59":342524.75, "67":68587.82, "sem":505714.22};   // "sem" = filial "Sorelly/Hess & Oliveira" do relatório, provisório (ver DECISOES.md)
      Object.keys(ccNov).forEach(function(id){ s.contasCnpj["2026"][id] = s.contasCnpj["2026"][id] || {}; s.contasCnpj["2026"][id][10] = ccNov[id]; });
      s.contasPagar = JSON.parse(JSON.stringify(s.contasPagar||{}));
      s.contasPagar["2026"] = s.contasPagar["2026"] || {};
      s.contasPagar["2026"][10] = Object.assign({pago:0, apagar:0, fixado:false}, s.contasPagar["2026"][10], {apagar:1470572.51}); }
    if(!s.acertosConsignado) s.acertosConsignado = [];
    if(!s.internos) s.internos = [];
    if(!s.entregasKN) s.entregasKN = {};
    if(!s.lancFin) s.lancFin = [];
    if(s.demoInternos!==VERSAO_INTERNOS){ s.demoInternos = VERSAO_INTERNOS; var di2 = internosDemo(s); s.intAbas = []; s.intSel = null; s.lancFin = di2.lancFin.concat((s.lancFin||[]).filter(function(x){ return !x.demo; }));
      s.internos = di2.internos.concat(s.internos.filter(function(x){ return !x.demo; }));
      s.acertosConsignado = s.acertosConsignado.filter(function(r){ return !(r.demo && r.origem==="interno"); }).concat(di2.acertos);
      if(!s.perfisRev) s.perfisRev = {}; if(s.perfisRev["Camille Vitória Peixoto"] && (s.perfisRev["Camille Vitória Peixoto"].termoConsignado||{}).origem==="interno"){ s.perfisRev["Camille Vitória Peixoto"] = Object.assign({}, s.perfisRev["Camille Vitória Peixoto"]); delete s.perfisRev["Camille Vitória Peixoto"].termoConsignado; } var td2 = termosDemo(s); Object.keys(td2).forEach(function(n){ s.perfisRev[n] = Object.assign({}, s.perfisRev[n], td2[n]); }); }
    if(!s.demo19 && (s.internos||[]).some(function(x){ return x.real; })){ var f19 = feitos19(s); if(f19.internos.length){ s.demo19 = 1; s.internos = s.internos.concat(f19.internos); s.acertosConsignado = f19.acertos.concat(s.acertosConsignado||[]); } }   // 10 atendimentos feitos em 19/10
    if((s.kits||[]).length){ var sp = pkSemearDemo(s); s.pk = sp.pk; }   // 10 revendedoras do app com as preferências preenchidas (19/10/2026)
    if(!s.formasPagamento) s.formasPagamento = formasPagamentoPadrao();
    if(!s.formasPagamento.some(function(f){ return f.k==="pix_representante"; })){   // forma nova: Pix direto para a representante
      var nova = formasPagamentoPadrao().find(function(f){ return f.k==="pix_representante"; }), ip = s.formasPagamento.findIndex(function(f){ return f.k==="pix"; });
      s.formasPagamento.splice(ip>=0 ? ip+1 : s.formasPagamento.length, 0, nova); }
    if(!s.perfisRev) s.perfisRev = {};
    if(!s.usuario) s.usuario = SUPERVISORA.id;
    s.logado = true;   // sem tela de entrada
    if(!s.comis) s.comis = JSON.parse(JSON.stringify(COMIS0));
    if(s.comis.fixoV!==2){ s.comis.fixoV = 2; s.comis.combSemEnvio = COMIS0.combSemEnvio; }   // valor fixo do combustível sem km no prazo baixou para R$ 200,00
    if(s.demoAcertos!==VERSAO_DEMO){ s.demoAcertos = VERSAO_DEMO; s.acertosConsignado = acertosDemo(s).concat((s.acertosConsignado||[]).filter(function(r){ return !r.demo; })); }
    if(s.limpaTesteV!==1){ s.limpaTesteV = 1; s.acertosConsignado = (s.acertosConsignado||[]).filter(function(r){ return r.origem==="interno" && !r.demo; }); }   // 06/11/2026 (Marcus): tira do Consolidado os acertos de teste (demonstração e feitos no app de teste da representante); ficam só os acertos reais do Atendimento interno
    if(s.filaSimV!==3){ s.filaSimV = 3; s.filaSimulada = Math.max(0, 10 - filaRetornos(s).length); s.filaNivel = -1; s.alertas = (s.alertas||[]).filter(function(x){ return x.tipo!=="fila_retorno"; }); s = aplicaFila(s); }   // simulação: 45 kits aguardando bipagem (3 reais + 34) e o alerta já sobe
    s.visao = "supervisao";
    return s; } } } catch(x){}
  return novo();
}
function mapKit(s, id, fn){ return s.kits.map(function(k){ return k.id===id ? Object.assign({},k,fn(k)) : k; }); }
// kits novos direcionados (módulo kn do servidor): cada kit KN* de s.novas é espelhado em s.kn["k_"+id], uma chave por kit, para chegar ao app da representante em qualquer aparelho
function espelharKn(n){ if(!n.novas) return n; var kn = null; n.novas.forEach(function(x){ if(!x || String(x.id).indexOf("KN")!==0) return; var k = "k_"+x.id; if(JSON.stringify((n.kn||{})[k])!==JSON.stringify(x)){ kn = kn || Object.assign({}, n.kn); kn[k] = x; } }); return kn ? Object.assign({}, n, {kn:kn}) : n; }
// app real da representante (domain/app-rep.js): o que a equipe muda em listagens, kits e acertos que vieram do app vira chave do admin (lx_, kx_, ax_)
// em s.rpo / s.rpf, que o lib/sync-modulos.js envia ao servidor. Só depois que o servidor já mandou os dados do app (_rpoPronto / _rpfPronto).
function espelharApp(n, patch){
  if(!(patch.kits || patch.listagens || patch.acertosConsignado || patch.comis)) return n;
  if(!(n._rpoPronto || n._rpfPronto)) return n;
  var codR = repCodDaConta();   // conta de REPRESENTANTE: o que ela faz no app vira chave do app (l_, k_, ke_, a_...), nunca chave da equipe
  if(codR){ var nomeR = nomeRepDaConta(); if(!nomeR) return n; var mR = espelharRep(n, codR, nomeR); if(!mR) return n; var oR = Object.assign({}, n); if(mR.rpo) oR.rpo = Object.assign({}, n.rpo, mR.rpo); if(mR.rpf) oR.rpf = Object.assign({}, n.rpf, mR.rpf); return oR; }
  var m = espelharAdmin(n, nomeDe) || {};
  // configuração de comissões (régua, % e grupo de cada representante, gasolina, pagamentos lançados): o servidor calcula "só as minhas comissões" com ela
  if(patch.comis && n._rpfPronto && n.comis){
    var cf = Object.assign({}, n.comis); delete cf.kmDia;
    if(JSON.stringify(cf)!==JSON.stringify((n.rpf||{}).cf_comis)) m.rpf = Object.assign({}, m.rpf, {cf_comis:cf});
  }
  if(!m.rpo && !m.rpf) return n;
  var o = Object.assign({}, n);
  if(m.rpo) o.rpo = Object.assign({}, n.rpo, m.rpo);
  if(m.rpf) o.rpf = Object.assign({}, n.rpf, m.rpf);
  return o;
}
function com(s, patch, txt, tom){ var n = Object.assign({}, s, patch); if(patch && patch.novas) n = espelharKn(n); if(patch) n = espelharApp(n, patch); if(txt) n.aviso = {txt:txt, tom:tom||"ok", t:Date.now()}; return n; }
function kitDe(s,id){ return s.kits.find(function(k){return k.id===id;}); }
function ajustaDiv(s, montId, delta){
  return s.montadoras.map(function(m){ return m.id!==montId ? m :
    Object.assign({}, m, {mes:Object.assign({}, m.mes, {div:Math.max(0, m.mes.div+delta)})}); });
}
function registroListagem(l, kits, agora){
  var ks = kits.filter(function(k){return k.lid===l.id;});
  return {id:l.id+"-"+agora, lid:l.id, hoje:true, ts:agora, data:new Date(agora).toLocaleDateString("pt-BR"), rep:l.rep, destino:l.destino, viagem:l.viagem,
    horario:l.horario, concluida:hora(agora), qtd:ks.length, total:ks.reduce(function(t,k){return t+(k.valor||0);},0),
    divs:ks.filter(function(k){return k.divReg;}).length, retiradas:l.retiradas.length+1,
    atrasados:ks.filter(function(k){return k.atrasado;}).length,
    kits:ks.map(function(k){ return {rev:k.rev, prio:k.prio, valor:k.valor, real:k.valorReal, div:k.divReg, atrasado:k.atrasado,
      media: k.vendas && k.vendas.length ? media3(k.vendas) : null, tipoKit:k.tipoKit, cond:k.cond, aval:k.aval, confRev:k.confRev||null,
      mont:nomeDe(k.montId), tempoM:k.tempoM, fimM:hora(k.fimM), bip:nomeDe(k.bipId), tempoB:k.fimB&&k.iniB?k.fimB-k.iniB:null, fimB:hora(k.fimB), ret:hora(k.retEm)}; })};
}

// O navegador guarda pouco (cerca de 8 MB para tudo). As anotações que vêm da DevMaster (revendedoras internas) podem ser buscadas de novo a qualquer hora,
// por isso o que vai para o disco leva só a mais nova de cada revendedora; os registros feitos aqui (origem sistema) vão inteiros. Abrir o card busca o histórico completo de novo.
function paraSalvar(st){
  if(st && st.ind && st.ind.aoVivo){ st = Object.assign({}, st); delete st.ind; }   // Indicações ao vivo (19/11/2026): vêm do servidor a cada abertura; não ocupam o navegador
  if(!st || !st.revInternas) return st;
  return Object.assign({}, st, {revInternas:st.revInternas.map(function(r){
    if(!r.registro || !r.registro.length) return r;
    var dm = r.registro.filter(function(c){ return c.origem==="devmaster"; }).slice(0,1), meus = r.registro.filter(function(c){ return c.origem!=="devmaster"; });
    var o = Object.assign({}, r, {registro:meus.concat(dm).sort(function(a,b){ return (b.data||"").localeCompare(a.data||""); })}); delete o.histDmEm; return o; })});
}
export { paraSalvar, CHAVE, novo, inicial, mapKit, com, kitDe, ajustaDiv, registroListagem };
