import Link from "next/link";
import { CalendarDays, Clock, MapPin, Users, Wallet } from "lucide-react";
import type { CourseRow } from "@/lib/queries";
import { describeEligibility } from "@/lib/domain/eligibility";
import { GROUPS, categoryName, groupOf } from "@/lib/domain/groups";
import { englishName } from "@/i18n/sourceText";
import { StatusPill } from "@/components/ui";
import { categoryImage, categoryImageCredit } from "@/lib/domain/categoryImages";
import { SaveButton } from "./SaveButton";
import { CourseImage, type CardPhoto } from "./CourseImage";
import * as fmt from "@/lib/format";

export function priceRange(min: number | null, max: number | null): string {
  if (min == null) return "Price not published";
  if (min === max) return fmt.isk(min);
  return `From ${fmt.isk(min)}`;
}

/** Photos to try, best first: the provider's own photo (if recorded), then the category photo. */
export function cardPhotos(c: CourseRow["course"], providerName: string): CardPhoto[] {
  const cat = categoryImage(c.category);
  const generic: CardPhoto = { src: cat.src, kind: "illustrative", credit: categoryImageCredit(cat) };
  if (!c.imageUrl || !c.imageLicense) return [generic];
  return [{ src: c.imageUrl, kind: "provider", credit: c.imageCredit ?? providerName }, generic];
}

/**
 * For a grouped activity card: saved if any variant is, and the heart toggles that variant (or the
 * first one) – a saved choice stays per variant.
 */
export function savedState(row: CourseRow & { variants?: CourseRow[] }, saved: number[]): { saved: boolean; saveCourseId: number } {
  const hit = (row.variants ?? [row]).find((v) => saved.includes(v.course.id));
  return { saved: !!hit, saveCourseId: hit?.course.id ?? row.course.id };
}

/** eager: load the photo immediately – set it on the cards in the first row of a list (above the fold). */
export function CourseCard({ row, saved, saveCourseId, eager = false }: { row: CourseRow; saved: boolean; saveCourseId?: number; eager?: boolean }) {
  const { course: c, provider: p, firstDate, lastDate, minPrice, maxPrice, times, status } = row;
  const g = groupOf(c.category);
  const subtitle = englishName(c);
  const ages = describeEligibility(c);
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-slate-200/70">
      <div className={`relative flex h-28 items-end justify-between overflow-hidden p-4 ${GROUPS[g].tint}`}>
        <CourseImage photos={cardPhotos(c, p.name)} group={g} alt={`Photo from ${p.name}`} eager={eager} />
        <span className="relative rounded-full bg-white/85 px-2.5 py-1 text-xs font-semibold">{categoryName(c.category)}</span>
        <div className="absolute right-3 top-3 z-10">
          <SaveButton courseId={saveCourseId ?? c.id} saved={saved} />
        </div>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="line-clamp-2 font-semibold leading-snug text-slate-900 group-hover:text-fjord-700">
          <Link href={`/courses/${c.id}`} className="after:absolute after:inset-0">{c.name}</Link>
        </h3>
        {subtitle && <p className="line-clamp-1 text-sm text-slate-500">{subtitle}</p>}
        {c.summary && <p className="mt-2 line-clamp-3 text-sm leading-snug text-slate-700">{c.summary}</p>}
        <p className="mt-1 flex items-center gap-1 text-sm text-slate-600">
          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="truncate">{p.name}{c.municipality ? ` · ${c.municipality}` : ""}</span>
        </p>
        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm text-slate-700">
          <Fact icon={Users} label="Ages">{ages ?? "Ages not published"}</Fact>
          <Fact icon={Wallet} label="Price">{priceRange(minPrice, maxPrice)}</Fact>
          <Fact icon={CalendarDays} label="Dates">{firstDate ? fmt.dateRange(firstDate, lastDate) : "Dates not published"}</Fact>
          <Fact icon={Clock} label="Hours">{times.length ? (times.length > 1 ? `${times[0]} +${times.length - 1}` : times[0]) : "Hours not published"}</Fact>
        </dl>
        <div className="mt-auto pt-4">
          <StatusPill status={status} />
        </div>
      </div>
    </article>
  );
}

function Fact({ icon: I, label, children }: { icon: typeof Users; label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-start gap-1.5">
      <dt className="sr-only">{label}</dt>
      <I className="mt-[3px] h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
      <dd className="leading-snug">{children}</dd>
    </div>
  );
}
