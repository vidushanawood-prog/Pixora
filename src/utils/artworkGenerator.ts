/**
 * Generates ultra-crisp procedural SVG artwork data URLs for curated PIXORA
 * wallpaper presets (used alongside the 6 generated raster images so all 16
 * categories render with rich, zero-broken-image artwork and genuine high-res
 * PNG canvas downloads).
 */

interface PresetDef {
  id: string;
  bgA: string;
  bgB: string;
  accentA: string;
  accentB: string;
  kind:
    | 'motorcycle'
    | 'anime-sky'
    | 'gaming-grid'
    | 'aesthetic-dusk'
    | 'tech-circuit'
    | 'animal-silhouette'
    | 'football-pitch'
    | '3d-monoliths'
    | 'dark-topography'
    | 'minimal-sun'
    | 'abstract-orbits'
    | 'nature-aurora';
}

const PRESETS: Record<string, PresetDef> = {
  motorcycle: {
    id: 'motorcycle',
    bgA: '#08090F',
    bgB: '#181326',
    accentA: '#7C5CFF',
    accentB: '#38BDF8',
    kind: 'motorcycle',
  },
  'anime-sky': {
    id: 'anime-sky',
    bgA: '#0F102B',
    bgB: '#2A1B54',
    accentA: '#A78BFA',
    accentB: '#60A5FA',
    kind: 'anime-sky',
  },
  'gaming-grid': {
    id: 'gaming-grid',
    bgA: '#07080E',
    bgB: '#13162B',
    accentA: '#6366F1',
    accentB: '#22D3EE',
    kind: 'gaming-grid',
  },
  'aesthetic-dusk': {
    id: 'aesthetic-dusk',
    bgA: '#13111E',
    bgB: '#2D2140',
    accentA: '#C084FC',
    accentB: '#60A5FA',
    kind: 'aesthetic-dusk',
  },
  'tech-circuit': {
    id: 'tech-circuit',
    bgA: '#06080D',
    bgB: '#0E172A',
    accentA: '#3B82F6',
    accentB: '#818CF8',
    kind: 'tech-circuit',
  },
  'animal-silhouette': {
    id: 'animal-silhouette',
    bgA: '#080A12',
    bgB: '#1E1B33',
    accentA: '#93C5FD',
    accentB: '#8B5CF6',
    kind: 'animal-silhouette',
  },
  'football-pitch': {
    id: 'football-pitch',
    bgA: '#050911',
    bgB: '#0D1C2B',
    accentA: '#38BDF8',
    accentB: '#818CF8',
    kind: 'football-pitch',
  },
  '3d-monoliths': {
    id: '3d-monoliths',
    bgA: '#0A0B12',
    bgB: '#1A1C2C',
    accentA: '#8B5CF6',
    accentB: '#3B82F6',
    kind: '3d-monoliths',
  },
  'dark-topography': {
    id: 'dark-topography',
    bgA: '#050508',
    bgB: '#0F111A',
    accentA: '#6366F1',
    accentB: '#3B82F6',
    kind: 'dark-topography',
  },
  'minimal-sun': {
    id: 'minimal-sun',
    bgA: '#0C0D14',
    bgB: '#181B29',
    accentA: '#93C5FD',
    accentB: '#A78BFA',
    kind: 'minimal-sun',
  },
  'abstract-orbits': {
    id: 'abstract-orbits',
    bgA: '#08080D',
    bgB: '#141126',
    accentA: '#7C5CFF',
    accentB: '#38BDF8',
    kind: 'abstract-orbits',
  },
  'nature-aurora': {
    id: 'nature-aurora',
    bgA: '#040812',
    bgB: '#10213A',
    accentA: '#34D399',
    accentB: '#7C5CFF',
    kind: 'nature-aurora',
  },
};

function buildSvgMarkup(preset: PresetDef, width: number, height: number): string {
  const cx = width / 2;
  const cy = height / 2;
  const minD = Math.min(width, height);

  let artwork = '';
  switch (preset.kind) {
    case 'motorcycle':
      artwork = `
        <path d="M ${-width * 0.1} ${height * 0.62} L ${width * 1.1} ${height * 0.36}" stroke="${preset.accentA}" stroke-width="${minD * 0.012}" stroke-opacity="0.7" />
        <path d="M ${-width * 0.1} ${height * 0.68} L ${width * 1.1} ${height * 0.42}" stroke="${preset.accentB}" stroke-width="${minD * 0.008}" stroke-opacity="0.85" />
        <path d="M ${-width * 0.1} ${height * 0.74} L ${width * 1.1} ${height * 0.48}" stroke="#FFFFFF" stroke-width="${minD * 0.002}" stroke-opacity="0.4" />
        <circle cx="${width * 0.34}" cy="${height * 0.62}" r="${minD * 0.16}" fill="none" stroke="url(#acc)" stroke-width="${minD * 0.018}" />
        <circle cx="${width * 0.34}" cy="${height * 0.62}" r="${minD * 0.09}" fill="none" stroke="${preset.accentB}" stroke-width="${minD * 0.005}" stroke-opacity="0.55" />
        <circle cx="${width * 0.68}" cy="${height * 0.56}" r="${minD * 0.15}" fill="none" stroke="url(#acc)" stroke-width="${minD * 0.018}" />
        <path d="M ${width * 0.34} ${height * 0.62} L ${width * 0.48} ${height * 0.44} L ${width * 0.65} ${height * 0.40} L ${width * 0.74} ${height * 0.48} L ${width * 0.68} ${height * 0.56}" fill="none" stroke="#E5E7EB" stroke-width="${minD * 0.016}" stroke-linejoin="round" stroke-linecap="round" opacity="0.85"/>
        <ellipse cx="${cx}" cy="${height * 0.80}" rx="${width * 0.42}" ry="${height * 0.03}" fill="${preset.accentA}" opacity="0.18" filter="url(#blur)" />`;
      break;
    case 'anime-sky':
      artwork = `
        <circle cx="${width * 0.7}" cy="${height * 0.24}" r="${minD * 0.18}" fill="url(#acc)" opacity="0.28" filter="url(#blur)"/>
        <circle cx="${width * 0.7}" cy="${height * 0.24}" r="${minD * 0.075}" fill="#EEF2FF" opacity="0.92"/>
        <line x1="${width * 0.12}" y1="${height * 0.18}" x2="${width * 0.52}" y2="${height * 0.36}" stroke="#E0E7FF" stroke-width="${minD * 0.005}" stroke-linecap="round" opacity="0.85"/>
        <line x1="${width * 0.25}" y1="${height * 0.10}" x2="${width * 0.48}" y2="${height * 0.21}" stroke="${preset.accentB}" stroke-width="${minD * 0.003}" stroke-linecap="round" opacity="0.7"/>
        <path d="M0 ${height * 0.68} Q${width * 0.25} ${height * 0.58} ${width * 0.5} ${height * 0.66} T${width} ${height * 0.62} L${width} ${height} L0 ${height} Z" fill="#17143A" opacity="0.9"/>
        <path d="M0 ${height * 0.76} Q${width * 0.3} ${height * 0.70} ${width * 0.6} ${height * 0.77} T${width} ${height * 0.73} L${width} ${height} L0 ${height} Z" fill="#0B0A1F"/>
        <circle cx="${width * 0.18}" cy="${height * 0.32}" r="${minD * 0.006}" fill="#FFFFFF" opacity="0.9"/>
        <circle cx="${width * 0.42}" cy="${height * 0.16}" r="${minD * 0.005}" fill="#FFFFFF" opacity="0.75"/>
        <circle cx="${width * 0.84}" cy="${height * 0.42}" r="${minD * 0.006}" fill="#A5B4FC" opacity="0.8"/>`;
      break;
    case 'gaming-grid':
      artwork = `
        <ellipse cx="${cx}" cy="${height * 0.52}" rx="${width * 0.35}" ry="${height * 0.16}" fill="${preset.accentA}" opacity="0.22" filter="url(#blur)"/>
        <polygon points="${cx},${height * 0.22} ${width * 0.78},${height * 0.50} ${cx},${height * 0.78} ${width * 0.22},${height * 0.50}" fill="none" stroke="url(#acc)" stroke-width="${minD * 0.012}" opacity="0.85"/>
        <polygon points="${cx},${height * 0.30} ${width * 0.70},${height * 0.50} ${cx},${height * 0.70} ${width * 0.30},${height * 0.50}" fill="#0F172A" fill-opacity="0.55" stroke="${preset.accentB}" stroke-width="${minD * 0.004}" opacity="0.8"/>
        <polygon points="${cx},${height * 0.38} ${width * 0.62},${height * 0.50} ${cx},${height * 0.62} ${width * 0.38},${height * 0.50}" fill="url(#acc)" opacity="0.45"/>
        ${Array.from({length: 7}, (_, i) => {
          const y = height * (0.64 + i * 0.055);
          return `<line x1="0" y1="${y}" x2="${width}" y2="${y}" stroke="${preset.accentB}" stroke-opacity="${(i + 1) * 0.07}" stroke-width="${minD * 0.002}"/>`;
        }).join('')}`;
      break;
    case 'aesthetic-dusk':
      artwork = `
        <circle cx="${cx}" cy="${height * 0.42}" r="${minD * 0.30}" fill="url(#acc)" opacity="0.55" filter="url(#blur)"/>
        <circle cx="${cx}" cy="${height * 0.42}" r="${minD * 0.20}" fill="url(#orb)" opacity="0.92"/>
        <rect x="0" y="${height * 0.60}" width="${width}" height="${height * 0.40}" fill="#090714" opacity="0.85"/>
        ${Array.from({length: 12}, (_, i) => {
          const y = height * (0.63 + i * 0.028);
          const w = width * (0.48 - i * 0.025);
          return `<rect x="${cx - w / 2}" y="${y}" width="${w}" height="${minD * 0.004}" rx="4" fill="${preset.accentA}" opacity="${Math.max(0.08, 0.55 - i * 0.04)}"/>`;
        }).join('')}`;
      break;
    case 'tech-circuit':
      artwork = `
        <defs><pattern id="grid" width="${minD * 0.08}" height="${minD * 0.08}" patternUnits="userSpaceOnUse"><path d="M ${minD * 0.08} 0 L 0 0 0 ${minD * 0.08}" fill="none" stroke="${preset.accentA}" stroke-opacity="0.16" stroke-width="1"/></pattern></defs>
        <rect width="${width}" height="${height}" fill="url(#grid)"/>
        <rect x="${cx - minD * 0.24}" y="${cy - minD * 0.24}" width="${minD * 0.48}" height="${minD * 0.48}" rx="${minD * 0.06}" fill="#0B1120" stroke="url(#acc)" stroke-width="${minD * 0.012}"/>
        <rect x="${cx - minD * 0.14}" y="${cy - minD * 0.14}" width="${minD * 0.28}" height="${minD * 0.28}" rx="${minD * 0.04}" fill="url(#acc)" opacity="0.22"/>
        <circle cx="${cx}" cy="${cy}" r="${minD * 0.06}" fill="${preset.accentA}" opacity="0.85"/>
        <path d="M0 ${cy} H${cx - minD * 0.24} M${cx + minD * 0.24} ${cy} H${width} M${cx} 0 V${cy - minD * 0.24} M${cx} ${cy + minD * 0.24} V${height}" stroke="${preset.accentB}" stroke-width="${minD * 0.005}" stroke-opacity="0.65"/>`;
      break;
    case 'animal-silhouette':
      artwork = `
        <circle cx="${cx}" cy="${height * 0.34}" r="${minD * 0.28}" fill="${preset.accentA}" opacity="0.22" filter="url(#blur)"/>
        <circle cx="${cx}" cy="${height * 0.34}" r="${minD * 0.18}" fill="#E2E8F0" opacity="0.9"/>
        <path d="M0 ${height * 0.72} L${width * 0.22} ${height * 0.54} L${width * 0.40} ${height * 0.64} L${width * 0.62} ${height * 0.48} L${width * 0.85} ${height * 0.62} L${width} ${height * 0.56} L${width} ${height} L0 ${height} Z" fill="#0B0D18"/>
        <path d="M${cx - minD * 0.09} ${height * 0.64} L${cx - minD * 0.04} ${height * 0.51} L${cx - minD * 0.01} ${height * 0.46} L${cx + minD * 0.02} ${height * 0.51} L${cx + minD * 0.06} ${height * 0.46} L${cx + minD * 0.09} ${height * 0.64} Z" fill="#05060B"/>
        <path d="M${cx + minD * 0.02} ${height * 0.48} L${cx + minD * 0.11} ${height * 0.40} M${cx + minD * 0.06} ${height * 0.44} L${cx + minD * 0.08} ${height * 0.37}" stroke="#05060B" stroke-width="${minD * 0.012}" stroke-linecap="round"/>`;
      break;
    case 'football-pitch':
      artwork = `
        <ellipse cx="${width * 0.2}" cy="${height * 0.16}" rx="${minD * 0.35}" ry="${minD * 0.18}" fill="${preset.accentA}" opacity="0.22" filter="url(#blur)"/>
        <ellipse cx="${width * 0.8}" cy="${height * 0.16}" rx="${minD * 0.35}" ry="${minD * 0.18}" fill="${preset.accentB}" opacity="0.22" filter="url(#blur)"/>
        <path d="M${width * 0.12} ${height * 0.86} L${width * 0.34} ${height * 0.52} L${width * 0.66} ${height * 0.52} L${width * 0.88} ${height * 0.86} Z" fill="none" stroke="url(#acc)" stroke-width="${minD * 0.008}" opacity="0.8"/>
        <line x1="${width * 0.23}" y1="${height * 0.69}" x2="${width * 0.77}" y2="${height * 0.69}" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="${minD * 0.004}"/>
        <ellipse cx="${cx}" cy="${height * 0.69}" rx="${minD * 0.14}" ry="${minD * 0.055}" fill="none" stroke="#FFFFFF" stroke-opacity="0.45" stroke-width="${minD * 0.005}"/>
        <circle cx="${cx}" cy="${height * 0.69}" r="${minD * 0.012}" fill="#FFFFFF" opacity="0.9"/>`;
      break;
    case '3d-monoliths':
      artwork = `
        <rect x="${cx - minD * 0.28}" y="${height * 0.26}" width="${minD * 0.20}" height="${height * 0.48}" rx="${minD * 0.025}" fill="url(#mono1)" transform="rotate(-12 ${cx} ${cy})" />
        <rect x="${cx - minD * 0.08}" y="${height * 0.18}" width="${minD * 0.22}" height="${height * 0.56}" rx="${minD * 0.03}" fill="url(#mono2)" stroke="${preset.accentA}" stroke-opacity="0.45" stroke-width="${minD * 0.005}" transform="rotate(6 ${cx} ${cy})"/>
        <rect x="${cx + minD * 0.10}" y="${height * 0.34}" width="${minD * 0.18}" height="${height * 0.40}" rx="${minD * 0.02}" fill="url(#acc)" opacity="0.82" transform="rotate(-6 ${cx} ${cy})"/>`;
      break;
    case 'dark-topography':
      artwork = Array.from({length: 11}, (_, i) => {
        const y = height * (0.14 + i * 0.072);
        const amp = minD * (0.04 + (i % 3) * 0.02);
        return `<path d="M -20 ${y} C ${width * 0.25} ${y - amp}, ${width * 0.55} ${y + amp * 1.4}, ${width + 20} ${y - amp * 0.4}" fill="none" stroke="${i % 2 === 0 ? preset.accentA : preset.accentB}" stroke-opacity="${0.22 + (i / 18)}" stroke-width="${minD * 0.0035}"/>`;
      }).join('');
      break;
    case 'minimal-sun':
      artwork = `
        <circle cx="${cx}" cy="${height * 0.42}" r="${minD * 0.22}" fill="url(#orb)"/>
        <line x1="${width * 0.16}" y1="${height * 0.64}" x2="${width * 0.84}" y2="${height * 0.64}" stroke="#E2E8F0" stroke-opacity="0.3" stroke-width="${minD * 0.003}"/>
        <line x1="${width * 0.26}" y1="${height * 0.70}" x2="${width * 0.74}" y2="${height * 0.70}" stroke="${preset.accentA}" stroke-opacity="0.35" stroke-width="${minD * 0.003}"/>`;
      break;
    case 'abstract-orbits':
      artwork = `
        <ellipse cx="${cx}" cy="${cy}" rx="${minD * 0.36}" ry="${minD * 0.14}" fill="none" stroke="url(#acc)" stroke-width="${minD * 0.01}" transform="rotate(-28 ${cx} ${cy})" opacity="0.85"/>
        <ellipse cx="${cx}" cy="${cy}" rx="${minD * 0.32}" ry="${minD * 0.12}" fill="none" stroke="${preset.accentB}" stroke-width="${minD * 0.006}" transform="rotate(24 ${cx} ${cy})" opacity="0.72"/>
        <ellipse cx="${cx}" cy="${cy}" rx="${minD * 0.26}" ry="${minD * 0.26}" fill="none" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="${minD * 0.003}"/>
        <circle cx="${cx}" cy="${cy}" r="${minD * 0.11}" fill="url(#orb)"/>`;
      break;
    case 'nature-aurora':
      artwork = `
        <path d="M 0 ${height * 0.34} Q ${width * 0.3} ${height * 0.14} ${width * 0.62} ${height * 0.32} T ${width} ${height * 0.22} L ${width} ${height * 0.56} Q ${width * 0.6} ${height * 0.42} ${width * 0.25} ${height * 0.54} L 0 ${height * 0.46} Z" fill="url(#acc)" opacity="0.34" filter="url(#blur)"/>
        <path d="M 0 ${height * 0.40} Q ${width * 0.35} ${height * 0.24} ${width * 0.68} ${height * 0.38} T ${width} ${height * 0.30}" fill="none" stroke="${preset.accentA}" stroke-width="${minD * 0.014}" opacity="0.75" filter="url(#blur)"/>
        <path d="M 0 ${height * 0.72} L ${width * 0.28} ${height * 0.56} L ${width * 0.56} ${height * 0.68} L ${width * 0.80} ${height * 0.54} L ${width} ${height * 0.66} L ${width} ${height} L 0 ${height} Z" fill="#060A14"/>`;
      break;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${preset.bgA}"/>
        <stop offset="100%" stop-color="${preset.bgB}"/>
      </linearGradient>
      <linearGradient id="acc" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${preset.accentA}"/>
        <stop offset="100%" stop-color="${preset.accentB}"/>
      </linearGradient>
      <radialGradient id="orb" cx="40%" cy="35%" r="65%">
        <stop offset="0%" stop-color="#F8FAFC"/>
        <stop offset="42%" stop-color="${preset.accentA}"/>
        <stop offset="100%" stop-color="${preset.bgB}"/>
      </radialGradient>
      <linearGradient id="mono1" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#27293D"/>
        <stop offset="100%" stop-color="#0E0F17"/>
      </linearGradient>
      <linearGradient id="mono2" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#3B3E5C"/>
        <stop offset="100%" stop-color="#131522"/>
      </linearGradient>
      <filter id="blur" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="${Math.round(minD * 0.045)}"/>
      </filter>
    </defs>
    <rect width="${width}" height="${height}" fill="url(#bg)"/>
    ${artwork}
  </svg>`;
}

export function getProceduralArtworkUrl(presetId: string, width = 900, height = 1200): string {
  const preset = PRESETS[presetId] ?? PRESETS['abstract-orbits'];
  const svg = buildSvgMarkup(preset, width, height);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Renders any procedural SVG wallpaper to a genuine full-resolution PNG blob
 * for real high-resolution file downloads.
 */
export async function downloadWallpaperAsset(
  url: string,
  title: string,
  width: number,
  height: number,
  isProcedural?: boolean,
): Promise<void> {
  const safeName = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'pixora-wallpaper';

  if (!isProcedural && !url.startsWith('data:image/svg+xml')) {
    const response = await fetch(url);
    const blob = await response.blob();
    const ext = blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg';
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = `${safeName}-${width}x${height}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
    return;
  }

  const targetW = Math.min(2560, Math.max(1080, width));
  const targetH = Math.min(2560, Math.max(1080, height));
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Could not render wallpaper image.'));
    img.src = url;
  });

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png', 0.96));
  if (!blob) throw new Error('PNG encoding failed.');

  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objUrl;
  a.download = `${safeName}-${targetW}x${targetH}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
}
