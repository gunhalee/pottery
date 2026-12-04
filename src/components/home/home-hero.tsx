import Image from "next/image";
import heroPoster from "../../../public/asset/hero-poster.webp";
import { SiteLink } from "@/components/navigation/site-link";
import type { HomeHeroTagline } from "@/lib/content/site-content";
import type { AppHref } from "@/lib/routing/types";
import { mediaImageSizes } from "@/lib/media/media-image-sizes";

export function HomeHero({
  introLink,
  taglines,
  title,
  videoSrc,
}: {
  introLink: { href: AppHref; label: string };
  taglines: ReadonlyArray<HomeHeroTagline>;
  title: string;
  videoSrc: string | null;
}) {
  return (
    <section className="home-hero">
      <div className="hero-bg" aria-hidden="true">
        <Image
          src={heroPoster}
          alt=""
          fill
          fetchPriority="high"
          loading="eager"
          placeholder="blur"
          quality={70}
          sizes={mediaImageSizes.homeHero}
          className="hero-poster"
        />
        {videoSrc ? (
          <video
            className="hero-video"
            autoPlay
            loop
            muted
            playsInline
            poster="/asset/hero-poster.webp"
            preload="metadata"
          >
            <source src={videoSrc} type="video/mp4" />
          </video>
        ) : null}
      </div>
      <div className="hero-overlay">
        <h1 className="hero-title">{title}</h1>
        <div className="hero-taglines" aria-label="태그라인">
          {taglines.map((tagline) => (
            <span className="hero-tagline" key={tagline}>
              {tagline}
            </span>
          ))}
        </div>
        <SiteLink className="hero-intro-link" href={introLink.href}>
          <span>{introLink.label}</span>
          <span className="hero-intro-link-arrow" aria-hidden="true">
            →
          </span>
        </SiteLink>
      </div>
    </section>
  );
}
