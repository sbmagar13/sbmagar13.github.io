import type { Metadata, Viewport } from "next";
import Script from "next/script";
import VimSurf from "@/components/VimSurf/VimSurf";
import Fun from "@/components/Fun/Fun";
import Palette from "@/components/Palette/Palette";
import SunTheme from "@/components/Site/SunTheme";
import { ViewTransitions } from "@/components/Site/transitions";
import Spotlight from "@/components/Site/Spotlight";
import Reveal from "@/components/Site/Reveal";
import Cursor from "@/components/Site/Cursor";
import Anchor from "@/components/Site/Anchor";
import Vitals from "@/components/Site/Vitals";
import Press from "@/components/Site/Press";
import Offline from "@/components/Site/Offline";
import Pull from "@/components/Me/Pull";
import DrillWatch from "@/components/Drill/DrillWatch";
import DrillHud from "@/components/Drill/DrillHud";
import Magnet from "@/components/Site/Magnet";
import Cascade from "@/components/Site/Cascade";
import Trail from "@/components/Site/Trail";
import Tour from "@/components/Site/Tour";
import { Archivo, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

// Archivo carries the whole site: wide for the headline, normal for text,
// narrow for map labels. One family, three voices, via the width axis.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
  display: "swap",
});

// IBM Plex Mono is reserved for measured values and code.
const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

const SITE_URL = "https://sagarbudhathoki.com";

// First guess at the theme before paint, from the local hour, so there is no
// flash. The atlas refines it from the actual sun altitude once it knows
// roughly where the visitor is; a manual toggle (localStorage) wins over both.
const THEME_BOOT = `(function(){var d=document.documentElement;try{var t=localStorage.getItem('sb-theme');if(t!=='day'&&t!=='night'){var h=new Date().getHours();t=(h>=7&&h<18)?'day':'night'}d.setAttribute('data-theme',t)}catch(e){d.setAttribute('data-theme','night')}})();`;

// JSON-LD identity graph, rendered once in the root layout so every
// page carries it. The Person node has a stable @id that other pages
// (e.g. /work's ProfilePage) reference instead of redeclaring it.
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Person",
      "@id": `${SITE_URL}/#person`,
      name: "Sagar Budhathoki",
      alternateName: ["sbmagar13", "Sagar Budhathoki Magar"],
      jobTitle: "Senior DevOps / SRE Engineer",
      url: SITE_URL,
      image: `${SITE_URL}/og-card.png`,
      email: "mailto:sagar@sagarbudhathoki.com",
      address: {
        "@type": "PostalAddress",
        addressLocality: "Kathmandu",
        addressCountry: "NP",
      },
      sameAs: [
        "https://github.com/sbmagar13",
        "https://linkedin.com/in/sbmagar13",
        "https://blog.budhathokisagar.com.np",
        "https://stackoverflow.com/users/10819100",
        "https://twitter.com/s_agarm_agar",
      ],
      knowsAbout: [
        "DevOps",
        "Site Reliability Engineering",
        "Kubernetes",
        "Terraform",
        "AWS",
        "Python",
        "AI agents",
      ],
    },
    {
      "@type": "WebSite",
      name: "Sagar Budhathoki",
      alternateName: "sagar.sh",
      url: SITE_URL,
    },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Sagar Budhathoki | Senior DevOps / SRE Engineer",
    template: "%s | Sagar Budhathoki",
  },
  description:
    "Sagar Budhathoki, Senior DevOps / SRE engineer in Kathmandu. Only platform engineer on a European multi-tenant SaaS on AWS across three regions: Kubernetes, Terraform, CI/CD, observability, and AI agents for ops.",
  keywords: [
    "Sagar Budhathoki",
    "DevOps engineer",
    "Kubernetes",
    "Terraform",
    "CI/CD",
    "platform engineering",
    "site reliability",
    "portfolio",
    "Sagar Budhathoki Nepal",
    "sbmagar13",
    "SRE engineer Nepal",
    "AI agents DevOps",
  ],
  authors: [{ name: "Sagar Budhathoki", url: SITE_URL }],
  creator: "Sagar Budhathoki",
  alternates: {
    canonical: SITE_URL,
    types: {
      "application/rss+xml": [{ url: "/feed.xml", title: "Sagar Budhathoki, Blog" }],
    },
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: SITE_URL,
    siteName: "Sagar Budhathoki",
    title: "Sagar Budhathoki | Senior DevOps / SRE Engineer",
    description:
      "Keeps a European SaaS running on AWS from Kathmandu. The home page is a working model of that platform. Go on, break it.",
    images: [{ url: "/og-card.png", width: 1200, height: 630, alt: "Sagar Budhathoki, Senior DevOps / SRE Engineer" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Sagar Budhathoki | Senior DevOps / SRE Engineer",
    description:
      "Keeps a European SaaS running on AWS from Kathmandu. The home page is a working model of that platform. Go on, break it.",
    images: ["/og-card.png"],
  },
  robots: { index: true, follow: true },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon_logo.ico", sizes: "32x32" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/favicon.png", type: "image/png", sizes: "512x512" },
    ],
    apple: "/apple-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  // Let the page run under the notch; the chrome pads itself with the
  // safe-area insets.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F4F2ED" },
    { media: "(prefers-color-scheme: dark)", color: "#1B1A18" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body
        suppressHydrationWarning
        className={`${archivo.variable} ${plexMono.variable} antialiased`}
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
        />
        <ViewTransitions>
          {children}
          <SunTheme />
          <VimSurf />
          <Fun />
          <Palette />
          <Spotlight />
          <Reveal />
          <Cursor />
          <Anchor />
          <Offline />
          <Vitals />
          <Press />
          <Pull />
          <DrillWatch />
          <DrillHud />
          <Magnet />
          <Cascade />
          <Trail />
          <Tour />
        </ViewTransitions>
        <div className="grain" aria-hidden="true" />
        {/* Privacy-light page counter (GoatCounter: no cookies, no PII).
            Register the code 'sbmagar13' at goatcounter.com to activate;
            until then the beacon 404s harmlessly. */}
        <Script
          data-goatcounter="https://sbmagar13.goatcounter.com/count"
          src="https://gc.zgo.at/count.js"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}
