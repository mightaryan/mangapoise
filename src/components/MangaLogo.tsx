import React from 'react';

export const MangaLogo: React.FC<{ size?: number }> = ({ size = 36 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="shrink-0 drop-shadow-[0_6px_18px_rgba(59,130,246,0.35)]"
  >
    <defs>
      <linearGradient id="mp-logo-bg" x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
        <stop stopColor="var(--mp-accent)" />
        <stop offset="0.55" stopColor="#7C3AED" />
        <stop offset="1" stopColor="#06B6D4" />
      </linearGradient>
      <linearGradient id="mp-logo-pages" x1="14" y1="16" x2="50" y2="50" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FFFFFF" />
        <stop offset="1" stopColor="#E0F2FE" />
      </linearGradient>
    </defs>
    <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#mp-logo-bg)" />
    <rect
      x="4.75"
      y="4.75"
      width="54.5"
      height="54.5"
      rx="15.25"
      stroke="rgba(255,255,255,0.35)"
      strokeWidth="1.5"
    />
    {/* Open Manga Book Spread */}
    <path
      d="M14 20.5C14 18.8 15.4 17.5 17.1 17.6C22.4 17.9 27.9 19.6 32 22.4C36.1 19.6 41.6 17.9 46.9 17.6C48.6 17.5 50 18.8 50 20.5V43.5C50 45.1 48.7 46.4 47.1 46.5C41.8 46.8 36.4 48.3 32 50.8C27.6 48.3 22.2 46.8 16.9 46.5C15.3 46.4 14 45.1 14 43.5V20.5Z"
      fill="url(#mp-logo-pages)"
    />
    <path
      d="M32 22.4V50.4"
      stroke="#6366F1"
      strokeOpacity="0.35"
      strokeWidth="2"
      strokeLinecap="round"
    />
    {/* Pulse Line inside Manga Spread */}
    <path
      d="M18.5 34.5H24L27.5 26.5L32 40.5L36.5 25L40 34.5H45.5"
      stroke="var(--mp-accent)"
      strokeWidth="3.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M49 11L50.3 14.2L53.5 15.5L50.3 16.8L49 20L47.7 16.8L44.5 15.5L47.7 14.2L49 11Z"
      fill="#7DD3FC"
    />
  </svg>
);
