// Namespace "legal": Privacy Policy and Terms of Service.
// Each section body is a list of lines: "### " = sub-heading, "- " = bullet (consecutive bullets form one list),
// anything else = paragraph. Inline: **bold**, [label](/path), {email} = support address link.
import type { Messages } from "../config";

const en = {
  eyebrow: "Legal",
  updated: "Last updated: {date}",
  operatorLine: "The Service is operated by {operator}.",
  privacy: {
    metaTitle: "Privacy Policy · 0dB.studio",
    metaDescription: "How 0dB.studio collects, uses, and protects your information.",
    title: "Privacy Policy",
    intro: [
      "This Privacy Policy explains how 0dB.studio (“0dB.studio”, “we”, “us”) collects, uses, shares, and protects information when you use our website, web studio, iPhone app, and related services (together, the “Service”). {operator}If you have any questions, contact us at {email}.",
    ],
    sections: [
      {
        title: "1. Information we collect",
        body: [
          "### Information you give us",
          "- **Account information:** your email address, an optional display name, and a password. Passwords are stored only as a salted one-way hash (bcrypt); we never store or see your password in plain text.",
          "- **Content you upload:** audio files (songs), video clips, images, custom fonts and glyphs you create, lyrics, captions, and the settings and edits you make to batches and videos (“User Content”).",
          "- **Messages:** the name, email address, and message you send us through the contact form or by email.",
          "- **Reviews:** if you leave a review, your rating, the text you write, and the display name you choose.",
          "### Information collected automatically",
          "- **Usage and device data:** pages and features used, export counts, approximate timestamps, browser type, operating system, and IP address, collected through server logs.",
          "- **Cookies and local storage:** we use a strictly necessary, HTTP-only session cookie to keep you signed in and a preference cookie that remembers your language. We do not use advertising cookies or cross-site tracking. Songs you drop before signing in, clips you add from your device, and the speech-recognition model used for in-browser transcription are kept in your own browser’s storage (IndexedDB and the browser cache) on your device.",
          "### Information from third parties",
          "- **TikTok:** if you connect a TikTok account, we receive the data described in Section 5.",
          "- **Payments:** our payment provider tells us your subscription status, plan, billing interval, and a customer reference. We never receive or store your full card details.",
        ],
      },
      {
        title: "2. How we use information",
        body: [
          "- To provide the Service: process your audio, detect beats, transcribe lyrics, find footage, render and export videos, and store your projects.",
          "- To create and secure your account, authenticate you, and prevent fraud, abuse, and spam.",
          "- To deliver videos you schedule to the TikTok accounts you connect.",
          "- To manage subscriptions, enforce plan limits, and provide customer support.",
          "- To maintain, debug, and improve the reliability and performance of the Service.",
          "- To comply with legal obligations and enforce our [Terms of Service](/terms).",
          "We do not sell your personal information, and we do not use your User Content to train our own or third-party machine-learning models.",
        ],
      },
      {
        title: "3. Lyric transcription",
        body: [
          "To write and time your lyric captions automatically, we transcribe the section of the song you select. How that happens depends on how the Service is set up:",
          "- **In your browser:** an open-source speech-recognition model (Whisper) is downloaded to your browser and runs entirely on your device. In this mode your audio is processed locally and never leaves your device for transcription.",
          "- **Server transcription (optional):** where it is enabled, the audio of the selected section is sent to Groq’s or OpenAI’s speech-to-text API, which processes it on our behalf and returns a transcript with word timings. Under their API terms, data submitted through the API is not used to train their models and is retained, if at all, only for a limited period (for example, for abuse monitoring) before deletion.",
          "The returned transcript is stored with your song so you can edit it.",
        ],
      },
      {
        title: "4. Stock footage",
        body: [
          "When you search for stock footage, the search terms you enter are sent to Pexels and to Wikimedia Commons to find matching clips, and their servers receive your IP address when your browser loads the previews. Clips from Wikimedia Commons are published by their authors under free licenses (such as Creative Commons); we keep the author and license details with each clip so it can be credited.",
        ],
      },
      {
        title: "5. TikTok integration",
        body: [
          "Connecting TikTok is optional and only happens when you sign in with TikTok from the Manager page and approve the requested permissions. We request only the following scopes:",
          "- **user.info.basic:** your TikTok open ID, display name, username, and avatar image, so we can show which account a video will be sent to.",
          "- **video.upload:** permission to send a video you scheduled to your TikTok account’s inbox as a draft. You review and press Post inside TikTok yourself; we cannot publish publicly on your behalf, and we cannot read, edit, or delete your existing TikTok videos, comments, followers, or messages.",
          "We store the access and refresh tokens TikTok issues so scheduled videos can be delivered. Tokens are stored in our database, are accessible only to our servers, and are never shared with anyone else. You can revoke access at any time by disconnecting the account in Manager or from TikTok’s own settings (Settings and privacy → Security → Apps and services). When you disconnect an account or delete your 0dB.studio account, we delete the associated tokens and profile data.",
        ],
      },
      {
        title: "6. How we share information",
        body: [
          "We share information only with service providers that help us run the Service, under terms that limit their use of it:",
          "- **Hosting, database, and file storage** – Vercel hosts the Service. Depending on how the Service is deployed, account and project data is kept with a managed Postgres provider (such as Neon or Supabase) or in an embedded database on our own server, and uploaded audio, clips, fonts, and exported videos are kept in Vercel Blob or on our own server’s disk. When the embedded database and local storage are used, that information does not leave our server.",
          "- **Groq and OpenAI** – optional server-side speech-to-text transcription, as described above.",
          "- **Pexels and Wikimedia Commons** – stock footage search, as described above.",
          "- **Polar** – checkout and subscription billing. Polar acts as the merchant of record for purchases and processes payment data under its own privacy policy.",
          "- **TikTok** – only when you connect an account and schedule a video to it.",
          "- **Resend** – email delivery for messages you send through the contact form, support replies, and essential account emails.",
          "We may also disclose information if required by law, to protect the rights, safety, or property of our users or others, or as part of a merger, acquisition, or sale of assets, in which case this policy will continue to apply to your information.",
        ],
      },
      {
        title: "7. Data retention",
        body: [
          "We keep your account and User Content for as long as your account is active. You can delete individual songs, clips, fonts, batches, and videos at any time. When you delete your account, we delete your personal information and User Content from our active systems within 30 days, except where we must keep limited records (for example, billing records) to meet legal, tax, or accounting obligations. Backups are overwritten on a rolling schedule. Content held only in your browser’s storage stays on your device until you clear it.",
        ],
      },
      {
        title: "8. Security",
        body: [
          "We use HTTPS for all traffic, HTTP-only signed session cookies, hashed passwords, encryption at rest where our providers offer it, and least-privilege access to production systems. No method of transmission or storage is perfectly secure, so we cannot guarantee absolute security, but we work to protect your information and will notify you of a breach where the law requires.",
        ],
      },
      {
        title: "9. Your rights and choices",
        body: [
          "Depending on where you live (including the EEA, the UK, Israel, and California), you may have the right to access, correct, export, or delete your personal information, to object to or restrict certain processing, and to withdraw consent. You can update most information from your account page, and you can exercise any of these rights by emailing {email}. We will not discriminate against you for exercising them. You may also lodge a complaint with your local data-protection authority.",
          "Where the GDPR applies, we process your information to perform our contract with you (providing the Service), for our legitimate interests (security, fraud prevention, and improving the Service), to comply with legal obligations, and with your consent (for example, when you connect TikTok).",
        ],
      },
      {
        title: "10. International transfers",
        body: [
          "Our providers may process information in the United States and other countries. Where required, we rely on appropriate safeguards such as the European Commission’s Standard Contractual Clauses.",
        ],
      },
      {
        title: "11. Children",
        body: [
          "The Service is not directed to children under 13 (or the minimum age required in your country), and we do not knowingly collect their personal information. If you believe a child has given us information, contact us and we will delete it.",
        ],
      },
      {
        title: "12. Changes to this policy",
        body: [
          "We may update this policy from time to time. If we make material changes, we will notify you by email or through the Service before they take effect. The “Last updated” date above shows when this policy was last revised.",
        ],
      },
      {
        title: "13. Contact",
        body: ["Questions or requests about privacy can be sent to {email}."],
      },
    ],
  },
  terms: {
    metaTitle: "Terms of Service · 0dB.studio",
    metaDescription: "The terms that apply when you use 0dB.studio.",
    title: "Terms of Service",
    intro: [
      "These Terms of Service (“Terms”) govern your access to and use of 0dB.studio, including our website, web studio, iPhone app, and related services (the “Service”). {operator}By creating an account or using the Service, you agree to these Terms and to our [Privacy Policy](/privacy-policy). If you do not agree, do not use the Service.",
    ],
    sections: [
      {
        title: "1. Eligibility and accounts",
        body: [
          "You must be at least 13 years old (or the minimum age of digital consent in your country) to use the Service, and old enough to form a binding contract where you live, or have permission from a parent or guardian. You are responsible for the accuracy of your account information, for keeping your password confidential, and for all activity under your account. Tell us promptly at {email} if you suspect unauthorized use.",
        ],
      },
      {
        title: "2. The Service",
        body: [
          "0dB.studio lets you upload music and footage, automatically detect beats and transcribe lyrics, generate batches of captioned videos, edit and export them, create caption fonts, and optionally deliver videos to connected TikTok accounts. Lyric transcription may run in your browser on your device or, where enabled, through a third-party speech-to-text provider. Features may change over time, and some features are available only on paid plans. Automated outputs such as beat detection and lyric transcription may contain mistakes; you are responsible for reviewing your videos before you publish them.",
        ],
      },
      {
        title: "3. Your content",
        body: [
          "You keep all rights you have in the audio, video, images, lyrics, fonts, and other material you upload or create (“User Content”). You grant us a worldwide, non-exclusive, royalty-free license to host, store, copy, process, transcode, transcribe, and display your User Content solely to operate, secure, and provide the Service to you, including sending it to the service providers described in our Privacy Policy and to the third-party platforms you choose. This license ends when you delete the content or your account, except for copies kept in routine backups for a limited time or as required by law.",
          "You represent and warrant that:",
          "- you own or have all necessary rights, licenses, and permissions for your User Content, including the master recording, the composition, and any footage, likenesses, and fonts it contains;",
          "- your User Content and your use of the Service do not infringe anyone’s intellectual property, publicity, or privacy rights; and",
          "- your User Content complies with these Terms and applicable law.",
        ],
      },
      {
        title: "4. Acceptable use",
        body: [
          "You agree not to:",
          "- upload content you do not have the rights to, or that is unlawful, defamatory, harassing, hateful, sexually exploitative, or that promotes violence;",
          "- use the Service to spam, mislead, or impersonate any person or artist;",
          "- interfere with or disrupt the Service, probe or test its vulnerabilities without permission, or bypass rate limits, plan limits, or security controls;",
          "- scrape, reverse engineer, or resell the Service, or use it to build a competing product; or",
          "- use third-party integrations, including TikTok, in a way that violates that platform’s terms, community guidelines, or policies.",
          "We may remove content or suspend accounts that we reasonably believe violate these Terms.",
        ],
      },
      {
        title: "5. Third-party services",
        body: [
          "The Service integrates with third parties such as TikTok (account connection and draft delivery), Groq and OpenAI (optional speech-to-text transcription), Vercel (hosting and Vercel Blob file storage), Pexels and Wikimedia Commons (stock footage), Resend (email delivery), and Polar (payments). Your use of those services is governed by their own terms and privacy policies, and we are not responsible for them. When you connect TikTok, you authorize us to send videos you schedule to that account’s inbox as drafts; you decide whether and when to post them. You can disconnect at any time.",
          "Stock footage offered inside the Service comes from Pexels, under the Pexels License, and from Wikimedia Commons, under the free license each author chose (such as Creative Commons). Some of these licenses require you to credit the author. The Service shows the attribution for each clip; you are responsible for keeping that credit and for complying with the license terms when you publish videos that include the footage.",
        ],
      },
      {
        title: "6. Plans, payments, and cancellation",
        body: [
          "Some features require a paid subscription. Purchases are processed by Polar, which acts as the merchant of record and is the seller of record for your order; Polar’s terms apply to the transaction, and Polar handles payment processing, invoicing, and applicable sales tax or VAT. Subscriptions renew automatically at the end of each billing period (monthly or annually) at the then-current price until you cancel. You can cancel anytime from your account page; cancellation takes effect at the end of the current billing period, and you keep access until then. Except where required by law or stated at checkout, payments are non-refundable. We may change prices or plan limits with reasonable advance notice; changes apply from your next billing period.",
          "Free plans and trials may have limits on exports, batch sizes, or features, and we may change or end free offerings at any time.",
        ],
      },
      {
        title: "7. Our intellectual property",
        body: [
          "The Service, including its software, design, caption styles, templates, and branding, is owned by us and our licensors and is protected by intellectual property laws. Subject to these Terms, we grant you a limited, non-exclusive, non-transferable, revocable license to use the Service. You may freely publish the videos you export, subject to your rights in the underlying User Content and any stock footage license terms.",
        ],
      },
      {
        title: "8. Copyright complaints",
        body: [
          "We respect intellectual property rights. If you believe content on the Service infringes your copyright, send a notice to {email} including: your contact details, a description of the work, the location of the material, a statement of good-faith belief that the use is unauthorized, a statement under penalty of perjury that your notice is accurate and that you are the owner or authorized to act, and your physical or electronic signature. We may terminate the accounts of repeat infringers.",
        ],
      },
      {
        title: "9. Termination",
        body: [
          "You may stop using the Service and delete your account at any time. We may suspend or terminate your access if you materially breach these Terms, if required by law, or if continuing to provide the Service to you would create legal or security risk. Sections that by their nature should survive termination (including ownership, disclaimers, limitations of liability, and indemnity) will survive.",
        ],
      },
      {
        title: "10. Disclaimers",
        body: [
          "THE SERVICE IS PROVIDED “AS IS” AND “AS AVAILABLE”, WITHOUT WARRANTIES OF ANY KIND, WHETHER EXPRESS, IMPLIED, OR STATUTORY, INCLUDING WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, TITLE, AND NON-INFRINGEMENT. WE DO NOT GUARANTEE THAT THE SERVICE WILL BE UNINTERRUPTED OR ERROR-FREE, THAT TRANSCRIPTIONS OR BEAT DETECTION WILL BE ACCURATE, OR THAT ANY VIDEO WILL ACHIEVE A PARTICULAR REACH OR RESULT ON ANY PLATFORM.",
        ],
      },
      {
        title: "11. Limitation of liability",
        body: [
          "TO THE MAXIMUM EXTENT PERMITTED BY LAW, WE WILL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR FOR ANY LOSS OF PROFITS, REVENUE, DATA, OR GOODWILL, ARISING OUT OF OR RELATED TO YOUR USE OF THE SERVICE. OUR TOTAL LIABILITY FOR ANY CLAIM RELATING TO THE SERVICE WILL NOT EXCEED THE GREATER OF THE AMOUNT YOU PAID US IN THE 12 MONTHS BEFORE THE CLAIM OR USD $50. Some jurisdictions do not allow these limitations, so they may not apply to you.",
        ],
      },
      {
        title: "12. Indemnity",
        body: [
          "You agree to indemnify and hold us harmless from claims, damages, and expenses (including reasonable legal fees) arising from your User Content, your use of the Service, or your violation of these Terms or of any third party’s rights.",
        ],
      },
      {
        title: "13. Changes to these Terms",
        body: [
          "We may update these Terms from time to time. If we make material changes, we will notify you by email or through the Service before they take effect. Continuing to use the Service after changes take effect means you accept the updated Terms.",
        ],
      },
      {
        title: "14. General",
        body: [
          "These Terms are the entire agreement between you and us about the Service. If any provision is found unenforceable, the rest remain in effect. Our failure to enforce a provision is not a waiver. You may not assign these Terms without our consent; we may assign them in connection with a merger, acquisition, or sale of assets. Nothing in these Terms limits any rights you have under mandatory consumer protection laws where you live.",
        ],
      },
      {
        title: "15. Contact",
        body: ["Questions about these Terms can be sent to {email}."],
      },
    ],
  },
};

const he: Messages<typeof en> = {
  eyebrow: "משפטי",
  updated: "עודכן לאחרונה: {date}",
  operatorLine: "השירות מופעל על ידי {operator}.",
  privacy: {
    metaTitle: "מדיניות פרטיות · 0dB.studio",
    metaDescription: "איך 0dB.studio אוסף, משתמש ומגן על המידע שלכם.",
    title: "מדיניות פרטיות",
    intro: [
      `מדיניות פרטיות זו מסבירה כיצד 0dB.studio ("0dB.studio", "אנחנו") אוסף, משתמש, משתף ומגן על מידע כשאתם משתמשים באתר, בסטודיו המקוון, באפליקציית ה-iPhone ובשירותים הנלווים שלנו (יחד: "השירות"). {operator}לכל שאלה אפשר לפנות אלינו בכתובת {email}.`,
    ],
    sections: [
      {
        title: "1. המידע שאנחנו אוספים",
        body: [
          "### מידע שאתם מוסרים לנו",
          "- **פרטי חשבון:** כתובת האימייל שלכם, שם תצוגה (לא חובה) וסיסמה. הסיסמאות נשמרות רק כגיבוב חד-כיווני עם salt ‏(bcrypt); אנחנו לעולם לא שומרים ולא רואים את הסיסמה שלכם כטקסט גלוי.",
          `- **תוכן שאתם מעלים:** קובצי אודיו (שירים), קליפים, תמונות, גופנים ותווים שאתם יוצרים, מילים, כתוביות, וההגדרות והעריכות שאתם מבצעים בבאצ'ים ובסרטונים ("תוכן משתמש").`,
          "- **הודעות:** השם, כתובת האימייל וההודעה שאתם שולחים לנו דרך טופס יצירת הקשר או במייל.",
          "- **ביקורות:** אם אתם כותבים ביקורת, הדירוג, הטקסט ושם התצוגה שבחרתם.",
          "### מידע שנאסף באופן אוטומטי",
          "- **נתוני שימוש ומכשיר:** העמודים והפיצ'רים שבהם השתמשתם, מספר הייצואים, חותמות זמן משוערות, סוג הדפדפן, מערכת ההפעלה וכתובת ה-IP, שנאספים ביומני השרת.",
          "- **עוגיות ואחסון מקומי:** אנחנו משתמשים בעוגיית סשן הכרחית מסוג HTTP-only כדי להשאיר אתכם מחוברים, ובעוגיית העדפה שזוכרת את השפה שבחרתם. איננו משתמשים בעוגיות פרסום או במעקב בין אתרים. שירים שאתם מעלים לפני ההתחברות, קליפים שאתם מוסיפים מהמכשיר, ומודל זיהוי הדיבור שמשמש לתמלול בדפדפן נשמרים באחסון של הדפדפן שלכם (IndexedDB ומטמון הדפדפן), במכשיר שלכם.",
          "### מידע מצדדים שלישיים",
          "- **TikTok:** אם אתם מחברים חשבון TikTok, אנחנו מקבלים את המידע המתואר בסעיף 5.",
          "- **תשלומים:** ספק התשלומים שלנו מעדכן אותנו בסטטוס המנוי, בתוכנית, במחזור החיוב ובמזהה לקוח. איננו מקבלים ואיננו שומרים את פרטי כרטיס האשראי המלאים שלכם.",
        ],
      },
      {
        title: "2. איך אנחנו משתמשים במידע",
        body: [
          "- כדי לספק את השירות: לעבד את האודיו, לזהות ביטים, לתמלל מילים, למצוא פוטג', לרנדר ולייצא סרטונים ולשמור את הפרויקטים שלכם.",
          "- כדי ליצור ולאבטח את החשבון שלכם, לאמת את זהותכם ולמנוע הונאות, ניצול לרעה וספאם.",
          "- כדי לשלוח את הסרטונים שתזמנתם לחשבונות ה-TikTok שחיברתם.",
          "- כדי לנהל מנויים, לאכוף את מגבלות התוכניות ולתת תמיכה.",
          "- כדי לתחזק, לאתר תקלות ולשפר את האמינות והביצועים של השירות.",
          "- כדי לעמוד בחובות לפי דין ולאכוף את [תנאי השימוש](/terms) שלנו.",
          "איננו מוכרים את המידע האישי שלכם, ואיננו משתמשים בתוכן המשתמש שלכם כדי לאמן מודלים של למידת מכונה, לא שלנו ולא של צדדים שלישיים.",
        ],
      },
      {
        title: "3. תמלול מילים",
        body: [
          "כדי לכתוב ולתזמן את כתוביות המילים באופן אוטומטי, אנחנו מתמללים את הקטע מהשיר שבחרתם. האופן שבו זה קורה תלוי בהגדרת השירות:",
          "- **בדפדפן שלכם:** מודל זיהוי דיבור בקוד פתוח (Whisper) יורד לדפדפן ורץ כולו במכשיר שלכם. במצב זה האודיו מעובד מקומית ואינו יוצא מהמכשיר שלכם לצורך התמלול.",
          "- **תמלול בשרת (אופציונלי):** כשהאפשרות מופעלת, האודיו של הקטע שנבחר נשלח לממשק תמלול הדיבור של Groq או של OpenAI, שמעבדים אותו עבורנו ומחזירים תמליל עם תזמון לכל מילה. לפי תנאי ה-API שלהם, מידע שנשלח דרך ה-API אינו משמש לאימון המודלים שלהם, ואם הוא נשמר בכלל, הוא נשמר לתקופה מוגבלת בלבד (למשל לצורך ניטור ניצול לרעה) ולאחר מכן נמחק.",
          "התמליל שמתקבל נשמר יחד עם השיר כדי שתוכלו לערוך אותו.",
        ],
      },
      {
        title: "4. פוטג' מוכן",
        body: [
          "כשאתם מחפשים פוטג' מוכן, מילות החיפוש שאתם מזינים נשלחות ל-Pexels ול-Wikimedia Commons כדי למצוא קליפים מתאימים, והשרתים שלהם מקבלים את כתובת ה-IP שלכם כשהדפדפן טוען את התצוגות המקדימות. קליפים מ-Wikimedia Commons מפורסמים על ידי יוצריהם ברישיונות חופשיים (כמו Creative Commons); אנחנו שומרים את פרטי היוצר והרישיון עם כל קליפ כדי שאפשר יהיה לתת קרדיט.",
        ],
      },
      {
        title: "5. החיבור ל-TikTok",
        body: [
          "החיבור ל-TikTok הוא אופציונלי, והוא מתבצע רק כשאתם מתחברים עם TikTok מעמוד מנהל הפרסומים ומאשרים את ההרשאות המבוקשות. אנחנו מבקשים את ההרשאות הבאות בלבד:",
          "- **user.info.basic:** מזהה ה-open ID שלכם ב-TikTok, שם התצוגה, שם המשתמש ותמונת הפרופיל, כדי שנוכל להציג לאיזה חשבון יישלח כל סרטון.",
          "- **video.upload:** הרשאה לשלוח סרטון שתזמנתם לתיבת הדואר של חשבון ה-TikTok שלכם כטיוטה. אתם בודקים ולוחצים Post בתוך TikTok בעצמכם; איננו יכולים לפרסם באופן פומבי בשמכם, ואיננו יכולים לקרוא, לערוך או למחוק סרטונים, תגובות, עוקבים או הודעות קיימים שלכם ב-TikTok.",
          "אנחנו שומרים את אסימוני הגישה והרענון ש-TikTok מנפיקה כדי שנוכל לשלוח את הסרטונים המתוזמנים. האסימונים נשמרים במסד הנתונים שלנו, נגישים לשרתים שלנו בלבד ואינם משותפים עם אף גורם אחר. אפשר לבטל את הגישה בכל עת על ידי ניתוק החשבון במנהל הפרסומים או דרך ההגדרות של TikTok עצמה (הגדרות ופרטיות ← אבטחה ← אפליקציות ושירותים). כשאתם מנתקים חשבון או מוחקים את חשבון ה-0dB.studio שלכם, אנחנו מוחקים את האסימונים ואת נתוני הפרופיל הקשורים אליו.",
        ],
      },
      {
        title: "6. עם מי אנחנו משתפים מידע",
        body: [
          "אנחנו משתפים מידע רק עם ספקי שירות שעוזרים לנו להפעיל את השירות, לפי תנאים שמגבילים את השימוש שלהם בו:",
          "- **אירוח, מסד נתונים ואחסון קבצים** – Vercel מארחת את השירות. בהתאם לאופן הפריסה, נתוני החשבון והפרויקטים נשמרים אצל ספק Postgres מנוהל (כמו Neon או Supabase) או במסד נתונים מוטמע על השרת שלנו, וקובצי האודיו, הקליפים, הגופנים והסרטונים המיוצאים נשמרים ב-Vercel Blob או בדיסק של השרת שלנו. כשנעשה שימוש במסד הנתונים המוטמע ובאחסון המקומי, המידע הזה אינו יוצא מהשרת שלנו.",
          "- **Groq ו-OpenAI** – תמלול דיבור אופציונלי בצד השרת, כמתואר למעלה.",
          "- **Pexels ו-Wikimedia Commons** – חיפוש פוטג' מוכן, כמתואר למעלה.",
          "- **Polar** – רכישה וחיוב מנויים. Polar פועלת כ-Merchant of Record של הרכישות ומעבדת את נתוני התשלום לפי מדיניות הפרטיות שלה.",
          "- **TikTok** – רק כשאתם מחברים חשבון ומתזמנים אליו סרטון.",
          "- **Resend** – שליחת מיילים: הודעות שאתם שולחים דרך טופס יצירת הקשר, תשובות התמיכה ומיילים חיוניים הנוגעים לחשבון.",
          "ייתכן שנמסור מידע גם אם הדין מחייב זאת, כדי להגן על הזכויות, הבטיחות או הרכוש של המשתמשים שלנו או של אחרים, או במסגרת מיזוג, רכישה או מכירת נכסים, ובמקרה כזה מדיניות זו תמשיך לחול על המידע שלכם.",
        ],
      },
      {
        title: "7. שמירת מידע",
        body: [
          "אנחנו שומרים את החשבון ואת תוכן המשתמש שלכם כל עוד החשבון פעיל. אפשר למחוק שירים, קליפים, גופנים, באצ'ים וסרטונים בודדים בכל עת. כשאתם מוחקים את החשבון, אנחנו מוחקים את המידע האישי ואת תוכן המשתמש שלכם מהמערכות הפעילות שלנו תוך 30 יום, למעט רשומות מוגבלות (למשל רשומות חיוב) שעלינו לשמור כדי לעמוד בחובות לפי דין, מס או הנהלת חשבונות. גיבויים נדרסים באופן מחזורי. תוכן שנשמר רק באחסון הדפדפן שלכם נשאר במכשיר שלכם עד שתמחקו אותו.",
        ],
      },
      {
        title: "8. אבטחת מידע",
        body: [
          "אנחנו משתמשים ב-HTTPS לכל התעבורה, בעוגיות סשן חתומות מסוג HTTP-only, בסיסמאות מגובבות, בהצפנה במנוחה במקומות שבהם הספקים שלנו מציעים אותה, ובגישה מינימלית למערכות הייצור. אף שיטת העברה או אחסון אינה מאובטחת לחלוטין, ולכן איננו יכולים להבטיח אבטחה מוחלטת, אבל אנחנו פועלים להגן על המידע שלכם ונודיע לכם על אירוע אבטחה כשהדין מחייב זאת.",
        ],
      },
      {
        title: "9. הזכויות והבחירות שלכם",
        body: [
          "בהתאם למקום מגוריכם (לרבות האזור הכלכלי האירופי, בריטניה, ישראל וקליפורניה), ייתכן שעומדת לכם הזכות לעיין במידע האישי שלכם, לתקן אותו, לקבל עותק שלו או למחוק אותו, להתנגד לעיבודים מסוימים או להגביל אותם, ולחזור בכם מהסכמה. את רוב המידע אפשר לעדכן מעמוד החשבון, ואת כל הזכויות האלה אפשר לממש בפנייה במייל לכתובת {email}. לא נפלה אתכם לרעה בשל מימוש הזכויות. אתם רשאים גם להגיש תלונה לרשות להגנת המידע במדינתכם.",
          "כשה-GDPR חל, אנחנו מעבדים את המידע שלכם לצורך קיום החוזה איתכם (אספקת השירות), לצורך האינטרסים הלגיטימיים שלנו (אבטחה, מניעת הונאות ושיפור השירות), כדי לעמוד בחובות לפי דין, ועל סמך הסכמתכם (למשל כשאתם מחברים את TikTok).",
        ],
      },
      {
        title: "10. העברת מידע בין מדינות",
        body: [
          "הספקים שלנו עשויים לעבד מידע בארצות הברית ובמדינות נוספות. במקרים שבהם הדבר נדרש, אנחנו מסתמכים על אמצעי הגנה מתאימים, כמו הסעיפים החוזיים התקניים של הנציבות האירופית.",
        ],
      },
      {
        title: "11. קטינים",
        body: [
          "השירות אינו מיועד לילדים מתחת לגיל 13 (או מתחת לגיל המינימלי הנדרש במדינתכם), ואיננו אוספים ביודעין מידע אישי עליהם. אם אתם סבורים שילד מסר לנו מידע, פנו אלינו ונמחק אותו.",
        ],
      },
      {
        title: "12. שינויים במדיניות",
        body: [
          `אנחנו עשויים לעדכן מדיניות זו מעת לעת. אם נבצע שינויים מהותיים, נודיע לכם במייל או דרך השירות לפני שייכנסו לתוקף. התאריך "עודכן לאחרונה" שלמעלה מציין מתי המדיניות עודכנה בפעם האחרונה.`,
        ],
      },
      {
        title: "13. יצירת קשר",
        body: ["שאלות או בקשות בנושא פרטיות אפשר לשלוח לכתובת {email}."],
      },
    ],
  },
  terms: {
    metaTitle: "תנאי שימוש · 0dB.studio",
    metaDescription: "התנאים שחלים על השימוש שלכם ב-0dB.studio.",
    title: "תנאי שימוש",
    intro: [
      `תנאי שימוש אלה ("התנאים") חלים על הגישה שלכם ל-0dB.studio ועל השימוש בו, לרבות האתר, הסטודיו המקוון, אפליקציית ה-iPhone והשירותים הנלווים שלנו ("השירות"). {operator}ביצירת חשבון או בשימוש בשירות אתם מסכימים לתנאים אלה ול[מדיניות הפרטיות](/privacy-policy) שלנו. אם אינכם מסכימים, אל תשתמשו בשירות.`,
    ],
    sections: [
      {
        title: "1. כשירות וחשבונות",
        body: [
          "כדי להשתמש בשירות עליכם להיות בני 13 לפחות (או בגיל ההסכמה הדיגיטלית המינימלי במדינתכם), ובגיל שמאפשר לכם להתקשר בחוזה מחייב במקום מגוריכם, או לקבל אישור מהורה או מאפוטרופוס. אתם אחראים לנכונות פרטי החשבון, לשמירה על סודיות הסיסמה ולכל פעילות שמתבצעת בחשבון שלכם. אם אתם חושדים בשימוש לא מורשה, עדכנו אותנו מיד בכתובת {email}.",
        ],
      },
      {
        title: "2. השירות",
        body: [
          "0dB.studio מאפשר לכם להעלות מוזיקה ופוטג', לזהות ביטים ולתמלל מילים באופן אוטומטי, ליצור באצ'ים של סרטונים עם כתוביות, לערוך ולייצא אותם, ליצור גופני כתוביות, ולשלוח סרטונים לחשבונות TikTok מחוברים (לבחירתכם). תמלול המילים עשוי לרוץ בדפדפן במכשיר שלכם או, כשהאפשרות מופעלת, דרך ספק תמלול דיבור צד שלישי. הפיצ'רים עשויים להשתנות עם הזמן, וחלקם זמינים רק בתוכניות בתשלום. תוצרים אוטומטיים כמו זיהוי ביטים ותמלול מילים עלולים לכלול טעויות; באחריותכם לבדוק את הסרטונים לפני שאתם מפרסמים אותם.",
        ],
      },
      {
        title: "3. התוכן שלכם",
        body: [
          `כל הזכויות שיש לכם באודיו, בווידאו, בתמונות, במילים, בגופנים ובכל חומר אחר שאתם מעלים או יוצרים ("תוכן משתמש") נשארות שלכם. אתם מעניקים לנו רישיון עולמי, לא בלעדי וללא תמלוגים לארח, לאחסן, להעתיק, לעבד, להמיר, לתמלל ולהציג את תוכן המשתמש שלכם אך ורק לצורך הפעלת השירות, אבטחתו ואספקתו לכם, לרבות שליחתו לספקי השירות המתוארים במדיניות הפרטיות ולפלטפורמות הצד השלישי שתבחרו. הרישיון מסתיים כשאתם מוחקים את התוכן או את החשבון, למעט עותקים שנשמרים בגיבויים שגרתיים לזמן מוגבל או כנדרש לפי דין.`,
          "אתם מצהירים ומתחייבים ש:",
          "- יש לכם בעלות או כל הזכויות, הרישיונות וההרשאות הנדרשים בתוכן המשתמש שלכם, לרבות ההקלטה (המאסטר), היצירה המוזיקלית וכל פוטג', דמות או גופן שמופיעים בו;",
          "- תוכן המשתמש שלכם והשימוש שלכם בשירות אינם מפרים זכויות קניין רוחני, זכויות פרסום או זכויות פרטיות של אף אדם; וכן",
          "- תוכן המשתמש שלכם עומד בתנאים אלה ובדין החל.",
        ],
      },
      {
        title: "4. שימוש מותר",
        body: [
          "אתם מתחייבים שלא:",
          "- להעלות תוכן שאין לכם זכויות בו, או תוכן בלתי חוקי, משמיץ, מטריד, שוטם, מנצל מינית או מעודד אלימות;",
          "- להשתמש בשירות כדי לשלוח ספאם, להטעות או להתחזות לאדם או לאמן כלשהו;",
          "- להפריע לשירות או לשבש אותו, לבדוק או לנסות לנצל את נקודות התורפה שלו ללא רשות, או לעקוף מגבלות קצב, מגבלות תוכנית או אמצעי אבטחה;",
          "- לגרד (scraping), לבצע הנדסה לאחור או למכור מחדש את השירות, או להשתמש בו כדי לבנות מוצר מתחרה; או",
          "- להשתמש בחיבורים לצדדים שלישיים, לרבות TikTok, באופן שמפר את התנאים, הנחיות הקהילה או המדיניות של אותה פלטפורמה.",
          "אנחנו רשאים להסיר תוכן או להשעות חשבונות שלגביהם יש לנו יסוד סביר להניח שהם מפרים את התנאים.",
        ],
      },
      {
        title: "5. שירותי צד שלישי",
        body: [
          "השירות מתחבר לצדדים שלישיים כמו TikTok (חיבור חשבון ושליחת טיוטות), Groq ו-OpenAI (תמלול דיבור אופציונלי), Vercel (אירוח ואחסון קבצים ב-Vercel Blob), Pexels ו-Wikimedia Commons (פוטג' מוכן), Resend (שליחת מיילים) ו-Polar (תשלומים). השימוש שלכם בשירותים אלה כפוף לתנאים ולמדיניות הפרטיות שלהם, ואיננו אחראים להם. כשאתם מחברים את TikTok, אתם מאשרים לנו לשלוח את הסרטונים שתזמנתם לתיבת הדואר של אותו חשבון כטיוטות; אתם מחליטים אם ומתי לפרסם אותם. אפשר להתנתק בכל עת.",
          "הפוטג' המוכן שמוצע בשירות מגיע מ-Pexels, לפי רישיון Pexels, ומ-Wikimedia Commons, לפי הרישיון החופשי שבחר כל יוצר (כמו Creative Commons). חלק מהרישיונות האלה מחייבים לתת קרדיט ליוצר. השירות מציג את פרטי הקרדיט לכל קליפ; באחריותכם לשמור על הקרדיט ולעמוד בתנאי הרישיון כשאתם מפרסמים סרטונים שכוללים את הפוטג'.",
        ],
      },
      {
        title: "6. תוכניות, תשלומים וביטול",
        body: [
          "חלק מהפיצ'רים דורשים מנוי בתשלום. הרכישות מעובדות על ידי Polar, שפועלת כ-Merchant of Record והיא המוכרת הרשומה של ההזמנה שלכם; תנאי Polar חלים על העסקה, ו-Polar מטפלת בעיבוד התשלום, בהפקת החשבוניות ובמס המכירה או במע״מ החלים. המנויים מתחדשים אוטומטית בסוף כל תקופת חיוב (חודשית או שנתית) במחיר התקף באותה עת, עד שתבטלו. אפשר לבטל בכל עת מעמוד החשבון; הביטול נכנס לתוקף בסוף תקופת החיוב הנוכחית, והגישה נשמרת לכם עד אז. למעט אם הדין מחייב אחרת או אם צוין אחרת בעת הרכישה, התשלומים אינם ניתנים להחזר. אנחנו רשאים לשנות מחירים או מגבלות תוכנית בהודעה מוקדמת סבירה; השינויים יחולו מתקופת החיוב הבאה שלכם.",
          "לתוכניות חינמיות ולתקופות ניסיון עשויות להיות מגבלות על ייצואים, על גודל הבאצ'ים או על פיצ'רים, ואנחנו רשאים לשנות או להפסיק הצעות חינמיות בכל עת.",
        ],
      },
      {
        title: "7. הקניין הרוחני שלנו",
        body: [
          "השירות, לרבות התוכנה, העיצוב, סגנונות הכתוביות, התבניות והמיתוג, הוא בבעלותנו ובבעלות מעניקי הרישיון שלנו ומוגן בדיני קניין רוחני. בכפוף לתנאים אלה, אנחנו מעניקים לכם רישיון מוגבל, לא בלעדי, שאינו ניתן להעברה וניתן לביטול להשתמש בשירות. אתם רשאים לפרסם בחופשיות את הסרטונים שאתם מייצאים, בכפוף לזכויות שלכם בתוכן המשתמש שבבסיסם ולתנאי הרישיון של כל פוטג' מוכן.",
        ],
      },
      {
        title: "8. תלונות על הפרת זכויות יוצרים",
        body: [
          "אנחנו מכבדים זכויות קניין רוחני. אם אתם סבורים שתוכן בשירות מפר את זכויות היוצרים שלכם, שלחו הודעה לכתובת {email} שכוללת: פרטי התקשרות, תיאור של היצירה, מיקום החומר בשירות, הצהרה שאתם מאמינים בתום לב שהשימוש אינו מורשה, הצהרה שהפרטים בהודעה נכונים ושאתם בעלי הזכויות או מורשים לפעול בשמם, וחתימה פיזית או אלקטרונית. אנחנו רשאים לסגור חשבונות של מפרים חוזרים.",
        ],
      },
      {
        title: "9. סיום",
        body: [
          "אתם רשאים להפסיק להשתמש בשירות ולמחוק את החשבון בכל עת. אנחנו רשאים להשעות או להפסיק את הגישה שלכם אם הפרתם את התנאים הפרה מהותית, אם הדין מחייב זאת, או אם המשך אספקת השירות לכם ייצור סיכון משפטי או אבטחתי. סעיפים שמטבעם אמורים לחול גם לאחר הסיום (לרבות בעלות, הסתייגויות, הגבלת אחריות ושיפוי) ימשיכו לחול.",
        ],
      },
      {
        title: "10. הסתייגויות",
        body: [
          `השירות ניתן "כמות שהוא" (AS IS) ו"כפי שהוא זמין" (AS AVAILABLE), ללא אחריות מכל סוג, מפורשת, משתמעת או סטטוטורית, לרבות אחריות לסחירות, להתאמה למטרה מסוימת, לבעלות ולאי-הפרה. איננו מתחייבים שהשירות יפעל ללא הפרעות או ללא תקלות, שהתמלולים או זיהוי הביטים יהיו מדויקים, או שסרטון כלשהו ישיג חשיפה או תוצאה מסוימת בפלטפורמה כלשהי.`,
        ],
      },
      {
        title: "11. הגבלת אחריות",
        body: [
          "במידה המרבית המותרת לפי דין, לא נישא באחריות לכל נזק עקיף, אגבי, מיוחד, תוצאתי או עונשי, או לכל אובדן רווחים, הכנסות, נתונים או מוניטין, שנובע מהשימוש שלכם בשירות או קשור אליו. האחריות הכוללת שלנו לכל תביעה הנוגעת לשירות לא תעלה על הגבוה מבין הסכום ששילמתם לנו ב-12 החודשים שקדמו לתביעה לבין 50 דולר ארה״ב. יש תחומי שיפוט שאינם מתירים הגבלות כאלה, ולכן ייתכן שהן לא יחולו עליכם.",
        ],
      },
      {
        title: "12. שיפוי",
        body: [
          "אתם מתחייבים לשפות אותנו ולפטור אותנו מאחריות בגין תביעות, נזקים והוצאות (לרבות שכר טרחת עורכי דין סביר) שנובעים מתוכן המשתמש שלכם, מהשימוש שלכם בשירות, או מהפרה שלכם של תנאים אלה או של זכויות של צד שלישי כלשהו.",
        ],
      },
      {
        title: "13. שינויים בתנאים",
        body: [
          "אנחנו עשויים לעדכן תנאים אלה מעת לעת. אם נבצע שינויים מהותיים, נודיע לכם במייל או דרך השירות לפני שייכנסו לתוקף. המשך השימוש בשירות לאחר כניסת השינויים לתוקף מהווה הסכמה לתנאים המעודכנים.",
        ],
      },
      {
        title: "14. כללי",
        body: [
          "תנאים אלה הם ההסכם המלא בינכם לבינינו בנוגע לשירות. אם הוראה כלשהי תימצא בלתי ניתנת לאכיפה, יתר ההוראות יישארו בתוקף. אי-אכיפה של הוראה מצדנו אינה מהווה ויתור עליה. אינכם רשאים להמחות את התנאים ללא הסכמתנו; אנחנו רשאים להמחות אותם במסגרת מיזוג, רכישה או מכירת נכסים. דבר בתנאים אלה אינו גורע מזכויות שעומדות לכם לפי דיני הגנת הצרכן הקוגנטיים במקום מגוריכם.",
        ],
      },
      {
        title: "15. יצירת קשר",
        body: ["שאלות על תנאים אלה אפשר לשלוח לכתובת {email}."],
      },
    ],
  },
};

const messages = { en, he };
export default messages;
