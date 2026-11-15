
import {
  CADRE_MAX,
  COPIES,
  ORIGINAL_LINKS,
  PHYSICS,
  type LoopItem,
} from "./data";

export type VerticalLoopApi = {
  destroy: () => void;
};

type HostEls = {
  container: HTMLElement;
  content: HTMLElement;
  cadre: HTMLElement;
  items?: readonly LoopItem[];
};

type CachedImage = {
  url: string;
  width: number;
  height: number;
};

function escapeHTML(str: string): string {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

function detectMobile(): boolean {
  return (
    "ontouchstart" in window ||
    navigator.maxTouchPoints > 0 ||
    window.innerWidth <= 1024
  );
}

function cadreMaxEdge(): number {
  const w = window.innerWidth;
  if (w <= 480) return CADRE_MAX.small;
  if (w <= 768) return CADRE_MAX.mobile;
  if (w <= 1024) return CADRE_MAX.tablet;
  return CADRE_MAX.desktop;
}

export function createVerticalLoop(els: HostEls): VerticalLoopApi {
  const { container, content, cadre } = els;
  const originalLinks = els.items ?? ORIGINAL_LINKS;

  const isMobile = detectMobile();
  const profile = isMobile ? PHYSICS.mobile : PHYSICS.desktop;

  let currentActiveLink: HTMLAnchorElement | null = null;
  let links: HTMLAnchorElement[] = [];
  let isHovering = false;
  const imageCache = new Map<string, CachedImage>();
  let currentCadreUrl: string | null = null;

  let scrollSpeed = 0;
  let targetScrollSpeed = 0;
  let currentPosition = 0;
  let singleCopyHeight = 0;
  let rafId: number | null = null;
  let scrollTimeout: ReturnType<typeof setTimeout> | undefined;

  const friction = profile.friction;
  const maxSpeed = profile.maxSpeed;

  const hoverCleanups: Array<() => void> = [];

  function applyCadreSize(width: number, height: number) {
    if (!(width > 0 && height > 0)) return;
    const max = cadreMaxEdge();
    const aspect = width / height;
    let w: number;
    let h: number;
    if (aspect >= 1) {
      w = max;
      h = max / aspect;
    } else {
      h = max;
      w = max * aspect;
    }
    cadre.style.width = `${Math.round(w)}px`;
    cadre.style.height = `${Math.round(h)}px`;
  }

  function preloadImage(url: string): Promise<CachedImage> {
    return new Promise((resolve, reject) => {
      const cached = imageCache.get(url);
      if (cached) {
        resolve(cached);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const entry: CachedImage = {
          url,
          width: img.naturalWidth,
          height: img.naturalHeight,
        };
        imageCache.set(url, entry);
        resolve(entry);
      };
      img.onerror = reject;
      img.src = url;
    });
  }

  function preloadImportantImages() {
    originalLinks.slice(0, 5).forEach((link) => {
      void preloadImage(link.img);
    });
  }

  async function setCadreImage(imageUrl: string | null) {
    if (!imageUrl) return;
    cadre.classList.add("loading");
    try {
      const entry = imageCache.get(imageUrl) ?? (await preloadImage(imageUrl));
      cadre.style.backgroundImage = `url('${entry.url}')`;
      applyCadreSize(entry.width, entry.height);
      currentCadreUrl = imageUrl;
    } catch {
      cadre.style.backgroundImage = "none";
      currentCadreUrl = null;
    } finally {
      cadre.classList.remove("loading");
    }
  }

  function onWindowResize() {
    updateDimensions();
    if (!currentCadreUrl) return;
    const entry = imageCache.get(currentCadreUrl);
    if (entry) applyCadreSize(entry.width, entry.height);
  }

  function updateDimensions() {
    const count = originalLinks.length;
    if (links.length >= count * 2) {
      const firstSetFirstLink = links[0];
      const secondSetFirstLink = links[count];
      const top1 = firstSetFirstLink.getBoundingClientRect().top;
      const top2 = secondSetFirstLink.getBoundingClientRect().top;
      singleCopyHeight = top2 - top1;
    } else {
      singleCopyHeight = content.scrollHeight / COPIES;
    }
  }

  function generateContent() {
    let html = "";
    for (let i = 0; i < COPIES; i++) {
      originalLinks.forEach((link, index) => {
        const href =
          link.link && link.link.trim() !== "" ? escapeHTML(link.link) : "#";
        const text = escapeHTML(link.text);
        const subtitle = escapeHTML(link.subtitle);
        const img = escapeHTML(link.img);
        html += `<a href="${href}" target="_blank" rel="noopener noreferrer" data-img="${img}" data-set="${i}" data-index="${index}"><span class="vloop__title">${text}</span><span class="vloop__subtitle">${subtitle}</span></a>`;
      });
    }
    content.innerHTML = html;
    links = Array.from(content.querySelectorAll("a"));
    requestAnimationFrame(() => updateDimensions());
  }

  function activateCenterLink() {
    if (isHovering) return;

    const centerY = window.innerHeight / 2;
    let closestLink: HTMLAnchorElement | null = null;
    let minDistance = Infinity;

    for (let i = 0; i < links.length; i++) {
      const link = links[i];
      const rect = link.getBoundingClientRect();
      if (rect.bottom >= 0 && rect.top <= window.innerHeight) {
        const linkCenterY = rect.top + rect.height / 2;
        const distance = Math.abs(linkCenterY - centerY);
        if (distance < minDistance) {
          minDistance = distance;
          closestLink = link;
        }
      }
    }

    if (closestLink && closestLink !== currentActiveLink) {
      links.forEach((l) => l.classList.remove("active-auto", "active-touch"));
      const activeClass = isMobile ? "active-touch" : "active-auto";
      closestLink.classList.add(activeClass);
      const imageUrl = closestLink.getAttribute("data-img");
      void setCadreImage(imageUrl);
      currentActiveLink = closestLink;
    }
  }

  function setupHoverEffects() {
    links.forEach((link) => {
      const onEnter = () => {
        isHovering = true;
        const imageUrl = link.getAttribute("data-img");
        void setCadreImage(imageUrl);
      };
      const onLeave = () => {
        isHovering = false;
      };
      link.addEventListener("mouseenter", onEnter);
      link.addEventListener("mouseleave", onLeave);
      hoverCleanups.push(() => {
        link.removeEventListener("mouseenter", onEnter);
        link.removeEventListener("mouseleave", onLeave);
      });
    });
  }

  let isDragging = false;
  let lastY = 0;
  let lastTime = Date.now();

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY * PHYSICS.wheelScale;
    targetScrollSpeed = Math.max(Math.min(delta, maxSpeed), -maxSpeed);
    clearTimeout(scrollTimeout);
    scrollTimeout = setTimeout(() => {
      targetScrollSpeed = 0;
    }, PHYSICS.wheelIdleMs);
  };

  const onTouchStart = (e: TouchEvent) => {
    isDragging = true;
    lastY = e.touches[0].clientY;
    lastTime = Date.now();
    targetScrollSpeed = 0;
    scrollSpeed = 0;
  };

  const onTouchMove = (e: TouchEvent) => {
    if (!isDragging) return;
    const currentY = e.touches[0].clientY;
    const deltaY = lastY - currentY;
    currentPosition += deltaY;
    const now = Date.now();
    const dt = Math.max(now - lastTime, 1);
    const v = (deltaY / dt) * PHYSICS.touchVelocityScale;
    targetScrollSpeed = Math.max(Math.min(v, maxSpeed), -maxSpeed);
    lastY = currentY;
    lastTime = now;
  };

  const endTouch = () => {
    if (!isDragging) return;
    isDragging = false;
    clearTimeout(scrollTimeout);
    scrollTimeout = setTimeout(() => {
      targetScrollSpeed = 0;
    }, PHYSICS.touchIdleMs);
  };

  function setupScrollHandlers() {
    container.addEventListener("wheel", onWheel, { passive: false });
    container.addEventListener("touchstart", onTouchStart, { passive: true });
    container.addEventListener("touchmove", onTouchMove, { passive: true });
    container.addEventListener("touchend", endTouch, { passive: true });
    container.addEventListener("touchcancel", endTouch, { passive: true });
  }

  function startAnimation() {
    const animate = () => {
      scrollSpeed += (targetScrollSpeed - scrollSpeed) * PHYSICS.speedLerp;
      if (Math.abs(targetScrollSpeed) < 0.1) {
        scrollSpeed *= friction;
      }
      currentPosition += scrollSpeed;
      if (singleCopyHeight > 0) {
        currentPosition =
          ((currentPosition % singleCopyHeight) + singleCopyHeight) %
          singleCopyHeight;
      }
      content.style.transform = `translate3d(0, ${-currentPosition}px, 0)`;
      if (!isHovering) {
        activateCenterLink();
      }
      rafId = requestAnimationFrame(animate);
    };
    animate();
  }

  generateContent();
  preloadImportantImages();
  setupHoverEffects();
  setupScrollHandlers();

  const resizeObserver = new ResizeObserver(() => {
    updateDimensions();
  });
  resizeObserver.observe(content);
  window.addEventListener("resize", onWindowResize);

  if (originalLinks.length > 0) {
    void setCadreImage(originalLinks[0].img);
  }
  startAnimation();

  return {
    destroy() {
      if (rafId != null) cancelAnimationFrame(rafId);
      clearTimeout(scrollTimeout);
      resizeObserver.disconnect();
      window.removeEventListener("resize", onWindowResize);
      container.removeEventListener("wheel", onWheel);
      container.removeEventListener("touchstart", onTouchStart);
      container.removeEventListener("touchmove", onTouchMove);
      container.removeEventListener("touchend", endTouch);
      container.removeEventListener("touchcancel", endTouch);
      hoverCleanups.forEach((fn) => fn());
      hoverCleanups.length = 0;
      content.innerHTML = "";
      cadre.style.backgroundImage = "";
      cadre.style.width = "";
      cadre.style.height = "";
      cadre.classList.remove("loading");
    },
  };
}
