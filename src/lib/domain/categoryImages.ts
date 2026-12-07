/**
 * Generic, openly licensed photos per activity category (Wikimedia Commons; public domain, CC0 or
 * CC BY – never share-alike). Shown on a course card only when the course has no photo from its own
 * provider, and always labelled "Illustrative photo": they never show a listed provider's people
 * or facilities. Files live in public/images/categories/ (WebP, max 1200 px wide).
 */
import { type Category, isCategory } from "./taxonomy";

export type CategoryImage = {
  src: string;
  /** Author as given on the file page ("Unknown" when the file page names none). */
  credit: string;
  license: "Public domain" | "CC0" | "CC BY 2.0" | "CC BY 3.0" | "CC BY 4.0";
  /** Wikimedia Commons file page: author, licence and original resolution. */
  sourceUrl: string;
};

const C = "https://commons.wikimedia.org/wiki/File:";

export const CATEGORY_IMAGES: Record<Exclude<Category, "other">, CategoryImage> = {
  day_camp: { src: "/images/categories/day_camp.webp", credit: "Angela Feldmann / USFWS", license: "Public domain", sourceUrl: `${C}Dworshak_Explorers_Summer_Camp_Dworshak_State_Park_8_August_2024.png` },
  football: { src: "/images/categories/football.webp", credit: "Unknown", license: "Public domain", sourceUrl: `${C}Soccer_Training_in_Alajuelita_2.JPG` },
  handball: { src: "/images/categories/handball.webp", credit: "Behnam9395", license: "CC0", sourceUrl: `${C}Iran%27s_premier_handball_league_(Kazerun)_7.jpg` },
  basketball: { src: "/images/categories/basketball.webp", credit: "U.S. Embassy Kabul", license: "Public domain", sourceUrl: `${C}Kids_playing_basketball_in_Farah.jpg` },
  swimming: { src: "/images/categories/swimming.webp", credit: "Senior Airman David L. Minor", license: "Public domain", sourceUrl: `${C}Swim_Instructors_Ian_Wood,_background,_right,_and_David_Polczynski_line_up_the_children_before_a_swimming_lesson_at_the_pool_on_MacDill_Air_Force_Base,_Fla.,_July_9,_2008_080709-F-GZ335-001.jpg` },
  gymnastics: { src: "/images/categories/gymnastics.webp", credit: "Rick McCharles", license: "CC BY 2.0", sourceUrl: `${C}Girls_stretching_legs.jpg` },
  multisport: { src: "/images/categories/multisport.webp", credit: "Senior Airman Hannah Dickerson", license: "Public domain", sourceUrl: `${C}Airman,_soldiers_share_in_%22Sports_Day%22_with_local_children_140204-Z-QD538-216.jpg` },
  golf: { src: "/images/categories/golf.webp", credit: "Benjamin Faske", license: "Public domain", sourceUrl: `${C}Annual_Junior_Golf_Clinic_120613-F-ST721-270.jpg` },
  tennis: { src: "/images/categories/tennis.webp", credit: "DOE Oak Ridge", license: "Public domain", sourceUrl: `${C}Tennis_Class_for_Children_1947_Oak_Ridge_(16210134898).jpg` },
  chess: { src: "/images/categories/chess.webp", credit: "Aleksandr Utkin / RIA Novosti", license: "CC BY 4.0", sourceUrl: `${C}Childrens_gamed_on_chess_on_Strastnoy_Boulevard.jpg` },
  horse_riding: { src: "/images/categories/horse_riding.webp", credit: "Marek Ślusarczyk (Tupungato)", license: "CC BY 3.0", sourceUrl: `${C}10_Iceland_tourism_-_Icelandic_horses_ride_in_Iceland,_horseback_riding_tourists.jpg` },
  sailing: { src: "/images/categories/sailing.webp", credit: "Isles Yacht Club", license: "CC BY 2.0", sourceUrl: `${C}Kids_Camp_2013_._(9041628365).jpg` },
  nature: { src: "/images/categories/nature-hiking.webp", credit: "Steve Redman / NPS", license: "Public domain", sourceUrl: `${C}Adrie_and_Evan_Redman_hiking_up_1st_Burroughs._(a258d4daf54342869660b855318651da).JPG` },
  arts: { src: "/images/categories/arts.webp", credit: "Sam Hood", license: "Public domain", sourceUrl: `${C}Primary_school_art_class,_n.d.,_by_Sam_Hood_(6094300269).jpg` },
  music: { src: "/images/categories/music.webp", credit: "John Collier Jr.", license: "Public domain", sourceUrl: `${C}All_the_family_of_Jewal_Mazique_take_music_lessons.jpg` },
  theatre: { src: "/images/categories/theatre.webp", credit: "U.S. Navy / Brian A. Goyak", license: "Public domain", sourceUrl: `${C}US_Navy_110718-N-QD416-407_Hospital_Corpsman_2nd_Class_Paola_Foxhoven,_from_Guayaquil,_Ecuador,_watches_children_dance.jpg` },
  crafts: { src: "/images/categories/crafts.webp", credit: "MIKI Yoshihito", license: "CC BY 2.0", sourceUrl: `${C}SAKURAKO_attended_a_workshop._(8707727596).jpg` },
  science_tech: { src: "/images/categories/science_tech.webp", credit: "-stk", license: "CC0", sourceUrl: `${C}Ozobot.jpeg` },
  reading_writing: { src: "/images/categories/reading_writing.webp", credit: "HonjuTheCat", license: "CC0", sourceUrl: `${C}The_children%27s_library_at_the_Broomfield_Library.jpg` },
};

/** The illustrative photo for a category; "other" and unknown categories use the day-camp photo. */
export function categoryImage(category: string | null | undefined): CategoryImage {
  return category && isCategory(category) && category !== "other" ? CATEGORY_IMAGES[category] : CATEGORY_IMAGES.day_camp;
}

/** Short attribution line, e.g. "Rick McCharles · CC BY 2.0". */
export function categoryImageCredit(img: CategoryImage): string {
  return img.credit === "Unknown" ? img.license : `${img.credit} · ${img.license}`;
}
