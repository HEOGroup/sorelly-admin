// Sorelly Admin · montagem — domain/cadastro-fontes.js
// CENTRAL DE CADASTROS V1: um ADAPTADOR por fonte. Lê o estado que o servidor já liberou para a pessoa e devolve registros e ligações para domain/cadastro-central.js.
// SÓ LEITURA: nada aqui grava, despacha ação ou altera o estado. Os cadastros oficiais continuam nos módulos de hoje.
// 11/12/2026 (rodada 1): lê os vínculos por CÓDIGO (colabId, pr.pessoasCasa, chaveRef da conta, duplicadoDe) e diz ONDE cada chave é editada (`editar` e `novaChave`):
// a tela usa a operação do cadastro dono do dado (func_set, chave_set, prest_set, cb_set, forn_set). Nenhuma chave é copiada para outra base.
// Valores de chave: mesma regra das telas atuais (Chaves Pix e Direcionar), inclusive o arquivo local que completa o que o estado ainda não tem.
// `tem(modulo)` = o módulo veio do servidor para esta pessoa. Sem isso a fonte é pulada (o padrão do navegador não é dado real).
import { numerarioDaContaFamilia, numerarioDoContexto } from "@/apps/montagem/domain/elegibilidade-pix";
import { colaboradoresRh } from "@/apps/montagem/domain/rh";
import { REPRESENTANTES, funcionarios } from "@/apps/montagem/domain/pessoas";
import { cnpjsDe } from "@/apps/montagem/domain/cnpjs";
import { chaveAdminDaConta, contaDaCaixa, extrasSeed, funcSeed } from "@/apps/montagem/domain/pix-regras";
import { listaExternas, pessoaCasa } from "@/apps/montagem/domain/producao";
import { chaveDoPrestFam, chavePedidoAberto, chaveValida } from "@/apps/montagem/lib/chave-do-destino";
import { bancoDaConta } from "@/apps/montagem/lib/mensagem-pix";
import { normNome, docValido } from "@/apps/montagem/domain/cadastro-central";
import { IDENTIDADES, DESPESAS, DISTINTAS } from "@/apps/montagem/domain/cadastro-identidades";

var compacto = function(t){ return normNome(t).replace(/ /g, ""); };
var slug = function(t){ return normNome(t).replace(/ /g, "-"); };   // mesmo id que o RH usa para cada colaborador (domain/rh.js)
var CATEGORIAS = ["Fornecedores", "Prestadores de serviço", "Produção Casa", "Representantes", "Funcionários", "Sócios e familiares", "Prestadores familiares", "Empresas do grupo", "Sem categoria"];
var CENTRO_DE_CUSTO = function(p){ return /\//.test(p.nome || "") || p.id==="sorelly" || p.id==="familia"; };   // "Casa/Praia", "Sorelly", "Marco / Anamaria": rateio, não é pessoa
var FAV_EMPRESA = {"34":"Sorelly Comércio Atacadista de Semijoias", "46":"Mayz Comércio de Moda Praia, Lingeries e Acessórios Ltda", "59":"Serenity", "67":"Axis Comércio de Joias e Acessórios Ltda", "HO":"H&O Apps", "ho":"H&O Apps"};
var GRUPO_FICHA = {forn:"Fornecedores", prest:"Prestadores de serviço", pes:"Sócios e familiares", rep:"Representantes", ffp:"Prestadores familiares"};
var GRUPOS_FAMILIA = {pes:1, ffp:1};

/**
 * fontesDoEstado(s, {viewFam, verCpf, tem, catalogo})
 * → {registros, ligacoes, fora:{centrosDeCusto}}
 */
function fontesDoEstado(s, o){
  var regs = [], ligs = [], tem = o.tem || function(){ return true; }, fam = !!o.viewFam, fora = {centrosDeCusto:0};
  var porRid = {};
  var add = function(r){ r.contas = r.contas || []; r.chaves = r.chaves || []; r.numerarios = r.numerarios || []; r.alertas = r.alertas || []; porRid[r.rid] = r; regs.push(r); return r; };
  var liga = function(a, b, como){ ligs.push({a:a, b:b, como:como}); };
  var cat = {}; (o.catalogo || []).forEach(function(l){ cat[l.cod] = l; });
  var num = function(cod, nomeGuardado, ligadoA, origem){ return {cod:cod, nome:(cat[cod] && cat[cod].nome) || nomeGuardado || "", ligadoA:ligadoA, origem:origem, inexistente:!!o.catalogo && !cat[cod]}; };
  var chave = function(valor, tipo, banco, titular, origem, extra){ return chaveValida(valor) ? Object.assign({valor:String(valor).trim(), tipo:tipo || "", banco:banco || "", titular:titular || "", origem:origem}, extra) : null; };
  var poe = function(r, k){ if(k) r.chaves.push(k); };
  var cp = (tem("cp") && s.cp) || {}, ff = (tem("ff") && fam && s.ff) || {}, pf = (tem("pf") && s.pf) || {}, sc = (tem("sc") && s.saldosContas) || {}, px = (tem("px") && s.px) || null;

  // ── Empresas do grupo e contas bancárias da empresa (saldosContas + px)
  var cnpjs = cnpjsDe(s.cnpjs);
  (sc.blocos || []).forEach(function(b){
    var c = cnpjs.filter(function(x){ return x.id===b.id; })[0], contasPix = (sc.contas || []).filter(function(x){ return x.bloco===b.id && x.tipo!=="CAIXA" && !x.bloqueada && !/rotativo|garantida/i.test(x.nome); });
    if(!c && !contasPix.length) return;   // bloco só de saldo (ex.: "Bloqueado / A receber") não é pessoa nem empresa
    var r = add({rid:"sc.blocos:"+b.id, ordem:10, fonte:"Contas bancárias", entidade:"Empresa", idOriginal:b.id, nome:(c && c.nome) || b.nome, nomeCompleto:FAV_EMPRESA[b.id] || (c && c.nome) || b.nome, doc:c && c.cnpj, empresa:true,
      papel:{categoria:c ? "Empresas do grupo" : "Sem categoria", vinculo:c ? "Empresa do grupo" : "Bloco de contas", contexto:"Empresa", responsavel:"", situacao:""}});
    contasPix.forEach(function(x){
      var k0 = contaDaCaixa(px, x.id) || {}, sd = !k0.chave && px ? chaveAdminDaConta(x.nome) : null, k = k0.chave ? k0 : (sd || {}), banco = bancoDaConta(x.nome);
      var kk = chave(k.chave, k.chaveTipo, banco, FAV_EMPRESA[b.id], k0.chave ? "Chaves das contas (Pix)" : "Arquivo local de chaves", {contaId:x.id});
      r.contas.push({id:x.id, nome:x.nome, banco:banco, titular:FAV_EMPRESA[b.id] || r.nome, tipo:"Conta da empresa", temChave:!!kk});
      poe(r, kk);
      if(x.numerario) r.numerarios.push(num(x.numerario, "", "Conta "+x.nome, "Contas bancárias"));
    });
  });

  // ── Funcionários (RH) e quadro de pessoas (sócios e PJ)
  var porNomeRh = {};
  var funcs = tem("rh") && s.rh ? colaboradoresRh(s) : funcionarios().filter(function(f){ return f.vinculo==="clt"; }).map(function(f){ return {id:slug(f.nome), nome:f.nome, setor:f.setor, cnpj:f.cnpj, semRh:true}; });
  funcs.forEach(function(f){
    var r = add({rid:"rh.colab:"+f.id, ordem:20, fonte:"RH", entidade:"Colaborador", idOriginal:f.id, nome:f.nome, doc:o.verCpf ? f.cpf : "", docRestrito:(!o.verCpf && !!f.cpf) || !!f.semRh,
      papel:{categoria:"Funcionários", vinculo:f.setor || "", contexto:"Empresa", responsavel:f.cnpj ? "CNPJ "+f.cnpj : "", situacao:f.semRh ? "" : f.status==="DESLIGADO" ? "Inativo" : "Ativo", detalhe:f.semRh ? "Situação não lida (sem acesso ao RH)" : f.status==="AFASTADO" ? "Afastado" : ""}});
    porNomeRh[normNome(f.nome)] = r.rid;
    if(!f.semRh) r.novaChave = {pri:1, op:"func_set", nome:f.nome, colabId:f.id, onde:"Chaves Pix › Funcionários"};   // a chave do funcionário é uma só (salário e demais recebimentos)
  });
  funcionarios().filter(function(f){ return f.vinculo!=="clt"; }).forEach(function(f){
    var socio = f.vinculo==="socio", r = add({rid:"quadro:"+slug(f.nome), ordem:25, fonte:"Quadro de pessoas", entidade:socio ? "Sócio" : "Prestador PJ", idOriginal:slug(f.nome), nome:f.nome,
      papel:{categoria:socio ? "Sócios e familiares" : "Prestadores de serviço", vinculo:f.funcao || (socio ? "Sócio" : "Prestador PJ"), contexto:"Empresa", responsavel:"", situacao:""}});
    porNomeRh[normNome(f.nome)] = r.rid;
  });

  // ── Representantes
  // Representante com o nome de cadastro diferente do nome na lista de funcionários, mesma pessoa confirmada (Marcus, 14/12/2026): Maria Eduarda Antunes = Maria Eduarda de Assunção.
  var ALIAS_REP_FUNC = {"maria eduarda antunes":"maria eduarda de assuncao"};
  // Chave de Chaves Pix (grupo "rep") de quem já saiu da lista de representantes e hoje é só funcionária (confirmado pela direção).
  var ALIAS_CHAVE_REP_RH = {"ana maria divino da silva":"ana-maria-divino-da-silva", "nayale emanuele calixto":"nayale-emanuele-calixto", "rayssa alessandra ingatain teixeira":"rayssa-alessandra-ingatain"};
  // Representante da lista fixa que já tem Destino/Negociações ligados pelo código do fornecedor, confirmado pelo Marcus (15/12/2026):
  // liga a representante ao mesmo grupo (destino + fornecedor), sem duplicar cadastro nem criar campo novo em Negociações.
  var REP_FORN_ALIAS = {"mayara heloise cruz de almeida":40, "nagela eliney hess":43, "marciane silva de castro":44, "veridiana da rosa lemke fausto":42, "jessica tobias da silva":45};
  var repPorNome = {};
  REPRESENTANTES.forEach(function(x){
    var r = add({rid:"reps:"+slug(x.nome), ordem:30, fonte:"Representantes", entidade:"Representante", idOriginal:slug(x.nome), nome:x.nome, papel:{categoria:"Representantes", vinculo:"Representante", contexto:"Empresa", responsavel:"", situacao:"Ativo"}});   // quem está na lista atual de representantes é ativa (17/12/2026); quem saiu não entra aqui
    repPorNome[normNome(x.nome)] = r.rid;
    var nomeFunc = ALIAS_REP_FUNC[normNome(x.nome)] || normNome(x.nome);
    if(x.tambemFunc && porNomeRh[nomeFunc]) liga(r.rid, porNomeRh[nomeFunc], "Marcada no cadastro como também funcionária");
    if(REP_FORN_ALIAS[normNome(x.nome)]) liga(r.rid, "pf.fornecedores:"+REP_FORN_ALIAS[normNome(x.nome)], "Confirmado pelo Marcus: mesma pessoa (Destino/Negociações)");
  });

  // ── Fornecedores e prestadores das Negociações
  // Fornecedor 17 "Lucas" (sem documento) confirmado pelo Marcus (15/12/2026): é o sócio Lucas Rocha de Oliveira, recebendo como prestador dentro da empresa.
  var FORN_QUADRO_ALIAS = {17:"lucas rocha de oliveira"};
  var fornPorNome = {};
  (pf.fornecedores || []).forEach(function(f){
    var prest = f.tipo==="prestador", r = add({rid:"pf.fornecedores:"+f.id, ordem:40, fonte:"Negociações", entidade:prest ? "Prestador" : "Fornecedor", idOriginal:String(f.id), nome:f.nome, nomeCompleto:f.nomeCompleto || "", doc:docValido(f.documento) || docValido(f.cnpj),
      papel:{categoria:prest ? "Prestadores de serviço" : "Fornecedores", vinculo:f.cat || f.tipoNeg || (prest ? "Prestador" : "Fornecedor"), contexto:"Empresa", responsavel:"", situacao:f.ativo===false ? "Inativo" : f.ativo===true ? "Ativo" : ""}});   // 17/12/2026: ativo escrito = relação mantida pela direção, mesmo sem dívida aberta (Izadora)
    if(f.identidade) liga(r.rid, f.identidade, "Negociação aberta para um cadastro que já existia");   // 15/12/2026: escolhido na abertura (components/campo-cadastro.js)
    if(FORN_QUADRO_ALIAS[f.id] && porNomeRh[FORN_QUADRO_ALIAS[f.id]]) liga(r.rid, porNomeRh[FORN_QUADRO_ALIAS[f.id]], "Confirmado pelo Marcus: mesma pessoa (Quadro de pessoas)");
    poe(r, chave(f.chavePix, "", f.banco, "", "Negociações", {editar:{pri:3, op:"forn_set", id:f.id, onde:"Negociações"}}));
    if(prest) r.novaChave = {pri:3, op:"forn_set", id:f.id, onde:"Negociações"};
    var pp = chavePedidoAberto(s, f.nome); if(pp && tem("pf")) poe(r, chave(pp.chave, pp.tipo, pp.banco, pp.fav, "Pedido em aberto (Negociações)", {regra:"pedido"}));
    var k = compacto(f.nome); (fornPorNome[k] = fornPorNome[k] || []).push(r.rid);
  });

  // ── Fichas de Chaves Pix (estado + arquivo local, como na tela Chaves Pix)
  var fichas = Object.assign({}, cp.chaves || {});
  if(tem("cp")) extrasSeed().forEach(function(x){ var cur = fichas[x[0]] || {}; if(/@exemplo\.com$/i.test(String(cur.chave || ""))) cur = Object.assign({}, cur, {chave:"", chaveTipo:""});
    fichas[x[0]] = Object.assign({}, cur, {grupo:x[1], nome:x[2] || cur.nome, banco:x[3] || cur.banco, servico:x[4] || cur.servico, favorecido:x[7] || cur.favorecido || ""}, cur.chave ? {} : {chaveTipo:x[5], chave:x[6]}); });
  var fichaPorGrupoNome = {};
  Object.keys(fichas).sort().forEach(function(id){
    var x = fichas[id] || {}; if(!x.nome || !GRUPO_FICHA[x.grupo] || (GRUPOS_FAMILIA[x.grupo] && !fam)) return;
    var r = add({rid:"cp.chaves:"+id, ordem:70, fonte:"Chaves Pix", entidade:"Ficha de chave", idOriginal:id, nome:x.nome,
      papel:{categoria:GRUPO_FICHA[x.grupo], vinculo:x.servico || "Ficha de chave Pix", contexto:GRUPOS_FAMILIA[x.grupo] ? "Família" : "Empresa", responsavel:"", situacao:""}});
    var edFicha = {pri:1, op:"chave_set", id:id, base:{grupo:x.grupo, nome:x.nome, banco:x.banco || "", servico:x.servico || ""}, onde:"Chaves Pix"};
    poe(r, chave(x.chave, x.chaveTipo, x.banco, x.favorecido, "Chaves Pix", {regra:x.regra || "", editar:edFicha}));
    if(!chaveValida(x.chave)) r.novaChave = edFicha;
    var gk = x.grupo+"|"+normNome(x.nome);
    if(fichaPorGrupoNome[gk]) liga(r.rid, fichaPorGrupoNome[gk], "Mesma ficha de Chaves Pix (grupo e nome), outro banco"); else fichaPorGrupoNome[gk] = r.rid;
    if(x.grupo==="rep" && repPorNome[normNome(x.nome)]) liga(r.rid, repPorNome[normNome(x.nome)], "Chaves Pix guarda a chave da representante por este nome");
    if(x.grupo==="forn"){ var a = fornPorNome[compacto(x.nome)]; if(a && a.length===1) liga(r.rid, a[0], "Chaves Pix e Negociações usam este nome para a regra do fornecedor"); }
    if(x.grupo==="rep" && ALIAS_CHAVE_REP_RH[normNome(x.nome)] && porRid["rh.colab:"+ALIAS_CHAVE_REP_RH[normNome(x.nome)]]) liga(r.rid, "rh.colab:"+ALIAS_CHAVE_REP_RH[normNome(x.nome)], "Confirmado pelo Marcus: chave antiga de representante, já é só funcionária (RH)");
  });

  // ── Chaves de funcionários (cp.func, guardadas pelo nome do cadastro) e prestadores sem registro
  var funcComChave = {};
  Object.keys(cp.func || {}).sort().forEach(function(nome){
    var k = cp.func[nome] || {}, porId = k.colabId && porRid["rh.colab:"+k.colabId] ? "rh.colab:"+k.colabId : "", dono = porId || porNomeRh[normNome(nome)];
    var edFunc = {pri:1, op:"func_set", nome:nome, colabId:k.colabId || (dono && dono.indexOf("rh.colab:")===0 ? dono.slice(9) : ""), onde:"Chaves Pix › Funcionários"};
    var r = add({rid:"cp.func:"+nome, ordem:75, fonte:"Chaves Pix", entidade:k.extra ? "Prestador sem registro" : "Chave de funcionário", idOriginal:nome, nome:nome,
      papel:k.extra ? {categoria:"Prestadores de serviço", vinculo:"Prestador sem registro", contexto:"Empresa", responsavel:"", situacao:""} : dono ? null : {categoria:"Funcionários", vinculo:"Só a chave Pix (fora do cadastro)", contexto:"Empresa", responsavel:"", situacao:""}});
    poe(r, chave(k.chave, k.chaveTipo, k.banco, "", "Chaves Pix", {editar:edFunc}));
    if(dono){ funcComChave[dono] = funcComChave[dono] || !!chaveValida(k.chave); liga(r.rid, dono, porId ? "Chaves Pix guarda a chave do funcionário pelo código do RH" : "Chaves Pix guarda a chave do funcionário por este nome"); if(porRid[dono]) porRid[dono].novaChave = edFunc; }
    else if(k.extra && !chaveValida(k.chave)) r.novaChave = edFunc;
  });
  if(tem("cp")) funcionarios().forEach(function(f){
    var dono = porNomeRh[normNome(f.nome)], sd = dono && !funcComChave[dono] ? funcSeed(f.nome) : null;
    if(sd && porRid[dono]) poe(porRid[dono], chave(sd[2], sd[1], sd[3], "", "Arquivo local de chaves"));
  });

  // ── Família: sócios, familiares e prestadores
  var personaPorId = {}, personaPorNome = {};
  // Pessoa do Financeiro familiar que também está no Quadro de pessoas (sócios), com nome mais completo lá, mesma pessoa confirmada (Marcus, 15/12/2026, Rodada 5).
  var ALIAS_PERSONA_QUADRO = {"anabeatriz":"ana beatriz hess de oliveira", "anamaria":"anamaria hess de oliveira", "lucas":"lucas rocha de oliveira"};
  (ff.personas || []).forEach(function(p){
    if(CENTRO_DE_CUSTO(p)){ fora.centrosDeCusto++; return; }
    var r = add({rid:"ff.personas:"+p.id, ordem:35, fonte:"Financeiro familiar", entidade:"Pessoa", idOriginal:p.id, nome:p.nome,
      papel:{categoria:"Sócios e familiares", vinculo:p.tipo==="SOCIO" ? "Sócio" : "Familiar", contexto:"Família", responsavel:"", situacao:p.ativo===false ? "Inativo" : "Ativo"}});
    personaPorId[p.id] = r.rid; personaPorNome[normNome(p.nome)] = r.rid;
    if(ALIAS_PERSONA_QUADRO[p.id] && porNomeRh[ALIAS_PERSONA_QUADRO[p.id]]) liga(r.rid, porNomeRh[ALIAS_PERSONA_QUADRO[p.id]], "Confirmado pelo Marcus: mesma pessoa (Quadro de pessoas)");
  });
  Object.keys(fichaPorGrupoNome).forEach(function(gk){ if(gk.indexOf("pes|")!==0) return; var a = personaPorNome[gk.slice(4)]; if(a) liga(fichaPorGrupoNome[gk], a, "Chaves Pix usa este nome para a conta pessoal do sócio"); });
  var nomePersona = function(id){ var p = (ff.personas || []).filter(function(x){ return x.id===id; })[0]; return p ? p.nome : ""; };
  // Prestador familiar inativo que é a mesma empresa de um fornecedor ativo em Negociações, sem transferir obrigação entre os dois contextos, confirmado pelo Marcus (15/12/2026).
  var PREST_FORN_ALIAS = {"cmtbjgb9g000002jj433itaoa":6};
  (ff.prest || []).forEach(function(x){
    var r = add({rid:"ff.prest:"+x.id, ordem:50, fonte:"Financeiro familiar", entidade:"Prestador familiar", idOriginal:x.id, nome:x.nome,
      nomeCompleto:x.nomeCompleto || "", doc:o.verCpf ? (x.doc || "") : "", docRestrito:!o.verCpf && !!x.doc,   // 28/12/2026: dados cadastrais do prestador da família, com a mesma regra de CPF
      papel:{categoria:"Prestadores familiares", vinculo:x.servico || "Prestador da família", contexto:"Família", responsavel:nomePersona(x.responsavelId), situacao:x.ativo===false ? "Inativo" : "Ativo"}});
    if(x.identidade) liga(r.rid, x.identidade, "Negociação aberta para um cadastro que já existia");
    var edPrest = {pri:2, op:"prest_set", id:x.id, onde:"Prestadores da família"}, doCadastro = function(v){ return chaveValida(x.chavePix) && String(v || "").replace(/[^a-z0-9]/gi, "").toLowerCase()===String(x.chavePix).replace(/[^a-z0-9]/gi, "").toLowerCase(); };
    var k = chaveDoPrestFam(s, x); if(k) poe(r, chave(k.chave, k.tipo, k.banco, k.fav, "Cadastro de prestadores", doCadastro(k.chave) ? {editar:edPrest} : null));
    if(!k) r.novaChave = edPrest;
    if(PREST_FORN_ALIAS[x.id] && porRid["pf.fornecedores:"+PREST_FORN_ALIAS[x.id]]) liga(r.rid, "pf.fornecedores:"+PREST_FORN_ALIAS[x.id], "Confirmado pelo Marcus: mesma empresa (prestador familiar inativo)");
    var ficha = fichaPorGrupoNome["ffp|"+normNome(x.nome)]; if(ficha) liga(r.rid, ficha, "Chaves Pix guarda a chave do prestador por este nome");
    // prestador ativo sem conta cadastrada: o numerário é o do sócio responsável
    if(x.ativo!==false && !(ff.contasBanc || []).some(function(b){ return b.prestadorId===x.id && b.ativo!==false; })){ var np = numerarioDaContaFamilia(s, null, {personaId:x.responsavelId, prestadorId:x.id}); if(np.cod) r.numerarios.push(num(np.cod, np.nome, "Prestador "+x.nome, "Financeiro familiar")); }
  });
  var apelidosDe = {}; (ff.contasBanc || []).forEach(function(b){ if(b.aliasDe) (apelidosDe[b.aliasDe] = apelidosDe[b.aliasDe] || []).push(b.nome); });   // outro nome da MESMA conta (ex.: "Pix rev. Anamaria" = conta Santander)
  (ff.contasBanc || []).forEach(function(b){
    // 15/12/2026 (decisão 3.2): registro da família que é a MESMA conta bancária da empresa (contaEmpresaId = saldosContas.contas[].id). Entra na ficha da conta oficial, sem conta nem chave repetida.
    var daEmpresa = b.contaEmpresaId ? (sc.contas || []).filter(function(x){ return x.id===b.contaEmpresaId; })[0] : null;
    if(daEmpresa && porRid["sc.blocos:"+daEmpresa.bloco]){ var re = add({rid:"ff.contasBanc:"+b.id, ordem:80, fonte:"Contas da família", entidade:"Conta bancária", idOriginal:b.id, nome:b.nome, papel:null}); liga(re.rid, "sc.blocos:"+daEmpresa.bloco, "Mesma conta bancária da empresa ("+daEmpresa.nome+")"); return; }
    var dono = (b.prestadorId && porRid["ff.prest:"+b.prestadorId] ? "ff.prest:"+b.prestadorId : "") || personaPorId[b.personaId] || "";
    var daFicha = !dono && b.chaveRef && porRid["cp.chaves:"+b.chaveRef] ? "cp.chaves:"+b.chaveRef : "";   // 17/12/2026: conta sem pessoa, mas com a ficha de Chaves Pix guardada
    var r = add({rid:"ff.contasBanc:"+b.id, ordem:80, fonte:"Contas da família", entidade:"Conta bancária", idOriginal:b.id, nome:dono ? porRid[dono].nome : b.nome,
      papel:dono || daFicha ? null : {categoria:"Sem categoria", vinculo:"Conta sem pessoa identificada", contexto:"Família", responsavel:"", situacao:b.ativo===false ? "Inativo" : "Ativo"},
      alertas:dono || daFicha ? [] : [{grupo:"vinculo", texto:"Conta sem pessoa identificada", evidencia:b.nome}]});
    var fRef = b.chaveRef ? fichas[b.chaveRef] : null, principal = b.aliasDe ? b.aliasDe : b.id, edConta = {pri:2, op:"cb_set", id:b.id, onde:"Contas da família"};
    var kk = b.semPix ? null : fRef && chaveValida(fRef.chave)
      ? chave(fRef.chave, fRef.chaveTipo, b.banco || fRef.banco, fRef.favorecido, "Chaves Pix (ficha ligada à conta)", {contaId:principal, editar:{pri:1, op:"chave_set", id:b.chaveRef, onde:"Chaves Pix"}})
      : chave(b.chavePix, b.chavePixTipo, b.banco, "", "Contas da família", {contaId:principal, editar:edConta});
    if(!b.aliasDe) r.contas.push({id:b.id, nome:b.nome+(apelidosDe[b.id] ? " (também: "+apelidosDe[b.id].join(", ")+")" : ""), banco:b.banco, titular:b.titular || (dono ? porRid[dono].nome : ""), tipo:b.tipo || "", temChave:!!kk, inativa:b.ativo===false, semPix:!!b.semPix, pessoal:b.contaPessoal, editar:!kk && !b.semPix && b.contaPessoal!==false && b.ativo!==false ? edConta : null});
    poe(r, kk);
    if(b.numerarioPendente && b.ativo!==false) r.alertas.push({grupo:"vinculo", texto:"Conta sem numerário na DevMaster", evidencia:b.nome});
    // 29/12/2026: o mesmo numerário do Direcionar (o da conta; sem ele, o do sócio responsável). Conta inativa ou sem Pix só mostra o que estiver gravado nela.
    var nc = b.ativo===false || b.semPix ? {cod:b.numerario || "", nome:b.numerarioNome || ""} : numerarioDaContaFamilia(s, null, b);
    if(nc.cod) r.numerarios.push(num(nc.cod, nc.nome, "Conta "+b.nome, "Contas da família"));
    if(daFicha) liga(r.rid, daFicha, "Conta guarda a ficha de Chaves Pix");
    if(dono) liga(r.rid, dono, b.prestadorId && dono==="ff.prest:"+b.prestadorId ? "Conta guardada com o código do prestador" : "Conta guardada com o código da pessoa");
  });

  // ── Chaves em px que não são de conta da empresa (sem pessoa identificada)
  // Favorecido escrito num jeito diferente do nome já usado na ficha da pessoa, mesma pessoa confirmada (Marcus, 15/12/2026).
  var ALIAS_PX_FAVORECIDO = {"anamaria hess":"anamaria", "ana beatriz hess de oliveira":"ana beatriz"};
  ((px && px.contas) || []).forEach(function(k){
    if(k.caixaId || !chaveValida(k.chave) || (k.tipo==="familia" && !fam)) return;
    var nome = k.favorecido || k.label || "Chave sem nome";
    var r = add({rid:"px.contas:"+k.id, ordem:85, fonte:"Chaves das contas (Pix)", entidade:"Chave avulsa", idOriginal:k.id, nome:nome,
      papel:{categoria:"Sem categoria", vinculo:k.label || "Chave avulsa", contexto:k.tipo==="familia" ? "Família" : "Empresa", responsavel:"", situacao:k.ativa===false ? "Inativo" : "Ativo"},
      alertas:[{grupo:"vinculo", texto:"Chave sem conta nem pessoa identificada", evidencia:k.label || ""}]});
    poe(r, chave(k.chave, k.chaveTipo || k.tipoChave, k.banco, k.favorecido, "Chaves das contas (Pix)"));
    var aliasNome = ALIAS_PX_FAVORECIDO[normNome(nome)]; if(aliasNome && personaPorNome[aliasNome]) liga(r.rid, personaPorNome[aliasNome], "Confirmado pelo Marcus: mesma pessoa (nome do favorecido)");
  });

  // ── Destinos de pagamento (Direcionar e Numerários)
  var duplicados = [];
  (cp.destinos || []).forEach(function(d){
    var famDest = d.tipo==="FAMILIA" || !!d.prestFamId;
    if(famDest && !fam) return;
    var dono0 = d.duplicadoDe ? (cp.destinos || []).filter(function(z){ return z.id===d.duplicadoDe; })[0] : null, tp = dono0 ? dono0.tipo : d.tipo;   // 15/12/2026: destino repetido não dá categoria própria; vale a do destino principal
    var categoria = tp==="CNPJ" ? "Empresas do grupo" : tp==="FAMILIA" ? "Sócios e familiares" : tp==="FORNECEDOR" ? "Fornecedores" : tp==="REPRESENTANTE" ? "Representantes" : d.prestFamId ? "Prestadores familiares" : "Prestadores de serviço";
    var r = add({rid:"cp.destinos:"+d.id, ordem:60, fonte:"Destinos de pagamento", entidade:"Destino", idOriginal:d.id, nome:d.nome, empresa:d.tipo==="CNPJ",
      papel:{categoria:categoria, vinculo:"Destino de pagamento", contexto:famDest ? "Família" : "Empresa", responsavel:d.prestFamId ? nomePersona(d.personaId) : "", situacao:d.ativo===false ? "Inativo" : "Ativo"}});
    poe(r, chave(d.chavePix, "", d.banco, "", "Destino de pagamento"));
    var ligado = false, une = function(alvo, como){ if(porRid[alvo]){ liga(r.rid, alvo, como); ligado = true; return true; } return false; };
    if(d.tipo==="CNPJ" && d.cnpjId) une("sc.blocos:"+d.cnpjId, "Destino guarda o CNPJ da empresa");
    if(d.tipo==="FAMILIA" && d.personaId) une("ff.personas:"+d.personaId, "Destino guarda o código da pessoa");
    if(d.prestFamId) une("ff.prest:"+d.prestFamId, "Destino guarda o código do prestador da família");
    if(d.fornId) une("pf.fornecedores:"+d.fornId, "Destino guarda o código do fornecedor");
    if(d.colabId) une("rh.colab:"+d.colabId, "Destino guarda o código do funcionário no RH");
    if(d.duplicadoDe){ ligado = true; duplicados.push([r.rid, "cp.destinos:"+d.duplicadoDe]); }
    if(d.chaveRef && !une("cp.chaves:"+d.chaveRef, "Destino guarda a ficha de Chaves Pix")) r.alertas.push({grupo:"vinculo", texto:"Destino aponta para uma ficha de chave que não existe", evidencia:d.chaveRef});
    var nd = numerarioDoContexto(s, d);   // 29/12/2026: numerário pelo contexto, como no Direcionar
    if(nd.cod) r.numerarios.push(num(nd.cod, nd.nome, "Destino "+d.nome, "Destinos de pagamento"));
    if(d.ativo!==false && d.tipo!=="CNPJ"){
      if(!nd.cod) r.alertas.push({grupo:"vinculo", texto:"Destino sem numerário", evidencia:d.nome});
      if(!ligado) r.alertas.push({grupo:"vinculo", texto:"Destino sem ligação guardada com o cadastro (a chave é procurada pelo nome)", evidencia:d.nome});
    }
  });

  // ── Produção em casa
  duplicados.forEach(function(x){ if(porRid[x[1]]) liga(x[0], x[1], "Destino repetido e desativado: vale o destino principal"); });
  if(tem("pr") && s.pr) (s.pr.pessoasCasa || []).forEach(function(p){
    var ext = p.tipo==="externo";
    var r = add({rid:"pr.casa:"+p.id, ordem:65, fonte:"Produção", entidade:ext ? "Produtora externa" : "Produção em casa", idOriginal:p.id, nome:p.nome, nomePreferido:ext, apelidos:p.nomes || [],
      papel:{categoria:"Produção Casa", vinculo:ext ? "Produtora externa" : "Produção em casa (funcionária)", contexto:"Empresa", responsavel:"", situacao:""}});
    if(ext){ r.principal = true; if(p.chaveRef && porRid["cp.chaves:"+p.chaveRef]) porRid["cp.chaves:"+p.chaveRef].papel = null; }   // 17/12/2026 (Marcus): produtora externa: a ficha de chave só guarda a chave, não vira "fornecedor"
    var une2 = function(alvo, como){ if(alvo && porRid[alvo]) liga(r.rid, alvo, como); };
    if(p.colabId) une2("rh.colab:"+p.colabId, "Produção guarda o código do funcionário no RH");
    if(p.destinoId) une2("cp.destinos:"+p.destinoId, "Produção guarda o código do destino de pagamento");
    if(p.fornId!=="" && p.fornId!=null) une2("pf.fornecedores:"+p.fornId, "Produção guarda o código do prestador em Negociações");
    if(p.chaveRef) une2("cp.chaves:"+p.chaveRef, "Produção guarda a ficha de Chaves Pix");
    if(ext && !(p.chaveRef && fichas[p.chaveRef] && chaveValida(fichas[p.chaveRef].chave))) r.novaChave = {pri:1, op:"externo", casaId:p.id, nome:p.nome, destinoId:p.destinoId || "", chaveRef:p.chaveRef || "", onde:"Chaves Pix › Prestadores de serviço"};
  });
  if(tem("pr") && s.pr) listaExternas(s.pr).forEach(function(nome){
    if(pessoaCasa(s.pr, nome)) return;   // já entrou pela ligação gravada
    var r = add({rid:"pr.casa:"+slug(nome), ordem:65, fonte:"Produção", entidade:"Produção em casa", idOriginal:nome, nome:nome, papel:{categoria:"Produção Casa", vinculo:"Produção em casa", contexto:"Empresa", responsavel:"", situacao:""}});
    var rh = porNomeRh[normNome(nome)]; if(rh) liga(r.rid, rh, "Produção e RH usam o mesmo nome completo");
  });

  // ── Identidades confirmadas pela direção (domain/cadastro-identidades.js). Registro que não veio (módulo sem acesso) é ignorado: liga os que existem.
  IDENTIDADES.forEach(function(x){ var l = []; x.rids.forEach(function(id){ if(id.slice(-2)==="|*"){ Object.keys(porRid).forEach(function(k){ if(k.indexOf(id.slice(0, -1))===0) l.push(k); }); } else if(porRid[id]) l.push(id); }); if(!l.length) return; if(x.exibir) porRid[l[0]].exibir = x.exibir; l.slice(1).forEach(function(id){ liga(id, l[0], "Confirmado pela direção: mesma identidade (decisão "+x.n+")"); }); });
  DISTINTAS.forEach(function(x){ x.forEach(function(id){ if(porRid[id]) porRid[id].distintoDe = x.filter(function(o){ return o!==id; }); }); });
  DESPESAS.forEach(function(id){ if(porRid[id]) porRid[id].despesa = true; });

  regs.forEach(function(r){ r.numerarios.forEach(function(n){ if(n.inexistente) r.alertas.push({grupo:"divergencia", texto:"Numerário não existe na DevMaster", evidencia:n.cod}); }); });
  return {registros:regs, ligacoes:ligs, fora:fora};
}

export { fontesDoEstado, CATEGORIAS };
