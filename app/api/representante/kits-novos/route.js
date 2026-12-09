export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// RESPOSTA DA REPRESENTANTE AO KIT NOVO pelo app do Admin (03/12/2026). A conta dela só lê o módulo kn; a resposta passa por aqui,
// com a mesma regra das respostas do app antigo (src/server/app-rep/kits-novos-rep.js › responderKitNovoRep).
//   POST /api/representante/kits-novos {id, acao:"agendar", data:"AAAA-MM-DD"} -> marca o dia da entrega (hoje até 60 dias); o kit já vem montado e não entra em listagem
//   POST /api/representante/kits-novos {id, acao:"recusar", motivo}            -> o kit volta para a Michele e a recusa conta para o bloqueio
//   POST /api/representante/kits-novos {id, acao:"entregue", data}             -> Entreguei (09/12/2026): registro de entrega do kit novo (Entrega na empresa e Consolidado)
//   Resposta: {ok:true, status, data} ou {ok:false, erro} (texto para a tela dela)
import { corpo, erro, json, rota } from "@/server/http";
import { responderKitNovoRep } from "@/server/app-rep/kits-novos-rep";

export const POST = rota(async (req, { eu }) => {
  if (!eu.repCod) return erro("Só a conta de representante responde ao kit novo por aqui.", 403);
  const b = await corpo(req, 4096);
  return json(await responderKitNovoRep(eu, b));
});
