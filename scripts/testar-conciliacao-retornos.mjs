// Teste da conciliação determinística de retornos e Próximo mês (22/12/2026). Uso: node scripts/testar-conciliacao-retornos.mjs
import { retornoDoAcerto, condNovaDoAcerto, etapaOperacional, bipagemLiberada, centavos } from "../src/apps/montagem/domain/conciliacao-retornos.js";
let falhas = 0;
const t = (nome, cond) => { if (!cond) { falhas++; console.log("FALHOU:", nome); } else console.log("ok:", nome); };
const kit = { codRev: "000123" }, it = (codigo, qtd, valor) => ({ codigo, qtd, valor });
const ac = (o) => Object.assign({ id: "A1", data: "2026-12-10", condicionaisSelecionadas: ["097380"], pecasProxCodigos: ["A2379023"], pecasProxValores: [58], recebimento: { ok: true } }, o || {});
const cand = (numero, itens, extra) => Object.assign({ numero, cliente: "000123", data: "2026-12-22", status: "A", itens }, extra || {});
// centavos sem ponto flutuante
t("centavos 0,1+0,2", centavos(0.1) + centavos(0.2) === 30 && centavos(58) === 5800 && centavos(19.99) === 1999);
// RETORNO
const conds = { "097380": { cliente: "000123", status: "F", qtditens: 100, qtdvendido: 21, qtdret: 79, fechamento: "2026-12-22" } };
t("retorno comprovado (79 de 79)", retornoDoAcerto(ac(), kit, { conds, ret: { "097380": { qtd: 79, ultima: "2026-12-22", por: "Nicole" } } }).estado === "comprovado");
t("retorno parcial", retornoDoAcerto(ac(), kit, { conds, ret: { "097380": { qtd: 40 } } }).estado === "parcial");
t("sem retorno", retornoDoAcerto(ac(), kit, { conds, ret: {} }).estado === "nao");
t("condicional de outra cliente", retornoDoAcerto(ac(), kit, { conds: { "097380": Object.assign({}, conds["097380"], { cliente: "000999" }) }, ret: { "097380": { qtd: 79 } } }).estado === "divergente");
t("sem consulta = aguardando", retornoDoAcerto(ac(), kit, null).estado === "aguardando");
// PRÓXIMO MÊS
t("localizada (peça e valor)", condNovaDoAcerto(ac(), kit, [cand("100779", [it("A2379023", 1, 58)])]).estado === "localizada");
t("um centavo de diferença = divergente", condNovaDoAcerto(ac(), kit, [cand("100779", [it("A2379023", 1, 58.01)])]).estado === "divergente");
t("sufixo diferente = divergente", condNovaDoAcerto(ac(), kit, [cand("100779", [it("A2379023D", 1, 58)])]).estado === "divergente");
t("valor ausente no acerto = incerta", condNovaDoAcerto(ac({ pecasProxValores: null }), kit, [cand("100779", [it("A2379023", 1, 58)])]).estado === "incerta");
t("duas iguais = duplicidade", condNovaDoAcerto(ac(), kit, [cand("1", [it("A2379023", 1, 58)]), cand("2", [it("A2379023", 1, 58)])]).estado === "duplicidade");
t("duas iguais, uma já é de outro acerto = a livre", condNovaDoAcerto(ac(), kit, [cand("1", [it("A2379023", 1, 58)]), cand("2", [it("A2379023", 1, 58)])], { outras: { "1": ["A9"] } }).numero === "2");
t("condicional de outra cliente não conta", condNovaDoAcerto(ac(), kit, [cand("100239", [it("A2379023", 1, 58)], { cliente: "000777" })]).estado === "pendente");
t("emitida antes do acerto não conta", condNovaDoAcerto(ac(), kit, [cand("100779", [it("A2379023", 1, 58)], { data: "2026-12-01" })]).estado === "pendente");
t("emitida dias depois conta", condNovaDoAcerto(ac(), kit, [cand("100779", [it("A2379023", 1, 58)], { data: "2026-12-30" })]).estado === "localizada");
t("não conta a própria condicional original", condNovaDoAcerto(ac(), kit, [cand("097380", [it("A2379023", 1, 58)])]).estado === "pendente");
t("número informado de outra revendedora", condNovaDoAcerto(ac(), kit, [], { informada: { numero: "097992", cliente: "000777", itens: [it("X1", 1, 1)] } }).estado === "divergente");
t("a mais (20 esperadas, 26 achadas)", (function(){ const pr = []; for (let i = 0; i < 20; i++) pr.push("P" + i); const v = pr.map(() => 10); const itens = pr.map((c) => it(c, 1, 10)).concat(["Q1","Q2","Q3","Q4","Q5","Q6"].map((c) => it(c, 1, 10))); const r = condNovaDoAcerto(ac({ pecasProxCodigos: pr, pecasProxValores: v }), kit, [cand("099680", itens)]); return r.estado === "divergente" && /A mais/.test(r.motivos[0]); })());
t("código repetido com preços diferentes", condNovaDoAcerto(ac({ pecasProxCodigos: ["B1", "B1"], pecasProxValores: [10, 20] }), kit, [cand("5", [it("B1", 1, 10), it("B1", 1, 20)])]).estado === "localizada");
t("código repetido: preço trocado não passa", condNovaDoAcerto(ac({ pecasProxCodigos: ["B1", "B1"], pecasProxValores: [10, 20] }), kit, [cand("5", [it("B1", 2, 10)])]).estado === "divergente");
t("peças distribuídas em duas condicionais", condNovaDoAcerto(ac({ pecasProxCodigos: ["B1", "B2"], pecasProxValores: [10, 20] }), kit, [cand("5", [it("B1", 1, 10)]), cand("6", [it("B2", 1, 20)])]).estado === "distribuida");
t("sem peças de próximo mês = não se aplica", condNovaDoAcerto(ac({ pecasProxCodigos: [] }), kit, []).estado === "nao-aplica");
t("DevMaster fora = aguardando", condNovaDoAcerto(ac(), kit, [], { semDm: true }).estado === "aguardando");
// ETAPA OPERACIONAL
const conc = { ret: { estado: "comprovado", data: "2026-12-22", por: "Nicole" }, prox: { estado: "localizada", numero: "100779" } };
const e1 = etapaOperacional(ac(), conc);
t("retorno pela DevMaster conclui a etapa e sai da fila", e1.retorno.feito && e1.retorno.origem === "devmaster" && !e1.naFila && e1.etapa === "Aguardando faturamento");
t("sem conferência o retorno da DM não pula a conferência", etapaOperacional(ac({ recebimento: {} }), conc).etapa === "Aguardando conferência");
t("conferido sem retorno entra na fila", etapaOperacional(ac(), null).naFila && etapaOperacional(ac(), null).etapa === "Aguardando bipagem");
t("bipagem iniciada = em andamento (ainda na fila)", (function(){ const x = etapaOperacional(ac({ recebimento: { ok: true, bipIni: { por: "A", ts: 1 } } }), null); return x.etapa === "Bipagem em andamento" && x.naFila; })());
t("bipagem concluída pelo Admin", etapaOperacional(ac({ recebimento: { ok: true, bip: { por: "A", ts: "2026-12-22T10:00:00Z" } } }), null).retorno.origem === "admin");
t("encerrado na DevMaster = finalizado", etapaOperacional(ac({ recebimento: { encDm: { fechamento: "2026-12-20" } } }), null).etapa === "Finalizado");
t("próximo mês continua visível com o retorno feito", etapaOperacional(ac(), { ret: conc.ret, prox: { estado: "pendente" } }).proxMes.estado === "pendente");
// LIBERAÇÃO DA BIPAGEM
t("sem conferência: bloqueia", !bipagemLiberada(ac({ recebimento: {} }), {}, null).ok);
t("com próximo mês e sem condicional: bloqueia com motivo", /Gere a condicional/.test(bipagemLiberada(ac(), { ok: true }, { prox: { estado: "pendente" } }).motivo));
t("condicional localizada pelo sistema: libera sem digitar", bipagemLiberada(ac(), { ok: true }, { prox: { estado: "localizada" } }).ok);
t("divergente: bloqueia", !bipagemLiberada(ac(), { ok: true }, { prox: { estado: "divergente" } }).ok);
t("sem peças de próximo mês: libera", bipagemLiberada(ac({ pecasProxCodigos: [] }), { ok: true }, null).ok);
t("retorno já comprovado na DevMaster: não precisa bipar", bipagemLiberada(ac(), { ok: true }, conc).jaFeito === true);
console.log(falhas ? falhas + " FALHA(S)" : "TUDO OK");
process.exit(falhas ? 1 : 0);
