// All values in 1080x1920 px, measured on the reference layout PNG. Tune here if something is off.
// cap = height of capital letters (font size is derived from it), baseline = bottom of capitals,
// left/right = ink edges of the row, scaleX = horizontal stretch of the letters.
export const LAYOUT = {
  font: '"Cossette Titre"',
  color: '#DEDEDE',
  weight: 700, // 400 = Regular, 700 = Bold
  line1: { baseline: 459, cap: 150, right: 890, scaleX: 0.952 }, // "NOV. 19" + sup
  sup: { cap: 87, gap: 5 },                                  // "TH": top aligned to line1, gap = space before it
  line2: { baseline: 622, cap: 150, right: 896, scaleX: 0.956, minLeft: 192 }, // venue
  info: { baseline: 666, cap: 30, left: 192, right: 894, scaleX: 0.94 },     // weekday (left) + date (right)
  bottom: { baseline: 1670, cap: 30, left: 195, right: 894, scaleX: 0.93 },  // 4 words, spread edge to edge
  // Partner logos (transparent PNGs), row just above the bottom text.
  logos: { bottom: 1590, height: 120, gap: 40, left: 195, right: 894 },
  // Venue hidden: date block moves up (baselines of "NOV. 11" and weekday/date).
  compact: { line1: 402, info: 445 },
  // Line-up mode: DJ names in the middle.
  lineup: {
    label: { baseline: 940, cap: 30, scaleX: 0.94 },         // "DJ"
    names: { baseline: 1102, cap: 150, step: 162, scaleX: 0.956, maxLines: 3 }, // one name line per row
    times: { gap: 43, cap: 30, scaleX: 0.94 },               // "FROM 22:00" / "TILL END", gap below last name
  },
  // Weekly calendar (reference 5.png): centered title, grid of day + event, two centered lines at the bottom.
  calendar: {
    title: { baselines: [290, 332], cap: 30, scaleX: 0.94 },
    // Event-name baselines: rows `step` apart, block centered on `center`. Sizes are the reference's x1.15, matching the wider side margins (110px).
    grid: { left: 110, right: 970, center: 999, step: 115, perRow: 3, minGap: 24 },
    day: { cap: 23, rise: 62, scaleX: 0.94, supGap: 2.3 }, // "TUESDAY 10" + "TH", baseline `rise` above the event
    name: { cap: 57.5, scaleX: 0.933 },
    foot: { baselines: [1617, 1659], cap: 30, scaleX: 0.922 },
    logosBottom: 1555, // logos row sits just above the two bottom lines
  },
};

let capRatio = 0.7; // cap height / font size, measured once the font is loaded

// text = every string about to be drawn, so all needed glyphs are loaded. Throws if the font is unavailable.
export async function loadFont(text = 'A') {
  const f = `${LAYOUT.weight} 200px ${LAYOUT.font}`;
  await document.fonts.load(f, text);
  if (!document.fonts.check(f, text)) throw new Error('Font Cossette Titre non caricato');
  const ctx = new OffscreenCanvas(10, 10).getContext('2d');
  ctx.font = `${LAYOUT.weight} 100px ${LAYOUT.font}`;
  capRatio = ctx.measureText('H').actualBoundingBoxAscent / 100;
}

let sx = 1;
let size = 1; // size slider for the big texts being drawn; small texts reset it to 1
const setFont = (ctx, cap, scaleX = 1) => { sx = scaleX; ctx.font = `${LAYOUT.weight} ${(cap * size) / capRatio}px ${LAYOUT.font}`; };
// Ink box of s (scaled): width and offset of the ink's left edge from the pen position.
function ink(ctx, s) {
  const m = ctx.measureText(s);
  return { w: (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) * sx, off: m.actualBoundingBoxLeft * sx };
}

// Draws s with its ink's left edge at x.
function text(ctx, s, x, y) {
  ctx.save();
  ctx.translate(x + ink(ctx, s).off, y);
  ctx.scale(sx, 1);
  ctx.textAlign = 'left';
  ctx.fillText(s, 0, 0);
  ctx.restore();
}

// Sets the font for the row, shrunk if the ink is wider than maxW; returns the cap used.
function fit(ctx, s, row, maxW) {
  setFont(ctx, row.cap, row.scaleX);
  const w = ink(ctx, s).w;
  if (w <= maxW) return row.cap;
  setFont(ctx, (row.cap * maxW) / w, row.scaleX);
  return (row.cap * maxW) / w;
}

// sizes = [{w, h}] natural image sizes → [{x, y, w, h}] in story px.
// 1 logo: centered. More: spread edge to edge like the bottom words. Row shrinks if it doesn't fit.
export function layoutLogos(sizes, row) {
  if (!sizes.length) return [];
  const W = row.right - row.left;
  const widths = sizes.map((s) => (s.w * row.height) / s.h);
  // The minimum gap never shrinks, only the logos do.
  const k = Math.min(1, (W - row.gap * (sizes.length - 1)) / widths.reduce((a, b) => a + b, 0));
  const h = row.height * k;
  const y = row.bottom - row.height / 2 - h / 2;
  if (sizes.length === 1) return [{ x: row.left + (W - widths[0] * k) / 2, y, w: widths[0] * k, h }];
  const gap = (W - widths.reduce((a, b) => a + b * k, 0)) / (sizes.length - 1);
  let x = row.left;
  return widths.map((w) => { const o = { x, y, w: w * k, h }; x += w * k + gap; return o; });
}

// pos[i] = {cx, cy, h} puts logo i freely (center + height, story px); the others keep the automatic row. → rects in logo order.
export function placeLogos(sizes, pos, row) {
  const auto = sizes.map((_, i) => i).filter((i) => !pos[i]);
  const rects = sizes.map((s, i) => { const p = pos[i], w = p && (s.w * p.h) / s.h; return p && { x: p.cx - w / 2, y: p.cy - p.h / 2, w, h: p.h }; });
  layoutLogos(auto.map((i) => sizes[i]), row).forEach((o, j) => { rects[auto[j]] = o; });
  return rects;
}

// In-place on RGBA pixels. 'bw' = grayscale (saturation 0), 'bwText' = grayscale whose white is #DEDEDE,
// 'white'/'text'/'black' = solid silhouette.
export function recolor(px, mode) {
  const light = mode === 'bwText' || mode === 'text' ? 0xde : 255; // 0xDE = #DEDEDE, the text color
  for (let i = 0; i < px.length; i += 4) {
    const v = mode === 'white' || mode === 'text' ? light : mode === 'black' ? 0
      : ((0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) * light) / 255;
    px[i] = px[i + 1] = px[i + 2] = v;
  }
}

// Spreading like the logos: 1 item centered, more edge to edge; sizes never shrink.
export function spreadRow(widths, left, right, minGap) {
  const W = right - left, sum = widths.reduce((a, b) => a + b, 0);
  if (widths.length === 1) return [left + (W - widths[0]) / 2];
  // sizes never shrink here: the caller scales widths so they fit
  const gap = Math.max(minGap, (W - sum) / (widths.length - 1));
  let x = left;
  return widths.map((w) => { const o = x; x += w + gap; return o; });
}

const centered = (ctx, s, y) => text(ctx, s, 540 - ink(ctx, s).w / 2, y);

// Entries fill rows of `perRow`; an entry with br:true always starts a new row.
export function groupRows(entries, perRow) {
  const rows = [];
  entries.forEach((d) => { const last = rows.at(-1); if (!last || d.br || last.length === perRow) rows.push([d]); else last.push(d); });
  return rows;
}

function drawCalendar(ctx, f) {
  const C = LAYOUT.calendar, G = C.grid;
  setFont(ctx, C.title.cap, C.title.scaleX);
  f.calTitle.forEach((s, i) => s && centered(ctx, s, C.title.baselines[i]));

  const entries = f.calDays.filter((d) => d.event);
  const rows = groupRows(entries, G.perRow);
  // "TUESDAY 10TH" → main "TUESDAY 10" + superscript "TH"
  const parts = (d) => { const m = d.day.match(/^(.*\d)(ST|ND|RD|TH)$/); return m ? [m[1], m[2]] : [d.day, '']; };
  const widths = rows.map((row) => row.map((d) => {
    const [main, sup] = parts(d);
    setFont(ctx, C.day.cap, C.day.scaleX);
    let w = ink(ctx, main).w;
    if (sup) { setFont(ctx, C.day.cap * 0.58, C.day.scaleX); w += C.day.supGap + ink(ctx, sup).w; }
    setFont(ctx, C.name.cap, C.name.scaleX);
    return Math.max(w, ink(ctx, d.event).w);
  }));
  // One size for every row: full size unless the widest row doesn't fit, then all rows shrink together (never cut off).
  const k = Math.min(1, ...widths.map((ws) => (G.right - G.left - G.minGap * (ws.length - 1)) / ws.reduce((a, b) => a + b, 0)));
  rows.forEach((row, r) => {
    const y = G.center - ((rows.length - 1) * G.step) / 2 + r * G.step;
    const xs = spreadRow(widths[r].map((w) => w * k), G.left, G.right, G.minGap);
    row.forEach((d, i) => {
      const [main, sup] = parts(d), x = xs[i], dayCap = C.day.cap * k, yDay = y - C.day.rise * k;
      setFont(ctx, dayCap, C.day.scaleX);
      text(ctx, main, x, yDay);
      if (sup) {
        const supCap = dayCap * 0.58;
        const xSup = x + ink(ctx, main).w + C.day.supGap;
        setFont(ctx, supCap, C.day.scaleX);
        text(ctx, sup, xSup, yDay - dayCap + supCap);
      }
      setFont(ctx, C.name.cap * k, C.name.scaleX);
      text(ctx, d.event, x, y);
    });
  });

  setFont(ctx, C.foot.cap, C.foot.scaleX);
  [f.bottom.filter(Boolean).join(' '), f.calHours].forEach((s, i) => s && centered(ctx, s, C.foot.baselines[i]));
}

export function drawOverlay(ctx, f) {
  const L = LAYOUT;
  ctx.clearRect(0, 0, 1080, 1920);
  ctx.fillStyle = L.color;
  ctx.textBaseline = 'alphabetic';
  size = 1;
  let rects = [];
  const drawLogos = (bottom) => {
    const imgs = f.logos ?? [];
    // Sources are <img> (original) or <canvas> (recolored).
    rects = placeLogos(imgs.map((i) => ({ w: i.naturalWidth || i.width, h: i.naturalHeight || i.height })), f.logoPos ?? [], { ...L.logos, bottom, height: f.logoHeight ?? L.logos.height });
    rects.forEach((o, i) => ctx.drawImage(imgs[i], o.x, o.y, o.w, o.h));
  };
  if (f.calendar) { drawCalendar(ctx, f); drawLogos(L.calendar.logosBottom); return rects; }

  const U = L.lineup;
  const T = f.topSize ?? 1, D = f.djSize ?? 1; // only the big texts scale; small rows keep their size
  // Venue (one or more lines) grows upward from its last baseline, line 1 sits above it; line spacing scales too.
  const venues = (f.venue ?? '').split('\n').map((v) => v.trim()).filter(Boolean);
  const step2 = (L.line2.baseline - L.line1.baseline) * T, nV = Math.max(1, venues.length);
  const yInfo = f.showVenue ? L.info.baseline : L.compact.info;
  const y1 = f.showVenue ? L.line2.baseline - nV * step2 : L.compact.line1;
  size = T;

  // Line 1: "NOV. 19" + superscript, right-aligned as a block.
  const main1 = `${f.month} ${f.day}`.trim();
  setFont(ctx, L.sup.cap, L.line1.scaleX);
  const supW = f.sup ? ink(ctx, f.sup).w + L.sup.gap : 0;
  const cap1 = fit(ctx, main1, L.line1, L.line1.right - L.line2.minLeft - supW);
  text(ctx, main1, L.line1.right - supW - ink(ctx, main1).w, y1);
  if (f.sup) {
    const supCap = L.sup.cap * (cap1 / L.line1.cap);
    setFont(ctx, supCap, L.line1.scaleX);
    text(ctx, f.sup, L.line1.right - ink(ctx, f.sup).w, y1 - (cap1 - supCap) * size);
  }

  // Weekday / date.
  size = 1;
  setFont(ctx, L.info.cap, L.info.scaleX);
  text(ctx, f.weekday, L.info.left, yInfo);
  text(ctx, f.date, L.info.right - ink(ctx, f.date).w, yInfo);

  if (f.lineup) {
    // Label, names (left-aligned, one per row), then from/till row.
    const W = L.info.right - L.info.left;
    const names = f.names.filter(Boolean);
    // More rows than maxLines: shrink the whole block so it never reaches the bottom row.
    const k = Math.min(1, U.names.maxLines / Math.max(1, names.length));
    setFont(ctx, U.label.cap, U.label.scaleX);
    if (f.label) text(ctx, f.label, L.info.left, U.label.baseline);
    // Top of the first name stays put; names and their line spacing follow the DJ slider.
    size = D;
    let y = U.names.baseline - U.names.cap + U.names.cap * k * D;
    names.forEach((n, i) => {
      if (i) y += U.names.step * k * D;
      fit(ctx, n, { cap: U.names.cap * k, scaleX: U.names.scaleX }, W);
      text(ctx, n, L.info.left, y);
    });
    y = (names.length ? y : U.label.baseline) + U.times.gap;
    size = 1;
    setFont(ctx, U.times.cap, U.times.scaleX);
    if (f.from) text(ctx, f.from, L.info.left, y);
    if (f.till) text(ctx, f.till, L.info.right - ink(ctx, f.till).w, y);
  }

  if (f.showVenue) {
    size = T;
    // Line 2: venue, all lines at the same (smallest fitting) size.
    const cap = Math.min(L.line2.cap, ...venues.map((v) => fit(ctx, v, L.line2, L.line2.right - L.line2.minLeft)));
    setFont(ctx, cap, L.line2.scaleX);
    venues.forEach((v, i) => text(ctx, v, L.line2.right - ink(ctx, v).w, L.line2.baseline - (venues.length - 1 - i) * step2));
  }

  drawLogos(L.logos.bottom);

  // Bottom row: words spread edge to edge.
  size = 1;
  const B = L.bottom;
  const words = f.bottom.filter(Boolean);
  fit(ctx, words.join(''), B, B.right - B.left - 20 * (words.length - 1)); // big sizes: keep at least 20px between words
  if (words.length === 1) text(ctx, words[0], 540 - ink(ctx, words[0]).w / 2, B.baseline);
  else {
    const widths = words.map((w) => ink(ctx, w).w);
    const gap = (B.right - B.left - widths.reduce((a, b) => a + b, 0)) / (words.length - 1);
    let x = B.left;
    words.forEach((w, i) => { text(ctx, w, x, B.baseline); x += widths[i] + gap; });
  }
  return rects; // logo boxes in story px, for picking them on the preview
}
