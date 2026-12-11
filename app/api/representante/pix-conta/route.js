export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// CHAVE PIX DA CONTA DIRECIONADA (30/11/2026, P0): GET /api/representante/pix-conta?kit=<kitId>&pid=<pid>
//   -> {aguardando, contas:[{rotulo, valor, chave, tipo, empresa, numerario, banco, semChave?, naoAchou?}]}
// Só a representante DONA do kit (mesmos kits dos pedidos de conta, rep-pag.js) e só depois que o Financeiro definiu e enviou a conta. Só leitura; nenhuma chave de reserva (src/server/rep-pix-conta.js).
import { consulta } from "@/server/db";
import { comCadastro } from "@/server/cadastro-3110";
import { erro, json, rota } from "@/server/http";
import { codigosDe } from "@/server/rep-codigos";
import { kitsDaRep } from "@/server/rep-pag";
import { contasPixDaLinha, estadoDosModulos } from "@/server/rep-pix-conta";

const ID = /^[A-Za-z0-9_-]{1,64}$/;
// 30/11/2026 (auditoria): lê SEMPRE os cinco cadastros, para a chave sair igual à do Financeiro (antes, ff e pf só entravam quando a primeira leitura falhava, e a resposta podia mudar).
// De ff e pf vêm só as listas que a leitura da chave usa (pf inteiro tem 4 MB de lançamentos).
const ler = async () => {
  const r = await consulta("select modulo, case when modulo = 'ff' then jsonb_build_object('prest', conteudo->'prest', 'contasBanc', conteudo->'contasBanc') when modulo = 'pf' then jsonb_build_object('fornecedores', conteudo->'fornecedores', 'pedidos', conteudo->'pedidos') else conteudo end as conteudo from sorelly.estado_modulo where modulo = any($1::text[])", [["sc", "px", "cp", "ff", "pf"]]);
  const o = {}; r.rows.forEach((x) => { o[x.modulo] = comCadastro(x.modulo, x.conteudo || {}, true); }); return o;   // 3110 (11/12/2026): os ajustes de cadastro da simulação valem também para a chave que a representante vê (cadastro-3110.js; na 3000 não faz nada)
};

export const GET = rota(async (req, { eu, url }) => {
  const kit = String(url.searchParams.get("kit") || ""), pid = String(url.searchParams.get("pid") || "");
  if (!ID.test(kit) || !ID.test(pid)) return erro("Diga o kit e o pagamento (?kit=...&pid=...).", 400);
  if (!eu.repCod) return erro("Esta rota é da conta de representante.", 403);
  const kits = await kitsDaRep(codigosDe(eu));
  if (!kits[kit]) return erro("Este kit não é seu.", 403);
  const r = await consulta("select conteudo->$1::text as v from sorelly.estado_modulo where modulo = 'pag'", ["lf_LFR_P" + kit]);
  const lf = r.rows[0] && r.rows[0].v, linha = lf && (lf.linhas || []).find((l) => l && l.pid === pid);
  if (!linha) return json({ aguardando: true, contas: [] });
  return json(contasPixDaLinha(linha, estadoDosModulos(await ler())));
});
