// TESTE "UMA LEITURA = UMA UNIDADE" (07/12/2026, Marcus). Só memória: nada vai ao banco.
// Junta o portão da câmera (mobile/leitor-camera.js, portaoLeitura) com a contagem da tela (domain/conferencia-pecas.js, bipar), do jeito que a câmera faz:
// cada quadro com o código passa pelo portão; só o que o portão aceita chega à tela, que soma UMA unidade e nunca passa da quantidade da condicional.
// Uso: node scripts/testar-bipagem-unica.mjs   (saída 1 = alguma conferência falhou)
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"", origin:"http://localhost" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { portaoLeitura } = await jiti.import("@/apps/montagem/mobile/leitor-camera");
const { bipar, unidadesDe } = await jiti.import("@/apps/montagem/domain/conferencia-pecas");

let ok = 0, erro = 0; const falhas = [];
const confere = (nome, obtido, esperado) => { if (obtido === esperado) ok++; else { erro++; falhas.push(nome + ": obtido " + obtido + ", esperado " + esperado); } };
const OPC = { intervalo: 600, ausencia: 2500 };   // os mesmos números da CameraBipagem (mobile/bip-comum.js)
// condicionais: B2443 x3 na 101, CL0001 x1 na 101, P0002 x2 na 101, M0003 x1 na 101 e x1 na 102 (código repetido em condicionais diferentes)
const conds = [
  { numero: "101", grupos: [{ cod: "01", nome: "Brincos", itens: [{ codigo: "B2443", qtd: 3, valor: 88 }, { codigo: "CL0001", qtd: 1, valor: 90 }, { codigo: "P0002", qtd: 2, valor: 70 }, { codigo: "M0003", qtd: 1, valor: 60 }] }] },
  { numero: "102", grupos: [{ cod: "01", nome: "Brincos", itens: [{ codigo: "M0003", qtd: 1, valor: 60 }] }] }];
// simulação: a câmera lê `cod` a cada 33 ms durante [ini, fim) (peça na mira); a tela recebe só o que o portão aceita
function sessao() {
  const g = { cod: "", aceito: -1e15, visto: -1e15 }; let conf = { lidos: {}, erros: [] }, chamadas = 0;
  const tela = (cod) => { chamadas++; conf = bipar(conds, conf, cod); };
  const mira = (cod, ini, fim) => { for (let t = ini; t < fim; t += 33) if (portaoLeitura(g, cod, t, OPC)) tela(cod); };
  const lidas = (cod) => unidadesDe(conds, conf, cod).lidas;
  return { g, mira, lidas, tela, get conf() { return conf; }, get chamadas() { return chamadas; } };
}

// 1. código com uma unidade: duas apresentações, registra só uma
let s = sessao(); s.mira("CL0001", 0, 400); s.mira("CL0001", 5000, 5400);
confere("1 unidade: registra uma", s.lidas("CL0001"), 1);
confere("1 unidade: a 2ª apresentação é recusada (já bipada)", s.conf.ultimo.tipo, "repetida");
// 2. código com duas unidades: uma leitura conta uma; a 2ª precisa de outra apresentação
s = sessao(); s.mira("P0002", 0, 400); confere("2 unidades: 1ª leitura = 1 de 2", s.lidas("P0002"), 1);
s.mira("P0002", 5000, 5400); confere("2 unidades: 2ª leitura distinta = 2 de 2", s.lidas("P0002"), 2);
// 3. código com três unidades: 1 de 3, 2 de 3, 3 de 3 e a 4ª é recusada
s = sessao(); const passos = []; [0, 4000, 8000, 12000].forEach((t) => { s.mira("B2443", t, t + 400); passos.push(s.lidas("B2443")); });
confere("3 unidades: 1ª bipagem", passos[0], 1); confere("3 unidades: 2ª bipagem", passos[1], 2); confere("3 unidades: 3ª bipagem", passos[2], 3);
confere("3 unidades: 4ª bipagem não conta", passos[3], 3); confere("3 unidades: 4ª bipagem avisa repetida", s.conf.ultimo.tipo, "repetida");
// 4. peça parada na mira por 10 segundos: registra uma (mesmo depois dos 3 s)
s = sessao(); s.mira("B2443", 0, 10000); confere("10 s na mira: registra uma", s.lidas("B2443"), 1); confere("10 s na mira: a tela foi chamada uma vez", s.chamadas, 1);
// 4b. leitura falhando em alguns quadros (até 1 s sem ler) com a peça ainda na mira: continua uma
s = sessao(); for (let t = 0; t < 10000; t += 1300) s.mira("B2443", t, t + 300); confere("10 s com falhas de leitura: registra uma", s.lidas("B2443"), 1);
// 5. dois callbacks ao mesmo tempo (mesmo instante): só um passa
s = sessao(); [0, 0].forEach((t) => { if (portaoLeitura(s.g, "B2443", t, OPC)) s.tela("B2443"); });
confere("2 callbacks juntos: registra uma", s.lidas("B2443"), 1);
// 6. ritmo (08/12/2026): peça diferente conta 0,6 s depois da anterior; a mesma etiqueta só conta de novo depois de 2,5 s fora da mira (era 1,5 s até 14/12/2026)
s = sessao(); s.mira("B2443", 0, 200); s.mira("P0002", 700, 900); confere("peça diferente logo depois: conta", s.lidas("P0002"), 1);
s = sessao(); s.mira("B2443", 0, 200); s.mira("CL0001", 300, 500); confere("antes de 0,6 s: outro código espera", s.lidas("CL0001"), 0);
s.mira("CL0001", 600, 800); confere("depois de 0,6 s: o outro código conta", s.lidas("CL0001"), 1);
s = sessao(); s.mira("B2443", 0, 200); s.mira("B2443", 1000, 1200); confere("mesma etiqueta fora da mira menos de 2,5 s: não conta", s.lidas("B2443"), 1);
s.mira("B2443", 4000, 4200); confere("mesma etiqueta fora da mira 2,5 s: conta de novo", s.lidas("B2443"), 2);
// 6b. 14/12/2026 (representantes: "bipa 2x a mesma peça"): etiqueta parada na mira com falhas de leitura de até 2 s (reflexo, mão tremendo) continua uma só
s = sessao(); for (let t = 0; t < 12000; t += 2200) s.mira("B2443", t, t + 200); confere("12 s com falhas de leitura de 2 s: registra uma", s.lidas("B2443"), 1);
// 6c. duas peças na imagem (A, depois B, depois A de novo): a A não conta outra vez enquanto continua na mira
s = sessao(); s.mira("B2443", 0, 200); s.mira("P0002", 700, 900); s.mira("B2443", 1400, 1600);
confere("A, B e A de novo em seguida: A conta uma vez", s.lidas("B2443"), 1); confere("A, B e A de novo em seguida: B conta", s.lidas("P0002"), 1);
s.mira("B2443", 4500, 4700); confere("A volta depois de 2,5 s fora da mira: conta", s.lidas("B2443"), 2);
// 7. quantidade esgotada: não registra
s = sessao(); [0, 4000, 8000, 12000, 16000].forEach((t) => s.mira("B2443", t, t + 200));
confere("esgotada: nunca passa de 3", s.lidas("B2443"), 3);
// 8. desfazer uma bipagem: retira só uma (mesma conta da tela: alternar em conf-devolucao.js)
s = sessao(); [0, 4000].forEach((t) => s.mira("B2443", t, t + 200)); const lid = Object.assign({}, s.conf.lidos); lid["101|B2443"] -= 1;
confere("desfazer: de 2 para 1", lid["101|B2443"], 1);
// código repetido em condicionais diferentes: cada unidade fica na sua condicional, até o total das duas
s = sessao(); [0, 4000, 8000].forEach((t) => s.mira("M0003", t, t + 200));
confere("duas condicionais: 1ª unidade na 101", s.conf.lidos["101|M0003"], 1); confere("duas condicionais: 2ª unidade na 102", s.conf.lidos["102|M0003"], 1);
confere("duas condicionais: a 3ª não conta", s.lidas("M0003"), 2);
// reenvio do mesmo estado (atualização de tela, rascunho, servidor): a conferência guarda a contagem, não a leitura; gravar de novo não soma
const salvo = JSON.parse(JSON.stringify(s.conf)); confere("reenvio do estado não soma", unidadesDe(conds, salvo, "M0003").lidas, 2);

console.log("\n" + ok + " ok · " + erro + " com erro");
if (erro) { falhas.forEach((f) => console.log("  ✗ " + f)); process.exit(1); }
