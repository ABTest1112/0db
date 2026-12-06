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

// `key` indexes the "common" namespace (nav.* / footer.*); `label` is the English fallback.
export const navLinks = [
  { href: "/pricing", label: "Pricing", key: "pricing" },
  { href: "/about", label: "About", key: "about" },
  { href: "/contact", label: "Contact", key: "contact" },
] as const;

export const footerColumns = [
  { key: "create", links: [{ href: "/", label: "Studio", key: "studio", group: "nav" }] },
  {
    key: "company",
    links: [
      { href: "/pricing", label: "Pricing", key: "pricing", group: "nav" },
      { href: "/about", label: "About", key: "about", group: "nav" },
      { href: "/contact", label: "Contact", key: "contact", group: "nav" },
    ],
  },
  {
    key: "legal",
    links: [
      { href: "/privacy-policy", label: "Privacy Policy", key: "privacy", group: "footer" },
      { href: "/terms", label: "Terms", key: "terms", group: "footer" },
    ],
  },
] as const;

type FooterLink = (typeof footerColumns)[number]["links"][number];
export const footerLinks: FooterLink[] = footerColumns.flatMap((c): readonly FooterLink[] => c.links);
