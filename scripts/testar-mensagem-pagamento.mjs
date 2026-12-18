// TESTE (17/12/2026, Marcus): a mensagem que a representante copia para a revendedora. Formato aprovado, só dado público, chave da conta escolhida. Também a troca de conta depois de direcionar.
// Tudo em memória, com nomes, contas e chaves INVENTADAS. Uso: node scripts/testar-mensagem-pagamento.mjs (saída 1 = falha).
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { contasPixDaLinha } = await jiti.import("@/server/rep-pix-conta");
const { semInterno } = await jiti.import("@/server/rep-pag");
const { identidadeEInstrucao } = await jiti.import("@/apps/montagem/lib/chave-da-parte");
const { identidadeDaConta } = await jiti.import("@/apps/montagem/lib/conta-identidade");
const { partesDasDivisoes } = await jiti.import("@/apps/montagem/domain/pagamento-rep");
const { trocarContaParte } = await jiti.import("@/apps/montagem/domain/edicao-acerto");
const { mensagemPagamento, contaPublica, tipoPublico, chaveFormatada, bancoPublico } = await jiti.import("@/apps/montagem/lib/pagamento-publico");
const SOCIOS_TESTE = "Marcus";   // nome curto do sócio no cadastro da família (o nome completo vem de domain/pessoas.js)
let ok = 0, bad = 0; const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { bad++; console.log("  FALHA "+n+" -> "+(typeof x==="string" ? x : JSON.stringify(x))); } };

const s = {
  saldosContas:{blocos:[{id:"59", nome:"Serenity · 59"}, {id:"46", nome:"Mayz · 46"}], contas:[
    {id:"s59", nome:"Safra Serenity", bloco:"59"}, {id:"s59g", nome:"Safra Serenity Conta Garantida", bloco:"59"}, {id:"i59", nome:"Itaú Empresas 59", bloco:"59"}, {id:"c46", nome:"Sicredi Shopping 46", bloco:"46"}, {id:"f46", nome:"Safra 46", bloco:"46"}, {id:"u46", nome:"Unicred 46", bloco:"46"}]},
  px:{contas:[{label:"PIX - SAFRA - 59", caixaId:"s59", chave:"0a0a0a0a-1111-4222-8333-abcdefabcdef", chaveTipo:"RANDOM"}, {label:"PIX - ITAU - 59", caixaId:"i59", chave:"caixa59@exemplo.com", chaveTipo:"EMAIL"},
    {label:"PIX - SICREDI - 46", caixaId:"c46", chave:"22222222000122", chaveTipo:"CNPJ"}, {label:"PIX - SAFRA - 46", caixaId:"f46", chave:"safra46@exemplo.com", chaveTipo:"EMAIL"}]},
  cp:{chaves:{"forn|Loja Forn":{nome:"Loja Forn", regra:"fixa", chave:"11144477735", chaveTipo:"CPF", banco:"Sicredi - Pró Labore", favorecido:"Titular Diferente Teste"}}, func:{"Pessoa Completa De Teste":{chave:"41987650000", chaveTipo:"TELEFONE", banco:"Nubank", colabId:"col1"}},
    destinos:[{id:"d59", nome:"CNPJ 59 · Serenity", tipo:"CNPJ", cnpjId:"59", ativo:true}, {id:"d46", nome:"CNPJ 46 · Mayz Comércio de Moda", tipo:"CNPJ", cnpjId:"46", ativo:true}, {id:"dm", nome:SOCIOS_TESTE, tipo:"FAMILIA", personaId:"m", ativo:true},
      {id:"df", nome:"Loja Forn", tipo:"FORNECEDOR", chaveRef:"forn|Loja Forn", numerario:"PX", numerarioNome:"Pix - Loja Forn - PF", ativo:true}, {id:"dp", nome:"Pessoa (produção externa)", tipo:"PRESTADOR", colabId:"col1", numerario:"PY", ativo:true}, {id:"dz", nome:"Sem Chave Teste", tipo:"PRESTADOR", numerario:"PZ", ativo:true}]},
  ff:{personas:[{id:"m", nome:SOCIOS_TESTE}], prest:[{id:"pg", nome:"Oficina Teste", responsavelId:"m", chavePix:"33.333.333/0001-33", chavePixTipo:"CNPJ"}, {id:"pn", nome:"Beltrana "+SOCIOS_TESTE, responsavelId:"m", chavePix:"(41) 98888-0000", chavePixTipo:"TELEFONE"}],
    contasBanc:[{id:"cbo", personaId:"m", nome:"Conta Oficina Performace", prestadorId:"pg", banco:"Bradesco", ativo:true, numerario:"P1", numerarioNome:"Pix - Socio Interno - PF"}, {id:"cbn", personaId:"m", nome:"Conta Beltrana", prestadorId:"pn", banco:"Nubank Casa", ativo:true, numerario:"P2"},
      {id:"cb1", personaId:"m", nome:"Conta "+SOCIOS_TESTE+" — Nubank", banco:"Nubank", chavePix:"41977770000", chavePixTipo:"TELEFONE", ativo:true, numerario:"P3"}, {id:"cb2", personaId:"m", nome:"Conta "+SOCIOS_TESTE+" — Caixa", banco:"Caixa", chavePix:"9b9b9b9b-1111-4222-8333-abcdefabcd32", chavePixTipo:"RANDOM", ativo:true, numerario:"P3"}]}, pf:{} };
const nomeD = (id) => s.cp.destinos.find((d) => d.id===id).nome;
const direciona = (divs, valor) => partesDasDivisoes(divs.map((d) => { const dst = s.cp.destinos.find((x) => x.id===d.destinoId); return Object.assign({via:"pix", conta:""}, d, d.conta ? identidadeDaConta(s, dst, d.conta) : {}); }), valor, null, nomeD, (desc, dv) => identidadeEInstrucao(s, desc, dv));
const linhaDe = (partes, valor) => ({tipo:"pagamento", pid:"p1", forma:"pix", valor, enviada:true, partes});
const api = (l) => contasPixDaLinha(JSON.parse(JSON.stringify(l)), s).contas;
const texto = (c) => mensagemPagamento(Object.assign({}, c, {beneficiario:c.empresa}));
const um = (destinoId, conta, valor) => { const c = api(linhaDe(direciona([{destinoId, conta, valor:valor||1537.2}], valor||1537.2), valor||1537.2))[0]; return c.chave ? texto(c) : c; };

console.log("1) Formato aprovado, letra por letra (conta de prestador na lista do sócio)");
const esperado = ["💳 *PAGAMENTO VIA PIX*", "", "💰 *Valor:* R$ 1.537,20", "🏦 *Banco:* Bradesco", "👤 *Beneficiário:* Oficina Teste", "", "✅ Após pagar, *envie o comprovante aqui*. 🙏", "", "🔑 *Chave Pix (CNPJ):*", "", "33333333000133"].join("\n");
t("título fixo e linhas em branco do WhatsApp", /^💳 \*PAGAMENTO VIA PIX\*\n\n💰/.test(um("dm", "Conta Oficina Performace")) && /\n\n✅ Após pagar/.test(um("dm", "Conta Oficina Performace")));
t("mensagem igual ao padrão", um("dm", "Conta Oficina Performace")===esperado, um("dm", "Conta Oficina Performace"));
t("nada do nome interno (sócio, conta, numerário)", !/Marcus|Performace|numer|Pix - /i.test(um("dm", "Conta Oficina Performace")));

console.log("2) Modalidades");
let m = um("df", ""); t("fornecedor: nome comercial no título, titular certo no Beneficiário", m.includes("*PAGAMENTO VIA PIX*") && m.includes("*Beneficiário:* Titular Diferente Teste") && m.includes("(CPF):*\n\n11144477735"), m);
t("banco sem o complemento interno", m.includes("*Banco:* Sicredi\n"), m);
m = um("dp", ""); t("produção externa: sem a classificação, beneficiário com o nome da ficha", m.includes("*PAGAMENTO VIA PIX*") && !/produção/i.test(m) && m.includes("*Beneficiário:* Pessoa Completa De Teste") && m.includes("(Telefone):*\n\n41987650000"), m);
m = um("dm", "Conta Beltrana"); t("prestador com o nome do sócio no fim: sai só o nome dele", m.includes("*PAGAMENTO VIA PIX*") && !/marcus/i.test(m) && m.includes("*Banco:* Nubank\n"), m);
m = um("dm", "Conta "+SOCIOS_TESTE+" — Caixa"); t("sócio: nome completo, nunca o nome da conta; chave aleatória inteira", /\*Beneficiário:\* Marcus \S+ /.test(m) && m.includes("(Aleatória):*\n\n9b9b9b9b-1111-4222-8333-abcdefabcd32") && !/Conta/.test(m), m);
m = um("d59", "Itaú Empresas 59"); t("empresa: banco e chave da conta escolhida", m.includes("*PAGAMENTO VIA PIX*") && m.includes("*Banco:* Itaú\n") && m.includes("(E-mail):*\n\ncaixa59@exemplo.com"), m);
m = um("d59", "Safra Serenity"); t("empresa, outra conta: outra chave", m.includes("0a0a0a0a-1111-4222-8333-abcdefabcdef") && m.includes("*Banco:* Safra\n"), m);
m = um("dz", ""); t("sem chave: não monta mensagem nem usa chave de outro", m.semChave===true && !m.chave, m);

console.log("3) Pagamento dividido em duas contas");
const pd = direciona([{destinoId:"df", valor:300}, {destinoId:"d46", conta:"Safra 46", valor:200.5}], 500.5), cs = api(linhaDe(pd, 500.5));
t("duas mensagens, cada uma com o seu valor e a sua chave", cs.length===2 && texto(cs[0]).includes("R$ 300,00") && texto(cs[0]).endsWith("\n11144477735") && texto(cs[1]).includes("R$ 200,50") && texto(cs[1]).endsWith("\nsafra46@exemplo.com"), cs);

console.log("4) Conta trocada pelo Financeiro depois de direcionar");
const pt = direciona([{destinoId:"d59", conta:"Safra Serenity", valor:410}], 410), dpT = {divisoes:[{destinoId:"d59", conta:"Safra Serenity", valor:410, via:"pix", contaId:"s59", contaOrigem:"sc"}]};
const tr = trocarContaParte({id:"LFR_P1", linhas:[linhaDe(pt, 410)]}, dpT, {pid:"p1", j:0}, {id:"d46", cta:"Sicredi Shopping 46", rot:"CNPJ 46 · Mayz Comércio de Moda · Sicredi Shopping 46"}, {por:"Teste", ts:Date.now()+5});
const ptN = tr.lf.linhas[0].partes[0]; m = texto(api(tr.lf.linhas[0])[0]);
t("a mensagem traz a chave da conta nova", m.endsWith("\n22222222000122") && m.includes("*Banco:* Sicredi\n") && !m.includes("0a0a0a0a"), m);
t("a instrução antiga fica só no registro da troca", !ptN.pix && !ptN.contaId && ptN.contaHist[0].pixAntes && ptN.contaHist[0].pixAntes.chave.indexOf("0a0a")===0 && !tr.dp.divisoes[0].contaId, ptN);
const velha = Object.assign({}, pt[0], {descricao:"CNPJ 46 · Mayz · Sicredi", contaHist:[{ts:pt[0].pix.em+10, de:pt[0].descricao, para:"CNPJ 46 · Mayz · Sicredi"}]});
t("troca feita antes desta correção: também vale a conta de agora", api(linhaDe([velha], 410))[0].chave==="22.222.222/0001-22", api(linhaDe([velha], 410)));
t("sem troca: a instrução guardada continua valendo, mesmo com o cadastro mudado", (() => { const g = JSON.parse(JSON.stringify(pt[0])); g.pix.chave = "antiga@exemplo.com"; g.pix.tipo = "EMAIL"; return api(linhaDe([g], 410))[0].chave==="antiga@exemplo.com"; })());

console.log("5) Rótulo antigo 'CNPJ · empresa · banco'");
const rot = (d) => api(linhaDe([{descricao:d, valor:10, comprovante:null, ok:false}], 10))[0];
t("acha a conta desse banco", rot("CNPJ 46 · Mayz · Safra").chave==="safra46@exemplo.com", rot("CNPJ 46 · Mayz · Safra"));
t("banco sem chave cadastrada: avisa, nunca a chave de outro banco", !rot("CNPJ 46 · Mayz · Unicred").chave, rot("CNPJ 46 · Mayz · Unicred"));

console.log("6) O que sai na API e na tela da representante");
const lf = {id:"LFR_P1", origem:"rep", linhas:[linhaDe(direciona([{destinoId:"dm", conta:"Conta Oficina Performace", valor:100}], 100), 100)]}, fora = semInterno(lf), pF = fora.linhas[0].partes[0];
t("sem instrução interna, numerário nem registro de troca", !pF.pix && !pF.contaHist && !/numerario|Socio Interno/.test(JSON.stringify(fora)), pF);
t("o registro do banco não muda", !!lf.linhas[0].partes[0].pix);
t("a tela mostra só quem recebe", contaPublica(pF)==="Oficina Teste", contaPublica(pF));
t("conta da família sem instrução: a tela não mostra o nome interno", contaPublica({descricao:SOCIOS_TESTE+" · Conta Oficina Performace"})==="", contaPublica({descricao:SOCIOS_TESTE+" · Conta Oficina Performace"}));
const c0 = api(lf.linhas[0])[0]; t("a rota da chave não devolve o nome do numerário", c0.numerario===true && !/Socio Interno/.test(JSON.stringify(c0)), c0);

console.log("7) Chave: tipo e formato sem perder número");
t("11 números que só podem ser CPF, ou só celular", tipoPublico("", "11144477735")==="CPF" && tipoPublico("CPF", "41987650000")==="TELEFONE");
t("telefone com +55", chaveFormatada("TELEFONE", "+5541987650000")==="+55 (41) 98765-0000", chaveFormatada("TELEFONE", "+5541987650000"));
t("chave fora do padrão sai como está", chaveFormatada("CPF", "123")==="123" && chaveFormatada("EMAIL", "a.b@c.com")==="a.b@c.com");
t("banco a definir não aparece", bancoPublico("a definir")==="" && !mensagemPagamento({titulo:"X", valor:1, banco:"", tipo:"", chave:"1", beneficiario:"X"}).includes("Banco"));

console.log("8) Chave por último, sem enfeite (18/12/2026)");
const ult = (x) => x.split("\n").pop(), pen = (x) => x.split("\n").slice(-3);
const cria = (tipo, chave) => mensagemPagamento({valor:626.2, banco:"Sicredi", beneficiario:"Mayz Comércio de Moda Praia, Lingeries e Acessórios Ltda", tipo, chave:chaveFormatada(tipo, chave), chaveBruta:chave});
const MODELO = ["💳 *PAGAMENTO VIA PIX*", "", "💰 *Valor:* R$ 626,20", "🏦 *Banco:* Sicredi", "👤 *Beneficiário:* Mayz Comércio de Moda Praia, Lingeries e Acessórios Ltda", "", "✅ Após pagar, *envie o comprovante aqui*. 🙏", "", "🔑 *Chave Pix (CNPJ):*", "", "46873285000176"].join("\n");
t("modelo exato do Marcus (CNPJ)", cria("CNPJ", "46.873.285/0001-76")===MODELO, cria("CNPJ", "46.873.285/0001-76"));
t("CNPJ já só com números: igual", cria("CNPJ", "46873285000176")===MODELO);
const casos = [["CNPJ","00.123.456/0001-90","00123456000190"], ["CPF","012.345.678-90","01234567890"], ["CPF","01234567890","01234567890"], ["TELEFONE","(41) 98765-0000","41987650000"], ["TELEFONE","+55 (41) 98765-0000","+5541987650000"], ["TELEFONE","+5541987650000","+5541987650000"], ["EMAIL","Fulano.Teste@Exemplo.com","Fulano.Teste@Exemplo.com"], ["ALEATORIA","9B9b9b9b-1111-4222-8333-abcdefabcd32","9B9b9b9b-1111-4222-8333-abcdefabcd32"]];
casos.forEach(([tp, bruta, esp]) => { const x = cria(tp, bruta); t("última linha = chave: "+tp+" "+bruta, ult(x)===esp && pen(x)[1]==="" && /^🔑 \*Chave Pix/.test(pen(x)[0]) && !x.endsWith("\n") && !/[*`"'()]/.test(ult(x).replace(/^\+/, "")) || (tp==="EMAIL" && ult(x)===esp), x); });
t("zero à esquerda do CNPJ e do CPF fica", ult(cria("CNPJ", "00.123.456/0001-90")).startsWith("00") && ult(cria("CPF", "012.345.678-90")).startsWith("0"));
t("CNPJ com letras (novo padrão): como está, sem tirar nada", ult(mensagemPagamento({valor:1, tipo:"", chave:"12.ABC.345/01DE-35", beneficiario:"X"}))==="12.ABC.345/01DE-35");
t("sem banco: a linha some e nada é inventado", !/Banco/.test(mensagemPagamento({valor:5, tipo:"CNPJ", chave:"46873285000176", beneficiario:"X"})));
t("sem tipo: título da chave sem parênteses", /\n🔑 \*Chave Pix:\*\n\n/.test(mensagemPagamento({valor:5, tipo:"", chave:"abc", beneficiario:"X"})));
t("o cadastro não é alterado pela mensagem", (() => { const cad = {chave:"46.873.285/0001-76"}; cria("CNPJ", cad.chave); return cad.chave==="46.873.285/0001-76"; })());
t("título fixo, sem nome interno em nenhuma", casos.every(([tp, b]) => cria(tp, b).startsWith("💳 *PAGAMENTO VIA PIX*\n\n") && !/numer|negocia|Marcus/i.test(cria(tp, b))));
console.log(ok+" certos, "+bad+" falhas"); process.exit(bad ? 1 : 0);
