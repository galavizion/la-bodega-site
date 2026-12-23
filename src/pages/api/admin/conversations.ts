// Historial del asistente. La contraseña de administración la pide src/middleware.ts.
import type { APIRoute } from "astro";
import { pool } from "../../../lib/db";
import { listConversations } from "../../../lib/chatLog";

export const prerender = false;

const PAGE = 30;

export const GET: APIRoute = async ({ url }) => {
  const offset = Math.max(0, Math.floor(Number(url.searchParams.get("offset")) || 0));
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  try {
    const conversations = await listConversations(pool, PAGE, offset);
    return new Response(
      JSON.stringify({ conversations, next: conversations.length === PAGE ? offset + PAGE : null }),
      { headers }
    );
  } catch (e: any) {
    console.error("No se pudo leer el historial del chat:", e?.message);
    return new Response(JSON.stringify({ error: "No se pudo leer el historial" }), { status: 500, headers });
  }
};
