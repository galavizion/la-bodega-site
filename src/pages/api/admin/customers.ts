import type { APIRoute } from "astro";
import { createClient } from "@sanity/client";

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

  const [profiles, orderCustomers] = await Promise.all([
    sanity.fetch<any[]>(`
      *[_type == "customerProfile"] {
        email, name, phone, company,
        "updatedAt": _updatedAt
      }
    `),
    sanity.fetch<any[]>(`
      *[_type == "order"] | order(createdAt desc) {
        "email": customer.email,
        "name": customer.name,
        "phone": customer.phone,
        "company": customer.company,
        total, status, createdAt, orderNumber
      }
    `),
  ]);

  const map = new Map<string, {
    email: string;
    name: string;
    phone: string;
    company: string;
    totalOrders: number;
    totalSpent: number;
    confirmedOrders: number;
    lastOrderDate: string;
    lastOrderNumber: string;
    firstOrderDate: string;
    profileUpdatedAt: string;
  }>();

  const confirmedStatuses = new Set(["confirmed", "processing", "shipped", "delivered"]);

  for (const p of profiles ?? []) {
    const key = (p.email ?? "").toLowerCase().trim();
    if (!key) continue;
    map.set(key, {
      email: key,
      name: p.name ?? "",
      phone: p.phone ?? "",
      company: p.company ?? "",
      totalOrders: 0,
      totalSpent: 0,
      confirmedOrders: 0,
      lastOrderDate: "",
      lastOrderNumber: "",
      firstOrderDate: "",
      profileUpdatedAt: p.updatedAt ?? "",
    });
  }

  for (const o of orderCustomers ?? []) {
    const key = (o.email ?? "").toLowerCase().trim();
    if (!key) continue;
    const existing = map.get(key);
    if (existing) {
      existing.totalOrders += 1;
      if (confirmedStatuses.has(o.status)) {
        existing.totalSpent += o.total ?? 0;
        existing.confirmedOrders += 1;
      }
      if (!existing.name && o.name) existing.name = o.name;
      if (!existing.phone && o.phone) existing.phone = o.phone;
      if (!existing.company && o.company) existing.company = o.company;
      if (!existing.lastOrderDate || o.createdAt > existing.lastOrderDate) {
        existing.lastOrderDate = o.createdAt;
        existing.lastOrderNumber = o.orderNumber ?? "";
      }
      if (!existing.firstOrderDate || o.createdAt < existing.firstOrderDate) {
        existing.firstOrderDate = o.createdAt;
      }
    } else {
      map.set(key, {
        email: key,
        name: o.name ?? "",
        phone: o.phone ?? "",
        company: o.company ?? "",
        totalOrders: 1,
        totalSpent: confirmedStatuses.has(o.status) ? (o.total ?? 0) : 0,
        confirmedOrders: confirmedStatuses.has(o.status) ? 1 : 0,
        lastOrderDate: o.createdAt ?? "",
        lastOrderNumber: o.orderNumber ?? "",
        firstOrderDate: o.createdAt ?? "",
        profileUpdatedAt: "",
      });
    }
  }

  const customers = [...map.values()].sort((a, b) =>
    (b.lastOrderDate || b.profileUpdatedAt).localeCompare(a.lastOrderDate || a.profileUpdatedAt)
  );

  return json({ total: customers.length, customers });
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
