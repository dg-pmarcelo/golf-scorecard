// Settings view: appearance, celebrations, auto-advance.
import { THEMES } from '../../data/schema.js';
import { state, actions } from '../../state.js';
import { el, clear, byId } from '../dom.js';

const THEME_LABELS = { system: 'System', light: 'Light', dark: 'Dark' };

function appearance() {
  const pick = el(
    'select',
    { className: 'pick', 'aria-label': 'Appearance' },
    THEMES.map((value) =>
      el('option', { value, textContent: THEME_LABELS[value], selected: state.settings.theme === value })
    )
  );
  pick.addEventListener('change', () => {
    const theme = THEMES.find((t) => t === pick.value);
    if (theme) actions.setSetting('theme', theme);
  });
  return el('label', { className: 'setting row' }, [el('span', { textContent: 'Appearance' }), pick]);
}

function toggle(key, title, help) {
  const box = el('input', { type: 'checkbox', checked: state.settings[key] });
  box.addEventListener('change', () => actions.setSetting(key, box.checked));
  return el('label', { className: 'setting' }, [box, el('span', {}, [title, el('small', { textContent: help })])]);
}

export function renderSettings() {
  const body = byId('settingsBody');
  clear(body);
  body.append(
    appearance(),
    toggle(
      'celebrations',
      'Celebrations',
      'Confetti on par, a bird on birdie, an eagle on eagle. Off when iOS Reduce Motion is on.'
    ),
    toggle(
      'autoAdvance',
      'Auto-advance after entering a score',
      'Moves to the next hole shortly after your last score tap.'
    ),
    toggle('showDrinks', 'Track drinks', 'Beer and soju counters on each hole, with totals and stats.')
  );
}
