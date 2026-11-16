import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { projects } from "./data";

function LiamHome() {
  const listRef = useRef<HTMLUListElement>(null);
  const bandRef = useRef<HTMLDivElement>(null);
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const active = Boolean(activeSlug);
  const backgroundSlug = activeSlug ?? projects[0]?.slug ?? null;

  useEffect(() => {
    projects.forEach((project) => {
      const img = new Image();
      img.src = project.images[0];
    });
  }, []);

  useEffect(() => {
    const band = bandRef.current;
    if (!band) return;

    if (!activeSlug || !listRef.current) {
      band.style.opacity = "0";
      return;
    }

    const row = listRef.current.querySelector(
      `.bt-project[data-slug="${activeSlug}"]`
    ) as HTMLElement | null;
    if (!row) {
      band.style.opacity = "0";
      return;
    }

    const rect = row.getBoundingClientRect();
    const bandHeight = 18;
    const top = rect.top + (rect.height - bandHeight) / 2;
    band.style.opacity = "1";
    band.style.height = `${bandHeight}px`;
    band.style.transform = `translate3d(0, ${top}px, 0)`;
  }, [activeSlug]);

  useEffect(() => {
    if (!activeSlug) return;
    const onScroll = () => {
      const band = bandRef.current;
      const row = listRef.current?.querySelector(
        `.bt-project[data-slug="${activeSlug}"]`
      ) as HTMLElement | null;
      if (!band || !row) return;
      const rect = row.getBoundingClientRect();
      const bandHeight = 18;
      const top = rect.top + (rect.height - bandHeight) / 2;
      band.style.height = `${bandHeight}px`;
      band.style.transform = `translate3d(0, ${top}px, 0)`;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [activeSlug]);

  return (
    <div
      className={`bt-home ${active ? "is-active" : ""}`}
      onMouseLeave={() => setActiveSlug(null)}
    >
      <div className="bt-home-bg" aria-hidden="true">
        {projects.map((project) => (
          <img
            key={project.slug}
            src={project.images[0]}
            alt=""
            className={project.slug === backgroundSlug ? "is-active" : ""}
            draggable={false}
          />
        ))}
        <div className="bt-home-bg-veil" />
      </div>

      <div ref={bandRef} className="bt-hover-band" aria-hidden="true" />

      <ul ref={listRef} className="bt-projects bt-fade-in">
        {projects.map((project) => {
          const isHovered = project.slug === activeSlug;
          return (
            <li key={project.slug}>
              <Link
                to={`/collection/${project.slug}`}
                data-slug={project.slug}
                className={`bt-project ${isHovered ? "is-hovered" : ""}`}
                onMouseEnter={() => setActiveSlug(project.slug)}
              >
                <span className="bt-project-title">{project.title}</span>
                <span className="bt-project-client">{project.client}</span>
                <span className="bt-project-industry">{project.industry}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default LiamHome;
