// Teste isolado (sem banco) do AJUSTE DE COMISSÃO (09/12/2026). Uso: node scripts/testar-ajuste-comissao.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { calcularAjusteComissao } = await jiti.import("@/apps/montagem/domain/ajuste-comissao.js");
let ok = 0, falha = 0; const t = (n, c) => { if (c) ok++; else { falha++; console.log("FALHOU:", n); } };
const base = { comissaoOriginal: 280, valorDevido: 520, pagoComprovado: 520, comprovado: true, atribuivelComissao: true, confirmadaPelaDirecao: true, motivo: "Brindes pagos pela representante", por: "Marcus Hess", ts: 1000, comissaoMin: 0, comissaoMax: 400, diferencaBrinde: 30 };

// 1. pagou MAIS: a comissão cai e o devido sobe até o pago
let r = calcularAjusteComissao({ ...base, pagoComprovado: 540 });
t("mais: ok", r.ok && !r.igual);
t("mais: comissão cai 20", r.diferenca === 20 && r.comissaoAjustada === 260 && r.comissaoOriginal === 280);
t("mais: devido = pago", r.novoValorDevido === 540);
t("mais: não vira Diferença de brinde", r.classificarComoDiferencaBrinde === false);
t("mais: histórico", r.historico.por === "Marcus Hess" && r.historico.motivo && r.historico.antes.comissao === 280 && r.historico.depois.comissao === 260 && r.historico.antes.valorDevido === 520 && r.historico.depois.valorDevido === 540);

// 2. pagou MENOS: a comissão sobe e o devido cai até o pago
r = calcularAjusteComissao({ ...base, pagoComprovado: 505.5 });
t("menos: ok", r.ok && r.diferenca === -14.5 && r.comissaoAjustada === 294.5 && r.novoValorDevido === 505.5);

// 3. centavos: sem erro de ponto flutuante
r = calcularAjusteComissao({ ...base, comissaoOriginal: 100.1, valorDevido: 200.2, pagoComprovado: 200.3, diferencaBrinde: 1 });
t("centavos", r.ok && r.comissaoAjustada === 100 && r.novoValorDevido === 200.3);

// 4. sem diferença: nada muda
r = calcularAjusteComissao(base);
t("igual", r.ok && r.igual && r.comissaoAjustada === 280 && r.novoValorDevido === 520);

// 5. bloqueios: viram pendência, nunca fecham à força
const bloqueia = (nome, x) => { const q = calcularAjusteComissao({ ...base, pagoComprovado: 540, ...x }); t("bloqueia " + nome, q.ok === false && q.pendencia === true && !!q.erro); };
bloqueia("sem ação explícita", { confirmadaPelaDirecao: false });
bloqueia("sem motivo", { motivo: "  " });
bloqueia("não atribuível à comissão", { atribuivelComissao: false });
bloqueia("divergência bancária", { divergenciaBancaria: true });
bloqueia("duplicidade", { duplicidade: true });
bloqueia("outro débito", { outroDebito: true });
bloqueia("sem comprovante", { comprovado: false });
bloqueia("sem valor pago", { pagoComprovado: 0, comprovado: true });
bloqueia("sem limite oficial", { comissaoMax: 0 });
bloqueia("diferença maior que a de brinde", { pagoComprovado: 600 });
bloqueia("passa do limite máximo", { comissaoOriginal: 399, valorDevido: 520, pagoComprovado: 500, diferencaBrinde: 100 });
bloqueia("comissão abaixo do mínimo", { comissaoOriginal: 10, pagoComprovado: 540, diferencaBrinde: 100 });

// 6. a entrada não é alterada
const e0 = { ...base, pagoComprovado: 540 }, copia = JSON.stringify(e0); calcularAjusteComissao(e0);
t("entrada intacta", JSON.stringify(e0) === copia);

console.log(`ajuste de comissão: ${ok} OK, ${falha} falha(s)`);
process.exit(falha ? 1 : 0);
