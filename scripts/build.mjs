// Draws my GitHub year as Chandigarh: one building per week, one lit window per
// contribution. The searchlight stands in the longest quiet stretch, and this
// week's building still has its crane.
//
//   GITHUB_TOKEN=... node scripts/build.mjs [outDir] [saved.json]
//
// Three steps, no dependencies: load() -> scene() -> paint(scene, theme).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const LOGIN = "adityarao3";
const NAME = "Aditya Kumar Rao";
const [outDir = "dist", saved] = process.argv.slice(2);

const W = 1200, H = 560, GROUND = 452, WATER = 482;
const COLS = 3, PITCH = 9, MAX_H = 268;

const f = (n) => +n.toFixed(1);
const box = (x, y, w, h) => `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}z`;
// Seeded random. A building's seed is its date, so it keeps its look as the year scrolls.
const random = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const seedOf = (text) => [...text].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483646, 7) + 1;

async function load() {
  if (saved) return JSON.parse(readFileSync(saved, "utf8"));
  const query = `{user(login:"${LOGIN}"){contributionsCollection{contributionCalendar{
    totalContributions weeks{contributionDays{date contributionCount}}}}}}`;
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}` },
    body: JSON.stringify({ query }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(`GitHub API: ${res.status} ${JSON.stringify(json.errors ?? json)}`);
  return json;
}

function scene(json) {
  const cal = json.data.user.contributionsCollection.contributionCalendar;
  const step = W / cal.weeks.length;
  const lit = ["", "", "", ""];
  let walls = "", shade = "", roofs = "";

  const towers = cal.weeks.map(({ contributionDays: days }, i) => {
    const total = days.reduce((a, d) => a + d.contributionCount, 0);
    const rows = Math.ceil(total / COLS);
    const pitch = Math.min(PITCH, (MAX_H - 16) / Math.max(rows, 1));
    const h = rows ? rows * pitch + 15 : 7;
    const t = { date: days[0].date, total, x: i * step, y: GROUND - h, h };
    const rnd = random(seedOf(t.date));

    if (rows) walls += box(t.x + 1, t.y, step - 2, h);
    if (rows) shade += box(t.x + step - 6, t.y, 5, h);
    if (rows > 2 && i < cal.weeks.length - 1) {
      // Setback top floors, on some buildings.
      const kind = Math.floor(rnd() * 3), inset = 4 + kind * 2;
      if (kind) roofs += box(t.x + inset, t.y - 5, step - 2 * inset, 5);
    }
    const gap = (step - 6) / COLS;
    for (let n = 0; n < total; n++)
      lit[Math.floor(rnd() * lit.length)] += box(t.x + 3.4 + (n % COLS) * gap,
        GROUND - 13 - Math.floor(n / COLS) * pitch, 3.6, Math.min(5, pitch - 2));
    return t;
  });

  // Longest run of quiet weeks: the searchlight stands in that clearing.
  let quiet = { len: 0, end: 0 }, run = 0;
  towers.forEach((t, i) => {
    run = t.h < 48 ? run + 1 : 0;
    if (run > quiet.len) quiet = { len: run, end: i };
  });
  const clearing = (quiet.end - quiet.len / 2 + 1) * step;

  const months = [];
  for (const t of towers) {
    const name = new Date(t.date + "T00:00:00Z").toLocaleString("en", { month: "short", timeZone: "UTC" });
    const last = months.at(-1);
    if (name !== last?.name && t.x < W - 40 && t.x - (last?.x ?? -99) > 44) months.push({ name, x: t.x });
  }
  const best = towers.reduce((a, b) => (b.total > a.total ? b : a));
  return { total: cal.totalContributions, week: towers.at(-1), best, towers, step, walls, shade, roofs, lit, clearing, months };
}

// Midpoint displacement: a jagged, natural ridgeline instead of smooth bumps.
function ridge(seed, base, height, rough) {
  const rnd = random(seed);
  let pts = [0.5, 0.95, 0.35, 0.8, 0.5, 1, 0.45].map((v) => v * (0.75 + rnd() * 0.25));
  for (let k = 0, amp = rough; k < 5; k++, amp *= 0.52)
    pts = pts.flatMap((v, i) => (i ? [(pts[i - 1] + v) / 2 + (rnd() - 0.5) * amp, v] : [v]));
  return `M0 ${H}` + pts.map((v, i) => `L${f((i / (pts.length - 1)) * W)} ${f(base - v * height)}`).join("") + `V${H}z`;
}

// Low tree canopy along the bank, so quiet weeks read as parkland.
function trees(seed) {
  const rnd = random(seed);
  let d = `M0 ${GROUND}`;
  for (let x = 0; x <= W; x += 5) d += `L${x} ${f(GROUND - 9 - 6 * Math.abs(Math.sin(x / 31) * Math.sin(x / 83)) - rnd() * 4.5)}`;
  return d + `L${W} ${GROUND}z`;
}

const themes = {
  dark: {
    sky: ["#050b16", "#0d2036", "#28506f"], hills: ["#1b3c58", "#132d45", "#0c2033"], haze: "#4f7f9f", hazeAt: 0.34,
    wall: ["#101f2e", "#060d16"], edge: "#2b4862", trees: "#070f18", glow: ["#ffd68a", "#ffe8bd", "#f7bd62", "#fff4dc"], dim: [1, 0.92, 0.72, 0.5],
    ink: "#f5f9fc", sub: "#a9c1d4", line: "#33526b", bank: "#04090f", label: "#7f9db4", water: ["#12293d", "#050c15"], sheen: "#9cc4de", mirror: 0.5, crane: "#8fa9bc",
  },
  light: {
    sky: ["#a9cbe2", "#d6e6ee", "#f8e7d3"], hills: ["#b3c9d6", "#94b1c1", "#7899aa"], haze: "#fff3e4", hazeAt: 0.6,
    wall: ["#f4f0e9", "#cfc8bc"], edge: "#ffffff", trees: "#5c7a72", glow: ["#3b5a6e", "#4f6f83", "#2c485a", "#6d8a9b"], dim: [1, 0.9, 0.95, 0.85],
    ink: "#10283a", sub: "#3a5669", line: "#8ba6b6", bank: "#4d6470", label: "#e8f0f4", water: ["#a9c6d3", "#7fa5b7"], sheen: "#ffffff", mirror: 0.45, crane: "#6b7f8b",
  },
};

const stops = (list, at) => list.map((c, i) => `<stop offset="${at[i]}" stop-color="${c}"/>`).join("");

// Night only: a soft searchlight carrying the code mark.
function searchlight(s) {
  const bx = f(s.clearing), by = GROUND - 8, x = 842, y = 118;
  return {
    defs: `<linearGradient id="beam" gradientUnits="userSpaceOnUse" x1="${bx}" y1="${by}" x2="${x}" y2="${y}"><stop stop-color="#e4f2ff" stop-opacity=".5"/><stop offset=".55" stop-color="#e4f2ff" stop-opacity=".16"/><stop offset="1" stop-color="#e4f2ff" stop-opacity=".07"/></linearGradient>
<radialGradient id="spot"><stop stop-color="#f7fbff"/><stop offset=".5" stop-color="#ebf5fd" stop-opacity=".96"/><stop offset=".68" stop-color="#d0e5f5" stop-opacity=".72"/><stop offset=".84" stop-color="#a9cce6" stop-opacity=".26"/><stop offset="1" stop-color="#8fbbdc" stop-opacity="0"/></radialGradient>`,
    art: `<g class="sway" style="transform-origin:${bx}px ${by}px"><path d="M${bx - 3} ${by}L${x - 92} ${y + 16}L${x + 88} ${y + 26}L${bx + 3} ${by}z" fill="url(#beam)"/><path d="M${bx - 1.5} ${by}L${x - 48} ${y + 30}L${x + 44} ${y + 34}L${bx + 1.5} ${by}z" fill="url(#beam)"/><ellipse cx="${x}" cy="${y}" rx="128" ry="74" fill="url(#spot)"/><path transform="translate(${x} ${y})" d="M-24 -17l-21 17l21 17M24 -17l21 17l-21 17M8 -25l-16 50" fill="none" stroke="#10283d" stroke-width="6.5" stroke-linecap="square" stroke-linejoin="miter"/></g>`,
  };
}

function paint(s, mode) {
  const c = themes[mode], dark = mode === "dark", rnd = random(11);
  const beam = dark ? searchlight(s) : { defs: "", art: "" };
  const stars = dark ? Array.from({ length: 150 }, () => [rnd() * W, rnd() ** 1.4 * 290, 0.35 + rnd() ** 3 * 1.1, 0.25 + rnd() * 0.6])
    .filter(([x, y]) => (x > 690 || y < 34 || y > 172) && Math.hypot(x - 842, (y - 118) * 1.6) > 140)
    .map(([x, y, r, o]) => `<circle cx="${f(x)}" cy="${f(y)}" r="${r.toFixed(2)}" opacity="${o.toFixed(2)}"/>`).join("") : "";
  const mast = s.best.x + s.step / 2, cx = s.week.x + s.step / 2 - 5, top = s.week.y;
  const weekText = s.week.total ? `, ${s.week.total} this week` : "";
  const edges = s.towers.filter((t) => t.h > 20).map((t) => box(t.x + 1, t.y, 1, t.h) + box(t.x + 1, t.y, s.step - 2, 1)).join("");
  const sheen = Array.from({ length: 46 }, () => {
    const y = WATER + 5 + rnd() ** 0.8 * (H - WATER - 8), w = 14 + rnd() * 70 * ((y - WATER) / 60 + 0.3);
    return box(rnd() * W, y, w, 0.8);
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${NAME}. ${s.total} contributions this year${weekText}, drawn as a city skyline below the Shivalik hills.">
<defs><linearGradient id="sky" x2="0" y2="1">${stops(c.sky, [0, 0.45, 0.82])}</linearGradient>
<linearGradient id="wall" gradientUnits="userSpaceOnUse" x1="0" y1="${GROUND - MAX_H}" x2="0" y2="${GROUND}">${stops(c.wall, [0, 1])}</linearGradient>
<linearGradient id="water" x2="0" y2="1">${stops(c.water, [0, 1])}</linearGradient>
<linearGradient id="haze" x2="0" y2="1"><stop stop-color="${c.haze}" stop-opacity="0"/><stop offset="1" stop-color="${c.haze}" stop-opacity="${c.hazeAt}"/></linearGradient>
<linearGradient id="fade" gradientUnits="userSpaceOnUse" x1="0" y1="${WATER}" x2="0" y2="${H}"><stop stop-color="#fff" stop-opacity="${c.mirror}"/><stop offset="1" stop-color="#fff" stop-opacity=".04"/></linearGradient>
<mask id="lake" maskUnits="userSpaceOnUse" x="0" y="${WATER}" width="${W}" height="${H - WATER}"><rect y="${WATER}" width="${W}" height="${H - WATER}" fill="url(#fade)"/></mask>
<clipPath id="card"><rect width="${W}" height="${H}" rx="12"/></clipPath>${beam.defs}</defs>
<style>text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
.sway{animation:sway 16s ease-in-out infinite alternate}.w1{animation:blink 11s 2s infinite}.w3{animation:blink 17s 7s infinite}.mast{animation:mast 3s ease-in-out infinite}
@keyframes sway{from{transform:rotate(-1.6deg)}to{transform:rotate(2deg)}}@keyframes blink{0%,86%,100%{opacity:var(--o)}93%{opacity:.3}}@keyframes mast{0%,100%{opacity:1}50%{opacity:.2}}
@media(prefers-reduced-motion:reduce){*{animation:none!important}}</style>
<g clip-path="url(#card)"><rect width="${W}" height="${H}" fill="url(#sky)"/>${dark ? `<g fill="#e6f1fa">${stars}</g>` : ""}
<path d="${ridge(5, 392, 128, 0.5)}" fill="${c.hills[0]}"/><rect y="300" width="${W}" height="110" fill="url(#haze)" opacity=".5"/>
<path d="${ridge(29, 420, 92, 0.42)}" fill="${c.hills[1]}"/><rect y="340" width="${W}" height="100" fill="url(#haze)" opacity=".6"/>
<path d="${ridge(47, 444, 58, 0.4)}" fill="${c.hills[2]}"/><rect y="372" width="${W}" height="${GROUND - 372}" fill="url(#haze)"/>
${beam.art}
<g id="city"><path d="${trees(17)}" fill="${c.trees}"/><path d="${s.walls}${s.roofs}" fill="url(#wall)"/><path d="${s.shade}" fill="#000" opacity="${dark ? 0.3 : 0.1}"/><path d="${edges}" fill="${c.edge}" opacity=".7"/>
${s.lit.map((d, i) => `<path class="w${i}" style="--o:${c.dim[i]}" opacity="${c.dim[i]}" d="${d}" fill="${c.glow[i]}"/>`).join("")}
<path d="M${f(mast)} ${f(s.best.y)}v-26" stroke="${c.crane}" stroke-width="1.5"/>
<path d="M${f(cx)} ${f(top)}v-46M${f(cx + 3)} ${f(top)}v-46M${f(cx - 58)} ${f(top - 38)}H${f(cx + 17)}M${f(cx + 1.5)} ${f(top - 50)}L${f(cx - 52)} ${f(top - 38)}M${f(cx + 1.5)} ${f(top - 50)}l14 12M${f(cx - 40)} ${f(top - 38)}v24" fill="none" stroke="${c.crane}" stroke-width="1.3"/></g>
<circle class="mast" cx="${f(mast)}" cy="${f(s.best.y - 27)}" r="2.8" fill="#ff5a48"/>
<rect y="${WATER}" width="${W}" height="${H - WATER}" fill="url(#water)"/>
<g mask="url(#lake)"><use href="#city" transform="translate(0 ${WATER + GROUND * 0.42}) scale(1 -.42)"/></g><path d="${sheen}" fill="${c.sheen}" opacity=".16"/>
<rect y="${GROUND}" width="${W}" height="${WATER - GROUND}" fill="${c.bank}"/>
<g fill="${c.label}" font-size="15">${s.months.map((m) => `<text x="${f(m.x + 2)}" y="${GROUND + 20}">${m.name}</text>`).join("")}</g>
<text x="${f(mast - 12)}" y="${f(s.best.y - 18)}" font-size="16" fill="${c.sub}" text-anchor="end">Best week: ${s.best.total}</text>
<text x="48" y="104" font-size="66" font-weight="700" letter-spacing="-2" fill="${c.ink}">${NAME}</text>
<text x="51" y="146" font-size="25" fill="${c.sub}">${s.total} contributions this year${weekText}</text></g></svg>
`;
}

const s = scene(await load());
mkdirSync(outDir, { recursive: true });
for (const mode of Object.keys(themes)) writeFileSync(`${outDir}/city-${mode}.svg`, paint(s, mode));
console.log(`${s.towers.length} weeks, ${s.total} contributions, best week ${s.best.total}, this week ${s.week.total}`);
