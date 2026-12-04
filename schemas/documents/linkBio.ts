import { defineType, defineField } from "sanity";

export const linkBio = defineType({
  name: "linkBio",
  title: "Link in Bio",
  type: "document",
  icon: () => "🔗",
  fields: [
    defineField({
      name: "name",
      title: "Nombre / Empresa",
      type: "string",
      validation: (r) => r.required(),
    }),
    defineField({
      name: "tagline",
      title: "Descripción corta",
      type: "text",
      rows: 2,
    }),
    defineField({
      name: "avatar",
      title: "Foto de perfil",
      type: "image",
      options: { hotspot: true },
    }),
    defineField({
      name: "links",
      title: "Enlaces",
      type: "array",
      of: [
        {
          type: "object",
          fields: [
            defineField({ name: "label", title: "Texto del botón", type: "string" }),
            defineField({ name: "url", title: "URL", type: "url" }),
            defineField({
              name: "icon",
              title: "Icono",
              type: "string",
              options: {
                list: [
                  { title: "Ninguno", value: "none" },
                  { title: "Web", value: "web" },
                  { title: "WhatsApp", value: "whatsapp" },
                  { title: "Instagram", value: "instagram" },
                  { title: "Facebook", value: "facebook" },
                  { title: "TikTok", value: "tiktok" },
                  { title: "YouTube", value: "youtube" },
                  { title: "LinkedIn", value: "linkedin" },
                  { title: "Teléfono", value: "phone" },
                  { title: "Email", value: "email" },
                  { title: "Tienda", value: "shop" },
                  { title: "Ubicación", value: "location" },
                ],
              },
            }),
          ],
          preview: {
            select: { title: "label", subtitle: "url" },
          },
        },
      ],
    }),
    defineField({
      name: "phone",
      title: "Teléfono",
      type: "string",
    }),
    defineField({
      name: "email",
      title: "Correo electrónico",
      type: "string",
    }),
    defineField({
      name: "social",
      title: "Redes sociales",
      type: "object",
      fields: [
        defineField({ name: "instagram", title: "Instagram", type: "url" }),
        defineField({ name: "facebook", title: "Facebook", type: "url" }),
        defineField({ name: "tiktok", title: "TikTok", type: "url" }),
        defineField({ name: "youtube", title: "YouTube", type: "url" }),
        defineField({ name: "whatsapp", title: "WhatsApp (URL completa)", type: "url" }),
        defineField({ name: "linkedin", title: "LinkedIn", type: "url" }),
      ],
    }),
    defineField({
      name: "bgColor",
      title: "Color de fondo",
      type: "string",
      description: "Ej: #000000, o un gradiente CSS",
    }),
    defineField({
      name: "accentColor",
      title: "Color de acento",
      type: "string",
      description: "Color de los botones. Ej: #FFD700",
    }),
  ],
});
