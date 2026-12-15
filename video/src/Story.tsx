import React from "react";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame } from "remotion";
// @ts-ignore plain JS drawing helpers
import * as A from "./art.js";
import { FPS, T } from "./timeline";

const { C, seg, ease, lerp, pop, clamp, mix } = A as any;
const SERIF = '"STKaiti", "KaiTi", "Kaiti SC", serif';
const SANS = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif';
const MONO = 'Consolas, "SF Mono", monospace';
const BAR = 138; // letterbox bar height for 2.39:1

// ---------- building blocks ----------
const Svg: React.FC<{ html: string; blur?: number; opacity?: number }> = ({ html, blur = 0, opacity = 1 }) => (
  <svg
    viewBox="0 0 960 540"
    width={1920}
    height={1080}
    style={{ position: "absolute", inset: 0, filter: blur ? `blur(${blur}px)` : undefined, opacity, overflow: "visible" }}
    dangerouslySetInnerHTML={{ __html: html }}
  />
);

// Camera: (x, y) in the 960x540 drawing space is put at the centre of the frame, zoomed by z.
type Cam = { x: number; y: number; z: number; shake?: number; t?: number };
const Camera: React.FC<{ cam: Cam; children: React.ReactNode }> = ({ cam, children }) => {
  const sx = cam.shake ? Math.sin((cam.t ?? 0) * 71) * cam.shake : 0;
  const sy = cam.shake ? Math.cos((cam.t ?? 0) * 53) * cam.shake : 0;
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <div
        style={{
          position: "absolute", width: 1920, height: 1080, transformOrigin: "0 0",
          transform: `translate(${960 - cam.x * 2 * cam.z + sx}px, ${540 - cam.y * 2 * cam.z + sy}px) scale(${cam.z})`,
        }}
      >
        {children}
      </div>
    </AbsoluteFill>
  );
};
const camLerp = (a: Cam, b: Cam, k: number): Cam => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) });

const Grain: React.FC<{ frame: number; amount?: number }> = ({ frame, amount = 0.07 }) => (
  <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, mixBlendMode: "overlay", opacity: amount, pointerEvents: "none" }}>
    <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={frame % 12} /><feColorMatrix type="saturate" values="0" /></filter>
    <rect width="1920" height="1080" filter="url(#grain)" />
  </svg>
);
const Vignette: React.FC<{ strength?: number }> = ({ strength = 0.45 }) => (
  <AbsoluteFill style={{ background: `radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(10,6,20,${strength}) 100%)`, pointerEvents: "none" }} />
);
const Tint: React.FC<{ css: string; blend?: React.CSSProperties["mixBlendMode"]; opacity?: number }> = ({ css, blend = "soft-light", opacity = 1 }) => (
  <AbsoluteFill style={{ background: css, mixBlendMode: blend, opacity, pointerEvents: "none" }} />
);
const Fade: React.FC<{ color?: string; a: number }> = ({ color = "#000", a }) =>
  a > 0.001 ? <AbsoluteFill style={{ background: color, opacity: clamp(a) }} /> : null;

const Letterbox: React.FC<{ open: number }> = ({ open }) => {
  const h = BAR * (1 - ease(open));
  if (h < 0.5) return null;
  return (
    <>
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: h, background: "#07060a" }} />
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: h, background: "#07060a" }} />
    </>
  );
};

// A line of dialogue. Sits in the lower letterbox bar while the bars are up, otherwise on a soft pill.
const Subtitle: React.FC<{ t: number; from: number; to: number; who?: string; text: string; bars: boolean; aside?: string }> = ({ t, from, to, who, text, bars, aside }) => {
  if (t < from || t > to) return null;
  const a = Math.min(seg(t, from, from + 0.18), 1 - seg(t, to - 0.18, to));
  const chars = Math.ceil(text.length * seg(t, from, from + Math.min(0.9, text.length * 0.045)));
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: bars ? 38 : 64, display: "flex", justifyContent: "center", opacity: a }}>
      <div style={{
        fontFamily: SANS, fontSize: 40, color: "#fff", letterSpacing: 1, padding: bars ? 0 : "14px 34px",
        background: bars ? "none" : "rgba(15,12,24,.62)", borderRadius: 999, textShadow: "0 2px 8px rgba(0,0,0,.5)",
        display: "flex", alignItems: "baseline", gap: 18,
      }}>
        {who && <span style={{ color: "#fbbf24", fontSize: 30, fontWeight: 700 }}>{who}</span>}
        {aside && <span style={{ color: "#a5b4c8", fontSize: 28 }}>{aside}</span>}
        <span>{text.slice(0, chars)}<span style={{ opacity: 0 }}>{text.slice(chars)}</span></span>
      </div>
    </div>
  );
};

// Time / place stamp, typed out like a film's location card.
const Stamp: React.FC<{ t: number; from: number; to: number; text: string; bars: boolean }> = ({ t, from, to, text, bars }) => {
  if (t < from || t > to) return null;
  const a = Math.min(seg(t, from, from + 0.1), 1 - seg(t, to - 0.25, to));
  const n = Math.ceil(text.length * seg(t, from, from + 0.5));
  return (
    <div style={{
      position: "absolute", left: 64, top: bars ? 46 : 52, fontFamily: MONO, fontSize: 32, color: "#f5f1e8", opacity: a,
      letterSpacing: 3, background: bars ? "none" : "rgba(15,12,24,.55)", padding: bars ? 0 : "8px 18px", borderRadius: 8,
    }}>
      <span style={{ color: "#ef4444" }}>● </span>{text.slice(0, n)}
    </div>
  );
};

// Act title, in the manner of a chapter card.
const Chapter: React.FC<{ t: number; from: number; to: number; act: string; title: string; dim?: boolean }> = ({ t, from, to, act, title, dim }) => {
  if (t < from || t > to) return null;
  const a = Math.min(seg(t, from, from + 0.45), 1 - seg(t, to - 0.4, to));
  const k = ease(seg(t, from, to));
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: a, background: dim ? `rgba(8,6,14,${0.55 * a})` : undefined }}>
      <div style={{ fontFamily: SERIF, color: "#f5ecd8", textAlign: "center", filter: `blur(${(1 - seg(t, from, from + 0.5)) * 6}px)` }}>
        <div style={{ fontSize: 34, letterSpacing: lerp(26, 16, k), opacity: 0.8, marginBottom: 18 }}>{act}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 36 }}>
          <div style={{ height: 2, width: lerp(40, 120, k), background: "#f5ecd8", opacity: 0.6 }} />
          <div style={{ fontSize: 92, letterSpacing: lerp(18, 8, k), textShadow: "0 4px 30px rgba(0,0,0,.45)" }}>{title}</div>
          <div style={{ height: 2, width: lerp(40, 120, k), background: "#f5ecd8", opacity: 0.6 }} />
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ---------- scene art ----------
const office = (t: number, o: { night?: number; clock?: boolean; dawn?: number } = {}) => {
  const night = o.night ?? 0;
  const wall = mix(C.wall, "#2e2a48", night * 0.9);
  const floor = mix(C.floor, "#24203a", night * 0.9);
  return `<rect x="-200" y="-200" width="1360" height="940" fill="${wall}"/>
    <rect x="-200" y="410" width="1360" height="330" fill="${floor}"/>
    <rect x="-200" y="404" width="1360" height="8" fill="${mix("#e6d3b3", "#1c1930", night)}"/>
    ${A.windowPane(380, 70, 200, 150, night)}
    ${o.clock === false ? "" : A.wallClock(700, 120, 38, t * 8)}
    <g transform="rotate(-4 105 165)">
      <rect x="70" y="120" width="70" height="90" rx="6" fill="#fff" stroke="${C.ink}" stroke-width="3"/>
      <rect x="80" y="135" width="50" height="6" rx="3" fill="#d7d0de"/><rect x="80" y="150" width="40" height="6" rx="3" fill="#d7d0de"/>
      <rect x="80" y="170" width="30" height="20" rx="3" fill="${C.note1}"/>
    </g>
    <g transform="translate(850 250)"><rect x="-22" y="0" width="44" height="60" rx="8" fill="#d97757" stroke="${C.ink}" stroke-width="3"/>
      <path d="M0 0 C-30 -30 -34 -70 -6 -90 M0 0 C24 -40 40 -60 30 -94 M0 0 C4 -40 -4 -80 8 -110" fill="none" stroke="#3f9a80" stroke-width="7" stroke-linecap="round"/></g>`;
};
const deskL = () => `<rect x="40" y="380" width="300" height="20" rx="6" fill="${C.deskTop}" stroke="${C.ink}" stroke-width="3"/>
  <rect x="60" y="400" width="14" height="80" fill="${C.desk}" stroke="${C.ink}" stroke-width="3"/><rect x="306" y="400" width="14" height="80" fill="${C.desk}" stroke="${C.ink}" stroke-width="3"/>`;
const deskR = () => `<rect x="600" y="380" width="320" height="20" rx="6" fill="${C.deskTop}" stroke="${C.ink}" stroke-width="3"/>
  <rect x="620" y="400" width="14" height="80" fill="${C.desk}" stroke="${C.ink}" stroke-width="3"/><rect x="886" y="400" width="14" height="80" fill="${C.desk}" stroke="${C.ink}" stroke-width="3"/>`;
const laptop = (x: number, y: number, s: number, screen = "", glow = 0) => `<g transform="translate(${x} ${y}) scale(${s})">
  ${glow > 0 ? `<ellipse cx="0" cy="-50" rx="190" ry="120" fill="#8ab4ff" opacity="${0.18 * glow}"/>` : ""}
  <rect x="-80" y="-104" width="160" height="104" rx="8" fill="#3b3448" stroke="${C.ink}" stroke-width="3"/>
  <rect x="-72" y="-96" width="144" height="88" rx="4" fill="${mix("#f4f6fb", "#cfe0ff", glow)}"/>
  <g transform="translate(-72 -96)">${screen}</g>
  <path d="M-96 0 H96 L86 10 H-86Z" fill="#cfc8d9" stroke="${C.ink}" stroke-width="3" stroke-linejoin="round"/></g>`;
const shadow = (x: number, y: number, w: number) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${w * 0.16}" fill="#000" opacity=".12"/>`;
const sparkle = (x: number, y: number, s: number, color = C.amber) =>
  s > 0 ? `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -14 L4 -4 L14 0 L4 4 L0 14 L-4 4 L-14 0 L-4 -4Z" fill="${color}"/>` : "";

// Macro clock for the cold open: 60 ticks, a second hand that snaps each second.
const macroClock = (t: number) => {
  const sec = Math.floor(t) + back(seg(t % 1, 0, 0.18)) - 1;
  const ticks = Array.from({ length: 60 }, (_, i) =>
    `<line x1="0" y1="-178" x2="0" y2="${i % 5 ? -166 : -150}" stroke="${C.ink}" stroke-width="${i % 5 ? 3 : 7}" stroke-linecap="round" transform="rotate(${i * 6})"/>`).join("");
  return `<g transform="translate(480 270)">
    <circle r="214" fill="#e9dcc2"/><circle r="200" fill="#fffaf0" stroke="${C.ink}" stroke-width="10"/>
    <circle r="200" fill="url(#glass)"/>
    ${ticks}
    <line x1="0" y1="20" x2="0" y2="-100" stroke="${C.ink}" stroke-width="14" stroke-linecap="round" transform="rotate(${-62 + t * 0.5})"/>
    <line x1="0" y1="24" x2="0" y2="-150" stroke="${C.ink}" stroke-width="9" stroke-linecap="round" transform="rotate(${118 + t * 6 / 60})"/>
    <g transform="rotate(${(sec + 50) * 6})"><line x1="0" y1="40" x2="0" y2="-172" stroke="${C.red}" stroke-width="4" stroke-linecap="round"/><circle cy="-120" r="9" fill="${C.red}"/></g>
    <circle r="12" fill="${C.red}"/><circle r="5" fill="#fff"/>
  </g>
  <defs><radialGradient id="glass" cx=".3" cy=".25" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>`;
};
function back(x: number) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }

const bokeh = (t: number, warm = true) => Array.from({ length: 16 }, (_, i) => {
  const x = (i * 197) % 1000 - 20, y = (i * 113) % 560, r = 20 + (i * 37) % 50;
  const c = warm ? ["#ffd28a", "#ffe9b8", "#c6f2d8", "#ffb38a"][i % 4] : ["#8ab4ff", "#b9a8ff", "#7fe3d0"][i % 3];
  return `<circle cx="${x + Math.sin(t * 0.4 + i) * 10}" cy="${y}" r="${r}" fill="${c}" opacity=".35"/>`;
}).join("");

// ---------- the scenes ----------
const TAGS: [string, number][] = [
  ["AoE 是哪？", 10.3], ["UTC−12", 11.1], ["PT 还是 PDT？", 11.9], ["Important Dates", 12.7], ["Deadline Extended!", 13.5],
  ["CFP v3（更新）", 14.3], ["北京时间 = ？", 15.1], ["Page limit: 8? 9?", 15.9], ["Submission Guidelines", 16.7],
];

function SceneOpen({ t, frame }: { t: number; frame: number }) {
  const z = lerp(1.0, 1.14, ease(seg(t, 0, 4)));
  const rack = seg(t, 3.3, 4.0);
  return (
    <>
      <AbsoluteFill style={{ background: "#f3e6cc" }} />
      <Camera cam={{ x: 480, y: 270, z }}>
        <Svg html={`<rect x="-100" y="-100" width="1160" height="740" fill="#f3e6cc"/>${bokeh(t)}`} blur={18} />
        <Svg html={macroClock(t + 5)} blur={rack * 14 + 1.5} />
        <Svg html={`<rect x="-100" y="-100" width="1160" height="740" fill="#140f1c" opacity=".38"/>`} />
      </Camera>
      <Tint css="linear-gradient(120deg, rgba(255,190,120,.55), rgba(255,255,255,0) 60%)" />
      <Chapter t={t} from={0.7} to={3.5} act="第 一 幕" title="一个简单的问题" />
      <Fade a={1 - seg(t, 0, 0.6)} />
      <Fade color="#fff" a={rack * 0.6} />
    </>
  );
}

function SceneAsk({ t }: { t: number }) {
  const u = t - T.ask;
  const cu = t >= 7.2;
  const steam = u;
  const bg = office(t) + deskL() + deskR() + A.mug(280, 364, 0, 0) + shadow(190, 410, 90) + shadow(690, 410, 90);
  const teacher = A.teacher(190, 266, 1, { expr: "calm", cup: seg(u, 0, 0.35) * (1 - seg(u, 0.7, 1.0)), blinkT: t, steam });
  const lap = laptop(760, 380, 1.05, `<rect x="10" y="10" width="124" height="10" rx="5" fill="#d7d0de"/><rect x="10" y="28" width="90" height="8" rx="4" fill="#e6e1ec"/>`);
  const turn = seg(t, 6.3, 6.6);
  const kristy = A.kristy(690, 266, 1, {
    expr: !cu ? (turn > 0.5 ? "surprised" : "calm") : t < 7.9 ? "surprised" : "happy",
    look: -6 * turn, blinkT: t + 1, arm: cu ? 0.7 * ease(seg(t, 7.9, 8.3)) : 0,
  });
  const bubble = A.bubble(250, 90, 250, 104, pop(u, 0.9) * (1 - seg(t, 6.9, 7.1)), `
    <text x="24" y="36" font-size="20" font-weight="700" fill="${C.ink}">Kristy～</text>
    ${A.calendarIcon(92, 70, 0.62)}${A.docIcon(158, 70, 0.62)}
    <text x="204" y="82" font-size="32" font-weight="900" fill="${C.amber}">?</text>`);
  const bang = turn > 0 && !cu ? `<text x="722" y="${190 - 10 * pop(t, 6.4)}" font-size="46" font-weight="900" fill="${C.red}">!</text>` : "";
  const cam: Cam = cu
    ? camLerp({ x: 690, y: 262, z: 2.5 }, { x: 690, y: 258, z: 2.7 }, seg(t, 7.2, 9.5))
    : camLerp({ x: 480, y: 290, z: 1.0 }, { x: 440, y: 270, z: 1.12 }, ease(seg(t, 4, 7.2)));
  return (
    <>
      <Camera cam={cam}>
        <Svg html={bg + (cu ? teacher : "")} blur={cu ? 5 : 0} />
        {!cu && <Svg html={teacher} />}
        <Svg html={lap + kristy + bang + (cu ? sparkle(740, 220, pop(t, 8.0) * 0.8) + sparkle(640, 200, pop(t, 8.1) * 0.6) : "") + bubble} />
      </Camera>
      <Tint css="linear-gradient(110deg, rgba(255,214,150,.6) 0%, rgba(255,255,255,0) 55%)" />
      <Tint css="linear-gradient(160deg, rgba(255,240,200,.35), rgba(0,0,0,0) 40%)" blend="screen" />
    </>
  );
}

function SceneMontage({ t }: { t: number }) {
  const u = t - T.montage;
  const night = ease(seg(u, 0.6, 7.4));
  const tabs = Math.min(14, 1 + Math.floor(u * 1.5));
  const scroll = (u * 160) % 120;
  let hit = 0;
  for (const [, at] of TAGS) if (t >= at && t < at + 0.25) hit = Math.max(hit, 1 - (t - at) / 0.25);
  const bgCol = mix(C.wall, "#2a2644", night * 0.92);
  let s = `<rect x="-300" y="-300" width="1560" height="1140" fill="${bgCol}"/>
    <rect x="-300" y="430" width="1560" height="410" fill="${mix(C.floor, "#1f1b33", night * 0.92)}"/>
    ${A.windowPane(60, 60, 200, 150, night)}
    ${A.wallClock(150, 300, 44, u * 110)}`;
  s += `<g transform="translate(430 50)">
    <rect width="480" height="330" rx="14" fill="${mix("#ffffff", "#dfe8ff", night)}" stroke="${C.ink}" stroke-width="4"/>
    <rect width="480" height="44" rx="12" fill="#e9e4f0"/><rect y="30" width="480" height="14" fill="#e9e4f0"/>
    ${Array.from({ length: tabs }, (_, i) => {
      const tw = Math.max(22, 400 / tabs - 4);
      return `<rect x="${10 + i * (tw + 4)}" y="10" width="${tw}" height="28" rx="7" fill="${i === tabs - 1 ? "#fff" : "#d7d0de"}" stroke="${C.ink}" stroke-width="2"/>`;
    }).join("")}
    <text x="466" y="31" font-size="14" font-weight="800" text-anchor="end" fill="${C.red}">×${tabs * 3}</text>
    <rect x="16" y="56" width="448" height="22" rx="11" fill="#f2eff6" stroke="#d7d0de" stroke-width="2"/>
    <clipPath id="pg"><rect x="0" y="86" width="480" height="236"/></clipPath>
    <g clip-path="url(#pg)">${Array.from({ length: 12 }, (_, i) => `<rect x="24" y="${96 + i * 30 - scroll}" width="${[300, 400, 260, 380, 330, 420][i % 6]}" height="12" rx="6" fill="#e6e1ec"/>`).join("")}</g>
  </g>`;
  TAGS.forEach(([label, at], i) => {
    const k = seg(t, at, at + 0.22);
    if (k <= 0) return;
    const sc = lerp(2.6, 1, ease(k));
    const fade = 1 - seg(t, at + 1.8, at + 2.6) * 0.7;
    const x = 470 + ((i * 151) % 360), y = 130 + ((i * 83) % 210);
    const w = label.length * 13 + 34;
    s += `<g transform="translate(${x} ${y}) rotate(${(i % 2 ? 1 : -1) * 5}) scale(${sc})" opacity="${fade * k}">
      <rect x="${-w / 2}" y="-20" width="${w}" height="40" rx="10" fill="${i % 3 === 0 ? C.note1 : i % 3 === 1 ? "#fff" : "#ffd5d5"}" stroke="${C.ink}" stroke-width="2.5"/>
      <text y="8" font-size="20" font-weight="800" text-anchor="middle" fill="${C.ink}">${label}</text></g>`;
  });
  s += `<rect x="250" y="400" width="420" height="20" rx="6" fill="${C.deskTop}" stroke="${C.ink}" stroke-width="3"/>
    <rect x="270" y="420" width="14" height="80" fill="${C.desk}" stroke="${C.ink}" stroke-width="3"/><rect x="636" y="420" width="14" height="80" fill="${C.desk}" stroke="${C.ink}" stroke-width="3"/>`;
  const mugs = Math.min(6, Math.floor(u / 1.3));
  for (let i = 0; i < mugs; i++) s += A.mug(590 + (i % 3) * 30, 382 - Math.floor(i / 3) * 33, 0.68, 0, ["#fff", "#fde68a", "#bfdbfe", "#fecaca", "#ddd6fe", "#bbf7d0"][i]);
  const eureka = t >= 19.45;
  const k = A.kristy(400, 256, 1, {
    expr: eureka ? "happy" : u < 1.8 ? "calm" : "stressed", mess: seg(u, 1.6, 6.5), glow: night,
    sweat: !eureka && u > 2.4 ? 0.8 + 0.2 * Math.sin(u * 8) : 0, bob: eureka ? -6 * pop(t, 19.45) : Math.sin(u * 22) * 1.5, blinkT: u, look: 6,
    arm: eureka ? 0.9 : 0, paper: eureka,
  });
  const lap = laptop(470, 400, 0.8, `<rect x="10" y="12" width="${50 + (u * 40) % 70}" height="8" rx="4" fill="#d7d0de"/>`, night);
  // camera: wide, drifting in; then a close-up on her face as the night drags on
  let cam: Cam;
  if (t < 16.2) cam = camLerp({ x: 480, y: 270, z: 1.0 }, { x: 560, y: 240, z: 1.18 }, ease(seg(t, T.montage, 16.2)));
  else cam = camLerp({ x: 404, y: 258, z: 2.5 }, { x: 402, y: 254, z: 3.3 }, ease(seg(t, 16.2, 19.4)));
  cam.shake = hit * 10 + (t > 17.6 && t < 19.4 ? seg(t, 17.6, 19.4) * 6 : 0);
  cam.t = t;
  const cu = t >= 16.2;
  return (
    <>
      <Camera cam={cam}>
        <Svg html={s} blur={cu ? 6 : 0} />
        <Svg html={lap + k + (eureka ? sparkle(450, 190, pop(t, 19.5)) + sparkle(350, 175, pop(t, 19.55) * 0.7) : "")} />
      </Camera>
      <Tint css={`radial-gradient(ellipse at 45% 55%, rgba(120,160,255,${0.35 * night}), rgba(10,10,40,${0.55 * night}) 75%)`} blend="multiply" opacity={1} />
      <Tint css={`radial-gradient(circle at 48% 50%, rgba(140,180,255,${0.4 * night}), rgba(0,0,0,0) 45%)`} blend="screen" />
      <Chapter t={t} from={9.55} to={11.3} act="第 二 幕" title="匆匆忙忙，连滚带爬" dim />
      <Fade color="#fff" a={1 - Math.abs(t - 19.45) / 0.12} />
    </>
  );
}

function ScenePunch({ t }: { t: number }) {
  const u = t - T.punch;
  const runK = ease(seg(t, 20.0, 21.3));
  const kx = lerp(980, 500, runK);
  const running = t < 21.3;
  const freeze = t >= 22.15 && t < 24.0;
  const shamed = t >= 24.0;
  const tilt = ease(seg(t, 22.2, 22.6));
  const hide = ease(seg(t, 24.1, 24.7));
  let bg = office(t, { clock: true }) + deskL() + shadow(190, 410, 90) + shadow(kx, 478, 60);
  bg += A.teacher(190, 266, 1, { expr: t > 22.3 ? "smug" : "calm", cup: seg(t, 22.9, 23.2) * (1 - seg(t, 23.7, 24.0)), blinkT: u, steam: u });
  bg += `<g transform="translate(290 380) rotate(${lerp(0, -10, tilt)})">
    <rect x="-10" y="-120" width="130" height="96" rx="8" fill="#3b3448" stroke="${C.ink}" stroke-width="3"/>
    <rect x="-2" y="-112" width="114" height="80" rx="4" fill="#f4f6fb"/>
    ${A.calendarIcon(36, -72, 0.7, "", C.green)}${A.check(36, -66, 1.1)}
    <rect x="66" y="-100" width="36" height="30" rx="4" fill="${C.note1}" stroke="${C.ink}" stroke-width="2"/>
    <rect x="44" y="-24" width="22" height="24" fill="#3b3448" stroke="${C.ink}" stroke-width="3"/></g>`;
  const kr = A.kristy(kx, 248 + (running ? -Math.abs(Math.sin(u * 13)) * 12 : 0), 0.95, {
    legs: running ? u * 13 : 0,
    expr: shamed ? "stiff" : "happy", arm: shamed ? 0 : running ? 0.4 : 0.9, paper: !shamed, blinkT: shamed ? 0.5 : u, mess: 0.8,
    hide: shamed ? Math.max(0.01, hide) : 0, sweat: shamed ? 1 : 0,
  });
  const bubble = A.bubble(250, 118, 210, 66, pop(t, 22.3) * (1 - seg(t, 23.9, 24.0)), `<text x="105" y="43" font-size="23" font-weight="800" text-anchor="middle" fill="${C.ink}">早查到啦～</text>`);
  const cloud = shamed ? `<g transform="translate(${kx} 158) scale(${ease(seg(t, 24.6, 25.2))})">
      <ellipse rx="62" ry="26" fill="#9c97a8"/><ellipse cx="-34" cy="6" rx="30" ry="22" fill="#9c97a8"/><ellipse cx="34" cy="6" rx="30" ry="22" fill="#9c97a8"/>
      ${[-26, 0, 26].map((dx, i) => `<line x1="${dx}" y1="28" x2="${dx - 4}" y2="${40 + ((u * 120 + i * 13) % 26)}" stroke="#7cc7f2" stroke-width="3" stroke-linecap="round"/>`).join("")}</g>` : "";
  let cam: Cam = camLerp({ x: 520, y: 280, z: 1.05 }, { x: 420, y: 270, z: 1.1 }, ease(seg(t, 20, 22.1)));
  if (freeze) cam = camLerp({ x: 330, y: 250, z: 1.4 }, { x: 330, y: 250, z: 1.46 }, seg(t, 22.15, 24));
  if (shamed) cam = camLerp({ x: kx, y: 280, z: 1.55 }, { x: kx, y: 276, z: 1.68 }, seg(t, 24, 27));
  return (
    <>
      <Camera cam={cam}>
        <Svg html={bg} blur={shamed ? 5 : 0} />
        <Svg html={kr + cloud + bubble} />
      </Camera>
      <Tint css="linear-gradient(100deg, rgba(255,170,110,.55), rgba(255,255,255,0) 60%)" />
      {freeze && <Tint css="rgba(40,30,60,1)" blend="saturation" opacity={0.55} />}
      {shamed && t > 24.5 && <Sticker t={t} from={24.5} text="背手负鼠.jpg" />}
      <Fade a={seg(t, 26.6, 27.0)} />
    </>
  );
}

const Sticker: React.FC<{ t: number; from: number; text: string }> = ({ t, from, text }) => {
  const k = pop(t, from, 0.3);
  return (
    <div style={{
      position: "absolute", right: 210, top: 300, transform: `rotate(-7deg) scale(${k})`, background: "#fffdf5", padding: "18px 30px",
      fontFamily: SANS, fontSize: 40, fontWeight: 800, color: C.ink, boxShadow: "0 12px 30px rgba(0,0,0,.25)", borderRadius: 6,
    }}>
      <div style={{ position: "absolute", left: "50%", top: -16, width: 110, height: 30, marginLeft: -55, background: "rgba(253,224,71,.8)", transform: "rotate(3deg)" }} />
      （{text}）
      <div style={{ fontSize: 24, fontWeight: 400, color: "#7a7086", marginTop: 6 }}>弱小、无助，但强装镇定</div>
    </div>
  );
};

function SceneReveal({ t }: { t: number }) {
  const fall = ease(seg(t, 27.0, 29.0));
  const hit = t >= 29.0;
  const k = pop(t, 29.0, 0.6);
  const rays = Array.from({ length: 14 }, (_, i) => `<rect x="-7" y="-420" width="14" height="230" rx="7" fill="#fff" opacity=".35" transform="rotate(${i * (360 / 14) + t * 14})"/>`).join("");
  const dust = Array.from({ length: 40 }, (_, i) => {
    const x = (i * 211) % 960, y = ((i * 97 + t * 18 * (1 + (i % 3))) % 600) - 30;
    return `<circle cx="${x}" cy="${y}" r="${1 + (i % 3)}" fill="#fff6d0" opacity="${0.25 + 0.4 * ((i * 7) % 10) / 10}"/>`;
  }).join("");
  if (!hit) {
    return (
      <>
        <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 30%, #2c2640, #07060a 70%)" }} />
        <Svg html={`<polygon points="430,-20 530,-20 640,560 320,560" fill="url(#shaft)"/>
          <defs><linearGradient id="shaft" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff1c2" stop-opacity=".45"/><stop offset="1" stop-color="#fff1c2" stop-opacity="0"/></linearGradient></defs>
          ${dust}${A.stickyNote(480 + Math.sin(t * 2.2) * 30, lerp(-30, 250, fall), 0.9, Math.sin(t * 1.8) * 14, { d: "?", clock: "--:--:--" })}`} />
        <Fade a={1 - seg(t, 27.0, 27.4)} />
      </>
    );
  }
  return (
    <>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 45%, #c9f5dc, #8fdcb3 80%)" }} />
      <Svg html={`<g transform="translate(480 230)">${rays}</g>${dust}${A.appIcon(480, 220, 1.55 * k, (1 - k) * -40)}`} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 190 }}>
        <div style={{ fontFamily: SANS, fontWeight: 900, fontSize: 96, color: C.ink, letterSpacing: 6, opacity: seg(t, 29.35, 29.7), transform: `translateY(${(1 - ease(seg(t, 29.35, 29.8))) * 30}px)` }}>稿时贴 DueNote</div>
        <div style={{ fontFamily: SERIF, fontSize: 46, color: "#1f5f43", marginTop: 14, letterSpacing: 8, opacity: seg(t, 29.8, 30.2) }}>把截稿日，贴在桌面上</div>
      </AbsoluteFill>
      <Fade color="#fff" a={1 - seg(t, 29.0, 29.5)} />
    </>
  );
}

// The desktop widget, close up: what Kristy glances at.
const Widget: React.FC<{ t: number }> = ({ t }) => {
  const left = 12 * 86400 + 3 * 3600 + 20 * 60 + 49 - Math.floor(t - 33.7);
  const fmt = (v: number) => `${Math.floor(v / 86400)}天 ${String(Math.floor(v / 3600) % 24).padStart(2, "0")}:${String(Math.floor(v / 60) % 60).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
  const rows = [
    ["ICML", "CCF-A", left, "#ef4444"], ["ACL", "CCF-A", left + 9 * 86400 - 7000, "#f59e0b"], ["IJCAI", "CCF-B", left + 17 * 86400 + 3000, "#f59e0b"],
  ] as const;
  const z = lerp(1.0, 1.08, seg(t, 33.7, 34.9));
  const ring = pop(t, 34.0, 0.4);
  return (
    <AbsoluteFill style={{ background: "linear-gradient(120deg,#312e81 0%,#7c3aed 35%,#db2777 70%,#f59e0b 100%)", alignItems: "center", justifyContent: "center" }}>
      <div style={{ transform: `scale(${z})`, width: 980, padding: "40px 50px", borderRadius: 40, background: "rgba(255,255,255,.18)", border: "2px solid rgba(255,255,255,.45)", boxShadow: "0 40px 80px rgba(20,10,40,.45)", backdropFilter: "blur(20px)", color: "#fff", fontFamily: SANS }}>
        {rows.map(([name, lvl, v, col], i) => (
          <div key={name} style={{ display: "flex", alignItems: "center", padding: "22px 26px", borderRadius: 22, marginBottom: 12, background: i === 0 ? `rgba(255,255,255,${0.12 + 0.14 * ring})` : "transparent", boxShadow: i === 0 ? `0 0 0 ${4 * ring}px rgba(253,224,71,.9)` : undefined }}>
            <div style={{ width: 10, height: 54, borderRadius: 5, background: col, marginRight: 26 }} />
            <div style={{ fontSize: 52, fontWeight: 800, width: 210 }}>{name}</div>
            <div style={{ fontSize: 26, padding: "4px 14px", borderRadius: 10, background: "rgba(255,255,255,.25)", marginRight: "auto" }}>{lvl}</div>
            <div style={{ fontFamily: MONO, fontSize: 56, fontWeight: 800, color: i === 0 ? "#fde047" : "#fff" }}>{fmt(v)}</div>
          </div>
        ))}
        <div style={{ display: "flex", gap: 18, marginTop: 18, fontSize: 30, opacity: 0.95 }}>
          {["北京时间 · 已按 AoE 换算", "正文 8 页", "双盲"].map((x) => (
            <div key={x} style={{ padding: "10px 22px", borderRadius: 999, background: "rgba(255,255,255,.2)" }}>✓ {x}</div>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};

function SceneEasy({ t }: { t: number }) {
  const u = t - T.easy;
  const glance = seg(t, 33.3, 33.6);
  const insert = t >= 33.7 && t < 34.9;
  const thumb = ease(seg(t, 37.0, 37.4));
  if (insert) return <Widget t={t} />;
  let s = office(t, { clock: false }) + deskL() + deskR() + shadow(190, 410, 90) + shadow(690, 410, 90);
  s += A.teacher(190, 266, 1, { expr: t > 37 ? "happy" : "calm", thumb, blinkT: u });
  s += laptop(760, 380, 1.05, "");
  s += A.stickyNote(792, 322, 0.6, 4, { d: 12, clock: `03:20:${String(Math.max(0, 49 - Math.floor(u))).padStart(2, "0")}` }, glance > 0 && t < 34.9 ? t : 0);
  const k = A.kristy(670, 266, 1, { expr: t < 33.3 ? "calm" : t < 34.9 ? "surprised" : "happy", look: glance * 8 * (1 - seg(t, 34.9, 35.1)), blinkT: u + 2, arm: t > 35 ? 0.55 : 0 });
  const ask = A.bubble(250, 96, 200, 84, pop(t, 32.6) * (1 - seg(t, 33.4, 33.6)), `${A.calendarIcon(52, 44, 0.6)}${A.docIcon(112, 44, 0.6)}<text x="152" y="58" font-size="30" font-weight="900" fill="${C.amber}">?</text>`);
  const ans = A.bubble(470, 66, 260, 110, pop(t, 35.0) * (1 - seg(t, 38.9, 39.2)), `
    ${A.calendarIcon(58, 58, 0.72, "12", C.ink)}${A.docIcon(130, 58, 0.72, "8", C.ink)}
    <g transform="translate(204 60)"><circle r="24" fill="#dcfce7" stroke="${C.green}" stroke-width="3"/>${A.check(0, 2, 1.1)}</g>`, "right");
  const sp = thumb > 0.5 ? [[120, 170], [270, 210], [90, 260], [300, 140]].map(([x, y], i) => sparkle(x, y, pop(t, 37.3 + i * 0.1))).join("") : "";
  const watch = t > 35 ? `<g transform="translate(420 300)" opacity="${seg(t, 35, 35.3)}"><circle r="24" fill="#fff" stroke="${C.ink}" stroke-width="3"/>
      <line x1="0" y1="0" x2="0" y2="-15" stroke="${C.red}" stroke-width="3" stroke-linecap="round" transform="rotate(${seg(t, 35, 35.5) * 36})"/>
      <rect x="-6" y="-34" width="12" height="8" rx="2" fill="${C.ink}"/><text x="38" y="10" font-size="30" font-weight="900" fill="${C.green}">1s</text></g>` : "";
  const cam = camLerp({ x: 480, y: 280, z: 1.0 }, { x: 470, y: 270, z: 1.06 }, seg(t, 31.5, 39.5));
  return (
    <>
      <Camera cam={cam}><Svg html={s + k + ask + ans + sp + watch} /></Camera>
      <Tint css="linear-gradient(110deg, rgba(255,230,170,.55), rgba(255,255,255,0) 60%)" />
      <Chapter t={t} from={31.5} to={32.9} act="第 三 幕" title="从从容容，游刃有余" dim />
    </>
  );
}

function SceneEnd({ t }: { t: number }) {
  const k = pop(t, 39.6, 0.6);
  return (
    <>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 40%, #ffffff, #eafaf1 55%, #d4f3e2)" }} />
      <Svg html={`<circle cx="120" cy="80" r="150" fill="#c6f2d8" opacity=".6"/><circle cx="870" cy="480" r="180" fill="#fde68a" opacity=".45"/>
        ${A.appIcon(480, 180, 1.15 * k)}`} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 640 }}>
        <div style={{ fontFamily: SANS, fontWeight: 900, fontSize: 84, color: C.ink, letterSpacing: 4, opacity: seg(t, 39.9, 40.3) }}>稿时贴 DueNote</div>
        <div style={{ fontFamily: SERIF, fontSize: 44, color: "#3f6b55", marginTop: 12, letterSpacing: 10, opacity: seg(t, 40.3, 40.7) }}>截稿日，一眼就知道</div>
        <div style={{ display: "flex", gap: 22, marginTop: 38, opacity: seg(t, 40.8, 41.2), fontFamily: SANS, fontSize: 30, fontWeight: 700 }}>
          {["Windows", "macOS", "免费开源"].map((x) => (
            <div key={x} style={{ padding: "10px 34px", borderRadius: 999, background: "#fff", border: "3px solid #86d9aa", color: "#15803d" }}>{x}</div>
          ))}
        </div>
        <div style={{ fontFamily: MONO, fontSize: 28, color: "#6b7f74", marginTop: 34, opacity: seg(t, 41.3, 41.8) }}>github.com/Kristy-Nora/DueNote</div>
      </AbsoluteFill>
      <Fade color="#fff" a={1 - seg(t, 39.5, 39.75)} />
      <Fade a={seg(t, 44.0, 45.0)} />
    </>
  );
}

// ---------- the film ----------
// grain=false is used for the README GIF: changing noise every frame makes GIFs huge.
export const Story: React.FC<{ grain?: boolean }> = ({ grain = true }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const barsOpen = seg(t, 29.0, 29.8);
  const bars = barsOpen < 0.5;
  let scene: React.ReactNode;
  if (t < T.ask) scene = <SceneOpen t={t} frame={frame} />;
  else if (t < T.montage) scene = <SceneAsk t={t} />;
  else if (t < T.punch) scene = <SceneMontage t={t} />;
  else if (t < T.reveal) scene = <ScenePunch t={t} />;
  else if (t < T.easy) scene = <SceneReveal t={t} />;
  else if (t < T.end) scene = <SceneEasy t={t} />;
  else scene = <SceneEnd t={t} />;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Audio src={staticFile("bgm.wav")} />
      {scene}
      <Vignette strength={t > T.reveal && t < T.reveal + 2 ? 0.8 : t >= T.easy ? 0.18 : 0.4} />
      {grain && <Grain frame={frame} />}
      <Letterbox open={barsOpen} />
      <Stamp t={t} from={4.1} to={6.8} text="周一 14:00 · 实验室" bars={bars} />
      <Stamp t={t} from={11.4} to={13.4} text="周一 18:30" bars={bars} />
      <Stamp t={t} from={13.6} to={15.8} text="周一 23:40" bars={bars} />
      <Stamp t={t} from={16.2} to={19.3} text="周二 03:47" bars={bars} />
      <Stamp t={t} from={20.0} to={22.0} text="周二 08:30" bars={bars} />
      <Stamp t={t} from={33.0} to={35.5} text="下周三 10:00" bars={bars} />
      <Subtitle t={t} from={4.9} to={7.15} who="导师" text="Kristy 啊，ICML 什么时候截止？格式有要求吗？" bars={bars} />
      <Subtitle t={t} from={7.5} to={9.4} who="Kristy" text="收到！我马上查～" bars={bars} />
      <Subtitle t={t} from={19.5} to={20.4} who="Kristy" text="找到了！！" bars={bars} />
      <Subtitle t={t} from={20.6} to={22.1} who="Kristy" text="老师！查到了！截止时间是——" bars={bars} />
      <Subtitle t={t} from={22.3} to={23.95} who="导师" text="哦，这个呀，我早查到啦～" bars={bars} />
      <Subtitle t={t} from={24.6} to={26.8} who="Kristy" aside="（强装镇定）" text="……老师真快哈。" bars={bars} />
      <Subtitle t={t} from={32.5} to={33.6} who="导师" text="对了，ICML 截止和格式？" bars={bars} />
      <Subtitle t={t} from={35.0} to={36.9} who="Kristy" text="还有 12 天，北京时间已换算；正文 8 页，双盲。" bars={bars} />
      <Subtitle t={t} from={37.1} to={39.3} who="导师" text="可以啊，这效率！" bars={bars} />
    </AbsoluteFill>
  );
};
