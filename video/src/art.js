// Drawing helpers shared by the scenes: each returns an SVG string in a 960x540 space.
// Ported from scripts/story/story.html.
export const W = 960, H = 540;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const ease = (x) => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
export const back = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
export const lerp = (a, b, x) => a + (b - a) * x;
export const mix = (c1, c2, x) => {
  const p = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const [a, b] = [p(c1), p(c2)];
  return "#" + a.map((v, i) => Math.round(lerp(v, b[i], x)).toString(16).padStart(2, "0")).join("");
};
export const pop = (t, a, d = 0.35) => back(seg(t, a, a + d));

export const C = {
  skin: "#ffdcc2", blush: "#ffb3a7", hair: "#3a2b3d", ink: "#2b2433",
  hoodie: "#58b89c", hoodieDark: "#3f9a80",
  sweater: "#c98b5b", sweaterDark: "#a96f45", grayHair: "#9aa0a8",
  wall: "#fbf3e4", floor: "#efdfc4", desk: "#c99a6b", deskTop: "#ddb185",
  amber: "#f59e0b", red: "#ef4444", green: "#16a34a", note1: "#fef08a", note2: "#fcd34d",
};

// ---------- props ----------
export function bubble(x, y, w, h, s, inner, tail = "left", fill = "#fff") {
  if (s <= 0.01) return "";
  const tx = tail === "left" ? 26 : w - 26, dir = tail === "left" ? -1 : 1;
  return `<g transform="translate(${x} ${y + h}) scale(${s}) translate(0 ${-h})">
    <path d="M${tx - 14} ${h - 2} L${tx + dir * 6} ${h + 22} L${tx + 12} ${h - 2}Z" fill="${fill}" stroke="${C.ink}" stroke-width="3" stroke-linejoin="round"/>
    <rect width="${w}" height="${h}" rx="22" fill="${fill}" stroke="${C.ink}" stroke-width="3"/>
    <rect x="${tx - 12}" y="${h - 6}" width="24" height="8" fill="${fill}"/>
    ${inner}
  </g>`;
}
export function calendarIcon(x, y, s = 1, mark = "?", markColor = C.red) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <rect x="-26" y="-22" width="52" height="48" rx="8" fill="#fff" stroke="${C.ink}" stroke-width="3"/>
    <rect x="-26" y="-22" width="52" height="14" rx="6" fill="${C.red}" stroke="${C.ink}" stroke-width="3"/>
    <line x1="-12" y1="-30" x2="-12" y2="-16" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/>
    <line x1="12" y1="-30" x2="12" y2="-16" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/>
    <text x="0" y="19" font-size="24" font-weight="800" text-anchor="middle" fill="${markColor}">${mark}</text>
  </g>`;
}
export function docIcon(x, y, s = 1, mark = "?", markColor = C.red) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <path d="M-20 -28H10L22 -16V28H-20Z" fill="#fff" stroke="${C.ink}" stroke-width="3" stroke-linejoin="round"/>
    <line x1="-12" y1="-14" x2="8" y2="-14" stroke="#c9c2d0" stroke-width="3"/>
    <line x1="-12" y1="-6" x2="14" y2="-6" stroke="#c9c2d0" stroke-width="3"/>
    <text x="1" y="22" font-size="24" font-weight="800" text-anchor="middle" fill="${markColor}">${mark}</text>
  </g>`;
}
export function check(x, y, s = 1, color = C.green) {
  return `<path transform="translate(${x} ${y}) scale(${s})" d="M-10 0 L-3 8 L11 -9" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
}
export function wallClock(x, y, r, minutes) {
  const m = (minutes % 60) / 60 * 360, h = (minutes / 720) * 360;
  return `<g transform="translate(${x} ${y})">
    <circle r="${r}" fill="#fff" stroke="${C.ink}" stroke-width="4"/>
    ${[0, 90, 180, 270].map((a) => `<line x1="0" y1="${-r + 6}" x2="0" y2="${-r + 12}" stroke="${C.ink}" stroke-width="3" transform="rotate(${a})"/>`).join("")}
    <line x1="0" y1="0" x2="0" y2="${-r * 0.5}" stroke="${C.ink}" stroke-width="5" stroke-linecap="round" transform="rotate(${h})"/>
    <line x1="0" y1="0" x2="0" y2="${-r * 0.75}" stroke="${C.red}" stroke-width="3" stroke-linecap="round" transform="rotate(${m})"/>
    <circle r="4" fill="${C.ink}"/>
  </g>`;
}
export function windowPane(x, y, w, h, night) {
  const sky = mix("#9ad8f5", "#26285a", night);
  const sunY = lerp(y + 30, y + h + 40, night), moonY = lerp(y - 40, y + 34, night);
  return `<g>
    <clipPath id="wclip"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6"/></clipPath>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${sky}"/>
    <g clip-path="url(#wclip)">
      <circle cx="${x + w * 0.68}" cy="${sunY}" r="20" fill="#ffd34d"/>
      <circle cx="${x + w * 0.32}" cy="${moonY}" r="16" fill="#fff6c8"/>
      <circle cx="${x + w * 0.32 + 7}" cy="${moonY - 5}" r="14" fill="${sky}"/>
      ${night > 0.5 ? [[0.15, 0.3], [0.8, 0.2], [0.6, 0.55], [0.45, 0.15]].map(([a, b]) => `<circle cx="${x + w * a}" cy="${y + h * b}" r="2" fill="#fff" opacity="${(night - 0.5) * 2}"/>`).join("") : ""}
      <path d="M${x} ${y + h} L${x + 30} ${y + h - 34} L${x + 60} ${y + h - 18} L${x + 96} ${y + h - 46} L${x + w} ${y + h - 14} L${x + w} ${y + h}Z" fill="${mix("#7cc58f", "#1d2a3f", night)}"/>
    </g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="none" stroke="${C.ink}" stroke-width="5"/>
    <line x1="${x + w / 2}" y1="${y}" x2="${x + w / 2}" y2="${y + h}" stroke="${C.ink}" stroke-width="4"/>
  </g>`;
}
export function mug(x, y, s = 1, steam = 0, color = "#fff") {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    ${steam > 0 ? [0, 1].map((i) => `<path d="M${-6 + i * 12} -20 q-6 -8 0 -16 q6 -8 0 -16" fill="none" stroke="#c9c2d0" stroke-width="3" stroke-linecap="round" opacity="${0.4 + 0.5 * Math.sin(steam * 6 + i)}"/>`).join("") : ""}
    <path d="M14 -8 q14 0 14 10 q0 10 -14 10" fill="none" stroke="${C.ink}" stroke-width="4"/>
    <rect x="-16" y="-16" width="32" height="34" rx="6" fill="${color}" stroke="${C.ink}" stroke-width="3"/>
  </g>`;
}
export function stickyNote(x, y, s, rot, countdown, ring = 0) {
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
    <rect x="-70" y="-56" width="140" height="112" rx="14" fill="${C.note1}" stroke="${C.ink}" stroke-width="3"/>
    <rect x="-70" y="-56" width="140" height="26" rx="12" fill="${C.note2}" stroke="${C.ink}" stroke-width="3"/>
    <text x="0" y="-37" font-size="15" font-weight="800" text-anchor="middle" fill="${C.ink}">ICML</text>
    <text x="0" y="4" font-size="30" font-weight="900" text-anchor="middle" fill="${C.red}">${countdown.d}<tspan font-size="16">天</tspan></text>
    <text x="0" y="32" font-size="16" font-weight="700" text-anchor="middle" fill="${C.ink}" font-family="Consolas, monospace">${countdown.clock}</text>
    ${ring > 0 ? `<g transform="translate(58 -52) rotate(${Math.sin(ring * 30) * 18})"><path d="M-10 6 q0 -16 10 -16 q10 0 10 16 l4 4 h-28z" fill="${C.amber}" stroke="${C.ink}" stroke-width="2.5"/><circle cx="0" cy="13" r="3" fill="${C.ink}"/></g>` : ""}
  </g>`;
}
export function appIcon(x, y, s, rot = 0) {
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
    <rect x="-56" y="-56" width="112" height="112" rx="28" fill="#c6f2d8" stroke="#86d9aa" stroke-width="3"/>
    <g transform="rotate(-6)">
      <path d="M-30 -34H30a5 5 0 0 1 5 5V20L19 36H-30a5 5 0 0 1-5-5V-29a5 5 0 0 1 5-5Z" fill="${C.note2}"/>
      <path d="M35 20L19 36V25a5 5 0 0 1 5-5Z" fill="#f2b632"/>
      <circle cx="-1" cy="1" r="19" fill="none" stroke="#15803d" stroke-width="5"/>
      <path d="M-1 -10V1L7 6" fill="none" stroke="${C.red}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
  </g>`;
}

// ---------- characters ----------
// Kristy: long dark hair, mint hoodie. expr: "calm" | "surprised" | "stressed" | "sad" | "happy"
export function kristy(x, y, s, o = {}) {
  const { expr = "calm", look = 0, mess = 0, sweat = 0, arm = 0, bob = 0, paper = false, flip = false, blinkT = 0, legs = -1, hide = 0, glow = 0 } = o;
  const blink = (blinkT % 3.1) < 0.12;
  const eyes = blink ? `<line x1="-17" y1="-2" x2="-9" y2="-2" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/><line x1="9" y1="-2" x2="17" y2="-2" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>`
    : expr === "surprised" ? `<circle cx="${-13 + look}" cy="-3" r="6" fill="${C.ink}"/><circle cx="${13 + look}" cy="-3" r="6" fill="${C.ink}"/><circle cx="${-11 + look}" cy="-5" r="2" fill="#fff"/><circle cx="${15 + look}" cy="-5" r="2" fill="#fff"/>`
    : expr === "stressed" ? `<path d="M-19 -6 l9 4 l-9 4" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M19 -6 l-9 4 l9 4" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`
    : expr === "sad" ? `<path d="M-18 0 q5 -5 10 0" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/><path d="M8 0 q5 -5 10 0" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>`
    : expr === "stiff" ? `<circle cx="-13" cy="-3" r="4" fill="${C.ink}"/><circle cx="13" cy="-3" r="4" fill="${C.ink}"/><path d="M-22 -14 l8 -3 M22 -14 l-8 -3" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>`
    : expr === "happy" ? `<path d="M-19 0 q6 -9 12 0" fill="none" stroke="${C.ink}" stroke-width="3.5" stroke-linecap="round"/><path d="M7 0 q6 -9 12 0" fill="none" stroke="${C.ink}" stroke-width="3.5" stroke-linecap="round"/>`
    : `<ellipse cx="${-13 + look}" cy="-2" rx="4.5" ry="5.5" fill="${C.ink}"/><ellipse cx="${13 + look}" cy="-2" rx="4.5" ry="5.5" fill="${C.ink}"/>`;
  const mouth = expr === "surprised" ? `<ellipse cx="${look}" cy="20" rx="6" ry="8" fill="${C.ink}"/>`
    : expr === "stressed" ? `<path d="M-10 21 q5 -5 10 0 q5 5 10 0" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>`
    : expr === "sad" ? `<path d="M-8 22 q8 -7 16 0" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>`
    : expr === "happy" ? `<path d="M-11 14 q11 14 22 0 z" fill="${C.ink}"/>`
    : expr === "stiff" ? `<path d="M-14 18 h28" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/><path d="M-12 18 v4 M-4 18 v4 M4 18 v4 M12 18 v4" stroke="${C.ink}" stroke-width="2"/>`
    : `<path d="M-7 16 q7 6 14 0" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>`;
  const strands = mess > 0 ? [[-30, -40, -46, -70], [0, -48, 6, -82], [26, -40, 44, -68]].map(([a, b, c, d]) => `<path d="M${a} ${b} q${(c - a) / 2 + 10} ${(d - b) / 2} ${c - a} ${(d - b) * mess}" fill="none" stroke="${C.hair}" stroke-width="5" stroke-linecap="round"/>`).join("") : "";
  const armAngle = lerp(20, -150, arm);
  // legs: run-cycle phase (radians), or -1 for none (sitting behind a desk)
  const leg = (sign) => {
    const a = legs < 0 ? 0 : Math.sin(legs + (sign > 0 ? 0 : Math.PI)) * 32;
    return `<g transform="translate(${sign * 16} 140) rotate(${a})"><rect x="-10" y="0" width="20" height="62" rx="9" fill="#3d4a6b" stroke="${C.ink}" stroke-width="3"/><path d="M-12 58 h22 a8 8 0 0 1 8 8 v2 h-30z" fill="#fff" stroke="${C.ink}" stroke-width="3" stroke-linejoin="round"/></g>`;
  };
  // hide: 0..1, both arms swing behind the back (the "hands behind back" meme pose)
  const behind = "";
  const behindFront = hide > 0 ? [-1, 1].map((sg) => `<g transform="translate(${sg * 34} 86) rotate(${sg * lerp(-25, 14, hide)})"><rect x="-9" y="0" width="18" height="${lerp(52, 40, hide)}" rx="9" fill="${C.hoodie}" stroke="${C.ink}" stroke-width="3"/></g>`).join("") : "";
  return `<g transform="translate(${x} ${y + bob}) scale(${flip ? -s : s} ${s})">
    ${legs >= 0 ? leg(-1) + leg(1) : ""}
    ${behind}
    <path d="M-50 -10 C-58 40 -50 80 -40 96 L40 96 C50 80 58 40 50 -10Z" fill="${C.hair}"/>
    <path d="M-44 150 C-48 100 -36 70 0 66 C36 70 48 100 44 150Z" fill="${C.hoodie}" stroke="${C.ink}" stroke-width="3"/>
    <path d="M-18 70 L0 92 L18 70" fill="none" stroke="${C.hoodieDark}" stroke-width="3"/>
    ${behindFront}
    ${hide > 0 ? "" : `<g transform="translate(36 86) rotate(${armAngle})">
      <rect x="-9" y="0" width="18" height="52" rx="9" fill="${C.hoodie}" stroke="${C.ink}" stroke-width="3"/>
      <circle cx="0" cy="54" r="9" fill="${C.skin}" stroke="${C.ink}" stroke-width="2.5"/>
      ${paper ? `<g transform="translate(0 70) rotate(${-armAngle})">${docIcon(0, 0, 0.8, "!", C.amber)}</g>` : ""}
    </g>`}
    <rect x="-9" y="48" width="18" height="22" fill="${C.skin}"/>
    <circle cx="0" cy="0" r="48" fill="${C.skin}" stroke="${C.ink}" stroke-width="3"/>
    <path d="M-50 2 C-52 -44 -20 -56 0 -54 C26 -56 54 -40 50 4 C42 -14 26 -26 6 -30 C-6 -14 -30 -8 -50 2Z" fill="${C.hair}"/>
    <path d="M-30 -38 q14 -10 30 -8" fill="none" stroke="#6b5670" stroke-width="4" stroke-linecap="round" opacity=".7"/>
    ${strands}
    ${glow > 0 ? `<circle r="48" fill="#7fb3ff" opacity="${0.28 * glow}"/>` : ""}
    ${eyes}
    <ellipse cx="-26" cy="12" rx="7" ry="4" fill="${C.blush}" opacity=".7"/>
    <ellipse cx="26" cy="12" rx="7" ry="4" fill="${C.blush}" opacity=".7"/>
    ${mouth}
    ${sweat > 0 ? `<path transform="translate(44 -22) scale(${sweat})" d="M0 -14 C6 -4 9 2 9 6 a9 9 0 0 1 -18 0 C-9 2 -6 -4 0 -14Z" fill="#7cc7f2" stroke="${C.ink}" stroke-width="2"/>` : ""}
  </g>`;
}
// Teacher: gray hair, round glasses, brown sweater.
export function teacher(x, y, s, o = {}) {
  const { expr = "calm", cup = 0, thumb = 0, blinkT = 0, steam = 0 } = o;
  const blink = (blinkT % 3.7) < 0.12;
  const eye = (cx) => blink || expr === "smug" ? `<path d="M${cx - 6} -2 q6 -6 12 0" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>` : `<circle cx="${cx}" cy="-3" r="4" fill="${C.ink}"/>`;
  const mouth = expr === "smug" ? `<path d="M-10 22 q12 8 22 -4" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>`
    : expr === "happy" ? `<path d="M-12 16 q12 14 24 0 z" fill="${C.ink}"/>`
    : `<path d="M-8 20 h16" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>`;
  const cupA = lerp(10, -70, cup);
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <path d="M-50 150 C-54 98 -40 68 0 64 C40 68 54 98 50 150Z" fill="${C.sweater}" stroke="${C.ink}" stroke-width="3"/>
    <path d="M-14 66 L0 84 L14 66" fill="#fff" stroke="${C.ink}" stroke-width="2.5"/>
    <rect x="-9" y="46" width="18" height="22" fill="${C.skin}"/>
    <circle cx="0" cy="0" r="48" fill="${C.skin}" stroke="${C.ink}" stroke-width="3"/>
    <path d="M-48 -4 C-50 -40 -24 -54 0 -52 C26 -54 50 -40 48 -4 C40 -26 20 -34 0 -34 C-20 -34 -40 -26 -48 -4Z" fill="${C.grayHair}"/>
    <circle cx="-17" cy="-3" r="13" fill="#fff" fill-opacity=".35" stroke="${C.ink}" stroke-width="3"/>
    <circle cx="17" cy="-3" r="13" fill="#fff" fill-opacity=".35" stroke="${C.ink}" stroke-width="3"/>
    <line x1="-4" y1="-4" x2="4" y2="-4" stroke="${C.ink}" stroke-width="3"/>
    ${eye(-17)}${eye(17)}
    <path d="M-22 26 q22 22 44 0" fill="${C.grayHair}" opacity=".55"/>
    ${mouth}
    <g transform="translate(-40 88) rotate(${cupA})">
      <rect x="-9" y="0" width="18" height="50" rx="9" fill="${C.sweater}" stroke="${C.ink}" stroke-width="3"/>
      <g transform="translate(0 58) rotate(${-cupA})">${mug(0, 0, 0.8, steam, "#fff")}</g>
    </g>
    <g transform="translate(40 88) rotate(${lerp(-10, -140, thumb)})">
      <rect x="-9" y="0" width="18" height="50" rx="9" fill="${C.sweater}" stroke="${C.ink}" stroke-width="3"/>
      <circle cx="0" cy="54" r="10" fill="${C.skin}" stroke="${C.ink}" stroke-width="2.5"/>
      ${thumb > 0.5 ? `<rect x="-3" y="58" width="7" height="14" rx="3.5" fill="${C.skin}" stroke="${C.ink}" stroke-width="2.5"/>` : ""}
    </g>
  </g>`;
}

