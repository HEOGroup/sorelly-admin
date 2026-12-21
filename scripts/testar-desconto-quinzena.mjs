// Teste do DESCONTO DO MÊS ANTERIOR NA QUINZENA (Lucas, 21/12/2026, Office Graf). Fornecedor e valores FICTÍCIOS. Sem banco, nada grava.
// Uma data quitada com o desconto do que foi pago a mais no mês anterior não reabre quando entra Pix na data seguinte, e o Pix novo fica inteiro. O que falta no total nunca muda.
// Uso: node scripts/testar-desconto-quinzena.mjs
import path from "node:path";
import { createJiti } from "jiti";
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, removeEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(process.cwd(), "x.js"), { alias: { "@": path.join(process.cwd(), "src") }, interopDefault: true });
const P = await jiti.import("@/apps/montagem/domain/pf");
const { novo } = await jiti.import("@/apps/montagem/state/store");
let ok = 0, falha = 0; const t = (n, c, x) => { if(c) ok++; else { falha++; console.log("  FALHA "+n+(x!==undefined ? " -> "+JSON.stringify(x) : "")); } };
const FID = 990, base = novo().pf, K = (d) => FID+"|"+d, eq = (a, b) => Math.abs(a-b)<0.005;
const N30 = "2026-11-30", D15 = "2026-12-15", D31 = "2026-12-31", J15 = "2027-01-15", J31 = "2027-01-31", DATAS = [N30, D15, D31, J15, J31];
let seq = 0; const pix = (limite, valor, extra) => Object.assign({ id:880000+(++seq), fornId:FID, chave:K(limite), mes:limite.slice(0, 7), limite, data:limite, revendedora:"Teste "+seq, valor, conta:"—", arqNome:"", arqTipo:"", arqData:"", conferido:false }, extra || {});
const monta = (lancs, valores) => { const v = valores || [1000, 1000, 1000, 1000, 1000];
  const pf = Object.assign({}, base, { seq:Object.assign({}, base.seq), fornecedores:base.fornecedores.concat([{ id:FID, nome:"Fornecedor Teste Quinzena", cat:"Gráfica", tipo:"fornecedor", ciclo:{ cortes:[15, 31], prazoDias:0, periodicidade:"d15" }, formas:["pix_revendedora"] }]),
    pedidos:base.pedidos.concat([{ id:99000, fornId:FID, numero:"T1", data:"2026-11-01", nfTipo:"sem", comNF:0, semNF:v.reduce((a, b) => a+b, 0), total:v.reduce((a, b) => a+b, 0), cnpj:"Sem NF", nfNum:"", parcelas:DATAS.map((d, i) => ({ venc:d, valor:v[i], forma:"pix_revendedora", conta:"—", status:"Pendente" })) }]), lancamentos:base.lancamentos.concat(lancs) });
  return refaz(pf); };
const refaz = (pf) => { const r = P.pfReduz({ pf }, { op:"mut", fn:() => "teste" }); return r.patch.pf; };
const poe = (pf, l) => refaz(Object.assign({}, pf, { lancamentos:pf.lancamentos.concat([l]) }));
const q = (pf, d) => { const j = P.janelasDoForn(pf, FID).find((x) => x.chave===K(d)), pago = P.pagoPix(pf, K(d)); return { total:j.total, pago, falta:Math.round((j.total-pago)*100)/100 }; };
const falta = (pf) => DATAS.reduce((s, d) => s+q(pf, d).falta, 0), autos = (pf) => pf.lancamentos.filter((l) => l.fornId===FID && l.auto).length;

// 1) o caso da Office Graf: novembro pago 90,50 a mais, 1ª quinzena quitada com o desconto, Pix de 504 na 2ª
let a = monta([pix(N30, 1090.5), pix(D15, 909.5)]);
t("1 a 1ª quinzena está quitada com o desconto", eq(q(a, D15).total, 909.5) && eq(q(a, D15).falta, 0), q(a, D15));
let b = poe(a, pix(D31, 504));
t("1 entrou Pix na 2ª: a 1ª segue igual e quitada", eq(q(b, D15).total, 909.5) && eq(q(b, D15).pago, 909.5), q(b, D15));
t("1 o Pix de 504 fica inteiro na 2ª", eq(q(b, D31).total, 1000) && eq(q(b, D31).pago, 504), q(b, D31));
t("1 nenhum crédito automático criado", autos(b)===0, autos(b));
t("1 a falta total cai exatamente o valor do Pix", eq(falta(a)-falta(b), 504), falta(a)-falta(b));
t("1 refazer de novo não muda nada", JSON.stringify(DATAS.map((d) => q(refaz(b), d)))===JSON.stringify(DATAS.map((d) => q(b, d))));
// 2) segue valendo: o mês quita primeiro a data mais antiga EM ABERTO
b = monta([pix(D31, 300)]);
t("2 sem desconto, o Pix da 2ª quinzena quita primeiro a 1ª em aberto", eq(q(b, D15).pago, 300) && eq(q(b, D31).pago, 0), [q(b, D15), q(b, D31)]);
b = monta([pix(N30, 1090.5), pix(D15, 809.5), pix(D31, 504)]);
t("2 faltavam 100 na 1ª: só os 100 passam, não os 190,50", eq(q(b, D15).pago, 909.5) && eq(q(b, D31).pago, 404), [q(b, D15), q(b, D31)]);
// 3) mês inteiro já pago: o desconto vai para o mês seguinte
b = monta([pix(N30, 1090.5), pix(D15, 1000), pix(D31, 1000)]);
t("3 dezembro todo pago: desconto cai em janeiro", eq(q(b, D15).total, 1000) && eq(q(b, D31).total, 1000) && eq(q(b, J15).total, 909.5), DATAS.map((d) => q(b, d)));
// 4) falta menos que o desconto no mês: divide entre dezembro e janeiro
b = monta([pix(N30, 1090.5), pix(D15, 909.5), pix(D31, 1040.5)]);
t("4 dezembro aceita só o que falta (50), o resto vai para janeiro (40,50)", eq(q(b, D15).falta, 0) && eq(q(b, D31).falta, 0) && eq(q(b, J15).total, 959.5), DATAS.map((d) => q(b, d)));
// 5) Pix fixado na data não é repartido
b = poe(a, pix(D31, 504, { fixaData:true }));
t("5 com fixaData o resultado é o mesmo", eq(q(b, D15).falta, 0) && eq(q(b, D31).pago, 504), [q(b, D15), q(b, D31)]);
// 6) sorteio: a falta total é sempre o total cadastrado menos o pago (fora o que foi pago a mais no último mês, sem data seguinte para descontar), nenhuma data fica paga a mais com dívida aberta depois, e refazer não muda nada
let s = 7; const rnd = (n) => { s = (s*1103515245+12345)%2147483648; return s%n; }; let ruim = 0, ex = null;
for(let i = 0; i<300; i++){ const ls = []; let pago = 0; for(let k = 0, n = 1+rnd(6); k<n; k++){ const v = (100+rnd(90000))/100; pago += v; ls.push(pix(DATAS[rnd(5)], v, rnd(6)===0 ? { fixaData:true } : null)); }
  const c = monta(ls), fs = DATAS.map((d) => q(c, d)), semDestino = c.pedidos.filter((x) => x.fornId===FID && x.ajusteChave).reduce((x, y) => x+y.parcelas.reduce((m, z) => m+z.valor, 0), 0), tot = fs.reduce((x, y) => x+y.falta, 0)-semDestino, de2 = DATAS.map((d) => q(refaz(c), d));
  if(!eq(tot, 5000-pago) || fs.some((f) => f.falta<-0.005) || JSON.stringify(fs)!==JSON.stringify(de2)){ ruim++; ex = ex || { ls:ls.map((l) => [l.limite, l.valor, !!l.fixaData]), fs, tot, esperado:5000-pago }; } }
t("6 sorteio de 300 combinações", ruim===0, { ruim, ex });
console.log(falha ? "DESCONTO NA QUINZENA: "+falha+" falha(s), "+ok+" ok" : "DESCONTO NA QUINZENA OK "+ok+"/"+ok); process.exit(falha ? 1 : 0);
