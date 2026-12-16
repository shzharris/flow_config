import React from 'react';
import type { AssetId, VaseId } from '../types/bouquet';

export const AssetIcon: React.FC<{ id: AssetId }> = ({ id }) => {
  switch (id) {
    case 'rose':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          <circle cx="24" cy="24" r="15" fill="#e56277" />
          <circle cx="24" cy="24" r="11" fill="#d1425b" />
          <path d="M16 20c3-6 13-6 16 0s-3 12-8 12-11-6-8-12z" fill="#ef7e90" opacity="0.85" />
          <path d="M20 22c2-4 7-4 8 0s-2 6-4 6-6-2-4-6z" fill="#b42a43" />
          <path d="M23 23c1-1.5 3-1.5 3 0s-2 2-3 0z" fill="#f7b2be" />
        </svg>
      );
    case 'tulip':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          <path d="M24 41V28" stroke="#6c9164" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M24 31c-9 0-12-8-10-18 4 2 7 6 10 10 3-4 6-8 10-10 2 10-1 18-10 18z" fill="#f3a6b8" />
          <path d="M24 31c-6 0-8-8-4-18 2.5 2 3.5 4 4 6 .5-2 1.5-4 4-6 4 10 2 18-4 18z" fill="#e77e97" />
          <path d="M24 30c-3 0-4-7-1-14 1 2 1 2 1 3s0-1 1-3c3 7 2 14-1 14z" fill="#fad2dc" />
        </svg>
      );
    case 'daisy':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          {Array.from({ length: 12 }).map((_, i) => (
            <ellipse
              key={i}
              cx="24"
              cy="11"
              rx="3.4"
              ry="9"
              fill="#fcfbf7"
              stroke="#e5dfd3"
              strokeWidth="0.7"
              transform={`rotate(${i * 30} 24 24)`}
            />
          ))}
          <circle cx="24" cy="24" r="6.8" fill="#eab63c" />
          <circle cx="24" cy="24" r="4.6" fill="#d99c26" opacity="0.55" />
        </svg>
      );
    case 'peony':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          <circle cx="24" cy="24" r="16" fill="#f7c5d1" />
          <circle cx="18" cy="20" r="8" fill="#f3b2c2" />
          <circle cx="30" cy="20" r="8" fill="#f3b2c2" />
          <circle cx="24" cy="29" r="9" fill="#efa2b5" />
          <circle cx="24" cy="23" r="8.5" fill="#f9d5de" />
          <circle cx="24" cy="23" r="5" fill="#e689a2" />
          <circle cx="24" cy="23" r="2.5" fill="#f4cf7e" />
        </svg>
      );
    case 'lily':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <path
              key={deg}
              d="M24 24c-4-7-4-14 0-17 4 3 4 10 0 17z"
              fill={deg % 120 === 0 ? '#fdf4f7' : '#f7d6e0'}
              stroke="#eab4c5"
              strokeWidth="0.8"
              transform={`rotate(${deg} 24 24)`}
            />
          ))}
          <circle cx="24" cy="24" r="2.6" fill="#d98c3f" />
          <circle cx="21" cy="20" r="1.3" fill="#c97428" />
          <circle cx="27" cy="20" r="1.3" fill="#c97428" />
          <circle cx="24" cy="28" r="1.3" fill="#c97428" />
        </svg>
      );
    case 'sunflower':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          {Array.from({ length: 14 }).map((_, i) => (
            <ellipse
              key={i}
              cx="24"
              cy="10.5"
              rx="3.2"
              ry="8.5"
              fill={i % 2 === 0 ? '#f6c33c' : '#e6a524'}
              transform={`rotate(${i * (360 / 14)} 24 24)`}
            />
          ))}
          <circle cx="24" cy="24" r="8.5" fill="#684326" />
          <circle cx="24" cy="24" r="5.5" fill="#4c2d17" opacity="0.65" />
        </svg>
      );
    case 'ranunculus':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          <circle cx="24" cy="24" r="15.5" fill="#f9baa0" />
          <circle cx="24" cy="24" r="12.5" fill="#f5a180" />
          <circle cx="24" cy="24" r="9.5" fill="#f9c2a9" />
          <circle cx="24" cy="24" r="6.6" fill="#ea8963" />
          <circle cx="24" cy="24" r="3.8" fill="#f9c9b2" />
          <circle cx="24" cy="24" r="1.8" fill="#d36843" />
        </svg>
      );
    case 'hydrangea':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          {[
            [17, 18, '#9cb8e3'],
            [29, 17, '#87a6da'],
            [23, 14, '#b2c8ec'],
            [15, 27, '#83a2d6'],
            [24, 24, '#a6c0e8'],
            [32, 26, '#96b4e0'],
            [20, 32, '#99b5df'],
            [28, 32, '#b6ccee'],
          ].map(([cx, cy, fill], i) => (
            <g key={i}>
              <circle cx={cx as number} cy={cy as number} r="6.2" fill={fill as string} />
              <circle cx={cx as number} cy={cy as number} r="1.4" fill="#eef4fc" />
            </g>
          ))}
        </svg>
      );
    case 'babys-breath':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          <path d="M24 41L24 24M24 30L14 19M24 27L34 17M24 24L20 13M24 24L29 12" stroke="#809c79" strokeWidth="1.5" strokeLinecap="round" />
          {[
            [14, 18], [18, 13], [24, 11], [30, 12], [35, 17],
            [12, 24], [20, 20], [28, 20], [36, 24], [24, 17],
          ].map(([cx, cy], i) => (
            <g key={i}>
              <circle cx={cx} cy={cy} r="3.4" fill="#ffffff" stroke="#e4dfd4" strokeWidth="0.9" />
              <circle cx={cx} cy={cy} r="1" fill="#e8d48c" />
            </g>
          ))}
        </svg>
      );
    case 'lavender':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          <path d="M24 42V14" stroke="#6f8774" strokeWidth="2" strokeLinecap="round" />
          {[
            [24, 11, 3.2], [20, 15, 3.2], [28, 15, 3.2],
            [24, 18, 3.4], [19, 21, 3.3], [29, 21, 3.3],
            [24, 24, 3.4], [20, 28, 3.2], [28, 28, 3.2],
          ].map(([cx, cy, r], i) => (
            <ellipse key={i} cx={cx} cy={cy} rx={r * 0.78} ry={r} fill={i % 2 === 0 ? '#9c80cc' : '#b79ee2'} />
          ))}
        </svg>
      );
    case 'calla-lily':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          <path d="M24 42V28" stroke="#658c5b" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M24 31c-8 0-11-9-7-17 3-5 11-8 14-5 3 3-1 22-7 22z" fill="#fbf8f0" stroke="#dfe2cf" strokeWidth="1.2" />
          <path d="M24 27l3-11" stroke="#efc244" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'cosmos':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          {Array.from({ length: 8 }).map((_, i) => (
            <path
              key={i}
              d="M24 24c-5-5-6-13-1-16 1 1 2 1 3 0 5 3 4 11-2 16z"
              fill={i % 2 === 0 ? '#f6b3c9' : '#ee99b6'}
              transform={`rotate(${i * 45} 24 24)`}
            />
          ))}
          <circle cx="24" cy="24" r="5" fill="#edc042" />
        </svg>
      );
    case 'eucalyptus':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          <path d="M22 42C22 30 25 18 29 7" stroke="#6f8978" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <circle cx="17" cy="31" r="5.2" fill="#89a899" />
          <circle cx="28" cy="29" r="5.2" fill="#7c9d8e" />
          <circle cx="19" cy="21" r="4.8" fill="#95b3a4" />
          <circle cx="30" cy="19" r="4.6" fill="#81a192" />
          <circle cx="23" cy="12" r="4" fill="#9ebbad" />
          <circle cx="31" cy="10" r="3.4" fill="#89a899" />
        </svg>
      );
    case 'fern':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          <path d="M24 42C24 30 24 18 25 6" stroke="#537d47" strokeWidth="2.1" fill="none" strokeLinecap="round" />
          {[34, 28, 22, 16, 11].map((y, idx) => {
            const w = 13 - idx * 2;
            return (
              <g key={y}>
                <ellipse cx={24 - w * 0.65} cy={y} rx={w * 0.62} ry="2.2" fill="#77a365" transform={`rotate(-22 ${24 - w * 0.65} ${y})`} />
                <ellipse cx={24 + w * 0.65} cy={y} rx={w * 0.62} ry="2.2" fill="#679356" transform={`rotate(22 ${24 + w * 0.65} ${y})`} />
              </g>
            );
          })}
        </svg>
      );
    case 'olive':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          <path d="M21 42C23 30 25 18 28 7" stroke="#75846c" strokeWidth="2" fill="none" strokeLinecap="round" />
          {[
            [17, 30, -35], [29, 28, 35], [19, 21, -35], [30, 19, 35], [22, 12, -30],
          ].map(([cx, cy, rot], i) => (
            <ellipse key={i} cx={cx} cy={cy} rx="2.6" ry="7.2" fill={i % 2 === 0 ? '#859c7d' : '#6f8968'} transform={`rotate(${rot} ${cx} ${cy})`} />
          ))}
          <circle cx="26" cy="24" r="2.7" fill="#5e724d" />
        </svg>
      );
    case 'pussy-willow':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          <path d="M21 42C22 29 25 18 29 7" stroke="#855a4f" strokeWidth="2.1" fill="none" strokeLinecap="round" />
          {[
            [19, 31], [27, 26], [21, 20], [29, 15], [25, 10],
          ].map(([cx, cy], i) => (
            <ellipse key={i} cx={cx} cy={cy} rx="3.4" ry="4.8" fill="#f2ede6" stroke="#d5cbc0" strokeWidth="0.9" />
          ))}
        </svg>
      );
    case 'ivy':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          <path d="M12 10C22 12 31 21 34 39" stroke="#597a54" strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M17 16c-5-2-6 5-1 7 4 1 6-4 1-7z" fill="#6b9464" />
          <path d="M27 21c5-2 7 4 2 7-4 2-7-4-2-7z" fill="#5e8758" />
          <path d="M23 30c-5-1-5 6 0 7 4 1 6-5 0-7z" fill="#78a270" />
          <path d="M34 33c4-1 6 4 2 7-3 2-6-4-2-7z" fill="#658e5e" />
        </svg>
      );
    case 'wheat':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          <path d="M24 42V14" stroke="#c8ab75" strokeWidth="2" strokeLinecap="round" />
          {[14, 19, 24, 29].map((y, i) => (
            <g key={i}>
              <ellipse cx="20.5" cy={y} rx="2.6" ry="4.4" fill="#e5c88d" transform={`rotate(-26 20.5 ${y})`} />
              <ellipse cx="27.5" cy={y} rx="2.6" ry="4.4" fill="#d9b97a" transform={`rotate(26 27.5 ${y})`} />
            </g>
          ))}
          <path d="M20 12L17 6M28 12L31 6M24 10V4" stroke="#cfb076" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );
  }
};

export const VaseIcon: React.FC<{ id: VaseId }> = ({ id }) => {
  switch (id) {
    case 'pink-bulbous':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          <path
            d="M20 9h8l-1 8c5 3 9 9 9 15 0 6-5 10-12 10s-12-4-12-10c0-6 4-12 9-15l-1-8z"
            fill="#f0c3c6"
            stroke="#d99fa4"
            strokeWidth="1.4"
          />
          <ellipse cx="24" cy="9" rx="4.2" ry="1.6" fill="#dfaaae" />
          <path d="M18 25c-1 5 1 10 4 12" stroke="#fff5f6" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
        </svg>
      );
    case 'drip-cylinder':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          <rect x="15" y="10" width="18" height="31" rx="3" fill="#eae5d7" stroke="#cdc4b0" strokeWidth="1.4" />
          <path d="M15 10h18v12c-3 3-4-2-7 3-2 4-5-1-7 2-2 2-3-2-4-1V10z" fill="#99b59b" opacity="0.88" />
          <ellipse cx="24" cy="10" rx="9" ry="2.2" fill="#829e84" />
        </svg>
      );
    case 'mason-jar':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          <path
            d="M18 10h12v5l4 4v19a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4V19l4-4v-5z"
            fill="#e4f2f7"
            stroke="#aecad6"
            strokeWidth="1.5"
          />
          <path d="M15 26h18v12a3 3 0 0 1-3 3H18a3 3 0 0 1-3-3V26z" fill="#cbe5f0" opacity="0.7" />
          <rect x="16" y="14" width="16" height="3.2" rx="1.5" fill="#cba87b" />
          <circle cx="24" cy="16" r="2.2" fill="#b99262" />
        </svg>
      );
    case 'blue-bowl':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          <path
            d="M9 22c0 11 6 18 15 18s15-7 15-18H9z"
            fill="#9ebcd2"
            stroke="#7899b3"
            strokeWidth="1.5"
          />
          <ellipse cx="24" cy="22" rx="15" ry="4" fill="#c7dbe8" stroke="#7899b3" strokeWidth="1.2" />
          <ellipse cx="24" cy="22.5" rx="11" ry="2.2" fill="#7d9cb4" opacity="0.45" />
        </svg>
      );
    case 'ribbed-glass':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          <path
            d="M19 9h10l1 9c3 3 4 9 4 14 0 6-4 10-10 10s-10-4-10-10c0-5 1-11 4-14l1-9z"
            fill="#f2edf7"
            stroke="#cbc0d8"
            strokeWidth="1.4"
          />
          <path d="M20 13v26M24 13v27M28 13v26" stroke="#d9d0e4" strokeWidth="1.3" strokeLinecap="round" />
          <ellipse cx="24" cy="9" rx="5" ry="1.6" fill="#e4dcf0" stroke="#cbc0d8" strokeWidth="1" />
        </svg>
      );
    case 'terracotta-pitcher':
      return (
        <svg viewBox="0 0 48 48" className="asset-svg" aria-hidden="true">
          <path d="M30 16c6 0 8 5 7 11-1 4-4 7-7 7" fill="none" stroke="#c78364" strokeWidth="3" strokeLinecap="round" />
          <path
            d="M17 11h12l-1 7c4 3 6 8 6 13 0 6-4 10-11 10s-11-4-11-10c0-5 2-10 6-13l-2-7z"
            fill="#da9a7c"
            stroke="#bd7a5c"
            strokeWidth="1.4"
          />
          <path d="M17 11l-3 2 2 3" fill="#da9a7c" stroke="#bd7a5c" strokeWidth="1.2" />
        </svg>
      );
  }
};
