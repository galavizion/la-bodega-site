import React, { useState, useEffect, useCallback } from "react";
import type { Conversation } from "../src/lib/chatLog";

const when = (iso: string) => new Date(iso).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
// [nombre](/catalogo/x/) se lee mejor como "nombre".
const plain = (text: string) => text.replace(/\[([^\]\n]+)\]\([^)\s]*\)/g, "$1").replace(/\*\*/g, "");

export function ConversationsTab() {
  const [list, setList] = useState<Conversation[]>([]);
  const [next, setNext] = useState<number | null>(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback((offset: number) => {
    setLoading(true);
    setError("");
    fetch(`/api/admin/conversations?offset=${offset}`)
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((d) => {
        setList((old) => offset ? [...old, ...d.conversations.filter((c: Conversation) => !old.some((o) => o.id === c.id))] : d.conversations);
        setNext(d.next);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(0); }, [load]);

  return (
    <div>
      <p style={muted}>Se borran solas a los 90 días. No aparece quien usa «No rastrear». Correos y teléfonos se ocultan.</p>
      {error && <p style={{ color: "#e74c3c", fontSize: 13 }}>Error: {error}</p>}
      {!loading && !error && !list.length && <p style={muted}>Aún no hay conversaciones.</p>}

      {list.map((c) => (
        <details key={c.id} style={card}>
          <summary style={{ cursor: "pointer", fontSize: 13 }}>
            <strong>{when(c.lastAt)}</strong> · {c.turns.length} {c.turns.length === 1 ? "pregunta" : "preguntas"} · {c.turns[0].question}
          </summary>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
            {c.turns[0].before && <div style={bot}>{plain(c.turns[0].before)}</div>}
            {c.turns.map((t, i) => (
              <React.Fragment key={i}>
                <div style={user} title={when(t.at)}>{t.voice ? "🎤 " : ""}{t.question}</div>
                <div style={bot}>{plain(t.answer)}</div>
              </React.Fragment>
            ))}
          </div>
        </details>
      ))}

      {loading && <p style={muted}>Cargando conversaciones…</p>}
      {!loading && next !== null && list.length > 0 && <button style={btn} onClick={() => load(next)}>Ver más</button>}
      {!loading && error && <button style={btn} onClick={() => load(list.length ? next ?? 0 : 0)}>Reintentar</button>}
    </div>
  );
}

const muted: React.CSSProperties = { color: "#888", fontSize: 12 };
const card: React.CSSProperties = { background: "#1a1a2e", borderRadius: 8, padding: "10px 14px", marginBottom: 8 };
const bubble: React.CSSProperties = { maxWidth: "80%", padding: "8px 12px", borderRadius: 10, fontSize: 13, lineHeight: 1.5, whiteSpace: "pre-wrap" };
const user: React.CSSProperties = { ...bubble, alignSelf: "flex-end", background: "#3498db", color: "#fff" };
const bot: React.CSSProperties = { ...bubble, alignSelf: "flex-start", background: "#2a2a42" };
const btn: React.CSSProperties = { padding: "6px 12px", border: "1px solid #333", borderRadius: 6, background: "#1a1a2e", color: "#ccc", cursor: "pointer", fontSize: 13 };
