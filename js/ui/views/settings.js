// Settings view: appearance, celebrations, auto-advance.
import { state, actions } from '../../state.js';
import { el, clear } from '../dom.js';

const THEME_OPTIONS = [
  ['system', 'System'],
  ['light', 'Light'],
  ['dark', 'Dark']
];

function appearance() {
  const pick = el(
    'select',
    { className: 'pick', 'aria-label': 'Appearance' },
    THEME_OPTIONS.map(([value, text]) => el('option', { value, textContent: text, selected: state.settings.theme === value }))
  );
  pick.addEventListener('change', () => actions.setSetting('theme', pick.value));
  return el('label', { className: 'setting row' }, [el('span', { textContent: 'Appearance' }), pick]);
}

function toggle(key, title, help) {
  const box = el('input', { type: 'checkbox', checked: state.settings[key] });
  box.addEventListener('change', () => actions.setSetting(key, box.checked));
  return el('label', { className: 'setting' }, [box, el('span', {}, [title, el('small', { textContent: help })])]);
}

export function renderSettings() {
  const body = document.getElementById('settingsBody');
  clear(body);
  body.append(
    appearance(),
    toggle('celebrations', 'Celebrations', 'Confetti on par, a bird on birdie, an eagle on eagle. Off when iOS Reduce Motion is on.'),
    toggle('autoAdvance', 'Auto-advance after entering a score', 'Moves to the next hole shortly after your last score tap.')
  );
}
