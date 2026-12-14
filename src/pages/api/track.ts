import type { APIRoute } from "astro";
import { pool } from "../../lib/db";

export const prerender = false;

const ALLOWED_EVENTS = new Set([
  "page_view",
  "product_view",
  "add_to_cart",
  "remove_from_cart",
  "begin_checkout",
  // Asistente (los mensajes y las búsquedas los registra el servidor en /api/chat)
  "chat_open",
  "chat_quick",
  "chat_teaser",
  "chat_product",
  "chat_whatsapp",
]);

export const POST: APIRoute = async ({ request }) => {
  let body: Record<string, any>;
  try {
    body = await request.json();
  } catch {
    return new Response(null, { status: 204 });
  }

  const event = String(body.event ?? "").trim();
  if (!ALLOWED_EVENTS.has(event)) return new Response(null, { status: 204 });

  const slug = String(body.slug ?? "").slice(0, 500);
  const title = String(body.title ?? "").slice(0, 500);
  const path = String(body.path ?? "").slice(0, 1000);
  const referrer = String(body.referrer ?? "").slice(0, 1000);
  const extra = body.extra ? JSON.stringify(body.extra).slice(0, 2000) : null;
  const sessionId = String(body.sid ?? "").slice(0, 64) || null;

  try {
    await pool.query(
      `INSERT INTO analytics_events (event, slug, title, path, referrer, extra, session_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [event, slug || null, title || null, path || null, referrer || null, extra, sessionId]
    );
  } catch (e: any) {
    if (e?.code === "42P01") {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS analytics_events (
          id BIGSERIAL PRIMARY KEY,
          event VARCHAR(50) NOT NULL,
          slug VARCHAR(500),
          title VARCHAR(500),
          path VARCHAR(1000),
          referrer VARCHAR(1000),
          extra JSONB,
          session_id VARCHAR(64),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await pool.query(
        `CREATE INDEX IF NOT EXISTS idx_ae_event ON analytics_events (event)`,
      );
      await pool.query(
        `CREATE INDEX IF NOT EXISTS idx_ae_created ON analytics_events (created_at)`,
      );
      await pool.query(
        `CREATE INDEX IF NOT EXISTS idx_ae_slug ON analytics_events (slug)`,
      );
      await pool.query(
        `INSERT INTO analytics_events (event, slug, title, path, referrer, extra, session_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [event, slug || null, title || null, path || null, referrer || null, extra, sessionId]
      );
    }
  }

  return new Response(null, { status: 204 });
};
