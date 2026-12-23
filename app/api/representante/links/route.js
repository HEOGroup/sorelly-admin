export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// LINKS PAGOS DA REVENDEDORA NO ACERTO DO ADMIN DAS REPRESENTANTES (26/11/2026, Leonardo: "a representante não tem que anexar o comprovante, isso dá muito trabalho para ela";
// "o importante é o link: ele tem comprovante e foi pago, não pode ter divergência"). A conta de representante não abre o módulo lp (Link de pagamento).
// Esta rota entrega só o necessário de UMA revendedora: os links pagos (valor, SALDO ainda não usado em acerto, se já conta hoje, conta do link) e o comprovante que o setor de links anexou.
//   GET /api/representante/links?rev=Nome[&cod=009311]       -> {itens:[{id, valor, saldo, sobra, usavel, parcelas, bandeira, pagoEm, cnpjId, meio, acertoId, comprovante:{nome, mime} | null}]}
//   GET /api/representante/links?rev=Nome&comprovante=<id>   -> {nome, mime, url (data URL)}
// saldo = valor do link − o que já entrou em acertos FINALIZADOS das representantes (rpf). O que sobra de um link maior que o acerto fica para o próximo acerto (mesma regra do Atendimento Sorelly).
// Representante: só revendedora de um kit dela (mesmos kits dos pedidos de conta, rep-pag.js). Equipe: quem abre o Link de pagamento ou a operação das representantes. Só leitura.
import { consulta } from "@/server/db";
import { erro, json, rota } from "@/server/http";
import { podeModulo } from "@/server/permissoes";
import { codigosDe } from "@/server/rep-codigos";
import { revendedorasDaRep } from "@/server/rep-pag";
import { garantirTabelaAnexo } from "@/server/anexos";
import { hojeSP, linkUsavel, linksPagosDaRevendedora, nomeParecido, somaDias } from "@/apps/montagem/domain/link-pagamento";

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// links pagos dos últimos 60 dias, sem os importados da planilha antiga (o nome parecido é conferido depois, pela mesma regra da tela)
async function pagosRecentes() {
  const [r, m, u] = await Promise.all([
    consulta(`select jsonb_build_object('id', e->'id', 'revendedora', e->'revendedora', 'valor', e->'valor', 'parcelas', e->'parcelas', 'bandeira', e->'bandeira', 'meioId', e->'meioId',
        'pagoEm', e->'pagoEm', 'geradoEm', e->'geradoEm', 'paraAtendimento', e->'paraAtendimento', 'status', e->'status',
        'acertoId', e->'acertoId', 'dataAcerto', e->'dataAcerto', 'usadoEm', e->'usadoEm', 'usadoValor', e->'usadoValor', 'excedente', e->'excedente',
        'comprovante', e->'comprovante', 'temImg', coalesce(e->>'comprovanteImg', '') <> '') as x
      from sorelly.estado_modulo, jsonb_array_elements(conteudo->'solicitacoes') e
      where modulo = 'lp' and e->>'status' in ('pago', 'comprovante')
        and (left(e->>'pagoEm', 10) >= $1 or (coalesce(e->>'acertoId', '') <> '' and jsonb_typeof(e->'excedente') = 'number' and (e->>'excedente')::numeric > 0.009))
        and coalesce(e->>'importado', '') <> 'true' and coalesce(e->>'descontado', '') <> 'true'`, [somaDias(hojeSP(), -60)]),
    consulta(`select m->>'id' as id, m->>'nome' as nome, m->>'cnpjId' as cnpj from sorelly.estado_modulo, jsonb_array_elements(conteudo->'meios') m where modulo = 'lp'`),
    // quanto de cada link já entrou em acerto FINALIZADO das representantes (a conta dela não grava no módulo lp). Acerto = a_ (app) + ax_ (equipe): vale um registro por acerto, o que tem a lista de pagamentos
    consulta(`with ac as (
        select distinct on (substr(chave, strpos(chave, '_') + 1)) valor from sorelly.estado_item
        where modulo = 'rpf' and (left(chave, 2) = 'a_' or left(chave, 3) = 'ax_') and coalesce(valor->>'_apagado', '') <> 'true'
        order by substr(chave, strpos(chave, '_') + 1), (jsonb_typeof(valor->'pagamentos') = 'array') desc, (left(chave, 3) = 'ax_') desc)
      select p->>'linkSolId' as id, left(coalesce(valor->>'data', ''), 10) as dia, sum(case when jsonb_typeof(p->'valor') = 'number' then (p->>'valor')::numeric else 0 end) as usado
      from ac, jsonb_array_elements(case when jsonb_typeof(valor->'pagamentos') = 'array' then valor->'pagamentos' else '[]'::jsonb end) p
      where coalesce(p->>'linkSolId', '') <> '' group by 1, 2`),
  ]);
  const meios = new Map(m.rows.map((l) => [String(l.id), l])), usos = new Map();
  u.rows.forEach((l) => { const k = String(l.id); if (!usos.has(k)) usos.set(k, []); usos.get(k).push({ dia: String(l.dia || ""), valor: Number(l.usado) || 0 }); });
  const somaUsos = (id, depoisDe) => r2((usos.get(String(id)) || []).filter((x) => !depoisDe || x.dia > depoisDe).reduce((t, x) => t + x.valor, 0));
  return r.rows.map((l) => {
    const x = l.x, mm = meios.get(String(x.meioId || ""));
    // usadoAntes = o setor de links marcou o link como usado num acerto de outro dia (ex.: "Descontado no acerto de 11/11/2026 (lançado à mão)")
    const dia = String(x.usadoEm || x.dataAcerto || "").slice(0, 10);
    // SOBRA DE LINK = CRÉDITO (23/12/2026, Leonardo; caso Estefani, rep. Francieli: "sobra um crédito para que a gente desconte no mês seguinte, pois não devolvemos dinheiro no ato do acerto").
    // Link já descontado num acerto (à mão pelo setor de links ou pelo Atendimento Sorelly) com valor usado MENOR que o link: a diferença (excedente) continua valendo para o próximo acerto.
    // Saldo = sobra − o que acertos das representantes de DEPOIS do desconto já usaram deste link (o acerto do mesmo dia é o próprio desconto). Sem sobra registrada, nada muda.
    const sobraReg = x.acertoId && Number(x.usadoValor) > 0 ? Math.max(0, r2(Number(x.excedente) || 0)) : 0, sobra = sobraReg > 0.009;
    const saldo = sobra ? Math.max(0, r2(sobraReg - somaUsos(x.id, dia))) : x.acertoId ? 0 : Math.max(0, r2((Number(x.valor) || 0) - somaUsos(x.id)));
    const usadoAntes = !sobra && !!x.acertoId && !!dia && dia < hojeSP();
    return Object.assign({}, x, { saldo, sobra, usadoAntes, acertoId: sobra && saldo > 0.009 ? "" : x.acertoId || (saldo <= 0.009 ? "acerto" : ""), cnpjId: (mm && mm.cnpj) || "", meio: (mm && mm.nome) || "" });
  });
}

export const GET = rota(async (req, { eu, url }) => {
  const rev = String(url.searchParams.get("rev") || "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (!rev) return erro("Diga qual revendedora (?rev=nome).", 400);
  if (eu.repCod) {
    const nomes = await revendedorasDaRep(codigosDe(eu));
    if (!nomes.some((n) => nomeParecido(n, rev))) return erro("Esta revendedora não está nos seus kits.", 403);
  } else if (!podeModulo(eu, "lp") && !podeModulo(eu, "rpo")) return erro("Você não tem acesso aos links de pagamento.", 403);
  // links pagos nos últimos 60 dias + sobras de link (crédito), que não vencem com os 60 dias
  const todos = await pagosRecentes(), hoje = hojeSP(), recentes = linksPagosDaRevendedora(todos.filter((x) => !x.sobra), rev);
  const links = recentes.concat(todos.filter((x) => x.sobra && !recentes.some((y) => y.id === x.id) && nomeParecido(x.revendedora, rev)));
  const id = url.searchParams.get("comprovante");
  if (id === null) {
    // LINK DE ACERTO ANTERIOR (10/12/2026, caso Maria Vitoria Marczak, rep. Maria Eduarda): o link de R$ 240 pago em 09/11 entrou sozinho no acerto de dezembro.
    // Ele foi usado no acerto de 10/11, feito antes de o acerto das representantes ligar links (26/11): nada no sistema marcava o link como usado.
    // Regra: link pago ANTES do dia em que saiu a condicional mais antiga ainda aberta (o kit deste acerto) e que nunca entrou em acerto do sistema
    // (saldo = valor) pertence a um acerto anterior. Pago no próprio dia continua valendo (link do dia não entrava no acerto daquele dia).
    // cod = código da revendedora na DevMaster; sem cod ou sem condicional aberta no espelho, nada muda.
    const cod = String(url.searchParams.get("cod") || "").replace(/\D/g, "").slice(0, 6);
    let inicio = "";
    // 11/12/2026 (caso Gabriella Skvira de Souza, rep. Francieli): a condicional da loja/expositor (vendedor 04, devolução em 3000) aberta desde 01/07 virava o "início"
    // e o link de R$ 368 pago em 06/11 (acerto de 13/11) entrou no acerto de dezembro. Conta só condicional de kit, com o mesmo filtro da lista de condicionais
    // (/api/representante/condicionais: vendedor 04 e 91 fora, previsão de devolução até 2099).
    if (cod) {
      const r = await consulta(`select min(left(data, 10)) as d from sorelly.dm_cond where cliente = $1 and status = 'A' and coalesce(data, '') <> ''
        and coalesce(vendedor, '') not in ('04', '91') and left(coalesce(prevdevol, ''), 4) < '2100'`, [cod.padStart(6, "0")]);
      inicio = (r.rows[0] && r.rows[0].d) || "";
    }
    // 11/12/2026 (caso Paula Daniele de Faria, rep. Leticia Alves): o kit saiu em 09/11, o acerto foi em 11/11 e o link de R$ 212 pago em 11/11 entrou de novo
    // no acerto de dezembro (a regra da data do kit não pega). Link que o setor de links marcou como usado num acerto de OUTRO dia também é "anterior":
    // a linha sai sozinha do acerto aberto. O acerto das representantes não grava no módulo lp, então essa marca nunca é deste acerto.
    const anterior = (x) => !!x.usadoAntes || (!!inicio && !x.acertoId && String(x.pagoEm || "").slice(0, 10) < inicio && r2(x.saldo) === r2(x.valor));
    return json({ itens: links.map((x) => ({ id: x.id, valor: x.valor, saldo: anterior(x) ? 0 : x.saldo, sobra: !!x.sobra, usavel: x.sobra || linkUsavel(x, hoje), parcelas: x.parcelas || 1, bandeira: x.bandeira || "", pagoEm: x.pagoEm || "",
      cnpjId: x.cnpjId, meio: x.meio, acertoId: anterior(x) ? "anterior" : x.acertoId || "", anterior: anterior(x),
      comprovante: x.comprovante && x.comprovante.key ? { nome: x.comprovante.nome || "comprovante", mime: x.comprovante.mime || "" } : x.temImg ? { nome: "comprovante.jpg", mime: "image/jpeg" } : null })) });
  }
  // o arquivo do comprovante: só de um link desta revendedora
  const x = links.find((y) => String(y.id) === String(id));
  if (!x) return erro("Link não encontrado para esta revendedora.", 404);
  let a = null;
  if (x.comprovante && x.comprovante.key) {
    await garantirTabelaAnexo();
    const r = await consulta("select nome, mime, url from sorelly.anexo_modulo where id = $1 and modulo = 'lp'", [x.comprovante.key]);
    a = r.rows[0] || null;
  } else if (x.temImg) {   // foto antiga, guardada dentro do pedido (link pago por fora)
    const r = await consulta("select e->>'comprovanteImg' as url from sorelly.estado_modulo, jsonb_array_elements(conteudo->'solicitacoes') e where modulo = 'lp' and e->>'id' = $1 limit 1", [String(x.id)]);
    a = r.rows[0] ? { nome: "comprovante.jpg", mime: "image/jpeg", url: r.rows[0].url } : null;
  }
  if (!a || !a.url) return erro("Este link ainda não tem comprovante.", 404);
  if (a.url.length > 3.4 * 1024 * 1024) return erro("Comprovante grande demais para abrir aqui. Peça ao setor de links uma foto menor.", 413);
  return json({ nome: a.nome, mime: a.mime, url: a.url });
});
