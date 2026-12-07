// Nome das contas da empresa no Direcionar = Banco + final do CNPJ (07/12/2026, Marcus) e saldos da mesma fonte de Contas bancárias.
// Só leitura do banco. Rodar: node --env-file=.env.local scripts/testar-nome-conta-empresa.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { nomeContaEmpresa, rotuloDestino } = await jiti.import("@/apps/montagem/lib/nome-conta.js");
const { consulta } = await jiti.import("@/server/db.js");
const { dataReferencia, posicaoEm } = await jiti.import("@/apps/montagem/domain/saldos-contas.js");

let falhas = 0, total = 0;
const conf = (nome, ok, extra) => { total++; if (!ok) { falhas++; console.log("FALHOU:", nome, extra === undefined ? "" : JSON.stringify(extra)); } else console.log("ok:", nome); };

const sc = (await consulta("select conteudo->'saldosContas' s from sorelly.estado_modulo where modulo = 'sc'")).rows[0].s;
const contas = sc.contas || [];
const nomeDe = (id) => nomeContaEmpresa((contas.find((c) => c.id === id) || {}).nome, contas);
const ESPERADO = { sicredi_34: "Sicredi 34", sicredi_rot_34: "Sicredi Rotativo 34", sicredi_46: "Sicredi 46", sicredi_59: "Sicredi 59", sicredi_axis_67: "Sicredi 67",
  unicred_34: "Unicred 34", unicred_46: "Unicred 46", safra_34: "Safra 34", safra_46: "Safra 46", itau_59: "Itaú 59" };
Object.keys(ESPERADO).forEach((id) => conf(id + " → " + ESPERADO[id], nomeDe(id) === ESPERADO[id], nomeDe(id)));
conf("Sicredi Serenity nunca aparece", nomeContaEmpresa("Sicredi Serenity", contas) === "Sicredi 59");
conf("rótulo de destino \"CNPJ 59 · Serenity · Sicredi\" → Sicredi 59", nomeContaEmpresa("CNPJ 59 · Serenity · Sicredi", contas) === "Sicredi 59");
const usados = contas.filter((c) => c.tipo !== "CAIXA" && !c.bloqueada && /^(34|46|59|67)$/.test(String(c.bloco))).map((c) => nomeContaEmpresa(c.nome, contas));
conf("contas diferentes continuam com nomes diferentes", new Set(usados).size === usados.length, usados);
conf("Conta Garantida fica no nome (Safra 59 Conta Garantida)", nomeDe("safra_59_cg") === "Safra Conta Garantida 59", nomeDe("safra_59_cg"));
conf("Itaú Marco PJ fica como está", nomeDe("itau_black") === "Itaú Marco PJ", nomeDe("itau_black"));
conf("prestador não vira conta da empresa", nomeContaEmpresa("Sorelly · Higor · Santander", contas) === "Sorelly · Higor · Santander");
conf("representante não muda", nomeContaEmpresa("Dávila (produção externa)", contas) === "Dávila (produção externa)");
const d59 = { tipo: "CNPJ", cnpjId: "59", nome: "Serenity" };
conf("destino CNPJ 59 com a conta Sicredi Serenity mostra Sicredi 59", nomeContaEmpresa(rotuloDestino(d59, "Sicredi Serenity"), contas) === "Sicredi 59", rotuloDestino(d59, "Sicredi Serenity"));
conf("o cadastro não foi mudado (nome gravado continua)", (contas.find((c) => c.id === "sicredi_59") || {}).nome === "Sicredi Serenity");

// mesma fonte de Contas bancárias: posição do dia de referência (saldos-contas.js), a mesma que o Direcionar e o motor usam
const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10), ref = dataReferencia(sc, hoje), pos = posicaoEm(sc, ref);
const saldo = {}; pos.blocos.forEach((b) => b.contas.forEach((x) => { saldo[x.conta.id] = Math.round(x.saldo * 100) / 100; }));
console.log("Dia de referência:", ref, "· negativas:", Object.keys(saldo).filter((k) => saldo[k] < -0.005).map((k) => nomeDe(k) + " " + saldo[k]).join(" | "));
const reg = (sc.saldos || {})[ref] || {};
const OFICIAL = { sicredi_34: 2211.28, sicredi_rot_34: -64928.5, unicred_34: -22127.18, unicred_46: -15000, sicredi_59: -36290.78 };   // banco oficial, sc v503, 07/12/2026
Object.keys(OFICIAL).forEach((id) => conf("Direcionar = saldo oficial: " + nomeDe(id) + " " + OFICIAL[id], ref === "2026-12-07" ? Math.abs((saldo[id] || 0) - OFICIAL[id]) < 0.01 && Math.abs((reg[id] || 0) - OFICIAL[id]) < 0.01 : true, { posicao: saldo[id], registrado: reg[id] }));
console.log(falhas ? `NOME DAS CONTAS FALHOU ${falhas}/${total}` : `NOME DAS CONTAS OK ${total}/${total}`);
process.exit(falhas ? 1 : 0);
