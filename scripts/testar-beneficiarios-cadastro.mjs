// Beneficiários Pix · cadastro (20/12/2026). Nomes, documentos e valores FICTÍCIOS; nada grava no banco.
//   node --import ./scripts/lib/alias-src.mjs scripts/testar-beneficiarios-cadastro.mjs
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} }; globalThis.window = { localStorage: globalThis.localStorage, addEventListener() {}, removeEventListener() {}, location: { search: "" } };
const C = await import("@/apps/montagem/domain/beneficiarios-pix-cadastro");
const B = await import("@/apps/montagem/domain/beneficiarios-pix");
const { cpReduz } = await import("@/apps/montagem/domain/controle-pagamentos");
const { diff, aplicar } = await import("@/apps/montagem/lib/estado-patch");

let ok = 0, falha = 0; const t = (n, c, x) => { if (c) ok++; else { falha++; console.log("FALHOU:", n, x === undefined ? "" : JSON.stringify(x)); } };
const DIA = 86400000, T0 = Date.UTC(2026, 10, 2, 15), POR = "Financeiro Teste";
const FORN = { ficha: "pf.fornecedores:901", fornId: "901", destinoId: "d901", nome: "Fornecedor Aurora", apelidos: ["Aurora Banhos"] };
const OUTRO = { ficha: "pf.fornecedores:902", fornId: "902", destinoId: "d902", nome: "Galvânica Horizonte", apelidos: [] };
const grava = (mapa, patch, extra) => C.gravarBeneficiario(mapa, Object.assign({ patch, por: POR, agora: T0 }, extra));
const leitura = (nome, doc, banco, data) => ({ nomeDest: nome, docDest: String(doc || "").replace(/\D/g, ""), docMasc: null, bancoDest: banco, bancoDestBruto: banco, data });

// ── 1. cadastro, validação e histórico
let r = grava({}, { nome: "Carla Mendes Farias", doc: "529.982.247-25", banco: "Sicredi", agencia: "0101", conta: "12345-6", chaveTipo: "CPF", chave: "529.982.247-25", dono: FORN, direcionar: true, principal: true });
t("cria o primeiro beneficiário", r.criado && !r.erro && Object.keys(r.benef).length === 1, r);
let mapa = r.benef; const idA = r.id, a0 = mapa[idA];
t("id no formato bf_", /^bf_/.test(idA));
t("documento guardado só com dígitos", a0.doc === "52998224725");
t("conferir e validado ligados por padrão", a0.conferir === true && a0.validado === true);
t("histórico nasce com a criação, responsável e data", a0.hist.length === 1 && a0.hist[0].campo === "criado" && a0.hist[0].por === POR && a0.hist[0].ts === T0 && a0.criadoPor === POR && a0.criadoEm === T0);
t("recusa sem nome", !!grava({}, { nome: "", dono: FORN }).erro);
t("recusa sem dono", !!grava({}, { nome: "Carla Mendes Farias" }).erro);
t("recusa CPF inválido", /CPF/.test(grava({}, { nome: "Carla Mendes Farias", doc: "111.111.111-11", dono: FORN }).erro || ""));
t("recusa CNPJ inválido", /CNPJ/.test(grava({}, { nome: "Aurora Joias Ltda", doc: "11.222.333/0001-00", dono: FORN }).erro || ""));
t("aceita CNPJ válido", !grava({}, { nome: "Aurora Joias Ltda", doc: "11.222.333/0001-81", dono: FORN }).erro);
t("recusa data final antes da inicial", !!grava({}, { nome: "Carla Mendes Farias", dono: FORN, de: "2026-12-10", ate: "2026-12-01" }).erro);
t("recusa principal sem direcionamento", !!grava({}, { nome: "Carla Mendes Farias", dono: FORN, principal: true, direcionar: false }).erro);

// ── 2. dois beneficiários do mesmo fornecedor
r = grava(mapa, { nome: "Diego Prates Lima", doc: "111.444.777-35", banco: "Itaú", agencia: "2020", conta: "55555-1", dono: FORN, direcionar: true }, { agora: T0 + DIA });
t("segundo beneficiário do mesmo fornecedor entra", r.criado && Object.keys(r.benef).length === 2, r);
mapa = r.benef; const idB = r.id;
t("os dois ficam disponíveis; a principal continua a primeira", B.paraDirecionar(B.listaBeneficiarios({ benef: mapa }), FORN, "2026-11-05").map((x) => x.id).join() === [idA, idB].join());

// ── 3. duplicidade evitada
r = grava(mapa, { nome: "CARLA MENDES FARIAS", doc: "52998224725", banco: "Coop Sicredi Região Teste", dono: FORN, obs: "veio de novo" }, { agora: T0 + 2 * DIA });
t("mesmo dono, mesma pessoa e mesmo banco: edita o existente", r.dupDe === idA && Object.keys(r.benef).length === 2 && r.id === idA, r);
t("a duplicata completou a observação sem apagar a conta", r.benef[idA].obs === "veio de novo" && r.benef[idA].conta === "12345-6" && r.benef[idA].banco === "Sicredi");
mapa = r.benef;
r = grava(mapa, { nome: "Outra Pessoa Qualquer", chave: "529.982.247-25", dono: FORN });
t("mesma chave Pix no mesmo dono: é o mesmo vínculo", r.dupDe === idA, r);
r = grava(mapa, { nome: "Carla Mendes Farias", doc: "529.982.247-25", banco: "Sicredi", dono: OUTRO });
t("mesma pessoa em OUTRO fornecedor: vínculo novo", r.criado && !r.dupDe && Object.keys(r.benef).length === 3);

// ── 4. mesmo beneficiário com contas diferentes
r = grava(mapa, { nome: "Carla Mendes Farias", doc: "529.982.247-25", banco: "Nubank", agencia: "0001", conta: "998877-0", dono: FORN, direcionar: true }, { agora: T0 + 3 * DIA });
t("mesma pessoa, outro banco: segunda conta do mesmo beneficiário", r.criado && !r.dupDe && Object.keys(r.benef).length === 3, r);
mapa = r.benef; const idA2 = r.id;
r = grava(mapa, { nome: "Carla Mendes Farias", doc: "529.982.247-25", banco: "Sicredi", agencia: "0101", conta: "77777-7", dono: FORN });
t("mesmo banco, outra conta: também é vínculo novo", r.criado && !r.dupDe);

// ── 5. mudança de conta principal
r = C.acaoBeneficiario(mapa, { id: idB, acao: "principal", por: POR, agora: T0 + 4 * DIA });
t("define a nova principal", !r.erro && r.benef[idB].principal === true, r);
t("só uma principal por dono", Object.values(r.benef).filter((x) => x.principal && x.dono.fornId === "901").length === 1 && r.benef[idA].principal === false);
t("a antiga principal continua disponível e reconhecida", r.benef[idA].direcionar === true && r.benef[idA].conferir === true);
t("histórico da troca de principal nos dois vínculos", r.benef[idB].hist.some((h) => h.campo === "principal" && h.de === "não" && h.para === "sim" && h.por === POR) && r.benef[idA].hist.some((h) => h.campo === "principal" && h.de === "sim" && h.para === "não"));
mapa = r.benef;
t("o Direcionar recebe a principal nova primeiro", B.paraDirecionar(B.listaBeneficiarios({ benef: mapa }), FORN, "2026-11-10")[0].id === idB);

// ── 6. desativar mantém o reconhecimento
r = C.acaoBeneficiario(mapa, { id: idA, acao: "desativar", por: POR, agora: T0 + 5 * DIA });
t("desativar tira dos novos direcionamentos", r.benef[idA].direcionar === false);
t("desativar NÃO muda conferir", r.benef[idA].conferir === true);
t("desativar não apaga o vínculo", Object.keys(r.benef).length === Object.keys(mapa).length);
mapa = r.benef;
const lista = () => B.listaBeneficiarios({ benef: mapa });
t("conta desativada sai da lista do Direcionar", !B.paraDirecionar(lista(), FORN, "2026-11-10").some((x) => x.id === idA));
let rec = B.reconhecerBeneficiario(lista(), leitura("CARLA MENDES FARIAS", "52998224725", "SICREDI", "2026-11-03"), {});
t("comprovante antigo da conta desativada continua reconhecido", !!rec && rec.benef.id === idA && rec.forca === "doc", rec && rec.forca);
t("situação escrita: só histórico", C.situacaoBeneficiario(mapa[idA], "2026-11-10") === "Só histórico");

// ── 7. reativação de beneficiário histórico
t("conta que já foi usada pede 'reativar'", C.jaFoiAtiva(mapa[idA], "2026-11-10") === true && C.jaFoiAtiva(mapa[idA2], "2026-11-10") === false);
r = C.acaoBeneficiario(mapa, { id: idA, acao: "reativar", por: "Direção Teste", agora: T0 + 9 * DIA });
t("reativar volta a aceitar direcionamento", !r.erro && r.benef[idA].direcionar === true && r.benef[idA].conferir === true);
t("reativar não tira a principal atual", r.benef[idB].principal === true && r.benef[idA].principal === false);
t("histórico guarda quem reativou e quando", r.benef[idA].hist.slice(-1)[0].campo === "direcionar" && r.benef[idA].hist.slice(-1)[0].por === "Direção Teste" && r.benef[idA].hist.slice(-1)[0].ts === T0 + 9 * DIA);
r = C.acaoBeneficiario(r.benef, { id: idA, acao: "encerrar", ate: "2026-11-12", por: POR, agora: T0 + 10 * DIA });
t("encerrar grava a data final e desliga os novos pagamentos", r.benef[idA].ate === "2026-11-12" && r.benef[idA].direcionar === false && r.benef[idA].conferir === true);
t("situação escrita: encerrada", C.situacaoBeneficiario(r.benef[idA], "2026-11-20") === "Encerrada");
const reab = C.acaoBeneficiario(r.benef, { id: idA, acao: "reativar", por: POR, agora: T0 + 30 * DIA });
t("reativar conta encerrada limpa a data final vencida", reab.benef[idA].ate === "" && reab.benef[idA].direcionar === true);
mapa = reab.benef;

// ── 8. troca de conta não altera vínculos antigos
const antes = JSON.parse(JSON.stringify(mapa[idB]));
r = grava(mapa, { banco: "Bradesco", agencia: "3030", conta: "424242-4" }, { id: idB, agora: T0 + 40 * DIA });
t("editar o banco cria vínculo NOVO", !!r.trocaDe && r.trocaDe === idB && r.id !== idB && r.criado, r);
const velho = r.benef[idB], novo = r.benef[r.id];
t("o vínculo antigo guarda banco, agência e conta de antes", velho.banco === antes.banco && velho.agencia === antes.agencia && velho.conta === antes.conta && velho.de === antes.de && velho.ate === antes.ate);
t("o antigo sai dos novos pagamentos e continua conferindo", velho.direcionar === false && velho.principal === false && velho.conferir === true);
t("o novo herda a principal e leva a conta nova", novo.principal === true && novo.direcionar === true && novo.banco === "Bradesco" && novo.conta === "424242-4" && novo.dono.fornId === "901");
t("a troca fica no histórico dos dois", velho.hist.some((h) => h.campo === "troca") && novo.hist.some((h) => h.campo === "troca") && novo.hist[0].campo === "criado");
rec = B.reconhecerBeneficiario(B.listaBeneficiarios({ benef: r.benef }), leitura("DIEGO PRATES LIMA", "", "ITAU UNIBANCO", "2026-11-04"), {});
t("pagamento antigo continua casando com a conta antiga", !!rec && rec.benef.id === idB && rec.forca === "nome-banco", rec && [rec.benef.id, rec.forca]);
const tr2 = grava(r.benef, { banco: "Itaú Unibanco S.A." }, { id: idB });
t("mesmo banco escrito de outro jeito não é troca", !tr2.trocaDe && tr2.editado && tr2.id === idB);
const cor = grava(mapa, { banco: "Bradesco" }, { id: idB, corrigir: true, agora: T0 + 41 * DIA });
t("correção de digitação edita o próprio vínculo e registra", !cor.trocaDe && cor.benef[idB].banco === "Bradesco" && cor.benef[idB].hist.slice(-1)[0].campo === "banco" && cor.benef[idB].hist.slice(-1)[0].de === antes.banco);
t("completar campo vazio não é troca", !grava(mapa, { agencia: "0001" }, { id: idA2 }).trocaDe);
t("gravar sem mudança não cria linha de histórico", grava(mapa, { banco: mapa[idA2].banco }, { id: idA2 }).igual === true);
t("a função não muda o mapa recebido", JSON.stringify(mapa[idB]) === JSON.stringify(antes));

// ── 9. CPF mascarado (só os dígitos do comprovante)
r = grava({}, { nome: "Elisa Rocha Tavares", doc: "***.456.789-**", banco: "Coop Sicredi Região Teste", dono: OUTRO });
t("aceita documento mascarado", r.criado && r.benef[r.id].doc === "456789" && C.docParcial(r.benef[r.id].doc) && !C.docInteiro(r.benef[r.id].doc));
t("mostra o documento mascarado sem inventar dígito", /mascarado/.test(C.mostrarDoc("456789")) && C.mostrarDoc("52998224725") === "529.982.247-25");
rec = B.reconhecerBeneficiario(B.listaBeneficiarios({ benef: r.benef }), leitura("ELISA R. TAVARES", "456789", "CCPI TESTE", "2026-12-01"), {});
t("comprovante mascarado com os mesmos dígitos é reconhecido pelo documento", !!rec && rec.forca === "doc-parcial", rec && rec.forca);
rec = B.reconhecerBeneficiario(B.listaBeneficiarios({ benef: r.benef }), leitura("ELISA ROCHA TAVARES", "111222", "SICREDI", "2026-12-01"), {});
t("dígitos diferentes: não é o beneficiário", rec === null);
t("dígitos mascarados diferentes no mesmo dono não viram duplicata", !!grava(r.benef, { nome: "Elisa Rocha Tavares", doc: "111222", banco: "Sicredi", dono: OUTRO }).criado);

// ── 10. operação do módulo cp (reducer) e ida e volta ao servidor
const s0 = { cp: { v: 1, orientacoes: [], destinos: [{ id: "d901", nome: "Fornecedor Aurora", tipo: "FORNECEDOR", ativo: true }], chaves: {} } };
let rr = cpReduz(s0, { type: "CP", op: "benef_set", id: "bf_teste1", por: POR, em: T0, patch: { nome: "Carla Mendes Farias", banco: "Sicredi", dono: FORN, direcionar: true, principal: true } });
t("CP benef_set cria em cp.benef", !!rr.patch.cp && !!rr.patch.cp.benef.bf_teste1 && rr.patch.cp.benef.bf_teste1.criadoPor === POR, rr.msg);
t("CP benef_set não mexe nos destinos nem nas chaves", JSON.stringify(rr.patch.cp.destinos) === JSON.stringify(s0.cp.destinos) && JSON.stringify(rr.patch.cp.chaves) === "{}");
const s1 = { cp: rr.patch.cp };
t("CP benef_set recusa vínculo inválido sem gravar", !cpReduz(s1, { op: "benef_set", por: POR, patch: { nome: "", dono: FORN } }).patch.cp);
rr = cpReduz(s1, { op: "benef_acao", id: "bf_teste1", acao: "desativar", por: POR, em: T0 + DIA });
t("CP benef_acao desativa com histórico", rr.patch.cp.benef.bf_teste1.direcionar === false && rr.patch.cp.benef.bf_teste1.conferir === true && rr.patch.cp.benef.bf_teste1.hist.length >= 2);
t("CP benef_acao em id que não existe é recusado", !cpReduz(s1, { op: "benef_acao", id: "bf_nao", acao: "ativar", por: POR }).patch.cp);
const dif = diff(s1.cp.benef, rr.patch.cp.benef);
t("a gravação manda só a diferença do vínculo mexido", !!dif && !!dif.$o && Object.keys(dif.$o).join() === "bf_teste1" && !dif.$d);
t("o servidor aplica a diferença e chega ao mesmo vínculo", JSON.stringify(aplicar(s1.cp.benef, dif)) === JSON.stringify(rr.patch.cp.benef));
t("depois de recarregar (JSON) o vínculo é o mesmo", JSON.stringify(B.listaBeneficiarios(JSON.parse(JSON.stringify(rr.patch.cp)))[0]) === JSON.stringify(rr.patch.cp.benef.bf_teste1));

// ── 11. vínculo de origem antiga (LEGADO) assumido pelo cadastro na primeira alteração
const legado = { id: "bf_legado_teste", nome: "Aurora Joias Ltda", doc: "11222333000181", banco: "Itaú", dono: FORN, direcionar: true, conferir: true, principal: false, validado: true, origem: "legado" };
r = C.acaoBeneficiario({}, { id: legado.id, acao: "desativar", por: POR, agora: T0, base: legado });
t("ação em vínculo antigo grava com o mesmo id", !r.erro && !!r.benef.bf_legado_teste && r.benef.bf_legado_teste.direcionar === false && r.benef.bf_legado_teste.conferir === true && r.benef.bf_legado_teste.hist.length === 1, r);

// ── 12. o que a ficha já sabe vira sugestão (sem copiar chave)
const fichaF = { id: "pf.fornecedores:901", nome: "Fornecedor Aurora", nomeCompleto: "Fornecedor Aurora Ltda", outrosNomes: ["Aurora Banhos"], categorias: ["Fornecedores"],
  fontes: [{ rid: "pf.fornecedores:901", id: "901", nome: "Fornecedor Aurora" }, { rid: "cp.destinos:d901", id: "d901", nome: "Aurora Banhos" }, { rid: "cp.chaves:forn|Aurora", id: "forn|Aurora", nome: "Fornecedor Aurora" }] };
const dn = C.donoDaFicha(fichaF);
t("dono da ficha traz ficha, fornecedor, destino e apelidos", dn.ficha === "pf.fornecedores:901" && dn.fornId === "901" && dn.destinoId === "d901" && dn.apelidos.includes("Aurora Banhos") && dn.apelidos.includes("Fornecedor Aurora Ltda"));
const proj = { f: fichaF, contas: [{ k: { tipo: "CNPJ", origens: ["Chaves Pix"] }, titular: "Aurora Joias Ltda", banco: "Itaú", chave: "11.222.333/0001-81", situacao: "Ativa" }, { k: null, titular: "Sem chave", banco: "X", chave: "" }] };
const ixT = { chaves: { "forn|Aurora": { chaveAnterior: { chave: "aurora@exemplo.test", banco: "Sicoob", chaveTipo: "EMAIL", favorecido: "Aurora Antiga Ltda" } } } };
const sug = C.sugestoesDaFicha(proj, ixT);
t("sugestões: a chave atual e a chave anterior da ficha", sug.length === 2 && sug[0].sugestao && sug[0].nome === "Aurora Joias Ltda" && sug[1].anterior === true && sug[1].banco === "Sicoob", sug);
let linhas = C.linhasDaFicha({ benef: {} }, dn, sug, "2026-12-01");
t("sem cadastro, a ficha mostra só as sugestões", linhas.length === 2 && linhas.every((x) => x.sugestao) && C.situacaoBeneficiario(linhas[1]) === "Conta anterior (sugerida)");
r = grava({}, Object.assign(C.patchDoForm(Object.assign(C.formDoBeneficiario(sug[0]), { direcionar: "1" }), dn)));
linhas = C.linhasDaFicha({ benef: r.benef }, dn, sug, "2026-12-01");
t("sugestão cadastrada deixa de aparecer como sugestão", linhas.length === 2 && linhas[0].id === r.id && !linhas[0].sugestao && linhas[1].anterior === true, linhas.map((x) => x.id));
t("formulário devolve o que recebeu", (() => { const b = r.benef[r.id], v = C.formDoBeneficiario(b), p = C.limparPatch(C.patchDoForm(v, b.dono)); return p.nome === b.nome && p.doc === b.doc && p.chave === b.chave && p.direcionar === b.direcionar && p.conferir === b.conferir; })());

// ── 13. beneficiários pendentes: agrupa por beneficiário; um vínculo resolve o grupo
const parte = (valor, desc, arq) => ({ valor, descricao: desc, comprovante: { url: "/api/arquivo/" + arq } });
const lancs = [
  { id: "LF1", linhas: [{ pid: "p1", forma: "pix", data: "2026-12-03", partes: [parte(100, "Fornecedor Aurora", "a1.jpg")] }, { pid: "p2", forma: "pix", data: "2026-12-04", partes: [parte(250.5, "Aurora Banhos", "a2.jpg")] }] },
  { id: "LF2", linhas: [{ pid: "p3", forma: "pix", data: "2026-12-05", partes: [parte(80, "Galvânica Horizonte", "a3.jpg")] }, { pid: "p4", forma: "pix", data: "2026-12-05", partes: [parte(40, "Sicredi Sorelly 34", "a4.jpg")] }, { pid: "p5", forma: "pix", data: "2026-12-06", partes: [parte(10, "Fornecedor Aurora", "sem-leitura.jpg")] }] }];
const lt = (nome, doc, banco, valor, data) => ({ leitura: { legivel: true, valor, data, modalidade: "Pix", situacao: "Aprovado", beneficiario: { nome, doc, banco } } });
const leituras = { "a1.jpg": lt("Fabio Nunes Brito", "***.321.654-**", "COOP SICREDI REGIÃO TESTE", 100, "2026-12-03"), "a2.jpg": lt("FABIO NUNES BRITO", "***.321.654-**", "Banco Cooperativo Sicredi S.A.", 250.5, "2026-12-04"),
  "a3.jpg": lt("Helena Souza Dias", "111.444.777-35", "NU PAGAMENTOS", 80, "2026-12-05"), "a4.jpg": lt("SORELLY COMERCIO ATACADISTA", "34.753.252/0001-00", "SICREDI", 40, "2026-12-05") };
let pend = C.beneficiariosPendentes(lancs, leituras, { benef: {} });
t("dois beneficiários pendentes; a conta da empresa e o comprovante sem leitura ficam de fora", pend.length === 2, pend.map((x) => [x.nome, x.qtd, x.total]));
const gF = pend.find((x) => /fabio/i.test(x.nome));
t("o grupo soma os pagamentos do mesmo beneficiário", !!gF && gF.qtd === 2 && gF.total === 350.5 && gF.de === "2026-12-03" && gF.ate === "2026-12-04" && gF.exemplos.length === 2 && gF.doc === "321654", gF);
t("o grupo guarda o destino escrito no Admin", !!gF && gF.destinos.length === 2 && /Aurora/.test(gF.destino));
const donos = [dn, Object.assign({}, OUTRO)];
t("a pista da conferência (fornecedor ou destino do cadastro) vale antes do nome", C.donoSugerido(donos, "texto sem nome", { fornId: "902", destinoId: "" }).fornId === "902" && C.donoSugerido(donos, "texto sem nome", { fornId: "", destinoId: "d901" }) === dn && C.donoSugerido(donos, "texto sem nome", { fornId: "777" }) === null);
t("cadastro sugerido pelo destino do Admin", C.donoSugerido(donos, gF.destino) === dn && C.donoSugerido(donos, "Sorelly · Fornecedor Aurora") === dn && C.donoSugerido(donos, "Pix Representantes") === null);
const donosUm = donos.concat([{ ficha: "x:903", fornId: "903", destinoId: "", nome: "Aurelio", apelidos: [] }]);
t("nome de uma palavra só sugere quando é um trecho inteiro do destino", C.donoSugerido(donosUm, "Aurelio").fornId === "903" && C.donoSugerido(donosUm, "Sorelly · Aurelio").fornId === "903" && C.donoSugerido(donosUm, "Conta não informada (confirmado pelo Aurelio)") === null);
t("apelido do cadastro também sugere", C.donoSugerido(donos, "pagamento aurora banhos dezembro") === dn);
r = grava({}, { nome: gF.nome, doc: gF.doc, banco: gF.banco, dono: dn, conferir: true }, { agora: T0 });
t("vincular o beneficiário pendente cria o vínculo, sem liberar novos direcionamentos", r.criado && r.benef[r.id].direcionar === false && r.benef[r.id].conferir === true);
pend = C.beneficiariosPendentes(lancs, leituras, { benef: r.benef });
t("uma decisão resolve todos os pagamentos do grupo", pend.length === 1 && /helena/i.test(pend[0].nome), pend.map((x) => x.nome));
const fora = grava({}, { nome: gF.nome, doc: gF.doc, banco: gF.banco, dono: dn, de: "2026-12-04" });
pend = C.beneficiariosPendentes(lancs, leituras, { benef: fora.benef });
t("a vigência é respeitada: pagamento anterior ao início continua pendente", pend.length === 2 && pend.find((x) => /fabio/i.test(x.nome)).qtd === 1 && /vigência/i.test(pend.find((x) => /fabio/i.test(x.nome)).motivo), pend.map((x) => [x.nome, x.qtd, x.motivo]));
const docErrado = grava({}, { nome: gF.nome, doc: "999888", banco: gF.banco, dono: dn });
t("o documento é respeitado: dígitos diferentes não resolvem o grupo", C.beneficiariosPendentes(lancs, leituras, { benef: docErrado.benef }).length === 2);
const outroBanco = grava({}, { nome: gF.nome, doc: gF.doc, banco: "Bradesco", dono: dn });
pend = C.beneficiariosPendentes(lancs, leituras, { benef: outroBanco.benef });
t("banco diferente do cadastro: continua na lista, com o motivo da conferência", pend.length === 2 && pend.find((x) => /fabio/i.test(x.nome)).fraco === true && /banco/i.test(pend.find((x) => /fabio/i.test(x.nome)).motivo), pend.map((x) => [x.nome, x.motivo]));
const deOutro = grava({}, { nome: gF.nome, doc: gF.doc, banco: gF.banco, dono: OUTRO });
pend = C.beneficiariosPendentes(lancs, leituras, { benef: deOutro.benef });
t("beneficiário de OUTRO cadastro: o pagamento é conta divergente, não pendência de cadastro", pend.length === 1 && /helena/i.test(pend[0].nome), pend.map((x) => x.nome));
const lancsM = lancs.concat([{ id: "LF3", linhas: [{ pid: "p9", forma: "pix", data: "2026-12-07", partes: [parte(60, "Galvânica Horizonte", "a9.jpg")] }, { pid: "p10", forma: "pix", data: "2026-12-08", partes: [parte(70, "Galvânica Horizonte", "a10.jpg")] }] }]);
const leiturasM = Object.assign({}, leituras, { "a9.jpg": lt("HELENA SOUZA DIAS", "***.444.777-**", "Nu Pagamentos S.A.", 60, "2026-12-07"), "a10.jpg": lt("Helena Souza Dias", "529.982.247-25", "Nubank", 70, "2026-12-08") });
pend = C.beneficiariosPendentes(lancsM, leiturasM, { benef: {} });
const gH = pend.filter((x) => /helena/i.test(x.nome));
t("documento inteiro e mascarado do mesmo nome ficam num grupo só; dois documentos inteiros diferentes separam", gH.length === 2 && gH.map((x) => x.qtd).sort().join() === "1,2" && gH.find((x) => x.qtd === 2).doc === "11144477735" && gH.find((x) => x.qtd === 1).doc === "52998224725", gH.map((x) => [x.qtd, x.doc.length]));
const vH = grava({}, { nome: "Helena Souza Dias", doc: "111.444.777-35", banco: "Nubank", dono: OUTRO });
pend = C.beneficiariosPendentes(lancsM, leiturasM, { benef: vH.benef });
t("depois do vínculo, o homônimo de outro documento continua pendente", pend.filter((x) => /helena/i.test(x.nome)).length === 1 && pend.find((x) => /helena/i.test(x.nome)).doc === "52998224725", pend.map((x) => [x.nome, x.qtd]));
t("nenhum cadastro é criado pela lista de pendentes", Object.keys(fora.benef).length === 1 && Object.keys(r.benef).length === 1);

// ── 14. persistência na 3110 (simulação): só a chave benef do cp, em arquivo próprio
const tmp = path.join(os.tmpdir(), "cp-benef-teste-" + process.pid + ".json"); try { fs.unlinkSync(tmp); } catch {}
process.env.CP_BENEF_3110_ARQUIVO = tmp; process.env.DECISOES_3110_ARQUIVO = path.join(os.tmpdir(), "decisoes-teste-" + process.pid + ".json");
const D = await import("@/server/decisoes-3110");
const oficial = { destinos: [{ id: "d1" }], benef: { bf_of: { id: "bf_of", nome: "Oficial Teste Um", dono: FORN, banco: "Itaú" } } };
process.env.SIMULACAO_ACERTOS = "";
t("fora da simulação: inativo para o cp", D.ativo("cp") === false && D.sobrepor("cp", oficial) === oficial && Object.keys(D.overlayDe("cp")).length === 0);
D.registrar("cp", { benef: { bf_x: { id: "bf_x", nome: "Não Deve Gravar" } } }, {}, "u1", {}, oficial);
t("fora da simulação: nada é escrito em arquivo", !fs.existsSync(tmp));
process.env.SIMULACAO_ACERTOS = "1";
t("na simulação: cp ativo e ainda sem arquivo", D.ativo("cp") === true && D.sobrepor("cp", oficial) === oficial);
const base = D.baseDaGravacao("cp", "benef", oficial.benef, D.overlayDe("cp").benef);
const novoMapa = Object.assign({}, base, { bf_n1: { id: "bf_n1", nome: "Carla Mendes Farias", dono: FORN, banco: "Sicredi", direcionar: true } });
D.registrar("cp", { benef: novoMapa, destinos: [{ id: "d1" }, { id: "d2" }] }, { benef: base }, "u1", {}, oficial);
const arq = JSON.parse(fs.readFileSync(tmp, "utf8"));
t("o arquivo guarda só o vínculo novo (o oficial igual não é copiado; destinos não entram)", Object.keys(arq.benef).join() === "bf_n1" && !("destinos" in arq) && arq.por === "u1", arq);
const lido = D.sobrepor("cp", oficial);
t("depois de atualizar a tela: oficial + local, vínculo a vínculo", Object.keys(lido.benef).sort().join() === "bf_n1,bf_of" && lido.destinos === oficial.destinos && lido.benef.bf_n1.nome === "Carla Mendes Farias");
t("leitura parcial (sem a chave benef) também recebe os beneficiários", Object.keys(D.sobrepor("cp", { destinos: [] }).benef).join() === "bf_n1");
const base2 = D.baseDaGravacao("cp", "benef", oficial.benef, D.overlayDe("cp").benef);
t("a base da próxima gravação tem o oficial e o local", Object.keys(base2).sort().join() === "bf_n1,bf_of");
D.registrar("cp", { benef: Object.assign({}, base2, { bf_of: Object.assign({}, base2.bf_of, { direcionar: false }) }) }, { benef: base2 }, "u2", {}, oficial);
const lido2 = D.sobrepor("cp", oficial);
t("vínculo oficial alterado na simulação vale por cima; o novo continua", lido2.benef.bf_of.direcionar === false && !!lido2.benef.bf_n1 && oficial.benef.bf_of.direcionar === undefined);
t("os outros módulos não mudam de comportamento", D.baseDaGravacao("pag", "lf_1", { a: 1 }, { b: 2 }).b === 2 && D.baseDaGravacao("pag", "lf_1", { a: 1 }, { b: 2 }).a === undefined && D.ativo("pag") === true && D.ativo("rh") === false);
try { fs.unlinkSync(tmp); } catch {} try { fs.unlinkSync(process.env.DECISOES_3110_ARQUIVO); } catch {}
t("o teste não deixou arquivo", !fs.existsSync(tmp));

console.log("ok " + ok + ", falhas " + falha); process.exit(falha ? 1 : 0);
