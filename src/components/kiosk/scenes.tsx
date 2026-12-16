'use client';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

/**
 * Welcome-screen background: gym photos that slowly zoom and cross-fade.
 * Bundled with the app, so the kiosk needs no internet.
 */
const W = 1600, H = 1000;

function Plate({ x, cy, w, h, id }: { x: number; cy: number; w: number; h: number; id: string }) {
  return (
    <g>
      <rect x={x} y={cy - h / 2} width={w} height={h} rx={w * 0.28} fill={`url(#${id}-plate)`} stroke="url(#sc-gold)" strokeWidth="2.5" />
      <rect x={x + w * 0.3} y={cy - h / 2 + 10} width={w * 0.4} height={h - 20} rx={w * 0.15} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="2" />
    </g>
  );
}

function Defs({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id="sc-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F3D58A" /><stop offset=".55" stopColor="#C99A3A" /><stop offset="1" stopColor="#8A6420" /></linearGradient>
      <linearGradient id="sc-lime" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="rgb(var(--accent))" stopOpacity="0" /><stop offset=".5" stopColor="rgb(var(--accent))" /><stop offset="1" stopColor="rgb(var(--accent))" stopOpacity="0" /></linearGradient>
      <linearGradient id={`${id}-plate`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3A3D42" /><stop offset=".5" stopColor="#1A1C1F" /><stop offset="1" stopColor="#0C0D0F" /></linearGradient>
      <linearGradient id={`${id}-steel`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#E9EDF2" /><stop offset=".5" stopColor="#8C939C" /><stop offset="1" stopColor="#3B3F45" /></linearGradient>
      <radialGradient id={`${id}-glow`} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="rgb(var(--accent))" stopOpacity=".35" /><stop offset="1" stopColor="rgb(var(--accent))" stopOpacity="0" /></radialGradient>
      <linearGradient id={`${id}-floor`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".09" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
    </defs>
  );
}

function Floor({ id, y = 860 }: { id: string; y?: number }) {
  return (
    <g>
      <rect x="0" y={y} width={W} height={H - y} fill={`url(#${id}-floor)`} />
      <line x1="0" y1={y} x2={W} y2={y} stroke="url(#sc-lime)" strokeWidth="2" opacity=".7" />
      {Array.from({ length: 9 }, (_, i) => <line key={i} x1={800 + (i - 4) * 120} y1={y} x2={800 + (i - 4) * 420} y2={H} stroke="rgba(255,255,255,.05)" strokeWidth="2" />)}
    </g>
  );
}

/** Loaded barbell resting on a squat rack. */
function BarbellScene() {
  const id = 'sc1', cy = 470;
  const plates = (side: 1 | -1) => [0, 1, 2, 3].map((i) => {
    const h = [360, 360, 300, 240][i], w = [46, 46, 40, 34][i];
    const x = side === 1 ? 1150 + i * 52 : 450 - w - i * 52;
    return <Plate key={side + '-' + i} id={id} x={x} cy={cy} w={w} h={h} />;
  });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="h-full w-full">
      <Defs id={id} />
      <ellipse cx="800" cy={cy} rx="700" ry="300" fill={`url(#${id}-glow)`} />
      <Floor id={id} />
      {[330, 1270].map((x) => (
        <g key={x}>
          <rect x={x - 14} y="120" width="28" height="740" rx="6" fill="#16181B" stroke="url(#sc-gold)" strokeWidth="2" />
          {Array.from({ length: 14 }, (_, i) => <circle key={i} cx={x} cy={160 + i * 48} r="5" fill="#0B0C0E" stroke="rgba(255,255,255,.15)" />)}
          <path d={`M${x - 14} ${cy + 22} h${x < 800 ? 60 : -60} v-30`} fill="none" stroke="url(#sc-gold)" strokeWidth="8" strokeLinecap="round" />
          <rect x={x - 70} y="850" width="140" height="18" rx="6" fill="#16181B" stroke="url(#sc-gold)" strokeWidth="2" />
        </g>
      ))}
      <rect x="140" y={cy - 9} width="1320" height="18" rx="9" fill={`url(#${id}-steel)`} />
      {Array.from({ length: 30 }, (_, i) => <line key={i} x1={520 + i * 19} y1={cy - 8} x2={530 + i * 19} y2={cy + 8} stroke="rgba(0,0,0,.25)" strokeWidth="2" />)}
      <rect x="430" y={cy - 22} width="20" height="44" rx="4" fill="url(#sc-gold)" />
      <rect x="1150" y={cy - 22} width="20" height="44" rx="4" fill="url(#sc-gold)" />
      {plates(-1)}{plates(1)}
    </svg>
  );
}

/** Two-tier dumbbell rack. */
function DumbbellScene() {
  const id = 'sc2';
  const bell = (cx: number, cy: number, s: number, k: string) => (
    <g key={k}>
      <rect x={cx - 34 * s} y={cy - 6 * s} width={68 * s} height={12 * s} rx={5 * s} fill={`url(#${id}-steel)`} />
      {[-1, 1].map((d) => (
        <g key={d}>
          <rect x={cx + d * 34 * s - (d === 1 ? 0 : 30 * s)} y={cy - 34 * s} width={30 * s} height={68 * s} rx={10 * s} fill={`url(#${id}-plate)`} stroke="url(#sc-gold)" strokeWidth="2" />
          <rect x={cx + d * (34 * s + 30 * s) - (d === 1 ? 0 : 12 * s)} y={cy - 26 * s} width={12 * s} height={52 * s} rx={5 * s} fill={`url(#${id}-plate)`} stroke="rgba(255,255,255,.12)" strokeWidth="1.5" />
        </g>
      ))}
    </g>
  );
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="h-full w-full">
      <Defs id={id} />
      <ellipse cx="820" cy="520" rx="760" ry="320" fill={`url(#${id}-glow)`} />
      <Floor id={id} y={880} />
      {[380, 640].map((y, t) => (
        <g key={y}>
          <path d={`M150 ${y + 40} L1450 ${y + 40}`} stroke="url(#sc-gold)" strokeWidth="10" strokeLinecap="round" />
          {Array.from({ length: 7 }, (_, i) => bell(250 + i * 185, y, 1 + t * 0.18 + i * 0.03, `${t}-${i}`))}
        </g>
      ))}
      {[170, 1430].map((x) => <path key={x} d={`M${x} 420 L${x + (x < 800 ? -40 : 40)} 880 M${x} 680 L${x} 880`} stroke="url(#sc-gold)" strokeWidth="10" strokeLinecap="round" fill="none" />)}
    </svg>
  );
}

/** Kettlebells in a row, a plate stack and a battle rope. */
function KettlebellScene() {
  const id = 'sc3';
  const kb = (cx: number, base: number, s: number, k: string) => (
    <g key={k}>
      <path d={`M${cx - 38 * s} ${base - 120 * s} C${cx - 40 * s} ${base - 190 * s}, ${cx + 40 * s} ${base - 190 * s}, ${cx + 38 * s} ${base - 120 * s}`} fill="none" stroke="url(#sc-gold)" strokeWidth={14 * s} strokeLinecap="round" />
      <path d={`M${cx} ${base - 140 * s} C${cx + 95 * s} ${base - 140 * s}, ${cx + 100 * s} ${base - 10 * s}, ${cx + 62 * s} ${base} L${cx - 62 * s} ${base} C${cx - 100 * s} ${base - 10 * s}, ${cx - 95 * s} ${base - 140 * s}, ${cx} ${base - 140 * s} Z`}
        fill={`url(#${id}-plate)`} stroke="url(#sc-gold)" strokeWidth="2.5" />
      <ellipse cx={cx - 22 * s} cy={base - 90 * s} rx={14 * s} ry={26 * s} fill="rgba(255,255,255,.08)" />
    </g>
  );
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="h-full w-full">
      <Defs id={id} />
      <ellipse cx="760" cy="640" rx="760" ry="300" fill={`url(#${id}-glow)`} />
      <Floor id={id} />
      {[0.8, 1, 1.2, 1.45, 1.7].map((s, i) => kb(250 + i * 230 + s * 20, 860, s, 'k' + i))}
      {[0, 1, 2, 3, 4].map((i) => <ellipse key={i} cx="1380" cy={845 - i * 34} rx={150 - i * 14} ry="28" fill={`url(#${id}-plate)`} stroke="url(#sc-gold)" strokeWidth="2.5" />)}
      <path d="M40 300 C 260 180, 420 420, 640 300 S 1000 180, 1220 300 S 1480 420, 1600 330" fill="none" stroke="url(#sc-gold)" strokeWidth="16" strokeLinecap="round" opacity=".55" />
      <path d="M40 340 C 260 220, 420 460, 640 340 S 1000 220, 1220 340 S 1480 460, 1600 370" fill="none" stroke="url(#sc-lime)" strokeWidth="6" strokeLinecap="round" opacity=".6" />
    </svg>
  );
}

/** Gym photos (free-licence stock photos, bundled with the app). Replace the files in public/kiosk/ with the gym's own. */
const PHOTOS = ['/kiosk/gym-1.jpg', '/kiosk/gym-2.jpg', '/kiosk/gym-3.jpg'];
const SCENES = PHOTOS.map((src) => function Photo() {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className="h-full w-full object-cover" draggable={false} />;
});
/** Drawn scenes kept as a fallback for a gym that prefers no photos. */
export const DRAWN_SCENES = [BarbellScene, DumbbellScene, KettlebellScene];

export function WelcomeScenes({ seconds = 8 }: { seconds?: number }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((v) => (v + 1) % SCENES.length), seconds * 1000);
    return () => clearInterval(t);
  }, [seconds]);
  const Scene = SCENES[i];
  return (
    <div aria-hidden="true" data-testid="welcome-scenes" className="pointer-events-none absolute inset-0 -z-0 overflow-hidden">
      <AnimatePresence initial={false}>
        <motion.div key={i} className="absolute inset-0" initial={{ opacity: 0, scale: 1.08 }} animate={{ opacity: 0.55, scale: 1 }} exit={{ opacity: 0 }}
          transition={{ opacity: { duration: 1.6 }, scale: { duration: seconds + 2, ease: 'linear' } }}>
          <Scene />
        </motion.div>
      </AnimatePresence>
      {/* Keep text readable: darker on the left where the headline sits, and towards the bottom. */}
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(10,11,12,.92)_0%,rgba(10,11,12,.55)_45%,rgba(10,11,12,.25)_100%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(10,11,12,.5)_0%,transparent_30%,transparent_70%,rgba(10,11,12,.85)_100%)]" />
      <div className="absolute bottom-6 left-1/2 flex -translate-x-1/2 gap-2">
        {SCENES.map((_, k) => <span key={k} className={`h-1.5 rounded-full transition-all duration-500 ${k === i ? 'w-8 bg-accent' : 'w-3 bg-white/20'}`} />)}
      </div>
    </div>
  );
}
