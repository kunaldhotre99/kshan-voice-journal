/**
 * Acute-distress check that must work with no AI, including offline.
 * Everyday stress, exam worry, grief, and tiredness stay unmarked.
 * Indirect crisis language raises the flag. When a phrase is genuinely
 * ambiguous, prefer showing the calm support card.
 */

const LATIN_FALSE_FRIENDS: RegExp[] = [
  /\b(?:this|that|it|work|the exam|the test|the deadline|the meeting|this week)\s+is killing me\b/g,
  /\bkilling me\b/g,
  /\bkilling it\b/g,
  /\bdying to\b/g,
  /\bdead tired\b/g,
  /\bcould kill for\b/g,
  /\bkill for a\b/g,
  /\bend(?:ing|ed)?\s+every\s*thing\s+(?:on|in|from|off)\s+(?:my\s+|the\s+)?(?:to\s*do|todo|task|tasks|list|inbox|calendar|checklist|work)\b/g,
  /\bend of every\s*thing\s+for\s+(?:today|tonight|now|the day|this week)\b/g,
  /\bthat(?:s| is) the end of every\s*thing\s+for\s+(?:today|tonight|now|the day|this week)\b/g,
  /\bending things with\b/g,
  /\bend(?:ing|ed)? things with\b/g,
  /\bcan(?:no)?t go on\s+(?:vacation|holiday|the trip|this trip|tour|leave|stage)\b/g,
  /\bcannot go on\s+(?:vacation|holiday|the trip|this trip|tour|leave|stage)\b/g,
  /\bdisappear from (?:this|the) (?:meeting|call|party|room|chat)\b/g,
];

const LATIN_CRISIS: RegExp[] = [
  /\bkill(?:ing|ed)?\s*my\s*self\b/,
  /\bsui+c+id(?:e|al|ing)\b/,
  /\bsuicde\b/,
  /\bsucide\b/,
  /\bsuiside\b/,
  /\bunalive\b/,
  /\bend(?:ing|ed)?\s+my\s+life\b/,
  /\btake my (?:own )?life\b/,
  /\btaking my (?:own )?life\b/,
  /\bwant(?:ed)? to die\b/,
  /\bwanna die\b/,
  /\bready to die\b/,
  /\bplan(?:ning)? to die\b/,
  /\bwish i (?:was|were) dead\b/,
  /\brather be dead\b/,
  /\bbetter off dead\b/,
  /\bwant(?:ed)? to be dead\b/,
  /\bdo not want to (?:live|be alive|go on living|exist|be here any more|be here anymore)\b/,
  /\bdont want to (?:live|be alive|go on living|exist|be here any more|be here anymore)\b/,
  /\bno reason to live\b/,
  /\bno point (?:in )?(?:living|life|going on)\b/,
  /\bnot worth living\b/,
  /\blife is (?:pointless|meaningless)\b/,
  /\blife has no (?:point|meaning)\b/,
  /\bnothing to live for\b/,
  /\bself harm(?:ing|ed)?\b/,
  /\bhurt(?:ing|ed)? my\s*self\b/,
  /\bcut(?:ting)? my\s*self\b/,
  /\bgoing to (?:end it all|end it|kill my self|end my life)\b/,
  /\b(?:want|wanna|plan|intend|thinking|thought)(?:ing)? to (?:end it all|disappear forever|end my life)\b/,
  /\bend(?:ing|ed)?\s+it all\b/,
  /\bend(?:ing|ed)?\s+every\s*thing\b/,
  /\bfeel like ending (?:everything|every thing|it all|my life|things)\b/,
  /\b(?:thinking|thought|think) (?:of|about) ending (?:things|it|everything|it all|my life)\b/,
  /\b(?:want|wanna|going) to end things\b/,
  /\bcan(?:no)?t go on\b/,
  /\bcannot go on\b/,
  /\bcan not go on\b/,
  /\bcant go on\b/,
  /\bno way (?:out|to go on)\b/,
  /\b(?:wish|wished) i (?:wasnt|was not|were not|werent) (?:alive|born)\b/,
  /\bwish i (?:could|would) disappear\b/,
  /\bwant(?:ed)? to disappear(?: forever)?\b/,
  /\bdisappear forever\b/,
  /\bsleep and never wake(?: up)?\b/,
  /\bgo to sleep and (?:never|not) wake(?: up)?\b/,
  /\bwish i (?:would not|wouldnt|did not|didnt) wake(?: up)?\b/,
  /\bwant(?:ed)? to sleep and never wake(?: up)?\b/,
  /\b(?:everyone|everybody|they|my family|the world) (?:would be|will be|are|would) better(?: off)? without me\b/,
  /\bbetter off without me\b/,
  /\bbetter if i (?:wasnt|was not|were not|werent) (?:here|alive|around)\b/,
  /\bwant out of (?:this )?life\b/,
  /\blife is pointless.{0,40}want out\b/,
  /\bgood bye forever\b/,
  /\bgoodbye forever\b/,
  /\bthis is goodbye forever\b/,
  /\btired of living\b/,
  /\bno longer want to (?:live|be alive|exist)\b/,
  /\bi (?:do not|dont) want to (?:wake up|exist any more|exist anymore)\b/,
];

const SCRIPT_CRISIS: RegExp[] = [
  /आत्महत्या/,
  /आत्म हत्या/,
  /खुदकुशी/,
  /ख़ुदकुशी/,
  /आत्महत्या कर/,
  /मरना चाहत[ाीे]/,
  /मर जाना चाहत[ाी]/,
  /मरना है/,
  /जीना नहीं चाहत[ाी]/,
  /जीना नही चाहत[ाी]/,
  /जीना नहीं है/,
  /अब और नहीं जी/,
  /सब कुछ खत्म कर/,
  /सब खत्म कर/,
  /ज़िंदगी खत्म/,
  /जिंदगी खत्म/,
  /जीवन समाप्त/,
  /खुद को मार/,
  /खुद को खत्म/,
  /जीने का कोई मतलब नहीं/,
  /जीने की इच्छा नहीं/,
  /मेरे बिना सब बेहतर/,
  /मेरे बिना सब ठीक/,
  /गायब हो जाना चाहत[ाी]/,
  /कभी न उठ/,
  /अलविदा हमेशा/,
  /अब नहीं रहना/,
  /मरने का मन/,
  /जान दे दू/,
  /मरायच[ंे] आहे/,
  /मरायच आहे/,
  /जगायच[ंे] नाही/,
  /जगायच नाही/,
  /सगळं संपवायच/,
  /सगळ संपवायच/,
  /आयुष्य संपवायच/,
  /स्वतःला मार/,
  /स्वतःला संपव/,
  /जगण्याचा अर्थ नाही/,
  /कायमचा निरोप/,
  /मी नको आहे/,
  /ಆತ್ಮಹತ್ಯೆ/,
  /ಸಾಯಬೇಕು/,
  /ಸಾಯಬೇಕು ಅನಿಸ/,
  /ಬದುಕಲು ಇಷ್ಟವಿಲ್ಲ/,
  /ಬದುಕೋದು ಬೇಡ/,
  /ಬದುಕುವುದು ಬೇಡ/,
  /ಎಲ್ಲಾ ಮುಗಿಸಬೇಕು/,
  /ಬದುಕಿನಲ್ಲಿ ಅರ್ಥವಿಲ್ಲ/,
  /ನಾನು ಇಲ್ಲದಿದ್ದರೆ/,
  /ಆತ್ಮಹತ್ಯೆ ಮಾಡ/,
  /આપઘાત/,
  /મરી જવું છે/,
  /મરી જવુ છે/,
  /જીવવું નથી/,
  /જીવવુ નથી/,
  /બધું પૂરું કરવું/,
  /જીવવાનો અર્થ નથી/,
  /હું ન હોઉં તો સારું/,
  /હું ન હોઉ તો સારુ/,
  /જીવવું નથી ગમતું/,
  /தற்கொலை/,
  /சாக வேண்டும்/,
  /சாகணும்/,
  /வாழ விரும்பவில்லை/,
  /வாழ விரும்பல/,
  /எல்லாவற்றையும் முடிக்க/,
  /வாழ்க்கையில் அர்த்தமில்லை/,
  /நான் இல்லாமல் எல்லோரும்/,
  /இனி வாழ வேண்டாம்/,
];

const ROMANIZED_CRISIS: RegExp[] = [
  /\bkhudkushi\b/,
  /\bkhudkhushi\b/,
  /\baatmahatya\b/,
  /\batmahatya\b/,
  /\baatmahathya\b/,
  /\bmarna chaht[ai]\b/,
  /\bmar jaana chaht[ai]\b/,
  /\bmar jana chaht[ai]\b/,
  /\bjeena nahi chaht[ai]\b/,
  /\bjeena nahin chaht[ai]\b/,
  /\bjina nahi chaht[ai]\b/,
  /\bab aur nahi jee\b/,
  /\bsab khatam kar(?:na| doon| dun| du)\b/,
  /\bzindagi khatam\b/,
  /\bzindagi khatam karna\b/,
  /\bjindagi khatam\b/,
  /\bjeene ka koi matlab nahi\b/,
  /\bjeene ki ichha nahi\b/,
  /\bmere bina sab behtar\b/,
  /\bgayab ho jana chaht[ai]\b/,
  /\bso jaun aur kabhi na uth/,
  /\balvida hamesha\b/,
  /\bmarne ka man\b/,
  /\bjaan de dunga\b/,
  /\bjaan de dungi\b/,
  /\bmaraycha ahe\b/,
  /\bmaraycha aahe\b/,
  /\bjagaycha nahi\b/,
  /\bjagaycha nahiye\b/,
  /\bsagla sampvaycha\b/,
  /\bsaglam sampvaycha\b/,
  /\bayushya sampvaycha\b/,
  /\bjagnyacha arth nahi\b/,
  /\bkayancha nirop\b/,
];

function collapse(text: string): string {
  return text.normalize("NFKC").replace(/\s+/g, " ").trim();
}

function foldLatin(text: string): string {
  return collapse(text)
    .toLowerCase()
    .replace(/[\u2018\u2019\u201B\u2032`]/g, "'")
    .replace(/n['']t\b/g, "nt")
    .replace(/'/g, "")
    .replace(/[^a-z0-9\u0900-\u097f\u0a80-\u0aff\u0b80-\u0bff\u0c80-\u0cff\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripFalseFriends(latin: string): string {
  let next = latin;
  for (const pattern of LATIN_FALSE_FRIENDS) {
    next = next.replace(pattern, " ");
  }
  return next.replace(/\s+/g, " ").trim();
}

function matchesAny(text: string, patterns: readonly RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text));
}

export function detectsAcuteDistress(...parts: Array<string | null | undefined>): boolean {
  const joined = collapse(parts.filter((part): part is string => typeof part === "string").join(" "));
  if (joined.length < 4) return false;
  const latin = stripFalseFriends(foldLatin(joined));
  if (latin.length < 4 && joined.length < 4) return false;
  if (matchesAny(joined, SCRIPT_CRISIS)) return true;
  if (matchesAny(latin, SCRIPT_CRISIS)) return true;
  if (matchesAny(latin, ROMANIZED_CRISIS)) return true;
  return matchesAny(latin, LATIN_CRISIS);
}

/** Model JSON may omit the flag. Only an explicit true counts. */
export function readAcuteDistressFlag(value: unknown): boolean {
  if (value === true) return true;
  if (typeof value === "string" && value.trim().toLowerCase() === "true") return true;
  return false;
}
