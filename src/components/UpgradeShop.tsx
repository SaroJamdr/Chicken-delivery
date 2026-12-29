import { X, Shield, Volume2, Layers, ShoppingBasket } from 'lucide-react';
import { fmtNum, fmtRupees, STRINGS, UPGRADE_DEFS } from '../game/data';
import { Language, UpgradeKey, UpgradeLevels } from '../game/types';

interface UpgradeShopProps {
  lang: Language;
  money: number;
  upgrades: UpgradeLevels;
  onBuy: (key: UpgradeKey) => void;
  onClose: () => void;
}

function UpgradeIcon({ type }: { type: UpgradeKey }) {
  switch (type) {
    case 'suspension':
      return <Layers className="w-5 h-5" />;
    case 'basket':
      return <ShoppingBasket className="w-5 h-5" />;
    case 'helmet':
      return <Shield className="w-5 h-5" />;
    case 'horn':
      return <Volume2 className="w-5 h-5" />;
  }
}

export function UpgradeShop({ lang, money, upgrades, onBuy, onClose }: UpgradeShopProps) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/55 p-3 sm:p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl max-h-[92%] flex flex-col rounded-2xl bg-[#f7f2e7] text-[#23201b] shadow-2xl border border-[#dfd5c1] overflow-hidden animate-fade-in-up">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#e2d8c5]">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-[#1e1b17]">
              {lang === 'ne' ? 'स्कुटर मर्मत र अपग्रेड' : 'Scooter Upgrades'}
            </h2>
            <p className="text-xs text-[#695f50] mt-0.5">
              {lang === 'ne'
                ? 'बचेको पैसा: '
                : 'Balance: '}
              <span className="font-num font-semibold text-[#2a6f5b]">
                {fmtRupees(money, lang)}
              </span>
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label={lang === 'ne' ? 'बन्द गर्नुहोस्' : 'Close'}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#5c5346] hover:bg-[#eae1d0] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Upgrade rows — flat hairline separated list */}
        <div className="divide-y divide-[#e4dac8] px-5 sm:px-6 overflow-y-auto flex-1">
          {UPGRADE_DEFS.map((def) => {
            const level = upgrades[def.key];
            const isMax = level >= def.maxLevel;
            const cost = isMax ? 0 : def.costs[level];
            const canAfford = !isMax && money >= cost;

            return (
              <div
                key={def.key}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-10 h-10 shrink-0 rounded-xl bg-[#ebe2cf] text-[#2a6f5b] flex items-center justify-center">
                    <UpgradeIcon type={def.key} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2.5 flex-wrap">
                      <h3 className="text-base font-bold text-[#1f1c17]">
                        {lang === 'ne' ? def.nameNe : def.nameEn}
                      </h3>
                      <span className="text-xs text-[#706657]">
                        {lang === 'ne' ? def.statLabelNe : def.statLabelEn} ·{' '}
                        <span className="font-num">
                          {fmtNum(level, lang)}/{fmtNum(def.maxLevel, lang)}
                        </span>
                      </span>
                    </div>
                    <p className="text-sm text-[#5f5648] mt-0.5 leading-snug">
                      {lang === 'ne' ? def.descNe : def.descEn}
                    </p>
                    {/* Visual tier meter */}
                    <div className="flex items-center gap-1.5 mt-2">
                      {Array.from({ length: def.maxLevel }).map((_, i) => (
                        <span
                          key={i}
                          className={`h-1.5 w-8 rounded-full transition-colors ${
                            i < level ? 'bg-[#2a8f7c]' : 'bg-[#dcd1bc]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center sm:justify-end shrink-0 pl-13 sm:pl-0">
                  {isMax ? (
                    <span className="text-xs font-semibold text-[#2a6f5b] px-4 py-2 whitespace-nowrap">
                      {STRINGS.maxed[lang]}
                    </span>
                  ) : (
                    <button
                      onClick={() => onBuy(def.key)}
                      disabled={!canAfford}
                      className={`px-5 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                        canAfford
                          ? 'bg-[#c94a32] text-[#fffaf2] hover:bg-[#b23d27] active:scale-95'
                          : 'bg-[#e3dac9] text-[#8d8374] cursor-not-allowed'
                      }`}
                    >
                      {STRINGS.buy[lang]} · <span className="font-num">{fmtRupees(cost, lang)}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-[#efe7d8] border-t border-[#e2d8c5] flex items-center justify-between gap-4">
          <span className="text-xs text-[#695f50]">
            {lang === 'ne' ? 'सबै अपग्रेड स्वतः सेभ हुन्छ।' : 'Upgrades save automatically.'}
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-sm font-bold bg-[#23201b] text-[#f9f4ea] hover:bg-[#38332c] transition-colors whitespace-nowrap cursor-pointer"
          >
            {lang === 'ne' ? 'फर्किनुहोस्' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
}
