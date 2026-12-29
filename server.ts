import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { NEPALI_VOICE_CLIPS, NEPALI_VOICE_MAP } from './src/game/nepaliVoiceLines.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

// Dedicated v1beta client for Gemini 3.8 TTS
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const CACHE_DIR = path.resolve(__dirname, '.voice_cache');
const memoryCache = new Map<string, Buffer>();
const inFlight = new Map<string, Promise<Buffer>>();

try {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
} catch {
  // ignore if read-only fs; memory cache still works
}

function getCacheFilePath(clipId: string): string {
  const safeId = clipId.replace(/[^a-z0-9_]/gi, '');
  return path.join(CACHE_DIR, `${safeId}.wav`);
}

async function generateOrGetVoiceWav(clipId: string): Promise<Buffer> {
  const clip = NEPALI_VOICE_MAP.get(clipId);
  if (!clip) {
    throw new Error('Unknown voice clip id');
  }

  const memHit = memoryCache.get(clip.id);
  if (memHit) return memHit;

  const filePath = getCacheFilePath(clip.id);
  try {
    if (fs.existsSync(filePath)) {
      const diskBuf = await fs.promises.readFile(filePath);
      if (diskBuf.length > 44) {
        memoryCache.set(clip.id, diskBuf);
        return diskBuf;
      }
    }
  } catch {
    // proceed to generate
  }

  const existingPromise = inFlight.get(clip.id);
  if (existingPromise) return existingPromise;

  const task = (async () => {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY is not configured');
    }

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: clip.text,
          annotations: [
            {
              type: 'speech_metadata',
              style: clip.style,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'ne-NP',
            voice: clip.voice,
          },
        ],
      },
      store: false,
    });

    const base64Audio = interaction.output_audio?.data;
    if (!base64Audio) {
      throw new Error('No audio returned by TTS model');
    }

    const wavBuffer = Buffer.from(base64Audio, 'base64');
    memoryCache.set(clip.id, wavBuffer);

    try {
      await fs.promises.writeFile(filePath, wavBuffer);
    } catch {
      // non-fatal
    }

    return wavBuffer;
  })();

  inFlight.set(clip.id, task);
  try {
    return await task;
  } finally {
    inFlight.delete(clip.id);
  }
}

async function startServer() {
  const app = express();

  app.get('/api/voice-catalog', (_req, res) => {
    res.json({
      clips: NEPALI_VOICE_CLIPS.map(({ id, category, priority }) => ({
        id,
        category,
        priority: Boolean(priority),
      })),
    });
  });

  app.get('/api/voice/:id', async (req, res) => {
    const clipId = req.params.id;
    if (!NEPALI_VOICE_MAP.has(clipId)) {
      res.status(404).json({ error: 'Voice clip not found' });
      return;
    }

    try {
      const wav = await generateOrGetVoiceWav(clipId);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', String(wav.length));
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.status(200).send(wav);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'TTS generation failed';
      console.error(`[voice:${clipId}]`, message);
      res.status(503).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Chicken Delivery server listening on http://localhost:${PORT}`);
  });
}

void startServer();
