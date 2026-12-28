import { useEffect, useRef, useState } from 'react';
import { Aperture, ArrowDownToLine, ArrowUpRight, Check, ChevronDown, CircleHelp, Clapperboard, CloudUpload, Film, Image as ImageIcon, Link2, LoaderCircle, Maximize2, Mic2, MoreHorizontal, Play, Plus, RefreshCw, Settings2, Sparkles, Subtitles, Trash2, Upload, Volume2, WandSparkles, X } from 'lucide-react';

type Caption = { id: number; text: string; start: number; end: number };
type Style = 'bold' | 'classic' | 'outline' | 'highlight' | 'minimal' | 'serif';
type Position = 'top' | 'middle' | 'bottom';

const styles: { id: Style; name: string; sample: string }[] = [
  { id: 'bold', name: 'Creator bold', sample: 'BOLD' },
  { id: 'classic', name: 'Classic', sample: 'Classic' },
  { id: 'outline', name: 'Outlined', sample: 'OUTLINE' },
  { id: 'highlight', name: 'Marker', sample: 'Marker' },
  { id: 'minimal', name: 'Minimal', sample: 'Minimal' },
  { id: 'serif', name: 'Editorial', sample: 'Editorial' },
];

export default function App() {
  const [videoUrl, setVideoUrl] = useState('');
  const [videoName, setVideoName] = useState('');
  const [videoSrc, setVideoSrc] = useState('');
  const [captions, setCaptions] = useState<Caption[]>([{ id: 1, text: 'Make every word land.', start: 0, end: 5 }]);
  const [activeCaption, setActiveCaption] = useState(1);
  const [style, setStyle] = useState<Style>('bold');
  const [position, setPosition] = useState<Position>('bottom');
  const [fontSize, setFontSize] = useState(42);
  const [accent, setAccent] = useState('#d7f36a');
  const [outline, setOutline] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [watermarkMode, setWatermarkMode] = useState<'off' | 'blur' | 'cover' | 'crop'>('off');
  const [watermarkRegion, setWatermarkRegion] = useState({ x: 72, y: 5, width: 23, height: 14 });
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const active = captions.find(c => c.id === activeCaption) ?? captions[0];
  const activeText = captions.find(c => currentTime >= c.start && currentTime <= c.end) ?? active;
  const hasVideo = Boolean(videoSrc);

  useEffect(() => () => { if (videoSrc.startsWith('blob:')) URL.revokeObjectURL(videoSrc); }, [videoSrc]);
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const update = () => setCurrentTime(v.currentTime);
    const ended = () => setPlaying(false);
    v.addEventListener('timeupdate', update);
    v.addEventListener('ended', ended);
    return () => { v.removeEventListener('timeupdate', update); v.removeEventListener('ended', ended); };
  }, [videoSrc]);

  function loadFile(file?: File) {
    if (!file) return;
    if (!file.type.startsWith('video/')) { setNotice('Choose a video file to continue.'); return; }
    if (file.size > 500 * 1024 * 1024) { setNotice('This file is larger than 500 MB. Choose a smaller video.'); return; }
    setVideoSrc(URL.createObjectURL(file));
    setVideoName(file.name);
    setNotice('Video ready. Add your captions and make it yours.');
    setCaptions([{ id: 1, text: 'Make every word land.', start: 0, end: 5 }]);
    setActiveCaption(1);
  }

  async function importTikTok(url: string) {
    const api = 'https://clipcaption-import-api.onrender.com';
    const start = await fetch(api + '/api/tiktok/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url })
    });
    const started = await start.json();
    if (!start.ok) throw new Error(started.error || 'Could not start the TikTok import.');
    setNotice('TikTok link accepted. Fetching your video…');
    let completed = false;
    for (let attempt = 0; attempt < 90; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 3000));
      const response = await fetch(api + '/api/tiktok/status?id=' + encodeURIComponent(started.jobId));
      const status = await response.json();
      if (!response.ok) throw new Error(status.error || 'Could not check the import status.');
      if (status.status === 'failed') throw new Error(status.error || 'TikTok could not provide this video. It may be private or unavailable.');
      if (status.status === 'completed') {
        const fileResponse = await fetch(api + '/api/tiktok/file?id=' + encodeURIComponent(started.jobId));
        if (!fileResponse.ok) {
          const failure = await fileResponse.json().catch(() => ({}));
          throw new Error(failure.error || 'The imported video could not be downloaded.');
        }
        const blob = await fileResponse.blob();
        if (!blob.size) throw new Error('The imported video file was empty.');
        const safeTitle = (status.title || 'tiktok-video').replace(/[^a-z0-9-_ ]/gi, '').trim() || 'tiktok-video';
        const file = new File([blob], safeTitle + '.mp4', { type: 'video/mp4' });
        if (file.size > 500 * 1024 * 1024) throw new Error('This video is larger than the editor’s 500 MB limit.');
        loadFile(file);
        setNotice('TikTok video imported successfully. Choose Blur or Cover and adjust the marked area to hide its watermark.');
        completed = true;
        break;
      }
      setNotice('Fetching TikTok video… ' + (status.status || 'processing'));
    }
    if (!completed) throw new Error('This import is taking too long. Please try the link again in a moment.');
  }

  async function checkLink() {
    const url = videoUrl.trim();
    if (!url) { setNotice('Paste a video link first.'); return; }
    let parsed: URL;
    try { parsed = new URL(url); } catch { setNotice('That link does not look valid. Check it and try again.'); return; }
    if (!['http:', 'https:'].includes(parsed.protocol)) { setNotice('Use a valid https:// or http:// video link.'); return; }
    setBusy(true); setNotice('');
    try {
      if (/(^|\\.)tiktok\\.com$/i.test(parsed.hostname)) {
        await importTikTok(url);
      } else {
        const response = await fetch(url, { method: 'GET', mode: 'cors' });
        const type = response.headers.get('content-type') || '';
        if (!response.ok || !type.startsWith('video/')) throw new Error('This link did not return a directly accessible video file.');
        const blob = await response.blob();
        if (!blob.size) throw new Error('The video file was empty.');
        const file = new File([blob], 'imported-video.' + (type.split('/')[1]?.split(';')[0] || 'mp4'), { type });
        loadFile(file);
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Could not access this video link. Try uploading the video file instead.');
    } finally { setBusy(false); }
  }
  function updateCaption(id: number, patch: Partial<Caption>) {
    setCaptions(items => items.map(c => c.id === id ? { ...c, ...patch } : c));
  }
  function addCaption() {
    const id = Math.max(0, ...captions.map(c => c.id)) + 1;
    const start = Math.min(currentTime, Math.max(0, duration - 1));
    const next = { id, text: 'Your next line...', start, end: Math.min(duration || start + 4, start + 4) };
    setCaptions(items => [...items, next]); setActiveCaption(id);
  }
  function removeCaption(id: number) {
    const next = captions.filter(c => c.id !== id);
    setCaptions(next);
    if (activeCaption === id && next[0]) setActiveCaption(next[0].id);
  }

  async function exportVideo() {
    const video = videoRef.current; const canvas = canvasRef.current;
    if (!video || !canvas || !hasVideo) { setNotice('Upload a video before exporting.'); return; }
    if (!('captureStream' in canvas) || !window.MediaRecorder) { setNotice('Video export is not supported in this browser. Try the latest Chrome or Edge.'); return; }
    setExporting(true); setNotice('Preparing your video export…');
    try {
      const width = video.videoWidth || 1080; const height = video.videoHeight || 1920;
      canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Could not prepare the export canvas.');
      const stream = canvas.captureStream(30);
      const audio = (video as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream?.();
      audio?.getAudioTracks().forEach(track => stream.addTrack(track));
      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') ? 'video/webm;codecs=vp9,opus' : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      const done = new Promise<void>((resolve, reject) => { recorder.onstop = () => resolve(); recorder.onerror = () => reject(new Error('Export failed.')); });
      video.currentTime = 0; await video.play(); recorder.start(250);
      const draw = () => {
        if (video.paused || video.ended) return;
        if (watermarkMode === 'crop') {
          const sx = width * watermarkRegion.x / 100; const sy = height * watermarkRegion.y / 100;
          const sw = width * watermarkRegion.width / 100; const sh = height * watermarkRegion.height / 100;
          ctx.drawImage(video, sx, sy, Math.max(1, sw), Math.max(1, sh), 0, 0, width, height);
        } else {
          ctx.drawImage(video, 0, 0, width, height);
          if (watermarkMode === 'cover') {
            ctx.fillStyle = '#11130f'; ctx.fillRect(width * watermarkRegion.x / 100, height * watermarkRegion.y / 100, width * watermarkRegion.width / 100, height * watermarkRegion.height / 100);
          } else if (watermarkMode === 'blur') {
            const x = width * watermarkRegion.x / 100; const y = height * watermarkRegion.y / 100;
            const w = width * watermarkRegion.width / 100; const h = height * watermarkRegion.height / 100;
            const patch = document.createElement('canvas'); patch.width = Math.max(1, Math.round(w)); patch.height = Math.max(1, Math.round(h));
            const pctx = patch.getContext('2d'); if (pctx) { pctx.drawImage(video, x, y, w, h, 0, 0, patch.width, patch.height); ctx.save(); ctx.filter = `blur(${Math.max(8, width * .012)}px)`; ctx.drawImage(patch, x, y, w, h); ctx.restore(); }
          }
        }
        const cap = captions.find(c => video.currentTime >= c.start && video.currentTime <= c.end);
        if (cap?.text.trim()) drawCaption(ctx, cap.text, width, height, style, position, fontSize, accent, outline);
        requestAnimationFrame(draw);
      };
      draw();
      await new Promise<void>(resolve => { video.onended = () => resolve(); });
      recorder.stop(); await done; video.pause(); video.currentTime = 0;
      const blob = new Blob(chunks, { type: 'video/webm' });
      const a = document.createElement('a'); const href = URL.createObjectURL(blob);
      a.href = href; a.download = (videoName.replace(/\.[^.]+$/, '') || 'clipcaption-export') + '-captioned.webm';
      document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(href);
      setNotice('Your captioned video has been exported.');
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Export failed.'); }
    finally { setExporting(false); }
  }

  return <main className="app-shell">
    <header className="topbar">
      <a className="brand" href="#"><span className="brand-mark"><Aperture size={19}/></span><span>clipcaption<span className="brand-light">studio</span><sup>®</sup></span></a>
      <div className="topbar-center"><span className="live-dot"/> YOUR CREATIVE WORKSPACE</div>
      <div className="top-actions"><button className="icon-btn" title="Settings" onClick={() => setShowSettings(!showSettings)}><Settings2 size={18}/></button><div className="avatar">CC</div></div>
    </header>

    <section className="hero">
      <div><div className="eyebrow"><Sparkles size={13}/> VIDEO EDITOR / 01</div><h1>Make every<br/><em>word land.</em></h1><p className="hero-copy">Turn your clips into scroll-stopping stories.<br/>Your words. Your style. Your moment.</p></div>
      <div className="hero-stamp"><span>CC</span><small>CREATIVE<br/>TOOLS FOR<br/>THE FEED</small></div>
    </section>

    <section className="import-card">
      <div className="import-heading"><div className="import-icon"><Link2 size={18}/></div><div><h2>Bring in your video</h2><p>Start with a video file or a directly accessible video URL.</p></div></div>
      <div className="import-row"><div className="url-input"><Link2 size={17}/><input value={videoUrl} onChange={e => setVideoUrl(e.target.value)} onKeyDown={e => e.key === 'Enter' && checkLink()} placeholder="Paste a video link here…" aria-label="Video URL"/></div><button className="check-btn" onClick={checkLink} disabled={busy}>{busy ? <LoaderCircle className="spin" size={16}/> : 'Check link'}<ArrowUpRight size={15}/></button><span className="or">OR</span><button className="upload-btn" onClick={() => fileRef.current?.click()}><CloudUpload size={17}/> Upload video</button><input ref={fileRef} type="file" accept="video/*" hidden onChange={e => loadFile(e.target.files?.[0])}/></div>
      <div className="import-foot"><span><Check size={13}/> MP4, MOV, WebM supported</span><span><Check size={13}/> Up to 500 MB</span><span className="privacy-note">Files stay in your browser during editing.</span></div>
      {notice && <div className="notice" role="status"><CircleHelp size={16}/><span>{notice}</span><button onClick={() => setNotice('')} aria-label="Dismiss"><X size={14}/></button></div>}
    </section>

    <section className="workspace">
      <div className="section-head"><div><div className="eyebrow">THE EDITING SUITE</div><h2>Your canvas</h2></div><div className="project-status"><span className={hasVideo ? 'status-dot ready' : 'status-dot'}/>{hasVideo ? 'VIDEO LOADED' : 'AWAITING VIDEO'}</div></div>
      <div className="editor-grid">
        <div className="preview-column">
          <div className="panel-label"><span>01 / LIVE PREVIEW</span><button className="subtle-btn" onClick={() => videoRef.current?.requestFullscreen?.()} disabled={!hasVideo}><Maximize2 size={14}/> Expand</button></div>
          <div className="preview-stage">
            {hasVideo ? <div className="video-wrap">
              <video ref={videoRef} src={videoSrc} onLoadedMetadata={e => setDuration(e.currentTarget.duration || 0)} playsInline onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
              {watermarkMode !== 'off' && <div className={'watermark-preview watermark-' + watermarkMode} style={{ left: `${watermarkRegion.x}%`, top: `${watermarkRegion.y}%`, width: `${watermarkRegion.width}%`, height: `${watermarkRegion.height}%` }}/>} 
              {activeText?.text && <div className={'caption-overlay pos-' + position + ' style-' + style} style={{ fontSize: `clamp(17px, ${fontSize / 5.2}vw, ${fontSize}px)`, '--caption-accent': accent } as React.CSSProperties}><span>{activeText.text}</span></div>}
              <button className="play-overlay" onClick={() => { const v = videoRef.current; if (v?.paused) v.play(); else v?.pause(); }} aria-label={playing ? 'Pause video' : 'Play video'}>{playing ? <Volume2 size={18}/> : <Play size={22} fill="currentColor"/>}</button>
            </div> : <div className="empty-preview"><div className="empty-art"><Film size={34}/><span className="art-spark s1">✳</span><span className="art-spark s2">✳</span></div><h3>Your next great clip<br/><em>starts here.</em></h3><p>Upload a video to see your captions come to life.</p><button onClick={() => fileRef.current?.click()}><Upload size={15}/> Choose a video</button></div>}
          </div>
          <div className="timeline"><div className="timeline-top"><span>PLAYBACK</span><span className="timecode">{formatTime(currentTime)} <i>/</i> {formatTime(duration)}</span></div><input aria-label="Video timeline" type="range" min="0" max={duration || 100} step="0.05" value={currentTime} onChange={e => { if (videoRef.current) videoRef.current.currentTime = Number(e.target.value); }}/></div>
          <div className="clip-meta"><div className="clip-thumb"><Film size={17}/></div><div className="clip-name"><strong>{videoName || 'No video selected'}</strong><span>{hasVideo ? `${formatTime(duration)} · Original video` : 'Your uploaded file will appear here'}</span></div><button className="icon-btn" disabled={!hasVideo} onClick={() => { setVideoSrc(''); setVideoName(''); setDuration(0); setCurrentTime(0); }} title="Remove video"><Trash2 size={16}/></button></div>
        </div>

        <aside className="controls-column">
          <div className="control-panel">
            <div className="panel-title"><div><span className="step-number">02</span><h3>Caption text</h3></div><button className="add-btn" onClick={addCaption}><Plus size={15}/> Add line</button></div>
            <div className="caption-list">{captions.map((c, i) => <button key={c.id} className={'caption-chip ' + (c.id === activeCaption ? 'selected' : '')} onClick={() => setActiveCaption(c.id)}><span className="chip-index">{String(i + 1).padStart(2, '0')}</span><span>{c.text || 'Empty caption'}</span><MoreHorizontal size={15}/></button>)}</div>
            {active && <><label className="field-label" htmlFor="caption-text">EDIT SELECTED LINE</label><textarea id="caption-text" value={active.text} maxLength={120} onChange={e => updateCaption(active.id, { text: e.target.value })} placeholder="Write something worth reading…"/><div className="field-foot"><span>Keep it short and memorable.</span><span>{active.text.length}/120</span></div><div className="timing-row"><label>IN <input type="number" min="0" max={duration || 999} step=".1" value={active.start} onChange={e => updateCaption(active.id, { start: Number(e.target.value) })}/></label><label>OUT <input type="number" min={active.start} max={duration || 999} step=".1" value={active.end} onChange={e => updateCaption(active.id, { end: Number(e.target.value) })}/></label><button className="delete-line" onClick={() => removeCaption(active.id)} disabled={captions.length === 1}><Trash2 size={15}/></button></div></>}
          </div>

          <div className="control-panel style-panel">
            <div className="panel-title"><div><span className="step-number">03</span><h3>Find your style</h3></div><span className="tiny-note">6 PRESETS</span></div>
            <div className="style-grid">{styles.map(s => <button key={s.id} className={'style-option ' + (style === s.id ? 'active' : '')} onClick={() => setStyle(s.id)}><span className={'style-sample sample-' + s.id}>{s.sample}</span><span>{s.name}</span>{style === s.id && <Check size={12} className="style-check"/>}</button>)}</div>
            <div className="customize-row"><label>SIZE <strong>{fontSize}px</strong></label><input type="range" min="22" max="72" value={fontSize} onChange={e => setFontSize(Number(e.target.value))}/></div>
            <div className="customize-row"><label>POSITION</label><div className="segmented">{(['top','middle','bottom'] as Position[]).map(p => <button key={p} className={position === p ? 'chosen' : ''} onClick={() => setPosition(p)}>{p}</button>)}</div></div>
            <div className="customize-row color-row"><label>ACCENT COLOUR</label><div className="swatches">{['#d7f36a','#ffffff','#ffcf70','#ff7895','#8edbff'].map(c => <button key={c} aria-label={'Set accent ' + c} className={accent === c ? 'picked' : ''} style={{ background: c }} onClick={() => setAccent(c)}/>)}</div></div>
            <label className="toggle-row"><span>Text outline for contrast</span><input type="checkbox" checked={outline} onChange={e => setOutline(e.target.checked)}/><i/></label>
          </div>

          <div className="control-panel watermark-panel">
            <div className="panel-title"><div><span className="step-number">04</span><h3>Watermark tools</h3></div><span className="tiny-note">VIDEO CLEANUP</span></div>
            <p className="watermark-help">Use these tools on videos you own or have permission to edit. Adjust the marked area, then preview and export.</p>
            <div className="segmented watermark-modes">{(['off','blur','cover','crop'] as const).map(mode => <button key={mode} className={watermarkMode === mode ? 'chosen' : ''} onClick={() => { setWatermarkMode(mode); setWatermarkRegion(mode === 'crop' ? { x: 0, y: 0, width: 100, height: 90 } : { x: 72, y: 5, width: 23, height: 14 }); }}>{mode === 'off' ? 'Off' : mode}</button>)}</div>
            {watermarkMode !== 'off' && <>
              <div className="customize-row"><label>AREA X <strong>{watermarkRegion.x}%</strong></label><input type="range" min="0" max="95" value={watermarkRegion.x} onChange={e => setWatermarkRegion(r => ({ ...r, x: Math.min(Number(e.target.value), 100-r.width) }))}/></div>
              <div className="customize-row"><label>AREA Y <strong>{watermarkRegion.y}%</strong></label><input type="range" min="0" max="95" value={watermarkRegion.y} onChange={e => setWatermarkRegion(r => ({ ...r, y: Math.min(Number(e.target.value), 100-r.height) }))}/></div>
              <div className="customize-row"><label>WIDTH <strong>{watermarkRegion.width}%</strong></label><input type="range" min="5" max={100-watermarkRegion.x} value={watermarkRegion.width} onChange={e => setWatermarkRegion(r => ({ ...r, width: Number(e.target.value) }))}/></div>
              <div className="customize-row"><label>HEIGHT <strong>{watermarkRegion.height}%</strong></label><input type="range" min="5" max={100-watermarkRegion.y} value={watermarkRegion.height} onChange={e => setWatermarkRegion(r => ({ ...r, height: Number(e.target.value) }))}/></div>
              <button className="watermark-reset" onClick={() => setWatermarkRegion({ x: 72, y: 5, width: 23, height: 14 })}>Reset area</button>
              <p className="watermark-help">{watermarkMode === 'crop' ? 'Crop keeps the selected frame area and scales it to fill the export.' : watermarkMode === 'blur' ? 'Blur softens the selected area; it cannot restore details hidden underneath.' : 'Cover masks the selected area with a solid dark patch.'}</p>
            </>}
          </div>
        </aside>
      </div>
    </section>

    <section className="export-bar"><div className="export-copy"><div className="export-icon"><WandSparkles size={19}/></div><div><strong>Ready for the spotlight?</strong><span>Export your captioned video when it feels right.</span></div></div><button className="export-btn" disabled={!hasVideo || exporting} onClick={exportVideo}>{exporting ? <><LoaderCircle size={17} className="spin"/> Exporting…</> : <><ArrowDownToLine size={17}/> Export video</>}</button></section>
    <footer><a className="brand footer-brand" href="#"><span className="brand-mark"><Aperture size={16}/></span><span>clipcaption<span className="brand-light">studio</span></span></a><span>MAKE SOMETHING THAT MOVES.</span><span>© 2026 CLIPCAPTION STUDIO</span></footer>
    <canvas ref={canvasRef} className="offscreen-canvas"/>
    {showSettings && <div className="settings-popover"><button className="close-settings" onClick={() => setShowSettings(false)}><X size={15}/></button><strong>Workspace settings</strong><p>Your edits run locally in this browser. Video files are not uploaded to a server.</p><span><Check size={13}/> Local-first editing</span></div>}
  </main>;
}

function drawCaption(ctx: CanvasRenderingContext2D, text: string, w: number, h: number, style: Style, position: Position, size: number, accent: string, outline: boolean) {
  const font = style === 'serif' ? '700' + ' ' + size + 'px "Playfair Display", serif' : '800 ' + size + 'px Manrope, sans-serif';
  ctx.save(); ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const words = text.split(/\s+/); const lines: string[] = []; let line = '';
  const maxWidth = w * .84;
  for (const word of words) { const test = line ? line + ' ' + word : word; if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; } else line = test; }
  if (line) lines.push(line);
  const lineHeight = size * 1.18; const total = lines.length * lineHeight;
  let y = position === 'top' ? h * .16 : position === 'middle' ? h * .5 - total / 2 : h * .82 - total;
  lines.forEach((l, i) => { const yy = y + i * lineHeight; if (style === 'highlight') { const tw = ctx.measureText(l).width + size * .5; ctx.fillStyle = accent; ctx.fillRect(w / 2 - tw / 2, yy - lineHeight * .42, tw, lineHeight * .84); ctx.fillStyle = '#171914'; } else { ctx.fillStyle = style === 'minimal' ? '#ffffff' : '#ffffff'; if (style === 'outline' || outline) { ctx.lineWidth = Math.max(3, size * .12); ctx.strokeStyle = '#111'; ctx.strokeText(l, w / 2, yy); } } if (style !== 'highlight') ctx.fillText(l, w / 2, yy); });
  ctx.restore();
}
function formatTime(seconds: number) { if (!Number.isFinite(seconds)) return '00:00'; const m = Math.floor(seconds / 60); const s = Math.floor(seconds % 60); return String(m).padStart(2,'0') + ':' + String(s).padStart(2,'0'); }