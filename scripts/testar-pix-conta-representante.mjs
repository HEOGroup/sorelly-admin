// TESTE (30/11/2026, P0 chave Pix não aparecia): a conta direcionada pelo Financeiro vira a chave certa no servidor, para a conta de representante.
// Tudo em memória, com contas e chaves INVENTADAS. Não lê nem grava nada real. Uso: node scripts/testar-pix-conta-representante.mjs (saída 1 = falha).
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { contasPixDaLinha } = await jiti.import("@/server/rep-pix-conta");
let ok = 0, bad = 0; const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { bad++; console.log("  FALHA "+n+" -> "+(x ?? "")); } };

// cadastro inventado: duas contas da empresa, cada uma com a sua chave
const estado = {
  saldosContas:{blocos:[{id:"59", nome:"Serenity · 59"}, {id:"34", nome:"Sorelly Atac · 34"}], contas:[{id:"cx-a", nome:"Sicredi Serenity 59", bloco:"59"}, {id:"cx-b", nome:"Safra 34", bloco:"34"}]},
  px:{contas:[{label:"PIX - SICREDI - SERENITY - 59", caixaId:"cx-a", chave:"11.111.111/0001-11", chaveTipo:"CNPJ"}, {label:"PIX - SAFRA - 34", caixaId:"cx-b", chave:"beta-34@exemplo.com", chaveTipo:"EMAIL"}]},
  cp:{destinos:[{id:"d1", nome:"Fornecedor Sem Chave", tipo:"FORNECEDOR", numerario:"PA", numerarioNome:"Pix - Teste"}]}, ff:{}, pf:{} };
const linha = (descricao, extra) => Object.assign({pid:"p1", forma:"pix", valor:300, enviada:true, partes:[{descricao, valor:300, comprovante:null, ok:false}]}, extra || {});

console.log("1) O Financeiro direcionou e enviou: a chave da conta direcionada aparece");
let r = contasPixDaLinha(linha("PIX - SICREDI - SERENITY - 59"), estado);
t("não está aguardando", r.aguardando===false);
t("uma conta, com a chave dessa conta", r.contas.length===1 && r.contas[0].chave==="11.111.111/0001-11" && r.contas[0].tipo==="CNPJ", JSON.stringify(r.contas));
t("traz valor e rótulo da conta direcionada", r.contas[0].valor===300 && r.contas[0].rotulo==="PIX - SICREDI - SERENITY - 59");
r = contasPixDaLinha(linha("PIX - SAFRA - 34"), estado);
t("outra conta direcionada = outra chave (nunca a de outra conta)", r.contas[0].chave==="beta-34@exemplo.com" && r.contas[0].tipo==="EMAIL", JSON.stringify(r.contas));

console.log("2) Formato 'Destino · conta' do Direcionar");
r = contasPixDaLinha(linha("CNPJ 34 · Sorelly Atacadista · Safra 34"), estado);
t("acha a conta pelo último pedaço", r.contas[0] && r.contas[0].chave==="beta-34@exemplo.com", JSON.stringify(r.contas));

console.log("3) Divisão em duas contas: cada uma com a sua chave e o seu valor");
const dois = {pid:"p2", forma:"pix", valor:500, enviada:true, partes:[{descricao:"PIX - SICREDI - SERENITY - 59 + PIX - SAFRA - 34", valor:500, comprovante:null, ok:false}]};
r = contasPixDaLinha(dois, estado);
t("duas contas, duas chaves", r.contas.length===2 && r.contas[0].chave!==r.contas[1].chave, JSON.stringify(r.contas.map(c => c.rotulo)));

console.log("4) Sem inventar conta: o que não está no cadastro avisa");
r = contasPixDaLinha(linha("PIX - CONTA QUE NAO EXISTE - 99"), estado);
t("conta não achada: sem chave e marcada naoAchou", r.contas.length===1 && !r.contas[0].chave && r.contas[0].naoAchou===true, JSON.stringify(r.contas));
r = contasPixDaLinha(linha("Fornecedor Sem Chave"), estado);
t("destino sem chave cadastrada: semChave, nunca outra chave no lugar", r.contas[0] && !r.contas[0].chave && (r.contas[0].semChave || r.contas[0].naoAchou), JSON.stringify(r.contas));

console.log("5) Antes de o Financeiro direcionar e enviar, nada é entregue");
t("sem conta definida: aguardando e nenhuma chave", contasPixDaLinha({pid:"p3", forma:"pix", valor:300, partes:[{descricao:"", valor:300}]}, estado).aguardando===true);
r = contasPixDaLinha(linha("PIX - SICREDI - SERENITY - 59", {enviada:false}), estado);
t("conta definida mas ainda não enviada: aguardando e nenhuma chave", r.aguardando===true && r.contas.length===0, JSON.stringify(r));
t("conta pendente de confirmação no Financeiro (pend): aguardando", contasPixDaLinha(linha("PIX - SICREDI - SERENITY - 59", {partes:[{descricao:"PIX - SICREDI - SERENITY - 59", valor:300, pend:true}]}), estado).aguardando===true);
t("pagamento que não é Pix não devolve chave", contasPixDaLinha(linha("Link 59", {forma:"link"}), estado).naoPix===true);

console.log("\n"+ok+" certos, "+bad+" falhas"); process.exit(bad ? 1 : 0);
