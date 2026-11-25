/* Petabyte-scale slide: data produced per year, climate vs synchrotrons.
   One measure (PB per year) on one axis. Colour = field; hatching = projection
   rather than measurement. Daily rates are converted to a year (x 365).
   Edit the rows below; set value to null for a row still to be filled in. */
(() => {
  const diagram = document.getElementById('scale-chart');
  if (!diagram) return;

  const FIELD = { climate: '#e8753d', synchrotron: '#1c5fa8' };
  const rows = [
    { name: 'Destination Earth', field: 'climate', value: 365, note: '~1 PB a day', projected: true, when: 'expected, 2023' },
    { name: 'APS-U, Argonne', field: 'synchrotron', value: 200, note: '~200 PB a year', projected: true, when: 'projected, 2020' },
    { name: 'ECMWF archive growth', field: 'climate', value: 146, note: '400 TB a day', projected: false, when: 'Dec 2025' },
    { name: 'SLS 2.0, PSI', field: 'synchrotron', value: 30, note: 'up to 30 PB a year', projected: true, when: 'projected, 2022' },
    { name: 'ALBA', field: 'synchrotron', value: null, note: 'to add', projected: false, when: '' }
  ];

  const W = 760, LEFT = 200, RIGHT = 150, TOP = 34, ROW = 56, BAR = 30, MAX = 400;
  const plotW = W - LEFT - RIGHT;
  const x = v => LEFT + (v / MAX) * plotW;
  const H = TOP + rows.length * ROW + 34;

  const grid = [0, 100, 200, 300, 400].map(v => `
    <line x1="${x(v)}" x2="${x(v)}" y1="${TOP - 6}" y2="${TOP + rows.length * ROW - 12}" class="sc-grid"/>
    <text x="${x(v)}" y="${TOP + rows.length * ROW + 8}" class="sc-tick">${v}</text>`).join('');

  const bars = rows.map((r, i) => {
    const y = TOP + i * ROW, cy = y + BAR / 2;
    const label = `<text x="${LEFT - 14}" y="${cy + 6}" class="sc-name">${r.name}</text>`;
    if (r.value == null) {
      return `<g class="sc-row sc-todo">${label}
        <rect x="${LEFT}" y="${y}" width="${plotW * 0.18}" height="${BAR}" rx="4" class="sc-empty"/>
        <text x="${LEFT + plotW * 0.18 + 10}" y="${cy + 6}" class="sc-value">${r.note}</text></g>`;
    }
    const w = x(r.value) - LEFT, c = FIELD[r.field];
    // 4px rounded data end, square at the baseline.
    const d = `M ${LEFT} ${y} H ${LEFT + w - 4} Q ${LEFT + w} ${y} ${LEFT + w} ${y + 4} V ${y + BAR - 4} Q ${LEFT + w} ${y + BAR} ${LEFT + w - 4} ${y + BAR} H ${LEFT} Z`;
    return `<g class="sc-row">
      <title>${r.name}: ${r.note} (≈ ${r.value} PB a year), ${r.when}</title>
      ${label}
      <path d="${d}" fill="${c}"/>
      ${r.projected ? `<path d="${d}" fill="url(#sc-hatch)"/>` : ''}
      <text x="${LEFT + w + 10}" y="${cy - 1}" class="sc-value">${r.note}</text>
      <text x="${LEFT + w + 10}" y="${cy + 16}" class="sc-when">${r.when}</text>
    </g>`;
  }).join('');

  const legY = 8;
  const legend = `
    <rect x="${LEFT}" y="${legY - 11}" width="14" height="14" rx="3" fill="${FIELD.climate}"/>
    <text x="${LEFT + 20}" y="${legY + 1}" class="sc-legend">Climate &amp; weather</text>
    <rect x="${LEFT + 180}" y="${legY - 11}" width="14" height="14" rx="3" fill="${FIELD.synchrotron}"/>
    <text x="${LEFT + 200}" y="${legY + 1}" class="sc-legend">Synchrotrons</text>
    <rect x="${LEFT + 330}" y="${legY - 11}" width="14" height="14" rx="3" fill="#8a99ad"/>
    <rect x="${LEFT + 330}" y="${legY - 11}" width="14" height="14" rx="3" fill="url(#sc-hatch)"/>
    <text x="${LEFT + 350}" y="${legY + 1}" class="sc-legend">projection</text>`;

  diagram.innerHTML = `<svg viewBox="0 -8 ${W} ${H + 8}" role="img" aria-labelledby="sc-title sc-desc">
    <title id="sc-title">Data produced per year, petabytes</title>
    <desc id="sc-desc">${rows.map(r => r.value == null ? `${r.name}: ${r.note}.` : `${r.name}: ${r.note}, about ${r.value} PB a year, ${r.when}.`).join(' ')}</desc>
    <defs>
      <pattern id="sc-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="8" height="8" fill="white" fill-opacity="0"/>
        <line x1="0" y1="0" x2="0" y2="8" stroke="white" stroke-width="3" stroke-opacity="0.45"/>
      </pattern>
    </defs>
    ${legend}
    ${grid}
    ${bars}
    <text x="${LEFT + plotW / 2}" y="${TOP + rows.length * ROW + 30}" class="sc-axis">PB per year (daily rates × 365)</text>
  </svg>`;
})();
