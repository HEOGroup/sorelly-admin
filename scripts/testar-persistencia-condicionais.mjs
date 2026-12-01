// TESTE ISOLADO (01/12/2026): a conferência das condicionais (Achei, Falta, Desfazer, Impressa, Liberar) PERSISTE depois de recarregar a página.
// Não usa banco nem servidor: roda o reducer de verdade, calcula o patch que a tela manda ao servidor (lib/estado-patch.js diff), aplica o patch
// no "módulo guardado" (a mesma função aplicar() que o servidor usa em src/server/estado-modulo.js) e remonta o estado como a página faz ao recarregar (cópia JSON do guardado).
// Dado inventado (revendedora de teste). Nada é gravado em lugar nenhum.
import { createJiti } from "jiti"; import path from "node:path";
const raiz = process.cwd(); const guard = {};
globalThis.localStorage = { getItem(k){ return guard[k] ?? null; }, setItem(k, v){ guard[k] = v; }, removeItem(k){ delete guard[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const { reducer } = await jiti.import("@/apps/montagem/state/reducer");
const { diff, aplicar } = await jiti.import("@/apps/montagem/lib/estado-patch");
const { condResumoPre, condEstado } = await jiti.import("@/apps/montagem/domain/condicionais");
let ok = 0, bad = 0; const t = (n, c, x) => { if(c){ ok++; console.log("  OK   "+n); } else { bad++; console.log("  FALHA "+n+" -> "+(x ?? "")); } };

// (a proteção contra número repetido em outra revendedora fica na ficha, components/ficha-condicional.js, e foi testada na tela)
const L = { id:"LT1", rep:"Teste", destino:"Curitiba", viagem:false, horario:"10:00", data:"2026-12-05", fechada:false, retiradas:[] };
const K = { id:"KT1", lid:"LT1", rev:"Revendedora de Teste", codRev:"999001", status:"precond", valor:8000, tipoKit:"acerto_kit", ordem:1, vendas:[], montId:null, bipId:null,
  cond:{ nums:["900001","900002"], prev:{ "900001":"2026-12-10", "900002":"2026-12-12" }, pegas:false, chkM:{}, chkB:{}, faltas:{}, impressas:{}, novas:[] } };
let s = { listagens:[L], kits:[K], cfg:{}, usuario:16, log:[], avisos:[], toasts:[], historico:[] };

// "servidor": guarda o módulo lst; "recarregar": monta o estado novo só com o que o servidor guardou
let guardado = JSON.parse(JSON.stringify({ listagens:s.listagens, kits:s.kits }));
const enviar = (antes, depois) => { const p = {}; ["listagens","kits"].forEach(k => { const op = diff(antes[k], depois[k]); if(op) p[k] = op; }); Object.keys(p).forEach(k => { guardado[k] = aplicar(guardado[k], p[k]); }); guardado = JSON.parse(JSON.stringify(guardado)); };
const recarregar = () => Object.assign({}, s, JSON.parse(JSON.stringify(guardado)));
const passo = (acao) => { const antes = s; s = reducer(s, acao); enviar(antes, s); const r = recarregar(); return r.kits.find(k => k.id==="KT1"); };

let k = passo({ type:"COND_CHK_PRE", id:"KT1", num:"900001", v:true });
t("Achei: persiste depois de recarregar", k.cond.chkP["900001"]===true && condEstado(k, "900001").p, JSON.stringify(k.cond.chkP));
k = passo({ type:"COND_FALTA", id:"KT1", num:"900002", por:16 });
t("Falta: persiste (pedido de impressão com quem e quando)", !!k.cond.faltas["900002"] && k.cond.faltas["900002"].por===16 && !!k.cond.faltas["900002"].em && condEstado(k, "900002").falta);
k = passo({ type:"COND_CHK_PRE", id:"KT1", num:"900001", v:false });
t("Desfazer: persiste (volta a A conferir)", k.cond.chkP["900001"]===false && !condEstado(k, "900001").p, JSON.stringify(k.cond.chkP));
k = passo({ type:"COND_CHK_PRE", id:"KT1", num:"900001", v:true });
t("Achei de novo depois do Desfazer", condEstado(k, "900001").p);
t("Liberar bloqueado enquanto falta uma (a tela trava; resumo diz 1 falta)", condResumoPre(k).sit==="1 falta" && !condResumoPre(k).ok);
k = passo({ type:"COND_IMPRESSA", id:"KT1", num:"900002", por:16 });
t("Impressa: persiste e a falta deixa de contar", !!k.cond.impressas["900002"] && !condEstado(k, "900002").falta);
k = passo({ type:"COND_CHK_PRE", id:"KT1", num:"900002", v:true });
t("Achei da que estava faltando", condResumoPre(k).ok && condResumoPre(k).sit==="Conferida");
k = passo({ type:"LIBERAR_COND", ids:["KT1"], por:16 });
t("Liberar: status sai de precond para pendente", k.status==="pendente", k.status);
t("Liberar: guarda quem liberou e quando", k.cond.liberadoPor===16 && typeof k.cond.liberadoEm==="number");
t("Liberar: as marcas anteriores continuam (nada se perdeu)", k.cond.chkP["900001"]===true && k.cond.chkP["900002"]===true && !!k.cond.faltas["900002"] && !!k.cond.impressas["900002"]);
t("Liberar: a mesma revendedora continua uma vez só", recarregar().kits.filter(x => x.rev==="Revendedora de Teste").length===1);

