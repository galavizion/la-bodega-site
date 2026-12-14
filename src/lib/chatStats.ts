// Estadísticas del asistente. Se guardan en la misma tabla analytics_events.
// Nunca se guarda el texto de la conversación, solo lo que se buscó.

/** Término de búsqueda sin correos ni teléfonos. */
export function cleanTerm(term: unknown): string {
  return String(term ?? "")
    .toLowerCase()
    .replace(/\S+@\S+/g, "")
    .replace(/(?:\d[\s().-]?){7,}/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

// Todas las consultas reciben $1 = fecha inicial.
export const CHAT_SQL = {
  summary: `
    SELECT COUNT(DISTINCT session_id) FILTER (WHERE event = 'chat_open')::int     AS opened,
           COUNT(DISTINCT session_id) FILTER (WHERE event = 'chat_message')::int  AS wrote,
           COUNT(DISTINCT session_id) FILTER (WHERE event = 'chat_whatsapp')::int AS whatsapp,
           COUNT(*) FILTER (WHERE event = 'chat_message')::int                    AS messages,
           COUNT(*) FILTER (WHERE event = 'chat_message' AND extra->>'voice' = 'true')::int AS voice,
           AVG((extra->>'ms')::numeric) FILTER (WHERE event = 'chat_message')::float AS "responseMs"
    FROM analytics_events
    WHERE created_at >= $1 AND event LIKE 'chat%'`,

  // Mediana, para que una pestaña olvidada no infle el tiempo.
  duration: `
    SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY seconds)::float AS seconds
    FROM (
      SELECT EXTRACT(EPOCH FROM MAX(created_at) - MIN(created_at)) AS seconds
      FROM analytics_events
      WHERE created_at >= $1 AND event IN ('chat_open', 'chat_message')
      GROUP BY session_id
      HAVING COUNT(*) FILTER (WHERE event = 'chat_message') > 0
    ) conversations`,

  searches: `
    SELECT title, COUNT(*)::int AS count, COUNT(DISTINCT session_id)::int AS users,
           MAX((extra->>'results')::int) AS results
    FROM analytics_events
    WHERE created_at >= $1 AND event = 'chat_search'
    GROUP BY title ORDER BY count DESC, title LIMIT 50`,

  products: `
    SELECT slug, MAX(title) AS title, COUNT(*)::int AS count
    FROM analytics_events
    WHERE created_at >= $1 AND event = 'chat_product'
    GROUP BY slug ORDER BY count DESC LIMIT 15`,

  hourly: `
    SELECT EXTRACT(HOUR FROM created_at AT TIME ZONE 'America/Mexico_City')::int AS hour,
           COUNT(*)::int AS count
    FROM analytics_events
    WHERE created_at >= $1 AND event = 'chat_message'
    GROUP BY hour ORDER BY hour`,
};
