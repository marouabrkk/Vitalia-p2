import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Heart, ImagePlus, Lock, Trash2 } from 'lucide-react';
import type { Category, Memory } from '../types/cardiomania';

interface LeaveMemorySectionProps {
  categories: Category[];
  preselectedCategory: string | null;
  autoApprove: boolean;
  onMemorySubmitted: (memory: Memory, autoApproved: boolean) => void;
}

const EMOJI_CHOICES = ['❤️', '🩺', '✨', '😂', '🎓', '🥂'];
const MAX_MESSAGE_LENGTH = 1200;

export function LeaveMemorySection({
  categories,
  preselectedCategory,
  autoApprove,
  onMemorySubmitted,
}: LeaveMemorySectionProps) {
  const [authorName, setAuthorName] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [categorySlug, setCategorySlug] = useState('favorite');
  const [message, setMessage] = useState('');
  const [selectedEmoji, setSelectedEmoji] = useState<string>('❤️');
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<{
    memory: Memory;
    autoApproved: boolean;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (preselectedCategory) {
      setCategorySlug(preselectedCategory);
    } else if (categories.length > 0 && !categories.some((c) => c.slug === categorySlug)) {
      setCategorySlug(categories[0].slug);
    }
  }, [preselectedCategory, categories, categorySlug]);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setErrorMsg('Format non supporté. Choisissez une image JPG, PNG ou WebP.');
      return;
    }

    if (file.size > 4 * 1024 * 1024) {
      setErrorMsg('L’image dépasse 4 Mo. Veuillez choisir un fichier plus léger.');
      return;
    }

    setUploadingPhoto(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
        reader.readAsDataURL(file);
      });

      setPhotoPreview(dataUrl);

      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: file.name, dataUrl }),
      });

      const payload = (await res.json()) as { photoUrl?: string; error?: string };
      if (!res.ok || !payload.photoUrl) {
        throw new Error(payload.error || 'Échec du téléversement de la photo.');
      }

      setUploadedPhotoUrl(payload.photoUrl);
    } catch (err) {
      setPhotoPreview(null);
      setUploadedPhotoUrl(null);
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors du téléversement.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const clearPhoto = () => {
    setPhotoPreview(null);
    setUploadedPhotoUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedMessage = message.trim();
    if (trimmedMessage.length < 3) {
      setErrorMsg('Écrivez au moins quelques mots pour déposer votre souvenir.');
      return;
    }
    if (trimmedMessage.length > MAX_MESSAGE_LENGTH) {
      setErrorMsg(`Votre message dépasse ${MAX_MESSAGE_LENGTH} caractères.`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/memories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          author_name: isAnonymous ? '' : authorName.trim(),
          is_anonymous: isAnonymous,
          category_slug: categorySlug,
          message: trimmedMessage,
          emoji: selectedEmoji,
          photo_url: uploadedPhotoUrl,
        }),
      });

      const payload = (await res.json()) as {
        memory?: Memory;
        autoApproved?: boolean;
        error?: string;
      };

      if (!res.ok || !payload.memory) {
        throw new Error(payload.error || 'Impossible d’enregistrer votre souvenir.');
      }

      setSubmittedResult({
        memory: payload.memory,
        autoApproved: Boolean(payload.autoApproved),
      });
      onMemorySubmitted(payload.memory, Boolean(payload.autoApproved));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetFormForAnother = () => {
    setMessage('');
    setAuthorName('');
    setIsAnonymous(false);
    clearPhoto();
    setErrorMsg(null);
    setSubmittedResult(null);
  };

  return (
    <section
      id="laisser-souvenir"
      className="py-20 sm:py-24 bg-[#F5DDE2]/35 border-b border-[#D9B98C]/40"
    >
      <div className="max-w-3xl mx-auto px-5 sm:px-8">
        <div className="text-center mb-10">
          <p className="text-xs uppercase tracking-widest text-[#701D35]/75 mb-2">
            02. Contribution au livre d’or
          </p>
          <h2 className="font-serif text-3xl sm:text-5xl font-semibold text-[#701D35] tracking-tight text-balance">
            Un petit mot, une grande émotion.
          </h2>
          <p className="mt-3 text-base text-[#1F1216]/75">
            Laisse une trace de ton passage dans notre histoire.
          </p>
        </div>

        {submittedResult ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="relative overflow-hidden rounded-xl bg-white border border-[#D9B98C]/55 p-8 sm:p-10 text-center shadow-sm"
          >
            <div className="relative mx-auto w-16 h-16 flex items-center justify-center mb-5">
              <motion.span
                initial={{ scale: 0.8, opacity: 0.6 }}
                animate={{ scale: [1, 1.6, 1.9], opacity: [0.5, 0.2, 0] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
                className="absolute inset-0 rounded-full bg-[#C83E55]/30"
                aria-hidden="true"
              />
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 16 }}
                className="relative w-14 h-14 rounded-full bg-[#701D35] text-[#FFF9F5] flex items-center justify-center"
              >
                <Check className="w-7 h-7" aria-hidden="true" />
              </motion.div>
            </div>

            <h3 className="font-serif text-2xl sm:text-3xl font-semibold text-[#701D35]">
              Ton souvenir fait désormais partie de notre histoire. ❤️
            </h3>

            <p className="mt-3 text-sm sm:text-base text-[#1F1216]/75 max-w-lg mx-auto leading-relaxed">
              {submittedResult.autoApproved
                ? 'Votre message a été publié immédiatement sur le Mur des Souvenirs.'
                : 'Votre message a bien été enregistré. Il apparaîtra sur le Mur des Souvenirs dès validation par le comité de modération.'}
            </p>

            <div className="mt-7 p-5 rounded-lg bg-[#FFF9F5] border border-[#D9B98C]/40 text-left max-w-lg mx-auto">
              <p className="text-xs text-[#701D35]/70 mb-2">
                Aperçu de votre contribution
              </p>
              <p className="text-sm text-[#1F1216] whitespace-pre-wrap leading-relaxed">
                {submittedResult.memory.message}
              </p>
              <p className="mt-3 font-serif italic text-base text-[#701D35]">
                —{' '}
                {submittedResult.memory.is_anonymous || !submittedResult.memory.author_name
                  ? 'Souvenir anonyme'
                  : submittedResult.memory.author_name}
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={resetFormForAnother}
                className="px-6 py-3 text-sm font-semibold text-[#FFF9F5] bg-[#701D35] hover:bg-[#531326] rounded-md transition-colors cursor-pointer"
              >
                Laisser un autre souvenir
              </button>
              <a
                href="#souvenirs"
                className="px-6 py-3 text-sm font-medium text-[#701D35] border border-[#701D35]/30 hover:bg-[#F5DDE2]/40 rounded-md transition-colors"
              >
                Voir le mur des souvenirs
              </a>
            </div>
          </motion.div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="rounded-xl bg-white border border-[#D9B98C]/55 p-6 sm:p-10 shadow-sm space-y-6"
          >
            {/* Author & Anonymous Toggle */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-end">
              <div>
                <label
                  htmlFor="memory-author"
                  className="block text-sm font-medium text-[#1F1216] mb-1.5"
                >
                  Prénom ou surnom <span className="text-[#1F1216]/45 font-normal">(optionnel)</span>
                </label>
                <input
                  id="memory-author"
                  type="text"
                  maxLength={80}
                  disabled={isAnonymous}
                  value={isAnonymous ? '' : authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder={isAnonymous ? 'Publication anonyme activée' : 'Ex. Sarah, Promotion 2026'}
                  className="w-full px-4 py-2.5 text-sm rounded-md border border-[#D9B98C]/60 bg-[#FFF9F5]/60 text-[#1F1216] placeholder:text-[#1F1216]/40 focus:outline-none focus:border-[#701D35] disabled:opacity-55"
                />
              </div>

              <label className="flex items-center gap-3 py-2.5 px-4 rounded-md border border-[#D9B98C]/50 bg-[#FFF9F5]/60 cursor-pointer select-none min-h-[44px]">
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="w-4 h-4 accent-[#701D35] cursor-pointer"
                />
                <Lock className="w-4 h-4 text-[#701D35]/70 shrink-0" aria-hidden="true" />
                <span className="text-sm text-[#1F1216]">Publier anonymement</span>
              </label>
            </div>

            {/* Category Selector */}
            <div>
              <label
                htmlFor="memory-category"
                className="block text-sm font-medium text-[#1F1216] mb-1.5"
              >
                Catégorie du souvenir
              </label>
              <select
                id="memory-category"
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                className="w-full px-4 py-2.5 text-sm rounded-md border border-[#D9B98C]/60 bg-[#FFF9F5]/60 text-[#1F1216] focus:outline-none focus:border-[#701D35] cursor-pointer"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.slug}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Message Textarea + Live Counter */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="memory-message"
                  className="block text-sm font-medium text-[#1F1216]"
                >
                  Votre message
                </label>
                <span
                  className={`font-mono tabular-nums text-xs ${
                    message.length > MAX_MESSAGE_LENGTH * 0.9
                      ? 'text-[#C83E55] font-medium'
                      : 'text-[#1F1216]/50'
                  }`}
                >
                  {message.length} / {MAX_MESSAGE_LENGTH}
                </span>
              </div>
              <textarea
                id="memory-message"
                rows={5}
                required
                maxLength={MAX_MESSAGE_LENGTH}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Un merci à un professeur, un moment inoubliable avant l’examen, un fou rire devant un tracé ECG…"
                className="w-full px-4 py-3 text-sm rounded-md border border-[#D9B98C]/60 bg-[#FFF9F5]/60 text-[#1F1216] placeholder:text-[#1F1216]/40 focus:outline-none focus:border-[#701D35] leading-relaxed"
              />
            </div>

            {/* Optional Emoji & Photo Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-start">
              <div>
                <span className="block text-sm font-medium text-[#1F1216] mb-2">
                  Signature émotionnelle <span className="text-[#1F1216]/45 font-normal">(optionnel)</span>
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {EMOJI_CHOICES.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setSelectedEmoji(selectedEmoji === em ? '' : em)}
                      className={`w-10 h-10 rounded-md text-lg flex items-center justify-center border transition-colors cursor-pointer ${
                        selectedEmoji === em
                          ? 'border-[#701D35] bg-[#F5DDE2]/70'
                          : 'border-[#D9B98C]/50 bg-[#FFF9F5] hover:border-[#701D35]/50'
                      }`}
                      aria-label={`Choisir ${em}`}
                      aria-pressed={selectedEmoji === em}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-sm font-medium text-[#1F1216] mb-2">
                  Photo souvenir <span className="text-[#1F1216]/45 font-normal">(optionnel · max 4 Mo)</span>
                </span>
                {photoPreview ? (
                  <div className="relative inline-block rounded-lg overflow-hidden border border-[#D9B98C]/60">
                    <img
                      src={photoPreview}
                      alt="Aperçu de la photo sélectionnée"
                      className="h-24 w-36 object-cover"
                    />
                    <button
                      type="button"
                      onClick={clearPhoto}
                      className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-[#1F1216]/80 text-white flex items-center justify-center hover:bg-[#C83E55] transition-colors cursor-pointer"
                      aria-label="Retirer la photo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    {uploadingPhoto && (
                      <div className="absolute inset-0 bg-[#FFF9F5]/80 flex items-center justify-center text-xs font-medium text-[#701D35]">
                        Envoi…
                      </div>
                    )}
                  </div>
                ) : (
                  <label className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-md border border-dashed border-[#701D35]/40 bg-[#FFF9F5] text-sm text-[#701D35] hover:bg-[#F5DDE2]/35 transition-colors cursor-pointer min-h-[44px]">
                    <ImagePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Ajouter une photo (JPG, PNG, WebP)</span>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoSelect}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-md border border-[#C83E55]/45 bg-[#F5DDE2]/50 text-sm text-[#701D35]"
              >
                {errorMsg}
              </div>
            )}

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[#D9B98C]/35">
              <p className="text-xs text-[#1F1216]/60">
                {autoApprove
                  ? 'Mode soirée actif : votre souvenir sera affiché immédiatement sur le mur.'
                  : 'Votre souvenir sera publié sur le mur après validation par la modération.'}
              </p>

              <button
                type="submit"
                disabled={submitting || uploadingPhoto}
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 text-sm font-semibold text-[#FFF9F5] bg-[#701D35] hover:bg-[#531326] rounded-md transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <span>{submitting ? 'Enregistrement…' : 'Inscrire mon souvenir'}</span>
                <Heart className="w-4 h-4 fill-[#F5DDE2] text-[#F5DDE2]" aria-hidden="true" />
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
