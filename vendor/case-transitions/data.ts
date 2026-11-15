import { BG_LOOKS, bgAfterTitle, bgImageSrc, bgShortTitle } from "./bgLooks";

export type Theme = {
  primary: string;
  secondary: string;
};

export type GalleryAlign = "center" | "left" | "right";

export type GalleryImage = {
  src: string;
  imageSize: { width: number; height: number };
  align: GalleryAlign;
  maxW: number;

  kind?: "image" | "video";
};

export type Project = {
  id: string;
  indexLabel: string;
  indexLine2: string;
  lines: [string, string];
  image: string;
  imageSize: { width: number; height: number };
  gallery: GalleryImage[];
  theme: Theme;
  type: string[];
  involvement: string[];
  date: string;
  tools: string[];
};

const BG_SIZE: Record<number, { width: number; height: number }> = {
  1: { width: 2048, height: 1637 },
  2: { width: 2048, height: 1637 },
  3: { width: 2048, height: 1637 },
  4: { width: 2048, height: 1637 },
  5: { width: 1122, height: 898 },
  6: { width: 2048, height: 1637 },
  7: { width: 1086, height: 868 },
};

export const HOME_THEME: Theme = { primary: "#EEEEEE", secondary: "#151417" };

const LOOK_THEMES: Theme[] = [
  { primary: "#1C1915", secondary: "#FECFC5" },
  { primary: "#DC9308", secondary: "#FFFFFF" },
  { primary: "#85F5BF", secondary: "#404E38" },
  { primary: "#F2F2F2", secondary: "#333333" },
  { primary: "#B2AD99", secondary: "#FFF72A" },
  { primary: "#0a1531", secondary: "#006ff7" },
  { primary: "#1C1915", secondary: "#CCCCCC" },
];

const GALLERY_PATTERN: { align: GalleryAlign; maxW: number }[] = [
  { align: "center", maxW: 1030 },
  { align: "right", maxW: 700 },
  { align: "center", maxW: 1030 },
  { align: "center", maxW: 1030 },
  { align: "left", maxW: 700 },
];

const LOOK_VIDEOS = Array.from({ length: 7 }, (_, i) => `/video/h-${i + 1}.mp4`);

const VIDEO_SIZE = { width: 1920, height: 1080 };

function galleryFor(projectIndex: number): GalleryImage[] {
  const images = GALLERY_PATTERN.map((slot, i) => {
    const n = 8 + ((projectIndex * 5 + i) % 15);
    return {
      src: bgImageSrc(n),
      imageSize: BG_SIZE[n] ?? { width: 2048, height: 1637 },
      align: slot.align,
      maxW: slot.maxW,
      kind: "image" as const,
    };
  });
  const videoSrc = LOOK_VIDEOS[projectIndex];
  if (!videoSrc) return images;
  return [
    ...images,
    {
      src: videoSrc,
      imageSize: VIDEO_SIZE,
      align: "center",
      maxW: 1030,
      kind: "video",
    },
  ];
}

const LOOK_TOOLS = [
  ["Cinema 4D", "Octane", "After-Effects"],
  ["Blender", "Substance", "After-Effects"],
  ["Houdini", "Octane", "Nuke"],
  ["Cinema 4D", "Redshift", "After-Effects"],
  ["Blender", "Three.js", "WebGL"],
  ["Unreal", "Octane", "After-Effects"],
  ["Cinema 4D", "Octane", "Figma"],
] as const;

function slugify(title: string) {
  return title
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function splitWords(text: string): [string, string] {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return [parts.slice(0, -1).join(" "), parts[parts.length - 1]];
  }
  return [text.trim(), ""];
}

function look(n: number): Project {
  const full = BG_LOOKS[n - 1] ?? BG_LOOKS[0];
  const title = bgShortTitle(full);
  const after = bgAfterTitle(full);
  const titleLines = splitWords(title);
  const subLines = splitWords(after);
  return {
    id: slugify(full),
    indexLabel: titleLines[0],
    indexLine2: titleLines[1],
    lines: subLines,
    image: bgImageSrc(n),
    imageSize: BG_SIZE[n] ?? { width: 2048, height: 1637 },
    gallery: galleryFor(n - 1),
    theme: LOOK_THEMES[n - 1] ?? HOME_THEME,
    type: ["Project Type:", `${after} look`, "for Studio"],
    involvement: ["Involvement:", "Art Direction / CGI", "& Motion Design"],
    date: "-2026",
    tools: [...(LOOK_TOOLS[n - 1] ?? LOOK_TOOLS[0])],
  };
}

export const PROJECTS: Project[] = [1, 2, 3, 4, 5, 6, 7].map(look);

export const PROJECT_COUNT = PROJECTS.length;

export const COPY = {
  freelance: ["Open For New Projects", "hello@studio.demo", "Studio City"] as const,
  services: ["3D CGI / Animation", "Interactive Experiences", "Web Development"] as const,
  socialLabel: "Studio:",
  social: [
    { label: "WEB", href: "#" },
    { label: "WK", href: "#" },
    { label: "CT", href: "#" },
  ],
  work: "WRK",
  about: "ABT",
  footerLeft: ["© studio", "demo"] as const,
  footerRight: ["Studio City", "studio.demo"] as const,
  studio: "#",
  intro: ["Studio", "City", "Demo", "Y/2026^"] as const,
  nxt: "NXT PROJ",
  nxtScroll: "Scroll",
};

export const PRELOAD = {
  frameMs: 100,
} as const;

export const SLIDER = {
  fov: 35,
  posZ: -3,
  near: 0.1,
  far: 100,
  pixelRatio: 1,
  segments: 30,
  planeHeightRatio: 0.539772,
  spacingRatio: 0.15,
  lerpDamping: 0.1,
  lerpPrecision: 0.009,
  deltaBaseHz: 60,
  wheelMacMultiplier: 0.4,
  wheelFirefoxMultiplier: 25,
  touchVelocityDamping: 0.08,
  touchVelocityMultiplier: 20,
  mouseDamping: 0.2,
  snapMs: 600,
  entryMs: 1800,
  entryStartPx: 129,
  focusWindow: 0.3,
  clickSlop: 8,
} as const;

export const OPEN = {
  centerMaxMs: 300,
  centerMinFactor: 0.01,
  centerDistPx: 200,
  rippleMs: 800,
  flipMs: 800,
  flipOffset: -0.6,
  fadeOutMs: 1000,
  fadeOutOffset: -1,
  scaleProgressMs: 900,
  scaleProgressOffset: -0.7,
  zoomMs: 1000,
  zoomOffset: -1,
  closeMs: 1500,
  desktopCols: 8,
  desktopColStart: 3,
  desktopColSpan: 4,
  mobileHeightRatio: 0.6,
  maxContainer: 2160,
  gap: 20,
  textFlipMs: 1000,
  textFlipDelayMs: 650,
  textFlipTitleDelayMs: 100,
  textFlipCloseMs: 1500,
  textSlideMs: 1200,
  textSlideMetaDelayMs: 400,
  pageScrollRangeRatio: 0.5,
  pageCurlStart: 0.5,
} as const;

export const CASE = {
  lerpDamping: 0.08,
  mouseMultiplier: 1.8,
  curlDamping: 0.03,
  curlDt: 0.06,
  curlTopVh: 0.8,
  curlTopH: 0.5,
  curlBotOffsetH: 0.3,
  curlBotH: 0.5,
  nxtFrom: 0.5,
  nextTitleShift: 0.3,
  nextSquareRatio: 0.5,
  nxtHeightRatio: 1.01,
  nxtCopyH: 100,
  galleryColStart: 2,
  galleryColSpan: 6,
  gallerySegments: 50,
  leaveMs: 1300,
} as const;

export function spaceXl2(vw: number) {
  if (vw >= 1680) return 200;
  if (vw >= 320) return 29.5294 + 0.101471 * vw;
  return 62;
}

export type Rect = { x: number; y: number; width: number; height: number };

export type CaseLayout = {
  hero: Rect;
  galleryCol: Rect;
  gallery: Rect[];
  nxtCopyY: number;
  nxtCopyH: number;
  nextY: number;
  nxtH: number;
  nextSquare: Rect;
  nextWrapper: Rect;
  maxY: number;
};

function gridMetrics(vw: number) {
  const desktop = vw >= 1024;
  const pad = vw >= 1680 ? 30 : vw >= 320 ? 17.64706 + 0.0073529 * vw : 20;
  const { gap, maxContainer } = OPEN;
  const cols = desktop ? OPEN.desktopCols : 4;
  const maxW = Math.min(vw, maxContainer);
  const originX = (vw - maxW) * 0.5;
  const inner = Math.max(maxW - pad * 2, 0);
  const colW = (inner - gap * (cols - 1)) / cols;
  return { desktop, pad, gap, cols, originX, colW };
}

function colRect(metrics: ReturnType<typeof gridMetrics>, start: number, span: number, y: number, height: number): Rect {
  const { originX, pad, colW, gap } = metrics;
  return {
    x: originX + pad + start * (colW + gap),
    y,
    width: span * colW + (span - 1) * gap,
    height,
  };
}

export function caseTeaserRect(vw: number, vh: number) {
  const desktop = vw >= 1024;
  const pad = vw >= 1680 ? 30 : vw >= 320 ? 17.64706 + 0.0073529 * vw : 20;
  const { gap, maxContainer } = OPEN;
  const cols = desktop ? OPEN.desktopCols : 4;
  const maxW = Math.min(vw, maxContainer);
  const originX = (vw - maxW) * 0.5;
  const inner = Math.max(maxW - pad * 2, 0);
  const colW = (inner - gap * (cols - 1)) / cols;
  if (desktop) {
    const start = OPEN.desktopColStart - 1;
    const span = OPEN.desktopColSpan;
    return {
      x: originX + pad + start * (colW + gap),
      y: 0,
      width: span * colW + (span - 1) * gap,
      height: vh,
    };
  }
  return { x: 0, y: 0, width: vw, height: vh * OPEN.mobileHeightRatio };
}

export function casePageLayout(vw: number, vh: number, gallery: GalleryImage[]): CaseLayout {
  const metrics = gridMetrics(vw);
  const hero = caseTeaserRect(vw, vh);
  const gap = spaceXl2(vw);
  const colStart = metrics.desktop ? CASE.galleryColStart - 1 : 0;
  const colSpan = metrics.desktop ? CASE.galleryColSpan : 4;
  const galleryCol = colRect(metrics, colStart, colSpan, 0, 0);
  const items: Rect[] = [];
  let y = hero.height + gap;
  gallery.forEach((image) => {
    const maxW = Math.min(image.maxW, galleryCol.width);
    const aspect = image.imageSize.height / Math.max(image.imageSize.width, 1);
    const width = maxW;
    const height = width * aspect;
    let x = galleryCol.x;
    if (image.align === "center") x += (galleryCol.width - width) * 0.5;
    else if (image.align === "right") x += galleryCol.width - width;
    items.push({ x, y, width, height });
    y += height + gap;
  });
  const nxtCopyH = CASE.nxtCopyH;
  const nxtCopyY = y;
  y += nxtCopyH + gap;
  const nextY = y;
  const nxtH = vh * CASE.nxtHeightRatio;
  const nextWrapper = {
    ...hero,
    y: nextY,
    height: nxtH,
  };
  const square = nextWrapper.width * CASE.nextSquareRatio;
  const nextSquare = {
    x: nextWrapper.x + (nextWrapper.width - square) * 0.5,
    y: nextY,
    width: square,
    height: square,
  };
  return {
    hero,
    galleryCol,
    gallery: items,
    nxtCopyY,
    nxtCopyH,
    nextY,
    nxtH,
    nextSquare,
    nextWrapper,
    maxY: nextY,
  };
}

export function nxtProgress(scrollY: number, nextY: number, vh: number) {
  const from = nextY - vh * CASE.nxtFrom;
  const span = Math.max(nextY - from, 1);
  return clamp01((scrollY - from) / span);
}

export function mixHex(a: string, b: string, t: number) {
  const pa = parseHex(a);
  const pb = parseHex(b);
  const k = clamp01(t);
  return `#${[0, 1, 2]
    .map((i) => Math.round(pa[i] + (pb[i] - pa[i]) * k).toString(16).padStart(2, "0"))
    .join("")}`;
}

function parseHex(color: string): [number, number, number] {
  const hex = color.replace("#", "");
  const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
  return [
    Number.parseInt(full.slice(0, 2), 16) || 0,
    Number.parseInt(full.slice(2, 4), 16) || 0,
    Number.parseInt(full.slice(4, 6), 16) || 0,
  ];
}

function clamp01(i: number) {
  return Math.min(Math.max(i, 0), 1);
}
