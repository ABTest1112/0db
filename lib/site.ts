// Brand + legal identity. Change these to your own details before going live.
export const site = {
  name: "0dB.studio",
  tagline: "Built for everything after the music is made.",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "support@example.com",
  operator: process.env.NEXT_PUBLIC_OPERATOR_LINE ?? "",
  instagram: "https://www.instagram.com/0db.stu/",
  appStore: process.env.NEXT_PUBLIC_APP_STORE_URL ?? "",
  artistCount: 4179,
  rating: { value: 4.8, count: 75 },
};

export const navLinks = [
  { href: "/pricing", label: "Pricing" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

export const footerLinks = [
  { href: "/", label: "Studio" },
  { href: "/pricing", label: "Pricing" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms" },
];
