export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// LISTAGENS PARA A SIMULAÇÃO DE KITS (19/12/2026, Marcus). SÓ LEITURA do cadastro, só Diretoria: lê as mesmas listagens e kits da tela Listagens (módulo rpo).
//   GET /api/motor-kits/listagens            -> {listagens:[{id, rep, repCod, data, horario, destino, fechada, n, impressa}]} (abertas e das últimas 8 semanas, mais novas primeiro)
//   GET /api/motor-kits/listagens?id=L123    -> {listagem, revendedoras:[{ordem, cod, nome, valor, folha}], valores:{cod:valor}} na ordem da listagem, COMPLETA (sem paginação da tela)
//   POST {id, impressa:boolean}              -> grava a marca Impressa (só a pessoa marca; gerar PDF não marca)
//   POST {id, cod, valor:number|null}        -> grava (ou apaga, com null) o "Valor para montar" escolhido para ESTE item da listagem. Não muda o kit nem o motor.
// Onde guarda (20/12/2026): na 3110 (SIMULACAO_ACERTOS=1) o banco desfaz tudo, então a marca e os valores ficam num arquivo local fora do Git (como o decisoes-3110.js); na 3000 vão para o banco.
import { erro, json, rota } from "@/server/http";
import fs from "node:fs";
import path from "node:path";
import { consulta } from "@/server/db";
import { lerPrefixos } from "@/server/estado-itens";
import { montarKits, montarListagens } from "@/apps/montagem/domain/app-rep";

const SIM = () => String(process.env.SIMULACAO_ACERTOS || "").trim() === "1";
const ARQ = () => process.env.LISTAGENS_3110_ARQUIVO || "C:/Sorelly/lote-comprovantes/listagens-3110.json";
const lerSim = () => { try { const d = JSON.parse(fs.readFileSync(ARQ(), "utf8")); return { impressas: d.impressas || {}, valores: d.valores || {} }; } catch (x) { return { impressas: {}, valores: {} }; } };
const gravarSim = (d) => { const f = ARQ(); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".tmp", JSON.stringify(d)); fs.renameSync(f + ".tmp", f); };

// Marca IMPRESSA: uma linha por listagem em sorelly.listagem_impressa. Valor para montar: uma linha por listagem e revendedora em sorelly.listagem_valor.
let tabela = null;
const garantir = () => (tabela = tabela || consulta("CREATE TABLE IF NOT EXISTS sorelly.listagem_impressa (listagem_id text PRIMARY KEY, impressa boolean NOT NULL DEFAULT true, por text, em timestamptz NOT NULL DEFAULT now())").then(() => consulta("CREATE TABLE IF NOT EXISTS sorelly.listagem_valor (listagem_id text NOT NULL, cod text NOT NULL, valor numeric NOT NULL, por text, em timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (listagem_id, cod))")).catch((x) => { tabela = null; throw x; })); // performance-ok: CREATE IF NOT EXISTS uma vez por processo, so cria as 2 tabelas da listagem; migracao equivalente em banco/migracoes
const impressas = async () => { if (SIM()) return new Set(Object.keys(lerSim().impressas).filter((k) => lerSim().impressas[k])); await garantir(); return new Set((await consulta("select listagem_id from sorelly.listagem_impressa where impressa")).rows.map((r) => r.listagem_id)); };
const valoresDe = async (id) => { if (SIM()) return lerSim().valores[id] || {}; await garantir(); return Object.fromEntries((await consulta("select cod, valor from sorelly.listagem_valor where listagem_id = $1", [id])).rows.map((r) => [r.cod, Number(r.valor)])); };

// PROGRAMAÇÃO DO DIA (20/12/2026, Marcus: "somente essas, do dia 21"): se existir dados/motor-kits/programacao-dia.local.json (feito da Relação de atividades, acertos agendados, da DevMaster), o seletor mostra SÓ essas listagens. Apagar o arquivo volta às listagens do cadastro. Nada é apagado do sistema.
// Cada revendedora pode trazer "folha" (venda informada na folha "Acertos de Condicionais"): só aparece se vier no arquivo; nenhuma outra fonte do sistema tem esse número.
const programacao = () => { try { const j = JSON.parse(fs.readFileSync(path.join(process.cwd(), "dados", "motor-kits", "programacao-dia.local.json"), "utf8")); return j && Array.isArray(j.listagens) ? j : null; } catch (x) { return null; } };
const idProg = (data, i) => "P" + data.replace(/-/g, "") + "-" + String(i + 1).padStart(2, "0");
const resumo = (l, n) => ({ id: l.id, rep: l.rep || "", repCod: l.repCod || "", data: String(l.data || "").slice(0, 10), horario: l.horario || "", destino: l.destino || "", fechada: !!l.fechada, n, impressa: false });

export const GET = rota(async (req, { url }) => {
  const prog = programacao();
  if (prog) {
    const feitas = await impressas(), id = url.searchParams.get("id"), lista = prog.listagens.map((l, i) => ({ id: idProg(prog.data, i), rep: l.rep, repCod: "", data: prog.data, horario: l.horario, destino: "", fechada: false, n: l.revendedoras.length, impressa: feitas.has(idProg(prog.data, i)) }));
    if (!id) return json({ listagens: lista });
    const i = lista.findIndex((x) => x.id === id); if (i < 0) return erro("Não achei esta listagem.", 404);
    // valor do kit: o da listagem já lançada no cadastro para a mesma revendedora no mesmo dia; sem ele, 0 (o motor calcula)
    const rpo = await lerPrefixos("rpo", ["l_", "lx_", "k_", "kx_", "ke_"]), ls = montarListagens(rpo).filter((l) => String(l.data).slice(0, 10) === prog.data).map((l) => l.id), valor = new Map(), tipo = new Map();
    montarKits(rpo).filter((k) => ls.includes(k.lid) && !k._apagado).forEach((k) => { const c = String(k.codRev).replace(/\D/g, "").padStart(6, "0"); valor.set(c, Number(k.valor) || Number(k.valorReal) || 0); if (k.tipoKit) tipo.set(c, String(k.tipoKit)); });
    return json({ listagem: lista[i], valores: await valoresDe(id), revendedoras: prog.listagens[i].revendedoras.map((r, j) => ({ ordem: j + 1, cod: r.cod, nome: r.nome, valor: valor.get(r.cod) || 0, folha: Number(r.folha) > 0 ? Number(r.folha) : null, tipo: r.tipo || tipo.get(r.cod) || null })) });
  }
  const feitas = await impressas(), rpo = await lerPrefixos("rpo", ["l_", "lx_", "k_", "kx_", "ke_"]), listagens = montarListagens(rpo), kits = montarKits(rpo), id = url.searchParams.get("id");
  const kitsDe = (lid) => kits.filter((k) => k.lid === lid && !k._apagado && String(k.codRev || "").replace(/\D/g, ""));
  if (id) {
    const l = listagens.find((x) => x.id === id); if (!l) return erro("Não achei esta listagem.", 404);
    const ks = kitsDe(id).slice().sort((a, b) => (Number(a.ordem) || 0) - (Number(b.ordem) || 0));
    return json({ listagem: { ...resumo(l, ks.length), impressa: feitas.has(id) }, valores: await valoresDe(id), revendedoras: ks.map((k, i) => ({ ordem: Number(k.ordem) || i + 1, cod: String(k.codRev).replace(/\D/g, "").padStart(6, "0"), nome: String(k.rev || ""), valor: Number(k.valor) || Number(k.valorReal) || 0, folha: null, tipo: k.tipoKit || null })) });
  }
  const corte = new Date(Date.now() - 56 * 864e5).toISOString().slice(0, 10), n = new Map(); kits.forEach((k) => { if (!k._apagado && k.lid) n.set(k.lid, (n.get(k.lid) || 0) + 1); });
  return json({ listagens: listagens.filter((l) => n.get(l.id) && (!l.fechada || String(l.data).slice(0, 10) >= corte)).map((l) => ({ ...resumo(l, n.get(l.id)), impressa: feitas.has(l.id) })).sort((a, b) => (a.data + a.horario < b.data + b.horario ? 1 : -1)).slice(0, 200) });
}, { diretoria: true });

export const POST = rota(async (req, { eu }) => {
  const b = await req.json().catch(() => null), id = b && String(b.id || ""), por = String((eu && (eu.nome || eu.pessoaId || eu.email)) || "").slice(0, 80);
  if (!/^[LP][A-Za-z0-9-]{3,40}$/.test(id)) return erro("Pedido inválido.", 400);
  if (typeof b.impressa === "boolean") {
    if (SIM()) { const d = lerSim(); if (b.impressa) d.impressas[id] = true; else delete d.impressas[id]; gravarSim(d); return json({ id, impressa: b.impressa }); }
    await garantir();
    await consulta("insert into sorelly.listagem_impressa (listagem_id, impressa, por, em) values ($1, $2, $3, now()) on conflict (listagem_id) do update set impressa = $2, por = $3, em = now()", [id, b.impressa, por]);
    return json({ id, impressa: b.impressa });
  }
  const cod = String(b.cod || "");
  if (!/^\d{4,8}$/.test(cod) || !(b.valor === null || (typeof b.valor === "number" && b.valor > 0 && b.valor <= 25000))) return erro("Pedido inválido.", 400);
  if (SIM()) { const d = lerSim(), v = d.valores[id] || (d.valores[id] = {}); if (b.valor === null) delete v[cod]; else v[cod] = b.valor; gravarSim(d); return json({ id, cod, valor: b.valor }); }
  await garantir();
  if (b.valor === null) await consulta("delete from sorelly.listagem_valor where listagem_id = $1 and cod = $2", [id, cod]);
  else await consulta("insert into sorelly.listagem_valor (listagem_id, cod, valor, por, em) values ($1, $2, $3, $4, now()) on conflict (listagem_id, cod) do update set valor = $3, por = $4, em = now()", [id, cod, b.valor, por]);
  return json({ id, cod, valor: b.valor });
}, { diretoria: true });
