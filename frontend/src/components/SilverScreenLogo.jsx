import React from "react";

export function SilverScreenLogoIcon({ size = 42, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`drop-shadow-[0_8px_24px_rgba(255,255,255,0.35)] ${className}`}
    >
      <defs>
        {/* Metallic Silver Gradient */}
        <linearGradient id="silverGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="30%" stopColor="#E2E8F0" />
          <stop offset="65%" stopColor="#94A3B8" />
          <stop offset="85%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#64748B" />
        </linearGradient>

        {/* Mother of Pearl Gloss Gradient */}
        <linearGradient id="pearlShine" x1="10%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="50%" stopColor="#CBD5E1" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#475569" stopOpacity="0.85" />
        </linearGradient>

        {/* Inner Film Reel Metallic Dark */}
        <radialGradient id="reelGradient" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#334155" />
          <stop offset="70%" stopColor="#0F172A" />
          <stop offset="100%" stopColor="#020617" />
        </radialGradient>
      </defs>

      {/* Film Reel Backdrop */}
      <circle cx="100" cy="100" r="55" fill="url(#reelGradient)" stroke="url(#silverGradient)" strokeWidth="5" />

      {/* Film Reel Holes */}
      <circle cx="100" cy="65" r="9" fill="#020617" stroke="url(#silverGradient)" strokeWidth="1.5" />
      <circle cx="135" cy="100" r="9" fill="#020617" stroke="url(#silverGradient)" strokeWidth="1.5" />
      <circle cx="100" cy="135" r="9" fill="#020617" stroke="url(#silverGradient)" strokeWidth="1.5" />
      <circle cx="65" cy="100" r="9" fill="#020617" stroke="url(#silverGradient)" strokeWidth="1.5" />

      {/* Stylized Pearl Silver 'S' */}
      <path
        d="M 142 52 C 122 32, 78 32, 60 52 C 45 68, 55 98, 85 105 L 115 112 C 145 119, 155 148, 140 166 C 120 188, 72 185, 50 165 C 45 160, 52 150, 60 148 C 76 160, 110 164, 126 150 C 136 138, 128 118, 102 112 L 72 105 C 44 98, 38 70, 52 50 C 72 24, 128 22, 152 44 C 158 50, 148 57, 142 52 Z"
        fill="url(#silverGradient)"
        stroke="#FFFFFF"
        strokeWidth="1.5"
      />

      {/* Mother of Pearl Highlight Layer */}
      <path
        d="M 138 56 C 120 38, 82 38, 66 56 C 54 70, 62 92, 88 98 L 112 104 C 138 110, 146 138, 134 154 C 118 172, 78 170, 58 154"
        fill="none"
        stroke="url(#pearlShine)"
        strokeWidth="6"
        strokeLinecap="round"
      />

      {/* Play Button Triangle Symbol at Bottom Right of S Curve */}
      <polygon points="152,148 152,168 168,158" fill="url(#silverGradient)" stroke="#FFFFFF" strokeWidth="1" />
    </svg>
  );
}

export function SilverScreenLogo({ size = "normal", showTagline = false, className = "" }) {
  let iconSize = 44;
  let textSize = "text-2xl";
  let taglineSize = "text-[9px]";

  if (size === "xl") {
    iconSize = 110;
    textSize = "text-5xl sm:text-6xl";
    taglineSize = "text-xs sm:text-sm tracking-[0.35em]";
  } else if (size === "large" || size === "lg") {
    iconSize = 72;
    textSize = "text-3xl sm:text-4xl";
    taglineSize = "text-[11px] tracking-[0.3em]";
  } else if (size === "small") {
    iconSize = 32;
    textSize = "text-xl";
    taglineSize = "text-[8px]";
  }

  return (
    <div className={`flex items-center gap-4 select-none group cursor-pointer ${className}`}>
      <div className="relative group-hover:scale-105 transition-transform duration-300">
        <SilverScreenLogoIcon size={iconSize} />
      </div>

      <div className="flex flex-col">
        <div className={`flex items-center font-bold tracking-tight text-white font-sans ${textSize}`}>
          <span className="bg-gradient-to-b from-white via-slate-100 to-slate-300 bg-clip-text text-transparent font-black tracking-wider drop-shadow-md">
            Silver
          </span>
          <span className="bg-gradient-to-b from-slate-200 via-slate-400 to-slate-500 bg-clip-text text-transparent font-semibold ml-1">
            Screen
          </span>
        </div>

        {showTagline && (
          <span className={`uppercase font-extrabold text-slate-300 font-mono mt-1 ${taglineSize}`}>
            BOOK YOUR MOVIES IN A TAP
          </span>
        )}
      </div>
    </div>
  );
}

export default SilverScreenLogo;
