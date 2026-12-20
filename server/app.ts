import express from 'express';
import dotenv from 'dotenv';
import net from 'node:net';
import {GoogleGenAI} from '@google/genai';
import type {ExternalProviderId, LicenseVerificationStatus} from '../src/types/pixora.ts';
import {
  ensureWarmIndex,
  refreshScheduler,
  runGlobalSearch,
  runImportJob,
} from './discovery/engine.ts';
import {
  ALLOWLISTED_DOWNLOAD_HOSTS,
  isProviderConfigured,
  PIXORA_USER_AGENT,
  PROVIDER_DEFINITIONS,
} from './discovery/providers.ts';
import {discoveryStore} from './discovery/store.ts';

dotenv.config();

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === 'localhost' || lower.endsWith('.local') || lower.endsWith('.internal')) return true;
  if (net.isIPv4(lower)) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
  }
  if (net.isIPv6(lower)) {
    if (lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
  }
  return false;
}

function parseProviderList(raw: unknown): ExternalProviderId[] | undefined {
  if (!raw) return undefined;
  const list = Array.isArray(raw)
    ? raw.map(String)
    : typeof raw === 'string'
      ? raw.split(',')
      : [];
  const valid = new Set(PROVIDER_DEFINITIONS.map((p) => p.id));
  const cleaned = list
    .map((s) => s.trim().toLowerCase() as ExternalProviderId)
    .filter((s) => valid.has(s));
  return cleaned.length > 0 ? cleaned : undefined;
}

export function createPixoraApiApp(options?: {isServerless?: boolean}): express.Express {
  const app = express();
  app.use(express.json({limit: '2mb'}));

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      status: 'ok',
      service: 'pixora-api',
      runtime: options?.isServerless ? 'serverless' : 'node',
      indexedCount: discoveryStore.getTotalCount(),
    });
  });

  // ── Global Wallpaper Discovery Engine Routes ──────────────────────────────
  app.get('/api/discovery/providers', (_req, res) => {
    res.setHeader('Cache-Control', 's-maxage=120, stale-while-revalidate=300');
    const stats = discoveryStore.getStats();
    res.json({
      providers: stats.byProvider.map((p) => ({
        ...p,
        configured: isProviderConfigured(p.id),
      })),
    });
  });

  app.get('/api/discovery/stats', async (_req, res) => {
    try {
      if (options?.isServerless) {
        await ensureWarmIndex(6000);
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json(discoveryStore.getStats());
    } catch (err) {
      res.status(500).json({
        error: 'STATS_FAILED',
        message: err instanceof Error ? err.message : 'Unable to load discovery stats.',
      });
    }
  });

  app.get('/api/discovery/feed', async (req, res) => {
    try {
      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      const providerRaw = typeof req.query.provider === 'string' ? req.query.provider.trim().toLowerCase() : undefined;
      const validProviders = new Set(PROVIDER_DEFINITIONS.map((p) => p.id));
      const provider = providerRaw && validProviders.has(providerRaw as ExternalProviderId)
        ? (providerRaw as ExternalProviderId)
        : undefined;
      const statusRaw = typeof req.query.status === 'string' ? req.query.status : 'approved';
      const status: LicenseVerificationStatus | 'all' =
        statusRaw === 'all' || statusRaw === 'pending_verification' || statusRaw === 'excluded'
          ? statusRaw
          : 'approved';
      const limit = Math.max(1, Math.min(100, Number(req.query.limit ?? 60)));
      const offset = Math.max(0, Number(req.query.offset ?? 0));

      // On serverless cold starts (Vercel), populate verified records on demand before replying
      if (discoveryStore.getTotalCount() < 8) {
        await ensureWarmIndex(options?.isServerless ? 9000 : 4000);
      }

      const result = discoveryStore.getFeed({category, provider, status, limit, offset});
      res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: 'FEED_FAILED',
        message: err instanceof Error ? err.message : 'Unable to load discovery feed.',
      });
    }
  });

  app.get('/api/discovery/search', async (req, res) => {
    try {
      const query = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '';
      const category = typeof req.query.category === 'string' ? req.query.category.slice(0, 40) : 'All';
      const providers = parseProviderList(req.query.providers);
      const page = Math.max(1, Math.min(20, Number(req.query.page ?? 1)));
      const perPage = Math.max(4, Math.min(18, Number(req.query.perPage ?? 6)));
      const licenseMode = req.query.licenseMode === 'all' ? 'all' : 'open';

      const response = await runGlobalSearch({
        query,
        category,
        providers,
        page,
        perPage,
        licenseMode,
        trigger: 'search',
      });
      res.setHeader('Cache-Control', 's-maxage=180, stale-while-revalidate=300');
      res.json(response);
    } catch (err) {
      res.status(500).json({
        error: 'DISCOVERY_SEARCH_FAILED',
        message: err instanceof Error ? err.message : 'Unable to query external wallpaper sources.',
      });
    }
  });

  app.post('/api/discovery/import', async (req, res) => {
    try {
      const {query, category, providers, pages, perPage} = req.body ?? {};
      const result = await runImportJob({
        query: typeof query === 'string' ? query.slice(0, 120) : undefined,
        category: typeof category === 'string' ? category.slice(0, 40) : 'All',
        providers: parseProviderList(providers),
        pages: Math.max(1, Math.min(3, Number(pages ?? 1))),
        perPage: Math.max(4, Math.min(16, Number(perPage ?? 8))),
        trigger: 'manual',
      });
      res.json({
        ...result,
        stats: discoveryStore.getStats(),
      });
    } catch (err) {
      res.status(500).json({
        error: 'IMPORT_FAILED',
        message: err instanceof Error ? err.message : 'Discovery import job failed.',
      });
    }
  });

  app.post('/api/discovery/records/:id/status', (req, res) => {
    const id = String(req.params.id || '').trim();
    const {status} = req.body ?? {};
    if (!id || !['approved', 'pending_verification', 'excluded'].includes(status)) {
      res.status(400).json({error: 'INVALID_REQUEST', message: 'Valid record id and verification status required.'});
      return;
    }
    const updated = discoveryStore.updateVerificationStatus(id, status as LicenseVerificationStatus);
    if (!updated) {
      res.status(404).json({error: 'NOT_FOUND', message: 'Discovery record not found.'});
      return;
    }
    res.json({record: updated, stats: discoveryStore.getStats()});
  });

  app.put('/api/discovery/schedule', (req, res) => {
    const {enabled, intervalMinutes, categories, providers} = req.body ?? {};
    const updated = discoveryStore.updateSchedule({
      enabled: typeof enabled === 'boolean' ? enabled : undefined,
      intervalMinutes: typeof intervalMinutes === 'number' ? intervalMinutes : undefined,
      categories: Array.isArray(categories)
        ? categories.map(String).map((s) => s.slice(0, 40)).filter(Boolean).slice(0, 17)
        : undefined,
      providers: parseProviderList(providers),
    });
    if (!options?.isServerless) {
      refreshScheduler();
    }
    res.json({schedule: updated});
  });

  // Strict allowlisted download proxy preventing cross-origin download blocking while blocking SSRF
  app.get('/api/discovery/download-proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const rawFilename = typeof req.query.filename === 'string' ? req.query.filename : 'pixora-wallpaper';
    const safeFilename = rawFilename.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 80) || 'pixora-wallpaper';

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      res.status(400).json({error: 'INVALID_URL', message: 'A valid HTTP(S) image URL is required.'});
      return;
    }

    if (
      parsed.protocol !== 'https:' ||
      isPrivateOrBlockedHost(parsed.hostname) ||
      !ALLOWLISTED_DOWNLOAD_HOSTS.has(parsed.hostname.toLowerCase())
    ) {
      res.status(403).json({
        error: 'HOST_NOT_ALLOWED',
        message: 'Downloads are restricted to verified official wallpaper provider hosts.',
      });
      return;
    }

    try {
      const upstream = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'follow',
        headers: {'User-Agent': PIXORA_USER_AGENT},
      });
      if (!upstream.ok) {
        res.status(502).json({error: 'UPSTREAM_ERROR', message: `Upstream returned HTTP ${upstream.status}.`});
        return;
      }

      const finalHost = new URL(upstream.url).hostname.toLowerCase();
      if (isPrivateOrBlockedHost(finalHost) || !ALLOWLISTED_DOWNLOAD_HOSTS.has(finalHost)) {
        res.status(403).json({error: 'REDIRECT_BLOCKED', message: 'Redirect host is not allowlisted.'});
        return;
      }

      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      if (!contentType.startsWith('image/')) {
        res.status(415).json({error: 'INVALID_CONTENT_TYPE', message: 'Requested resource is not an image.'});
        return;
      }

      const contentLength = Number(upstream.headers.get('content-length') || '0');
      if (contentLength > 25 * 1024 * 1024) {
        res.status(413).json({error: 'FILE_TOO_LARGE', message: 'Image exceeds 25 MB download limit.'});
        return;
      }

      const ext = contentType.includes('png') ? 'png' : contentType.includes('webp') ? 'webp' : 'jpg';
      const downloadName = safeFilename.endsWith(`.${ext}`) ? safeFilename : `${safeFilename}.${ext}`;
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');

      const buffer = Buffer.from(await upstream.arrayBuffer());
      if (buffer.length > 25 * 1024 * 1024) {
        res.status(413).json({error: 'FILE_TOO_LARGE', message: 'Image exceeds 25 MB download limit.'});
        return;
      }
      res.send(buffer);
    } catch {
      res.status(502).json({error: 'DOWNLOAD_FAILED', message: 'Failed to retrieve image from source provider.'});
    }
  });

  // ── Pixora Studio (Gemini Image Generation) ───────────────────────────────
  app.get('/api/studio/status', (_req, res) => {
    const configured = Boolean(
      process.env.GEMINI_API_KEY &&
      process.env.GEMINI_API_KEY.trim() !== '' &&
      process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
    );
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

  // Return JSON 404 for unknown /api/* paths so SPA fallback never returns HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({error: 'NOT_FOUND', message: 'API route not found.'});
  });

  return app;
}
