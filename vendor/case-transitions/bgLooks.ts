export const BG_LOOKS = [
  "Retro Military & Opulent Fantasy",
  "Surreal Nature & Floral Fashion",
  "Romantic Ethereal & Fairy-tale",
  "Surreal Portrait & Pop Pastel",
  "Western Bohemian & Cinematic Fashion",
  "Surreal Dreamy & Pastel Pop",
  "Minimalist Elegance & Architectural Fashion",
  "Ornate Motion & Surreal Flora",
  "Pop Art & Monochrome Retro",
  "Nordic Natural & Cozy Lifestyle",
  "Alpine Outdoor & Editorial Fashion",
  "Exotic Bohemian & Jewelry Editorial",
  "Surreal Motion & Nature Symbiosis",
  "Minimalist Still Life & Commercial Reflection",
  "Wild Luxury & Fantasy Editorial",
  "Minimalist Portrait & Environmental Light",
  "Surreal Grotesque & Whimsical Fantasy",
  "Retro Pop & Monochrome Portrait",
  "Botanical Fresh & Natural Portrait",
  "Avant-garde Ethnic & Cultural Fusion",
  "Symmetrical Surreal & Dreamy Pastel",
  "Surreal Construct & Sweet Avant-garde",
] as const;

export function bgImageSrc(index: number) {
  return `/assets/stills/bg-${index}.webp`;
}

export function bgShortTitle(full: string) {
  return full.split(" & ")[0]?.trim() ?? full;
}

export function bgAfterTitle(full: string) {
  return full.split(" & ")[1]?.trim() ?? "";
}
