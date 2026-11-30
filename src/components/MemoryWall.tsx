import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Heart, Search, X } from 'lucide-react';
import type { Category, Memory } from '../types/cardiomania';
import { EditorialImage } from './EcgIllustrations';

interface MemoryWallProps {
  memories: Memory[];
  categories: Category[];
  total: number;
  hasMore: boolean;
  loading: boolean;
  activeCategory: string;
  searchQuery: string;
  onCategoryChange: (slug: string) => void;
  onSearchChange: (q: string) => void;
  onLoadMore: () => void;
  onHeartMemory: (id: string) => Promise<void>;
  onLeaveMemoryClick: () => void;
}

function formatMemoryDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function MemoryWall({
  memories,
  categories,
  total,
  hasMore,
  loading,
  activeCategory,
  searchQuery,
  onCategoryChange,
  onSearchChange,
  onLoadMore,
  onHeartMemory,
  onLeaveMemoryClick,
}: MemoryWallProps) {
  const [heartedIds, setHeartedIds] = useState<Record<string, boolean>>({});
  const [lightboxMemory, setLightboxMemory] = useState<Memory | null>(null);

  useEffect(() => {
    if (!lightboxMemory) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxMemory(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxMemory]);

  const categoryLabelMap = new Map(categories.map((c) => [c.slug, c.label]));

  const handleHeart = async (id: string) => {
    if (heartedIds[id]) return;
    setHeartedIds((prev) => ({ ...prev, [id]: true }));
    await onHeartMemory(id);
  };

  return (
    <section
      id="souvenirs"
      className="py-20 sm:py-24 bg-[#701D35] text-[#FFF9F5] border-b border-[#D9B98C]/30"
    >
      <div className="max-w-6xl mx-auto px-5 sm:px-8">
        {/* Section Editorial Heading */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#FFF9F5]/15"
        >
          <div className="max-w-2xl">
            <p className="text-xs uppercase tracking-widest text-[#D9B98C] mb-2">
              01. Messages &amp; Photos
            </p>
            <h2 className="font-serif text-3xl sm:text-5xl font-semibold text-[#FFF9F5] tracking-tight text-balance">
              Le Mur des Souvenirs
            </h2>
            <p className="mt-3 text-base text-[#F5DDE2]/85 leading-relaxed">
              Les mots, anecdotes et photos partagés par la promotion s’affichent ici après validation.
            </p>
          </div>

          {/* Search Input */}
          <div className="relative w-full md:w-80 shrink-0">
            <Search
              className="w-4 h-4 text-[#F5DDE2]/65 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Rechercher un souvenir, un prénom…"
              aria-label="Rechercher dans le mur des souvenirs"
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#531326] border border-[#D9B98C]/35 rounded-md text-[#FFF9F5] placeholder:text-[#F5DDE2]/50 focus:outline-none focus:border-[#D9B98C] transition-colors"
            />
          </div>
        </motion.div>

        {/* Category Segmented Filter Bar */}
        <div
          className="mt-6 flex items-center gap-2 overflow-x-auto pb-2"
          role="tablist"
          aria-label="Filtrer par catégorie"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === 'all'}
            onClick={() => onCategoryChange('all')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              activeCategory === 'all'
                ? 'bg-[#FFF9F5] text-[#701D35] shadow-sm font-semibold'
                : 'bg-[#531326]/80 text-[#F5DDE2] border border-[#D9B98C]/25 hover:bg-[#531326]'
            }`}
          >
            Tous les souvenirs
          </button>

          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={activeCategory === cat.slug}
              onClick={() => onCategoryChange(cat.slug)}
              className={`px-4 py-2 text-xs font-medium rounded-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                activeCategory === cat.slug
                  ? 'bg-[#FFF9F5] text-[#701D35] shadow-sm font-semibold'
                  : 'bg-[#531326]/80 text-[#F5DDE2] border border-[#D9B98C]/25 hover:bg-[#531326]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Loading State */}
        {loading && memories.length === 0 ? (
          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6">
            {[1, 2].map((idx) => (
              <div
                key={idx}
                className="h-48 rounded-lg border border-[#D9B98C]/25 bg-[#531326]/60 animate-pulse p-7"
              />
            ))}
          </div>
        ) : memories.length === 0 ? (
          /* Minimal Clean Empty State without the removed phrasing */
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="mt-10 rounded-lg border border-[#D9B98C]/30 bg-[#531326]/60 px-6 py-12 text-center"
          >
            <p className="font-serif italic text-2xl text-[#FFF9F5]">
              {searchQuery || activeCategory !== 'all'
                ? 'Aucun souvenir pour cette recherche.'
                : 'Aucun souvenir publié pour le moment.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {(searchQuery || activeCategory !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    onCategoryChange('all');
                    onSearchChange('');
                  }}
                  className="px-5 py-2.5 text-xs font-medium text-[#F5DDE2] border border-[#D9B98C]/40 rounded-md hover:bg-[#531326] transition-colors cursor-pointer"
                >
                  Réinitialiser les filtres
                </button>
              )}
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={onLeaveMemoryClick}
                className="px-6 py-2.5 text-sm font-semibold text-[#701D35] bg-[#FFF9F5] hover:bg-[#F5DDE2] rounded-md transition-colors cursor-pointer"
              >
                Laisser mon souvenir
              </motion.button>
            </div>
          </motion.div>
        ) : (
          /* Deep Burgundy 2-Column Editorial Grid matching the Perles du module style */
          <>
            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6">
              {memories.map((memory, index) => {
                const categoryName = categoryLabelMap.get(memory.category_slug) || memory.category_slug;
                const authorDisplay =
                  memory.is_anonymous || !memory.author_name
                    ? 'Souvenir anonyme'
                    : memory.author_name;
                const isHearted = Boolean(heartedIds[memory.id]);

                return (
                  <motion.article
                    key={memory.id}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.15 }}
                    transition={{
                      duration: 0.4,
                      delay: Math.min(index * 0.06, 0.28),
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    whileHover={{ y: -3 }}
                    className="flex flex-col justify-between rounded-lg bg-[#531326]/70 border border-[#D9B98C]/30 hover:border-[#D9B98C]/65 p-7 transition-colors"
                  >
                    <div>
                      {/* Clean unboxed metadata header */}
                      <div className="flex items-center justify-between gap-2 text-xs text-[#D9B98C] mb-4">
                        <div className="flex items-center gap-1.5 min-w-0 truncate">
                          <span className="font-medium truncate">{categoryName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0 text-[#F5DDE2]/65">
                            {formatMemoryDate(memory.created_at)}
                          </span>
                        </div>
                        {memory.emoji && (
                          <span className="text-base leading-none shrink-0" aria-hidden="true">
                            {memory.emoji}
                          </span>
                        )}
                      </div>

                      {/* Optional Memory Photo */}
                      {memory.photo_url && (
                        <button
                          type="button"
                          onClick={() => setLightboxMemory(memory)}
                          className="block w-full mb-5 rounded-md overflow-hidden border border-[#D9B98C]/35 cursor-zoom-in focus-visible:outline-2 focus-visible:outline-[#FFF9F5]"
                          aria-label={`Agrandir la photo de ${authorDisplay}`}
                        >
                          <EditorialImage
                            src={memory.photo_url}
                            alt={`Souvenir partagé par ${authorDisplay}`}
                            className="w-full max-h-72 object-cover transition-transform duration-300 hover:scale-[1.03]"
                            fallbackTitle="Photo souvenir"
                          />
                        </button>
                      )}

                      {/* Message Body in the exact editorial quote style */}
                      <blockquote className="font-serif italic text-2xl sm:text-[26px] leading-snug text-[#FFF9F5] whitespace-pre-wrap">
                        « {memory.message} »
                      </blockquote>
                    </div>

                    {/* Signature & Reaction Footer */}
                    <div className="mt-6 pt-4 border-t border-[#FFF9F5]/12 flex items-center justify-between gap-4">
                      <span className="text-xs tracking-wide text-[#F5DDE2]/80 truncate">
                        — {authorDisplay}
                      </span>

                      <motion.button
                        type="button"
                        whileTap={{ scale: 1.2 }}
                        onClick={() => handleHeart(memory.id)}
                        disabled={isHearted}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                          isHearted
                            ? 'bg-[#C83E55] text-[#FFF9F5]'
                            : 'bg-[#FFF9F5]/10 text-[#F5DDE2] hover:bg-[#C83E55]/80'
                        }`}
                        aria-label={`Envoyer un cœur à ce souvenir (${memory.likes_count})`}
                      >
                        <Heart
                          className={`w-3.5 h-3.5 ${isHearted ? 'fill-[#FFF9F5]' : ''}`}
                          aria-hidden="true"
                        />
                        <span>{memory.likes_count}</span>
                      </motion.button>
                    </div>
                  </motion.article>
                );
              })}
            </div>

            {/* Load More Pagination */}
            {hasMore && (
              <div className="mt-12 text-center">
                <button
                  type="button"
                  onClick={onLoadMore}
                  disabled={loading}
                  className="px-7 py-3 text-sm font-semibold text-[#701D35] bg-[#FFF9F5] hover:bg-[#F5DDE2] rounded-md transition-colors cursor-pointer disabled:opacity-50"
                >
                  {loading
                    ? 'Chargement…'
                    : `Charger plus de souvenirs (${memories.length} sur ${total})`}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Fullscreen Lightbox Modal */}
      <AnimatePresence>
        {lightboxMemory && lightboxMemory.photo_url && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 bg-[#1F1216]/90 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
            role="dialog"
            aria-modal="true"
            aria-label="Aperçu du souvenir"
            onClick={() => setLightboxMemory(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="relative max-w-3xl w-full bg-[#FFF9F5] rounded-xl overflow-hidden border border-[#D9B98C]/50 shadow-2xl text-[#1F1216]"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setLightboxMemory(null)}
                className="absolute top-3 right-3 z-10 w-10 h-10 rounded-full bg-[#1F1216]/75 text-[#FFF9F5] flex items-center justify-center hover:bg-[#701D35] transition-colors cursor-pointer"
                aria-label="Fermer l’aperçu"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="bg-[#1F1216] max-h-[70vh] flex items-center justify-center overflow-hidden">
                <EditorialImage
                  src={lightboxMemory.photo_url}
                  alt="Souvenir photo Cardio P2 vitalia"
                  className="max-h-[70vh] w-auto object-contain"
                />
              </div>

              <div className="p-6">
                <p className="text-xs text-[#701D35]/75 mb-2">
                  {categoryLabelMap.get(lightboxMemory.category_slug) || lightboxMemory.category_slug}
                  {' · '}
                  {formatMemoryDate(lightboxMemory.created_at)}
                </p>
                <p className="text-base text-[#1F1216] leading-relaxed whitespace-pre-wrap">
                  {lightboxMemory.message}
                </p>
                <p className="mt-3 font-serif italic text-lg text-[#701D35]">
                  —{' '}
                  {lightboxMemory.is_anonymous || !lightboxMemory.author_name
                    ? 'Souvenir anonyme'
                    : lightboxMemory.author_name}
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
