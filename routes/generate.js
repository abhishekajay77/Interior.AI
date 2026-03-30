import express from 'express';
import path from 'path';
import fs from 'fs';
import {
  startHordeGeneration,
  getHordeStatus,
  saveOutput,
  imageToBase64
} from '../utils/aiPipeline.js';

const router = express.Router();

const uploadDir = process.env.UPLOAD_DIR || './uploads';
const outputDir = process.env.OUTPUT_DIR || './outputs';

// In-memory job tracker
const jobs = new Map();

// ─── POST /api/generate — Start a new generation job ─────────────────────────
router.post('/', async (req, res, next) => {
  try {
    const { imageId, style = 'modern', roomType = 'living-room', dimensions } = req.body;

    if (!imageId) {
      return res.status(400).json({ error: 'imageId is required' });
    }

    // Resolve the filename
    let filename = imageId;
    if (!filename.includes('.')) {
      const files = fs.readdirSync(uploadDir);
      const match = files.find(f => f.startsWith(`processed_${imageId}`));
      if (match) {
        filename = match;
      } else {
        return res.status(404).json({ error: `Uploaded image not found for ID: ${imageId}` });
      }
    }

    const imagePath = path.join(uploadDir, filename);
    if (!fs.existsSync(imagePath)) {
      return res.status(404).json({ error: 'Image file not found on server.' });
    }

    const localJobId = `job_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    // Initialize job
    jobs.set(localJobId, {
      status: 'starting',
      message: 'Analyzing room with Gemini AI...',
      startedAt: new Date().toISOString()
    });

    // Respond immediately with jobId so frontend can start polling
    res.json({ jobId: localJobId, status: 'starting' });

    // ── Background Generation Task ─────────────────────────────────────────
    (async () => {
      try {
        const base64 = imageToBase64(imagePath);
        const dataUri = `data:image/jpeg;base64,${base64}`;

        jobs.set(localJobId, {
          status: 'processing',
          message: 'Gemini AI prompt engineering...'
        });

        // Launch Horde generation (Gemini prompt engineering happens inside)
        const result = await startHordeGeneration(dataUri, style, roomType, dimensions);

        // ── Polling loop for async predictions ──────────────────────────────
        const predictionId = result.id;
        let attempts = 0;
        let isDone = false;

        while (!isDone && attempts < 120) {
          attempts++;
          await new Promise(r => setTimeout(r, 6000)); // Poll every 6 seconds

          const update = await getHordeStatus(predictionId);

          if (update.status === 'completed') {
            const { filename: outFile } = await saveOutput(update.imageData, outputDir);
            jobs.set(localJobId, {
              status: 'completed',
              url: `/outputs/${outFile}`,
              style,
              roomType,
              source: update.source,
              completedAt: new Date().toISOString()
            });
            isDone = true;
            console.log(`[Job ${localJobId}] ✅ Completed on AI Horde`);

          } else if (update.status === 'failed') {
            jobs.set(localJobId, { status: 'failed', error: update.error });
            isDone = true;
            console.error(`[Job ${localJobId}] ❌ Failed:`, update.error);

          } else {
            // Still processing: Queue position updates
            let statusMessage = 'Queueing design on GPU node...';
            if (update.queue_position !== undefined) {
              statusMessage = `Queue Position: #${update.queue_position} | Est. Wait: ${Math.round(update.wait_time || 0)}s`;
            }
            
            jobs.set(localJobId, {
              status: 'processing',
              message: statusMessage,
              attempts
            });
          }
        }

        if (!isDone) {
          jobs.set(localJobId, {
            status: 'failed',
            error: 'Generation timed out after 12 minutes. The free cluster is likely too busy. Please try again later.'
          });
        }

      } catch (err) {
        console.error(`[Job ${localJobId}] Background error:`, err.message);
        jobs.set(localJobId, {
          status: 'failed',
          error: err.message || 'An unexpected error occurred during generation.'
        });
      }
    })();

  } catch (err) {
    next(err);
  }
});

// ─── GET /api/generate/:jobId — Poll job status ───────────────────────────────
router.get('/:jobId', (req, res) => {
  const { jobId } = req.params;
  const job = jobs.get(jobId);
  if (!job) {
    return res.status(404).json({ error: 'Job not found. It may have expired or never existed.' });
  }
  res.json(job);
});

export default router;
