export const SUPPORT_DIRECTORY_URL = "https://findahelpline.com";

export type SupportLine = {
  name: string;
  phone: string;
  tel: string;
};

export type EmergencyLine = {
  phone: string;
  tel: string;
};

export type SupportResource = {
  country: string | null;
  lines: SupportLine[];
  directoryUrl: typeof SUPPORT_DIRECTORY_URL;
  emergency: EmergencyLine | null;
};

const COUNTRY_HELPLINES: Record<string, SupportLine[]> = {
  AU: [{ name: "Lifeline", phone: "13 11 14", tel: "131114" }],
  IN: [
    { name: "Tele-MANAS", phone: "14416", tel: "14416" },
    { name: "Kiran", phone: "1800-599-0019", tel: "18005990019" },
  ],
  US: [{ name: "988 Suicide and Crisis Lifeline", phone: "988", tel: "988" }],
  CA: [{ name: "9-8-8 Suicide Crisis Helpline", phone: "988", tel: "988" }],
  GB: [{ name: "Samaritans", phone: "116 123", tel: "116123" }],
  NZ: [{ name: "Need to talk?", phone: "1737", tel: "1737" }],
  SG: [{ name: "Samaritans of Singapore", phone: "1767", tel: "1767" }],
  IE: [{ name: "Samaritans", phone: "116 123", tel: "116123" }],
  DE: [
    { name: "TelefonSeelsorge", phone: "0800 111 0 111", tel: "08001110111" },
    { name: "TelefonSeelsorge", phone: "0800 111 0 222", tel: "08001110222" },
  ],
  FR: [{ name: "3114", phone: "3114", tel: "3114" }],
  ZA: [{ name: "SADAG", phone: "0800 567 567", tel: "0800567567" }],
  NL: [{ name: "113 Zelfmoordpreventie", phone: "0800 0113", tel: "08000113" }],
  BE: [{ name: "Zelfmoordlijn 1813", phone: "1813", tel: "1813" }],
  ES: [{ name: "024", phone: "024", tel: "024" }],
  IT: [{ name: "Telefono Amico", phone: "02 2327 2327", tel: "0223272327" }],
  PT: [{ name: "SOS Voz Amiga", phone: "213 544 545", tel: "213544545" }],
  SE: [{ name: "Mind Sjalvmordslinjen", phone: "90101", tel: "90101" }],
  NO: [{ name: "Mental Helse", phone: "116 123", tel: "116123" }],
  DK: [{ name: "Livslinien", phone: "70 201 201", tel: "70201201" }],
  FI: [{ name: "MIELI Crisis Helpline", phone: "09 2525 0111", tel: "0925250111" }],
  CH: [{ name: "Die Dargebotene Hand", phone: "143", tel: "143" }],
  AT: [{ name: "Telefonseelsorge", phone: "142", tel: "142" }],
  PL: [{ name: "Telefon wsparcia", phone: "116 123", tel: "116123" }],
  JP: [{ name: "TELL Lifeline", phone: "03 5774 0992", tel: "0357740992" }],
  KR: [{ name: "Suicide Prevention Hotline", phone: "109", tel: "109" }],
  HK: [{ name: "Samaritan Befrienders", phone: "2389 2222", tel: "23892222" }],
  MY: [{ name: "Befrienders KL", phone: "03 7627 2929", tel: "0376272929" }],
  PH: [{ name: "NCMH Crisis Hotline", phone: "1553", tel: "1553" }],
  LK: [{ name: "Sumithrayo", phone: "011 269 6666", tel: "0112696666" }],
  BD: [{ name: "Kaan Pete Roi", phone: "01779 554391", tel: "01779554391" }],
  PK: [{ name: "Umang helpline", phone: "0311 7786264", tel: "03117786264" }],
  NP: [{ name: "TPO Nepal", phone: "1660 010 2005", tel: "16600102005" }],
  AE: [{ name: "Hope Line", phone: "800 4673", tel: "8004673" }],
  SA: [{ name: "National Center for Mental Health", phone: "920033360", tel: "920033360" }],
  IL: [{ name: "ERAN", phone: "1201", tel: "1201" }],
  BR: [{ name: "CVV", phone: "188", tel: "188" }],
  MX: [{ name: "SAPTEL", phone: "55 5259 8121", tel: "5552598121" }],
  AR: [{ name: "Centro de Asistencia al Suicida", phone: "135", tel: "135" }],
  CL: [{ name: "Salud Responde", phone: "600 360 7777", tel: "6003607777" }],
  CO: [{ name: "Linea 106", phone: "106", tel: "106" }],
  NG: [{ name: "SURPIN", phone: "0800 078 7746", tel: "08000787746" }],
  KE: [{ name: "Befrienders Kenya", phone: "0722 178 177", tel: "0722178177" }],
  EG: [{ name: "General Secretariat of Mental Health", phone: "16328", tel: "16328" }],
  TR: [{ name: "Emergency", phone: "112", tel: "112" }],
  RU: [{ name: "Emergency", phone: "112", tel: "112" }],
  CN: [{ name: "Beijing Psychological Crisis Hotline", phone: "010 8295 1332", tel: "01082951332" }],
  TW: [{ name: "安心專線", phone: "1925", tel: "1925" }],
  TH: [{ name: "Samaritans Thailand", phone: "02 713 6793", tel: "027136793" }],
  ID: [{ name: "Into The Light", phone: "119 ext 8", tel: "119" }],
  VN: [{ name: "Ngay Mai", phone: "096 306 1414", tel: "0963061414" }],
};

const TIMEZONE_COUNTRY: Record<string, string> = {
  "Asia/Kolkata": "IN",
  "Asia/Calcutta": "IN",
  "Asia/Colombo": "LK",
  "Asia/Dhaka": "BD",
  "Asia/Karachi": "PK",
  "Asia/Kathmandu": "NP",
  "Asia/Singapore": "SG",
  "Asia/Kuala_Lumpur": "MY",
  "Asia/Manila": "PH",
  "Asia/Hong_Kong": "HK",
  "Asia/Tokyo": "JP",
  "Asia/Seoul": "KR",
  "Asia/Taipei": "TW",
  "Asia/Bangkok": "TH",
  "Asia/Jakarta": "ID",
  "Asia/Ho_Chi_Minh": "VN",
  "Asia/Saigon": "VN",
  "Asia/Dubai": "AE",
  "Asia/Riyadh": "SA",
  "Asia/Jerusalem": "IL",
  "Asia/Shanghai": "CN",
  "Asia/Chongqing": "CN",
  "Pacific/Auckland": "NZ",
  "Pacific/Chatham": "NZ",
  "Europe/London": "GB",
  "Europe/Dublin": "IE",
  "Europe/Berlin": "DE",
  "Europe/Paris": "FR",
  "Europe/Amsterdam": "NL",
  "Europe/Brussels": "BE",
  "Europe/Madrid": "ES",
  "Europe/Rome": "IT",
  "Europe/Lisbon": "PT",
  "Europe/Stockholm": "SE",
  "Europe/Oslo": "NO",
  "Europe/Copenhagen": "DK",
  "Europe/Helsinki": "FI",
  "Europe/Zurich": "CH",
  "Europe/Vienna": "AT",
  "Europe/Warsaw": "PL",
  "Europe/Istanbul": "TR",
  "Europe/Moscow": "RU",
  "Africa/Johannesburg": "ZA",
  "Africa/Lagos": "NG",
  "Africa/Nairobi": "KE",
  "Africa/Cairo": "EG",
  "America/New_York": "US",
  "America/Chicago": "US",
  "America/Denver": "US",
  "America/Los_Angeles": "US",
  "America/Phoenix": "US",
  "America/Anchorage": "US",
  "America/Detroit": "US",
  "America/Boise": "US",
  "America/Indiana/Indianapolis": "US",
  "Pacific/Honolulu": "US",
  "America/Toronto": "CA",
  "America/Vancouver": "CA",
  "America/Edmonton": "CA",
  "America/Winnipeg": "CA",
  "America/Halifax": "CA",
  "America/St_Johns": "CA",
  "America/Montreal": "CA",
  "America/Sao_Paulo": "BR",
  "America/Mexico_City": "MX",
  "America/Argentina/Buenos_Aires": "AR",
  "America/Buenos_Aires": "AR",
  "America/Santiago": "CL",
  "America/Bogota": "CO",
};

export function parseCountryCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || code === "XX" || code === "T1") return null;
  return code;
}

export function countryFromTimeZone(timeZone: string | null | undefined): string | null {
  const zone = timeZone?.trim() ?? "";
  if (!zone) return null;
  if (TIMEZONE_COUNTRY[zone]) return TIMEZONE_COUNTRY[zone];
  if (zone.startsWith("Australia/")) return "AU";
  if (zone.startsWith("America/Argentina/")) return "AR";
  if (zone.startsWith("America/Indiana/") || zone.startsWith("America/Kentucky/")) return "US";
  return null;
}

export function detectClientCountry(
  timeZone = typeof Intl === "undefined" ? "" : Intl.DateTimeFormat().resolvedOptions().timeZone,
): string | null {
  return countryFromTimeZone(timeZone);
}

export function countryFromRequest(request: { headers: { get(name: string): string | null } }): string | null {
  return parseCountryCode(request.headers.get("x-vercel-ip-country"));
}

const EMERGENCY_NUMBERS: Record<string, EmergencyLine> = {
  AU: { phone: "000", tel: "000" },
  NZ: { phone: "111", tel: "111" },
  IN: { phone: "112", tel: "112" },
  US: { phone: "911", tel: "911" },
  CA: { phone: "911", tel: "911" },
  GB: { phone: "999", tel: "999" },
  IE: { phone: "112", tel: "112" },
  SG: { phone: "999", tel: "999" },
  MY: { phone: "999", tel: "999" },
  HK: { phone: "999", tel: "999" },
  AE: { phone: "999", tel: "999" },
  SA: { phone: "911", tel: "911" },
  PH: { phone: "911", tel: "911" },
  MX: { phone: "911", tel: "911" },
  AR: { phone: "911", tel: "911" },
  JP: { phone: "110", tel: "110" },
  KR: { phone: "112", tel: "112" },
  CN: { phone: "110", tel: "110" },
  TW: { phone: "110", tel: "110" },
  TH: { phone: "191", tel: "191" },
  ID: { phone: "112", tel: "112" },
  VN: { phone: "113", tel: "113" },
  LK: { phone: "119", tel: "119" },
  BD: { phone: "999", tel: "999" },
  PK: { phone: "15", tel: "15" },
  NP: { phone: "100", tel: "100" },
  ZA: { phone: "10111", tel: "10111" },
  NG: { phone: "112", tel: "112" },
  KE: { phone: "999", tel: "999" },
  EG: { phone: "122", tel: "122" },
  IL: { phone: "100", tel: "100" },
  BR: { phone: "190", tel: "190" },
  CL: { phone: "133", tel: "133" },
  CO: { phone: "123", tel: "123" },
  TR: { phone: "112", tel: "112" },
  RU: { phone: "112", tel: "112" },
};

const EU_112 = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU",
  "IS", "IT", "LV", "LI", "LT", "LU", "MT", "NL", "NO", "PL", "PT", "RO", "SK",
  "SI", "ES", "SE", "CH",
]);

export function emergencyNumberForCountry(country: string | null | undefined): EmergencyLine | null {
  const code = parseCountryCode(country ?? null);
  if (!code) return null;
  if (EMERGENCY_NUMBERS[code]) return EMERGENCY_NUMBERS[code];
  if (EU_112.has(code)) return { phone: "112", tel: "112" };
  return null;
}

export function supportResourceForCountry(country: string | null | undefined): SupportResource {
  const code = parseCountryCode(country ?? null);
  return {
    country: code,
    lines: code ? [...(COUNTRY_HELPLINES[code] ?? [])] : [],
    directoryUrl: SUPPORT_DIRECTORY_URL,
    emergency: emergencyNumberForCountry(code),
  };
}

export function helplinesForCountry(country: string | null | undefined): SupportLine[] {
  return supportResourceForCountry(country).lines;
}

export const SUPPORTED_HELP_COUNTRIES = Object.keys(COUNTRY_HELPLINES).sort();
