import { argbFromHex, Hct, hexFromArgb } from '@material/material-color-utilities';
import type { CSSProperties } from 'react';

const cache = new Map<string, CSSProperties>();

/**
 * Folder colours are free user hex. Showing them raw puts saturated, off-palette colour in
 * the shell, so keep only the hue and redraw it at Material's icon tones: 40 on light, 80 on
 * dark, with chroma capped so every folder sits in the same tonal family as the theme.
 * Returns custom properties for the `.folder-tint` class.
 */
export function folderTint(hex: string | null | undefined): CSSProperties | undefined {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return undefined;
  const hit = cache.get(hex);
  if (hit) return hit;
  const { hue, chroma } = Hct.fromInt(argbFromHex(hex));
  const c = Math.min(chroma, 48);
  const style = {
    '--folder-light': hexFromArgb(Hct.from(hue, c, 40).toInt()),
    '--folder-dark': hexFromArgb(Hct.from(hue, c, 80).toInt()),
  } as CSSProperties;
  cache.set(hex, style);
  return style;
}
