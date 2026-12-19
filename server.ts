import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import {fileURLToPath} from 'url';
import {GoogleGenAI} from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({limit: '2mb'}));

  app.get('/api/health', (_req, res) => {
    res.json({status: 'ok', service: 'pixora-api'});
  });

  app.get('/api/studio/status', (_req, res) => {
    const configured = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim() !== '' && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
    res.json({
      configured,
      provider: 'gemini',
      model: 'gemini-3.1-flash-lite-image',
      message: configured
        ? 'Pixora Studio is connected to the server-side image generation service. A billing-enabled API key is required for image generation requests.'
        : 'AI wallpaper generation is not currently configured on this server. Add a supported billing-enabled GEMINI_API_KEY in server secrets to activate Pixora Studio.',
    });
  });

  app.post('/api/studio/generate', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim() === '' || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'NOT_CONFIGURED',
        message: 'Pixora Studio requires a configured server-side GEMINI_API_KEY to generate wallpapers.',
      });
      return;
    }

    const {prompt, style, palette, aspectRatio} = req.body ?? {};
    if (typeof prompt !== 'string' || prompt.trim().length < 5 || prompt.trim().length > 500) {
      res.status(400).json({
        error: 'INVALID_PROMPT',
        message: 'Please provide a wallpaper description between 5 and 500 characters.',
      });
      return;
    }

    const allowedRatios = new Set(['9:16', '3:4', '4:3', '16:9', '1:1']);
    const safeRatio = typeof aspectRatio === 'string' && allowedRatios.has(aspectRatio) ? aspectRatio : '9:16';
    const safeStyle = typeof style === 'string' ? style.slice(0, 80) : 'Editorial Photography';
    const safePalette = typeof palette === 'string' ? palette.slice(0, 80) : 'Obsidian & Violet';

    const composedPrompt = [
      prompt.trim(),
      `Style: ${safeStyle}.`,
      `Color palette: ${safePalette}.`,
      'Ultra-high resolution wallpaper composition, crisp lighting, zero text, zero logos, zero watermarks.',
    ].join(' ');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-3.1-flash-lite-image',
        input: composedPrompt,
        store: false,
        response_format: {
          type: 'image',
          aspect_ratio: safeRatio,
        } as Record<string, unknown>,
      });

      const outputImage = interaction.output_image;
      if (!outputImage?.data) {
        res.status(502).json({
          error: 'NO_IMAGE_RETURNED',
          message: 'The generation service returned without an image payload.',
        });
        return;
      }

      res.json({
        imageDataUrl: `data:${outputImage.mime_type || 'image/jpeg'};base64,${outputImage.data}`,
        mimeType: outputImage.mime_type || 'image/jpeg',
        prompt: composedPrompt,
        aspectRatio: safeRatio,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Image generation failed.';
      const status = message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
        ? 429
        : message.includes('403') || message.includes('PERMISSION_DENIED') || message.includes('API_KEY')
          ? 403
          : 500;
      res.status(status).json({
        error: 'GENERATION_FAILED',
        message:
          status === 429
            ? 'Quota exceeded or billing-enabled key required for image generation. Check your Secrets configuration.'
            : status === 403
              ? 'Permission denied by the image generation service. Verify your API key configuration.'
              : message,
      });
    }
  });

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, '..', 'dist');
    const fallbackDist = path.resolve(__dirname, 'dist');
    const staticDir = fs.existsSync(distPath) ? distPath : fallbackDist;
    app.use(express.static(staticDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PIXORA server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PIXORA server:', err);
  process.exit(1);
});
