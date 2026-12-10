// KIT EMITIDO NA DEVMASTER = KIT FEITO (07/12/2026, regra da direção, Marcus). A regra é pura e fica em domain/kit-emitido.js (teste: scripts/testar-kit-emitido.mjs).
// Conciliação POR REVENDEDORA, não pela data da listagem (regra em domain/kit-emitido.js, analisarKit): lê o histórico de JANELA_EMISSAO_DIAS para achar a anterior.
// Fluxo: lê as Listagens guardadas (módulo lst) → kits a fazer de 30 dias atrás até hoje + 3, com código da revendedora → UMA consulta à DevMaster (dmafi, só leitura,
// por lote de 100 códigos, só condicionais emitidas a partir do ciclo mais antigo) → condicional nova acima de R$ 5.000,00 → marca `emitidoDm` no kit (status e quantidades ficam).
// A marca é gravada DENTRO da gravação travada do módulo (lê o guardado na hora: nenhuma tela é sobrescrita) e só em kit ainda sem marca: nada duplica.
// DevMaster fora do ar: devolve {ok:false} e nada muda (não marca feito nem pendente). Resultado guardado por 60 s: várias montadoras abrindo a tela = uma consulta.
// Nunca grava na DevMaster.
import { consulta } from "@/server/db";
import { todasAsPaginas } from "@/server/devmaster2";
import { gravarModulo } from "@/server/estado-modulo";
import { JANELA_EMISSAO_DIAS, auditarKits, kitsParaConferir, kitsSoParaVer, marcarEmitidos, situacoesDaFila } from "../apps/montagem/domain/kit-emitido.js";
import { hojeBrasil, maisDias } from "../apps/montagem/domain/listagem-regras.js";

const TTL = 60 * 1000;
const G = globalThis;
const CAMPOS = ["afi_codigo", "afi_cliente", "afi_status", "afi_data", "afi_valormerc", "afi_qtditens", "afi_xreposicao"];

async function lerLst() {
  const r = await consulta("select conteudo->'listagens' as listagens, conteudo->'kits' as kits from sorelly.estado_modulo where modulo = 'lst'");
  return { listagens: (r.rows[0] && r.rows[0].listagens) || [], kits: (r.rows[0] && r.rows[0].kits) || [] };
}

// AUDITORIA só leitura (07/12/2026): todos os kits das listagens de `de` até `ate`, com a situação real pela DevMaster. Nunca grava.
export async function auditarKitsEmitidos({ de, ate }) {
  const conteudo = await lerLst();
  const ls = new Set(conteudo.listagens.filter((l) => l && String(l.data || "").slice(0, 10) >= de && String(l.data || "").slice(0, 10) <= ate).map((l) => l.id));
  const clientes = [...new Set(conteudo.kits.filter((k) => k && ls.has(k.lid) && String(k.codRev || "").trim()).map((k) => String(k.codRev).trim()))];
  let conds = [];
  if (clientes.length) {
    try { conds = await condicionaisDe(clientes, maisDias(de, -JANELA_EMISSAO_DIAS)); }
    catch (e) { console.warn("[kits emitidos] auditoria, DevMaster: " + (e && e.message)); return { ok: false, erro: "DevMaster fora do ar agora: NÃO VERIFICADO." }; }
  }
  return { ok: true, de, ate, lidoEm: Date.now(), linhas: auditarKits(conteudo, de, ate, conds) };
}

async function condicionaisDe(clientes, desde) {
  let tudo = [];
  for (let i = 0; i < clientes.length; i += 100) {
    const lote = clientes.slice(i, i + 100);
    tudo = tudo.concat(await todasAsPaginas("dmafi", { filtro: { afi_cliente: { in: lote }, afi_data: { gte: desde + "T00:00:00" } }, campos: CAMPOS }, 10));
  }
  return tudo;
}

// {ok, hoje, lidoEm, conferidos, situacoes:{kitId:{s, n, e}}, achados:{kitId:{numero, emissao, valor, pecas}}, marcados, ambiguos} | {ok:false, erro}
// situacoes = a SITUAÇÃO OFICIAL (situacoesDaFila): a mesma para a tela da montadora e para as Listagens do Admin. Sem valor em dinheiro.
export async function conferirKitsEmitidos({ forcar = false } = {}) {
  const hoje = hojeBrasil();
  const c = G.__kitsEmitidos;
  if (!forcar && c && c.hoje === hoje && Date.now() - c.lidoEm < TTL) return c;
  const conteudo = await lerLst();
  // 09/12/2026: kits já separados/bipados entram só na LEITURA da DevMaster (coluna DevMaster das Listagens); a marca continua só nos kits a fazer
  const lista = kitsParaConferir(conteudo, hoje), ler = lista.concat(kitsSoParaVer(conteudo, hoje));
  const clientes = [...new Set(ler.map((x) => String(x.kit.codRev).trim()))];
  const desde = maisDias(ler.reduce((m, x) => (x.data < m ? x.data : m), hoje), -JANELA_EMISSAO_DIAS);
  let conds = [];
  if (clientes.length) {
    try { conds = await condicionaisDe(clientes, desde); }
    catch (e) { console.warn("[kits emitidos] DevMaster: " + (e && e.message)); return { ok: false, erro: "DevMaster fora do ar agora. Nada foi mudado." }; }
  }
  const sit = situacoesDaFila(conteudo, hoje, conds);
  const situacoes = {}, achados = {}, ambiguos = [];
  const marcado = new Set(conteudo.kits.filter((k) => k && k.emitidoDm).map((k) => k.id));
  Object.keys(sit).forEach((id) => {
    const x = sit[id];
    situacoes[id] = { s: x.s, n: x.n || null, e: x.e || "" };
    if (x.s === "FEITO" && x.c && !marcado.has(id)) achados[id] = x.c;
    if (x.s === "DIVERGENCIA" && x.n) ambiguos.push({ kitId: id, numero: x.n });
  });
  if (ambiguos.length) console.warn("[kits emitidos] mesma condicional em mais de um kit, nada marcado: " + ambiguos.map((x) => x.numero + " (" + x.kitId + ")").join(", "));
  let marcados = 0;
  if (Object.keys(achados).length) {
    try {
      await gravarModulo("lst", {}, "patch", "devmaster", (guardado, novo) => {
        const m = marcarEmitidos(guardado.kits, achados, Date.now());
        if (m.marcados) { novo.kits = m.kits; marcados = m.marcados; }
        return novo;
      });
      if (marcados) console.warn("[kits emitidos] " + marcados + " kit(s) marcado(s) como emitidos na DevMaster: " + Object.keys(achados).map((id) => achados[id].numero).join(", "));
    } catch (e) { console.warn("[kits emitidos] gravação: " + (e && e.message)); }
  }
  return (G.__kitsEmitidos = { ok: true, hoje, lidoEm: Date.now(), conferidos: Object.keys(sit).length, situacoes, achados, marcados, ambiguos });
}
