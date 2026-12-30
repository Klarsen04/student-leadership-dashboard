import "./globals.css";
import { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import localFont from "next/font/local";
import "@fontsource-variable/inter";
import "@fontsource-variable/caveat";
import "@fontsource/instrument-serif";
import "@fontsource/patrick-hand";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";
import { ThemeProvider } from "@/components/ThemeProvider";

// Preload only the homepage display face. Fontsource's other local faces
// load as needed, including the non-Latin ranges for notebook text.
const fredoka = localFont({
  src: "../../node_modules/@fontsource-variable/fredoka/files/fredoka-latin-wght-normal.woff2",
  variable: "--font-fredoka",
  weight: "300 700",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Student Leadership OS",
  description: "Manage your roles, relationships, and impact across campus leadership",
  manifest: "/manifest.json",
  verification: {
    google: "KbW5T_pUL7zFXevHbt6-1zG_s1iFmKhfvuHTEJF--6w",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Leadership",
  },
  icons: {
    icon: [
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/favicon-16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#FFFAF5",
  width: "device-width",
  initialScale: 1,
  // expose env(safe-area-inset-*) so the install card clears the home indicator
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? "";

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
      </head>
      <body className={fredoka.variable}>
        <ThemeProvider attribute="class" defaultTheme="light" forcedTheme="light" enableSystem={false} nonce={nonce}>
          {children}
        </ThemeProvider>
        <SpeedInsights />
        <Analytics />
        <script src="/register-sw.js" nonce={nonce} defer />
      </body>
    </html>
  );
}
