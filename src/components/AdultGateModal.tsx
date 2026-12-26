import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

interface Props {
  title: string;
}

export const AdultGateModal: React.FC<Props> = ({ title }) => {
  const { confirmAge18 } = useApp();
  const navigate = useNavigate();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="adult-gate-heading"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
    >
      <div className="w-full max-w-md rounded-3xl liquid-glass-strong p-6 sm:p-7 text-center border border-rose-400/35">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-400/30">
          <ShieldAlert className="h-7 w-7" />
        </div>

        <div className="mt-4 inline-flex items-center rounded-full bg-rose-500/20 px-3 py-0.5 text-xs font-extrabold text-rose-300 border border-rose-400/30">
          18+ ADULT CONTENT
        </div>

        <h2
          id="adult-gate-heading"
          className="mt-3 text-xl font-extrabold text-[var(--mp-text)]"
        >
          Confirm You Are 18+
        </h2>

        <p className="mt-2.5 text-xs sm:text-sm leading-relaxed text-[var(--mp-text-muted)]">
          <strong className="text-[var(--mp-text)]">"{title}"</strong> contains adult / erotic
          themes intended strictly for mature readers aged 18 years or older. Please confirm your
          age to proceed.
        </p>

        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="rounded-full liquid-glass-pill px-5 py-2.5 text-xs font-bold text-[var(--mp-text-muted)] transition hover:text-[var(--mp-text)]"
          >
            Go Back (Under 18)
          </button>
          <button
            type="button"
            onClick={confirmAge18}
            className="rounded-full bg-rose-500 px-6 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-rose-500/30 transition hover:bg-rose-400"
          >
            I am 18+ — Confirm &amp; View
          </button>
        </div>
      </div>
    </div>
  );
};
