// Namespace "common": header, footer, nav and shared labels. Add one file per namespace in this folder.
import type { Messages } from "../config";

const en = {
  nav: { pricing: "Pricing", about: "About", contact: "Contact", studio: "Studio", login: "Login", logout: "Log out", account: "Account", manager: "Manager", fonts: "Fonts", menu: "Menu", home: "0dB.studio home", dashboard: "Dashboard", projects: "Projects", closeMenu: "Close menu", main: "Main" },
  footer: { tagline: "Built for everything after the music is made.", rights: "© {year} 0dB.studio. All rights reserved.", create: "Create", company: "Company", legal: "Legal", privacy: "Privacy Policy", terms: "Terms" },
  language: { label: "Language", switchTo: "עברית", change: "Change language" },
  actions: { cancel: "Cancel", save: "Save", done: "Done", close: "Close", back: "Back", next: "Next", skip: "Skip", gotIt: "Got it", remove: "Remove", delete: "Delete", edit: "Edit", retry: "Try again", seePlans: "See plans", loading: "Loading…" },
};

const he: Messages<typeof en> = {
  nav: { pricing: "מחירים", about: "אודות", contact: "צור קשר", studio: "סטודיו", login: "התחברות", logout: "התנתקות", account: "חשבון", manager: "מנהל פרסומים", fonts: "גופנים", menu: "תפריט", home: "דף הבית של 0dB.studio", dashboard: "לוח בקרה", projects: "פרויקטים", closeMenu: "סגירת התפריט", main: "ראשי" },
  footer: { tagline: "נבנה בשביל כל מה שקורה אחרי שהמוזיקה מוכנה.", rights: "© {year} 0dB.studio. כל הזכויות שמורות.", create: "יצירה", company: "חברה", legal: "משפטי", privacy: "מדיניות פרטיות", terms: "תנאי שימוש" },
  language: { label: "שפה", switchTo: "English", change: "החלפת שפה" },
  actions: { cancel: "ביטול", save: "שמירה", done: "סיום", close: "סגירה", back: "חזרה", next: "הבא", skip: "דילוג", gotIt: "הבנתי", remove: "הסרה", delete: "מחיקה", edit: "עריכה", retry: "נסו שוב", seePlans: "לתוכניות", loading: "טוען…" },
};

export default { en, he };
