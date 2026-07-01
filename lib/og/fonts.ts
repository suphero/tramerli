import "server-only";
// Satori font verisi ister (TTF ArrayBuffer). Base64 modülleri Worker bundle'ına
// gömülü — dev/preview/prod'da fetch'siz, deterministik. Decode maliyeti tek sefer.
import { PLEX_SANS_400_B64 } from "./fonts/plex-sans-400";
import { PLEX_SANS_700_B64 } from "./fonts/plex-sans-700";

function decode(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

type OgFont = { name: string; data: ArrayBuffer; weight: 400 | 700; style: "normal" };
let cached: OgFont[] | null = null;

export function ogFonts(): OgFont[] {
  if (!cached) {
    cached = [
      { name: "IBM Plex Sans", data: decode(PLEX_SANS_400_B64), weight: 400, style: "normal" },
      { name: "IBM Plex Sans", data: decode(PLEX_SANS_700_B64), weight: 700, style: "normal" },
    ];
  }
  return cached;
}
