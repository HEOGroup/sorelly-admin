// BENEFICIÁRIOS PIX NO SERVIDOR (Marcus, 20/12/2026). A chave `benef` do módulo cp (domain/beneficiarios-pix.js) só muda por aqui.
// QUEM ALTERA: toda a equipe do Financeiro (conta com o setor oficial "financeiro") e a Diretoria (perfil ADMIN). Conta de representante e os outros setores: nunca.
// A regra vale para a tela, para tela antiga e para chamada direta à rota (esconder o botão não basta). Conta só de leitura continua barrada (permissoes.js › bloqueiaEscrita).
// O QUE O SERVIDOR GARANTE em toda gravação de cp.benef:
//   1. Nenhum vínculo some: o que faltar no que chegou é devolvido do que está guardado. Para tirar de uso: desativar ou encerrar.
//   2. O HISTÓRICO é do servidor: cada alteração entra com a conta autenticada, a hora do servidor, o valor anterior e o novo. O que a tela mandar em `hist` não vale.
//   3. Quem criou e quando (criadoPor, criadoEm) não mudam depois.
//   4. Vínculo inválido não entra (volta o guardado). Uma conta principal por dono.
//   5. `excluido` só a Diretoria marca.
//   6. SUGESTÃO DA IA NUNCA VIRA CADASTRO AUTORIZADO: gravação feita em nome da IA ou do robô (ctx.ia, ou autor "IA" / "Robô de comprovantes" / "ia:<id>") só cria vínculo NÃO validado, fora dos novos
//      direcionamentos e sem ser a principal; não altera vínculo que já existe. Quem valida é a conta autenticada de uma pessoa do Financeiro ou da direção.
import { bloqueiaEscrita } from "./permissoes.js";
import { diferencaHist, ehAutorIa, mesmoDono, ORIGEM_IA, validarBeneficiario } from "../apps/montagem/domain/beneficiarios-pix-cadastro.js";

export const SETOR_BENEFICIARIOS = "financeiro";
export const podeBeneficiarios = (eu) => !!eu && !eu.repCod && (eu.perfil === "ADMIN" || (Array.isArray(eu.setores) && eu.setores.includes(SETOR_BENEFICIARIOS))) && !bloqueiaEscrita(eu, "/api/estado/cp");
export const nomeDeQuemGrava = (eu) => String((eu && (eu.nome || eu.login || eu.id)) || "").trim();

/** tira `benef` do pedido de quem não pode alterar. → {tirou, vazio}: vazio = não sobrou nada para gravar (a rota responde 403). */
export function tirarBenefSemPermissao(eu, pedido) {
  if (!pedido || typeof pedido !== "object" || !("benef" in pedido) || podeBeneficiarios(eu)) return { tirou: false, vazio: false };
  delete pedido.benef;
  return { tirou: true, vazio: !Object.keys(pedido).length };
}

const ehObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const linhaTroca = (h, por, agora) => ({ ts: agora, por, campo: "troca", de: String((h && h.de) || ""), para: String((h && h.para) || "") });

/**
 * protegerBeneficiarios(guardado, novo, {por, agora, direcao}) · muda `novo.benef` no lugar e devolve as notas do que foi corrigido.
 * guardado e novo = conteúdo do módulo cp (antes e depois de juntar o que chegou).
 */
export function protegerBeneficiarios(guardado, novo, ctx) {
  const o = ctx || {}, por = String(o.por || "").trim() || "—", agora = o.agora || Date.now(), notas = [], daIa = ehAutorIa(o.por, o.ia);
  const antes = ehObj(guardado && guardado.benef) ? guardado.benef : {}, depois = ehObj(novo && novo.benef) ? { ...novo.benef } : {};
  Object.keys(antes).forEach((id) => { if (!ehObj(depois[id])) { depois[id] = antes[id]; notas.push(id + " (exclusão recusada)"); } });
  Object.keys(depois).forEach((id) => {
    const a = antes[id]; let d = depois[id];
    if (!ehObj(d)) { delete depois[id]; notas.push(id + " (formato inválido)"); return; }
    d = { ...d, id };
    if (daIa) {
      if (a) { if (JSON.stringify(a) !== JSON.stringify(d)) { depois[id] = a; notas.push(id + " (a IA não altera vínculo existente)"); } return; }
      d = { ...d, validado: false, direcionar: false, principal: false, origem: ORIGEM_IA };
    }
    if (a && !o.direcao && (a.excluido === true) !== (d.excluido === true)) { if (a.excluido === undefined) delete d.excluido; else d.excluido = a.excluido; notas.push(id + " (só a Diretoria exclui)"); }
    if (!a && d.excluido && !o.direcao) delete d.excluido;
    const er = !a || JSON.stringify(a) !== JSON.stringify(d) ? validarBeneficiario(d) : [];   // só o que chegou novo ou alterado é validado
    if (er.length) { if (a) depois[id] = a; else delete depois[id]; notas.push(id + " (" + er[0] + ")"); return; }
    depois[id] = d;
  });
  // uma principal por dono: vale a que virou principal nesta gravação; as outras deixam de ser
  const ids = Object.keys(depois).sort(), vistos = {};
  ids.forEach((id) => {
    const d = depois[id]; if (!d.principal || vistos[id]) return;
    const grupo = ids.filter((k) => depois[k].principal && mesmoDono(d.dono, depois[k].dono)); grupo.forEach((k) => { vistos[k] = 1; });
    if (grupo.length < 2) return;
    const novas = grupo.filter((k) => !(antes[k] && antes[k].principal)), fica = novas.length ? novas[novas.length - 1] : grupo[0];
    grupo.forEach((k) => { if (k !== fica) { depois[k] = { ...depois[k], principal: false }; notas.push(k + " (deixou de ser a principal)"); } });
  });
  // histórico e autoria: sempre do servidor
  ids.forEach((id) => {
    const a = antes[id], d = depois[id]; if (!d) return;
    const doCliente = (Array.isArray(d.hist) ? d.hist : []).slice(a ? (a.hist || []).length : 0).filter((h) => h && h.campo === "troca").map((h) => linhaTroca(h, por, agora));
    if (!a) { depois[id] = { ...d, criadoEm: agora, criadoPor: por, hist: [{ ts: agora, por, campo: "criado", de: "", para: String(d.nome || "") }].concat(doCliente) }; return; }
    const dif = diferencaHist(a, d, por, agora), base = Array.isArray(a.hist) ? a.hist : [];
    if ((a.excluido === true) !== (d.excluido === true)) dif.push({ ts: agora, por, campo: "excluido", de: a.excluido ? "sim" : "não", para: d.excluido ? "sim" : "não" });
    depois[id] = { ...d, criadoEm: a.criadoEm, criadoPor: a.criadoPor, hist: dif.length ? base.concat(doCliente, dif) : base };
    if (a.criadoEm === undefined) delete depois[id].criadoEm; if (a.criadoPor === undefined) delete depois[id].criadoPor;
  });
  novo.benef = depois;
  return notas;
}
