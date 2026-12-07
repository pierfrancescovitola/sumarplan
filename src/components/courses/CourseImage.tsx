"use client";

import Image from "next/image";
import { useState } from "react";
import type { GroupKey } from "@/lib/domain/groups";
import { GroupIcon } from "@/components/ui";

export type CardPhoto = {
  src: string;
  /** "provider" = the provider's own photo; "illustrative" = generic category photo. */
  kind: "provider" | "illustrative";
  credit: string;
};

/**
 * Card photo with a fallback chain: provider photo → illustrative category photo → the category
 * illustration (tint + icon). A broken or missing file moves to the next step, so a card never
 * shows a broken image. Fills its parent (which sets the size); cropped with object-cover.
 */
export function CourseImage({ photos, group, alt, eager = false }: { photos: CardPhoto[]; group: GroupKey; alt: string; eager?: boolean }) {
  const [failed, setFailed] = useState(0);
  const photo = photos[failed];
  if (!photo) return <GroupIcon group={group} className="absolute right-5 top-5 h-16 w-16 opacity-20" />;
  return (
    <>
      <Image
        key={photo.src}
        src={photo.src}
        alt={photo.kind === "provider" ? alt : ""}
        fill
        loading={eager ? "eager" : "lazy"}
        sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw"
        className="object-cover transition duration-300 group-hover:scale-[1.03]"
        onError={() => setFailed((n) => n + 1)}
      />
      {/* Darkens the bottom edge so the category chip and the credit stay legible on any photo. */}
      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-black/0 to-black/10" aria-hidden />
      <span
        className="absolute bottom-1 right-2 max-w-[60%] truncate text-[10px] leading-tight text-white/95 drop-shadow"
        title={photo.kind === "illustrative" ? `Illustrative photo, not taken at this activity. ${photo.credit}` : `Photo: ${photo.credit}`}
      >
        {photo.kind === "illustrative" ? "Illustrative photo" : `Photo: ${photo.credit}`}
      </span>
    </>
  );
}
