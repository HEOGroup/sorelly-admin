// Teste do "Status comprador" (Nickolas, 30/11/2026): cadastro de status (nome e cor livres), escolha no material, exclusão só sem uso, desativação
// e independência dos controles do estoque (não mexe em saldo, mínimo, situação, compras, movimentos nem avisos).
// Roda as regras de verdade, sem navegador e sem banco. Uso: node scripts/testar-status-comprador.mjs   (saída 1 = alguma verificação falhou)
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.argv[2] || process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const D = await jiti.import("@/apps/montagem/domain/compras-estoque");

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if(cond){ ok++; console.log("  OK   "+nome); } else { falha++; console.log("  FALHA "+nome+(extra ? " -> "+extra : "")); } };
let s = { ce: D.ceDemo() };
const run = (op, dados) => { const r = D.ceReduz(s, Object.assign({ type:"CE", op, por:"Teste", porId:29 }, dados)); if(r.patch && r.patch.ce) s = { ce:r.patch.ce }; return r; };
const passou = (r) => !!(r.patch && r.patch.ce);

console.log("1. Começo vazio");
t("nenhum status cadastrado sozinho", (s.ce.statusComprador||[]).length===0);
const antigo = D.ceMigrar(Object.assign({}, D.ceDemo(), { statusComprador:undefined }));
t("estado antigo (sem a lista) ganha a lista vazia", Array.isArray(antigo.statusComprador) && antigo.statusComprador.length===0);


console.log("2. Cadastro");
t("sem nome é recusado", !passou(run("stc_add", { cor:"#22C55E" })));
t("cor inválida é recusada", !passou(run("stc_add", { nome:"Cotando", cor:"verde" })));
let r = run("stc_add", { nome:"Cotando", cor:"#22C55E" });
const st = () => s.ce.statusComprador.find((x) => x.nome==="Negociando" || x.nome==="Cotando");
t("cria com nome e cor escolhidos", passou(r) && st() && st().cor==="#22C55E" && st().ativo===true, r.msg);
t("nome repetido é recusado", !passou(run("stc_add", { nome:"cotando", cor:"#000000" })));
r = run("stc_set", { id:st().id, nome:"Negociando", cor:"#F97316" });
t("edita nome e cor", passou(r) && st().nome==="Negociando" && st().cor==="#F97316", r.msg);
run("stc_add", { nome:"Sem uso", cor:"#94A3B8" }); const semUso = s.ce.statusComprador.find((x) => x.nome==="Sem uso");
t("exclui status sem uso", passou(run("stc_del", { id:semUso.id })) && !s.ce.statusComprador.some((x) => x.nome==="Sem uso"));

console.log("3. No material");
run("mcat_add", { tipoId:"materiais_embalagens", nome:"Teste status" }); const catT = s.ce.matCategorias.find((c) => c.nome==="Teste status");
run("mat_add", { material:"MATERIAL A", unidade:"UN", estoqueMinimo:10, categoriaId:catT.id }); run("mat_add", { material:"MATERIAL B", unidade:"UN", estoqueMinimo:10, categoriaId:catT.id });
const m0 = s.ce.materiais[0], mat = () => s.ce.materiais.find((m) => m.id===m0.id);
const antes = JSON.stringify({ saldo:m0.estoqueAtual, min:m0.estoqueMinimo, cat:m0.categoriaId, peds:s.ce.pedidos.length, movs:s.ce.movimentos.length, sols:s.ce.solicitacoes.length, log:(s.ce.logMateriais||[]).length });
r = run("mat_stc", { id:m0.id, statusId:st().id });
t("escolhe o status no material", passou(r) && String(mat().statusCompradorId)===String(st().id), r.msg);
const depois = JSON.stringify({ saldo:mat().estoqueAtual, min:mat().estoqueMinimo, cat:mat().categoriaId, peds:s.ce.pedidos.length, movs:s.ce.movimentos.length, sols:s.ce.solicitacoes.length, log:(s.ce.logMateriais||[]).length });
t("não mexe em saldo, mínimo, categoria, compras, movimentos, solicitações nem histórico", antes===depois, antes+" vs "+depois);
t("situação do estoque igual", D.statusMaterial(mat())===D.statusMaterial(m0));
t("status em uso NÃO é excluído (pede para desativar)", !passou(r = run("stc_del", { id:st().id })) && /desative/.test(r.msg||""), r.msg);
r = run("stc_set", { id:st().id, ativo:false });
t("desativa o status em uso: continua no material", passou(r) && st().ativo===false && String(mat().statusCompradorId)===String(st().id));
t("desativado não pode ser escolhido de novo", !passou(run("mat_stc", { id:s.ce.materiais[1].id, statusId:st().id })));
r = run("mat_stc", { id:m0.id, statusId:null });
t("remove a seleção (Sem status)", passou(r) && mat().statusCompradorId==null, r.msg);
const salvo = JSON.parse(JSON.stringify(s.ce)), volta = D.ceMigrar(salvo);
run("stc_set", { id:st().id, ativo:true }); run("mat_stc", { id:m0.id, statusId:st().id });
const recarregado = D.ceMigrar(JSON.parse(JSON.stringify(s.ce)));
t("materiais começam Sem status", s.ce.materiais.filter((m) => m.id!==m0.id).every((m) => m.statusCompradorId==null));
t("persiste após recarregar (estado salvo → migrado)", String(recarregado.materiais.find((m) => m.id===m0.id).statusCompradorId)===String(st().id) && !!volta);

console.log("4. Status já cadastrados e o \"Aguardando entrega\" (30/11/2026)");
const banco = JSON.parse(JSON.stringify(s.ce));
banco.statusComprador = [{ id:3366, cor:"#3B82F6", nome:"AGUARDANDO APROVAÇÃO", ativo:true }, { id:3367, cor:"#b53bf7", nome:"NÃO SOLICITAR", ativo:true }, { id:3368, cor:"#3bf748", nome:"AGUARDANDO ENTREGA", ativo:true }, { id:3369, cor:"#ea3bf7", nome:"VERIFICANDO", ativo:true }];
delete banco.config.stcAguardandoEntregaId; delete banco.config.stcAguardandoLigado;
const mig = D.ceMigrar(banco);
t("os 4 status ficam iguais (nomes, cores, ids), sem duplicar", mig.statusComprador.length===4 && JSON.stringify(mig.statusComprador.map((x) => [x.id, x.nome, x.cor]))===JSON.stringify([[3366, "AGUARDANDO APROVAÇÃO", "#3B82F6"], [3367, "NÃO SOLICITAR", "#b53bf7"], [3368, "AGUARDANDO ENTREGA", "#3bf748"], [3369, "VERIFICANDO", "#ea3bf7"]]));
t("a regra fica ligada pelo id (3368), não pelo nome", mig.config.stcAguardandoEntregaId===3368);
mig.statusComprador[2].nome = "ENTREGA A CAMINHO"; const mig2 = D.ceMigrar(mig);
t("trocar o nome não quebra a ligação", mig2.config.stcAguardandoEntregaId===3368);
s = { ce:mig2 };
const mc = s.ce.materiais.find((m) => m.material==="MATERIAL B");
run("estoque_contagem", { id:mc.id, valor:1, quem:"Teste", data:D.hojeSP() });
const mcAt = () => s.ce.materiais.find((m) => m.id===mc.id);
t("material B está crítico pela regra do estoque", D.statusMaterial(mcAt())==="CRITICO");
const saldoB = mcAt().estoqueAtual, minB = mcAt().estoqueMinimo;
run("mat_stc", { id:mc.id, statusId:3368 });
t("crítico + Aguardando entrega: apresentação muda", D.aguardandoEntrega(mcAt(), s.ce.config)===true);
t("saldo, mínimo e classificação real continuam (crítico)", mcAt().estoqueAtual===saldoB && mcAt().estoqueMinimo===minB && D.statusMaterial(mcAt())==="CRITICO");
run("mat_stc", { id:mc.id, statusId:3369 });
t("trocou o status: volta à apresentação normal", D.aguardandoEntrega(mcAt(), s.ce.config)===false);
run("mat_stc", { id:mc.id, statusId:null });
t("sem status: apresentação normal", D.aguardandoEntrega(mcAt(), s.ce.config)===false);

console.log("5. Qtd. pedida");
const movsQ = s.ce.movimentos.length, pedsQ = s.ce.pedidos.length;
t("vazio por padrão (não é zero)", mcAt().qtdPedida==null);
t("zero ou negativo é recusado", !passou(run("mat_qtdped", { id:mc.id, qtd:0 })) && !passou(run("mat_qtdped", { id:mc.id, qtd:-5 })));
r = run("mat_qtdped", { id:mc.id, qtd:2000 });
t("grava a quantidade pedida", passou(r) && mcAt().qtdPedida===2000, r.msg);
r = run("mat_qtdped", { id:mc.id, qtd:1500 });
t("edita a quantidade", passou(r) && mcAt().qtdPedida===1500);
t("não mexe em saldo, compras nem movimentos", mcAt().estoqueAtual===saldoB && s.ce.movimentos.length===movsQ && s.ce.pedidos.length===pedsQ);
t("persiste após recarregar", D.ceMigrar(JSON.parse(JSON.stringify(s.ce))).materiais.find((m) => m.id===mc.id).qtdPedida===1500);
r = run("mat_qtdped", { id:mc.id, qtd:null });
t("limpa (volta a vazio)", passou(r) && mcAt().qtdPedida==null);

console.log("6. Trava no servidor: página desatualizada não apaga status em uso");
const T = await jiti.import("@/server/trava-status-comprador");
const g = { statusComprador:[{ id:3366, nome:"A" }, { id:3368, nome:"B" }, { id:3369, nome:"C" }], materiais:[{ id:1, statusCompradorId:3368 }, { id:2, statusCompradorId:3366 }] };
const n1 = { statusComprador:[], materiais:g.materiais };
t("lista vazia vinda de página velha: os status EM USO voltam", T.protegerStatusComprador(g, n1)===2 && n1.statusComprador.map((x) => x.id).sort().join()==="3366,3368");
const n2 = { statusComprador:[{ id:3366, nome:"A" }, { id:3368, nome:"B" }], materiais:g.materiais };
t("excluir status SEM uso continua permitido", T.protegerStatusComprador(g, n2)===0 && n2.statusComprador.length===2);
const n3 = { statusComprador:[{ id:3366, nome:"A novo" }, { id:3368, nome:"B" }, { id:3369, nome:"C" }], materiais:g.materiais };
t("editar nome não é desfeito", T.protegerStatusComprador(g, n3)===0 && n3.statusComprador[0].nome==="A novo");

console.log("\n"+ok+" OK, "+falha+" falha(s)");
process.exit(falha ? 1 : 0);
