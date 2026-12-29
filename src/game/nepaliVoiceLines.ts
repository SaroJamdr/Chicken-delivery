// Shared catalog of funny spoken Nepali meme voice reactions (audio only, no popups/captions)

export type VoiceCategory =
  | 'egg_break'
  | 'catch'
  | 'dog_hit'
  | 'hatch'
  | 'pothole'
  | 'horn'
  | 'weather_gust'
  | 'start'
  | 'win'
  | 'gameover_eggs'
  | 'gameover_time';

export interface NepaliVoiceClip {
  id: string;
  category: VoiceCategory;
  text: string;
  style: string;
  voice: 'Puck' | 'Fenrir' | 'Charon' | 'Kore' | 'Zephyr';
  priority?: boolean;
}

export const NEPALI_VOICE_CLIPS: NepaliVoiceClip[] = [
  // Egg break ("Omlet banyo sathi k gareko!" & friends)
  {
    id: 'egg_break_1',
    category: 'egg_break',
    text: 'ओम्लेट बन्यो साथी! के गरेको?!',
    style: 'Shocked, hilarious Nepali best friend yelling in comedic disbelief, fast punchy meme delivery',
    voice: 'Puck',
    priority: true,
  },
  {
    id: 'egg_break_2',
    category: 'egg_break',
    text: 'ए बाबै! भोलिको बच्चा फुट्यो!',
    style: 'Dramatic, overly theatrical comedy panic in Nepali, funny meme timing',
    voice: 'Fenrir',
    priority: true,
  },
  {
    id: 'egg_break_3',
    category: 'egg_break',
    text: 'ला बर्बाद भयो साथी! घरबेटीले मार्‍यो!',
    style: 'Hilarious desperate crying-laughing Nepali friend reaction, expressive and loud',
    voice: 'Puck',
  },
  {
    id: 'egg_break_4',
    category: 'egg_break',
    text: 'ओइ दादा! अण्डा त फ्राइ प्यानमा गयो!',
    style: 'Teasing, laughing Nepali friend roasting the player, playful meme vibe',
    voice: 'Zephyr',
  },

  // Heroic mid-air egg catch
  {
    id: 'catch_1',
    category: 'catch',
    text: 'ओहो! खतरा क्याच साथी!',
    style: 'Super hyped, excited Nepali cricket commentator celebrating an unbelievable catch',
    voice: 'Puck',
    priority: true,
  },
  {
    id: 'catch_2',
    category: 'catch',
    text: 'क्या बात छ! अण्डा बच्यो!',
    style: 'Impressed, joyful, cheeky Nepali movie meme reaction',
    voice: 'Charon',
  },
  {
    id: 'catch_3',
    category: 'catch',
    text: 'वाह वाह! हातै गोल्डन रैछ!',
    style: 'Cheerful, funny admiring Nepali friend cheering loudly',
    voice: 'Kore',
  },

  // Bonking a sleeping street dog
  {
    id: 'dog_hit_1',
    category: 'dog_hit',
    text: 'आमा हो! सुतेको कुकुरलाई के हानेको?!',
    style: 'Gasping, startled hilarious Nepali friend yelling in comedic shock',
    voice: 'Puck',
    priority: true,
  },
  {
    id: 'dog_hit_2',
    category: 'dog_hit',
    text: 'बिस्तारै चला न यार! कुकुर रिसायो!',
    style: 'Frantic, funny scolding Nepali friend sitting on the back of a scooter',
    voice: 'Fenrir',
  },
  {
    id: 'dog_hit_3',
    category: 'dog_hit',
    text: 'ओइ कुकुर ब्रो, माफ गर है!',
    style: 'Silly apologetic yelling while speeding away on a scooter in Nepali',
    voice: 'Zephyr',
  },

  // Surprise mid-ride egg hatching
  {
    id: 'hatch_1',
    category: 'hatch',
    text: 'पख्न त पख्न! बाटोमै चल्ला निस्कियो!',
    style: 'Disbelieving, viral comedic plot-twist gasp in Nepali, expressive and fast',
    voice: 'Puck',
    priority: true,
  },
  {
    id: 'hatch_2',
    category: 'hatch',
    text: 'हे भगवान! अण्डा होइन, छोरा पो निस्कियो!',
    style: 'Overly dramatic soap-opera shock turning into comedy laugh in Nepali',
    voice: 'Kore',
  },

  // Big pothole slam
  {
    id: 'pothole_1',
    category: 'pothole',
    text: 'कस्तो खतरा खाल्डो रैछ बा!',
    style: 'Bouncing voice hitting a bump, surprised hilarious Nepali reaction',
    voice: 'Fenrir',
    priority: true,
  },
  {
    id: 'pothole_2',
    category: 'pothole',
    text: 'ओइ साथी, आरामले चला न!',
    style: 'Playful panicked pillion rider yelling on a bumpy Nepali road',
    voice: 'Puck',
  },
  {
    id: 'pothole_3',
    category: 'pothole',
    text: 'ए दाइ, स्कुटर त उड्यो नि!',
    style: 'Laughing in terror like riding a rollercoaster, energetic Nepali meme tone',
    voice: 'Zephyr',
  },

  // Horn at dogs
  {
    id: 'horn_1',
    category: 'horn',
    text: 'भाग कुकुर भाग! साइड लाग!',
    style: 'Cheeky impatient Nepali scooter driver yelling over a horn',
    voice: 'Fenrir',
  },
  {
    id: 'horn_2',
    category: 'horn',
    text: 'बाटो छोड साथी, अण्डा डेलिभरी छ!',
    style: 'Urgent, funny VIP delivery attitude in Nepali',
    voice: 'Puck',
  },

  // Himalayan wind gust
  {
    id: 'gust_1',
    category: 'weather_gust',
    text: 'हावा चल्यो साथी, अण्डा जोगाऊ!',
    style: 'Bracing against strong mountain wind, funny shivering Nepali delivery voice',
    voice: 'Charon',
  },
  {
    id: 'gust_2',
    category: 'weather_gust',
    text: 'ओहो कस्तो हुरी! स्कुटर हल्लियो!',
    style: 'Surprised, playful comedic shiver reaction in Nepali',
    voice: 'Kore',
  },

  // Starting ride
  {
    id: 'start_1',
    category: 'start',
    text: 'ल जाम साथी! अण्डा जोगाऊ, घर पुर्‍याऊ!',
    style: 'High-energy, pumped-up funny Nepali hero launching a scooter mission',
    voice: 'Puck',
    priority: true,
  },

  // Winning delivery
  {
    id: 'win_1',
    category: 'win',
    text: 'पैसा आयो साथी! भाडा तिरियो!',
    style: 'Ecstatic, wildly happy Nepali meme celebration yelling in victory',
    voice: 'Puck',
    priority: true,
  },
  {
    id: 'win_2',
    category: 'win',
    text: 'स्याबास साथी! खतरा डेलिभरी भयो!',
    style: 'Proud cheering Nepali friend clapping and hyping you up',
    voice: 'Kore',
  },

  // Game Over (deadpan comedic silence)
  {
    id: 'gameover_eggs',
    category: 'gameover_eggs',
    text: 'सबै अण्डा ओम्लेट भयो साथी... अब के गर्ने?',
    style: 'Deadpan, defeated sighing Nepali friend trying not to laugh at total disaster',
    voice: 'Charon',
    priority: true,
  },
  {
    id: 'gameover_time',
    category: 'gameover_time',
    text: 'समय सकियो साथी! ग्राहक भोकै बस्यो!',
    style: 'Awkward, deadpan sarcastic Nepali comedy narrator',
    voice: 'Fenrir',
    priority: true,
  },
];

export const NEPALI_VOICE_MAP = new Map<string, NepaliVoiceClip>(
  NEPALI_VOICE_CLIPS.map((clip) => [clip.id, clip])
);

export const PRIORITY_PRELOAD_IDS: string[] = NEPALI_VOICE_CLIPS.filter((c) => c.priority).map(
  (c) => c.id
);

export function getVoiceClipsByCategory(category: VoiceCategory): NepaliVoiceClip[] {
  return NEPALI_VOICE_CLIPS.filter((clip) => clip.category === category);
}
