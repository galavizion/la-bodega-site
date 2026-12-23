import React, { useState, useEffect, useCallback } from "react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { ConversationsTab } from "./ConversationsTab";

type Stats = {
  period: { days: number; since: string };
  orders: {
    total: number; confirmed: number; pending: number; cancelled: number;
    revenue: number; revenueToday: number; ordersToday: number; avgTicket: number;
  };
  customers: number;
  topBySales: { title: string; slug: string; qty: number; revenue: number }[];
  topByQty: { title: string; slug: string; qty: number; revenue: number }[];
  recentOrders: {
    orderNumber: string; status: string; total: number; createdAt: string;
    customerName: string; customerEmail: string; paymentMethod: string; itemCount: number;
  }[];
  abandonedCarts: {
    orderNumber: string; status: string; total: number; createdAt: string;
    customerName: string; customerEmail: string; paymentMethod: string; itemCount: number; age: string;
  }[];
  analytics: {
    totalPageViews: number;
    topPages: { slug: string; title: string; count: number }[];
    totalProductViews: number;
    topProductViews: { slug: string; title: string; count: number }[];
    totalAddToCarts: number;
    topAddToCarts: { slug: string; title: string; count: number }[];
    totalCheckoutStarts: number;
  };
  hourly: number[];
  daily: { day: string; views: number; carts: number; checkouts: number }[];
  categoryStats: { category: string; orders: number; revenue: number }[];
  chat?: {
    opened?: number; wrote?: number; messages?: number; voice?: number; whatsapp?: number;
    responseMs?: number | null; durationSeconds?: number | null;
    searches: { title: string; count: number; users: number; results: number | null }[];
    products: { slug: string; title: string; count: number }[];
    hourly: number[];
  };
};

const fmt = (n: number) => n?.toLocaleString("es-MX", { style: "currency", currency: "MXN" }) ?? "$0";
const num = (n: number) => n?.toLocaleString("es-MX") ?? "0";
const pct = (a: number, b: number) => b ? ((a / b) * 100).toFixed(1) + "%" : "—";

const STATUS_LABELS: Record<string, string> = {
  pending: "⏳ Pendiente", awaiting_payment: "💳 Esperando pago",
  confirmed: "✅ Confirmado", processing: "📦 En preparación",
  shipped: "🚚 Enviado", delivered: "🏠 Entregado",
  cancelled: "❌ Cancelado", deleted: "🗑️ Eliminado",
};

const duration = (seconds?: number | null) => {
  if (seconds == null) return "—";
  const s = Math.round(seconds);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
};
const chatKpis = (c: Stats["chat"]): [string, string][] => [
  ["Abrieron el chat", num(c?.opened ?? 0)],
  ["Usuarios que escribieron", num(c?.wrote ?? 0)],
  ["Preguntas", num(c?.messages ?? 0)],
  ["Preguntas por usuario", c?.wrote ? ((c.messages ?? 0) / c.wrote).toFixed(1) : "—"],
  ["Tiempo típico de conversación", duration(c?.durationSeconds)],
  ["Tiempo de respuesta", c?.responseMs == null ? "—" : `${(c.responseMs / 1000).toFixed(1)} s`],
  ["Preguntas por voz", num(c?.voice ?? 0)],
  ["Pasaron a WhatsApp", num(c?.whatsapp ?? 0)],
];

const HOUR_LABELS = Array.from({ length: 24 }, (_, i) => `${i}:00`);

function exportPdf(stats: Stats, days: number) {
  const doc = new jsPDF();
  const o = stats.orders;
  const a = stats.analytics;
  const today = new Date().toLocaleDateString("es-MX", { year: "numeric", month: "long", day: "numeric" });
  let y = 15;

  doc.setFontSize(18);
  doc.text("La Bodega del Instalador — Estadísticas", 14, y);
  y += 8;
  doc.setFontSize(10);
  doc.setTextColor(120);
  doc.text(`Periodo: últimos ${days} días · Generado: ${today}`, 14, y);
  doc.setTextColor(0);
  y += 10;

  doc.setFontSize(13);
  doc.text("Resumen general", 14, y);
  y += 6;
  autoTable(doc, {
    startY: y,
    head: [["Métrica", "Valor"]],
    body: [
      ["Ingresos totales", fmt(o.revenue)],
      ["Ingresos hoy", fmt(o.revenueToday)],
      ["Total pedidos", num(o.total)],
      ["Pedidos hoy", num(o.ordersToday)],
      ["Confirmados", `${num(o.confirmed)} (${pct(o.confirmed, o.total)})`],
      ["Pendientes", num(o.pending)],
      ["Cancelados", num(o.cancelled)],
      ["Ticket promedio", fmt(o.avgTicket)],
      ["Clientes únicos", num(stats.customers)],
      ["Carritos abandonados", num(stats.abandonedCarts.length)],
    ],
    theme: "striped",
    headStyles: { fillColor: [52, 152, 219] },
    styles: { fontSize: 9 },
  });
  y = (doc as any).lastAutoTable.finalY + 10;

  doc.setFontSize(13);
  doc.text("Embudo de conversión", 14, y);
  y += 6;
  autoTable(doc, {
    startY: y,
    head: [["Paso", "Cantidad", "% vs Visitas"]],
    body: [
      ["Visitas a página", num(a.totalPageViews), "100%"],
      ["Vistas de producto", num(a.totalProductViews), pct(a.totalProductViews, a.totalPageViews)],
      ["Agregar al carrito", num(a.totalAddToCarts), pct(a.totalAddToCarts, a.totalPageViews)],
      ["Inicio de checkout", num(a.totalCheckoutStarts), pct(a.totalCheckoutStarts, a.totalPageViews)],
      ["Pedidos", num(o.total), pct(o.total, a.totalPageViews)],
    ],
    theme: "striped",
    headStyles: { fillColor: [46, 204, 113] },
    styles: { fontSize: 9 },
  });
  y = (doc as any).lastAutoTable.finalY + 10;

  if (stats.topBySales.length) {
    if (y > 240) { doc.addPage(); y = 15; }
    doc.setFontSize(13);
    doc.text("Top productos por ventas", 14, y);
    y += 6;
    autoTable(doc, {
      startY: y,
      head: [["#", "Producto", "Cantidad", "Ingresos"]],
      body: stats.topBySales.map((p, i) => [i + 1, p.title || p.slug, num(p.qty), fmt(p.revenue)]),
      theme: "striped",
      headStyles: { fillColor: [243, 156, 18] },
      styles: { fontSize: 9 },
      columnStyles: { 0: { cellWidth: 10 }, 2: { halign: "right" }, 3: { halign: "right" } },
    });
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  if (stats.topByQty.length) {
    if (y > 240) { doc.addPage(); y = 15; }
    doc.setFontSize(13);
    doc.text("Top productos por cantidad", 14, y);
    y += 6;
    autoTable(doc, {
      startY: y,
      head: [["#", "Producto", "Cantidad", "Ingresos"]],
      body: stats.topByQty.map((p, i) => [i + 1, p.title || p.slug, num(p.qty), fmt(p.revenue)]),
      theme: "striped",
      headStyles: { fillColor: [155, 89, 182] },
      styles: { fontSize: 9 },
      columnStyles: { 0: { cellWidth: 10 }, 2: { halign: "right" }, 3: { halign: "right" } },
    });
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  if (stats.categoryStats.length) {
    if (y > 240) { doc.addPage(); y = 15; }
    doc.setFontSize(13);
    doc.text("Ventas por categoría", 14, y);
    y += 6;
    autoTable(doc, {
      startY: y,
      head: [["Categoría", "Pedidos", "Ingresos"]],
      body: stats.categoryStats.map((c) => [c.category, num(c.orders), fmt(c.revenue)]),
      theme: "striped",
      headStyles: { fillColor: [231, 76, 60] },
      styles: { fontSize: 9 },
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" } },
    });
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  if (a.topPages.length) {
    if (y > 220) { doc.addPage(); y = 15; }
    doc.setFontSize(13);
    doc.text("Páginas más visitadas", 14, y);
    y += 6;
    autoTable(doc, {
      startY: y,
      head: [["#", "Página", "Visitas"]],
      body: a.topPages.map((p, i) => [i + 1, p.title || p.slug, num(p.count)]),
      theme: "striped",
      headStyles: { fillColor: [52, 73, 94] },
      styles: { fontSize: 9 },
      columnStyles: { 0: { cellWidth: 10 }, 2: { halign: "right" } },
    });
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  if (a.topProductViews.length) {
    if (y > 220) { doc.addPage(); y = 15; }
    doc.setFontSize(13);
    doc.text("Productos más vistos", 14, y);
    y += 6;
    autoTable(doc, {
      startY: y,
      head: [["#", "Producto", "Vistas"]],
      body: a.topProductViews.map((p, i) => [i + 1, p.title || p.slug, num(p.count)]),
      theme: "striped",
      headStyles: { fillColor: [52, 152, 219] },
      styles: { fontSize: 9 },
      columnStyles: { 0: { cellWidth: 10 }, 2: { halign: "right" } },
    });
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  if (a.topAddToCarts.length) {
    if (y > 220) { doc.addPage(); y = 15; }
    doc.setFontSize(13);
    doc.text("Más agregados al carrito", 14, y);
    y += 6;
    autoTable(doc, {
      startY: y,
      head: [["#", "Producto", "Veces"]],
      body: a.topAddToCarts.map((p, i) => [i + 1, p.title || p.slug, num(p.count)]),
      theme: "striped",
      headStyles: { fillColor: [243, 156, 18] },
      styles: { fontSize: 9 },
      columnStyles: { 0: { cellWidth: 10 }, 2: { halign: "right" } },
    });
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  if (stats.recentOrders.length) {
    if (y > 200) { doc.addPage(); y = 15; }
    doc.setFontSize(13);
    doc.text("Pedidos recientes", 14, y);
    y += 6;
    autoTable(doc, {
      startY: y,
      head: [["#", "Estado", "Cliente", "Items", "Total", "Fecha"]],
      body: stats.recentOrders.map((r) => [
        r.orderNumber, STATUS_LABELS[r.status]?.replace(/[^\w\s]/g, "").trim() ?? r.status,
        r.customerName, r.itemCount, fmt(r.total),
        new Date(r.createdAt).toLocaleDateString("es-MX"),
      ]),
      theme: "striped",
      headStyles: { fillColor: [52, 73, 94] },
      styles: { fontSize: 8 },
      columnStyles: { 3: { halign: "right" }, 4: { halign: "right" } },
    });
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  if (stats.abandonedCarts.length) {
    if (y > 220) { doc.addPage(); y = 15; }
    doc.setFontSize(13);
    doc.text(`Carritos abandonados (${stats.abandonedCarts.length})`, 14, y);
    y += 6;
    autoTable(doc, {
      startY: y,
      head: [["#", "Cliente", "Items", "Total"]],
      body: stats.abandonedCarts.map((c) => [
        c.orderNumber, c.customerName || c.customerEmail, c.itemCount, fmt(c.total),
      ]),
      theme: "striped",
      headStyles: { fillColor: [231, 76, 60] },
      styles: { fontSize: 8 },
      columnStyles: { 2: { halign: "right" }, 3: { halign: "right" } },
    });
  }

  doc.addPage();
  doc.setFontSize(13);
  doc.text("Asistente del chat", 14, 15);
  autoTable(doc, {
    startY: 21,
    head: [["Métrica", "Valor"]],
    body: chatKpis(stats.chat),
    theme: "striped",
    headStyles: { fillColor: [52, 152, 219] },
    styles: { fontSize: 9 },
  });
  if (stats.chat?.searches.length) {
    autoTable(doc, {
      startY: (doc as any).lastAutoTable.finalY + 10,
      head: [["Búsqueda en el chat", "Veces", "Usuarios", "Resultados"]],
      body: stats.chat.searches.map((r) => [r.title, r.count, r.users, r.results ?? "—"]),
      theme: "striped",
      headStyles: { fillColor: [46, 204, 113] },
      styles: { fontSize: 9 },
    });
  }

  doc.save(`estadisticas-${days}d-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function StatsPanel() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [days, setDays] = useState(30);
  const [tab, setTab] = useState<"overview" | "products" | "analytics" | "orders" | "bot" | "chats">("overview");

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    const base = window.location.origin;
    fetch(`${base}/api/admin/stats?days=${days}`)
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((d) => { setStats(d); setLoading(false); })
      .catch((e) => { setError(e.message); setLoading(false); });
  }, [days]);

  useEffect(() => { load(); }, [load]);

  if (loading) return <div style={styles.center}><p style={styles.loading}>Cargando estadísticas…</p></div>;
  if (error) return <div style={styles.center}><p style={styles.error}>Error: {error}</p><button onClick={load} style={styles.btn}>Reintentar</button></div>;
  if (!stats) return null;

  const o = stats.orders;
  const a = stats.analytics;
  const totalFunnel = a.totalPageViews || 1;

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h2 style={styles.title}>📊 Estadísticas</h2>
        <div style={styles.controls}>
          {[7, 15, 30, 60, 90].map((d) => (
            <button key={d} onClick={() => setDays(d)}
              style={d === days ? { ...styles.btn, ...styles.btnActive } : styles.btn}>
              {d}d
            </button>
          ))}
          <button onClick={load} style={styles.btn}>🔄</button>
          <button onClick={() => stats && exportPdf(stats, days)} style={{ ...styles.btn, background: "#c0392b", color: "#fff", borderColor: "#c0392b" }}>📄 PDF</button>
        </div>
      </div>

      <div style={styles.tabs}>
        {(["overview", "products", "analytics", "orders", "bot", "chats"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            style={t === tab ? { ...styles.tab, ...styles.tabActive } : styles.tab}>
            {{ overview: "📈 Resumen", products: "📦 Productos", analytics: "👁 Analítica", orders: "🧾 Pedidos", bot: "🤖 Bot", chats: "💬 Conversaciones" }[t]}
          </button>
        ))}
      </div>

      {tab === "overview" && <OverviewTab stats={stats} />}
      {tab === "products" && <ProductsTab stats={stats} />}
      {tab === "analytics" && <AnalyticsTab stats={stats} />}
      {tab === "orders" && <OrdersTab stats={stats} />}
      {tab === "bot" && <BotTab stats={stats} />}
      {tab === "chats" && <ConversationsTab />}
    </div>
  );
}

function KpiCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div style={styles.kpi}>
      <div style={styles.kpiLabel}>{label}</div>
      <div style={styles.kpiValue}>{value}</div>
      {sub && <div style={styles.kpiSub}>{sub}</div>}
    </div>
  );
}

function OverviewTab({ stats }: { stats: Stats }) {
  const o = stats.orders;
  const a = stats.analytics;
  const maxHour = Math.max(...stats.hourly, 1);

  return (
    <div>
      <div style={styles.grid4}>
        <KpiCard label="Ingresos" value={fmt(o.revenue)} sub={`Hoy: ${fmt(o.revenueToday)}`} />
        <KpiCard label="Pedidos" value={num(o.total)} sub={`Hoy: ${num(o.ordersToday)}`} />
        <KpiCard label="Ticket promedio" value={fmt(o.avgTicket)} />
        <KpiCard label="Clientes" value={num(stats.customers)} />
        <KpiCard label="Confirmados" value={num(o.confirmed)} sub={pct(o.confirmed, o.total)} />
        <KpiCard label="Pendientes" value={num(o.pending)} />
        <KpiCard label="Cancelados" value={num(o.cancelled)} />
        <KpiCard label="Carritos abandonados" value={num(stats.abandonedCarts.length)} />
      </div>

      <h3 style={styles.sectionTitle}>Embudo de conversión</h3>
      <FunnelBar steps={[
        { label: "Visitas", value: a.totalPageViews },
        { label: "Vistas producto", value: a.totalProductViews },
        { label: "Agregar al carrito", value: a.totalAddToCarts },
        { label: "Checkout", value: a.totalCheckoutStarts },
        { label: "Pedidos", value: o.total },
      ]} />

      <h3 style={styles.sectionTitle}>Actividad por hora</h3>
      <div style={styles.hourlyGrid}>
        {stats.hourly.map((v, i) => (
          <div key={i} style={styles.hourlyCol}>
            <div style={{ ...styles.hourlyBar, height: `${(v / maxHour) * 60}px`, background: v > maxHour * 0.7 ? "#e74c3c" : v > maxHour * 0.4 ? "#f39c12" : "#3498db" }} />
            <div style={styles.hourlyLabel}>{i}</div>
          </div>
        ))}
      </div>

      {stats.daily.length > 1 && <>
        <h3 style={styles.sectionTitle}>Tendencia diaria</h3>
        <DailyChart daily={stats.daily} />
      </>}
    </div>
  );
}

function FunnelBar({ steps }: { steps: { label: string; value: number }[] }) {
  const max = Math.max(...steps.map((s) => s.value), 1);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 20 }}>
      {steps.map((s, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 140, fontSize: 12, textAlign: "right", color: "#888" }}>{s.label}</div>
          <div style={{ flex: 1, background: "#1a1a2e", borderRadius: 4, height: 22, overflow: "hidden" }}>
            <div style={{ width: `${(s.value / max) * 100}%`, height: "100%", background: `hsl(${200 - i * 40}, 70%, 50%)`, borderRadius: 4, transition: "width 0.5s" }} />
          </div>
          <div style={{ width: 70, fontSize: 12, fontWeight: 600 }}>{num(s.value)}</div>
        </div>
      ))}
    </div>
  );
}

function DailyChart({ daily }: { daily: Stats["daily"] }) {
  const maxV = Math.max(...daily.map((d) => d.views), 1);
  const w = Math.max(daily.length * 24, 300);
  const h = 120;
  const points = (key: "views" | "carts" | "checkouts", color: string) => {
    const pts = daily.map((d, i) => `${(i / (daily.length - 1)) * (w - 20) + 10},${h - 10 - ((d[key] / maxV) * (h - 20))}`);
    return <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth={2} />;
  };
  return (
    <div style={{ overflowX: "auto", marginBottom: 20 }}>
      <svg width={w} height={h + 30} style={{ display: "block" }}>
        {points("views", "#3498db")}
        {points("carts", "#f39c12")}
        {points("checkouts", "#2ecc71")}
        <g style={{ fontSize: 9, fill: "#888" }}>
          {daily.filter((_, i) => i % Math.ceil(daily.length / 8) === 0).map((d, i, arr) => (
            <text key={i} x={(daily.indexOf(d) / (daily.length - 1)) * (w - 20) + 10} y={h + 20} textAnchor="middle">
              {d.day.slice(5)}
            </text>
          ))}
        </g>
      </svg>
      <div style={{ display: "flex", gap: 16, fontSize: 11, color: "#888", marginTop: 4 }}>
        <span>🔵 Visitas</span> <span>🟡 Carrito</span> <span>🟢 Checkout</span>
      </div>
    </div>
  );
}

function ProductsTab({ stats }: { stats: Stats }) {
  return (
    <div>
      <h3 style={styles.sectionTitle}>Top por ventas ($)</h3>
      <table style={styles.table}>
        <thead><tr><th style={styles.th}>#</th><th style={styles.th}>Producto</th><th style={styles.thR}>Cant.</th><th style={styles.thR}>Ingresos</th></tr></thead>
        <tbody>
          {stats.topBySales.map((p, i) => (
            <tr key={i} style={i % 2 === 0 ? styles.trEven : undefined}>
              <td style={styles.td}>{i + 1}</td>
              <td style={styles.td}>{p.title || p.slug}</td>
              <td style={styles.tdR}>{num(p.qty)}</td>
              <td style={styles.tdR}>{fmt(p.revenue)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3 style={styles.sectionTitle}>Top por cantidad</h3>
      <table style={styles.table}>
        <thead><tr><th style={styles.th}>#</th><th style={styles.th}>Producto</th><th style={styles.thR}>Cant.</th><th style={styles.thR}>Ingresos</th></tr></thead>
        <tbody>
          {stats.topByQty.map((p, i) => (
            <tr key={i} style={i % 2 === 0 ? styles.trEven : undefined}>
              <td style={styles.td}>{i + 1}</td>
              <td style={styles.td}>{p.title || p.slug}</td>
              <td style={styles.tdR}>{num(p.qty)}</td>
              <td style={styles.tdR}>{fmt(p.revenue)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {stats.categoryStats.length > 0 && <>
        <h3 style={styles.sectionTitle}>Ventas por categoría</h3>
        <table style={styles.table}>
          <thead><tr><th style={styles.th}>Categoría</th><th style={styles.thR}>Pedidos</th><th style={styles.thR}>Ingresos</th></tr></thead>
          <tbody>
            {stats.categoryStats.map((c, i) => (
              <tr key={i} style={i % 2 === 0 ? styles.trEven : undefined}>
                <td style={styles.td}>{c.category}</td>
                <td style={styles.tdR}>{num(c.orders)}</td>
                <td style={styles.tdR}>{fmt(c.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </>}
    </div>
  );
}

function AnalyticsTab({ stats }: { stats: Stats }) {
  const a = stats.analytics;
  return (
    <div>
      <div style={styles.grid4}>
        <KpiCard label="Vistas de página" value={num(a.totalPageViews)} />
        <KpiCard label="Vistas de producto" value={num(a.totalProductViews)} />
        <KpiCard label="Agregar al carrito" value={num(a.totalAddToCarts)} />
        <KpiCard label="Inicios de checkout" value={num(a.totalCheckoutStarts)} />
      </div>

      <h3 style={styles.sectionTitle}>Páginas más visitadas</h3>
      <RankTable items={a.topPages} />

      <h3 style={styles.sectionTitle}>Productos más vistos</h3>
      <RankTable items={a.topProductViews} />

      <h3 style={styles.sectionTitle}>Más agregados al carrito</h3>
      <RankTable items={a.topAddToCarts} />
    </div>
  );
}

function RankTable({ items }: { items: { slug: string; title: string; count: number }[] }) {
  if (!items.length) return <p style={{ color: "#888", fontSize: 13 }}>Sin datos aún</p>;
  const max = items[0]?.count ?? 1;
  return (
    <div style={{ marginBottom: 20 }}>
      {items.map((item, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
          <div style={{ width: 24, fontSize: 12, color: "#888", textAlign: "right" }}>{i + 1}</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13 }}>{item.title || item.slug}</div>
            <div style={{ height: 4, background: "#1a1a2e", borderRadius: 2, marginTop: 2 }}>
              <div style={{ width: `${(item.count / max) * 100}%`, height: "100%", background: "#3498db", borderRadius: 2 }} />
            </div>
          </div>
          <div style={{ width: 50, fontSize: 12, fontWeight: 600, textAlign: "right" }}>{num(item.count)}</div>
        </div>
      ))}
    </div>
  );
}

function OrdersTab({ stats }: { stats: Stats }) {
  return (
    <div>
      <h3 style={styles.sectionTitle}>Pedidos recientes</h3>
      <div style={{ overflowX: "auto" }}>
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>#</th><th style={styles.th}>Estado</th><th style={styles.th}>Cliente</th>
              <th style={styles.thR}>Items</th><th style={styles.thR}>Total</th><th style={styles.th}>Fecha</th>
            </tr>
          </thead>
          <tbody>
            {stats.recentOrders.map((o, i) => (
              <tr key={i} style={i % 2 === 0 ? styles.trEven : undefined}>
                <td style={styles.td}>{o.orderNumber}</td>
                <td style={styles.td}>{STATUS_LABELS[o.status] ?? o.status}</td>
                <td style={styles.td}>{o.customerName}</td>
                <td style={styles.tdR}>{o.itemCount}</td>
                <td style={styles.tdR}>{fmt(o.total)}</td>
                <td style={styles.td}>{new Date(o.createdAt).toLocaleDateString("es-MX")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {stats.abandonedCarts.length > 0 && <>
        <h3 style={styles.sectionTitle}>Carritos abandonados ({stats.abandonedCarts.length})</h3>
        <div style={{ overflowX: "auto" }}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>#</th><th style={styles.th}>Cliente</th>
                <th style={styles.thR}>Items</th><th style={styles.thR}>Total</th><th style={styles.th}>Hace</th>
              </tr>
            </thead>
            <tbody>
              {stats.abandonedCarts.map((c, i) => (
                <tr key={i} style={i % 2 === 0 ? styles.trEven : undefined}>
                  <td style={styles.td}>{c.orderNumber}</td>
                  <td style={styles.td}>{c.customerName || c.customerEmail}</td>
                  <td style={styles.tdR}>{c.itemCount}</td>
                  <td style={styles.tdR}>{fmt(c.total)}</td>
                  <td style={styles.td}>{formatAge(c.age)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>}
    </div>
  );
}

function BotTab({ stats }: { stats: Stats }) {
  const c = stats.chat;
  const searches = c?.searches ?? [];
  const hourly = c?.hourly ?? [];
  const maxHour = Math.max(...hourly, 1);
  const searchTable = (rows: typeof searches, empty: string) => rows.length ? (
    <table style={styles.table}>
      <thead><tr><th style={styles.th}>#</th><th style={styles.th}>Búsqueda</th><th style={styles.thR}>Veces</th><th style={styles.thR}>Usuarios</th></tr></thead>
      <tbody>
        {rows.slice(0, 15).map((r, i) => (
          <tr key={i} style={i % 2 === 0 ? styles.trEven : undefined}>
            <td style={styles.td}>{i + 1}</td>
            <td style={styles.td}>{r.title}</td>
            <td style={styles.tdR}>{num(r.count)}</td>
            <td style={styles.tdR}>{num(r.users)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  ) : <p style={{ color: "#888", fontSize: 13 }}>{empty}</p>;

  return (
    <div>
      <p style={{ color: "#888", fontSize: 12 }}>Un usuario es una visita; no cuenta a quien usa «No rastrear».</p>
      <div style={styles.grid4}>
        {chatKpis(c).map(([label, value]) => <KpiCard key={label} label={label} value={value} />)}
      </div>

      <h3 style={styles.sectionTitle}>Lo que más buscan</h3>
      {searchTable(searches, "Sin búsquedas aún")}

      <h3 style={styles.sectionTitle}>Buscan y no encuentran</h3>
      {searchTable(searches.filter((r) => r.results === 0), "Nada sin resultados")}

      <h3 style={styles.sectionTitle}>Productos abiertos desde el chat</h3>
      <RankTable items={c?.products ?? []} />

      <h3 style={styles.sectionTitle}>A qué hora preguntan</h3>
      <div style={styles.hourlyGrid}>
        {hourly.map((v, i) => (
          <div key={i} style={styles.hourlyCol} title={`${HOUR_LABELS[i]} · ${v}`}>
            <div style={{ ...styles.hourlyBar, height: `${(v / maxHour) * 60}px`, background: "#3498db" }} />
            <div style={styles.hourlyLabel}>{i}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function formatAge(iso: string) {
  if (!iso) return "—";
  const secs = parseDuration(iso);
  if (secs < 3600) return `${Math.round(secs / 60)}m`;
  if (secs < 86400) return `${Math.round(secs / 3600)}h`;
  return `${Math.round(secs / 86400)}d`;
}

function parseDuration(s: string): number {
  const m = s.match(/PT?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?/i);
  if (!m) return 0;
  return (parseInt(m[1] ?? "0") * 3600) + (parseInt(m[2] ?? "0") * 60) + parseFloat(m[3] ?? "0");
}

const styles: Record<string, React.CSSProperties> = {
  container: { padding: 20, maxWidth: 1100, margin: "0 auto", fontFamily: "-apple-system, BlinkMacSystemFont, sans-serif", color: "#e0e0e0" },
  center: { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: 300 },
  loading: { color: "#888", fontSize: 16 },
  error: { color: "#e74c3c", fontSize: 14 },
  header: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 10 },
  title: { margin: 0, fontSize: 22, fontWeight: 700 },
  controls: { display: "flex", gap: 6 },
  btn: { padding: "6px 12px", border: "1px solid #333", borderRadius: 6, background: "#1a1a2e", color: "#ccc", cursor: "pointer", fontSize: 13 },
  btnActive: { background: "#3498db", color: "#fff", borderColor: "#3498db" },
  tabs: { display: "flex", gap: 4, marginBottom: 20, borderBottom: "1px solid #333", paddingBottom: 8 },
  tab: { padding: "8px 16px", border: "none", borderRadius: "6px 6px 0 0", background: "transparent", color: "#888", cursor: "pointer", fontSize: 13 },
  tabActive: { background: "#1a1a2e", color: "#fff", fontWeight: 600 },
  grid4: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 12, marginBottom: 20 },
  kpi: { background: "#1a1a2e", borderRadius: 8, padding: "14px 16px" },
  kpiLabel: { fontSize: 11, color: "#888", textTransform: "uppercase" as const, letterSpacing: 0.5 },
  kpiValue: { fontSize: 22, fontWeight: 700, marginTop: 4 },
  kpiSub: { fontSize: 12, color: "#888", marginTop: 2 },
  sectionTitle: { fontSize: 15, fontWeight: 600, margin: "24px 0 12px", borderBottom: "1px solid #333", paddingBottom: 6 },
  table: { width: "100%", borderCollapse: "collapse" as const, fontSize: 13, marginBottom: 16 },
  th: { textAlign: "left" as const, padding: "8px 10px", borderBottom: "1px solid #333", color: "#888", fontWeight: 500, fontSize: 11, textTransform: "uppercase" as const },
  thR: { textAlign: "right" as const, padding: "8px 10px", borderBottom: "1px solid #333", color: "#888", fontWeight: 500, fontSize: 11, textTransform: "uppercase" as const },
  td: { padding: "7px 10px", borderBottom: "1px solid #1a1a2e" },
  tdR: { padding: "7px 10px", borderBottom: "1px solid #1a1a2e", textAlign: "right" as const },
  trEven: { background: "rgba(255,255,255,0.02)" },
  hourlyGrid: { display: "flex", gap: 2, alignItems: "flex-end", height: 80, marginBottom: 20 },
  hourlyCol: { flex: 1, display: "flex", flexDirection: "column" as const, alignItems: "center" },
  hourlyBar: { width: "100%", minWidth: 8, borderRadius: "3px 3px 0 0", transition: "height 0.3s" },
  hourlyLabel: { fontSize: 9, color: "#888", marginTop: 2 },
};
