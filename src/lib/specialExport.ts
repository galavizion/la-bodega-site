// src/lib/specialExport.ts
// Campos disponibles en el "Export especial". La página de admin dibuja los checkboxes
// a partir de esta lista y la API genera las columnas con ella.
import { resolveMarkup, type CategoryMarkup, type ShopMarkupSettings } from "./pricing";

export type ExportSettings = NonNullable<ShopMarkupSettings> & { currency: string; usdRate: number };

type Row = {
  item: any;
  /** Variante de la fila, o null si el producto no tiene variantes */
  v: any;
  settings: ExportSettings;
};

export type ExportField = {
  id: string;
  label: string;
  group: "Producto" | "Precios" | "Variante" | "Medidas" | "Cajas";
  /** Marcado por defecto en la página */
  default?: boolean;
  width: number;
  value: (row: Row) => string | number;
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const rawPrice = ({ item, v }: Row): number | null => v?.price ?? item.price ?? null;
const toMXN = (n: number, s: ExportSettings) => (s.currency === "USD" ? n * s.usdRate : n);
const unitMarkup = ({ item, settings }: Row) => resolveMarkup(item.categoryPricing, settings, item).unit;

function markupSource({ item }: Row): string {
  if (item.disableMarkup) return "Sin aumento (producto excluido)";
  if (item.categoryPricing?.markupPercent != null) return "Categoría";
  if (item.categoryPricing?.parentMarkupPercent != null) return "Categoría padre";
  return "Global";
}

/** Precio de la caja completa en MXN, con el aumento de caja de su categoría */
function boxTotalMXN(row: Row): number | null {
  const { item, settings } = row;
  const price = rawPrice(row);
  if (!item.boxEnabled || !item.boxUnitsPerBox || price == null) return null;
  const { box } = resolveMarkup(item.categoryPricing, settings, item);
  return toMXN(price, settings) * item.boxUnitsPerBox * (1 + box / 100);
}

/** Medida de la variante; si no tiene, la del producto */
const measure = (key: "length" | "width" | "height" | "weight") =>
  ({ item, v }: Row): string | number => v?.[key] ?? item[key] ?? "";

export function getExportFields(currency: string): ExportField[] {
  const fields: ExportField[] = [
    { id: "title",    group: "Producto", label: "Producto",    default: true, width: 38, value: ({ item }) => item.title ?? "" },
    { id: "sku",      group: "Producto", label: "SKU",         default: true, width: 16, value: ({ item, v }) => v?.sku ?? item.sku ?? "" },
    { id: "brand",    group: "Producto", label: "Marca",       default: true, width: 16, value: ({ item }) => item.brand ?? "" },
    { id: "category", group: "Producto", label: "Categoría",   default: true, width: 22, value: ({ item }) => item.category ?? "" },
    { id: "excerpt",  group: "Producto", label: "Descripción corta", width: 50, value: ({ item }) => item.excerpt ?? "" },
    { id: "slug",     group: "Producto", label: "Slug",              width: 30, value: ({ item }) => item.slug ?? "" },
    { id: "familySlug", group: "Producto", label: "Familia",         width: 20, value: ({ item }) => item.familySlug ?? "" },
    { id: "tags",     group: "Producto", label: "Etiquetas",         width: 24, value: ({ item }) => (item.tags ?? []).join("|") },
    { id: "featured", group: "Producto", label: "Destacado",         width: 11, value: ({ item }) => (item.featured ? "Sí" : "No") },

    { id: "price", group: "Precios", label: `Precio normal (${currency})`, default: true, width: 22,
      value: (r) => rawPrice(r) ?? "" },
    { id: "markupPercent", group: "Precios", label: "% de aumento", default: true, width: 14,
      value: (r) => unitMarkup(r) },
    { id: "markupSource", group: "Precios", label: "Aumento tomado de", width: 30, value: markupSource },
    { id: "priceWithMarkup", group: "Precios", label: `Precio con aumento (${currency})`, default: true, width: 28,
      value: (r) => {
        const p = rawPrice(r);
        return p != null ? round2(p * (1 + unitMarkup(r) / 100)) : "";
      } },
    { id: "comparePrice", group: "Precios", label: `Precio de comparación (${currency})`, width: 30,
      value: ({ item, v }) => v?.comparePrice ?? item.comparePrice ?? "" },

    { id: "variantName",  group: "Variante", label: "Variante", default: true, width: 20,
      value: ({ v }) => (v ? [v.size, v.label].filter(Boolean).join(" ") : "") },
    { id: "variantStock", group: "Variante", label: "Existencias", width: 13, value: ({ v }) => v?.stock ?? "" },

    { id: "length", group: "Medidas", label: "Largo", width: 10, value: measure("length") },
    { id: "width",  group: "Medidas", label: "Ancho", width: 10, value: measure("width") },
    { id: "height", group: "Medidas", label: "Alto",  width: 10, value: measure("height") },
    { id: "weight", group: "Medidas", label: "Peso",  width: 10, value: measure("weight") },

    { id: "boxEnabled", group: "Cajas", label: "Caja habilitada", width: 16, value: ({ item }) => (item.boxEnabled ? "Sí" : "No") },
    { id: "boxUnitsPerBox", group: "Cajas", label: "Piezas por caja", width: 16, value: ({ item }) => item.boxUnitsPerBox ?? "" },
    { id: "boxPrice", group: "Cajas", label: "Precio de caja con aumento (MXN)", width: 33,
      value: (r) => {
        const total = boxTotalMXN(r);
        return total != null ? round2(total) : "";
      } },
    { id: "boxUnitPrice", group: "Cajas", label: "Precio por pieza en caja (MXN)", width: 31,
      value: (r) => {
        const total = boxTotalMXN(r);
        return total != null ? round2(total / r.item.boxUnitsPerBox) : "";
      } },
  ];

  // Si la tienda maneja USD, se ofrece además el precio final en pesos (el que se ve en la web)
  if (currency === "USD") {
    const after = fields.findIndex((f) => f.id === "priceWithMarkup") + 1;
    fields.splice(after, 0, {
      id: "priceWithMarkupMXN", group: "Precios", label: "Precio con aumento (MXN)", default: true, width: 28,
      value: (r) => {
        const p = rawPrice(r);
        return p != null ? round2(toMXN(p, r.settings) * (1 + unitMarkup(r) / 100)) : "";
      },
    });
  }

  return fields;
}
