import type { APIRoute } from "astro";
import { pool } from "../../../lib/db";
import { createClient } from "@sanity/client";
import { CHAT_SQL } from "../../../lib/chatStats";

export const prerender = false;

const sanity = createClient({
  projectId: import.meta.env.PUBLIC_SANITY_PROJECT_ID ?? "a7b3q6z9",
  dataset: import.meta.env.PUBLIC_SANITY_DATASET ?? "production",
  apiVersion: "2025-01-01",
  useCdn: false,
});

export const GET: APIRoute = async ({ request }) => {
  const url = new URL(request.url);
  if (import.meta.env.PROD) {
    const key = url.searchParams.get("key");
    const secret = import.meta.env.STATS_API_KEY;
    const referer = request.headers.get("referer") ?? "";
    const sameOrigin = referer.startsWith(url.origin);
    if (!sameOrigin && key !== secret) {
      return json({ error: "No autorizado" }, 403);
    }
  }

  const days = Math.min(Number(url.searchParams.get("days")) || 30, 365);
  const since = new Date(Date.now() - days * 86400000).toISOString();

  const [
    orderStats,
    topProducts,
    recentOrders,
    customerCount,
    abandonedCarts,
    analyticsRows,
    hourlyRows,
    dailyRows,
    categoryOrders,
  ] = await Promise.all([
    sanity.fetch<any>(`{
      "total": count(*[_type=="order" && createdAt >= $since]),
      "confirmed": count(*[_type=="order" && createdAt >= $since && status in ["confirmed","processing","shipped","delivered"]]),
      "pending": count(*[_type=="order" && createdAt >= $since && status in ["pending","awaiting_payment"]]),
      "cancelled": count(*[_type=="order" && createdAt >= $since && status == "cancelled"]),
      "revenue": math::sum(*[_type=="order" && createdAt >= $since && status in ["confirmed","processing","shipped","delivered"]].total),
      "revenueToday": math::sum(*[_type=="order" && createdAt >= $today && status in ["confirmed","processing","shipped","delivered"]].total),
      "ordersToday": count(*[_type=="order" && createdAt >= $today]),
      "avgTicket": math::avg(*[_type=="order" && createdAt >= $since && status in ["confirmed","processing","shipped","delivered"]].total)
    }`, { since, today: new Date().toISOString().slice(0, 10) + "T00:00:00Z" }),

    sanity.fetch<any[]>(`
      *[_type=="order" && createdAt >= $since && status in ["confirmed","processing","shipped","delivered"]].items[]{
        "title": variantLabel,
        "slug": product->slug.current,
        quantity, unitPrice
      }
    `, { since }),

    sanity.fetch<any[]>(`
      *[_type=="order" && createdAt >= $since] | order(createdAt desc) [0...50] {
        orderNumber, status, total, createdAt,
        "customerName": customer.name,
        "customerEmail": customer.email,
        paymentMethod,
        "itemCount": count(items)
      }
    `, { since }),

    sanity.fetch<number>(`count(array::unique(*[_type=="order" && createdAt >= $since].customer.email))`, { since }),

    sanity.fetch<any[]>(`
      *[_type=="order" && createdAt >= $since && status in ["pending","awaiting_payment"] && dateTime(createdAt) < dateTime(now()) - 60*60*2]
      | order(createdAt desc) [0...50] {
        orderNumber, status, total, createdAt,
        "customerName": customer.name,
        "customerEmail": customer.email,
        paymentMethod,
        "itemCount": count(items),
        "age": string(dateTime(now()) - dateTime(createdAt))
      }
    `, { since }),

    safeQuery(pool, `
      SELECT event, slug, title, COUNT(*)::int AS count
      FROM analytics_events
      WHERE created_at >= $1
      GROUP BY event, slug, title
      ORDER BY count DESC
    `, [since]),

    safeQuery(pool, `
      SELECT EXTRACT(HOUR FROM created_at AT TIME ZONE 'America/Mexico_City')::int AS hour,
             COUNT(*)::int AS count
      FROM analytics_events
      WHERE created_at >= $1 AND event = 'page_view'
      GROUP BY hour ORDER BY hour
    `, [since]),

    safeQuery(pool, `
      SELECT (created_at AT TIME ZONE 'America/Mexico_City')::date::text AS day,
             COUNT(*)::int AS views,
             COUNT(*) FILTER (WHERE event = 'add_to_cart')::int AS carts,
             COUNT(*) FILTER (WHERE event = 'begin_checkout')::int AS checkouts
      FROM analytics_events
      WHERE created_at >= $1 AND event NOT LIKE 'chat%'
      GROUP BY day ORDER BY day
    `, [since]),

    sanity.fetch<any[]>(`
      *[_type=="order" && createdAt >= $since && status in ["confirmed","processing","shipped","delivered"]] {
        total,
        "categories": items[].product->category->title
      }
    `, { since }),
  ]);

  const [chatSummary, chatDuration, chatSearches, chatProducts, chatHours] = await Promise.all(
    [CHAT_SQL.summary, CHAT_SQL.duration, CHAT_SQL.searches, CHAT_SQL.products, CHAT_SQL.hourly]
      .map((sql) => safeQuery(pool, sql, [since]))
  );
  const chatHourly: number[] = Array(24).fill(0);
  chatHours.forEach((r: any) => { chatHourly[r.hour] = r.count; });

  const productSales: Record<string, { title: string; slug: string; qty: number; revenue: number }> = {};
  (topProducts ?? []).forEach((item: any) => {
    const key = item.slug ?? item.title ?? "unknown";
    if (!productSales[key]) productSales[key] = { title: item.title, slug: item.slug, qty: 0, revenue: 0 };
    productSales[key].qty += item.quantity ?? 0;
    productSales[key].revenue += (item.unitPrice ?? 0) * (item.quantity ?? 0);
  });
  const topBySales = Object.values(productSales).sort((a, b) => b.revenue - a.revenue).slice(0, 15);
  const topByQty = Object.values(productSales).sort((a, b) => b.qty - a.qty).slice(0, 15);

  const events = analyticsRows ?? [];
  const pageViews = events.filter((r: any) => r.event === "page_view");
  const productViews = events.filter((r: any) => r.event === "product_view");
  const addToCarts = events.filter((r: any) => r.event === "add_to_cart");
  const checkoutStarts = events.filter((r: any) => r.event === "begin_checkout");

  // Hourly heatmap (0-23)
  const hourly: number[] = Array(24).fill(0);
  (hourlyRows ?? []).forEach((r: any) => { hourly[r.hour] = r.count; });

  // Daily trend
  const daily = (dailyRows ?? []).map((r: any) => ({
    day: r.day, views: r.views, carts: r.carts, checkouts: r.checkouts,
  }));

  // Category conversion: views vs orders per category
  const catViewsMap: Record<string, number> = {};
  productViews.forEach((r: any) => {
    const path = r.slug ?? "";
    catViewsMap[path] = (catViewsMap[path] ?? 0) + r.count;
  });

  const catOrdersMap: Record<string, { orders: number; revenue: number }> = {};
  (categoryOrders ?? []).forEach((o: any) => {
    const cats: string[] = (o.categories ?? []).filter(Boolean);
    const unique = [...new Set(cats)];
    unique.forEach((cat) => {
      if (!catOrdersMap[cat]) catOrdersMap[cat] = { orders: 0, revenue: 0 };
      catOrdersMap[cat].orders += 1;
      catOrdersMap[cat].revenue += o.total ?? 0;
    });
  });
  const categoryStats = Object.entries(catOrdersMap)
    .map(([cat, v]) => ({ category: cat, ...v }))
    .sort((a, b) => b.revenue - a.revenue);

  return json({
    period: { days, since },
    orders: orderStats ?? {},
    customers: customerCount ?? 0,
    topBySales,
    topByQty,
    recentOrders: recentOrders ?? [],
    abandonedCarts: abandonedCarts ?? [],
    analytics: {
      totalPageViews: pageViews.reduce((s: number, r: any) => s + r.count, 0),
      topPages: pageViews.sort((a: any, b: any) => b.count - a.count).slice(0, 15),
      totalProductViews: productViews.reduce((s: number, r: any) => s + r.count, 0),
      topProductViews: productViews.sort((a: any, b: any) => b.count - a.count).slice(0, 15),
      totalAddToCarts: addToCarts.reduce((s: number, r: any) => s + r.count, 0),
      topAddToCarts: addToCarts.sort((a: any, b: any) => b.count - a.count).slice(0, 15),
      totalCheckoutStarts: checkoutStarts.reduce((s: number, r: any) => s + r.count, 0),
    },
    hourly,
    daily,
    categoryStats,
    chat: {
      ...(chatSummary[0] ?? {}),
      durationSeconds: chatDuration[0]?.seconds ?? null,
      searches: chatSearches,
      products: chatProducts,
      hourly: chatHourly,
    },
  });
};

async function safeQuery(p: typeof pool, text: string, values: any[]) {
  try {
    const res = await p.query(text, values);
    return res.rows;
  } catch {
    return [];
  }
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}
