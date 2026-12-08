// Entry point: wires the screens together and starts the app.
import { state, onChange } from './state.js';
import { applyTheme } from './ui/theme.js';
import { keepScreenAwake } from './ui/effects.js';
import { startRouter, onNavigate, refresh } from './ui/router.js';
import { renderHole, cancelAutoAdvance } from './ui/views/hole.js';
import { renderCard } from './ui/views/card.js';
import { initCourseSearch } from './ui/views/course-search.js';
import { renderHistory, bindHistoryActions } from './ui/views/history.js';
import { renderSettings } from './ui/views/settings.js';
import { renderStats } from './ui/views/stats.js';

const SCREENS = {
  hole: renderHole,
  card: renderCard,
  history: renderHistory,
  stats: renderStats,
  settings: renderSettings
};

applyTheme(state.settings.theme);
// Every state change re-applies the theme and re-renders the current screen.
onChange(() => {
  applyTheme(state.settings.theme);
  refresh();
});
keepScreenAwake();
bindHistoryActions();
initCourseSearch();
onNavigate(cancelAutoAdvance);
startRouter((name) => SCREENS[name]());

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {}); // offline support is optional
}
