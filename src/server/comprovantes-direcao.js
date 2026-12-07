// COMPROVANTES PELA DIREÇÃO, lado do SERVIDOR (Marcus, 07/12/2026). Regras em apps/montagem/domain/comprovantes-direcao.js (a mesma peça da tela).
// Só a conta do Marcus (pessoaId 16, conferido aqui). Adiciona, substitui, retira ou marca revisado; nunca muda valor, conta, confirmação ou baixa.
// Gravação comum de tela não mexe no histórico nem em parte já tratada pela direção: ver protegerComprovantes em gravarModulo.
import { consulta } from "@/server/db";
import { gravarModulo } from "@/server/estado-modulo";
import { overlayDe } from "@/server/decisoes-3110";
import { ehMarcus, NOME_MARCUS } from "@/apps/montagem/domain/correcao-valor";
import { aplicarComprovante } from "@/apps/montagem/domain/comprovantes-direcao";

const falha = (msg, statusCode) => Object.assign(new Error(msg), { statusCode });
const URL_OK = /^(data:(image\/(jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+|\/api\/arquivo\/ar_[a-f0-9]{32}\.(jpg|png|webp|gif|pdf))$/;

async function lerLanc(key) {
  const ov = overlayDe("pag"); if (key in ov) return ov[key] || null;
  const r = await consulta("select conteudo->$1 as v from sorelly.estado_modulo where modulo = 'pag'", [key]);
  return (r.rows[0] && r.rows[0].v) || null;
}

export async function alterarComprovante(eu, b) {
  if (!ehMarcus(eu)) throw falha("Só a conta do Marcus Hess altera comprovantes por aqui.", 403);
  const id = String((b && b.lfId) || ""); if (!/^[A-Za-z0-9_-]{2,60}$/.test(id)) throw falha("Lançamento inválido.", 400);
  const comp = b && b.comp ? { nome: String(b.comp.nome || "Comprovante"), url: String(b.comp.url || "") } : null;
  if (comp && !URL_OK.test(comp.url)) throw falha("Arquivo inválido: use foto (JPG, PNG, WEBP) ou PDF.", 400);
  const key = "lf_" + id, lf = await lerLanc(key); if (!lf) throw falha("Lançamento não encontrado.", 404);
  const i = Number(b.i), j = Number(b.j), p0 = lf.linhas && lf.linhas[i] && (lf.linhas[i].partes || [])[j];
  const marca = (p) => JSON.stringify([p && p.comprovante, p && p.extras, ((p && p.compHist) || []).length]);
  const antes = marca(p0);
  const r = aplicarComprovante(lf, { i, j, acao: b.acao, alvo: b.alvo, comp, motivo: b.motivo, por: NOME_MARCUS, ts: Date.now() });
  if (!r.ok) throw falha(r.erro, 422);
  // alteração concorrente: se a parte mudou entre a leitura e a gravação, nada é gravado
  const ajustar = (guardado, novo) => { const g = guardado[key], pg = g && g.linhas && g.linhas[i] && (g.linhas[i].partes || [])[j]; if (marca(pg) !== antes) throw falha("O pagamento mudou enquanto a alteração era feita. Atualize a tela e tente de novo.", 409); return novo; };
  const saida = { comprovanteServidor: true };
  await gravarModulo("pag", { [key]: r.lf }, "chaves", String(eu.id), ajustar, saida);
  const final = (saida.devolver && saida.devolver[key]) || r.lf;   // arquivo novo vira link /api/arquivo ao gravar
  return { ok: true, revisar: r.revisar, itens: { [key]: final } };
}
