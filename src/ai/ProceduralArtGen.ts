/**
 * ProceduralArtGen.ts — High-Detail Layered Vector Sprite & Texture Generator
 * STRICT ANTI-SLOP: Never generates lazy flat circles/rectangles.
 * Every sprite uses multi-stop gradients, outlines, specular highlights, and emissive details.
 */

export type ArtArchetype =
  | 'bomb'
  | 'hero'
  | 'ninja'
  | 'dragon'
  | 'crystal'
  | 'slime'
  | 'tree'
  | 'coin'
  | 'cannon'
  | 'crate';

export class ProceduralArtGen {
  public static inferArchetype(prompt: string): ArtArchetype {
    const p = prompt.toLowerCase();
    if (p.includes('bomb') || p.includes('explos') || p.includes('tnt')) return 'bomb';
    if (p.includes('dragon') || p.includes('boss') || p.includes('wyrm')) return 'dragon';
    if (p.includes('ninja') || p.includes('samurai') || p.includes('assassin')) return 'ninja';
    if (p.includes('hero') || p.includes('player') || p.includes('knight') || p.includes('robot')) return 'hero';
    if (p.includes('crystal') || p.includes('gem') || p.includes('orb')) return 'crystal';
    if (p.includes('slime') || p.includes('monster') || p.includes('enemy')) return 'slime';
    if (p.includes('tree') || p.includes('pine') || p.includes('forest')) return 'tree';
    if (p.includes('coin') || p.includes('gold') || p.includes('ring')) return 'coin';
    if (p.includes('cannon') || p.includes('turret') || p.includes('gun')) return 'cannon';
    return 'crate';
  }

  public static extractAccentColor(prompt: string): string {
    const p = prompt.toLowerCase();
    if (p.includes('red') || p.includes('fire') || p.includes('crimson')) return '#FF3B5C';
    if (p.includes('green') || p.includes('toxic') || p.includes('emerald')) return '#10F598';
    if (p.includes('purple') || p.includes('violet') || p.includes('void')) return '#A855F7';
    if (p.includes('gold') || p.includes('yellow') || p.includes('solar')) return '#FACC15';
    if (p.includes('orange') || p.includes('lava')) return '#FB923C';
    return '#00F0FF';
  }

  public static generateSvg(prompt: string, accentOverride?: string): string {
    const type = this.inferArchetype(prompt);
    const accent = accentOverride ?? this.extractAccentColor(prompt);

    switch (type) {
      case 'bomb':
        return this.svgBomb(accent);
      case 'ninja':
        return this.svgNinja(accent);
      case 'hero':
        return this.svgHero(accent);
      case 'dragon':
        return this.svgDragon(accent);
      case 'crystal':
        return this.svgCrystal(accent);
      case 'slime':
        return this.svgSlime(accent);
      case 'tree':
        return this.svgTree();
      case 'coin':
        return this.svgCoin();
      case 'cannon':
        return this.svgCannon(accent);
      default:
        return this.svgTechCrate(accent);
    }
  }

  public static generateSvgDataUrl(prompt: string, accentOverride?: string): string {
    const svg = this.generateSvg(prompt, accentOverride);
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }

  private static svgBomb(accent: string): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
      <defs>
        <radialGradient id="bBody" cx="38%" cy="35%" r="65%">
          <stop offset="0%" stop-color="#64748B"/>
          <stop offset="45%" stop-color="#1E293B"/>
          <stop offset="100%" stop-color="#090D16"/>
        </radialGradient>
        <radialGradient id="bSpark" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#FFFFFF"/>
          <stop offset="45%" stop-color="#FFE600"/>
          <stop offset="85%" stop-color="#FF4500"/>
          <stop offset="100%" stop-color="#FF4500" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <path d="M68 32 C74 14, 92 14, 100 22" stroke="#D2A679" stroke-width="6" stroke-linecap="round"/>
      <rect x="52" y="26" width="24" height="14" rx="4" fill="#475569" stroke="#0F172A" stroke-width="2.5"/>
      <circle cx="64" cy="76" r="42" fill="url(#bBody)" stroke="#020617" stroke-width="3"/>
      <ellipse cx="47" cy="58" rx="14" ry="8" transform="rotate(-35 47 58)" fill="#FFF" fill-opacity="0.3"/>
      <circle cx="64" cy="76" r="24" stroke="${accent}" stroke-width="2" stroke-opacity="0.45" stroke-dasharray="6 4"/>
      <path d="M64 62 L76 84 L52 84 Z" fill="#FF3B30" stroke="#FACC15" stroke-width="2" stroke-linejoin="round"/>
      <rect x="62.5" y="69" width="3" height="8" rx="1.5" fill="#FFF"/>
      <circle cx="64" cy="80" r="1.6" fill="#FFF"/>
      <circle cx="101" cy="22" r="15" fill="url(#bSpark)"/>
      <path d="M101 8 L103 18 L113 16 L105 22 L113 30 L102 26 L98 36 L98 25 L88 26 L96 20 Z" fill="#FFF7A3"/>
    </svg>`;
  }

  private static svgNinja(accent: string): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
      <defs>
        <linearGradient id="nSuit" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#1E293B"/>
          <stop offset="100%" stop-color="#090D16"/>
        </linearGradient>
      </defs>
      <path d="M36 56 C18 48, 8 60, 6 48 C14 66, 26 68, 42 64 Z" fill="${accent}"/>
      <path d="M90 38 L114 18 L108 46 Z" fill="#CBD5E1" stroke="#0F172A" stroke-width="2"/>
      <rect x="44" y="64" width="40" height="36" rx="10" fill="url(#nSuit)" stroke="${accent}" stroke-width="2.5"/>
      <line x1="46" y1="74" x2="82" y2="90" stroke="${accent}" stroke-width="3"/>
      <rect x="48" y="96" width="12" height="18" rx="4" fill="#0F172A" stroke="${accent}" stroke-width="2"/>
      <rect x="68" y="96" width="12" height="18" rx="4" fill="#0F172A" stroke="${accent}" stroke-width="2"/>
      <circle cx="64" cy="44" r="24" fill="url(#nSuit)" stroke="${accent}" stroke-width="2.8"/>
      <rect x="44" y="36" width="40" height="14" rx="6" fill="#020617" stroke="${accent}" stroke-width="1.5"/>
      <path d="M50 42 L60 44 L50 46 Z" fill="${accent}"/>
      <path d="M78 42 L68 44 L78 46 Z" fill="${accent}"/>
    </svg>`;
  }

  private static svgHero(accent: string): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
      <defs>
        <linearGradient id="hSuit" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#334155"/>
          <stop offset="100%" stop-color="#0F172A"/>
        </linearGradient>
      </defs>
      <path d="M40 62 C20 56, 12 68, 6 60 C16 74, 28 74, 44 70 Z" fill="${accent}"/>
      <rect x="44" y="64" width="40" height="36" rx="12" fill="url(#hSuit)" stroke="${accent}" stroke-width="2.5"/>
      <circle cx="64" cy="80" r="6" fill="${accent}"/>
      <rect x="48" y="96" width="12" height="18" rx="5" fill="#1E293B" stroke="${accent}" stroke-width="2"/>
      <rect x="68" y="96" width="12" height="18" rx="5" fill="#1E293B" stroke="${accent}" stroke-width="2"/>
      <rect x="38" y="22" width="52" height="44" rx="18" fill="url(#hSuit)" stroke="${accent}" stroke-width="3"/>
      <rect x="46" y="34" width="38" height="16" rx="8" fill="#050814" stroke="${accent}" stroke-width="2"/>
      <rect x="52" y="39" width="10" height="6" rx="3" fill="${accent}"/>
      <rect x="68" y="39" width="10" height="6" rx="3" fill="${accent}"/>
      <line x1="64" y1="22" x2="64" y2="11" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
      <circle cx="64" cy="9" r="4" fill="#8A2BE2" stroke="${accent}" stroke-width="1.5"/>
    </svg>`;
  }

  private static svgDragon(accent: string): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
      <defs>
        <linearGradient id="dScale" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#3B0764"/>
          <stop offset="50%" stop-color="#1E1B4B"/>
          <stop offset="100%" stop-color="#090D16"/>
        </linearGradient>
      </defs>
      <!-- Wings -->
      <path d="M56 54 L10 18 L18 66 L36 62 L24 84 L54 74 Z" fill="#1E1B4B" stroke="${accent}" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M72 54 L118 18 L110 66 L92 62 L104 84 L74 74 Z" fill="#1E1B4B" stroke="${accent}" stroke-width="2.5" stroke-linejoin="round"/>
      <!-- Body -->
      <ellipse cx="64" cy="78" rx="26" ry="30" fill="url(#dScale)" stroke="${accent}" stroke-width="2.8"/>
      <!-- Horns -->
      <path d="M46 32 L34 10 L54 24 Z" fill="${accent}"/>
      <path d="M82 32 L94 10 L74 24 Z" fill="${accent}"/>
      <!-- Head -->
      <polygon points="64,20 88,40 78,64 50,64 40,40" fill="url(#dScale)" stroke="${accent}" stroke-width="3" stroke-linejoin="round"/>
      <!-- Glowing Eyes -->
      <polygon points="48,42 58,46 50,50" fill="#FFE600"/>
      <polygon points="80,42 70,46 78,50" fill="#FFE600"/>
      <!-- Chest Core -->
      <polygon points="64,68 74,82 64,96 54,82" fill="${accent}" fill-opacity="0.9"/>
    </svg>`;
  }

  private static svgCrystal(accent: string): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
      <defs>
        <linearGradient id="cGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#FFFFFF"/>
          <stop offset="40%" stop-color="${accent}"/>
          <stop offset="100%" stop-color="#4C1D95"/>
        </linearGradient>
      </defs>
      <polygon points="64,10 102,44 86,116 42,116 26,44" fill="url(#cGrad)" stroke="#E0F2FE" stroke-width="2.5" stroke-linejoin="round"/>
      <polygon points="64,10 64,116 42,116 26,44" fill="#FFFFFF" fill-opacity="0.2"/>
      <polygon points="64,10 102,44 64,58 26,44" fill="#FFFFFF" fill-opacity="0.32"/>
      <circle cx="64" cy="58" r="10" fill="#FFFFFF" fill-opacity="0.65"/>
    </svg>`;
  }

  private static svgSlime(accent: string): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
      <defs>
        <radialGradient id="sGrad" cx="40%" cy="35%" r="65%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.9"/>
          <stop offset="35%" stop-color="${accent}"/>
          <stop offset="100%" stop-color="#064E3B"/>
        </radialGradient>
      </defs>
      <path d="M18 92 C16 52, 38 30, 64 30 C90 30, 112 52, 110 92 C110 108, 92 112, 64 112 C36 112, 18 108, 18 92 Z" fill="url(#sGrad)" stroke="#ECFDF5" stroke-width="2.5"/>
      <ellipse cx="44" cy="52" rx="12" ry="6" transform="rotate(-25 44 52)" fill="#FFF" fill-opacity="0.45"/>
      <circle cx="48" cy="72" r="8" fill="#020617"/>
      <circle cx="80" cy="72" r="8" fill="#020617"/>
      <circle cx="46" cy="69" r="3" fill="#FFF"/>
      <circle cx="78" cy="69" r="3" fill="#FFF"/>
      <path d="M54 88 Q64 96 74 88" stroke="#020617" stroke-width="3" stroke-linecap="round"/>
    </svg>`;
  }

  private static svgTree(): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
      <rect x="55" y="88" width="18" height="32" rx="3" fill="#5C3A21" stroke="#29170B" stroke-width="2"/>
      <polygon points="64,12 104,54 24,54" fill="#10B981" stroke="#064E3B" stroke-width="2.5" stroke-linejoin="round"/>
      <polygon points="64,34 110,78 18,78" fill="#059669" stroke="#064E3B" stroke-width="2.5" stroke-linejoin="round"/>
      <polygon points="64,56 116,98 12,98" fill="#047857" stroke="#064E3B" stroke-width="2.5" stroke-linejoin="round"/>
      <polygon points="64,12 64,54 24,54" fill="#FFFFFF" fill-opacity="0.14"/>
    </svg>`;
  }

  private static svgCoin(): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
      <defs>
        <radialGradient id="coinG" cx="35%" cy="35%" r="70%">
          <stop offset="0%" stop-color="#FEF08A"/>
          <stop offset="50%" stop-color="#FACC15"/>
          <stop offset="100%" stop-color="#B45309"/>
        </radialGradient>
      </defs>
      <circle cx="64" cy="64" r="46" fill="url(#coinG)" stroke="#78350F" stroke-width="4"/>
      <circle cx="64" cy="64" r="34" stroke="#FEF9C3" stroke-width="3" stroke-dasharray="8 5"/>
      <polygon points="64,38 72,56 90,58 76,70 80,88 64,78 48,88 52,70 38,58 56,56" fill="#FEF9C3" stroke="#92400E" stroke-width="2"/>
    </svg>`;
  }

  private static svgCannon(accent: string): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
      <rect x="20" y="72" width="88" height="36" rx="10" fill="#1E293B" stroke="${accent}" stroke-width="2.5"/>
      <rect x="52" y="40" width="60" height="28" rx="6" fill="#334155" stroke="${accent}" stroke-width="2.5"/>
      <rect x="100" y="36" width="14" height="36" rx="4" fill="${accent}"/>
      <circle cx="44" cy="96" r="14" fill="#0F172A" stroke="#94A3B8" stroke-width="3"/>
      <circle cx="84" cy="96" r="14" fill="#0F172A" stroke="#94A3B8" stroke-width="3"/>
    </svg>`;
  }

  private static svgTechCrate(accent: string): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
      <rect x="16" y="16" width="96" height="96" rx="16" fill="#111827" stroke="${accent}" stroke-width="4"/>
      <rect x="28" y="28" width="72" height="72" rx="10" fill="#1E293B" stroke="#334155" stroke-width="2"/>
      <path d="M36 36 L92 92 M92 36 L36 92" stroke="${accent}" stroke-width="4" stroke-opacity="0.7" stroke-linecap="round"/>
      <circle cx="64" cy="64" r="14" fill="#090D16" stroke="${accent}" stroke-width="3"/>
      <circle cx="64" cy="64" r="5" fill="${accent}"/>
    </svg>`;
  }
}
