import React from 'react';
import { BRAND } from '../../brand';

/** Paper-plane mark: "paper" money that never leaves the ground. */
export const LogoMark: React.FC<{ size?: number }> = ({ size = 26 }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
    <defs>
      <linearGradient id="pb-g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#8f78ff" />
        <stop offset="1" stopColor="#5b3fe6" />
      </linearGradient>
    </defs>
    <rect width="32" height="32" rx="8" fill="url(#pb-g)" />
    <path d="M7 15.5 25 8l-5.2 17-4.6-5.6L7 15.5Z" fill="#fff" />
    <path d="M15.2 19.4 25 8l-12.6 9.3 2.8 2.1Z" fill="#d9d1ff" />
    <path d="m15.2 19.4-1.1 4.8 2.7-2.9-1.6-1.9Z" fill="#2ee6a6" />
  </svg>
);

export const Wordmark: React.FC = () => (
  <span className="wordmark">
    Paper<span className="wordmark-accent">Bet</span>
  </span>
);

export const brandName = BRAND.name;
