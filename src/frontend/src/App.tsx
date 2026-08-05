import { useEffect, useMemo, useRef, useState } from "react";

/**
 * Clover Clock
 *
 * A monochrome clover clock with a live red hour highlight over the 12 Greek
 * letter pairs and a digital HH:MM:SS readout. Pure dial style — no moving
 * hands over the clover center.
 *
 * Behavior:
 *   RULE 1 SECONDS — one of the 60 scattered clovers is hidden each second,
 *     sweeping clockwise once per minute (a "seconds hole").
 *   RULE 2 QUARTER-MINUTE — exactly one of the 4 off-leaf corner pairs
 *     (αν/δπ/ητ/κχ) is red at a time, advancing every 15 seconds.
 *   RULE 3 HOURS — for hours 1/2/4/5/7/8/10/11 the active on-leaf pair is red
 *     and the other 7 on-leaf pairs are white.
 *   RULE 4 SPECIAL HOURS 12/3/6/9 — no on-leaf pair is red; all 4 corner
 *     clovers turn blue and each displays its hour number in white.
 *
 * The nft_1 SVG is inlined so its `<text>` elements can be recolored and its
 * scattered clover groups can be hidden.
 */

/**
 * Hour → SVG `<text>` element id, in clockwise order starting at the top (12).
 * Mapping derived from the inlined SVG markup (see public/assets/nft_1.svg).
 */
const HOUR_TEXT_IDS: Record<number, string> = {
  12: "text26136-6",
  1: "text26136-6-6",
  2: "text26136-6-6-0",
  3: "text26136-5-6-3",
  4: "text26136-5-6-3-0",
  5: "text26136-5-6-3-0-0",
  6: "text26136-5-6-1-9-3",
  7: "text26136-5-6-1-9-3-1",
  8: "text26136-5-6-1-9-3-1-8",
  9: "text26136-5-6-1-1-9-9",
  10: "text26136-5-6-1-1-9-9-0",
  11: "text26136-5-6-1-1-9-9-0-6",
};

/** Greek letter pair for each hour, for the legend / a11y description. */
const HOUR_PAIRS: Record<number, string> = {
  12: "αν",
  1: "βξ",
  2: "γο",
  3: "δπ",
  4: "ερ",
  5: "ζσ",
  6: "ητ",
  7: "θυ",
  8: "ιφ",
  9: "κχ",
  10: "λψ",
  11: "μω",
};

/** Off-leaf (corner) hours: the 4 cardinal positions. */
const CORNER_HOURS = new Set([12, 3, 6, 9]);

/** On-leaf hours: the 8 non-cardinal positions. */
const ON_LEAF_HOURS = [1, 2, 4, 5, 7, 8, 10, 11];

/** Off-leaf pair id by quarter-minute range (00-14, 15-29, 30-44, 45-59). */
const QUARTER_PAIR_IDS = [
  "text26136-6", // αν = 12
  "text26136-5-6-3", // δπ = 3
  "text26136-5-6-1-9-3", // ητ = 6
  "text26136-5-6-1-1-9-9", // κχ = 9
];

/** Corner clover group ids (the 4 corner clovers in layer1/layer2). */
const CORNER_CLOVER_IDS = ["g969", "g969-2", "g969-3", "g969-4"];

/** Corner text element ids, in the same order as CORNER_CLOVER_IDS (tl, tr, bl, br). */
const CORNER_TEXT_IDS = [
  "corner-text-tl",
  "corner-text-tr",
  "corner-text-bl",
  "corner-text-br",
];

/** Hour number displayed on each corner clover during 12/3/6/9 (tl=12, tr=3, bl=6, br=9). */
const CORNER_HOUR_BY_INDEX: Record<number, number> = {
  0: 12,
  1: 3,
  2: 6,
  3: 9,
};

/** Red accent used for the active hour and the seconds digit. */
const RED = "oklch(0.62 0.24 27)";

/** Blue accent used for the 4 corner clovers during hours 12/3/6/9. */
const BLUE = "oklch(0.55 0.22 250)";

/** White used for the inactive on-leaf pairs during on-leaf hours. */
const WHITE = "#ffffff";

/** Black used to reset corner clovers and off-leaf pairs. */
const BLACK = "#000000";

/** Center of the viewBox, used to sort scattered clovers by angle. */
const CENTER_X = 105;
const CENTER_Y = 148.5;

/** Pad a number to two digits for the digital readout. */
const pad = (n: number) => n.toString().padStart(2, "0");

/** One clock "now" snapshot, captured once per tick. */
interface ClockTime {
  hours: number;
  minutes: number;
  seconds: number;
}

/** Read the current time as a clock snapshot. */
function readClock(now: Date): ClockTime {
  return {
    hours: now.getHours(),
    minutes: now.getMinutes(),
    seconds: now.getSeconds(),
  };
}

/** Fetch and inline the nft_1 SVG asset so its inner elements can be manipulated. */
async function fetchInlineSvg(): Promise<string> {
  const res = await fetch("/assets/nft_1.svg");
  if (!res.ok) throw new Error("Failed to load nft_1.svg");
  return res.text();
}

/**
 * Compute the angle (in radians, 0 = 12 o'clock, increasing clockwise) of a
 * point relative to the clover center. Used to sort scattered clovers into a
 * fixed clockwise order starting at 12 o'clock.
 */
function angleFromCenter(x: number, y: number): number {
  // atan2(dx, -dy) puts 0 at the top (12 o'clock) and increases clockwise.
  const dx = x - CENTER_X;
  const dy = y - CENTER_Y;
  let a = Math.atan2(dx, -dy);
  if (a < 0) a += 2 * Math.PI;
  return a;
}

export default function App() {
  const [svgMarkup, setSvgMarkup] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [now, setNow] = useState<ClockTime>(() => readClock(new Date()));

  const svgHostRef = useRef<HTMLDivElement>(null);

  // Inline the nft_1 SVG once on mount.
  useEffect(() => {
    let cancelled = false;
    setLoadError(false);
    fetchInlineSvg()
      .then((markup) => {
        if (!cancelled) setSvgMarkup(markup);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Tick the clock every 250ms to keep the highlight and readout live. Date is
  // read fresh every tick so timing stays drift-free.
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(readClock(new Date()));
    }, 250);
    return () => window.clearInterval(id);
  }, []);

  // RULE 1 SECONDS — hide exactly one of the 60 scattered clovers each second.
  // The 60 scattered clovers (g1361-2* groups in layer4) are sorted clockwise by
  // angle around the clover center (105, 148.5) starting at 12 o'clock, giving a
  // fixed order 0-59. At second S, clover index S is hidden (opacity 0) and the
  // other 59 are shown (opacity 1). One hole, one lap per minute. The sorted
  // order is computed once per SVG load and cached on the host element.
  // biome-ignore lint/correctness/useExhaustiveDependencies: svgMarkup must re-trigger this effect so the freshly-rendered scattered clovers get their opacity set after the SVG loads.
  useEffect(() => {
    const host = svgHostRef.current;
    if (!host) return;

    // Collect all scattered clover groups (g1361-2*). The prior attempt appended
    // g1361-2-601..608, so the selector matches all g1361-2* ids.
    const groups = Array.from(
      host.querySelectorAll<SVGGElement>('[id^="g1361-2"]'),
    );

    // Compute and cache the clockwise sort order once per SVG load.
    let order = host.dataset.secondsOrder;
    if (!order) {
      const indexed = groups.map((g, i) => {
        const bbox = g.getBBox();
        const cx = bbox.x + bbox.width / 2;
        const cy = bbox.y + bbox.height / 2;
        return { i, angle: angleFromCenter(cx, cy) };
      });
      indexed.sort((a, b) => a.angle - b.angle);
      order = indexed.map((e) => e.i).join(",");
      host.dataset.secondsOrder = order;
    }
    const sortedIndices = order.split(",").map(Number);

    // Hide exactly the clover at index now.seconds; show the other 59.
    for (let pos = 0; pos < sortedIndices.length; pos++) {
      const groupEl = groups[sortedIndices[pos]];
      if (!groupEl) continue;
      groupEl.style.setProperty("opacity", pos === now.seconds ? "0" : "1");
    }
  }, [svgMarkup, now.seconds]);

  // RULES 2-4 — recolor the Greek letter pairs and corner clovers every tick.
  //   RULE 2: exactly one off-leaf pair is red, by 15-second quarter range.
  //   RULE 3: for on-leaf hours, the active on-leaf pair is red and the other
  //           7 on-leaf pairs are white; corners stay solid black.
  //   RULE 4: for corner hours (12/3/6/9), no on-leaf pair is red; all 4 corner
  //           clovers turn blue and each displays its hour number in white.
  // Each tick: reset all 12 pairs to their original fill, reset corner clovers
  // to black and hide corner texts, then apply the active rule. We snapshot each
  // hour-marker tspan's original inline fill once per SVG load so reset can
  // restore (not destroy) the original colors and preserve other style
  // declarations like stroke-width. The DOM style API is used instead of
  // rewriting the style attribute string, so non-fill declarations survive.
  // biome-ignore lint/correctness/useExhaustiveDependencies: svgMarkup must re-trigger this effect so the freshly-rendered <text> elements get recolored after the SVG loads.
  useEffect(() => {
    const host = svgHostRef.current;
    if (!host) return;

    const activeHour = now.hours % 12 === 0 ? 12 : now.hours % 12;
    const isCornerHour = CORNER_HOURS.has(activeHour);

    // Snapshot every hour-marker tspan's original inline fill the first time we
    // see this SVG, so reset can restore exact colors (e.g. hour 12's red α).
    for (const id of Object.values(HOUR_TEXT_IDS)) {
      const el = host.querySelector(`#${CSS.escape(id)}`);
      if (!el) continue;
      if (!el.hasAttribute("data-fill-snapshotted")) {
        for (const tspan of el.querySelectorAll("tspan")) {
          const inlineFill = tspan.style.fill || tspan.getAttribute("fill");
          tspan.dataset.originalFill = inlineFill ?? "";
        }
        el.setAttribute("data-fill-snapshotted", "true");
      }
    }

    // Reset every Greek-pair text element to its default fill via the DOM style
    // API, preserving other declarations (e.g. stroke-width:0.176706).
    // RULE 2: the 4 off-leaf corner pairs (αν/δπ/ητ/κχ) must reset to BLACK
    // regardless of their original inline fill — the αν pair (hour 12) ships
    // with fill:#ff0000 in the SVG, and restoring that would leave it red
    // during quarters where αν is not the active marker, violating RULE 2.
    // The 8 on-leaf pairs reset to their originalFill (white).
    const cornerPairIdSet = new Set(QUARTER_PAIR_IDS);
    for (const id of Object.values(HOUR_TEXT_IDS)) {
      const el = host.querySelector(`#${CSS.escape(id)}`);
      if (!el) continue;
      const resetFill = cornerPairIdSet.has(id) ? BLACK : null;
      for (const tspan of el.querySelectorAll("tspan")) {
        if (resetFill !== null) {
          tspan.style.setProperty("fill", resetFill);
        } else {
          const original = tspan.dataset.originalFill ?? "";
          if (original) {
            tspan.style.setProperty("fill", original);
          } else {
            tspan.style.removeProperty("fill");
          }
        }
      }
    }

    // Reset corner clovers to black and hide all corner texts.
    for (const cloverId of CORNER_CLOVER_IDS) {
      const clover = host.querySelector(`#${CSS.escape(cloverId)}`);
      if (!clover) continue;
      for (const shape of clover.querySelectorAll("ellipse, rect, circle")) {
        (shape as SVGElement).style.setProperty("fill", BLACK);
      }
    }
    for (const textId of CORNER_TEXT_IDS) {
      const textEl = host.querySelector(`#${CSS.escape(textId)}`);
      if (textEl) textEl.setAttribute("display", "none");
    }

    // RULE 2 — exactly one off-leaf pair is red, by 15-second quarter range.
    // 00-14 → αν (12), 15-29 → δπ (3), 30-44 → ητ (6), 45-59 → κχ (9).
    // Independent of the active hour.
    const activeQuarter = Math.floor(now.seconds / 15) % 4;
    const quarterId = QUARTER_PAIR_IDS[activeQuarter];
    const quarterEl = host.querySelector(`#${CSS.escape(quarterId)}`);
    if (quarterEl) {
      for (const tspan of quarterEl.querySelectorAll("tspan")) {
        tspan.style.setProperty("fill", RED);
      }
    }

    if (isCornerHour) {
      // RULE 4 — corner hour (12/3/6/9): no on-leaf pair red; all 4 corner
      // clovers turn blue and each displays its hour number in white.
      for (let i = 0; i < CORNER_CLOVER_IDS.length; i++) {
        const cloverId = CORNER_CLOVER_IDS[i];
        const clover = host.querySelector(`#${CSS.escape(cloverId)}`);
        if (!clover) continue;
        for (const shape of clover.querySelectorAll("ellipse, rect, circle")) {
          (shape as SVGElement).style.setProperty("fill", BLUE);
        }
        const textId = CORNER_TEXT_IDS[i];
        const textEl = host.querySelector(`#${CSS.escape(textId)}`);
        if (textEl) {
          textEl.textContent = String(CORNER_HOUR_BY_INDEX[i]);
          textEl.setAttribute("display", "inline");
        }
      }
    } else {
      // RULE 3 — on-leaf hour: active on-leaf pair red, other 7 on-leaf pairs
      // white. Corners stay solid black (already reset above).
      for (const hour of ON_LEAF_HOURS) {
        const id = HOUR_TEXT_IDS[hour];
        if (!id) continue;
        const el = host.querySelector(`#${CSS.escape(id)}`);
        if (!el) continue;
        const fill = hour === activeHour ? RED : WHITE;
        for (const tspan of el.querySelectorAll("tspan")) {
          tspan.style.setProperty("fill", fill);
        }
      }
    }
  }, [svgMarkup, now.hours, now.seconds]);

  const digital = `${pad(now.hours)}:${pad(now.minutes)}:${pad(now.seconds)}`;
  const activeHour = now.hours % 12 === 0 ? 12 : now.hours % 12;
  const isCornerHour = CORNER_HOURS.has(activeHour);
  const activePair = HOUR_PAIRS[activeHour];

  // ACTIVE HOUR caption: on-leaf hours show "ACTIVE HOUR {pair} · {h}" (pair in
  // red); corner hours show only "ACTIVE HOUR {h}" with the number in blue.
  const caption = useMemo(() => {
    if (isCornerHour) {
      return { kind: "corner" as const, hour: activeHour };
    }
    return { kind: "leaf" as const, pair: activePair, hour: activeHour };
  }, [isCornerHour, activeHour, activePair]);

  return (
    <div className="min-h-dvh bg-background text-foreground font-body antialiased">
      <div className="mx-auto flex min-h-dvh max-w-5xl flex-col px-4 py-6 sm:px-6 sm:py-10">
        {/* Header */}
        <header className="mb-6 flex items-center justify-between gap-4 border-b border-border pb-4">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
              Clover Clock
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Monochrome clover · live red hour highlight
            </p>
          </div>
        </header>

        {/* Main clock stage */}
        <main className="flex flex-1 flex-col items-center justify-center gap-8">
          <ClockStage
            svgMarkup={svgMarkup}
            loadError={loadError}
            hostRef={svgHostRef}
          />

          <DigitalReadout value={digital} caption={caption} />
        </main>

        {/* Footer */}
        <footer className="mt-8 border-t border-border pt-4 text-center text-xs text-muted-foreground">
          <a
            href={`https://caffeine.ai?utm_source=caffeine-footer&utm_medium=referral&utm_content=${encodeURIComponent(
              typeof window !== "undefined" ? window.location.hostname : "",
            )}`}
            target="_blank"
            rel="noreferrer noopener"
            className="transition-smooth hover:text-foreground"
          >
            © {new Date().getFullYear()}. Built with love using caffeine.ai
          </a>
        </footer>
      </div>
    </div>
  );
}

/** The clock face: inlined nft_1 SVG, scaled to fit the viewport. */
function ClockStage({
  svgMarkup,
  loadError,
  hostRef,
}: {
  svgMarkup: string | null;
  loadError: boolean;
  hostRef: React.RefObject<HTMLDivElement | null>;
}) {
  return (
    <div
      className="relative flex w-full max-w-[min(90vw,560px)] items-center justify-center"
      data-ocid="clock.stage"
    >
      {loadError ? (
        <div
          className="flex aspect-[210/297] w-full items-center justify-center rounded-sm border border-border bg-card text-sm text-muted-foreground"
          data-ocid="clock.error_state"
        >
          Clock face failed to load.
        </div>
      ) : (
        <div
          ref={hostRef}
          className="relative aspect-[210/297] w-full select-none"
          // Inline the nft_1 SVG so its <text> elements can be recolored.
          // The SVG already declares its own viewBox (0 0 210 297).
          // biome-ignore lint/security/noDangerouslySetInnerHtml: SVG is local trusted asset, required for inline text manipulation
          dangerouslySetInnerHTML={
            svgMarkup
              ? { __html: svgMarkup }
              : { __html: '<svg viewBox="0 0 210 297" />' }
          }
          aria-label="Clover clock face"
          role="img"
        />
      )}
    </div>
  );
}

/** Digital HH:MM:SS readout with red seconds, plus the active hour caption. */
function DigitalReadout({
  value,
  caption,
}: {
  value: string;
  caption:
    | { kind: "corner"; hour: number }
    | { kind: "leaf"; pair: string; hour: number };
}) {
  // Split into HH : MM : SS so the seconds can be colored red.
  const [hh, mm, ss] = value.split(":");
  return (
    <div className="flex flex-col items-center gap-2" data-ocid="clock.readout">
      <div
        className="nums-tabular font-mono text-3xl font-medium tracking-[0.15em] sm:text-4xl"
        aria-live="off"
        aria-label={`Current time ${value}`}
      >
        <span className="text-foreground">{hh}</span>
        <span className="text-muted-foreground">:</span>
        <span className="text-foreground">{mm}</span>
        <span className="text-muted-foreground">:</span>
        <span className="transition-smooth" style={{ color: RED }}>
          {ss}
        </span>
      </div>
      <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">
        <span>Active hour</span>
        {caption.kind === "leaf" ? (
          <>
            <span
              className="font-mono text-sm font-semibold normal-case tracking-normal"
              style={{ color: RED }}
            >
              {caption.pair}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{caption.hour}</span>
          </>
        ) : (
          <span
            className="font-mono text-sm font-semibold normal-case tracking-normal"
            style={{ color: BLUE }}
          >
            {caption.hour}
          </span>
        )}
      </div>
    </div>
  );
}
