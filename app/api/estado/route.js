export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// LEITURA EM LOTE dos módulos (11/11/2026). Antes cada tela aberta fazia uma chamada por módulo (cerca de 40) a cada 20 s, e cada chamada é cobrada pela Vercel.
// Agora é UMA chamada: GET /api/estado?m=rh.12,ff.81,ce.0 (módulo.versão que a tela já tem; 0 = quero tudo).
// Resposta: {modulos: {rh:{versao, igual:true} | {versao, conteudo}}, semAcesso:[...]} — volta conteúdo só do que mudou. Mesmas regras de GET /api/estado/<módulo>.
import { json, rota, invalido } from "@/server/http";
import { consulta } from "@/server/db";
import { podeModulo } from "@/server/permissoes";
import { ehModuloItens, respostaItens } from "@/server/estado-itens";
import { respostaComisRep, respostaItensRep } from "@/server/rep-filtro";
import { respostaPagRep } from "@/server/rep-pag";
import { respostaKnRep } from "@/server/app-rep/kits-novos-rep";
import { diferencaModulo } from "@/server/estado-modulo";
import { sobrepor, sobreporOficial } from "@/server/decisoes-3110";
import { ligado as importacaoLigada, precisaMandar, sobreporAci } from "@/server/importacao-acertos";
import { comCadastro } from "@/server/cadastro-3110";

const MODULO = /^[a-z][a-zA-Z0-9_]{0,29}$/;

export const GET = rota(async (req, { eu, url }) => {
  const pedidos = String(url.searchParams.get("m") || "").split(",").filter(Boolean);
  if (!pedidos.length || pedidos.length > 100) throw invalido("m");
  const desde = {}, semAcesso = [], normais = [], itens = [];
  pedidos.forEach((p) => {
    const [mod, v = "0"] = p.split(".");
    if (!MODULO.test(mod) || !/^\d+$/.test(v)) throw invalido("m");
    if (!podeModulo(eu, mod)) { semAcesso.push(mod); return; }
    desde[mod] = Number(v);
    (ehModuloItens(mod) ? itens : normais).push(mod);
  });
  const modulos = {};
  if (normais.length) {
    const vs = await consulta("select modulo, versao, atualizado_em from sorelly.estado_modulo where modulo = any($1::text[])", [normais]);
    const versao = {}, emMod = {}; vs.rows.forEach((l) => { versao[l.modulo] = l.versao; emMod[l.modulo] = l.atualizado_em; });   // 07/12/2026 (Marcus): hora da última gravação de cada módulo (o Direcionar mostra a dos saldos)
    const buscar = [];
    normais.forEach((m) => {
      const v = versao[m] || 0;
      if (desde[m] > 0 && v > 0 && v === desde[m]) modulos[m] = { versao: v, igual: true };
      else if (!v) modulos[m] = { versao: 0, conteudo: {} };
      else buscar.push(m);
    });
    // 30/11/2026: quem já tem uma versão recebe só as chaves que mudaram depois dela (src/server/estado-modulo.js › diferencaModulo); sem histórico completo, o módulo inteiro
    const inteiros = [];
    await Promise.all(buscar.map(async (m) => {
      const dif = eu.repCod && (m === "pag" || m === "comis" || m === "kn") ? null : await diferencaModulo(m, desde[m], versao[m]);
      if (dif) modulos[m] = dif; else inteiros.push(m);
    }));
    const pularRep = (m) => eu.repCod && (m === "pag" || m === "comis" || m === "kn");   // conta de representante: pag, comis e kn vêm filtrados logo abaixo (não lê o módulo inteiro à toa)
    const ler = inteiros.filter((m) => !pularRep(m));
    if (ler.length) {
      const r = await consulta("select modulo, conteudo, versao from sorelly.estado_modulo where modulo = any($1::text[])", [ler]);
      r.rows.forEach((l) => { modulos[l.modulo] = { versao: l.versao, conteudo: l.conteudo || {} }; });
    }
    Object.keys(modulos).forEach((m) => { if (emMod[m]) modulos[m].em = emMod[m]; });
  }
  if (!eu.repCod && modulos.aci && importacaoLigada()) {   // 3110 (29/12/2026): lote da planilha de acertos, só no arquivo local
    const x = modulos.aci, novo = precisaMandar();
    if (x.igual) { if (novo) modulos.aci = { versao: x.versao, parcial: true, conteudo: sobreporAci({}, false), em: x.em }; } else if (x.conteudo) x.conteudo = sobreporAci(x.conteudo, !x.parcial);
  }
  if (!eu.repCod && modulos.mav && modulos.mav.conteudo) modulos.mav.conteudo = sobrepor("mav", modulos.mav.conteudo);   // 3110: montagens avulsas de teste ficam em arquivo local
  if (!eu.repCod && modulos.pag && modulos.pag.conteudo) modulos.pag.conteudo = sobreporOficial("pag", modulos.pag.conteudo);
  if (!eu.repCod && modulos.dpc && modulos.dpc.conteudo) modulos.dpc.conteudo = sobrepor("dpc", modulos.dpc.conteudo);   // 3110: configuração das Contas Automáticas 2.0 (chave ca2) fica fora do banco
  if (!eu.repCod && modulos.cp && modulos.cp.conteudo) modulos.cp.conteudo = sobrepor("cp", modulos.cp.conteudo);   // 3110: beneficiários Pix (cp.benef) ficam em arquivo local (só com SIMULACAO_ACERTOS=1)
  if (!eu.repCod && modulos.pf && modulos.pf.conteudo) modulos.pf.conteudo = sobrepor("pf", modulos.pf.conteudo);
  if (!eu.repCod && modulos.ff && modulos.ff.conteudo) modulos.ff.conteudo = sobrepor("ff", modulos.ff.conteudo);   // 3110: baixas manuais preparadas do Financeiro familiar (só com SIMULACAO_ACERTOS=1)   // 3110: lote de Negociações por cima da leitura (só com SIMULACAO_ACERTOS=1)   // 3110: decisões locais por cima (só com SIMULACAO_ACERTOS=1)
  if (!eu.repCod) ["cp", "ff", "pr", "pf", "rh"].forEach((m) => { const x = modulos[m]; if (x && x.conteudo) x.conteudo = comCadastro(m, x.conteudo, !x.parcial); });   // 3110 · cadastro (11/12/2026, cadastro-3110.js): ajustes de chave, conta, destino e vínculo por cima da leitura (só com SIMULACAO_ACERTOS=1)
  if (eu.repCod && normais.includes("pag")) modulos.pag = await respostaPagRep(desde.pag > 0 ? desde.pag : undefined, eu.repCods);   // conta de representante: só os pedidos de conta dos kits dela
  if (eu.repCod && normais.includes("comis")) modulos.comis = await respostaComisRep(desde.comis > 0 ? desde.comis : undefined, eu.repCods);   // conta de representante: só a comissão dela
  if (eu.repCod && normais.includes("kn")) modulos.kn = await respostaKnRep(desde.kn > 0 ? desde.kn : undefined, eu.repCods);   // conta de representante: só os kits novos dela (03/12/2026)
  for (const m of itens) modulos[m] = eu.repCod ? await respostaItensRep(m, desde[m] > 0 ? desde[m] : undefined, eu.repCods) : await respostaItens(m, desde[m] > 0 ? desde[m] : undefined);   // conta de representante: só o que é dela
  // 20/12/2026 (tempo real do Direcionar): a mesma pergunta ("pag.<versão>") muda de resposta quando alguém grava e a resposta é da conta que perguntou.
  // Nenhuma cópia intermediária (navegador, rede da empresa, CDN) pode guardar nem reaproveitar esta resposta.
  const resposta = json({ modulos, semAcesso });
  resposta.headers.set("cache-control", "private, no-store");
  return resposta;
});
