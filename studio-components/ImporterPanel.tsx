import React from "react";

export function ImporterPanel() {
  return React.createElement(
    "div",
    {
      style: {
        display: "flex",
        flexDirection: "column" as const,
        alignItems: "center",
        justifyContent: "center",
        height: "100%",
        gap: "16px",
        padding: "40px",
        textAlign: "center" as const,
      },
    },
    React.createElement("div", { style: { fontSize: "48px" } }, "📥"),
    React.createElement("h2", { style: { margin: 0, fontSize: "20px" } }, "Importar productos desde Excel"),
    React.createElement(
      "p",
      { style: { margin: 0, opacity: 0.6, maxWidth: "400px", lineHeight: 1.6 } },
      "Carga un archivo ",
      React.createElement("strong", null, ".xlsx / .xls / .csv"),
      " para crear o actualizar productos en Sanity."
    ),
    React.createElement(
      "div",
      { style: { display: "flex", gap: "12px", flexWrap: "wrap" as const, justifyContent: "center" } },
      React.createElement(
        "a",
        {
          href: "/admin/importar",
          target: "_blank",
          rel: "noopener noreferrer",
          style: {
            display: "inline-flex", alignItems: "center", gap: "8px",
            padding: "12px 24px", borderRadius: "8px", background: "#4275ff",
            color: "#fff", textDecoration: "none", fontWeight: 700, fontSize: "15px",
          },
        },
        "📥 Importar Excel"
      ),
      React.createElement(
        "a",
        {
          href: "/admin/importar-medidas",
          target: "_blank",
          rel: "noopener noreferrer",
          style: {
            display: "inline-flex", alignItems: "center", gap: "8px",
            padding: "12px 24px", borderRadius: "8px", background: "#0891b2",
            color: "#fff", textDecoration: "none", fontWeight: 700, fontSize: "15px",
          },
        },
        "📏 Importar medidas"
      ),
      React.createElement(
        "a",
        {
          href: "/api/export-products",
          target: "_blank",
          rel: "noopener noreferrer",
          style: {
            display: "inline-flex", alignItems: "center", gap: "8px",
            padding: "12px 24px", borderRadius: "8px",
            background: "#16a34a",
            color: "#fff", textDecoration: "none", fontWeight: 700, fontSize: "15px",
          },
        },
        "📤 Exportar CSV"
      ),
      React.createElement(
        "a",
        {
          href: "/api/export-price-list",
          target: "_blank",
          rel: "noopener noreferrer",
          style: {
            display: "inline-flex", alignItems: "center", gap: "8px",
            padding: "12px 24px", borderRadius: "8px",
            background: "#ca8a04",
            color: "#fff", textDecoration: "none", fontWeight: 700, fontSize: "15px",
          },
        },
        "💰 Lista de precios (Excel)"
      ),
      React.createElement(
        "a",
        {
          href: "/admin/export-especial",
          target: "_blank",
          rel: "noopener noreferrer",
          style: {
            display: "inline-flex", alignItems: "center", gap: "8px",
            padding: "12px 24px", borderRadius: "8px",
            background: "#7c3aed",
            color: "#fff", textDecoration: "none", fontWeight: 700, fontSize: "15px",
          },
        },
        "⭐ Export especial"
      ),
      React.createElement(
        "a",
        {
          href: "/admin/productos",
          target: "_blank",
          rel: "noopener noreferrer",
          style: {
            display: "inline-flex", alignItems: "center", gap: "8px",
            padding: "12px 24px", borderRadius: "8px",
            background: "rgba(255,255,255,.1)", border: "1px solid rgba(255,255,255,.2)",
            color: "#fff", textDecoration: "none", fontWeight: 700, fontSize: "15px",
          },
        },
        "🗂 Gestionar / Eliminar"
      )
    )
  );
}
