// Export the CORUS deck to PDF: one page per slide, every fragment and
// diagram step shown in its final state, links kept clickable.
// Usage (from the repository root): node corus/make_pdf.mjs [output.pdf]
import puppeteer from 'puppeteer';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(process.argv[2] || path.join(here, 'corus.pdf'));
const url = pathToFileURL(path.join(here, 'index.html')).href + '?print-pdf';

const browser = await puppeteer.launch({ args: ['--allow-file-access-from-files'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
await page.goto(url, { waitUntil: 'load' });

// Wait for reveal.js to lay out the print pages (it shows all fragments,
// since pdfSeparateFragments is false).
await page.waitForFunction(() => document.querySelector('.reveal .pdf-page'));

await page.evaluate(async () => {
  // No transitions or animations: capture the end state directly.
  // reveal.js print CSS zeroes section padding and adds a margin around each
  // slide; restore the deck's padding and make each page exactly one slide.
  const style = document.createElement('style');
  style.textContent = `
    @page { size: 1280px 720px; margin: 0; }
    *, *::before, *::after { transition: none !important; animation: none !important; }
    html.reveal-print .reveal .slides .pdf-page { width: 1280px !important; height: 720px !important; }
    html.reveal-print .reveal .slides section {
      left: 0 !important; top: 0 !important; width: 1280px !important; height: 720px !important;
      padding: 45px 54px 68px !important;
    }`;
  document.head.appendChild(style);
  document.body.style.width = '1280px';
  document.body.style.height = '720px';

  // Make sure every fragment is visible, then let the diagram scripts
  // recount their steps (they listen for these reveal.js events).
  document.querySelectorAll('.fragment:not(.fade-out)').forEach(f => f.classList.add('visible'));
  const wrapper = document.querySelector('.reveal');
  ['fragmentshown', 'slidechanged'].forEach(type => wrapper.dispatchEvent(new Event(type)));

  await document.fonts.ready;
  await new Promise(r => setTimeout(r, 500));
});

await page.pdf({
  path: out,
  printBackground: true,
  preferCSSPageSize: true,
});
await browser.close();
console.log(`Wrote ${out}`);
