// VIGIA DAS LISTAS FINANCEIRAS (23/12/2026). SÓ LEITURA. Diz, sem investigação manual, se algum lançamento sumiu sem ninguém excluir e quantas gravações foram recusadas.
// Mostra só números, campos e motivos: nenhum nome, valor, chave Pix ou CPF.
// Uso: node --no-warnings --env-file=.env.local --import ./scripts/lib/alias-src.mjs scripts/vigiar-listas.mjs [dias, padrão 2]
// Saída 0 = nada sumiu; 1 = há item para conferir.
import { LISTAS, aplicarLista } from "../src/apps/montagem/lib/lista-segura.js"; import { aplicar, juntarSemApagar } from "../src/apps/montagem/lib/estado-patch.js";
const DE_TELA = /^[0-9a-f]{8}-[0-9a-f]{4}-/;   // gravação de tela: quem gravou é o código da conta
const QUAL = ["fornId", "origemPix", "revendedora", "rev", "nome", "numero", "valor", "total", "data", "personaId", "prestId"], automatico = (x) => !!(x.ajusteChave || x.auto);
const parecido = (a, b, max) => (a.uid && b.uid ? a.uid === b.uid : (a.origemPix && a.origemPix === b.origemPix) || QUAL.filter((f) => JSON.stringify(a[f] ?? null) !== JSON.stringify(b[f] ?? null)).length <= max);
// refaz o histórico a partir da cópia diária e aponta o item que saiu da lista sem pedido de exclusão e que hoje não existe com número nenhum. Pura, para teste.
export function conferir(modulo, copia, log, trilha, atual) {
  const saiu = [], inteira = [], manutencao = [], motivos = {}; let recusas = 0, parciais = 0;
  for (const l of trilha) { if (l.tipo === "recusada") recusas++; if (l.tipo === "parcial") parciais++; (l.dados.motivos || []).forEach((m) => { motivos[m] = (motivos[m] || 0) + 1; }); }
  for (const k of LISTAS[modulo]) {
    const pedidas = new Set();   // já excluído de propósito; uma tela atrasada tentou trazer de volta e o servidor não deixou
    let est = copia.conteudo[k] || []; const passo = (nova, tirados, versao) => {
      const usados = new Set(), porId = new Map(); nova.forEach((y, i) => { if (!porId.has(y.id)) porId.set(y.id, []); porId.get(y.id).push(i); }); const restam = tirados.slice(), mesmos = new Set(nova);
      est.forEach((x) => { if (mesmos.has(x) || automatico(x)) return; const i = (porId.get(x.id) || []).find((q) => !usados.has(q) && !mesmos.has(x) && parecido(x, nova[q], 2)); if (i !== undefined) { usados.add(i); return; }
        if (versao === "agora" && pedidas.has(x.id)) return; const r = restam.indexOf(x.id); if (r >= 0) { restam.splice(r, 1); return; } saiu.push({ lista: k, numero: x.id, versao, x }); }); est = nova; tirados.forEach((id) => pedidas.add(id)); };
    for (const l of log) { const op = l.dados && l.dados[k]; if (op === undefined || op === null) continue; const patch = l.tipo === "patch"; if (patch && "$set" in op) inteira.push({ versao: l.versao, lista: k });
      if (!patch && Array.isArray(op) && !DE_TELA.test(String(l.por))) { const fica = new Set(op.map((x) => x.id)), sai = est.filter((x) => !fica.has(x.id)).map((x) => x.id); if (sai.length) manutencao.push({ versao: l.versao, lista: k, quantidade: sai.length }); passo(op, sai, l.versao); continue; }   // correção do servidor ou de manutenção, com nome: a lista gravada é a que vale
      passo(!patch ? juntarSemApagar(est, op) : op.$a && op.$a.s ? aplicarLista(est, op).lista : aplicar(est, op), (patch && op.$a && op.$a.r) || [], l.versao); }
    passo(atual[k] || [], trilha.flatMap((l) => (((l.dados.afetados || {})[k] || {}).tirados || []).map((z) => z.id)), "agora");
    const livres = (atual[k] || []).slice(); for (let i = saiu.length - 1; i >= 0; i--) { if (saiu[i].lista !== k) continue; const q = livres.findIndex((y) => parecido(saiu[i].x, y, 1)); if (q >= 0) saiu.splice(i, 1); }
  }
  const vistos = new Set(), unicos = saiu.filter((s) => { const c = s.lista + QUAL.map((f) => s.x[f]).join("|"); if (vistos.has(c)) return false; vistos.add(c); return true; });
  return { saiu: unicos, inteira, manutencao, recusas, parciais, motivos };
}
if (process.argv[1] && /vigiar-listas\.mjs$/.test(process.argv[1])) {
  delete process.env.SIMULACAO_ACERTOS; const { consulta } = await import("@/server/db.js"), dias = Number(process.argv[2]) || 2; let ruim = 0;
  for (const m of Object.keys(LISTAS)) {
    const cp = (await consulta("select versao, conteudo, dia::text from sorelly.estado_modulo_copia where modulo = $1 and dia <= (now() at time zone 'America/Sao_Paulo')::date - $2::int order by dia desc limit 1", [m, dias - 1])).rows[0], at = (await consulta("select versao, conteudo from sorelly.estado_modulo where modulo = $1", [m])).rows[0];
    if (!cp || !at) { console.log(m + ": sem cópia diária para comparar"); continue; }
    const log = (await consulta("select versao, tipo, dados, por from sorelly.estado_modulo_log where modulo = $1 and versao > $2 and versao <= $3 order by id", [m, cp.versao, at.versao])).rows, tr = (await consulta("select versao, tipo, dados from sorelly.estado_modulo_log where modulo = $1 and versao >= $2 order by id", [m + ":auditoria", cp.versao])).rows;
    const r = conferir(m, cp, log, tr.filter((l) => l.tipo === "recusada" || l.versao > cp.versao), at.conteudo); ruim += r.saiu.length;
    console.log((m === "pf" ? "Negociações" : "Família") + " · da cópia de " + cp.dia + " (versão " + cp.versao + ") até a versão " + at.versao + "\n  sumiram sem exclusão: " + r.saiu.length + (r.saiu.length ? "\n    " + r.saiu.slice(0, 40).map((s) => s.lista + " " + s.numero + " (versão " + s.versao + ")").join(", ") : "") + "\n  listas gravadas inteiras: " + r.inteira.length + (r.inteira.length ? " (última na versão " + r.inteira[r.inteira.length - 1].versao + ")" : "") + "\n  retirados por correção com nome: " + r.manutencao.reduce((s, x) => s + x.quantidade, 0) + "\n  gravações recusadas: " + r.recusas + " · em parte: " + r.parciais + (Object.keys(r.motivos).length ? "\n  motivos: " + JSON.stringify(r.motivos) : ""));
  }
  process.exit(ruim ? 1 : 0);
}
