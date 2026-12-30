import { LevelConfig, UpgradeDef, Language } from './types';

export const UPGRADE_DEFS: UpgradeDef[] = [
  {
    key: 'suspension',
    maxLevel: 3,
    costs: [55, 130, 260],
    nameNe: 'सस्पेन्सन',
    nameEn: 'Suspension',
    descNe: 'खाल्डाखुल्डी र पुलको झट्का मज्जाले सोस्छ।',
    descEn: 'Absorbs pothole bumps and rickety bridge bounces.',
    statLabelNe: 'झट्का रोकथाम',
    statLabelEn: 'Shock damping',
  },
  {
    key: 'basket',
    maxLevel: 3,
    costs: [50, 120, 240],
    nameNe: 'गद्दीदार टोकरी',
    nameEn: 'Padded Basket',
    descNe: 'नरम पराल र कपडाको गद्दी, अग्लो बार र बलियो सुरक्षा।',
    descEn: 'Cushioned straw quilt, taller rim, and softer impacts.',
    statLabelNe: 'अण्डा सुरक्षा',
    statLabelEn: 'Egg cushion',
  },
  {
    key: 'helmet',
    maxLevel: 3,
    costs: [45, 110, 220],
    nameNe: 'कुखुरा हेलमेट',
    nameEn: 'Chicken Helmet',
    descNe: 'टाउको बचाउँछ र ठाडो उकालो-ओरालोमा सन्तुलन दिन्छ।',
    descEn: 'Protects hard landings and stabilizes scooter balance.',
    statLabelNe: 'सन्तुलन र रक्षा',
    statLabelEn: 'Stability',
  },
  {
    key: 'horn',
    maxLevel: 3,
    costs: [40, 100, 210],
    nameNe: 'कुकुर भगाउने हर्न',
    nameEn: 'Dog-Scaring Horn',
    descNe: 'पों-पों! सुतेका कुकुरलाई परैबाट तर्साएर भगाउँछ।',
    descEn: 'Loud brass honk scares sleeping dogs off the road.',
    statLabelNe: 'हर्न दायरा',
    statLabelEn: 'Horn range',
  },
];

const HANDCRAFTED_LEVELS: LevelConfig[] = [
  {
    id: 1,
    nameNe: 'चिया पसलको बाटो',
    nameEn: 'Tea Shop Lane',
    length: 3600,
    timeLimit: 48,
    eggCount: 4,
    rentDue: 80,
    baseEggPay: 22,
    tipPool: 45,
    potholeCount: 4,
    bridgeCount: 1,
    dogCount: 2,
    hillAmp: 46,
    hatchChance: 0.45,
    skyTheme: 'morning',
  },
  {
    id: 2,
    nameNe: 'खाल्डो र पुल',
    nameEn: 'Potholes & Bridge',
    length: 4400,
    timeLimit: 54,
    eggCount: 5,
    rentDue: 120,
    baseEggPay: 26,
    tipPool: 60,
    potholeCount: 7,
    bridgeCount: 2,
    dogCount: 3,
    hillAmp: 62,
    hatchChance: 0.6,
    skyTheme: 'day',
  },
  {
    id: 3,
    nameNe: 'कुकुर चोक',
    nameEn: 'Sleeping Dog Square',
    length: 5100,
    timeLimit: 58,
    eggCount: 5,
    rentDue: 165,
    baseEggPay: 30,
    tipPool: 75,
    potholeCount: 8,
    bridgeCount: 2,
    dogCount: 6,
    hillAmp: 74,
    hatchChance: 0.72,
    skyTheme: 'breeze',
  },
  {
    id: 4,
    nameNe: 'डाँडाको घुम्ती',
    nameEn: 'Ridge Switchbacks',
    length: 5800,
    timeLimit: 64,
    eggCount: 6,
    rentDue: 210,
    baseEggPay: 34,
    tipPool: 90,
    potholeCount: 11,
    bridgeCount: 3,
    dogCount: 6,
    hillAmp: 92,
    hatchChance: 0.85,
    skyTheme: 'sunset',
  },
  {
    id: 5,
    nameNe: 'घरबेटीको अन्तिम अल्टिमेटम',
    nameEn: "Landlord's Final Call",
    length: 6500,
    timeLimit: 68,
    eggCount: 6,
    rentDue: 260,
    baseEggPay: 38,
    tipPool: 110,
    potholeCount: 14,
    bridgeCount: 3,
    dogCount: 8,
    hillAmp: 102,
    hatchChance: 0.92,
    skyTheme: 'twilight',
  },
];

export function getLevelConfig(levelNumber: number): LevelConfig {
  if (levelNumber <= HANDCRAFTED_LEVELS.length) {
    return HANDCRAFTED_LEVELS[Math.max(0, levelNumber - 1)];
  }
  const extra = levelNumber - HANDCRAFTED_LEVELS.length;
  const themes: LevelConfig['skyTheme'][] = ['morning', 'day', 'breeze', 'sunset', 'twilight'];
  return {
    id: levelNumber,
    nameNe: `पहाडी बाटो ${toNepaliDigits(levelNumber)}`,
    nameEn: `Hillside Run ${levelNumber}`,
    length: 6500 + extra * 550,
    timeLimit: Math.max(60, 68 + extra * 4),
    eggCount: Math.min(7, 6 + (extra >= 2 ? 1 : 0)),
    rentDue: 260 + extra * 45,
    baseEggPay: 38 + extra * 4,
    tipPool: 110 + extra * 15,
    potholeCount: Math.min(20, 14 + extra * 2),
    bridgeCount: Math.min(4, 3 + (extra >= 2 ? 1 : 0)),
    dogCount: Math.min(12, 8 + extra),
    hillAmp: Math.min(116, 102 + extra * 4),
    hatchChance: 0.95,
    skyTheme: themes[(levelNumber - 1) % themes.length],
  };
}

const NEPALI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

export function toNepaliDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => NEPALI_DIGITS[Number(d)] ?? d);
}

export function fmtNum(value: number, lang: Language): string {
  return lang === 'ne' ? toNepaliDigits(value) : String(value);
}

export function fmtRupees(value: number, lang: Language): string {
  const rounded = Math.max(0, Math.round(value));
  return lang === 'ne' ? `रु ${toNepaliDigits(rounded)}` : `Rs. ${rounded}`;
}

export const STRINGS = {
  titleNe: 'कुखुरा डेलिभरी',
  titleEn: 'Chicken Delivery',
  taglineNe: 'अण्डा जोगाऊ, घर पुर्‍याऊ!',
  taglineEn: 'Save the eggs, get them home!',
  play: { ne: 'खेल सुरु', en: 'Play' },
  upgrades: { ne: 'अपग्रेड', en: 'Upgrades' },
  resume: { ne: 'फेरि सुरु', en: 'Resume' },
  restart: { ne: 'पुनः प्रयास', en: 'Try Again' },
  home: { ne: 'मुख्य पृष्ठ', en: 'Title Menu' },
  nextRide: { ne: 'अर्को डेलिभरी', en: 'Next Delivery' },
  pause: { ne: 'रोक्नुहोस्', en: 'Pause' },
  go: { ne: 'दौडौँ!', en: 'Ride!' },
  loadAll: { ne: 'सबै राखौँ', en: 'Load All' },
  loadHint: {
    ne: 'टोकरीमा अण्डा राख्न क्लिक/ट्याप गर्नुहोस्',
    en: 'Tap eggs to load them into the basket',
  },
  loadReady: {
    ne: 'अण्डा तयार! अब बाटो लागौँ।',
    en: 'Basket ready! Hit the road.',
  },
  controlsPc: {
    ne: 'D: गति · A: ब्रेक · W/S: झुकने · Space: पखेटाले समाउने · H: हर्न',
    en: 'D: gas · A: brake · W/S: lean · Space: catch · H: horn',
  },
  controlsMobile: {
    ne: 'दायाँ: गति · बायाँ: ब्रेक · ट्याप: पखेटाले समाउने · टिल्ट: सन्तुलन',
    en: 'Hold right: gas · left: brake · tilt: balance · tap: catch',
  },
  catchBtn: { ne: 'समाऊ!', en: 'Catch' },
  hornBtn: { ne: 'हर्न', en: 'Horn' },
  gasBtn: { ne: 'गति', en: 'Gas' },
  brakeBtn: { ne: 'ब्रेक', en: 'Brake' },
  failEggs: {
    ne: 'सबै अण्डा अमलेट भयो!',
    en: 'Every single egg became an omelette.',
  },
  failTime: {
    ne: 'समय सकियो! घरबेटी रिसाए।',
    en: 'Time ran out. The landlord is furious.',
  },
  failCrash: {
    ne: 'स्कुटर पल्टियो! अण्डा फुट्यो।',
    en: 'You flipped the scooter!',
  },
  summaryWin: {
    ne: 'डेलिभरी सफल!',
    en: 'Delivery Complete!',
  },
  rentDue: { ne: 'भाडा तिर्नुपर्ने', en: 'Rent due' },
  rentPaid: { ne: 'भाडा पुग्यो!', en: 'Rent covered!' },
  rentShort: { ne: 'अलि कम भयो', en: 'Short on rent' },
  eggsDelivered: { ne: 'पुर्‍याइएका अण्डा', en: 'Eggs delivered' },
  chicksDelivered: { ne: 'बचेका चल्ला', en: 'Chicks hatched' },
  eggsBroken: { ne: 'फुटेका अण्डा', en: 'Broken eggs' },
  wingCatches: { ne: 'पखेटाले समाएको', en: 'Wing catches' },
  dogsScared: { ne: 'भागेका कुकुर', en: 'Dogs scared' },
  basePay: { ne: 'अण्डा मूल्य', en: 'Egg pay' },
  speedTip: { ne: 'छिटो पुर्‍याएको टिप', en: 'Speed tip' },
  catchTip: { ne: 'कैच बोनस', en: 'Catch tip' },
  chickBonus: { ne: 'चल्ला बोनस', en: 'Chick bonus' },
  intactBonus: { ne: 'सबै अण्डा सुरक्षित', en: 'All safe bonus' },
  totalEarned: { ne: 'कुल कमाइ', en: 'Total earned' },
  buy: { ne: 'किन्नुहोस्', en: 'Buy' },
  maxed: { ne: 'पूरा भयो', en: 'Max' },
  levelLabel: { ne: 'तह', en: 'Level' },
  hatchAlert: { ne: 'चल्ला कोरलिँदैछ!', en: 'Hatching!' },
  tiltOn: { ne: 'टिल्ट अन', en: 'Tilt On' },
  tiltOff: { ne: 'टिल्ट अफ', en: 'Tilt Off' },
  dayPrefix: { ne: 'दिन', en: 'Day' },
  exitTitle: { ne: 'खेल छोड्ने हो?', en: 'Leave the game?' },
  exitHomeTitle: { ne: 'मुख्य पृष्ठमा फर्कने हो?', en: 'Return to Title Menu?' },
  exitBody: {
    ne: 'के तपाईं पूरा खेल छोड्न चाहनुहुन्छ? यो ट्याब बन्द नगरी अघिल्लो पृष्ठमा फर्कनुहुनेछ।',
    en: 'Are you sure you want to leave? You will return to the previous page without closing this tab.',
  },
  exitHomeBody: {
    ne: 'हालको यात्रा रोकिनेछ र तपाईं खेलको मुख्य पृष्ठमा फर्कनुहुनेछ।',
    en: 'Your current ride will stop and you will return to the game start screen.',
  },
  exitNoPrevPage: {
    ne: 'यो ट्याबमा अघिल्लो पृष्ठ भेटिएन। ट्याब बन्द नहोस् भनेर तपाईं यहीँ रहनुहुनेछ।',
    en: 'No previous page was found in this tab, so it stayed open right here.',
  },
  exitStay: { ne: 'खेल्दै जाऊँ', en: 'Stay' },
  exitConfirm: { ne: 'मुख्य पृष्ठ', en: 'Title Menu' },
  exitLeaveGame: { ne: 'बाहिर जानुहोस्', en: 'Leave Game' },
  exitBtn: { ne: 'बाहिर', en: 'Exit' },
};
