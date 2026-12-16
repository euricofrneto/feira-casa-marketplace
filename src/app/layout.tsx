import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { getCurrentLocale, getDictionary } from "@/lib/i18n/server";
import { I18nProvider } from "@/lib/i18n/client";
import { CartProvider } from "@/context/CartContext";
import BottomNav from "@/components/BottomNav";
import BottomNavSpacer from "@/components/BottomNavSpacer";
import SupabaseSessionSync from "@/components/SupabaseSessionSync";
import AnalyticsScripts from "@/components/AnalyticsScripts";
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { getPublicSeoConfig } from "@/lib/seo-config";

// Plus Jakarta Sans is a variable font — no weight needed.
// Be Vietnam Pro is NOT variable (requires explicit weights), so we load it
// via a plain <link> tag below to avoid Turbopack's single-query restriction.
const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
});

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://feira.casa';

export async function generateMetadata(): Promise<Metadata> {
  const seo = await getPublicSeoConfig();
  const ogImage = seo.og_image_url || `${APP_URL}/og-image.jpg`;
  const siteName = seo.site_name || 'Feira.Casa';

  return {
    title: { default: seo.meta_title, template: `%s | ${siteName}` },
    description: seo.meta_description,
    metadataBase: new URL(APP_URL),
    ...(seo.search_console_verification && {
      verification: { google: seo.search_console_verification },
    }),
    openGraph: {
      siteName,
      type: 'website',
      locale: 'pt_BR',
      url: APP_URL,
      title: seo.meta_title,
      description: seo.meta_description,
      images: [{ url: ogImage, width: 1200, height: 630, alt: siteName }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${siteName} — Feira Livre Digital`,
      description: seo.meta_description,
      images: [ogImage],
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getCurrentLocale();
  const dictionary = await getDictionary(locale);

  // Lidas em runtime do servidor (não são NEXT_PUBLIC_, logo não ficam gravadas
  // no bundle). Injetadas no window para o Supabase client-side usar em vez do
  // valor baked na build — isso permite trocar URL/key no Portainer sem rebuild.
  const runtimeSupabaseUrl = process.env.SUPABASE_URL || '';
  const runtimeSupabaseAnonKey = process.env.SUPABASE_ANON_KEY || '';

  return (
    <html lang={locale} className={plusJakartaSans.variable} suppressHydrationWarning>
      <head>
        {(runtimeSupabaseUrl || runtimeSupabaseAnonKey) && (
          <script
            dangerouslySetInnerHTML={{
              __html: `window.__FEIRA_CONFIG__=${JSON.stringify({ supabaseUrl: runtimeSupabaseUrl, supabaseAnonKey: runtimeSupabaseAnonKey })}`,
            }}
          />
        )}
        <link rel="icon" href="/api/assets/favicon" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap" rel="stylesheet" />
      </head>
      <body style={{
        fontFamily: "\"Be Vietnam Pro\", sans-serif",
      }}>
        {/* GTM noscript fallback — inserido via componente no <head> pelo AnalyticsScripts */}
        <noscript>
          <iframe
            src="about:blank"
            height="0"
            width="0"
            style={{ display: 'none', visibility: 'hidden' }}
            title="gtm-noscript"
          />
        </noscript>
        <I18nProvider initialLocale={locale} initialDictionary={dictionary}>
          <CartProvider>
            <SupabaseSessionSync />
            <AnalyticsScripts />
            {children}
            <BottomNavSpacer />
            <BottomNav />
          </CartProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
