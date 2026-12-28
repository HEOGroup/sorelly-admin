export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Sincroniza o chat: devolve as conversas da pessoa e as mensagens novas desde o número de ordem (desde) que a tela já viu.
// 30/11/2026: cada mensagem vem pelo PRÓPRIO seq (> desde). Mudança só na conversa (arquivar, atendente, nome...) muda o seq da conversa e manda só a conversa,
// não reenvia mais todas as mensagens dela (antes: até 3.000 mensagens a cada arquivar). Quem entrou agora numa conversa antiga pede o histórico à parte (?conv=).
// A tela não guarda o chat no navegador: abre com desde=0 e a resposta vem em partes (mais=true) quando passa do limite de linhas ou de tamanho.
//   GET /api/chat/sync?desde=123            → { seq, cid, convs: [dados], msgs: [{conv, dados}], mais? }
//   GET /api/chat/sync?conv=ID&ate=123      → { conv, msgs: [dados] }  (mensagens da conversa com seq <= ate; só para membro)
// membros @> array[cid] (e não cid = any(membros)): usa o índice GIN de chat_conv.membros.
import { erro, json, rota } from "@/server/http";
import { consulta } from "@/server/db";
import { contatoDaConta, idValido } from "@/server/chat";

const LIMITE_LINHAS = 3000;
const LIMITE_BYTES = 2500000;   // a Vercel recusa resposta acima de 4,5 MB; mensagem com foto traz a miniatura (10 a 20 KB)

// corta a lista (em ordem) quando a soma do tamanho passa do limite; sempre leva pelo menos uma
function cortar(linhas) {
  let soma = 0;
  for (let i = 0; i < linhas.length; i++) {
    soma += Number(linhas[i].tam) || 0;
    if (soma > LIMITE_BYTES && i > 0) return { linhas: linhas.slice(0, i), cortou: true };
  }
  return { linhas, cortou: false };
}

async function historico(cid, url) {
  const conv = url.searchParams.get("conv");
  const ate = Math.max(0, Number(url.searchParams.get("ate")) || 0);
  if (!idValido(conv)) return erro("Conversa inválida.", 400);
  const membro = (await consulta("select 1 from sorelly.chat_conv where id = $1 and membros @> array[$2::text]", [conv, cid])).rowCount;
  if (!membro) return erro("Você não é membro desta conversa.", 403);
  // as mais novas primeiro (até o limite) e devolve em ordem de tempo: grupo antigo com muitas fotos não estoura a resposta
  const r = (await consulta(
    `select dados, octet_length(dados::text) as tam from sorelly.chat_msg
      where conv = $1 and seq <= $2 order by t desc limit $3`, [conv, ate, LIMITE_LINHAS])).rows;
  const c = cortar(r);
  return json({ conv, msgs: c.linhas.reverse().map((m) => m.dados) });
}

export const GET = rota(async (req, { eu, url }) => {
  const cid = contatoDaConta(eu);
  if (!cid) return json({ seq: 0, convs: [], msgs: [], semContato: true });
  if (url.searchParams.has("conv")) return historico(cid, url);
  const desde = Math.max(0, Number(url.searchParams.get("desde")) || 0);
  const convs = (await consulta("select id, dados, seq from sorelly.chat_conv where membros @> array[$1::text] and seq > $2 order by seq", [cid, desde])).rows;
  const linhas = (await consulta(
    `select m.conv, m.dados, m.seq, octet_length(m.dados::text) as tam from sorelly.chat_msg m
      where m.seq > $2 and m.conv in (select id from sorelly.chat_conv where membros @> array[$1::text])
      order by m.seq limit $3`, [cid, desde, LIMITE_LINHAS])).rows;
  const c = cortar(linhas), msgs = c.linhas;
  const mais = c.cortou || linhas.length >= LIMITE_LINHAS;
  // em partes: o seq para na última mensagem entregue (a próxima busca continua dali); antes o seq das conversas podia pular mensagens que não vieram
  const seq = mais && msgs.length ? Number(msgs[msgs.length - 1].seq) : Math.max(desde, ...convs.map((x) => Number(x.seq)), ...msgs.map((m) => Number(m.seq)));
  const corpo = { seq, cid, convs: convs.map((x) => x.dados), msgs: msgs.map((m) => ({ conv: m.conv, dados: m.dados })) };
  if (mais) corpo.mais = true;
  // na carga inicial: nome das contas ligadas ao chat (a tela usa para quem não está na lista de pessoas; antes aparecia "Contato"), 28/12/2026
  if (desde === 0) corpo.contas = (await consulta("select cid, nome, grupo from sorelly.conta where status = 'ativo' and cid is not null and nome is not null")).rows;
  return json(corpo);
});
