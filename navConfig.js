// The five bottom-bar sections, and which existing screens ("tabs") live
// inside each one. Every screen keeps its own tab key, so anything in the
// app that jumps somewhere with setTab('habits') still works - the bottom
// bar just works out which section that screen belongs to.

export const SECTIONS = [
  { key: 'home', label: 'Home', icon: 'home-variant-outline' },
  { key: 'tracking', label: 'Tracking', icon: 'movie-open-outline' },
  { key: 'info', label: 'Information', icon: 'view-grid-outline' },
  { key: 'habits', label: 'Habits', icon: 'fire' },
  { key: 'settings', label: 'Settings', icon: 'cog-outline' },
];

// Sub-screens shown as chips at the top of each section.
export const SUBS = {
  home: [
    { tab: 'home', label: 'Calendar' },
    { tab: 'tasks', label: 'Tasks' },
    { tab: 'calendar', label: 'Today' },
  ],
  tracking: [
    { tab: 'tracker', label: 'Tracker' },
    { tab: 'priority', label: 'Finished' },
  ],
  info: [
    { tab: 'savings', label: 'Money' },
    { tab: 'buylist', label: 'Buylist' },
    { tab: 'earn', label: 'Earn' },
    { tab: 'ads', label: 'Ads' },
    { tab: 'information', label: 'Links' },
    { tab: 'recipes', label: 'Recipes' },
    { tab: 'places', label: 'Dating' },
    { tab: 'travel', label: 'Travel' },
    { tab: 'restaurants', label: 'Restaurants' },
    { tab: 'sidequests', label: 'Side Quests' },
  ],
  habits: [
    { tab: 'habits', label: 'Habits' },
    { tab: 'roadmaps', label: 'Roadmaps' },
  ],
  settings: [
    { tab: 'settings', label: 'App & Data' },
    { tab: 'simplify', label: 'Simplify' },
  ],
};

// Screens that sit "under" a chip rather than being a chip themselves.
const ALIASES = { 'idleon-tracker': 'sidequests' };

export function sectionOf(tab) {
  const t = ALIASES[tab] || tab;
  for (const s of SECTIONS) {
    if (SUBS[s.key].some((x) => x.tab === t)) return s.key;
  }
  return 'home';
}

export function activeSubTab(tab) {
  return ALIASES[tab] || tab;
}

// The screen a section opens on when you tap its bottom-bar icon.
export const SECTION_DEFAULT_TAB = {
  home: 'home',
  tracking: 'tracker',
  info: 'savings',
  habits: 'habits',
  settings: 'settings',
};

// Chips that can be hidden from Settings > Simplify (everything except the
// Settings pair, so you can never lock yourself out of the switch).
export function hideableSubs() {
  const out = [];
  SECTIONS.forEach((s) => {
    if (s.key === 'settings') return;
    SUBS[s.key].forEach((x) => out.push({ ...x, section: s.key }));
  });
  return out;
}

export function visibleSubs(sectionKey, prefs, activeTab) {
  const hidden = (prefs && prefs.hiddenSubs) || {};
  const active = activeSubTab(activeTab);
  return SUBS[sectionKey].filter((x) => !hidden[x.tab] || x.tab === active);
}
