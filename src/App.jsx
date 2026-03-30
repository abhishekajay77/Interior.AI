import React, { useState, useRef, useCallback, useEffect } from 'react';
import { ReactCompareSlider, ReactCompareSliderImage, ReactCompareSliderHandle } from 'react-compare-slider';

const IS_PROD = import.meta.env.PROD;
const API_BASE = IS_PROD ? '/api' : 'http://127.0.0.1:3001/api';
const HOST_BASE = IS_PROD ? '' : 'http://127.0.0.1:3001';

const STYLES = [
  { id: 'modern',       name: 'Modern',     emoji: '✨' },
  { id: 'luxury',       name: 'Luxury',     emoji: '💎' },
  { id: 'scandinavian', name: 'Scandi',     emoji: '🌿' },
  { id: 'industrial',   name: 'Industrial', emoji: '🧱' },
  { id: 'minimalist',   name: 'Minimal',    emoji: '⬜' },
  { id: 'bohemian',     name: 'Bohemian',   emoji: '🎨' },
  { id: 'art-deco',     name: 'Art Deco',   emoji: '♦' },
];

const ROOMS = [
  { id: 'living-room', name: 'Living', icon: '🛋️' },
  { id: 'bedroom',     name: 'Bedroom', icon: '🛏️' },
  { id: 'kitchen',     name: 'Kitchen', icon: '🍳' },
  { id: 'dining-room', name: 'Dining',  icon: '🍽️' },
  { id: 'workspace',   name: 'Office',  icon: '💻' },
  { id: 'bathroom',    name: 'Bath',    icon: '🚿' },
];

const LOADING_MESSAGES = [
  'Analyzing your room structure…',
  'Identifying architectural layout…',
  'Engineering the design prompt…',
  'Dispatching to AI render cluster…',
  'Rendering photorealistic design…',
  'Applying interior lighting…',
  'Finalizing room details…',
  'Polishing the result…',
];

export default function App() {
  const [file, setFile]               = useState(null);
  const [previewUrl, setPreviewUrl]   = useState('');
  const [style, setStyle]             = useState('modern');
  const [roomType, setRoomType]       = useState('living-room');
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusMsg, setStatusMsg]     = useState('');
  const [result, setResult]           = useState(null);
  const [error, setError]             = useState('');
  const [isDragging, setIsDragging]   = useState(false);
  const [loadingIdx, setLoadingIdx]   = useState(0);
  const [isDownloading, setIsDownloading] = useState(false);

  const fileInputRef    = useRef(null);
  const loadingTimerRef = useRef(null);
  const resultRef       = useRef(null);

  // Cycle loading messages
  useEffect(() => {
    if (isGenerating) {
      setLoadingIdx(0);
      loadingTimerRef.current = setInterval(() => {
        setLoadingIdx(i => (i + 1) % LOADING_MESSAGES.length);
      }, 4000);
    } else {
      clearInterval(loadingTimerRef.current);
    }
    return () => clearInterval(loadingTimerRef.current);
  }, [isGenerating]);

  // Auto-scroll into result on mobile when done
  useEffect(() => {
    if (result && resultRef.current) {
      setTimeout(() => resultRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
    }
  }, [result]);

  const processFile = useCallback((f) => {
    if (!f || !f.type.startsWith('image/')) {
      setError('Please upload a valid image (JPEG, PNG, WEBP).');
      return;
    }
    if (f.size > 10 * 1024 * 1024) {
      setError('File too large. Max 10MB.');
      return;
    }
    setFile(f);
    setPreviewUrl(URL.createObjectURL(f));
    setResult(null);
    setError('');
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped) processFile(dropped);
  }, [processFile]);

  const handleDragOver  = useCallback((e) => { e.preventDefault(); setIsDragging(true); }, []);
  const handleDragLeave = useCallback(() => setIsDragging(false), []);

  const generate = async () => {
    if (!file || isGenerating) return;
    setIsGenerating(true);
    setError('');
    setResult(null);
    setStatusMsg('Uploading your room image…');

    try {
      const formData = new FormData();
      formData.append('image', file);
      const uploadRes = await fetch(`${API_BASE}/upload`, { method: 'POST', body: formData });
      if (!uploadRes.ok) {
        const errData = await uploadRes.json().catch(() => ({}));
        throw new Error(errData.error || 'Upload failed. Please try again.');
      }
      const uploadData = await uploadRes.json();

      setStatusMsg('Launching AI generation pipeline…');
      const genRes = await fetch(`${API_BASE}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageId: uploadData.fileId,
          style,
          roomType,
          dimensions: uploadData.dimensions,
        }),
      });
      const genData = await genRes.json();
      if (!genRes.ok) throw new Error(genData.error || 'Failed to start generation.');

      const { jobId } = genData;
      let done = false;
      let pollCount = 0;
      while (!done && pollCount < 72) {
        pollCount++;
        await new Promise(r => setTimeout(r, 5000));
        const statusRes  = await fetch(`${API_BASE}/generate/${jobId}`);
        const statusData = await statusRes.json();
        if (statusData.status === 'completed') {
          done = true;
          setResult({
            originalUrl:  `${HOST_BASE}${uploadData.url}`,
            generatedUrl: `${HOST_BASE}${statusData.url}`,
          });
        } else if (statusData.status === 'failed') {
          throw new Error(statusData.error || 'Generation failed. Please try again.');
        } else {
          if (statusData.message) setStatusMsg(statusData.message);
        }
      }
      if (!done) throw new Error('Generation timed out. The server may be busy — please try again.');
    } catch (err) {
      setError(err.message);
    } finally {
      setIsGenerating(false);
      setStatusMsg('');
    }
  };

  const downloadResult = async () => {
    if (!result?.generatedUrl) return;
    setIsDownloading(true);
    try {
      const res  = await fetch(result.generatedUrl);
      const blob = await res.blob();
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href     = url;
      a.download = `webiq-${style}-${roomType}.jpg`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setIsDownloading(false);
    }
  };

  const reset = () => {
    setFile(null);
    setPreviewUrl('');
    setResult(null);
    setError('');
    setIsGenerating(false);
    setStatusMsg('');
  };

  const selectedStyle = STYLES.find(s => s.id === style);
  const selectedRoom  = ROOMS.find(r => r.id === roomType);

  return (
    <div className="app-shell">

      {/* ── Header ── */}
      <header className="header">
        <div className="header-inner">
          <div className="brand">
            <div className="brand-logo">Q</div>
            <span className="brand-name">webiQ <span className="brand-dot">Interior.AI</span></span>
          </div>
          <span className="badge badge-green">
            <span className="dot dot-pulse" />
            AI Live
          </span>
        </div>
      </header>

      {/* ── Page body ── */}
      <div className="page-body">

        {/* ════ STEP 1 – Upload ════ */}
        {!previewUrl && (
          <section className="step-section">
            <div className="step-hero">
              <p className="step-eyebrow">webiQ Interior.AI</p>
              <h1 className="step-title">Transform <span className="step-accent">Any Room</span></h1>
              <p className="step-desc">Upload a photo and our AI redesigns it in any style — photorealistic, instant.</p>
            </div>

            <div
              className={`upload-zone${isDragging ? ' dragging' : ''}`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="file-input-hidden"
                onChange={e => e.target.files[0] && processFile(e.target.files[0])}
                onClick={e => e.stopPropagation()}
              />
              <div className="upload-icon">📷</div>
              <p className="upload-title">Tap to upload your room photo</p>
              <p className="upload-sub">JPEG · PNG · WEBP — max 10MB</p>
              <div className="upload-cta">Browse Files</div>
            </div>

            {error && (
              <div className="error-box">
                <span>⚠</span> {error}
              </div>
            )}
          </section>
        )}

        {/* ════ STEP 2 – Configure + Generate ════ */}
        {previewUrl && !result && (
          <section className="step-section">

            {/* Mini preview strip */}
            <div className="preview-strip">
              <img src={previewUrl} className="preview-strip-img" alt="Uploaded room" />
              <div className="preview-strip-info">
                <p className="preview-strip-title">Room uploaded ✓</p>
                <p className="preview-strip-sub">Configure the design below</p>
              </div>
              <button className="preview-strip-change" onClick={reset}>Change</button>
            </div>

            {/* Room Type */}
            <div className="config-block">
              <label className="config-label">Room Type</label>
              <div className="room-grid">
                {ROOMS.map(r => (
                  <button
                    key={r.id}
                    onClick={() => setRoomType(r.id)}
                    className={`room-btn${roomType === r.id ? ' active' : ''}`}
                  >
                    <span className="room-icon">{r.icon}</span>
                    <span className="room-name">{r.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Design Style */}
            <div className="config-block">
              <label className="config-label">Design Style</label>
              <div className="style-grid">
                {STYLES.map(s => (
                  <button
                    key={s.id}
                    onClick={() => setStyle(s.id)}
                    className={`style-chip${style === s.id ? ' active' : ''}`}
                  >
                    <span>{s.emoji}</span>
                    <span>{s.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="error-box">
                <span>⚠</span> {error}
              </div>
            )}

            {/* Generate button — sticky on mobile */}
            <div className="generate-bar">
              <button
                onClick={generate}
                disabled={isGenerating}
                className={`btn-generate${isGenerating ? ' generating' : ''}`}
              >
                {isGenerating ? (
                  <>
                    <span className="spinner" />
                    {statusMsg || 'Generating…'}
                  </>
                ) : (
                  <>✦ Generate Interior Design</>
                )}
              </button>
            </div>
          </section>
        )}

        {/* ════ STEP 3 – Loading ════ */}
        {isGenerating && (
          <div className="loading-overlay">
            <div className="loading-rings">
              <div className="ring ring-1" />
              <div className="ring ring-2" />
              <div className="ring ring-3" />
              <div className="ring-inner">AI</div>
            </div>
            <p className="loading-step">{LOADING_MESSAGES[loadingIdx]}</p>
            {statusMsg && statusMsg !== LOADING_MESSAGES[loadingIdx] && (
              <p className="loading-sub">{statusMsg}</p>
            )}
            <div className="loading-pipeline">
              <span className="pipeline-step active">📸 Upload</span>
              <span className="pipeline-arrow">→</span>
              <span className="pipeline-step active">🧠 Gemini</span>
              <span className="pipeline-arrow">→</span>
              <span className="pipeline-step active">🎨 SDXL</span>
              <span className="pipeline-arrow">→</span>
              <span className="pipeline-step">✨ Result</span>
            </div>
          </div>
        )}

        {/* ════ STEP 4 – Result ════ */}
        {result && (
          <section className="result-section" ref={resultRef}>
            <div className="result-header">
              <div>
                <p className="result-title">✅ Design Complete</p>
                <p className="result-sub">{selectedStyle?.emoji} {selectedStyle?.name} · {selectedRoom?.icon} {selectedRoom?.name} — drag to compare</p>
              </div>
            </div>

            {/* Comparison slider */}
            <div className="slider-wrap">
              <ReactCompareSlider
                itemOne={<ReactCompareSliderImage src={result.originalUrl} alt="Before" style={{ objectFit: 'contain' }} />}
                itemTwo={<ReactCompareSliderImage src={result.generatedUrl} alt="After" style={{ objectFit: 'contain' }} />}
                style={{ width: '100%', height: '100%', background: '#080808' }}
                handle={
                  <ReactCompareSliderHandle
                    buttonStyle={{
                      backdropFilter: 'blur(10px)',
                      background: 'rgba(255,255,255,0.95)',
                      color: '#000',
                      boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
                      border: 'none',
                      width: '44px',
                      height: '44px',
                    }}
                  />
                }
              />
              <div className="slider-label slider-label-left">Original</div>
              <div className="slider-label slider-label-right">Generated</div>
            </div>

            {/* Action row */}
            <div className="result-actions">
              <button onClick={downloadResult} disabled={isDownloading} className="btn-download">
                {isDownloading ? 'Downloading…' : '⬇ Download'}
              </button>
              <button onClick={reset} className="btn-reset">
                ↺ New Design
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
