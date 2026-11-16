import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import gsap from "gsap";
import { CustomEase } from "gsap/CustomEase";
import { INTRO_MONTHS, MT_TRACKS, type TimelineTrack } from "./data";
import { timelineSession } from "./session";
import "./timeline.scss";

gsap.registerPlugin(CustomEase);
CustomEase.create(
  "snappy",
  "M0,0 C0.094,0.026 0.124,0.127 0.157,0.29 0.197,0.486 0.254,0.8 0.348,0.884 0.42,0.949 0.374,1 1,1",
);

const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

type TimelineUi = {
  hudOn: boolean;
  entered: boolean;
  audioOn: boolean;
  year: number;
  setYear: (y: number) => void;
};

const TimelineUiContext = createContext<TimelineUi | null>(null);

export function useTimelineUi() {
  const ctx = useContext(TimelineUiContext);
  if (!ctx) throw new Error("useTimelineUi must be used inside TimelineShell");
  return ctx;
}

function scrambleTo(el: HTMLElement, next: string, duration = 0.45) {
  let raf = 0;
  let stopped = false;
  const from = el.textContent || "";
  const len = Math.max(from.length, next.length);
  const start = performance.now();
  const tick = (now: number) => {
    if (stopped) return;
    const t = Math.min(1, (now - start) / (duration * 1000));
    let out = "";
    for (let i = 0; i < len; i++) {
      if (t > i / len) out += next[i] ?? "";
      else out += CHARS[(Math.random() * CHARS.length) | 0];
    }
    el.textContent = out;
    if (t < 1) raf = requestAnimationFrame(tick);
    else el.textContent = next;
  };
  raf = requestAnimationFrame(tick);
  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
  };
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 8 12" fill="none" aria-hidden>
      <path d="M8 6L0 0V12L8 6Z" className="fill-current" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 6 12" fill="none" aria-hidden>
      <rect x="2" y="12" width="2" height="12" transform="rotate(-180 2 12)" className="fill-current" />
      <rect x="6" y="12" width="2" height="12" transform="rotate(-180 6 12)" className="fill-current" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 12 10" fill="none" aria-hidden>
      <path d="M7.36101 9.48602L6.34101 8.53402L9.26501 5.42302H7.37235e-06V4.04602H9.26501L6.34101 0.935015L7.36101 1.4782e-05L11.747 4.74302L7.36101 9.48602Z" />
    </svg>
  );
}

function Logo({ year, compact }: { year: number; compact: boolean }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const first = useRef(true);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const exp = root.querySelectorAll<HTMLElement>(".js-r1, .js-r2, .js-r3");
    const cmp = root.querySelectorAll<HTMLElement>(".js-c1, .js-c2");
    const instant = first.current;
    first.current = false;
    const dur = instant ? 0 : 0.75;
    const ease = "power3.inOut";
    gsap.to(exp, {
      yPercent: compact ? -107 : 0,
      duration: dur,
      stagger: instant ? 0 : 0.035,
      ease,
      overwrite: true,
    });
    gsap.to(cmp, {
      yPercent: compact ? 0 : 107,
      duration: dur,
      stagger: instant ? 0 : 0.035,
      ease,
      overwrite: true,
    });
  }, [compact]);

  return (
    <div className={`timeline-logo${compact ? " is-compact" : ""}`} aria-hidden ref={rootRef}>
      <div className="timeline-logo__inner">
        <div className="timeline-logo__stack timeline-logo__expanded js-logo-size">
          <div className="timeline-logo__line js-i-line">
            <div className="relative flex">
              <div>C</div>
              <div className="js-r1">r</div>
              <div className="js-r1">e</div>
              <div className="js-r1">a</div>
              <div className="js-r1">t</div>
              <div className="js-r1">e</div>
            </div>
            <div className="relative flex">
              <div>M</div>
              <div className="js-r1">a</div>
              <div className="js-r1">t</div>
              <div className="js-r1">e</div>
            </div>
          </div>
          <div className="timeline-logo__line js-i-line" style={{ textTransform: "uppercase" }}>
            <div className="relative flex">
              {"THE".split("").map((c) => (
                <div className="js-r2" key={`t-${c}`}>
                  {c}
                </div>
              ))}
            </div>
            <div className="relative flex">
              {"STUDIO".split("").map((c) => (
                <div className="js-r2" key={`s-${c}`}>
                  {c}
                </div>
              ))}
            </div>
          </div>
          <div className="timeline-logo__line js-i-line" style={{ textTransform: "uppercase" }}>
            <div className="relative flex">
              <div className="relative flex overflow-hidden">
                {"(CMG".split("").map((c) => (
                  <div className="js-r3" key={`b-${c}`}>
                    {c}
                  </div>
                ))}
              </div>
              <div className="flex">
                /202
                <span className="inline-flex tabular-nums" style={{ margin: "0 -0.075em" }}>
                  {year}
                </span>
              </div>
              <div className="relative overflow-hidden">
                <div className="js-r3">)</div>
              </div>
            </div>
          </div>
        </div>
        <div className="timeline-logo__stack timeline-logo__compact js-logo-size">
          <div className="timeline-logo__line timeline-logo__line--tight js-i-line">
            <div className="relative flex overflow-hidden">
              {"(CMG)".split("").map((c, i) => (
                <div className="js-c1" key={`c1-${c}-${i}`}>
                  {c}
                </div>
              ))}
            </div>
          </div>
          <div className="timeline-logo__line js-i-line" style={{ textTransform: "uppercase" }}>
            <div className="relative flex overflow-hidden">
              {"CMG".split("").map((c) => (
                <div className="js-c2" key={`c2-${c}`}>
                  {c}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Music({
  enabled,
  autoplay,
  tracks,
}: {
  enabled: boolean;
  autoplay: boolean;
  tracks: TimelineTrack[];
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(true);
  const track = tracks[i];
  const shouldPlay = enabled && autoplay && !paused;

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !track) return;

    if (!autoplay) {
      el.pause();
      el.removeAttribute("src");
      el.load();
      return;
    }

    el.volume = 0.7;
    const next = new URL(track.mp3, window.location.href).href;
    if (el.src !== next) {
      el.src = track.mp3;
      el.load();
    }
    if (shouldPlay) el.play().catch(() => { });
    else el.pause();
  }, [track, shouldPlay, autoplay]);

  useEffect(() => {
    if (autoplay && enabled) setPaused(false);
    else setPaused(true);
  }, [autoplay, enabled]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  if (!track) return null;

  return (
    <div className={`timeline-music${paused ? " is-paused" : ""}${enabled ? " is-on" : ""}`}>
      <button
        type="button"
        className="timeline-music__btn"
        aria-label={paused ? `Play ${track.artist} - ${track.title}` : `Pause ${track.artist} - ${track.title}`}
        onClick={() => setPaused((v) => !v)}
      >
        <div className="timeline-music__hover" />
        <div className="timeline-music__thumb">
          <img src={track.thumb} alt="" draggable={false} />
          <div className="timeline-music__icon">{paused ? <PlayIcon /> : <PauseIcon />}</div>
        </div>
        <div className="timeline-music__marquee">
          <div className="timeline-music__run">
            <span className="timeline-music__txt">
              {track.artist} - {track.title}
              <span style={{ marginLeft: "1.5rem" }}>/</span>
            </span>
            <span className="timeline-music__txt" aria-hidden>
              {track.artist} - {track.title}
              <span style={{ marginLeft: "1.5rem" }}>/</span>
            </span>
          </div>
          <div className="timeline-music__run" aria-hidden>
            <span className="timeline-music__txt">
              {track.artist} - {track.title}
              <span style={{ marginLeft: "1.5rem" }}>/</span>
            </span>
            <span className="timeline-music__txt">
              {track.artist} - {track.title}
              <span style={{ marginLeft: "1.5rem" }}>/</span>
            </span>
          </div>
        </div>
      </button>
      <ul className="timeline-music__list">
        {tracks.map((t, idx) => (
          <li key={t.id}>
            <button
              type="button"
              className="timeline-music__item"
              onClick={() => {
                setI(idx);
                setPaused(false);
              }}
            >
              <div className="timeline-music__item-thumb">
                <img src={t.thumb} alt="" draggable={false} />
              </div>
              <div className="timeline-music__item-copy">
                <span>{t.title}</span>
                <span>{t.artist}</span>
              </div>
            </button>
          </li>
        ))}
      </ul>
      <audio ref={audioRef} preload="none" loop />
    </div>
  );
}

function MonthCol({ months }: { months: readonly (typeof INTRO_MONTHS)[number][] }) {
  return (
    <div>
      {months.map((m) => (
        <div key={m.title} className="timeline-intro__month">
          <div className="js-text" data-text={m.title}>
            {m.title}
          </div>
          <div
            className="timeline-intro__tags js-text"
            data-text={m.tags.map((t) => `${t.tag.toUpperCase()} (${t.count})`).join("\n")}
          >
            {m.tags.map((t) => (
              <div key={t.tag}>
                {t.tag.toUpperCase()} ({t.count})
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function TimelineShell({ children }: { children: ReactNode }) {
  const introRef = useRef<HTMLDivElement>(null);
  const loadedRef = useRef<HTMLDivElement>(null);
  const ctaRef = useRef<HTMLDivElement>(null);
  const spaceRef = useRef<HTMLDivElement>(null);
  const [year, setYear] = useState(() => new Date().getFullYear() % 10);
  const [entered, setEntered] = useState(timelineSession.entered);
  const [hudOn, setHudOn] = useState(timelineSession.entered);
  const [audioOn, setAudioOn] = useState(timelineSession.audioOn);
  const [showIntro] = useState(!timelineSession.entered);
  const [introDone, setIntroDone] = useState(false);
  const enteringRef = useRef(false);
  const leftMonths = INTRO_MONTHS.slice(0, 7);
  const rightMonths = INTRO_MONTHS.slice(7);

  useEffect(() => {
    if (!showIntro || entered) return;
    const intro = introRef.current;
    const loaded = loadedRef.current;
    const cta = ctaRef.current;
    const space = spaceRef.current;
    const logo = document.querySelector<HTMLElement>(".timeline-logo");
    if (!intro || !loaded || !cta || !space || !logo) return;

    let cancelled = false;
    const cancels: Array<() => void> = [];
    const maskLines = logo.querySelectorAll<HTMLElement>(".timeline-logo__expanded .js-i-line");

    const run = () => {
      if (cancelled) return;
      gsap.set(".timeline-stage, .timeline-surf", { autoAlpha: 0 });
      gsap.set(".js-i-slide", { yPercent: 105 });

      const lines = [...intro.querySelectorAll<HTMLElement>(".js-text")].filter((el) => el !== loaded);
      gsap.set(cta, { autoAlpha: 0 });
      const sizes = [...logo.querySelectorAll<HTMLElement>(".js-logo-size")];
      const sizeEl = sizes[0];
      const logoH = sizeEl?.getBoundingClientRect().height ?? 0;
      space.style.height = `${logoH}px`;
      const logoBox = space.getBoundingClientRect();
      gsap.set(logo, { top: logoBox.top });

      lines.forEach((el) => {
        cancels.push(scrambleTo(el, el.dataset.text || el.textContent || "", 0.7));
      });
      cancels.push(scrambleTo(loaded, "Loaded", 0.6));
      gsap.to(cta, { autoAlpha: 1, duration: 0.5, delay: 0.4, ease: "power1.out" });
      gsap.from(maskLines, {
        yPercent: 105,
        clipPath: "inset(0 0 100% 0)",
        duration: 1.5,
        stagger: 0.1,
        ease: "snappy",
        overwrite: true,
        onComplete() {
          if (!cancelled) gsap.set(maskLines, { clearProps: "yPercent,clipPath" });
        },
      });
    };

    if (document.fonts?.ready) {
      document.fonts.ready.then(run).catch(run);
    } else {
      run();
    }

    return () => {
      cancelled = true;
      gsap.killTweensOf(maskLines);
      cancels.forEach((stop) => stop());
    };
  }, [showIntro, entered]);

  const enter = (withSound: boolean) => {
    if (entered || enteringRef.current) return;
    enteringRef.current = true;
    setAudioOn(withSound);
    timelineSession.entered = true;
    timelineSession.audioOn = withSound;
    const intro = introRef.current;
    const cta = ctaRef.current;
    const logo = document.querySelector<HTMLElement>(".timeline-logo");
    const stage = document.querySelector<HTMLElement>(".timeline-stage");
    const slides = [...document.querySelectorAll<HTMLElement>(".js-flip-target")].filter((el) => {
        const b = el.getBoundingClientRect();
        return b.top < window.innerHeight && b.left < window.innerWidth && b.width > 40;
      });
    const nav = [...document.querySelectorAll<HTMLElement>(".js-i-slide")];
    if (!intro || !logo) {
      enteringRef.current = false;
      return;
    }

    gsap.killTweensOf(logo.querySelectorAll(".js-c1, .js-c2, .js-r1, .js-r2, .js-r3, .js-i-line"));
    const maskLines = logo.querySelectorAll<HTMLElement>(".timeline-logo__expanded .js-i-line");
    gsap.set(maskLines, { yPercent: 0, clipPath: "none", overwrite: true });
    gsap.set(logo.querySelectorAll(".js-r1, .js-r2, .js-r3"), { yPercent: 0, overwrite: true });

    slides.forEach((el) => {
      const top = el.getBoundingClientRect().top;
      gsap.set(el, { y: -(top - window.innerHeight) });
    });
    gsap.set(nav, { yPercent: 105 });
    if (stage) gsap.set(stage, { autoAlpha: 1 });

    setEntered(true);
    setHudOn(true);

    const tl = gsap.timeline({
      defaults: { ease: "expo.out" },
      onComplete: () => {
        intro.classList.add("is-done");
        gsap.set(logo, { top: "1.5rem" });
        gsap.set(nav, { yPercent: 0, y: 0, overwrite: true });
        gsap.set(logo.querySelectorAll(".js-r1, .js-r2, .js-r3"), { yPercent: 0 });
        setIntroDone(true);
      },
    });

    const texts = [...intro.querySelectorAll<HTMLElement>(".js-text")];
    texts.forEach((el, i) => {
      tl.add(() => scrambleTo(el, "", 0.35), i * 0.02);
    });
    if (cta) tl.to(cta, { autoAlpha: 0, duration: 0.4, ease: "power1.out" }, 0);

    slides.forEach((el, i) => {
      tl.to(el, { y: 0, duration: 1.5, ease: "expo.out" }, 0.5 + i * 0.075);
    });
    tl.to(nav, { yPercent: 0, duration: 1.5, stagger: 0.1, ease: "expo.out" }, 0.75);
    tl.to(logo, { top: "1.5rem", duration: 1.5, ease: "expo.out" }, 0.25);
    tl.set(intro, { pointerEvents: "none" }, 1);
  };

  useEffect(() => {
    if (!audioOn) return;
    const click = new Audio("/assets/audio/click.mp3");
    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest("a, button, [role='button'], [data-url]")) {
        click.currentTime = 0;
        click.play().catch(() => { });
      }
    };
    window.addEventListener("click", onClick);
    return () => window.removeEventListener("click", onClick);
  }, [audioOn]);

  const ui: TimelineUi = { hudOn, entered, audioOn, year, setYear };

  return (
    <TimelineUiContext.Provider value={ui}>
      <div className={`timeline${showIntro && !entered ? " is-waiting" : ""}`}>
        <div className="timeline-noise" />

        <header className="timeline-nav">
          <div className="timeline-nav__brand">
            <div className="timeline-nav__logo-clip">
              <div className="timeline-nav__logo js-i-slide" aria-label="Studio home">
                studio
              </div>
            </div>
            <nav className="timeline-nav__row" aria-label="Main navigation">
              <span className="timeline-nav__link js-i-slide is-active">Timeline</span>
            </nav>
          </div>
        </header>

        <Logo year={year} compact={false} />
        <Music enabled={hudOn} autoplay={audioOn} tracks={MT_TRACKS} />

        {children}

        {showIntro && (
          <div className={`timeline-intro${introDone ? " is-done" : ""}`} ref={introRef}>
            <div className="timeline-max timeline-intro__grid timeline-label">
              <div className="timeline-intro__loaded js-text" ref={loadedRef}>
                Loading...
              </div>
              <div className="timeline-intro__cols">
                <MonthCol months={leftMonths} />
                <MonthCol months={rightMonths} />
              </div>
            </div>
            <div className="timeline-intro__cta" ref={ctaRef}>
              <div className="timeline-intro__space" ref={spaceRef} />
              <button type="button" className="timeline-intro__enter" onClick={() => enter(true)}>
                <span>Enter with sound</span>
                <ArrowIcon />
              </button>
              <button type="button" className="timeline-intro__quiet" onClick={() => enter(false)}>
                ...or without
              </button>
            </div>
          </div>
        )}
      </div>
    </TimelineUiContext.Provider>
  );
}
