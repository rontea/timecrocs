import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  UserPlus,
  Trash2,
  Lock,
  CheckCircle2,
  AlertCircle,
  Mail,
  Loader2,
  Power,
  Search,
  Users,
  RefreshCw
} from 'lucide-react';
import { AllowedUserItem } from '../types/index.js';
import { ConfirmModal } from './ConfirmModal.js';
import {
  subscribeAllowedUsersCloud,
  addAllowedUserCloud,
  toggleAllowedUserCloud,
  removeAllowedUserCloud
} from '../firebase/firestoreService.js';

const EMAIL_ID_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

function normalizeEmailId(email: string): string {
  return (email || '').trim().toLowerCase();
}

function isValidEmailAddress(email: string): boolean {
  const normalized = normalizeEmailId(email);
  return normalized.length >= 3 && normalized.length <= 320 && EMAIL_ID_REGEX.test(normalized);
}

interface SuperAdminPanelProps {
  adminToken: string;
  adminUsername: string;
  cloudAdmin?: {
    uid: string;
    email: string;
  };
  onSessionExpired?: () => void;
  onLockPortal?: () => void;
}

export const SuperAdminPanel: React.FC<SuperAdminPanelProps> = ({
  adminToken,
  adminUsername,
  cloudAdmin,
  onSessionExpired,
  onLockPortal
}) => {
  const [allowedUsers, setAllowedUsers] = useState<AllowedUserItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [addSuccess, setAddSuccess] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [pendingRemoveUser, setPendingRemoveUser] = useState<AllowedUserItem | null>(null);

  const loadAllowedUsers = useCallback(async () => {
    if (cloudAdmin) {
      // Cloud Firestore mode uses a live onSnapshot subscription below
      return;
    }
    setIsLoading(true);
    setAddError(null);
    try {
      const res = await fetch('/api/super-admin/allowed-users', {
        headers: {
          Authorization: `Bearer ${adminToken}`
        }
      });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        users?: AllowedUserItem[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load registered users.');
      }
      setAllowedUsers(Array.isArray(data.users) ? data.users : []);
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Unable to fetch registered users.');
    } finally {
      setIsLoading(false);
    }
  }, [adminToken, cloudAdmin, onSessionExpired]);

  useEffect(() => {
    if (cloudAdmin) {
      setIsLoading(true);
      setAddError(null);
      const unsub = subscribeAllowedUsersCloud(
        cloudAdmin.email,
        items => {
          setAllowedUsers(items);
          setIsLoading(false);
        },
        err => {
          setAddError(err.message || 'Unable to load registered users from Firestore.');
          setIsLoading(false);
        }
      );
      return unsub;
    }
    void loadAllowedUsers();
  }, [cloudAdmin, loadAllowedUsers]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allowedUsers;
    return allowedUsers.filter(
      u =>
        u.email.toLowerCase().includes(q) ||
        (u.notes && u.notes.toLowerCase().includes(q)) ||
        u.role.toLowerCase().includes(q)
    );
  }, [allowedUsers, searchQuery]);

  const activeCount = allowedUsers.filter(u => u.enabled).length;

  const handleAddEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    setAddSuccess(null);

    const normalized = normalizeEmailId(newEmail);
    if (!isValidEmailAddress(normalized)) {
      setAddError('Enter a valid email address for the user.');
      return;
    }

    setIsAdding(true);
    try {
      if (cloudAdmin) {
        await addAllowedUserCloud(
          cloudAdmin.uid,
          cloudAdmin.email,
          normalized,
          'user',
          newNotes.trim() || undefined,
          cloudAdmin.email
        );
        setNewEmail('');
        setNewNotes('');
        setAddSuccess(`${normalized} is now registered and has access to the main system (/).`);
        return;
      }

      const res = await fetch('/api/super-admin/allowed-users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({
          email: normalized,
          role: 'user',
          notes: newNotes.trim() || undefined
        })
      });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        user?: AllowedUserItem;
        error?: string;
      };
      if (!res.ok || !data.user) {
        throw new Error(data.error || 'Failed to register user.');
      }

      setAllowedUsers(prev => {
        const idx = prev.findIndex(u => u.email === data.user!.email);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = data.user!;
          return next;
        }
        return [data.user!, ...prev].sort((a, b) => a.email.localeCompare(b.email));
      });

      setNewEmail('');
      setNewNotes('');
      setAddSuccess(`${normalized} is now registered and has access to the main system (/).`);
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Failed to register user.');
    } finally {
      setIsAdding(false);
    }
  };

  const handleToggleEnabled = async (item: AllowedUserItem) => {
    setAddError(null);
    setAddSuccess(null);
    try {
      if (cloudAdmin) {
        await toggleAllowedUserCloud(item.email, !item.enabled);
        return;
      }

      const res = await fetch(`/api/super-admin/allowed-users/${encodeURIComponent(item.email)}`, {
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
        user?: AllowedUserItem;
        error?: string;
      };
      if (!res.ok || !data.user) {
        throw new Error(data.error || 'Failed to update user access.');
      }
      setAllowedUsers(prev => prev.map(u => (u.email === item.email ? data.user! : u)));
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Failed to update access state.');
    }
  };

  const handleRemoveUser = async (item: AllowedUserItem) => {
    setAddError(null);
    setAddSuccess(null);
    try {
      if (cloudAdmin) {
        await removeAllowedUserCloud(item.email);
        return;
      }

      const res = await fetch(`/api/super-admin/allowed-users/${encodeURIComponent(item.email)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${adminToken}`
        }
      });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to remove user.');
      }
      setAllowedUsers(prev => prev.filter(u => u.email !== item.email));
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Failed to remove allowed user.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">User Registration &amp; Main Access Control</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Register users here to grant them access to the main timecrocs system (<span className="font-mono text-slate-300">/</span>). Signed in as <span className="font-mono text-slate-200">{adminUsername}</span>.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadAllowedUsers()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-300 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          {onLockPortal && (
            <button
              type="button"
              onClick={onLockPortal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-300 shrink-0 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              <span>Lock Admin</span>
            </button>
          )}
        </div>
      </div>

      {/* Register Allowed User Form */}
      <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <UserPlus className="w-4 h-4 text-indigo-400" />
          <span>Register User for Main System Access</span>
        </div>

        {addError && (
          <div className="p-3 rounded-xl bg-red-950/50 border border-red-800/70 text-xs text-red-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{addError}</span>
          </div>
        )}

        {addSuccess && (
          <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-800/70 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{addSuccess}</span>
          </div>
        )}

        <form onSubmit={handleAddEmail} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5">
            <label className="block text-[11px] font-medium text-slate-400 mb-1">
              User Google / Gmail Address
            </label>
            <input
              type="email"
              required
              value={newEmail}
              onChange={e => setNewEmail(e.target.value)}
              placeholder="user@gmail.com"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="sm:col-span-5">
            <label className="block text-[11px] font-medium text-slate-400 mb-1">
              Name / Department Note (Optional)
            </label>
            <input
              type="text"
              value={newNotes}
              onChange={e => setNewNotes(e.target.value)}
              placeholder="e.g. Operations Lead"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={isAdding}
              className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              {isAdding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
              <span>Register User</span>
            </button>
          </div>
        </form>
      </div>

      {/* Allowed Users List */}
      <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-slate-400" />
            <h4 className="text-sm font-semibold text-white">
              Registered Users ({activeCount} active / {allowedUsers.length} total)
            </h4>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search registered emails..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="p-6 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
            <span>Loading registered users...</span>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-6 rounded-xl bg-slate-950/70 border border-dashed border-slate-800 text-center space-y-1.5">
            <p className="text-xs font-medium text-slate-300">
              {allowedUsers.length === 0
                ? 'No users are registered for main system access yet.'
                : 'No registered users match your search.'}
            </p>
            <p className="text-[11px] text-slate-500">
              {allowedUsers.length === 0
                ? 'Register an email address above to grant access to the main timecrocs application (/).'
                : 'Try clearing the search box to see all registered users.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredUsers.map(item => (
              <div
                key={item.email}
                className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Mail className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    <span className="text-xs font-mono font-semibold text-white truncate">
                      {item.email}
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
                  </div>
                  {item.notes && (
                    <p className="text-[11px] text-slate-400 pl-5 truncate">{item.notes}</p>
                  )}
                  {item.firebaseUid && (
                    <p className="text-[10px] font-mono text-cyan-300/80 pl-5 truncate">
                      Firebase UID: {item.firebaseUid}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleEnabled(item)}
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
                    onClick={() => setPendingRemoveUser(item)}
                    title="Remove user access"
                    className="p-1.5 rounded-lg bg-slate-900 hover:bg-red-950/70 text-slate-400 hover:text-red-300 border border-slate-800 hover:border-red-800/70 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={Boolean(pendingRemoveUser)}
        title="Remove Registered User?"
        itemName={pendingRemoveUser?.email}
        message="Are you sure you want to remove this user from the main system allowlist?"
        detail="They will no longer be able to sign in to the main application unless re-registered."
        confirmLabel="Remove User"
        onCancel={() => setPendingRemoveUser(null)}
        onConfirm={async () => {
          if (pendingRemoveUser) {
            await handleRemoveUser(pendingRemoveUser);
          }
          setPendingRemoveUser(null);
        }}
      />
    </div>
  );
};
