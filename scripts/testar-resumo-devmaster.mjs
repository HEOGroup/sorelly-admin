// Resumo geral (Lucas, 22/12/2026): marca Devmaster por linha e total só do que ficou no filtro.
// Rodar: node --import ./scripts/lib/alias-src.mjs scripts/testar-resumo-devmaster.mjs
import fs from "node:fs";
import * as D0 from "@/apps/montagem/domain/pf-devmaster";
import * as M0 from "@/apps/montagem/domain/pf";
import * as S0 from "@/apps/montagem/lib/estado-patch";
const D = D0.marcarDev ? D0 : D0.default, M = M0.pfReduz ? M0 : M0.default, S = S0.diff ? S0 : S0.default;
let ok = 0, ruim = 0; const t = (n, c, x) => { if (c) ok++; else { ruim++; console.log("FALHOU: " + n + (x !== undefined ? " · " + JSON.stringify(x) : "")); } };
const copia = (x) => JSON.parse(JSON.stringify(x)), MES = "2026-12", EM = "2026-12-22T19:00:00.000Z";
const L = [{ id: "j|1|a", tipo: "Fornecedor", total: 100.1, pago: 100.1, aberto: 0 }, { id: "j|2|a", tipo: "Representante", total: 50.2, pago: 20, aberto: 30.2 }, { id: "j|2|b", tipo: "Representante", total: 10, pago: 10, aberto: 0 }];
const SUB = { id: "sub|Rep", sub: true, tipo: "Representante", total: 60.2, pago: 30, aberto: 30.2 };

// 1. total do filtro
t("1a sem filtro soma tudo", JSON.stringify(D.somaLinhas(D.soFiltradas(L, null))) === JSON.stringify({ total: 160.3, pago: 130.1, aberto: 30.2 }), D.somaLinhas(L));
t("1b só representante", JSON.stringify(D.somaLinhas(D.soFiltradas(L, ["j|2|a", "j|2|b"]))) === JSON.stringify({ total: 60.2, pago: 30, aberto: 30.2 }));
t("1c linha de total do fornecedor não soma duas vezes", D.somaLinhas(D.soFiltradas(L.concat([SUB]), null)).total === 160.3);
t("1d filtro sem nenhuma linha dá zero", D.somaLinhas(D.soFiltradas(L, [])).total === 0);

// 2. marcar e desmarcar
const pf = {}; D.marcarDev(pf, MES, [L[1]], true, "Lucas", EM);
const s1 = D.situacaoDev(pf, MES, L[1]);
t("2a marcada: trava e guarda quem, quando e o valor", s1.trava && s1.todas && s1.marca.por === "Lucas" && s1.marca.em === EM && s1.marca.total === 50.2 && s1.marca.pago === 20, s1);
t("2b as outras linhas continuam livres", !D.situacaoDev(pf, MES, L[0]).trava && !D.situacaoDev(pf, MES, L[2]).trava);
t("2c a mesma conta em outro mês é outra linha", !D.situacaoDev(pf, "2027-01", L[1]).trava);
t("2d marcar de novo não troca quem marcou", (D.marcarDev(pf, MES, [L[1]], true, "Outro", "x"), D.situacaoDev(pf, MES, L[1]).marca.por === "Lucas"));
t("2e texto do filtro", D.textoDev(s1) === "Conferido" && D.textoDev(D.situacaoDev(pf, MES, L[0])) === "Não conferido");
D.marcarDev(pf, MES, [L[1]], false, "Lucas", EM);
t("2f desmarcada: abre de novo e não deixa resto", !D.situacaoDev(pf, MES, L[1]).trava && Object.keys(pf.devmaster).length === 0);
t("2g linha de total nunca trava", !D.situacaoDev(pf, MES, SUB).trava);
t("2h pf sem marca nenhuma não quebra", !D.situacaoDev({}, MES, L[0]).trava && !D.situacaoDev(null, MES, L[0]).trava);

// 3. vista "Só total": uma linha junta várias contas
const junta = { id: "tot|Rep", ids: ["j|2|a", "j|2|b"] }, p3 = {};
D.marcarDev(p3, MES, [L[1]], true, "Lucas", EM); let j = D.situacaoDev(p3, MES, junta);
t("3a uma de duas marcada: em parte, e a linha já não abre", j.trava && !j.todas && D.textoDev(j) === "Conferido em parte", j);
D.marcarDev(p3, MES, [L[1], L[2]], true, "Lucas", EM); j = D.situacaoDev(p3, MES, junta);
t("3b marcar a linha marca as duas", j.todas && D.situacaoDev(p3, MES, L[2]).todas);
D.marcarDev(p3, MES, [L[1], L[2]], false, "Lucas", EM); t("3c desmarcar a linha solta as duas", !D.situacaoDev(p3, MES, L[1]).trava && !D.situacaoDev(p3, MES, L[2]).trava);

// 4. gravação de verdade: a marca não mexe em valor e duas pessoas marcam ao mesmo tempo
const v = M.pfVazio(), base = M.pfReduz({ pf: { ...v, fornecedores: [{ id: 3, nome: "Prestadora Teste", tipo: "prestador", cat: "Produção de peças", ciclo: { cortes: [31], prazoDias: 0, periodicidade: "venc" } }], pedidos: [{ id: 1, fornId: 3, numero: "C1", cnpj: "Sem NF", nfTipo: "sem", total: 100, comNF: 0, semNF: 100, data: "2026-12-30", parcelas: [{ forma: "pix_revendedora", venc: "2026-12-30", valor: 100, conta: "—", status: "Previsto" }] }] } }, { type: "PF", op: "mut", fn: () => {} }).patch.pf;
const marca = (de, l, m, por) => M.pfReduz({ pf: de }, { type: "PF", op: "mut", por, fn: (p) => D.marcarDev(p, MES, [l], m, por, EM) }).patch.pf;
const inicio = marca(base, L[2], true, "Lucas");   // a lista já existe no banco (só não existe antes da primeira marca de todas)
const a = marca(inicio, L[0], true, "Ana"), b = marca(inicio, L[1], true, "Bia"), sem = (x) => { const c = copia(x); delete c.devmaster; return JSON.stringify(c); };
t("4a marcar só acrescenta a marca", sem(a) === sem(base) && Object.keys(a.devmaster).length === 2);
const banco = S.aplicar(S.aplicar(copia(inicio), S.diff(inicio, a)), S.diff(inicio, b));
t("4b duas pessoas ao mesmo tempo: ficam as duas marcas", Object.keys(banco.devmaster || {}).length === 3, banco.devmaster);
const a2 = copia(banco), a3 = marca(a2, L[0], false, "Ana"), banco2 = S.aplicar(copia(banco), S.diff(a2, a3));
t("4c desmarcar sai do banco e a outra fica", Object.keys(banco2.devmaster).length === 2 && !D.situacaoDev(banco2, MES, L[0]).trava && D.situacaoDev(banco2, MES, L[1]).trava, banco2.devmaster);

// 5. a tela usa a regra
const tela = fs.readFileSync(new URL("../src/apps/montagem/pages/pf/Resumo.js", import.meta.url), "utf8");
t("5a o rodapé soma as linhas filtradas da tabela", tela.includes("var rodape = function(ls){ var t0 = somaLinhas(soFiltradas(ls, null));"));
t("5b Sorelly + Família usa o filtro dos dois blocos", tela.includes('soFiltradas(visF, idsDoBloco("f"))') && tela.includes('soFiltradas(visP, idsDoBloco("p"))'));
t("5c Devmaster vem logo depois de Saldo", /t:"Saldo"[^\n]*?\}, \{k:"dev", t:"Devmaster"/.test(tela));
t("5d linha marcada não abre nem fica aberta", tela.includes("if(l.sitDev.trava){ aviso(") && tela.includes("!l.sub && !l.sitDev.trava; }) : null;"));
console.log(ruim ? ruim + " falha(s), " + ok + " OK" : "TUDO CERTO: " + ok + " verificações"); process.exit(ruim ? 1 : 0);
