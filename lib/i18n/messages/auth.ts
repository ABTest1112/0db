// Namespace "auth": login and signup pages.
import type { Messages } from "../config";

const en = {
  meta: { login: "Sign in · 0dB.studio", signup: "Create your account · 0dB.studio" },
  login: { title: "Welcome back" },
  signup: { title: "Create your account", subtitle: "One account works on the website and the app." },
  form: {
    name: "Name",
    namePlaceholder: "Artist name",
    email: "Email",
    emailPlaceholder: "you@example.com",
    password: "Password",
    passwordNewPlaceholder: "At least 8 characters",
    passwordPlaceholder: "Your password",
    create: "Create account",
    creating: "Creating account…",
    signIn: "Sign in",
    signingIn: "Signing in…",
    haveAccount: "Already have an account?",
    newHere: "New to 0dB.studio?",
    createAccount: "Create an account",
  },
  errors: {
    generic: "Something went wrong. Please try again.",
    network: "Network error. Check your connection and try again.",
    invalidCredentials: "Invalid email or password",
    tooManyLogin: "Too many sign-in attempts. Try again in a few minutes.",
    tooManySignup: "Too many sign-up attempts. Try again later.",
    exists: "An account with this email already exists. Sign in instead.",
    passwordShort: "Password must be at least 8 characters",
    invalidEmail: "Enter a valid email address.",
    notConfigured: "Accounts aren't set up on this server yet.",
  },
  links: { home: "Home", privacy: "Privacy", terms: "Terms" },
};

const he: Messages<typeof en> = {
  meta: { login: "התחברות · 0dB.studio", signup: "יצירת חשבון · 0dB.studio" },
  login: { title: "טוב לראות אותך שוב" },
  signup: { title: "יצירת חשבון", subtitle: "חשבון אחד עובד גם באתר וגם באפליקציה." },
  form: {
    name: "שם",
    namePlaceholder: "שם האמן/ית",
    email: "אימייל",
    emailPlaceholder: "you@example.com",
    password: "סיסמה",
    passwordNewPlaceholder: "לפחות 8 תווים",
    passwordPlaceholder: "הסיסמה שלך",
    create: "יצירת חשבון",
    creating: "יוצרים את החשבון…",
    signIn: "התחברות",
    signingIn: "מתחברים…",
    haveAccount: "כבר יש לך חשבון?",
    newHere: "חדש/ה ב-0dB.studio?",
    createAccount: "יצירת חשבון",
  },
  errors: {
    generic: "משהו השתבש. נסו שוב.",
    network: "שגיאת רשת. בדקו את החיבור ונסו שוב.",
    invalidCredentials: "האימייל או הסיסמה שגויים",
    tooManyLogin: "יותר מדי ניסיונות התחברות. נסו שוב בעוד כמה דקות.",
    tooManySignup: "יותר מדי ניסיונות הרשמה. נסו שוב מאוחר יותר.",
    exists: "כבר קיים חשבון עם האימייל הזה. אפשר פשוט להתחבר.",
    passwordShort: "הסיסמה צריכה להכיל לפחות 8 תווים",
    invalidEmail: "הזינו כתובת אימייל תקינה.",
    notConfigured: "החשבונות עדיין לא הוגדרו בשרת הזה.",
  },
  links: { home: "בית", privacy: "פרטיות", terms: "תנאים" },
};

const messages = { en, he };
export default messages;
