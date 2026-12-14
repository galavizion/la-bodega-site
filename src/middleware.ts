import { createHash, timingSafeEqual } from "node:crypto";
import { defineMiddleware } from "astro:middleware";

/**
 * Candado de administración: pide contraseña (ventana del navegador) en las
 * páginas /admin y en las rutas que leen datos de clientes o modifican el catálogo.
 * La contraseña es ADMIN_PASSWORD; el usuario puede ser cualquiera.
 * En producción, si no está configurada, todo esto queda cerrado.
 */
const PROTECTED = /^\/(admin|api\/admin|api\/delete-|api\/import-|api\/export-)/;

const MAX_FAILS = 10;
const WINDOW_MS = 10 * 60 * 1000;
const fails = new Map<string, number[]>();

const hash = (s: string) => createHash("sha256").update(s).digest();

function passwordFrom(header: string): string {
  if (!header.startsWith("Basic ")) return "";
  const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
  return decoded.slice(decoded.indexOf(":") + 1);
}

const deny = (status: number, message: string, headers: Record<string, string> = {}) =>
  new Response(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });

export const onRequest = defineMiddleware(async (context, next) => {
  // routePattern es la ruta que Astro realmente va a ejecutar, así que no se
  // puede esquivar escribiendo la URL de otra forma (%61dmin, //, etc.).
  if (!PROTECTED.test(context.routePattern)) return next();

  const password = process.env.ADMIN_PASSWORD || import.meta.env.ADMIN_PASSWORD;
  if (!password) {
    if (import.meta.env.DEV) return next();
    return deny(503, "Administración cerrada: falta configurar ADMIN_PASSWORD.");
  }

  const { request } = context;
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const now = Date.now();
  const recent = (fails.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_FAILS) return deny(429, "Demasiados intentos. Espera unos minutos.");

  const header = request.headers.get("authorization") ?? "";
  if (!header || !timingSafeEqual(hash(passwordFrom(header)), hash(password))) {
    if (header) {
      if (fails.size > 1000) fails.clear();
      fails.set(ip, [...recent, now]);
    }
    return deny(401, "No autorizado", {
      "WWW-Authenticate": 'Basic realm="Administracion", charset="UTF-8"',
    });
  }

  // El navegador reenvía la contraseña solo, también si la petición la dispara
  // otro sitio: los cambios solo se aceptan desde esta misma página.
  const origin = request.headers.get("origin");
  if (!["GET", "HEAD"].includes(request.method) && origin && origin !== context.url.origin) {
    return deny(403, "Origen no permitido");
  }

  return next();
});
