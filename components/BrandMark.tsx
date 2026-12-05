import React from 'react';

interface BrandMarkProps {
  size?: number;
  className?: string;
}

/**
 * Architectural geometric monogram for Pedagogy Master AI:
 * Combines a structured curriculum folio with a compass alignment grid.
 */
export const BrandMark: React.FC<BrandMarkProps> = ({ size = 36, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="pmBrandGrad" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#312E81" />
          <stop offset="55%" stopColor="#4F46E5" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="36" height="36" rx="10" fill="url(#pmBrandGrad)" />
      <rect x="2.75" y="2.75" width="34.5" height="34.5" rx="9.25" stroke="white" strokeOpacity="0.18" strokeWidth="1.5" />
      {/* Open curriculum folio */}
      <path
        d="M11 14.5C11 13.6716 11.6716 13 12.5 13H19V27.5C17.2 26.5 14.8 26.2 12.5 26.2C11.6716 26.2 11 25.5284 11 24.7V14.5Z"
        fill="white"
        fillOpacity="0.95"
      />
      <path
        d="M29 14.5C29 13.6716 28.3284 13 27.5 13H21V27.5C22.8 26.5 25.2 26.2 27.5 26.2C28.3284 26.2 29 25.5284 29 24.7V14.5Z"
        fill="white"
        fillOpacity="0.82"
      />
      {/* Alignment spine & apex diamond */}
      <path d="M20 10L22.5 12.5L20 15L17.5 12.5L20 10Z" fill="#34D399" />
      <path d="M13.5 17.5H17M13.5 20.5H17M23 17.5H26.5M23 20.5H26.5" stroke="#4F46E5" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
};
