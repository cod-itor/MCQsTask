// The pdf.js worker, bundled by Next and served from this site (no CDN), so reading a
// PDF works offline and nothing leaves the browser. Importing it starts the worker.
import "pdfjs-dist/legacy/build/pdf.worker.min.mjs"
