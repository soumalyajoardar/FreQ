import type { KineticLine, KineticWordItem } from './shared';

// Lyrical lexicon (high-frequency Hindi & Urdu words in music & poetry)
const LEXICON: Record<string, string> = {
  'मैं': 'main', 'मुझे': 'mujhe', 'मुझको': 'mujhko', 'मुझसे': 'mujhse',
  'मेरा': 'mera', 'मेरी': 'meri', 'मेरे': 'mere',
  'तू': 'tu', 'तुझे': 'tujhe', 'तुझको': 'tujhko', 'तुझसे': 'tujhse',
  'तेरा': 'tera', 'तेरी': 'teri', 'तेरे': 'tere',
  'तुम': 'tum', 'तुम्हें': 'tumhein', 'तुमको': 'tumko', 'तुमसे': 'tumse',
  'तुम्हारा': 'tumhara', 'तुम्हारी': 'tumhari', 'तुम्हारे': 'tumhare',
  'हम': 'hum', 'हमें': 'humein', 'हमको': 'humko', 'हमसे': 'humse',
  'हमारा': 'hamara', 'हमारी': 'hamari', 'हमारे': 'hamare',
  'वो': 'woh', 'वोही': 'wohi', 'उसे': 'use', 'उसको': 'usko', 'उससे': 'usse',
  'उसका': 'uska', 'उसकी': 'uski', 'उसके': 'uske',
  'ये': 'yeh', 'यही': 'yahi', 'इसे': 'ise', 'इसको': 'isko', 'इससे': 'isse',
  'इसका': 'iska', 'इसकी': 'iski', 'इसके': 'iske', 'इन': 'in', 'उन': 'un',
  'कौन': 'kaun', 'कोई': 'koi', 'क्या': 'kya', 'क्यों': 'kyun', 'क्यूं': 'kyun', 'क्योंकि': 'kyunki',
  'कुछ': 'kuch', 'सब': 'sab', 'सबको': 'sabko', 'सभी': 'sabhi',
  'अपना': 'apna', 'अपनी': 'apni', 'अपने': 'apne',
  'और': 'aur', 'भी': 'bhi', 'ही': 'hi', 'तो': 'toh', 'पे': 'pe', 'पर': 'par',
  'में': 'mein', 'से': 'se', 'को': 'ko', 'का': 'ka', 'की': 'ki', 'के': 'ke', 'ने': 'ne',
  'ना': 'na', 'नहीं': 'nahi', 'मत': 'mat', 'बिना': 'bina', 'साथ': 'saath', 'पास': 'paas',
  'दूर': 'door', 'दूरी': 'doori', 'यहाँ': 'yahaan', 'वहाँ': 'wahaan', 'कहाँ': 'kahaan', 'जहाँ': 'jahaan',
  'अब': 'ab', 'जब': 'jab', 'तब': 'tab', 'कब': 'kab', 'कभी': 'kabhi', 'हर': 'har',
  'जैसे': 'jaise', 'वैसा': 'waisa', 'वैसी': 'waisi', 'वैसे': 'waise',
  'कैसा': 'kaisa', 'कैसी': 'kaisi', 'कैसे': 'kaise',
  'इतना': 'itna', 'इतनी': 'itni', 'इतने': 'itne', 'उतना': 'utna',
  'कितना': 'kitna', 'कितनी': 'kitni', 'कितने': 'kitne', 'जितना': 'jitna', 'कल': 'kal', 'आज': 'aaj',
  'है': 'hai', 'हैं': 'hain', 'हूँ': 'hoon', 'हो': 'ho', 'था': 'tha', 'थी': 'thi', 'थे': 'the',
  'होता': 'hota', 'होती': 'hoti', 'होते': 'hote', 'होना': 'hona', 'होने': 'hone',
  'हुआ': 'hua', 'हुई': 'hui', 'हुए': 'hue',
  'कर': 'kar', 'करता': 'karta', 'करती': 'karti', 'करते': 'karte', 'करना': 'karna', 'करने': 'karne', 'किया': 'kiya', 'किए': 'kiye', 'कीजिए': 'kijiye',
  'रहता': 'rahta', 'रहती': 'rahti', 'रहते': 'rahte', 'रहना': 'rahna', 'रहा': 'raha', 'रही': 'rahi', 'रहे': 'rahe',
  'सकता': 'sakta', 'सकती': 'sakti', 'सकते': 'sakte', 'सकना': 'sakna',
  'जाना': 'jaana', 'जाता': 'jaata', 'जाती': 'jaati', 'जाते': 'jaate', 'गया': 'gaya', 'गयी': 'gayi', 'गए': 'gaye', 'गई': 'gayi',
  'आना': 'aana', 'आता': 'aata', 'आती': 'aati', 'आते': 'aate', 'आया': 'aaya', 'आई': 'aayi', 'आए': 'aaye',
  'पाना': 'paana', 'पाया': 'paaya', 'खोना': 'khona', 'खोया': 'khoya',
  'देख': 'dekh', 'देखा': 'dekha', 'देखी': 'dekhi', 'देखे': 'dekhe', 'देखना': 'dekhna', 'देखकर': 'dekhkar',
  'सुन': 'sun', 'सुना': 'suna', 'सुनी': 'suni', 'सुने': 'sune', 'सुनना': 'sunna',
  'कह': 'kah', 'कहा': 'kaha', 'कहना': 'kahna', 'कहते': 'kahte',
  'बता': 'bata', 'बताया': 'bataya', 'बताए': 'bataye', 'बताओ': 'batao', 'बताना': 'batana',
  'बना': 'bana', 'बनाया': 'banaya', 'बनाने': 'banane',
  'लगा': 'laga', 'लगी': 'lagi', 'लगे': 'lage', 'लगाए': 'lagaye', 'लगाना': 'lagana', 'लगाने': 'lagane',
  'डर': 'dar', 'डरा': 'dara', 'डरते': 'darte', 'डरता': 'darta', 'डरती': 'darti', 'डरना': 'darna',
  'पता': 'pata', 'चल': 'chal', 'चला': 'chala', 'चली': 'chali', 'चले': 'chale', 'चलना': 'chalna',
  'बदल': 'badal', 'बदला': 'badla', 'बदली': 'badli', 'बदले': 'badle', 'बदलना': 'badalna',
  'मिल': 'mil', 'मिला': 'mila', 'मिली': 'mili', 'मिले': 'mile', 'मिलना': 'milna',
  'चाह': 'chaah', 'चाहा': 'chaha', 'चाहता': 'chahta', 'चाहती': 'chahti', 'चाहते': 'chahte', 'चाहिए': 'chahiye',
  'जीना': 'jeena', 'मरना': 'marna', 'रुक': 'ruk', 'रुका': 'ruka', 'रुकना': 'rukna', 'छू': 'chhoo', 'छुआ': 'chhua', 'छूना': 'chhoona',
  'दिल': 'dil', 'दिलों': 'dilon', 'प्यार': 'pyaar', 'इश्क': 'ishq', 'इश्क़': 'ishq', 'मोहब्बत': 'mohabbat', 'सनम': 'sanam',
  'ज़िंदगी': 'zindagi', 'जिंदगी': 'zindagi', 'जान': 'jaan', 'जाने': 'jaane', 'धड़कन': 'dhadkan', 'धड़कने': 'dhadkane',
  'सांस': 'saans', 'सांसें': 'saansein', 'आँख': 'aankh', 'आँखें': 'aankhein', 'आंखें': 'aankhein', 'आँखों': 'aankhon', 'आंखों': 'aankhon',
  'नज़र': 'nazar', 'नजर': 'nazar', 'नज़रों': 'nazron', 'निगाह': 'nigaah', 'निगाहें': 'nigahein', 'निगाहों': 'nigahon',
  'चेहरा': 'chehra', 'चेहरे': 'chehre', 'रुख': 'rukh', 'जुल्फ': 'zulf', 'जुल्फें': 'zulfein', 'ज़ुल्फ़ें': 'zulfein',
  'बात': 'baat', 'बातें': 'baatein', 'बातों': 'baaton', 'रात': 'raat', 'रातें': 'raatein', 'रातों': 'raaton',
  'दिन': 'din', 'शाम': 'shaam', 'सुबह': 'subah', 'सवेरा': 'savera', 'चाँद': 'chaand', 'चांदनी': 'chandni',
  'तारा': 'taara', 'तारे': 'taare', 'सितारे': 'sitaare', 'आसमां': 'aasmaan', 'आसमान': 'aasmaan',
  'जमीन': 'zameen', 'ज़मीन': 'zameen', 'हवा': 'hawa', 'हवाएं': 'hawayein', 'मौसम': 'mausam', 'बारिश': 'baarish', 'बादल': 'baadal',
  'गुल': 'gul', 'गुलाब': 'gulaab', 'खुशबू': 'khushboo', 'महक': 'mahak', 'सफर': 'safar', 'रास्ता': 'raasta', 'रास्ते': 'raaste',
  'मंजिल': 'manzil', 'मंज़िल': 'manzil', 'हमसफर': 'hamsafar', 'हमदम': 'hamdam', 'यार': 'yaar', 'यारा': 'yaara', 'दोस्त': 'dost', 'दोस्ती': 'dosti',
  'दुनिया': 'duniya', 'खुदा': 'khuda', 'रब्बा': 'rabba', 'मौली': 'maula', 'मौला': 'Maula', 'अल्लाह': 'Allah',
  'दुआ': 'dua', 'दुआएं': 'duayein', 'नसीब': 'naseeb', 'किस्मत': 'qismat', 'क़िस्मत': 'qismat', 'ख्वाब': 'khwaab', 'ख़्वाब': 'khwaab',
  'सपना': 'sapna', 'सपने': 'sapne', 'दीवाना': 'deewana', 'दीवानी': 'deewani', 'दीवाने': 'deewane',
  'मस्ताना': 'mastaana', 'परवाना': 'parwana', 'आशिक': 'aashiq', 'आशिक़': 'aashiq', 'आज़ाद': 'aazaad', 'आज़ाद': 'aazaad',
  'खास': 'khaas', 'ख़ास': 'khaas', 'मजबूर': 'majboor', 'बे': 'be', 'फ़िज़ूल': 'fizool', 'फिज़ूल': 'fizool', 'फिजूल': 'fizool',
  'बे-फ़िज़ूल': 'be-fizool', 'बेफ़िज़ूल': 'be-fizool', 'बेखुदी': 'bekhudi', 'बेवफा': 'bewafa', 'वफा': 'wafa',
  'दर्द': 'dard', 'तन्हा': 'tanha', 'तन्हाई': 'tanhai', 'आंसू': 'aansoo', 'रोना': 'rona', 'हंसना': 'hasna',
  'मुस्कान': 'muskaan', 'मुस्कुराना': 'muskurana', 'केसरिया': 'Kesariya', 'हुस्न': 'husn',
  'खाली': 'khaali', 'ख़ाली': 'khaali', 'तिजोरी': 'tijori', 'तिजोरियां': 'tijoriyan', 'तिजोरियाँ': 'tijoriyan',
  // Urdu
  'کل': 'kal', 'آج': 'aaj', 'سب': 'sab', 'تھا': 'tha', 'تھی': 'thi', 'تھے': 'the',
  'تو': 'toh', 'وہ': 'woh', 'یہ': 'yeh', 'بھی': 'bhi', 'ہی': 'hi', 'سے': 'se', 'میں': 'mein',
  'پہ': 'pe', 'پر': 'par', 'کو': 'ko', 'کا': 'ka', 'کی': 'ki', 'کے': 'ke', 'نے': 'ne',
  'نہ': 'na', 'نہیں': 'nahi', 'ہے': 'hai', 'ہیں': 'hain', 'ہوں': 'hoon', 'ہو': 'ho',
  'ہم': 'hum', 'تم': 'tum', 'تجھے': 'tujhe', 'اسے': 'use',
  'میرا': 'mera', 'مری': 'meri', 'میری': 'meri', 'میرے': 'mere',
  'تیرا': 'tera', 'تیری': 'teri', 'تیرے': 'tere',
  'دل': 'dil', 'پیار': 'pyaar', 'عشق': 'ishq', 'محبت': 'mohabbat', 'صنم': 'sanam', 'زندگی': 'zindagi',
  'آزاد': 'aazaad', 'خاص': 'khaas', 'مجبور': 'majboor', 'کیوں': 'kyun', 'فضول': 'fizool', 'بے': 'be',
  'جیسے': 'jaise', 'لگانے': 'lagane', 'لگانا': 'lagana', 'لگا': 'laga', 'لگی': 'lagi', 'لگے': 'lage',
  'ڈرتے': 'darte', 'ڈرتا': 'darta', 'ڈرتی': 'darti', 'ڈر': 'dar', 'پتا': 'pata',
  'چلا': 'chala', 'چلے': 'chale', 'چلی': 'chali', 'بدل': 'badal', 'بدلا': 'badla', 'بدلے': 'badle', 'بدلی': 'badli',
  'گئے': 'gaye', 'گئی': 'gayi', 'گیا': 'gaya', 'ہوئے': 'hue', 'ہوئی': 'hui', 'ہوا': 'hua',
  'لئے': 'liye', 'لیے': 'liye', 'قسمت': 'Qismat', 'چین': 'chain', 'جینا': 'jeena', 'لکھ': 'likh', 'دے': 'de',
  'ڈوبے': 'doobe', 'کبھی': 'kabhi', 'سفینہ': 'safeena', 'جنت': 'jannat', 'گوارا': 'gawara', 'مگر': 'magar',
  'ایسا': 'aisa', 'ایسی': 'aisi', 'ایسے': 'aise', 'دیکھا': 'dekha', 'خوبصورت': 'khoobsurat', 'کوئی': 'koi',
  'جسم': 'jism', 'نگاہوں': 'nigahon', 'نگاہ': 'nigaah', 'جادو': 'jaadu', 'سلام': 'salam',
  'نغمہ': 'naghma', 'خوشبو': 'khushboo', 'چاندنی': 'chandni', 'زلفیں': 'zulfein', 'پلکیں': 'palkein',
};

const INDEPENDENT_VOWELS: Record<string, string> = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo',
  ऋ: 'ri', ए: 'e', ऎ: 'e', ऐ: 'ai', ओ: 'o', ऒ: 'o', औ: 'au',
  अं: 'an', अः: 'ah', ऑ: 'o', ॲ: 'e', ॐ: 'om',
};

const MATRAS: Record<string, string> = {
  '\u093E': 'aa', '\u093F': 'i', '\u0940': 'ee', '\u0941': 'u',
  '\u0942': 'oo', '\u0943': 'ri', '\u0946': 'e', '\u0947': 'e', '\u0948': 'ai',
  '\u094A': 'o', '\u094B': 'o', '\u094C': 'au', '\u0949': 'o', '\u0945': 'e',
};

const CONSONANTS: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'ng',
  च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm',
  य: 'y', र: 'r', ल: 'l', ळ: 'l', व: 'v',
  श: 'sh', ष: 'sh', स: 's', ह: 'h',
  'क़': 'q', 'ख़': 'kh', 'ग़': 'gh', 'ज़': 'z', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f',
  '\u0958': 'q', '\u0959': 'kh', '\u095A': 'gh', '\u095B': 'z', '\u095C': 'r', '\u095D': 'rh', '\u095E': 'f',
};

const NUKTA_CONSONANTS: Record<string, string> = {
  क: 'q', ख: 'kh', ग: 'gh', ज: 'z', ड: 'r', ढ: 'rh', फ: 'f',
};

const VIRAMA = '\u094D';
const ANUSVARA = '\u0902';
const CHANDRABINDU = '\u0901';
const NUKTA = '\u093C';
const VISARGA = '\u0903';

type Aksara =
  | { type: 'vowel'; text: string }
  | { type: 'consonant'; cluster: string; hasMatra: boolean; matraText: string; isHalant: boolean; isNasal: boolean }
  | { type: 'other'; text: string };

/** Transliterate Devanagari into conversational Hinglish using Choudhury schwa deletion. */
function transliterateDevanagariWord(rawWord: string, deleteFinalSchwa = true): string {
  if (deleteFinalSchwa) {
    if (LEXICON[rawWord]) return LEXICON[rawWord];
    const cleanLookup = rawWord.normalize('NFC');
    if (LEXICON[cleanLookup]) return LEXICON[cleanLookup];
  }
  const clean = rawWord.normalize('NFC');

  const aksaras: Aksara[] = [];
  let i = 0;
  while (i < clean.length) {
    const ch = clean[i];
    if (INDEPENDENT_VOWELS[ch]) {
      let v = INDEPENDENT_VOWELS[ch];
      i++;
      if (i < clean.length && (clean[i] === ANUSVARA || clean[i] === CHANDRABINDU)) {
        v += 'n';
        i++;
      }
      if (i < clean.length && clean[i] === VISARGA) {
        v += 'h';
        i++;
      }
      aksaras.push({ type: 'vowel', text: v });
    } else if (CONSONANTS[ch]) {
      let cluster = '';
      let hasMatra = false;
      let matraText = '';
      let isHalant = false;
      let isNasal = false;

      while (i < clean.length) {
        const c = clean[i];
        if (CONSONANTS[c]) {
          let sound = CONSONANTS[c];
          if (i + 1 < clean.length && clean[i + 1] === NUKTA) {
            sound = NUKTA_CONSONANTS[c] || CONSONANTS[c];
            i++;
          }
          if (i + 1 < clean.length && clean[i + 1] === VIRAMA && i + 2 < clean.length && CONSONANTS[clean[i + 2]]) {
            cluster += sound;
            i += 2;
          } else {
            cluster += sound;
            i++;
            break;
          }
        } else {
          break;
        }
      }

      if (i < clean.length && clean[i] === NUKTA) i++;
      if (i < clean.length && MATRAS[clean[i]]) {
        hasMatra = true;
        matraText = MATRAS[clean[i]];
        i++;
      } else if (i < clean.length && clean[i] === VIRAMA) {
        isHalant = true;
        i++;
      }
      if (i < clean.length && (clean[i] === ANUSVARA || clean[i] === CHANDRABINDU)) {
        isNasal = true;
        i++;
      }
      if (i < clean.length && clean[i] === VISARGA) {
        matraText = (hasMatra ? matraText : 'a') + 'h';
        hasMatra = true;
        i++;
      }
      aksaras.push({ type: 'consonant', cluster, hasMatra, matraText, isHalant, isNasal });
    } else if (ch === VISARGA) {
      aksaras.push({ type: 'other', text: 'h' });
      i++;
    } else if (ch === NUKTA || ch === VIRAMA || /\p{M}/u.test(ch)) {
      i++;
    } else {
      aksaras.push({ type: 'other', text: ch });
      i++;
    }
  }

  const numSyllables = aksaras.filter(a => a.type === 'consonant' || a.type === 'vowel').length;
  let syllableIndex = 0;
  let result = '';

  for (let idx = 0; idx < aksaras.length; idx++) {
    const a = aksaras[idx];
    if (a.type === 'other') {
      result += a.text;
      continue;
    }
    if (a.type === 'vowel') {
      result += a.text;
      syllableIndex++;
      continue;
    }
    let vowel = 'a';
    if (a.isHalant) {
      vowel = '';
    } else if (a.hasMatra) {
      vowel = a.matraText;
    } else {
      const isLast = syllableIndex === numSyllables - 1;
      if (isLast) {
        vowel = deleteFinalSchwa && numSyllables > 1 ? '' : 'a';
      } else if (deleteFinalSchwa) {
        const nextAksara = aksaras.slice(idx + 1).find(x => x.type === 'consonant' || x.type === 'vowel');
        const prevAksara = aksaras.slice(0, idx).reverse().find(x => x.type === 'consonant' || x.type === 'vowel');
        if (nextAksara && prevAksara) {
          const nextIsSuffix =
            nextAksara.type === 'consonant' &&
            (nextAksara.hasMatra || ['n', 't', 'r', 'k', 'l', 'm'].includes(nextAksara.cluster));
          if (
            nextIsSuffix &&
            (prevAksara.type === 'vowel' || (prevAksara.type === 'consonant' && prevAksara.hasMatra) || numSyllables >= 3)
          ) {
            if (idx === 1 && numSyllables >= 3) vowel = '';
            else if (idx === aksaras.length - 2 && nextAksara.type === 'consonant' && nextAksara.hasMatra) vowel = '';
          }
        }
      }
    }
    let syl = a.cluster + vowel;
    if (a.isNasal) {
      if (vowel === 'ee') syl = a.cluster + 'i';
      if (!deleteFinalSchwa) {
        const nextCons = aksaras.slice(idx + 1).find(x => x.type === 'consonant');
        const nextStart = nextCons?.type === 'consonant' ? nextCons.cluster : '';
        syl += !nextStart || /^[pbm]/.test(nextStart) ? 'm' : 'n';
      } else {
        syl += 'n';
      }
    }
    result += syl;
    syllableIndex++;
  }

  return result.replace(/\p{M}/gu, '');
}

const URDU_LETTERS: Record<string, string> = {
  'ا': 'a', 'آ': 'aa', 'ب': 'b', 'پ': 'p', 'ت': 't', 'ٹ': 't', 'ث': 's',
  'ج': 'j', 'چ': 'ch', 'ح': 'h', 'خ': 'kh', 'د': 'd', 'ڈ': 'd', 'ذ': 'z',
  'ر': 'r', 'ڑ': 'r', 'ز': 'z', 'ژ': 'zh', 'س': 's', 'ش': 'sh', 'ص': 's',
  'ض': 'z', 'ط': 't', 'ظ': 'z', 'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'q',
  'ک': 'k', 'گ': 'g', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ں': 'n', 'و': 'o',
  'ہ': 'h', 'ھ': 'h', 'ء': '', 'ی': 'i', 'ے': 'e', 'ئ': 'e',
};

const URDU_PUNCTUATION: Record<string, string> = {
  '،': ',', '؟': '?', '؛': ';', '۔': '.',
};

function transliterateUrduWord(word: string): string {
  const hasIzafat = /[\u0650]/.test(word);
  const clean = word.replace(/[\u0640\u064B-\u065F\u0670]/g, '');
  if (LEXICON[clean]) return LEXICON[clean] + (hasIzafat ? '-e' : '');
  if (clean.startsWith('بے') && clean.length > 2) return 'be-' + transliterateUrduWord(clean.slice(2));
  let res = '';
  const isVowel = (c: string) => ['ا', 'آ', 'و', 'ی', 'ے', 'ئ'].includes(c);
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    res += URDU_LETTERS[ch] !== undefined ? URDU_LETTERS[ch] : ch;
    const nextCh = clean[i + 1];
    if (nextCh && !isVowel(ch) && !isVowel(nextCh) && i === 0 && clean.length <= 4) res += 'a';
  }
  if (hasIzafat) res += '-e';
  return res;
}

function gurmukhiToDevanagari(text: string): string {
  const map: Record<string, string> = {
    '\u0A01': '\u0902', '\u0A02': '\u0902', '\u0A03': '\u0903', '\u0A33': '\u0933',
    '\u0A36': '\u0936', '\u0A3C': '\u093C', '\u0A51': '', '\u0A59': '\u0959',
    '\u0A5A': '\u095A', '\u0A5B': '\u095B', '\u0A5C': '\u095C', '\u0A5E': '\u095E',
    '\u0A70': '\u0902', '\u0A71': '', '\u0A72': '', '\u0A73': '', '\u0A74': 'एक ओंकार', '\u0A75': '\u094D\u092F',
  };
  const expanded = text.replace(/\u0A71([\u0A15-\u0A39\u0A59-\u0A5E])/gu, (_m, c) => c + '\u0A4D' + c);
  return expanded.replace(/[\u0A01-\u0A75]/gu, ch => {
    if (map[ch] !== undefined) return map[ch];
    const code = ch.charCodeAt(0);
    if (code >= 0x0A05 && code <= 0x0A4D) return String.fromCharCode(code - 0x0100);
    return ch;
  });
}

function gujaratiToDevanagari(text: string): string {
  return text.replace(/[\u0A81-\u0AF1]/g, ch => {
    const code = ch.charCodeAt(0);
    if (code === 0x0AD0) return '\u0950';
    return String.fromCharCode(code - 0x0180);
  });
}

function indicOffsetToDevanagari(text: string, minCode: number, maxCode: number, offset: number, extra?: Record<string, string>): string {
  let out = '';
  for (const ch of text) {
    if (extra && extra[ch] !== undefined) {
      out += extra[ch];
      continue;
    }
    const code = ch.charCodeAt(0);
    if (code >= minCode && code <= maxCode) out += String.fromCharCode(code - offset);
    else out += ch;
  }
  return out;
}

const BENGALI_EXTRA: Record<string, string> = {
  '\u0981': '\u0901', '\u0982': '\u0919\u094D', '\u0983': '\u0903',
  '\u09DC': '\u095C', '\u09DD': '\u095D', '\u09DF': '\u092F',
  '\u09CE': '\u0924\u094D', '\u09F0': '\u0930', '\u09F1': '\u0935',
};

// Tamil (U+0B80..U+0BFF) -> Conversational Tanglish
const TA_VOWELS: Record<string, string> = {
  'அ': 'a', 'ஆ': 'aa', 'இ': 'i', 'ஈ': 'ee', 'உ': 'u', 'ஊ': 'oo',
  'எ': 'e', 'ஏ': 'e', 'ஐ': 'ai', 'ஒ': 'o', 'ஓ': 'o', 'ஔ': 'au',
};
const TA_CONS: Record<string, string> = {
  'க': 'k', 'ங': 'ng', 'ச': 'ch', 'ஞ': 'nj', 'ட': 't', 'ண': 'n',
  'த': 'th', 'ந': 'n', 'ப': 'p', 'ம': 'm', 'ய': 'y', 'ர': 'r',
  'ல': 'l', 'வ': 'v', 'ழ': 'zh', 'ள': 'l', 'ற': 'r', 'ன': 'n',
  'ஜ': 'j', 'ஷ': 'sh', 'ஸ': 's', 'ஹ': 'h', 'ஶ': 'sh',
};
const TA_MATRAS: Record<string, string> = {
  '\u0BBE': 'aa', '\u0BBF': 'i', '\u0BC0': 'ee', '\u0BC1': 'u', '\u0BC2': 'oo',
  '\u0BC6': 'e', '\u0BC7': 'e', '\u0BC8': 'ai', '\u0BCA': 'o', '\u0BCB': 'o',
  '\u0BCC': 'au', '\u0BD7': 'au',
};
const TA_PULLI = '\u0BCD';
const TA_VOICED: Record<string, string> = { 'க': 'g', 'ட': 'd', 'த': 'dh', 'ச': 's', 'ப': 'b' };

function transliterateTamilWord(raw: string): string {
  const s = raw.normalize('NFC');
  const chars = Array.from(s);
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (TA_VOWELS[ch]) {
      out += TA_VOWELS[ch];
      continue;
    }
    if (ch === '\u0B83') { // ஃ aytham
      out += 'k';
      continue;
    }
    if (ch === '\u0B82') { // ஂ anusvara
      out += 'm';
      continue;
    }
    if (TA_CONS[ch]) {
      // Special Tamil conjuncts
      if (ch === 'க' && chars[i + 1] === TA_PULLI && chars[i + 2] === 'ஷ') {
        const nextM = chars[i + 3];
        if (nextM === TA_PULLI) { out += 'ksh'; i += 3; }
        else if (TA_MATRAS[nextM]) { out += 'ksh' + TA_MATRAS[nextM]; i += 3; }
        else { out += 'ksha'; i += 2; }
        continue;
      }
      if ((ch === 'ன' || ch === 'ந') && chars[i + 1] === TA_PULLI && chars[i + 2] === 'ற') {
        const nextM = chars[i + 3];
        if (nextM === TA_PULLI) { out += 'ndr'; i += 3; }
        else if (TA_MATRAS[nextM]) { out += 'ndr' + TA_MATRAS[nextM]; i += 3; }
        else { out += 'ndra'; i += 2; }
        continue;
      }

      const isPulli = chars[i + 1] === TA_PULLI;
      const matra = TA_MATRAS[chars[i + 1]] ?? '';
      const hasMatra = matra.length > 0;
      const prev = i > 0 ? chars[i - 1] : '';
      const prevWasPulli = i >= 2 && chars[i - 1] === TA_PULLI;
      const prevCons = prevWasPulli ? chars[i - 2] : '';

      let sound = TA_CONS[ch];
      if (isPulli) {
        if (ch === 'ச' && chars[i + 2] === 'ச') sound = 'c';
        else if (ch === 'ச') sound = 's';
        else if (ch === 'ற' && chars[i + 2] === 'ற') sound = 't';
        else if (ch === 'ங' && chars[i + 2] === 'க') sound = 'n';
        else if (ch === 'ஞ' && chars[i + 2] === 'ச') sound = 'n';
      } else if (i === 0) {
        if (ch === 'ச') sound = 's';
      } else if (prevWasPulli) {
        if (prevCons === ch) {
          if (ch === 'ற') sound = 'r';
        } else if (prevCons === 'ங' && ch === 'க') {
          sound = 'g';
        } else if (prevCons === 'ஞ' && ch === 'ச') {
          sound = 'j';
        } else if ((prevCons === 'ண' || prevCons === 'ன') && ch === 'ட') {
          sound = 'd';
        } else if (prevCons === 'ந' && ch === 'த') {
          sound = 'dh';
        } else if ((prevCons === 'ம' || prevCons === 'ன' || prevCons === 'ண') && ch === 'ப') {
          sound = 'b';
        } else if (ch === 'ச') {
          sound = 's';
        }
      } else if (prev && TA_VOICED[ch]) {
        // Intervocalic softening in natural Tamil speech
        sound = TA_VOICED[ch];
      }

      if (isPulli) {
        out += sound;
        i++;
      } else if (hasMatra) {
        out += sound + matra;
        i++;
      } else {
        out += sound + 'a';
      }
      continue;
    }
    if (!TA_MATRAS[ch] && ch !== TA_PULLI && !/\p{M}/u.test(ch)) {
      out += ch;
    }
  }
  return out;
}

// Malayalam (U+0D00..U+0D7F) -> Conversational Manglish
const ML_VOWELS: Record<string, string> = {
  'അ': 'a', 'ആ': 'aa', 'ഇ': 'i', 'ഈ': 'ee', 'ഉ': 'u', 'ഊ': 'oo',
  'ഋ': 'ri', 'ഌ': 'lri', 'എ': 'e', 'ഏ': 'e', 'ഐ': 'ai', 'ഒ': 'o', 'ഓ': 'o', 'ഔ': 'au',
};
const ML_CONS: Record<string, string> = {
  'ക': 'k', 'ഖ': 'kh', 'ഗ': 'g', 'ഘ': 'gh', 'ങ': 'ng',
  'ച': 'ch', 'ഛ': 'chh', 'ജ': 'j', 'ഝ': 'jh', 'ഞ': 'nj',
  'ട': 't', 'ഠ': 'th', 'ഡ': 'd', 'ഢ': 'dh', 'ണ': 'n',
  'ത': 'th', 'ഥ': 'th', 'ദ': 'd', 'ധ': 'dh', 'ന': 'n', 'ഩ': 'n',
  'പ': 'p', 'ഫ': 'ph', 'ബ': 'b', 'ഭ': 'bh', 'മ': 'm',
  'യ': 'y', 'ര': 'r', 'റ': 'r', 'ല': 'l', 'ള': 'l', 'ഴ': 'zh', 'വ': 'v',
  'ശ': 'sh', 'ഷ': 'sh', 'സ': 's', 'ഹ': 'h',
};
const ML_MATRAS: Record<string, string> = {
  '\u0D3E': 'aa', '\u0D3F': 'i', '\u0D40': 'ee', '\u0D41': 'u', '\u0D42': 'oo', '\u0D43': 'ri',
  '\u0D46': 'e', '\u0D47': 'e', '\u0D48': 'ai', '\u0D4A': 'o', '\u0D4B': 'o', '\u0D4C': 'au', '\u0D57': 'au',
};
const ML_CHILLU: Record<string, string> = {
  '\u0D7A': 'n', '\u0D7B': 'n', '\u0D7C': 'r', '\u0D7D': 'l', '\u0D7E': 'l', '\u0D7F': 'k',
};
const ML_VIRAMA = '\u0D4D';

function transliterateMalayalamWord(raw: string): string {
  const s = raw.normalize('NFC');
  const chars = Array.from(s);
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ML_CHILLU[ch]) {
      out += ML_CHILLU[ch];
      continue;
    }
    if (ML_VOWELS[ch]) {
      out += ML_VOWELS[ch];
      continue;
    }
    if (ch === '\u0D02') { // ം anusvara
      const next = chars[i + 1] || '';
      out += ['ക', 'ഖ', 'ഗ', 'ഘ', 'ച', 'ജ', 'ട', 'ഡ', 'ത', 'ദ'].includes(next) ? 'n' : 'm';
      continue;
    }
    if (ch === '\u0D03') { // ഃ visarga
      out += 'h';
      continue;
    }
    if (ML_CONS[ch]) {
      // ന്റ -> nt (ente, ninte), റ്റ -> tt (kaatte)
      if ((ch === 'ന' || ch === 'ഩ') && chars[i + 1] === ML_VIRAMA && chars[i + 2] === 'റ') {
        const after = chars[i + 3];
        if (after === ML_VIRAMA) { out += 'nt'; i += 3; }
        else if (ML_MATRAS[after]) { out += 'nt' + ML_MATRAS[after]; i += 3; }
        else { out += 'nta'; i += 2; }
        continue;
      }
      if (ch === 'റ' && chars[i + 1] === ML_VIRAMA && chars[i + 2] === 'റ') {
        const after = chars[i + 3];
        if (after === ML_VIRAMA) { out += 'tt'; i += 3; }
        else if (ML_MATRAS[after]) { out += 'tt' + ML_MATRAS[after]; i += 3; }
        else { out += 'tta'; i += 2; }
        continue;
      }

      const isVirama = chars[i + 1] === ML_VIRAMA;
      const matra = ML_MATRAS[chars[i + 1]] ?? '';
      const prevWasVirama = i >= 2 && chars[i - 1] === ML_VIRAMA;
      const prevCons = prevWasVirama ? chars[i - 2] : '';

      let sound = ML_CONS[ch];
      if (prevWasVirama) {
        if (prevCons === 'ങ' && ch === 'ങ') sound = ''; // ങ്ങ -> ng
        else if (prevCons === 'ഞ' && ch === 'ച') sound = 'j'; // ഞ്ച -> nj
        else if (prevCons === 'ണ' && ch === 'ട') sound = 'd'; // ണ്ട -> nd
        else if (prevCons === 'ന' && ch === 'ത') sound = 'dh'; // ന്ത -> ndh
        else if (prevCons === 'മ' && ch === 'പ') sound = 'b'; // മ്പ -> mb
      } else if (ch === 'ങ' && isVirama && chars[i + 2] === 'ങ') {
        sound = 'ng';
      } else if (ch === 'ഞ' && isVirama && chars[i + 2] === 'ച') {
        sound = 'n';
      } else if (ch === 'ണ' && isVirama && chars[i + 2] === 'ട') {
        sound = 'n';
      } else if (ch === 'ന' && isVirama && chars[i + 2] === 'ത') {
        sound = 'n';
      }

      if (isVirama) {
        // Ignore zero-width joiner right after virama (used in older Unicode chillu encodings)
        if (chars[i + 2] === '\u200D') {
          out += sound;
          i += 2;
        } else {
          out += sound;
          i++;
        }
      } else if (matra) {
        out += sound + matra;
        i++;
      } else {
        out += sound + 'a';
      }
      continue;
    }
    if (!ML_MATRAS[ch] && ch !== ML_VIRAMA && !/\p{M}/u.test(ch) && ch !== '\u200D' && ch !== '\u200C') {
      out += ch;
    }
  }
  return out;
}

const KANA_MAP: Record<string, string> = {
  きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo', しゃ: 'sha', しゅ: 'shu', しょ: 'sho',
  ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho', にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo',
  ひゃ: 'hya', ひゅ: 'hyu', ひょ: 'hyo', みゃ: 'mya', みゅ: 'myu', みょ: 'myo',
  りゃ: 'rya', りゅ: 'ryu', りょ: 'ryo', ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
  じゃ: 'ja', じゅ: 'ju', じょ: 'jo', びゃ: 'bya', びゅ: 'byu', びょ: 'byo',
  ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo',
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', を: 'wo', ん: 'n',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o',
};

function katakanaToHiragana(s: string): string {
  return s.replace(/[\u30A1-\u30F6]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

function transliterateKanaWord(word: string): string {
  const hira = katakanaToHiragana(word);
  let out = '';
  for (let i = 0; i < hira.length; i++) {
    const ch = hira[i];
    if (ch === 'っ' || ch === 'ッ') {
      const next = KANA_MAP[hira.slice(i + 1, i + 3)] || KANA_MAP[hira[i + 1]] || '';
      if (next && /[a-z]/i.test(next[0])) out += next[0];
      continue;
    }
    if (ch === 'ー') {
      const last = out[out.length - 1];
      if (last && /[aeiou]/.test(last)) out += last;
      continue;
    }
    const dig = KANA_MAP[hira.slice(i, i + 2)];
    if (dig) {
      out += dig;
      i++;
    } else if (KANA_MAP[ch]) {
      out += KANA_MAP[ch];
    } else {
      out += ch;
    }
  }
  return out;
}

const NON_LATIN_REGEX = /[\u0600-\u06FF\u0750-\u077F\u0900-\u0DFF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/;
const TRANSLITERATE_SCRIPT_REGEX = /[\u0900-\u0DFF\u0600-\u06FF\u3040-\u30FF]/;

export function hasNonLatin(text: string): boolean {
  return TRANSLITERATE_SCRIPT_REGEX.test(text);
}

export function canTransliterateLyrics(lines: KineticLine[]): boolean {
  return lines.some(l => TRANSLITERATE_SCRIPT_REGEX.test(l.text) || l.words.some(w => TRANSLITERATE_SCRIPT_REGEX.test(w.text)));
}

export function transliterateWord(token: string): string {
  if (token.includes('-')) return token.split('-').map(transliterateWord).join('-');
  const match = token.match(/^([^\p{L}\p{M}]*)([\p{L}\p{M}]+)([^\p{L}\p{M}]*)$/u);
  if (!match) return token;

  const [, rawLeading, word, rawTrailing] = match;
  const leading = rawLeading.replace(/[،؟؛۔]/g, p => URDU_PUNCTUATION[p] || p);
  const trailing = rawTrailing.replace(/[،؟؛۔]/g, p => URDU_PUNCTUATION[p] || p);
  let converted = word;

  if (/[\u0900-\u097F]/.test(word)) {
    converted = transliterateDevanagariWord(word);
  } else if (/[\u0980-\u09FF]/.test(word)) {
    converted = transliterateDevanagariWord(indicOffsetToDevanagari(word, 0x0981, 0x09D7, 0x0080, BENGALI_EXTRA));
  } else if (/[\u0A00-\u0A7F]/.test(word)) {
    converted = transliterateDevanagariWord(gurmukhiToDevanagari(word));
  } else if (/[\u0A80-\u0AFF]/.test(word)) {
    converted = transliterateDevanagariWord(gujaratiToDevanagari(word));
  } else if (/[\u0B00-\u0B7F]/.test(word)) {
    converted = transliterateDevanagariWord(indicOffsetToDevanagari(word, 0x0B01, 0x0B4D, 0x0200));
  } else if (/[\u0B80-\u0BFF]/.test(word)) {
    converted = transliterateTamilWord(word);
  } else if (/[\u0C00-\u0C7F]/.test(word)) {
    converted = transliterateDevanagariWord(indicOffsetToDevanagari(word, 0x0C01, 0x0C4D, 0x0300), false);
  } else if (/[\u0C80-\u0CFF]/.test(word)) {
    converted = transliterateDevanagariWord(indicOffsetToDevanagari(word, 0x0C81, 0x0CCD, 0x0380), false);
  } else if (/[\u0D00-\u0D7F]/.test(word)) {
    converted = transliterateMalayalamWord(word);
  } else if (/[\u0600-\u06FF]/.test(word)) {
    converted = transliterateUrduWord(word);
  } else if (/[\u3040-\u30FF]/.test(word)) {
    converted = transliterateKanaWord(word);
  }

  return leading + converted.replace(/\p{M}/gu, '') + trailing;
}

export function transliterateText(text: string): string {
  if (!hasNonLatin(text)) return text;
  const cleanPunct = text.replace(/[،؟؛۔]/g, p => URDU_PUNCTUATION[p] || p);
  const result = cleanPunct.replace(/[\p{L}\p{M}-]+|[^\p{L}\p{M}\s-]+|\s+/gu, token => {
    if (/^\s+$/.test(token) || /^[^\p{L}\p{M}]+$/u.test(token)) return token;
    return transliterateWord(token);
  });
  return result.replace(/\p{M}/gu, '');
}

/** Transliterates a KineticLine into conversational Hinglish/Roman script, preserving 100% of timestamps. */
export function transliterateLine(line: KineticLine): KineticLine {
  if (!hasNonLatin(line.text) && !line.words.some(w => hasNonLatin(w.text))) {
    return line;
  }
  const words: KineticWordItem[] = line.words.map(w => ({
    ...w,
    text: transliterateWord(w.text),
  }));
  const convertedText = transliterateText(line.text);
  return {
    ...line,
    text: convertedText,
    words,
    lang: !NON_LATIN_REGEX.test(convertedText) ? 'en' : line.lang,
    sub: line.sub ? transliterateText(line.sub) : undefined,
  };
}
