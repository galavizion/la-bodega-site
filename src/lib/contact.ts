/**
 * Ayudas para los contactos que mide Google Tag Manager.
 *
 * - WhatsApp: todo enlace de contacto/cotización lleva id="sendbtn".
 * - Llamadas: todo teléfono visible es un enlace tel:+<lada><número>.
 *
 * Sirven también para los enlaces que llegan escritos a mano desde Sanity.
 */

/** ¿Es un enlace a WhatsApp (wa.me, api.whatsapp.com, etc.)? */
export function isWaUrl(url?: string | null): boolean {
  return /^https?:\/\/(wa\.me|wa\.link|api\.whatsapp\.com|web\.whatsapp\.com|chat\.whatsapp\.com)\b/i.test(
    String(url ?? "").trim()
  );
}

/** Atributos para un <a>: id="sendbtn" solo si el destino es WhatsApp. */
export function waAttrs(url?: string | null): { id?: string } {
  return isWaUrl(url) ? { id: "sendbtn" } : {};
}

/**
 * Teléfono tal como se escribe ("81 8286 4100", "+1 (849) 492-1488") → "tel:+528182864100".
 * - Con "+" se respeta el código de país (p. ej. República Dominicana, +1).
 * - 10 dígitos se toman como México (+52).
 * - 12 dígitos que empiezan con 52 ya traen el código de México.
 * Devuelve null si no parece un teléfono.
 */
export function telHref(raw?: string | null): string | null {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const digits = s.replace(/\D/g, "");
  if (digits.length < 8) return null;
  if (s.startsWith("+") || s.startsWith("00")) {
    return `tel:+${s.startsWith("00") ? digits.slice(2) : digits}`;
  }
  if (digits.length === 10) return `tel:+52${digits}`;
  if (digits.length === 12 && digits.startsWith("52")) return `tel:+${digits}`;
  if (digits.length === 13 && digits.startsWith("521")) return `tel:+52${digits.slice(3)}`;
  return `tel:+${digits}`;
}

/** Corrige un href que viene de Sanity: los "tel:" se normalizan; el resto no se toca. */
export function normalizeHref<T extends string | null | undefined>(url: T): T | string {
  const s = String(url ?? "");
  if (/^tel:/i.test(s.trim())) return telHref(s.trim().slice(4)) ?? s;
  return url;
}
