// LOTE ISOLADO dos vínculos de numerário e referências estáveis (Marcus, 05/12/2026).
// Regularização PONTUAL, não é função da tela Numerários. Este script SÓ LÊ o banco (select) e escreve UM arquivo local, fora do Git e fora do banco:
//   C:/Sorelly/lote-vinculos/lote-vinculos-numerarios.json
// O arquivo diz, para cada vínculo: módulo, operação, id estável, valor de antes, valor de depois, evidência e versão do módulo lida. Nada é gravado em produção.
// A aplicação futura (só com ordem do Marcus) segue o padrão de scripts/cadastrar-chaves-pix.mjs: copia antes, só completa campo vazio, usa a trava de versão do servidor (gravarModulo).
// O script de aplicação NÃO foi escrito de propósito: ele nasce na ordem de publicar.
// Uso: node --env-file-if-exists=.env.local scripts/lote-vinculos-numerarios.mjs
import fs from "node:fs";
import path from "node:path";
import { consulta, pool } from "../src/server/db.js";
import { catalogoPor, propostaMadeira, propostaPXH, propostas, propostasRefs } from "../src/apps/montagem/domain/numerarios-vinculos.js";

const SAIDA = "C:/Sorelly/lote-vinculos/lote-vinculos-numerarios.json";
const ler = async (m) => { const r = (await consulta("select conteudo, versao, atualizado_em from sorelly.estado_modulo where modulo = $1", [m])).rows[0]; if (!r) throw new Error("Módulo " + m + " não encontrado."); return r; };
const [cp, sc, ff, pf, nm] = await Promise.all(["cp", "sc", "ff", "pf", "numerarios_dm"].map(ler));
const s = { cp: cp.conteudo, saldosContas: sc.conteudo.saldosContas, ff: ff.conteudo, pf: { fornecedores: (pf.conteudo.fornecedores || []).map((f) => ({ id: f.id, nome: f.nome, tipo: f.tipo, tipoNeg: f.tipoNeg })) } };
const linhas = nm.conteudo.linhas || [], cat = catalogoPor(linhas), nomeDe = (c) => (cat[c] ? cat[c].nome : "");
const destinoDe = (id) => (s.cp.destinos || []).find((d) => d.id === id) || {};
const contaDe = (id) => ((s.saldosContas && s.saldosContas.contas) || []).find((c) => c.id === id) || {};

const ops = [], retidos = [], pendentes = [], feitos = [], aguardaAprovacao = [];
propostas(s, linhas).forEach((x) => {
  if (x.estado === "feito") return feitos.push({ nome: x.nome, cod: x.cod, motivo: x.motivo });
  if (x.estado === "retida") return retidos.push({ nome: x.nome, cod: x.cod, motivo: x.motivo });
  if (x.estado !== "pronta") return pendentes.push({ nome: x.nome, cod: x.cod, motivo: x.motivo });
  if (x.tipo === "destino") ops.push({ ordem: "A", modulo: "cp", op: "destino_set", id: x.id, nome: x.nome, antes: { numerario: destinoDe(x.id).numerario || "" }, depois: { numerario: x.cod, numerarioNome: nomeDe(x.cod) }, evidencia: x.motivo });
  else ops.push({ ordem: "A", modulo: "sc", op: "conta_set", id: x.id, nome: x.nome, antes: { numerario: contaDe(x.id).numerario || "" }, depois: { numerario: x.cod, numerarioNome: nomeDe(x.cod) }, evidencia: x.motivo });
});
const mad = propostaMadeira(s, cat);
if (mad.estado === "pronta") ops.push({ ordem: "B", modulo: "cp", op: "destino_add", nome: "Madeira Cor", antes: null, depois: { nome: "Madeira Cor", tipo: "PRESTADOR", numerario: "PMC", numerarioNome: nomeDe("PMC"), fornId: mad.fornId, chaveRef: mad.chaveRef }, evidencia: mad.motivo });
else if (mad.estado === "feito") feitos.push({ nome: "Madeira Cor", cod: "PMC", motivo: mad.motivo }); else pendentes.push({ nome: "Madeira Cor", cod: "PMC", motivo: mad.motivo });
const px = propostaPXH(s, cat);
if (px.estado === "proposta") ops.push({ ordem: "C", modulo: "ff", op: "contaBanc_set", id: px.id, nome: px.nome, antes: { numerario: "" }, depois: { numerario: "PXH", numerarioNome: nomeDe("PXH") }, evidencia: px.motivo, aprovadoPor: "Marcus, 06/12/2026 (aprovou o vínculo; aplicar na produção só com ordem própria)" });
else if (px.estado === "feito") feitos.push({ nome: px.nome, cod: "PXH", motivo: px.motivo }); else pendentes.push({ nome: "PXH", cod: "PXH", motivo: px.motivo });
const refs = propostasRefs(s);
refs.filter((x) => x.estado === "pronta").forEach((x) => ops.push({ ordem: "D", modulo: "cp", op: "destino_set", id: x.id, nome: x.nome, antes: { chaveRef: destinoDe(x.id).chaveRef || "" }, depois: { chaveRef: x.chaveRef }, evidencia: x.motivo }));
const refsPend = refs.filter((x) => x.estado === "pendente").map((x) => ({ id: x.id, nome: x.nome, motivo: x.motivo }));

const lote = {
  geradoEm: new Date().toISOString(), aviso: "NADA FOI GRAVADO. Lote para aplicação futura, só com ordem do Marcus. Antes de aplicar: conferir se o valor de ANTES ainda é o atual e se a versão do módulo mudou.",
  baseVersoes: { cp: cp.versao, sc: sc.versao, ff: ff.versao, pf: pf.versao, numerariosDia: nm.conteudo.dia },
  resumo: { operacoes: ops.length, porOrdem: ops.reduce((m, o) => (m[o.ordem] = (m[o.ordem] || 0) + 1, m), {}), retidos: retidos.length, pendentes: pendentes.length + refsPend.length, jaFeitos: feitos.length, aguardaAprovacao: aguardaAprovacao.length },
  ops, retidos, pendentes, referenciasPendentes: refsPend, aguardaAprovacao, feitos };
fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
fs.writeFileSync(SAIDA, JSON.stringify(lote, null, 1));
console.log("Lote gravado em " + SAIDA + " (arquivo local, fora do Git; nenhum dado do banco foi alterado).");
console.log(JSON.stringify(lote.resumo));
ops.filter((o) => o.ordem !== "D").forEach((o) => console.log("  [" + o.ordem + "] " + o.modulo + "." + o.op + "  " + o.nome + "  ->  " + (o.depois.numerario || o.depois.chaveRef)));
retidos.forEach((r) => console.log("  RETIDO  " + r.nome + " (" + r.cod + "): " + r.motivo));
pendentes.forEach((r) => console.log("  PENDENTE  " + r.nome + " (" + r.cod + "): " + r.motivo));
aguardaAprovacao.forEach((r) => console.log("  AGUARDA APROVAÇÃO  " + r.nome + " -> " + r.depois.numerario + ": " + r.evidencia));
await pool().end();
