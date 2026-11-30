export const dynamic = "force-dynamic";
export const runtime = "nodejs";
import { json, rota } from "@/server/http";
import { comCookieSessao } from "@/server/arquivos-modulo";

// 30/11/2026: renova o cookie de sessão que abre os arquivos dos módulos (/api/arquivo), a cada abertura do sistema
export const GET = rota(async (req, { eu }) => { const h = req.headers.get("authorization") || ""; return comCookieSessao(json({ usuario: eu }), h.startsWith("Bearer ") ? h.slice(7) : "", req); });
