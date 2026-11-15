
export const PAGE = {
  title: "Infinite Vertical Loop Scroller",

  bg: "#fff",
} as const;

export const COPIES = 3;

export const CADRE_MAX = {
  desktop: 600,
  tablet: 200,
  mobile: 150,
  small: 110,
} as const;

export const PHYSICS = {
  desktop: {
    scrollMultiplier: 0.8,
    friction: 0.95,
    maxSpeed: 35,
  },
  mobile: {
    scrollMultiplier: 0.4,
    friction: 0.9,
    maxSpeed: 20,
  },

  speedLerp: 0.1,

  wheelScale: 0.8,

  wheelIdleMs: 100,

  touchIdleMs: 300,

  touchVelocityScale: 16,
} as const;

export type LoopItem = {

  text: string;

  subtitle: string;

  img: string;
  link: string;
};

export const ORIGINAL_LINKS: readonly LoopItem[] = [
  {
    text: "Retro Military",
    subtitle: "Opulent Fantasy",
    img: "/assets/images/bg-1.webp",
    link: "#",
  },
  {
    text: "Surreal Nature",
    subtitle: "Floral Fashion",
    img: "/assets/images/bg-2.webp",
    link: "#",
  },
  {
    text: "Romantic Ethereal",
    subtitle: "Fairy-tale",
    img: "/assets/images/bg-3.webp",
    link: "#",
  },
  {
    text: "Surreal Portrait",
    subtitle: "Pop Pastel",
    img: "/assets/images/bg-4.webp",
    link: "#",
  },
  {
    text: "Western Bohemian",
    subtitle: "Cinematic Fashion",
    img: "/assets/images/bg-5.webp",
    link: "#",
  },
  {
    text: "Surreal Dreamy",
    subtitle: "Pastel Pop",
    img: "/assets/images/bg-6.webp",
    link: "#",
  },
  {
    text: "Minimalist Elegance",
    subtitle: "Architectural Fashion",
    img: "/assets/images/bg-7.webp",
    link: "#",
  },
  {
    text: "Ornate Motion",
    subtitle: "Surreal Flora",
    img: "/assets/images/bg-8.webp",
    link: "#",
  },
  {
    text: "Pop Art",
    subtitle: "Monochrome Retro",
    img: "/assets/images/bg-9.webp",
    link: "#",
  },
  {
    text: "Nordic Natural",
    subtitle: "Cozy Lifestyle",
    img: "/assets/images/bg-10.webp",
    link: "#",
  },
  {
    text: "Alpine Outdoor",
    subtitle: "Editorial Fashion",
    img: "/assets/images/bg-11.webp",
    link: "#",
  },
  {
    text: "Exotic Bohemian",
    subtitle: "Jewelry Editorial",
    img: "/assets/images/bg-12.webp",
    link: "#",
  },
  {
    text: "Surreal Motion",
    subtitle: "Nature Symbiosis",
    img: "/assets/images/bg-13.webp",
    link: "#",
  },
  {
    text: "Minimalist Still Life",
    subtitle: "Commercial Reflection",
    img: "/assets/images/bg-14.webp",
    link: "#",
  },
  {
    text: "Wild Luxury",
    subtitle: "Fantasy Editorial",
    img: "/assets/images/bg-15.webp",
    link: "#",
  },
  {
    text: "Minimalist Portrait",
    subtitle: "Environmental Light",
    img: "/assets/images/bg-16.webp",
    link: "#",
  },
  {
    text: "Surreal Grotesque",
    subtitle: "Whimsical Fantasy",
    img: "/assets/images/bg-17.webp",
    link: "#",
  },
  {
    text: "Retro Pop",
    subtitle: "Monochrome Portrait",
    img: "/assets/images/bg-18.webp",
    link: "#",
  },
  {
    text: "Botanical Fresh",
    subtitle: "Natural Portrait",
    img: "/assets/images/bg-19.webp",
    link: "#",
  },
  {
    text: "Avant-garde Ethnic",
    subtitle: "Cultural Fusion",
    img: "/assets/images/bg-20.webp",
    link: "#",
  },
  {
    text: "Symmetrical Surreal",
    subtitle: "Dreamy Pastel",
    img: "/assets/images/bg-21.webp",
    link: "#",
  },
  {
    text: "Surreal Construct",
    subtitle: "Sweet Avant-garde",
    img: "/assets/images/bg-22.webp",
    link: "#",
  },
] as const;
