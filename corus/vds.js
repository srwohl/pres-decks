/* Pie-shaped angular sectors illustrate four source-to-VDS mappings. */
(() => {
  const regions = [
    { id: 'A', file: 'projections-a.h5', color: '#9964c2', range: '0° ≤ θ < 90°' },
    { id: 'B', file: 'projections-b.h5', color: '#e8753d', range: '90° ≤ θ < 180°' },
    { id: 'C', file: 'projections-c.h5', color: '#72a749', range: '180° ≤ θ < 270°' },
    { id: 'D', file: 'projections-d.h5', color: '#26a8b9', range: '270° ≤ θ < 360°' }
  ];
  const container = document.getElementById('vds-diagram');
  const slide = document.getElementById('virtual-dataset');
  const play = document.getElementById('vds-play');
  const next = document.getElementById('vds-next');
  const reset = document.getElementById('vds-reset');
  const status = document.getElementById('vds-status');

  const radians = degrees => degrees * Math.PI / 180;
  const point = ({ cx, y, rx, ry }, angle, height = 0) => [
    cx + rx * Math.cos(radians(angle)),
    y + ry * Math.sin(radians(angle)) + height
  ];
  const coords = p => p.join(' ');

  // Each sector spans the cylinder's full height. The top face carries angle.
  function wedge(shape, index, color, cutFaces = false) {
    const { cx, y, rx, ry, height } = shape;
    const start = index * 90 - 180;
    const end = start + 90;
    const a = point(shape, start);
    const b = point(shape, end);
    const lowA = point(shape, start, height);
    const lowB = point(shape, end, height);
    const top = `M ${cx} ${y} L ${coords(a)} A ${rx} ${ry} 0 0 1 ${coords(b)} Z`;
    const outer = `M ${coords(a)} A ${rx} ${ry} 0 0 1 ${coords(b)} L ${coords(lowB)} A ${rx} ${ry} 0 0 0 ${coords(lowA)} Z`;
    const radial = p => `M ${cx} ${y} L ${coords(p)} L ${p[0]} ${p[1] + height} L ${cx} ${y + height} Z`;
    return `<g class="vds-cylinder-wedge">
      ${cutFaces ? `<path d="${radial(a)}" fill="${color}" stroke="white" stroke-width="1"/><path d="${radial(b)}" fill="${color}" stroke="white" stroke-width="1"/>` : ''}
      ${start >= 0 || cutFaces ? `<path d="${outer}" fill="${color}" stroke="#fafbf9" stroke-width="1.4"/><path d="${outer}" fill="url(#vds-cylinder-shade)"/>` : ''}
      <path d="${top}" fill="${color}" stroke="#fafbf9" stroke-width="1.6"/>
      <path d="${top}" fill="white" opacity="0.12"/>
    </g>`;
  }

  const target = { cx: 904, y: 235, rx: 143, ry: 63, height: 45 };
  const fileIcon = (x, y) => `<path d="M ${x} ${y} H ${x + 11} L ${x + 17} ${y + 6} V ${y + 22} H ${x} Z M ${x + 11} ${y} V ${y + 6} H ${x + 17}" class="vds-tree-icon"/>`;
  const groupIcon = (x, y) => `<path d="M ${x} ${y + 3} V ${y} H ${x + 7} L ${x + 10} ${y + 3} H ${x + 19} V ${y + 15} H ${x} Z" class="vds-tree-icon"/>`;
  const datasetIcon = (x, y, color) => `<rect x="${x}" y="${y}" width="15" height="15" rx="1" fill="${color}"/><path d="M ${x + 5} ${y} V ${y + 15} M ${x + 10} ${y} V ${y + 15} M ${x} ${y + 5} H ${x + 15} M ${x} ${y + 10} H ${x + 15}" stroke="white" stroke-width="0.6"/>`;
  const sourceCards = regions.map((region, i) => {
    const row = 39 + i * 76;
    return `<g class="vds-source" data-source-path="${region.file}:/entry/data" style="--region-color:${region.color}">
      ${fileIcon(12, row - 8)}
      <text x="40" y="${row + 10}" class="vds-tree-file">${region.file}</text>
      <path d="M 21 ${row + 18} V ${row + 30} H 47 M 56 ${row + 39} V ${row + 52} H 79" class="vds-tree-branch"/>
      ${groupIcon(49, row + 20)}
      <text x="77" y="${row + 33}" class="vds-tree-node">entry</text>
      <rect x="79" y="${row + 40}" width="220" height="25" rx="3" class="vds-tree-leaf"/>
      ${datasetIcon(84, row + 44, region.color)}
      <text x="109" y="${row + 57}" class="vds-tree-node">data</text>
      <rect x="161" y="${row + 40}" width="24" height="24" rx="4" fill="${region.color}"/>
      <text x="173" y="${row + 58}" text-anchor="middle" class="vds-letter">${region.id}</text>
      <text x="201" y="${row + 57}" class="vds-tree-angle">${i * 90}–${(i + 1) * 90}°</text>
    </g>`;
  }).join('');
  const masterTree = `<g class="vds-master-tree" data-vds-path="scan.h5:/entry/data">
    ${fileIcon(650, 45)}
    <text x="677" y="64" class="vds-tree-file">scan.h5</text>
    <path d="M 659 71 V 89 H 687 M 697 107 V 122 H 724" class="vds-tree-branch"/>
    ${groupIcon(690, 80)}
    <text x="718" y="93" class="vds-tree-node">entry <tspan class="vds-tree-kind">(group)</tspan></text>
    <rect x="728" y="109" width="150" height="31" rx="4" class="vds-tree-virtual"/>
    ${datasetIcon(734, 117, '#1c5fa8')}
    <text x="760" y="131" class="vds-tree-node">data</text>
    <rect x="813" y="113" width="54" height="24" rx="4" fill="#1c5fa8"/>
    <text x="840" y="131" text-anchor="middle" class="vds-letter">VDS</text>
  </g>`;

  const mappings = regions.map((region, i) => {
    const middle = i * 90 - 135;
    const label = point({ ...target, rx: target.rx * 0.57, ry: target.ry * 0.57 }, middle);
    const dx = Math.cos(radians(middle)) * 22;
    const dy = Math.sin(radians(middle)) * 14;
    return `<g class="fragment vds-mapping" data-fragment-index="${i}" data-region="${region.id}" style="--region-color:${region.color};--wedge-dx:${dx}px;--wedge-dy:${dy}px">
      <g class="vds-mapped-volume">
        ${wedge(target, i, region.color)}
        <rect x="${label[0] - 15}" y="${label[1] - 14}" width="30" height="28" rx="6" fill="${region.color}" stroke="white" stroke-width="1.5"/>
        <text x="${label[0]}" y="${label[1] + 6}" text-anchor="middle" class="vds-letter">${region.id}</text>
      </g>
    </g>`;
  }).join('');

  container.innerHTML = `<svg viewBox="0 0 1168 367" role="img" aria-labelledby="vds-title vds-description">
    <title id="vds-title">Four angular wedges mapped into a cylindrical virtual dataset illustration</title>
    <desc id="vds-description">Four source files each contain an entry group and a data dataset. The master file scan.h5 contains its own entry group and a data virtual dataset, which maps those source datasets. A, B, C and D represent four consecutive 90 degree ranges in an illustrative 360 degree scan. The matching pie-shaped sectors extend through the full cylinder height and assemble around its axis. This schematic shows angular coverage; it is not a reconstructed sample volume. The VDS maps projection data in the source files.</desc>
    <defs>
      <linearGradient id="vds-cylinder-shade" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stop-color="#142437" stop-opacity="0.18"/>
        <stop offset="0.33" stop-color="white" stop-opacity="0.02"/>
        <stop offset="1" stop-color="#142437" stop-opacity="0.25"/>
      </linearGradient>

    </defs>
    <text x="12" y="20" class="vds-heading">Source files</text>
    <text x="620" y="20" class="vds-heading">Master file</text>
    ${sourceCards}
    <g class="vds-master-file" data-hdf5-file="scan.h5">
    <rect x="620" y="31" width="528" height="334" rx="7" class="vds-file-container"/>
    ${masterTree}
    <path d="M 803 145 V 156 H 904 V 164 M 899 158 L 904 164 L 909 158" class="vds-tree-branch"/>
    <text x="847" y="151" class="vds-tree-kind">view</text>
    <path d="M ${target.cx - target.rx} ${target.y} A ${target.rx} ${target.ry} 0 0 0 ${target.cx + target.rx} ${target.y} V ${target.y + target.height} A ${target.rx} ${target.ry} 0 0 1 ${target.cx - target.rx} ${target.y + target.height} Z" fill="#dce5e1" stroke="#fafbf9" stroke-width="1.5"/>
    ${regions.map((_, i) => wedge(target, i, '#dce5e1')).join('')}
    ${mappings}
    <text x="904" y="356" text-anchor="middle" class="vds-angle-label">Example angular coverage</text>
    </g>
    <path d="M 320 193 C 450 193, 535 124, 718 124 M 708 117 L 718 124 L 708 131" class="vds-route"/>
    <text x="466" y="145" class="vds-map-label">maps to</text>
  </svg>`;

  let timer;
  function stop() {
    clearInterval(timer);
    timer = undefined;
    play.textContent = 'Play mappings';
  }
  function mappedCount() {
    return container.querySelectorAll('.vds-mapping.visible').length;
  }
  function update() {
    const count = mappedCount();
    status.textContent = `${count} / 4 angle batches mapped`;
    next.disabled = count === regions.length;
    reset.disabled = count === 0;
    container.querySelectorAll('.vds-source').forEach((source, i) => {
      source.classList.toggle('is-mapped', i < count);
    });
    if (count === regions.length) stop();
  }
  function restart() {
    stop();
    Reveal.slide(Reveal.getIndices(slide).h, 0, -1);
    update();
  }
  next.addEventListener('click', () => { stop(); Reveal.nextFragment(); });
  reset.addEventListener('click', restart);
  play.addEventListener('click', () => {
    if (timer) { stop(); return; }
    if (mappedCount() === regions.length) restart();
    play.textContent = 'Pause';
    Reveal.nextFragment();
    if (mappedCount() < regions.length) {
      timer = setInterval(() => Reveal.nextFragment(), 1400);
    }
  });
  Reveal.on('ready', update);
  Reveal.on('fragmentshown', update);
  Reveal.on('fragmenthidden', update);
  Reveal.on('slidechanged', () => { stop(); update(); });
})();
