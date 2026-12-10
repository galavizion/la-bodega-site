import type { APIRoute } from "astro";
import { createClient } from "@sanity/client";
import * as XLSX from "xlsx";
import { getExportFields, type ExportSettings } from "../../lib/specialExport";

export const prerender = false;

const sanity = createClient({
  projectId: import.meta.env.PUBLIC_SANITY_PROJECT_ID ?? "a7b3q6z9",
  dataset:   import.meta.env.PUBLIC_SANITY_DATASET   ?? "production",
  apiVersion: "2025-01-01",
  useCdn: false,
});

export const GET: APIRoute = async ({ url }) => {
  const adminKey = import.meta.env.ADMIN_KEY;
  if (adminKey && url.searchParams.get("key") !== adminKey) {
    return new Response("No autorizado", { status: 401 });
  }

  const [settings, items] = await Promise.all([
    sanity
      .fetch<ExportSettings>(`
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
        title, "slug": slug.current, sku, brand, excerpt, "category": category->title,
        price, comparePrice, featured, familySlug, tags, disableMarkup,
        "categoryPricing": category->{
          markupPercent, boxMarkupPercent,
          "parentMarkupPercent": parent->markupPercent,
          "parentBoxMarkupPercent": parent->boxMarkupPercent
        },
        "boxEnabled": boxOption.enabled,
        "boxUnitsPerBox": boxOption.unitsPerBox,
        length, width, height, weight,
        variants[]{ sku, size, label, price, comparePrice, stock, length, width, height, weight }
      }
    `),
  ]);

  const requested = new Set(url.searchParams.getAll("fields"));
  const allFields = getExportFields(settings.currency);
  // Sin selección explícita se exportan los campos marcados por defecto
  const fields = allFields.filter((f) => (requested.size ? requested.has(f.id) : f.default));
  if (!fields.length) {
    return new Response("Selecciona al menos un campo válido", { status: 400 });
  }

  const rows: (string | number)[][] = [fields.map((f) => f.label)];
  for (const item of items) {
    const variants: any[] = item.variants?.length ? item.variants : [null];
    for (const v of variants) {
      rows.push(fields.map((f) => f.value({ item, v, settings })));
    }
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = fields.map((f) => ({ wch: f.width }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Export especial");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

  return new Response(buf, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="export-especial-${new Date().toISOString().slice(0, 10)}.xlsx"`,
    },
  });
};
