import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  ImagePlus,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { AdminOverview, MemoryStatus } from '../types/cardiomania';
import { EditorialImage } from './EcgIllustrations';

interface AdminDashboardModalProps {
  open: boolean;
  adminToken: string | null;
  onTokenChange: (token: string | null) => void;
  onDataMutated: () => void;
  onClose: () => void;
}

type AdminTab = 'moderation' | 'categories' | 'photos';

export function AdminDashboardModal({
  open,
  adminToken,
  onTokenChange,
  onDataMutated,
  onClose,
}: AdminDashboardModalProps) {
  const [statusLoading, setStatusLoading] = useState(false);
  const [envConfigured, setEnvConfigured] = useState(false);
  const [claimed, setClaimed] = useState(false);
  const [storageMode, setStorageMode] = useState<'postgres' | 'sqlite' | 'tmp-sqlite' | null>(null);

  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('moderation');
  const [statusFilter, setStatusFilter] = useState<'all' | MemoryStatus>('all');
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Category creation state
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  const fetchAuthStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const res = await fetch('/api/admin/status');
      if (!res.ok) return;
      const data = (await res.json()) as {
        envConfigured: boolean;
        claimed: boolean;
        storageMode?: 'postgres' | 'sqlite' | 'tmp-sqlite';
      };
      setEnvConfigured(data.envConfigured);
      setClaimed(data.claimed);
      if (data.storageMode) setStorageMode(data.storageMode);
    } catch {
      // Ignore quietly
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const fetchOverview = useCallback(
    async (token: string) => {
      setLoadingOverview(true);
      setOverviewError(null);
      try {
        const res = await fetch('/api/admin/overview', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          onTokenChange(null);
          setAuthError('Session expirée ou clé serveur renouvelée. Veuillez vous reconnecter.');
          return;
        }
        const payload = (await res.json().catch(() => null)) as
          | (AdminOverview & { error?: string })
          | null;
        if (!res.ok || !payload || !payload.stats) {
          throw new Error(payload?.error || 'Impossible de charger le tableau de bord administrateur.');
        }
        setOverview(payload);
      } catch (err) {
        setOverviewError(
          err instanceof Error ? err.message : 'Erreur réseau lors du chargement du tableau de bord.',
        );
      } finally {
        setLoadingOverview(false);
      }
    },
    [onTokenChange],
  );

  useEffect(() => {
    if (!open) return;
    fetchAuthStatus();
    if (adminToken) {
      fetchOverview(adminToken);
    } else {
      setOverview(null);
      setOverviewError(null);
    }
  }, [open, adminToken, fetchAuthStatus, fetchOverview]);

  if (!open) return null;

  const needsFirstRunClaim = !envConfigured && !claimed;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const endpoint = needsFirstRunClaim ? '/api/admin/claim' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const payload = (await res.json().catch(() => null)) as { token?: string; error?: string } | null;
      if (!res.ok || !payload?.token) {
        throw new Error(payload?.error || 'Authentification refusée.');
      }
      setPassword('');
      onTokenChange(payload.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Erreur de connexion.');
    } finally {
      setAuthBusy(false);
    }
  };

  const authedFetch = async (url: string, options: RequestInit = {}) => {
    if (!adminToken) return null;
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
        ...(options.headers || {}),
      },
    });
    if (res.status === 401) {
      onTokenChange(null);
      return null;
    }
    return res;
  };

  const handleMemoryStatus = async (id: string, status: MemoryStatus) => {
    const res = await authedFetch(`/api/admin/memories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res?.ok && adminToken) {
      await fetchOverview(adminToken);
      onDataMutated();
    }
  };

  const handleDeleteMemory = async (id: string) => {
    const res = await authedFetch(`/api/admin/memories/${id}`, { method: 'DELETE' });
    if (res?.ok && adminToken) {
      await fetchOverview(adminToken);
      onDataMutated();
    }
  };

  const handleToggleAutoApprove = async () => {
    if (!overview) return;
    const res = await authedFetch('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({ autoApprove: !overview.autoApprove }),
    });
    if (res?.ok && adminToken) {
      await fetchOverview(adminToken);
      onDataMutated();
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionMsg(null);
    const res = await authedFetch('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({ label: newCatLabel, description: newCatDesc }),
    });
    if (!res) return;
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setActionMsg(data.error || 'Impossible de créer la catégorie.');
      return;
    }
    setNewCatLabel('');
    setNewCatDesc('');
    if (adminToken) {
      await fetchOverview(adminToken);
      onDataMutated();
    }
  };

  const handleDeleteCategory = async (id: string) => {
    setActionMsg(null);
    const res = await authedFetch(`/api/admin/categories/${id}`, { method: 'DELETE' });
    if (!res) return;
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setActionMsg(data.error || 'Suppression impossible.');
      return;
    }
    if (adminToken) {
      await fetchOverview(adminToken);
      onDataMutated();
    }
  };

  const handleDeletePhoto = async (filename: string) => {
    const res = await authedFetch(`/api/admin/photos/${encodeURIComponent(filename)}`, {
      method: 'DELETE',
    });
    if (res?.ok && adminToken) {
      await fetchOverview(adminToken);
      onDataMutated();
    }
  };

  const uploadAdminImageFile = async (file: File): Promise<string> => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      throw new Error('Format non supporté (JPG, PNG ou WebP uniquement).');
    }
    if (file.size > 4 * 1024 * 1024) {
      throw new Error('L’image dépasse 4 Mo.');
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Impossible de lire le fichier.'));
      reader.readAsDataURL(file);
    });
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: file.name, dataUrl }),
    });
    const payload = (await res.json()) as { photoUrl?: string; error?: string };
    if (!res.ok || !payload.photoUrl) {
      throw new Error(payload.error || 'Échec du téléversement.');
    }
    return payload.photoUrl;
  };

  const handleSitePhotoFile = async (slot: 'hero' | 'tribute', file: File | undefined) => {
    if (!file) return;
    setActionMsg(null);
    try {
      const photoUrl = await uploadAdminImageFile(file);
      const res = await authedFetch('/api/admin/site-photos', {
        method: 'PUT',
        body: JSON.stringify({ slot, photoUrl }),
      });
      if (!res?.ok) throw new Error('Impossible de mettre à jour la photo du site.');
      if (adminToken) {
        await fetchOverview(adminToken);
        onDataMutated();
      }
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Erreur lors du changement de photo.');
    }
  };

  const handleResetSitePhoto = async (slot: 'hero' | 'tribute') => {
    setActionMsg(null);
    const res = await authedFetch('/api/admin/site-photos', {
      method: 'PUT',
      body: JSON.stringify({ slot, photoUrl: null }),
    });
    if (res?.ok && adminToken) {
      await fetchOverview(adminToken);
      onDataMutated();
    }
  };

  const handleMemoryPhotoFile = async (memoryId: string, file: File | undefined) => {
    if (!file) return;
    setActionMsg(null);
    try {
      const photoUrl = await uploadAdminImageFile(file);
      const res = await authedFetch(`/api/admin/memories/${memoryId}`, {
        method: 'PATCH',
        body: JSON.stringify({ photo_url: photoUrl }),
      });
      if (!res?.ok) throw new Error('Impossible de modifier la photo de cette publication.');
      if (adminToken) {
        await fetchOverview(adminToken);
        onDataMutated();
      }
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Erreur lors de la modification.');
    }
  };

  const handleRemoveMemoryPhoto = async (memoryId: string) => {
    setActionMsg(null);
    const res = await authedFetch(`/api/admin/memories/${memoryId}`, {
      method: 'PATCH',
      body: JSON.stringify({ photo_url: null }),
    });
    if (res?.ok && adminToken) {
      await fetchOverview(adminToken);
      onDataMutated();
    }
  };

  const filteredMemories =
    overview?.memories.filter((m) => statusFilter === 'all' || m.status === statusFilter) || [];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1F1216]/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Gestion privée Cardio P2 vitalia"
      onClick={() => {
        if (!adminToken) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92vh] bg-[#FFF9F5] border border-[#D9B98C]/60 rounded-xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#701D35] text-[#FFF9F5] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-[#D9B98C]" aria-hidden="true" />
            <h2 className="font-serif text-xl sm:text-2xl font-semibold">
              Modération &amp; Administration
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {adminToken && (
              <button
                type="button"
                onClick={() => onTokenChange(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#531326] hover:bg-[#C83E55] rounded-md transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Déconnexion</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-[#531326] hover:bg-[#C83E55] flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Fermer l’espace administrateur"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8">
          {!adminToken ? (
            <div className="max-w-md mx-auto py-8">
              {statusLoading ? (
                <p className="text-center text-sm text-[#701D35]">Vérification de l’accès…</p>
              ) : (
                <form onSubmit={handleAuthSubmit} className="space-y-5">
                  <div className="text-center">
                    <h3 className="font-serif text-2xl font-semibold text-[#701D35]">
                      {needsFirstRunClaim
                        ? 'Initialiser votre espace privé'
                        : 'Gestion privée — Cardio P2 vitalia'}
                    </h3>
                    <p className="mt-2 text-sm text-[#1F1216]/75 leading-relaxed">
                      {needsFirstRunClaim
                        ? 'Aucun mot de passe n’est encore configuré. Définissez votre mot de passe personnel (min. 6 caractères) pour gérer les publications.'
                        : 'Saisissez votre mot de passe pour modérer les publications et gérer l’album.'}
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-password-input"
                      className="block text-sm font-medium text-[#1F1216] mb-1.5"
                    >
                      Mot de passe administrateur
                    </label>
                    <input
                      id="admin-password-input"
                      type="password"
                      required
                      minLength={needsFirstRunClaim ? 6 : 1}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-4 py-2.5 text-sm rounded-md border border-[#D9B98C]/70 bg-white focus:outline-none focus:border-[#701D35]"
                    />
                  </div>

                  {storageMode === 'tmp-sqlite' && (
                    <div className="p-3.5 rounded-md bg-[#F5DDE2]/60 border border-[#C83E55]/30 text-xs text-[#701D35] leading-relaxed">
                      Vercel sans base distante détecté : ajoutez une base PostgreSQL (ex. Neon dans Vercel Storage) et la variable <code className="font-mono">ADMIN_PASSCODE</code> pour conserver définitivement les souvenirs, photos et réglages.
                    </div>
                  )}

                  {authError && (
                    <p role="alert" className="text-sm text-[#C83E55]">
                      {authError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full py-3 text-sm font-semibold text-[#FFF9F5] bg-[#701D35] hover:bg-[#531326] rounded-md transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {authBusy
                      ? 'Validation…'
                      : needsFirstRunClaim
                        ? 'Créer l’accès administrateur'
                        : 'Accéder à la modération'}
                  </button>
                </form>
              )}
            </div>
          ) : loadingOverview && !overview ? (
            <p className="text-center py-12 text-sm text-[#701D35]">Chargement du tableau de bord…</p>
          ) : overviewError && !overview ? (
            <div className="max-w-md mx-auto py-12 text-center space-y-4">
              <p role="alert" className="text-sm text-[#C83E55]">
                {overviewError}
              </p>
              <button
                type="button"
                onClick={() => adminToken && fetchOverview(adminToken)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#FFF9F5] bg-[#701D35] hover:bg-[#531326] rounded-md cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Réessayer</span>
              </button>
            </div>
          ) : overview ? (
            <div className="space-y-6">
              {/* Top Settings & Storage Status Bar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-lg bg-white border border-[#D9B98C]/45">
                <div className="flex items-center gap-3 text-xs text-[#1F1216]/75">
                  <Database className="w-4 h-4 text-[#701D35]" aria-hidden="true" />
                  <span>
                    Stockage actif :{' '}
                    <strong className="text-[#701D35]">
                      {overview.storageMode === 'postgres'
                        ? 'PostgreSQL cloud (persistant)'
                        : overview.storageMode === 'tmp-sqlite'
                          ? 'Temporaire Vercel (/tmp — connectez Postgres dans Vercel Storage)'
                          : 'Base SQLite serveur (persistante)'}
                    </strong>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleToggleAutoApprove}
                    className={`px-3.5 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                      overview.autoApprove
                        ? 'bg-[#701D35] text-[#FFF9F5] border-[#701D35]'
                        : 'bg-[#FFF9F5] text-[#701D35] border-[#701D35]/35 hover:bg-[#F5DDE2]/40'
                    }`}
                  >
                    {overview.autoApprove
                      ? 'Mode soirée en direct : Activé (publication immédiate)'
                      : 'Modération manuelle : Activée'}
                  </button>

                  <button
                    type="button"
                    onClick={() => adminToken && fetchOverview(adminToken)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#701D35] border border-[#D9B98C]/60 rounded-md hover:bg-[#F5DDE2]/35 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Actualiser</span>
                  </button>
                </div>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  { label: 'Total souvenirs', value: overview.stats.totalMemories },
                  { label: 'En attente', value: overview.stats.pendingMemories },
                  { label: 'Publiés', value: overview.stats.approvedMemories },
                  { label: 'Refusés', value: overview.stats.rejectedMemories },
                  { label: 'Photos', value: overview.stats.totalPhotos },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="p-3.5 rounded-lg bg-white border border-[#D9B98C]/40"
                  >
                    <p className="text-[11px] uppercase tracking-wider text-[#1F1216]/55">
                      {stat.label}
                    </p>
                    <p className="mt-1 font-mono tabular-nums text-2xl font-medium text-[#701D35]">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Navigation Tabs */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-[#D9B98C]/40">
                {(
                  [
                    ['moderation', 'Publications'],
                    ['photos', 'Photos'],
                    ['categories', 'Catégories'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setActiveTab(key);
                      setActionMsg(null);
                    }}
                    className={`px-4 py-2 text-xs font-semibold rounded-t-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === key
                        ? 'bg-[#701D35] text-[#FFF9F5]'
                        : 'text-[#701D35]/75 hover:bg-[#F5DDE2]/45'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {actionMsg && (
                <p className="text-sm text-[#C83E55] bg-[#F5DDE2]/45 px-4 py-2.5 rounded-md">
                  {actionMsg}
                </p>
              )}

              {/* Tab 1: Moderation */}
              {activeTab === 'moderation' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {(
                      [
                        ['all', 'Tous'],
                        ['pending', 'En attente'],
                        ['approved', 'Publiés'],
                        ['rejected', 'Refusés'],
                      ] as const
                    ).map(([st, lbl]) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                          statusFilter === st
                            ? 'bg-[#C83E55] text-white'
                            : 'bg-white border border-[#D9B98C]/50 text-[#1F1216]/75'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  {filteredMemories.length === 0 ? (
                    <p className="py-10 text-center text-sm text-[#1F1216]/60">
                      Aucun souvenir dans cette vue.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {filteredMemories.map((mem) => (
                        <div
                          key={mem.id}
                          className="p-4 rounded-lg bg-white border border-[#D9B98C]/45 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                        >
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#701D35]/80">
                              <span className="font-semibold">
                                {mem.is_anonymous || !mem.author_name ? 'Anonyme' : mem.author_name}
                              </span>
                              <span>·</span>
                              <span>{mem.category_slug}</span>
                              <span>·</span>
                              <span className="font-medium">
                                {mem.status === 'approved'
                                  ? 'Publié'
                                  : mem.status === 'pending'
                                    ? 'En attente'
                                    : 'Refusé'}
                              </span>
                            </div>
                            <p className="text-sm text-[#1F1216] whitespace-pre-wrap">{mem.message}</p>
                            {mem.photo_url && (
                              <div className="pt-2">
                                <EditorialImage
                                  src={mem.photo_url}
                                  alt="Photo jointe"
                                  className="h-24 w-32 object-cover rounded-md border border-[#D9B98C]/40"
                                />
                              </div>
                            )}

                            <div className="pt-2 flex flex-wrap items-center gap-2">
                              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#701D35] border border-[#D9B98C]/60 rounded-md hover:bg-[#F5DDE2]/40 cursor-pointer">
                                <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{mem.photo_url ? 'Changer photo' : 'Ajouter photo'}</span>
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  onChange={(e) => {
                                    handleMemoryPhotoFile(mem.id, e.target.files?.[0]);
                                    e.target.value = '';
                                  }}
                                  className="sr-only"
                                />
                              </label>
                              {mem.photo_url && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveMemoryPhoto(mem.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#C83E55] border border-[#C83E55]/30 rounded-md hover:bg-[#F5DDE2]/45 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Retirer photo</span>
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {mem.status !== 'approved' && (
                              <button
                                type="button"
                                onClick={() => handleMemoryStatus(mem.id, 'approved')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#701D35] text-white rounded-md hover:bg-[#531326] cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Approuver</span>
                              </button>
                            )}
                            {mem.status !== 'rejected' && (
                              <button
                                type="button"
                                onClick={() => handleMemoryStatus(mem.id, 'rejected')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-[#D9B98C]/70 text-[#701D35] rounded-md hover:bg-[#F5DDE2]/50 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Refuser</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteMemory(mem.id)}
                              className="p-2 text-[#C83E55] hover:bg-[#F5DDE2]/60 rounded-md cursor-pointer"
                              aria-label="Supprimer définitivement"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: Categories */}
              {activeTab === 'categories' && (
                <div className="space-y-6">
                  <form
                    onSubmit={handleCreateCategory}
                    className="p-4 rounded-lg bg-white border border-[#D9B98C]/45 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
                  >
                    <div className="flex-1">
                      <label className="block text-xs font-medium text-[#1F1216] mb-1">
                        Nouvelle catégorie
                      </label>
                      <input
                        type="text"
                        required
                        value={newCatLabel}
                        onChange={(e) => setNewCatLabel(e.target.value)}
                        placeholder="Ex. : Moments de stage"
                        className="w-full px-3 py-2 text-sm border border-[#D9B98C]/60 rounded-md"
                      />
                    </div>
                    <div className="flex-1">
                      <label className="block text-xs font-medium text-[#1F1216] mb-1">
                        Description (optionnel)
                      </label>
                      <input
                        type="text"
                        value={newCatDesc}
                        onChange={(e) => setNewCatDesc(e.target.value)}
                        placeholder="Courte description"
                        className="w-full px-3 py-2 text-sm border border-[#D9B98C]/60 rounded-md"
                      />
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#701D35] rounded-md cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Ajouter</span>
                    </button>
                  </form>

                  <div className="space-y-2">
                    {overview.categories.map((cat) => (
                      <div
                        key={cat.id}
                        className="p-3.5 rounded-lg bg-white border border-[#D9B98C]/40 flex items-center justify-between gap-4"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#701D35]">{cat.label}</p>
                          <p className="text-xs text-[#1F1216]/60">{cat.description}</p>
                        </div>
                        {cat.is_system === 0 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(cat.id)}
                            className="p-2 text-[#C83E55] hover:bg-[#F5DDE2]/50 rounded-md cursor-pointer"
                            aria-label={`Supprimer ${cat.label}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab 3: Photos */}
              {activeTab === 'photos' && (
                <div className="space-y-8">
                  {/* Site Showcase Photos */}
                  <div>
                    <h3 className="font-serif text-xl font-semibold text-[#701D35] mb-3">
                      Photos principales affichées sur le site
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {[
                        {
                          slot: 'hero' as const,
                          title: 'Photo d’accueil (Hero)',
                          url: overview.heroPhotoUrl,
                        },
                        {
                          slot: 'tribute' as const,
                          title: 'Photo Hommage aux enseignants',
                          url: overview.tributePhotoUrl,
                        },
                      ].map((item) => (
                        <div
                          key={item.slot}
                          className="rounded-lg bg-white border border-[#D9B98C]/50 overflow-hidden flex flex-col"
                        >
                          <EditorialImage
                            src={item.url}
                            alt={item.title}
                            className="w-full h-44 object-cover"
                          />
                          <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                            <p className="text-sm font-semibold text-[#701D35]">{item.title}</p>
                            <div className="flex items-center gap-2">
                              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#FFF9F5] bg-[#701D35] hover:bg-[#531326] rounded-md cursor-pointer">
                                <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Changer</span>
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  onChange={(e) => {
                                    handleSitePhotoFile(item.slot, e.target.files?.[0]);
                                    e.target.value = '';
                                  }}
                                  className="sr-only"
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => handleResetSitePhoto(item.slot)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#701D35] border border-[#D9B98C]/60 hover:bg-[#F5DDE2]/40 rounded-md cursor-pointer"
                                title="Rétablir la photo par défaut"
                              >
                                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Défaut</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Uploaded Memory Photos Gallery */}
                  <div>
                    <h3 className="font-serif text-xl font-semibold text-[#701D35] mb-3">
                      Galerie des photos téléversées
                    </h3>
                    {overview.photos.length === 0 ? (
                      <p className="py-8 text-center text-sm text-[#1F1216]/60 bg-white rounded-lg border border-[#D9B98C]/40">
                        Aucune photo téléversée pour le moment.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                        {overview.photos.map((photo) => (
                          <div
                            key={photo.filename}
                            className="rounded-lg bg-white border border-[#D9B98C]/45 overflow-hidden"
                          >
                            <EditorialImage
                              src={photo.url}
                              alt={photo.filename}
                              className="w-full h-40 object-cover"
                            />
                            <div className="p-3 flex items-center justify-between gap-2 text-xs">
                              <div className="min-w-0">
                                <p className="truncate font-mono text-[#1F1216]/75">
                                  {(photo.sizeBytes / 1024).toFixed(0)} Ko
                                </p>
                                <p className="text-[#701D35]">
                                  {photo.referencedByCount > 0
                                    ? `Liée à ${photo.referencedByCount} souvenir(s)`
                                    : 'Utilisée sur le site / non liée'}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleDeletePhoto(photo.filename)}
                                className="p-2 text-[#C83E55] hover:bg-[#F5DDE2]/50 rounded-md cursor-pointer shrink-0"
                                aria-label="Supprimer la photo"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
