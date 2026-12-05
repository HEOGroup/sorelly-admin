// Teste da REGRA de reabrir acerto (05/12/2026): node scripts/testar-reabrir-acerto.mjs
// Usa a forma real do registro da Bianca Canute (rep. Edlaine, CX): acerto gravado sem pagamento, "Não quis negociar", R$ 2.273,40 pendentes. Não toca no banco.
import { motivoDeNaoReabrir } from "../src/server/rep-reabrir.js";

let falhas = 0;
const confere = (nome, obtido, esperado) => {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) falhas++;
  console.log((ok ? "OK    " : "FALHOU") + " · " + nome + (ok ? "" : "  → obtido " + JSON.stringify(obtido) + ", esperado " + JSON.stringify(esperado)));
};
const status = (r) => (r ? r.status : null);

const bianca = { rep: "Edlaine", rev: "Bianca Canute de Souza", repCod: "CX", tipo: "acerto", kitId: "U1796171096734", pagamentos: [], pendente: 2273.4, recusouNegociar: true, abatidoDivida: 0, garantiaUsada: 0, creditosGarantiaUsados: [], recebimento: null };
const cods = ["CX"];

confere("caso Bianca (sem pagamento, não conferido, da própria Edlaine): pode reabrir", motivoDeNaoReabrir(bianca, {}, { status: "acertado" }, cods, false), null);
confere("o mesmo acerto, de outra representante: recusa 403", status(motivoDeNaoReabrir(bianca, {}, {}, ["FX"], false)), 403);
confere("conta da Diretoria (sem código de representante): pode", motivoDeNaoReabrir(bianca, {}, {}, [], true), null);
confere("agendamento já conferiu (recebimento.ok): recusa 409", status(motivoDeNaoReabrir(bianca, { recebimento: { ok: true } }, {}, cods, false)), 409);
confere("agendamento começou a conferir (inicioTs): recusa 409", status(motivoDeNaoReabrir(bianca, { recebimento: { inicioTs: 1 } }, {}, cods, false)), 409);
confere("financeiro já conferiu (fin): recusa 409", status(motivoDeNaoReabrir(bianca, { fin: { ok: 1 } }, {}, cods, false)), 409);
confere("acerto com pagamento lançado: recusa 409", status(motivoDeNaoReabrir(Object.assign({}, bianca, { pagamentos: [{ forma: "pix", valor: 100 }] }), {}, {}, cods, false)), 409);
confere("acerto que abateu dívida anterior: recusa 409", status(motivoDeNaoReabrir(Object.assign({}, bianca, { abatidoDivida: 50 }), {}, {}, cods, false)), 409);
confere("acerto que usou crédito de garantia: recusa 409", status(motivoDeNaoReabrir(Object.assign({}, bianca, { garantiaUsada: 30 }), {}, {}, cods, false)), 409);
confere("kit novo já entregue: recusa 409", status(motivoDeNaoReabrir(bianca, {}, { kitNovoEntregue: true }, cods, false)), 409);
confere("reposição já entregue: recusa 409", status(motivoDeNaoReabrir(bianca, {}, { reposicaoEntregue: true }, cods, false)), 409);
confere("código em minúscula na conta (cx): reconhece como dela", motivoDeNaoReabrir(bianca, {}, {}, ["CX"], false), null);

console.log(falhas ? "\n" + falhas + " FALHA(S)" : "\nTUDO CERTO");
process.exit(falhas ? 1 : 0);
