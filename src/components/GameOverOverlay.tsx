import { useEffect, useState } from 'react';
import { RotateCcw, Wrench, Home } from 'lucide-react';
import { fmtNum, STRINGS } from '../game/data';
import { FailReason, Language } from '../game/types';

interface GameOverOverlayProps {
  lang: Language;
  reason: FailReason;
  eggsBroken: number;
  timeUsed: number;
  onRetry: () => void;
  onOpenShop: () => void;
  onHome: () => void;
}

const DEADPAN_IMAGE = '/src/assets/images/chicken_deadpan_stare_1798432676964.jpg';

export function GameOverOverlay({
  lang,
  reason,
  eggsBroken,
  timeUsed,
  onRetry,
  onOpenShop,
  onHome,
}: GameOverOverlayProps) {
  const [revealUi, setRevealUi] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  // Intentional deadpan comedic silence beat before showing Retry controls
  useEffect(() => {
    const id = window.setTimeout(() => setRevealUi(true), 1250);
    return () => window.clearTimeout(id);
  }, []);

  const reasonText =
    reason === 'time'
      ? STRINGS.failTime[lang]
      : reason === 'crash'
      ? STRINGS.failCrash[lang]
      : STRINGS.failEggs[lang];

  return (
    <div className="absolute inset-0 z-50 flex flex-row items-center justify-center gap-4 sm:gap-7 bg-[#181614] text-[#f7f0e2] overflow-hidden p-3 sm:p-6">
      {/* Subtle drifting stray feather across silent frame */}
      <svg
        viewBox="0 0 60 28"
        className="pointer-events-none absolute top-4 left-1/2 w-12 h-6 text-[#f2dfb9] opacity-85 animate-feather-drift z-20"
        aria-hidden="true"
      >
        <path
          fill="currentColor"
          stroke="#593f28"
          strokeWidth="2"
          d="M4 18 C16 2, 42 2, 56 12 C42 24, 18 24, 4 18 Z"
        />
        <line x1="6" y1="18" x2="50" y2="12" stroke="#755336" strokeWidth="1.5" />
      </svg>

      {/* Deadpan close-up chicken portrait staring straight at the camera */}
      <div className="relative h-[62%] sm:h-[68%] max-h-[300px] aspect-square shrink-0 rounded-2xl overflow-hidden shadow-2xl border border-[#3a332d] bg-[#2a241f]">
        {!imgFailed ? (
          <>
            <img
              src={DEADPAN_IMAGE}
              alt={lang === 'ne' ? 'चुपचाप क्यामेरा हेर्दै कुखुरा' : 'Chicken staring deadpan at camera'}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
            {/* Comedic slow eyelid blink overlays matching approximate eye positions */}
            <div className="pointer-events-none absolute inset-0">
              <div
                className="absolute bg-[#b87b47] rounded-b-full animate-deadpan-blink"
                style={{ left: '38%', top: '36%', width: '8%', height: '8%' }}
              />
              <div
                className="absolute bg-[#b87b47] rounded-b-full animate-deadpan-blink"
                style={{ left: '54%', top: '36%', width: '8%', height: '8%' }}
              />
            </div>
          </>
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-[#332a23]">
            <svg viewBox="0 0 120 120" className="w-40 h-40">
              <circle cx="60" cy="62" r="38" fill="#d99e63" stroke="#2a1f16" strokeWidth="4" />
              <circle cx="46" cy="56" r="9" fill="#fff" stroke="#2a1f16" strokeWidth="3" />
              <circle cx="74" cy="56" r="9" fill="#fff" stroke="#2a1f16" strokeWidth="3" />
              <circle cx="46" cy="56" r="3.5" fill="#1a1612" />
              <circle cx="74" cy="56" r="3.5" fill="#1a1612" />
              <polygon points="52,70 68,70 60,82" fill="#f2b724" stroke="#2a1f16" strokeWidth="3" />
            </svg>
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#181614]/85 to-transparent" />
      </div>

      {/* Text, live internet meme reaction & actions fade in after the silent deadpan stare */}
      <div
        className={`flex flex-col items-center text-center max-w-xs sm:max-w-sm max-h-[94%] overflow-y-auto transition-all duration-500 ${
          revealUi ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3 pointer-events-none'
        }`}
      >
        <p className="text-xl sm:text-3xl font-extrabold tracking-tight text-[#fff5e1]">
          {reasonText}
        </p>
        <p className="mt-1.5 text-xs sm:text-sm text-[#c7bca9] font-num">
          {lang === 'ne'
            ? `फुटेका अण्डा: ${fmtNum(eggsBroken, lang)} · समय: ${fmtNum(Math.round(timeUsed), lang)} सेकेन्ड`
            : `Broken eggs: ${eggsBroken} · Time: ${Math.round(timeUsed)}s`}
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <button
            onClick={onRetry}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#d95035] text-[#fffaf2] font-bold text-sm sm:text-base hover:bg-[#c04229] active:scale-95 transition-all cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            {STRINGS.restart[lang]}
          </button>
          <button
            onClick={onOpenShop}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2f2b26] text-[#f5ecdc] font-semibold text-xs sm:text-sm border border-[#4a4239] hover:bg-[#3b3630] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Wrench className="w-4 h-4" />
            {STRINGS.upgrades[lang]}
          </button>
          <button
            onClick={onHome}
            aria-label={STRINGS.home[lang]}
            className="flex items-center justify-center w-10 h-10 rounded-xl bg-[#26221e] text-[#c7bca9] border border-[#3d3730] hover:text-white hover:bg-[#342f2a] transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
