import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_CATEGORIES = new Set(['bakery', 'produce', 'prepared']);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BASE64_LENGTH = 6 * 1024 * 1024; // ~4.5 MB decoded image cap

interface RateBucket {
  count: number;
  resetAt: number;
}

const aiCheckBuckets = new Map<string, RateBucket>();
const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_CHECKS_PER_WINDOW = 25;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  if (aiCheckBuckets.size > 500) {
    for (const [key, bucket] of aiCheckBuckets.entries()) {
      if (now > bucket.resetAt) aiCheckBuckets.delete(key);
    }
  }
  const existing = aiCheckBuckets.get(ip);
  if (!existing || now > existing.resetAt) {
    aiCheckBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (existing.count >= MAX_CHECKS_PER_WINDOW) {
    return false;
  }
  existing.count += 1;
  return true;
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const PHOTO_VERIFICATION_SCHEMA = {
  type: 'object',
  properties: {
    isFood: {
      type: 'boolean',
      description: 'True only if the photo clearly depicts real edible food items or sealed food containers.',
    },
    matchesCategory: {
      type: 'boolean',
      description: 'True if the food shown reasonably matches the declared category (bakery, produce, or prepared meals).',
    },
    looksFreshAndSafe: {
      type: 'boolean',
      description: 'True if there are no obvious signs of heavy mold, severe spoilage, trash, or unsanitary conditions.',
    },
    notScreenshotOrStock: {
      type: 'boolean',
      description: 'True if it looks like a genuine candid photo rather than a phone/computer screenshot, UI overlay, or obvious printed picture.',
    },
    confidence: {
      type: 'number',
      description: 'Confidence score from 0 to 1.',
    },
    summary: {
      type: 'string',
      description: 'One concise plain-English sentence describing what is seen in the image.',
    },
    issues: {
      type: 'array',
      items: { type: 'string' },
      description: 'Short plain-English issues if rejected, empty array if approved.',
    },
  },
  required: [
    'isFood',
    'matchesCategory',
    'looksFreshAndSafe',
    'notScreenshotOrStock',
    'confidence',
    'summary',
    'issues',
  ],
};

interface VerificationResult {
  isFood: boolean;
  matchesCategory: boolean;
  looksFreshAndSafe: boolean;
  notScreenshotOrStock: boolean;
  confidence: number;
  summary: string;
  issues: string[];
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self)');
    next();
  });
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/verify-food-photo/status', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const configured = Boolean(createGeminiClient());
    res.json({ configured });
  });

  app.post('/api/verify-food-photo', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Too many photo checks. Wait a few minutes before trying again.',
      });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI photo verification is unavailable because GEMINI_API_KEY is not configured in Settings > Secrets.',
        configured: false,
      });
      return;
    }

    const dataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';

    if (!ALLOWED_CATEGORIES.has(category)) {
      res.status(400).json({ error: 'Invalid food category provided.' });
      return;
    }

    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Provide a valid base64-encoded JPEG, PNG, or WebP image.' });
      return;
    }

    const mimeType = match[1];
    const base64Data = match[2];
    if (!ALLOWED_MIME_TYPES.has(mimeType) || base64Data.length > MAX_IMAGE_BASE64_LENGTH) {
      res.status(400).json({ error: 'Image format is unsupported or exceeds the maximum size.' });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are a strict food-rescue photo verifier. Note that genuine donor photos captured in this app have a small dark bottom caption strip containing timestamp and GPS coordinates — ignore that watermark strip when judging authenticity. Carefully reject photos showing non-food items, blank walls, blurry unrecognizable scenes, phone/browser screenshots, obviously spoiled/moldy food, or a completely mismatched category.',
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: base64Data,
          },
          {
            type: 'text',
            text: `Inspect this surplus food donation photo.\nDeclared category: ${category}\nDeclared title: ${title || '(not provided yet)'}\nVerify whether this shows real, safe, edible or packaged food matching the category and is not a screenshot or fake/non-food photo.`,
          },
        ],
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: PHOTO_VERIFICATION_SCHEMA,
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'AI verifier returned an empty response. Please retry.' });
        return;
      }

      const parsed = JSON.parse(rawText) as VerificationResult;
      const approved =
        parsed.isFood === true &&
        parsed.looksFreshAndSafe === true &&
        parsed.notScreenshotOrStock === true &&
        parsed.matchesCategory === true &&
        (typeof parsed.confidence === 'number' ? parsed.confidence >= 0.45 : true);

      res.json({
        approved,
        isFood: Boolean(parsed.isFood),
        matchesCategory: Boolean(parsed.matchesCategory),
        looksFreshAndSafe: Boolean(parsed.looksFreshAndSafe),
        notScreenshotOrStock: Boolean(parsed.notScreenshotOrStock),
        confidence: typeof parsed.confidence === 'number' ? Math.max(0, Math.min(1, parsed.confidence)) : 0,
        summary: typeof parsed.summary === 'string' ? parsed.summary : 'Photo inspected.',
        issues: Array.isArray(parsed.issues) ? parsed.issues.filter((i): i is string => typeof i === 'string').slice(0, 5) : [],
        checkedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Photo verification failed.';
      const status =
        message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')
          ? 403
          : message.includes('RESOURCE_EXHAUSTED')
            ? 429
            : 502;
      res.status(status).json({
        error:
          status === 403
            ? 'Gemini API key was rejected. Check GEMINI_API_KEY in Settings > Secrets.'
            : status === 429
              ? 'AI photo verification quota reached temporarily. Please try again shortly.'
              : 'Could not complete AI photo verification right now. Please retry.',
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Application build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Zero Waste Food Network server listening on http://localhost:${PORT}`);
  });
}

void startServer();
