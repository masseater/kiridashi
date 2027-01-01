import { defineTheme } from "@r_masseater/plover/theme";

/** @hime5 kiridashi-web.theme.gray */
const GRAY = {
  desk: { lightness: 0.225, chroma: 0.004, hue: 250 },
  panel: { lightness: 0.265, chroma: 0.004, hue: 250 },
  raised: { lightness: 0.32, chroma: 0.005, hue: 250 },
  line: { lightness: 0.36, chroma: 0.005, hue: 250 },
  input: { lightness: 0.61, chroma: 0.006, hue: 250 },
  quiet: { lightness: 0.76, chroma: 0.006, hue: 250 },
  ink: { lightness: 0.95, chroma: 0.003, hue: 90 },
  night: { lightness: 0.2, chroma: 0.01, hue: 80 },
} as const;

/** @hime5 kiridashi-web.theme.pencil */
const PENCIL = {
  mark: { lightness: 0.82, chroma: 0.13, hue: 80 },
  wash: { lightness: 0.36, chroma: 0.045, hue: 80 },
  washInk: { lightness: 0.93, chroma: 0.06, hue: 85 },
} as const;

/** @hime5 kiridashi-web.theme.signal */
const SIGNAL = {
  red: { lightness: 0.74, chroma: 0.14, hue: 25 },
  orange: { lightness: 0.78, chroma: 0.13, hue: 55 },
  green: { lightness: 0.77, chroma: 0.11, hue: 155 },
} as const;

/**
 * @hime5 kiridashi-web.theme.theme
 * @stability experimental
 */
export const theme = defineTheme({
  colorScheme: "dark",
  dark: {
    background: GRAY.desk,
    foreground: GRAY.ink,
    card: { surface: GRAY.panel, foreground: GRAY.ink },
    popover: { surface: GRAY.raised, foreground: GRAY.ink, border: GRAY.input },
    primary: { surface: PENCIL.mark, foreground: GRAY.night, text: PENCIL.mark },
    secondary: { surface: GRAY.raised, foreground: GRAY.ink },
    muted: { surface: GRAY.raised, foreground: GRAY.quiet },
    accent: { surface: PENCIL.wash, foreground: PENCIL.washInk },
    destructive: { surface: SIGNAL.red, foreground: GRAY.night, text: SIGNAL.red },
    warning: { surface: SIGNAL.orange, foreground: GRAY.night, text: SIGNAL.orange },
    success: { surface: SIGNAL.green, foreground: GRAY.night, text: SIGNAL.green },
    border: GRAY.line,
    input: GRAY.input,
    ring: PENCIL.mark,
  },
  series: {
    "voice-1": { dark: { lightness: 0.76, chroma: 0.11, hue: 20 } },
    "voice-2": { dark: { lightness: 0.78, chroma: 0.1, hue: 230 } },
    "voice-3": { dark: { lightness: 0.8, chroma: 0.11, hue: 130 } },
    "voice-4": { dark: { lightness: 0.76, chroma: 0.11, hue: 310 } },
    "voice-5": { dark: { lightness: 0.82, chroma: 0.1, hue: 195 } },
    "voice-6": { dark: { lightness: 0.8, chroma: 0.11, hue: 60 } },
    "voice-7": { dark: { lightness: 0.74, chroma: 0.11, hue: 275 } },
    "voice-8": { dark: { lightness: 0.86, chroma: 0.1, hue: 105 } },
    "voice-9": { dark: { lightness: 0.78, chroma: 0.1, hue: 350 } },
    "voice-rest": { dark: { lightness: 0.62, chroma: 0.006, hue: 250 } },
  },
  radius: "sm",
  density: "compact",
  fonts: { body: "noto-sans-jp", display: "noto-sans-jp" },
});
