import { defineField, defineType } from "sanity";

export const sectionCategoryModules = defineType({
  name: "sectionCategoryModules",
  title: "Catálogo por categorías (módulos)",
  type: "object",
  description:
    "Muestra un módulo (carrusel) por cada categoría. Si la visita llega con ?cat=slug o con un utm_campaign que coincida, solo muestra esa categoría y sus subcategorías.",
  fields: [
    defineField({ name: "title", title: "Título (opcional)", type: "string" }),
    defineField({ name: "subtitle", title: "Subtítulo (opcional)", type: "string" }),
    defineField({
      name: "onlyCategories",
      title: "Limitar a estas categorías (opcional)",
      description: "Vacío = todas las categorías. Si eliges una categoría padre se incluyen sus subcategorías.",
      type: "array",
      of: [{ type: "reference", to: [{ type: "productCategory" }], options: { disableNew: true } }],
    }),
    defineField({
      name: "productsPerModule",
      title: "Productos por módulo (máx. 10)",
      type: "number",
      initialValue: 10,
      validation: (Rule) => Rule.min(1).max(10),
    }),
    defineField({
      name: "useUtmFallback",
      title: "Si no viene ?cat=, intentar con utm_campaign / utm_content",
      type: "boolean",
      initialValue: true,
    }),
    defineField({
      name: "bgColor",
      title: "Color de fondo",
      type: "string",
      options: {
        list: [
          { title: "Transparente (default)", value: "none" },
          { title: "Negro", value: "#000000" },
          { title: "Blanco", value: "#ffffff" },
          { title: "Amarillo", value: "#FFD700" },
        ],
        layout: "radio",
      },
      initialValue: "none",
    }),
    defineField({
      name: "settings",
      title: "Configuración",
      type: "object",
      fields: [{ name: "sectionId", title: "ID de sección (anchor)", type: "string" }],
    }),
  ],
  preview: {
    select: { title: "title" },
    prepare: ({ title }) => ({ title: title || "Catálogo por categorías", subtitle: "Módulos por categoría" }),
  },
});
