/* GPFS block striping: a client writes one file sequentially; GPFS cuts it into
   8 MB blocks and spreads them round-robin over NSD servers, which write to
   their disks in parallel. The last step shows the file is still one complete
   file. Steps follow the slide's fragments via data-step on the diagram. */
(() => {
  const slide = document.getElementById('gpfs');
  const diagram = document.getElementById('gpfs-diagram');
  if (!slide || !diagram) return;

  const BLOCKS = 8;          // 8 x 8 MB = 64 MB file
  const SERVERS = 4;         // illustrative server count
  const BW = 94, BH = 56;    // block size in the drawing
  const FILE_X = 16, FILE_Y = 44;
  const SRV_W = 172, SRV_GAP = 20, SRV_Y = 190, HEAD = 34;
  const SRV_H = HEAD + 12 + 2 * (BH + 8) + 2;
  const srvX = s => FILE_X + s * (SRV_W + SRV_GAP);
  const slotY = r => SRV_Y + HEAD + 12 + r * (BH + 8);
  const fileW = BLOCKS * BW;

  const blocks = Array.from({ length: BLOCKS }, (_, i) => {
    const x = FILE_X + i * BW;
    const s = i % SERVERS, r = Math.floor(i / SERVERS);
    const dx = srvX(s) + (SRV_W - BW) / 2 - x;
    const dy = slotY(r) - FILE_Y;
    return `<g class="gpfs-block" style="--i:${i};--dx:${dx}px;--dy:${dy}px">
      <rect x="${x}" y="${FILE_Y}" width="${BW}" height="${BH}" rx="4"/>
      <text x="${x + BW / 2}" y="${FILE_Y + 24}" class="gpfs-block-num">${i + 1}</text>
      <text x="${x + BW / 2}" y="${FILE_Y + 44}" class="gpfs-block-size">8 MB</text>
    </g>`;
  }).join('');

  // The reassembled file: same layout as the original, tagged by server.
  const view = Array.from({ length: BLOCKS }, (_, i) => {
    const x = FILE_X + i * BW;
    return `<g class="gpfs-view-block" style="--i:${i}">
      <rect x="${x + 2}" y="${FILE_Y + 2}" width="${BW - 4}" height="${BH - 4}" rx="4"/>
      <text x="${x + BW / 2}" y="${FILE_Y + 25}" class="gpfs-view-num">${i + 1}</text>
      <text x="${x + BW / 2}" y="${FILE_Y + 44}" class="gpfs-view-src">Server ${(i % SERVERS) + 1}</text>
    </g>`;
  }).join('');

  const serverIcon = (x, y) => [0, 1, 2].map(k =>
    `<rect x="${x}" y="${y + k * 7}" width="22" height="5" rx="1.5" class="gpfs-rack"/>`).join('');

  // Small disk cylinder, vertically centred on cy.
  const diskIcon = (x, cy) => {
    const w = 20, h = 22, ry = 4, top = cy - h / 2;
    return `<g class="gpfs-disk-icon">
      <path d="M ${x} ${top + ry} V ${top + h - ry} A ${w / 2} ${ry} 0 0 0 ${x + w} ${top + h - ry} V ${top + ry}"/>
      <ellipse cx="${x + w / 2}" cy="${top + ry}" rx="${w / 2}" ry="${ry}"/>
    </g>`;
  };

  const servers = Array.from({ length: SERVERS }, (_, s) => {
    const x = srvX(s);
    return `<g class="gpfs-server">
      <rect x="${x}" y="${SRV_Y}" width="${SRV_W}" height="${SRV_H}" rx="8" class="gpfs-server-box"/>
      <path d="M ${x} ${SRV_Y + HEAD} V ${SRV_Y + 8} a 8 8 0 0 1 8 -8 H ${x + SRV_W - 8} a 8 8 0 0 1 8 8 V ${SRV_Y + HEAD} Z" class="gpfs-server-head"/>
      ${serverIcon(x + 14, SRV_Y + 7)}
      <text x="${x + 46}" y="${SRV_Y + 23}" class="gpfs-server-name">Server ${s + 1}</text>
      <circle cx="${x + SRV_W - 18}" cy="${SRV_Y + 17}" r="5" class="gpfs-led"/>
      ${[0, 1].map(r => `${diskIcon(x + 11, slotY(r) + BH / 2)}<rect x="${x + (SRV_W - BW) / 2}" y="${slotY(r)}" width="${BW}" height="${BH}" rx="4" class="gpfs-slot"/>`).join('')}
    </g>`;
  }).join('');

  const routes = Array.from({ length: SERVERS }, (_, s) => {
    const x2 = srvX(s) + SRV_W / 2;
    return `<path d="M ${FILE_X + fileW / 2} ${FILE_Y + BH + 12} C ${FILE_X + fileW / 2} 150, ${x2} 140, ${x2} ${SRV_Y - 10}" class="gpfs-route"/>`;
  }).join('');

  diagram.innerHTML = `<svg viewBox="0 0 780 ${SRV_Y + SRV_H + 4}" role="img" aria-labelledby="gpfs-title gpfs-desc">
    <title id="gpfs-title">How GPFS writes a file</title>
    <desc id="gpfs-desc">A client writes a 64 MB file sequentially. GPFS cuts it into eight 8 MB blocks. Blocks 1 to 4 go to servers 1 to 4 and blocks 5 to 8 go to servers 1 to 4 again, so all four servers write to their disks at the same time. Readers still see one complete file, assembled from blocks held by all four servers.</desc>
    <text x="${FILE_X}" y="28" class="gpfs-heading gpfs-heading-write">Client writes one file, sequentially</text>
    <text x="${FILE_X}" y="28" class="gpfs-heading gpfs-heading-view">One complete file, as every client sees it</text>
    <rect x="${FILE_X}" y="${FILE_Y}" width="${fileW}" height="${BH}" rx="4" class="gpfs-ghost"/>
    <g class="gpfs-fan">${routes}</g>
    <text x="${FILE_X}" y="${(FILE_Y + BH + SRV_Y) / 2 + 6}" class="gpfs-net-label">over the network</text>
    ${servers}
    ${view}
    ${blocks}
    <rect x="${FILE_X}" y="${FILE_Y}" width="${fileW}" height="${BH}" rx="4" class="gpfs-whole"/>
    <text x="${FILE_X + fileW / 2}" y="${FILE_Y + 36}" class="gpfs-file-label">64 MB file</text>
  </svg>`;

  function update() {
    diagram.dataset.step = slide.querySelectorAll('.gpfs-step.visible').length;
  }
  Reveal.on('ready', update);
  Reveal.on('fragmentshown', update);
  Reveal.on('fragmenthidden', update);
  Reveal.on('slidechanged', update);
  update();
})();
