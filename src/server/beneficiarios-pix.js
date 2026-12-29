// BENEFICIÁRIOS PIX, lado do SERVIDOR (Marcus, 20/12/2026). O cadastro fica no módulo cp (cp.benef; formato e regras em apps/montagem/domain/beneficiarios-pix.js).
// Leitura ÚNICA para tudo que confere comprovante no servidor (robô de comprovantes e correção automática de valor): o mesmo caminho da rota /api/estado/cp,
// com as decisões locais da 3110 por cima (decisoes-3110.js) e os ajustes de cadastro da 3110 (cadastro-3110.js). Só lê: nunca grava.
import { consulta } from "@/server/db";
import { sobrepor } from "@/server/decisoes-3110";
import { comCadastro } from "@/server/cadastro-3110";
import { opcoesConferir } from "@/apps/montagem/domain/beneficiarios-pix";

/** módulo cp como a tela o recebe (oficial + sobreposições da simulação) */
export async function cpDoServidor() {
  const r = await consulta("select conteudo from sorelly.estado_modulo where modulo = 'cp'");
  const oficial = (r.rows[0] && r.rows[0].conteudo) || {};
  return comCadastro("cp", sobrepor("cp", oficial), true) || {};
}
/** contas Pix da empresa (módulo px): a chave CPF ou CNPJ delas identifica a conta quando a pessoa tem PF e PJ no mesmo banco (29/12/2026) */
async function pxDoServidor() {
  const r = await consulta("select conteudo from sorelly.estado_modulo where modulo = 'px'");
  return sobrepor("px", (r.rows[0] && r.rows[0].conteudo) || {}) || {};
}
/** {benef, destinos} para domain/comprovante-conferir.conferir(adm, leitura, grupo, vistos, opc) */
export async function opcoesConferirDoServidor() { return opcoesConferir(await cpDoServidor(), await pxDoServidor().catch(() => null)); }
