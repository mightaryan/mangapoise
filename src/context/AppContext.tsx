import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ContentRating, CrawlerStatus, MangaType } from '../../shared/types.ts';
import { applyThemeToDocument, type GlassIntensity, type ThemeId, type ThemeMode } from '../lib/themes.ts';
import { loadPersistedSync, readCacheSnapshot, savePersistedAll } from '../lib/storage.ts';

export interface HomeSectionsConfig {
  popular: boolean;
  shareBanner: boolean;
  newFollows: boolean;
  recommended: boolean;
  latestUpdates: boolean;
}

export interface UserSettings {
  contentFilter: Record<ContentRating, boolean>;
  types: Record<MangaType, boolean>;
  excluded: {
    demographics: string[];
    genres: string[];
    themes: string[];
  };
  display: {
    mode: ThemeMode;
    themeId: ThemeId;
    customAccent: string;
    customBg: string;
    glassMode: GlassIntensity;
    homeSections: HomeSectionsConfig;
  };
  showComments: boolean;
}

export interface BookmarkItem {
  seriesId: string;
  title: string;
  coverUrl: string;
  type: MangaType;
  latestChapter?: string;
  addedAt: string;
}

export interface HistoryItem {
  seriesId: string;
  title: string;
  coverUrl: string;
  chapterId: string;
  chapter: string;
  page: number;
  totalPages: number;
  updatedAt: string;
}

export type ReactionId = 'upvote' | 'funny' | 'love' | 'surprised' | 'angry' | 'sad';

export interface CommentReply {
  id: string;
  author: string;
  avatarColor: string;
  text: string;
  createdAt: string;
  likes: number;
  dislikes: number;
}

export interface CommentEntry extends CommentReply {
  replies: CommentReply[];
}

export const DEFAULT_SETTINGS: UserSettings = {
  contentFilter: {
    Safe: true,
    Suggestive: true,
    Erotica: false,
    Pornographic: false,
  },
  types: {
    Manga: true,
    Manhwa: true,
    Manhua: true,
    Other: true,
  },
  excluded: {
    demographics: [],
    genres: [],
    themes: [],
  },
  display: {
    mode: 'dark',
    themeId: 'default',
    customAccent: '#2f80ed',
    customBg: '#0c1018',
    glassMode: 'liquid',
    homeSections: {
      popular: true,
      shareBanner: true,
      newFollows: true,
      recommended: true,
      latestUpdates: true,
    },
  },
  showComments: true,
};

interface AppContextValue {
  settings: UserSettings;
  updateSettings: (updater: (prev: UserSettings) => UserSettings) => void;
  resetSettings: () => void;
  settingsOpen: boolean;
  setSettingsOpen: (v: boolean) => void;
  crawlerOpen: boolean;
  setCrawlerOpen: (v: boolean) => void;
  nickname: string;
  setNickname: (name: string) => void;
  bookmarks: Record<string, BookmarkItem>;
  toggleBookmark: (item: Omit<BookmarkItem, 'addedAt'>) => void;
  readingQueue: Record<string, BookmarkItem>;
  toggleQueue: (item: Omit<BookmarkItem, 'addedAt'>) => void;
  history: Record<string, HistoryItem>;
  recordProgress: (item: Omit<HistoryItem, 'updatedAt'>) => void;
  removeHistoryItem: (seriesId: string) => void;
  clearHistory: () => void;
  readChapters: Record<string, string[]>;
  markChapterRead: (seriesId: string, chapterId: string) => void;
  ratings: Record<string, number>;
  setSeriesRating: (seriesId: string, stars: number) => void;
  reactionsBySeries: Record<string, ReactionId>;
  toggleReaction: (seriesId: string, reaction: ReactionId) => void;
  commentsBySeries: Record<string, CommentEntry[]>;
  postComment: (seriesId: string, text: string, parentId?: string, authorName?: string) => void;
  voteComment: (seriesId: string, commentId: string, dir: 'up' | 'down') => void;
  crawlerStatus: CrawlerStatus | null;
  triggerCrawl: () => Promise<void>;
  toast: string | null;
  showToast: (msg: string) => void;
  installPromptEvent: any;
}

const SETTINGS_KEY = 'mangapulse_settings_v1';
const USER_DATA_KEY = 'mangapulse_user_v1';

const AppContext = createContext<AppContextValue | null>(null);

function loadSettings(): UserSettings {
  const p = loadPersistedSync<Partial<UserSettings>>(SETTINGS_KEY, 'mp_cfg', {});
  return {
    ...DEFAULT_SETTINGS,
    ...p,
    contentFilter: { ...DEFAULT_SETTINGS.contentFilter, ...(p.contentFilter || {}) },
    types: { ...DEFAULT_SETTINGS.types, ...(p.types || {}) },
    excluded: { ...DEFAULT_SETTINGS.excluded, ...(p.excluded || {}) },
    display: {
      ...DEFAULT_SETTINGS.display,
      ...(p.display || {}),
      homeSections: {
        ...DEFAULT_SETTINGS.display.homeSections,
        ...(p.display?.homeSections || {}),
      },
    },
  };
}

function loadUserData() {
  const parsed = loadPersistedSync<any>(USER_DATA_KEY, 'mp_lib', {});
  return {
    nickname: parsed.nickname || parsed.user?.name || 'Reader',
    bookmarks: parsed.bookmarks || ({} as Record<string, BookmarkItem>),
    readingQueue: parsed.readingQueue || ({} as Record<string, BookmarkItem>),
    history: parsed.history || ({} as Record<string, HistoryItem>),
    readChapters: parsed.readChapters || ({} as Record<string, string[]>),
    ratings: parsed.ratings || ({} as Record<string, number>),
    reactionsBySeries: parsed.reactionsBySeries || ({} as Record<string, ReactionId>),
    commentsBySeries: parsed.commentsBySeries || ({} as Record<string, CommentEntry[]>),
  };
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<UserSettings>(loadSettings);
  const [userData, setUserData] = useState(loadUserData);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [crawlerOpen, setCrawlerOpen] = useState(false);
  const [crawlerStatus, setCrawlerStatus] = useState<CrawlerStatus | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [installPromptEvent, setInstallPromptEvent] = useState<any>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    applyThemeToDocument({
      themeId: settings.display.themeId,
      mode: settings.display.mode,
      glassMode: settings.display.glassMode,
      customAccent: settings.display.customAccent,
      customBg: settings.display.customBg,
    });
    savePersistedAll(SETTINGS_KEY, 'mp_cfg', 'settings', settings);
  }, [settings]);

  useEffect(() => {
    // Save slim subset in cookies (bookmarks, queue, recent history, nickname) & full snapshot in Cache + localStorage
    const recentHistory = Object.fromEntries(
      Object.entries(userData.history || {})
        .sort((a: any, b: any) => Date.parse(b[1].updatedAt) - Date.parse(a[1].updatedAt))
        .slice(0, 12)
    );
    const cookieCompact = {
      nickname: userData.nickname,
      bookmarks: userData.bookmarks,
      readingQueue: userData.readingQueue,
      history: recentHistory,
      ratings: userData.ratings,
      reactionsBySeries: userData.reactionsBySeries,
    };
    savePersistedAll(USER_DATA_KEY, 'mp_lib', 'library', userData, cookieCompact);
  }, [userData]);

  // Restore from Browser Cache API if localStorage/cookies were both cleared
  useEffect(() => {
    const isEmpty =
      Object.keys(userData.bookmarks || {}).length === 0 &&
      Object.keys(userData.history || {}).length === 0 &&
      Object.keys(userData.readingQueue || {}).length === 0;
    if (!isEmpty) return;
    void readCacheSnapshot<any>('library').then((cached) => {
      if (
        cached &&
        (Object.keys(cached.bookmarks || {}).length > 0 ||
          Object.keys(cached.history || {}).length > 0 ||
          Object.keys(cached.readingQueue || {}).length > 0)
      ) {
        setUserData((prev: any) => ({ ...prev, ...cached }));
      }
    });
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    fetch('/api/crawler/status')
      .then((r) => r.json())
      .then((d) => setCrawlerStatus(d))
      .catch(() => {});

    const es = new EventSource('/api/crawler/stream');
    es.onmessage = (ev) => {
      try {
        setCrawlerStatus(JSON.parse(ev.data));
      } catch {
        // Ignore parse glitch
      }
    };
    return () => es.close();
  }, []);

  const updateSettings = useCallback((updater: (prev: UserSettings) => UserSettings) => {
    setSettings((prev) => updater(prev));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    showToast('Settings reset to defaults');
  }, [showToast]);

  const setNickname = useCallback((name: string) => {
    const clean = name.trim() || 'Reader';
    setUserData((prev: any) => ({ ...prev, nickname: clean }));
  }, []);

  const toggleBookmark = useCallback(
    (item: Omit<BookmarkItem, 'addedAt'>) => {
      setUserData((prev: any) => {
        const next = { ...prev.bookmarks };
        if (next[item.seriesId]) {
          delete next[item.seriesId];
          showToast(`Removed "${item.title}" from bookmarks`);
        } else {
          next[item.seriesId] = { ...item, addedAt: new Date().toISOString() };
          showToast(`Bookmarked "${item.title}"`);
        }
        return { ...prev, bookmarks: next };
      });
    },
    [showToast]
  );

  const toggleQueue = useCallback(
    (item: Omit<BookmarkItem, 'addedAt'>) => {
      setUserData((prev: any) => {
        const next = { ...(prev.readingQueue || {}) };
        if (next[item.seriesId]) {
          delete next[item.seriesId];
          showToast(`Removed "${item.title}" from Reading Queue`);
        } else {
          next[item.seriesId] = { ...item, addedAt: new Date().toISOString() };
          showToast(`Added "${item.title}" to Reading Queue`);
        }
        return { ...prev, readingQueue: next };
      });
    },
    [showToast]
  );

  const removeHistoryItem = useCallback(
    (seriesId: string) => {
      setUserData((prev: any) => {
        const next = { ...(prev.history || {}) };
        delete next[seriesId];
        return { ...prev, history: next };
      });
      showToast('Removed from Continue Reading');
    },
    [showToast]
  );

  const clearHistory = useCallback(() => {
    setUserData((prev: any) => ({ ...prev, history: {} }));
    showToast('Reading history cleared');
  }, [showToast]);

  const recordProgress = useCallback((item: Omit<HistoryItem, 'updatedAt'>) => {
    setUserData((prev: any) => {
      const prevRead: string[] = prev.readChapters?.[item.seriesId] || [];
      const nextRead = prevRead.includes(item.chapterId)
        ? prevRead
        : [...prevRead, item.chapterId];
      return {
        ...prev,
        history: {
          ...prev.history,
          [item.seriesId]: { ...item, updatedAt: new Date().toISOString() },
        },
        readChapters: {
          ...prev.readChapters,
          [item.seriesId]: nextRead,
        },
      };
    });
  }, []);

  const markChapterRead = useCallback((seriesId: string, chapterId: string) => {
    setUserData((prev: any) => {
      const curr: string[] = prev.readChapters?.[seriesId] || [];
      const next = curr.includes(chapterId)
        ? curr.filter((x) => x !== chapterId)
        : [...curr, chapterId];
      return {
        ...prev,
        readChapters: {
          ...prev.readChapters,
          [seriesId]: next,
        },
      };
    });
  }, []);

  const setSeriesRating = useCallback(
    (seriesId: string, stars: number) => {
      setUserData((prev: any) => ({
        ...prev,
        ratings: { ...prev.ratings, [seriesId]: stars },
      }));
      showToast(`Rated ${stars}/10`);
    },
    [showToast]
  );

  const toggleReaction = useCallback(
    (seriesId: string, reaction: ReactionId) => {
      setUserData((prev: any) => {
        const curr = prev.reactionsBySeries || {};
        const next = { ...curr };
        if (next[seriesId] === reaction) {
          delete next[seriesId];
        } else {
          next[seriesId] = reaction;
        }
        return { ...prev, reactionsBySeries: next };
      });
    },
    []
  );

  const postComment = useCallback(
    (seriesId: string, text: string, parentId?: string, authorName?: string) => {
      const clean = text.trim();
      if (!clean) return;
      const author = (authorName || userData.nickname || 'Reader').trim() || 'Reader';
      const colors = ['#3b82f6', '#8b5cf6', '#10b981', '#ec4899', '#f59e0b'];
      const avatarColor = colors[author.length % colors.length];
      const entry: CommentEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        author,
        avatarColor,
        text: clean,
        createdAt: new Date().toISOString(),
        likes: 1,
        dislikes: 0,
        replies: [],
      };
      setUserData((prev: any) => {
        const list: CommentEntry[] = prev.commentsBySeries?.[seriesId] || [];
        let nextList: CommentEntry[];
        if (parentId) {
          nextList = list.map((c) =>
            c.id === parentId ? { ...c, replies: [...c.replies, entry] } : c
          );
        } else {
          nextList = [entry, ...list];
        }
        return {
          ...prev,
          nickname: author,
          commentsBySeries: {
            ...prev.commentsBySeries,
            [seriesId]: nextList,
          },
        };
      });
      showToast('Comment posted');
    },
    [userData.nickname, showToast]
  );

  const voteComment = useCallback((seriesId: string, commentId: string, dir: 'up' | 'down') => {
    setUserData((prev: any) => {
      const list: CommentEntry[] = prev.commentsBySeries?.[seriesId] || [];
      const bump = (c: CommentReply): CommentReply =>
        c.id === commentId
          ? {
              ...c,
              likes: dir === 'up' ? c.likes + 1 : c.likes,
              dislikes: dir === 'down' ? c.dislikes + 1 : c.dislikes,
            }
          : c;
      const nextList = list.map((c) => ({
        ...bump(c),
        replies: c.replies.map(bump),
      }));
      return {
        ...prev,
        commentsBySeries: {
          ...prev.commentsBySeries,
          [seriesId]: nextList,
        },
      };
    });
  }, []);

  const triggerCrawl = useCallback(async () => {
    showToast('Autopilot crawling 2,000+ English titles across all 7 sites...');
    const res = await fetch('/api/crawler/trigger', { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      setCrawlerStatus(data);
      showToast(`Sync complete: ${data.englishReadyCount} English titles ready`);
    }
  }, [showToast]);

  return (
    <AppContext.Provider
      value={{
        settings,
        updateSettings,
        resetSettings,
        settingsOpen,
        setSettingsOpen,
        crawlerOpen,
        setCrawlerOpen,
        nickname: userData.nickname || 'Reader',
        setNickname,
        bookmarks: userData.bookmarks || {},
        toggleBookmark,
        readingQueue: userData.readingQueue || {},
        toggleQueue,
        history: userData.history || {},
        recordProgress,
        removeHistoryItem,
        clearHistory,
        readChapters: userData.readChapters || {},
        markChapterRead,
        ratings: userData.ratings || {},
        setSeriesRating,
        reactionsBySeries: userData.reactionsBySeries || {},
        toggleReaction,
        commentsBySeries: userData.commentsBySeries || {},
        postComment,
        voteComment,
        crawlerStatus,
        triggerCrawl,
        toast,
        showToast,
        installPromptEvent,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
