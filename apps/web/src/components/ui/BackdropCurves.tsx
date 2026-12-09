import React from 'react';

/** Soft blue curves in the page corners, used behind the login and loading screens */
export const BackdropCurves: React.FC = () => (
  <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
    <div className="absolute -top-40 -left-40 w-[36rem] h-[36rem] rounded-full bg-brand-100/50 blur-3xl" />
    <div className="absolute -bottom-48 -right-32 w-[40rem] h-[40rem] rounded-full bg-brand-100/60 blur-3xl" />
    <svg className="absolute bottom-0 right-0 w-[55%] max-w-3xl text-brand-200/50" viewBox="0 0 600 300" fill="none">
      <path d="M0 300 C 200 240, 360 180, 600 40 L600 300 Z" fill="currentColor" />
    </svg>
    <svg className="absolute top-0 left-0 w-[35%] max-w-xl text-brand-100/70" viewBox="0 0 400 260" fill="none">
      <path d="M0 0 L400 0 C 300 40, 160 120, 0 260 Z" fill="currentColor" />
    </svg>
  </div>
);
