export type ThemeId =
  | 'default'
  | 'dusk'
  | 'slate'
  | 'fog'
  | 'sage'
  | 'sand'
  | 'mocha'
  | 'rosewood'
  | 'lavender'
  | 'custom';

export type ThemeMode = 'dark' | 'light';
export type GlassIntensity = 'subtle' | 'frosted' | 'liquid';

export interface ThemePreset {
  id: Exclude<ThemeId, 'custom'>;
  name: string;
  dark: {
    bg: string;
    bgElevated: string;
    surface: string;
    surfaceStrong: string;
    accent: string;
    orb1: string;
    orb2: string;
    orb3: string;
  };
  light: {
    bg: string;
    bgElevated: string;
    surface: string;
    surfaceStrong: string;
    accent: string;
    orb1: string;
    orb2: string;
    orb3: string;
  };
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'default',
    name: 'Default',
    dark: {
      bg: '#0c1018',
      bgElevated: '#131926',
      surface: 'rgba(23, 30, 46, 0.56)',
      surfaceStrong: 'rgba(18, 24, 38, 0.84)',
      accent: '#2f80ed',
      orb1: 'rgba(47, 128, 237, 0.25)',
      orb2: 'rgba(99, 102, 241, 0.18)',
      orb3: 'rgba(14, 165, 233, 0.14)',
    },
    light: {
      bg: '#eef3fb',
      bgElevated: '#ffffff',
      surface: 'rgba(255, 255, 255, 0.68)',
      surfaceStrong: 'rgba(255, 255, 255, 0.90)',
      accent: '#2563eb',
      orb1: 'rgba(59, 130, 246, 0.22)',
      orb2: 'rgba(99, 102, 241, 0.16)',
      orb3: 'rgba(56, 189, 248, 0.18)',
    },
  },
  {
    id: 'dusk',
    name: 'Dusk',
    dark: {
      bg: '#101322',
      bgElevated: '#171c32',
      surface: 'rgba(27, 33, 58, 0.58)',
      surfaceStrong: 'rgba(20, 25, 46, 0.86)',
      accent: '#818cf8',
      orb1: 'rgba(129, 140, 248, 0.24)',
      orb2: 'rgba(79, 70, 229, 0.18)',
      orb3: 'rgba(56, 189, 248, 0.12)',
    },
    light: {
      bg: '#eff1fc',
      bgElevated: '#ffffff',
      surface: 'rgba(255, 255, 255, 0.68)',
      surfaceStrong: 'rgba(255, 255, 255, 0.90)',
      accent: '#4f46e5',
      orb1: 'rgba(99, 102, 241, 0.20)',
      orb2: 'rgba(165, 180, 252, 0.25)',
      orb3: 'rgba(59, 130, 246, 0.14)',
    },
  },
  {
    id: 'slate',
    name: 'Slate',
    dark: {
      bg: '#0f1620',
      bgElevated: '#172230',
      surface: 'rgba(26, 39, 54, 0.58)',
      surfaceStrong: 'rgba(19, 29, 41, 0.86)',
      accent: '#64b5dc',
      orb1: 'rgba(100, 181, 220, 0.22)',
      orb2: 'rgba(59, 130, 246, 0.16)',
      orb3: 'rgba(45, 212, 191, 0.14)',
    },
    light: {
      bg: '#edf4f8',
      bgElevated: '#ffffff',
      surface: 'rgba(255, 255, 255, 0.68)',
      surfaceStrong: 'rgba(255, 255, 255, 0.90)',
      accent: '#0284c7',
      orb1: 'rgba(14, 165, 233, 0.20)',
      orb2: 'rgba(56, 189, 248, 0.18)',
      orb3: 'rgba(100, 116, 139, 0.12)',
    },
  },
  {
    id: 'fog',
    name: 'Fog',
    dark: {
      bg: '#0c181d',
      bgElevated: '#13242b',
      surface: 'rgba(21, 39, 47, 0.58)',
      surfaceStrong: 'rgba(16, 30, 36, 0.86)',
      accent: '#5bc0be',
      orb1: 'rgba(91, 192, 190, 0.22)',
      orb2: 'rgba(6, 182, 212, 0.16)',
      orb3: 'rgba(16, 185, 129, 0.12)',
    },
    light: {
      bg: '#ebf6f7',
      bgElevated: '#ffffff',
      surface: 'rgba(255, 255, 255, 0.68)',
      surfaceStrong: 'rgba(255, 255, 255, 0.90)',
      accent: '#0d9488',
      orb1: 'rgba(20, 184, 166, 0.20)',
      orb2: 'rgba(6, 182, 212, 0.16)',
      orb3: 'rgba(56, 189, 248, 0.14)',
    },
  },
  {
    id: 'sage',
    name: 'Sage',
    dark: {
      bg: '#101814',
      bgElevated: '#19251f',
      surface: 'rgba(28, 41, 34, 0.58)',
      surfaceStrong: 'rgba(21, 30, 25, 0.88)',
      accent: '#68a684',
      orb1: 'rgba(104, 166, 132, 0.24)',
      orb2: 'rgba(52, 211, 153, 0.14)',
      orb3: 'rgba(16, 185, 129, 0.12)',
    },
    light: {
      bg: '#eef5f1',
      bgElevated: '#ffffff',
      surface: 'rgba(255, 255, 255, 0.70)',
      surfaceStrong: 'rgba(255, 255, 255, 0.92)',
      accent: '#2e7d5b',
      orb1: 'rgba(74, 222, 128, 0.18)',
      orb2: 'rgba(52, 211, 153, 0.16)',
      orb3: 'rgba(20, 184, 166, 0.14)',
    },
  },
  {
    id: 'sand',
    name: 'Sand',
    dark: {
      bg: '#191510',
      bgElevated: '#252018',
      surface: 'rgba(42, 35, 26, 0.58)',
      surfaceStrong: 'rgba(31, 26, 19, 0.88)',
      accent: '#d8a657',
      orb1: 'rgba(216, 166, 87, 0.22)',
      orb2: 'rgba(245, 158, 11, 0.14)',
      orb3: 'rgba(234, 179, 8, 0.10)',
    },
    light: {
      bg: '#f8f5ee',
      bgElevated: '#ffffff',
      surface: 'rgba(255, 255, 255, 0.72)',
      surfaceStrong: 'rgba(255, 255, 255, 0.92)',
      accent: '#b47418',
      orb1: 'rgba(245, 158, 11, 0.18)',
      orb2: 'rgba(251, 191, 36, 0.18)',
      orb3: 'rgba(217, 119, 6, 0.12)',
    },
  },
  {
    id: 'mocha',
    name: 'Mocha',
    dark: {
      bg: '#1b1310',
      bgElevated: '#281d18',
      surface: 'rgba(45, 32, 27, 0.58)',
      surfaceStrong: 'rgba(34, 24, 20, 0.88)',
      accent: '#cf8e6e',
      orb1: 'rgba(207, 142, 110, 0.22)',
      orb2: 'rgba(234, 88, 12, 0.14)',
      orb3: 'rgba(217, 119, 6, 0.12)',
    },
    light: {
      bg: '#f8f2ef',
      bgElevated: '#ffffff',
      surface: 'rgba(255, 255, 255, 0.72)',
      surfaceStrong: 'rgba(255, 255, 255, 0.92)',
      accent: '#a95432',
      orb1: 'rgba(234, 88, 12, 0.16)',
      orb2: 'rgba(249, 115, 22, 0.15)',
      orb3: 'rgba(180, 83, 9, 0.12)',
    },
  },
  {
    id: 'rosewood',
    name: 'Rosewood',
    dark: {
      bg: '#1b1215',
      bgElevated: '#281a1f',
      surface: 'rgba(46, 29, 36, 0.58)',
      surfaceStrong: 'rgba(34, 21, 26, 0.88)',
      accent: '#df7888',
      orb1: 'rgba(223, 120, 136, 0.23)',
      orb2: 'rgba(244, 63, 94, 0.15)',
      orb3: 'rgba(236, 72, 153, 0.12)',
    },
    light: {
      bg: '#fbf0f2',
      bgElevated: '#ffffff',
      surface: 'rgba(255, 255, 255, 0.72)',
      surfaceStrong: 'rgba(255, 255, 255, 0.92)',
      accent: '#be3856',
      orb1: 'rgba(244, 63, 94, 0.18)',
      orb2: 'rgba(236, 72, 153, 0.14)',
      orb3: 'rgba(251, 113, 133, 0.16)',
    },
  },
  {
    id: 'lavender',
    name: 'Lavender',
    dark: {
      bg: '#171320',
      bgElevated: '#211b2e',
      surface: 'rgba(37, 30, 54, 0.58)',
      surfaceStrong: 'rgba(27, 22, 40, 0.88)',
      accent: '#9a77cf',
      orb1: 'rgba(154, 119, 207, 0.25)',
      orb2: 'rgba(168, 85, 247, 0.16)',
      orb3: 'rgba(99, 102, 241, 0.14)',
    },
    light: {
      bg: '#f5f1fc',
      bgElevated: '#ffffff',
      surface: 'rgba(255, 255, 255, 0.72)',
      surfaceStrong: 'rgba(255, 255, 255, 0.92)',
      accent: '#7c3aed',
      orb1: 'rgba(139, 92, 246, 0.20)',
      orb2: 'rgba(168, 85, 247, 0.16)',
      orb3: 'rgba(192, 132, 252, 0.18)',
    },
  },
];

export function applyThemeToDocument(opts: {
  themeId: ThemeId;
  mode: ThemeMode;
  glassMode: GlassIntensity;
  customAccent: string;
  customBg: string;
}) {
  const root = document.documentElement;
  const preset = THEME_PRESETS.find((t) => t.id === opts.themeId) || THEME_PRESETS[0];
  const palette = opts.mode === 'light' ? preset.light : preset.dark;

  const isCustom = opts.themeId === 'custom';
  const bg = isCustom ? opts.customBg : palette.bg;
  const accent = isCustom ? opts.customAccent : palette.accent;

  root.classList.toggle('dark', opts.mode === 'dark');
  root.classList.toggle('light', opts.mode === 'light');

  root.style.setProperty('--mp-bg', bg);
  root.style.setProperty('--mp-bg-elevated', isCustom ? bg : palette.bgElevated);
  root.style.setProperty(
    '--mp-surface',
    isCustom
      ? opts.mode === 'light'
        ? 'rgba(255,255,255,0.72)'
        : 'rgba(24,28,42,0.58)'
      : palette.surface
  );
  root.style.setProperty(
    '--mp-surface-strong',
    isCustom
      ? opts.mode === 'light'
        ? 'rgba(255,255,255,0.92)'
        : 'rgba(18,22,34,0.88)'
      : palette.surfaceStrong
  );
  root.style.setProperty('--mp-accent', accent);
  root.style.setProperty('--mp-accent-hover', accent);
  root.style.setProperty(
    '--mp-accent-soft',
    `color-mix(in srgb, ${accent} 18%, transparent)`
  );
  root.style.setProperty('--mp-orb-1', isCustom ? `color-mix(in srgb, ${accent} 26%, transparent)` : palette.orb1);
  root.style.setProperty('--mp-orb-2', palette.orb2);
  root.style.setProperty('--mp-orb-3', palette.orb3);

  if (opts.mode === 'light') {
    root.style.setProperty('--mp-text', '#0f172a');
    root.style.setProperty('--mp-text-muted', '#475569');
    root.style.setProperty('--mp-text-dim', '#64748b');
    root.style.setProperty('--mp-border', 'rgba(15, 23, 42, 0.10)');
    root.style.setProperty('--mp-border-strong', 'rgba(15, 23, 42, 0.18)');
    root.style.setProperty('--mp-specular', 'rgba(255, 255, 255, 0.85)');
    root.style.setProperty('--mp-surface-hover', 'rgba(255, 255, 255, 0.86)');
  } else {
    root.style.setProperty('--mp-text', '#f3f6fc');
    root.style.setProperty('--mp-text-muted', '#9aa6bc');
    root.style.setProperty('--mp-text-dim', '#6d798f');
    root.style.setProperty('--mp-border', 'rgba(255, 255, 255, 0.11)');
    root.style.setProperty('--mp-border-strong', 'rgba(255, 255, 255, 0.21)');
    root.style.setProperty('--mp-specular', 'rgba(255, 255, 255, 0.15)');
    root.style.setProperty('--mp-surface-hover', 'rgba(255, 255, 255, 0.08)');
  }

  const blurMap: Record<GlassIntensity, { blur: string; sat: string }> = {
    subtle: { blur: '10px', sat: '130%' },
    frosted: { blur: '20px', sat: '170%' },
    liquid: { blur: '30px', sat: '210%' },
  };
  const g = blurMap[opts.glassMode] || blurMap.liquid;
  root.style.setProperty('--mp-glass-blur', g.blur);
  root.style.setProperty('--mp-glass-sat', g.sat);
}
