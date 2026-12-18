// Teste da RODADA 1 DOS CADASTROS (11/12/2026). Dados INVENTADOS (nenhuma chave real). Uso: node scripts/testar-cadastros-rodada1.mjs
// Cobre: a conta escolhida determina a chave · a identidade da conta sobrevive à gravação da divisão · instrução já enviada não muda · registro antigo só com texto continua valendo
// · funcionário pelo id do RH (leitura, gravação e troca de nome) · duas Amandas separadas · produtora externa sem RH · destino repetido · RP de representante
// · arquivo local de cadastro da 3110 (diferença, leitura por cima, oficial mais novo vence, repetir não muda nada).
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { dadosDaConta, chaveDaParte, identidadeEInstrucao } = await jiti.import("@/apps/montagem/lib/chave-da-parte");
const { identidadeDaConta } = await jiti.import("@/apps/montagem/lib/conta-identidade");
const { chavesDoDestino } = await jiti.import("@/apps/montagem/lib/chave-do-destino");
const { fichaFunc } = await jiti.import("@/apps/montagem/lib/func-do-colab");
const { cpReduz, destinoVigente } = await jiti.import("@/apps/montagem/domain/controle-pagamentos");
const { dpReduz } = await jiti.import("@/apps/montagem/domain/direcionar-pix");
const { prReduz, pessoaCasa, ehExternaCasa } = await jiti.import("@/apps/montagem/domain/producao");
const { partesDasDivisoes } = await jiti.import("@/apps/montagem/domain/pagamento-rep");
const cad = await jiti.import("@/server/cadastro-3110");
const { contasPixDaLinha } = await jiti.import("@/server/rep-pix-conta");
const { fontesDoEstado } = await jiti.import("@/apps/montagem/domain/cadastro-fontes");
const { montarCentral } = await jiti.import("@/apps/montagem/domain/cadastro-central");

let ok = 0, falha = 0;
const t = (n, c, x) => { if(c){ ok++; console.log("  OK    "+n); } else { falha++; console.log("  FALHA "+n+(x!==undefined ? " -> "+(typeof x==="string" ? x : JSON.stringify(x)) : "")); } };
const K = { sant:"41900000001", caixa:"11122233396", itau:"aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", marcoPj:"41900000009", mich:"41911110000", amandaM:"22233344405", nova:"41922220000" };
const estado = () => ({
  px:{contas:[{id:"PIX - ITAÚ PJ - MARCO", label:"PIX - ITAÚ PJ - MARCO", caixaId:"itm1", chave:K.marcoPj, chaveTipo:"TELEFONE"}, {id:"PIX - SICREDI - H&O", label:"PIX - SICREDI - H&O", caixaId:"sicredi_ho_app", chave:"ho@exemplo.com", chaveTipo:"EMAIL"}, {id:"PIX - CAIXA H&O", label:"PIX - CAIXA H&O", caixaId:"caixa_ho", chave:"caixaho@exemplo.com", chaveTipo:"EMAIL"}]},
  saldosContas:{blocos:[{id:"ITM", nome:"Itaú Marco PJ"}, {id:"HO", nome:"H&O"}], contas:[{id:"itm1", nome:"Itaú Marco PJ", bloco:"ITM"}, {id:"sicredi_ho_app", nome:"Sicredi H&O App", bloco:"HO"}, {id:"caixa_ho", nome:"Caixa H&O", bloco:"HO"}]},
  ff:{personas:[{id:"anamaria", nome:"Anamaria", tipo:"SOCIO"}, {id:"marcus", nome:"Marcus", tipo:"SOCIO"}], prest:[], dividas:[], hist:[],
    contasBanc:[
      {id:"cbS", nome:"Conta Anamaria - Santander", banco:"Santander", tipo:"PF", personaId:"anamaria", ativo:true, chavePix:"", chaveRef:"pes|Anamaria|Santander", numerario:"PXA", numerarioNome:"Pix - Santander - Anamaria"},
      {id:"cbC", nome:"Conta Anamaria - Caixa", banco:"Caixa", tipo:"PF", personaId:"anamaria", ativo:true, chavePix:"", chaveRef:"pes|Anamaria|Caixa", numerario:"PAC", numerarioNome:"Pix - Caixa Econômica - Anamaria"},
      {id:"cbI", nome:"Conta Anamaria - Itaú", banco:"Itaú", tipo:"PF", personaId:"anamaria", ativo:true, chavePix:K.itau, chavePixTipo:"ALEATORIA", chaveRef:"pes|Anamaria|Itaú", numerarioPendente:true},
      {id:"cbR", nome:"Pix rev. Anamaria", banco:"Santander", tipo:"PF", personaId:"anamaria", ativo:true, chavePix:"", chaveRef:"pes|Anamaria|Santander", aliasDe:"cbS"},
      {id:"cbX", nome:"Conta Anamaria - Sicredi", banco:"Sicredi", tipo:"PF", personaId:"anamaria", ativo:true, chavePix:"", contaPessoal:false},
      {id:"cbM2", nome:"Itaú Black M2", banco:"Itaú", tipo:"PF", personaId:"marcus", ativo:true, chavePix:"", semPix:true}]},
  cp:{orientacoes:[], destinos:[
      {id:"dA", nome:"Anamaria", tipo:"FAMILIA", personaId:"anamaria", ativo:true, numerario:"PXA", numerarioNome:"Pix - Santander - Anamaria"},
      {id:"dM", nome:"Marcus", tipo:"FAMILIA", personaId:"marcus", ativo:true, numerario:"PXM", numerarioNome:"Pix - Marcus"},
      {id:"dITM", nome:"Itaú Marco PJ", tipo:"CNPJ", cnpjId:"ITM", ativo:true},
      {id:"dHO", nome:"CNPJ H&O · H&O Apps", tipo:"CNPJ", cnpjId:"HO", ativo:true, numerario:"PSH", numerarioNome:"Pix Sicredi H&O", contaId:"sicredi_ho_app"},
      {id:"dMich", nome:"Michele Brito", tipo:"PRESTADOR", ativo:true, colabId:"michele-brito-lima-cassemiro", numerario:"PS", numerarioNome:"Pix Serviços"},
      {id:"dAmO", nome:"Amanda de Oliveira Silva", tipo:"PRESTADOR", ativo:true, colabId:"amanda-de-oliveira-silva"},
      {id:"dNic", nome:"Nicole Teste", tipo:"PRESTADOR", ativo:true}, {id:"dNic2", nome:"Nicole Teste", tipo:"PRESTADOR", ativo:false, duplicadoDe:"dNic"}],
    chaves:{"pes|Anamaria|Santander":{grupo:"pes", nome:"Anamaria", banco:"Santander", chave:K.sant, chaveTipo:"TELEFONE"}, "pes|Anamaria|Caixa":{grupo:"pes", nome:"Anamaria", banco:"Caixa", chave:K.caixa, chaveTipo:"CPF"}, "pes|Anamaria|Itaú":{grupo:"pes", nome:"Anamaria", banco:"Itaú", chave:K.itau, chaveTipo:"ALEATORIA"}},
    func:{"Michele Brito Lima Cassemiro":{chave:K.mich, chaveTipo:"TELEFONE", vinculo:"", colabId:"michele-brito-lima-cassemiro"}, "Amanda de Miranda Gonçalves":{chave:K.amandaM, chaveTipo:"CPF", vinculo:"", colabId:"amanda-de-miranda-goncalves"}}},
  pf:{fornecedores:[], pedidos:[]}, pr:{pessoasCasa:[], historico:[], funcionarias:[], codigos:[], lancamentos:{}, movCasa:[]}, rh:null,
  dp:{pix:[{id:"p1", valor:300, divisoes:[]}]}
});
let s = estado();

console.log("1. a conta escolhida determina a chave");
const c1 = dadosDaConta(s, "Anamaria · Conta Anamaria - Santander"), c2 = dadosDaConta(s, "Anamaria · Conta Anamaria - Caixa"), c3 = dadosDaConta(s, "Anamaria · Conta Anamaria - Itaú");
t("Santander devolve a chave do Santander", c1 && c1.chave===K.sant && c1.tipo==="TELEFONE", c1);
t("Caixa devolve a chave da Caixa", c2 && c2.chave===K.caixa && c2.tipo==="CPF", c2);
t("Itaú devolve a chave do Itaú", c3 && c3.chave===K.itau, c3);
t("as três chaves são diferentes", new Set([c1 && c1.chave, c2 && c2.chave, c3 && c3.chave]).size===3);
t("numerário é o da conta (Caixa = PAC; Itaú sem código não herda o do Santander)", c2 && /Caixa/.test(c2.numerario) && c1 && /Santander/.test(c1.numerario) && c3 && !c3.numerario, [c1 && c1.numerario, c2 && c2.numerario, c3 && c3.numerario]);
const cR = dadosDaConta(s, "Anamaria · Pix rev. Anamaria"); t("outro nome da conta Santander devolve a MESMA chave do Santander", cR && cR.chave===K.sant, cR);
const cX = dadosDaConta(s, "Anamaria · Conta Anamaria - Sicredi"); t("conta sem chave fica SEM chave (não pega a de outra conta)", cX && cX.semChave===true && !cX.chave, cX);
const cM = dadosDaConta(s, "Marcus · Itaú Black M2"); t("Itaú Black M2 não recebe Pix (sem chave, sem a chave do Marco PJ)", cM && cM.semChave===true && cM.semPix===true && !cM.chave, cM);
const cPJ = dadosDaConta(s, "Itaú Marco PJ · PIX - ITAÚ PJ - MARCO"); t("Itaú Marco PJ continua com a chave dele", cPJ && cPJ.chave===K.marcoPj, cPJ);
const cB = dadosDaConta(s, "PF · Anamaria · Caixa"); t("rótulo antigo 'PF · sócio · banco' continua valendo", cB && cB.chave===K.caixa, cB);
const hH = chavesDoDestino(s, s.cp.destinos.find((d) => d.id==="dHO")); t("H&O ligado à conta Sicredi: só a chave dela, numerário PSH", hH.length===1 && hH[0].chave==="ho@exemplo.com" && hH[0].folha==="Pix Sicredi H&O", hH);

console.log("2. identidade da conta guardada na divisão, na parte e no servidor");
const dA = s.cp.destinos.find((d) => d.id==="dA");
t("identidade pelo texto da conta", JSON.stringify(identidadeDaConta(s, dA, "Conta Anamaria - Caixa"))===JSON.stringify({contaId:"cbC", contaOrigem:"ff.cb"}));
const rd = dpReduz(s, {op:"divisao", id:"p1", por:"teste", divisoes:[{destinoId:"dA", valor:100, conta:"Conta Anamaria - Caixa"}, {destinoId:"dA", valor:120, conta:"Conta Anamaria - Itaú"}, {destinoId:"dITM", valor:80, conta:"Itaú Marco PJ"}]});
const dv = rd.patch && rd.patch.dp ? rd.patch.dp.pix.find((p) => p.id==="p1").divisoes : [];
t("a gravação da divisão mantém contaId e contaOrigem", dv.length===3 && dv[0].contaId==="cbC" && dv[0].contaOrigem==="ff.cb" && dv[1].contaId==="cbI" && dv[2].contaId==="itm1" && dv[2].contaOrigem==="sc", dv);
t("a ordem das divisões não muda", dv.map((d) => d.valor).join()==="100,120,80");
const parte = Object.assign({descricao:"Anamaria · Conta Anamaria - Caixa", valor:100}, identidadeEInstrucao(s, "Anamaria · Conta Anamaria - Caixa", dv[0]));
t("a parte guarda a conta e a instrução enviada", parte.contaId==="cbC" && parte.pix && parte.pix.chave===K.caixa, parte);
const ps = partesDasDivisoes([{destinoId:"dA", valor:100, conta:"Conta Anamaria - Caixa", contaId:"cbC", contaOrigem:"ff.cb"}], 100, null, (id) => (s.cp.destinos.find((d) => d.id===id) || {}).nome, (desc, d) => identidadeEInstrucao(s, desc, d));
t("partesDasDivisoes carimba a parte de uma conta só", ps.length===1 && ps[0].contaId==="cbC" && ps[0].pix && ps[0].pix.chave===K.caixa, ps);
// o cadastro muda DEPOIS: a instrução enviada fica; direcionamento novo usa a chave nova
const s2 = JSON.parse(JSON.stringify(s)); s2.cp.chaves["pes|Anamaria|Caixa"].chave = K.nova; s2.cp.chaves["pes|Anamaria|Caixa"].chaveTipo = "TELEFONE";
const velha = dadosDaConta(s2, parte.descricao, parte), novaL = dadosDaConta(s2, parte.descricao);
t("instrução já enviada conserva a chave de quando foi enviada", velha && velha.chave===K.caixa && velha.guardada===true, velha);
t("direcionamento novo usa a chave nova", novaL && novaL.chave===K.nova, novaL);
const s3 = JSON.parse(JSON.stringify(s)); s3.ff.contasBanc.find((c) => c.id==="cbC").nome = "Caixa da Anamaria";   // a conta mudou de nome: a identidade acha
const porId = dadosDaConta(s3, "Anamaria · Conta Anamaria - Caixa", {destinoId:"dA", contaId:"cbC", contaOrigem:"ff.cb"});
t("conta renomeada é achada pela identidade guardada", porId && porId.chave===K.caixa, porId);
t("registro antigo, só com o texto, continua valendo", !!chaveDaParte(s, "Anamaria · Conta Anamaria - Santander") && chaveDaParte(s, "Anamaria · Conta Anamaria - Santander").chave===K.sant);
const srv = contasPixDaLinha({pid:"p1", forma:"pix", valor:100, enviada:true, partes:[{descricao:"Anamaria · Conta Anamaria - Caixa", valor:100, comprovante:null, ok:false, contaId:"cbC", contaOrigem:"ff.cb", destinoId:"dA"}]}, s);
t("admin das representantes recebe a chave da conta escolhida", srv && srv.contas && srv.contas[0] && srv.contas[0].chave.replace(/\D/g,"")===String(K.caixa).replace(/\D/g,""), srv);
const srv2 = contasPixDaLinha({pid:"p2", forma:"pix", valor:50, enviada:true, partes:[{descricao:"Marcus · Itaú Black M2", valor:50, comprovante:null, ok:false}]}, s);
t("admin das representantes não recebe chave para o M2", srv2 && srv2.contas && srv2.contas[0] && !srv2.contas[0].chave, srv2);

console.log("3. funcionário pelo id do RH");
t("destino ligado ao RH lê a chave da ficha do funcionário", chavesDoDestino(s, s.cp.destinos.find((d) => d.id==="dMich"))[0].chave===K.mich);
t("Amanda de Oliveira (sem ficha) fica SEM chave: não pega a da Amanda de Miranda", chavesDoDestino(s, s.cp.destinos.find((d) => d.id==="dAmO")).length===0);
let r = cpReduz(s, {op:"func_set", nome:"Michele B. L. Cassemiro Souza", colabId:"michele-brito-lima-cassemiro", por:"teste", patch:{chave:K.nova, chaveTipo:"TELEFONE"}});
const fn = r.patch.cp.func;
t("gravar com o nome novo cai na MESMA ficha (não cria outra)", Object.keys(fn).length===2 && fn["Michele Brito Lima Cassemiro"].chave===K.nova && fn["Michele Brito Lima Cassemiro"].nomeAtual==="Michele B. L. Cassemiro Souza", Object.keys(fn));
t("leitura pelo id acha a ficha depois da troca de nome", fichaFunc(r.patch.cp, "michele-brito-lima-cassemiro", "Michele B. L. Cassemiro Souza").ficha.chave===K.nova);
t("o destino ligado lê a chave nova", chavesDoDestino(Object.assign({}, s, {cp:r.patch.cp}), s.cp.destinos.find((d) => d.id==="dMich"))[0].chave===K.nova);
r = cpReduz(s, {op:"func_set", nome:"Fulano Sem Id", por:"teste", patch:{chave:K.nova}}); t("sem id, a gravação continua pelo nome (como antes)", r.patch.cp.func["Fulano Sem Id"].chave===K.nova && !r.patch.cp.func["Fulano Sem Id"].colabId);
t("ficha com outro id nunca é devolvida pelo nome", fichaFunc(s.cp, "outra-pessoa", "Amanda de Miranda Gonçalves")===null);

console.log("4. produção em casa: funcionárias e produtoras externas");
let sp = s;
const casa = (a) => { const x = prReduz(sp, Object.assign({op:"casa_pessoa_set", por:"teste"}, a)); if(x.patch && x.patch.pr) sp = Object.assign({}, sp, {pr:x.patch.pr}); return x; };
casa({id:"pc-am", nome:"Amanda de Miranda Gonçalves", tipo:"rh", colabId:"amanda-de-miranda-goncalves", nomes:["Amanda de Miranda", "Amanda Gonçalves"]});
casa({id:"pc-ao", nome:"Amanda de Oliveira Silva", tipo:"rh", colabId:"amanda-de-oliveira-silva", nomes:["Amanda de Oliveira"]});
casa({id:"pc-didi", nome:"Didi", tipo:"externo", destinoId:"dDidi", nomes:["Ligia (Didi)", "Ligia"]});
t("as duas Amandas são duas pessoas", pessoaCasa(sp.pr, "Amanda Gonçalves").id==="pc-am" && pessoaCasa(sp.pr, "Amanda de Oliveira").id==="pc-ao" && sp.pr.pessoasCasa.length===3);
t("primeiro nome sozinho não liga ninguém", pessoaCasa(sp.pr, "Amanda")===null && pessoaCasa(sp.pr, "Amanda Souza")===null);
t("Ligia e Didi são a mesma produtora externa, sem ficha de RH", pessoaCasa(sp.pr, "Ligia (Didi)").id==="pc-didi" && pessoaCasa(sp.pr, "Didi").colabId==="" && ehExternaCasa(sp.pr, "Ligia")===true);
t("nome que já é de outra pessoa é recusado", !casa({id:"pc-x", nome:"Outra", tipo:"externo", nomes:["Amanda de Miranda"]}).patch.pr);
t("funcionária sem id do RH é recusada", !casa({id:"pc-y", nome:"Sem Rh", tipo:"rh"}).patch.pr);
t("repetir a mesma gravação não muda nada", !casa({id:"pc-didi", nome:"Didi", tipo:"externo", destinoId:"dDidi", nomes:["Ligia (Didi)", "Ligia"]}).patch.pr);
t("produtora externa nova pode ser cadastrada depois", !!casa({nome:"Nova Produtora", tipo:"externo"}).patch.pr && ehExternaCasa(sp.pr, "Nova Produtora")===true);

console.log("5. destinos: representante e repetido");
r = cpReduz(s, {op:"destino_add", nome:"Rep Nova", tipo:"REPRESENTANTE", por:"teste"}); const dn = r.patch.cp.destinos.slice(-1)[0];
t("destino novo de representante nasce com RP · Pix Representantes", dn.numerario==="RP" && dn.numerarioNome==="Pix Representantes", dn);
r = cpReduz(s, {op:"destino_add", nome:"Prestador Novo", tipo:"PRESTADOR", por:"teste"}); t("prestador novo NÃO ganha numerário sozinho", r.patch.cp.destinos.slice(-1)[0].numerario==="");
t("id repetido de destino é recusado", !cpReduz(s, {op:"destino_add", id:"dNic", nome:"Nicole Teste", tipo:"PRESTADOR"}).patch.cp);
t("o id do destino desativado continua achando o principal", destinoVigente(s.cp, "dNic2").id==="dNic" && destinoVigente(s.cp, "dNic").id==="dNic");

console.log("6. arquivo local de cadastro da 3110");
const ofi = {destinos:[{id:"a", nome:"A", numerario:"PHO", ativo:true}, {id:"b", nome:"B", numerario:"", ativo:true}], func:{"Fulana":{chave:"1", vinculo:""}}};
const novo = {destinos:[{id:"a", nome:"A", numerario:"PSH", ativo:true, contaId:"x"}, {id:"b", nome:"B", numerario:"", ativo:true}, {id:"c", nome:"C", ativo:true}], func:{"Fulana":{chave:"1", vinculo:"", colabId:"fulana"}}};
const dados = {versao:1, colecoes:{}, registro:[]};
const n1 = cad.registrarCadastro("cp", novo, ofi, "teste", dados), n2 = cad.registrarCadastro("cp", novo, ofi, "teste", dados);
t("guarda só o que mudou (a, c e a ficha)", n1===3 && Object.keys(dados.colecoes.cp.destinos).sort().join()==="a,c" && dados.colecoes.cp.destinos.c.novo===true, dados.colecoes.cp);
t("repetir não muda nada", n2===0);
const lido = cad.comCadastro("cp", JSON.parse(JSON.stringify(ofi)), true, dados);
t("a leitura volta com o ajuste por cima", lido.destinos.length===3 && lido.destinos[0].numerario==="PSH" && lido.destinos[0].contaId==="x" && lido.func.Fulana.colabId==="fulana", lido);
const ofi2 = JSON.parse(JSON.stringify(ofi)); ofi2.destinos[0].numerario = "OUTRO";   // o oficial mudou depois
const lido2 = cad.comCadastro("cp", ofi2, true, dados);
t("oficial mais novo vence no campo que mudou; o resto do ajuste fica", lido2.destinos[0].numerario==="OUTRO" && lido2.destinos[0].contaId==="x", lido2.destinos[0]);
t("leitura parcial só ajusta a coleção que veio", (() => { const p = cad.comCadastro("cp", {func:{"Fulana":{chave:"1", vinculo:""}}}, false, dados); return !("destinos" in p) && p.func.Fulana.colabId==="fulana"; })());
t("exclusão não é registrada", Object.keys(cad.diferencaColecao("lista", ofi.destinos, [ofi.destinos[0]])).length===0);
const volta = cad.registrarCadastro("cp", ofi, ofi, "teste", dados); t("voltar ao oficial limpa o arquivo", volta===3 && !dados.colecoes.cp.destinos && !dados.colecoes.cp.func, dados.colecoes.cp);
t("o registro não guarda a chave inteira", (() => { const d2 = {colecoes:{}, registro:[]}; cad.registrarCadastro("cp", {func:{"Fulana":{chave:"12345678901", vinculo:""}}}, ofi, "teste", d2); return JSON.stringify(d2.registro).indexOf("12345678901")<0; })());

console.log("7. central de cadastros");
const sc7 = Object.assign({}, s, {pr:sp.pr, cnpjs:undefined});
sc7.cp = JSON.parse(JSON.stringify(s.cp)); sc7.cp.destinos.push({id:"dDidi", nome:"Ligia (Didi)", tipo:"PRESTADOR", ativo:true, casaId:"pc-didi", numerario:"PPP", numerarioNome:"Pix Produção"});
const fx = fontesDoEstado(sc7, {viewFam:true, verCpf:true, tem:(m) => m!=="rh"}), fichas = montarCentral(fx.registros, fx.ligacoes);
const fDidi = fichas.find((f) => f.fontes.some((x) => x.rid==="pr.casa:pc-didi")), fAna = fichas.find((f) => f.fontes.some((x) => x.rid==="ff.personas:anamaria")), fMar = fichas.find((f) => f.fontes.some((x) => x.rid==="ff.personas:marcus"));
t("Didi aparece com o nome Didi, ligada ao destino, com a chave pendente", fDidi && fDidi.nome==="Didi" && fDidi.fontes.some((x) => x.rid==="cp.destinos:dDidi") && fDidi.pendencias.some((p) => p.texto==="Chave Pix pendente") && fDidi.novaChave && fDidi.novaChave.op==="externo", fDidi && {nome:fDidi.nome, pend:fDidi.pendencias.map((p) => p.texto), nova:fDidi.novaChave});
t("Anamaria: três chaves, cada uma na sua conta", fAna && fAna.chaves.length===3 && fAna.chaves.every((k) => k.contaId && k.editar && k.editar.op==="chave_set"), fAna && fAna.chaves.map((k) => [k.banco, k.contaId, k.editar && k.editar.op]));
t("Anamaria: o outro nome da conta Santander não vira conta separada", fAna && !fAna.contas.some((c) => c.id==="cbR") && /Pix rev/.test(fAna.contas.find((c) => c.id==="cbS").nome));
t("Anamaria: Sicredi fora das contas pessoais não é pendência de chave", fAna && !fAna.pendencias.some((p) => p.texto==="Conta sem chave Pix"), fAna && fAna.pendencias.map((p) => p.texto+" "+p.evidencia));
t("Anamaria: Itaú sem código na DevMaster é pendência separada da chave", fAna && fAna.pendencias.some((p) => p.texto==="Conta sem numerário na DevMaster"));
t("M2 não aparece como pendência de chave Pix", fMar && !fMar.pendencias.some((p) => /chave/i.test(p.texto)), fMar && fMar.pendencias.map((p) => p.texto));
console.log(ok+" ok, "+falha+" falha"); process.exit(falha ? 1 : 0);
