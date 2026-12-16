'use client';
import { animate, motion, useMotionValue, useReducedMotion, useTransform, type Variants } from 'framer-motion';
import { useEffect, type ReactNode } from 'react';

export function Icon({ name, className = 'h-6 w-6', stroke = 2.2 }: { name: string; className?: string; stroke?: number }) {
  const paths: Record<string, ReactNode> = {
    back: <path d="M19 12H5M11 18l-6-6 6-6" />,
    next: <path d="M5 12h14M13 6l6 6-6 6" />,
    check: <path d="M5 12l5 5L20 7" />,
    dumbbell: <path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11" />,
    chat: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
    history: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" /></>,
    lock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    alert: <><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /></>,
    x: <path d="M6 6l12 12M18 6L6 18" />,
    edit: <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" />,
    backspace: <><path d="M22 5H9l-7 7 7 7h13a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z" /><path d="M18 9l-6 6M12 9l6 6" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
    users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6" /></>,
    star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />,
    gift: <><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M12 8v13M5 12v9h14v-9M12 8c-1.5-3-5-3.5-5-1s3 1 5 1zM12 8c1.5-3 5-3.5 5-1s-3 1-5 1z" /></>,
    sparkle: <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6" />,
    whistle: <><circle cx="9" cy="14" r="6" /><path d="M13 9l8-3v4l-6 2" /><circle cx="9" cy="14" r="1.5" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    shield: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />,
    qr: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>,
    phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />,
    card: <><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M2.5 10h19M6.5 15h4" /></>,
    cash: <><rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="2.6" /><path d="M6 9.5v5M18 9.5v5" /></>,
    desk: <><path d="M3 10h18v3H3zM5 13v8M19 13v8" /><circle cx="12" cy="5" r="2.5" /></>,
    hash: <path d="M5 9h14M5 15h14M10 3L8 21M16 3l-2 18" />,
    doc: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6M8 13h8M8 17h5" /></>,
  };
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" className={className}>
      {paths[name]}
    </svg>
  );
}

/** Fixed ambient layer: drifting light, a faint grid, a slow light sweep and film grain. */
export function Backdrop() {
  return (
    <div className="kiosk-bg" aria-hidden="true">
      <div className="sweep" />
      <div className="orb gold" />
      <div className="orb lime" />
      <div className="orb teal" />
      <div className="grid-lines" />
      <svg className="grain"><filter id="kiosk-grain"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" stitchTiles="stitch" /></filter><rect width="100%" height="100%" filter="url(#kiosk-grain)" /></svg>
      <div className="vignette" />
    </div>
  );
}

export function Progress({ step, total, label }: { step: number; total: number; label: string }) {
  return (
    <div className="flex flex-col items-center gap-2" aria-label={`Step ${step} of ${total}: ${label}`}>
      <div className="flex gap-1.5">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className="relative h-1.5 w-11 overflow-hidden rounded-full bg-white/10">
            {i < step && <motion.span layoutId={i === step - 1 ? 'progress-head' : undefined} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }} style={{ originX: 0 }} className="absolute inset-0 rounded-full bg-accent shadow-[0_0_12px_rgb(var(--accent)/0.7)]" />}
          </span>
        ))}
      </div>
      <span className="text-[13px] font-semibold uppercase tracking-[0.14em] text-fog-500">Step {step} of {total} · <span className="text-fog-200">{label}</span></span>
    </div>
  );
}

const EASE = [0.2, 0.8, 0.2, 1] as const;

export function Screen({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24, filter: 'blur(6px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      exit={{ opacity: 0, y: -14, filter: 'blur(4px)' }}
      transition={{ duration: 0.38, ease: EASE }}
      className={`flex min-h-[100dvh] flex-col gap-6 px-6 py-6 md:px-12 md:py-8 ${className}`}
    >
      {children}
    </motion.div>
  );
}

/** Stagger helpers: wrap a list in <motion.div variants={stagger} initial="hidden" animate="show"> and items in variants={rise}. */
export const stagger: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.08 } } };
export const rise: Variants = {
  hidden: { opacity: 0, y: 26, scale: 0.97 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.6, ease: EASE } },
};

export function Eyebrow({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`text-[13px] font-bold uppercase tracking-[0.18em] text-fog-500 ${className}`}>{children}</div>;
}

export function H1({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <h1 className={`font-display text-5xl font-extrabold uppercase leading-[0.95] tracking-[0.01em] md:text-[60px] ${className}`}>{children}</h1>;
}

export function BigButton({ children, onClick, variant = 'primary', disabled, type = 'button', className = '' }: { children: ReactNode; onClick?: () => void; variant?: 'primary' | 'secondary' | 'ghost' | 'gold'; disabled?: boolean; type?: 'button' | 'submit'; className?: string }) {
  const v = variant === 'primary' ? 'sheen bg-accent text-ink-950 shadow-[0_18px_40px_-16px_rgb(var(--accent)/0.75)]'
    : variant === 'gold' ? 'sheen bg-gradient-to-r from-gold-deep via-gold-light to-gold text-gold-ink shadow-[0_18px_40px_-16px_rgba(232,196,106,.7)]'
    : variant === 'secondary' ? 'glass text-fog-100' : 'text-fog-300';
  return (
    <motion.button type={type} onClick={onClick} disabled={disabled} whileTap={disabled ? undefined : { scale: 0.96 }} whileHover={disabled ? undefined : { y: -1 }}
      className={`inline-flex h-[68px] items-center justify-center gap-3 rounded-[18px] px-8 text-xl font-bold transition-colors disabled:cursor-not-allowed disabled:bg-none disabled:bg-ink-750 disabled:text-fog-700 disabled:shadow-none ${v} ${className}`}>
      {children}
    </motion.button>
  );
}

export function ErrorBanner({ message, onClose }: { message: string; onClose?: () => void }) {
  return (
    <motion.div role="alert" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0, x: [0, -6, 6, -3, 3, 0] }} transition={{ duration: 0.45 }}
      className="flex items-start gap-3 rounded-2xl border border-[#5A2A24] bg-[#2A1714]/90 px-5 py-4 text-[17px] text-[#F59A8F]">
      <Icon name="alert" className="mt-0.5 h-6 w-6 flex-none" />
      <span className="flex-1">{message}</span>
      {onClose && <button type="button" onClick={onClose} aria-label="Dismiss" className="-m-2 p-2"><Icon name="x" className="h-5 w-5" /></button>}
    </motion.div>
  );
}

export function Spinner({ className = 'h-6 w-6' }: { className?: string }) {
  return <span className={`inline-block animate-spin rounded-full border-[3px] border-current border-t-transparent ${className}`} aria-hidden="true" />;
}

export function Modal({ children, labelledBy, wide }: { children: ReactNode; labelledBy: string; wide?: boolean }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm">
      <motion.div initial={{ scale: 0.9, y: 20, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 26 }}
        role="alertdialog" aria-modal="true" aria-labelledby={labelledBy}
        className={`glass-strong relative flex w-full ${wide ? 'max-w-[720px]' : 'max-w-[560px]'} flex-col items-center gap-5 overflow-hidden rounded-[32px] p-10 text-center`}>
        {children}
      </motion.div>
    </motion.div>
  );
}

/** Large-touch segmented choice, used for gender and yes/no questions. */
export function Segmented<T extends string>({ id, value, options, onChange, invalid }: { id: string; value: T | ''; options: { value: T; label: string; icon?: string }[]; onChange: (v: T) => void; invalid?: boolean }) {
  return (
    <div id={id} role="radiogroup" aria-invalid={invalid} className={`relative grid h-16 gap-1.5 rounded-[14px] p-1.5 ${invalid ? 'border-2 border-[#F0786A] bg-[#2A1714]/50' : 'border border-white/10 bg-black/30'}`} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            className={`relative z-[1] flex items-center justify-center gap-2 rounded-[10px] text-lg font-semibold transition-colors ${on ? 'text-ink-950' : 'text-fog-300'}`}>
            {on && <motion.span layoutId={`seg-${id}`} transition={{ type: 'spring', stiffness: 420, damping: 34 }} className="absolute inset-0 -z-[1] rounded-[10px] bg-accent shadow-[0_8px_24px_-10px_rgb(var(--accent)/0.9)]" />}
            {o.icon && <Icon name={o.icon} className="h-5 w-5" />}{o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Animates a rupee amount (in paise) counting up to its value. */
export function CountUp({ paise, className = '' }: { paise: number; className?: string }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(reduce ? paise : Math.round(paise * 0.6));
  const text = useTransform(mv, (v) => '₹' + Math.round(v / 100).toLocaleString('en-IN'));
  useEffect(() => {
    if (reduce) { mv.set(paise); return; }
    const c = animate(mv, paise, { duration: 1.1, ease: [0.16, 1, 0.3, 1] });
    return () => c.stop();
  }, [paise, mv, reduce]);
  return <motion.span className={className}>{text}</motion.span>;
}

/** A burst of confetti for celebration moments. */
export function Confetti({ count = 46 }: { count?: number }) {
  const reduce = useReducedMotion();
  if (reduce) return null;
  const colors = ['#E8C46A', '#F5DE9A', 'rgb(var(--accent))', '#FFFFFF', 'rgb(var(--accent2))'];
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
      {Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.3;
        const dist = 260 + ((i * 53) % 340);
        const size = 7 + (i % 4) * 3;
        return (
          <motion.span key={i} className="absolute left-1/2 top-[42%] block rounded-[2px]"
            style={{ width: size, height: size * (i % 2 ? 0.45 : 1), background: colors[i % colors.length] }}
            initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0.4 }}
            animate={{ x: Math.cos(angle) * dist, y: [0, Math.sin(angle) * dist - 120, Math.sin(angle) * dist + 380], opacity: [1, 1, 0], rotate: (i % 2 ? 1 : -1) * (360 + i * 20), scale: 1 }}
            transition={{ duration: 2.4 + (i % 5) * 0.25, ease: [0.15, 0.6, 0.35, 1], delay: (i % 6) * 0.03 }} />
        );
      })}
    </div>
  );
}
