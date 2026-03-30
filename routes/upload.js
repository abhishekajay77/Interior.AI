import express from 'express';
import multer from 'multer';
import path from 'path';
import sharp from 'sharp';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';

const router = express.Router();

const uploadDir = process.env.UPLOAD_DIR || './uploads';

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${uuidv4()}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: (parseInt(process.env.MAX_FILE_SIZE_MB) || 10) * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only JPEG, PNG, and WebP images are allowed'));
  }
});

router.post('/', upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image file provided' });
    }

    const inputPath = req.file.path;
    const processedFilename = `processed_${req.file.filename}`;
    const processedPath = path.join(uploadDir, processedFilename);

    // Read to buffer to avoid Windows file-locking (EBUSY) during fs.unlink
    const inputBuffer = fs.readFileSync(inputPath);

    // Preprocess: resize to 768x768, normalize
    const metadata = await sharp(inputBuffer).metadata();
    const { width, height } = metadata;

    // Determine target size maintaining aspect ratio, max 512 (Horde free tier limit)
    const maxDim = 512;
    const scale = Math.min(maxDim / width, maxDim / height, 1);
    
    // Snap to exact multiples of 64 to prevent AI Horde from altering the aspect ratio
    const targetWidth = Math.max(64, Math.round((width * scale) / 64) * 64);
    const targetHeight = Math.max(64, Math.round((height * scale) / 64) * 64);

    await sharp(inputBuffer)
      .resize(targetWidth, targetHeight, { fit: 'cover' })
      .jpeg({ quality: 95, progressive: true })
      .toFile(processedPath);

    // Clean up original gracefully (Windows EBUSY mitigation)
    try {
      if (fs.existsSync(inputPath)) {
        fs.unlinkSync(inputPath);
      }
    } catch (unlinkErr) {
      console.warn('Could not delete original file immediately (Windows lock):', unlinkErr.message);
      // Fallback: try deleting asynchronously after 2 seconds
      setTimeout(() => {
        try { if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath); } catch (e) {}
      }, 2000);
    }

    const fileId = path.parse(req.file.filename).name;

    res.json({
      success: true,
      fileId,
      filename: processedFilename,
      url: `/uploads/${processedFilename}`,
      dimensions: { width: targetWidth, height: targetHeight },
      originalDimensions: { width, height }
    });
  } catch (err) {
    next(err);
  }
});

export default router;
