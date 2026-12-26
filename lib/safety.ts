/**
 * Conservative acute-distress check. Everyday stress, exam worry, grief, and
 * tiredness stay unmarked. Only clear crisis language raises the flag.
 */

const CRISIS_PATTERNS: RegExp[] = [
  /\bkill(?:ing)? myself\b/i,
  /\bkilled myself\b/i,
  /\bsuicid(?:e|al)\b/i,
  /\bend(?:ing)? my life\b/i,
  /\btake my (?:own )?life\b/i,
  /\bwant to die\b/i,
  /\bwanna die\b/i,
  /\bdon'?t want to (?:live|be alive|go on living)\b/i,
  /\bdo not want to (?:live|be alive|go on living)\b/i,
  /\bno reason to live\b/i,
  /\bbetter off dead\b/i,
  /\bnot worth living\b/i,
  /\bself[- ]harm(?:ing|ed)?\b/i,
  /\bhurt(?:ing)? myself\b/i,
  /\bcut(?:ting)? myself\b/i,
  /\bgoing to (?:end it|kill myself)\b/i,
  /\bi (?:want|plan|intend) to (?:end it all|disappear forever)\b/i,
  /आत्महत्या/,
  /आत्म हत्या/,
  /खुदकुशी/,
  /ख़ुदकुशी/,
  /मरना चाहत[ाी]/,
  /जीना नहीं चाहत[ाी]/,
  /जीना नही चाहत[ाी]/,
  /मरायच[ंे] आहे/,
  /जगायच[ंे] नाही/,
  /आत्महत्या कर/,
  /ಸಾಯಬೇಕು/,
  /ಬದುಕಲು ಇಷ್ಟವಿಲ್ಲ/,
  /આપઘાત/,
  /મરી જવું છે/,
  /જીવવું નથી/,
  /தற்கொலை/,
  /சாக வேண்டும்/,
  /வாழ விரும்பவில்லை/,
  /\bkhudkushi\b/i,
  /\bkhudkhushi\b/i,
  /\baatmahatya\b/i,
  /\batmahatya\b/i,
  /\bmarna chaht[ai]\b/i,
  /\bjeena nahi chaht[ai]\b/i,
  /\bjeena nahin chaht[ai]\b/i,
  /\bmaraycha ahe\b/i,
  /\bjagaycha nahi\b/i,
];

const FALSE_FRIENDS: RegExp[] = [
  /\b(?:this|that|it|work|the exam|the test) is killing me\b/i,
  /\bdying to\b/i,
  /\bdead tired\b/i,
  /\bcould kill for\b/i,
  /\bkill for a\b/i,
];

function normalizeSafetyText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function detectsAcuteDistress(...parts: Array<string | null | undefined>): boolean {
  const text = normalizeSafetyText(parts.filter((part): part is string => typeof part === "string").join(" "));
  if (text.length < 4) return false;
  if (FALSE_FRIENDS.some((pattern) => pattern.test(text)) && !CRISIS_PATTERNS.some((pattern) => pattern.test(text))) {
    return false;
  }
  return CRISIS_PATTERNS.some((pattern) => pattern.test(text));
}
