import {
  calculateFoodMacros,
  FoodItem,
  ServingUnit,
  INDIAN_FOODS_DB,
  MacroTotals,
} from './nutritionCalculator';
import { CustomReminder } from './customReminderHelpers';
import { WEEKDAYS, WeekdayKey } from './weeklySchedule';

export type VoiceTabTarget = 'WORKOUT' | 'NUTRITION' | 'PLAN' | 'HISTORY';

export type ParsedVoiceIntent =
  | {
      kind: 'add_reminder';
      reminder: Omit<CustomReminder, 'id' | 'createdAt'>;
      summary: string;
    }
  | {
      kind: 'log_food';
      items: Array<{
        food: FoodItem;
        quantity: number;
        unit: ServingUnit;
        totals: MacroTotals;
      }>;
      directMacros?: { calories: number; protein: number; carbs?: number; fat?: number; label: string };
      summary: string;
    }
  | {
      kind: 'log_set';
      weight?: number;
      reps?: number;
      exerciseHint?: string;
      complete?: boolean;
      summary: string;
    }
  | {
      kind: 'complete_set';
      rir?: number;
      summary: string;
    }
  | {
      kind: 'set_rir';
      rir: number;
      summary: string;
    }
  | {
      kind: 'rest_timer';
      action: 'skip' | 'pause' | 'add_time';
      seconds?: number;
      summary: string;
    }
  | {
      kind: 'log_weight';
      weightKg: number;
      summary: string;
    }
  | {
      kind: 'mark_rest_day';
      summary: string;
    }
  | {
      kind: 'start_workout';
      routineHint?: string;
      useSuggested: boolean;
      summary: string;
    }
  | {
      kind: 'ask_next_workout';
      summary: string;
    }
  | {
      kind: 'navigate';
      screen: VoiceTabTarget | 'CHARTS' | 'SETTINGS' | 'WEIGHT_LOG';
      summary: string;
    }
  | {
      kind: 'unknown';
      rawText: string;
      summary: string;
    };

const NUMBER_WORDS: Record<string, string> = {
  a: '1',
  an: '1',
  one: '1',
  half: '0.5',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
  eleven: '11',
  twelve: '12',
  fifteen: '15',
  twenty: '20',
  thirty: '30',
  forty: '40',
  fifty: '50',
  hundred: '100',
};

export const normalizeSpokenText = (raw: string): string => {
  let s = (raw || '')
    .toLowerCase()
    .replace(/p\.m\.?/g, 'pm')
    .replace(/a\.m\.?/g, 'am')
    .replace(/[’']/g, "'")
    .trim();

  // Replace standalone small number words cleanly
  s = s
    .split(/\s+/)
    .map((tok) => {
      const clean = tok.replace(/[.,!?]/g, '');
      return NUMBER_WORDS[clean] ?? tok;
    })
    .join(' ');

  return s.replace(/\s+/g, ' ').trim();
};

const WAKE_PHRASES = [
  'hey execution',
  'okay execution',
  'ok execution',
  'hey coach',
  'okay coach',
  'ok coach',
  'execution',
  'coach',
];

export const containsWakePhrase = (raw: string): boolean => {
  const norm = normalizeSpokenText(raw);
  return WAKE_PHRASES.some((w) =>
    new RegExp(`(?:^|\\s)${w}(?:[\\s,:-]|$)`).test(norm)
  );
};

export const stripWakePhrase = (raw: string): string => {
  let s = normalizeSpokenText(raw);
  for (const w of WAKE_PHRASES) {
    const rx = new RegExp(`^${w}(?:[\\s,:-]+|$)`);
    if (rx.test(s)) {
      s = s.replace(rx, '').trim();
      break;
    }
  }
  return s;
};

const parseWeekdaysFromText = (text: string): WeekdayKey[] => {
  const found: WeekdayKey[] = [];
  for (const day of WEEKDAYS) {
    const short = day.key.slice(0, 3);
    if (new RegExp(`\\b(${day.key}|${short})\\b`, 'i').test(text)) {
      found.push(day.key);
    }
  }
  return found;
};

const parseClockTime = (
  text: string,
  nowMs: number
): { hour: number; minute: number; repeatType?: CustomReminder['repeatType']; fireAtMs?: number; cleaned: string } | null => {
  let working = text;

  // Relative duration: "in 20 minutes", "in 2 hours"
  const relMin = working.match(/\bin\s+(\d+(?:\.\d+)?)\s*(min|mins|minute|minutes)\b/);
  if (relMin) {
    const mins = Math.max(1, Math.round(parseFloat(relMin[1])));
    const target = new Date(nowMs + mins * 60000);
    working = working.replace(relMin[0], ' ');
    return {
      hour: target.getHours(),
      minute: target.getMinutes(),
      repeatType: 'once',
      fireAtMs: target.getTime(),
      cleaned: working.replace(/\s+/g, ' ').trim(),
    };
  }

  const relHr = working.match(/\bin\s+(\d+(?:\.\d+)?)\s*(hr|hrs|hour|hours)\b/);
  if (relHr) {
    const mins = Math.max(1, Math.round(parseFloat(relHr[1]) * 60));
    const target = new Date(nowMs + mins * 60000);
    working = working.replace(relHr[0], ' ');
    return {
      hour: target.getHours(),
      minute: target.getMinutes(),
      repeatType: 'once',
      fireAtMs: target.getTime(),
      cleaned: working.replace(/\s+/g, ' ').trim(),
    };
  }

  // Absolute clock time: "at 9 pm", "8:30 am", "at 21:00"
  const clockMatch = working.match(/(?:\bat\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/);
  if (clockMatch) {
    const rawH = parseInt(clockMatch[1], 10);
    const rawM = clockMatch[2] ? parseInt(clockMatch[2], 10) : 0;
    const meridiem = clockMatch[3];
    if ((meridiem || clockMatch[2] || /\bat\s+\d/.test(working)) && rawH >= 0 && rawH <= 23 && rawM >= 0 && rawM <= 59) {
      let hour = rawH;
      if (meridiem === 'pm' && hour < 12) hour += 12;
      if (meridiem === 'am' && hour === 12) hour = 0;
      working = working.replace(clockMatch[0], ' ');
      return {
        hour,
        minute: rawM,
        cleaned: working.replace(/\s+/g, ' ').trim(),
      };
    }
  }

  return null;
};

const FOOD_ALIASES: Record<string, string> = {
  egg: 'whole egg',
  eggs: 'whole egg',
  'boiled egg': 'whole egg',
  'boiled eggs': 'whole egg',
  'whole egg': 'whole egg',
  'whole eggs': 'whole egg',
  'egg white': 'egg white',
  'egg whites': 'egg white',
  roti: 'roti / chapati',
  rotis: 'roti / chapati',
  chapati: 'roti / chapati',
  chapatis: 'roti / chapati',
  whey: 'whey protein powder',
  'whey scoop': 'whey protein powder',
  'whey protein': 'whey protein powder',
  'protein shake': 'whey protein powder',
  chicken: 'chicken breast (cooked / grilled)',
  'chicken breast': 'chicken breast (cooked / grilled)',
  paneer: 'paneer (full-fat / regular)',
  soya: 'soya chunks (boiled / hydrated)',
  'soya chunks': 'soya chunks (boiled / hydrated)',
  milk: 'milk (toned)',
  dahi: 'curd / dahi (whole milk)',
  curd: 'curd / dahi (whole milk)',
  yogurt: 'curd / dahi (whole milk)',
  rice: 'white rice (cooked)',
  dal: 'dal (cooked, standard)',
  rajma: 'rajma / kidney beans (cooked)',
  chana: 'chana / chickpeas (boiled / cooked)',
  bananas: 'banana (medium)',
  banana: 'banana (medium)',
  apple: 'apple (medium)',
  almonds: 'almonds',
  oats: 'rolled oats (dry)',
  poha: 'poha (cooked)',
  upma: 'upma (sooji, cooked)',
};

const cleanFoodText = (s: string): string =>
  (s || '')
    .toLowerCase()
    .replace(/[^\w\s/()-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const findBestFoodMatch = (query: string, catalog: FoodItem[]): FoodItem | null => {
  const rawClean = cleanFoodText(query);
  const stripped = rawClean
    .replace(/\b(of|a|an|some|the|boiled|cooked)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const aliased = FOOD_ALIASES[rawClean] || FOOD_ALIASES[stripped] || stripped;
  if (!aliased) return null;

  const exact = catalog.find((f) => cleanFoodText(f.name) === aliased);
  if (exact) return exact;

  // Try normalized partial match (prioritizing shorter/closer matches, preferring regular/cooked staples)
  const candidates = catalog
    .filter((f) => {
      const fn = cleanFoodText(f.name);
      return fn.includes(aliased) || aliased.includes(fn);
    })
    .sort((a, b) => a.name.length - b.name.length);
  if (candidates.length > 0) return candidates[0];

  // Keyword match
  const tokens = aliased.split(/[\s/()-]+/).filter((t) => t.length >= 3);
  if (tokens.length > 0) {
    const tokenMatch = catalog.find((f) => {
      const fn = cleanFoodText(f.name);
      return tokens.every((t) => fn.includes(t));
    });
    if (tokenMatch) return tokenMatch;
  }

  return null;
};

const parseFoodClause = (
  clause: string,
  catalog: FoodItem[]
): { food: FoodItem; quantity: number; unit: ServingUnit; totals: MacroTotals } | null => {
  let working = clause.trim();
  if (!working) return null;

  let quantity = 1;
  let explicitUnit: ServingUnit | undefined;

  const qtyMatch = working.match(
    /^(\d+(?:\.\d+)?)\s*(grams|gram|gm|g|ml|scoops|scoop|pieces|piece|pcs|bowls|bowl|katori|servings|serving)?\s*(?:of\s+)?(.+)$/i
  );
  if (qtyMatch) {
    quantity = parseFloat(qtyMatch[1]);
    const uRaw = (qtyMatch[2] || '').toLowerCase();
    working = qtyMatch[3].trim();
    if (uRaw === 'g' || uRaw === 'gm' || uRaw === 'gram' || uRaw === 'grams') explicitUnit = 'g';
    else if (uRaw === 'ml') explicitUnit = 'ml';
    else if (uRaw.startsWith('scoop')) explicitUnit = 'scoop';
    else if (uRaw.startsWith('piece') || uRaw === 'pcs') explicitUnit = 'piece';
    else if (uRaw.startsWith('bowl') || uRaw === 'katori' || uRaw.startsWith('serving')) explicitUnit = 'serving';
  }

  const food = findBestFoodMatch(working, catalog);
  if (!food) return null;

  let finalUnit: ServingUnit = explicitUnit ?? food.servingUnit;
  if (!explicitUnit && food.servingUnit === 'g' && quantity <= 5) {
    // E.g. "add 1 paneer" or "add 1 oats" when referenceServing > 1 -> scale in servings or default ref qty
    quantity = quantity * food.referenceQuantity;
    finalUnit = food.servingUnit;
  } else if (finalUnit === 'serving' && food.servingUnit === 'g') {
    // "1 bowl dal" when ref is 150g or 200g
    quantity = quantity * food.referenceQuantity;
    finalUnit = 'g';
  }

  const totals = calculateFoodMacros(food, quantity);
  return { food, quantity, unit: finalUnit, totals };
};

export const VOICE_COMMAND_EXAMPLES: Array<{ label: string; example: string }> = [
  { label: 'Custom Reminder', example: 'Remind me to take creatine at 9 pm' },
  { label: 'Timed Alert', example: 'Remind me in 30 minutes to stretch' },
  { label: 'Log Food', example: 'Add 3 eggs and 200g paneer' },
  { label: 'Log Workout Set', example: 'Log 60 kg 8 reps' },
  { label: 'RIR / Complete', example: 'RIR 2 or Complete set' },
  { label: 'Coach & Split', example: 'What workout is next?' },
];

/**
 * Parses a natural spoken or typed command completely offline with zero API calls.
 */
export const parseVoiceCommand = (
  rawInput: string,
  options: {
    customFoods?: FoodItem[];
    nowMs?: number;
  } = {}
): ParsedVoiceIntent => {
  const nowMs = options.nowMs ?? Date.now();
  const text = stripWakePhrase(rawInput);

  if (!text) {
    return {
      kind: 'unknown',
      rawText: rawInput,
      summary: 'Did not hear a command. Try "Add 3 eggs" or "Remind me to take creatine at 9 pm".',
    };
  }

  // 1. Custom Reminder / Notification intent
  if (/^(remind me|set (a )?reminder|set notification|notify me|alert me)\b/.test(text)) {
    const weekdays = parseWeekdaysFromText(text);
    const hasDailyWord = /\b(daily|every day|everyday|each day)\b/.test(text);
    const timeInfo = parseClockTime(text, nowMs);

    let title = (timeInfo?.cleaned || text)
      .replace(/^(remind me|set (a )?reminder|set notification|notify me|alert me)\s*/i, '')
      .replace(/\b(every day|everyday|each day|daily|every|today|tomorrow|to|for|about|monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!title) title = 'Custom Reminder';
    title = title.charAt(0).toUpperCase() + title.slice(1);

    const repeatType: CustomReminder['repeatType'] =
      timeInfo?.repeatType === 'once'
        ? 'once'
        : weekdays.length > 0
        ? 'weekdays'
        : hasDailyWord || timeInfo
        ? 'daily'
        : 'daily';

    const hour = timeInfo?.hour ?? 9;
    const minute = timeInfo?.minute ?? 0;

    return {
      kind: 'add_reminder',
      reminder: {
        title,
        hour,
        minute,
        repeatType,
        ...(weekdays.length > 0 ? { weekdays } : {}),
        ...(timeInfo?.fireAtMs ? { fireAtMs: timeInfo.fireAtMs } : {}),
        enabled: true,
      },
      summary: `Set ${repeatType} reminder "${title}"`,
    };
  }

  // 2. Navigation shortcuts
  if (/^(open|go to|show)\s+(nutrition|food|calories|macros|calculator)\b/.test(text)) {
    return { kind: 'navigate', screen: 'NUTRITION', summary: 'Opening Nutrition calculator' };
  }
  if (/^(open|go to|show)\s+(plan|schedule|split|reminders)\b/.test(text)) {
    return { kind: 'navigate', screen: 'PLAN', summary: 'Opening Plan & Reminders' };
  }
  if (/^(open|go to|show)\s+(history|report|weekly report)\b/.test(text)) {
    return { kind: 'navigate', screen: 'HISTORY', summary: 'Opening History & Weekly Coach Report' };
  }
  if (/^(open|go to|show)\s+(charts|progress)\b/.test(text)) {
    return { kind: 'navigate', screen: 'CHARTS', summary: 'Opening Progress Charts' };
  }
  if (/^(open|go to|show)\s+(settings|profile|sync)\b/.test(text)) {
    return { kind: 'navigate', screen: 'SETTINGS', summary: 'Opening Settings' };
  }
  if (/^(open|go to|show)\s+(home|workout|dashboard)\b/.test(text)) {
    return { kind: 'navigate', screen: 'WORKOUT', summary: 'Opening Workout Home' };
  }

  // 3. Rest day & Weigh-in
  if (/^(mark (today )?(as )?rest( day)?|take a rest day|today is rest day)\b/.test(text)) {
    return { kind: 'mark_rest_day', summary: 'Marking today as a Rest / Recovery Day' };
  }

  const weightMatch = text.match(/^(?:log |my |record )?(?:body ?weight|weight)(?: is| at)?\s+(\d+(?:\.\d+)?)\s*(?:kg|kilos|kilograms)?\b/);
  if (weightMatch) {
    const w = parseFloat(weightMatch[1]);
    if (w >= 30 && w <= 250) {
      return { kind: 'log_weight', weightKg: w, summary: `Logging bodyweight ${w} kg` };
    }
  }

  // 4. Ask next workout / Start workout
  if (/(what workout|which workout|next workout|suggest workout|what should i train)/.test(text)) {
    return { kind: 'ask_next_workout', summary: 'Checking coach recommendation' };
  }
  const startMatch = text.match(/^(?:start|begin)\s+(?:the\s+)?(?:workout|session|routine)?\s*(.*)$/);
  if (startMatch && !/timer|rest|set/.test(startMatch[1] || '')) {
    const hint = (startMatch[1] || '').trim();
    const useSuggested = !hint || /suggested|next|recommended|today/.test(hint);
    return {
      kind: 'start_workout',
      routineHint: useSuggested ? undefined : hint,
      useSuggested,
      summary: useSuggested ? 'Starting suggested workout' : `Starting ${hint}`,
    };
  }

  // 5. Rest timer commands
  if (/^(skip rest|skip timer|stop rest|stop timer)\b/.test(text)) {
    return { kind: 'rest_timer', action: 'skip', summary: 'Skipping rest timer' };
  }
  if (/^(pause rest|pause timer)\b/.test(text)) {
    return { kind: 'rest_timer', action: 'pause', summary: 'Toggling rest timer pause' };
  }
  const addTimerMatch = text.match(/^add\s+(\d+)\s*(?:sec|secs|second|seconds)\b/);
  if (addTimerMatch) {
    const secs = parseInt(addTimerMatch[1], 10);
    return { kind: 'rest_timer', action: 'add_time', seconds: secs, summary: `Adding +${secs}s to rest timer` };
  }

  // 6. Set RIR or Complete set
  const rirMatch =
    text.match(/^(?:set\s+)?rir\s*(?:is|to|at)?\s*(\d+)\s*\+?$/) ||
    text.match(/^(\d+)\s*\+?\s*(?:rir|reps? in reserve)$/);
  if (rirMatch) {
    const rir = Math.min(4, Math.max(0, parseInt(rirMatch[1], 10)));
    return { kind: 'set_rir', rir, summary: `Setting RIR to ${rir === 4 ? '4+' : rir}` };
  }

  if (/^(complete set|check set|finish set|mark set done|set done|done set)\b/.test(text)) {
    return { kind: 'complete_set', summary: 'Marking active set complete' };
  }

  // 7. Log Workout Set ("log 60 kg 8 reps", "60 kg for 8 reps bench press")
  const setKgReps = text.match(
    /^(?:log |set |record |add set )?(?:(\d+(?:\.\d+)?)\s*(?:kg|kilos|kilograms)(?:\s+for|\s+by|\s*[x×])?\s+(\d+)\s*reps?|(\d+)\s*reps?\s+(?:at\s+)?(\d+(?:\.\d+)?)\s*(?:kg|kilos))(?:\s+(?:(?:on|for)\s+)?([a-z][a-z\s-]+))?$/
  );
  if (setKgReps) {
    const weight = parseFloat(setKgReps[1] ?? setKgReps[4]);
    const reps = parseInt(setKgReps[2] ?? setKgReps[3], 10);
    const exerciseHint = setKgReps[5]?.trim();
    return {
      kind: 'log_set',
      weight,
      reps,
      exerciseHint,
      complete: true,
      summary: `Logged ${weight}kg × ${reps} reps${exerciseHint ? ` on ${exerciseHint}` : ''}`,
    };
  }

  const repsOnlyMatch = text.match(/^(?:log |set )?(\d+)\s*reps?(?:\s+(?:on|for)\s+(.+))?$/);
  if (repsOnlyMatch) {
    const reps = parseInt(repsOnlyMatch[1], 10);
    return {
      kind: 'log_set',
      reps,
      exerciseHint: repsOnlyMatch[2]?.trim(),
      complete: true,
      summary: `Logged ${reps} reps`,
    };
  }

  // 8. Food & Nutrition logging
  const foodBody = text.replace(/^(add|log|i ate|ate|eat|record|track)\s+/i, '').trim();
  const directMacroCal = foodBody.match(/(\d+)\s*(?:kcal|calories|cal)\b/);
  const directMacroProt = foodBody.match(/(\d+(?:\.\d+)?)\s*(?:g|grams)?\s*protein\b/);
  if (directMacroCal || directMacroProt) {
    const calories = directMacroCal ? parseInt(directMacroCal[1], 10) : Math.round((parseFloat(directMacroProt![1]) || 0) * 4);
    const protein = directMacroProt ? Math.round(parseFloat(directMacroProt[1]) * 10) / 10 : 0;
    return {
      kind: 'log_food',
      items: [],
      directMacros: {
        calories,
        protein,
        label: `Voice macro entry (${calories} kcal, ${protein}g protein)`,
      },
      summary: `Logged ${calories} kcal & ${protein}g protein`,
    };
  }

  if (/^(add|log|i ate|ate|eat|record|track)\b/.test(text) || findBestFoodMatch(foodBody, [...(options.customFoods || []), ...INDIAN_FOODS_DB])) {
    const catalog = [...(options.customFoods || []), ...INDIAN_FOODS_DB];
    const clauses = foodBody
      .split(/\s*(?:,|\band\b|\bplus\b)\s*/i)
      .map((c) => c.trim())
      .filter(Boolean);

    const parsedItems = clauses
      .map((c) => parseFoodClause(c, catalog))
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (parsedItems.length > 0) {
      const summaryNames = parsedItems
        .map((it) => `${it.quantity}${it.unit === 'g' || it.unit === 'ml' ? it.unit : ` ${it.unit}`} ${it.food.name}`)
        .join(', ');
      return {
        kind: 'log_food',
        items: parsedItems,
        summary: `Added ${summaryNames}`,
      };
    }
  }

  return {
    kind: 'unknown',
    rawText: rawInput,
    summary: `Heard "${rawInput}", but didn't recognize a workout, food, or reminder command.`,
  };
};
