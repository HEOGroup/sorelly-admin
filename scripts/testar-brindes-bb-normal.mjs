// TESTE DOS BRINDES (06/12/2026, pedido do Marcus): BB usa saldo BB e depois o Normal; Normal nunca usa o saldo BB; BB lançado direto no Normal;
// excedente no total do acerto; recálculo ao tirar peça; códigos com letra no fim; várias unidades do mesmo código.
// Só memória: sem navegador, sem banco, sem registro real. Uso: node scripts/testar-brindes-bb-normal.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const C = await jiti.import("@/apps/montagem/domain/consignado");
const { contaDoRegistro, FORM_ACERTO_VAZIO } = await jiti.import("@/apps/montagem/domain/acerto-derivado");

let ok = 0, erro = 0; const falhas = [];
const confere = (nome, obtido, esperado) => { const igual = typeof esperado==="number" ? Math.abs(obtido-esperado)<0.005 : obtido===esperado; if(igual) ok++; else { erro++; falhas.push(nome+": obtido "+obtido+", esperado "+esperado); } };
const titulo = t => console.log(t);
const B = (cat, codigo, valor) => ({cat, codigo, valor, origem:"antiga"});
const cb = (l, n, s) => C.conferirBrindes(l, n, s);
const cbSep = (l, n, s) => C.conferirBrindes(l, n, s, false);

titulo("1. BB dentro do saldo BB");
let r = cb([B("bb","BB1001",80)], 200, 100);
confere("1 excedente", r.excedente, 0); confere("1 restante BB", r.restanteSelect-r.saldoNormal, 20); confere("1 Normal usado", r.usadoNormal, 0); confere("1 restante Normal", r.restanteNormal, 200);

titulo("2. BB passa do saldo BB e usa o Normal (exemplo do Marcus: BB 100, Normal 200, lançado 150)");
r = cb([B("bb","BB1001",90), B("bb","BB1002",60)], 200, 100);
confere("2 lançado BB", r.lancadoSelect, 150); confere("2 consumo Normal", r.usadoNormal, 50); confere("2 Normal restante", r.restanteNormal, 150); confere("2 excedente", r.excedente, 0);

titulo("3. Saldo BB esgotado: próxima peça BB vai direto no Normal, sem travar");
r = cb([B("bb","BB1001",100), B("bb","BB1002",70)], 200, 100);
confere("3 consumo Normal", r.usadoNormal, 70); confere("3 excedente", r.excedente, 0);

titulo("4. Peça BB lançada direto como Normal (preserva o saldo BB)");
r = cb([B("normal","BB1001",90)], 200, 100);
confere("4 lançado Normal", r.lancadoNormal, 90); confere("4 lançado BB", r.lancadoSelect, 0); confere("4 Normal restante", r.restanteNormal, 110); confere("4 excedente", r.excedente, 0);
confere("4 código BB aceito na categoria Normal", C.codigoBrindeValido("normal", "BB1001"), true);

titulo("5. Normal excedido com saldo BB disponível: NÃO compensa ao contrário");
r = cb([B("normal","CL1251",230)], 200, 100);
confere("5 excedente", r.excedente, 30); confere("5 excedente é do Normal", r.excedenteNormal, 30); confere("5 saldo BB intacto", r.restanteSelect, 100);

titulo("6. BB e Normal juntos: excedente só do que o Normal inteiro não cobre");
r = cb([B("normal","CL1251",150), B("bb","BB1001",180)], 200, 100);   // BB passa 80; Normal usado 150+80 = 230; excede 30
confere("6 Normal usado", r.usadoNormal, 230); confere("6 excedente", r.excedente, 30); confere("6 sem cobrança em dobro (BB)", r.excedenteSelect, 0);

titulo("6b. Mesma conta 6, separado (15/12/2026, Marcus): cada excedente é só da própria categoria");
r = cbSep([B("normal","CL1251",150), B("bb","BB1001",180)], 200, 100);
confere("6b excedente Normal", r.excedenteNormal, 0); confere("6b excedente BB", r.excedenteSelect, 80); confere("6b excedente total", r.excedente, 80); confere("6b restante Normal (sobra, não usada)", r.restanteNormal, 50);

titulo("7. Excluir peça recalcula na hora");
const lista = [B("normal","CL1251",150), B("bb","BB1001",180)];
confere("7 antes", cb(lista, 200, 100).excedente, 30); confere("7 depois de tirar o BB", cb(lista.slice(0, 1), 200, 100).excedente, 0); confere("7 restante Normal depois", cb(lista.slice(0, 1), 200, 100).restanteNormal, 50);

titulo("8. Várias unidades do mesmo código somam uma a uma");
r = cb([B("normal","CL1251L",40), B("normal","CL1251L",40), B("normal","CL1251L",40)], 100, 0);
confere("8 lançado", r.lancadoNormal, 120); confere("8 excedente", r.excedente, 20);

titulo("9. Códigos válidos: letra no fim, tamanhos diferentes, começo com número");
for(const c of ["CL1251", "CL1251L", "CL2723J", "2B0010", "A12", "MP0062", "ANEL123AB", "cl-1251 l"]) confere("9 peça "+c, C.codigoBrindeValido("normal", c), true);
for(const c of ["BB1234", "BB1234L", "BBA0012", "BBCL123", "BB12", "BBP00123A"]) confere("9 BB "+c, C.codigoBrindeValido("bb", c), true);
for(const c of ["", "AB", "123456", "ABCDEF"]) confere("9 inválido '"+c+"'", C.codigoBrindeValido("normal", c), false);
confere("9 BB sem número é inválido", C.codigoBrindeValido("bb", "BBCL"), false);
confere("9 não corta letra final", C.limitarCodigo("cl1251l"), "CL1251L"); confere("9 normaliza sem truncar", C.normalizarCodigo("CL-1251 L"), "CL1251L");

titulo("10. Reflexo no total do acerto (motor completo)");
const V1 = C.novaVersaoRegras({id:"rv20261027", vigenciaDesde:"2026-10-27"});
const conta = (brindes, pago) => contaDoRegistro({versaoBase:V1, modalidade:"padrao", especial:null, vez:0, condicionais:[], autoPecas:true, dividaAnterior:0, dataAcerto:"2026-12-15",
  form:Object.assign({}, FORM_ACERTO_VAZIO, {vendaBruta:1000, brindes, pagamentos:pago ? [{forma:"dinheiro", valor:pago}] : []})});
const base = conta([], 650), dirN = base.res.brindeNormal, dirB = base.res.brindeSelect;
confere("10 valor do acerto sem brinde", base.totalAPagar, base.res.valorDevido);
const dentro = conta([B("normal","CL1251",dirN), B("bb","BB1001",dirB)], base.res.valorDevido);
confere("10 brindes no direito: sem diferença", dentro.excedenteBrinde, 0); confere("10 total não muda", dentro.totalAPagar, base.totalAPagar);
const bbPassa = conta([B("bb","BB1001",dirB+50)], base.res.valorDevido+50);
confere("10 BB separado (15/12/2026): excedente é só do BB, Normal não cobre mais", bbPassa.excedenteBrinde, 50); confere("10 total = acerto + excedente BB", bbPassa.totalAPagar, Math.round((base.totalAPagar+50)*100)/100);
const passa = conta([B("normal","CL1251",dirN+25)], base.res.valorDevido+25);
confere("10 diferença de R$ 25,00", passa.excedenteBrinde, 25); confere("10 total = acerto + diferença (uma vez só)", passa.totalAPagar, Math.round((base.totalAPagar+25)*100)/100);
const tirou = conta([], base.res.valorDevido);
confere("10 tirar a peça zera a diferença", tirou.excedenteBrinde, 0); confere("10 total volta", tirou.totalAPagar, base.totalAPagar);

console.log("\nRESUMO: "+ok+" certos, "+erro+" errados"); falhas.forEach(f => console.log("  ERRO "+f)); process.exit(erro ? 1 : 0);
