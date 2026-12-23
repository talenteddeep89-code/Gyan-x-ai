import React from 'react';

export const ModalFallback: React.FC = () => (
  <div
    className="fixed inset-0 z-[85] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
    role="status"
    aria-label="Loading panel"
  >
    <div className="w-full max-w-sm rounded-3xl border border-cyan-400/20 bg-[#080D1F]/90 p-6 space-y-4">
      <div className="h-5 w-36 rounded-lg bg-white/10 animate-pulse" />
      <div className="space-y-2.5">
        <div className="h-3.5 w-full rounded-md bg-white/[0.07] animate-pulse" />
        <div className="h-3.5 w-4/5 rounded-md bg-white/[0.07] animate-pulse" />
      </div>
      <div className="h-11 w-full rounded-xl bg-white/[0.08] animate-pulse" />
    </div>
  </div>
);
