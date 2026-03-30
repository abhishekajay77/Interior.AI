# Spatia — AI Interior Design Generator

> Structure-preserving AI room redesign. Powered by SDXL + ControlNet.

The AI redesigns **furniture, colors, and materials** while **strictly preserving** walls, windows, doors, layout, and camera perspective using ControlNet.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React + Vite + Tailwind CSS |
| Backend | Node.js + Express |
| AI Engine | SDXL + ControlNet via Replicate **or** Stability AI |
| Structure Preservation | ControlNet Canny Edge (weight 1.0) |
| Denoising Strength | 0.45 (optimal structure-safety) |

---

## Project Structure

```
interior-ai/
├── frontend/               # React app (Vite)
│   ├── src/
│   │   ├── components/
│   │   │   ├── Header.jsx
│   │   │   ├── Hero.jsx
│   │   │   ├── FeaturesSection.jsx
│   │   │   ├── DropZone.jsx
│   │   │   ├── StyleSelector.jsx
│   │   │   ├── ProcessingOverlay.jsx
│   │   │   └── ComparisonSlider.jsx
│   │   ├── hooks/
│   │   │   ├── useImageUpload.js
│   │   │   └── useGeneration.js
│   │   ├── utils/
│   │   │   └── api.js
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── vite.config.js
│   ├── tailwind.config.js
│   └── package.json
│
├── backend/                # Node.js API server
│   ├── routes/
│   │   ├── upload.js       # POST /upload
│   │   └── generate.js     # POST /generate, GET /generate/status/:id
│   ├── utils/
│   │   └── aiPipeline.js   # Replicate + Stability AI integration
│   ├── server.js
│   ├── .env.example
│   └── package.json
│
├── start.sh                # Start both servers
└── README.md
```

---

## Quick Start

### 1. Get an API Key

**Option A — Replicate** (recommended, supports ControlNet SDXL):
1. Sign up at https://replicate.com
2. Get your API token from https://replicate.com/account/api-tokens

**Option B — Stability AI**:
1. Sign up at https://platform.stability.ai
2. Get your API key from https://platform.stability.ai/account/keys

### 2. Configure Backend

```bash
cd backend
cp .env.example .env
```

Edit `.env`:
```
REPLICATE_API_TOKEN=r8_your_token_here
# OR
STABILITY_API_KEY=sk-your_key_here
```

### 3. Install & Run

**Using the startup script** (easiest):
```bash
chmod +x start.sh
./start.sh
```

**Manual startup:**

Terminal 1 — Backend:
```bash
cd backend
npm install
node server.js
```

Terminal 2 — Frontend:
```bash
cd frontend
npm install
npm run dev
```

### 4. Open the App

Navigate to: **http://localhost:5173**

---

## AI Pipeline Details

```
Upload → Preprocess (768px) → ControlNet Canny Edge → SDXL img2img → Output
```

### ControlNet Settings
- **Model**: lucataco/sdxl-controlnet (Replicate)
- **ControlNet weight**: 1.0 (maximum structure adherence)
- **Mode**: Balanced / ControlNet strict

### img2img Settings
- **Denoising strength**: 0.45 (preserves structure, allows redesign)
- **CFG scale**: 8
- **Steps**: 30

### Prompt Strategy
```
"Professional architectural interior photograph, ultra-realistic room redesign,
identical room structure preserved exactly, same walls same floor same ceiling
same windows same doors same perspective same camera angle, only furniture and
decor changed, [STYLE DESCRIPTION], 8k ultra detailed, photorealistic"
```

### Negative Prompt
```
"different room, new walls, extra windows, changed layout, different perspective,
different angle, distorted architecture, warped walls, low quality, blurry,
unrealistic, cartoon, painting, illustration"
```

---

## Design Styles

| Style | Description |
|-------|-------------|
| **Modern** | Clean lines, neutral tones, sophisticated minimalism |
| **Minimal** | Sparse, zen, monochromatic, pure negative space |
| **Luxury** | Opulent materials, gold accents, velvet textures |
| **Scandinavian** | Hygge, natural wood, cozy textiles, nordic simplicity |
| **Industrial** | Exposed brick, metal fixtures, dark moody warehouse |

---

## API Endpoints

### POST /upload
Upload a room image for preprocessing.

**Request**: `multipart/form-data` with `image` field

**Response**:
```json
{
  "success": true,
  "fileId": "uuid-string",
  "filename": "processed_uuid.jpg",
  "url": "/uploads/processed_uuid.jpg",
  "dimensions": { "width": 768, "height": 576 }
}
```

### POST /generate
Start async AI generation job.

**Request**:
```json
{ "filename": "processed_uuid.jpg", "style": "modern" }
```

**Response**:
```json
{ "jobId": "job_123_abc", "status": "processing" }
```

### GET /generate/status/:jobId
Poll job status.

**Response (completed)**:
```json
{
  "status": "completed",
  "outputUrl": "/outputs/output_uuid.jpg",
  "style": "modern",
  "source": "replicate"
}
```

### POST /generate/sync
Synchronous generation (waits for result, max 3 min).

---

## Deployment

### Frontend (Vercel / Netlify)
```bash
cd frontend
npm run build
# Deploy /dist folder
```

Update `vite.config.js` proxy to point to your deployed backend URL.

### Backend (Railway / Render / Fly.io)
```bash
cd backend
# Set environment variables in platform dashboard
# Deploy as Node.js service
```

---

## Future Improvements

- [ ] Room segmentation (walls / floor / furniture separate)
- [ ] Inpainting — change only selected areas
- [ ] User history & saved designs
- [ ] Authentication (Clerk / Auth0)
- [ ] Batch generation (multiple styles at once)
- [ ] WebSocket real-time progress
- [ ] Redis job queue for production scale

---

## Troubleshooting

**"No AI API configured"**
→ Set `REPLICATE_API_TOKEN` or `STABILITY_API_KEY` in `backend/.env`

**"Generation failed"**
→ Check API account has credits. Replicate bills per second of GPU time.

**"Image file not found"**
→ Upload again — temp files may have been cleared.

**Backend not starting**
→ Run `npm install` in the backend directory first.

**Images not loading**
→ Check the backend server is running on port 3001.
