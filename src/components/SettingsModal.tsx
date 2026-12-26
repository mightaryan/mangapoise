import React, { useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Moon,
  Palette,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type { ContentRating, MangaType } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { THEME_PRESETS, type GlassIntensity, type ThemeId } from '../lib/themes.ts';

type SubPanel =
  | 'main'
  | 'theme'
  | 'demographics'
  | 'genres'
  | 'themes'
  | 'sections'
  | 'install';

const DEMOGRAPHICS_LIST = ['Shounen', 'Shoujo', 'Seinen', 'Josei'];
const GENRES_LIST = [
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Ecchi',
  'Fantasy',
  'Horror',
  'Isekai',
  'Mystery',
  'Psychological',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Sports',
  'Supernatural',
  'Thriller',
];
const THEMES_LIST = [
  'Academy',
  'Demons',
  'Harem',
  'Magic',
  'Martial Arts',
  'Monster Girls',
  'Reincarnation',
  'School Life',
  'Survival',
  'System',
  'Time Travel',
  'Video Games',
  'Villainess',
];

const ToggleSwitch: React.FC<{ checked: boolean; onChange: () => void }> = ({
  checked,
  onChange,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={onChange}
    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ${
      checked ? 'bg-[var(--mp-accent)]' : 'bg-white/15'
    }`}
  >
    <span
      className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition-transform duration-200 ${
        checked ? 'translate-x-5.5' : 'translate-x-1'
      }`}
    />
  </button>
);

export const SettingsModal: React.FC = () => {
  const {
    settings,
    updateSettings,
    resetSettings,
    settingsOpen,
    setSettingsOpen,
    installPromptEvent,
    showToast,
  } = useApp();
  const [panel, setPanel] = useState<SubPanel>('main');

  if (!settingsOpen) return null;

  const activeThemePreset =
    THEME_PRESETS.find((t) => t.id === settings.display.themeId) || THEME_PRESETS[0];

  const close = () => {
    setPanel('main');
    setSettingsOpen(false);
  };

  const toggleRating = (key: ContentRating) => {
    updateSettings((prev) => ({
      ...prev,
      contentFilter: { ...prev.contentFilter, [key]: !prev.contentFilter[key] },
    }));
  };

  const toggleType = (key: MangaType) => {
    updateSettings((prev) => ({
      ...prev,
      types: { ...prev.types, [key]: !prev.types[key] },
    }));
  };

  const toggleExcluded = (bucket: 'demographics' | 'genres' | 'themes', val: string) => {
    updateSettings((prev) => {
      const curr = prev.excluded[bucket];
      const next = curr.includes(val) ? curr.filter((x) => x !== val) : [...curr, val];
      return {
        ...prev,
        excluded: { ...prev.excluded, [bucket]: next },
      };
    });
  };

  const formatListSummary = (arr: string[]) =>
    arr.length === 0 ? 'None' : arr.length <= 2 ? arr.join(', ') : `${arr.length} excluded`;

  const shownSectionsCount = Object.values(settings.display.homeSections).filter(Boolean).length;

  const handleInstallApp = async () => {
    if (installPromptEvent) {
      installPromptEvent.prompt();
      await installPromptEvent.userChoice;
      showToast('MangaPoise app installed!');
    } else {
      setPanel('install');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="relative flex max-h-[88vh] w-full max-w-[430px] flex-col overflow-hidden rounded-3xl liquid-glass-strong">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <div className="flex items-center gap-2.5">
            {panel !== 'main' && (
              <button
                type="button"
                onClick={() => setPanel('main')}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-[var(--mp-text)] hover:bg-white/15"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}
            <div>
              <h2 className="text-lg font-bold text-[var(--mp-text)]">
                {panel === 'main' && 'Settings'}
                {panel === 'theme' && 'Theme'}
                {panel === 'demographics' && 'Excluded Demographics'}
                {panel === 'genres' && 'Excluded Genres'}
                {panel === 'themes' && 'Excluded Themes'}
                {panel === 'sections' && 'Home sections'}
                {panel === 'install' && 'Install MangaPoise App'}
              </h2>
              {panel === 'main' && (
                <p className="text-xs text-[var(--mp-text-muted)]">
                  Saved on this device. No account needed.
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-[var(--mp-text-muted)] transition hover:bg-white/15 hover:text-[var(--mp-text)]"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 pb-4">
          {panel === 'main' && (
            <div className="space-y-5">
              {/* CONTENT FILTER */}
              <div>
                <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--mp-text-muted)]">
                  <span>Content Filter</span>
                  <span className="font-normal normal-case opacity-80">Applies to all pages</span>
                </div>
                <div className="divide-y divide-[var(--mp-border)] overflow-hidden rounded-2xl border border-[var(--mp-border)] bg-white/[0.03]">
                  {(
                    [
                      ['Safe', 'Clean, all-ages content.'],
                      ['Suggestive', 'Mild fanservice, nothing explicit.'],
                      ['Erotica', 'Sexual themes, no explicit scenes.'],
                      ['Pornographic', 'Explicit adult content.'],
                    ] as Array<[ContentRating, string]>
                  ).map(([key, desc]) => (
                    <div key={key} className="flex items-center justify-between px-4 py-3">
                      <div>
                        <div className="text-sm font-semibold text-[var(--mp-text)]">{key}</div>
                        <div className="text-xs text-[var(--mp-text-muted)]">{desc}</div>
                      </div>
                      <ToggleSwitch
                        checked={settings.contentFilter[key]}
                        onChange={() => toggleRating(key)}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* TYPES */}
              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--mp-text-muted)]">
                  Types
                </div>
                <div className="divide-y divide-[var(--mp-border)] overflow-hidden rounded-2xl border border-[var(--mp-border)] bg-white/[0.03]">
                  {(
                    [
                      ['Manga', 'Japanese comics'],
                      ['Manhwa', 'Korean comics'],
                      ['Manhua', 'Chinese comics'],
                      ['Other', 'Thai, Indonesian and other comics'],
                    ] as Array<[MangaType, string]>
                  ).map(([key, desc]) => (
                    <div key={key} className="flex items-center justify-between px-4 py-3">
                      <div>
                        <div className="text-sm font-semibold text-[var(--mp-text)]">{key}</div>
                        <div className="text-xs text-[var(--mp-text-muted)]">{desc}</div>
                      </div>
                      <ToggleSwitch
                        checked={settings.types[key]}
                        onChange={() => toggleType(key)}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* EXCLUDED */}
              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--mp-text-muted)]">
                  Excluded
                </div>
                <div className="divide-y divide-[var(--mp-border)] overflow-hidden rounded-2xl border border-[var(--mp-border)] bg-white/[0.03]">
                  {(
                    [
                      ['demographics', 'Demographics', settings.excluded.demographics],
                      ['genres', 'Genres', settings.excluded.genres],
                      ['themes', 'Themes', settings.excluded.themes],
                    ] as const
                  ).map(([id, label, arr]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPanel(id)}
                      className="flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-white/[0.04]"
                    >
                      <span className="text-sm font-semibold text-[var(--mp-text)]">{label}</span>
                      <span className="flex items-center gap-1.5 text-xs text-[var(--mp-text-muted)]">
                        {formatListSummary(arr)}
                        <ChevronRight className="h-4 w-4" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* DISPLAY */}
              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--mp-text-muted)]">
                  Display
                </div>
                <div className="divide-y divide-[var(--mp-border)] overflow-hidden rounded-2xl border border-[var(--mp-border)] bg-white/[0.03]">
                  <button
                    type="button"
                    onClick={() => setPanel('theme')}
                    className="flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-white/[0.04]"
                  >
                    <span className="text-sm font-semibold text-[var(--mp-text)]">Theme</span>
                    <span className="flex items-center gap-2 text-xs text-[var(--mp-text-muted)]">
                      <span
                        className="inline-block h-3.5 w-3.5 rounded-full border border-white/25"
                        style={{
                          background: `linear-gradient(135deg, ${
                            settings.display.themeId === 'custom'
                              ? settings.display.customAccent
                              : activeThemePreset[settings.display.mode].accent
                          } 50%, ${
                            settings.display.themeId === 'custom'
                              ? settings.display.customBg
                              : activeThemePreset[settings.display.mode].bg
                          } 50%)`,
                        }}
                      />
                      {settings.display.themeId === 'custom' ? 'Custom' : activeThemePreset.name} ·{' '}
                      {settings.display.mode === 'dark' ? 'Dark' : 'Light'}
                      <ChevronRight className="h-4 w-4" />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPanel('sections')}
                    className="flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-white/[0.04]"
                  >
                    <span className="text-sm font-semibold text-[var(--mp-text)]">
                      Home sections
                    </span>
                    <span className="flex items-center gap-1.5 text-xs text-[var(--mp-text-muted)]">
                      {shownSectionsCount === 5 ? 'All shown' : `${shownSectionsCount}/5 shown`}
                      <ChevronRight className="h-4 w-4" />
                    </span>
                  </button>
                  <div className="flex items-center justify-between px-4 py-3">
                    <div>
                      <div className="text-sm font-semibold text-[var(--mp-text)]">
                        Snowfall effect
                      </div>
                      <div className="text-xs text-[var(--mp-text-muted)]">
                        Gentle snow drifting across the background
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={settings.display.snowfall !== false}
                      onChange={() =>
                        updateSettings((p) => ({
                          ...p,
                          display: { ...p.display, snowfall: !(p.display.snowfall !== false) },
                        }))
                      }
                    />
                  </div>
                </div>
              </div>

              {/* COMMENTS */}
              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--mp-text-muted)]">
                  Comments
                </div>
                <div className="overflow-hidden rounded-2xl border border-[var(--mp-border)] bg-white/[0.03]">
                  <div className="flex items-center justify-between px-4 py-3">
                    <div>
                      <div className="text-sm font-semibold text-[var(--mp-text)]">
                        Show comments
                      </div>
                      <div className="text-xs text-[var(--mp-text-muted)]">
                        Hide the comment section on title and reader pages.
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={settings.showComments}
                      onChange={() =>
                        updateSettings((p) => ({ ...p, showComments: !p.showComments }))
                      }
                    />
                  </div>
                </div>
              </div>

              {/* APP */}
              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--mp-text-muted)]">
                  App
                </div>
                <div className="overflow-hidden rounded-2xl border border-[var(--mp-border)] bg-white/[0.03]">
                  <button
                    type="button"
                    onClick={handleInstallApp}
                    className="flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-white/[0.04]"
                  >
                    <span className="text-sm font-semibold text-[var(--mp-text)]">Install app</span>
                    <span className="flex items-center gap-1.5 text-xs text-[var(--mp-text-muted)]">
                      Home screen, desktop
                      <ChevronRight className="h-4 w-4" />
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* THEME PICKER SUB-PANEL (Exact match to Screenshot 6!) */}
          {panel === 'theme' && (
            <div className="space-y-4">
              {/* Dark / Light segmented toggle */}
              <div className="grid grid-cols-2 rounded-full border border-[var(--mp-border)] bg-white/[0.04] p-1">
                <button
                  type="button"
                  onClick={() =>
                    updateSettings((p) => ({ ...p, display: { ...p.display, mode: 'dark' } }))
                  }
                  className={`flex items-center justify-center gap-2 rounded-full py-2 text-xs font-bold transition ${
                    settings.display.mode === 'dark'
                      ? 'bg-[var(--mp-accent)] text-white shadow'
                      : 'text-[var(--mp-text-muted)] hover:text-[var(--mp-text)]'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" /> Dark
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateSettings((p) => ({ ...p, display: { ...p.display, mode: 'light' } }))
                  }
                  className={`flex items-center justify-center gap-2 rounded-full py-2 text-xs font-bold transition ${
                    settings.display.mode === 'light'
                      ? 'bg-[var(--mp-accent)] text-white shadow'
                      : 'text-[var(--mp-text-muted)] hover:text-[var(--mp-text)]'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" /> Light
                </button>
              </div>

              {/* 3x3 Theme Swatch Grid */}
              <div className="grid grid-cols-3 gap-2.5">
                {THEME_PRESETS.map((preset) => {
                  const pal = preset[settings.display.mode];
                  const selected = settings.display.themeId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        updateSettings((p) => ({
                          ...p,
                          display: { ...p.display, themeId: preset.id as ThemeId },
                        }))
                      }
                      className="group relative text-center focus:outline-none"
                    >
                      <div
                        className={`relative flex h-16 flex-col justify-between rounded-xl border p-2 transition ${
                          selected
                            ? 'border-[var(--mp-accent)] ring-2 ring-[var(--mp-accent)]/35'
                            : 'border-[var(--mp-border)] hover:border-white/30'
                        }`}
                        style={{ backgroundColor: pal.bg }}
                      >
                        <div
                          className="h-1.5 w-10 rounded-full opacity-40"
                          style={{ backgroundColor: pal.accent }}
                        />
                        <div
                          className="h-6 rounded-md border border-white/10"
                          style={{ backgroundColor: pal.bgElevated }}
                        >
                          <div
                            className="ml-auto mr-1.5 mt-3.5 h-1 w-5 rounded-full"
                            style={{ backgroundColor: pal.accent }}
                          />
                        </div>
                        {selected && (
                          <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--mp-accent)] text-white shadow">
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                      <div
                        className={`mt-1.5 text-xs font-medium ${
                          selected ? 'font-bold text-[var(--mp-text)]' : 'text-[var(--mp-text-muted)]'
                        }`}
                      >
                        {preset.name}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Custom Color Picker */}
              <div className="rounded-2xl border border-[var(--mp-border)] bg-white/[0.03] p-3">
                <button
                  type="button"
                  onClick={() =>
                    updateSettings((p) => ({
                      ...p,
                      display: { ...p.display, themeId: 'custom' },
                    }))
                  }
                  className="flex w-full items-center gap-3 text-left"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-[var(--mp-accent)]">
                    <Palette className="h-4 w-4" />
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-semibold text-[var(--mp-text)]">Custom</div>
                    <div className="text-xs text-[var(--mp-text-muted)]">Pick your own colors</div>
                  </div>
                  {settings.display.themeId === 'custom' && (
                    <Check className="h-4 w-4 text-[var(--mp-accent)]" />
                  )}
                </button>
                {settings.display.themeId === 'custom' && (
                  <div className="mt-3 grid grid-cols-2 gap-3 border-t border-[var(--mp-border)] pt-3">
                    <label className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-xs">
                      <span>Accent</span>
                      <input
                        type="color"
                        value={settings.display.customAccent}
                        onChange={(e) =>
                          updateSettings((p) => ({
                            ...p,
                            display: { ...p.display, customAccent: e.target.value },
                          }))
                        }
                        className="h-6 w-8 cursor-pointer bg-transparent"
                      />
                    </label>
                    <label className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-xs">
                      <span>Backdrop</span>
                      <input
                        type="color"
                        value={settings.display.customBg}
                        onChange={(e) =>
                          updateSettings((p) => ({
                            ...p,
                            display: { ...p.display, customBg: e.target.value },
                          }))
                        }
                        className="h-6 w-8 cursor-pointer bg-transparent"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Liquid Glass Intensity */}
              <div className="rounded-2xl border border-[var(--mp-border)] bg-white/[0.03] p-3">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[var(--mp-text)]">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--mp-accent)]" />
                  Liquid Glass Refraction
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['subtle', 'frosted', 'liquid'] as GlassIntensity[]).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() =>
                        updateSettings((p) => ({
                          ...p,
                          display: { ...p.display, glassMode: g },
                        }))
                      }
                      className={`rounded-xl py-1.5 text-xs font-semibold capitalize transition ${
                        settings.display.glassMode === g
                          ? 'bg-[var(--mp-accent)] text-white shadow'
                          : 'bg-white/5 text-[var(--mp-text-muted)] hover:bg-white/10'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* EXCLUDED LIST PANELS */}
          {(panel === 'demographics' || panel === 'genres' || panel === 'themes') && (
            <div className="space-y-1.5">
              {(panel === 'demographics'
                ? DEMOGRAPHICS_LIST
                : panel === 'genres'
                  ? GENRES_LIST
                  : THEMES_LIST
              ).map((val) => {
                const active = settings.excluded[panel].includes(val);
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => toggleExcluded(panel, val)}
                    className="flex w-full items-center justify-between rounded-xl border border-[var(--mp-border)] bg-white/[0.03] px-4 py-2.5 text-sm transition hover:bg-white/[0.06]"
                  >
                    <span>{val}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        active ? 'bg-rose-500/20 text-rose-300' : 'bg-white/5 text-[var(--mp-text-muted)]'
                      }`}
                    >
                      {active ? 'Excluded' : 'Shown'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* HOME SECTIONS */}
          {panel === 'sections' && (
            <div className="divide-y divide-[var(--mp-border)] overflow-hidden rounded-2xl border border-[var(--mp-border)] bg-white/[0.03]">
              {(
                [
                  ['popular', 'Most Recent Popular'],
                  ['shareBanner', 'Share MangaPoise Banner'],
                  ['newFollows', 'Most Follows · New Comics'],
                  ['recommended', 'Recommended for You'],
                  ['latestUpdates', 'Latest Updates'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="flex items-center justify-between px-4 py-3">
                  <span className="text-sm font-semibold">{label}</span>
                  <ToggleSwitch
                    checked={settings.display.homeSections[key]}
                    onChange={() =>
                      updateSettings((p) => ({
                        ...p,
                        display: {
                          ...p.display,
                          homeSections: {
                            ...p.display.homeSections,
                            [key]: !p.display.homeSections[key],
                          },
                        },
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          )}

          {/* INSTALL APP */}
          {panel === 'install' && (
            <div className="space-y-3 rounded-2xl border border-[var(--mp-border)] bg-white/[0.03] p-4 text-sm text-[var(--mp-text-muted)]">
              <div className="flex items-center gap-3 text-[var(--mp-text)]">
                <Download className="h-5 w-5 text-[var(--mp-accent)]" />
                <span className="font-bold">Install MangaPoise to Desktop / Mobile</span>
              </div>
              <p className="text-xs leading-relaxed">
                Click your browser's address-bar Install icon (Chrome/Edge) or choose{' '}
                <strong className="text-[var(--mp-text)]">Add to Home Screen</strong> on iOS/Android
                Safari to launch MangaPoise as a standalone full-screen Liquid Glass app.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[var(--mp-border)] px-6 py-3.5">
          <button
            type="button"
            onClick={resetSettings}
            className="text-xs font-semibold text-[var(--mp-text-muted)] transition hover:text-[var(--mp-text)]"
          >
            Reset to defaults
          </button>
          <button
            type="button"
            onClick={close}
            className="rounded-full bg-[var(--mp-accent)] px-6 py-2 text-xs font-bold text-white shadow-md shadow-[var(--mp-accent)]/25 transition hover:brightness-110"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
