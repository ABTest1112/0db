import { Anton, Archivo_Black, Bebas_Neue, Inter, Permanent_Marker, Playfair_Display, Space_Mono } from "next/font/google";

// Caption fonts available to every video. Ids are stored in BatchSettings.fonts / VideoSpec.font.
const inter = Inter({ subsets: ["latin"], weight: ["800"], display: "swap" });
const anton = Anton({ subsets: ["latin"], weight: "400", display: "swap" });
const bebas = Bebas_Neue({ subsets: ["latin"], weight: "400", display: "swap" });
const archivo = Archivo_Black({ subsets: ["latin"], weight: "400", display: "swap" });
const playfair = Playfair_Display({ subsets: ["latin"], weight: ["800"], display: "swap" });
const marker = Permanent_Marker({ subsets: ["latin"], weight: "400", display: "swap" });
const mono = Space_Mono({ subsets: ["latin"], weight: ["700"], display: "swap" });

export type BuiltinFont = {
  id: string;
  label: string;
  family: string;
  weight: number;
  className: string;
};

export const BUILTIN_FONTS: BuiltinFont[] = [
  { id: "Inter", label: "Inter", family: inter.style.fontFamily, weight: 800, className: inter.className },
  { id: "Anton", label: "Anton", family: anton.style.fontFamily, weight: 400, className: anton.className },
  { id: "Bebas Neue", label: "Bebas Neue", family: bebas.style.fontFamily, weight: 400, className: bebas.className },
  { id: "Archivo Black", label: "Archivo Black", family: archivo.style.fontFamily, weight: 400, className: archivo.className },
  {
    id: "Playfair Display",
    label: "Playfair",
    family: playfair.style.fontFamily,
    weight: 800,
    className: playfair.className,
  },
  {
    id: "Permanent Marker",
    label: "Marker",
    family: marker.style.fontFamily,
    weight: 400,
    className: marker.className,
  },
  { id: "Space Mono", label: "Space Mono", family: mono.style.fontFamily, weight: 700, className: mono.className },
];

export const DEFAULT_FONTS = ["Inter", "Anton", "Bebas Neue", "Archivo Black"];

export function getBuiltinFont(id: string): BuiltinFont {
  return BUILTIN_FONTS.find((f) => f.id === id) ?? BUILTIN_FONTS[0];
}
