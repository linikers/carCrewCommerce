import type { NextConfig } from "next";
import withSerwistInit from "@serwist/next";

/**
 * CSP em Report-Only (SEC-11): o Next usa script inline e o site carrega
 * GA4 + widget do Cloudinary + MUI — bloquear antes de olhar o console em
 * produção quebraria a loja. Esta política só reporta violações; depois de
 * conferir o console em produção (home, produto, checkout, admin) é que se
 * troca para `Content-Security-Policy`.
 */
const CSP_REPORT_ONLY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://upload-widget.cloudinary.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://res.cloudinary.com https://http2.mlstatic.com https://*.google-analytics.com https://www.googletagmanager.com https://upload-widget.cloudinary.com",
  "font-src 'self' data:",
  "connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://api.cloudinary.com https://res.cloudinary.com https://upload.cloudinary.com https://upload-widget.cloudinary.com",
  "frame-src 'self' https://upload-widget.cloudinary.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "media-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/** @type {import('next').NextConfig} */
const nextConfig: NextConfig = {
  // Configuração vazia do Turbopack - necessária porque Serwist adiciona
  // config webpack, e Next.js 16 exige config explícita do Turbopack
  turbopack: {},
  // CORS headers for API routes (Mercado Livre integration)
  async headers() {
    return [
      // SEGURANÇA (SEC-11): hardening para todas as rotas (site, admin, API).
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
          { key: "Content-Security-Policy-Report-Only", value: CSP_REPORT_ONLY },
        ],
      },
      // CORS: era "*" em /api/:path*, incluindo /api/admin — qualquer site
      // podia chamar o admin a partir do navegador de um funcionário logado.
      // Webhook do Mercado Livre é server-to-server e não usa CORS.
      // Libera apenas as origens declaradas em CORS_ALLOWED_ORIGINS.
      ...(process.env.CORS_ALLOWED_ORIGINS
        ? [{
            source: "/api/:path*",
            headers: [
              { key: "Access-Control-Allow-Origin", value: process.env.CORS_ALLOWED_ORIGINS },
              { key: "Vary", value: "Origin" },
              { key: "Access-Control-Allow-Methods", value: "GET, POST, PUT, DELETE, OPTIONS" },
              { key: "Access-Control-Allow-Headers", value: "Content-Type, Authorization" },
            ],
          }]
        : []),
      // Cache headers for favicon assets (1 year)
      {
        source: "/favicon/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      // Cache headers for banners (1 day - podem mudar)
      {
        source: "/banners/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400" },
        ],
      },
      // Cache headers for static images (1 year)
      {
        source: "/:all(og-image|logo|carcrewgarage)\\.(jpg|jpeg|png|svg)",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/manifest.json",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400" },
        ],
      },
    ];  
  },
  // Cloudinary como image provider
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [480, 640, 768, 1024, 1280, 1536],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 300],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: `/${process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || "drvnlgib2"}/**`,
      },
      // Fotos vindas do catálogo do Mercado Livre (importação do catálogo do
      // seller). Sem isso o next/image devolve 400 e o card fica em branco.
      {
        protocol: "https",
        hostname: "http2.mlstatic.com",
        pathname: "/**",
      },
      {
        protocol: "http",
        hostname: "http2.mlstatic.com",
        pathname: "/**",
      },
    ],
  },
};

const serwistConfig = {
  swSrc: "src/sw.ts",
  swDest: "public/sw.js",
  // Precaching de assets estáticos
  globPatterns: ["**/*.{js,css,html,json,ico,png,svg,jpg,jpeg,webp,avif}"],
  globIgnores: ["/admin/**", "/api/**", "/sw.js"],
};

export default withSerwistInit(serwistConfig)(nextConfig);
