/**
 * Photos published by the providers themselves, matched to their summer 2026 courses.
 *
 * Collected 2026-12-06 from each provider's own pages (robots.txt checked and respected: Hafnarborg
 * disallows AI agents, so nothing was taken from it). Saved locally as WebP in
 * public/images/activities/ and applied to the courses by `npm run db:seed`.
 *
 * Reuse permission has NOT been obtained from any provider. The photos are used only in this
 * non-commercial university prototype, credited to the provider and linked to their source page.
 * Remove them (or record the provider's permission in `license`) before any public deployment.
 *
 * Courses not listed here fall back to an openly licensed category photo
 * (src/lib/domain/categoryImages.ts), labelled as illustrative.
 */

export type ProviderImage = {
  /** Provider name exactly as stored for the curated course. */
  provider: string;
  /** Only courses whose name is listed get the photo; omitted = every course of the provider. */
  courses?: string[];
  /** Local path served by Next.js (public/…). */
  file: string;
  /** The image file as published by the provider (before conversion to WebP). */
  originalUrl: string;
  /** The provider page where the photo appears; stored as courses.image_source_url. */
  pageUrl: string;
  credit: string;
  license: string;
  /** What the photo shows, so a reviewer can judge whether it fits the course. */
  shows: string;
};

const NOT_CLEARED = "Provider photo – reuse not cleared (non-commercial university prototype)";

export const PROVIDER_IMAGES_2026: ProviderImage[] = [
  {
    provider: "Tennishöllin",
    file: "/images/activities/tennisholdin-tennisskoli.webp",
    originalUrl: "https://tfk.is/wp-content/uploads/2023/07/IMG_4663-1024x682.jpg",
    pageUrl: "https://tfk.is/tennisskolinn-i-sumar/",
    credit: "Tennisfélag Kópavogs",
    license: NOT_CLEARED,
    shows: "A child playing tennis on an outdoor court – the share image of the tennis school page.",
  },
  {
    provider: "Golfklúbburinn GKG",
    file: "/images/activities/gkg-golfleikjanamskeid.webp",
    originalUrl: "https://gkg.is/wp-content/uploads/2022/04/Leikjanamskeid-1024x660.jpg",
    pageUrl: "https://gkg.is/barna-og-unglingastarf/golfleikjanamskeid-gkg/",
    credit: "GKG",
    license: NOT_CLEARED,
    shows: "Children at the GKG golf games camp – the image of the course page.",
  },
  {
    provider: "Skátafélagið Svanir",
    file: "/images/activities/svanir-utilifsnamskeid.webp",
    originalUrl: "https://svanir.is/wp-content/uploads/2020/03/20180707-109A1331-1024x683.jpg",
    pageUrl: "https://svanir.is/",
    credit: "Skátafélagið Svanir",
    license: NOT_CLEARED,
    shows: "Svanir scouts (children) gathered around a leader at a scout activity – from the provider's home page.",
  },
  {
    provider: "Gerðarsafn",
    file: "/images/activities/gerdarsafn-menningarkrakkar.webp",
    originalUrl: "https://menning.kopavogur.is/wp-content/uploads/2026/05/sumarnamskeid-1024x639.avif",
    pageUrl: "https://menning.kopavogur.is/2026/05/29/sumarnamskeid-menningarkrakkar-6-9-ara-2/",
    credit: "Menning í Kópavogi",
    license: NOT_CLEARED,
    shows: "Children working at a table with an instructor – the image of the Menningarkrakkar course page (both courses).",
  },
  {
    provider: "Klifið – Skapandi setur",
    file: "/images/activities/klifid-skapandi-sumarfjor.webp",
    originalUrl: "https://visitreykjavik.is/sites/default/files/2026-06/skapandi-sumarfjc010c9e6fill-1920x980-c100format-jpeg.jpg",
    pageUrl: "https://visitreykjavik.is/event/creative-summer-course-6-9-years-old-0",
    credit: "Klifið – Skapandi setur",
    license: NOT_CLEARED,
    shows: "Klifið's promotional collage for \"Skapandi sumarfjör\" (photos of children), as published on the event listing.",
  },
  {
    provider: "Kópavogsbær",
    courses: ["Sumarfrístund í Hörðuvallaskóla"],
    file: "/images/activities/kopavogur-horduvallaskoli.webp",
    originalUrl: "https://kopavogur.payload.is/api/media/file/horduvallaskoli-1.jpg",
    pageUrl: "https://sumar.kopavogur.is/",
    credit: "Kópavogsbær",
    license: NOT_CLEARED,
    shows: "Hörðuvallaskóli, the school where this summer programme takes place (building exterior).",
  },
];
