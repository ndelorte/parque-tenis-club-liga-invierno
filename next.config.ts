import type { NextConfig } from "next";

// Host exacto del proyecto Supabase (SEC-09): el optimizador de imágenes solo
// procesa imágenes de nuestros buckets y no de cualquier *.supabase.co. Sin
// NEXT_PUBLIC_SUPABASE_URL (un build sin variables) queda el comodín de antes.
function supabaseHostFromEnv(): string {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname;
  } catch {
    return "*.supabase.co";
  }
}
const supabaseHost = supabaseHostFromEnv();

const isDev = process.env.NODE_ENV === "development";

// SEC-03: headers de seguridad. La CSP va en Report-Only (no bloquea nada): sin
// nonces Next inyecta scripts y estilos inline, así que 'unsafe-inline' queda
// hasta que se decida pasar a nonces (ver docs de Next, guía de CSP). Sin un
// `report-uri` el navegador solo registra las violaciones en su consola:
// revisarlas ahí antes de pasar a `Content-Security-Policy`.
const cspReportOnly = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' blob: data: https://${supabaseHost}`,
  "font-src 'self' data:",
  `connect-src 'self' https://${supabaseHost}${isDev ? " ws://localhost:*" : ""}`,
  "frame-src https://www.google.com", // mapa de components/home/visit-club.tsx
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Content-Security-Policy-Report-Only", value: cspReportOnly },
];

const nextConfig: NextConfig = {
  // Sin el header `x-powered-by: Next.js`.
  poweredByHeader: false,
  experimental: {
    // Las fotos de premiación y los sponsors suben por server action y el
    // límite por defecto es 1 MB. Vercel corta el body de una función en
    // 4,5 MB (según su documentación): por eso 4 MB. El máximo por imagen
    // (MAX_IMAGE_BYTES, lib/uploads/imageUpload.ts) es menor, para dejar margen
    // al multipart, y el panel manda una imagen por pedido. Si se cambia este
    // valor, cambiar SERVER_ACTION_BODY_LIMIT_BYTES.
    serverActions: { bodySizeLimit: "4mb" },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: supabaseHost,
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async redirects() {
    return [
      // PDF del reglamento anterior (exportado de Word): pudo haberse compartido
      // por WhatsApp/Instagram, así que redirige al reglamento vigente.
      {
        source: "/REGLAMENTO LIGA DE VERANO_INVIERNO.docx.pdf",
        destination: "/reglamento-liga.pdf",
        permanent: true,
      },
      {
        source: "/REGLAMENTO%20LIGA%20DE%20VERANO_INVIERNO.docx.pdf",
        destination: "/reglamento-liga.pdf",
        permanent: true,
      },
      {
        source: "/liga-invierno",
        destination: "/ligas-invierno-verano",
        permanent: true,
      },
      {
        source: "/liga-invierno/:path*",
        destination: "/ligas-invierno-verano/:path*",
        permanent: true,
      },
      {
        source: "/mid-master",
        destination: "/circuito-del-parque/especiales/mid-master-2026",
        permanent: true,
      },
      // El mixto del Mid Master 2026 se renombró a Doble Mixto Intermedia
      // (2026-11-05): los links viejos con el slug anterior siguen andando.
      {
        source: "/mid-master/categorias/doble-mixto-segunda",
        destination: "/circuito-del-parque/especiales/mid-master-2026/categorias/doble-mixto-intermedia",
        permanent: true,
      },
      {
        source: "/circuito-del-parque/especiales/mid-master-2026/categorias/doble-mixto-segunda",
        destination: "/circuito-del-parque/especiales/mid-master-2026/categorias/doble-mixto-intermedia",
        permanent: true,
      },
      {
        source: "/panel-circuito/categorias/doble-mixto-segunda",
        destination: "/panel-circuito/categorias/doble-mixto-intermedia",
        permanent: true,
      },
      {
        source: "/mid-master/categorias/:slug",
        destination: "/circuito-del-parque/especiales/mid-master-2026/categorias/:slug",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
