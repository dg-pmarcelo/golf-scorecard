// Stats view: trends across completed rounds, scoring by par, fairway misses, putting, bests.
import { fmtVs } from '../../domain/rules.js';
import { roundSeries, scoringByPar, fairwayResults, putting, bests, drinkInsights } from '../../domain/insights.js';
import { state } from '../../state.js';
import { el, byId, clear } from '../dom.js';
import { lineChart } from '../chart.js';

const one = (n) => String(Math.round(n * 10) / 10);
const pct = (r) => (r === null ? '\u2013' : Math.round(r * 100) + '%');
const vsText = (v) => (v === null ? '' : ' (' + fmtVs(Math.round(v * 10) / 10) + ')');
const mean = (xs) => {
  const v = xs.filter((x) => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

function section(title, children) {
  return el('section', { className: 'stats statcard' }, [el('h2', { textContent: title }), ...children]);
}

const note = (text) => el('div', { className: 'note', textContent: text });

/**
 * One trend card: latest value, average, and a chart when there are 2+ rounds.
 * `latestText`/`averageText` override the formatted numbers (e.g. score with vs par).
 * @param {{ label: string, values: Array<number | null>, format: (n: number) => string,
 *   latestText?: string, averageText?: string, lowerIsBetter?: boolean }} m
 */
function metric({ label, values, format, latestText, averageText, lowerIsBetter = false }) {
  const latest = values[values.length - 1];
  const average = mean(values);
  const chart = lineChart(values, `${label} per completed round, oldest to newest`, { lowerIsBetter });
  return el('div', { className: 'metric' }, [
    el('div', { className: 'metric-head' }, [
      el('span', { textContent: label }),
      el('b', { textContent: latestText ?? (latest == null ? '\u2013' : format(latest)) })
    ]),
    el('small', {
      className: 'note',
      textContent: 'Average ' + (averageText ?? (average === null ? '\u2013' : format(average)))
    }),
    ...(chart ? [chart] : [])
  ]);
}

function trends(series) {
  if (!series.length) return section('Trends', [note('Trends appear once a round has all 18 scores.')]);
  const col = (k) => series.map((r) => r[k]);
  const last = series[series.length - 1];
  return section(`Trends \u00b7 ${series.length} round${series.length === 1 ? '' : 's'}`, [
    el('div', { className: 'metrics' }, [
      metric({
        label: 'Score',
        values: col('score'),
        format: one,
        latestText: last.score + vsText(last.vs),
        averageText: one(mean(col('score')) ?? 0) + vsText(mean(col('vs'))),
        lowerIsBetter: true
      }),
      metric({ label: 'Putts', values: col('putts'), format: one, lowerIsBetter: true }),
      metric({ label: 'Fairways', values: col('fairwayRate'), format: pct }),
      metric({ label: 'Scoring Zone', values: col('scoringZoneRate'), format: pct }),
      metric({ label: 'Convert', values: col('convertRate'), format: pct }),
      metric({ label: 'Shanks', values: col('shanks'), format: one, lowerIsBetter: true })
    ])
  ]);
}

function byPar(rounds) {
  const rows = scoringByPar(rounds);
  if (!rows.length) return section('Scoring by par', [note('Enter par and score on a few holes to see this.')]);
  return section('Scoring by par', [
    el(
      'div',
      { className: 'grid' },
      rows.map((r) =>
        el('div', {}, [
          `Par ${r.par} \u00b7 ${r.holes} hole${r.holes === 1 ? '' : 's'}`,
          el('b', { textContent: fmtVs(Math.round(r.avgVs * 100) / 100) })
        ])
      )
    ),
    note('Average strokes over par on each kind of hole, from every hole with par and score.')
  ]);
}

const SIDE = { left: 'left', right: 'right', short: 'short' };

function fairways(rounds) {
  const f = fairwayResults(rounds);
  if (!f.total) return section('Fairways', [note('Mark fairways on par 4s and 5s to see where your misses go.')]);
  const bar = (label, n) => {
    const fill = el('span', { className: 'fill' + (label === 'Hit' ? ' good' : '') });
    fill.style.width = Math.round((n / f.total) * 100) + '%';
    return el('div', { className: 'meterrow' }, [
      el('span', { textContent: label }),
      el('span', { className: 'meter' }, [fill]),
      el('b', { textContent: pct(n / f.total) })
    ]);
  };
  const pattern = f.mostMissed
    ? `When you miss, ${Math.round((f.mostMissedShare ?? 0) * 100)}% of misses go ${SIDE[f.mostMissed]}.`
    : f.misses
      ? 'Your misses are spread evenly.'
      : 'No misses recorded.';
  return section(`Fairways \u00b7 ${f.total} tee shots`, [
    bar('Hit', f.hit),
    bar('Left', f.left),
    bar('Right', f.right),
    bar('Short', f.short),
    note(pattern)
  ]);
}

function puttingSection(rounds) {
  const p = putting(rounds);
  if (!p.holes) return section('Putting', [note('Enter putts to see your putting.')]);
  return section(`Putting \u00b7 ${p.holes} holes`, [
    el('div', { className: 'grid' }, [
      el('div', {}, ['Per hole', el('b', { textContent: one(p.perHole ?? 0) })]),
      el('div', {}, ['1-putts', el('b', { textContent: pct(p.onePuttRate) })]),
      el('div', {}, ['3-putts or worse', el('b', { textContent: pct(p.threePuttRate) })])
    ])
  ]);
}

function bestsSection(rounds) {
  const b = bests(rounds);
  const where = (x) => x.date + (x.name ? ' \u00b7 ' + x.name : '');
  const rows = [];
  if (b.bestRound) rows.push(['Best round', b.bestRound.score + vsText(b.bestRound.vs), where(b.bestRound)]);
  if (b.bestNine)
    rows.push([`Best nine (${b.bestNine.side})`, b.bestNine.score + vsText(b.bestNine.vs), where(b.bestNine)]);
  if (b.fewestPutts) rows.push(['Fewest putts', String(b.fewestPutts.putts), where(b.fewestPutts)]);
  if (!rows.length) return section('Bests', [note('Finish nine holes to start your bests.')]);
  return section(
    'Bests',
    rows.map(([label, value, detail]) =>
      el('div', { className: 'bestrow' }, [
        el('span', {}, [label, el('small', { className: 'note', textContent: detail })]),
        el('b', { textContent: value })
      ])
    )
  );
}

const signed = (v) => (v === null ? '\u2013' : fmtVs(Math.round(v * 100) / 100));

function drinksSection(rounds) {
  const d = drinkInsights(rounds);
  if (!d.any)
    return section('Drinks', [note('Log beers and soju on the hole screen to see how they line up with your score.')]);
  const children = [];
  if (d.perRound.length) {
    const avgOf = (k) => one(d.perRound.reduce((a, r) => a + r[k], 0) / d.perRound.length);
    children.push(
      el('div', { className: 'metrics' }, [
        metric({ label: 'Drinks per round', values: d.perRound.map((r) => r.total), format: one }),
        el('div', { className: 'metric' }, [
          el('div', { className: 'metric-head' }, [el('span', { textContent: 'Average' })]),
          el('div', { textContent: `${avgOf('beers')} \ud83c\udf7a beer` }),
          el('div', { textContent: `${avgOf('soju')} \ud83e\udd43 soju` })
        ])
      ])
    );
  }
  children.push(
    el('h3', { textContent: 'Score by drinks so far' }),
    ...d.byDrinks.map((b) =>
      el('div', { className: 'bestrow' }, [
        el('span', {}, [
          b.label,
          el('small', { className: 'note', textContent: `${b.holes} hole${b.holes === 1 ? '' : 's'}` })
        ]),
        el('b', { textContent: b.holes ? signed(b.avgVs) + ' per hole' : '\u2013' })
      ])
    )
  );
  if (d.nines) {
    const n = d.nines;
    children.push(
      el('h3', { textContent: 'Front vs back nine' }),
      el('div', { className: 'grid' }, [
        el('div', {}, ['Front drinks', el('b', { textContent: one(n.front.drinks) })]),
        el('div', {}, ['Back drinks', el('b', { textContent: one(n.back.drinks) })]),
        el('div', {}, ['Front score', el('b', { textContent: signed(n.front.vs) })]),
        el('div', {}, ['Back score', el('b', { textContent: signed(n.back.vs) })])
      ])
    );
  }
  children.push(
    note('Strokes over par. "Drinks so far" counts drinks logged on that hole and earlier holes in the round.')
  );
  return section('Drinks', children);
}

export function renderStats() {
  const body = byId('statsBody');
  clear(body);
  const rounds = state.data.rounds;
  body.append(
    trends(roundSeries(rounds)),
    byPar(rounds),
    fairways(rounds),
    puttingSection(rounds),
    bestsSection(rounds)
  );
  if (state.settings.showDrinks) body.append(drinksSection(rounds));
}
