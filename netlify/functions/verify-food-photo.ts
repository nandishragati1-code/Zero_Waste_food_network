import { GoogleGenAI } from '@google/genai';

const ALLOWED_CATEGORIES = new Set(['bakery', 'produce', 'prepared']);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BASE64_LENGTH = 6 * 1024 * 1024; // ~4.5 MB decoded image cap

interface VerificationResult {
  isFood: boolean;
  matchesCategory: boolean;
  looksFreshAndSafe: boolean;
  notScreenshotOrStock: boolean;
  confidence: number;
  summary: string;
  issues: string[];
}

const PHOTO_VERIFICATION_SCHEMA = {
  type: 'object',
  properties: {
    isFood: {
      type: 'boolean',
      description:
        'True only if the photo clearly depicts real edible food items or sealed food containers.',
    },
    matchesCategory: {
      type: 'boolean',
      description:
        'True if the food shown reasonably matches the declared category (bakery, produce, or prepared meals).',
    },
    looksFreshAndSafe: {
      type: 'boolean',
      description:
        'True if there are no obvious signs of heavy mold, severe spoilage, trash, or unsanitary conditions.',
    },
    notScreenshotOrStock: {
      type: 'boolean',
      description:
        'True if it looks like a genuine candid photo rather than a phone/computer screenshot, UI overlay, or obvious printed picture.',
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

function jsonResponse(body: Record<string, unknown>, status: number, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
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

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
  }

  const ai = createGeminiClient();
  if (!ai) {
    return jsonResponse(
      {
        error:
          'AI photo verification is unavailable because GEMINI_API_KEY is not configured in Netlify environment variables.',
        configured: false,
      },
      503
    );
  }

  let body: { imageDataUrl?: unknown; category?: unknown; title?: unknown };
  try {
    body = (await req.json()) as { imageDataUrl?: unknown; category?: unknown; title?: unknown };
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
  }

  const dataUrl = typeof body?.imageDataUrl === 'string' ? body.imageDataUrl.trim() : '';
  const category = typeof body?.category === 'string' ? body.category.trim() : '';
  const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 120) : '';

  if (!ALLOWED_CATEGORIES.has(category)) {
    return jsonResponse({ error: 'Invalid food category provided.' }, 400);
  }

  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) {
    return jsonResponse({ error: 'Provide a valid base64-encoded JPEG, PNG, or WebP image.' }, 400);
  }

  const mimeType = match[1];
  const base64Data = match[2];
  if (!ALLOWED_MIME_TYPES.has(mimeType) || base64Data.length > MAX_IMAGE_BASE64_LENGTH) {
    return jsonResponse({ error: 'Image format is unsupported or exceeds the maximum size.' }, 400);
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
      return jsonResponse({ error: 'AI verifier returned an empty response. Please retry.' }, 502);
    }

    const parsed = JSON.parse(rawText) as VerificationResult;
    const approved =
      parsed.isFood === true &&
      parsed.looksFreshAndSafe === true &&
      parsed.notScreenshotOrStock === true &&
      parsed.matchesCategory === true &&
      (typeof parsed.confidence === 'number' ? parsed.confidence >= 0.45 : true);

    return jsonResponse(
      {
        approved,
        isFood: Boolean(parsed.isFood),
        matchesCategory: Boolean(parsed.matchesCategory),
        looksFreshAndSafe: Boolean(parsed.looksFreshAndSafe),
        notScreenshotOrStock: Boolean(parsed.notScreenshotOrStock),
        confidence:
          typeof parsed.confidence === 'number' ? Math.max(0, Math.min(1, parsed.confidence)) : 0,
        summary: typeof parsed.summary === 'string' ? parsed.summary : 'Photo inspected.',
        issues: Array.isArray(parsed.issues)
          ? parsed.issues.filter((i): i is string => typeof i === 'string').slice(0, 5)
          : [],
        checkedAt: new Date().toISOString(),
      },
      200
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Photo verification failed.';
    const status =
      message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')
        ? 403
        : message.includes('RESOURCE_EXHAUSTED')
          ? 429
          : 502;
    return jsonResponse(
      {
        error:
          status === 403
            ? 'Gemini API key was rejected. Check GEMINI_API_KEY in Netlify environment variables.'
            : status === 429
              ? 'AI photo verification quota reached temporarily. Please try again shortly.'
              : 'Could not complete AI photo verification right now. Please retry.',
      },
      status
    );
  }
};
