/**
 * Medidas de tubería y conexiones, en pulgadas como las escribe el catálogo:
 * 1/2, 3/4, 1, 1-1/4, 1-1/2, 2, 2-1/2, 3, 4…
 *
 * El buscador de Sanity corta "2-1/2" en pedazos, así que buscar "1/2" o "2" trae
 * también 2-1/2 y 1-1/2. Por eso la medida se saca de la pregunta y se compara aquí.
 */

// Medidas nominales métricas (DN) → pulgadas.
const MM_TO_IN: Record<number, string> = {
  15: "1/2", 20: "3/4", 25: "1", 32: "1-1/4", 40: "1-1/2", 50: "2", 65: "2-1/2",
  80: "3", 100: "4", 125: "5", 150: "6", 200: "8", 250: "10", 300: "12",
};

const DECIMALS: Record<string, string> = { "25": "1/4", "5": "1/2", "75": "3/4" };

/** "2 1/2", "2.5", "2-1/2", "1 ½"… → "2-1/2". null si no es una medida reconocible. */
export function canonSize(raw: string): string | null {
  const s = raw.trim().replace(/½/g, " 1/2").replace(/¼/g, " 1/4").replace(/¾/g, " 3/4").replace(/\s+/g, " ");

  let m = s.match(/^(\d+)[ -](\d+)\/(\d+)$/);          // 2 1/2, 2-1/2
  if (m) return `${+m[1]}-${+m[2]}/${+m[3]}`;

  m = s.match(/^(\d+)\/(\d+)$/);                        // 3/4
  if (m) return `${+m[1]}/${+m[2]}`;

  m = s.match(/^(\d+)[.,](\d+)$/);                      // 2.5, 1.25
  if (m) {
    const frac = DECIMALS[m[2]];
    if (!frac) return null;
    return +m[1] === 0 ? frac : `${+m[1]}-${frac}`;
  }

  m = s.match(/^(\d+)$/);                               // 2
  return m ? String(+m[1]) : null;
}

const NUM = String.raw`(\d+(?:[ -]\d+\/\d+|\/\d+|[.,]\d+)?|\d*\s?[½¼¾])`;
const INCH_UNIT = String.raw`(?:"|″|”|“|''|pulgadas?|pulg\.?|plg\.?|in\b|inch(?:es)?\b)`;

/**
 * Saca la medida de lo que escribió la persona y deja el resto de la búsqueda.
 * Reconoce 2", 2 pulg, 2-1/2 pulgadas, 1.5 in, 50 mm, DN50…
 * Un número suelto ("codo 90") no cuenta como medida: puede ser un ángulo o un modelo.
 */
export function extractSize(query: string): { size: string | null; rest: string } {
  const q = query.toLowerCase();

  let m = q.match(new RegExp(`${NUM}\\s*${INCH_UNIT}`));
  if (m) {
    const size = canonSize(m[1].replace(/^\s+/, ""));
    if (size) return { size, rest: q.replace(m[0], " ").trim() };
  }

  m = q.match(/\bdn\s*(\d+)\b/) || q.match(/\b(\d+)\s*(?:mm|milimetros|milímetros)\b/);
  if (m && MM_TO_IN[+m[1]]) return { size: MM_TO_IN[+m[1]], rest: q.replace(m[0], " ").trim() };

  // Fracción mixta sin unidad: "1 1/2", "2-1/2"
  m = q.match(/\b(\d+[ -]\d+\/\d+|\d+\/\d+)\b/);
  if (m) {
    const size = canonSize(m[1]);
    if (size) return { size, rest: q.replace(m[0], " ").trim() };
  }

  return { size: null, rest: query };
}

/** Medidas que trae un título: 'Soporte sísmico 1" Brace, transversal 2-1/2" UL/FM' → ["1", "2-1/2"]. */
export function titleSizes(title: string): string[] {
  const out: string[] = [];
  const re = /(\d+(?:-\d+\/\d+|\/\d+)?)\s*(?:"|″|”|''|\s?pulg)/gi;
  for (const m of title.matchAll(re)) {
    const s = canonSize(m[1]);
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

/** Orden natural de medidas: 1/2 < 3/4 < 1 < 1-1/4 < 2 … */
export function sizeValue(size: string): number {
  const m = size.match(/^(?:(\d+)-)?(?:(\d+)\/(\d+))?$|^(\d+)$/);
  if (!m) return Number.MAX_SAFE_INTEGER;
  if (m[4]) return +m[4];
  return (m[1] ? +m[1] : 0) + (m[2] ? +m[2] / +m[3] : 0);
}

/** Quita la medida del final del nombre, para hallar a sus "hermanos". */
export function baseTitle(title: string): string {
  return title.replace(/\s*\d[\d/'".,\s-]*(?:ips|\(.*\))?\s*$/i, "").trim();
}
