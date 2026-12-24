// Draws my GitHub year as Chandigarh: one building per week, one lit window per
// contribution. The Open Hand stands wherever the longest quiet stretch is, and
// this week's building still has its crane.
//
//   GITHUB_TOKEN=... node scripts/build.mjs [outDir] [saved.json]
//
// Three steps, no dependencies: load() -> scene() -> paint(scene, theme).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const LOGIN = "adityarao3";
const NAME = "Aditya Kumar Rao";
const [outDir = "dist", saved] = process.argv.slice(2);

const W = 1200, H = 560, GROUND = 452, WATER = 482;
const COLS = 3, PITCH = 9, MAX_H = 262;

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

    walls += box(t.x + 1, t.y, step - 2, h);
    shade += box(t.x + step - 6, t.y, 5, h);
    if (rows > 2 && i < cal.weeks.length - 1) {
      const kind = Math.floor(rnd() * 4), cx = t.x + step / 2;
      if (kind === 0) roofs += box(cx - 6, t.y - 9, 10, 6) + box(cx - 5, t.y - 4, 2, 4) + box(cx + 1, t.y - 4, 2, 4); // water tank
      if (kind === 1) roofs += box(t.x + 4, t.y - 6, step - 12, 6); // stair room
      if (kind === 2) roofs += `M${f(t.x - 1)} ${f(t.y)}l3 -7h${f(step - 4)}l3 7z`; // upturned Corbusier roof
    }
    const gap = (step - 6) / COLS;
    for (let n = 0; n < total; n++)
      lit[Math.floor(rnd() * lit.length)] += box(t.x + 3.4 + (n % COLS) * gap,
        GROUND - 13 - Math.floor(n / COLS) * pitch, 3.6, Math.min(5, pitch - 2));
    return t;
  });

  // Longest run of quiet weeks: that is where the Open Hand gets its open ground.
  let quiet = { len: 0, end: 0 }, run = 0;
  towers.forEach((t, i) => {
    run = t.h < 48 ? run + 1 : 0;
    if (run > quiet.len) quiet = { len: run, end: i };
  });
  const handX = (quiet.end - quiet.len / 2 + 1) * step;

  const months = [];
  for (const t of towers) {
    const name = new Date(t.date + "T00:00:00Z").toLocaleString("en", { month: "short", timeZone: "UTC" });
    const last = months.at(-1);
    if (name !== last?.name && t.x < W - 40 && t.x - (last?.x ?? -99) > 44) months.push({ name, x: t.x });
  }
  const best = towers.reduce((a, b) => (b.total > a.total ? b : a));
  return { total: cal.totalContributions, week: towers.at(-1), best, towers, step, walls, shade, roofs, lit, handX, months };
}

function ridge(seed, base, height) {
  const rnd = random(seed);
  let d = `M0 ${GROUND}V${f(base - rnd() * height)}`;
  for (let x = 0; x < W; x += 100) {
    const y = base - rnd() * height;
    d += `S${x + 55} ${f(y - 6)} ${x + 100} ${f(y)}`;
  }
  return d + `V${GROUND}z`;
}

const themes = {
  dark: { sky: ["#060f1c", "#17395a", "#2f5c7f"], hills: ["#1c4163", "#163653", "#102a42"], wall: "#0a1826", shade: "#050d16",
    lit: "#ffe9b8", ink: "#f4f9fd", sub: "#b3cde2", bank: "#050d16", label: "#93b4cd", water: "#0b2137", ripple: "#5f8fb5", hand: "#c9dbe8", mirror: 0.42 },
  light: { sky: ["#7fbde8", "#cfe6f3", "#ffe6cc"], hills: ["#a9c8dc", "#8bb3c9", "#719fb4"], wall: "#c9c2b6", shade: "#a59d90",
    lit: "#24465c", ink: "#0b2436", sub: "#1f4258", bank: "#8a8377", label: "#ffffff", water: "#6fa9c8", ripple: "#e4f3fa", hand: "#31566c", mirror: 0.38 },
};
const code = `fill="none" stroke-linecap="round" stroke-linejoin="round"`;
const glyph = "M-30 -20l-24 20l24 20M30 -20l24 20l-24 20M10 -30l-20 60";

// At night a searchlight, by day a kite. Both fly from the Open Hand's ground.
function night(s) {
  const bx = s.handX + 62, by = GROUND - 6, x = 850, y = 116, rnd = random(11);
  const stars = Array.from({ length: 100 }, () => [rnd() * W, rnd() * 270, 0.5 + rnd()])
    .filter(([sx, sy]) => sx > 690 || sy < 34 || sy > 172)
    .map(([sx, sy, r]) => `<circle cx="${f(sx)}" cy="${f(sy)}" r="${f(r)}"/>`).join("");
  return {
    back: `<g fill="#fff" opacity=".75">${stars}</g>`,
    front: `<g class="sway" style="transform-origin:${f(bx)}px ${by}px"><path d="M${f(bx - 6)} ${by}L${x - 100} ${y + 14}L${x + 98} ${y + 22}L${f(bx + 6)} ${by}z" fill="url(#beam)"/><ellipse cx="${x}" cy="${y}" rx="106" ry="62" fill="#f3faff"/><path transform="translate(${x} ${y})" d="${glyph}" stroke="#0b2036" stroke-width="11" ${code}/></g>`,
    defs: `<linearGradient id="beam" gradientUnits="userSpaceOnUse" x1="${f(bx)}" y1="${by}" x2="${x}" y2="${y}"><stop stop-color="#f3faff" stop-opacity=".6"/><stop offset="1" stop-color="#f3faff" stop-opacity=".1"/></linearGradient>`,
  };
}
function day(s) {
  const bx = s.handX + 62, by = GROUND - 6, x = 850, y = 122;
  const bird = (cx, cy, k) => `<path d="M${cx} ${cy}q${7 * k} ${-7 * k} ${13 * k} 0q${6 * k} ${-7 * k} ${13 * k} 0" fill="none" stroke="#24465c" stroke-width="2.5" stroke-linecap="round"/>`;
  return {
    back: `<circle cx="1010" cy="250" r="62" fill="#fff6df"/>`,
    front: `<g class="sway" style="transform-origin:${f(bx)}px ${by}px"><path d="M${f(bx)} ${by}Q${f(bx + 20)} 270 ${x} ${y + 20}" fill="none" stroke="#24465c" stroke-width="1.6"/><g transform="translate(${x} ${y}) rotate(9)"><path d="M0 74l-13 24h26z" fill="#1d6fb8"/><path d="M0 -84L84 0L0 78L-84 0z" fill="#d9402b"/><path d="M0 -84L84 0L0 78z" fill="#f2b632"/><path d="M-84 0Q0 -58 84 0M0 -84V78" fill="none" stroke="#7a2317" stroke-width="2.5"/><path transform="translate(0 -1) scale(.72)" d="${glyph}" stroke="#fff" stroke-width="13" ${code}/></g></g><g class="birds">${bird(560, 214, 1)}${bird(600, 196, 0.8)}${bird(528, 194, 0.7)}</g>`,
    defs: "",
  };
}

function paint(s, mode) {
  const c = themes[mode], sky = mode === "dark" ? night(s) : day(s);
  const mast = s.best.x + s.step / 2, crane = s.week.x + s.step / 2 - 4, top = s.week.y;
  const weekText = s.week.total ? `, ${s.week.total} of them this week` : "";
  const bestDay = new Date(s.best.date + "T00:00:00Z").toLocaleString("en", { month: "short", day: "numeric", timeZone: "UTC" });
  const ripples = [500, 514, 530, 546].map((y, i) => `<path class="r${i % 2}" d="M${60 + i * 90} ${y}h${70 + i * 14}M${430 + i * 60} ${y + 4}h${44 + i * 10}M${760 - i * 40} ${y - 2}h${90 - i * 9}M${1010 + i * 30} ${y + 3}h60"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${NAME}. ${s.total} contributions this year${weekText}, drawn as the city of Chandigarh.">
<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${c.sky[0]}"/><stop offset=".6" stop-color="${c.sky[1]}"/><stop offset=".85" stop-color="${c.sky[2]}"/></linearGradient>${sky.defs}
<clipPath id="card"><rect width="${W}" height="${H}" rx="14"/></clipPath><clipPath id="lake"><rect y="${WATER}" width="${W}" height="${H - WATER}"/></clipPath></defs>
<style>text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
.sway{animation:sway 10s ease-in-out infinite alternate}.w1{animation:blink 9s 2s infinite}.w2{animation:blink 13s 6s infinite}.mast{animation:mast 2s steps(1) infinite}
.vane{animation:vane 9s ease-in-out infinite alternate}.boat{animation:boat 60s linear infinite alternate}.r0{animation:rip 5s ease-in-out infinite alternate}.r1{animation:rip 7s ease-in-out infinite alternate-reverse}.birds{animation:birds 40s linear infinite alternate}
@keyframes sway{from{transform:rotate(-2.5deg)}to{transform:rotate(3deg)}}@keyframes blink{0%,84%,100%{opacity:1}92%{opacity:.3}}@keyframes mast{50%{opacity:.15}}@keyframes vane{from{transform:scaleX(1)}to{transform:scaleX(.45)}}
@keyframes boat{to{transform:translateX(620px)}}@keyframes rip{to{transform:translateX(26px)}}@keyframes birds{to{transform:translate(130px,-30px)}}
@media(prefers-reduced-motion:reduce){*{animation:none!important}}</style>
<g clip-path="url(#card)"><rect width="${W}" height="${H}" fill="url(#sky)"/>${sky.back}
<path d="${ridge(5, 345, 95)}" fill="${c.hills[0]}"/><path d="${ridge(23, 385, 70)}" fill="${c.hills[1]}"/><path d="${ridge(41, 425, 45)}" fill="${c.hills[2]}"/>
${sky.front}
<g id="city"><g fill="${c.hand}"><path d="${box(s.handX - 20, GROUND - 14, 40, 14)}${box(s.handX - 3, GROUND - 58, 6, 46)}"/><g transform="translate(${f(s.handX)} ${GROUND - 54}) scale(1.05)"><path class="vane" d="M-7 0C-12 -12 -30 -18 -41 -33C-46 -42 -37 -47 -29 -40L-17 -30L-19 -60q4 -9 10 0L-6 -37L-3 -69q5 -9 11 0L9 -37L16 -63q6 -8 11 1L22 -31L34 -49q8 -5 10 4C40 -23 25 -10 8 0z"/></g></g>
<path d="${s.walls}${s.roofs}" fill="${c.wall}"/><path d="${s.shade}" fill="${c.shade}"/><g fill="${c.lit}">${s.lit.map((d, i) => `<path class="w${i}" d="${d}"/>`).join("")}</g>
<path d="M${f(mast)} ${f(s.best.y)}v-24" stroke="${c.wall}" stroke-width="3"/>
<path d="M${f(crane)} ${f(top)}v-52M${f(crane - 58)} ${f(top - 40)}H${f(crane + 16)}M${f(crane)} ${f(top - 52)}L${f(crane - 54)} ${f(top - 41)}M${f(crane)} ${f(top - 52)}l15 12M${f(crane - 46)} ${f(top - 40)}v20" fill="none" stroke="#e8a21c" stroke-width="3"/></g>
<circle class="mast" cx="${f(mast)}" cy="${f(s.best.y - 26)}" r="4.5" fill="#ff4d3d"/>
<rect y="${GROUND}" width="${W}" height="${WATER - GROUND}" fill="${c.bank}"/><rect y="${WATER}" width="${W}" height="${H - WATER}" fill="${c.water}"/>
<g clip-path="url(#lake)"><use href="#city" opacity="${c.mirror}" transform="translate(0 ${WATER + GROUND * 0.5}) scale(1 -.5)"/><g stroke="${c.ripple}" stroke-width="2" stroke-linecap="round" opacity=".55">${ripples}</g>
<g class="boat"><path d="M250 520h52l-9 13h-35z" fill="#d9402b"/><path d="M262 519v-17h28v17M258 502h36" fill="none" stroke="${mode === "dark" ? "#f4f9fd" : "#fff"}" stroke-width="3"/></g></g>
<g fill="${c.label}" font-size="17">${s.months.map((m) => `<text x="${f(m.x + 2)}" y="${GROUND + 21}">${m.name}</text>`).join("")}</g>
<text x="${f(mast - 14)}" y="${f(s.best.y - 20)}" font-size="18" fill="${c.sub}" text-anchor="end">Best week: ${s.best.total}</text>
<text x="46" y="104" font-size="70" font-weight="800" letter-spacing="-2" fill="${c.ink}">${NAME}</text>
<text x="50" y="149" font-size="26" fill="${c.sub}">${s.total} contributions this year${weekText}</text></g></svg>
`;
}

const s = scene(await load());
mkdirSync(outDir, { recursive: true });
for (const mode of Object.keys(themes)) writeFileSync(`${outDir}/city-${mode}.svg`, paint(s, mode));
console.log(`${s.towers.length} weeks, ${s.total} contributions, best week ${s.best.total}, this week ${s.week.total}`);
