// Teste da venda informada pela representante (03/12/2026): maior entre app e informada, nunca a soma.
// Roda em memória (sem servidor, sem banco, sem gravar nada): node scripts/testar-venda-informada.mjs
import { createJiti } from "jiti";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { calculoMediaKitComInformada } = await jiti.import("@/apps/montagem/domain/vendas");
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const { novo } = await jiti.import("@/apps/montagem/state/store");

let falhas = 0;
const t = (nome, ok, extra) => { if(!ok) falhas++; console.log((ok ? "OK    " : "FALHA ") + nome + (ok ? "" : "  → " + JSON.stringify(extra))); };
const cfg = Object.assign({}, novo().cfg, { minVendaApp: 500 });   // tabela de kit e regras reais do sistema
const acertos = [{d:"2026-11-13", v:1702}, {d:"2026-10-14", v:2216}, {d:"2026-09-15", v:2240}, {d:"2026-08-13", v:2824}];   // do mais novo para o mais antigo
const infoNovo = { appAcerto:"2026-11-20", appEm:"2026-12-01", histCompleto:true };   // a venda do app é DEPOIS do último acerto (ciclo novo)
const rep = (valor, em) => ({ valor, por:"marcus", em:em || "2026-12-02T10:00:00.000Z" });
const soma3 = 1702 + 2216 + 2240;

// 1. app maior que a informada
let c = calculoMediaKitComInformada(acertos, 2000, rep(1500), cfg, infoNovo);
t("1 app maior: vale o app (2000), não a soma", c.considerada.valor===2000 && c.considerada.origem==="app" && c.n===4 && Math.abs(c.media - (2000+soma3)/4) < 0.001, c.considerada);
// 2. informada maior que o app
c = calculoMediaKitComInformada(acertos, 1500, rep(2600), cfg, infoNovo);
t("2 informada maior: vale a informada (2600)", c.considerada.valor===2600 && c.considerada.origem==="informada" && c.n===4 && Math.abs(c.media - (2600+soma3)/4) < 0.001, c.considerada);
// 3. só app
c = calculoMediaKitComInformada(acertos, 1800, null, cfg, infoNovo);
t("3 só app: vale o app", c.considerada.valor===1800 && c.considerada.origem==="app" && c.app.usado===true, c.considerada);
// 4. só informada (app ausente)
c = calculoMediaKitComInformada(acertos, null, rep(2100), cfg, infoNovo);
t("4 só informada: vale a informada", c.considerada.valor===2100 && c.considerada.origem==="informada" && c.app.usado===true && Math.abs(c.media - (2100+soma3)/4) < 0.001, c);
// 5. nenhuma
c = calculoMediaKitComInformada(acertos, null, null, cfg, infoNovo);
t("5 sem valor: nada entra, média só dos 4 acertos", c.considerada.valor===null && c.considerada.origem===null && c.n===4 && Math.abs(c.media - (1702+2216+2240+2824)/4) < 0.001, c);
// 6. abaixo de R$ 500,00: aparece, mas não entra na média
c = calculoMediaKitComInformada(acertos, null, rep(400), cfg, infoNovo);
t("6 informada abaixo de R$ 500,00: aparece e fica fora da média", c.considerada.valor===400 && c.app.usado===false && c.n===4 && Math.abs(c.media - (1702+2216+2240+2824)/4) < 0.001, c);
c = calculoMediaKitComInformada(acertos, 450, null, cfg, infoNovo);
t("6b app abaixo de R$ 500,00: fora da média", c.considerada.valor===450 && c.app.usado===false && c.n===4, c);
// 7. venda que já está dentro de um acerto fechado
c = calculoMediaKitComInformada(acertos, 1900, null, cfg, { appAcerto:"2026-11-10", appEm:"2026-11-12", histCompleto:true });
t("7 app já dentro do último acerto: não entra duas vezes", c.considerada.valor===null && c.considerada.appMotivo==="ja-fechado" && c.n===4, c.considerada);
c = calculoMediaKitComInformada(acertos, null, rep(1900, "2026-11-05T10:00:00.000Z"), cfg, infoNovo);
t("7b informada de antes do último acerto: ciclo velho, não entra", c.considerada.valor===null && c.considerada.informadaMotivo==="ja-fechado" && c.n===4, c.considerada);
c = calculoMediaKitComInformada(acertos, 1900, rep(2300), cfg, { appAcerto:"2026-11-10", appEm:"2026-11-12", histCompleto:true });
t("7c app fechado + informada nova: vale a informada e a média usa 3 acertos + ela", c.considerada.origem==="informada" && c.considerada.valor===2300 && c.n===4 && Math.abs(c.media - (2300+soma3)/4) < 0.001, c);
// 8. valores iguais não somam
c = calculoMediaKitComInformada(acertos, 2000, rep(2000), cfg, infoNovo);
t("8 valores iguais: conta uma vez só", c.considerada.origem==="igual" && c.considerada.valor===2000 && c.n===4 && Math.abs(c.media - (2000+soma3)/4) < 0.001, c);

// Ação do reducer: grava quem e quando; limpar remove; não mexe no resto do kit
let s = novo();
s.kits = [{ id:"K1", lid:"L", rev:"Teste", codRev:"005272", tipoKit:"acerto_kit", status:"precond", valor:12000, cond:{ nums:["111"] } }];
s = reducer(s, { type:"KIT_VENDA_INFORMADA", id:"K1", valor:1234.5, por:"marcus" });
const k1 = s.kits[0];
t("reducer: grava valor, quem e quando", k1.vendaRep && k1.vendaRep.valor===1234.5 && k1.vendaRep.por==="marcus" && !!k1.vendaRep.em, k1.vendaRep);
t("reducer: valor do kit e condicionais ficam intactos", k1.valor===12000 && k1.status==="precond" && k1.cond.nums[0]==="111", k1);
s = reducer(s, { type:"KIT_VENDA_INFORMADA", id:"K1", valor:null });
t("reducer: limpar zera o valor e mantém o histórico (2 lançamentos)", s.kits[0].vendaRep.valor===null && s.kits[0].vendaRep.hist.length===2, s.kits[0].vendaRep);
const antes = s.kits[0].vendaRep;
s = reducer(s, { type:"KIT_VENDA_INFORMADA", id:"K1", valor:-5 });
t("reducer: valor negativo não grava nada", s.kits[0].vendaRep===antes, s.kits[0].vendaRep);
t("reducer: vínculo por IDs (codRev e lid) e histórico com quem e quando", k1.vendaRep.codRev==="005272" && k1.vendaRep.lid==="L" && k1.vendaRep.hist[0].por==="marcus" && !!k1.vendaRep.hist[0].em, k1.vendaRep);
s = reducer(s, { type:"KIT_VENDA_INFORMADA", id:"K1", valor:2000, por:"Nagela" });
t("reducer: editar acrescenta ao histórico, sem duplicar registro", s.kits[0].vendaRep.valor===2000 && s.kits[0].vendaRep.por==="Nagela" && s.kits[0].vendaRep.hist.length===3 && s.kits.length===1, s.kits[0].vendaRep);
// nenhuma fonte positiva: ninguém vence
c = calculoMediaKitComInformada(acertos, 0, { valor:null, por:"x", em:"2026-12-02T10:00:00.000Z" }, cfg, infoNovo);
t("nenhuma fonte positiva (app R$ 0,00 e informada vazia): ninguém vence", c.considerada.valor===null && c.considerada.origem===null && c.n===4, c.considerada);

console.log(falhas ? "\n" + falhas + " FALHA(S)" : "\nTODOS OS TESTES PASSARAM");
process.exit(falhas ? 1 : 0);
