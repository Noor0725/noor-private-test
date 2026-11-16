import { BG_LOOKS, bgAfterTitle, bgImageSrc, bgShortTitle } from "../lib/bgCatalog";

export type TimelineSlide = {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  tag: string;
  month: string;
  year: number;
  firstYear: boolean;
  src: string;
  video: string;
  aspect: number;
  bg: string;
};

export type TimelineTrack = {
  id: string;
  title: string;
  artist: string;
  mp3: string;
  thumb: string;
};

export const MT_FONTS = {
  bold: "/assets/fonts/PPNeueMontreal-Bold.woff2",
  medium: "/assets/fonts/PPNeueMontreal-Medium.woff2",
  book: "/assets/fonts/PPNeueMontreal-Book.woff2",
  mono: "/assets/fonts/PPNeueMontrealMono-Medium.woff2",
} as const;

export const MT_FX = "/assets/audio/fx.mp3";
export const MT_CLICK = "/assets/audio/click.mp3";
export const MT_NOISE = "/assets/image/noise.png";

/** Sticks + carousel physics from NYCGuiUc.js */
export const MT_PHYSICS = {
  dragGainDesktop: 2,
  dragGainMobile: 3.5,
  lerp: 0.1,
  rotateY: 0.05,
  clickSlop: 10,
  stickGap: 10,
  stickLw: 1,
  stickMh: 12,
  stickMjh: 22,
  stickAlpha: 0.25,
  stickNear: 10,
  stickBoost: 18,
  stickFall: 0.55,
  stickEase: 0.1,
  stickLabelStep: 11,
  stickImagesPerBeat: 9,
} as const;

const MONTHS = [
  "January",
  "January",
  "February",
  "February",
  "March",
  "March",
  "April",
  "April",
  "May",
  "May",
  "June",
  "June",
  "July",
  "July",
  "August",
  "August",
  "September",
  "September",
  "October",
  "October",
  "November",
  "November",
] as const;

const INTRO_MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
] as const;

const SLIDE_BG = [
  "#30311b",
  "#1b3630",
  "#5f6245",
  "#987767",
  "#7b4b30",
  "#838cc4",
  "#604a36",
  "#2f5539",
  "#970510",
  "#537c7e",
  "#72867d",
  "#794126",
  "#d1e1f1",
  "#272317",
  "#296d8d",
  "#000000",
  "#2a2f09",
  "#1f1e1a",
  "#ece9df",
  "#242426",
  "#6f333a",
  "#bf7170",
] as const;

function slugify(title: string) {
  return title
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** 22 looks from /bg.md, each paired with /assets/stills/bg-{n}.webp */
export const MT_SLIDES: TimelineSlide[] = BG_LOOKS.map((look, i) => {
  const title = bgShortTitle(look);
  const subtitle = bgAfterTitle(look);
  return {
    id: `bg-${i + 1}`,
    slug: slugify(look),
    title,
    subtitle,
    tag: "CGI",
    month: MONTHS[i],
    year: 2026,
    firstYear: i === 0,
    src: bgImageSrc(i + 1),
    video: "",
    aspect: 1.25,
    bg: SLIDE_BG[i],
  };
});

export const INTRO_MONTHS = INTRO_MONTH_NAMES.map((title, m) => ({
  title,
  tags: [
    { tag: bgShortTitle(BG_LOOKS[m * 2] ?? ""), count: 1 },
    { tag: bgShortTitle(BG_LOOKS[m * 2 + 1] ?? ""), count: 1 },
  ],
}));

export type TimelineStickLabel = {
  text: string;
  index: number;
};

/** Month names on the stick rail. Image spacing stays even (no month gaps). */
export function timelineStickLabels(): TimelineStickLabel[] {
  const out: TimelineStickLabel[] = [];
  let cur = "";
  MT_SLIDES.forEach((s, i) => {
    if (s.month !== cur) {
      out.push({ text: s.month, index: i * MT_PHYSICS.stickImagesPerBeat });
      cur = s.month;
    }
  });
  return out;
}

const LOVE_SOUND = "/assets/audio/lovesound.mp3";

export const MT_TRACKS: TimelineTrack[] = [
  { id: "G6BuiHR2RESqrpDpCWCBnw", title: "Studio Mix", artist: bgAfterTitle(BG_LOOKS[0]), mp3: LOVE_SOUND, thumb: "/assets/stills/bg-1.webp" },
  { id: "D9JlSiCiSoiXjO4I8yIPQA", title: "Look-dev Loop", artist: bgAfterTitle(BG_LOOKS[7]), mp3: LOVE_SOUND, thumb: "/assets/stills/bg-8.webp" },
  { id: "cp0oebaQRJ2j-1qO0n09rw", title: "Remote Night", artist: bgAfterTitle(BG_LOOKS[11]), mp3: LOVE_SOUND, thumb: "/assets/stills/bg-12.webp" },
  { id: "Dg_eWD6zT8-GyFELmBRbdA", title: "Motion Reel", artist: bgAfterTitle(BG_LOOKS[15]), mp3: LOVE_SOUND, thumb: "/assets/stills/bg-16.webp" },
  { id: "PQKEBbECTSekZqT6x6Pr-g", title: "Open for Projects", artist: bgAfterTitle(BG_LOOKS[21]), mp3: LOVE_SOUND, thumb: "/assets/stills/bg-22.webp" },
];

export const MT_REMOTE_IMAGES: { local: string; remote: string }[] = [
  { local: "/image/timeline/covers/defective-units-vol-1-0.jpg", remote: "https://www.example.com/106915/1773065938-defectiveunits_grid-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/defective-units-vol-1-1.webp", remote: "https://www.example.com/106915/1773065959-set-frame-delay-gif.webp?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/defective-units-vol-1-2.jpg", remote: "https://www.example.com/106915/1773065968-defectiveunits_grid-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/99-cents-only-store-gallery-exhibition-0.jpg", remote: "https://www.example.com/106915/1773067116-99cent_grid-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/99-cents-only-store-gallery-exhibition-1.jpg", remote: "https://www.example.com/106915/1773067116-99cent_grid-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/99-cents-only-store-gallery-exhibition-2.jpg", remote: "https://www.example.com/106915/1773067116-99cent_grid-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/the-legend-of-phil-shao-0.jpg", remote: "https://www.example.com/106915/1771606145-timeline-cover-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/the-legend-of-phil-shao-1.jpg", remote: "https://www.example.com/106915/1771606145-timeline-cover-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/jellyfish-by-pharrell-from-virginia-0.jpg", remote: "https://www.example.com/106915/1771606032-timeline-cover-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/jellyfish-by-pharrell-from-virginia-1.jpg", remote: "https://www.example.com/106915/1771606032-timeline-cover-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/jellyfish-by-pharrell-from-virginia-2.jpg", remote: "https://www.example.com/106915/1771606032-timeline-cover-6.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/adollarap-rocky-punk-rocky-0.jpg", remote: "https://www.example.com/106915/1771605815-timeline-cover-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/adollarap-rocky-punk-rocky-1.jpg", remote: "https://www.example.com/106915/1771605815-timeline-cover-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/adollarap-rocky-punk-rocky-2.jpg", remote: "https://www.example.com/106915/1771605815-timeline-cover-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/get-happly-0.jpg", remote: "https://www.example.com/106915/1771848862-timeline-cover-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/get-happly-1.jpg", remote: "https://www.example.com/106915/1771848862-timeline-cover-6.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/get-happly-2.jpg", remote: "https://www.example.com/106915/1771848862-timeline-cover-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/winter-x-games-2026-0.jpg", remote: "https://www.example.com/106915/1771605547-timeline-cover-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/winter-x-games-2026-1.jpg", remote: "https://www.example.com/106915/1771605547-timeline-cover-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/bo-reset-the-standard-1.jpg", remote: "https://www.example.com/106915/1771605258-timeline-cover-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/bo-reset-the-standard-2.jpg", remote: "https://www.example.com/106915/1771605258-timeline-cover-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/andrew-dutton-sneaker-shots-0.jpg", remote: "https://www.example.com/106915/1771604616-timeline-cover-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/andrew-dutton-sneaker-shots-1.jpg", remote: "https://www.example.com/106915/1771604616-timeline-cover-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/photography-by-estevan-oriol-0.jpg", remote: "https://www.example.com/106915/1771604522-timeline-cover-6.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/photography-by-estevan-oriol-1.jpg", remote: "https://www.example.com/106915/1771604522-timeline-cover-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/photography-by-estevan-oriol-2.jpg", remote: "https://www.example.com/106915/1771604522-timeline-cover-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/skateboard-culture-book-finally-out-0.jpg", remote: "https://www.example.com/106915/1771604414-timeline-cover-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/skateboard-culture-book-finally-out-1.jpg", remote: "https://www.example.com/106915/1771604414-timeline-cover-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/skateboard-culture-book-finally-out-2.jpg", remote: "https://www.example.com/106915/1771604416-timeline-cover-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/wu-nopoly-is-officially-out-0.jpg", remote: "https://www.example.com/106915/1771604334-timeline-cover-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/wu-nopoly-is-officially-out-1.jpg", remote: "https://www.example.com/106915/1771604334-timeline-cover-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/twojeys-headwear-by-new-era-0.jpg", remote: "https://www.example.com/106915/1771604262-timeline-cover-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/twojeys-headwear-by-new-era-1.jpg", remote: "https://www.example.com/106915/1771604262-timeline-cover-6.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/twojeys-headwear-by-new-era-2.jpg", remote: "https://www.example.com/106915/1771604262-timeline-cover-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/works-by-oezase-0.jpg", remote: "https://www.example.com/106915/1771604163-timeline-cover-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/works-by-oezase-1.jpg", remote: "https://www.example.com/106915/1771604163-timeline-cover-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/works-by-oezase-2.jpg", remote: "https://www.example.com/106915/1771604163-timeline-cover-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/erl-drops-new-vamp-boot-0.jpg", remote: "https://www.example.com/106915/1771604071-timeline-cover-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/erl-drops-new-vamp-boot-1.jpg", remote: "https://www.example.com/106915/1771604071-timeline-cover-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/erl-drops-new-vamp-boot-2.jpg", remote: "https://www.example.com/106915/1771604071-timeline-cover-6.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/they-said-no-drum-machines-0.jpg", remote: "https://www.example.com/106915/1771603955-timeline-cover-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/they-said-no-drum-machines-1.jpg", remote: "https://www.example.com/106915/1771603955-timeline-cover-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/adidas-and-brain-dead-present-the-barricade-13-0.jpg", remote: "https://www.example.com/106915/1771603851-timeline-cover-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/adidas-and-brain-dead-present-the-barricade-13-1.jpg", remote: "https://www.example.com/106915/1771603851-timeline-cover-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/adidas-and-brain-dead-present-the-barricade-13-2.jpg", remote: "https://www.example.com/106915/1771603851-timeline-cover-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/streetplaza-sokolov-0.jpg", remote: "https://www.example.com/106915/1771603759-timeline-cover-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/streetplaza-sokolov-1.jpg", remote: "https://www.example.com/106915/1771603759-timeline-cover-6.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/streetplaza-sokolov-2.jpg", remote: "https://www.example.com/106915/1771603759-timeline-cover-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/carharttwip-skate-jam-in-milan-0.jpg", remote: "https://www.example.com/106915/1771603685-timeline-cover-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/carharttwip-skate-jam-in-milan-1.jpg", remote: "https://www.example.com/106915/1771603686-timeline-cover-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/carharttwip-skate-jam-in-milan-2.jpg", remote: "https://www.example.com/106915/1771603685-timeline-cover-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/carpet-company-for-living-proof-magazine-issue-11-0.jpg", remote: "https://www.example.com/106915/1771603524-timeline-cover-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/carpet-company-for-living-proof-magazine-issue-11-1.jpg", remote: "https://www.example.com/106915/1771603524-timeline-cover-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/pharrell-launches-virginia-0.jpg", remote: "https://www.example.com/106915/1771602109-timeline-cover-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/pharrell-launches-virginia-1.jpg", remote: "https://www.example.com/106915/1771602109-timeline-cover-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/pharrell-launches-virginia-2.jpg", remote: "https://www.example.com/106915/1771602109-timeline-cover-9.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/new-balance-933-andrew-reynolds-0.jpg", remote: "https://www.example.com/106915/1771602036-timeline-cover-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/new-balance-933-andrew-reynolds-1.jpg", remote: "https://www.example.com/106915/1771602036-timeline-cover-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/new-balance-933-andrew-reynolds-2.jpg", remote: "https://www.example.com/106915/1771602036-timeline-cover-6.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/rick-rubin-and-the-art-of-being-0.jpg", remote: "https://www.example.com/106915/1771601956-timeline-cover-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/rick-rubin-and-the-art-of-being-1.jpg", remote: "https://www.example.com/106915/1771601956-timeline-cover-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/rick-rubin-and-the-art-of-being-2.jpg", remote: "https://www.example.com/106915/1771601956-timeline-cover-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/let-god-sort-em-out-album-from-clipse-0.jpg", remote: "https://www.example.com/106915/1771601665-timeline-cover-6.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/let-god-sort-em-out-album-from-clipse-1.jpg", remote: "https://www.example.com/106915/1771601665-timeline-cover-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/let-god-sort-em-out-album-from-clipse-2.jpg", remote: "https://www.example.com/106915/1771601665-timeline-cover-9.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/welcome-to-the-team-1.jpg", remote: "https://www.example.com/106915/1771601565-timeline-cover-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/welcome-to-the-team-2.jpg", remote: "https://www.example.com/106915/1771601565-timeline-cover-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/turnstile-never-enough-0.jpg", remote: "https://www.example.com/106915/1771601447-timeline-cover-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/turnstile-never-enough-1.jpg", remote: "https://www.example.com/106915/1771601447-timeline-cover-9.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/turnstile-never-enough-2.jpg", remote: "https://www.example.com/106915/1771601446-timeline-cover-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/ch-11-shit-waves-hawaii-0.jpg", remote: "https://www.example.com/106915/1771601329-timeline-cover-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/ch-11-shit-waves-hawaii-1.jpg", remote: "https://www.example.com/106915/1771601329-timeline-cover-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/ch-11-shit-waves-hawaii-2.jpg", remote: "https://www.example.com/106915/1771601329-timeline-cover-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/stab-high-japan-may-0.jpg", remote: "https://www.example.com/106915/1771600434-timeline-cover-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/stab-high-japan-may-1.jpg", remote: "https://www.example.com/106915/1771600434-timeline-cover-9.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/fugazi-photo-shooting-0.jpg", remote: "https://www.example.com/106915/1771600266-timeline-cover-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/fugazi-photo-shooting-1.jpg", remote: "https://www.example.com/106915/1771600266-timeline-cover-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/fugazi-photo-shooting-2.jpg", remote: "https://www.example.com/106915/1771600266-timeline-cover-6.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/devin-bookers-nike-x-chevrolet-collection-0.jpg", remote: "https://www.example.com/106915/1771600028-timeline-cover-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/devin-bookers-nike-x-chevrolet-collection-1.jpg", remote: "https://www.example.com/106915/1771600028-timeline-cover-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/devin-bookers-nike-x-chevrolet-collection-2.jpg", remote: "https://www.example.com/106915/1771600028-timeline-cover-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/supreme-x-margiela-wallet-0.jpg", remote: "https://www.example.com/106915/1771599654-timeline-cover-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/asap-x-rayban-0.jpg", remote: "https://www.example.com/106915/1746532969-timeline-cover-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/asap-x-rayban-1.jpg", remote: "https://www.example.com/106915/1746532969-timeline-cover-9.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/converse-shoe-drop-by-works-studio-0.jpg", remote: "https://www.example.com/106915/1746532775-timeline-cover-6.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/converse-shoe-drop-by-works-studio-1.jpg", remote: "https://www.example.com/106915/1746532775-timeline-cover-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/the-sprawl-0.jpg", remote: "https://www.example.com/106915/1746532641-timeline-cover-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/the-sprawl-1.jpg", remote: "https://www.example.com/106915/1746532641-timeline-cover-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/north-face-in-early-days-0.jpg", remote: "https://www.example.com/106915/1746532360-timeline-cover-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/north-face-in-early-days-1.jpg", remote: "https://www.example.com/106915/1746532360-timeline-cover-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/north-face-in-early-days-2.jpg", remote: "https://www.example.com/106915/1746532360-timeline-cover-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/redman-muddy-water-too-album-drop-0.jpg", remote: "https://www.example.com/106915/1744300638-mar-timeline-cover-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/mascot-book-0.jpg", remote: "https://www.example.com/106915/1744300484-mar-timeline-cover-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/helge-tscharn-capsule-0.jpg", remote: "https://www.example.com/106915/1744300408-mar-timeline-cover-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/helge-tscharn-capsule-1.jpg", remote: "https://www.example.com/106915/1744300408-mar-timeline-cover-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/helge-tscharn-capsule-2.jpg", remote: "https://www.example.com/106915/1744300408-mar-timeline-cover-6.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/off-white-state-of-resistance-0.jpg", remote: "https://www.example.com/106915/1744300334-mar-timeline-cover-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/off-white-state-of-resistance-1.jpg", remote: "https://www.example.com/106915/1744300334-mar-timeline-cover-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/off-white-state-of-resistance-2.jpg", remote: "https://www.example.com/106915/1744300334-mar-timeline-cover-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/surfer-aloslebir-108-foot-monster-wave-0.jpg", remote: "https://www.example.com/106915/1744299935-feb-timeline-cover-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/surfer-aloslebir-108-foot-monster-wave-1.jpg", remote: "https://www.example.com/106915/1744299935-feb-timeline-cover-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/nigo-and-pharrell-williams-appointed-as-creative-advisors-for-not-a-hotel-0.jpg", remote: "https://www.example.com/106915/1744299803-feb-timeline-cover-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/nigo-and-pharrell-williams-appointed-as-creative-advisors-for-not-a-hotel-1.jpg", remote: "https://www.example.com/106915/1744299803-feb-timeline-cover-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/nigo-and-pharrell-williams-appointed-as-creative-advisors-for-not-a-hotel-2.jpg", remote: "https://www.example.com/106915/1744299803-feb-timeline-cover-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/the-kate-bellm-interview-0.jpg", remote: "https://www.example.com/106915/1744299741-feb-timeline-cover-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/the-kate-bellm-interview-1.jpg", remote: "https://www.example.com/106915/1744299741-feb-timeline-cover-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/pocket-vol-12-0.jpg", remote: "https://www.example.com/106915/1744300232-jan-timeline-cover-6.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/pocket-vol-12-1.jpg", remote: "https://www.example.com/106915/1744300232-jan-timeline-cover-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/pocket-vol-12-2.jpg", remote: "https://www.example.com/106915/1744300232-jan-timeline-cover-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/kendrick-lamar-taps-willy-chavarria-for-super-bowl-halftime-collection-0.jpg", remote: "https://www.example.com/106915/1744300059-jan-timeline-cover-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/post-malone-at-wild-horses-festival-in-san-diego-0.jpg", remote: "https://www.example.com/106915/1744299669-jan-timeline-cover-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/post-malone-at-wild-horses-festival-in-san-diego-1.jpg", remote: "https://www.example.com/106915/1744299669-jan-timeline-cover-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/motive-energy-case-0.jpg", remote: "https://www.example.com/106915/1739994930-timeline_betteroffstudio_dec-2024_showcase-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/motive-energy-case-1.jpg", remote: "https://www.example.com/106915/1739994930-timeline_betteroffstudio_dec-2024_showcase-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/motive-energy-case-2.jpg", remote: "https://www.example.com/106915/1739994930-timeline_betteroffstudio_dec-2024_showcase-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/meat-head-0.jpg", remote: "https://www.example.com/106915/1739994880-timeline_betteroffstudio_dec-2024_inspire-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/meat-head-1.jpg", remote: "https://www.example.com/106915/1739994880-timeline_betteroffstudio_dec-2024_inspire-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/vans-otw-pushes-into-premium-to-spark-turnaround-0.jpg", remote: "https://www.example.com/106915/1739994838-timeline_betteroffstudio_dec-2024_educate-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/vans-otw-pushes-into-premium-to-spark-turnaround-1.jpg", remote: "https://www.example.com/106915/1739994838-timeline_betteroffstudio_dec-2024_educate-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/revival-surf-park-0.jpg", remote: "https://www.example.com/106915/1739994752-timeline_betteroffstudio_nov-2024_inspire-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/revival-surf-park-1.jpg", remote: "https://www.example.com/106915/1739994752-timeline_betteroffstudio_nov-2024_inspire-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/revival-surf-park-2.jpg", remote: "https://www.example.com/106915/1739994752-timeline_betteroffstudio_nov-2024_inspire-6.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/stab-electric-acid-0.jpg", remote: "https://www.example.com/106915/1739994689-timeline_betteroffstudio_nov-2024_inspire-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/stab-electric-acid-1.jpg", remote: "https://www.example.com/106915/1739994689-timeline_betteroffstudio_nov-2024_inspire-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/stab-electric-acid-2.jpg", remote: "https://www.example.com/106915/1739994689-timeline_betteroffstudio_nov-2024_inspire-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/this-color-story-stays-quiet-0.jpg", remote: "https://www.example.com/106915/1739994618-timeline_betteroffstudio_nov-2024_educate-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/atiba-jefferson-profile-0.jpg", remote: "https://www.example.com/106915/1739994434-timeline_betteroffstudio_oct-2024_inspire-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/atiba-jefferson-profile-1.jpg", remote: "https://www.example.com/106915/1744289095-oct-timeline-cover-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/swatch-the-nines-0.jpg", remote: "https://www.example.com/106915/1739994375-timeline_betteroffstudio_oct-2024_inspire-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/swatch-the-nines-1.jpg", remote: "https://www.example.com/106915/1739994375-timeline_betteroffstudio_oct-2024_inspire-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/swatch-the-nines-2.jpg", remote: "https://www.example.com/106915/1739994375-timeline_betteroffstudio_oct-2024_inspire-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/atiba-jefferson-epicly-later-d-0.jpg", remote: "https://www.example.com/106915/1739994230-timeline_betteroffstudio_oct-2024_inspire-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/atiba-jefferson-epicly-later-d-1.jpg", remote: "https://www.example.com/106915/1739994230-timeline_betteroffstudio_oct-2024_inspire-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/wsl-world-champs-2024-0.jpg", remote: "https://www.example.com/106915/1739993433-timeline_betteroffstudio_sep-2024_inspire-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/wsl-world-champs-2024-1.jpg", remote: "https://www.example.com/106915/1739993433-timeline_betteroffstudio_sep-2024_inspire-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/wsl-world-champs-2024-2.jpg", remote: "https://www.example.com/106915/1739993433-timeline_betteroffstudio_sep-2024_inspire-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/offshore-talent-on-budget-creative-0.jpg", remote: "https://www.example.com/106915/1739993374-timeline_betteroffstudio_sep-2024_educate-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/offshore-talent-on-budget-creative-1.jpg", remote: "https://www.example.com/106915/1739993374-timeline_betteroffstudio_sep-2024_educate-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/epicly-later-book-drop-0.jpg", remote: "https://www.example.com/106915/1739993259-timeline_betteroffstudio_sep-2024_educate-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/epicly-later-book-drop-1.jpg", remote: "https://www.example.com/106915/1739993260-timeline_betteroffstudio_sep-2024_educate-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/how-awards-impact-brand-trust-0.jpg", remote: "https://www.example.com/106915/1744291164-aug-timeline-cover-6.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/how-awards-impact-brand-trust-1.jpg", remote: "https://www.example.com/106915/1744291162-aug-timeline-cover-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/better-off-studio-website-awards-0.jpg", remote: "https://www.example.com/106915/1739993114-timeline_betteroffstudio_aug-2024_showcase-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/better-off-studio-website-awards-1.jpg", remote: "https://www.example.com/106915/1739993114-timeline_betteroffstudio_aug-2024_showcase-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/better-off-studio-website-awards-2.jpg", remote: "https://www.example.com/106915/1739993114-timeline_betteroffstudio_aug-2024_showcase-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/post-malone-f1-trillion-0.jpg", remote: "https://www.example.com/106915/1739993017-timeline_betteroffstudio_aug-2024_inspire-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/tripleswitch-partnership-0.jpg", remote: "https://www.example.com/106915/1771850507-timeline-cover-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/tripleswitch-partnership-1.jpg", remote: "https://www.example.com/106915/1771850507-timeline-cover-6.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/tripleswitch-partnership-2.jpg", remote: "https://www.example.com/106915/1771850507-timeline-cover-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/better-off-studio-submission-0.jpg", remote: "https://www.example.com/106915/1739990585-timeline_betteroffstudio_jul-2024_showcase-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/better-off-studio-submission-1.jpg", remote: "https://www.example.com/106915/1739990585-timeline_betteroffstudio_jul-2024_showcase-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/vans-always-pushing-0.jpg", remote: "https://www.example.com/106915/1739988348-timeline_betteroffstudio_jul-2024_inspire-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/vans-always-pushing-1.jpg", remote: "https://www.example.com/106915/1739988349-timeline_betteroffstudio_jul-2024_inspire-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/vans-always-pushing-2.jpg", remote: "https://www.example.com/106915/1739988348-timeline_betteroffstudio_jul-2024_inspire-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/how-storytelling-strengthens-brand-campaigns-0.jpg", remote: "https://www.example.com/106915/1744292493-jun-timeline-cover-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/how-storytelling-strengthens-brand-campaigns-1.jpg", remote: "https://www.example.com/106915/1744292491-jun-timeline-cover-6.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/gabriel-medina-olympics-0.jpg", remote: "https://www.example.com/106915/1739987023-timeline_betteroffstudio_jun-2024_inspire-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/gabriel-medina-olympics-1.jpg", remote: "https://www.example.com/106915/1739987023-timeline_betteroffstudio_jun-2024_inspire-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/stab-high-japan-0.jpg", remote: "https://www.example.com/106915/1739986856-timeline_betteroffstudio_jun-2024_inspire-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/stab-high-japan-1.jpg", remote: "https://www.example.com/106915/1739986856-timeline_betteroffstudio_jun-2024_inspire-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/stab-high-japan-2.jpg", remote: "https://www.example.com/106915/1739986856-timeline_betteroffstudio_jun-2024_inspire-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/american-gun-owners-0.jpg", remote: "https://www.example.com/106915/1739986705-timeline_betteroffstudio_may-2024_showcase-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/american-gun-owners-1.jpg", remote: "https://www.example.com/106915/1739986705-timeline_betteroffstudio_may-2024_showcase-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/american-gun-owners-2.jpg", remote: "https://www.example.com/106915/1739986705-timeline_betteroffstudio_may-2024_showcase-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/neon-pill-0.jpg", remote: "https://www.example.com/106915/1739986602-timeline_betteroffstudio_may-2024_inspire-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/will-ai-kill-the-creative-business-or-save-it-0.jpg", remote: "https://www.example.com/106915/1744293233-may-timeline-cover-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/will-ai-kill-the-creative-business-or-save-it-1.jpg", remote: "https://www.example.com/106915/1744293231-may-timeline-cover-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/built-things-rebrand-0.jpg", remote: "https://www.example.com/106915/1739979894-timeline_betteroffstudio_apr-2024_showcase-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/built-things-rebrand-1.jpg", remote: "https://www.example.com/106915/1739979894-timeline_betteroffstudio_apr-2024_showcase-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/built-things-rebrand-2.jpg", remote: "https://www.example.com/106915/1739979894-timeline_betteroffstudio_apr-2024_showcase-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/zipper-surf-film-0.jpg", remote: "https://www.example.com/106915/1739979824-timeline_betteroffstudio_apr-2024_inspire-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/zipper-surf-film-1.jpg", remote: "https://www.example.com/106915/1739979824-timeline_betteroffstudio_apr-2024_inspire-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/kelly-slater-retires-0.jpg", remote: "https://www.example.com/106915/1739979747-timeline_betteroffstudio_apr-2024_inspire-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/kelly-slater-retires-1.jpg", remote: "https://www.example.com/106915/1739979747-timeline_betteroffstudio_apr-2024_inspire-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/olipop-case-study-0.jpg", remote: "https://www.example.com/106915/1739979604-timeline_betteroffstudio_mar-2024_showcase-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/olipop-case-study-1.jpg", remote: "https://www.example.com/106915/1739979604-timeline_betteroffstudio_mar-2024_showcase-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/olipop-case-study-2.jpg", remote: "https://www.example.com/106915/1739979604-timeline_betteroffstudio_mar-2024_showcase-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/stussy-autumn-drop-0.jpg", remote: "https://www.example.com/106915/1739979495-timeline_betteroffstudio_mar-2024_inspire-6.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/stussy-autumn-drop-1.jpg", remote: "https://www.example.com/106915/1739979495-timeline_betteroffstudio_mar-2024_inspire-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/stussy-autumn-drop-2.jpg", remote: "https://www.example.com/106915/1739979495-timeline_betteroffstudio_mar-2024_inspire-8.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/how-subscriptions-end-agency-excess-0.jpg", remote: "https://www.example.com/106915/1739979448-timeline_betteroffstudio_mar-2024_educate-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/viamundi-spirits-0.jpg", remote: "https://www.example.com/106915/1739979375-timeline_betteroffstudio_jan-2024_showcase-4.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/viamundi-spirits-1.jpg", remote: "https://www.example.com/106915/1739979375-timeline_betteroffstudio_jan-2024_showcase-5.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/viamundi-spirits-2.jpg", remote: "https://www.example.com/106915/1739979375-timeline_betteroffstudio_jan-2024_showcase-6.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/broncho-jams-0.jpg", remote: "https://www.example.com/106915/1739979301-timeline_betteroffstudio_jan-2024_inspire-7.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/better-off-culture-0.jpg", remote: "https://www.example.com/106915/1739979230-timeline_betteroffstudio_jan-2024_inspire-6.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/sora-launches-0.jpg", remote: "https://www.example.com/106915/1739979088-timeline_betteroffstudio_jan-2024_educate-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/sora-launches-1.jpg", remote: "https://www.example.com/106915/1744295459-feb-timeline-cover-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/fashion-0.jpg", remote: "https://www.example.com/106915/1739977590-timeline_betteroffstudio_jan-2024_inspire-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/fashion-1.jpg", remote: "https://www.example.com/106915/1739977590-timeline_betteroffstudio_jan-2024_inspire-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/better-off-studio-launches-0.jpg", remote: "https://www.example.com/106915/1739977416-timeline_betteroffstudio_jan-2024_brand-launch-1.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/better-off-studio-launches-1.jpg", remote: "https://www.example.com/106915/1739977417-timeline_betteroffstudio_jan-2024_brand-launch-2.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/covers/better-off-studio-launches-2.jpg", remote: "https://www.example.com/106915/1739977416-timeline_betteroffstudio_jan-2024_brand-launch-3.jpg?auto=format&fit=max&h=1000&q=85&w=1000" },
  { local: "/image/timeline/tracks/G6BuiHR2RESqrpDpCWCBnw.jpg", remote: "https://www.example.com/106915/1772288233-screenshot-2026-02-28-at-9-13-32-am.png?auto=format&fit=max&h=400&q=75&w=400" },
  { local: "/image/timeline/tracks/D9JlSiCiSoiXjO4I8yIPQA.jpg", remote: "https://www.example.com/106915/1771680182-a2105692966_16.jpg?auto=format&fit=max&h=400&q=75&w=400" },
  { local: "/image/timeline/tracks/cp0oebaQRJ2j-1qO0n09rw.jpg", remote: "https://www.example.com/106915/1772288034-screenshot-2026-02-28-at-9-13-14-am.png?auto=format&fit=max&h=400&q=75&w=400" },
  { local: "/image/timeline/tracks/Dg_eWD6zT8-GyFELmBRbdA.jpg", remote: "https://www.example.com/106915/1771680894-austin_cover.webp?auto=format&fit=max&h=400&q=75&w=400" },
  { local: "/image/timeline/tracks/PQKEBbECTSekZqT6x6Pr-g.jpg", remote: "https://www.example.com/106915/1771679924-badreligionstrangerthanfiction.jpg?auto=format&fit=max&h=400&q=75&w=400" },
];
