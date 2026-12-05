import { mkdir, readFile, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const read = (path) => readFile(new URL(path, root));
const studio = JSON.parse(await read("lib/data/studio-editions.json"));
const number = (value) => Number(value.toFixed(2));
const fixedColors = ["#f5b58e", "#d48162", "#794f78", "#c6a2de", "#97d0ad", "#b0b2e8", "#de9a9f"];

function random(seed) {
  let state = seed >>> 0;
  return () => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296);
}

function decorate(w, h, rng, ink, pixel) {
  return Array.from({ length: pixel ? 80 : 150 }, () => {
    const x = number(rng() * w);
    const y = number(rng() * h);
    const alpha = number(.14 + rng() * .62);
    const size = number(.5 + rng() ** 4 * (pixel ? 5 : 2.5));
    return pixel
      ? `<rect x="${Math.round(x)}" y="${Math.round(y)}" width="${size}" height="${size}" fill="${ink}" opacity="${alpha}"/>`
      : `<circle cx="${x}" cy="${y}" r="${size}" fill="${ink}" opacity="${alpha}"/>`;
  }).join("");
}

function scene(w, h, seed, palette, content, pixel = false) {
  const tone = palette[1 + seed % (palette.length - 1)];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
<defs>
  <radialGradient id="field"><stop stop-color="${tone}" stop-opacity=".69"/><stop offset="1" stop-color="${palette[0]}"/></radialGradient>
  <radialGradient id="orb" cx=".27" cy=".23"><stop stop-color="#ffe8dc"/><stop offset=".21" stop-color="${tone}"/><stop offset=".77" stop-color="${palette[0]}"/><stop offset="1" stop-color="#090812"/></radialGradient>
  <linearGradient id="chrome" x1="0" y1="1" x2="1" y2="0"><stop stop-color="#0b0e14"/><stop offset=".19" stop-color="${tone}"/><stop offset=".29" stop-color="#f7f9f9"/><stop offset=".41" stop-color="#65717e"/><stop offset=".55" stop-color="#181721"/><stop offset=".7" stop-color="${tone}"/><stop offset=".83" stop-color="#fdf4ef"/><stop offset="1" stop-color="#252337"/></linearGradient>
  <linearGradient id="river" x2="0" y2="1"><stop stop-color="#f5ecd4" stop-opacity=".9"/><stop offset="1" stop-color="${tone}" stop-opacity=".2"/></linearGradient>
  <pattern id="texture" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 0h1v1H0zM3 3h1v1H3z" fill="#f7e7ff" opacity=".13"/></pattern>
  <pattern id="grid" width="26" height="26" patternUnits="userSpaceOnUse"><path d="M26 0H0V26" fill="none" stroke="#cbd7e9" stroke-opacity=".13"/></pattern>
</defs>
<path d="M0 0H${w}V${h}H0z" fill="url(#field)"/>
${decorate(w, h, random(seed + 540), "#fff1ec", pixel)}
${content(tone)}
<path d="M0 0H${w}V${h}H0z" fill="url(#texture)" opacity=".42"/>
</svg>`;
}

function position(x, y, scale, art, angle = 0) {
  return `<g transform="translate(${number(x)} ${number(y)}) scale(${number(scale)}) rotate(${angle})">${art}</g>`;
}

function orbit(seed, palette) {
  const r = random(seed);
  const tone = palette[1 + seed % 5];
  const angle = Math.round(-44 + 74 * r());
  const rings = Array.from({ length: 10 + seed % 12 }, (_, i) => `<ellipse cx="0" cy="0" rx="${48 + i * 1.9}" ry="${10 + i * (.7 + seed % 4 * .17)}" fill="none" stroke="${i % 4 ? tone : "#ffe5cb"}" stroke-width="${i % 5 ? .65 : 1.3}" opacity="${.24 + r() * .66}"/>`).join("");
  const paths = Array.from({ length: 6 }, (_, i) => `<path d="M${-37 + i * 2} ${-15 + i * 5}q${22 + r() * 18} ${-15 + i * 4} ${63 - i * 2} ${i * 4 - 9}" stroke="${tone}" stroke-width="${number(1.1 + r() * 2.1)}" opacity=".37" fill="none"/>`).join("");
  return `<defs><clipPath id="planet-${seed}"><circle r="37"/></clipPath></defs>
<g transform="rotate(${angle})">${rings}</g>
<circle r="37" fill="url(#orb)" stroke="${tone}" stroke-width=".75"/>
<g clip-path="url(#planet-${seed})">${paths}</g>
<g transform="rotate(${angle})"><path d="M-67 2q9 21 67 21T67 2M-56 3q9 15 56 15T56 3" fill="none" stroke="${tone}" opacity=".8" stroke-width=".85"/></g>
<circle cx="${seed % 2 ? 54 : -59}" cy="${seed % 3 ? -38 : 36}" r="${4 + seed % 8}" fill="url(#orb)" stroke="#f8dfda" stroke-width=".55"/>`;
}

function ribbon(seed, palette) {
  const r = random(seed);
  const lobes = 2 + seed % 5;
  const points = Array.from({ length: 93 }, (_, i) => {
    const t = i / 92 * Math.PI * 2;
    const radius = 32 + (7 + seed % 9) * Math.cos(lobes * t + seed / 3);
    return [number(radius * Math.cos(t) + 8 * Math.cos(t * 2)), number(radius * Math.sin(t) * (.66 + seed % 5 * .11))].join(" ");
  }).join("L");
  return `<g transform="rotate(${Math.round(r() * 150) - 75})">
<circle r="57" fill="none" stroke="${palette[1 + seed % 5]}" stroke-width=".4" opacity=".65" stroke-dasharray="1 2"/>
<path d="M${points}Z" fill="none" stroke="#0c0b12" stroke-width="15" stroke-linejoin="round"/>
<path d="M${points}Z" fill="none" stroke="url(#chrome)" stroke-width="12" stroke-linejoin="round"/>
<path d="M${points}Z" fill="none" stroke="#fff1ef" stroke-width=".45" opacity=".42"/>
<path d="M0 -${5 + seed % 6}l${6 + seed % 4} ${5 + seed % 6}L0 ${5 + seed % 6}l-${6 + seed % 4} -${5 + seed % 6}Z" fill="url(#chrome)"/>
</g>`;
}

function landscape(w, h, seed, tone) {
  const r = random(seed);
  const sunX = number(w * (.23 + .55 * r()));
  const sunY = number(h * (.2 + .14 * r()));
  const layers = ["#625876", "#494465", "#343956", "#293049", "#1c2339", "#111629"];
  const ridges = layers.map((shade, layer) => {
    const horizon = .45 + layer * .079;
    const points = Array.from({ length: 19 }, (_, i) => {
      const x = number(i * w / 18);
      const wave = Math.sin((i + layer * 2.22) * .83 + seed * .29);
      return `${x} ${number((horizon - wave * (.085 + layer * .009) + r() * .085) * h)}`;
    }).join("L");
    return `<path d="M${points}V${h}H0Z" fill="${shade}" stroke="${tone}" stroke-opacity=".48" stroke-width=".8"/>`;
  }).join("");
  const lake = `M${w * .58} ${h}Q${w * .34} ${h * .8} ${w * .62} ${h * .67}Q${w * .7} ${h * .63} ${w * .59} ${h * .59}Q${w * .75} ${h * .64} ${w * .68} ${h * .67}Q${w * .51} ${h * .77} ${w * .79} ${h}Z`;
  return `
<circle cx="${sunX}" cy="${sunY}" r="${h * .19}" fill="${tone}" opacity=".26"/>
<circle cx="${sunX}" cy="${sunY}" r="${h * (.082 + r() * .055)}" fill="#f9deb5" opacity=".93"/>
<path d="M${w*.07} ${h*.27}h${w*.25}m${w*.52} ${h*.07}h${w*.13}" stroke="#f9deb5" opacity=".52"/>
${ridges}<path d="${lake}" fill="url(#river)" opacity=".74"/> `;
}

const headShapes = [
  "M-16 -13h8v-7h16v7h8v8h6v21h-7v9h-30v-9h-7V-5h6Z",
  "M-18 -3h4v-12h10v5h12v-9h9v9h5v26h-7v8h-30v-8h-7Z",
  "M-22 -7h8v-12h28v12h8v24h-8v7h-28v-7h-8Z",
  "M-20 -6h5v-13h8v8h14v-15h9v13h5v29h-8v9h-27v-9h-6Z",
  "M-23 2h7v-16h7v-8h5v8h8v-8h5v8h7V2h7v14h-8v7h-31v-7h-7Z",
  "M-21 -4h7v-18h7v16H7v-22h7v24h7v20h-7v8h-28v-8h-7Z",
  "M-22 -6h5v-12h26v-4h5v4h5v12h7v22h-7v7h-38v-7h-7V0h4Z",
];
const adornments = [
  "M-25 -5h9v4h-5v5h-6zm42 0h9v9h-6V-1h-3Z",
  "M-23 7h13v3h-5v3h-8zm33 0h13v6h-8v-3h-5Z",
  "M-23 1h14v4h-11v5h-5zm32 0h14v9h-5V5H9Z",
  "M-9 -25h18v4H-9zm-3 4h3v4h-3zm21 0h3v4H9Z",
];

function pixelPortrait(seed, palette, mascot) {
  const r = random(seed);
  const skin = fixedColors[seed % fixedColors.length];
  const gear = palette[1 + (seed + 2) % 5];
  const frame = mascot ? headShapes[seed % headShapes.length] : "M-21 -14h8v-8h25v7h10v9h6v20h-8v8h-8v5h-24v-5h-9v-8h-7V-6h7Z";
  const visor = seed % 3 === 0
    ? `<path d="M-17 -2h34v14h-34z" fill="#192038"/><path d="M-14 2h9v3h9v3h10v2H3V7h-8V4h-9Z" fill="${gear}"/>`
    : `<path d="M-13 1h7v8h-7zm19 0h7v8H6z" fill="#20182c"/><path d="M-12 1h3v3h-3zm19 0h3v3H7Z" fill="#fff2d9"/><path d="M-4 14h8v3h-8z" fill="#4d344f"/>`;
  const steps = Array.from({ length: 8 }, (_, i) => `<path d="M${i * 11 - 42} ${42 - r() * 4}h7v6h-7Z" fill="${gear}" opacity=".4"/>`).join("");
  return `<g shape-rendering="crispEdges">
<path d="M-39 58V44h6V36h10v-7h11v-5h25v5h9v7h12v8h6v14Z" fill="#151421"/>
<path d="M-34 56V44h8v-7h13v-6H9v5h17v8h9v12Z" fill="${gear}"/>
<path d="M-14 31h27v6H8v8h-20V37h-2Z" fill="${skin}" opacity=".82"/>
<path d="M-31 48h13v8h-13zm49 0h13v8H18Z" fill="#272034" opacity=".6"/>
<path d="${frame}" fill="${skin}" stroke="#191426" stroke-width="4" stroke-linejoin="miter"/>
<path d="M-17 -10h34v7h-34z" fill="#fff4d9" opacity=".32"/>
<path d="M-19 11h5v5h28v-5h5v7h-6v5h-26v-5h-6Z" fill="#654765" opacity=".35"/>
<path d="${adornments[seed % 4]}" fill="${gear}" stroke="#21182f" stroke-width=".75"/>
${visor}${steps}
<path d="M-3 45h6v2H1v5h-3v-5h-1Z" fill="#f8ebc5"/>
</g>`;
}

function illustratedPortrait(seed, palette) {
  const shape = fixedColors[seed % fixedColors.length];
  const hood = palette[1 + seed % 5];
  const lenses = palette[1 + (seed + 2) % 5];
  const r = random(seed);
  const hairType = seed % 3;
  const hair = [
    "M-29 -5c-9-17 3-31 19-30 7-7 25-3 26 3 16 1 22 12 14 25l-9 6-7-11H-8l-10 9z",
    "M-29 -1q-1-29 28-34t32 25l-16 5-2-13-10 7-7-9-5 10-11-4-3 13z",
    "M-29 -2q-6-20 18-35 21-7 33 11 14 3 10 15L15-15 3-6l-23-6-2 13z",
  ][hairType];
  return `<g stroke="#191626" stroke-width="3" stroke-linejoin="round">
<path d="M-43 56V41q4-13 23-16l4-12h33l4 15q17 4 23 16v12z" fill="${hood}"/>
<path d="M-13 22q10-7 26 0l6 9-19 12-18-12Z" fill="#302740"/>
<path d="M-26 -15q7-14 26-14 16 0 24 14l3 11 5 6-5 4-1 10q-6 13-23 14-13-1-20-10l-6-11q-9 1-10-6-1-7 7-7z" fill="${shape}"/>
<path d="${hair}" fill="${hairType === 1 ? "#382e44" : hood}"/>
<path d="M-24 -5h49l3 2-3 13h-16L3 2H0l-4 8h-15z" fill="${lenses}"/>
<path d="M-20 -2h8l-4 8h-4zM10 -2h6l-3 7h-5z" stroke="none" fill="#fff3d9" opacity=".65"/>
<path d="M-5 18q${Math.round(7 + r() * 6)} ${seed % 2 ? 5 : -6} 12 0" fill="none" stroke-width="1.65"/>
<path d="M-10 41v12m20-13v12" fill="none" stroke-width="1.5"/>
</g>`;
}

function pitch(w, h, tone) {
  return `<path d="M${w * .15} ${h} ${w * .28} 0H${w * .4}L${w * .22} ${h}ZM${w * .8} ${h} ${w * .95} 0H${w}L${w * .91} ${h}Z" fill="${tone}" opacity=".46"/>
<g transform="translate(${w * .5} ${h * .46}) scale(${h / 120})" stroke="#211221" stroke-width="2" stroke-linejoin="round">
<path d="M-27 6-38 18l3 7 15-7 14-11-3-18z" fill="#f1ae80"/>
<path d="m6-15 13 9 22 1 1 8-22 3L5 1z" fill="#f1ae80"/>
<path d="m-14 14 15 4-8 22-19 10-3-8 13-12z" fill="#e38862"/>
<path d="m-1 17 14-1 11 19 20 7-4 8-27-8L0 31z" fill="#f7b882"/>
<path d="m-9 7 19 3 7 9-19 8-17-7z" fill="#252239"/>
<path d="m-18-19 19-6 17 8-6 14-7-3-5 18-21-5 4-13-8 5-5-12z" fill="#e63d36"/>
<path d="M-4-23q-7-8-2-16 11-8 21 2l-1 10-5 8z" fill="#f8bd87"/>
<path d="M-7-30q-3-12 9-14 11 0 14 10l-7 4-1-5-7 5z" fill="#262035"/>
<path d="m-4-13 10 4-3 9-4 0 3-7-6-3z" fill="#fff1be" stroke="none"/>
<path d="m-28 40 5 7-9 6h-12v-6l8-2zm61 3 6-4 4 4 9 5-4 6-13-2z" fill="#2a1e31"/>
</g>`;
}

function render(slug, seed, w, h, palette, mode = "edition") {
  const wide = mode === "cover";
  const pixel = slug === "etherborn" || slug === "pixel-parade";
  const focus = (motif, scale, angle = 0) => wide
    ? position(w * .23, h * .55, scale * .72, motif(seed + 11), angle - 9)
      + position(w * .76, h * .53, scale * .75, motif(seed + 27), angle + 12)
      + position(w * .5, h * .47, scale, motif(seed), angle)
    : position(w * .5, h * .47, scale, motif(seed), angle);
  return scene(w, h, seed, palette, (tone) => {
    if (slug === "celestial-archive") {
      return `<path d="M0 ${h * .82} Q${w * .52} ${h * .26} ${w} ${h * .6}" fill="none" stroke="${tone}" opacity=".39" stroke-dasharray="2 4"/>`
        + focus((index) => orbit(index, palette), h / (wide ? 154 : 150));
    }
    if (slug === "void-objects") {
      return `<path d="M0 ${h * .78}H${w}V${h}H0z" fill="url(#grid)" opacity=".48"/>`
        + focus((index) => ribbon(index, palette), h / 137);
    }
    if (slug === "lost-realms") return landscape(w, h, seed, tone);
    if (slug === "character-vault") return pitch(w, h, tone);
    if (slug === "avatar-archive") {
      return `<path d="M0 ${h * .48} ${w * .6} 0h${w * .14}L0 ${h * .68}zM${w * .32} ${h} ${w} ${h * .36}v${h * .19}L${w * .52} ${h}Z" fill="${tone}" opacity=".28"/>`
        + focus((index) => illustratedPortrait(index, palette), h / 103);
    }
    const rand = random(seed + 28);
    const skyline = slug === "etherborn" ? Array.from({ length: 19 }, (_, i) => {
      const left = Math.round(w * i / 19);
      const tall = Math.round(h * (.07 + rand() * .28));
      return `<path d="M${left} ${h - tall}h${Math.round(w / 21)}V${h}H${left}z" fill="#151127" opacity=".78"/>`;
    }).join("") : "";
    return `<path d="M0 0H${w}V${h}H0z" fill="url(#grid)" opacity=".62"/>${skyline}`
      + focus((index) => pixelPortrait(index, palette, slug === "pixel-parade"), h / 102);
  }, pixel);
}

async function footballCover() {
  const source = (await read("public/nfts/character-vault/captains-gaze.jpg")).toString("base64");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 408">
<defs>
  <linearGradient id="wall" x2="1" y2="1"><stop stop-color="#25121f"/><stop offset=".55" stop-color="#781b2b"/><stop offset="1" stop-color="#dd372e"/></linearGradient>
  <linearGradient id="fade"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".21" stop-color="#fff"/><stop offset=".87" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <mask id="portrait"><path d="M265 0h540v408H265z" fill="url(#fade)"/></mask>
  <pattern id="texture" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M0 0h1v1H0zM4 3h1v1H4z" fill="#feceb7" opacity=".3"/></pattern>
</defs>
<path d="M0 0h960v408H0z" fill="url(#wall)"/>
<path d="M0 32 396 0h149L0 107zm642 376 318-96v86l-43 10z" fill="#fb513a" opacity=".62"/>
<path d="M0 326 856 0h27L0 345zM0 379 930 0h9L0 386z" fill="#ffbf82" opacity=".48"/>
<image href="data:image/jpeg;base64,${source}" x="239" y="-125" width="580" height="775" mask="url(#portrait)"/>
<path d="M0 0h960v408H0z" fill="url(#texture)"/>
<path d="M28 84V28h145m613 352h146v-56" stroke="#ffddc2" stroke-width="2" opacity=".55" fill="none"/>
</svg>`;
}

async function footballAvatar() {
  const source = (await read("public/nfts/character-vault/matchday-gold.jpg")).toString("base64");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="95 9 554 554"><image width="736" height="736" href="data:image/jpeg;base64,${source}"/></svg>`;
}

async function output(path, contents) {
  const url = new URL(path, root);
  await mkdir(new URL("./", url), { recursive: true });
  await writeFile(url, contents);
}

let generated = 0;
for (const [index, [slug, { count, palette }]] of Object.entries(studio).entries()) {
  const seed = 281 + index * 503;
  await output(`public/collections/${slug}/cover.svg`, slug === "character-vault" ? await footballCover() : render(slug, seed, 960, 408, palette, "cover"));
  await output(`public/collections/${slug}/avatar.svg`, slug === "character-vault" ? await footballAvatar() : render(slug, seed + 92, 192, 192, palette, "avatar"));
  for (let i = 0; i < count; i++) {
    const key = String(i + 1).padStart(2, "0");
    await output(`public/nfts/studio/${slug}/${key}.svg`, render(slug, seed + 1 + i * 17, 480, 480, palette));
    generated++;
  }
}
console.log(`Wrote ${generated} artworks and ${Object.keys(studio).length * 2} cover and avatar assets.`);
