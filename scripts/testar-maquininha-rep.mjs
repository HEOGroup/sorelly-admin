// Teste isolado (sem banco) da regra da MAQUININHA DA REPRESENTANTE (08/12/2026). Uso: node scripts/testar-maquininha-rep.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { destinoMaqRep } = await jiti.import("@/apps/montagem/domain/maquininha-rep.js");
let ok = 0, falha = 0; const t = (n, c) => { if (c) ok++; else { falha++; console.log("FALHOU:", n); } };
const s = { lp: { meios: [{ id: "MV", tipo: "MAQUININHA", nome: "Sicredi 59 · Vanessa", cnpjId: "59" }, { id: "MA", tipo: "MAQUININHA", nome: "Sicredi 67 (Axis) · Anne", cnpjId: "67" }, { id: "MB", tipo: "MAQUININHA", nome: "Safra · Bruna", cnpjId: "46" }, { id: "MX", tipo: "MAQUININHA", nome: "Bradesco · Sem", cnpjId: "" }, { id: "MI", tipo: "MAQUININHA", nome: "Itaú · Inativa", cnpjId: "34", ativo: false }, { id: "MGETNET", tipo: "MAQUININHA", nome: "Getnet", cnpjId: "" }],
  vinculos: [{ representante: "Vanessa", maquininhaId: "MV" }, { representante: "Anne", maquininhaId: "MA" }, { representante: "Anne", maquininhaId: "MB" }, { representante: "Sem", maquininhaId: "MX" }, { representante: "Ina", maquininhaId: "MI" }, { representante: "Veri", maquininhaId: "MGETNET" }] },
  cp: { destinos: [{ id: "D34", tipo: "CNPJ", nome: "CNPJ 34 · Sorelly", cnpjId: "34" }, { id: "D46", tipo: "CNPJ", nome: "CNPJ 46 · Mayz", cnpjId: "46" }, { id: "D59", tipo: "CNPJ", nome: "CNPJ 59 · Serenity", cnpjId: "59" }, { id: "D67", tipo: "CNPJ", nome: "CNPJ 67 · Axis", cnpjId: "67" }, { id: "ITM", tipo: "CNPJ", nome: "Itaú Marco PJ", cnpjId: "ITM" }] }, dp: { auto: {} } };
let r;
r = destinoMaqRep(s, "Vanessa", ""); t("1 uma máquina, sem escolha → CNPJ 59", r.ok && r.destinoId === "D59" && /Vanessa/.test(r.descricao));
r = destinoMaqRep(s, "Anne", "Sicredi 67 (Axis) · Anne"); t("2 várias máquinas, escolhida 67", r.ok && r.destinoId === "D67");
r = destinoMaqRep(s, "Anne", "Safra · Bruna"); t("3 várias máquinas, escolhida 46", r.ok && r.destinoId === "D46");
r = destinoMaqRep(s, "Anne", ""); t("4 várias máquinas sem escolha → exceção", !r.ok && /2 maquininhas/.test(r.motivo));
r = destinoMaqRep(s, "Veri", "CRÉDITO - GETNET - P"); t("5 Getnet/Pontual vinculada → destino da Getnet (Itaú Marco PJ)", r.ok && r.destinoId === "ITM");
r = destinoMaqRep(s, "Vanessa", "CRÉDITO - GETNET - P"); t("5b Getnet fora do cadastro dela → exceção", !r.ok && /cadastro/.test(r.motivo));
r = destinoMaqRep(Object.assign({}, s, { dp: { auto: { getnetDestino: { destinoId: "D34", conta: "X" } } } }), "Veri", "DÉBITO - GETNET - P"); t("6 Getnet com conta fixa cadastrada", r.ok && r.destinoId === "D34" && r.conta === "X");
r = destinoMaqRep(s, "Vanessa", "CRÉDITO - SICREDI - SERENITY - 59"); t("7 conta com o CNPJ da máquina dela", r.ok && r.destinoId === "D59");
r = destinoMaqRep(s, "Vanessa", "CRÉDITO - SAFRA - 46"); t("7b CNPJ sem máquina dela → exceção", !r.ok && !r.destinoId);
r = destinoMaqRep(s, "Vanessa", "Safra · Bruna"); t("7c máquina de outra representante → exceção", !r.ok && !r.destinoId);
r = destinoMaqRep(s, "Sem", ""); t("8 máquina sem CNPJ → exceção", !r.ok && /sem CNPJ/.test(r.motivo));
r = destinoMaqRep(s, "Ina", ""); t("9 máquina inativa → exceção", !r.ok && /inativa/.test(r.motivo));
r = destinoMaqRep(s, "Ninguém", ""); t("10 sem máquina cadastrada → exceção", !r.ok && /sem maquininha/.test(r.motivo));
r = destinoMaqRep(s, "Vanessa", "CRÉDITO - CIELO - P"); t("11 conta sem CNPJ → exceção, sem inventar", !r.ok && !r.destinoId);
r = destinoMaqRep({ lp: s.lp, cp: { destinos: [] }, dp: {} }, "Vanessa", ""); t("12 sem destino ativo do CNPJ → exceção", !r.ok && /Sem destino ativo/.test(r.motivo));
r = destinoMaqRep({ lp: s.lp, cp: { destinos: [] }, dp: {} }, "Veri", "GETNET"); t("13 Getnet sem destino → exceção", !r.ok && /Getnet/.test(r.motivo));
// etapa no Direcionar (mesma regra de pages/DirecionarPix.js: temCompMq)
const temCompMq = (x, l) => { if (x.comprovante && x.comprovante.nome) return true; const qs = l && x.pid ? (l.linhas || []).filter((q) => q.pid === x.pid && !q.isento) : []; return qs.length > 0 && qs.every((q) => (q.partes || []).length > 0 && q.partes.every((p) => !!p.ok || !!p.comprovante)); };
const et = (x, l) => (x.semDirecionamento ? (x.forma === "maquininha" && !temCompMq(x, l) ? 1 : 2) : -1);
const lf = (comp) => ({ linhas: [{ pid: "p1", partes: [{ valor: 10, ok: false, comprovante: comp ? { nome: "c" } : null }] }] });
t("14 sem comprovante → Direcionados", et({ forma: "maquininha", semDirecionamento: true, pid: "p1" }, lf(false)) === 1);
t("15 com comprovante na linha → Conferência", et({ forma: "maquininha", semDirecionamento: true, pid: "p1" }, lf(true)) === 2);
t("16 comprovante chega depois no pedido → Conferência", et({ forma: "maquininha", semDirecionamento: true, pid: "p1", comprovante: { nome: "c" } }, lf(false)) === 2);
t("17 Pix já pago continua em Conferência", et({ forma: "pix", semDirecionamento: true, pid: "p1" }, lf(false)) === 2);
// 08/12/2026: cadastro oficial por código (duas Jessicas nunca dividem a máquina; sem máquina = nada oferecido)
{ const { cadastroDaRep, maqsDaRep } = await jiti.import("@/apps/montagem/domain/maquininha-rep.js");
  const lpC = { meios: [{ id: "M67", tipo: "MAQUININHA", nome: "Sicredi 67 · Jessica", cnpjId: "67" }, { id: "L59", tipo: "LINK", nome: "Link 59", cnpjId: "59" }, { id: "MX", tipo: "MAQUININHA", nome: "Velha", cnpjId: "59", ativo: false }],
    vinculos: [{ representante: "Jessica Castro", repCod: "EG", maquininhaId: "M67", linkId: "L59" }, { representante: "Jessica Tobias", repCod: "FX", maquininhaId: "", linkId: "" }, { representante: "Nagela", repCod: "63", maquininhaId: "MX", linkId: "L59" }] };
  t("18 código oficial acha só a máquina dela", cadastroDaRep(lpC, "Jessica Castro Reis", ["EG"]).maquininhas.map((m) => m.id).join() === "M67");
  t("19 a outra Jessica não herda a máquina", cadastroDaRep(lpC, "Jessica Tobias da Silva", ["FX"]).maquininhas.length === 0 && maqsDaRep(lpC, "Jessica Tobias").length === 0);
  t("20 nome sozinho 'Jessica' não escolhe por código errado", cadastroDaRep(lpC, "Jessica Tobias", ["FX"]).link === null);
  t("21 máquina inativa não é oferecida; link do cadastro aparece", cadastroDaRep(lpC, "Nagela", ["63"]).maquininhas.length === 0 && cadastroDaRep(lpC, "Nagela", []).link.id === "L59");
  t("22 sem vínculo: achou = false", cadastroDaRep(lpC, "Fulana", []).achou === false); }
console.log("maquininha da representante:", ok, "OK,", falha, "falha(s)"); process.exit(falha ? 1 : 0);
