import type { Metadata } from "next";
import { HomeEntryGrid } from "@/components/home/home-entry-grid";
import { HomeHero } from "@/components/home/home-hero";
import { siteConfig } from "@/lib/config/site";
import { homeEntryCards, homeHero } from "@/lib/content/site-content";
import { getOptionalPublicAsset } from "@/lib/site/public-assets";
import "./home.css";

const heroVideoSrc = getOptionalPublicAsset("/asset/hero-video.mp4");

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
  description: siteConfig.description,
  openGraph: {
    description: siteConfig.description,
    title: "콩새와 도자기공방",
    type: "website",
  },
  title: {
    absolute: "콩새와 도자기공방 | 경기도 광주 능평동 도자기 클래스와 수공예 도자",
  },
};

export default function HomePage() {
  return (
    <>
      <HomeHero {...homeHero} videoSrc={heroVideoSrc} />
      <HomeEntryGrid items={homeEntryCards} />
    </>
  );
}
