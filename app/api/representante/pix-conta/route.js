export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// CHAVE PIX DA CONTA DIRECIONADA (30/11/2026, P0): GET /api/representante/pix-conta?kit=<kitId>&pid=<pid>
//   -> {aguardando, contas:[{rotulo, valor, chave, tipo, empresa, numerario, banco, semChave?, naoAchou?}]}
// Só a representante DONA do kit (mesmos kits dos pedidos de conta, rep-pag.js) e só depois que o Financeiro definiu e enviou a conta. Só leitura; nenhuma chave de reserva (src/server/rep-pix-conta.js).
import { consulta } from "@/server/db";
import { erro, json, rota } from "@/server/http";
import { codigosDe } from "@/server/rep-codigos";
import { kitsDaRep } from "@/server/rep-pag";
import { contasPixDaLinha } from "@/server/rep-pix-conta";

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const MODULOS = ["sc", "px", "cp"], MAIS = ["ff", "pf"];   // ff e pf só se o cadastro básico não achar (destino de prestador da família, fornecedor)
const ler = async (mods) => {
  const r = await consulta("select modulo, conteudo from sorelly.estado_modulo where modulo = any($1::text[])", [mods]);
  const o = {}; r.rows.forEach((x) => { o[x.modulo] = x.conteudo || {}; }); return o;
};
const estadoDe = (m) => ({ saldosContas: m.sc || {}, px: m.px || {}, cp: m.cp || {}, ff: m.ff || {}, pf: m.pf || {} });

export const GET = rota(async (req, { eu, url }) => {
  const kit = String(url.searchParams.get("kit") || ""), pid = String(url.searchParams.get("pid") || "");
  if (!ID.test(kit) || !ID.test(pid)) return erro("Diga o kit e o pagamento (?kit=...&pid=...).", 400);
  if (!eu.repCod) return erro("Esta rota é da conta de representante.", 403);
  const kits = await kitsDaRep(codigosDe(eu));
  if (!kits[kit]) return erro("Este kit não é seu.", 403);
  const r = await consulta("select conteudo->$1::text as v from sorelly.estado_modulo where modulo = 'pag'", ["lf_LFR_P" + kit]);
  const lf = r.rows[0] && r.rows[0].v, linha = lf && (lf.linhas || []).find((l) => l && l.pid === pid);
  if (!linha) return json({ aguardando: true, contas: [] });
  let res = contasPixDaLinha(linha, estadoDe(await ler(MODULOS)));
  if (res.contas.some((c) => c.naoAchou || c.semChave)) res = contasPixDaLinha(linha, estadoDe(await ler(MODULOS.concat(MAIS))));
  return json(res);
});
