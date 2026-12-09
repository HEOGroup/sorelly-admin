export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;   // 09/12/2026: com as consultas aos dados a resposta pode levar mais de um minuto
// Coroinha, o ajudante do sistema (01/12/2026; 09/12/2026: consulta os dados e lê prints).
// POST {pergunta, imagens:["data:image/jpeg;base64,..."], historico:[{papel:"eu"|"coroinha", texto, imagens?}], contexto:{setor, tela, telas[], setores[], pagina:{...}}}
// contexto.todas (09/12/2026): caminhos de todas as telas que a pessoa pode abrir, para o "mostrar onde clicar".
// Resposta: texto puro, chegando aos poucos (stream); entre \u0001 e \u0002 vem o aviso "Consultando ..." para a tela; entre \u0003 e \u0004, o guia {passos:[{tela?, alvo?, dica}]}. Erro: JSON {erro}.
// As consultas usam o login de quem pergunta (mesma permissão das telas). Regras: src/server/coroinha.js e src/server/coroinha-ferramentas.js.
import { corpo, erro, invalido, rota } from "@/server/http";
import { dentroDoLimite, montarContexto, montarMensagens, perguntarAoGpt } from "@/server/coroinha";

export const POST = rota(async (req, { eu, url }) => {
  const b = await corpo(req, 4 * 1024 * 1024);   // prints já chegam reduzidos pela tela (cerca de 300 KB cada)
  const pergunta = typeof b.pergunta === "string" ? b.pergunta.trim() : "";
  const imagens = Array.isArray(b.imagens) ? b.imagens.slice(0, 4) : [];
  if (!pergunta && !imagens.length) throw invalido("pergunta");
  if (!dentroDoLimite(eu.id)) return erro("Você já fez muitas perguntas nesta hora. Tente de novo daqui a pouco.", 429);
  const nome = String(eu.nome || "").trim().split(/ +/)[0];
  const ctx = { eu, origem: url.origin, autorizacao: req.headers.get("authorization") || "" };
  const fluxo = await perguntarAoGpt(montarMensagens(b.historico, pergunta, montarContexto(b.contexto || {}, nome), imagens), ctx);
  return new Response(fluxo, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
});
