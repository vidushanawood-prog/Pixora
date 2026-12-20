// server.ts
import express2 from "express";
import path2 from "path";
import fs2 from "fs";
import { fileURLToPath } from "url";

// server/app.ts
import express from "express";
import dotenv from "dotenv";
import net from "node:net";
import { GoogleGenAI } from "@google/genai";

// src/utils/wallpaperLogic.ts
var MAX_UPLOAD_SIZE_BYTES = 15 * 1024 * 1024;

// src/utils/discoveryLogic.ts
var CATEGORY_QUERY_MAP = {
  Cars: "sports car night photography",
  Motorcycles: "motorcycle highway sunset",
  Nature: "mountain lake landscape",
  Anime: "japan twilight sky lanterns",
  Gaming: "cyberpunk neon city street",
  AMOLED: "dark eclipse night minimal",
  Abstract: "abstract fluid geometric art",
  Aesthetic: "pastel architecture minimal shadows",
  Technology: "circuit board server microchip",
  Space: "nebula galaxy deep space",
  Animals: "wildlife snow leopard eagle",
  Architecture: "modern brutalist glass architecture",
  Football: "football stadium night lights",
  "3D": "3d geometric sculpture glass render",
  "Dark Wallpapers": "moody dark forest fog night",
  "Minimal Wallpapers": "minimal desert sand dune horizon",
  Fantasy: "fantasy castle misty mountains"
};
function mapQueryForCategory(category, fallback = "landscape photography") {
  if (!category || category === "All") return fallback;
  return CATEGORY_QUERY_MAP[category] ?? `${category.toLowerCase()} wallpaper`;
}
function inferCategoryFromQuery(query, defaultCategory = "Nature") {
  const q = query.toLowerCase();
  if (/(nebula|galaxy|space|planet|moon|mars|nasa|star|astronaut|cosmos|eclipse|aurora)/.test(q)) return "Space";
  if (/(car|supercar|hypercar|porsche|ferrari|bmw|lamborghini|automotive)/.test(q)) return "Cars";
  if (/(motorcycle|motorbike|ducati|yamaha|bike)/.test(q)) return "Motorcycles";
  if (/(fantasy|dragon|castle|myth|medieval|wizard|magic|kingdom)/.test(q)) return "Fantasy";
  if (/(anime|manga|lantern|tokyo|kyoto|sakura)/.test(q)) return "Anime";
  if (/(gaming|game|cyberpunk|arcade|neon|synthwave)/.test(q)) return "Gaming";
  if (/(amoled|oled|black background|void)/.test(q)) return "AMOLED";
  if (/(football|soccer|stadium|pitch)/.test(q)) return "Football";
  if (/(architecture|building|skyscraper|bridge|brutalist|interior)/.test(q)) return "Architecture";
  if (/(animal|wildlife|lion|tiger|wolf|bird|eagle|ocean life|whale|cat|dog)/.test(q)) return "Animals";
  if (/(tech|technology|circuit|microchip|robot|computer|server|code)/.test(q)) return "Technology";
  if (/(abstract|fractal|texture|gradient|wave|geometric)/.test(q)) return "Abstract";
  if (/(minimal|minimalist|horizon|dune|calm|zen)/.test(q)) return "Minimal Wallpapers";
  if (/(dark|night|shadow|fog|storm|moody)/.test(q)) return "Dark Wallpapers";
  if (/(3d|render|sculpture|cgi)/.test(q)) return "3D";
  if (/(aesthetic|pastel|vintage|film)/.test(q)) return "Aesthetic";
  if (/(nature|mountain|forest|lake|ocean|waterfall|sunset|desert|landscape)/.test(q)) return "Nature";
  return defaultCategory;
}
function stripHtmlTags(input) {
  return input.replace(/<[^>]*>/g, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/\s+/g, " ").trim();
}
function sanitizeExternalUrl(raw) {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
    return parsed.toString();
  } catch {
    return "";
  }
}
function isWallpaperCompatible(width, height) {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return false;
  if (width < 600 || height < 400) return false;
  const maxDim = Math.max(width, height);
  if (maxDim < 800) return false;
  const ratio = width / height;
  if (ratio < 0.38 || ratio > 2.6) return false;
  return true;
}
function computeSourceDedupKey(provider, externalId) {
  return `${provider}:${externalId.trim().toLowerCase()}`;
}
function computeMetadataFingerprint(title, creator, width, height) {
  const normTitle = title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 48);
  const normCreator = creator.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 24);
  return `${normTitle}|${normCreator}|${Math.round(width / 20)}x${Math.round(height / 20)}`;
}
function classifyLicense(input) {
  const rawName = (input.licenseName ?? "").trim();
  const rawUrl = sanitizeExternalUrl(input.licenseUrl);
  const terms = (input.usageTerms ?? "").trim();
  const combined = `${rawName} ${rawUrl} ${terms}`.toLowerCase();
  const safeCreator = input.creator.trim() || "Unknown Creator";
  const titleLabel = input.title ? `"${input.title}"` : "Image";
  if (input.provider === "unsplash") {
    return {
      licenseName: "Unsplash License",
      licenseUrl: "https://unsplash.com/license",
      attributionText: `Photo by ${safeCreator} on Unsplash`,
      attributionRequired: true,
      allowsRedistribution: false,
      // Official API: hotlink remote CDN, do not bulk re-host
      allowsCommercialUse: true,
      shareAlike: false,
      storeInFirebaseStorage: false,
      verificationStatus: "approved"
    };
  }
  if (input.provider === "pexels") {
    return {
      licenseName: "Pexels License",
      licenseUrl: "https://www.pexels.com/license/",
      attributionText: `Photo by ${safeCreator} on Pexels`,
      attributionRequired: true,
      allowsRedistribution: false,
      // Official API: remote link, do not bulk re-host
      allowsCommercialUse: true,
      shareAlike: false,
      storeInFirebaseStorage: false,
      verificationStatus: "approved"
    };
  }
  if (input.provider === "nasa") {
    const mentionsThirdParty = /third[- ]party|copyrighted by|all rights reserved|not in the public domain|permission required/.test(combined);
    if (mentionsThirdParty) {
      return {
        licenseName: "NASA (Third-Party Notice)",
        licenseUrl: "https://www.nasa.gov/nasa-brand-center/images-and-media/",
        attributionText: `${titleLabel} \u2014 Credit: ${safeCreator} / NASA (verify third-party rights)`,
        attributionRequired: true,
        allowsRedistribution: false,
        allowsCommercialUse: false,
        shareAlike: false,
        storeInFirebaseStorage: false,
        verificationStatus: "pending_verification",
        exclusionReason: "Description mentions possible third-party copyright restrictions."
      };
    }
    return {
      licenseName: "NASA Public Domain",
      licenseUrl: "https://www.nasa.gov/nasa-brand-center/images-and-media/",
      attributionText: `Credit: ${safeCreator} / NASA`,
      attributionRequired: true,
      allowsRedistribution: true,
      allowsCommercialUse: true,
      shareAlike: false,
      storeInFirebaseStorage: true,
      verificationStatus: "approved"
    };
  }
  if (/(all rights reserved|fair use|copyrighted|non-free|no redistribution|editorial only)/.test(combined)) {
    return {
      licenseName: rawName || "Restricted / All Rights Reserved",
      licenseUrl: rawUrl,
      attributionText: `${titleLabel} by ${safeCreator} (rights restricted)`,
      attributionRequired: true,
      allowsRedistribution: false,
      allowsCommercialUse: false,
      shareAlike: false,
      storeInFirebaseStorage: false,
      verificationStatus: "excluded",
      exclusionReason: "License prohibits redistribution or declares All Rights Reserved."
    };
  }
  if (/(^|\b)(cc0|cc-0|publicdomain\/zero|publicdomain\/mark|pdm|public domain|pd-us|pd-old|pd-self)(\b|$)/.test(combined) || /publicdomain/.test(rawUrl.toLowerCase())) {
    const isZero = /cc0|cc-0|zero/.test(combined);
    return {
      licenseName: isZero ? "CC0 1.0" : "Public Domain",
      licenseUrl: rawUrl || (isZero ? "https://creativecommons.org/publicdomain/zero/1.0/" : "https://creativecommons.org/publicdomain/mark/1.0/"),
      attributionText: `${titleLabel} by ${safeCreator} (${isZero ? "CC0" : "Public Domain"})`,
      attributionRequired: false,
      allowsRedistribution: true,
      allowsCommercialUse: true,
      shareAlike: false,
      storeInFirebaseStorage: true,
      verificationStatus: "approved"
    };
  }
  if (/by-nc|by-nd|noncommercial|noderivs|licenses\/by-nc|licenses\/by-nd/.test(combined)) {
    const isNc = /by-nc|noncommercial/.test(combined);
    const isNd = /by-nd|noderivs/.test(combined);
    const label = rawName || `CC BY${isNc ? "-NC" : ""}${isNd ? "-ND" : ""}`;
    return {
      licenseName: label.toUpperCase().replace(/\s+/g, " "),
      licenseUrl: rawUrl,
      attributionText: `${titleLabel} by ${safeCreator} (${label})`,
      attributionRequired: true,
      allowsRedistribution: false,
      allowsCommercialUse: !isNc,
      shareAlike: /sa|sharealike/.test(combined),
      storeInFirebaseStorage: false,
      verificationStatus: "pending_verification",
      exclusionReason: `Contains ${isNc ? "Non-Commercial (NC)" : ""}${isNc && isNd ? " and " : ""}${isNd ? "No-Derivatives (ND)" : ""} restrictions.`
    };
  }
  if (/(cc[\s-]?by|licenses\/by|creative commons attribution)/.test(combined)) {
    const shareAlike = /by-sa|sharealike|share-alike/.test(combined);
    const versionMatch = combined.match(/(\d\.\d)/);
    const version = versionMatch ? ` ${versionMatch[1]}` : "";
    const displayName = rawName && /^cc/i.test(rawName) ? rawName : `CC BY${shareAlike ? "-SA" : ""}${version}`;
    return {
      licenseName: displayName,
      licenseUrl: rawUrl || `https://creativecommons.org/licenses/by${shareAlike ? "-sa" : ""}/${version.trim() || "4.0"}/`,
      attributionText: `${titleLabel} by ${safeCreator} \u2014 ${displayName}`,
      attributionRequired: input.attributionRequiredFlag !== false,
      allowsRedistribution: true,
      allowsCommercialUse: true,
      shareAlike,
      storeInFirebaseStorage: true,
      verificationStatus: "approved"
    };
  }
  return {
    licenseName: rawName || "Unknown License",
    licenseUrl: rawUrl,
    attributionText: `${titleLabel} by ${safeCreator} (license unverified)`,
    attributionRequired: true,
    allowsRedistribution: false,
    allowsCommercialUse: false,
    shareAlike: false,
    storeInFirebaseStorage: false,
    verificationStatus: "excluded",
    exclusionReason: "Missing verifiable open license declaration."
  };
}

// server/discovery/providers.ts
import crypto from "node:crypto";
var PIXORA_USER_AGENT = "PIXORA-DiscoveryEngine/1.0 (https://pixora.app; legal-api-discovery)";
var PROVIDER_DEFINITIONS = [
  {
    id: "wikimedia",
    name: "Wikimedia Commons",
    description: "Open educational media repository with structured license extmetadata.",
    apiEndpoint: "https://commons.wikimedia.org/w/api.php",
    requiresApiKey: false,
    legalSummary: "Verifies CC0, Public Domain, CC BY, and CC BY-SA via extmetadata. Excludes non-free or unknown files.",
    supportsHotlinking: true,
    allowsLocalStorageCache: true
  },
  {
    id: "openverse",
    name: "Openverse",
    description: "Public Creative Commons & Public Domain image index (StockSnap, Flickr, WordPress, Rawpixel).",
    apiEndpoint: "https://api.openverse.org/v1/images/",
    requiresApiKey: false,
    envVarName: "OPENVERSE_CLIENT_ID",
    legalSummary: "Queries explicitly open-licensed photography (CC0, PDM, BY, BY-SA) and preserves attribution strings.",
    supportsHotlinking: true,
    allowsLocalStorageCache: true
  },
  {
    id: "nasa",
    name: "NASA Image & Video Library",
    description: "Official NASA space exploration, astronomy, nebula, and Earth observation archive.",
    apiEndpoint: "https://images-api.nasa.gov/search",
    requiresApiKey: false,
    envVarName: "NASA_API_KEY",
    legalSummary: "US government public-domain media guidelines with NASA credit. Flags third-party copyright mentions for review.",
    supportsHotlinking: true,
    allowsLocalStorageCache: true
  },
  {
    id: "internet-archive",
    name: "Internet Archive",
    description: "Digital library queried strictly where explicit open reuse licenseurl metadata exists.",
    apiEndpoint: "https://archive.org/advancedsearch.php",
    requiresApiKey: false,
    legalSummary: "Only fetches records declaring Creative Commons or Public Domain licenseurl. Flags NC/ND for manual review.",
    supportsHotlinking: true,
    allowsLocalStorageCache: true
  },
  {
    id: "unsplash",
    name: "Unsplash",
    description: "Official Unsplash search API with remote CDN delivery and photographer attribution.",
    apiEndpoint: "https://api.unsplash.com/search/photos",
    requiresApiKey: true,
    envVarName: "UNSPLASH_ACCESS_KEY",
    legalSummary: "Hotlinks official Unsplash CDN URLs with attribution. Never bulk re-hosts images into Firebase Storage.",
    supportsHotlinking: true,
    allowsLocalStorageCache: false
  },
  {
    id: "pexels",
    name: "Pexels",
    description: "Official Pexels photography API serving crisp desktop and mobile compositions.",
    apiEndpoint: "https://api.pexels.com/v1/search",
    requiresApiKey: true,
    envVarName: "PEXELS_API_KEY",
    legalSummary: "Hotlinks official Pexels CDN URLs with photographer credit. Excludes bulk Firebase re-hosting.",
    supportsHotlinking: true,
    allowsLocalStorageCache: false
  }
];
var ALLOWLISTED_DOWNLOAD_HOSTS = /* @__PURE__ */ new Set([
  "upload.wikimedia.org",
  "thumb.wikimedia.org",
  "images-assets.nasa.gov",
  "archive.org",
  "images.unsplash.com",
  "images.pexels.com",
  "live.staticflickr.com",
  "cdn.stocksnap.io"
]);
function isProviderConfigured(id) {
  if (id === "unsplash") {
    const k = process.env.UNSPLASH_ACCESS_KEY?.trim();
    return Boolean(k && k.length > 5 && !k.startsWith("MY_"));
  }
  if (id === "pexels") {
    const k = process.env.PEXELS_API_KEY?.trim();
    return Boolean(k && k.length > 5 && !k.startsWith("MY_"));
  }
  return true;
}
function makeContentHash(provider, externalId, canonicalUrl) {
  return crypto.createHash("sha256").update(`${computeSourceDedupKey(provider, externalId)}::${canonicalUrl}`).digest("hex").slice(0, 32);
}
function makeRecordId(provider, externalId) {
  const shortHash = crypto.createHash("sha1").update(computeSourceDedupKey(provider, externalId)).digest("hex").slice(0, 14);
  return `${provider}_${shortHash}`;
}
function parseRateLimitHeaders(headers) {
  const rawLimit = headers.get("x-ratelimit-limit") ?? headers.get("x-ratelimit-req-limit");
  const rawRemaining = headers.get("x-ratelimit-remaining") ?? headers.get("x-ratelimit-req-remaining");
  const rawReset = headers.get("x-ratelimit-reset") ?? headers.get("retry-after");
  const limit = rawLimit && /^\d+$/.test(rawLimit) ? Number(rawLimit) : null;
  const remaining = rawRemaining && /^\d+$/.test(rawRemaining) ? Number(rawRemaining) : null;
  let resetAt = null;
  if (rawReset && /^\d+$/.test(rawReset)) {
    const num = Number(rawReset);
    resetAt = num > 16e8 ? new Date(num * 1e3).toISOString() : new Date(Date.now() + num * 1e3).toISOString();
  }
  return { limit, remaining, resetAt };
}
async function fetchJsonWithRetry(url, headers = {}, timeoutMs = 1e4) {
  let attempts = 0;
  let lastError = null;
  while (attempts < 2) {
    attempts += 1;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "User-Agent": PIXORA_USER_AGENT,
          ...headers
        },
        signal: controller.signal
      });
      const rateLimit = parseRateLimitHeaders(response.headers);
      if (response.status === 429 || response.status >= 500 && response.status <= 504) {
        if (attempts < 2) {
          const retryAfter = Number(response.headers.get("retry-after") || "1");
          const waitMs = Math.min(2500, Math.max(600, (Number.isFinite(retryAfter) ? retryAfter : 1) * 1e3));
          await new Promise((r) => setTimeout(r, waitMs));
          continue;
        }
        throw new Error(`HTTP ${response.status} (${response.statusText || "rate limit/server error"})`);
      }
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`.trim());
      }
      const data = await response.json();
      return { data, rateLimit, attempts };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (attempts >= 2) break;
      await new Promise((r) => setTimeout(r, 400));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError ?? new Error("Provider request failed");
}
async function fetchWikimedia(params) {
  const safePage = Math.max(1, Math.min(25, params.page));
  const safeLimit = Math.max(4, Math.min(24, params.perPage));
  const offset = (safePage - 1) * safeLimit;
  const searchQuery = `${params.query} filetype:bitmap`.trim();
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.searchParams.set("action", "query");
  url.searchParams.set("format", "json");
  url.searchParams.set("origin", "*");
  url.searchParams.set("generator", "search");
  url.searchParams.set("gsrnamespace", "6");
  url.searchParams.set("gsrsearch", searchQuery);
  url.searchParams.set("gsrlimit", String(safeLimit));
  url.searchParams.set("gsroffset", String(offset));
  url.searchParams.set("prop", "imageinfo");
  url.searchParams.set("iiprop", "url|size|mime|extmetadata");
  url.searchParams.set("iiurlwidth", "960");
  const { data, rateLimit, attempts } = await fetchJsonWithRetry(url.toString());
  const payload = data;
  const pages = Object.values(payload.query?.pages ?? {});
  const category = params.category && params.category !== "All" ? params.category : inferCategoryFromQuery(params.query);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const records = [];
  for (const page of pages) {
    const info = page.imageinfo?.[0];
    if (!info) continue;
    const mime = (info.mime ?? "").toLowerCase();
    if (!["image/jpeg", "image/png", "image/webp"].includes(mime)) continue;
    const width = Number(info.width ?? 0);
    const height = Number(info.height ?? 0);
    if (!isWallpaperCompatible(width, height)) continue;
    const thumbUrl = sanitizeExternalUrl(info.thumburl);
    const rawOrigUrl = sanitizeExternalUrl(info.url);
    if (!thumbUrl && (width > 4e3 || height > 4e3)) continue;
    const previewUrl = thumbUrl || rawOrigUrl;
    const origUrl = rawOrigUrl || thumbUrl;
    const sourceUrl = sanitizeExternalUrl(info.descriptionurl || `https://commons.wikimedia.org/?curid=${page.pageid}`);
    if (!previewUrl || !sourceUrl) continue;
    const ext = info.extmetadata ?? {};
    const cleanTitle = stripHtmlTags(page.title.replace(/^File:/i, "").replace(/\.[a-z0-9]+$/i, "")).slice(0, 100);
    const creator = stripHtmlTags(ext.Artist?.value || ext.Credit?.value || "Wikimedia Commons Contributor").slice(0, 80);
    const description = stripHtmlTags(ext.ImageDescription?.value || "").slice(0, 400);
    const rawLicenseName = stripHtmlTags(ext.LicenseShortName?.value || "");
    const rawLicenseUrl = sanitizeExternalUrl(ext.LicenseUrl?.value || "");
    const usageTerms = stripHtmlTags(ext.UsageTerms?.value || "");
    const attributionRequiredFlag = (ext.AttributionRequired?.value ?? "").toLowerCase() === "true";
    const license = classifyLicense({
      provider: "wikimedia",
      licenseName: rawLicenseName,
      licenseUrl: rawLicenseUrl,
      usageTerms,
      attributionRequiredFlag,
      creator,
      sourceUrl,
      title: cleanTitle
    });
    if (params.licenseMode === "open" && license.verificationStatus === "excluded") {
      continue;
    }
    const categoriesRaw = stripHtmlTags(ext.Categories?.value || "");
    const tags = [
      ...new Set(
        [
          category.toLowerCase(),
          "wikimedia",
          ...params.query.toLowerCase().split(/\s+/).filter((t) => t.length >= 3),
          ...categoriesRaw.split("|").slice(0, 3).map((t) => t.trim().toLowerCase().replace(/[^a-z0-9\s-]/g, "").slice(0, 22)).filter((t) => t.length >= 3)
        ].slice(0, 8)
      )
    ];
    const externalId = String(page.pageid);
    records.push({
      id: makeRecordId("wikimedia", externalId),
      title: cleanTitle || "Untitled Wikimedia Image",
      description,
      creator,
      creatorHandle: "wikimedia",
      sourceProvider: "wikimedia",
      sourceExternalId: externalId,
      sourceUrl,
      previewUrl,
      downloadUrl: license.allowsRedistribution ? origUrl : null,
      licenseName: license.licenseName,
      licenseUrl: license.licenseUrl,
      attributionText: license.attributionText,
      attributionRequired: license.attributionRequired,
      allowsRedistribution: license.allowsRedistribution,
      allowsCommercialUse: license.allowsCommercialUse,
      shareAlike: license.shareAlike,
      storeInFirebaseStorage: license.storeInFirebaseStorage,
      width,
      height,
      tags,
      category,
      contentHash: makeContentHash("wikimedia", externalId, origUrl || previewUrl),
      importedAt: now,
      verificationStatus: license.verificationStatus,
      exclusionReason: license.exclusionReason
    });
  }
  return {
    provider: "wikimedia",
    configured: true,
    records,
    rateLimit,
    requestsMade: attempts,
    hasMore: Boolean(payload.continue),
    error: null
  };
}
var cachedOpenverseToken = null;
async function getOpenverseAuthHeaders() {
  const clientId = process.env.OPENVERSE_CLIENT_ID?.trim();
  const clientSecret = process.env.OPENVERSE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret || clientId.startsWith("MY_")) return {};
  if (cachedOpenverseToken && cachedOpenverseToken.expiresAt > Date.now() + 6e4) {
    return { Authorization: `Bearer ${cachedOpenverseToken.token}` };
  }
  try {
    const body = new URLSearchParams({
      grant_type: "client_credentials",
      client_id: clientId,
      client_secret: clientSecret
    });
    const res = await fetch("https://api.openverse.org/v1/auth_tokens/token/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": PIXORA_USER_AGENT },
      body: body.toString()
    });
    if (!res.ok) return {};
    const json = await res.json();
    if (json.access_token) {
      cachedOpenverseToken = {
        token: json.access_token,
        expiresAt: Date.now() + Number(json.expires_in ?? 3600) * 1e3
      };
      return { Authorization: `Bearer ${json.access_token}` };
    }
  } catch {
    return {};
  }
  return {};
}
async function fetchOpenverse(params) {
  const safePage = Math.max(1, Math.min(20, params.page));
  const safeLimit = Math.max(4, Math.min(20, params.perPage));
  const url = new URL("https://api.openverse.org/v1/images/");
  url.searchParams.set("q", params.query);
  url.searchParams.set("page", String(safePage));
  url.searchParams.set("page_size", String(safeLimit));
  url.searchParams.set("size", "large");
  url.searchParams.set("source", "stocksnap,flickr,wordpress,rawpixel");
  url.searchParams.set("license", params.licenseMode === "all" ? "cc0,pdm,by,by-sa,by-nc,by-nd" : "cc0,pdm,by,by-sa");
  url.searchParams.set("mature", "false");
  const authHeaders = await getOpenverseAuthHeaders();
  const { data, rateLimit, attempts } = await fetchJsonWithRetry(url.toString(), authHeaders);
  const payload = data;
  const category = params.category && params.category !== "All" ? params.category : inferCategoryFromQuery(params.query);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const records = [];
  for (const item of payload.results ?? []) {
    const width = Number(item.width ?? 0);
    const height = Number(item.height ?? 0);
    if (!isWallpaperCompatible(width, height)) continue;
    const origUrl = sanitizeExternalUrl(item.url);
    const thumbUrl = sanitizeExternalUrl(item.thumbnail);
    const previewUrl = origUrl || thumbUrl;
    const sourceUrl = sanitizeExternalUrl(item.foreign_landing_url || origUrl || thumbUrl);
    if (!previewUrl || !sourceUrl) continue;
    const cleanTitle = stripHtmlTags(
      (item.title || "Untitled Openverse Image").replace(/^File:/i, "").replace(/\.(jpe?g|png|webp|gif|tiff?)$/i, "")
    ).slice(0, 100);
    const creator = stripHtmlTags(item.creator || item.source || "Openverse Creator").slice(0, 80);
    const licenseShort = [item.license?.toUpperCase(), item.license_version].filter(Boolean).join(" ");
    const license = classifyLicense({
      provider: "openverse",
      licenseName: licenseShort || item.license || "",
      licenseUrl: sanitizeExternalUrl(item.license_url),
      creator,
      sourceUrl,
      title: cleanTitle
    });
    const tags = [
      ...new Set(
        [
          category.toLowerCase(),
          "openverse",
          ...(item.tags ?? []).map((t) => (t.name ?? "").toLowerCase().trim()).filter((t) => t.length >= 2).slice(0, 6)
        ].slice(0, 8)
      )
    ];
    records.push({
      id: makeRecordId("openverse", item.id),
      title: cleanTitle,
      description: `Open-licensed image indexed via Openverse${item.source ? ` (${item.source})` : ""}.`,
      creator,
      creatorHandle: (item.source || "openverse").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 30) || "openverse",
      sourceProvider: "openverse",
      sourceExternalId: item.id,
      sourceUrl,
      previewUrl,
      downloadUrl: license.allowsRedistribution ? origUrl || previewUrl : null,
      licenseName: license.licenseName,
      licenseUrl: license.licenseUrl,
      attributionText: stripHtmlTags(item.attribution || "") || license.attributionText,
      attributionRequired: license.attributionRequired,
      allowsRedistribution: license.allowsRedistribution,
      allowsCommercialUse: license.allowsCommercialUse,
      shareAlike: license.shareAlike,
      storeInFirebaseStorage: license.storeInFirebaseStorage,
      width,
      height,
      tags,
      category,
      contentHash: makeContentHash("openverse", item.id, origUrl || previewUrl),
      importedAt: now,
      verificationStatus: license.verificationStatus,
      exclusionReason: license.exclusionReason
    });
  }
  return {
    provider: "openverse",
    configured: true,
    records,
    rateLimit,
    requestsMade: attempts,
    hasMore: safePage < Number(payload.page_count ?? safePage),
    error: null
  };
}
async function fetchNasa(params) {
  const safePage = Math.max(1, Math.min(25, params.page));
  const safeLimit = Math.max(4, Math.min(24, params.perPage));
  const url = new URL("https://images-api.nasa.gov/search");
  url.searchParams.set("q", params.query);
  url.searchParams.set("media_type", "image");
  url.searchParams.set("page", String(safePage));
  url.searchParams.set("page_size", String(safeLimit));
  const { data, rateLimit, attempts } = await fetchJsonWithRetry(url.toString());
  const payload = data;
  const items = payload.collection?.items ?? [];
  const totalHits = Number(payload.collection?.metadata?.total_hits ?? 0);
  const category = params.category && params.category !== "All" ? params.category : inferCategoryFromQuery(params.query, "Space");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const records = [];
  for (const item of items) {
    const meta = item.data?.[0];
    const nasaId = meta?.nasa_id?.trim();
    if (!nasaId) continue;
    const previewLink = item.links?.find((l) => l.rel === "preview" && l.href)?.href;
    const canonicalLink = item.links?.find((l) => l.rel === "canonical" && l.href)?.href;
    const previewUrl = sanitizeExternalUrl(previewLink);
    if (!previewUrl) continue;
    const origUrl = previewUrl;
    const sourceUrl = sanitizeExternalUrl(canonicalLink) || `https://images.nasa.gov/details/${encodeURIComponent(nasaId)}`;
    const cleanTitle = stripHtmlTags(meta?.title || nasaId).slice(0, 100);
    const description = stripHtmlTags(meta?.description || "").slice(0, 420);
    const creator = stripHtmlTags(meta?.photographer || meta?.secondary_creator || meta?.center || "NASA").slice(0, 80);
    const license = classifyLicense({
      provider: "nasa",
      usageTerms: description,
      creator,
      sourceUrl,
      title: cleanTitle
    });
    const tags = [
      ...new Set(
        [
          category.toLowerCase(),
          "nasa",
          ...(meta?.keywords ?? []).map((k) => k.toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim().slice(0, 22)).filter((k) => k.length >= 2).slice(0, 6)
        ].slice(0, 8)
      )
    ];
    records.push({
      id: makeRecordId("nasa", nasaId),
      title: cleanTitle,
      description,
      creator,
      creatorHandle: "nasa",
      sourceProvider: "nasa",
      sourceExternalId: nasaId,
      sourceUrl,
      previewUrl,
      downloadUrl: license.allowsRedistribution ? origUrl : null,
      licenseName: license.licenseName,
      licenseUrl: license.licenseUrl,
      attributionText: license.attributionText,
      attributionRequired: license.attributionRequired,
      allowsRedistribution: license.allowsRedistribution,
      allowsCommercialUse: license.allowsCommercialUse,
      shareAlike: license.shareAlike,
      storeInFirebaseStorage: license.storeInFirebaseStorage,
      width: 1920,
      height: 1280,
      tags,
      category,
      contentHash: makeContentHash("nasa", nasaId, origUrl),
      importedAt: now,
      verificationStatus: license.verificationStatus,
      exclusionReason: license.exclusionReason
    });
  }
  return {
    provider: "nasa",
    configured: true,
    records,
    rateLimit,
    requestsMade: attempts,
    hasMore: safePage * safeLimit < totalHits,
    error: null
  };
}
async function fetchInternetArchive(params) {
  const safePage = Math.max(1, Math.min(20, params.page));
  const safeLimit = Math.max(4, Math.min(20, params.perPage));
  const sanitizedQuery = params.query.replace(/["'()\\]/g, " ").trim();
  if (!sanitizedQuery) {
    return {
      provider: "internet-archive",
      configured: true,
      records: [],
      rateLimit: { limit: null, remaining: null, resetAt: null },
      requestsMade: 0,
      hasMore: false,
      error: null
    };
  }
  const qExpr = `(${sanitizedQuery}) AND mediatype:(image) AND licenseurl:*creativecommons*`;
  const url = new URL("https://archive.org/advancedsearch.php");
  url.searchParams.set("q", qExpr);
  url.searchParams.set("output", "json");
  url.searchParams.set("rows", String(safeLimit));
  url.searchParams.set("page", String(safePage));
  url.searchParams.append("fl[]", "identifier");
  url.searchParams.append("fl[]", "title");
  url.searchParams.append("fl[]", "creator");
  url.searchParams.append("fl[]", "description");
  url.searchParams.append("fl[]", "licenseurl");
  url.searchParams.append("fl[]", "subject");
  const { data, rateLimit, attempts } = await fetchJsonWithRetry(url.toString());
  const payload = data;
  const docs = payload.response?.docs ?? [];
  const totalFound = Number(payload.response?.numFound ?? 0);
  const category = params.category && params.category !== "All" ? params.category : inferCategoryFromQuery(params.query);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const records = [];
  for (const doc of docs) {
    const id = doc.identifier?.trim();
    if (!id) continue;
    const rawLicenseUrl = Array.isArray(doc.licenseurl) ? doc.licenseurl[0] : doc.licenseurl;
    const licenseUrl = sanitizeExternalUrl(rawLicenseUrl);
    if (!licenseUrl) continue;
    const titleRaw = Array.isArray(doc.title) ? doc.title[0] : doc.title;
    const creatorRaw = Array.isArray(doc.creator) ? doc.creator[0] : doc.creator;
    const descRaw = Array.isArray(doc.description) ? doc.description[0] : doc.description;
    const subjects = Array.isArray(doc.subject) ? doc.subject : typeof doc.subject === "string" ? doc.subject.split(/[,;]+/) : [];
    const cleanTitle = stripHtmlTags(titleRaw || id).slice(0, 100);
    const creator = stripHtmlTags(creatorRaw || "Internet Archive Contributor").slice(0, 80);
    const description = stripHtmlTags(descRaw || "").slice(0, 360);
    const sourceUrl = `https://archive.org/details/${encodeURIComponent(id)}`;
    const previewUrl = `https://archive.org/services/img/${encodeURIComponent(id)}`;
    const license = classifyLicense({
      provider: "internet-archive",
      licenseName: "",
      licenseUrl,
      creator,
      sourceUrl,
      title: cleanTitle
    });
    if (params.licenseMode === "open" && license.verificationStatus === "excluded") {
      continue;
    }
    const tags = [
      ...new Set(
        [
          category.toLowerCase(),
          "internet-archive",
          ...subjects.map((s) => stripHtmlTags(s).toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim().slice(0, 22)).filter((s) => s.length >= 2).slice(0, 5)
        ].slice(0, 8)
      )
    ];
    records.push({
      id: makeRecordId("internet-archive", id),
      title: cleanTitle,
      description: description || "Open-licensed archival media from Internet Archive.",
      creator,
      creatorHandle: "archiveorg",
      sourceProvider: "internet-archive",
      sourceExternalId: id,
      sourceUrl,
      previewUrl,
      downloadUrl: license.allowsRedistribution ? previewUrl : null,
      licenseName: license.licenseName,
      licenseUrl: license.licenseUrl,
      attributionText: license.attributionText,
      attributionRequired: license.attributionRequired,
      allowsRedistribution: license.allowsRedistribution,
      allowsCommercialUse: license.allowsCommercialUse,
      shareAlike: license.shareAlike,
      storeInFirebaseStorage: license.storeInFirebaseStorage,
      width: 1440,
      height: 1920,
      tags,
      category,
      contentHash: makeContentHash("internet-archive", id, sourceUrl),
      importedAt: now,
      verificationStatus: license.verificationStatus,
      exclusionReason: license.exclusionReason
    });
  }
  return {
    provider: "internet-archive",
    configured: true,
    records,
    rateLimit,
    requestsMade: attempts,
    hasMore: safePage * safeLimit < totalFound,
    error: null
  };
}
async function fetchUnsplash(params) {
  const apiKey = process.env.UNSPLASH_ACCESS_KEY?.trim();
  if (!apiKey || apiKey.length <= 5 || apiKey.startsWith("MY_")) {
    return {
      provider: "unsplash",
      configured: false,
      records: [],
      rateLimit: { limit: null, remaining: null, resetAt: null },
      requestsMade: 0,
      hasMore: false,
      error: "Server key UNSPLASH_ACCESS_KEY is not configured."
    };
  }
  const safePage = Math.max(1, Math.min(30, params.page));
  const safeLimit = Math.max(4, Math.min(30, params.perPage));
  const url = new URL("https://api.unsplash.com/search/photos");
  url.searchParams.set("query", params.query);
  url.searchParams.set("page", String(safePage));
  url.searchParams.set("per_page", String(safeLimit));
  url.searchParams.set("content_filter", "high");
  const { data, rateLimit, attempts } = await fetchJsonWithRetry(url.toString(), {
    Authorization: `Client-ID ${apiKey}`,
    "Accept-Version": "v1"
  });
  const payload = data;
  const category = params.category && params.category !== "All" ? params.category : inferCategoryFromQuery(params.query);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const records = [];
  for (const photo of payload.results ?? []) {
    if (!isWallpaperCompatible(photo.width, photo.height)) continue;
    const previewUrl = sanitizeExternalUrl(photo.urls?.regular || photo.urls?.small);
    const sourceUrl = sanitizeExternalUrl(photo.links?.html);
    if (!previewUrl || !sourceUrl) continue;
    const creator = stripHtmlTags(photo.user?.name || photo.user?.username || "Unsplash Photographer").slice(0, 80);
    const title = stripHtmlTags(photo.alt_description || photo.description || `Unsplash Photo ${photo.id}`).slice(0, 100);
    const license = classifyLicense({
      provider: "unsplash",
      creator,
      sourceUrl,
      title
    });
    records.push({
      id: makeRecordId("unsplash", photo.id),
      title: title.charAt(0).toUpperCase() + title.slice(1),
      description: stripHtmlTags(photo.description || photo.alt_description || "Official Unsplash API photography.").slice(0, 360),
      creator,
      creatorHandle: (photo.user?.username || "unsplash").slice(0, 40),
      sourceProvider: "unsplash",
      sourceExternalId: photo.id,
      sourceUrl,
      previewUrl,
      downloadUrl: sanitizeExternalUrl(photo.urls?.full) || previewUrl,
      downloadTrackingUrl: sanitizeExternalUrl(photo.links?.download_location) || void 0,
      licenseName: license.licenseName,
      licenseUrl: license.licenseUrl,
      attributionText: license.attributionText,
      attributionRequired: license.attributionRequired,
      allowsRedistribution: license.allowsRedistribution,
      allowsCommercialUse: license.allowsCommercialUse,
      shareAlike: license.shareAlike,
      storeInFirebaseStorage: license.storeInFirebaseStorage,
      width: photo.width,
      height: photo.height,
      tags: [category.toLowerCase(), "unsplash", ...(photo.tags ?? []).map((t) => t.title ?? "").filter(Boolean)].slice(0, 8),
      category,
      contentHash: makeContentHash("unsplash", photo.id, sourceUrl),
      importedAt: now,
      verificationStatus: license.verificationStatus
    });
  }
  return {
    provider: "unsplash",
    configured: true,
    records,
    rateLimit,
    requestsMade: attempts,
    hasMore: safePage < Number(payload.total_pages ?? safePage),
    error: null
  };
}
async function fetchPexels(params) {
  const apiKey = process.env.PEXELS_API_KEY?.trim();
  if (!apiKey || apiKey.length <= 5 || apiKey.startsWith("MY_")) {
    return {
      provider: "pexels",
      configured: false,
      records: [],
      rateLimit: { limit: null, remaining: null, resetAt: null },
      requestsMade: 0,
      hasMore: false,
      error: "Server key PEXELS_API_KEY is not configured."
    };
  }
  const safePage = Math.max(1, Math.min(30, params.page));
  const safeLimit = Math.max(4, Math.min(30, params.perPage));
  const url = new URL("https://api.pexels.com/v1/search");
  url.searchParams.set("query", params.query);
  url.searchParams.set("page", String(safePage));
  url.searchParams.set("per_page", String(safeLimit));
  const { data, rateLimit, attempts } = await fetchJsonWithRetry(url.toString(), {
    Authorization: apiKey
  });
  const payload = data;
  const category = params.category && params.category !== "All" ? params.category : inferCategoryFromQuery(params.query);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const records = [];
  for (const photo of payload.photos ?? []) {
    if (!isWallpaperCompatible(photo.width, photo.height)) continue;
    const previewUrl = sanitizeExternalUrl(photo.src?.large2x || photo.src?.large || photo.src?.original);
    const sourceUrl = sanitizeExternalUrl(photo.url);
    if (!previewUrl || !sourceUrl) continue;
    const creator = stripHtmlTags(photo.photographer || "Pexels Photographer").slice(0, 80);
    const title = stripHtmlTags(photo.alt || `Pexels Photo ${photo.id}`).slice(0, 100);
    const license = classifyLicense({
      provider: "pexels",
      creator,
      sourceUrl,
      title
    });
    const externalId = String(photo.id);
    records.push({
      id: makeRecordId("pexels", externalId),
      title,
      description: stripHtmlTags(photo.alt || "Official Pexels API photography.").slice(0, 360),
      creator,
      creatorHandle: "pexels",
      sourceProvider: "pexels",
      sourceExternalId: externalId,
      sourceUrl,
      previewUrl,
      downloadUrl: sanitizeExternalUrl(photo.src?.original) || previewUrl,
      licenseName: license.licenseName,
      licenseUrl: license.licenseUrl,
      attributionText: license.attributionText,
      attributionRequired: license.attributionRequired,
      allowsRedistribution: license.allowsRedistribution,
      allowsCommercialUse: license.allowsCommercialUse,
      shareAlike: license.shareAlike,
      storeInFirebaseStorage: license.storeInFirebaseStorage,
      width: photo.width,
      height: photo.height,
      tags: [category.toLowerCase(), "pexels", ...params.query.toLowerCase().split(/\s+/).filter((t) => t.length >= 3)].slice(0, 8),
      category,
      contentHash: makeContentHash("pexels", externalId, sourceUrl),
      importedAt: now,
      verificationStatus: license.verificationStatus
    });
  }
  return {
    provider: "pexels",
    configured: true,
    records,
    rateLimit,
    requestsMade: attempts,
    hasMore: Boolean(payload.next_page),
    error: null
  };
}
async function fetchFromProvider(provider, params) {
  try {
    switch (provider) {
      case "wikimedia":
        return await fetchWikimedia(params);
      case "openverse":
        return await fetchOpenverse(params);
      case "nasa":
        return await fetchNasa(params);
      case "internet-archive":
        return await fetchInternetArchive(params);
      case "unsplash":
        return await fetchUnsplash(params);
      case "pexels":
        return await fetchPexels(params);
    }
  } catch (err) {
    return {
      provider,
      configured: isProviderConfigured(provider),
      records: [],
      rateLimit: { limit: null, remaining: null, resetAt: null },
      requestsMade: 1,
      hasMore: false,
      error: err instanceof Error ? err.message : "Provider request failed."
    };
  }
}

// server/discovery/store.ts
import fs from "node:fs";
import path from "node:path";
var MAX_RECORDS = 5e3;
var MAX_JOBS = 40;
var CACHE_DIR = path.resolve(process.cwd(), "server", "discovery", ".cache");
var CACHE_FILE = path.join(CACHE_DIR, "registry.json");
var DEFAULT_SCHEDULE = {
  enabled: false,
  intervalMinutes: 60,
  categories: ["Space", "Nature", "Architecture", "Fantasy"],
  providers: ["wikimedia", "openverse", "nasa", "internet-archive"],
  lastRunAt: null,
  nextRunAt: null
};
function emptyMetrics() {
  return {
    requestsMade: 0,
    requestsSucceeded: 0,
    requestsFailed: 0,
    duplicatesSkipped: 0,
    rateLimitLimit: null,
    rateLimitRemaining: null,
    rateLimitResetAt: null,
    lastError: null,
    lastRunAt: null
  };
}
var DiscoveryStore = class {
  constructor() {
    this.records = /* @__PURE__ */ new Map();
    this.sourceKeys = /* @__PURE__ */ new Set();
    this.contentHashes = /* @__PURE__ */ new Set();
    this.fingerprints = /* @__PURE__ */ new Set();
    this.jobs = [];
    this.metrics = /* @__PURE__ */ new Map();
    this.schedule = { ...DEFAULT_SCHEDULE };
    this.persistTimer = null;
    for (const def of PROVIDER_DEFINITIONS) {
      this.metrics.set(def.id, emptyMetrics());
    }
    this.loadFromDisk();
  }
  loadFromDisk() {
    try {
      if (!fs.existsSync(CACHE_FILE)) return;
      const raw = fs.readFileSync(CACHE_FILE, "utf8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.records)) {
        for (const rec of parsed.records.slice(-MAX_RECORDS)) {
          if (!rec?.id || !rec?.sourceProvider || !rec?.sourceExternalId) continue;
          if (/^https:\/\/images-assets\.nasa\.gov\/image\/.*~large\./i.test(rec.previewUrl || "") || /^https:\/\/api\.openverse\.org\/v1\/images\/[^/]+\/thumb\//i.test(rec.previewUrl || "")) {
            continue;
          }
          const sanitizedRec = rec.sourceProvider === "nasa" && rec.downloadUrl && /~large\./i.test(rec.downloadUrl) ? { ...rec, downloadUrl: rec.previewUrl } : rec;
          this.records.set(sanitizedRec.id, sanitizedRec);
          this.sourceKeys.add(computeSourceDedupKey(sanitizedRec.sourceProvider, sanitizedRec.sourceExternalId));
          if (sanitizedRec.contentHash) this.contentHashes.add(sanitizedRec.contentHash);
          this.fingerprints.add(computeMetadataFingerprint(sanitizedRec.title, sanitizedRec.creator, sanitizedRec.width, sanitizedRec.height));
        }
      }
      if (Array.isArray(parsed.jobs)) {
        this.jobs = parsed.jobs.slice(0, MAX_JOBS);
      }
      if (parsed.metrics) {
        for (const def of PROVIDER_DEFINITIONS) {
          const saved = parsed.metrics[def.id];
          if (saved) this.metrics.set(def.id, { ...emptyMetrics(), ...saved });
        }
      }
      if (parsed.schedule) {
        this.schedule = { ...DEFAULT_SCHEDULE, ...parsed.schedule };
      }
    } catch {
    }
  }
  schedulePersist() {
    if (process.env.VERCEL === "1") return;
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => {
      try {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
        const metricsObj = {};
        for (const [k, v] of this.metrics.entries()) {
          metricsObj[k] = v;
        }
        const payload = {
          records: Array.from(this.records.values()).slice(-MAX_RECORDS),
          jobs: this.jobs.slice(0, MAX_JOBS),
          metrics: metricsObj,
          schedule: this.schedule
        };
        fs.writeFileSync(CACHE_FILE, JSON.stringify(payload), "utf8");
      } catch {
      }
    }, 500);
  }
  ingestRecords(incoming) {
    let added = 0;
    let duplicatesSkipped = 0;
    let approved = 0;
    let pending = 0;
    let excluded = 0;
    const acceptedRecords = [];
    for (const rec of incoming) {
      const sKey = computeSourceDedupKey(rec.sourceProvider, rec.sourceExternalId);
      const fp = computeMetadataFingerprint(rec.title, rec.creator, rec.width, rec.height);
      if (this.records.has(rec.id) || this.sourceKeys.has(sKey) || rec.contentHash && this.contentHashes.has(rec.contentHash) || this.fingerprints.has(fp)) {
        duplicatesSkipped += 1;
        const m = this.metrics.get(rec.sourceProvider) ?? emptyMetrics();
        m.duplicatesSkipped += 1;
        this.metrics.set(rec.sourceProvider, m);
        const existing = this.records.get(rec.id);
        if (existing) acceptedRecords.push(existing);
        continue;
      }
      if (this.records.size >= MAX_RECORDS) {
        const oldestKey = this.records.keys().next().value;
        if (oldestKey) this.records.delete(oldestKey);
      }
      this.records.set(rec.id, rec);
      this.sourceKeys.add(sKey);
      if (rec.contentHash) this.contentHashes.add(rec.contentHash);
      this.fingerprints.add(fp);
      acceptedRecords.push(rec);
      added += 1;
      if (rec.verificationStatus === "approved") approved += 1;
      else if (rec.verificationStatus === "pending_verification") pending += 1;
      else excluded += 1;
    }
    if (added > 0 || duplicatesSkipped > 0) {
      this.schedulePersist();
    }
    return { added, duplicatesSkipped, approved, pending, excluded, acceptedRecords };
  }
  recordProviderCall(provider, requestsMade, rateLimit, error) {
    const m = this.metrics.get(provider) ?? emptyMetrics();
    m.requestsMade += requestsMade;
    if (error) {
      m.requestsFailed += 1;
      m.lastError = error.slice(0, 220);
    } else if (requestsMade > 0) {
      m.requestsSucceeded += 1;
      m.lastError = null;
    }
    if (rateLimit.limit !== null) m.rateLimitLimit = rateLimit.limit;
    if (rateLimit.remaining !== null) m.rateLimitRemaining = rateLimit.remaining;
    if (rateLimit.resetAt !== null) m.rateLimitResetAt = rateLimit.resetAt;
    m.lastRunAt = (/* @__PURE__ */ new Date()).toISOString();
    this.metrics.set(provider, m);
    this.schedulePersist();
  }
  recordJob(job) {
    this.jobs.unshift(job);
    if (this.jobs.length > MAX_JOBS) this.jobs.length = MAX_JOBS;
    this.schedulePersist();
  }
  updateVerificationStatus(id, status) {
    const rec = this.records.get(id);
    if (!rec) return null;
    const updated = {
      ...rec,
      verificationStatus: status,
      exclusionReason: status === "approved" ? void 0 : rec.exclusionReason
    };
    this.records.set(id, updated);
    this.schedulePersist();
    return updated;
  }
  getFeed(options) {
    const { category, provider, status = "approved", limit = 60, offset = 0 } = options;
    const catLower = category && category !== "All" ? category.toLowerCase() : null;
    const filtered = Array.from(this.records.values()).filter((r) => {
      if (status !== "all" && r.verificationStatus !== status) return false;
      if (provider && r.sourceProvider !== provider) return false;
      if (catLower && r.category.toLowerCase() !== catLower) return false;
      return true;
    }).sort((a, b) => b.importedAt.localeCompare(a.importedAt));
    return {
      items: filtered.slice(offset, offset + limit),
      total: filtered.length
    };
  }
  getSchedule() {
    return { ...this.schedule };
  }
  updateSchedule(patch) {
    this.schedule = {
      ...this.schedule,
      ...patch,
      intervalMinutes: Math.max(15, Math.min(1440, Number(patch.intervalMinutes ?? this.schedule.intervalMinutes)))
    };
    this.schedule.nextRunAt = this.schedule.enabled ? new Date(Date.now() + this.schedule.intervalMinutes * 6e4).toISOString() : null;
    this.schedulePersist();
    return this.getSchedule();
  }
  getStats() {
    const all = Array.from(this.records.values());
    let approvedCount = 0;
    let pendingVerificationCount = 0;
    let excludedCount = 0;
    const countByProvider = /* @__PURE__ */ new Map();
    for (const def of PROVIDER_DEFINITIONS) {
      countByProvider.set(def.id, { total: 0, approved: 0, pending: 0, excluded: 0 });
    }
    for (const r of all) {
      const bucket = countByProvider.get(r.sourceProvider);
      if (bucket) bucket.total += 1;
      if (r.verificationStatus === "approved") {
        approvedCount += 1;
        if (bucket) bucket.approved += 1;
      } else if (r.verificationStatus === "pending_verification") {
        pendingVerificationCount += 1;
        if (bucket) bucket.pending += 1;
      } else {
        excludedCount += 1;
        if (bucket) bucket.excluded += 1;
      }
    }
    let duplicatesSkipped = 0;
    let importFailures = 0;
    let totalApiRequests = 0;
    const byProvider = PROVIDER_DEFINITIONS.map((def) => {
      const m = this.metrics.get(def.id) ?? emptyMetrics();
      const c = countByProvider.get(def.id) ?? { total: 0, approved: 0, pending: 0, excluded: 0 };
      duplicatesSkipped += m.duplicatesSkipped;
      importFailures += m.requestsFailed;
      totalApiRequests += m.requestsMade;
      return {
        ...def,
        configured: isProviderConfigured(def.id),
        requestsMade: m.requestsMade,
        requestsSucceeded: m.requestsSucceeded,
        requestsFailed: m.requestsFailed,
        itemsDiscovered: c.total,
        itemsApproved: c.approved,
        itemsPending: c.pending,
        itemsExcluded: c.excluded,
        duplicatesSkipped: m.duplicatesSkipped,
        rateLimitLimit: m.rateLimitLimit,
        rateLimitRemaining: m.rateLimitRemaining,
        rateLimitResetAt: m.rateLimitResetAt,
        lastError: m.lastError,
        lastRunAt: m.lastRunAt
      };
    });
    const pendingRecords = all.filter((r) => r.verificationStatus === "pending_verification").sort((a, b) => b.importedAt.localeCompare(a.importedAt)).slice(0, 40);
    const excludedRecords = all.filter((r) => r.verificationStatus === "excluded").sort((a, b) => b.importedAt.localeCompare(a.importedAt)).slice(0, 40);
    return {
      totalDiscovered: all.length,
      approvedCount,
      pendingVerificationCount,
      excludedCount,
      duplicatesSkipped,
      importFailures,
      totalApiRequests,
      byProvider,
      recentJobs: this.jobs.slice(0, 20),
      schedule: this.getSchedule(),
      pendingRecords,
      excludedRecords
    };
  }
  getTotalCount() {
    return this.records.size;
  }
};
var discoveryStore = new DiscoveryStore();

// server/discovery/engine.ts
var VALID_PROVIDERS = new Set(PROVIDER_DEFINITIONS.map((p) => p.id));
var RESPONSE_CACHE_TTL_MS = 5 * 60 * 1e3;
var searchCache = /* @__PURE__ */ new Map();
var schedulerTimer = null;
function sanitizeProviders(requested) {
  if (!requested || requested.length === 0) {
    return PROVIDER_DEFINITIONS.filter((p) => isProviderConfigured(p.id)).map((p) => p.id);
  }
  const filtered = requested.filter((p) => VALID_PROVIDERS.has(p));
  return filtered.length > 0 ? filtered : ["wikimedia", "openverse", "nasa", "internet-archive"];
}
function interleaveByProvider(groups) {
  const out = [];
  const maxLen = groups.reduce((acc, g) => Math.max(acc, g.length), 0);
  for (let i = 0; i < maxLen; i += 1) {
    for (const g of groups) {
      if (i < g.length) out.push(g[i]);
    }
  }
  return out;
}
async function runGlobalSearch(params) {
  const page = Math.max(1, Math.min(20, Number(params.page ?? 1)));
  const perPage = Math.max(4, Math.min(18, Number(params.perPage ?? 6)));
  const category = params.category?.trim() || "All";
  const query = (params.query ?? "").trim() || mapQueryForCategory(category, "mountain landscape");
  const licenseMode = params.licenseMode === "all" ? "all" : "open";
  const providers = sanitizeProviders(params.providers);
  const trigger = params.trigger ?? "search";
  const cacheKey = JSON.stringify({ q: query.toLowerCase(), category, providers: [...providers].sort(), page, perPage, licenseMode });
  if (!params.bypassCache) {
    const cached = searchCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return { ...cached.response, cached: true };
    }
  }
  const startedAt = (/* @__PURE__ */ new Date()).toISOString();
  const providerResults = await Promise.all(
    providers.map(
      (provider) => fetchFromProvider(provider, { query, category, page, perPage, licenseMode })
    )
  );
  const errors = [];
  const groupedRecords = [];
  let hasMore = false;
  for (const res of providerResults) {
    if (res.configured) {
      discoveryStore.recordProviderCall(res.provider, res.requestsMade, res.rateLimit, res.error);
    }
    if (res.error) {
      errors.push({ provider: res.provider, message: res.error });
    }
    if (res.hasMore) hasMore = true;
    groupedRecords.push(res.records);
  }
  const interleaved = interleaveByProvider(groupedRecords);
  const ingestStats = discoveryStore.ingestRecords(interleaved);
  const visibleItems = licenseMode === "open" ? ingestStats.acceptedRecords.filter((r) => r.verificationStatus === "approved") : ingestStats.acceptedRecords;
  const job = {
    id: `job_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    trigger,
    query,
    category,
    providers,
    startedAt,
    completedAt: (/* @__PURE__ */ new Date()).toISOString(),
    discovered: ingestStats.added,
    approved: ingestStats.approved,
    pending: ingestStats.pending,
    excluded: ingestStats.excluded,
    duplicatesSkipped: ingestStats.duplicatesSkipped,
    failures: errors.filter((e) => !e.message.includes("not configured")).length,
    errors
  };
  discoveryStore.recordJob(job);
  const response = {
    query,
    category,
    page,
    perPage,
    cached: false,
    items: visibleItems,
    totalReturned: visibleItems.length,
    hasMore,
    stats: {
      added: ingestStats.added,
      duplicatesSkipped: ingestStats.duplicatesSkipped,
      approved: ingestStats.approved,
      pending: ingestStats.pending,
      excluded: ingestStats.excluded
    },
    providersUsed: providers,
    errors
  };
  if (searchCache.size > 120) {
    const oldest = searchCache.keys().next().value;
    if (oldest) searchCache.delete(oldest);
  }
  searchCache.set(cacheKey, { expiresAt: Date.now() + RESPONSE_CACHE_TTL_MS, response });
  return response;
}
async function runImportJob(params) {
  const pages = Math.max(1, Math.min(3, Number(params.pages ?? 1)));
  const category = params.category || "All";
  const query = params.query?.trim() || mapQueryForCategory(category, "scenic nature architecture");
  const trigger = params.trigger ?? "manual";
  let totalAdded = 0;
  let totalApproved = 0;
  let totalPending = 0;
  let totalExcluded = 0;
  let totalDuplicates = 0;
  const errors = [];
  for (let p = 1; p <= pages; p += 1) {
    const res = await runGlobalSearch({
      query,
      category,
      providers: params.providers,
      page: p,
      perPage: params.perPage ?? 8,
      licenseMode: "all",
      trigger,
      bypassCache: true
    });
    totalAdded += res.stats.added;
    totalApproved += res.stats.approved;
    totalPending += res.stats.pending;
    totalExcluded += res.stats.excluded;
    totalDuplicates += res.stats.duplicatesSkipped;
    errors.push(...res.errors);
  }
  return { totalAdded, totalApproved, totalPending, totalExcluded, totalDuplicates, errors };
}
function refreshScheduler() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
  const config = discoveryStore.getSchedule();
  if (!config.enabled) return;
  const intervalMs = Math.max(15, config.intervalMinutes) * 6e4;
  schedulerTimer = setInterval(() => {
    const latest = discoveryStore.getSchedule();
    if (!latest.enabled || latest.categories.length === 0) return;
    const pickedCategory = latest.categories[Math.floor(Math.random() * latest.categories.length)];
    void runImportJob({
      category: pickedCategory,
      providers: latest.providers,
      pages: 1,
      perPage: 6,
      trigger: "scheduled"
    }).finally(() => {
      discoveryStore.updateSchedule({
        lastRunAt: (/* @__PURE__ */ new Date()).toISOString(),
        nextRunAt: new Date(Date.now() + intervalMs).toISOString()
      });
    });
  }, intervalMs);
}
var warmPromise = null;
function ensureWarmIndex(timeoutMs = 8e3) {
  if (discoveryStore.getTotalCount() >= 8) {
    return Promise.resolve();
  }
  if (!warmPromise) {
    const seeds = [
      { category: "Space", query: "nebula galaxy deep space" },
      { category: "Nature", query: "mountain lake sunset landscape" },
      { category: "Fantasy", query: "fantasy castle misty mountain" }
    ];
    warmPromise = Promise.all(
      seeds.map(
        (s) => runGlobalSearch({
          query: s.query,
          category: s.category,
          providers: ["wikimedia", "openverse", "nasa", "internet-archive"],
          page: 1,
          perPage: 5,
          licenseMode: "all",
          trigger: "startup",
          bypassCache: true
        }).catch(() => {
        })
      )
    ).then(() => void 0).finally(() => {
      warmPromise = null;
    });
  }
  return Promise.race([
    warmPromise,
    new Promise((resolve) => setTimeout(resolve, timeoutMs))
  ]);
}
function warmInitialDiscoveryIndex() {
  void ensureWarmIndex(15e3);
}

// server/app.ts
dotenv.config();
function isPrivateOrBlockedHost(hostname) {
  const lower = hostname.toLowerCase();
  if (lower === "localhost" || lower.endsWith(".local") || lower.endsWith(".internal")) return true;
  if (net.isIPv4(lower)) {
    const parts = lower.split(".").map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
  }
  if (net.isIPv6(lower)) {
    if (lower === "::1" || lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80")) {
      return true;
    }
  }
  return false;
}
function parseProviderList(raw) {
  if (!raw) return void 0;
  const list = Array.isArray(raw) ? raw.map(String) : typeof raw === "string" ? raw.split(",") : [];
  const valid = new Set(PROVIDER_DEFINITIONS.map((p) => p.id));
  const cleaned = list.map((s) => s.trim().toLowerCase()).filter((s) => valid.has(s));
  return cleaned.length > 0 ? cleaned : void 0;
}
function createPixoraApiApp(options) {
  const app = express();
  app.use(express.json({ limit: "2mb" }));
  app.get("/api/health", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({
      status: "ok",
      service: "pixora-api",
      runtime: options?.isServerless ? "serverless" : "node",
      indexedCount: discoveryStore.getTotalCount()
    });
  });
  app.get("/api/discovery/providers", (_req, res) => {
    res.setHeader("Cache-Control", "s-maxage=120, stale-while-revalidate=300");
    const stats = discoveryStore.getStats();
    res.json({
      providers: stats.byProvider.map((p) => ({
        ...p,
        configured: isProviderConfigured(p.id)
      }))
    });
  });
  app.get("/api/discovery/stats", async (_req, res) => {
    try {
      if (options?.isServerless) {
        await ensureWarmIndex(6e3);
      }
      res.setHeader("Cache-Control", "no-store");
      res.json(discoveryStore.getStats());
    } catch (err) {
      res.status(500).json({
        error: "STATS_FAILED",
        message: err instanceof Error ? err.message : "Unable to load discovery stats."
      });
    }
  });
  app.get("/api/discovery/feed", async (req, res) => {
    try {
      const category = typeof req.query.category === "string" ? req.query.category : void 0;
      const providerRaw = typeof req.query.provider === "string" ? req.query.provider.trim().toLowerCase() : void 0;
      const validProviders = new Set(PROVIDER_DEFINITIONS.map((p) => p.id));
      const provider = providerRaw && validProviders.has(providerRaw) ? providerRaw : void 0;
      const statusRaw = typeof req.query.status === "string" ? req.query.status : "approved";
      const status = statusRaw === "all" || statusRaw === "pending_verification" || statusRaw === "excluded" ? statusRaw : "approved";
      const limit = Math.max(1, Math.min(100, Number(req.query.limit ?? 60)));
      const offset = Math.max(0, Number(req.query.offset ?? 0));
      if (discoveryStore.getTotalCount() < 8) {
        await ensureWarmIndex(options?.isServerless ? 9e3 : 4e3);
      }
      const result = discoveryStore.getFeed({ category, provider, status, limit, offset });
      res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: "FEED_FAILED",
        message: err instanceof Error ? err.message : "Unable to load discovery feed."
      });
    }
  });
  app.get("/api/discovery/search", async (req, res) => {
    try {
      const query = typeof req.query.q === "string" ? req.query.q.slice(0, 120) : "";
      const category = typeof req.query.category === "string" ? req.query.category.slice(0, 40) : "All";
      const providers = parseProviderList(req.query.providers);
      const page = Math.max(1, Math.min(20, Number(req.query.page ?? 1)));
      const perPage = Math.max(4, Math.min(18, Number(req.query.perPage ?? 6)));
      const licenseMode = req.query.licenseMode === "all" ? "all" : "open";
      const response = await runGlobalSearch({
        query,
        category,
        providers,
        page,
        perPage,
        licenseMode,
        trigger: "search"
      });
      res.setHeader("Cache-Control", "s-maxage=180, stale-while-revalidate=300");
      res.json(response);
    } catch (err) {
      res.status(500).json({
        error: "DISCOVERY_SEARCH_FAILED",
        message: err instanceof Error ? err.message : "Unable to query external wallpaper sources."
      });
    }
  });
  app.post("/api/discovery/import", async (req, res) => {
    try {
      const { query, category, providers, pages, perPage } = req.body ?? {};
      const result = await runImportJob({
        query: typeof query === "string" ? query.slice(0, 120) : void 0,
        category: typeof category === "string" ? category.slice(0, 40) : "All",
        providers: parseProviderList(providers),
        pages: Math.max(1, Math.min(3, Number(pages ?? 1))),
        perPage: Math.max(4, Math.min(16, Number(perPage ?? 8))),
        trigger: "manual"
      });
      res.json({
        ...result,
        stats: discoveryStore.getStats()
      });
    } catch (err) {
      res.status(500).json({
        error: "IMPORT_FAILED",
        message: err instanceof Error ? err.message : "Discovery import job failed."
      });
    }
  });
  app.post("/api/discovery/records/:id/status", (req, res) => {
    const id = String(req.params.id || "").trim();
    const { status } = req.body ?? {};
    if (!id || !["approved", "pending_verification", "excluded"].includes(status)) {
      res.status(400).json({ error: "INVALID_REQUEST", message: "Valid record id and verification status required." });
      return;
    }
    const updated = discoveryStore.updateVerificationStatus(id, status);
    if (!updated) {
      res.status(404).json({ error: "NOT_FOUND", message: "Discovery record not found." });
      return;
    }
    res.json({ record: updated, stats: discoveryStore.getStats() });
  });
  app.put("/api/discovery/schedule", (req, res) => {
    const { enabled, intervalMinutes, categories, providers } = req.body ?? {};
    const updated = discoveryStore.updateSchedule({
      enabled: typeof enabled === "boolean" ? enabled : void 0,
      intervalMinutes: typeof intervalMinutes === "number" ? intervalMinutes : void 0,
      categories: Array.isArray(categories) ? categories.map(String).map((s) => s.slice(0, 40)).filter(Boolean).slice(0, 17) : void 0,
      providers: parseProviderList(providers)
    });
    if (!options?.isServerless) {
      refreshScheduler();
    }
    res.json({ schedule: updated });
  });
  app.get("/api/discovery/download-proxy", async (req, res) => {
    const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
    const rawFilename = typeof req.query.filename === "string" ? req.query.filename : "pixora-wallpaper";
    const safeFilename = rawFilename.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 80) || "pixora-wallpaper";
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      res.status(400).json({ error: "INVALID_URL", message: "A valid HTTP(S) image URL is required." });
      return;
    }
    if (parsed.protocol !== "https:" || isPrivateOrBlockedHost(parsed.hostname) || !ALLOWLISTED_DOWNLOAD_HOSTS.has(parsed.hostname.toLowerCase())) {
      res.status(403).json({
        error: "HOST_NOT_ALLOWED",
        message: "Downloads are restricted to verified official wallpaper provider hosts."
      });
      return;
    }
    try {
      const upstream = await fetch(parsed.toString(), {
        method: "GET",
        redirect: "follow",
        headers: { "User-Agent": PIXORA_USER_AGENT }
      });
      if (!upstream.ok) {
        res.status(502).json({ error: "UPSTREAM_ERROR", message: `Upstream returned HTTP ${upstream.status}.` });
        return;
      }
      const finalHost = new URL(upstream.url).hostname.toLowerCase();
      if (isPrivateOrBlockedHost(finalHost) || !ALLOWLISTED_DOWNLOAD_HOSTS.has(finalHost)) {
        res.status(403).json({ error: "REDIRECT_BLOCKED", message: "Redirect host is not allowlisted." });
        return;
      }
      const contentType = (upstream.headers.get("content-type") || "").toLowerCase();
      if (!contentType.startsWith("image/")) {
        res.status(415).json({ error: "INVALID_CONTENT_TYPE", message: "Requested resource is not an image." });
        return;
      }
      const contentLength = Number(upstream.headers.get("content-length") || "0");
      if (contentLength > 25 * 1024 * 1024) {
        res.status(413).json({ error: "FILE_TOO_LARGE", message: "Image exceeds 25 MB download limit." });
        return;
      }
      const ext = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : "jpg";
      const downloadName = safeFilename.endsWith(`.${ext}`) ? safeFilename : `${safeFilename}.${ext}`;
      res.setHeader("Content-Type", contentType);
      res.setHeader("Content-Disposition", `attachment; filename="${downloadName}"`);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "s-maxage=3600, stale-while-revalidate=86400");
      const buffer = Buffer.from(await upstream.arrayBuffer());
      if (buffer.length > 25 * 1024 * 1024) {
        res.status(413).json({ error: "FILE_TOO_LARGE", message: "Image exceeds 25 MB download limit." });
        return;
      }
      res.send(buffer);
    } catch {
      res.status(502).json({ error: "DOWNLOAD_FAILED", message: "Failed to retrieve image from source provider." });
    }
  });
  app.get("/api/studio/status", (_req, res) => {
    const configured = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim() !== "" && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"
    );
    res.json({
      configured,
      provider: "gemini",
      model: "gemini-3.1-flash-lite-image",
      message: configured ? "Pixora Studio is connected to the server-side image generation service. A billing-enabled API key is required for image generation requests." : "AI wallpaper generation is not currently configured on this server. Add a supported billing-enabled GEMINI_API_KEY in server secrets to activate Pixora Studio."
    });
  });
  app.post("/api/studio/generate", async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim() === "" || apiKey === "MY_GEMINI_API_KEY") {
      res.status(503).json({
        error: "NOT_CONFIGURED",
        message: "Pixora Studio requires a configured server-side GEMINI_API_KEY to generate wallpapers."
      });
      return;
    }
    const { prompt, style, palette, aspectRatio } = req.body ?? {};
    if (typeof prompt !== "string" || prompt.trim().length < 5 || prompt.trim().length > 500) {
      res.status(400).json({
        error: "INVALID_PROMPT",
        message: "Please provide a wallpaper description between 5 and 500 characters."
      });
      return;
    }
    const allowedRatios = /* @__PURE__ */ new Set(["9:16", "3:4", "4:3", "16:9", "1:1"]);
    const safeRatio = typeof aspectRatio === "string" && allowedRatios.has(aspectRatio) ? aspectRatio : "9:16";
    const safeStyle = typeof style === "string" ? style.slice(0, 80) : "Editorial Photography";
    const safePalette = typeof palette === "string" ? palette.slice(0, 80) : "Obsidian & Violet";
    const composedPrompt = [
      prompt.trim(),
      `Style: ${safeStyle}.`,
      `Color palette: ${safePalette}.`,
      "Ultra-high resolution wallpaper composition, crisp lighting, zero text, zero logos, zero watermarks."
    ].join(" ");
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } }
      });
      const interaction = await ai.interactions.create({
        model: "gemini-3.1-flash-lite-image",
        input: composedPrompt,
        store: false,
        response_format: {
          type: "image",
          aspect_ratio: safeRatio
        }
      });
      const outputImage = interaction.output_image;
      if (!outputImage?.data) {
        res.status(502).json({
          error: "NO_IMAGE_RETURNED",
          message: "The generation service returned without an image payload."
        });
        return;
      }
      res.json({
        imageDataUrl: `data:${outputImage.mime_type || "image/jpeg"};base64,${outputImage.data}`,
        mimeType: outputImage.mime_type || "image/jpeg",
        prompt: composedPrompt,
        aspectRatio: safeRatio
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Image generation failed.";
      const status = message.includes("429") || message.includes("RESOURCE_EXHAUSTED") ? 429 : message.includes("403") || message.includes("PERMISSION_DENIED") || message.includes("API_KEY") ? 403 : 500;
      res.status(status).json({
        error: "GENERATION_FAILED",
        message: status === 429 ? "Quota exceeded or billing-enabled key required for image generation. Check your Secrets configuration." : status === 403 ? "Permission denied by the image generation service. Verify your API key configuration." : message
      });
    }
  });
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "NOT_FOUND", message: "API route not found." });
  });
  return app;
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path2.dirname(__filename);
var PORT = Number(process.env.PORT) || 3e3;
var isProd = process.env.NODE_ENV === "production";
async function startServer() {
  const app = createPixoraApiApp({ isServerless: false });
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path2.resolve(__dirname, "..", "dist");
    const fallbackDist = path2.resolve(__dirname, "dist");
    const cwdDist = path2.resolve(process.cwd(), "dist");
    const staticDir = fs2.existsSync(distPath) ? distPath : fs2.existsSync(fallbackDist) ? fallbackDist : cwdDist;
    app.use(
      "/assets",
      express2.static(path2.join(staticDir, "assets"), {
        maxAge: "1y",
        immutable: true
      })
    );
    app.use(express2.static(staticDir));
    app.get("*", (_req, res) => {
      res.sendFile(path2.join(staticDir, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`PIXORA server listening on http://localhost:${PORT}`);
    refreshScheduler();
    warmInitialDiscoveryIndex();
  });
}
startServer().catch((err) => {
  console.error("Failed to start PIXORA server:", err);
  process.exit(1);
});
