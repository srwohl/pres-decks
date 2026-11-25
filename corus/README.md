# CORUS user meeting

Separate seven-slide starter deck (plus one hidden slide) for a short discussion of our data plans.

## Files

- `index.html`: slides and speaker-note TODOs.
- `style.css`: presentation styling.
- `alba.css`: ALBA logo positioning, colours, background and footer treatment adapted from the existing decks.
- `vds.js`: editable SVG diagram and controls for the virtual dataset animation.
- `zarr.js`: SVG animation of Zarr v3 chunks and shards on the VDS slide's cylinder: 16 sequential chunks (22.5° of projections each) grouped into four 90° shards, and the OME-Zarr folder tree on disk with one file per shard holding its chunks back to back plus an offset/size index; ends with a single-chunk byte-range read. Change `READ`, `sizes` or the grid constants at the top.
- `scale.js`: bar chart for the petabyte-scale slide: data produced per year (PB, daily rates × 365) for Destination Earth, APS-U, ECMWF archive growth, SLS 2.0 and an ALBA placeholder; colour = field, hatching = projection. Edit the `rows` array.
- `hybrid.js`: SVG animation for the closing slide, using ptychography data: four EIGER data files (`scan_data_000001.h5`…, as the DECTRIS file writer produces them, one diffraction pattern per chunk) drawn as their bytes (HDF5 metadata, then chunks), read by HDF5 through the external links in `scan_master.h5`, then by Zarr through a virtual-Zarr manifest, then through a Zarr v3 shard index inside each file (hybrid file), with NeXus shown as the metadata layer above both.
- `gpfs.js`: SVG animation of GPFS cutting a file into 8 MB blocks, spreading them round-robin over NSD servers, and showing the complete file.
- `images/`: figures for this presentation. `throughput_saving.png` is the original Phantom chart; `throughput_write.svg` (and `.png`) is the simplified redraw used on the slide.
- `data/`: benchmark data. `throughput_digitized.csv` holds approximate values read off the original chart, not raw measurements.
- `plot_throughput.py`: regenerates `images/throughput_write.svg` from the CSV (`python3 plot_throughput.py`).

## Preview

Open `index.html` in a browser, or run `npm start` from the repository root and visit <http://localhost:8000/corus/>. Use arrow keys to navigate and **S** for speaker notes when serving locally.

## Working outline

1. Title: Two formats, one storage system. A quick overview of GPFS, NeXus/HDF5 and OME-Zarr for a meeting about data, with ideas for discussion and ptychography as an example.
2. How GPFS writes a file: step-through animation (Right arrow). A client writes a 64 MB file; it is cut into 8 MB blocks, spread over four NSD servers that write to their disks in parallel, and finally shown as one complete file tagged by server. Notes HDF5 chunk alignment as untested tuning.
3. Write more, write faster: write throughput rises with the amount of sequential data written per file (redrawn Phantom benchmark).
4. HDF5 virtual datasets and sharding: four tomography projection batches assemble as pie-shaped sectors around a cylinder axis.
5. Chunks and shards (OME-Zarr / Zarr v3): step-through animation (Right arrow) on the same cylinder as slide 4 (angle = projection axis). The cylinder is cut into 16 chunks of consecutive projections, numbered in scan order, then grouped into four 90° shards, the same quarters and colours as VDS files A–D. The right side shows the folder tree on disk (`scan.zarr/zarr.json`, `0/zarr.json`, `0/c/…`): each shard is one file with its chunks written back to back and an index of offsets and sizes, so 16 chunks become 4 files. The last step reads chunk 2 through the index. The side note contrasts this with the VDS: same quarters, but Zarr's regular grid replaces the mapping list.
- Hidden (between 5 and 6): Petabytes a year, on both sides (scale), kept for later; remove `data-visibility="hidden"` on `#scale` to show it: bar chart of data per year, climate vs synchrotrons (projections hatched, ALBA to add), plus archive sizes today: ECMWF 731 PB, NASA 120+ → ~600 PB by 2030, CMIP6 28 PB and 236.7 million file downloads.
6. HDF5 and Zarr, one set of bytes (open discussion, ptychography data, 2D or ptycho-tomography): step-through (Right arrow) of three ways the formats are converging: virtual Zarr (VirtualiZarr/Icechunk, available now), an HDF5 file that is also a Zarr v3 shard (Kittisopikul, HUG 2025, proof of concept), and storage-neutral NeXus links (nexusformat/definitions #1670, open proposal).
7. VirtualiZarr and Icechunk (closing, inspiration): step-through flow from archive files (NetCDF4/HDF5, untouched) to VirtualiZarr (finds every chunk) to Icechunk (stores the index with commits, branches, tags) to one Zarr dataset, then three examples: NASA GPM IMERG (5 min → 3 s), GOES-16 (380,000 files, ~115 TB, no copy), NEX-GDDP-CMIP6 (open in 57 s → 0.4 s), and the takeaway “keep the files, add an index, version it”. Figures are from vendor posts and notebooks on cloud storage, not GPFS.

On slide 4, use **Right** or **Space** to reveal each mapping. Playback controls appear when hovering near the lower-left area below the diagram, or when focusing them with **Tab**. **Reset** clears the mappings so the explanation can be repeated. Each source file is shown as an HDF5 tree: file → `entry` group → `data` dataset. The master tree is `scan.h5` → `entry` group → `data` virtual dataset, positioned above the cylinder inside a shared file outline. The cylinder is a view of that dataset, not an additional HDF5 object. Matching colours and letters identify each source and its sector; the source dataset row highlights as its mapping appears. All mappings appear together when printing. Edit filenames, colours and angle ranges in `vds.js`. These are illustrative paths, not a complete NeXus application definition.

The example scan spans 360°, divided into four 90° ranges. Each source contains detector images for one range; the VDS joins them along the projection axis of `[projection, detector_y, detector_x]`. The pie-shaped cylinder sectors illustrate angular coverage, each spanning the full cylinder height. They do not represent spatial wedges of a reconstructed sample or imply circular detector images. Angle metadata must follow the same frame ordering. See the [HDF Group VDS introduction](https://portal.hdfgroup.org/documentation/hdf5/latest/_v_d_s_t_n.html) for the mapping model and [NeXus NXtomo](https://manual.nexusformat.org/classes/applications/NXtomo.html) for tomography frame and angle metadata.

## Content to add

- Presenter, date and the main takeaway.
- Benchmark context and raw data. The slide shows one line: typical throughput across chunk sizes 2–1024 against data written per file (chunk size 1, much slower, is left out). Replace the digitized CSV with raw data and rerun `plot_throughput.py`. These are prior Phantom results.
- Real number of NSD servers and disks behind our GPFS pool (the animation shows four servers), and a test of HDF5 chunk alignment to the 8 MB block.
- Format requirements and examples, distinguishing metadata conventions from storage containers.
- Meaning of “sharded datasets” here, and whether it complements or replaces a virtual dataset view.

No format decision or performance conclusion is implied.

## Sources

- [IBM Storage Scale `mmcrfs`](https://www.ibm.com/support/knowledgecenter/STXKQY_5.0.4/com.ibm.spectrum.scale.v5r04.doc/bl1adm_mmcrfs.htm): round-robin block placement across disks in a pool; `-j cluster | scatter`.
- [IBM Storage Scale block size](https://www.ibm.com/support/knowledgecenter/STXKQY_5.0.0/com.ibm.spectrum.scale.v5r00.doc/bl1ins_fsblksz.htm): block size and sub-blocks.
- [HDF5 `H5Pset_alignment`](https://support.hdfgroup.org/HDF5/doc/RM/H5P/H5Pset_alignment.htm): align objects to a multiple of the disk block size for parallel file systems.
- [Zarr v3 `sharding_indexed` codec](https://zarr-specs.readthedocs.io/en/latest/v3/codecs/sharding-indexed/index.html): inner chunk shape, index of offset/size pairs, index at the end by default.
- [Zarr v3 core specification](https://zarr-specs.readthedocs.io/en/latest/v3/core/index.html): chunk grid and chunk keys (`c/0/0`).
- [OME-Zarr (NGFF) 0.5](https://ngff.openmicroscopy.org/0.5/): based on Zarr v3.
- [VirtualiZarr](https://virtualizarr.readthedocs.io/) and its [FAQ](https://virtualizarr.readthedocs.io/en/stable/explanation/faq.html): virtual Zarr stores over HDF5/netCDF chunks; caveats.
- [Kittisopikul, Using a HDF5 file as a Zarr v3 shard (HUG25)](https://zenodo.org/records/15724114): hybrid HDF5/Zarr shard file; demo in [simple_image_formats](https://github.com/mkitti/simple_image_formats).
- [NeXus definitions #1670](https://github.com/nexusformat/definitions/issues/1670): define NeXus links by content, not HDF5 storage (open).
- [NeXus NXcxi_ptycho](https://manual.nexusformat.org/classes/contributed_definitions/NXcxi_ptycho.html): contributed ptychography application definition; suggests a VDS for CXI vs raster frame shapes.
- [DECTRIS EIGER HDF5](https://dectris.com/support/downloads/header-docs/hdf5): master file with external links to the data files, one image per chunk.
- Petabyte scale: [ECMWF key facts](https://www.ecmwf.int/en/about/media-centre/key-facts-and-figures), [ECMWF living archive (2026)](https://www.ecmwf.int/en/about/media-centre/focus/2026/mars-exabyte-scale-meteorological-data), [NASA Earthdata open science](https://www.earthdata.nasa.gov/about/open-science), [CMIP6 data usage (GMD 2026)](https://gmd.copernicus.org/articles/19/8977/2026/), [DestinE](https://destine.ecmwf.int/news/bringing-the-users-to-the-data-a-new-climate-and-weather-information-system-2/), [Physics Today 2020](https://physicstoday.aip.org/news/synchrotrons-face-a-data-deluge), [PSI 2022](https://www.psi.ch/en/news/psi-stories/faster-and-smarter).
- VirtualiZarr / Icechunk examples: [Earthmover NASA IMERG](https://www.earthmover.io/blog/nasa-icechunk), [Earthmover GOES-16](https://www.earthmover.io/blog/virtual-zarr/), [VEDA CMIP6 notebook](https://docs.openveda.cloud/user-guide/notebooks/veda-operations/generate-cmip6-virtual-zarr-historical.html), [NASA Earthdata article](https://earthdata.nasa.gov/news/feature-articles/working-non-cloud-optimized-data-just-got-easier), [Icechunk](https://icechunk.io/en/stable/overview/).
- [NeXus telco 2022-04-26](https://www.nexusformat.org/Telco_20220426.html): ALBA asked for simultaneous writes, perhaps with Zarr.
- [HDF5 I/O performance tuning (HDF Group)](https://hdfdap.hdfgroup.org/workshops/ws06/presentations/Pourmal/HDF5_IO_Perf.pdf): alignment to the block size on GPFS.
