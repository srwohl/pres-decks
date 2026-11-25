/* Closing slide: HDF5 and Zarr reading the same bytes, for ptychography data.
   Four EIGER data files, as the DECTRIS file writer produces them (one external
   link per data file in the master file), in the colours of slides 4 and 5. Each is drawn as its byte
   layout: HDF5 metadata, then its chunks back to back, one diffraction pattern
   per chunk, numbered by scan position.
   Steps follow the side panel's fragments via data-step on the diagram:
   0 HDF5 reads them through scan.h5 (VDS)
   1 virtual Zarr: an external manifest lists every chunk's file, offset and size
   2 hybrid file: a Zarr v3 shard index at the end of each file; zarr.json is enough
   3 NeXus: one tree (NXtomo) over either container. */
(() => {
  const slide = document.getElementById('hybrid');
  const diagram = document.getElementById('hybrid-diagram');
  if (!slide || !diagram) return;

  const files = [                                  // same colours as slides 4 and 5
    { h5: 'scan_data_000001.h5', shard: 'c/0/0/0', color: '#9964c2' },
    { h5: 'scan_data_000002.h5', shard: 'c/1/0/0', color: '#e8753d' },
    { h5: 'scan_data_000003.h5', shard: 'c/2/0/0', color: '#72a749' },
    { h5: 'scan_data_000004.h5', shard: 'c/3/0/0', color: '#26a8b9' }
  ];
  // Illustrative compressed sizes: diffraction patterns compress differently.
  const sizes = [0.95, 0.7, 0.85, 0.6, 0.8, 0.55, 1.0, 0.75,
                 0.65, 0.9, 0.7, 0.95, 1.0, 0.6, 0.8, 0.7];
  const ROW0 = 168, PITCH = 54, RH = 34;
  const BUS_L = 238, SX = 258, META_W = 62, UNIT = 58, GAP = 2, IDX_W = 50;
  const BUS_R = 616;
  const H5 = { x: 20, y: 56, w: 300, h: 66 }, ZR = { x: 500, y: 56, w: 280, h: 66 };

  const fileIcon = (x, y) => `<path d="M ${x} ${y} H ${x + 11} L ${x + 17} ${y + 6} V ${y + 22} H ${x} Z M ${x + 11} ${y} V ${y + 6} H ${x + 17}" class="vds-tree-icon"/>`;
  const arrowHead = (x, y, dir) => `M ${x - 7 * dir} ${y - 5} L ${x} ${y} L ${x - 7 * dir} ${y + 5}`;
  const mid = r => ROW0 + r * PITCH + RH / 2;

  const rows = files.map((f, r) => {
    const y = ROW0 + r * PITCH;
    let x = SX + META_W + GAP;
    const chunks = sizes.slice(r * 4, r * 4 + 4).map((s, k) => {
      const w = Math.round(s * UNIT);
      const svg = `<rect x="${x}" y="${y}" width="${w}" height="${RH}" rx="3" fill="${f.color}"/>
        <text x="${x + w / 2}" y="${y + RH / 2 + 6}" class="hy-chunk-num">${r * 4 + k + 1}</text>`;
      x += w + GAP;
      return svg;
    }).join('');
    f.end = x - GAP;
    f.idx = x;
    return `<g class="hy-file">
      ${fileIcon(20, y + 2)}
      <text x="44" y="${y + 16}" class="hy-name hy-file-name">${f.h5}</text>
      <text x="44" y="${y + 34}" class="hy-alias">= ${f.shard}</text>
      <rect x="${SX}" y="${y}" width="${META_W}" height="${RH}" rx="3" class="hy-meta"/>
      <text x="${SX + META_W / 2}" y="${y + RH / 2 + 5}" class="hy-meta-label">HDF5</text>
      ${chunks}
      <g class="hy-index">
        <rect x="${x}" y="${y}" width="${IDX_W}" height="${RH}" rx="3"/>
        <text x="${x + IDX_W / 2}" y="${y + RH / 2 + 5}">index</text>
      </g>
    </g>`;
  }).join('');

  const lastMid = mid(files.length - 1);
  // HDF5: scan_master.h5 links each data file's dataset through its HDF5 metadata.
  const h5Links = `<path d="M ${BUS_L} ${H5.y + H5.h} V ${lastMid} ${files.map((_, r) => `M ${BUS_L} ${mid(r)} H ${SX - 2} ${arrowHead(SX - 2, mid(r), 1)}`).join(' ')}" class="hy-link hy-link-h5"/>`;
  // Virtual Zarr: the manifest points at the chunks inside every file.
  const manifestLinks = `<path d="M ${BUS_R} ${ZR.y + ZR.h} V ${lastMid} ${files.map((f, r) => `M ${BUS_R} ${mid(r)} H ${f.end + 3} ${arrowHead(f.end + 3, mid(r), -1)}`).join(' ')}" class="hy-link hy-link-manifest"/>`;
  // Hybrid: zarr.json gives the shard grid; each file's own index locates its chunks.
  const shardLinks = `<path d="M ${BUS_R} ${ZR.y + ZR.h} V ${lastMid} ${files.map((f, r) => `M ${BUS_R} ${mid(r)} H ${f.idx + IDX_W + 3} ${arrowHead(f.idx + IDX_W + 3, mid(r), -1)}`).join(' ')}" class="hy-link hy-link-shard"/>`;

  const readerBox = (b, cls, title, sub) => `<g class="${cls}">
      ${fileIcon(b.x + 14, b.y + 12)}
      <text x="${b.x + 40}" y="${b.y + 29}" class="hy-name">${title}</text>
      <text x="${b.x + 14}" y="${b.y + 54}" class="hy-sub">${sub}</text>
    </g>`;

  const lastY = ROW0 + (files.length - 1) * PITCH + RH;
  const capY = lastY + 40;
  diagram.innerHTML = `<svg viewBox="0 0 800 ${capY + 10}" role="img" aria-labelledby="hy-title hy-desc">
    <title id="hy-title">HDF5 and Zarr reading the same files</title>
    <desc id="hy-desc">Ptychography data from an EIGER detector: four data files, scan_data_000001.h5 to scan_data_000004.h5, each drawn as HDF5 metadata followed by four compressed chunks, one diffraction pattern per chunk, numbered 1 to 16 by scan position. First, HDF5 reads them through the external links in scan_master.h5. Second, virtual Zarr: a separate manifest lists the file, offset and size of every chunk, so Zarr tools read the same files without copying. Third, a hybrid file: a Zarr v3 shard index is added at the end of each file, so each file is also a Zarr shard, c/0/0/0 to c/3/0/0, and zarr.json alone is enough. Fourth, NeXus describes one ptychography tree over either container.</desc>
    <g class="hy-nexus">
      <rect x="20" y="4" width="760" height="34" rx="5"/>
      <text x="400" y="27">NeXus (NXcxi_ptycho) · one tree, whichever container</text>
    </g>
    <rect x="${H5.x}" y="${H5.y}" width="${H5.w}" height="${H5.h}" rx="5" class="hy-box"/>
    ${readerBox(H5, 'hy-h5', 'scan_master.h5', 'external links · h5py, ptycho codes')}
    <rect x="${ZR.x}" y="${ZR.y}" width="${ZR.w}" height="${ZR.h}" rx="5" class="hy-box hy-box-zarr"/>
    <text x="${ZR.x + ZR.w / 2}" y="${ZR.y + ZR.h / 2 + 6}" class="hy-zarr-empty">Zarr readers?</text>
    ${readerBox(ZR, 'hy-manifest', 'manifest', 'every chunk: file, offset, size')}
    ${readerBox(ZR, 'hy-zarrjson', 'zarr.json', 'shard grid · zarr, tensorstore')}
    ${h5Links}${manifestLinks}${shardLinks}
    <text x="${SX + META_W + 100}" y="${ROW0 - 14}" class="hy-sub" text-anchor="middle">one diffraction pattern per chunk, by scan position</text>
    ${rows}
    <text x="400" y="${capY}" class="hy-caption hy-cap-0">EIGER data files, joined by links in the master file</text>
    <text x="400" y="${capY}" class="hy-caption hy-cap-1">Zarr reads the same files through an external list of chunks</text>
    <text x="400" y="${capY}" class="hy-caption hy-cap-2">An index inside each file: the same bytes are also a Zarr shard</text>
    <text x="400" y="${capY}" class="hy-caption hy-cap-3">The metadata standard sits above the storage container</text>
  </svg>`;

  function update() {
    diagram.dataset.step = slide.querySelectorAll('.hybrid-step.visible').length;
  }
  Reveal.on('ready', update);
  Reveal.on('fragmentshown', update);
  Reveal.on('fragmenthidden', update);
  Reveal.on('slidechanged', update);
  update();
})();
