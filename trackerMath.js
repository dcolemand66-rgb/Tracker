export const EPISODIC_LABELS = ['anime', 'tv series', 'tv show', 'tv'];
export const MANGA_LABELS = ['manga', 'comic', 'comics', 'manhwa', 'webtoon'];
export const GAME_LABELS = ['game', 'games', 'video game', 'video games'];
export const MOVIE_LABELS = ['movie', 'movies', 'film', 'films'];

export function isEpisodicCategory(categories, catId) {
  if (catId === 'anime' || catId === 'tv_series') return true;
  const cat = categories.find((c) => c.id === catId);
  if (!cat) return false;
  return EPISODIC_LABELS.includes((cat.label || '').trim().toLowerCase());
}

// Manga (and similar) track progress by chapter instead of episode, and
// don't use the "Coming Soon" release-date flow the way a show or game does.
export function isMangaCategory(categories, catId) {
  if (catId === 'manga') return true;
  const cat = categories.find((c) => c.id === catId);
  if (!cat) return false;
  return MANGA_LABELS.includes((cat.label || '').trim().toLowerCase());
}

// Games track progress by completion % instead of episode/chapter count.
// The id check alone used to be the only path (item.category === 'game'
// with no fallback at all) - if a user's actual "Games" category didn't
// happen to have that exact id (e.g. one made through "+ New Category",
// which assigns a random id), the % tracking silently never activated.
// This now matches the same permanent-id + label-fallback pattern as
// manga/anime above.
export function isGameCategory(categories, catId) {
  if (catId === 'game') return true;
  const cat = categories.find((c) => c.id === catId);
  if (!cat) return false;
  return GAME_LABELS.includes((cat.label || '').trim().toLowerCase());
}

// A movie isn't tracked by episode/chapter count or completion % - it's
// either watched or it isn't. Without this, a movie item fell through
// to the same "ongoing series" fallback an anime/show with no episode
// total yet uses, which is why movies were showing an episode-style
// counter + stepper that meant nothing for them.
export function isMovieCategory(categories, catId) {
  if (catId === 'movie') return true;
  const cat = categories.find((c) => c.id === catId);
  if (!cat) return false;
  return MOVIE_LABELS.includes((cat.label || '').trim().toLowerCase());
}

export function catLabel(categories, id) {
  const c = categories.find((c) => c.id === id);
  return c ? c.label : 'Other';
}

export function catColor(categories, id) {
  const c = categories.find((c) => c.id === id);
  return c ? c.color : '#8a8474';
}

// Logs a timestamped snapshot whenever progress actually moves forward,
// so a pace (units/day) can be worked out later. One entry per calendar
// day - repeated bumps on the same day update that day's entry rather
// than stacking, so the log reflects "where you ended up today", not
// every individual tap.
export function appendProgressLog(item, newValue) {
  const log = item.progressLog || [];
  const today = new Date().toISOString().slice(0, 10);
  const filtered = log.filter((e) => e.date !== today);
  return [...filtered, { date: today, value: newValue, at: Date.now() }].slice(-30);
}

// How many episodes of a weekly-release anime/show have actually aired
// so far, separate from how many the person has WATCHED (epCurrent).
// Given the date episode 1 aired and a total episode count, assumes one
// new episode drops every 7 days and counts forward from there - so a
// 12-episode show that started 8 weeks ago reads as "fully released"
// even if the person is still only 3 episodes into watching it. That
// distinction (released vs. watched) is the point: it answers "has this
// finished airing yet", which the watched count alone can't.
// Whole calendar days between today and a Coming Soon item's release
// date - negative once it's passed (shouldn't normally be seen, since
// TrackerScreen auto-clears "coming_soon" the day a known release date
// arrives), null for free-text dates ("Fall 2026", "TBA") since there's
// no real date to count down to.
export function daysUntilRelease(releaseDate) {
  if (!releaseDate || !/^\d{4}-\d{2}-\d{2}$/.test(releaseDate)) return null;
  const target = new Date(releaseDate + 'T00:00:00');
  if (isNaN(target.getTime())) return null;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - startOfToday) / (24 * 60 * 60 * 1000));
}

// Whole days until the LAST episode of a weekly-release show airs
// (episode 1's date + one week per remaining episode). Returns null when
// there's no air date / total, and null once the finale has already aired -
// a finished-airing show has no countdown to show. 0 means it airs today.
export function daysUntilFinale(airDate, epTotal) {
  const total = Number(epTotal) || 0;
  if (!airDate || total <= 0) return null;
  const start = new Date(airDate + 'T00:00:00');
  if (isNaN(start.getTime())) return null;
  const finale = new Date(start.getTime() + (total - 1) * 7 * 24 * 60 * 60 * 1000);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((finale - startOfToday) / (24 * 60 * 60 * 1000));
  return days >= 0 ? days : null;
}

export function releasedEpisodeCount(airDate, epTotal) {
  const total = Number(epTotal) || 0;
  if (!airDate || total <= 0) return null;
  const start = new Date(airDate + 'T00:00:00');
  if (isNaN(start.getTime())) return null;
  const now = new Date();
  const daysSince = Math.floor((now - start) / (24 * 60 * 60 * 1000));
  if (daysSince < 0) return 0; // hasn't started airing yet
  const released = Math.floor(daysSince / 7) + 1;
  return Math.max(0, Math.min(total, released));
}

// A day estimate is a nice bonus when there happens to be at least two
// days of logged progress to derive a pace from, but it's optional -
// estimateCompletion below never depends on this to produce a result.
function estimatePaceDays(item, remaining) {
  const log = item.progressLog || [];
  if (log.length < 2) return null;
  const sorted = [...log].sort((a, b) => a.at - b.at);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const daysElapsed = (last.at - first.at) / (24 * 60 * 60 * 1000);
  const unitsGained = last.value - first.value;
  if (daysElapsed <= 0 || unitsGained <= 0) return null;
  const pace = unitsGained / daysElapsed;
  return Math.max(1, Math.ceil(remaining / pace));
}

// Automatic and immediate: works the moment an item has a Current/Total
// entered, no separate logging step needed and nothing to re-add - it
// reads straight off whatever's already on the item. Ranked by remaining
// percentage, since that's the actual answer to "which one is fastest to
// finish" - whichever item has the least percentage left is listed first.
export function estimateCompletion(item, categories) {
  let current;
  let total;
  if (isGameCategory(categories, item.category)) {
    current = Number(item.gamePercent) || 0;
    total = 100;
  } else {
    // Manga reads epCurrent/epTotal just like episodes - that's what the
    // Add/Edit form and the +/- steppers actually write to. This used to
    // read progressCurrent/progressTotal (the game trophy fields), so
    // manga never had a completion and silently never ranked.
    current = Number(item.epCurrent) || 0;
    total = Number(item.epTotal) || 0;
  }
  if (!total || current >= total) return null;
  const remaining = total - current;
  const percent = Math.round((current / total) * 100);
  const remainingPercent = 100 - percent;
  return { percent, remainingPercent, remaining, total, days: estimatePaceDays(item, remaining) };
}
