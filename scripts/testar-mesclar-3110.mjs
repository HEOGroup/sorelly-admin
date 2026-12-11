// Teste isolado (dados inventados) da mesclagem da sobreposição da 3110 com o oficial. Uso: node scripts/testar-mesclar-3110.mjs
import { mesclar } from "../src/server/mesclar-3110.js";
let ok = 0, falha = 0; const t = (n, c) => { if (c) ok++; else { falha++; console.log("FALHOU:", n); } };
const parte = (valor, x) => Object.assign({ valor, ok: false }, x || {});
const conf = (valor, em) => parte(valor, { ok: true, confEm: em, confPor: "Marcus" });
const lf = (linhas, x) => Object.assign({ id: "A", linhas }, x || {});
const linha = (valor, partes) => ({ tipo: "pagamento", forma: "pix", valor, partes });
// desfazer de teste local + nova confirmação oficial (o "ok" do oficial é igual ao da base: só a data muda)
const B = lf([linha(10, [conf(10, 1)]), linha(20, [conf(20, 1)])], { conferido: true, finalizadoTs: 1 });
const L = lf([linha(10, [parte(10)]), linha(20, [parte(20)])], { conferido: false, finalizadoTs: 1 });
const O = lf([linha(10, [conf(10, 9)]), linha(20, [conf(20, 9)])], { conferido: true, finalizadoTs: 9 });
let r = mesclar("lf_A", B, L, O);
t("confirmação oficial posterior vence o desfazer antigo", r.linhas[0].partes[0].ok && r.linhas[1].partes[0].ok && r.conferido === true && r.finalizadoTs === 9);
t("oficial sem mudança desde a decisão: vale a decisão local", mesclar("lf_A", B, L, B) === L);
// atualização em OUTRO pagamento não derruba a decisão local
const B2 = lf([linha(10, [parte(10)]), linha(20, [parte(20)])], { conferido: false });
const L2 = lf([linha(10, [conf(10, 5)]), linha(20, [parte(20)])], { conferido: false });
const O2 = lf([linha(10, [parte(10)]), linha(20, [conf(20, 8)])], { conferido: false });
r = mesclar("lf_A", B2, L2, O2);
t("outra linha mudou no oficial: a decisão local da primeira continua", r.linhas[0].partes[0].ok && r.linhas[1].partes[0].ok);
// valor local de teste × oficial: parte com dinheiro diferente fica com o oficial
const B3 = lf([linha(1017.6, [parte(1017.6)])]), L3 = lf([linha(1506, [parte(1506)])]), O3 = lf([linha(1017.6, [conf(1017.6, 9)])]);
t("valor antigo da 3110 sai quando o oficial andou", mesclar("lf_A", B3, L3, O3).linhas[0].valor === 1017.6);
t("pedido do Direcionar: oficial mexeu, vale o oficial", mesclar("dp_x", { status: "direcionado" }, { status: "direcionado", valor: 2 }, { status: "confirmado" }).status === "confirmado");
t("pedido do Direcionar: oficial parado, vale o local", mesclar("dp_x", { status: "direcionado" }, { status: "cancelado" }, { status: "direcionado" }).status === "cancelado");
t("registro criado só na 3110 continua", mesclar("dp_y", null, { v: 1 }, undefined).v === 1);
t("sem decisão local: oficial", mesclar("dp_z", undefined, undefined, { v: 3 }).v === 3);
console.log("mesclar 3110: " + ok + " OK, " + falha + " falha(s)"); process.exit(falha ? 1 : 0);
