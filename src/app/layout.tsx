import type { Metadata } from "next";
import localFont from "next/font/local";
import { siteConfig } from "@/lib/config/site";
import { getSiteUrl } from "@/lib/seo/site";
import "./globals.css";

const paperlogy = localFont({
  adjustFontFallback: false,
  display: "swap",
  fallback: [
    "Apple SD Gothic Neo",
    "Malgun Gothic",
    "Segoe UI",
    "system-ui",
    "sans-serif",
  ],
  src: [
    { path: "./fonts/Paperlogy-3Light.woff2", style: "normal", weight: "300" },
    { path: "./fonts/Paperlogy-4Regular.woff2", style: "normal", weight: "400" },
    { path: "./fonts/Paperlogy-5Medium.woff2", style: "normal", weight: "500" },
    { path: "./fonts/Paperlogy-7Bold.woff2", style: "normal", weight: "700" },
  ],
  variable: "--font-paperlogy",
});

export const metadata: Metadata = {
  applicationName: siteConfig.name,
  creator: siteConfig.name,
  description: siteConfig.description,
  formatDetection: {
    address: false,
    email: false,
    telephone: false,
  },
  metadataBase: getSiteUrl(),
  openGraph: {
    description: siteConfig.description,
    locale: "ko_KR",
    siteName: siteConfig.name,
    title: siteConfig.name,
    type: "website",
  },
  publisher: siteConfig.businessName,
  title: {
    default: siteConfig.name,
    template: `${siteConfig.name} | %s`,
  },
  twitter: {
    card: "summary_large_image",
    description: siteConfig.description,
    title: siteConfig.name,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ko"
      data-scroll-behavior="smooth"
      className={`${paperlogy.variable} h-full`}
    >
      <body className="min-h-full">
        {children}
      </body>
    </html>
  );
}
