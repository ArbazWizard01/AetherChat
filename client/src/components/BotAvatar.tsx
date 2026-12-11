import { useId, type CSSProperties } from "react";

export function BotAvatar({ size = 32 }: { size?: number }) {
  const gradient = useId();
  return (
    <svg className="bot-avatar-shared" style={{ "--avatar-size": `${size}px` } as CSSProperties}
      width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x2="1" y2="1" gradientUnits="objectBoundingBox">
          <stop stopColor="#4fe1ff" />
          <stop offset="1" stopColor="#9b78fa" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill="#151c38" />
      <path d="M17 11l3-5v3h4l-3 5v-3z" fill={`url(#${gradient})`} />
      <rect x="7.5" y="14" width="25" height="17" rx="7" fill="#212b51" stroke={`url(#${gradient})`} strokeWidth="2" />
      <path d="M5 21v4m30-4v4" stroke={`url(#${gradient})`} strokeWidth="2" strokeLinecap="round" />
      <rect x="13" y="19" width="5" height="7" rx="2.5" fill="#69e4ff" />
      <rect x="22" y="19" width="5" height="7" rx="2.5" fill="#b4a5ff" />
    </svg>
  );
}
