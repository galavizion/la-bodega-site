import type { APIRoute } from "astro";
import { createClient } from "@sanity/client";
import { resolveMarkup } from "../../lib/pricing";

export const prerender = false;

const sanity = createClient({
  projectId: import.meta.env.PUBLIC_SANITY_PROJECT_ID ?? "a7b3q6z9",
  dataset:   import.meta.env.PUBLIC_SANITY_DATASET   ?? "production",
  apiVersion: "2025-01-01",
  useCdn: false,
});

type ShopSettings = { currency: string; usdRate: number; markupPercent: number; boxMarkupPercent: number };

const round2 = (n: number) => Math.round(n * 100) / 100;

export const GET: APIRoute = async () => {
  const [shopSettings, items] = await Promise.all([
    sanity
      .fetch<ShopSettings>(`
        *[_type=="siteSettingsShop"][0]{
          "currency": coalesce(currency, "USD"),
          "usdRate": coalesce(usdRate, 17),
          "markupPercent": coalesce(markupPercent, 26.5),
          "boxMarkupPercent": coalesce(boxMarkupPercent, 0)
        }
      `)
      .catch(() => ({ currency: "USD", usdRate: 17, markupPercent: 26.5, boxMarkupPercent: 0 })),
    sanity.fetch<any[]>(`
      *[_type == "catalogItem" && published != false] | order(title asc) {
        _id,
        title,
        "slug": slug.current,
        sku,
        brand,
        excerpt,
        "category": category->title,
        price,
        comparePrice,
        published,
        featured,
        familySlug,
        tags,
        disableMarkup,
        "categoryPricing": category->{
          markupPercent, boxMarkupPercent,
          "parentMarkupPercent": parent->markupPercent,
          "parentBoxMarkupPercent": parent->boxMarkupPercent
        },
        "boxEnabled":      boxOption.enabled,
        "boxUnitsPerBox":  boxOption.unitsPerBox,
        "boxLabel":        boxOption.boxLabel,
        length,
        width,
        height,
        weight,
        "boxLength": boxOption.length,
        "boxWidth":  boxOption.width,
        "boxHeight": boxOption.height,
        "boxWeight": boxOption.weight,
        variants[]{ sku, size, label, price, comparePrice, stock, length, width, height, weight }
      }
    `),
  ]);

  const rows: string[][] = [];

  // Encabezado
  rows.push([
    "title", "slug", "sku", "brand", "excerpt", "category",
    "price", "comparePrice", "published", "featured", "familySlug", "tags",
    "boxEnabled", "boxUnitsPerBox", "boxLabel",
    "boxPrice", "boxUnitPrice",
    "boxPriceConDescuento", "boxUnitPriceConDescuento",
    "length", "width", "height", "weight",
    "boxLength", "boxWidth", "boxHeight", "boxWeight",
    "variant_sku", "variant_size", "variant_label", "variant_price", "variant_comparePrice", "variant_stock",
    "variant_length", "variant_width", "variant_height", "variant_weight",
  ]);

  for (const item of items) {
    const { box } = resolveMarkup(item.categoryPricing, shopSettings, item);
    const base = [
      item.title ?? "",
      item.slug  ?? "",
      item.sku   ?? "",
      item.brand ?? "",
      item.excerpt ?? "",
      item.category ?? "",
      item.price        != null ? String(item.price)        : "",
      item.comparePrice != null ? String(item.comparePrice) : "",
      item.published != null ? String(item.published) : "true",
      item.featured  != null ? String(item.featured)  : "false",
      item.familySlug ?? "",
      Array.isArray(item.tags) ? item.tags.join("|") : "",
      item.boxEnabled     != null ? String(item.boxEnabled)     : "",
      item.boxUnitsPerBox != null ? String(item.boxUnitsPerBox) : "",
      item.boxLabel ?? "",
      item.boxEnabled && item.boxUnitsPerBox && item.price != null
        ? String(round2(item.price * item.boxUnitsPerBox)) : "",
      item.boxEnabled && item.boxUnitsPerBox && item.price != null
        ? String(round2(item.price)) : "",
      item.boxEnabled && item.boxUnitsPerBox && item.price != null
        ? String(round2(item.price * item.boxUnitsPerBox * (1 + box / 100))) : "",
      item.boxEnabled && item.boxUnitsPerBox && item.price != null
        ? String(round2(item.price * (1 + box / 100))) : "",
      item.length != null ? String(item.length) : "",
      item.width  != null ? String(item.width)  : "",
      item.height != null ? String(item.height) : "",
      item.weight != null ? String(item.weight) : "",
      item.boxLength != null ? String(item.boxLength) : "",
      item.boxWidth  != null ? String(item.boxWidth)  : "",
      item.boxHeight != null ? String(item.boxHeight) : "",
      item.boxWeight != null ? String(item.boxWeight) : "",
    ];

    if (Array.isArray(item.variants) && item.variants.length > 0) {
      for (const v of item.variants) {
        rows.push([
          ...base,
          v.sku   ?? "",
          v.size  ?? "",
          v.label ?? "",
          v.price        != null ? String(v.price)        : "",
          v.comparePrice != null ? String(v.comparePrice) : "",
          v.stock        != null ? String(v.stock)        : "",
          v.length != null ? String(v.length) : "",
          v.width  != null ? String(v.width)  : "",
          v.height != null ? String(v.height) : "",
          v.weight != null ? String(v.weight) : "",
        ]);
      }
    } else {
      rows.push([...base, "", "", "", "", "", "", "", "", "", ""]);
    }
  }

  const csv = rows
    .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\r\n");

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="productos-${new Date().toISOString().slice(0,10)}.csv"`,
    },
  });
};
