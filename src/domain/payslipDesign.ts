export const PAYSLIP_TEMPLATES = [
  { id: "classic", name: "Classic", description: "Ruled table with year-to-date totals" },
  { id: "simple", name: "Simple", description: "Black and white, best for printing" },
  { id: "branded", name: "Branded", description: "Your colour, with take-home pay first" },
] as const;

export type PayslipTemplate = (typeof PAYSLIP_TEMPLATES)[number]["id"];

export interface PayslipDesign {
  template: PayslipTemplate;
  accentColor: string;
  showEmployerCost: boolean;
  logo: string | null;
}

export const defaultPayslipDesign: PayslipDesign = {
  template: "classic",
  accentColor: "#1a3a6b",
  showEmployerCost: false,
  logo: null,
};

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const IMAGE_DATA_URL = /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i;
const MIN_CONTRAST_WITH_WHITE = 4.5;

export function parsePayslipDesign(stored: unknown): PayslipDesign {
  const value = (stored && typeof stored === "object" ? stored : {}) as Partial<Record<keyof PayslipDesign, unknown>>;
  const template = PAYSLIP_TEMPLATES.find((t) => t.id === value.template);
  return {
    template: template?.id ?? defaultPayslipDesign.template,
    accentColor:
      typeof value.accentColor === "string" && HEX_COLOR.test(value.accentColor)
        ? value.accentColor
        : defaultPayslipDesign.accentColor,
    showEmployerCost: value.showEmployerCost === true,
    logo: typeof value.logo === "string" && IMAGE_DATA_URL.test(value.logo) ? value.logo : null,
  };
}

type Rgb = [number, number, number];

const toRgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const toHex = (rgb: Rgb) => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;
const mixWithWhite = (rgb: Rgb, share: number) => toHex(rgb.map((c) => c * share + 255 * (1 - share)) as Rgb);

function contrastWithWhite(rgb: Rgb): number {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

export function accentPalette(accentColor: string) {
  let rgb = toRgb(accentColor);
  while (contrastWithWhite(rgb) < MIN_CONTRAST_WITH_WHITE) rgb = rgb.map((c) => c * 0.95) as Rgb;
  return { strong: toHex(rgb), tint: mixWithWhite(rgb, 0.08), line: mixWithWhite(rgb, 0.3) };
}
