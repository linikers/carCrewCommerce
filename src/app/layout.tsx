import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import localFont from "next/font/local";
import MuiProvider from "@/lib/MuiProvider";
import { CartProvider } from "@/lib/CartContext";
import AuthProvider from "@/lib/AuthProvider";
import { EmpresaProvider } from "@/components/EmpresaProvider";
import { lerContatoEmpresaCache } from "@/lib/empresa";
import "./globals.css";
import Script from "next/script";

// Fontes servidas pelo próprio projeto — sem `next/font/google` no build.
//
// O build da Vercel falhava em `next/font/google` ("queries have exactly one
// entry") ao buscar a Orbitron: o download da fonte acontece durante o build e
// é a única dependência de rede dele. Com o arquivo no repo, o build é
// determinístico — e mais rápido.
const orbitron = localFont({
  src: "./fonts/orbitron-latin.woff2",
  variable: "--font-orbitron",
  // variável: um arquivo cobre 400–900
  weight: "400 900",
  display: "swap",
  fallback: ["Orbitron", "system-ui", "sans-serif"],
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://carcrew.com.br";
const storeDescription =
  "Loja e oficina de suspensão automotiva custom em Maringá: bolsas de ar, compressores, molas, calços e peças. Entrega para todo o Brasil.";

/**
 * Nome, marca e imagem vêm de "Minha empresa": trocar o nome fantasia no
 * painel muda o título das abas e o resultado do Google, sem deploy.
 */
export async function generateMetadata(): Promise<Metadata> {
  const contato = await lerContatoEmpresaCache();
  const storeName = contato.nome;

  return {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${storeName} - Custom - Suspensões - Peças Automotivas`,
    template: `%s | ${storeName}`,
  },
  description: storeDescription,
  alternates: {
    canonical: "/",
  },
  keywords: [
    "car crew garage",
    "oficina suspensão Maringá",
    "suspensão automotiva custom",
    "veículos rebaixados",
    "rebaixados Maringá",
    "amortecedores",
    "peças de suspensão",
    "calço antirruído",
    "ponta de eixo",
    "bolsa de ar",
    "suspensão a ar",
    "suspensão fixa",
    "suspensão rosca",
    "coilover",
    "air lift",
    "customização automotiva",
    "nivelamento veicular",
    "peças suspensão Maringá",
    "oficina suspensão Maringá",
    "molas automotivas",
    "peças suspensão atacado",
    "car crew garage Maringá",
  ],
  authors: [{ name: storeName }],
  manifest: "/manifest.json",
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: storeName,
    title: `${storeName} - Custom - Suspensões - Peças Automotivas`,
    description: storeDescription,
    url: siteUrl,
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "Car Crew Garage - Suspensão Automotiva Custom em Maringá",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${storeName} - Custom - Suspensões - Peças Automotivas`,
    description: storeDescription,
    images: ["/og-image.jpg"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  category: "vehicles",
  other: {
    "geo.region": "BR-PR",
    "geo.placename": "Maringá",
    "geo.position": "-23.4205; -51.9331",
    ICBM: "-23.4205, -51.9331",
  },
  icons: {
    icon: [
      { url: "/favicon/favicon.ico", sizes: "any" },
      { url: "/favicon/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon/favicon-32x32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [
      { url: "/favicon/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#E65100",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const contato = await lerContatoEmpresaCache();

  return (
    <html
      lang="pt-BR"
      className={`${GeistSans.variable} ${GeistMono.variable} ${orbitron.variable}`}
    >
      <body>
        <EmpresaProvider valor={contato}>
          <AuthProvider>
            <MuiProvider>
              <CartProvider>{children}</CartProvider>
            </MuiProvider>
          </AuthProvider>
        </EmpresaProvider>

        {/* Structured Data — LocalBusiness */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "WebSite",
                  "@id": `${siteUrl}/#website`,
                  name: contato.nome,
                  url: siteUrl,
                  inLanguage: "pt-BR",
                  publisher: { "@id": `${siteUrl}/#store` },
                },
                {
              "@type": "Store",
              "@id": `${siteUrl}/#store`,
              name: contato.nome,
              image: `${siteUrl}/og-image.jpg`,
              url: siteUrl,
              telephone: contato.telefoneFormatado,
              ...(contato.cnpj ? { taxID: contato.cnpj } : {}),
              address: {
                "@type": "PostalAddress",
                streetAddress: contato.endereco ?? undefined,
                addressLocality: contato.cidade,
                addressRegion: contato.uf,
                postalCode: contato.cep ?? undefined,
                addressCountry: "BR",
              },
              openingHoursSpecification: [
                { "@type": "OpeningHoursSpecification", dayOfWeek: "Monday", opens: "08:00", closes: "18:00" },
                { "@type": "OpeningHoursSpecification", dayOfWeek: "Tuesday", opens: "08:00", closes: "18:00" },
                { "@type": "OpeningHoursSpecification", dayOfWeek: "Wednesday", opens: "08:00", closes: "18:00" },
                { "@type": "OpeningHoursSpecification", dayOfWeek: "Thursday", opens: "08:00", closes: "18:00" },
                { "@type": "OpeningHoursSpecification", dayOfWeek: "Friday", opens: "08:00", closes: "18:00" },
                { "@type": "OpeningHoursSpecification", dayOfWeek: "Saturday", opens: "09:00", closes: "11:00" },
              ],
              sameAs: [contato.instagram, contato.facebook].filter(
                (link): link is string => Boolean(link)
              ),
                },
              ],
            }),
          }}
        />

        {/* Google tag (gtag.js) */}
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-6YMBYX21SF"
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-6YMBYX21SF');
          `}
        </Script>

        {/* Cloudinary Upload Widget */}
        <script
          src="https://upload-widget.cloudinary.com/global/all.js"
          async
        />
      </body>
    </html>
  );
}
