import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Locale,
  DynamicSiteSettings,
  FeatureFlagsConfig,
  StoredFileRecord,
  translations,
} from '@kore-base/shared';
import { apiFetch } from '../api';
import { Upload, Trash2, ExternalLink, RefreshCw } from 'lucide-react';

interface SettingsViewProps {
  token: string;
  locale: Locale;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ token, locale }) => {
  const t = translations[locale];
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [flags, setFlags] = useState<FeatureFlagsConfig>({
    registrationEnabled: true,
    socialLoginEnabled: true,
    magicLinkEnabled: true,
    requireAdminMfa: false,
    maintenanceMode: false,
  });
  const [announcementBanner, setAnnouncementBanner] = useState('');
  const [publicHeadlinePt, setPublicHeadlinePt] = useState('');
  const [publicHeadlineEs, setPublicHeadlineEs] = useState('');
  const [publicHeadlineEn, setPublicHeadlineEn] = useState('');
  const [supportEmail, setSupportEmail] = useState('support@kore.dev');

  const [files, setFiles] = useState<StoredFileRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadSettingsAndFiles = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, filesRes] = await Promise.all([
        apiFetch('/api/settings', { headers: { Authorization: `Bearer ${token}` } }),
        apiFetch('/api/storage/files', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (settingsRes.ok) {
        const data = (await settingsRes.json()) as { settings: DynamicSiteSettings };
        setFlags(data.settings.flags);
        setAnnouncementBanner(data.settings.announcementBanner);
        setPublicHeadlinePt(data.settings.publicHeadlinePt);
        setPublicHeadlineEs(data.settings.publicHeadlineEs);
        setPublicHeadlineEn(data.settings.publicHeadlineEn);
        setSupportEmail(data.settings.supportEmail);
      }
      if (filesRes.ok) {
        const fData = (await filesRes.json()) as { files: StoredFileRecord[] };
        setFiles(fData.files || []);
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadSettingsAndFiles();
  }, [loadSettingsAndFiles]);

  const toggleFlag = (key: keyof FeatureFlagsConfig) => {
    setFlags((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedbackMsg(null);
    setErrorMsg(null);
    try {
      const res = await apiFetch('/api/settings', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          flags,
          announcementBanner,
          publicHeadlinePt,
          publicHeadlineEs,
          publicHeadlineEn,
          supportEmail,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not update settings');
      } else {
        setFeedbackMsg(
          `${t.settings.savedAndRevalidatedFeedback} (Webhook: ${data.webDelivered ? 'HTTP 200' : 'Offline'})`
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0];
    if (!chosen) return;
    setUploading(true);
    setErrorMsg(null);
    setFeedbackMsg(null);

    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(chosen);
      });

      const res = await apiFetch('/api/storage/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          filename: chosen.name,
          mimeType: chosen.type || 'application/octet-stream',
          dataBase64,
          scope: 'attachment',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Upload failed');
      } else {
        loadSettingsAndFiles();
      }
    } catch {
      setErrorMsg('Could not upload file');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteFile = async (id: string) => {
    setErrorMsg(null);
    const res = await apiFetch(`/api/storage/files/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setFiles((prev) => prev.filter((f) => f.id !== id));
    } else {
      const data = await res.json();
      setErrorMsg(data.error || 'Could not delete file');
    }
  };

  const flagRows: Array<{
    key: keyof FeatureFlagsConfig;
    label: string;
    desc: string;
  }> = [
    {
      key: 'registrationEnabled',
      label: t.settings.flagRegistration,
      desc: t.settings.flagRegistrationDesc,
    },
    {
      key: 'socialLoginEnabled',
      label: t.settings.flagSocialLogin,
      desc: t.settings.flagSocialLoginDesc,
    },
    {
      key: 'magicLinkEnabled',
      label: t.settings.flagMagicLink,
      desc: t.settings.flagMagicLinkDesc,
    },
    {
      key: 'requireAdminMfa',
      label: t.settings.flagRequireAdminMfa,
      desc: t.settings.flagRequireAdminMfaDesc,
    },
    {
      key: 'maintenanceMode',
      label: t.settings.flagMaintenance,
      desc: t.settings.flagMaintenanceDesc,
    },
  ];

  return (
    <div className="space-y-6 max-w-5xl">
      <h1 className="text-xl font-bold tracking-tight text-slate-900">{t.settings.title}</h1>

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-md bg-red-50 border border-red-200 text-xs font-medium text-red-700"
        >
          {errorMsg}
        </div>
      )}

      {feedbackMsg && (
        <div
          role="status"
          className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800"
        >
          {feedbackMsg}
        </div>
      )}

      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* 1. REAL-TIME FEATURE FLAGS */}
        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <h2 className="text-sm font-bold text-slate-900 pb-4 mb-4 border-b border-slate-200">
            {t.settings.flagsTitle}
          </h2>
          <div className="divide-y divide-slate-100">
            {flagRows.map((item) => {
              const enabled = flags[item.key];
              return (
                <div
                  key={item.key}
                  className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-900">{item.label}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{item.desc}</div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    onClick={() => toggleFlag(item.key)}
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      enabled ? 'bg-slate-900' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                        enabled ? 'translate-x-4.5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* 2. DYNAMIC PUBLIC SITE CONFIGURATION */}
        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 pb-4 border-b border-slate-200">
            {t.settings.publicSiteTitle}
          </h2>

          <div>
            <label
              htmlFor="settings-announcement"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              {t.settings.announcementLabel}
            </label>
            <input
              id="settings-announcement"
              type="text"
              maxLength={280}
              value={announcementBanner}
              onChange={(e) => setAnnouncementBanner(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="settings-h1-pt"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                {t.settings.headlinePtLabel}
              </label>
              <input
                id="settings-h1-pt"
                type="text"
                maxLength={200}
                placeholder="Kore Base"
                value={publicHeadlinePt}
                onChange={(e) => setPublicHeadlinePt(e.target.value)}
                className="w-full px-3.5 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="settings-h1-es"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                {t.settings.headlineEsLabel}
              </label>
              <input
                id="settings-h1-es"
                type="text"
                maxLength={200}
                placeholder="Kore Base"
                value={publicHeadlineEs}
                onChange={(e) => setPublicHeadlineEs(e.target.value)}
                className="w-full px-3.5 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="settings-h1-en"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                {t.settings.headlineEnLabel}
              </label>
              <input
                id="settings-h1-en"
                type="text"
                maxLength={200}
                placeholder="Kore Base"
                value={publicHeadlineEn}
                onChange={(e) => setPublicHeadlineEn(e.target.value)}
                className="w-full px-3.5 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-2">
            <div className="w-full sm:max-w-xs">
              <label
                htmlFor="settings-support-email"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                {t.settings.supportEmailLabel}
              </label>
              <input
                id="settings-support-email"
                type="email"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                className="w-full px-3.5 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
              />
            </div>

            <button
              type="submit"
              disabled={saving || loading}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium rounded-md transition-colors inline-flex items-center gap-2 cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${saving ? 'animate-spin' : ''}`} />
              <span>{t.settings.saveAndRevalidateButton}</span>
            </button>
          </div>
        </section>
      </form>

      {/* 3. OBJECT STORAGE MANAGER */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 flex-wrap">
          <h2 className="text-sm font-bold text-slate-900">{t.settings.storageTitle}</h2>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.pdf,.csv"
              onChange={handleFileChosen}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium rounded-md transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{t.settings.uploadAttachmentButton}</span>
            </button>
          </div>
        </div>

        {files.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">{t.settings.storageEmpty}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">File</th>
                  <th className="py-2 px-3 font-medium">Driver</th>
                  <th className="py-2 px-3 font-medium">MIME</th>
                  <th className="py-2 px-3 font-medium">Size</th>
                  <th className="py-2 pl-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {files.map((file) => (
                  <tr key={file.id}>
                    <td className="py-2.5 pr-3 font-medium text-slate-900">
                      <div>{file.originalName}</div>
                      <div className="font-mono text-[11px] text-slate-400">{file.ownerEmail}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono uppercase text-[11px] text-slate-600">
                      {file.driver}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                      {file.mimeType}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600">
                      {formatBytes(file.sizeBytes)}
                    </td>
                    <td className="py-2.5 pl-3 text-right space-x-2 whitespace-nowrap">
                      <a
                        href={file.publicUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Open</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleDeleteFile(file.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{t.settings.deleteFileButton}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
