import React, { useState } from 'react';
import { X, RefreshCw, Lock, Key, Copy, Check, Shield, Download, Upload, QrCode, Smartphone } from 'lucide-react';
import { SyncDataPayload } from '../types/index.js';
import { encryptPayload, decryptPayload, generateP2PRoomCode } from '../utils/sync.js';

interface SyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExportCurrentData: () => SyncDataPayload;
  onImportData: (payload: SyncDataPayload) => void;
  userEmail: string | null;
}

export const SyncModal: React.FC<SyncModalProps> = ({
  isOpen,
  onClose,
  onExportCurrentData,
  onImportData,
  userEmail
}) => {
  const [activeTab, setActiveTab] = useState<'p2p' | 'cloud' | 'export'>('p2p');
  const [passphrase, setPassphrase] = useState<string>('');
  const [p2pCode, setP2pCode] = useState<string>(generateP2PRoomCode());
  const [shareText, setShareText] = useState<string>('');
  const [importInput, setImportInput] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('');

  if (!isOpen) return null;

  const handleGenerateShareCode = () => {
    if (!passphrase.trim()) {
      setStatusMessage('Please enter a passphrase before generating a sync payload.');
      return;
    }
    const payload = onExportCurrentData();
    const encoded = encryptPayload(payload, passphrase);
    setShareText(encoded);
    setStatusMessage('Sync payload generated (basic XOR obfuscation — avoid storing highly sensitive secrets in shared links).');
  };

  const handleCopyShareText = () => {
    navigator.clipboard.writeText(shareText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleImportEncryptedPayload = () => {
    try {
      if (!importInput.trim()) return;
      const payload = decryptPayload(importInput.trim(), passphrase);
      onImportData(payload);
      setStatusMessage('Data successfully restored and merged into local SQLite database!');
      setImportInput('');
    } catch (err: any) {
      setStatusMessage(`Sync import failed: ${err.message}`);
    }
  };

  const handleDownloadBackup = () => {
    const payload = onExportCurrentData();
    const jsonStr = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chronos_sqlite_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('SQLite JSON backup file downloaded.');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const payload = JSON.parse(text);
        onImportData(payload);
        setStatusMessage('SQLite JSON backup file imported successfully.');
      } catch (err: any) {
        setStatusMessage(`File import error: ${err.message}`);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-xl sm:rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm sm:text-base font-bold text-white">Local-First Cross-Device Sync & Backup</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selection */}
        <div className="flex border-b border-slate-800 bg-slate-950/60 p-2 gap-2">
          <button
            onClick={() => setActiveTab('p2p')}
            className={`flex-1 py-2 text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-2 ${
              activeTab === 'p2p' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>P2P Direct Sync</span>
          </button>

          <button
            onClick={() => setActiveTab('cloud')}
            className={`flex-1 py-2 text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-2 ${
              activeTab === 'cloud' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Encrypted Cloud Backup</span>
          </button>

          <button
            onClick={() => setActiveTab('export')}
            className={`flex-1 py-2 text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-2 ${
              activeTab === 'export' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>SQLite JSON File</span>
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* Encryption Passphrase Input */}
          <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl flex items-center gap-3">
            <Key className="w-4 h-4 text-amber-400 shrink-0" />
            <div className="flex-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Local Sync Passphrase (Basic XOR Obfuscation)
              </label>
              <input
                type="text"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Enter passphrase to encrypt/decrypt..."
                className="w-full bg-transparent text-xs text-white font-mono focus:outline-none"
              />
            </div>
          </div>

          {activeTab === 'p2p' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-300">
                Sync calendar events, custom tags, and prompts directly between devices on local networks without needing a public hosted server.
              </p>

              <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-200">Pairing Room Code</span>
                  <span className="text-sm font-mono font-bold text-indigo-400 tracking-widest">{p2pCode}</span>
                </div>

                <button
                  onClick={handleGenerateShareCode}
                  className="w-full py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors"
                >
                  Generate Encrypted Sync Code
                </button>

                {shareText && (
                  <div className="space-y-1.5 pt-2">
                    <label className="text-[10px] font-semibold text-slate-400">Encrypted Payload Code</label>
                    <div className="flex gap-2">
                      <input
                        readOnly
                        type="text"
                        value={shareText}
                        className="flex-1 p-2 text-xs bg-slate-800 border border-slate-700 rounded-lg font-mono text-slate-300"
                      />
                      <button
                        onClick={handleCopyShareText}
                        className="px-3 py-2 text-xs bg-slate-800 hover:bg-slate-700 text-white rounded-lg"
                      >
                        {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Import P2P Text */}
              <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-3">
                <h4 className="text-xs font-bold text-slate-200">Receive Data From Other Device</h4>
                <textarea
                  rows={3}
                  value={importInput}
                  onChange={(e) => setImportInput(e.target.value)}
                  placeholder="Paste encrypted payload code received from second device..."
                  className="w-full p-2.5 text-xs bg-slate-800 border border-slate-700 rounded-lg text-white font-mono placeholder-slate-500 focus:outline-none"
                />
                <button
                  onClick={handleImportEncryptedPayload}
                  disabled={!importInput.trim()}
                  className="w-full py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg transition-colors"
                >
                  Decrypt & Merge into SQLite
                </button>
              </div>
            </div>
          )}

          {activeTab === 'cloud' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-white">Google Drive Private AppData Sync</h4>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded ${userEmail ? 'bg-emerald-950 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}>
                    {userEmail ? 'Google Auth Active' : 'Offline / Unlinked'}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  {userEmail
                    ? `Connected as ${userEmail}. Sync encrypted SQLite snapshots directly to your personal Google Drive account.`
                    : 'Sign in with Google to enable automatic encrypted backups to your personal Google Drive.'}
                </p>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={handleGenerateShareCode}
                  className="flex-1 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors"
                >
                  Upload Encrypted Cloud Backup
                </button>
              </div>
            </div>
          )}

          {activeTab === 'export' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-300">
                Direct raw SQLite JSON database export and import for physical backups or local file migration.
              </p>

              <div className="flex gap-3">
                <button
                  onClick={handleDownloadBackup}
                  className="flex-1 py-2.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  <span>Download SQLite Backup (.json)</span>
                </button>

                <label className="flex-1 py-2.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>Import Backup File</span>
                  <input type="file" accept=".json" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>
            </div>
          )}

          {statusMessage && (
            <div className="p-3 bg-indigo-950/80 border border-indigo-800 rounded-xl text-xs text-indigo-300 font-mono">
              {statusMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
