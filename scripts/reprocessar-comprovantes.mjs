// Reprocessa SÓ a validação (sem IA, sem chave, sem banco) a partir do cache de leituras em C:\Sorelly\lote-comprovantes. Uso: node scripts/reprocessar-comprovantes.mjs
import { createJiti } from "jiti";
import path from "node:path";
import fs from "node:fs";
const raiz = process.cwd(), pasta = "C:/Sorelly/lote-comprovantes";
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true, fsCache: false, moduleCache: false });
const { conferir, ROTULO } = await jiti.import("@/apps/montagem/domain/comprovante-conferir");
// 20/12/2026: cadastro único de beneficiários Pix. Com cp.json na pasta do lote (módulo cp exportado da 3110), vale a mesma regra da tela e do robô; sem ele, só o legado.
const { opcoesConferir } = await jiti.import("@/apps/montagem/domain/beneficiarios-pix");
const opcBenef = opcoesConferir(fs.existsSync(path.join(pasta, "cp.json")) ? JSON.parse(fs.readFileSync(path.join(pasta, "cp.json"), "utf8")) : null);
const plano = JSON.parse(fs.readFileSync(path.join(pasta, "plano.json"), "utf8")), cache = JSON.parse(fs.readFileSync(path.join(pasta, "leituras.json"), "utf8"));
const vistos = {}; Object.keys(cache).forEach((a) => { const x = cache[a] && cache[a].txid; if (x) { const k = String(x).replace(/\s/g, ""); (vistos[k] = vistos[k] || []).push(a); } });
const res = [];
plano.partes.forEach((p) => { const L = cache[p.arq]; if (!L) return;
  const an = conferir({ id: p.lf + "|" + p.parte, arq: p.arq, valorCent: Math.round(p.valor * 100), forma: p.forma, descricao: p.desc, parcelas: p.parcelas }, L, plano.grupos[p.arq] || [], vistos, opcBenef);
  res.push({ lf: p.lf, rev: p.rev, parte: p.parte, valor: p.valor, forma: p.forma, desc: p.desc, arq: p.arq, estado: an.estado, canal: an.canal, contaSug: an.contaSug || "", lido: { valor: L.valor, modalidade: L.modalidade, parcelas: L.parcelas, benef: L.beneficiario, adq: L.adquirente, situacao: L.situacao }, achados: an.achados.map((x) => x.t) }); });
fs.writeFileSync(path.join(pasta, "resultado.json"), JSON.stringify(res, null, 1));
const nao = plano.partes.filter((p) => !cache[p.arq]).length;
const R = (c) => "R$ " + (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }), n2 = (v) => v.toFixed(2).replace(".", ",");
const soma = (l) => Math.round(l.reduce((s, x) => s + x.valor, 0) * 100);
// parcelamento: informado pelo Admin em 2x ou mais x padrão provável (Admin em 1x)
const parc = res.filter((x) => x.estado === "parcelas_divergente");
const parcPadrao = parc.filter((x) => /padrão do sistema/.test(x.achados.join(" "))), parcReal = parc.filter((x) => !/padrão do sistema/.test(x.achados.join(" ")));
const L = [["Compatíveis", "compativel"], ["Conta identificada (conta vazia no Admin)", "conta_sugerida"], ["Conta divergente", "conta_divergente"], ["Valor divergente (dinheiro)", "valor_divergente"], ["Parcelamento divergente", "parcelas_divergente"], ["Possível duplicidade", "duplicidade"], ["Revisão manual", "revisao"]];
const out = ["RELATÓRIO ATUALIZADO (só recomenda; nada foi confirmado). Comprovantes lidos: " + Object.keys(cache).length + " | pagamentos sem leitura: " + nao, ""];
L.forEach(([t, k]) => { const l = res.filter((x) => x.estado === k); out.push(t + ": " + l.length + " pagamentos, " + R(soma(l))); });
out.push("  Parcelamento: Admin em 1x (padrão provável): " + parcPadrao.length + " (" + R(soma(parcPadrao)) + ") | Admin informou 2x ou mais: " + parcReal.length + " (" + R(soma(parcReal)) + ")");
const compTodos = res.filter((x) => x.estado === "compativel"), pont = compTodos.filter((x) => x.canal === "pontual"), comp = compTodos.filter((x) => x.canal !== "pontual");   // Getnet/Pontual fica CONDICIONADO à validação do estabelecimento (Marcus, 05/12/2026)
out.push("", "Compatíveis firmes (sem Getnet): " + comp.length + " pagamentos, " + R(soma(comp)));
out.push("CONDICIONADOS à validação do estabelecimento Pontual (Getnet): " + pont.length + " pagamentos, " + R(soma(pont)));
const por = {}; res.forEach((x) => { (por[x.lf] = por[x.lf] || []).push(x); });
const inteiros = Object.keys(por).filter((k) => por[k].every((x) => x.estado === "compativel") && !plano.partes.some((p) => p.lf === k && !cache[p.arq]));
out.push("Acertos com TODAS as partes compatíveis: " + inteiros.length + " (" + R(soma(inteiros.flatMap((k) => por[k]))) + ")");
const parcial = new Set(comp.map((x) => x.lf).filter((k) => !inteiros.includes(k)));
out.push("Pagamentos compatíveis em acertos parcialmente pendentes: " + comp.filter((x) => parcial.has(x.lf)).length + " (" + R(soma(comp.filter((x) => parcial.has(x.lf)))) + ")");
fs.writeFileSync(path.join(pasta, "relatorio.txt"), out.join("\n"));
const csv = (nome, l, cols) => fs.writeFileSync(path.join(pasta, nome), "\ufeff" + cols.join(";") + "\n" + l.map((x) => [x.estado, x.lf, x.rev, x.parte, n2(x.valor), x.lido.valor == null ? "" : n2(Number(x.lido.valor)), x.lido.parcelas, x.desc, x.contaSug, x.canal || "", x.achados.join(" / ")].join(";")).join("\n"));
const cab = ["estado", "acerto", "revendedora", "parte", "valor_admin", "valor_lido", "parcelas_lidas", "conta_admin", "conta_sugerida", "canal", "achados"];
csv("confirmacao-pagamentos-compativeis.csv", comp, cab);
csv("condicionados-getnet-pontual.csv", pont, cab);
csv("divergencias.csv", res.filter((x) => x.estado !== "compativel"), cab);
// beneficiários externos recorrentes na revisão (candidatos a apelido de fornecedor; só o Financeiro confirma)
const ben = {}; res.filter((x) => x.estado === "revisao" && x.achados.join(" ").includes("nome não bate")).forEach((x) => { const b = x.lido.benef || {}, k = (x.desc || "").slice(0, 20) + " => " + (b.nome || "") + " " + (b.doc || ""); ben[k] = (ben[k] || 0) + 1; });
fs.writeFileSync(path.join(pasta, "fornecedores-candidatos.txt"), Object.entries(ben).sort((a, b) => b[1] - a[1]).map(([k, n]) => n + "x  " + k).join("\n"));
out.forEach((l) => console.log(l));
process.exit(0);
