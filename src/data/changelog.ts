// Release notes shown by the "What's new" window after an update.
//
// Add an entry for every shipped version. The window is keyed on the *build*
// (version + commit), not just the version: re-uploading a release under the
// same number, or reinstalling a build the user already dismissed, must still
// surface the notes.
export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  items: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '4.2.8',
    date: '2026-12-30',
    title: 'Voice search, Google Drive sync, unavailable-song reasons & multi-resolution UI polish',
    items: [
      'Voice recognition search: speak a song or artist right from the top bar or Search page using built-in offline Windows Speech Recognition (with Web Speech fallback).',
      'Plain-English unavailable song reasons: when a track cannot play, FreQ explains why JioSaavn or yt-dlp extraction failed in simple words instead of showing a generic error.',
      'Optional Google Account & Drive sync: sign in via PKCE loopback OAuth in Settings -> Google Account & Sync to merge liked songs, playlists, and followed artists into a hidden freq_library.json file in your own Google Drive app folder ($0 server storage; bring your own Google Cloud Desktop OAuth Client ID).',
      'Multi-resolution layout & overlap fixes across 1024x700, 1280x720, and 1440x900: softened corner seasonal props behind glass/dock controls so nothing is obscured, refactored the Home hero banner to prevent text-collage collision, fixed Search row overflow at 1024px, replaced the duplicate select dropdown arrow with a single SVG chevron, widened Custom themes cards to stop title truncation, boosted Light-mode top-bar output pill contrast, and removed the unnecessary YOUR LIBRARY sidebar scrollbar.',
      'FreQ Android v4.2.8 ships in the same GitHub release (FreQ-Android-4.2.8.apk).',
    ],
  },
  {
    version: '4.2.7',
    date: '2026-12-28',
    title: 'YouTube Music RDAMVM autoplay, language matching, playlist wrap & UI polish',
    items: [
      'YouTube Music RDAMVM autoplay engine: queries both the active seed and last completed track in parallel with co-listening consensus boosting, enforces a 3-track minimum artist gap so the same artist never plays back-to-back, and demotes extreme duration outliers.',
      'Dynamic Queue & Radio Tuner: skipping early pushes that artist to the back of the tail, two consecutive early skips rebuild the unplayed queue around the track you land on, and new All / Familiar / Discover / Popular / Deep cuts pills retune Up Next live during autoplay.',
      'Autoplay variation & language consistency: replaying a seed rotates out recently queued tracks while keeping the same vibe, and Hindi, Punjabi, Bengali, English, Korean, and Japanese tracks stay in same-language tiers (mixing only when candidates run thin).',
      'Playlist-only wrap & random finish: starting from a middle track (e.g. #5 of 10) plays 5-10 then wraps 1-4; starting directly at the last track plays random unplayed tracks with zero repeats until all finish (albums stop normally at the end).',
      'Desktop UI polish: lifted muted text contrast past WCAG AA in Dark and Light modes, switched Home mood headlines to italic Instrument Serif with dominant-color ambient tinting, turned Recently played into a compact quick-resume grid (up to 10 tracks), flattened secondary controls, calmed the sidebar, trimmed the dock to 84px with a portaled Audio & tools popover (no dot overlay on the slider icon), added scrubber hover timestamps, and upgraded Now Playing context and artwork scaling.',
    ],
  },
  {
    version: '4.2.6',
    date: '2026-12-28',
    title: 'Exact JioSaavn matching, endless autoplay & one-click save playlist',
    items: [
      'Exact title and artist matching on JioSaavn: playback now requires an exact cleaned core title, matching credited artists (checked strictly against artist metadata, never title text), compatible duration, and no unmatched bracket descriptors or unrequested variants.',
      'Removed the relaxed duration retry bypass on Windows: whenever JioSaavn does not carry the exact song shown on the thumbnail, FreQ fetches the exact YouTube video ID via local yt-dlp without altering existing fallback behavior.',
      'Endless autoplay: Up Next now refills automatically before running low (multi-seed watch-radio chain, regional discovery fallback, and last-resort older-track recycling) and continues even with Repeat Off.',
      'One-click Save listened autoplay as playlist: click Save (N) in Up Next or the Now Playing queue panel to save only the songs you have actually listened to up to the current track.',
      'Removed the "This session" section from Library.',
    ],
  },
  {
    version: '4.2.5',
    date: '2026-12-27',
    title: 'Accurate studio matching, tighter Vibe Match autoplay & combined Android release',
    items: [
      'Stricter studio audio matching: JioSaavn and fallback matching now reject vocal-only, acapella, stem, relight, rework, refix, bootleg, unplugged, VIP, wedding, synthwave, binaural, 16D/3D, chipmunk, jukebox, nonstop, and compilation variants (fixes songs like Alfaaz matching a "- Vocals" upload instead of the original).',
      'JioSaavn self-healing lookup: tracks whose saved duration was missing or drifted retry the same strict title, artist, and variant check without the duration gate so clean studio audio still resolves.',
      'Tighter Vibe Match autoplay: YouTube Music watch-radio tracks lead Up Next, personal affinity stays bounded so unrelated library moods do not take over, distinctive non-Latin scripts only apply script bonuses, stop-words and bracketed metadata are ignored for title similarity, and remix/cover echoes of the current title are blocked.',
      'Thumbnail & duration cleanup: normalized protocol-relative and HTTP artwork URLs to HTTPS, stopped inventing a fake 194-second fallback duration when track length is unknown, and preferred clean YouTube Music matches when seeding watch radios.',
      'FreQ Android v4.2.5 ships in the same GitHub release (FreQ-Android-4.2.5.apk).',
    ],
  },
  {
    version: '4.2.4',
    date: '2026-12-25',
    title: 'Theme Studio v2, Cherry Blossom, Avengers: Doomsday, Minecraft & Discord RPC toggle',
    items: [
      'New in-app Theme Studio & freq-theme v2: Settings -> Custom themes now includes an interactive Create / customize studio plus upgraded .freq-theme.json import and export supporting custom colors (with live WCAG contrast checks), falling or rising flowers and particles, corner floral/star artwork, offline-safe font presets and text scaling, icon packs, icon stroke styles, button shapes, custom sidebar markers, glass blur controls, and uploaded PNG/WebP brand badges.',
      'Four new curated built-in themes ready to pick out of the box (and exported under examples/themes): Cherry Blossom (light pastel pink with drifting sakura petals and corner blossom branches), Cherry Blossom Night (dark plum moonlit sakura), Avengers: Doomsday (Doctor Doom Latverian emerald energy, brushed steel panels, Doom Mask badge, and armored icon pack), and Minecraft (Overworld emerald and deepslate surfaces, Cascadia Mono pixel headings, voxel corners, Pickaxe/Box/Disc icons, Creeper badge, and zero falling particles).',
      'New Discord Rich Presence toggle: Settings -> Desktop integration adds a persistent switch to enable or disable Discord activity sharing (including solo playback and Listen Together party status) without restarting.',
      'Now Playing player background restored: brought back the classic blurred album-artwork backdrop in the Now Playing modal and improved light-theme readability across custom theme controls, buttons, timelines, and overlays.',
    ],
  },
  {
    version: '4.2.3',
    date: '2026-12-25',
    title: 'Custom theme import',
    items: [
      'Import your own look with custom themes: Settings → Custom themes lets you import a validated .freq-theme.json file that restyles the whole app — canvas, surfaces, text, accent colour, typography, corner radii and fine-grained theme tokens — with live preview cards and safe one-click delete. Use Copy starter JSON to get a ready-made prompt for Claude, save its reply as a .json file and import it. Importing the same id updates the existing theme, custom themes keep their own dark or light appearance, and built-in accent themes remain accent-only.',
      'Added a custom theme guide (docs/CUSTOM-THEMES.md) and a ready-made example theme (examples/themes/ember-dusk.freq-theme.json) covering the complete file format, validation rules and Claude prompt.',
    ],
  },
  {
    version: '4.2.2',
    date: '2026-12-24',
    title: 'Clean rebuild & project cleanup',
    items: [
      'FreQ 4.2.2 is a clean maintenance rebuild: JioSaavn-first studio audio, audio-only fallback playback, seed-faithful autoplay, Listen Together sync and relevance-ranked search work exactly as in 4.2.1.',
      'Removed stale build artifacts, old installers and APKs, duplicate source snapshots, debug logs and unused code from the project. App features and playback behaviour are unchanged.',
    ],
  },
  {
    version: '4.2.1',
    date: '2026-12-24',
    title: 'Autoplay that stays true to your song, Start radio, Discovery Mix, better search & clean studio audio',
    items: [
      'Fixed autoplay drifting into unrelated songs: Up Next is now built from the YouTube watch radio for the song you are playing, its artist catalogue and seed-matched discovery, so a phonk track continues with phonk and a rock track continues with rock instead of the same regional hits every time.',
      'Regional Home rails no longer leak into autoplay, radio or Discovery Mix. They stay on Home where they belong, and catalog or unrelated library tracks only fill leftover slots when seed-matched candidates run out.',
      'Recommendations now learn from behavior: finishing a song or liking it warms that song and artist for future picks, while skipping early cools them. Recent feedback counts more than old feedback; same artist, same album, shared genre and style tags and matching language script all score higher, while personal affinity stays bounded so a large library cannot hijack every queue.',
      'Queues stay varied: at most two songs per artist and one per album (singles excluded) in a batch, relaxing only when the candidate pool is too small. Loops, covers, slowed edits, remixes and duplicate uploads are kept out.',
      'New Start radio in any song right-click menu: build a fresh, diverse station in the style of the song you picked.',
      'Discovery Mix is rebuilt: fresh finds matched to your taste and kept outside your liked songs, history and playlists, with a soft fallback for tiny libraries. It now unlocks from likes or listening history too and is always visible in Smart mixes.',
      'Search results are relevance-ranked: exact title and artist matches come first, unrequested covers, slowed or nightcore edits, loops and long mixes are pushed down, and duplicate uploads collapse into the best copy. Merged catalog and YouTube results stay in the same consistent order.',
      'Removed the optional online discovery assistant from Settings and cleared any saved key from the device. Autoplay, radio and mixes now run fully on-device.',
      'Alternate playback is now audio-only: when a song\'s original upload cannot be fetched, FreQ falls back only to the same song\'s official audio or streaming catalogue, rejecting music videos, skits and clips with street or dialogue noise, remixes, covers, wrong artists and mismatched lengths. Saved libraries are cleaned automatically so older wrong fallbacks are discarded and resolved again.',
      'Audio now comes from music APIs first: every song is matched against the JioSaavn catalogue (exact title, credited artist and matching length, rejecting covers, remixes and other artists\' tracks) and plays its clean studio audio, including songs opened from YouTube or YouTube Music IDs. YouTube extraction is used only when JioSaavn does not carry the song.',
      'Fallback matching now handles spacing differences and suffixes (for example "Roop Kumar Rathod" vs "Roopkumar Rathod", "- Topic" artist names and "Bonus Track" titles), Android accepts JioSaavn\'s on-device cache stream URLs, and a failed stream refreshes its cached link on retry instead of getting stuck.',
    ],
  },
  {
    version: '4.2.0',
    date: '2026-12-20',
    title: 'Listen Together Wi-Fi sync, instant restored playback & smarter fallbacks',
    items: [
      'PC-hosted Listen Together rooms now sync directly over local Wi-Fi with 500 ms timeline updates instead of relaying through an internet broker. A subtle Wi-Fi direct chip appears when the low-latency link is active, and MQTT remains as a fallback.',
      'PC and Android speakers now sound together: clock sync keeps device clocks aligned, and audio output latency compensation shifts each device so both play at the same tempo.',
      'Speaker group sync is now clean as well as tight: small alignment trims use smooth resampling instead of pitch-shifting time-stretch so there is no warbly or distorted sound on listening devices, trims glide in gently with a tolerance deadband, and bigger re-alignments fade softly instead of clicking.',
      'Normal Listen Together (without Speaker group) is now relaxed: guests may sit up to 2.5 seconds behind the host and playback tempo is never changed, with a soft re-align only when drift gets larger than that.',
      'Reopening FreQ with a song already queued now starts loading and buffering it in the background, including when the primary upload needs an alternate fallback, so the first Play tap starts instantly at the saved position.',
      'Fallback playback now checks the actual audio length and upload title against the song, rejecting wrong uploads like 1-hour loops, extended cuts, nightcore, sped up edits, remixes and covers. A saved fallback that fails the check is discarded and a matching upload is found instead.',
      'New A-B section looper in the player: tap the A-B button to mark a start point, tap again to mark the end, and that part of the song repeats seamlessly. Tap again, seek outside the section, or change track to stop looping. Pressing L does the same.',
    ],
  },
  {
    version: '4.1.9',
    date: '2026-12-20',
    title: 'Listen Together sync lag fixed',
    items: [
      'Fixed Listen Together devices lagging behind after Speaker Group arrived: scheduled syncs no longer pause the host or seek guests to stale positions, and already-synced devices keep playing with only gentle drift corrections.',
    ],
  },
  {
    version: '4.1.8',
    date: '2026-12-19',
    title: 'Branded startup splash, Listen Together speaker groups & searched-song fallbacks',
    items: [
      'New startup animation: FreQ loads with the logo, pulsing glow and equalizer bars over "FreQ by Origin Studios" for about five seconds before fading into the app.',
      'Listen Together speaker groups: turn a party into synced stereo speakers. Choose Speaker group, press Sync now, and assign each device Left, Right or Full; everyone starts together cleanly.',
      'Fallback playback keeps your song identity: when an upload cannot be fetched, a working alternate upload plays the audio while the searched title, artist, album and thumbnail stay displayed everywhere, including saved playlists.',
    ],
  },
  {
    version: '4.1.7',
    date: '2026-12-18',
    title: 'Playlist cover collages, session playlists, virtual cable output & Canvas removed',
    items: [
      'Playlist covers, YouTube Music style: playlists without an uploaded cover now show a 2x2 collage of the first four track thumbnails (Library, sidebar and playlist header). Uploaded covers still win.',
      'Save what you listened to: songs played one after another outside any playlist are collected in Library under "This session", and one click turns them into a saved playlist.',
      'Play into voice chat: FreQ detects virtual audio cables (VB-CABLE), can set one up in one click (official signed package, checksum verified), and can play to your headphones and the cable at the same time with the new "Both outputs" option.',
      'Video Canvas removed entirely from the player and Dynamic Lyrics, along with its extractor and tint control. The upcoming-count chips are also gone from Up Next.',
    ],
  },
  {
    version: '4.1.6',
    date: '2026-12-16',
    title: 'Faster playlist imports',
    items: [
      'Playlist imports are much faster: large YouTube playlists no longer fetch every entry when only the first 300 tracks are kept (a 960-track playlist now imports in about 7 seconds instead of 22), and dead or private entries can no longer stall the import with repeated retries. SoundCloud fallback imports got the same speedups.',
    ],
  },
  {
    version: '4.1.5',
    date: '2026-12-14',
    title: 'Offline MP3 imports, no-internet notice & party leave fixes',
    items: [
      'Play your own MP3 files offline: use Import files in Library to add audio from your device. Imported songs join your offline downloads and play in the player with no connection.',
      'No internet? FreQ now tells you: opening the app (or losing connection) without internet shows a "No internet connection" banner with Retry, while local files keep playing.',
      'Listen Together goodbyes that stick: leaving a party now reliably removes you from everyone\'s member list (leave messages are flushed before disconnecting), hosts prune members who vanish without warning, and roster removals now show "X left the party" just like direct leaves.',
    ],
  },
  {
    version: '4.1.4',
    date: '2026-12-11',
    title: 'Playback stability fixes, cleaner Discord party presence & prominent Make host controls',
    items: [
      'Fixed broken playback & skip loops across songs: added a priority queue for local yt-dlp stream extraction so background prefetches never starve active playback clicks, tightened format selection to progressive audio-only streams so unplayable H.264/HLS streams are skipped, replaced broken legacy extraction clients, and serialized audio retry and alternate-upload recovery.',
      'Improved JioSaavn fallback reliability: normalized HTTPS stream links, respected 320 kbps track availability flags, improved primary-artist matching, and added automatic cooldowns when community mirrors rate-limit or fail.',
      'Cleaner Discord Rich Presence in parties: Line 1 shows the song title, Line 2 shows only the artist(s), and Line 3 displays the comma-separated member names with room count (e.g. "Gressey, Shristi (2/5)") without "Host:" or "Listeners:" labels, with live listener name updates and a prominent Make host button in both the Party view and modal.',
      'Appearance settings polish: removed the verbose description text under Settings > Appearance > Seasonal effects.',
    ],
  },
  {
    version: '4.1.3',
    date: '2026-12-11',
    title: 'Redesigned Hyper Mode transitions, Listen Together host handoff & Discord RPC roster',
    items: [
      'New Hyper Mode enter & exit transition: entering Hyper Mode charges the sidebar toggle and blasts a crisp shockwave ring across the live UI, switching cleanly mid-flash before ticking off what changed (Visual effects Off, Audio flavors Bypassed, Background cache Trimmed). Exiting releases an accent-colored restore wave and confirmation card via the Web Animations API so disabling CSS effects never interrupts the animation.',
      'Listen Together host handoff: party hosts can now pass host control to any joined listener via the new Make host button in the Party view or modal, smoothly transferring playback controls and live sync without restarting the room.',
      'Richer Discord Rich Presence in parties: Line 1 shows the song title, Line 2 shows the artist(s), and Line 3 displays the live host and listener roster, updating automatically as tracks or members change.',
      'Developer mode diagnostics & simulators: moved the Source health card into unlocked Developer mode and added per-source outage simulators (Cloud API, JioSaavn mirrors, and yt-dlp: Live / Degraded / Down) plus a Festival decorations simulator with greeting previews.',
    ],
  },
  {
    version: '4.1.2',
    date: '2026-12-10',
    title: 'Playback reliability fix for unavailable songs & taskbar icon fix',
    items: [
      'Fixed many songs failing as "Song unavailable" after yt-dlp auto-updated to 2026.12.06: replaced the crashing fast player_skip flag with default multi-client extraction, progressive non-HLS stream filtering, and fail-fast handling for removed videos so alternate upload recovery kicks in immediately.',
      'Fixed alternate-upload searches and multi-platform playlist imports cancelling their own parallel lookups, added strict song/artist verification on JioSaavn fallback streams, and let previously marked tracks automatically retry and heal inside saved playlists.',
      'Fixed: FreQ now always shows its own logo in the Windows taskbar and Alt-Tab. A leftover development shortcut that shared FreQ\'s app identity could make Windows show the default Electron icon instead; FreQ now uses its own distinct identity while developing.',
    ],
  },
  {
    version: '4.1.1',
    date: '2026-12-10',
    title: 'Seamless party track changes, self-updating YouTube extractor, and a source health panel',
    items: [
      'Listen Together is seamless at track boundaries now: in the last 30 seconds the host announces the next track, guests pre-resolve its stream in the background, and everyone switches together at 0:00 instead of guests joining 5–6 seconds late, mid-track. Manual skips behave as before.',
      'yt-dlp now updates itself: FreQ checks the official yt-dlp release at most once a day (or on demand), verifies the download\'s SHA-256, and swaps in the newer binary — so YouTube extraction breakage gets fixed without waiting for an app update. The bundled binary remains the fallback.',
      'Settings → Source health: live status for the FreQ cloud API, JioSaavn mirrors, and YouTube extraction (yt-dlp version, source, and recent extraction results), with a Refresh button and one-click yt-dlp update when a newer build is available.',
      'Fixed: song tiles showed two playing animations at the same time (a corner pill plus equalizer bars in the play button). Tiles now show a single indicator in the play button.',
      'Fixed: the FreQ icon now reliably appears in the Windows taskbar and Alt-Tab — the window icon is set explicitly and the app icon ships in all standard sizes (16–256).',
    ],
  },
  {
    version: '4.1.0',
    date: '2026-12-10',
    title: 'Seasonal effects, festival celebrations, and a much lighter idle footprint',
    items: [
      'Snowfall every Christmas season: it now runs automatically from Dec 3 to Dec 30, every year, with falling snow and the corner snowmen, then switches itself off.',
      'More celebrations on their own dates: New Year (confetti), Valentine\'s Day (hearts), Lunar New Year (lanterns), Eid al-Fitr (stars and crescents), Holi (colour clouds), Earth Day (leaves), World Music Day (floating notes), Diwali (golden sparks) and Halloween (bats and embers), each with a one-time greeting. Festival dates for 2027-2028 are built in.',
      'Settings > Appearance > Seasonal effects: one switch for all of it, plus a live status line ("Active now: Christmas, until Dec 30" or "Next: New Year, Dec 31"). Effects pause automatically in Hyper Mode, when your laptop is unplugged at 20% battery or below, and with reduced motion.',
      'Fixed: switching the Christmas effect on once could leave snow falling for the rest of the year. The switch now only turns effects on or off; the calendar decides when they appear.',
      'Much lighter when idle: with nothing playing, FreQ now uses almost no CPU (the always-on shimmer in the search bar and the equalizer bars on a paused song no longer animate), and effects are drawn at 30 fps from pre-rendered sprites and stop completely when the window is hidden.',
      'Faster start and smaller app: the Listen Together engine now loads only when you start or join a party (main script 860 KB to 510 KB), and the four Home backdrops went from 4.7 MB to under 50 KB with no visible change.',
      'Smoother library saves: saves no longer block the app while writing, queued saves are written in order, a damaged file can no longer replace your good backup, and the app waits for a pending save before quitting.',
      'Fixed: copying a party code could be silently blocked by the new permission rules; clipboard writes are allowed again.',
      'New Hyper Mode transitions: a red frequency-surge animation when entering gaming mode and a matched reverse when exiting, so toggling it feels deliberate instead of abrupt.',
      'Security: upgraded the desktop shell to Electron 45.7.0 (Chromium 156, the current patched line), and fixed a startup race that could leave your library showing 0 liked songs until a setting changed.',
    ],
  },
  {
    version: '4.0.0',
    date: '2026-12-05',
    title: 'Light & Auto themes, 18 vivid accent colors, Spotify-style Artist pages, and Christmas snow',
    items: [
      'Theme mode selector: switch between Dark, Light, and Auto (matches your Windows system appearance) in Settings > Appearance, synced with the native window titlebar.',
      '18 accent colors with Light-theme calibration: added Electric Blue, Crimson Red, Tangerine, Mint Green, Lavender, Hot Pink, Cobalt Indigo, Sunburst Gold, and Hot Fuchsia alongside all existing presets, tuned so accents pop crisply in Light mode.',
      'Spotify-style Artist pages: click any artist across the Player Bar, Now Playing, Home, Search, Library, Album, or Playlist views to open rich artist profiles with a blurred hero banner, monthly listener stats, Follow button, Popular top tracks, Discography filters (All, Albums, Singles & EPs, Top Songs), related artists, and a dedicated Artists tab in the Sidebar.',
      'Christmas special snow effect: toggle gentle falling 6-point snowflakes, warm corner lights, and interactive wobbling snowmen in Settings > Appearance.',
      'Cleaner edge-to-edge shell & Light-theme polish: removed outer floating shell padding/borders and dark bottom/button/timeline/player-blur tints so Light mode stays crisp, luminous, and high-contrast (while preserving dark readability inside hero banners, Video Canvas, and Dynamic Lyrics).',
    ],
  },
  {
    version: '3.3.8',
    date: '2026-12-05',
    title: 'Balanced bass restored, faster song start, and a visual refresh',
    items: [
      'Balanced bass restored: the 60 Hz sub-shelf is back to +18 dB and the 100 Hz kick punch to +8 dB at full boost, with the previous headroom curve and mastering limiter (-2.0 dB threshold, 20:1, 3 ms attack, 200 ms release, 0.95 ceiling) — warm and tight instead of boomy. At the default 40% booster that is +7.2 dB sub and +3.2 dB kick punch.',
      'Faster song start: the next queued track is resolved ~3 seconds into the current song (instead of the last 30), the first few search results are quietly pre-resolved, and yt-dlp skips the YouTube webpage/config fetch — so pressing play and skipping are near-instant.',
      'Visual refresh: cleaner navigation with an accent pill for the active item, a slimmer player dock, and cards that scale on wide monitors.',
      'Fonts bundled offline: Inter and Instrument Serif now ship with the app (no Google Fonts request), for a faster, offline-safe start.',
      'Library safety: saves are now atomic (temp file + rename) with a rolling backup and automatic restore, so a crash mid-save can no longer corrupt your library; unreadable files are kept aside instead of overwritten.',
      'Download progress now moves correctly (yt-dlp reports on stdout), window size/position and maximised state are remembered between launches, the default audio flavour on a fresh install is Normal, and GPU load is lower thanks to reduced backdrop blur.',
    ],
  },
  {
    version: '3.3.7',
    date: '2026-12-04',
    title: 'Restored punchy sub-bass, kick impact & transient-friendly mastering limiter',
    items: [
      'Retuned the Bass booster curve with deeper 58 Hz sub-bass foundation (up to +20 dB) and stronger 95 Hz tactile kick punch (up to +14 dB) so bass hits with physical weight without muddying vocals.',
      'Fixed overly aggressive broadband headroom attenuation that previously pulled 100 Hz kick punch below unity under default settings and QHD 4D — moderate and QHD presets now retain rich, full-bodied low end.',
      'Retuned the mastering limiter with a 10 ms attack, softer knee, 12:1 ratio, and 120 ms release so kick-drum transients hit cleanly before peak protection engages.',
      'Ensured the audio engine applies active flavor and bass curves immediately when initializing the Web Audio DSP graph.',
    ],
  },
  {
    version: '3.3.6',
    date: '2026-12-03',
    title: 'Startup & runtime performance overhaul (cache-first Home, faster artwork & smoother UI)',
    items: [
      'Eliminated the cold-launch yt-dlp subprocess storm by routing Home rails and mood shelves through cloud-first discovery with bounded concurrency and persistent stale-while-revalidate caching — Home opens instantly from cached rails while refreshing quietly in the background.',
      'Load only the active daypart hero background on demand, added subtle first-launch skeleton rails, and memoized Home rail cards, sections, and album groups to eliminate redundant re-renders.',
      'Sped up artwork loading across track grids by skipping high-res 404 waterfalls on compact thumbnails, caching resolved artwork URLs, removing hidden duplicate blur layers on cover cards, and enabling async image decoding.',
      'Added O(1) liked and downloaded track lookups, coalesced 250 ms disk writes with clean shutdown flushes, lazy SnR reverb buffer creation, and no-op guards across audio DSP controls.',
      'Streamlined Electron startup and UI compositing with buffered async debug logging, flicker-free window reveal on ready-to-show, deferred updater and Jump List refreshes, view-scoped smart playlist/duplicate checks, offscreen content-visibility skipping, and flattened scrubber blurs.',
    ],
  },
  {
    version: '3.3.1',
    date: '2026-12-03',
    title: 'Hyper Mode Alt+Tab black-screen fix & compositor surface recovery',
    items: [
      'Fixed a Windows bug in Hyper Mode where Alt+Tabbing back after playing a fullscreen or borderless game could leave the app window black while buttons stayed clickable.',
      'Prevented Chromium native window occlusion and background throttling from evicting the compositor surface while FreQ sits behind a game, and removed 1 FPS offscreen frame-rate clamping on the live window.',
      'Added automatic compositor repaint and GPU surface recovery when regaining focus, restoring from minimize/tray, or recovering from GPU/display mode resets.',
    ],
  },
  {
    version: '3.3.0',
    date: '2026-12-01',
    title: 'Single-page rendering, YouTube search & fallback, Pink theme & Glass timelines',
    items: [
      'Optimized app performance with single-page exclusive rendering and route code-splitting — unmounts occluded pages and the Player Bar behind fullscreen Now Playing, lazy-loads views and Dynamic Lyrics on demand, caches Home/Search/Album/Artist views for instant return, and virtualizes off-screen track rows.',
      'Merged YouTube search directly into both Global Search and the Search page so songs missing from the app catalog still appear and play smoothly.',
      'Added automatic YouTube playback fallback for unavailable or blocked playlist tracks with real titles (clickable "Fetch YouTube" rows), plus extra iOS/embedded extraction clients and full Unicode non-Latin title matching.',
      'Upgraded the Crimson Hyper Mode entrance animation with a 3D perspective warp grid, laser sweep flares, HUD corner brackets, conic turbine ring, and diamond reticle.',
      'Added a Pink accent theme preset in Settings → Appearance and upgraded timelines and scrubbers to frosted Liquid Glass with specular orbs (automatically flattened in Hyper Mode).',
    ],
  },
  {
    version: '3.2.5',
    date: '2026-11-30',
    title: 'Crimson Hyper Mode, zero-idle background playback & Mini Player controls',
    items: [
      'Redesigned Hyper Mode in crimson red with a cleaner plasma-ignition entrance animation and simplified Liquid Glass buttons into clean, basic flat controls while Hyper Mode is active.',
      'Eliminated background resource drain when Hyper Mode stays unminimized behind a game — clamps compositor frame rate on window blur, disconnects heavy Web Audio DSP nodes into a single passthrough gain, and pauses UI clock updates and home intervals until refocused.',
      'Added an always-visible Play / Pause button directly inside the compact Mini Player strip.',
      'Stopped and unloaded the outgoing Video Canvas immediately on track switch before extracting the next song’s Canvas.',
      'Removed unnecessary decorative emojis from app notifications.',
    ],
  },
  {
    version: '3.2.2',
    date: '2026-11-30',
    title: 'Hyper Mode for gaming, Video Canvas stream fix & cleaner navigation',
    items: [
      'Added Gaming Hyper Mode in the sidebar footer and Ctrl+K command palette — plays a crisp warp-ignition entering animation and then disables CSS animations, Liquid Glass blurs, shadows, ambient effects, Video Canvas, WebGL lyric backdrops, hover preloading, and track notifications to maximize game FPS.',
      'Bypassed heavy Web Audio DSP processing (Audio flavors, Bass booster, HD clarity, stereo width, 5-band EQ, headroom scaling, spatial HRTF, and FFT beat/auto-level analysis) while Hyper Mode is enabled, and clearly disabled affected controls across the Sidebar, Player Bar, Play screen, Dynamic Lyrics, and Settings.',
      'Hyper Mode stays scoped to the current session and automatically resets to OFF whenever you close and reopen FreQ.',
      'Fixed Video Canvas showing "Canvas unavailable" on certain tracks by requiring playable progressive HTTP streams instead of HLS (.m3u8) manifests.',
      'Removed the Go Premium tab and preview store so navigation stays focused on your library.',
    ],
  },
  {
    version: '3.2.1',
    date: '2026-11-30',
    title: 'Game/tray Low-Power mode, Canvas Tint slider & lyrics reliability',
    items: [
      'Added automatic Game / Low-Power mode when minimized or in the system tray — pauses WebGL, Video Canvas decoding, animations, and Liquid Glass blur passes so games like Valorant keep full FPS while audio keeps playing cleanly.',
      'Added Video Canvas and a persisted Tint slider (0%–85%, default 30%) directly inside Dynamic Lyrics, sharing the exact same deterministic 10-second song clip between Play screen and Dynamic Lyrics.',
      'Fixed Video Canvas track matching to prefer the playing song’s own video and strictly verify official music video results so unrelated clips never play.',
      'Fixed Dynamic Lyrics occasionally staying stuck on "Finding lyrics…" by adding LRCLIB timeouts, in-flight deduplication, and fail-safe loading guards.',
    ],
  },
  {
    version: '3.2.0',
    date: '2026-11-29',
    title: 'Multi-platform playlists, Video Canvas, Tamil/Malayalam En lyrics & performance',
    items: [
      'Import playlists directly inside New playlist ("From link") or Import link using Spotify, YouTube Music, or SoundCloud URLs — saves all songs with the source playlist thumbnail and labels blocked/deleted entries as "Song unavailable".',
      'Click the album thumbnail on the Play screen to toggle a looping Video Canvas in the background, slicing and looping a 10-second highlight clip from the middle of the video.',
      'Added Tamil, Malayalam, Telugu, Kannada, Bengali, Odia, and mixed Hindi/regional support to the Dynamic Lyrics En Romanization toggle.',
      'Reduced focused CPU/GPU load by isolating live playback timestamps from the root UI, pausing idle lyric animation loops, bypassing unused Spatial DSP, and trimming nested button blurs.',
      'Added Rename playlist inside opened playlists and on Sidebar right-click, fixed only the active playlist highlighting in the sidebar, kept the search dropdown open when right-clicking a song, and removed the sparkle icon from the "POWERED BY ORIGIN SOUNDS" badge.',
    ],
  },
  {
    version: '3.1.0',
    date: '2026-11-29',
    title: 'Dynamic lyrics polish, Liquid Glass buttons & Origin shine',
    items: [
      'Dynamic lyrics load immediately when a track begins without stalling on "Finding lyrics…", with fast LRCLIB + duration-matched word sync.',
      'Fixed Hindi and ballad lyric timing drift — rejects mismatched MV/remix durations, preserves leading word tags, learns song pace, and smooths playback clock jitter.',
      'Added the En toggle (press T) inside full-screen Dynamic Lyrics to switch smoothly between original script and Hinglish/Romanized English while keeping exact word timing.',
      'Fixed right-click track menu (Play now, Play next, Add to queue, Playlist, Liked, Trim, Offline download) across Search results, Top Result, Home albums, Downloads and Insights.',
      'Upgraded buttons to larger lightly-lit translucent Liquid Glass gradients, added a chrome shine sweep to the "POWERED BY ORIGIN SOUNDS" badge, and synced Home hero artwork to the active mood songs.',
      'Added a Go Premium "Coming Soon" tab below Listen Together with exclusive 24K Gold preview support.',
    ],
  },
  {
    version: '3.0.0',
    date: '2026-11-28',
    title: 'FreQ 3.0 — Instant track startup, kinetic lyrics & desktop integration',
    items: [
      'Replaced sequential local extraction with a parallel Cloud + local race so tracks begin playing in under a second while keeping full Web Audio DSP and local fallbacks intact.',
      'Added debounced single-slot hover prefetch and bounded LRU stream caching across Home, Search, Library, Album, Artist and Stats views.',
      'Added kinetic word-synced full-screen lyrics in Now Playing via LRCLIB and word-level timing.',
      'Additional contents: major and minor bugs fixed.',
    ],
  },
  {
    version: '2.7.1',
    date: '2026-11-28',
    title: 'Slimmer mini player',
    items: [
      'Redesigned the mini player into a slimmer single-row strip showing only thumbnail, title, artist, album and FreQ.',
      'Hovering the mini player reveals quick expand and close controls while keeping the resting layout clean.',
      'Additional contents: major and minor bugs fixed.',
    ],
  },
  {
    version: '2.7.0',
    date: '2026-11-28',
    title: 'Desktop integration, theme polish and cleaner controls',
    items: [
      'System tray icon updated to the official FreQ logo with playback menu and current‑track tooltip.',
      'Minimize‑to‑tray and close‑to‑tray options in Settings.',
      'Taskbar thumbnail toolbar (prev / pause / next).',
      'Jump list (right‑click taskbar) with recent tracks, search, party and mini player.',
      'Configurable global hotkeys in Settings → Desktop integration.',
      'Compact always‑on‑top mini player — now accessible directly from the bottom player bar.',
      'Command palette (Ctrl+K) — searchable actions and library tracks.',
      'Track‑change toast notifications (optional, with artwork).',
      'Desktop integration section in Settings (toggle + hotkey editor + reset).',
      'Mini player and bottom player bar Play button now follow the active accent theme.',
      'Removed Spatial audio from Settings and the Origin toggle from the bottom player bar.',
      'Fixed "Create party room" and primary buttons turning pink on hover instead of using the active theme.',
      'Search badge now reads "Powered by Origin Sounds" with a gradient wordmark.',
      'PNG icons (tray + thumbar glyphs) included in packaged build.',
      '"Studio" flavour renamed to "Normal" everywhere.',
      'Discord presence leads with room size and privacy, e.g. 2/5 (Public).',
      'Additional contents: major and minor bugs fixed.',
    ],
  },
  {
    version: '2.6.2',
    date: '2026-11-23',
    title: 'Reactions behave, Normal is Normal, and party status leads the presence',
    items: [
      'Live party reactions keep their position instead of jumping sideways mid-flight.',
      'Floating reactions start above the reaction bar, so they no longer land on the buttons.',
      'The "Studio" flavour is now simply "Normal", matching the rail and Discord.',
      'Discord presence leads with the room size and privacy, e.g. 2/5 (Public).',
    ],
  },
  {
    version: '2.6.1',
    date: '2026-11-23',
    title: 'Party rooms connect again',
    items: [
      'Fixed party creation and joining, which could sit on "connecting" until they timed out.',
      'Party rooms now fall back to a working backup server when the main one is unreachable.',
      'A failed connection says so immediately instead of waiting for the timeout.',
    ],
  },
  {
    version: '2.6.0',
    date: '2026-11-22',
    title: 'One entry per device, wider stereo and release notes that always show',
    items: [
      'The audio output picker now lists each speaker or headset once instead of three times.',
      '"What\'s new" appears after every update — including reinstalls and re-uploads of the same version.',
      'The 3D stereo spatializer is noticeably wider across the whole slider.',
      'Developer mode in Settings, locked behind a pass key and a clear warning.',
      'Party invite state and the installer cleanup from 2.5.0 are unchanged.',
    ],
  },
  {
    version: '2.5.0',
    date: '2026-11-21',
    title: 'Party invites, white accent and a cleaner update flow',
    items: [
      'Discord Rich Presence now shows a working “Join party” action for public parties.',
      'New “What’s new” window after every update, listing exactly what changed.',
      'White joins the rainbow accent themes in Settings.',
      'Downloaded update installers are deleted automatically once applied.',
      'Party privacy changes now take effect immediately instead of lying in the UI.',
      'Playlist covers: upload a custom thumbnail for any playlist.',
      'Audio output picker in the top bar for speakers, headphones and other devices.',
      'Lighter Now Playing tint so the artwork blur shows through.',
      'Security pass: strict CSP, validated IPC inputs and bounded logs.',
    ],
  },
];

const SEEN_VERSION_KEY = 'freq_last_seen_version';
const SEEN_BUILD_KEY = 'freq_last_seen_build';
const JUST_UPDATED_KEY = 'freq_just_updated';

/** Identifies this exact build, e.g. "2.6.0+1a2b3c4". */
export const BUILD_ID: string =
  typeof __BUILD_ID__ !== 'undefined' && __BUILD_ID__ ? __BUILD_ID__ : 'dev';

const read = (key: string): string | null => {
  try {
    const value = localStorage.getItem(key);
    return value && value.trim() ? value.trim() : null;
  } catch {
    return null;
  }
};

const write = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage unavailable — the window simply shows again next launch.
  }
};

const parseVersion = (value: string): number[] =>
  value
    .replace(/^v/i, '')
    .split('.')
    .map(part => parseInt(part, 10) || 0);

export function compareVersions(a: string, b: string): number {
  const left = parseVersion(a);
  const right = parseVersion(b);
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i += 1) {
    const l = left[i] ?? 0;
    const r = right[i] ?? 0;
    if (l > r) return 1;
    if (l < r) return -1;
  }
  return 0;
}

export function getLastSeenVersion(): string | null {
  return read(SEEN_VERSION_KEY);
}

/**
 * Called right before the app quits to install an update, so the *next* launch
 * shows the notes even if the version number did not change.
 */
export function setJustUpdatedFlag() {
  write(JUST_UPDATED_KEY, 'true');
}

function consumeJustUpdatedFlag(): boolean {
  const forced = read(JUST_UPDATED_KEY) === 'true';
  if (forced) write(JUST_UPDATED_KEY, null);
  return forced;
}

export function markVersionSeen(version: string) {
  write(SEEN_VERSION_KEY, version);
  write(SEEN_BUILD_KEY, BUILD_ID);
  write(JUST_UPDATED_KEY, null);
}

/**
 * Entries to show after an update. Returns nothing on a first ever launch, and
 * nothing when this exact build has already been acknowledged. Otherwise the
 * newest notes up to the running version are returned — including when the
 * version is unchanged but the build differs.
 */
export function getPendingReleaseNotes(currentVersion: string, limit = 3): ChangelogEntry[] {
  const lastBuild = read(SEEN_BUILD_KEY);
  const lastVersion = read(SEEN_VERSION_KEY);
  const forced = consumeJustUpdatedFlag();

  // Genuine first run: remember the build silently instead of greeting a brand
  // new user with notes for a release they never upgraded from.
  if (!lastBuild && !lastVersion && !forced) {
    markVersionSeen(currentVersion);
    return [];
  }

  if (!forced && lastBuild === BUILD_ID) return [];

  const available = CHANGELOG.filter(
    entry => compareVersions(entry.version, currentVersion) <= 0
  ).sort((a, b) => compareVersions(b.version, a.version));

  // Prefer whatever is newer than the version the user last ran. If nothing is
  // (a reinstall or a rebuild of the same version), fall back to the current
  // release notes so the window is never empty.
  const newer = lastVersion
    ? available.filter(entry => compareVersions(entry.version, lastVersion) > 0)
    : available;
  const selected = newer.length > 0 ? newer : available.slice(0, 1);

  return selected.slice(0, Math.max(1, limit));
}
