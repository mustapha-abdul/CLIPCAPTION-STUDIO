# ClipCaption Studio

A mobile-first, browser-based video caption editor.

## Features
- Upload MP4, MOV, WebM and other browser-supported video files (up to 500 MB).
- Live preview with caption timing, multiple caption lines, six caption styles, size, position and accent controls.
- Export captioned video as WebM using the browser's MediaRecorder and canvas APIs.
- Direct video-file URL import when the remote server permits browser CORS access.
- Local-first editing: selected video files are processed in the browser and are not uploaded by this app.

## TikTok links
The app recognises TikTok URLs but does not scrape TikTok, bypass platform controls, or remove creator watermarks. TikTok does not provide a public unrestricted endpoint for arbitrary video-file extraction. For videos you own or have permission to edit, use TikTok's available download/export feature and upload the resulting file here.

## Development
```bash
npm install
npm run dev
```

## Production build
```bash
npm run build
npm run preview
```

The static production output is generated in `dist/`. Deploy it to any static host that supports Vite builds (build command: `npm run build`, publish directory: `dist`).

## Export note
Export is WebM in this browser-based first release. The browser and source media codec determine the available recording codecs. MP4 transcoding is not currently included.
