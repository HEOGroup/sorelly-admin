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

console.log("6) Formato REAL dos módulos do banco (auditoria de 30/11/2026: a 0.21.297 passava o módulo sc inteiro e nenhuma conta da empresa resolvia)");
const { estadoDosModulos } = await jiti.import("@/server/rep-pix-conta");
const banco = {sc:{saldosContas:estado.saldosContas}, px:estado.px, cp:estado.cp, ff:{prest:[], contasBanc:[]}, pf:{fornecedores:[], pedidos:[]}};
r = contasPixDaLinha(linha("CNPJ 34 · Sorelly Atacadista · Safra 34"), estadoDosModulos(banco));
t("módulo sc = {saldosContas:{...}}: a conta da empresa resolve", r.contas[0] && r.contas[0].chave==="beta-34@exemplo.com", JSON.stringify(r.contas));
t("estado montado tem as contas no lugar certo", Array.isArray(estadoDosModulos(banco).saldosContas.contas) && estadoDosModulos({}).saldosContas.contas===undefined);

console.log("7) Conta da família: vale só a conta escolhida, nunca a primeira chave com o nome do sócio");
const fam = JSON.parse(JSON.stringify(estado));
fam.cp.destinos.push({id:"ds", nome:"Socio Teste", tipo:"FAMILIA", personaId:"socio", numerarioNome:"Pix - Socio"});
fam.cp.chaves = {"pes|Socio Teste|Banco A":{nome:"Socio Teste", grupo:"pes", banco:"Banco A", chave:"chave-do-socio-banco-a"}, "ffp|oficina":{nome:"Oficina Teste", grupo:"ffp", chave:"chave-central-oficina"}};
fam.ff = {prest:[{id:"pr1", nome:"Oficina Teste", chavePix:"11999990000"}, {id:"pr2", nome:"Sem Chave Teste"}],
  contasBanc:[{id:"c1", nome:"Conta Oficina", personaId:"socio", prestadorId:"pr1", banco:"Banco B"}, {id:"c2", nome:"Conta Propria", personaId:"socio", banco:"Banco C", chavePix:"propria@exemplo.com"}, {id:"c3", nome:"Conta Sem Chave", personaId:"socio", banco:"Banco Z"},{id:"c4", nome:"Conta Prestador Sem Chave", personaId:"socio", prestadorId:"pr2"}]};
r = contasPixDaLinha(linha("Socio Teste · Conta Oficina"), fam);
t("conta ligada a prestador: sai a chave DO PRESTADOR", r.contas[0].chave==="(11) 99999-0000" && r.contas[0].empresa==="Oficina Teste", JSON.stringify(r.contas));
r = contasPixDaLinha(linha("Socio Teste · Conta Propria"), fam);
t("conta própria com chave: sai a chave da conta", r.contas[0].chave==="propria@exemplo.com" && r.contas[0].banco==="Banco C", JSON.stringify(r.contas));
r = contasPixDaLinha(linha("Socio Teste · Conta Sem Chave"), fam);
t("conta própria sem chave e sem chave do sócio nesse banco: semChave, nunca a chave de outro banco",!r.contas[0].chave && r.contas[0].semChave===true, JSON.stringify(r.contas));
r = contasPixDaLinha(linha("Socio Teste · Conta Prestador Sem Chave"), fam);
t("prestador sem chave: semChave", !r.contas[0].chave && r.contas[0].semChave===true, JSON.stringify(r.contas));
r = contasPixDaLinha(linha("Socio Teste · Conta Que Nao Existe"), fam);
t("conta da família fora do cadastro: naoAchou", !r.contas[0].chave && r.contas[0].naoAchou===true, JSON.stringify(r.contas));
r = contasPixDaLinha(linha("Socio Teste · Oficina Teste"), fam);
t("nome do prestador no lugar da conta: chave do prestador", r.contas[0].chave==="(11) 99999-0000", JSON.stringify(r.contas));

console.log("8) Conta própria sem chave: a chave da mesma pessoa no MESMO banco (Controle de pagamentos › Chaves), 05/12/2026");
const f8 = JSON.parse(JSON.stringify(fam));
f8.cp.chaves["pes|Socio Teste|Banco Y"] = {nome:"Socio Teste", grupo:"pes", banco:"Banco Y", chave:"chave-socio-banco-y"};
f8.cp.chaves["pes|Socio Teste|Banco Y PJ"] = {nome:"Socio Teste", grupo:"pes", banco:"Banco Y · Empresa Teste", chave:"chave-socio-empresa"};
f8.cp.chaves["pes|Socio Teste|Banco W1"] = {nome:"Socio Teste", grupo:"pes", banco:"Banco W", chave:"chave-w1"};
f8.cp.chaves["pes|Socio Teste|Banco W2"] = {nome:"Socio Teste", grupo:"pes", banco:"Banco W", chave:"chave-w2"};
f8.cp.chaves["pes|Outra Pessoa|Banco V"] = {nome:"Outra Pessoa", grupo:"pes", banco:"Banco V", chave:"chave-outra-pessoa"};
f8.ff.contasBanc.push({id:"c5", nome:"Conta Banco A", personaId:"socio", banco:"Banco A Casa"}, {id:"c6", nome:"Conta Pro Labore", personaId:"socio", banco:"Banco Y - Pro Labore"},
  {id:"c7", nome:"Conta Duas Chaves", personaId:"socio", banco:"Banco W"}, {id:"c8", nome:"Conta Banco V", personaId:"socio", banco:"Banco V"});
r = contasPixDaLinha(linha("Socio Teste · Conta Banco A"), f8);
t("conta do sócio no Banco A sem chave: sai a chave do sócio no Banco A", r.contas[0].chave==="chave-do-socio-banco-a" && r.contas[0].banco==="Banco A", JSON.stringify(r.contas));
r = contasPixDaLinha(linha("Socio Teste · Conta Pro Labore"), f8);
t("duas chaves no banco: vale a sem complemento (nunca a da empresa)", r.contas[0].chave==="chave-socio-banco-y", JSON.stringify(r.contas));
r = contasPixDaLinha(linha("Socio Teste · Conta Duas Chaves"), f8);
t("duas chaves iguais no mesmo banco: semChave (o financeiro escolhe)", !r.contas[0].chave && r.contas[0].semChave===true, JSON.stringify(r.contas));
r = contasPixDaLinha(linha("Socio Teste · Conta Banco V"), f8);
t("chave de OUTRA pessoa no mesmo banco nunca entra", !r.contas[0].chave && r.contas[0].semChave===true, JSON.stringify(r.contas));
r = contasPixDaLinha(linha("Socio Teste · Conta Prestador Sem Chave"), f8);
t("conta ligada a prestador continua sem a chave do sócio", !r.contas[0].chave && r.contas[0].semChave===true, JSON.stringify(r.contas));

console.log("\n"+ok+" certos, "+bad+" falhas"); process.exit(bad ? 1 : 0);
