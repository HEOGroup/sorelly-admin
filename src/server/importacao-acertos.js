// IMPORTAÇÃO DE ACERTOS NA SIMULAÇÃO DA 3110 (29/12/2026, Marcus). Os lançamentos importados ficam SÓ neste arquivo local: fora do banco, fora do Git, e só existem com SIMULACAO_ACERTOS=1.
//   arquivo = {versao, lote:{id, arquivo, sha, aba, em, por}, ativo, linhas:[classificação de cada linha], itens:{a_AC…: registro}}
// Na leitura do módulo aci entram por cima do oficial; o que já existe no oficial vence. Desfazer = ativo:false (a tela recebe as chaves como apagadas). Apagar o arquivo volta ao oficial.
// Correção de um lançamento importado, feita na 3110, também fica aqui (gravarItens): passa pela mesma trava do lançamento manual.
import fs from "node:fs";
import path from "node:path";

export const ligado = () => String(process.env.SIMULACAO_ACERTOS || "").trim() === "1";
export const ARQ = () => process.env.IMPORTACAO_3110_ARQUIVO || "C:/Sorelly/lote-comprovantes/importacao-acertos-3110.json";
let mem = { m: -1, d: null };
export function lerImportacao() {
  if (!ligado()) return null;
  try { const m = fs.statSync(ARQ()).mtimeMs; if (m !== mem.m) mem = { m, d: JSON.parse(fs.readFileSync(ARQ(), "utf8")) }; return mem.d; } catch { return null; }
}
export function gravarImportacao(d) { const f = ARQ(); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".tmp", JSON.stringify(d)); fs.renameSync(f + ".tmp", f); mem = { m: -1, d: null }; }
export const marca = () => { const d = lerImportacao(); return d ? Math.round(mem.m) : 0; };
/** aci por cima do oficial. inteiro = a leitura trouxe o módulo todo (nada a apagar na tela). */
export function sobreporAci(conteudo, inteiro) {
  const d = lerImportacao(); if (!d || !conteudo) return conteudo;
  const o = {}; Object.keys(d.itens || {}).forEach((k) => { if (k in conteudo) return; if (d.ativo !== false) o[k] = d.itens[k]; else if (!inteiro) o[k] = null; });
  return { ...conteudo, ...o };
}
export const itemImportado = (k) => { const d = lerImportacao(); return (d && d.ativo !== false && d.itens && d.itens[k]) || null; };
export function gravarItens(novos) { const d = lerImportacao(); if (!d) return; const e = JSON.parse(JSON.stringify(d)); Object.keys(novos).forEach((k) => { if (e.itens[k]) e.itens[k] = novos[k]; }); gravarImportacao(e); }
export function alternarLote(ativo, quem) { const d = lerImportacao(); if (!d) return null; const e = JSON.parse(JSON.stringify(d)); e.ativo = !!ativo; (e.historico = e.historico || []).push({ em: new Date().toISOString(), por: quem, a: ativo ? "refez" : "desfez" }); gravarImportacao(e); return e; }
// A tela pergunta "mudou depois da versão X?" e o arquivo não tem versão: nos 5 minutos depois de uma mudança as linhas vão de novo para todas as telas abertas. Tela aberta depois lê tudo.
export const precisaMandar = () => { const m = marca(); return m > 0 && Date.now() - m < 300000; };
// Correção de um lançamento importado: a trava do lançamento manual lê o "antes" no banco; o importado não está lá, então entra aqui na mesma leitura (chave, valor).
export const comImportados = (consulta) => async (sql, params) => {
  const r = await consulta(sql, params), ks = params && Array.isArray(params[0]) ? params[0] : []; if (!ks.length || !/e\.value as valor/.test(sql)) return r;
  const tem = new Set(r.rows.map((x) => x.chave)); return { ...r, rows: r.rows.concat(ks.filter((k) => !tem.has(k) && itemImportado(k)).map((k) => ({ chave: k, valor: itemImportado(k) }))) };
};
