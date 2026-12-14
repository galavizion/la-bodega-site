// Demo local: npm run demo
// Levanta el sitio en esta computadora SIN poder escribir en producción:
// no guarda pedidos, no manda correos ni avisos, no cobra y no registra visitas.
// El catálogo se lee de Sanity y el chat sí usa la llave real de OpenAI.
import { spawn } from "node:child_process";

const BLOQUEADAS = [
  "SANITY_WRITE_TOKEN",
  "RESEND_API_KEY",
  "TELEGRAM_BOT_TOKEN",
  "MP_ACCESS_TOKEN",
  "MP_ACCESS_TOKEN_TEST",
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
];

// Una variable presente (aunque vacía) tiene prioridad sobre la del archivo .env.
const env = { ...process.env };
for (const name of BLOQUEADAS) env[name] = "";

const extra = process.argv.slice(2).join(" ");
spawn(`npx astro dev ${extra}`, { stdio: "inherit", shell: true, env })
  .on("exit", (code) => process.exit(code ?? 0));
