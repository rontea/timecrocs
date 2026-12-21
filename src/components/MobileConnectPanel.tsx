import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Smartphone,
  Plus,
  Copy,
  Check,
  RefreshCw,
  RotateCw,
  Trash2,
  Power,
  AlertCircle,
  CheckCircle2,
  Loader2,
  KeyRound,
  Mail,
  Code2,
  Download,
  ShieldCheck,
  Search,
  Link2,
  QrCode,
  Zap,
  Server
} from 'lucide-react';
import QRCode from 'qrcode';
import {
  AllowedUserItem,
  MobileClientItem,
  MobileClientPlatform,
  MobileFirebaseClientConfig
} from '../types/index.js';
import { ConfirmModal } from './ConfirmModal.js';

interface MobileConnectPanelProps {
  adminToken: string;
  onSessionExpired?: () => void;
}

type SnippetTab = 'rest' | 'flutter' | 'react-native' | 'android' | 'ios';

const PLATFORM_LABELS: Record<MobileClientPlatform, string> = {
  flutter: 'Flutter',
  'react-native': 'React Native',
  android: 'Android (Kotlin)',
  ios: 'iOS (Swift)',
  other: 'REST / Custom'
};

export const MobileConnectPanel: React.FC<MobileConnectPanelProps> = ({
  adminToken,
  onSessionExpired
}) => {
  const [clients, setClients] = useState<MobileClientItem[]>([]);
  const [registeredUsers, setRegisteredUsers] = useState<AllowedUserItem[]>([]);
  const [firebaseConfig, setFirebaseConfig] = useState<MobileFirebaseClientConfig | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Create form state
  const [label, setLabel] = useState('');
  const [platform, setPlatform] = useState<MobileClientPlatform>('flutter');
  const [userEmail, setUserEmail] = useState('');
  const [firebaseUid, setFirebaseUid] = useState('');
  const [bundleId, setBundleId] = useState('');
  const [notes, setNotes] = useState('');
  const [autoAllowUser, setAutoAllowUser] = useState(true);
  const [isCreating, setIsCreating] = useState(false);

  // Newly minted one-time key banner
  const [revealedKeyInfo, setRevealedKeyInfo] = useState<{
    client: MobileClientItem;
    apiKey: string;
  } | null>(null);
  const [qrFormat, setQrFormat] = useState<'json' | 'uri'>('json');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [testStatus, setTestStatus] = useState<{
    state: 'idle' | 'testing' | 'ok' | 'error';
    message?: string;
  }>({ state: 'idle' });
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // List filter & selected client for snippets
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [activeSnippetTab, setActiveSnippetTab] = useState<SnippetTab>('rest');
  const [pendingDeleteClient, setPendingDeleteClient] = useState<MobileClientItem | null>(null);

  const serverOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/super-admin/mobile-clients', {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        clients?: MobileClientItem[];
        registeredUsers?: AllowedUserItem[];
        firebaseConfig?: MobileFirebaseClientConfig | null;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load mobile app mappings.');
      }
      const loadedClients = Array.isArray(data.clients) ? data.clients : [];
      const loadedUsers = Array.isArray(data.registeredUsers) ? data.registeredUsers : [];
      setClients(loadedClients);
      setRegisteredUsers(loadedUsers);
      setFirebaseConfig(data.firebaseConfig || null);

      if (!userEmail && loadedUsers.length > 0) {
        setUserEmail(loadedUsers[0].email);
        if (loadedUsers[0].firebaseUid) {
          setFirebaseUid(loadedUsers[0].firebaseUid);
        }
      }
      if (!selectedClientId && loadedClients.length > 0) {
        setSelectedClientId(loadedClients[0].id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load mobile client mappings.');
    } finally {
      setIsLoading(false);
    }
  }, [adminToken, onSessionExpired, selectedClientId, userEmail]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSelectRegisteredEmail = (emailValue: string) => {
    setUserEmail(emailValue);
    const match = registeredUsers.find(u => u.email === emailValue.trim().toLowerCase());
    if (match?.firebaseUid) {
      setFirebaseUid(match.firebaseUid);
    }
  };

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(prev => (prev === id ? null : prev)), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleCreateMapping = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsCreating(true);

    try {
      const res = await fetch('/api/super-admin/mobile-clients', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({
          label: label.trim(),
          platform,
          userEmail: userEmail.trim().toLowerCase(),
          firebaseUid: firebaseUid.trim() || undefined,
          bundleId: bundleId.trim() || undefined,
          notes: notes.trim() || undefined,
          autoAllowUser
        })
      });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        client?: MobileClientItem;
        apiKey?: string;
        error?: string;
      };
      if (!res.ok || !data.client || !data.apiKey) {
        throw new Error(data.error || 'Failed to map mobile app.');
      }

      setClients(prev => [data.client!, ...prev]);
      setSelectedClientId(data.client.id);
      setRevealedKeyInfo({ client: data.client, apiKey: data.apiKey });
      setLabel('');
      setBundleId('');
      setNotes('');
      setSuccessMsg(`Mapped "${data.client.label}" to ${data.client.userEmail}.`);
      void loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create mobile app mapping.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleToggleEnabled = async (item: MobileClientItem) => {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/super-admin/mobile-clients/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({ enabled: !item.enabled })
      });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        client?: MobileClientItem;
        error?: string;
      };
      if (!res.ok || !data.client) {
        throw new Error(data.error || 'Failed to update mobile client status.');
      }
      setClients(prev => prev.map(c => (c.id === item.id ? data.client! : c)));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update mobile client.');
    }
  };

  const handleRotateKey = async (item: MobileClientItem) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(
        `/api/super-admin/mobile-clients/${encodeURIComponent(item.id)}/rotate-key`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` }
        }
      );
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        client?: MobileClientItem;
        apiKey?: string;
        error?: string;
      };
      if (!res.ok || !data.client || !data.apiKey) {
        throw new Error(data.error || 'Failed to rotate pairing key.');
      }
      setClients(prev => prev.map(c => (c.id === item.id ? data.client! : c)));
      setSelectedClientId(data.client.id);
      setRevealedKeyInfo({ client: data.client, apiKey: data.apiKey });
      setSuccessMsg(`Rotated pairing key for "${data.client.label}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to rotate pairing key.');
    }
  };

  const handleDeleteClient = async (item: MobileClientItem) => {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/super-admin/mobile-clients/${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to delete mobile mapping.');
      }
      setClients(prev => prev.filter(c => c.id !== item.id));
      if (selectedClientId === item.id) {
        setSelectedClientId(null);
      }
      if (revealedKeyInfo?.client.id === item.id) {
        setRevealedKeyInfo(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete mobile mapping.');
    }
  };

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      c =>
        c.label.toLowerCase().includes(q) ||
        c.userEmail.toLowerCase().includes(q) ||
        c.platform.toLowerCase().includes(q) ||
        (c.bundleId && c.bundleId.toLowerCase().includes(q)) ||
        (c.firebaseUid && c.firebaseUid.toLowerCase().includes(q))
    );
  }, [clients, searchQuery]);

  const activeClient = useMemo(
    () => clients.find(c => c.id === selectedClientId) || clients[0] || null,
    [clients, selectedClientId]
  );

  const activeKeyPlaceholder =
    revealedKeyInfo && activeClient && revealedKeyInfo.client.id === activeClient.id
      ? revealedKeyInfo.apiKey
      : `${activeClient?.keyPrefix || 'tc_mob_...'}<full_pairing_key>`;

  const buildPairingUri = (client: MobileClientItem | null, rawKey: string) => {
    const params = new URLSearchParams({
      url: serverOrigin,
      key: rawKey,
      ...(client?.userEmail ? { email: client.userEmail } : {})
    });
    return `timecrocs://pair?${params.toString()}`;
  };

  const buildQrPayload = (client: MobileClientItem | null, rawKey: string, format: 'json' | 'uri') => {
    if (format === 'uri') {
      return buildPairingUri(client, rawKey);
    }
    return JSON.stringify({
      v: 1,
      serverUrl: serverOrigin,
      apiKey: rawKey,
      email: client?.userEmail || null,
      label: client?.label || null
    });
  };

  useEffect(() => {
    let cancelled = false;
    if (!revealedKeyInfo) {
      setQrDataUrl(null);
      setTestStatus({ state: 'idle' });
      return;
    }
    const payload = buildQrPayload(revealedKeyInfo.client, revealedKeyInfo.apiKey, qrFormat);
    QRCode.toDataURL(payload, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff'
      }
    })
      .then(url => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });

    return () => {
      cancelled = true;
    };
  }, [revealedKeyInfo, qrFormat, serverOrigin]);

  const handleTestRevealedKey = async () => {
    if (!revealedKeyInfo) return;
    setTestStatus({ state: 'testing' });
    try {
      const [bootRes, meRes] = await Promise.all([
        fetch('/api/mobile/v1/bootstrap', {
          headers: { 'X-Mobile-Client-Key': revealedKeyInfo.apiKey }
        }),
        fetch('/api/mobile/v1/me', {
          headers: { Authorization: `Bearer ${revealedKeyInfo.apiKey}` }
        })
      ]);
      const bootData = (await bootRes.json().catch(() => ({}))) as {
        collections?: string[];
        authMode?: string;
        error?: string;
      };
      const meData = (await meRes.json().catch(() => ({}))) as {
        account?: { email?: string };
        error?: string;
      };
      if (!bootRes.ok) {
        throw new Error(bootData.error || `Bootstrap check failed (${bootRes.status}).`);
      }
      if (!meRes.ok) {
        throw new Error(meData.error || `Identity check failed (${meRes.status}).`);
      }
      setTestStatus({
        state: 'ok',
        message: `Verified (${bootData.authMode || 'pairing-key'}) — ${meData.account?.email || revealedKeyInfo.client.userEmail} · ${bootData.collections?.length || 17} collections ready.`
      });
    } catch (err) {
      setTestStatus({
        state: 'error',
        message: err instanceof Error ? err.message : 'Unable to verify pairing key.'
      });
    }
  };

  const downloadQrPng = () => {
    if (!qrDataUrl || !revealedKeyInfo) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `timecrocs-pair-${revealedKeyInfo.client.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    a.click();
  };

  const buildBundleJson = (client: MobileClientItem | null, rawKey?: string) =>
    JSON.stringify(
      {
        protocolVersion: 1,
        authMode: 'pairing-key',
        dataMode: 'instance-api',
        serverUrl: serverOrigin,
        pairingKey: rawKey || '<PASTE_MOBILE_CLIENT_KEY>',
        pairingUri: rawKey ? buildPairingUri(client, rawKey) : `timecrocs://pair?url=${encodeURIComponent(serverOrigin)}&key=<PASTE_MOBILE_CLIENT_KEY>`,
        mappedAccount: {
          email: client?.userEmail || '<user@gmail.com>',
          firebaseUid: client?.firebaseUid || null
        },
        authHeaders: {
          headerOption1: 'X-Mobile-Client-Key: <pairingKey>',
          headerOption2: 'Authorization: Bearer <pairingKey>'
        },
        endpoints: {
          bootstrap: `${serverOrigin}/api/mobile/v1/bootstrap`,
          me: `${serverOrigin}/api/mobile/v1/me`,
          sync: `${serverOrigin}/api/mobile/v1/sync`,
          collections: `${serverOrigin}/api/mobile/v1/collections/{collection}`,
          collectionItem: `${serverOrigin}/api/mobile/v1/collections/{collection}/{id}`,
          aiScheduleChat: `${serverOrigin}/api/ai/schedule-chat`,
          promptTest: `${serverOrigin}/api/prompt/test`
        },
        optionalFirebase: firebaseConfig
          ? {
              projectId: firebaseConfig.projectId,
              firestoreDatabaseId: firebaseConfig.firestoreDatabaseId
            }
          : null
      },
      null,
      2
    );

  const downloadConfigJson = () => {
    const rawKey =
      revealedKeyInfo && activeClient && revealedKeyInfo.client.id === activeClient.id
        ? revealedKeyInfo.apiKey
        : undefined;
    const blob = new Blob([buildBundleJson(activeClient, rawKey)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `timecrocs-mobile-${(activeClient?.label || 'config').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const snippetContent = useMemo(() => {
    if (activeSnippetTab === 'rest') {
      return `# Self-Hosted Pairing Key Flow (No Firebase SDK required on mobile!)
# Authenticate with EITHER X-Mobile-Client-Key OR Authorization: Bearer <key>

# 1. Bootstrap instance config, capabilities, and collection list
curl -H "Authorization: Bearer ${activeKeyPlaceholder}" \\
  "${serverOrigin}/api/mobile/v1/bootstrap"

# 2. Verify paired device & mapped account (${activeClient?.userEmail || 'user@gmail.com'})
curl -H "Authorization: Bearer ${activeKeyPlaceholder}" \\
  "${serverOrigin}/api/mobile/v1/me"

# 3. Delta sync across all collections (+ deletion tombstones for offline cache)
curl -H "Authorization: Bearer ${activeKeyPlaceholder}" \\
  "${serverOrigin}/api/mobile/v1/sync?since=2026-01-01T00:00:00.000Z"

# 4. Full CRUD on any collection (events, tasks, todos, tags, notes, projects,
#    workChunks, projectTasks, monthlyGoals, contacts, birthdays, subscriptions, timers)
curl -H "Authorization: Bearer ${activeKeyPlaceholder}" \\
  "${serverOrigin}/api/mobile/v1/collections/events?limit=100"

curl -X POST -H "Authorization: Bearer ${activeKeyPlaceholder}" \\
  -H "Content-Type: application/json" \\
  -d '{"title":"Mobile Sync Check","startTime":"2026-12-22T09:00:00.000Z","endTime":"2026-12-22T09:30:00.000Z","timezone":"UTC","isAllDay":false,"recurrence":"none","status":"scheduled","kanbanOrder":0,"tagIds":[]}' \\
  "${serverOrigin}/api/mobile/v1/collections/events"

curl -X PATCH -H "Authorization: Bearer ${activeKeyPlaceholder}" \\
  -H "Content-Type: application/json" \\
  -d '{"status":"completed"}' \\
  "${serverOrigin}/api/mobile/v1/collections/events/<ITEM_ID>"

curl -X DELETE -H "Authorization: Bearer ${activeKeyPlaceholder}" \\
  "${serverOrigin}/api/mobile/v1/collections/events/<ITEM_ID>"

# 5. Call the instance owner's server-side AI scheduling assistant (uses server GEMINI_API_KEY)
curl -X POST -H "Authorization: Bearer ${activeKeyPlaceholder}" \\
  -H "Content-Type: application/json" \\
  -d '{"contents":[{"role":"user","parts":[{"text":"Summarize my day"}]}],"context":{}}' \\
  "${serverOrigin}/api/ai/schedule-chat"`;
    }

    if (activeSnippetTab === 'flutter') {
      return `// Flutter: Universal Self-Hosted Client (No google-services.json required!)
// Save serverUrl & apiKey from QR scan / deep link in flutter_secure_storage.
import 'dart:convert';
import 'package:http/http.dart' as http;

class InstanceApi {
  final String serverUrl; // "${serverOrigin}"
  final String apiKey;    // "${activeKeyPlaceholder}"
  InstanceApi(this.serverUrl, this.apiKey);

  Map<String, String> get _headers => {
    'Authorization': 'Bearer $apiKey',
    'Content-Type': 'application/json',
  };

  Future<Map<String, dynamic>> bootstrap() async {
    final res = await http.get(Uri.parse('$serverUrl/api/mobile/v1/bootstrap'), headers: _headers);
    return jsonDecode(res.body);
  }

  Future<Map<String, dynamic>> sync({String? since}) async {
    final q = since != null ? '?since=\${Uri.encodeComponent(since)}' : '';
    final res = await http.get(Uri.parse('$serverUrl/api/mobile/v1/sync$q'), headers: _headers);
    return jsonDecode(res.body);
  }

  Future<Map<String, dynamic>> createItem(String col, Map<String, dynamic> body) async {
    final res = await http.post(
      Uri.parse('$serverUrl/api/mobile/v1/collections/$col'),
      headers: _headers,
      body: jsonEncode(body),
    );
    return jsonDecode(res.body);
  }
}`;
    }

    if (activeSnippetTab === 'react-native') {
      return `// React Native / Expo: Universal Self-Hosted Client (No Firebase SDK needed!)
// Store serverUrl + apiKey in expo-secure-store after scanning the pairing QR code.
const SERVER_URL = '${serverOrigin}';
const API_KEY = '${activeKeyPlaceholder}';

const headers = {
  Authorization: \`Bearer \${API_KEY}\`,
  'Content-Type': 'application/json',
};

// Verify connection & capabilities
const bootstrap = await fetch(\`\${SERVER_URL}/api/mobile/v1/bootstrap\`, { headers }).then(r => r.json());

// Incremental sync (returns changed items + deleted tombstones)
const syncData = await fetch(\`\${SERVER_URL}/api/mobile/v1/sync?since=\${encodeURIComponent(lastSyncIso)}\`, { headers }).then(r => r.json());

// Create / update / delete items
await fetch(\`\${SERVER_URL}/api/mobile/v1/collections/tasks\`, {
  method: 'POST',
  headers,
  body: JSON.stringify({ title: 'Buy milk', status: 'todo', priority: 'medium' }),
});`;
    }

    if (activeSnippetTab === 'android') {
      return `// Android (Kotlin + OkHttp): Universal Self-Hosted Client (Zero Firebase Config!)
// Read serverUrl + apiKey from QR scan / deep link (timecrocs://pair?url=...&key=...)
// and store in EncryptedSharedPreferences / Android Keystore.
val serverUrl = "${serverOrigin}"
val apiKey = "${activeKeyPlaceholder}"

val client = OkHttpClient()
val request = Request.Builder()
    .url("$serverUrl/api/mobile/v1/sync")
    .addHeader("Authorization", "Bearer $apiKey")
    .build()

client.newCall(request).execute().use { response ->
    val json = response.body?.string().orEmpty()
    // Apply data[collection] upserts and deletions[] tombstones to Room DB
}`;
    }

    return `// iOS (Swift + URLSession): Universal Self-Hosted Client (Zero Firebase Config!)
// Read serverUrl + apiKey from QR scan / deep link (timecrocs://pair?url=...&key=...)
// and persist in iOS Keychain.
let serverUrl = "${serverOrigin}"
let apiKey = "${activeKeyPlaceholder}"

var request = URLRequest(url: URL(string: "\\(serverUrl)/api/mobile/v1/sync")!)
request.setValue("Bearer \\(apiKey)", forHTTPHeaderField: "Authorization")

let (data, _) = try await URLSession.shared.data(for: request)
// Decode data[collection] upserts and deletions[] tombstones into SwiftData / CoreData`;
  }, [activeSnippetTab, activeClient, activeKeyPlaceholder, serverOrigin]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5 text-cyan-400" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">
              Self-Hosted Mobile Pairing &amp; Instance API
            </h3>
            <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
              Generate a revocable pairing key &amp; QR code to connect any universal Android or iOS app to this instance—with full CRUD, delta sync, and AI routes. No Firebase config required inside the mobile app.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-300 shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Instance Pairing API Summary */}
      <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800/80 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <Link2 className="w-3.5 h-3.5 text-cyan-400" />
            <span>Instance Server URL</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <code className="text-xs font-mono text-cyan-300 truncate">{serverOrigin}</code>
            <button
              type="button"
              onClick={() => void copyText('origin', serverOrigin)}
              className="text-slate-400 hover:text-white p-1 cursor-pointer"
              title="Copy Server URL"
            >
              {copiedId === 'origin' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800/80 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
            <span>Mobile Auth Mode</span>
          </div>
          <div className="text-xs font-mono text-emerald-300 truncate">
            Pairing Key Only (Bearer / Header)
          </div>
          <p className="text-[10px] text-slate-500">Zero Firebase SDK needed in app binary</p>
        </div>

        <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800/80 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <Server className="w-3.5 h-3.5 text-indigo-400" />
            <span>Mobile API Capabilities</span>
          </div>
          <div className="text-xs font-mono text-indigo-300 truncate">
            CRUD · Delta Sync · Timers · AI
          </div>
          <p className="text-[10px] text-slate-500">
            {firebaseConfig ? `Optional Firestore: ${firebaseConfig.projectId}` : '17 synced instance collections'}
          </p>
        </div>
      </div>

      {/* One-time Pairing Key & QR Code Reveal Card */}
      {revealedKeyInfo && (
        <div className="rounded-2xl bg-emerald-950/35 border border-emerald-700/70 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <QrCode className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <h4 className="text-sm font-bold text-emerald-200">
                  Mobile Pairing Key &amp; QR Code Ready — Save This Now
                </h4>
                <p className="text-xs text-emerald-300/80">
                  Scan this QR code or paste the Server URL + Key into the mobile app for <span className="font-semibold text-white">{revealedKeyInfo.client.label}</span> ({revealedKeyInfo.client.userEmail}). Displayed once for security.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRevealedKeyInfo(null)}
              className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-300 self-start sm:self-center cursor-pointer"
            >
              Done
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] gap-5 items-start">
            {/* QR Code Preview */}
            <div className="flex flex-col items-center gap-2.5 bg-slate-950/80 border border-emerald-800/60 rounded-xl p-3.5">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Mobile instance pairing QR code"
                  className="w-44 h-44 rounded-lg bg-white p-1.5"
                />
              ) : (
                <div className="w-44 h-44 rounded-lg bg-slate-900 flex items-center justify-center text-xs text-slate-400">
                  Generating QR...
                </div>
              )}
              <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-0.5 border border-slate-800">
                <button
                  type="button"
                  onClick={() => setQrFormat('json')}
                  className={`px-2.5 py-1 rounded-md text-[10px] font-semibold cursor-pointer ${
                    qrFormat === 'json' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  JSON QR
                </button>
                <button
                  type="button"
                  onClick={() => setQrFormat('uri')}
                  className={`px-2.5 py-1 rounded-md text-[10px] font-semibold cursor-pointer ${
                    qrFormat === 'uri' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Deep Link QR
                </button>
              </div>
              <button
                type="button"
                onClick={downloadQrPng}
                disabled={!qrDataUrl}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-300 hover:text-emerald-200 disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download QR PNG</span>
              </button>
            </div>

            {/* Key, Server URL, Actions & Live Test */}
            <div className="space-y-3 min-w-0">
              <div className="space-y-1">
                <div className="text-[10px] uppercase tracking-wider font-semibold text-emerald-300/80">
                  Server URL
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2">
                  <code className="text-xs font-mono text-cyan-300 break-all">{serverOrigin}</code>
                  <button
                    type="button"
                    onClick={() => void copyText('raw-url', serverOrigin)}
                    className="text-slate-400 hover:text-white p-1 shrink-0 cursor-pointer"
                  >
                    {copiedId === 'raw-url' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] uppercase tracking-wider font-semibold text-emerald-300/80">
                  Pairing Key (One-Time Reveal)
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950 border border-emerald-800/70 flex items-center justify-between gap-2">
                  <code className="text-xs font-mono text-emerald-300 break-all">
                    {revealedKeyInfo.apiKey}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyText('raw-key', revealedKeyInfo.apiKey)}
                    className="text-slate-400 hover:text-white p-1 shrink-0 cursor-pointer"
                  >
                    {copiedId === 'raw-key' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void copyText('raw-key-btn', revealedKeyInfo.apiKey)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                >
                  {copiedId === 'raw-key-btn' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId === 'raw-key-btn' ? 'Copied Key' : 'Copy Key'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void copyText('raw-uri', buildPairingUri(revealedKeyInfo.client, revealedKeyInfo.apiKey))
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  {copiedId === 'raw-uri' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
                  <span>{copiedId === 'raw-uri' ? 'Copied Link' : 'Copy Pairing Link'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void copyText('raw-json', buildBundleJson(revealedKeyInfo.client, revealedKeyInfo.apiKey))
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  {copiedId === 'raw-json' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId === 'raw-json' ? 'Copied JSON' : 'Copy Config JSON'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleTestRevealedKey()}
                  disabled={testStatus.state === 'testing'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                >
                  {testStatus.state === 'testing' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Zap className="w-3.5 h-3.5" />
                  )}
                  <span>Test Live API</span>
                </button>
              </div>

              {testStatus.state === 'ok' && (
                <div className="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-700/70 text-[11px] text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{testStatus.message}</span>
                </div>
              )}
              {testStatus.state === 'error' && (
                <div className="p-2.5 rounded-xl bg-red-950/60 border border-red-700/70 text-[11px] text-red-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{testStatus.message}</span>
                </div>
              )}

              <p className="text-[11px] text-slate-400 leading-relaxed">
                Note: Pairing keys are stored on this instance server. When self-hosting with Docker or Cloud Run, mount a persistent volume at <code className="text-slate-300 font-mono">/app/data</code> so keys survive restarts.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Map New Mobile App Form */}
      <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Plus className="w-4 h-4 text-cyan-400" />
          <span>Map Mobile App / Device to Account</span>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-950/50 border border-red-800/70 text-xs text-red-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-800/70 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleCreateMapping} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Mobile App / Device Label
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={label}
                onChange={e => setLabel(e.target.value)}
                placeholder="e.g. Executive iPhone App"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Mobile Framework / Platform
              </label>
              <select
                value={platform}
                onChange={e => setPlatform(e.target.value as MobileClientPlatform)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-cyan-500"
              >
                <option value="flutter">Flutter</option>
                <option value="react-native">React Native</option>
                <option value="android">Android (Kotlin)</option>
                <option value="ios">iOS (Swift)</option>
                <option value="other">REST / Custom</option>
              </select>
            </div>

            <div className="sm:col-span-5">
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Map to Account (Google Email)
              </label>
              <input
                type="email"
                required
                list="registered-account-emails"
                value={userEmail}
                onChange={e => handleSelectRegisteredEmail(e.target.value)}
                placeholder="user@gmail.com"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
              />
              <datalist id="registered-account-emails">
                {registeredUsers.map(u => (
                  <option key={u.email} value={u.email}>
                    {u.firebaseUid ? `${u.email} (UID linked)` : u.email}
                  </option>
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Bundle / Package ID (Optional)
              </label>
              <input
                type="text"
                maxLength={200}
                value={bundleId}
                onChange={e => setBundleId(e.target.value)}
                placeholder="com.timecrocs.mobile"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Firebase UID (Auto-captured on Sign-In)
              </label>
              <input
                type="text"
                maxLength={128}
                value={firebaseUid}
                onChange={e => setFirebaseUid(e.target.value)}
                placeholder="Optional — fills automatically on login"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Notes (Optional)
              </label>
              <input
                type="text"
                maxLength={500}
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Device or team environment"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoAllowUser}
                onChange={e => setAutoAllowUser(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-cyan-500"
              />
              <span>Automatically register email on the User Allowlist if not added yet</span>
            </label>

            <button
              type="submit"
              disabled={isCreating}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              {isCreating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
              <span>Generate Mobile Mapping &amp; Key</span>
            </button>
          </div>
        </form>
      </div>

      {/* Mapped Mobile Clients List */}
      <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-cyan-400" />
            <h4 className="text-sm font-semibold text-white">
              Mapped Mobile Apps ({clients.filter(c => c.enabled).length} active / {clients.length} total)
            </h4>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search device, email, UID..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="p-6 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
            <span>Loading mapped mobile apps...</span>
          </div>
        ) : filteredClients.length === 0 ? (
          <div className="p-6 rounded-xl bg-slate-950/70 border border-dashed border-slate-800 text-center space-y-1.5">
            <p className="text-xs font-medium text-slate-300">
              {clients.length === 0
                ? 'No mobile apps mapped yet.'
                : 'No mapped mobile apps match your search.'}
            </p>
            <p className="text-[11px] text-slate-500">
              Create a mobile mapping above to bind a mobile app key to an account and generate setup snippets.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredClients.map(item => {
              const isSelected = activeClient?.id === item.id;
              return (
                <div
                  key={item.id}
                  className={`p-3.5 rounded-xl border transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                    isSelected
                      ? 'bg-slate-950 border-cyan-500/60'
                      : 'bg-slate-950/85 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Smartphone className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span className="text-xs font-bold text-white">{item.label}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] font-mono text-cyan-300">
                        {PLATFORM_LABELS[item.platform]}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                          item.enabled
                            ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
                            : 'bg-red-950/70 text-red-300 border-red-800/60'
                        }`}
                      >
                        {item.enabled ? 'Active' : 'Suspended'}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                        {item.keyPrefix}…
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400 pl-5">
                      <span className="inline-flex items-center gap-1 text-slate-200 font-mono">
                        <Mail className="w-3 h-3 text-indigo-400" />
                        {item.userEmail}
                      </span>
                      <span>
                        UID:{' '}
                        {item.firebaseUid ? (
                          <code className="text-emerald-300 font-mono">{item.firebaseUid}</code>
                        ) : (
                          <span className="text-amber-300/90">Auto-links on first Google sign-in</span>
                        )}
                      </span>
                      {item.bundleId && (
                        <span className="font-mono text-slate-400">App ID: {item.bundleId}</span>
                      )}
                      {item.lastUsedAt && (
                        <span>Last API call: {new Date(item.lastUsedAt).toLocaleString()}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 pl-5 lg:pl-0">
                    <button
                      type="button"
                      onClick={() => setSelectedClientId(item.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-cyan-600 text-white border-cyan-500'
                          : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800'
                      }`}
                    >
                      {isSelected ? 'Selected in Guide' : 'Use in Guide'}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleRotateKey(item)}
                      title="Rotate pairing key"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] font-medium text-slate-300 cursor-pointer"
                    >
                      <RotateCw className="w-3 h-3 text-cyan-400" />
                      <span>Rotate Key</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleToggleEnabled(item)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                        item.enabled
                          ? 'bg-slate-900 hover:bg-amber-950/60 text-amber-300 border-slate-800 hover:border-amber-700/60'
                          : 'bg-emerald-950/60 hover:bg-emerald-900/70 text-emerald-300 border-emerald-700/60'
                      }`}
                    >
                      <Power className="w-3 h-3" />
                      <span>{item.enabled ? 'Suspend' : 'Enable'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPendingDeleteClient(item)}
                      title="Delete mobile mapping"
                      className="p-1.5 rounded-lg bg-slate-900 hover:bg-red-950/70 text-slate-400 hover:text-red-300 border border-slate-800 hover:border-red-800/70 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Interactive Mobile Integration Snippets */}
      <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-indigo-400" />
            <div>
              <h4 className="text-sm font-semibold text-white">
                Mobile Integration Setup {activeClient ? `— ${activeClient.label}` : ''}
              </h4>
              <p className="text-[11px] text-slate-400">
                Key-only self-hosted REST API (CRUD, delta sync, timers &amp; AI). Optional <code className="text-slate-300 font-mono">?source=firestore</code> remains available with a Firebase Google ID token.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={downloadConfigJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 cursor-pointer shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            <span>Export JSON Config</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['rest', 'REST Bootstrap + Data API'],
              ['flutter', 'Flutter'],
              ['react-native', 'React Native'],
              ['android', 'Android (Kotlin)'],
              ['ios', 'iOS (Swift)']
            ] as Array<[SnippetTab, string]>
          ).map(([tabId, title]) => (
            <button
              key={tabId}
              type="button"
              onClick={() => setActiveSnippetTab(tabId)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                activeSnippetTab === tabId
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-950 hover:bg-slate-800 text-slate-400 border border-slate-800'
              }`}
            >
              {title}
            </button>
          ))}
        </div>

        <div className="relative rounded-xl bg-slate-950 border border-slate-800 p-4 overflow-x-auto">
          <button
            type="button"
            onClick={() => void copyText('snippet', snippetContent)}
            className="absolute right-3 top-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-200 cursor-pointer"
          >
            {copiedId === 'snippet' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>{copiedId === 'snippet' ? 'Copied' : 'Copy'}</span>
          </button>
          <pre className="text-[11px] leading-relaxed font-mono text-slate-200 pr-20 whitespace-pre">
            {snippetContent}
          </pre>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(pendingDeleteClient)}
        title="Delete Mobile App Mapping?"
        itemName={pendingDeleteClient?.label}
        message="Are you sure you want to revoke and delete this mobile app mapping?"
        detail="Any mobile app using its pairing key will immediately lose access to /api/mobile/v1/* endpoints."
        confirmLabel="Delete Mapping"
        onCancel={() => setPendingDeleteClient(null)}
        onConfirm={async () => {
          if (pendingDeleteClient) {
            await handleDeleteClient(pendingDeleteClient);
          }
          setPendingDeleteClient(null);
        }}
      />
    </div>
  );
};
