// CHAVE PIX DA CONTA DIRECIONADA, PARA A CONTA DE REPRESENTANTE (30/11/2026, P0: "a chave Pix não aparece na calculadora").
// Causa: o cartão do app lê a chave NO NAVEGADOR (state.cp, state.px, state.saldosContas) e a conta de representante não recebe esses módulos (MODULOS_REP = rpo, rpf, pag...). A conta direcionada nunca virava chave.
// Aqui o servidor faz a MESMA leitura do Financeiro (lib/chave-da-parte.js: dadosDaConta), só para o pagamento da representante dona do kit e só depois que o Financeiro definiu e enviou a conta (partes da linha do pedido).
// Sem conta alternativa e sem chave de reserva: o que sai é exatamente a conta gravada pelo Direcionar na linha do pedido. Só leitura.
import { dadosDaConta } from "../apps/montagem/lib/chave-da-parte.js";
import { chaveValida } from "../apps/montagem/lib/chave-do-destino.js";
import { contasDefinidas, contasEnviadas } from "../apps/montagem/domain/atendimento-interno.js";

// MÓDULOS DO BANCO → ESTADO (30/11/2026, auditoria): o módulo sc guarda {saldosContas:{blocos, contas...}} (reducer.js, chave "sc"). A 0.21.297 passava o módulo inteiro como saldosContas
// e NENHUMA conta da empresa resolvia (50 de 110 pagamentos Pix reais ficavam "sem chave"). Esta função é a única que monta o estado da rota, e o teste confere com o formato real do banco.
export function estadoDosModulos(m) {
  const x = m || {};
  return { saldosContas: (x.sc && x.sc.saldosContas) || {}, px: x.px || {}, cp: x.cp || {}, ff: x.ff || {}, pf: x.pf || {} };
}

const semAc = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
// banco sem complemento: "Caixa Econômica" e "Caixa" = "caixa"; "Nubank Casa" = "nubank"; "Sicredi - Pró Labore" e "Sicredi · Beaté" = "sicredi"
const bancoBase = (b) => semAc(b).replace(/^(conta\s+)?(banco\s+)?(d[oa]\s+)?/, "").split(/[\s·\-(]+/)[0] || "";
const tipoDe = (ch) => { const s = String(ch || "").trim(), d = s.replace(/\D/g, ""); if (s.indexOf("@") >= 0) return "EMAIL"; if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(s)) return "ALEATORIA"; if (d.length === 14) return "CNPJ"; if (d.length === 11) return "CPF"; return "TELEFONE"; };

// CONTA DA FAMÍLIA (30/11/2026, auditoria): o Direcionar grava "Sócio · Conta" (ex.: "Marcus · Conta Rebel Mode"). A leitura comum olha só o sócio e pega a PRIMEIRA chave com o nome dele,
// que pode ser de outra conta. Aqui vale só a conta escolhida: a chave da própria conta, ou a do prestador ligado a ela. Sem isso: "sem chave" (o financeiro cadastra), nunca a chave de outra conta.
// Devolve undefined quando o rótulo não é de conta da família (segue a leitura comum).
function contaDaFamilia(estado, rotulo) {
  const ix = String(rotulo).indexOf(" · "); if (ix < 0) return undefined;
  const pessoa = rotulo.slice(0, ix), conta = rotulo.slice(ix + 3);
  const cp = estado.cp || {}, ff = estado.ff || {};
  const d = (cp.destinos || []).find((x) => x && x.tipo === "FAMILIA" && x.personaId && semAc(x.nome) === semAc(pessoa));
  if (!d) return undefined;
  const num = d.numerarioNome || d.numerario || "";
  const cbs = (ff.contasBanc || []).filter((c) => c && c.ativo !== false && c.nome === conta);
  const cb = cbs.find((c) => c.personaId === d.personaId) || cbs[0];
  const prNome = !cb ? (ff.prest || []).find((p) => p && p.nome === conta) : null;   // o Direcionar também grava o nome do prestador no lugar da conta
  if (!cb && !prNome) return null;
  const banco = (cb && cb.banco) || "";
  if (cb && chaveValida(cb.chavePix)) return { chave: String(cb.chavePix).trim(), tipo: cb.chavePixTipo || tipoDe(cb.chavePix), empresa: d.nome, numerario: num, banco };
  if (prNome || cb.prestadorId) {
    const pr = prNome || (ff.prest || []).find((p) => p && p.id === cb.prestadorId);
    if (pr && chaveValida(pr.chavePix)) return { chave: String(pr.chavePix).trim(), tipo: pr.chavePixTipo || tipoDe(pr.chavePix), empresa: pr.nome, numerario: num, banco };
    const cch = cp.chaves || {}, k = pr ? Object.keys(cch).map((id) => cch[id]).filter((c) => c && (c.grupo === "ffp" || c.grupo === "prest") && chaveValida(c.chave) && semAc(c.nome) === semAc(pr.nome)) : [];
    if (k.length === 1) return { chave: String(k[0].chave).trim(), tipo: k[0].chaveTipo || tipoDe(k[0].chave), empresa: k[0].favorecido || pr.nome, numerario: num, banco: k[0].banco || banco };
  }
  // 05/12/2026 (auditoria de 03/12, pedido do Marcus): conta própria sem chave na conta → a chave da MESMA pessoa no MESMO banco (Controle de pagamentos › Chaves, "pes|Pessoa|Banco").
  // Ex.: "Marcus · Conta Marcus — Nubank" → chave "Marcus · Nubank". Nunca a chave de outro banco. Duas chaves no banco: vale a sem complemento ("Sicredi" ganha de "Sicredi · Beaté");
  // se ainda sobrar mais de uma, "sem chave" (o financeiro escolhe).
  if (cb && !cb.prestadorId) {
    const cch = cp.chaves || {}, base = bancoBase(cb.banco);
    let k = base ? Object.keys(cch).map((id) => cch[id]).filter((c) => c && c.grupo === "pes" && chaveValida(c.chave) && semAc(c.nome) === semAc(d.nome) && bancoBase(c.banco) === base) : [];
    if (k.length > 1) k = k.filter((c) => !/ · |\(/.test(String(c.banco || "")));
    if (k.length === 1) return { chave: String(k[0].chave).trim(), tipo: k[0].chaveTipo || tipoDe(k[0].chave), empresa: k[0].favorecido || d.nome, numerario: num, banco: k[0].banco || banco };
  }
  return { semChave: true, numerario: num, empresa: d.nome };
}

// linha do pedido (lancFin.linhas[i]) → {aguardando, contas:[{rotulo, valor, chave, tipo, empresa, numerario, banco, semChave}]}
// estado = {saldosContas, px, cp, ff, pf} (só leitura). Conta que o cadastro não acha volta com naoAchou:true (a tela avisa o financeiro; nunca inventa chave).
export function contasPixDaLinha(linha, estado) {
  if (!linha || linha.forma !== "pix") return { aguardando: false, contas: [], naoPix: true };
  if (!(contasDefinidas(linha) && contasEnviadas(linha))) return { aguardando: true, contas: [] };
  const contas = [];
  (linha.partes || []).forEach((p) => {
    String(p.descricao || "").split(" + ").forEach((rotulo) => {
      const fam = contaDaFamilia(estado || {}, rotulo);
      const d = fam === undefined ? dadosDaConta(estado, rotulo) : fam;
      const base = { rotulo, valor: (linha.partes || []).length === 1 ? Number(linha.valor) || 0 : Number(p.valor) || 0 };
      if (!d) contas.push({ ...base, naoAchou: true });
      else if (d.semChave) contas.push({ ...base, semChave: true, empresa: d.empresa || "", numerario: d.numerario || "" });
      else contas.push({ ...base, chave: d.chave, tipo: d.tipo || "", empresa: d.empresa || "", numerario: d.numerario || "", banco: d.banco || "" });
    });
  });
  return { aguardando: false, contas };
}
