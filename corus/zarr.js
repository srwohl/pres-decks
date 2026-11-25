/* Zarr v3 chunks and shards (sharding_indexed codec), as used by OME-Zarr 0.5,
   drawn with the cylinder of the VDS slide. Angle around the axis stands for the
   projection axis. Chunks are consecutive 22.5° ranges at full height, in scan
   order; shards are 90° quarters, the same quarters as the VDS source files.
   On the right, the OME-Zarr folder tree as it sits on disk: one file per shard,
   holding its chunks back to back plus an index.
   Steps follow the slide's fragments via data-step on the diagram:
   0 one array · 1 chunks · 2 shards · 3 chunks written into shard files · 4 read one chunk. */
(() => {
  const slide = document.getElementById('zarr-shards');
  const diagram = document.getElementById('zarr-diagram');
  if (!slide || !diagram) return;

  const CHUNKS = 16, PER_SHARD = 4, STEP = 360 / CHUNKS;
  const cyl = { cx: 150, y: 124, rx: 136, ry: 68, height: 92 };
  const shards = [                                // same colours as the VDS slide
    { file: '0/0/0', color: '#9964c2' },
    { file: '1/0/0', color: '#e8753d' },
    { file: '2/0/0', color: '#72a749' },
    { file: '3/0/0', color: '#26a8b9' }
  ];
  // Illustrative compressed sizes (relative); chunks compress differently.
  const sizes = [0.95, 0.7, 0.85, 0.6, 0.8, 0.55, 1.0, 0.75,
                 0.65, 0.9, 0.7, 0.95, 1.0, 0.6, 0.8, 0.7];
  const TX = 332, IND = 22;                       // tree origin and indent
  const ROW0 = 186, PITCH = 50, RH = 36;          // shard file rows
  const SX = TX + 3 * IND + 84;                   // first byte of each shard file
  const UNIT = 62, GAP = 2, IDX_W = 50;
  const BADGE_W = 24, BADGE_H = 18;
  const READ = 2;                                 // chunk highlighted in step 4

  const rad = d => d * Math.PI / 180;
  const pt = (angle, dy = 0, k = 1) => [
    cyl.cx + cyl.rx * k * Math.cos(rad(angle)),
    cyl.y + cyl.ry * k * Math.sin(rad(angle)) + dy
  ];
  const xy = p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  const topFace = (a0, a1) =>
    `M ${cyl.cx} ${cyl.y} L ${xy(pt(a0))} A ${cyl.rx} ${cyl.ry} 0 0 1 ${xy(pt(a1))} Z`;
  const outerFace = (a0, a1) =>
    `M ${xy(pt(a0))} A ${cyl.rx} ${cyl.ry} 0 0 1 ${xy(pt(a1))} L ${xy(pt(a1, cyl.height))} A ${cyl.rx} ${cyl.ry} 0 0 0 ${xy(pt(a0, cyl.height))} Z`;
  const radialFace = a =>
    `M ${cyl.cx} ${cyl.y} L ${xy(pt(a))} L ${xy(pt(a, cyl.height))} L ${cyl.cx} ${cyl.y + cyl.height} Z`;

  // Chunk n (0-based) covers projections in [n * STEP, (n + 1) * STEP) degrees.
  const chunks = Array.from({ length: CHUNKS }, (_, n) => {
    const a0 = n * STEP - 180, a1 = a0 + STEP;
    return { n, a0, a1, s: Math.floor(n / PER_SHARD), label: pt(a0 + STEP / 2, 0, 0.72) };
  });

  // Each shard file: its chunks back to back in scan order, then the index.
  shards.forEach((sh, s) => {
    let x = SX;
    chunks.filter(c => c.s === s).forEach(c => {
      c.slot = { x, y: ROW0 + s * PITCH, w: Math.round(sizes[c.n] * UNIT) };
      x += c.slot.w + GAP;
    });
    sh.indexX = x;
    const mid = s * 90 - 135;
    sh.ex = Math.cos(rad(mid)) * 12;
    sh.ey = Math.sin(rad(mid)) * 8;
  });

  const chunkSvg = c => {
    const faces = [];
    // Back shards show a radial cut face toward the viewer once the shards move apart.
    const cut = c.n === 0 ? c.a0 : c.n === CHUNKS / 2 - 1 ? c.a1 : null;
    if (cut !== null) faces.push(`<path d="${radialFace(cut)}" class="zarr-face"/>`, `<path d="${radialFace(cut)}" class="zarr-cut-dark"/>`);
    if (c.a0 >= 0) faces.push(`<path d="${outerFace(c.a0, c.a1)}" class="zarr-face"/>`, `<path d="${outerFace(c.a0, c.a1)}" fill="url(#zarr-shade)" class="zarr-shade"/>`);
    faces.push(`<path d="${topFace(c.a0, c.a1)}" class="zarr-face"/>`, `<path d="${topFace(c.a0, c.a1)}" class="zarr-top-light"/>`);
    const hit = c.n + 1 === READ;
    return `<g class="zarr-chunk${hit ? ' is-read' : ''}">
      ${faces.join('')}
      ${hit ? `<path d="${topFace(c.a0, c.a1)}" class="zarr-read-outline"/>` : ''}
      <text x="${c.label[0].toFixed(1)}" y="${(c.label[1] + 5).toFixed(1)}">${c.n + 1}</text>
    </g>`;
  };

  const cylinder = shards.map((sh, s) => `<g class="zarr-shard" style="--c:${sh.color};--ex:${sh.ex.toFixed(1)}px;--ey:${sh.ey.toFixed(1)}px">
      ${chunks.filter(c => c.s === s).map(chunkSvg).join('')}
    </g>`).join('');

  const flyers = chunks.map(c => {
    const sh = shards[c.s];
    const bx = c.label[0] + sh.ex - BADGE_W / 2, by = c.label[1] + sh.ey - BADGE_H / 2;
    return `<rect class="zarr-flyer${c.n + 1 === READ ? ' is-read' : ''}" x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${BADGE_W}" height="${BADGE_H}"
      style="--c:${sh.color};--i:${c.n};--dx:${(c.slot.x - bx).toFixed(1)}px;--dy:${(c.slot.y - by).toFixed(1)}px;--sx:${c.slot.w / BADGE_W};--sy:${RH / BADGE_H}"/>`;
  }).join('');

  // Folder tree, as on disk. Icons match the VDS slide.
  const fileIcon = (x, y) => `<path d="M ${x} ${y} H ${x + 11} L ${x + 17} ${y + 6} V ${y + 22} H ${x} Z M ${x + 11} ${y} V ${y + 6} H ${x + 17}" class="vds-tree-icon"/>`;
  const folderIcon = (x, y) => `<path d="M ${x} ${y + 3} V ${y} H ${x + 7} L ${x + 10} ${y + 3} H ${x + 19} V ${y + 15} H ${x} Z" class="vds-tree-icon"/>`;
  const branch = (x, y0, ys) => `<path d="M ${x} ${y0} V ${ys[ys.length - 1]} ${ys.map(y => `M ${x} ${y} H ${x + 12}`).join(' ')}" class="vds-tree-branch"/>`;
  const L = d => TX + d * IND;                   // x of a tree level
  const rowY = [40, 70, 100, 130, 160];          // text baselines of the fixed rows
  const shardY = s => ROW0 + s * PITCH + RH / 2 + 6;
  const tree = `
    ${folderIcon(L(0), rowY[0] - 13)}<text x="${L(0) + 26}" y="${rowY[0]}" class="zarr-tree-file">scan.zarr/</text>
    ${branch(L(0) + 9, rowY[0] + 4, [rowY[1] - 5, rowY[2] - 5])}
    ${fileIcon(L(1), rowY[1] - 16)}<text x="${L(1) + 24}" y="${rowY[1]}" class="zarr-tree-node">zarr.json</text>
    <text x="${L(1) + 128}" y="${rowY[1]}" class="vds-tree-kind">OME metadata</text>
    ${folderIcon(L(1), rowY[2] - 13)}<text x="${L(1) + 26}" y="${rowY[2]}" class="zarr-tree-node">0/</text>
    <text x="${L(1) + 62}" y="${rowY[2]}" class="vds-tree-kind">full resolution</text>
    ${branch(L(1) + 9, rowY[2] + 4, [rowY[3] - 5])}
    ${fileIcon(L(2), rowY[3] - 16)}<text x="${L(2) + 24}" y="${rowY[3]}" class="zarr-tree-node">zarr.json</text>
    <text x="${L(2) + 128}" y="${rowY[3]}" class="vds-tree-kind">shape · chunk &amp; shard grid</text>
    <g class="zarr-row">
      ${branch(L(1) + 9, rowY[3] - 5, [rowY[4] - 5])}
      ${folderIcon(L(2), rowY[4] - 13)}<text x="${L(2) + 26}" y="${rowY[4]}" class="zarr-tree-node">c/</text>
      <text x="${L(2) + 62}" y="${rowY[4]}" class="vds-tree-kind">one file per shard</text>
      ${branch(L(2) + 9, rowY[4] + 4, shards.map((_, s) => shardY(s) - 5))}
      ${shards.map((sh, s) => {
        const y = ROW0 + s * PITCH;
        return `${fileIcon(L(3), y + 7)}
          <text x="${L(3) + 24}" y="${shardY(s)}" class="zarr-tree-node">${sh.file}</text>
          <rect x="${SX - 4}" y="${y - 4}" width="${sh.indexX + IDX_W - SX + 8}" height="${RH + 8}" rx="5" class="zarr-shard-box" style="stroke:${sh.color}"/>`;
      }).join('')}
    </g>`;

  const readChunk = chunks[READ - 1];
  const rowContents = shards.map((sh, s) => {
    const y = ROW0 + s * PITCH;
    const labels = chunks.filter(c => c.s === s).map(c =>
      `<text x="${c.slot.x + c.slot.w / 2}" y="${y + RH / 2 + 6}" class="zarr-slot-num${c === readChunk ? ' is-read' : ''}" style="--i:${c.n}">${c.n + 1}</text>`).join('');
    return `${labels}
      <g class="zarr-index${s === readChunk.s ? ' is-read' : ''}">
        <rect x="${sh.indexX}" y="${y}" width="${IDX_W}" height="${RH}" rx="3"/>
        <text x="${sh.indexX + IDX_W / 2}" y="${y + RH / 2 + 5}">index</text>
      </g>`;
  }).join('');

  // Step 4: the index of the shard holding chunk READ points at that chunk's bytes.
  const rs = readChunk.slot;
  const ix = shards[readChunk.s].indexX + IDX_W / 2, sx = rs.x + rs.w / 2, top = rs.y - 4;
  const read = `<g class="zarr-read">
    <rect x="${rs.x}" y="${rs.y}" width="${rs.w}" height="${RH}" rx="3" class="zarr-read-slot"/>
    <path d="M ${ix} ${top} C ${ix} ${top - 22}, ${sx} ${top - 22}, ${sx} ${top - 3}" class="zarr-read-arrow"/>
    <path d="M ${sx - 5} ${top - 10} L ${sx} ${top - 2} L ${sx + 5} ${top - 10}" class="zarr-read-arrow"/>
    <text x="${(ix + sx) / 2}" y="${top - 21}" class="zarr-read-label">offset, size</text>
  </g>`;

  // Byte order hint under the last shard file.
  const lastY = ROW0 + 3 * PITCH + RH + 22;
  const bytes = `<g class="zarr-bytes">
    <path d="M ${SX} ${lastY} H ${SX + 170} M ${SX + 162} ${lastY - 5} L ${SX + 170} ${lastY} L ${SX + 162} ${lastY + 5}" class="zarr-bytes-arrow"/>
    <text x="${SX + 180}" y="${lastY + 5}" class="vds-tree-kind">byte order</text>
  </g>`;

  const capY = cyl.y + cyl.height + cyl.ry + 36;
  diagram.innerHTML = `<svg viewBox="0 0 800 ${lastY + 12}" role="img" aria-labelledby="zarr-title zarr-desc">
    <title id="zarr-title">Zarr chunks and shards on disk</title>
    <desc id="zarr-desc">The cylinder from the virtual dataset slide stands for one array of projections, with angle around the axis as the projection angle. It is cut into 16 chunks, consecutive 22.5 degree ranges at full height numbered 1 to 16 in scan order. Every four consecutive chunks, one 90 degree quarter, form a shard, the same quarters as the source files on the virtual dataset slide. On disk, scan.zarr holds zarr.json with OME metadata and a folder 0 for full resolution, which holds zarr.json with the array shape and chunk and shard grid, and a folder c with one file per shard, 0/0/0 to 3/0/0. Each shard file holds its four compressed chunks back to back in scan order, followed by an index of each chunk's offset and size. To read chunk ${READ}, a reader looks it up in the index of shard file c/${shards[readChunk.s].file} and reads only that byte range.</desc>
    <defs>
      <linearGradient id="zarr-shade" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stop-color="#142437" stop-opacity="0.18"/>
        <stop offset="0.33" stop-color="white" stop-opacity="0.02"/>
        <stop offset="1" stop-color="#142437" stop-opacity="0.25"/>
      </linearGradient>
    </defs>
    <text x="14" y="16" class="zarr-heading">One array, as users see it</text>
    <text x="${TX}" y="16" class="zarr-heading">On disk</text>
    <g class="zarr-cylinder">${cylinder}</g>
    <text x="${cyl.cx}" y="${capY}" class="zarr-caption zarr-caption-array">Projections, in scan order around the axis</text>
    <text x="${cyl.cx}" y="${capY}" class="zarr-caption zarr-caption-chunks">16 chunks of consecutive projections</text>
    <text x="${cyl.cx}" y="${capY}" class="zarr-caption zarr-caption-shards">4 shards: 4 chunks each</text>
    <text x="${cyl.cx}" y="${capY}" class="zarr-caption zarr-caption-files">16 chunks, but only 4 files on disk</text>
    <g class="zarr-tree">
      ${tree}
      ${flyers}
      ${rowContents}
      ${read}
      ${bytes}
    </g>
  </svg>`;

  function update() {
    diagram.dataset.step = slide.querySelectorAll('.zarr-step.visible').length;
  }
  Reveal.on('ready', update);
  Reveal.on('fragmentshown', update);
  Reveal.on('fragmenthidden', update);
  Reveal.on('slidechanged', update);
  update();
})();
