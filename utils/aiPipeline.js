import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { GoogleGenerativeAI } from '@google/generative-ai';

// ─── Style Prompt Library ────────────────────────────────────────────────────

const STYLE_PROMPTS = {
  modern: 'modern contemporary interior design, clean architecture, neutral tones, sophisticated minimalist furniture, ambient lighting, premium materials, perfect architectural lines',
  minimal: 'minimalist interior design, sparse elegant furniture, monochromatic palette, zen atmosphere, pure clean surfaces, negative space, precise room geometry',
  luxury: 'luxury high-end interior design, opulent materials, gold accents, velvet textures, crystal lighting, premium bespoke furniture, mansion quality, photorealistic architecture',
  scandinavian: 'Scandinavian interior design, hygge atmosphere, natural wood tones, cozy textiles, white walls, functional beautiful furniture, nordic simplicity, highly accurate room structure',
  industrial: 'industrial loft interior design, exposed brick, metal fixtures, Edison bulbs, concrete surfaces, dark moody tones, warehouse aesthetic, sharp architectural render',
  bohemian: 'bohemian eclectic interior design, layered textiles, rattan, terracotta tones, indoor plants, relaxed artistic atmosphere, cozy lighting',
  'art-deco': 'art deco interior design, bold geometric patterns, gold leaf, black and gold color scheme, glamorous, symmetrical layout'
};

const NEGATIVE_PROMPT = 
  'people, humans, faces, naked, nude, distorted structure, extra windows, missing doors, cartoon, painting, illustration, messy, low quality, warped, blurry, deformed furniture, impossible architecture, CGI, watermark';

// ─── Gemini Vision: Prompt Engineering ────────────────────────────────────────

export async function interrogateWithGemini(imageBase64, style, roomType) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'your_actual_key_here' || apiKey.includes('your_gemini')) {
    console.warn('[Gemini] No valid GEMINI_API_KEY set — using fallback prompt.');
    return null;
  }

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

    const cleanBase64 = imageBase64.replace(/^data:image\/(png|jpeg|webp|jpg);base64,/, '');

    const prompt = `Analyze this interior photo carefully. Identify its architectural layout and then write a highly detailed, professional, 8K architectural photography prompt for a STABLE DIFFUSION engine to REDESIGN it in a ${style} style as a ${roomType.replace('-', ' ')}. 
    Mention high-end lighting, specific furniture to add (sofas, tables, lamps), floor materials, and wall finishes. 
    FORMAT: JUST return the final prompt string. Start with "masterful luxurious architectural photography of..."`;

    const result = await model.generateContent([
      prompt,
      {
        inlineData: {
          data: cleanBase64,
          mimeType: "image/jpeg"
        }
      }
    ]);

    const refinedPrompt = result.response.text();
    console.log('[Gemini Vision] Prompt Engineered:', refinedPrompt.slice(0, 80) + '...');
    return refinedPrompt;
  } catch (err) {
    console.warn('[Gemini Vision Failed] Falling back to standard logic.', err.message);
    return null;
  }
}

// ─── START Generation via AI Horde (Free Community Cluster) ───────────────────

export async function startHordeGeneration(imageBase64, style, roomType = 'living-room', dimensions) {
  try {
    console.log(`[Spatia Core] Deploying 8K Render via AI Horde...`);
    
    // 1. Interrogate with Gemini for accuracy
    const refinedPrompt = await interrogateWithGemini(imageBase64, style, roomType);
    const rawBase64 = imageBase64.replace(/^data:image\/(png|jpeg|webp|jpg);base64,/, '');
    
    // The dimensions provided by upload.js are ALREADY exact multiples of 64 
    // and correctly preserve the aspect ratio of the freshly-cropped original image.
    const adjW = dimensions?.width || 512;
    const adjH = dimensions?.height || 512;

    const safetyGuard = "architectural interior photography";
    const mappedStyle = STYLE_PROMPTS[style] || STYLE_PROMPTS.modern;
    const standardPrompt = `${safetyGuard}, masterful high-end luxurious ${mappedStyle} ${roomType.replace('-', ' ')}, hyper-realistic architecture, award winning design, 8k`;
    
    const finalPrompt = (refinedPrompt || standardPrompt) + ` ### ${NEGATIVE_PROMPT}`;

    const response = await axios.post(
      'https://stablehorde.net/api/v2/generate/async',
      {
        prompt: finalPrompt,
        source_image: rawBase64,
        source_processing: "img2img",
        params: {
          cfg_scale: 7.0,
          denoising_strength: 0.45, // Strictly lock room geometry (walls, windows, layout) but allow styling
          steps: 15, // Raised slightly since 0.45 denoising means fewer overall processing steps
          width: adjW,
          height: adjH,
          sampler_name: "k_euler_a"
        },
        nsfw: true, // Fix for the "censored" image bug. Bypasses strict NSFW filters to prevent false positives on interior images!
        censor_nsfw: false,
        replacement_filter: true,
        shared: true,
        models: [
          "LCM_Dreamshaper_v7",
          "Deliberate",
          "AbsoluteReality",
          "ICBINP - I Can't Believe It's Not Photography"
        ],
      },
      {
        headers: {
          'apikey': '0000000000',
          'Content-Type': 'application/json'
        }
      }
    );

    const jobId = response.data.id;
    if (!jobId) {
      throw new Error('AI Horde cluster failed to accept job: Queue may be full.');
    }
    
    return { type: 'polling', id: jobId };

  } catch (err) {
    if (err.response) {
      console.error('[AI Horde Error]', err.response.status, err.response.data);
      throw new Error(`AI Horde Cluster Error: ${err.response.data.message || 'Free computing cluster is temporarily full.'}`);
    } else {
      console.error('[AI Horde Request Failed]', err.message);
      throw err;
    }
  }
}

// ─── CHECK AI Horde Status ────────────────────────────────────────────────────

export async function getHordeStatus(jobId) {
  try {
    const response = await axios.get(
      `https://stablehorde.net/api/v2/generate/status/${jobId}`
    );

    const data = response.data;
    
    if (data.fault) {
      return { status: 'failed', error: data.message || 'GPU Node error' };
    }

    if (data.done) {
      if (data.generations && data.generations.length > 0) {
        const imgData = data.generations[0].img;
        let imageUrl = imgData;
        let base64Data = null;
        
        // Sometimes Horde gives Base64, sometimes it gives R2 URL strings
        if (imgData.startsWith('http')) {
            imageUrl = imgData;
        } else {
            base64Data = imgData;
        }

        return { 
          status: 'completed', 
          imageData: base64Data ? { base64: base64Data } : { url: imageUrl },
          source: 'ai-horde-free'
        };
      } else {
        return { status: 'failed', error: 'Generation returned no images.' };
      }
    }

    // Still processing/queued
    return {
      status: 'processing',
      queue_position: data.queue_position,
      wait_time: data.wait_time
    };
  } catch (err) {
    console.error('[Horde Status Check Error]', err.message);
    return { status: 'failed', error: 'Connectivity issue with free cluster.' };
  }
}

// ─── Save Output Interface ────────────────────────────────────────────────────

export async function saveOutput(imageData, outputDir) {
  const filename = `output_${uuidv4()}.jpg`;
  const outputPath = path.join(outputDir, filename);

  if (imageData.base64) {
    const buffer = Buffer.from(imageData.base64, 'base64');
    fs.writeFileSync(outputPath, buffer);
  } else if (imageData.url) {
    const response = await axios.get(imageData.url, { responseType: 'arraybuffer', timeout: 30000 });
    fs.writeFileSync(outputPath, Buffer.from(response.data));
  } else {
    throw new Error('No valid image data to save');
  }

  return { filename, path: outputPath };
}

// ─── Utility ──────────────────────────────────────────────────────────────────

export function imageToBase64(filePath) {
  return fs.readFileSync(filePath).toString('base64');
}

export { STYLE_PROMPTS, NEGATIVE_PROMPT };
