import React, {useState} from 'react';
import {Check, Copy, Download, Smartphone} from 'lucide-react';
import {ANDROID_PROJECT_FILES, DEPLOYMENT_DOCS} from '../data/androidProject';
import {firebaseProjectConfig} from '../lib/firebase';

type DocTab = 'android' | 'firebase' | 'deploy' | 'checklist';

export const AndroidProjectView: React.FC = () => {
  const [tab, setTab] = useState<DocTab>('android');
  const [selectedPath, setSelectedPath] = useState(ANDROID_PROJECT_FILES[0].path);
  const [copied, setCopied] = useState(false);

  const activeFile =
    ANDROID_PROJECT_FILES.find((f) => f.path === selectedPath) ?? ANDROID_PROJECT_FILES[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleDownloadFile = () => {
    const fileName = activeFile.path.split('/').pop() || 'file.txt';
    const blob = new Blob([activeFile.code], {type: 'text/plain;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 md:px-8 py-6 md:py-10 space-y-8">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-medium text-[#7C5CFF] dark:text-[#A78BFA]">
          <Smartphone className="w-4 h-4" />
          Native Kotlin + Jetpack Compose + Material 3
        </div>
        <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-[#111318] dark:text-[#F4F5F8]">
          Android Project &amp; Documentation
        </h1>
        <p className="text-sm text-[#5A6072] dark:text-[#9CA3B8] max-w-2xl">
          Separate native Android client connected to the same Firebase project ({firebaseProjectConfig.projectId}) — zero WebView wrapper.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] w-fit">
        {(
          [
            {id: 'android', label: 'Android Source'},
            {id: 'firebase', label: 'Firebase & Rules'},
            {id: 'deploy', label: 'Build & Deploy'},
            {id: 'checklist', label: 'Testing Checklist'},
          ] as {id: DocTab; label: string}[]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
              tab === item.id
                ? 'bg-white dark:bg-[#1E1E2B] text-[#111318] dark:text-[#F4F5F8] shadow-sm'
                : 'text-[#5A6072] dark:text-[#9CA3B8]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'android' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] overflow-hidden">
            <div className="px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08] text-xs font-semibold text-[#6B7280] dark:text-[#8E95AA]">
              Project Files
            </div>
            <div className="divide-y divide-black/[0.04] dark:divide-white/[0.05]">
              {ANDROID_PROJECT_FILES.map((file) => (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full text-left px-4 py-3 text-xs transition-colors ${
                    selectedPath === file.path
                      ? 'bg-[#7C5CFF]/10 text-[#7C5CFF] dark:text-[#A78BFA] font-semibold'
                      : 'text-[#3C4252] dark:text-[#C5CAD8] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <p className="font-mono truncate">{file.path.split('/').pop()}</p>
                  <p className="text-[11px] font-normal text-[#6B7280] dark:text-[#8E95AA] mt-0.5 truncate">
                    {file.path}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8 rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-[#0D0E14] text-[#E6E9F2] overflow-hidden">
            <div className="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-xs font-semibold truncate">{activeFile.path}</p>
                <p className="text-[11px] text-[#9CA3B8] mt-0.5">{activeFile.description}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-medium text-white"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadFile}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#7C5CFF] hover:bg-[#6D4DF2] px-3 py-1.5 text-xs font-medium text-white"
                >
                  <Download className="w-3.5 h-3.5" />
                  Save
                </button>
              </div>
            </div>
            <pre className="p-4 overflow-x-auto text-xs font-mono leading-relaxed max-h-[540px]">
              <code>{activeFile.code}</code>
            </pre>
          </div>
        </div>
      )}

      {tab === 'firebase' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-6 space-y-3 text-sm">
            <h2 className="font-display text-lg font-semibold">Shared Firebase Configuration</h2>
            <dl className="space-y-2 text-xs font-mono">
              <div>
                <dt className="text-[#6B7280] font-sans">Project ID</dt>
                <dd className="mt-0.5 text-[#111318] dark:text-[#F4F5F8]">{firebaseProjectConfig.projectId}</dd>
              </div>
              <div>
                <dt className="text-[#6B7280] font-sans">Firestore Database ID</dt>
                <dd className="mt-0.5 break-all text-[#111318] dark:text-[#F4F5F8]">{firebaseProjectConfig.firestoreDatabaseId}</dd>
              </div>
              <div>
                <dt className="text-[#6B7280] font-sans">Storage Bucket</dt>
                <dd className="mt-0.5 text-[#111318] dark:text-[#F4F5F8]">{firebaseProjectConfig.storageBucket}</dd>
              </div>
            </dl>
            <p className="text-xs text-[#5A6072] dark:text-[#9CA3B8] pt-2 leading-relaxed">
              Collections modeled in <code className="font-mono">firebase-blueprint.json</code>: users (plus owner-only private PII subcollection), wallpapers, categories, collections, likes, comments, follows, reports, and admins.
            </p>
          </div>

          <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-6 space-y-3 text-xs leading-relaxed text-[#4B5263] dark:text-[#C5CAD8]">
            <h2 className="font-display text-lg font-semibold text-[#111318] dark:text-[#F4F5F8]">
              Security Rules Summary
            </h2>
            <ul className="space-y-2 list-disc pl-4">
              <li>Hardened <code className="font-mono">firestore.rules</code> deployed via ESLint-verified Eight Pillars policy (default deny catch-all, strict key allowlists, server timestamps, and verified email checks).</li>
              <li>PII (<code className="font-mono">email</code>) isolated in <code className="font-mono">users/{'{uid}'}/private/info</code> readable strictly by owner or admin.</li>
              <li>Wallpapers created by regular users must start as <code className="font-mono">pending</code>; only admins may approve/reject.</li>
              <li><code className="font-mono">storage.rules</code> enforces owner-only uploads, image MIME checks, and a 15 MB max file size.</li>
              <li>Always review and test your deployed rules before opening the platform to broad public traffic.</li>
            </ul>
          </div>
        </div>
      )}

      {tab === 'deploy' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-6 space-y-3 text-xs leading-relaxed text-[#4B5263] dark:text-[#C5CAD8]">
              <h2 className="font-display text-lg font-semibold text-[#111318] dark:text-[#F4F5F8]">
                Web Build &amp; Deployment
              </h2>
              <p>1. Install dependencies: <code className="font-mono">npm install</code></p>
              <p>2. Run unit tests: <code className="font-mono">npx tsx --test src/utils/wallpaperLogic.test.ts</code></p>
              <p>3. Build production bundle + server: <code className="font-mono">npm run build</code></p>
              <p>4. Start server: <code className="font-mono">npm run start</code></p>
              <p>5. Enable Email/Password in Firebase Console → Authentication → Sign-in method if desired alongside Google Sign-In.</p>
            </div>

            <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-6 space-y-3 text-xs leading-relaxed text-[#4B5263] dark:text-[#C5CAD8]">
              <h2 className="font-display text-lg font-semibold text-[#111318] dark:text-[#F4F5F8]">
                Android Build Steps
              </h2>
              <p>1. Open a new Empty Activity (Compose) project in Android Studio Ladybug+ using package <code className="font-mono">app.pixora.android</code>.</p>
              <p>2. Register the Android app in Firebase project <code className="font-mono">{firebaseProjectConfig.projectId}</code> and place <code className="font-mono">google-services.json</code> in <code className="font-mono">app/</code>.</p>
              <p>3. Copy each Kotlin/XML file from the Android Source tab into its matching path.</p>
              <p>4. Build &amp; run on API 26+ device to test native <code className="font-mono">WallpaperManager</code> (Home/Lock/Both) and <code className="font-mono">DownloadManager</code>.</p>
            </div>
          </div>

          <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-6 space-y-3">
            <h2 className="font-display text-lg font-semibold">Environment Variables</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-black/[0.06] dark:border-white/[0.08] text-[#6B7280]">
                  <tr>
                    <th className="py-2 pr-4 font-semibold">Variable</th>
                    <th className="py-2 pr-4 font-semibold">Scope</th>
                    <th className="py-2 font-semibold">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                  {DEPLOYMENT_DOCS.envVars.map((v) => (
                    <tr key={v.name}>
                      <td className="py-2.5 pr-4 font-mono font-medium">{v.name}</td>
                      <td className="py-2.5 pr-4 text-[#6B7280]">{v.scope}</td>
                      <td className="py-2.5 text-[#4B5263] dark:text-[#C5CAD8]">{v.desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'checklist' && (
        <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-6 space-y-3">
          <h2 className="font-display text-lg font-semibold">QA &amp; Acceptance Testing Checklist</h2>
          <ol className="space-y-2.5 list-decimal pl-5 text-sm text-[#3C4252] dark:text-[#C5CAD8]">
            {DEPLOYMENT_DOCS.testingChecklist.map((item, idx) => (
              <li key={idx} className="leading-relaxed">
                {item}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
};
