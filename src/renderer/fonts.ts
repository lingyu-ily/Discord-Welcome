import fs from 'node:fs';
import path from 'node:path';
import { GlobalFonts } from '@napi-rs/canvas';

const PRIMARY_FONT_FAMILY = 'WelcomeSans';
let initialized = false;
let resolvedFamilyChain = 'sans-serif';

const CANDIDATE_SYSTEM_FONTS = [
  // Linux Docker (fonts-noto-cjk)
  '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
  '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',
  '/usr/share/fonts/truetype/noto/NotoSansTC-Regular.ttf',
  '/usr/share/fonts/truetype/noto/NotoSansTC-Bold.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  // Windows local development (Microsoft JhengHei / Segoe UI)
  'C:\\Windows\\Fonts\\msjh.ttc',
  'C:\\Windows\\Fonts\\msjhbd.ttc',
  'C:\\Windows\\Fonts\\segoeui.ttf',
  'C:\\Windows\\Fonts\\segoeuib.ttf',
  // macOS fallback
  '/System/Library/Fonts/PingFang.ttc',
];

export function initFonts(dataDir?: string): string {
  if (initialized) {
    return resolvedFamilyChain;
  }
  initialized = true;

  const registeredNames: string[] = [];

  if (dataDir) {
    const customFontsDir = path.join(dataDir, 'fonts');
    if (fs.existsSync(customFontsDir)) {
      for (const file of fs.readdirSync(customFontsDir)) {
        if (!/\.(ttf|otf|ttc)$/i.test(file)) continue;
        const full = path.join(customFontsDir, file);
        try {
          if (GlobalFonts.registerFromPath(full, PRIMARY_FONT_FAMILY)) {
            if (!registeredNames.includes(PRIMARY_FONT_FAMILY)) {
              registeredNames.push(PRIMARY_FONT_FAMILY);
            }
          }
        } catch {
          // Ignore invalid font files
        }
      }
    }
  }

  for (const fontPath of CANDIDATE_SYSTEM_FONTS) {
    if (!fs.existsSync(fontPath)) continue;
    try {
      if (GlobalFonts.registerFromPath(fontPath, PRIMARY_FONT_FAMILY)) {
        if (!registeredNames.includes(PRIMARY_FONT_FAMILY)) {
          registeredNames.push(PRIMARY_FONT_FAMILY);
        }
      }
    } catch {
      // Ignore registration failure for unsupported TTC sub-collections
    }
  }

  resolvedFamilyChain =
    registeredNames.length > 0
      ? `"${PRIMARY_FONT_FAMILY}", "Noto Sans CJK TC", "Microsoft JhengHei", sans-serif`
      : '"Noto Sans CJK TC", "Microsoft JhengHei", sans-serif';

  return resolvedFamilyChain;
}

export function getFontFamily(): string {
  if (!initialized) {
    initFonts();
  }
  return resolvedFamilyChain;
}
