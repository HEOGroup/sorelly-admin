// TESTE (01/12/2026): as 3 etapas do Controle do atendimento (conferência, bipagem, faturamento) são independentes, gravam responsável e hora, não duplicam e não mexem nos valores.
// Tudo em memória, com dados INVENTADOS. Não grava nada. Uso: node scripts/testar-controle-atendimento.mjs (saída 1 = falha).
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer"); const { novo: inicial } = await jiti.import("@/apps/montagem/state/store");
let ok = 0, bad = 0; const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { bad++; console.log("  FALHA "+n+" -> "+(x ?? "")); } };
const reg = () => ({id:"T1", tipo:"acerto", rev:"Revendedora de teste", rep:"Representante de teste", valorAcerto:1000, vendaBruta:2000, comissao:400, recebimento:{}});
const s0 = Object.assign({}, inicial(), {acertosConsignado:[reg()], kits:[]});
const rc = (s) => s.acertosConsignado.find(r => r.id==="T1").recebimento;
const valores = (s) => { const r = s.acertosConsignado.find(x => x.id==="T1"); return [r.valorAcerto, r.vendaBruta, r.comissao].join("|"); };

// 1) bipagem e faturamento sem conferência pronta
let s = reducer(s0, {type:"RETORNO_BIPAR", id:"T1", por:"Bipadora Teste", porId:"u1"});
t("bipagem grava sem a conferência", !!rc(s).bip && rc(s).bip.por==="Bipadora Teste" && !rc(s).ok);
s = reducer(s, {type:"RETORNO_FATURAR", id:"T1", por:"Financeiro Teste", porId:"u2"});
t("faturamento grava sem conferência e sem bipagem pronta", !!rc(s).fat && rc(s).fat.por==="Financeiro Teste" && !rc(s).ok);
t("faturamento grava data e hora (ISO)", typeof rc(s).fat.ts==="string" && !isNaN(new Date(rc(s).fat.ts).getTime()));
t("conferência continua intocada", !rc(s).ok && !rc(s).inicioTs);

// 2) sem duplicar: um 2º clique não troca quem fez nem a hora
const bip1 = JSON.stringify(rc(s).bip), fat1 = JSON.stringify(rc(s).fat);
let s2 = reducer(s, {type:"RETORNO_BIPAR", id:"T1", por:"Outra Pessoa", porId:"u9"});
s2 = reducer(s2, {type:"RETORNO_FATURAR", id:"T1", por:"Outra Pessoa", porId:"u9"});
t("2ª bipagem não troca o registro", JSON.stringify(rc(s2).bip)===bip1);
t("2º faturamento não troca o registro", JSON.stringify(rc(s2).fat)===fat1);

// 3) conferência independente: terminar e desfazer não apaga bipagem nem faturamento
s = reducer(s, {type:"CONSREP_RECEBER", id:"T1", patch:{inicioTs:new Date().toISOString(), por:"u3", quem:"Agendamento Teste"}});
s = reducer(s, {type:"CONSREP_RECEBER", id:"T1", patch:{ok:true, fimTs:new Date().toISOString(), quem:"Agendamento Teste", por:"u3"}});
t("conferência grava quem e quando", rc(s).ok===true && rc(s).quem==="Agendamento Teste" && !!rc(s).fimTs);
t("bipagem e faturamento seguem gravados", !!rc(s).bip && !!rc(s).fat);
s = reducer(s, {type:"CONSREP_RECEBER", id:"T1", patch:{ok:false, fimTs:null}});
t("desfazer a conferência não apaga a bipagem", !rc(s).ok && !!rc(s).bip && !!rc(s).fat);

// 4) desfazer cada etapa separadamente
s = reducer(s, {type:"RETORNO_BIPAR", id:"T1", desfazer:true});
t("desfazer a bipagem mantém o faturamento", !rc(s).bip && !!rc(s).fat);
s = reducer(s, {type:"RETORNO_FATURAR", id:"T1", desfazer:true});
t("desfazer o faturamento limpa só o faturamento", !rc(s).fat);

// 5) persistência: o registro está no estado que vai para o servidor e sobrevive a cópia (JSON)
s = reducer(s, {type:"RETORNO_FATURAR", id:"T1", por:"Financeiro Teste", porId:"u2"});
const volta = JSON.parse(JSON.stringify(s.acertosConsignado));
t("registros sobrevivem a salvar e recarregar (JSON)", volta[0].recebimento.fat.por==="Financeiro Teste");

// 6) nada financeiro mudou e outros acertos não são tocados
t("valores do acerto intactos", valores(s)===valores(s0), valores(s));
const s3 = Object.assign({}, s0, {acertosConsignado:[reg(), Object.assign(reg(), {id:"T2"})]});
const sx = reducer(s3, {type:"RETORNO_FATURAR", id:"T1", por:"Financeiro Teste", porId:"u2"});
t("só o acerto escolhido recebe o registro", !!sx.acertosConsignado[0].recebimento.fat && !sx.acertosConsignado[1].recebimento.fat);

// 3 (01/12/2026): dois destinos com o MESMO nome (Madalosso Fornecedor inativo sem numerário e Madalosso Prestador ativo): o Direcionar tem que achar o ativo, com numerário "Pix Prestadores de Serviços".
const { dadosDaConta } = await jiti.import("@/apps/montagem/lib/chave-da-parte");
const sd = { cp: { destinos: [ {id:"d1", nome:"Madalosso", tipo:"FORNECEDOR", ativo:false}, {id:"d2", nome:"Madalosso", tipo:"PRESTADOR", ativo:true, numerario:"PS", numerarioNome:"Pix Prestadores de Serviços"} ], chaves: [] } };
let dc = dadosDaConta(sd, "Madalosso");
t("Madalosso duplicado: acha o ativo e traz o numerário", !!dc && dc.numerario==="Pix Prestadores de Serviços", JSON.stringify(dc));
dc = dadosDaConta({ cp: { destinos: sd.cp.destinos.slice().reverse(), chaves: [] } }, "Madalosso");
t("mesma resposta com a lista em outra ordem", !!dc && dc.numerario==="Pix Prestadores de Serviços", JSON.stringify(dc));
dc = dadosDaConta({ cp: { destinos: [ {id:"d9", nome:"Higor", tipo:"PRESTADOR", ativo:true, numerario:"PXM", numerarioNome:"Pix - Marcus Hess - PF"} ], chaves: [] } }, "Pix · Higor");
t("rótulo 'Pix · Higor' continua achando o destino", !!dc && dc.numerario==="Pix - Marcus Hess - PF", JSON.stringify(dc));

console.log("\n"+ok+" ok, "+bad+" falha(s)"); process.exit(bad ? 1 : 0);
