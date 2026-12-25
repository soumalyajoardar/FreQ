# Summary: Avengers: Doomsday & Minecraft Custom Themes

## Implemented
- **Avengers: Doomsday (`custom:doomsday`, [doomsday.freq-theme.json](file:///s:/PROJECTS/WAVE/Windows/examples/themes/doomsday.freq-theme.json))**:
  - Rebuilt around the Doctor Doom aesthetic: dark obsidian gunmetal (`#070b09` / `#111a15`), Latverian emerald energy accent (`#22c55e` / `#34d399`), brushed titanium highlights, silver-mint text (`#e7f3ec`), bold steel typography, sharp armored corners (`4px`–`12px`), `armor` sidebar icon pack (`Shield`, `Compass`, `Boxes`, `Hexagon`, `Zap`), inline **Doom Mask** SVG brand badge (`doom`), emerald diamond active nav marker, and subtle drifting emerald/silver star sparks.
  - Added seamless upgrade logic in `seedBuiltinCustomThemes()` (`src/services/theme.ts`) so untouched `FreQ` copies of the earlier lava-orange Doomsday automatically upgrade to the emerald/steel Avengers: Doomsday theme.
- **Minecraft (`custom:minecraft`, [minecraft.freq-theme.json](file:///s:/PROJECTS/WAVE/Windows/examples/themes/minecraft.freq-theme.json))**:
  - Built an Overworld / Deepslate dark theme (`#121512` / `#1d231c`) with Creeper Emerald (`#57d147`), Diamond Cyan (`#38bdf8`), Gold Ore (`#facc15`), and crisp stone-white text (`#f0f5ea`).
  - Changed typography cleanly within offline/CSP bounds: `"Trebuchet MS", "Segoe UI", sans-serif` body + `"Cascadia Mono", Consolas, monospace` voxel display headings & monospace labels (`scale: 0.98`, `headingWeight: 800`, uppercase wordmark).
  - Applied blocky `2px`–`4px` voxel radii, 3D pixel-bevel highlights, stone pixel grid background texture, grass-block emerald top stripes (`custom-theme.css`), `minecraft` icon pack (`Box`, `Compass`, `Boxes`, `Pickaxe`, `Gem`, `Disc`, `Hammer`), and inline **Creeper Pixel** SVG badge (`creeper`).
  - Left falling particles & corner decor disabled (`effects.preset: 'none'`, `decor.type: 'none'`) for a clean visual surface.

## Verification
- `npx tsc --noEmit` and `npm run build`: passed with zero errors.
- `verify-themes-v2.mjs`:
  - `doomsday.freq-theme.json`: valid v2 (`stars/stars`), text contrast `15.59:1`, button contrast `8.15:1`.
  - `minecraft.freq-theme.json`: valid v2 (`none/none`), text contrast `14.48:1`, button contrast `9.17:1`.
  - Verified upgrade from old `doomsday` seed (`#ff5e36` -> `#22c55e`) and automatic seeding of `custom:minecraft`.
