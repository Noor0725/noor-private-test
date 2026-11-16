import { Fragment, useEffect, useMemo, useRef } from "react";
import { MT_PHYSICS, MT_SLIDES, timelineStickLabels } from "./data";
import { createTimelineCarousel, type TimelineHandle } from "./engine";
import { useTimelineUi } from "./TimelineShell";

export default function TimelineView() {
  const rootRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<TimelineHandle | null>(null);
  const { hudOn, setYear } = useTimelineUi();

  const labels = useMemo(() => timelineStickLabels(), []);

  const labelWidth = useMemo(
    () =>
      labels.reduce((m, l, i) => {
        const next = labels[i + 1]?.index ?? MT_SLIDES.length * MT_PHYSICS.stickImagesPerBeat;
        return Math.max(m, next);
      }, 0) * MT_PHYSICS.stickLabelStep,
    [labels],
  );

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const engine = createTimelineCarousel(root, { onYear: setYear });
    engineRef.current = engine;
    if (hudOn) engine.setEnabled(true);
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // hudOn is applied in the next effect so a late enter still enables
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setYear]);

  useEffect(() => {
    engineRef.current?.setEnabled(hudOn);
  }, [hudOn]);

  return (
    <div ref={rootRef}>
      <div className="timeline-stage">
        <div className="timeline-carousel">
          <div className="timeline-slides">
            {[0, 1].map((copy) => (
              <Fragment key={copy}>
                {MT_SLIDES.map((slide, i) => (
                  <article
                    key={`${copy}-${slide.id}`}
                    className="timeline-slide"
                    data-url={`/articles/${slide.slug}`}
                    data-index={i}
                    data-first-year={slide.firstYear ? String(slide.year % 10) : undefined}
                  >
                    <div className="timeline-slide__content">
                      <div className="timeline-slide__index">
                        <span>{i + 1}</span>
                      </div>
                      <div
                        className="timeline-slide__media js-flip-target"
                        style={{ ["--aspect" as string]: String(1 / slide.aspect) }}
                      >
                        <figure className={`timeline-slide__fill${slide.src || slide.video ? " is-loaded" : ""}`}>
                          {slide.video ? (
                            <video src={slide.video} muted loop playsInline />
                          ) : (
                            <img src={slide.src} alt={slide.title} draggable={false} />
                          )}
                          <div className="timeline-slide__bg" style={{ backgroundColor: slide.bg }} />
                        </figure>
                      </div>
                      <div className="timeline-slide__tag">
                        <span>
                          {slide.title}
                          <em>{slide.subtitle}</em>
                        </span>
                      </div>
                    </div>
                  </article>
                ))}
              </Fragment>
            ))}
          </div>
        </div>
      </div>

      <div className={`timeline-sticks${hudOn ? " is-on" : ""}`}>
        <div className="timeline-sticks__host">
          <canvas className="timeline-sticks__canvas" />
          <div className="timeline-sticks__labels" aria-hidden>
            <div className="timeline-sticks__track">
              {[0, 1].map((copy) => (
                <div
                  key={copy}
                  className="timeline-sticks__copy"
                  style={{ left: copy ? labelWidth : 0, width: labelWidth }}
                >
                  {labels.map((l) => (
                    <span
                      key={`${copy}-${l.index}`}
                      className="timeline-sticks__lbl"
                      style={{ left: l.index * MT_PHYSICS.stickLabelStep }}
                    >
                      {l.text}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
