import React, {useEffect, useState} from 'react';
import {AlertCircle, Download, Sparkles} from 'lucide-react';
import {usePixora} from '../context/PixoraContext';
import {downloadWallpaperAsset} from '../utils/artworkGenerator';

interface StudioStatus {
  configured: boolean;
  provider: string;
  model: string;
  message: string;
}

const STYLES = ['Editorial Photography', 'Minimal 3D Render', 'AMOLED Abstract', 'Architectural Study', 'Anime Twilight'];
const PALETTES = ['Obsidian & Violet', 'Midnight Blue', 'Silver Monochrome', 'Deep Emerald & Slate', 'Twilight Indigo'];
const RATIOS = ['9:16', '3:4', '4:3', '16:9', '1:1'];

export const StudioView: React.FC = () => {
  const {studioHistory, addStudioRecord, showToast} = usePixora();
  const [status, setStatus] = useState<StudioStatus | null>(null);
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState(STYLES[0]);
  const [palette, setPalette] = useState(PALETTES[0]);
  const [aspectRatio, setAspectRatio] = useState('9:16');
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/studio/status')
      .then((res) => res.json())
      .then((data: StudioStatus) => setStatus(data))
      .catch(() => {
        setStatus({
          configured: false,
          provider: 'gemini',
          model: 'gemini-3.1-flash-lite-image',
          message: 'Unable to reach Pixora Studio server endpoint.',
        });
      });
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (prompt.trim().length < 5) {
      setErrorMsg('Enter a description of at least 5 characters.');
      return;
    }

    setGenerating(true);
    try {
      const res = await fetch('/api/studio/generate', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({prompt, style, palette, aspectRatio}),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.message || 'Generation service unavailable.');
        return;
      }
      addStudioRecord({
        id: `gen-${Date.now()}`,
        prompt: prompt.trim(),
        style,
        palette,
        aspectRatio,
        imageDataUrl: data.imageDataUrl,
        createdAt: new Date().toISOString(),
      });
      showToast('Wallpaper generated in Pixora Studio', 'success');
    } catch {
      setErrorMsg('Network error reaching the generation endpoint.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 md:px-8 py-6 md:py-10 space-y-8">
      <div className="space-y-2">
        <p className="text-xs font-medium text-[#3B82F6]">Expandable Module</p>
        <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-[#111318] dark:text-[#F4F5F8]">
          Pixora Studio
        </h1>
        <p className="text-sm text-[#5A6072] dark:text-[#9CA3B8] max-w-2xl">
          Create bespoke wallpapers using server-side image generation when a supported billing-enabled API key is configured. No mock or simulated outputs are ever generated.
        </p>
      </div>

      {status && (
        <div
          className={`rounded-xl border p-4 flex items-start gap-3 text-xs ${
            status.configured
              ? 'border-[#3B82F6]/30 bg-[#3B82F6]/10 text-[#111318] dark:text-[#E2E8F0]'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200'
          }`}
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="leading-relaxed">{status.message}</p>
        </div>
      )}

      <form
        onSubmit={handleGenerate}
        className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#13131C] p-6 space-y-5"
      >
        <div>
          <label htmlFor="studio-prompt" className="block text-xs font-semibold mb-1.5">
            Wallpaper description
          </label>
          <textarea
            id="studio-prompt"
            rows={3}
            maxLength={500}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Sculpted matte charcoal basalt cliffs beside a still twilight ocean..."
            className="w-full rounded-xl border border-black/12 dark:border-white/15 bg-transparent px-4 py-3 text-sm focus:outline-none focus:border-[#7C5CFF] resize-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="studio-style" className="block text-xs font-semibold mb-1.5">
              Style
            </label>
            <select
              id="studio-style"
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              className="w-full rounded-xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#181823] px-3 py-2.5 text-sm focus:outline-none focus:border-[#7C5CFF]"
            >
              {STYLES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="studio-palette" className="block text-xs font-semibold mb-1.5">
              Color palette
            </label>
            <select
              id="studio-palette"
              value={palette}
              onChange={(e) => setPalette(e.target.value)}
              className="w-full rounded-xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#181823] px-3 py-2.5 text-sm focus:outline-none focus:border-[#7C5CFF]"
            >
              {PALETTES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="studio-ratio" className="block text-xs font-semibold mb-1.5">
              Aspect ratio
            </label>
            <select
              id="studio-ratio"
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value)}
              className="w-full rounded-xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#181823] px-3 py-2.5 text-sm focus:outline-none focus:border-[#7C5CFF]"
            >
              {RATIOS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        </div>

        {errorMsg && <p className="text-xs text-rose-500 font-medium">{errorMsg}</p>}

        <button
          type="submit"
          disabled={generating || !status?.configured}
          className="inline-flex items-center gap-2 rounded-xl bg-[#7C5CFF] hover:bg-[#6D4DF2] disabled:opacity-50 px-5 py-3 text-sm font-semibold text-white transition-colors"
        >
          <Sparkles className="w-4 h-4" />
          {generating ? 'Generating...' : status?.configured ? 'Generate wallpaper' : 'Requires server API key'}
        </button>
      </form>

      {studioHistory.length > 0 && (
        <div className="space-y-4">
          <h2 className="font-display text-xl font-semibold">Generation History</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {studioHistory.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] overflow-hidden"
              >
                <img
                  src={item.imageDataUrl}
                  alt={item.prompt}
                  className="w-full h-56 object-cover"
                />
                <div className="p-3.5 space-y-2">
                  <p className="text-xs text-[#4B5263] dark:text-[#C5CAD8] line-clamp-2">
                    {item.prompt}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      void downloadWallpaperAsset(item.imageDataUrl, item.prompt.slice(0, 24), 1440, 2560)
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7C5CFF] hover:underline"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
