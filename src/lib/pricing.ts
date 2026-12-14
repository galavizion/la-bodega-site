// src/lib/pricing.ts
export type CategoryMarkup = {
  markupPercent?: number | null;
  boxMarkupPercent?: number | null;
  parentMarkupPercent?: number | null;
  parentBoxMarkupPercent?: number | null;
} | null | undefined;

export type ShopMarkupSettings = {
  markupPercent?: number | null;
  boxMarkupPercent?: number | null;
} | null | undefined;

/**
 * Cadena de resolución del margen: propio de la categoría → categoría padre → global de la tienda.
 * Se evalúa por separado para el margen unitario y el de caja.
 * Si el producto tiene disableMarkup activo, se excluye del margen (0% en ambos).
 */
export function resolveMarkup(
  cat: CategoryMarkup,
  settings: ShopMarkupSettings,
  item?: { disableMarkup?: boolean | null } | null
) {
  if (item?.disableMarkup) return { unit: 0, box: 0 };
  const unit = cat?.markupPercent ?? cat?.parentMarkupPercent ?? settings?.markupPercent ?? 26.5;
  const box  = cat?.boxMarkupPercent ?? cat?.parentBoxMarkupPercent ?? settings?.boxMarkupPercent ?? 0;
  return { unit, box };
}

export type PricedProduct = {
  price?: number | null;
  variantPrice?: number | null;
  boxUnitsPerBox?: number | null;
  catMarkup?: number | null;
  catBoxMarkup?: number | null;
  parentMarkup?: number | null;
  parentBoxMarkup?: number | null;
  disableMarkup?: boolean | null;
};

/** Campos GROQ de catalogItem que necesita unitPriceMXN. */
export const PRICE_FIELDS = `
  price,
  "variantPrice": variants[price != null][0].price,
  "boxUnitsPerBox": boxOption.unitsPerBox,
  "catMarkup": category->markupPercent,
  "catBoxMarkup": category->boxMarkupPercent,
  "parentMarkup": category->parent->markupPercent,
  "parentBoxMarkup": category->parent->boxMarkupPercent,
  disableMarkup
`;

/**
 * Precio final en MXN de una pieza (o de una caja). Lo usan el checkout y el
 * chat, para que ambos cobren y muestren lo mismo.
 * Devuelve null si el producto no tiene precio numérico (solo cotización).
 */
export function unitPriceMXN(
  prod: PricedProduct,
  shop: { currency?: string | null; usdRate: number; markupPercent?: number | null; boxMarkupPercent?: number | null },
  isBox = false
): number | null {
  const basePrice = prod.price ?? prod.variantPrice;
  if (basePrice == null) return null;
  const { unit, box } = resolveMarkup(
    { markupPercent: prod.catMarkup, boxMarkupPercent: prod.catBoxMarkup, parentMarkupPercent: prod.parentMarkup, parentBoxMarkupPercent: prod.parentBoxMarkup },
    shop,
    prod
  );
  const raw = shop.currency === "USD" ? basePrice * shop.usdRate : basePrice;
  if (isBox && prod.boxUnitsPerBox) return Math.ceil(raw * prod.boxUnitsPerBox * (1 + box / 100));
  return Math.ceil(raw * (1 + unit / 100));
}
