export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Faturamento e estoque › Vendas e Notas fiscais (05/12/2026, Marcus). SÓ LEITURA (DevMaster por GET e módulo aci do Admin); nada grava.
//   GET ?v=vendas&mes=2026-12   -> uma linha por operação comercial (Admin x DevMaster); mes=2026 traz o ano todo
//   GET ?v=venda&cod=068611     -> itens, condicionais e notas/ORC de uma venda da DevMaster
//   GET ?v=notas&mes=2026-12    -> uma linha por documento (nota fiscal e ORC separados)
import { erro, json, rota } from "@/server/http";
import { podeFaturamento } from "@/server/permissoes";
import { detalheDocumento, detalheOperacao, detalheVenda, listaNotas, listaVendas } from "@/server/vendas-faturamento";

// Permissão por aba (proposta de 06/12/2026): v=vendas e v=venda pedem a aba Vendas; v=notas, v=operacao e v=documento pedem a aba Notas fiscais (src/server/permissoes.js, podeFaturamento).
const TELA_DA_CONSULTA = { vendas: "vendas", venda: "vendas", notas: "notas", operacao: "notas", documento: "notas" };
export const GET = rota(async (req, { url, eu }) => {
  const v = url.searchParams.get("v"), mes = String(url.searchParams.get("mes") || "").trim();
  if (TELA_DA_CONSULTA[v] && !podeFaturamento(eu, TELA_DA_CONSULTA[v])) return erro("Seu acesso não abre " + (TELA_DA_CONSULTA[v] === "vendas" ? "Vendas" : "Notas fiscais") + ". Peça à Diretoria para liberar em RH › Acessos.", 403);
  if (v === "vendas") return json(await listaVendas(mes));
  if (v === "notas") return json(await listaNotas(mes));
  if (v === "venda") {
    const cod = String(url.searchParams.get("cod") || "").trim();
    if (!/^[A-Za-z0-9]{1,12}$/.test(cod)) return erro("Informe ?cod= com o número da venda.", 400);
    return json(await detalheVenda(cod));
  }
  if (v === "operacao") {   // todos os documentos de uma venda (qualquer data e filial), com dados técnicos e itens
    const cod = String(url.searchParams.get("venda") || "").trim();
    if (!/^[A-Za-z0-9]{1,12}$/.test(cod)) return erro("Informe ?venda= com o número da venda.", 400);
    return json(await detalheOperacao(cod));
  }
  if (v === "documento") {   // um documento sem venda identificada: itens e dados técnicos
    const fi = String(url.searchParams.get("filial") || "").trim(), se = String(url.searchParams.get("serie") || "").trim(), nu = String(url.searchParams.get("numero") || "").trim();
    if (!/^[A-Za-z0-9]{1,3}$/.test(fi) || !/^[A-Za-z0-9]{1,3}$/.test(se) || !/^[0-9]{1,9}$/.test(nu)) return erro("Informe ?filial=, ?serie= e ?numero= do documento.", 400);
    return json(await detalheDocumento(fi, se, nu));
  }
  return erro("Informe ?v=vendas, ?v=venda, ?v=operacao, ?v=documento ou ?v=notas.", 400);
});
