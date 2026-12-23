// Historial de conversaciones del asistente. Vive en la base de datos (privada),
// no en Sanity, y se borra solo a los 90 días.

export const RETENTION_DAYS = 90;

/** Quita correos y teléfonos. Los enlaces (WhatsApp de la tienda, productos) se conservan. */
export function scrub(text: unknown): string {
  return String(text ?? "")
    .replace(/[^\s@()[\]]+@[^\s@()[\]]+\.[a-z]{2,}/gi, "[correo]")
    .replace(
      /(https:\/\/wa\.me\/\d+|\]\(\/[^)\s]*\))|\+?\d(?:[\s().-]{0,2}\d){6,}/g,
      (_match, link) => link ?? "[teléfono]"
    );
}

type Db = { query: (text: string, values?: unknown[]) => Promise<{ rows: any[] }> };

export type ChatTurn = {
  sid: string;
  before: string | null; // lo último que dijo el asistente antes de la pregunta
  question: string;
  answer: string;
  voice: boolean;
};

export type Conversation = {
  id: string;
  lastAt: string;
  turns: { at: string; before: string | null; question: string; answer: string; voice: boolean }[];
};

const EXPIRED = `created_at < NOW() - INTERVAL '${RETENTION_DAYS} days'`;
const missingTable = (e: any) => e?.code === "42P01";

export async function saveTurn(db: Db, turn: ChatTurn): Promise<void> {
  const insert = () => db.query(
    `INSERT INTO chat_messages (session_id, before, question, answer, voice) VALUES ($1, $2, $3, $4, $5)`,
    [turn.sid, turn.before && scrub(turn.before), scrub(turn.question), scrub(turn.answer), turn.voice]
  );
  try {
    await insert();
  } catch (e) {
    if (!missingTable(e)) throw e;
    await db.query(`
      CREATE TABLE IF NOT EXISTS chat_messages (
        id BIGSERIAL PRIMARY KEY,
        session_id VARCHAR(64) NOT NULL,
        before TEXT,
        question TEXT NOT NULL,
        answer TEXT NOT NULL,
        voice BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`);
    await db.query(`CREATE INDEX IF NOT EXISTS idx_cm_created ON chat_messages (created_at)`);
    await db.query(`CREATE INDEX IF NOT EXISTS idx_cm_session ON chat_messages (session_id)`);
    await insert();
  }
  await db.query(`DELETE FROM chat_messages WHERE ${EXPIRED}`);
}

/** Conversaciones más recientes primero. También borra las vencidas. */
export async function listConversations(db: Db, limit: number, offset: number): Promise<Conversation[]> {
  let rows: any[];
  try {
    await db.query(`DELETE FROM chat_messages WHERE ${EXPIRED}`);
    ({ rows } = await db.query(
      `SELECT m.session_id, m.before, m.question, m.answer, m.voice, m.created_at
       FROM chat_messages m
       JOIN (
         SELECT session_id, MAX(created_at) AS last_at FROM chat_messages
         GROUP BY session_id ORDER BY last_at DESC, session_id LIMIT $1 OFFSET $2
       ) s USING (session_id)
       ORDER BY s.last_at DESC, m.session_id, m.created_at, m.id`,
      [limit, offset]
    ));
  } catch (e) {
    if (missingTable(e)) return []; // todavía no hay ninguna conversación
    throw e;
  }

  const byId = new Map<string, Conversation>();
  for (const r of rows) {
    const at = new Date(r.created_at).toISOString();
    const c = byId.get(r.session_id) ?? { id: r.session_id, lastAt: at, turns: [] };
    c.lastAt = at;
    c.turns.push({ at, before: r.before, question: r.question, answer: r.answer, voice: r.voice });
    byId.set(r.session_id, c);
  }
  return [...byId.values()];
}
