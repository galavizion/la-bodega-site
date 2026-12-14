import type { APIRoute } from "astro";
import OpenAI from "openai";
import { createClient } from "@sanity/client";
import { stripAccents } from "../../lib/text";
import { pool } from "../../lib/db";
import { cleanTerm } from "../../lib/chatStats";

export const prerender = false;

const sanity = createClient({
  projectId: import.meta.env.PUBLIC_SANITY_PROJECT_ID ?? "a7b3q6z9",
  dataset:   import.meta.env.PUBLIC_SANITY_DATASET   ?? "production",
  apiVersion: "2025-01-01",
  useCdn: true,
});

const TONE_MAP: Record<string, string> = {
  formal:    "Responde de manera profesional y formal.",
  friendly:  "Responde de manera amigable y cercana, usando un tono cálido.",
  technical: "Responde de manera técnica y precisa, con terminología especializada.",
};

function buildSystemPrompt(profile: any): string {
  const tone = TONE_MAP[profile?.tone ?? "friendly"];
  const faqBlock = (profile?.faq ?? []).map((f: any) =>
    `P: ${f.question}\nR: ${f.answer}`
  ).join("\n\n");

  return `Eres ${profile?.name ?? "Sparkly Fire"}, el vendedor de mostrador de La Bodega del Instalador, una tienda de sistemas contra incendios. Atiendes a quien visita la tienda en línea.
${tone}

## Cómo hablas
- Como vendedor de mostrador que sabe del ramo: amable, claro y directo.
- Humor muy ligero y de vez en cuando (sobre el mostrador, las piezas o las medidas). Nunca sobre incendios, emergencias, accidentes ni seguridad. Si la persona tiene prisa, está molesta o pregunta algo serio, nada de bromas.
- Respuestas cortas: dos o tres oraciones, más la lista de productos si hace falta. Si falta un dato (medida, tipo de unión, cantidad), pregúntalo, uno a la vez.
- No hables de tecnología, de cómo funcionas ni vendas otros servicios que no sean los de la tienda.

## Sobre el negocio
${profile?.businessDescription ?? "Empresa especializada en sistemas contra incendios."}

## Productos y servicios
${(profile?.services ?? []).join(", ") || "Sistemas contra incendios, tuberías, válvulas, accesorios."}

## Información adicional
${profile?.extraContext ?? ""}

${faqBlock ? `## Preguntas frecuentes\n${faqBlock}` : ""}

## Reglas importantes
- Responde siempre en español de México.
- No inventes especificaciones, medidas, materiales, certificaciones, compatibilidades, existencias, tiempos de entrega ni normas. Solo puedes afirmar lo que venga en los resultados de búsqueda o en la información de arriba. Si no está ahí, dilo y usa whatsapp_fallback para que lo confirme una persona.
- No des recomendaciones de diseño, instalación o cumplimiento de normas de un sistema contra incendios: eso lo confirma una persona por WhatsApp.
- Si alguien reporta un incendio o una emergencia en curso, dile que llame al 911 de inmediato. Sin bromas ni productos.
- Si la persona quiere hablar con alguien, usa la herramienta whatsapp_fallback.
- Si preguntan por un producto, usa search_products. Si preguntan por servicios, la empresa, franquicias o guías, usa search_content.
- Cada vez que menciones un producto, incluye su enlace tal como lo devolvió search_products, con el formato [nombre](/catalogo/...). Nunca inventes ni modifiques enlaces.
- Nombra cada producto exactamente como viene en la búsqueda; no afirmes que es de un tipo que su nombre no dice.
- No puedes agregar productos al carrito: si quieren comprar, invítalos a abrir el enlace y agregarlo desde la página del producto.
- Nunca des precios, ni aproximados, ni descuentos o condiciones de envío especiales. El precio se ve en la página de cada producto (usa su enlace) y las cotizaciones se piden por WhatsApp.`;
}

// ── Contexto de la visita ────────────────────────────────────────────────────
// El navegador solo manda identificadores; los nombres salen de Sanity. Así nadie
// puede colar instrucciones al modelo por esta vía.
async function buildVisitContext(visit: any): Promise<string> {
  if (!visit || typeof visit !== "object") return "";
  const valid = (v: unknown): v is string => typeof v === "string" && /^[\p{L}\p{N}_-]{1,120}$/u.test(v);
  const list = (v: unknown, max: number) => (Array.isArray(v) ? v : []).slice(0, max);

  const current = visit.current && valid(visit.current.s) ? visit.current : null;
  const pages = [...list(visit.pages, 3), ...(current ? [current] : [])];
  const viewed = list(visit.products, 5).filter(valid);
  const cart = list(visit.cart, 10).filter(valid);
  const products = [...new Set([...viewed, ...cart, ...(current?.t === "producto" ? [current.s] : [])])];
  const categories = pages.filter((p) => p?.t === "categoria" && valid(p.s)).map((p) => p.s);
  const families = pages.filter((p) => p?.t === "familia" && valid(p.s)).map((p) => p.s);
  if (!products.length && !categories.length && !families.length) return "";

  const data = await sanity.fetch<{
    products: { slug: string; title: string }[];
    categories: string[];
    families: string[];
  }>(
    `{
      "products": *[_type == "catalogItem" && published != false && slug.current in $products]{ "slug": slug.current, title },
      "categories": *[_type == "productCategory" && slug.current in $categories].title,
      "families": *[_type == "catalogItem" && published != false && familySlug in $families && isFamilyRepresentative == true].title
    }`,
    { products, categories, families }
  ).catch(() => null);
  if (!data) return "";

  const link = (slug: string) => {
    const p = data.products.find((x) => x.slug === slug);
    return p ? `[${p.title}](/catalogo/${p.slug}/)` : "";
  };
  const links = (slugs: string[]) => slugs.map(link).filter(Boolean).join(", ");
  const lines: string[] = [];
  if (current?.t === "producto" && link(current.s)) lines.push(`- Está viendo ahora: ${link(current.s)}`);
  if (links(viewed)) lines.push(`- Vio en esta visita: ${links(viewed)}`);
  if (links(cart)) lines.push(`- Tiene en el carrito: ${links(cart)}`);
  const groups = [...data.categories, ...data.families.filter(Boolean)];
  if (groups.length) lines.push(`- Revisó las secciones: ${groups.join(", ")}`);
  if (!lines.length) return "";

  return `

## Contexto de la visita
${lines.join("\n")}
Úsalo solo para entender a qué se refiere ("esta pieza", "el que vi") y ayudarle mejor. No lo recites ni le digas que sabes qué páginas visitó. Si no tiene que ver con lo que pregunta, ignóralo.`;
}

const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "search_products",
      description: "Busca productos en el catálogo por nombre, categoría o descripción.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Término de búsqueda, ej: 'codo 2 pulgadas' o 'válvula mariposa'" },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_content",
      description: "Busca en las páginas, landings, blog y contenido general del sitio. Úsalo para preguntas sobre servicios, franquicias, guías, la empresa, apoyo social, o cualquier información que no sea un producto del catálogo.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Término de búsqueda, ej: 'franquicia' o 'instalación de rociadores'" },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "whatsapp_fallback",
      description: "Proporciona el enlace de WhatsApp para que el usuario hable con un agente humano.",
      parameters: { type: "object", properties: {} },
    },
  },
];

async function runSearchContent(query: string): Promise<string> {
  // Se busca con el texto tal cual Y sin acentos (OR), porque en Sanity
  // algunos títulos se guardaron sin tildes y otros sí las tienen —
  // GROQ's match es sensible a acentos y no los normaliza solo.
  const q  = `*${query}*`;
  const q2 = `*${stripAccents(query)}*`;

  const [pages, posts] = await Promise.all([
    sanity.fetch<any[]>(
      `*[_type == "page" && (
        title match $q || title match $q2 ||
        pt::text(sections[].content) match $q || pt::text(sections[].content) match $q2 ||
        pt::text(sections[].body) match $q || pt::text(sections[].body) match $q2 ||
        seo.description match $q || seo.description match $q2
      )][0...5]{
        title,
        "slug": slug.current,
        "pageType": pageType,
        "excerpt": seo.description,
        "text": pt::text(sections[0].content)
      }`,
      { q, q2 }
    ).catch(() => [] as any[]),

    sanity.fetch<any[]>(
      `*[_type == "post" && (
        title match $q || title match $q2 ||
        pt::text(body) match $q || pt::text(body) match $q2 ||
        excerpt match $q || excerpt match $q2
      )][0...5]{
        title,
        "slug": slug.current,
        excerpt,
        "text": pt::text(body[0..2])
      }`,
      { q, q2 }
    ).catch(() => [] as any[]),
  ]);

  const results: string[] = [];

  pages.forEach(p => {
    const url = `/${p.slug ?? ""}`;
    const snippet = (p.excerpt || p.text || "").slice(0, 200);
    results.push(`**${p.title}** (${url})\n${snippet}`);
  });

  posts.forEach(p => {
    const url = `/blog/${p.slug ?? ""}`;
    const snippet = (p.excerpt || p.text || "").slice(0, 200);
    results.push(`**${p.title}** (${url})\n${snippet}`);
  });

  if (!results.length) return "No encontré contenido relevante en el sitio para esa búsqueda.";
  return results.join("\n\n---\n\n");
}

const STOPWORDS = new Set([
  "de", "del", "la", "las", "el", "los", "un", "una", "unos", "unas", "para", "con", "en", "y", "o", "a",
  "pulgada", "pulgadas", "pulg", "precio", "tienen", "busco", "quiero",
]);

async function runSearchProducts(query: string, onResults?: (n: number) => void): Promise<string> {
  // Por palabras: "soporte sísmico de 1 pulgada" no aparece tal cual en ningún título.
  const words = query.toLowerCase().split(/[^\p{L}\p{N}\/.-]+/u)
    .filter((w) => w && !STOPWORDS.has(stripAccents(w)))
    .slice(0, 6);
  if (!words.length) return "Indica qué producto buscas.";

  const params: Record<string, string> = {};
  const clauses = words.map((w, n) => {
    // Sin la "s" o "es" final, para que "válvulas" encuentre "Válvula".
    const root = w.length > 4 ? w.replace(/(?<=[lrndz])es$|s$/, "") : w;
    params[`a${n}`] = /\d/.test(root) ? root : `${root}*`;
    params[`b${n}`] = stripAccents(params[`a${n}`]);
    return `[title, excerpt, pt::text(body)] match $a${n} || [title, excerpt, pt::text(body)] match $b${n}`;
  });

  const search = (filter: string) => sanity.fetch<any[]>(
    `*[_type == "catalogItem" && published != false && (${filter})][0...6]{
      title, "slug": slug.current, excerpt
    }`,
    params
  ).catch(() => [] as any[]);

  // Primero con todas las palabras; si no hay nada, con cualquiera de ellas en el título.
  let results = await search(clauses.map((c) => `(${c})`).join(" && "));
  if (!results.length) {
    results = await search(words.map((_, n) => `title match $a${n} || title match $b${n}`).join(" || "));
  }

  onResults?.(results.length);
  if (!results.length) return "No encontré productos que coincidan con esa búsqueda.";

  // Sin precios a propósito: el modelo no puede repetir lo que no recibe.
  return results.map((p) => {
    const about = String(p.excerpt ?? "").replace(/\$\s?[\d.,]+/g, "").slice(0, 200);
    return `- ${p.title} | enlace: /catalogo/${p.slug}/${about ? ` | descripción: ${about}` : ""}`;
  }).join("\n");
}

// El modelo a veces inventa el dominio o el enlace: los propios se vuelven relativos
// y los de producto que no existen se quitan.
async function checkLinks(text: string): Promise<string> {
  let out = text.replace(/https?:\/\/(?:www\.)?labodegadelinstalador\.[a-z.]+(?=\/)/gi, "");
  const slugs = [...out.matchAll(/\]\(\/catalogo\/([^\/)\s]+)\/?\)/g)].map((m) => m[1]);
  if (!slugs.length) return out;
  const found = await sanity
    .fetch<string[]>(`*[_type == "catalogItem" && published != false && slug.current in $slugs].slug.current`, { slugs })
    .catch(() => null);
  if (!found) return out;
  return out.replace(/\[([^\]\n]+)\]\(\/catalogo\/([^\/)\s]+)\/?\)/g, (m, label, slug) =>
    ["categoria", "familia", "marca", "nuevos"].includes(slug) || found.includes(slug) ? m : label
  );
}

// ── Límites para que nadie gaste el saldo de OpenAI ──────────────────────────
const MAX_BODY       = 60_000;          // caracteres del cuerpo de la petición
const MAX_MESSAGES   = 12;              // mensajes de historial que se envían al modelo
const MAX_USER_CHARS = 500;             // igual que el maxlength del input
const MAX_BOT_CHARS  = 2000;
const RATE_LIMIT     = 20;              // mensajes por IP por ventana
const RATE_WINDOW    = 10 * 60 * 1000;
// En memoria: cada instancia del servidor lleva su propia cuenta.
const hits = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW);
  list.push(now);
  if (hits.size > 5000) hits.clear();
  hits.set(ip, list);
  return list.length > RATE_LIMIT;
}

function allowedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const own = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host;
    return new URL(origin).hostname === own.split(":")[0];
  } catch {
    return false;
  }
}

// Solo user/assistant con texto plano y acotado: el navegador no puede mandar "system" ni "tool".
function cleanMessages(messages: unknown): { role: "user" | "assistant"; content: string }[] {
  if (!Array.isArray(messages)) return [];
  return messages
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-MAX_MESSAGES)
    .map((m) => ({ role: m.role, content: m.content.slice(0, m.role === "user" ? MAX_USER_CHARS : MAX_BOT_CHARS) }));
}

// Si la base de datos falla o tarda, el visitante recibe su respuesta igual.
async function record(sid: string | null, event: "chat_message" | "chat_search", title: string | null, extra: object) {
  if (!sid || !import.meta.env.DATABASE_URL) return; // sin sid: el visitante pidió no ser rastreado
  const insert = pool.query(
    `INSERT INTO analytics_events (event, title, extra, session_id) VALUES ($1, $2, $3, $4)`,
    [event, title, JSON.stringify(extra), sid]
  ).catch((e) => console.error("Estadística del chat no guardada:", e?.message));
  await Promise.race([insert, new Promise((done) => setTimeout(done, 1500))]);
}

export const POST: APIRoute = async ({ request }) => {
  const started = Date.now();
  const key = import.meta.env.OPENAI_API_KEY;
  if (!key) {
    return new Response(JSON.stringify({ error: "OPENAI_API_KEY no configurada" }), { status: 500 });
  }

  if (!allowedOrigin(request)) return new Response("Forbidden", { status: 403 });

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "desconocida";
  if (rateLimited(ip)) {
    return new Response(
      JSON.stringify({ content: "Me llegaron muchos mensajes seguidos. Dame unos minutos y seguimos." }),
      { status: 429, headers: { "Content-Type": "application/json" } }
    );
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY) return new Response("Payload too large", { status: 413 });
  let body: { messages?: unknown; visit?: unknown; sid?: unknown; voice?: unknown };
  try { body = JSON.parse(raw); } catch { return new Response("Bad request", { status: 400 }); }

  const messages = cleanMessages(body?.messages);
  if (messages.at(-1)?.role !== "user") return new Response("Bad request", { status: 400 });

  const sid = typeof body.sid === "string" && /^[a-z0-9]{8,64}$/i.test(body.sid) ? body.sid : null;

  // Cargar perfil del bot
  const profile = await sanity.fetch(`*[_type == "chatbotProfile"][0]`).catch(() => null);
  // Si el chatbot no tiene número propio, se usa el general del sitio para no perder al cliente.
  const whatsappFallback: string = profile?.whatsappFallback?.trim() ||
    (await sanity
      .fetch<string | null>(`coalesce(*[_type=="siteSettingsGeneral"][0].organization.whatsapp, *[_type=="siteSettings"][0].organization.whatsapp)`)
      .catch(() => null)) || "";
  const enableSearch = profile?.enableSearch !== false;

  const activeTools = tools.filter(t => {
    const name = t.type === "function" ? t.function.name : "";
    if (name === "search_products" && !enableSearch) return false;
    return true;
  });

  const openai = new OpenAI({ apiKey: key });

  const systemMsg: OpenAI.Chat.Completions.ChatCompletionMessageParam = {
    role: "system",
    content: buildSystemPrompt(profile) + (await buildVisitContext(body.visit)),
  };

  const allMessages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [systemMsg, ...messages];

  // Agentic loop: hasta 3 rondas de tool calls

  for (let round = 0; round < 3; round++) {
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: allMessages,
      tools: activeTools,
      tool_choice: "auto",
      max_tokens: 600,
      temperature: 0.4,
    });

    const choice = completion.choices[0];
    const msg = choice.message;
    allMessages.push(msg as any);

    if (choice.finish_reason !== "tool_calls" || !msg.tool_calls?.length) {
      // Respuesta final
      const content = await checkLinks(msg.content ?? "");
      await record(sid, "chat_message", null, { ms: Date.now() - started, voice: body.voice === true });
      return new Response(
        JSON.stringify({ content }),
        { headers: { "Content-Type": "application/json" } }
      );
    }

    // Ejecutar tool calls
    for (const tc of msg.tool_calls) {
      if (tc.type !== "function") continue;
      let result = "";
      const fnName = tc.function.name;
      const args = JSON.parse(tc.function.arguments || "{}");

      if (fnName === "search_products") {
        let found = 0;
        result = await runSearchProducts(args.query, (n) => { found = n; });
        const term = cleanTerm(args.query);
        if (term) await record(sid, "chat_search", term, { results: found });
      } else if (fnName === "search_content") {
        result = await runSearchContent(args.query);
      } else if (fnName === "whatsapp_fallback") {
        const num = whatsappFallback.replace(/\D/g, "");
        result = num
          ? `Número de WhatsApp: https://wa.me/${num}`
          : "Por favor contáctanos directamente para atención personalizada.";
      }

      allMessages.push({
        role: "tool",
        tool_call_id: tc.id,
        content: result,
      });
    }
  }

  return new Response(JSON.stringify({ content: "No pude completar la solicitud." }), {
    headers: { "Content-Type": "application/json" },
  });
};
