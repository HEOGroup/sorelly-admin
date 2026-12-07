// CONFERE (e, com --aplicar, acerta) a marca "brinde pago ou isento à parte" dos acertos do atendimento interno (direção, 07/12/2026, auditoria financeira).
// A marca (registro.brindeAParte) vem do lançamento gravado em pag (linha "brinde"); quem grava é o servidor (src/server/brinde-a-parte.js). Este script é a rede de segurança:
// lista os acertos cuja marca está diferente do lançamento e, com --aplicar, manda o servidor remarcar (a mesma gravação oficial, registrada no histórico). Nunca muda outro campo.
// Uso (ensaio, só leitura):  node --env-file=.env.local scripts/conferir-brinde-a-parte.mjs
// Uso (grava):               node --env-file=.env.local scripts/conferir-brinde-a-parte.mjs --aplicar --copia=C:/caminho/copia.json
// Saída 0 = conferido (ensaio) ou aplicado e conferido de novo · saída 1 = erro ou sobrou diferença depois de aplicar.
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { consulta } = await jiti.import("@/server/db.js");
const { gravarModulo } = await jiti.import("@/server/estado-modulo");
const { brindeAParteDoLanc } = await jiti.import("@/apps/montagem/domain/atendimento-interno");
const { comMarca, chaveDoLanc, mesmoBrinde } = await jiti.import("@/server/brinde-a-parte");
const cms = await jiti.import("@/apps/montagem/domain/comissoes");

const aplicar = process.argv.includes("--aplicar"), copiaArg = (process.argv.find((a) => a.startsWith("--copia=")) || "").slice(8);
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100, brl = (n) => "R$ " + r2(n).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
// campos pesados (fotos, assinatura, memória da conta) ficam de fora da leitura: a conta da dívida não usa
const PESADOS = ["formSnapshot", "memoria", "assinatura", "pecasVendidas", "pecasBrinde", "pecasTrocas", "brindesLancados", "brindesSemDireito", "regrasNovas", "expositoresMarcados"];

async function ler() {
  const a = await consulta(`select e.key, e.value - $1::text[] as reg from sorelly.estado_modulo m, jsonb_each(m.conteudo) e
    where m.modulo = 'aci' and e.key like 'a\\_%' and jsonb_typeof(e.value) = 'object' and e.value->>'tipo' = 'acerto' and e.value->>'origem' = 'interno' and e.value->>'internoId' is not null
      and coalesce(e.value->>'_apagado', '') <> 'true' and coalesce(e.value->>'cancelado', '') <> 'true'`, [PESADOS]);
  const porInt = {}; a.rows.forEach((x) => { (porInt[x.reg.internoId] = porInt[x.reg.internoId] || []).push(x.key); });   // acertos vivos por atendimento (registro repetido só recebe a marca se a diferença for a do lançamento)
  a.rows = a.rows.filter((x) => x.reg.excedenteBrinde > 0 || "brindeAParte" in x.reg);
  const ids = [...new Set(a.rows.map((x) => chaveDoLanc(x.reg.internoId)))];
  const p = ids.length ? await consulta("select e.key, e.value from sorelly.estado_modulo m, jsonb_each(m.conteudo) e where m.modulo = 'pag' and e.key = any($1::text[])", [ids]) : { rows: [] };
  const lfs = {}; p.rows.forEach((x) => { lfs[x.key] = x.value; });
  return a.rows.map((x) => { const reg = x.reg, b = brindeAParteDoLanc(lfs[chaveDoLanc(reg.internoId)]), repetido = porInt[reg.internoId].length > 1, vale = reg.excedenteBrinde > 0 && (mesmoBrinde(reg, b) || !repetido);
    const certo = comMarca(reg, vale ? b : null);
    return { chave: x.key, reg, certo, muda: certo !== reg, temLanc: !!lfs[chaveDoLanc(reg.internoId)], repetido, lanc: b }; });
}
const txt = (b) => (b ? "pago " + brl(b.pago) + " · isento " + brl(b.isento) : "sem marca");

const sem = (r) => Object.assign({}, r, { brindeAParte: undefined });
let linhas = await ler();
const mudam = linhas.filter((x) => x.muda);
console.log("Acertos do atendimento interno com diferença de brinde: " + linhas.length + " · sem lançamento em pag: " + linhas.filter((x) => !x.temLanc).length);
console.log("Marca diferente do lançamento: " + mudam.length);
let antes = 0, depois = 0;
mudam.forEach((x) => { const f0 = cms.faltaDe(x.reg), f1 = cms.faltaDe(x.certo); antes = r2(antes + f0); depois = r2(depois + f1);
  console.log("  " + x.chave + " · " + (x.reg.data || "") + " · " + String(x.reg.rev || "").slice(0, 40) + " · diferença do brinde " + brl(x.reg.excedenteBrinde) + " · marca: " + txt(x.reg.brindeAParte) + " → " + txt(x.certo.brindeAParte) + " · falta: " + brl(f0) + " → " + brl(f1)); });
console.log("Falta somada nesses acertos: " + brl(antes) + " → " + brl(depois) + " (dívida falsa que sai: " + brl(antes - depois) + ")");
const faltaTotal = r2(linhas.reduce((t, x) => t + cms.faltaDe(x.certo), 0));
console.log("Falta que CONTINUA nos " + linhas.length + " acertos, já com a marca certa: " + brl(faltaTotal) + " em " + linhas.filter((x) => cms.faltaDe(x.certo) > 0.009).length + " acerto(s)");
linhas.filter((x) => cms.faltaDe(x.certo) > 0.009).forEach((x) => console.log("  continua: " + x.chave + " · " + (x.reg.data || "") + " · " + String(x.reg.rev || "").slice(0, 40) + " · falta " + brl(cms.faltaDe(x.certo)) + " · diferença do brinde " + brl(x.reg.excedenteBrinde) + " · lançamento: cobrado " + brl(x.lanc.total) + ", pago " + brl(x.lanc.pago) + ", isento " + brl(x.lanc.isento) + (x.repetido ? " · REGISTRO REPETIDO do mesmo atendimento" : "")));
const dobro = linhas.filter((x) => { const s0 = sem(x.reg); return x.lanc.pago > 0.004 && r2(cms.devidoDe(s0) - cms.pagoDe(s0)) < x.lanc.pago - 0.005 && !x.repetido; });
console.log("Diferença do brinde paga à parte E também dentro dos pagamentos do acerto (possível cobrança em dobro, só lista): " + dobro.length);
dobro.forEach((x) => { const s0 = sem(x.reg); console.log("  conferir: " + x.chave + " · " + (x.reg.data || "") + " · " + String(x.reg.rev || "").slice(0, 40) + " · devido " + brl(cms.devidoDe(s0)) + " · pago no acerto " + brl(cms.pagoDe(s0)) + " · brinde pago à parte " + brl(x.lanc.pago)); });
// conferência de segurança da conta: a marca nunca aumenta a falta, nunca cria pagamento acima do devido
const ruins = linhas.filter((x) => { const s0 = sem(x.certo), folga = Math.max(0, r2(cms.devidoDe(s0) - cms.pagoDe(s0)));
  return cms.faltaDe(x.certo) > cms.faltaDe(s0) + 0.005 || r2(cms.pagoDe(x.certo) - cms.pagoDe(s0)) > folga + 0.005 || r2(cms.devidoDe(s0) - cms.devidoDe(x.certo)) > folga + 0.005; });
if (ruins.length) { console.log("ERRO: a marca piorou a conta em " + ruins.length + " acerto(s): " + ruins.map((x) => x.chave).join(", ")); process.exit(1); }

if (!aplicar) { console.log(mudam.length ? "ENSAIO: nada foi gravado. Para gravar: --aplicar --copia=<arquivo>" : "CONFERIDO: todas as marcas batem com o lançamento."); process.exit(0); }
if (!mudam.length) { console.log("CONFERIDO: nada a gravar."); process.exit(0); }
if (!copiaArg) { console.log("ERRO: informe --copia=<arquivo> para guardar os registros de antes."); process.exit(1); }
fs.writeFileSync(copiaArg, JSON.stringify({ em: new Date().toISOString(), registros: mudam.map((x) => ({ chave: x.chave, antes: x.reg, marcaNova: x.certo.brindeAParte || null })) }, null, 1));
console.log("Cópia de antes gravada em " + copiaArg);
const chaves = mudam.map((x) => x.chave);
for (let i = 0; i < chaves.length; i += 15) {
  const lote = {}; chaves.slice(i, i + 15).forEach((k) => { lote[k] = {}; });
  const v = await gravarModulo("aci", lote, "chaves", "servidor:brinde-a-parte", undefined, { soMarcaBrinde: true });
  console.log("  gravado lote de " + Object.keys(lote).length + " · aci versão " + v);
}
linhas = await ler();
const sobrou = linhas.filter((x) => x.muda);
console.log(sobrou.length ? "ERRO: ainda há " + sobrou.length + " marca(s) diferente(s): " + sobrou.map((x) => x.chave).join(", ") : "APLICADO E CONFERIDO: " + chaves.length + " acerto(s) remarcado(s), nenhuma diferença restante.");
process.exit(sobrou.length ? 1 : 0);
