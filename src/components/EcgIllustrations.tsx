import React, { useState } from 'react';
import { Heart } from 'lucide-react';

export function EditorialImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F5DDE2] via-[#FFF9F5] to-[#EBD8C3] text-[#701D35] p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Heart className="w-8 h-8 mb-2 stroke-[1.25] text-[#C83E55]" aria-hidden="true" />
        {fallbackTitle && (
          <span className="font-serif text-lg italic text-[#701D35]">{fallbackTitle}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function HeroEcgTrace({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 900 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M0 72 L150 72 Q165 72 174 62 Q183 52 192 72 L212 72 L222 86 L236 14 L250 104 L262 72 L292 72 Q308 55 326 72 L470 72 Q485 72 494 62 Q503 52 512 72 L532 72 L542 86 L556 16 L570 102 L582 72 L612 72 Q628 55 646 72 L900 72"
        stroke="url(#ecgGradient)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="animate-ecg-draw"
      />
      <defs>
        <linearGradient id="ecgGradient" x1="0" y1="0" x2="900" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#D9B98C" stopOpacity="0.1" />
          <stop offset="35%" stopColor="#C83E55" stopOpacity="0.85" />
          <stop offset="70%" stopColor="#701D35" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#D9B98C" stopOpacity="0.15" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function AnatomicalHeartEmblem({ className = 'w-14 h-14' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${className} animate-heart-lubdub`}
      aria-hidden="true"
    >
      {/* Subtle anatomical silhouette with aortic arch and coronary line */}
      <path
        d="M52 24 C52 14, 68 12, 72 22 L75 34 M42 30 L42 18 M60 28 L60 15"
        stroke="#D9B98C"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M60 98 C35 84, 22 65, 24 46 C26 32, 38 26, 48 31 C54 34, 58 39, 60 44 C62 39, 66 34, 72 31 C82 26, 94 32, 96 46 C98 65, 85 84, 60 98 Z"
        stroke="#701D35"
        strokeWidth="1.75"
        fill="#F5DDE2"
        fillOpacity="0.35"
      />
      <path
        d="M58 45 C57 58, 52 70, 44 82 M56 58 C65 62, 74 68, 80 76 M55 67 C48 70, 40 71, 34 70"
        stroke="#C83E55"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function FinalEcgToHeart({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 640 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M20 94 L165 94 Q176 94 183 84 Q190 74 197 94 L214 94 L222 108 L234 40 L246 126 L256 94 L276 94 C284 94, 290 88, 296 76 C303 62, 315 54, 324 64 C332 54, 344 62, 351 76 C357 88, 345 110, 324 128 C303 110, 291 88, 296 76 M324 128 C346 110, 358 94, 376 94 L396 94 L404 108 L416 42 L428 122 L438 94 Q452 78 468 94 L620 94"
        stroke="url(#finalHeartGrad)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="animate-ecg-draw"
      />
      <defs>
        <linearGradient id="finalHeartGrad" x1="20" y1="0" x2="620" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#D9B98C" stopOpacity="0.25" />
          <stop offset="30%" stopColor="#F5DDE2" stopOpacity="0.95" />
          <stop offset="50%" stopColor="#D9B98C" stopOpacity="1" />
          <stop offset="70%" stopColor="#F5DDE2" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#D9B98C" stopOpacity="0.25" />
        </linearGradient>
      </defs>
    </svg>
  );
}
