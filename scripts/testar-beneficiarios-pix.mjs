// Teste do cadastro único de BENEFICIÁRIOS PIX na conferência de comprovantes (20/12/2026). Nomes, documentos e valores FICTÍCIOS. Nada grava.
// Cobre: dois beneficiários do mesmo fornecedor, mesmo beneficiário com contas diferentes, desconhecido, CPF mascarado (coerente e contraditório), pagamento para fornecedor,
// vigência, desativado para direcionar, mudança de destino depois do pagamento, abatimento duplicado em Negociações, legado e os chamadores (robô, correção de valor).
// Uso: node --import ./scripts/lib/alias-src.mjs scripts/testar-beneficiarios-pix.mjs
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const B = await jiti.import("@/apps/montagem/domain/beneficiarios-pix");
const { conferir, ROTULO, ORDEM_ESTADO, rotuloDe, comoResolver, normalizar } = await jiti.import("@/apps/montagem/domain/comprovante-conferir");
const robo = await jiti.import("@/apps/montagem/domain/robo-comprovantes");
const { avaliarAuto } = await jiti.import("@/apps/montagem/domain/correcao-valor");
let ok = 0, falha = 0;
const t = (n, c, x) => { if(c){ ok++; } else { falha++; console.log("  FALHA "+n+(x!==undefined ? " -> "+(typeof x==="string" ? x : JSON.stringify(x)) : "")); } };

// ---- cadastro fictício ----
const dono = (fornId, destinoId, nome, apelidos) => ({ ficha:"fx"+fornId, fornId, destinoId, nome, apelidos: apelidos || [] });
const ALFA = dono(7, "d_alfa", "Fornecedor Alfa", ["Alfa Banhos"]), BETA = dono(8, "d_beta", "Fornecedor Beta", []), PREST = dono(9, "d_prest", "Prestadora Gama", []);
const v = (id, nome, doc, banco, d, extra) => Object.assign({ id, nome, outrosNomes:[], doc, banco, agencia:"", conta:"", chaveTipo:"", chave:"", dono:d, de:"", ate:"", direcionar:true, conferir:true, principal:false, validado:true, obs:"", origem:"cadastro", hist:[] }, extra || {});
const cp = {
  destinos: [
    { id:"d_alfa", nome:"Fornecedor Alfa", tipo:"FORNECEDOR", fornId:7, ativo:true }, { id:"d_beta", nome:"Fornecedor Beta", tipo:"FORNECEDOR", fornId:8, ativo:true },
    { id:"d_prest", nome:"Prestadora Gama", tipo:"PRESTADOR", fornId:9, ativo:true }, { id:"d_dir", nome:"Conta Pessoal Diretor", tipo:"FAMILIA", ativo:true }],
  benef: {
    bf_1: v("bf_1", "Maria Teste da Silva", "11122233344", "Nubank", ALFA, { principal:true }),
    bf_2: v("bf_2", "Joao Exemplo Pereira", "", "Banco Inter", ALFA),
    bf_3: v("bf_3", "Maria Teste da Silva", "11122233344", "Bradesco", ALFA),
    bf_4: v("bf_4", "Carla Ficticia Souza", "55566677788", "C6 Bank", ALFA, { de:"2026-01-01", ate:"2026-06-30" }),
    bf_5: v("bf_5", "Pedro Modelo Lima", "", "PicPay", ALFA, { direcionar:false }),
    bf_6: v("bf_6", "Rita Pendente Alves", "", "Nubank", ALFA, { validado:false }),
    bf_7: v("bf_7", "Sergio Desligado Nunes", "", "Nubank", ALFA, { conferir:false }),
    bf_8: v("bf_8", "Ana Duplicada Rocha", "", "Nubank", ALFA),
    bf_9: v("bf_9", "Ana Duplicada Rocha", "", "Nubank", BETA),
    bf_10: v("bf_10", "Lucia Semdados Prado", "", "", PREST),
    bf_11: v("bf_11", "Empresa Ficticia de Banhos Ltda", "12345678", "Sicoob", BETA),
    bf_x: Object.assign(v("bf_x", "Apagado Teste Um", "", "Nubank", ALFA), { excluido:true }) } };
const opc = B.opcoesConferir(cp);
const L = (nome, doc, banco, extra) => Object.assign({ legivel:true, valor:500, data:"2026-12-10", modalidade:"pix", parcelas:1, beneficiario:{ nome, doc, banco }, banco_origem:"Banco Qualquer", txid:"", situacao:"aprovado" }, extra || {});
const adm = (descricao, extra) => Object.assign({ id:"a|0.0", arq:"a", valorCent:50000, forma:"pix", descricao, parcelas:0 }, extra || {});
const cf = (desc, leitura, o, grupo, vistos) => conferir(adm(desc), leitura, grupo || [], vistos || {}, o===undefined ? opc : o);
const txt = (r) => r.achados.map((a) => a.t).join(" | ");

// 1) dois beneficiários do mesmo fornecedor
{ const a = cf("Fornecedor Alfa", L("MARIA TESTE DA SILVA", "111.222.333-44", "NU PAGAMENTOS S.A.")), b = cf("Fornecedor Alfa", L("Joao Exemplo Pereira", "", "Banco Inter S.A."));
  t("1 dois beneficiários do mesmo fornecedor: o primeiro confere (documento inteiro)", a.estado==="compativel" && a.benef.id==="bf_1" && a.benef.forca==="doc", a.estado+" "+txt(a));
  t("1 dois beneficiários do mesmo fornecedor: o segundo confere (nome e banco)", b.estado==="compativel" && b.benef.id==="bf_2" && b.benef.forca==="nome-banco", b.estado+" "+txt(b));
  t("1 achado diz de quem é a conta", /Beneficiário Maria Teste da Silva: conta de Fornecedor Alfa/.test(txt(a)), txt(a));
  t("1 compatível não sugere conta da empresa", a.contaSug==="" && a.contas.length===0 && a.canal==="beneficiario"); }

// 2) mesmo beneficiário com contas diferentes
{ const a = cf("Fornecedor Alfa", L("Maria Teste da Silva", "***.222.333-**", "BANCO BRADESCO S.A.")), b = cf("Fornecedor Alfa", L("Maria Teste da Silva", "", "Banco Santander")), c = cf("Fornecedor Alfa", L("Maria Teste da Silva", "11122233344", "Banco Santander"));
  t("2 mesma pessoa, segunda conta cadastrada: vale o vínculo do banco do comprovante", a.estado==="compativel" && a.benef.id==="bf_3", a.estado+" "+(a.benef && a.benef.id));
  t("2 mesma pessoa em banco NÃO cadastrado, sem documento: revisão", b.estado==="revisao" && /banco do comprovante/.test(txt(b)), b.estado+" "+txt(b));
  t("2 mesma pessoa em banco NÃO cadastrado, com documento: revisão (conta nova a cadastrar)", c.estado==="revisao" && /banco do comprovante/.test(txt(c)), c.estado+" "+txt(c)); }

// 3) beneficiário desconhecido
{ const a = cf("Fornecedor Alfa", L("Fulano Inventado Costa", "99988877766", "Nubank")), b = cf("Fornecedor Alfa", L("Fulano Inventado Costa", "", "Sicredi")), c = cf("CNPJ 34 · Sorelly Atacadista · Sicredi Sorelly 34", L("Fulano Inventado Costa", "99988877766", "Nubank")), d = cf("Fornecedor Alfa", L("SORELLY ATACADISTA", "", "Sicredi")), e2 = cf("", L("Fulano Inventado Costa", "99988877766", "Nubank"));
  t("3 desconhecido com CPF: beneficiário não cadastrado", a.estado==="beneficiario_nao_cadastrado" && a.rotulo==="Beneficiário não cadastrado", a.estado+" "+txt(a));
  t("3 resultado leva o que a vinculação precisa", a.pendente && a.pendente.nome==="Fulano Inventado Costa" && a.pendente.doc==="99988877766" && a.pendente.banco==="Nubank" && a.pendente.data==="2026-12-10" && a.pendente.donoSugerido.fornId===7 && a.pendente.donoSugerido.destinoId==="d_alfa" && a.pendente.donoSugerido.nome==="Fornecedor Alfa", a.pendente);
  t("3 desconhecido em banco onde a empresa tem conta, sem CNPJ: não vira conta da empresa", b.estado==="beneficiario_nao_cadastrado" && b.contaSug==="", b.estado+" "+txt(b));
  t("3 Admin em conta da empresa e comprovante para pessoa: continua conta divergente", c.estado==="conta_divergente", c.estado+" "+txt(c));
  t("3 comprovante com nome da empresa e Admin no fornecedor: continua conta divergente", d.estado==="conta_divergente", d.estado+" "+txt(d));
  t("3 desconhecido e Admin sem conta: revisão (nada a vincular sem destino)", e2.estado==="revisao", e2.estado);
  t("3 vínculo não validado não reconhece", cf("Fornecedor Alfa", L("Rita Pendente Alves", "", "Nubank")).estado==="beneficiario_nao_cadastrado");
  t("3 vínculo com conferência desligada não reconhece", cf("Fornecedor Alfa", L("Sergio Desligado Nunes", "", "Nubank")).estado==="beneficiario_nao_cadastrado");
  t("3 vínculo excluído não entra na lista", !B.listaBeneficiarios(cp).some((x) => x.id==="bf_x")); }

// 4) CPF mascarado
{ const a = cf("Fornecedor Alfa", L("Maria Teste da Silva", "***.222.333-**", "Banco Desconhecido")), b = cf("Fornecedor Alfa", L("Maria Teste da Silva", "222333", "")), c = cf("Fornecedor Alfa", L("Maria Teste da Silva", "***.999.888-**", "Nubank")), d = cf("Fornecedor Alfa", L("Maria Teste da Silva", "999888", "Nubank")), e2 = cf("Fornecedor Alfa", L("Maria Teste da Silva", "111.***.***-44", "Nubank")), f = cf("Fornecedor Alfa", L("Outra Pessoa Qualquer", "***.222.333-**", "Nubank"));
  t("4 CPF mascarado coerente (com posição) + nome: compatível", a.estado!=="beneficiario_nao_cadastrado" && a.benef && a.benef.forca==="doc-parcial", a.estado+" "+txt(a));
  t("4 CPF mascarado coerente, banco do vínculo: compatível", cf("Fornecedor Alfa", L("Maria Teste da Silva", "***.222.333-**", "Nubank")).estado==="compativel");
  t("4 CPF lido só com os dígitos visíveis: reconhece pelo pedaço", b.benef && b.benef.forca==="doc-parcial" && b.estado==="compativel", b.estado+" "+txt(b));
  t("4 CPF mascarado CONTRADITÓRIO (com posição): não é o beneficiário", c.estado==="beneficiario_nao_cadastrado" && !c.benef, c.estado+" "+txt(c));
  t("4 CPF contraditório só com dígitos: não é o beneficiário", d.estado==="beneficiario_nao_cadastrado", d.estado);
  t("4 máscara começo + fim coerente", e2.estado==="compativel" && e2.benef.forca==="doc-parcial", e2.estado+" "+txt(e2));
  t("4 pedaço do documento sem o nome não reconhece", f.estado==="beneficiario_nao_cadastrado", f.estado);
  t("4 documento inteiro reconhece mesmo com outro nome", cf("Fornecedor Alfa", L("M T Silva ME", "11122233344", "Nubank")).estado==="compativel");
  t("4 docConfere: inteiro, raiz, contradição e sem dado", B.docConfere("12345678", { docDest:"12345678000199" })===true && B.docConfere("12345678", { docDest:"99945678000199" })===false && B.docConfere("", { docDest:"123" })===null && B.docConfere("11122233344", { docDest:"" })===null);
  t("4 normalizar guarda o banco como veio e a máscara de CPF", normalizar(L("X Y", "***.222.333-**", "Banco Exemplo S.A.")).bancoDestBruto==="Banco Exemplo S.A." && normalizar(L("X Y", "***.222.333-**", "")).cpfMasc==="***222333**"); }

// 5) pagamento para fornecedor (modelo dos casos reais): pessoa física beneficiária do fornecedor, CPF mascarado, Admin = o fornecedor
{ const a = cf("Fornecedor Alfa", L("MARIA TESTE DA SILVA", "***.222.333-**", "NU PAGAMENTOS - IP")), b = cf("Alfa Banhos", L("MARIA TESTE DA SILVA", "***.222.333-**", "NU PAGAMENTOS - IP")), c = conferir(adm("Texto solto sem cadastro", { fornId:7 }), L("MARIA TESTE DA SILVA", "***.222.333-**", "NU PAGAMENTOS - IP"), [], {}, opc);
  t("5 Pix a pessoa física beneficiária do fornecedor: compatível", a.estado==="compativel" && a.rotulo==="Compatível", a.estado+" "+txt(a));
  t("5 destino escrito pelo apelido do dono: compatível", b.estado==="compativel", b.estado+" "+txt(b));
  t("5 identificador do fornecedor informado pelo chamador vale", c.estado==="compativel", c.estado+" "+txt(c));
  t("5 valor diferente continua valor divergente (o cadastro não esconde)", conferir(adm("Fornecedor Alfa", { valorCent:49000 }), L("Maria Teste da Silva", "11122233344", "Nubank"), [], {}, opc).estado==="valor_divergente");
  t("5 pagamento pendente continua inválido", (() => { const r = cf("Fornecedor Alfa", L("Maria Teste da Silva", "11122233344", "Nubank", { situacao:"agendado" })); return r.estado==="revisao" && r.rotulo==="Comprovante inválido" && r.invalido===true; })());
  t("5 prestador: só o nome, sem banco nem documento = revisão", (() => { const r = cf("Prestadora Gama", L("Lucia Semdados Prado", "", "Banco Qualquer")); return r.estado==="revisao" && /só pelo nome/.test(txt(r)); })());
  t("5 empresa beneficiária pela raiz do CNPJ", cf("Fornecedor Beta", L("Empresa Ficticia de Banhos", "12.345.678/0001-90", "Sicoob")).estado==="compativel"); }

// 6) vigência
{ const fora = cf("Fornecedor Alfa", L("Carla Ficticia Souza", "55566677788", "C6 Bank")), dentro = cf("Fornecedor Alfa", L("Carla Ficticia Souza", "55566677788", "C6 Bank", { data:"2026-03-10" })), br = cf("Fornecedor Alfa", L("Carla Ficticia Souza", "55566677788", "C6 Bank", { data:"10/03/2026" })), sem = cf("Fornecedor Alfa", L("Carla Ficticia Souza", "55566677788", "C6 Bank", { data:"" }));
  t("6 fora da vigência: revisão com o motivo", fora.estado==="revisao" && /fora da vigência em 10\/12\/2026: vale de 01\/01\/2026 até 30\/06\/2026/.test(txt(fora)), fora.estado+" "+txt(fora));
  t("6 dentro da vigência: compatível", dentro.estado==="compativel", dentro.estado);
  t("6 data em dd/mm/aaaa também vale", br.estado==="compativel", br.estado);
  t("6 sem data no comprovante não inventa fora da vigência", sem.estado==="compativel", sem.estado); }

// 7) desativado para direcionar continua conferindo
{ const r = cf("Fornecedor Alfa", L("Pedro Modelo Lima", "", "PicPay")), pd = B.paraDirecionar(B.listaBeneficiarios(cp), { fornId:7 }, "2026-12-10").map((x) => x.id);
  t("7 conta desativada para novos direcionamentos continua conferindo o histórico", r.estado==="compativel" && r.benef.id==="bf_5", r.estado+" "+txt(r));
  t("7 e não aparece para novo direcionamento", pd.indexOf("bf_5")<0 && pd.indexOf("bf_4")<0 && pd[0]==="bf_1", pd); }

// 8) mudança de destino depois do pagamento
{ const comp = L("Maria Teste da Silva", "***.222.333-**", "Nubank"), antes = cf("Fornecedor Alfa", comp), depois = cf("Conta Pessoal Diretor", comp), emp = cf("CNPJ 59 · Serenity · Itaú 59", comp), outroF = cf("Fornecedor Beta", comp);
  t("8 antes da troca: compatível", antes.estado==="compativel");
  t("8 conta trocada para outra pessoa: conta divergente", depois.estado==="conta_divergente" && /Comprovante é de Maria Teste da Silva \(Fornecedor Alfa\); Admin aponta Conta Pessoal Diretor/.test(txt(depois)), depois.estado+" "+txt(depois));
  t("8 conta trocada para conta da empresa: conta divergente", emp.estado==="conta_divergente" && /Admin aponta Itaú 59/.test(txt(emp)), emp.estado+" "+txt(emp));
  t("8 conta trocada para outro fornecedor: conta divergente", outroF.estado==="conta_divergente", outroF.estado);
  t("8 identificador antigo guardado na parte não esconde a troca (vale o texto da conta)", conferir(Object.assign(adm("Conta Pessoal Diretor"), { parteDestinoId:"d_alfa" }), comp, [], {}, opc).estado==="conta_divergente");
  t("8 beneficiário ligado a dois donos: revisão, nunca compatível", (() => { const r = cf("Fornecedor Alfa", L("Ana Duplicada Rocha", "", "Nubank")); return r.estado==="revisao" && /mais de um cadastro \(Fornecedor Alfa, Fornecedor Beta\)/.test(txt(r)); })());
  t("8 como resolver acompanha o achado", /Corrija a conta do pagamento/.test(depois.resolver) && /vincule no cadastro/.test(cf("Fornecedor Alfa", L("Fulano Inventado Costa", "99988877766", "Nubank")).resolver)); }

// 9) duplicidade na conferência (o cadastro não esconde)
{ const comp = L("Maria Teste da Silva", "11122233344", "Nubank", { txid:"E999" });
  t("9 mesmo identificador de transação em outro comprovante: possível duplicidade", cf("Fornecedor Alfa", comp, opc, [], { E999:["outro"] }).estado==="duplicidade");
  const g = [{ id:"a|0.0", valorCent:50000 }, { id:"b|0.0", valorCent:50000 }];
  const d1 = conferir(adm("Fornecedor Alfa"), comp, g, {}, opc), d2 = conferir(adm("Fornecedor Alfa", { id:"b|0.0" }), comp, g, {}, opc);
  t("9 mesmo comprovante em duas partes: a segunda é possível duplicidade", [d1.estado, d2.estado].filter((x) => x==="duplicidade").length===1, d1.estado+" / "+d2.estado); }

// 10) legado: os aprovados pela direção continuam com o mesmo resultado, sem cadastro nenhum
{ const S = (o) => ({ legivel:true, situacao:"aprovado", ...o }), leg = (desc, leitura, v0) => conferir({ id:"x", valorCent:v0 || 10000, forma:"pix", descricao:desc, parcelas:0 }, leitura, [], {});
  const nis = (doc, nome) => S({ valor:100, modalidade:"pix", beneficiario:{ nome, doc, banco:"Itaú Unibanco S.A." } });
  const r1 = leg("Pontual", nis("67142988000102", "Nisis Joias Ltda")), r2 = leg("Pontual", nis("429880", "NISIS JOIAS LTDA")), r3 = leg("Sicredi Sorelly 34", nis("67142988000102", "Nisis Joias Ltda"));
  t("10 fornecedor do legado com CNPJ inteiro: compatível, canal pontual", r1.estado==="compativel" && r1.canal==="pontual", r1.estado+" "+r1.canal);
  t("10 fornecedor do legado com documento incompleto: revisão", r2.estado==="revisao", r2.estado+" "+txt(r2));
  t("10 fornecedor do legado com Admin em conta da empresa: conta divergente", r3.estado==="conta_divergente", r3.estado);
  const pes = leg("Dávila (produção externa)", S({ valor:100, modalidade:"pix", beneficiario:{ nome:"Davila Aline Freire", doc:"", banco:"NU PAGAMENTOS" } }));
  t("10 pessoa do legado (nome + banco + destino): compatível, canal pessoa", pes.estado==="compativel" && pes.canal==="pessoa", pes.estado+" "+pes.canal);
  t("10 pessoa do legado com outro destino no Admin: não é compatível", leg("Fornecedor Qualquer", S({ valor:100, modalidade:"pix", beneficiario:{ nome:"Davila Aline Freire", doc:"", banco:"NU PAGAMENTOS" } })).estado!=="compativel");
  t("10 legado com trecho do documento: compatível", leg("Pix Representantes (Jessica Tobias)", S({ valor:100, modalidade:"pix", beneficiario:{ nome:"JESSICA TOBIAS SILVA", doc:"***.641.699-**", banco:"BCO EXEMPLO S.A." } })).estado==="compativel");
  t("10 legado sem documento, banco no padrão antigo: compatível", leg("Pix Representantes (Jessica Tobias)", S({ valor:100, modalidade:"pix", beneficiario:{ nome:"JESSICA TOBIAS SILVA", doc:"", banco:"BCO EXEMPLO S.A." } })).estado==="compativel");
  t("10 legado: empresa reconhecida pelo nome (aprovação da direção)", leg("Conta Greicy Anamaria", S({ valor:100, modalidade:"pix", beneficiario:{ nome:"Greicy Schereder Estética", doc:"43.996.681/0001-41", banco:"Nubank" } })).estado==="compativel");
  t("10 todo vínculo do legado tem id leg_ e origem legado, no formato do contrato", B.LEGADO.length===10 && B.LEGADO.every((x) => /^leg_/.test(x.id) && x.origem==="legado" && x.dono && Array.isArray(x.dono.apelidos) && x.conferir===true && x.validado===true && Array.isArray(x.hist)));
  const assumido = B.listaBeneficiarios({ benef:{ leg_nisis:Object.assign({}, B.LEGADO[0], { conferir:false }) } });
  t("10 mesmo id no cadastro vale o do cadastro", assumido.filter((x) => x.id==="leg_nisis").length===1 && assumido.filter((x) => x.id==="leg_nisis")[0].conferir===false && assumido.length===10);
  t("10 sem cadastro informado vale só o legado; conta da empresa segue igual", leg("Sicredi Sorelly 34", S({ valor:100, modalidade:"pix", beneficiario:{ nome:"Sorelly", doc:"34.753.252/0001-03", banco:"Sicredi" } })).estado==="compativel" && cf("CNPJ 34 · Sorelly Atacadista · Sicredi Sorelly 34", S({ valor:500, modalidade:"pix", beneficiario:{ nome:"Sorelly", doc:"34.753.252/0001-03", banco:"Sicredi" } })).estado==="compativel"); }

// 11) rótulos: curtos, uma linha, e as chaves antigas continuam
{ const chaves = ["compativel", "conta_sugerida", "conta_divergente", "valor_divergente", "parcelas_divergente", "duplicidade", "revisao", "beneficiario_nao_cadastrado"];
  t("11 toda chave tem rótulo curto e está na ordem", chaves.every((k) => ROTULO[k] && ROTULO[k].length<=27 && !/\n/.test(ROTULO[k]) && ORDEM_ESTADO.indexOf(k)>=0) && ORDEM_ESTADO.length===chaves.length, ROTULO);
  t("11 rótulos pedidos", ROTULO.parcelas_divergente==="Parcelas divergentes" && ROTULO.beneficiario_nao_cadastrado==="Beneficiário não cadastrado" && ROTULO.duplicidade==="Possível duplicidade");
  t("11 ilegível: estado revisão, rótulo comprovante inválido", (() => { const r = conferir(adm("Fornecedor Alfa"), { legivel:false }, [], {}, opc); return r.estado==="revisao" && rotuloDe(r)==="Comprovante inválido" && /legível/.test(comoResolver(r)); })()); }

// 12) chamadores: o robô e a correção de valor usam a mesma regra
{ const parte = (descricao, arq, valor) => ({ descricao, valor, comprovante:{ url:"/api/arquivo/"+arq }, ok:false });
  const lfs = { lf_1:{ id:"LF1", nome:"Revendedora Um", linhas:[{ tipo:"pagamento", forma:"pix", valor:500, pid:"PID0001", partes:[parte("Fornecedor Alfa", "ar_a1", 500)] }] },
    lf_2:{ id:"LF2", nome:"Revendedora Dois", linhas:[{ tipo:"pagamento", forma:"pix", valor:500, partes:[parte("Fornecedor Alfa", "ar_a2", 500)] }] },
    lf_3:{ id:"LF3", nome:"Revendedora Tres", linhas:[{ tipo:"pagamento", forma:"pix", valor:500, partes:[parte("Conta Pessoal Diretor", "ar_a3", 500)] }] },
    lf_4:{ id:"LF4", nome:"Revendedora Quatro", linhas:[{ tipo:"pagamento", forma:"pix", valor:500, partes:[parte("", "ar_a4", 500)] }] } };
  const leituras = { ar_a1:{ leitura:L("Maria Teste da Silva", "***.222.333-**", "Nubank") }, ar_a2:{ leitura:L("Fulano Inventado Costa", "99988877766", "Nubank") }, ar_a3:{ leitura:L("Maria Teste da Silva", "***.222.333-**", "Nubank") }, ar_a4:{ leitura:L("Joao Exemplo Pereira", "", "Sicredi") } };
  const com = robo.classificarPendentes({ lfs, leituras, cp }), sem = robo.classificarPendentes({ lfs, leituras });
  t("12 robô com o cadastro: 1 compatível, 1 não cadastrado, 1 conta divergente, 1 revisão", com.porEstado.compativel===1 && com.porEstado.beneficiario_nao_cadastrado===1 && com.porEstado.conta_divergente===1 && com.porEstado.revisao===1, com.porEstado);
  t("12 robô sem o cadastro não aprova a mais", sem.porEstado.compativel===0, sem.porEstado);
  t("12 item do robô leva rótulo e o beneficiário a vincular", (() => { const i = com.itens.filter((x) => x.estado==="beneficiario_nao_cadastrado")[0]; return i && i.rotulo==="Beneficiário não cadastrado" && i.pendente.nome==="Fulano Inventado Costa" && i.pendente.dono==="Fornecedor Alfa"; })(), com.itens);
  const pl = robo.planejarContas({ lfs, leituras, rotulos:{ PIX:"CNPJ 34 · Sorelly Atacadista · Sicredi Sorelly 34", PXS:"x", PSS:"y", PSA:"z" }, agora:1, cp });
  t("12 robô não preenche conta da empresa em Pix de beneficiário reconhecido", !pl.acoes.some((x) => x.tipo==="conta"), pl.acoes);
  t("12 robô avisa só a conta divergente verdadeira", pl.acoes.filter((x) => x.tipo==="aviso").length===1 && pl.acoes.filter((x) => x.tipo==="aviso")[0].lfId==="LF3", pl.acoes);
  const lfV = { id:"LFV", linhas:[{ tipo:"pagamento", forma:"pix", valor:495, pid:"PIDV", partes:[parte("Fornecedor Alfa", "ar_v", 495)] }] };
  const av = (o) => avaliarAuto({ lf:lfV, pid:"PIDV", dp:null, leitura:L("Maria Teste da Silva", "***.222.333-**", "Nubank"), arq:"ar_v", grupoQtd:1, vistos:{}, opc:o });
  t("12 correção de valor com o cadastro: só o valor diverge, pode corrigir", av(opc).ok===true && av(opc).paraCent===50000, av(opc));
  t("12 correção de valor sem o cadastro: não corrige (beneficiário não reconhecido)", av(undefined).ok===false); }

// 13) Negociações: mudança de destino depois do pagamento não deixa abatimento antigo nem abate em dobro (reducer de verdade, dados de exemplo)
{ const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
  const { novo: inicial } = await jiti.import("@/apps/montagem/state/store");
  const pfm = await jiti.import("@/apps/montagem/domain/pf");
  const { cruzarPixNegociacoes } = await jiti.import("@/apps/montagem/domain/auditoria-pix-negociacoes");
  let s = inicial();
  const cand = s.cp.destinos.filter((d) => d.tipo==="FORNECEDOR" && pfm.fornDoDestino(s.pf, d.nome, d.fornId) && pfm.janelasDoForn(s.pf, pfm.fornDoDestino(s.pf, d.nome, d.fornId).id).length);
  const dA = cand[0], dB = cand.filter((d) => pfm.fornDoDestino(s.pf, d.nome, d.fornId).id!==pfm.fornDoDestino(s.pf, dA.nome, dA.fornId).id)[0];
  t("13 há dois fornecedores de exemplo com parcelas", !!dA && !!dB);
  if(dA && dB){
    const fA = pfm.fornDoDestino(s.pf, dA.nome, dA.fornId).id, fB = pfm.fornDoDestino(s.pf, dB.nome, dB.fornId).id;
    const doPix = () => s.pf.lancamentos.filter((l) => String(l.origemPix||"").indexOf("PTB#")===0), vale = () => doPix().filter(pfm.pixVale);
    const pagoF = (fid) => pfm.janelasDoForn(s.pf, fid).reduce((tt, j) => tt+pfm.pagoPix(s.pf, j.chave), 0);
    const a0 = pagoF(fA), b0 = pagoF(fB);
    s = Object.assign({}, s, { dp:Object.assign({}, s.dp || {}, { pix:[{ id:"PTB", origem:"interno", quem:"TESTE BENEF", valor:250, pagos:[], divisoes:[{ destinoId:dA.id, valor:250 }], status:"fila", forma:"pix" }], regras:[] }) });
    s = reducer(s, { type:"DP", op:"confirma", id:"PTB", por:"Teste" });
    t("13 confirmado para o fornecedor A: um lançamento, abate A", vale().length===1 && vale()[0].fornId===fA && Math.abs(pagoF(fA)-a0-250)<0.01, vale().length);
    t("13 abate mesmo sem conferido e sem comprovante (não olhar só o conferido)", vale()[0].conferido===false && vale()[0].aguardaComp===true && pfm.pixVale(vale()[0]));
    s = reducer(s, { type:"PF", op:"lanc_comp", id:vale()[0].id, arqNome:"c.pdf", arqKey:"k" });
    s = reducer(s, { type:"DP", op:"reabre", id:"PTB", por:"Teste" });
    t("13 reaberto: o lançamento com comprovante fica retirado e A deixa de abater", doPix().length===1 && vale().length===0 && Math.abs(pagoF(fA)-a0)<0.01);
    s = reducer(s, { type:"DP", op:"divisao", id:"PTB", divisoes:[{ destinoId:dB.id, valor:250 }], por:"Teste" });
    s = reducer(s, { type:"DP", op:"confirma", id:"PTB", por:"Teste" });
    t("13 destino trocado para B e confirmado: A NÃO volta a abater", Math.abs(pagoF(fA)-a0)<0.01 && doPix().filter((l) => l.fornId===fA).every((l) => l.retirado), pagoF(fA)-a0);
    t("13 o Pix entra para B, uma vez só", vale().length===1 && vale()[0].fornId===fB && Math.abs(pagoF(fB)-b0-250)<0.01, vale().map((l) => l.fornId));
    s = reducer(s, { type:"DP", op:"confirma", id:"PTB", por:"Teste" });
    t("13 confirmar de novo não duplica", vale().length===1 && Math.abs(pagoF(fB)-b0-250)<0.01);
    const cruz = cruzarPixNegociacoes({ pix:s.dp.pix, lancFin:s.lancFin || [], pf:s.pf, cp:s.cp });
    t("13 cruzamento: nada pendente para este Pix", !cruz.itens.some((x) => x.dpId==="PTB"), cruz.itens.filter((x) => x.dpId==="PTB"));
    s = reducer(s, { type:"DP", op:"reabre", id:"PTB", por:"Teste" });
    s = reducer(s, { type:"DP", op:"divisao", id:"PTB", divisoes:[{ destinoId:dA.id, valor:250 }], por:"Teste" });
    s = reducer(s, { type:"DP", op:"confirma", id:"PTB", por:"Teste" });
    t("13 voltou para A: o MESMO lançamento de A volta a valer, B sai, total uma vez", vale().length===1 && vale()[0].fornId===fA && Math.abs(pagoF(fA)-a0-250)<0.01 && Math.abs(pagoF(fB)-b0)<0.01, vale().map((l) => l.fornId));
    // destino corrigido pela direção + comprovante que chega depois
    const lA = vale()[0];
    s = reducer(s, { type:"PF", op:"lanc_destino", id:lA.id, destino:"Conta de teste", por:"Direção" });
    t("13 destino corrigido pela direção: sai do total", Math.abs(pagoF(fA)-a0)<0.01 && vale().length===0);
    s = reducer(s, { type:"PF", op:"lanc_comp", id:lA.id, arqNome:"d.pdf", arqKey:"k2" });
    t("13 comprovante que chega depois NÃO devolve o abatimento ao destino antigo", Math.abs(pagoF(fA)-a0)<0.01 && vale().length===0 && s.pf.lancamentos.find((l) => l.id===lA.id).retirado===true);
    const cruz2 = cruzarPixNegociacoes({ pix:s.dp.pix, lancFin:s.lancFin || [], pf:s.pf, cp:s.cp });
    t("13 cruzamento inverso: Pix confirmado sem abatimento que valha aparece", cruz2.itens.some((x) => x.dpId==="PTB" && x.tipo==="sem_lancamento" && x.valor===250), cruz2.itens.filter((x) => x.dpId==="PTB"));
    // retirado só por falta de comprovante continua voltando com o comprovante (regra de 30/11/2026)
    s = Object.assign({}, s, { dp:Object.assign({}, s.dp, { pix:s.dp.pix.concat([{ id:"PTC", origem:"interno", quem:"TESTE BENEF 2", valor:220, pagos:[], divisoes:[{ destinoId:dA.id, valor:220 }], status:"fila", forma:"pix" }]) }) });
    s = reducer(s, { type:"DP", op:"confirma", id:"PTC", por:"Teste" });
    const lC = s.pf.lancamentos.find((l) => l.origemPix==="PTC#0");
    s = reducer(s, { type:"PF", op:"lanc_retirar", id:lC.id, por:"Financeiro" }); s = reducer(s, { type:"PF", op:"lanc_comp", id:lC.id, arqNome:"e.pdf", arqKey:"k3" });
    t("13 retirado por falta de comprovante volta com o comprovante (uma vez)", !s.pf.lancamentos.find((l) => l.id===lC.id).retirado && Math.abs(pagoF(fA)-a0-220)<0.01, pagoF(fA)-a0);
    // cruzamento: abatimento antigo quando a divisão muda sem passar pela reabertura, e lançamento manual repetido
    const sX = Object.assign({}, s, { dp:Object.assign({}, s.dp, { pix:s.dp.pix.map((p) => p.id==="PTC" ? Object.assign({}, p, { divisoes:[{ destinoId:dB.id, valor:220 }] }) : p) }) });
    const cruz3 = cruzarPixNegociacoes({ pix:sX.dp.pix, lancFin:sX.lancFin || [], pf:sX.pf, cp:sX.cp });
    t("13 cruzamento: destino mudou e o abatimento antigo continua valendo", cruz3.itens.some((x) => x.dpId==="PTC" && x.tipo==="abate_destino_antigo" && x.abate===true && x.valor===220), cruz3.itens.filter((x) => x.dpId==="PTC"));
    const pfDup = Object.assign({}, s.pf, { lancamentos:s.pf.lancamentos.concat([Object.assign({}, s.pf.lancamentos.find((l) => l.id===lC.id), { id:999901, origemPix:"" })]) });
    const cruz4 = cruzarPixNegociacoes({ pix:s.dp.pix, lancFin:s.lancFin || [], pf:pfDup, cp:s.cp });
    t("13 cruzamento: lançamento manual igual ao do Direcionar aparece como duplicado", cruz4.itens.some((x) => x.dpId==="PTC" && x.tipo==="duplicado"), cruz4.itens.filter((x) => x.dpId==="PTC"));
    const lfT = [{ id:"LFT9", internoId:"ITX", linhas:[{ tipo:"pagamento", forma:"pix", valor:220, partes:[{ descricao:dB.nome, valor:220 }] }] }];
    const pfT = Object.assign({}, s.pf, { lancamentos:s.pf.lancamentos.map((l) => l.id===lC.id ? Object.assign({}, l, { lf:{ internoId:"ITX", li:0, k:0 } }) : l) });
    const cruz5 = cruzarPixNegociacoes({ pix:s.dp.pix, lancFin:lfT, pf:pfT, cp:s.cp });
    t("13 cruzamento: conta trocada à mão na parte do acerto e o abatimento antigo continua", cruz5.itens.some((x) => x.dpId==="PTC" && x.tipo==="abate_conta_trocada"), cruz5.itens.filter((x) => x.dpId==="PTC"));
  } }

// 14 · nome legal de cooperativa não diz qual é o banco: não compara (não vira "banco diferente")
t("14 cooperativa abreviada não compara", B.bancoChave("Coop Cred Poup e Inv Vale Fictício")===null && B.bancoChave("CCPI Vale Fictício")===null && B.bancoChave("Cooperativa de Crédito, Poupança e Investimento")===null);
t("14 Sicredi escrito por extenso continua Sicredi", B.bancoChave("Coop Sicredi Vale Fictício")==="SICREDI" && B.bancoChave("Banco Fictício S.A.")==="FICTICIO");

// 15 · TITULAR DA CHAVE OFICIAL (cp.chaves, cp.func): o favorecido da chave do destino já é beneficiário dele, sem vínculo digitado. Dados fictícios.
{ const cp2 = {
    destinos: [
      { id:"k_forn", nome:"Fornecedor Delta", tipo:"FORNECEDOR", fornId:21, ativo:true, chaveRef:"forn|Fornecedor Delta" },
      { id:"k_seg", nome:"Zeca (portaria)", tipo:"PRESTADOR", fornId:22, ativo:true, banco:"Banco Fictício" },
      { id:"k_fam", nome:"Zeca", tipo:"PRESTADOR", prestFamId:"p_zeca", ativo:true },
      { id:"k_tia", nome:"Tia Exemplo", tipo:"FAMILIA", ativo:true, chaveRef:"pes|Tia Exemplo|Fictício" },
      { id:"k_tia2", nome:"Tia Exemplo · Outro Banco", tipo:"FAMILIA", ativo:true, chaveRef:"pes|Tia Exemplo|Outro" },
      { id:"k_so", nome:"Beto", tipo:"FAMILIA", ativo:true },
      { id:"k_emp", nome:"Conta da Empresa Fictícia", tipo:"CNPJ", cnpjId:"99", ativo:true, chaveRef:"forn|Fornecedor Delta" }],
    chaves: {
      "forn|Fornecedor Delta": { nome:"Fornecedor Delta", grupo:"forn", banco:"Banco Fictício", chaveTipo:"CNPJ", chave:"11.222.333/0001-44", favorecido:"Delta Serviços de Teste Ltda", chaveAnterior:{ favorecido:"Dona Antiga da Chave", banco:"Outro Banco", chaveTipo:"TELEFONE", chave:"(00) 90000-0000" } },
      "prest|Zeca Modelo dos Santos|Fictício": { nome:"Zeca Modelo", grupo:"prest", banco:"Banco Fictício", chaveTipo:"TELEFONE", chave:"(00) 91111-1111", favorecido:"Zeca Modelo dos Santos" },
      "pes|Tia Exemplo|Fictício": { nome:"Tia Exemplo", grupo:"pes", banco:"Banco Fictício", chaveTipo:"TELEFONE", chave:"(00) 92222-2222" },
      "pes|Tia Exemplo|Outro": { nome:"Tia Exemplo", grupo:"pes", banco:"Outro Banco", chaveTipo:"CPF", chave:"999.888.777-66", favorecido:"Tia Exemplo de Souza" },
      "pes|Beto|Fictício": { nome:"Beto", grupo:"pes", banco:"Banco Fictício", chaveTipo:"ALEATORIA", chave:"00000000-0000-0000-0000-000000000000" } },
    func: { "Zeca Modelo dos Santos": { banco:"Banco Fictício", chaveTipo:"TELEFONE", chave:"(00) 91111-1111" } } };
  const o2 = B.opcoesConferir(cp2), d2 = B.derivadosDasChaves(cp2), c2 = (desc, comp, grupo) => conferir(adm(desc), comp, grupo || [], {}, o2), a2 = (r) => (r.achados || []).map((x) => x.t).join(" | ");
  t("15 favorecido da chave do fornecedor vira beneficiário (documento do CNPJ da chave)", c2("Fornecedor Delta", L("Delta Servicos de Teste Ltda", "11222333000144", "Banco Fictício")).estado==="compativel");
  t("15 chave anterior confere, mas não recebe novo direcionamento", (() => { const x = d2.find((b) => b.nome==="Dona Antiga da Chave"); return !!x && x.conferir===true && x.direcionar===false && x.principal===false && c2("Fornecedor Delta", L("Dona Antiga da Chave", "", "Outro Banco")).estado==="compativel"; })());
  t("15 a lista derivada não guarda a chave nem grava nada", d2.every((b) => b.chave==="") && !cp2.benef);
  t("15 conta da própria empresa (destino com cnpjId) não gera beneficiário", !d2.some((b) => b.dono.destinoId==="k_emp"));
  t("15 destino sem ligação: acha a chave pelo nome parecido quando o titular é um só", d2.some((b) => b.dono.destinoId==="k_seg" && b.nome==="Zeca Modelo dos Santos"));
  const zeca = L("Zeca Modelo dos Santos", "", "Banco Fictício");
  t("15 mesma pessoa com dois destinos: vale o destino que o Admin aponta", (() => { const r1 = c2("Zeca (portaria)", zeca), r2 = c2("Zeca", zeca); return r1.estado==="compativel" && /conta de Zeca \(portaria\)/.test(a2(r1)) && r2.estado==="compativel" && /conta de Zeca \(/.test(a2(r2)) && !/portaria/.test(a2(r2)); })(), a2(c2("Zeca (portaria)", zeca))+" / "+a2(c2("Zeca", zeca)));
  t("15 mesma pessoa, Admin aponta outro fornecedor: conta divergente", c2("Fornecedor Delta", zeca).estado!=="compativel");
  t("15 Pix agrupado: duas partes do mesmo comprovante somam o valor e ficam compatíveis, cada uma com o seu valor", (() => { const comp = L("Zeca Modelo dos Santos", "", "Banco Fictício", { valor:732.4 }), g = [{ id:"a", valorCent:72840 }, { id:"b", valorCent:400 }];
    const r1 = conferir(Object.assign(adm("Zeca (portaria)"), { id:"a", valorCent:72840 }), comp, g, {}, o2), r2 = conferir(Object.assign(adm("Zeca (portaria)"), { id:"b", valorCent:400 }), comp, g, {}, o2);
    return r1.estado==="compativel" && r2.estado==="compativel" && /soma das partes/.test(a2(r1)); })());
  t("15 Pix agrupado com soma diferente do comprovante: não é compatível", (() => { const comp = L("Zeca Modelo dos Santos", "", "Banco Fictício", { valor:732.4 }), g = [{ id:"a", valorCent:72840 }, { id:"b", valorCent:900 }]; return conferir(Object.assign(adm("Zeca (portaria)"), { id:"a", valorCent:72840 }), comp, g, {}, o2).estado!=="compativel"; })());
  t("15 pessoa com contas em dois bancos: o documento da pessoa vale nas duas e o Admin escolhe a conta", (() => { const r = c2("Tia Exemplo", L("Tia Exemplo de Souza", "***.888.777-**", "Banco Fictício")); return r.estado==="compativel" && /conta de Tia Exemplo \(/.test(a2(r)); })(), a2(c2("Tia Exemplo", L("Tia Exemplo de Souza", "***.888.777-**", "Banco Fictício"))));
  t("15 mesmo nome com documento diferente: não reconhece", c2("Tia Exemplo", L("Tia Exemplo de Souza", "***.111.111-**", "Banco Fictício")).estado!=="compativel");
  t("15 chave sem favorecido e ficha de um nome só: sem vínculo (não adivinha o titular)", !d2.some((b) => b.dono.destinoId==="k_so") && c2("Beto", L("Beto Qualquer da Silva", "", "Banco Fictício")).estado==="beneficiario_nao_cadastrado");
  t("15 vínculo do cadastro vale sobre o da chave (desligado no cadastro = não reconhece)", (() => { const cp3 = Object.assign({}, cp2, { benef:{ bf_k: v("bf_k", "Zeca Modelo dos Santos", "", "Banco Fictício", dono(22, "k_seg", "Zeca (portaria)"), { conferir:false }) } }); const o3 = B.opcoesConferir(cp3);
    return !o3.benef.some((b) => b.dono.destinoId==="k_seg" && String(b.origem).indexOf("Chaves Pix")===0) && conferir(adm("Zeca (portaria)"), zeca, [], {}, o3).estado!=="compativel"; })());
  t("15 vínculo digitado em dois donos continua em revisão (regra 8 não muda)", cf("Fornecedor Alfa", L("Ana Duplicada Rocha", "", "Nubank")).estado==="revisao");
}


// 16 · CHAVE PIX DE DESTINO (rodada 3, 20/12/2026): o único dado que distingue duas contas do mesmo titular no mesmo banco. Chaves e documentos fictícios.
{ const K = B.chaveConfere, kp = B.chavePadrao;
  t("16 telefone com +55 e com parênteses é a mesma chave", K("TELEFONE", "(00) 92222-2222", "", "+55 (00) 92222-2222")===true && K("TELEFONE", "(00) 92222-2222", "telefone", "00922222222")===true);
  t("16 CPF mascarado confere pelos dígitos visíveis; outro CPF não", K("CPF", "999.888.777-66", "", "***.888.777-**")===true && K("CPF", "999.888.777-66", "", "***.111.777-**")===false);
  t("16 telefone e CPF são chaves diferentes, mesmo com os mesmos dígitos", K("TELEFONE", "(00) 92222-2222", "cpf", "009.222.222-22")===false && kp("", "***.888.777-**").tipo==="cpf" && kp("", "+55 (00) 9****-2222").tipo==="telefone");
  t("16 e-mail sem diferença de maiúscula; aleatória igual; tipos diferentes não conferem", K("EMAIL", "Tia@Exemplo.com", "", "tia@exemplo.com")===true && K("ALEATORIA", "00000000-0000-0000-0000-000000000000", "", "00000000-0000-0000-0000-000000000000")===true && K("EMAIL", "tia@exemplo.com", "", "(00) 92222-2222")===false);
  t("16 sem chave de um dos lados, ou máscara que esconde quase tudo: não dá para dizer", K("CPF", "999.888.777-66", "", "")===null && K("", "", "", "***.888.777-**")===null && K("CPF", "999.888.777-66", "cpf", "***.***.**7-66")===null);
  const cpM = {
    destinos: [{ id:"m_pf", nome:"Marco Antonio", tipo:"FAMILIA", ativo:true, chaveRef:"pes|Marco Antonio|Itaú tel" }, { id:"m_pj", nome:"Itaú Marco PJ", tipo:"CNPJ", cnpjId:"ITM", ativo:true, chaveRef:"pes|Marco Antonio|Itaú cpf" }],
    chaves: { "pes|Marco Antonio|Itaú tel": { nome:"Marco Antonio", grupo:"pes", banco:"Itaú", chaveTipo:"TELEFONE", chave:"(00) 90000-1111", favorecido:"Marco Antonio de Oliveira" },
      "pes|Marco Antonio|Itaú cpf": { nome:"Marco Antonio", grupo:"pes", banco:"Itaú", chaveTipo:"CPF", chave:"000.111.222-33", favorecido:"Marco Antonio de Oliveira" } } };
  const oM = B.opcoesConferir(cpM), dM = B.derivadosDasChaves(cpM), LM = (chave, tipo, nome) => L(nome || "MARCO ANTONIO DE OLIVEIRA", "***.111.222-**", "ITAÚ UNIBANCO S.A.", { beneficiario:{ nome: nome || "MARCO ANTONIO DE OLIVEIRA", doc:"***.111.222-**", banco:"ITAÚ UNIBANCO S.A.", chave, chave_tipo:tipo } });
  const cM = (desc, leit, o) => conferir(adm(desc), leit, [], {}, o || oM), tx = (r) => (r.achados || []).map((x) => x.t).join(" | ");
  t("16 conta com identificador em letras entra só com a chave ligada; a lista compara, mas não guarda a chave", dM.some((b) => b.dono.destinoId==="m_pj") && dM.every((b) => b.chave==="" && JSON.stringify(b).indexOf("90000")<0) && !B.derivadosDasChaves(Object.assign({}, cpM, { destinos: cpM.destinos.map((d) => d.id==="m_pj" ? Object.assign({}, d, { chaveRef:"" }) : d) })).some((b) => b.dono.destinoId==="m_pj"));
  t("16 sem chave no comprovante: nome, documento e banco não escolhem PJ nem PF (revisão)", (() => { const a = cM("Itaú Marco PJ · Itaú Marco PJ", LM(null)), b = cM("PF · Marco Antonio", LM(null)), c = cM("", LM(null)); return [a, b, c].every((r) => r.estado==="revisao" && /não traz a chave Pix/.test(tx(r))) && !c.contaSug && !c.destinoSug; })(), tx(cM("Itaú Marco PJ · Itaú Marco PJ", LM(null))));
  t("16 chave de telefone = conta PF: confere com o Admin na PF e diverge com o Admin na PJ", (() => { const a = cM("PF · Marco Antonio", LM("+55 (00) 90000-1111")), b = cM("Itaú Marco PJ · Itaú Marco PJ", LM("+55 (00) 90000-1111")); return a.estado==="compativel" && /chave Pix confere/.test(tx(a)) && a.benef.forca==="chave" && b.estado==="conta_divergente"; })(), tx(cM("PF · Marco Antonio", LM("+55 (00) 90000-1111"))));
  t("16 chave de CPF = conta PJ, inteira ou mascarada com o nome abreviado", (() => { const a = cM("Itaú Marco PJ · Itaú Marco PJ", LM("000.111.222-33", "cpf")), b = cM("Itaú Marco PJ · Itaú Marco PJ", LM("***.111.222-**", null, "MARCO A. D. O.")), c = cM("PF · Marco Antonio", LM("000.111.222-33", "cpf")); return a.estado==="compativel" && b.estado==="compativel" && c.estado==="conta_divergente"; })(), tx(cM("Itaú Marco PJ · Itaú Marco PJ", LM("***.111.222-**", null, "MARCO A. D. O."))));
  t("16 Admin sem conta e chave reconhecida: revisão com o destino indicado (ninguém preenche sozinho)", (() => { const r = cM("", LM("(00) 90000-1111")); return r.estado==="revisao" && r.destinoSug && r.destinoSug.destinoId==="m_pf" && r.contaSug===""; })());
  const cpSoPf = Object.assign({}, cpM, { destinos: cpM.destinos.map((d) => d.id==="m_pj" ? Object.assign({}, d, { chaveRef:"" }) : d), chaves: { "pes|Marco Antonio|Itaú tel": cpM.chaves["pes|Marco Antonio|Itaú tel"] } }), oPf = B.opcoesConferir(cpSoPf);
  t("16 chave de CPF sem ligação no cadastro: não vira PF por nome nem PJ por eliminação (revisão: ligar a chave)", (() => { const a = cM("Itaú Marco PJ · Itaú Marco PJ", LM("000.111.222-33", "cpf"), oPf), b = cM("PF · Marco Antonio", LM("000.111.222-33", "cpf"), oPf), c = cM("", LM("***.111.222-**"), oPf); return [a, b, c].every((r) => r.estado==="revisao" && /não está ligada a nenhuma conta no cadastro de Chaves Pix/.test(tx(r)) && !r.destinoSug); })(), tx(cM("PF · Marco Antonio", LM("000.111.222-33", "cpf"), oPf)));
  t("16 chave diferente da do cadastro não derruba quem o documento inteiro já reconhece (a mesma conta pode ter duas chaves)", (() => { const cpD = { destinos: [{ id:"k_forn", nome:"Fornecedor Delta", tipo:"FORNECEDOR", fornId:21, ativo:true, chaveRef:"forn|Fornecedor Delta" }], chaves: { "forn|Fornecedor Delta": { nome:"Fornecedor Delta", grupo:"forn", banco:"Banco Fictício", chaveTipo:"CNPJ", chave:"11.222.333/0001-44", favorecido:"Delta Serviços de Teste Ltda" } } };
    const r = conferir(adm("Fornecedor Delta"), L("Delta Servicos de Teste Ltda", "11222333000144", "Banco Fictício", { beneficiario:{ nome:"Delta Servicos de Teste Ltda", doc:"11222333000144", banco:"Banco Fictício", chave:"(00) 95555-5555" } }), [], {}, B.opcoesConferir(cpD)); return r.estado==="compativel" && r.benef.forca==="doc"; })());
  const { juntarChaveNaLeitura } = await jiti.import("@/apps/montagem/domain/comprovante-conferir");
  t("16 releitura da chave: só junta chave, tipo, agência e conta; valor, nome, documento e banco ficam os da leitura guardada", (() => { const velha = { legivel:true, valor:500, situacao:"aprovado", beneficiario:{ nome:"Tia Exemplo", doc:"***.888.777-**", banco:"Banco Fictício" } }, nova = juntarChaveNaLeitura(velha, { legivel:true, valor:999, beneficiario:{ nome:"Outro Nome", doc:"000", banco:"Outro", chave:"(00) 92222-2222", chave_tipo:"telefone", agencia:null, conta:"12345-6" } });
    return nova.valor===500 && nova.beneficiario.nome==="Tia Exemplo" && nova.beneficiario.doc==="***.888.777-**" && nova.beneficiario.banco==="Banco Fictício" && nova.beneficiario.chave==="(00) 92222-2222" && nova.beneficiario.conta==="12345-6" && nova.releitura.campos.join(",")==="chave,chave_tipo,conta" && velha.beneficiario.chave===undefined && normalizar(nova).chaveDest==="(00) 92222-2222"; })());
}
console.log(falha ? "FALHOU: "+falha+" de "+(ok+falha) : "beneficiários Pix: "+ok+" OK, 0 falha(s)");
process.exit(falha ? 1 : 0);
