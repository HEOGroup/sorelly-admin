// LOTE DOS ACERTOS INTERNOS SEM REGISTRO (Marcus, 06/12/2026 · Pagamentos 2.0). Funções PURAS: não abrem o banco e não mudam o que recebem.
// Problema medido: 13 atendimentos internos de 01 e 02/12/2026 estão "acertado" no módulo int, com o cálculo e o formulário do acerto guardados, e têm o pagamento
// lançado no Financeiro (lf_ no módulo pag, com o mesmo internoId), mas o registro do acerto não chegou ao módulo aci (o envio do aci passou do limite de 01/12 11h17
// até a correção de 02/12: ver apps/montagem/lib/sync-modulos.js). O Consolidado Sorelly mostra esses atendimentos pelo cálculo guardado; quem lê o aci não os vê.
// O lote RECRIA o registro só com o que está guardado no atendimento. Nada é recalculado, nenhuma venda é inventada e nada é apagado.
// O que o atendimento não guarda fica de fora do registro e é listado em recriado.semCampos (SEM_CAMPOS).
// Receita conferida em 06/12/2026 contra os 116 atendimentos acertados que têm registro no aci: cálculo, venda bruta, peças vendidas e condicionais 116 de 116;
// pagamentos, brindes e formulário 115 de 116 (o 1 diferente foi editado depois do acerto).
// Usado por scripts/aplicar-lote-aci.mjs (ensaio por padrão; grava só com --aplicar e ordem do Marcus). Teste: scripts/testar-lote-aci.mjs.
const objeto = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const cent = (v) => Math.round((Number(v) || 0) * 100);
const texto = (v) => String(v == null ? "" : v).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const vivo = (v) => objeto(v) && !v._apagado && !v.cancelado;
// texto único de um valor (chaves em ordem): dois valores com o mesmo texto são iguais
export const canon = (v) => (v === null || typeof v !== "object" ? JSON.stringify(v === undefined ? null : v) : Array.isArray(v) ? "[" + v.map(canon).join(",") + "]" : "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}");

// campos do registro original que o atendimento não guarda: não entram no recriado (nenhum é recalculado)
export const SEM_CAMPOS = ["hora", "assinatura", "regrasVersaoId", "regrasCondicoes", "regrasNovas", "regrasLidas", "modalidade", "abatidoDivida", "excedenteBrinde", "cobrancasAParte", "totalAPagar", "contaUnica", "memoria",
  "garantiaUsada", "creditoGarantiaSobra", "novaChance", "pecasCond", "pecasADevolver", "pecasProxLiberadas"];

export const chaveDoRecriado = (internoId) => "a_ACR" + internoId;
const pagamentosDoFormulario = (it) => ((objeto(it.formSnapshot) && it.formSnapshot.pagamentos) || []).filter((p) => p && p.forma && p.valor > 0);
const linhasDePagamento = (lf) => ((lf && lf.linhas) || []).filter((l) => l && l.tipo === "pagamento" && !l.isento);
const formas = (lista) => lista.map((p) => texto(p.forma) + ":" + cent(p.valor)).sort().join(";");

// O registro do acerto, montado só com o que o atendimento (módulo int, i_<id>) guarda. `lote` = {id, criadoEm}.
export function acertoDoAtendimento(it, lote) {
  const f = objeto(it.formSnapshot) ? it.formSnapshot : {}, calculo = objeto(it.acerto) ? it.acerto : {};
  return Object.assign({
    id: "ACR" + it.id, internoId: it.id, rev: it.nome, rep: "Atendimento interno", origem: "interno", tipo: "acerto", data: it.data, hora: "",
    regraAntiga: !!it.regraAntiga, vendaBruta: f.vendaBruta, garantia: f.garantia || 0, atrasoDias: f.atrasoDias || 0, diasQuitacao: f.diasQuitacao || 0,
    reagendamentos: (it.remarcacoesLista || []).length, formSnapshot: it.formSnapshot || null, recebimento: null,
    pecasVendidas: it.vendidasTotal != null ? it.vendidasTotal : null, pecasBrinde: f.pecasBrinde || null, pecasTrocas: f.pecasTrocas || null,
    condicionaisSelecionadas: (it.condicionais || []).filter((c) => c && c.cobrar !== false).map((c) => String(c.numero)),
    pagamentos: pagamentosDoFormulario(it), acordo: null, recusouNegociar: !!f.recusouNegociar,
    brindesLancados: f.brindes || [], pecasProxCodigos: f.pecasProxCodigos || [], kitNovoOk: !!it.kitNovo, expositoresMarcados: f.expositoresMarcados || [],
    assinatura: null, por: it.atendeu || "", inicioTs: it.inicioTs || null, fimTs: it.fimTs || null,
    recriado: { lote: lote.id, em: lote.criadoEm, fonte: "int:i_" + it.id, assinadoNoAtendimento: !!it.acertoAssinado, semCampos: SEM_CAMPOS },
  }, calculo);
}

// PROVA DO VÍNCULO entre o atendimento (int) e o lançamento do Financeiro (lf_ do pag). Devolve {ok, motivos}: qualquer motivo = não provado.
// Provado = mesmo atendimento nos dois, mesma revendedora, atendimento acertado com cálculo e formulário guardados, pago por inteiro,
// e os pagamentos do formulário iguais às linhas de pagamento do lançamento (mesmas formas e mesmos valores, ao centavo), fechando com o valor do acerto.
export function provaDoVinculo(it, lf) {
  const m = [];
  if (!objeto(it)) return { ok: false, motivos: ["o atendimento não existe no módulo int"] };
  if (it.demo || it.demoHoje) m.push("atendimento de demonstração");
  if (it.status !== "acertado") m.push("o atendimento não está acertado (está \"" + (it.status || "") + "\")");
  if ((it.tipo || "acerto") !== "acerto") m.push("o atendimento não é acerto (é \"" + it.tipo + "\")");
  if (!objeto(it.acerto) || !(cent(it.acerto.valorAcerto) > 0)) m.push("o atendimento não guarda o cálculo do acerto");
  if (!objeto(it.formSnapshot)) m.push("o atendimento não guarda o formulário do acerto");
  if (objeto(it.acerto) && cent(it.acerto.pendente) !== 0) m.push("o acerto ficou com valor pendente (precisa do registro original)");
  if (!vivo(lf)) m.push("o lançamento do Financeiro não existe ou foi apagado");
  else {
    if (String(lf.internoId || "") !== String(it.id)) m.push("o lançamento é de outro atendimento");
    if (texto(lf.nome) !== texto(it.nome)) m.push("o nome da revendedora no lançamento é diferente do atendimento");
    const doForm = pagamentosDoFormulario(it), doLf = linhasDePagamento(lf);
    if (!doForm.length) m.push("o formulário do acerto não tem pagamento");
    if (formas(doForm) !== formas(doLf)) m.push("os pagamentos do formulário são diferentes das linhas de pagamento do lançamento");
    if (objeto(it.acerto) && doForm.reduce((t, p) => t + cent(p.valor), 0) !== cent(it.acerto.valorDevido != null ? it.acerto.valorDevido : it.acerto.valorAcerto)) m.push("os pagamentos não fecham com o valor do acerto");
  }
  return { ok: m.length === 0, motivos: m };
}

// PLANO DO LOTE (idempotente). aci, int e pag = {chave: valor} lidos do banco oficial (bastam as chaves dos itens e os acertos dos mesmos atendimentos).
// lote = {id, criadoEm, itens:[{chave, internoId, chaveLf, nome, valor}]}. Devolve {aplicar:[{chave, nome, valor}], pular:[{chave, nome, motivo}], conflito:[{chave, nome, motivos}]}.
//   pular    = o registro do lote já está gravado, ou o atendimento já tem outro acerto vivo no mesmo dia (rodar duas vezes dá o mesmo resultado)
//   conflito = o oficial mudou depois da preparação do lote (atendimento, lançamento ou registro): NÃO é tocado, fica para decisão
export function planoLoteAci(aci, int, pag, lote) {
  const plano = { aplicar: [], pular: [], conflito: [] };
  const vistos = new Set();
  ((lote && lote.itens) || []).forEach((item) => {
    const base = { chave: item.chave, nome: item.nome || "" };
    const conflito = (motivos) => plano.conflito.push(Object.assign({}, base, { motivos }));
    if (!item.chave || item.chave !== chaveDoRecriado(item.internoId) || !objeto(item.valor) || "a_" + item.valor.id !== item.chave || String(item.valor.internoId) !== String(item.internoId)) return conflito(["item do lote mal formado"]);
    if (vistos.has(item.chave)) return conflito(["item repetido no lote"]);
    vistos.add(item.chave);
    const guardado = aci ? aci[item.chave] : undefined;
    if (guardado !== undefined && guardado !== null) {
      if (!vivo(guardado)) return conflito(["o registro recriado foi apagado ou cancelado no oficial"]);
      return plano.pular.push(Object.assign({}, base, { motivo: canon(guardado) === canon(item.valor) ? "já aplicado" : "já aplicado (mexido depois na produção; não é tocado)" }));
    }
    const outros = Object.keys(aci || {}).filter((k) => k !== item.chave && k.startsWith("a_") && vivo(aci[k]) && aci[k].tipo === "acerto" && String(aci[k].internoId || "") === String(item.internoId));
    if (outros.length) {
      const mesmoDia = outros.filter((k) => String(aci[k].data || "").slice(0, 10) === String(item.valor.data || "").slice(0, 10));
      if (mesmoDia.length) return plano.pular.push(Object.assign({}, base, { motivo: "o atendimento já tem acerto gravado (" + mesmoDia.join(", ") + ")" }));
      return conflito(["o código do atendimento já tem acerto de outro dia (" + outros.join(", ") + ")"]);
    }
    const it = int ? int["i_" + item.internoId] : undefined, lf = pag ? pag[item.chaveLf] : undefined;
    const prova = provaDoVinculo(it, lf);
    if (!prova.ok) return conflito(prova.motivos);
    const hoje = acertoDoAtendimento(it, lote);
    if (canon(hoje) !== canon(item.valor)) {
      const campos = [...new Set(Object.keys(hoje).concat(Object.keys(item.valor)))].filter((k) => canon(hoje[k]) !== canon(item.valor[k]));
      return conflito(["o atendimento mudou no oficial depois da preparação do lote (campos: " + campos.join(", ") + ")"]);
    }
    plano.aplicar.push(Object.assign({}, base, { valor: item.valor }));
  });
  return plano;
}
