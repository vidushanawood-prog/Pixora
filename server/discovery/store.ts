import fs from 'node:fs';
import path from 'node:path';
import type {
  DiscoveredImageRecord,
  DiscoveryJobRun,
  DiscoveryScheduleConfig,
  DiscoveryStatsResponse,
  ExternalProviderId,
  LicenseVerificationStatus,
  ProviderStatusInfo,
} from '../../src/types/pixora.ts';
import {computeMetadataFingerprint, computeSourceDedupKey} from '../../src/utils/discoveryLogic.ts';
import {isProviderConfigured, PROVIDER_DEFINITIONS, type RateLimitSnapshot} from './providers.ts';

const MAX_RECORDS = 5000;
const MAX_JOBS = 40;
const CACHE_DIR = path.resolve(process.cwd(), 'server', 'discovery', '.cache');
const CACHE_FILE = path.join(CACHE_DIR, 'registry.json');

interface ProviderMetrics {
  requestsMade: number;
  requestsSucceeded: number;
  requestsFailed: number;
  duplicatesSkipped: number;
  rateLimitLimit: number | null;
  rateLimitRemaining: number | null;
  rateLimitResetAt: string | null;
  lastError: string | null;
  lastRunAt: string | null;
}

interface PersistedRegistry {
  records: DiscoveredImageRecord[];
  jobs: DiscoveryJobRun[];
  metrics: Partial<Record<ExternalProviderId, ProviderMetrics>>;
  schedule: DiscoveryScheduleConfig;
}

const DEFAULT_SCHEDULE: DiscoveryScheduleConfig = {
  enabled: false,
  intervalMinutes: 60,
  categories: ['Space', 'Nature', 'Architecture', 'Fantasy'],
  providers: ['wikimedia', 'openverse', 'nasa', 'internet-archive'],
  lastRunAt: null,
  nextRunAt: null,
};

function emptyMetrics(): ProviderMetrics {
  return {
    requestsMade: 0,
    requestsSucceeded: 0,
    requestsFailed: 0,
    duplicatesSkipped: 0,
    rateLimitLimit: null,
    rateLimitRemaining: null,
    rateLimitResetAt: null,
    lastError: null,
    lastRunAt: null,
  };
}

class DiscoveryStore {
  private records = new Map<string, DiscoveredImageRecord>();
  private sourceKeys = new Set<string>();
  private contentHashes = new Set<string>();
  private fingerprints = new Set<string>();
  private jobs: DiscoveryJobRun[] = [];
  private metrics = new Map<ExternalProviderId, ProviderMetrics>();
  private schedule: DiscoveryScheduleConfig = {...DEFAULT_SCHEDULE};
  private persistTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    for (const def of PROVIDER_DEFINITIONS) {
      this.metrics.set(def.id, emptyMetrics());
    }
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(CACHE_FILE)) return;
      const raw = fs.readFileSync(CACHE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedRegistry>;
      if (Array.isArray(parsed.records)) {
        for (const rec of parsed.records.slice(-MAX_RECORDS)) {
          if (!rec?.id || !rec?.sourceProvider || !rec?.sourceExternalId) continue;
          if (
            /^https:\/\/images-assets\.nasa\.gov\/image\/.*~large\./i.test(rec.previewUrl || '') ||
            /^https:\/\/api\.openverse\.org\/v1\/images\/[^/]+\/thumb\//i.test(rec.previewUrl || '')
          ) {
            continue;
          }
          const sanitizedRec: DiscoveredImageRecord =
            rec.sourceProvider === 'nasa' &&
            rec.downloadUrl &&
            /~large\./i.test(rec.downloadUrl)
              ? {...rec, downloadUrl: rec.previewUrl}
              : rec;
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
          if (saved) this.metrics.set(def.id, {...emptyMetrics(), ...saved});
        }
      }
      if (parsed.schedule) {
        this.schedule = {...DEFAULT_SCHEDULE, ...parsed.schedule};
      }
    } catch {
      // Ignore corrupt cache safely
    }
  }

  private schedulePersist(): void {
    if (process.env.VERCEL === '1') return;
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => {
      try {
        fs.mkdirSync(CACHE_DIR, {recursive: true});
        const metricsObj: Partial<Record<ExternalProviderId, ProviderMetrics>> = {};
        for (const [k, v] of this.metrics.entries()) {
          metricsObj[k] = v;
        }
        const payload: PersistedRegistry = {
          records: Array.from(this.records.values()).slice(-MAX_RECORDS),
          jobs: this.jobs.slice(0, MAX_JOBS),
          metrics: metricsObj,
          schedule: this.schedule,
        };
        fs.writeFileSync(CACHE_FILE, JSON.stringify(payload), 'utf8');
      } catch {
        // Ignore read-only filesystem errors
      }
    }, 500);
  }

  ingestRecords(incoming: DiscoveredImageRecord[]): {
    added: number;
    duplicatesSkipped: number;
    approved: number;
    pending: number;
    excluded: number;
    acceptedRecords: DiscoveredImageRecord[];
  } {
    let added = 0;
    let duplicatesSkipped = 0;
    let approved = 0;
    let pending = 0;
    let excluded = 0;
    const acceptedRecords: DiscoveredImageRecord[] = [];

    for (const rec of incoming) {
      const sKey = computeSourceDedupKey(rec.sourceProvider, rec.sourceExternalId);
      const fp = computeMetadataFingerprint(rec.title, rec.creator, rec.width, rec.height);

      if (
        this.records.has(rec.id) ||
        this.sourceKeys.has(sKey) ||
        (rec.contentHash && this.contentHashes.has(rec.contentHash)) ||
        this.fingerprints.has(fp)
      ) {
        duplicatesSkipped += 1;
        const m = this.metrics.get(rec.sourceProvider) ?? emptyMetrics();
        m.duplicatesSkipped += 1;
        this.metrics.set(rec.sourceProvider, m);
        const existing = this.records.get(rec.id);
        if (existing) acceptedRecords.push(existing);
        continue;
      }

      // Bounded LRU-like eviction when reaching cap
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

      if (rec.verificationStatus === 'approved') approved += 1;
      else if (rec.verificationStatus === 'pending_verification') pending += 1;
      else excluded += 1;
    }

    if (added > 0 || duplicatesSkipped > 0) {
      this.schedulePersist();
    }

    return {added, duplicatesSkipped, approved, pending, excluded, acceptedRecords};
  }

  recordProviderCall(
    provider: ExternalProviderId,
    requestsMade: number,
    rateLimit: RateLimitSnapshot,
    error: string | null,
  ): void {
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
    m.lastRunAt = new Date().toISOString();
    this.metrics.set(provider, m);
    this.schedulePersist();
  }

  recordJob(job: DiscoveryJobRun): void {
    this.jobs.unshift(job);
    if (this.jobs.length > MAX_JOBS) this.jobs.length = MAX_JOBS;
    this.schedulePersist();
  }

  updateVerificationStatus(id: string, status: LicenseVerificationStatus): DiscoveredImageRecord | null {
    const rec = this.records.get(id);
    if (!rec) return null;
    const updated: DiscoveredImageRecord = {
      ...rec,
      verificationStatus: status,
      exclusionReason: status === 'approved' ? undefined : rec.exclusionReason,
    };
    this.records.set(id, updated);
    this.schedulePersist();
    return updated;
  }

  getFeed(options: {
    category?: string;
    provider?: ExternalProviderId;
    status?: LicenseVerificationStatus | 'all';
    limit?: number;
    offset?: number;
  }): {items: DiscoveredImageRecord[]; total: number} {
    const {category, provider, status = 'approved', limit = 60, offset = 0} = options;
    const catLower = category && category !== 'All' ? category.toLowerCase() : null;

    const filtered = Array.from(this.records.values())
      .filter((r) => {
        if (status !== 'all' && r.verificationStatus !== status) return false;
        if (provider && r.sourceProvider !== provider) return false;
        if (catLower && r.category.toLowerCase() !== catLower) return false;
        return true;
      })
      .sort((a, b) => b.importedAt.localeCompare(a.importedAt));

    return {
      items: filtered.slice(offset, offset + limit),
      total: filtered.length,
    };
  }

  getSchedule(): DiscoveryScheduleConfig {
    return {...this.schedule};
  }

  updateSchedule(patch: Partial<DiscoveryScheduleConfig>): DiscoveryScheduleConfig {
    this.schedule = {
      ...this.schedule,
      ...patch,
      intervalMinutes: Math.max(15, Math.min(1440, Number(patch.intervalMinutes ?? this.schedule.intervalMinutes))),
    };
    this.schedule.nextRunAt = this.schedule.enabled
      ? new Date(Date.now() + this.schedule.intervalMinutes * 60_000).toISOString()
      : null;
    this.schedulePersist();
    return this.getSchedule();
  }

  getStats(): DiscoveryStatsResponse {
    const all = Array.from(this.records.values());
    let approvedCount = 0;
    let pendingVerificationCount = 0;
    let excludedCount = 0;

    const countByProvider = new Map<
      ExternalProviderId,
      {total: number; approved: number; pending: number; excluded: number}
    >();
    for (const def of PROVIDER_DEFINITIONS) {
      countByProvider.set(def.id, {total: 0, approved: 0, pending: 0, excluded: 0});
    }

    for (const r of all) {
      const bucket = countByProvider.get(r.sourceProvider);
      if (bucket) bucket.total += 1;
      if (r.verificationStatus === 'approved') {
        approvedCount += 1;
        if (bucket) bucket.approved += 1;
      } else if (r.verificationStatus === 'pending_verification') {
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

    const byProvider: ProviderStatusInfo[] = PROVIDER_DEFINITIONS.map((def) => {
      const m = this.metrics.get(def.id) ?? emptyMetrics();
      const c = countByProvider.get(def.id) ?? {total: 0, approved: 0, pending: 0, excluded: 0};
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
        lastRunAt: m.lastRunAt,
      };
    });

    const pendingRecords = all
      .filter((r) => r.verificationStatus === 'pending_verification')
      .sort((a, b) => b.importedAt.localeCompare(a.importedAt))
      .slice(0, 40);

    const excludedRecords = all
      .filter((r) => r.verificationStatus === 'excluded')
      .sort((a, b) => b.importedAt.localeCompare(a.importedAt))
      .slice(0, 40);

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
      excludedRecords,
    };
  }

  getTotalCount(): number {
    return this.records.size;
  }
}

export const discoveryStore = new DiscoveryStore();
