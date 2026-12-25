# Quick Plan: Avengers Doomsday & Minecraft Custom Themes

## Goal
1. Rebuild the `doomsday` built-in theme (`custom:doomsday` and `examples/themes/doomsday.freq-theme.json`) around the **Avengers: Doomsday** (Doctor Doom) aesthetic: dark armored gunmetal/obsidian canvas, vivid Latverian emerald green accents (`#22c55e` / `#10b981`), brushed silver-mint typography, sharp armored edges, armored/Doom icon pack & inline Doctor Doom mask badge, and subtle emerald arcane sparks.
2. Add a built-in **Minecraft** custom theme (`custom:minecraft` and `examples/themes/minecraft.freq-theme.json`) with distinct blocky/monospace typography (`Cascadia Mono` / `Consolas` display + bold pixel-weight headings), sharp voxel corners (`2px`–`4px`), overworld moss/deepslate/emerald/diamond palette, 3D beveled pixel GUI accents, inline Creeper pixel badge + Minecraft nav icon pack (`Box`, `Compass`, `Boxes`, `Pickaxe`, `Gem`, `Disc`, `Hammer`), and clean canvas with zero falling particles (`effects.preset: 'none'`, `decor.type: 'none'`).

## Tasks
1. Write quick plan and advance workflow tracking.
2. Extend `CustomNavIconPack` (`minecraft`, `armor`) and `CustomBrandBadge` (`creeper`, `doom`) in `theme.ts`, `themeStudio.ts`, `ThemeIconSet.tsx`, and `docs/CUSTOM-THEMES.md`.
3. Update `BUILTIN_CUSTOM_SOURCES` & `seedBuiltinCustomThemes()` in `src/services/theme.ts` so:
   - Existing untouched `doomsday` copies upgrade cleanly from old lava-orange to Avengers: Doomsday emerald/steel.
   - `minecraft` seeds cleanly for all users.
4. Update `examples/themes/doomsday.freq-theme.json` and create `examples/themes/minecraft.freq-theme.json`.
5. Update `src/styles/custom-theme.css` with scoped Avengers: Doomsday armor styling and Minecraft 3D pixel bevels / overworld turf highlights / crisp typography accents.
6. Verify WCAG contrast (`>= 4.5:1`), `tsc`, `npm run build`, and Node validation script.
