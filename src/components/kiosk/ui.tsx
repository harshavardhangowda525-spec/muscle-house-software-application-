'use client';
import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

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
  };
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" className={className}>
      {paths[name]}
    </svg>
  );
}

export function Progress({ step, total, label }: { step: number; total: number; label: string }) {
  return (
    <div className="flex items-center gap-3" aria-label={`Step ${step} of ${total}: ${label}`}>
      <span className="text-[15px] text-fog-500">Step {step} of {total} · {label}</span>
      <div className="flex gap-1.5">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`h-1.5 w-10 rounded-full ${i < step ? 'bg-accent' : 'bg-ink-700'}`} />
        ))}
      </div>
    </div>
  );
}

export function Screen({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
      className={`flex min-h-[100dvh] flex-col gap-6 px-6 py-6 md:px-12 md:py-8 ${className}`}
    >
      {children}
    </motion.div>
  );
}

export function H1({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <h1 className={`font-display text-5xl font-extrabold uppercase leading-none md:text-[56px] ${className}`}>{children}</h1>;
}

export function BigButton({ children, onClick, variant = 'primary', disabled, type = 'button', className = '' }: { children: ReactNode; onClick?: () => void; variant?: 'primary' | 'secondary' | 'ghost'; disabled?: boolean; type?: 'button' | 'submit'; className?: string }) {
  const v = variant === 'primary' ? 'bg-accent text-ink-950' : variant === 'secondary' ? 'border border-ink-700 text-fog-100' : 'text-fog-300';
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`inline-flex h-[68px] items-center justify-center gap-3 rounded-[18px] px-8 text-xl font-bold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-ink-750 disabled:text-fog-700 ${v} ${className}`}>
      {children}
    </button>
  );
}

export function ErrorBanner({ message, onClose }: { message: string; onClose?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-2xl bg-[#2A1714] px-5 py-4 text-[17px] text-[#F59A8F]">
      <Icon name="alert" className="mt-0.5 h-6 w-6 flex-none" />
      <span className="flex-1">{message}</span>
      {onClose && <button type="button" onClick={onClose} aria-label="Dismiss" className="-m-2 p-2"><Icon name="x" className="h-5 w-5" /></button>}
    </div>
  );
}

export function Spinner({ className = 'h-6 w-6' }: { className?: string }) {
  return <span className={`inline-block animate-spin rounded-full border-[3px] border-current border-t-transparent ${className}`} aria-hidden="true" />;
}

export function Modal({ children, labelledBy }: { children: ReactNode; labelledBy: string }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6">
      <motion.div initial={{ scale: 0.96 }} animate={{ scale: 1 }} role="alertdialog" aria-modal="true" aria-labelledby={labelledBy}
        className="flex w-full max-w-[560px] flex-col items-center gap-5 rounded-[28px] border border-ink-700 bg-ink-850 p-10 text-center">
        {children}
      </motion.div>
    </motion.div>
  );
}
