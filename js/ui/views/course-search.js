// Course lookup panel on the Card screen: search OpenGolfAPI, pick a course, fill the pars.
// The panel's DOM is built once and kept across Card re-renders, so typing keeps focus.
// renderCourseHints() refreshes the parts that depend on the round (the "copy pars" offer).
import { searchCourses, getCourse, CourseLookupError, MIN_QUERY } from '../../data/course-api.js';
import { courseLabel } from '../../data/course.js';
import { parsToApply, wouldOverwritePars, lastParsFor, hasPars } from '../../domain/course-fill.js';
import { state, actions, currentRound } from '../../state.js';
import { el, button, byId } from '../dom.js';

const DEBOUNCE_MS = 300;

/** Set by initCourseSearch(); redraws the round-dependent hints. */
let renderHints = () => {};

/** @param {CourseLookupError} e  @param {boolean} haveSaved */
function errorMessage(e, haveSaved) {
  switch (e.kind) {
    case 'offline':
      return 'Search needs a connection.' + (haveSaved ? ' Saved courses are listed below.' : '');
    case 'rate-limited':
      return "Course lookup's daily limit is used up. Try again tomorrow, or enter pars by hand.";
    case 'not-found':
      return "That course couldn't be found.";
    default:
      return "Course lookup isn't available right now. You can still enter pars by hand.";
  }
}

const matches = (c, q) => c.name.toLowerCase().includes(q.trim().toLowerCase());

/** Builds the panel once. Call at startup. */
export function initCourseSearch() {
  const root = byId('coursePanel');
  const input = el('input', {
    type: 'search',
    className: 'name search-input',
    placeholder: 'Search courses (US)',
    autocomplete: 'off',
    enterKeyHint: 'search',
    'aria-label': 'Search courses'
  });
  const status = el('div', { className: 'note', role: 'status' });
  const list = el('ul', { className: 'results', 'aria-label': 'Courses' });
  const attribution = el('small', { className: 'note' }, [
    'Course data: ',
    el('a', { href: 'https://opengolfapi.org', textContent: 'OpenGolfAPI', target: '_blank', rel: 'noopener' }),
    ' (ODbL)'
  ]);
  const search = el('div', { className: 'search', hidden: true }, [input, status, list, attribution]);
  const toggle = button('Find course', () => (search.hidden ? open() : close()), {
    className: 'tool',
    'aria-expanded': 'false'
  });
  const hints = el('div', { className: 'coursehints' });
  root.replaceChildren(el('div', { className: 'courserow' }, [toggle, hints]), search);

  /** @type {AbortController | null} */
  let inflight = null;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;

  function setStatus(text) {
    status.textContent = text;
  }

  /** @param {Array<{ id: string, name: string, city: string, state: string, saved?: boolean }>} items */
  function showResults(items) {
    list.replaceChildren(
      ...items.map((c) =>
        el('li', {}, [
          button(courseLabel(c) + (c.saved ? ' \u2605' : ''), () => pick(c), {
            className: 'result',
            'aria-label': c.name
          })
        ])
      )
    );
  }

  const savedMatching = (q) =>
    state.courses.courses.filter((c) => !q || matches(c, q)).map((c) => ({ ...c, saved: true }));

  function open() {
    search.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    toggle.textContent = 'Close search';
    input.value = '';
    const saved = savedMatching('');
    showResults(saved);
    setStatus(saved.length ? 'Saved courses:' : '');
    input.focus();
  }

  function close() {
    clearTimeout(timer);
    inflight?.abort();
    search.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.textContent = 'Find course';
    list.replaceChildren();
    setStatus('');
  }

  async function runSearch(q) {
    inflight?.abort();
    const saved = savedMatching(q);
    if (q.trim().length < MIN_QUERY) {
      showResults(saved);
      setStatus(q.trim() ? `Type at least ${MIN_QUERY} letters to search.` : saved.length ? 'Saved courses:' : '');
      return;
    }
    const ctrl = new AbortController();
    inflight = ctrl;
    showResults(saved);
    setStatus('Searching\u2026');
    try {
      const found = await searchCourses(q, { signal: ctrl.signal });
      const savedIds = new Set(saved.map((c) => c.id));
      const items = [...saved, ...found.filter((c) => !savedIds.has(c.id))];
      showResults(items);
      setStatus(items.length ? '' : 'No courses found. Try a shorter name, or enter pars by hand.');
    } catch (e) {
      if (e instanceof CourseLookupError && e.kind === 'aborted') return;
      setStatus(
        errorMessage(e instanceof CourseLookupError ? e : new CourseLookupError('unavailable'), saved.length > 0)
      );
    }
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => runSearch(input.value), DEBOUNCE_MS);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      clearTimeout(timer);
      runSearch(input.value);
    }
  });

  async function pick(c) {
    inflight?.abort();
    // Saved courses work offline; others are fetched for their scorecard.
    let course = state.courses.courses.find((s) => s.id === c.id);
    if (!course) {
      setStatus('Loading ' + c.name + '\u2026');
      try {
        course = await getCourse(c.id);
      } catch (e) {
        setStatus(errorMessage(e instanceof CourseLookupError ? e : new CourseLookupError('unavailable'), false));
        return;
      }
    }
    const repeatNine =
      course.pars?.length === 9 && confirm(`${course.name} has 9 holes. Play the 9 twice to fill all 18 holes?`);
    const pars = parsToApply(course, { repeatNine });
    if (
      wouldOverwritePars(currentRound(), pars) &&
      !confirm(`Replace the pars you've entered with ${course.name}'s pars?`)
    ) {
      setStatus('Pars left as they were.');
      return;
    }
    actions.applyCourse(course, { repeatNine });
    close();
    const filled = course.pars
      ? `Filled ${pars.length} pars from ${course.name}.`
      : `${course.name} has no hole pars in the course data. Enter them by hand.`;
    showHint(filled);
  }

  /** A one-off message shown in the hints area until the next render. */
  let flash = '';
  function showHint(text) {
    flash = text;
    renderCourseHints();
  }

  renderHints = () => {
    const round = currentRound();
    const items = [];
    if (flash) {
      items.push(el('span', { className: 'note', role: 'status', textContent: flash }));
      flash = '';
    }
    const last = lastParsFor(state.data.rounds, round);
    if (last && !hasPars(round, last.pars)) {
      items.push(
        button(
          'Copy pars from your last round here' + (last.date ? ` (${last.date})` : ''),
          () => {
            if (wouldOverwritePars(round, last.pars) && !confirm("Replace the pars you've entered?")) return;
            actions.copyParsFrom(last.roundId);
          },
          { className: 'tool' }
        )
      );
    }
    hints.replaceChildren(...items);
  };
  renderHints();
}

/** Refresh the round-dependent parts of the panel (called on every Card render). */
export const renderCourseHints = () => renderHints();
