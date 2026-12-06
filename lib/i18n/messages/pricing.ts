// Namespace "pricing": pricing page and plan names shared with account/app.
import type { Messages } from "../config";

const en = {
  meta: { title: "Pricing — 0dB.studio", description: "Choose your plan. Artist and Pro plans with a 1 week trial. Cancel anytime." },
  heading: "Choose your plan.",
  plans: { free: "Free", artist: "Artist", pro: "Pro" },
  interval: { label: "Billing interval", monthly: "Monthly", annual: "Annual" },
  trial: "1 week trial",
  popular: "Most popular",
  perMonth: "/mo",
  billedYearly: "billed {price} yearly",
  current: "Current plan",
  redirecting: "Redirecting…",
  get: "Get {plan}",
  included: "Included",
  notIncluded: "Not included",
  groups: { creating: "Creating", posting: "Posting", storage: "Storage & uploads", billing: "Billing" },
  rows: {
    exports: "Video exports per month",
    transcription: "AI lyric transcription",
    tiktok: "TikTok accounts",
    manager: "Manager",
    storage: "Source storage",
    songs: "Songs stored at once",
    cancel: "Cancel anytime",
  },
  gb: "{n} GB",
  about: "About {label}",
  notes: {
    tiktok: "Connect this many, and run each one in Manager.",
    manager:
      "Schedules a video a day from your batches and sends it to each account's TikTok inbox. Each video is one of your exports. Instagram is coming soon.",
  },
  freeNote: "Free: make and preview as many batches as you like. Exports are not included on the free plan.",
  enterprise: {
    title: "Enterprise",
    body: "Built around what your team needs. Tell us what you are working on and we will put together the rest.",
    cta: "Contact us",
  },
  secure: "Secure checkout & billing handled by Polar. Cancel anytime.",
  demo: "Demo billing: no payment provider is connected, so picking a plan switches it instantly at no charge.",
  errors: {
    notConfigured: "Billing isn't configured yet — add your Polar keys to start taking payments.",
    generic: "Something went wrong. Please try again.",
    checkout: "Couldn't start checkout. Please try again in a moment.",
    network: "Network error. Check your connection and try again.",
  },
};

const he: Messages<typeof en> = {
  meta: { title: "מחירים — 0dB.studio", description: "בחרו תוכנית. תוכניות Artist ו-Pro עם שבוע ניסיון. אפשר לבטל בכל רגע." },
  heading: "בחרו תוכנית.",
  plans: { free: "חינמית", artist: "Artist", pro: "Pro" },
  interval: { label: "מחזור חיוב", monthly: "חודשי", annual: "שנתי" },
  trial: "שבוע ניסיון",
  popular: "הכי פופולרית",
  perMonth: "/לחודש",
  billedYearly: "{price} בחיוב שנתי",
  current: "התוכנית הנוכחית",
  redirecting: "מעבירים אותך…",
  get: "לבחירה ב-{plan}",
  included: "כלול",
  notIncluded: "לא כלול",
  groups: { creating: "יצירה", posting: "פרסום", storage: "אחסון והעלאות", billing: "חיוב" },
  rows: {
    exports: "ייצוא סרטונים בחודש",
    transcription: "תמלול מילים עם AI",
    tiktok: "חשבונות TikTok",
    manager: "מנהל פרסומים",
    storage: "אחסון קבצי מקור",
    songs: "שירים שמורים בו-זמנית",
    cancel: "ביטול בכל רגע",
  },
  gb: "{n} GB",
  about: "מידע על {label}",
  notes: {
    tiktok: "אפשר לחבר עד מספר החשבונות הזה, ולנהל כל אחד מהם במנהל הפרסומים.",
    manager:
      "מתזמן סרטון אחד ביום מהבאצ'ים שלך ושולח אותו לתיבת הדואר של TikTok בכל חשבון. כל סרטון כזה נספר כייצוא אחד. Instagram בקרוב.",
  },
  freeNote: "חינמית: אפשר ליצור ולצפות בכמה באצ'ים שרוצים. ייצוא לא כלול בתוכנית החינמית.",
  enterprise: {
    title: "ארגונים",
    body: "נבנה סביב מה שהצוות שלך צריך. ספרו לנו על מה אתם עובדים, ואנחנו נדאג לכל השאר.",
    cta: "דברו איתנו",
  },
  secure: "התשלום והחיוב מאובטחים ומנוהלים על ידי Polar. אפשר לבטל בכל רגע.",
  demo: "חיוב לדוגמה: לא מחובר ספק תשלומים, ולכן בחירת תוכנית מחליפה אותה מיד וללא עלות.",
  errors: {
    notConfigured: "החיוב עוד לא הוגדר. הוסיפו את מפתחות Polar כדי להתחיל לקבל תשלומים.",
    generic: "משהו השתבש. נסו שוב.",
    checkout: "לא הצלחנו לפתוח את התשלום. נסו שוב בעוד רגע.",
    network: "שגיאת רשת. בדקו את החיבור ונסו שוב.",
  },
};

const messages = { en, he };
export default messages;
