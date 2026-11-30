import React from 'react';
import { motion } from 'motion/react';
import { ArrowDown, Heart, QrCode } from 'lucide-react';
import { AnatomicalHeartEmblem, EditorialImage, HeroEcgTrace } from './EcgIllustrations';

interface HeroSectionProps {
  approvedCount: number;
  categoriesCount: number;
  heroPhotoUrl?: string;
  onLeaveMemory: () => void;
  onDiscoverMemories: () => void;
  onOpenQr: () => void;
}

const FLOATING_HEARTS = [
  { left: '6%', top: '22%', delay: 0, size: 13, driftX: 8 },
  { left: '19%', top: '78%', delay: 1.1, size: 11, driftX: -10 },
  { left: '42%', top: '14%', delay: 0.6, size: 15, driftX: 6 },
  { left: '52%', top: '64%', delay: 1.8, size: 10, driftX: -8 },
  { left: '89%', top: '24%', delay: 2.0, size: 12, driftX: 9 },
  { left: '76%', top: '82%', delay: 0.9, size: 14, driftX: -7 },
];

export function HeroSection({
  approvedCount,
  categoriesCount,
  heroPhotoUrl,
  onLeaveMemory,
  onDiscoverMemories,
  onOpenQr,
}: HeroSectionProps) {
  return (
    <section
      id="top"
      className="relative overflow-hidden bg-[#FFF9F5] border-b border-[#D9B98C]/40"
    >
      {/* Floating luminous hearts with gentle sway */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {FLOATING_HEARTS.map((item, idx) => (
          <motion.div
            key={idx}
            initial={{ opacity: 0.14, y: 0, x: 0 }}
            animate={{
              opacity: [0.14, 0.42, 0.14],
              y: [-4, -26, -4],
              x: [0, item.driftX, 0],
              scale: [1, 1.12, 1],
            }}
            transition={{
              duration: 5 + idx * 0.65,
              repeat: Infinity,
              delay: item.delay,
              ease: 'easeInOut',
            }}
            style={{ left: item.left, top: item.top }}
            className="absolute text-[#C83E55]/40"
          >
            <Heart style={{ width: item.size, height: item.size }} className="fill-current" />
          </motion.div>
        ))}
      </div>

      {/* Animated ECG line crossing the background */}
      <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 opacity-45" aria-hidden="true">
        <HeroEcgTrace className="w-full h-24 sm:h-28" />
      </div>

      <div className="relative max-w-6xl mx-auto px-5 sm:px-8 pt-10 pb-12 lg:pt-16 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Left Column: Staggered Editorial Typography & Primary CTAs */}
          <div className="lg:col-span-7 flex flex-col justify-between py-2 lg:py-6">
            <div>
              <motion.div
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                className="flex items-center gap-3 text-xs tracking-widest uppercase text-[#701D35]/75 mb-5"
              >
                <div className="relative flex items-center justify-center">
                  <motion.span
                    animate={{ scale: [1, 1.45, 1], opacity: [0.35, 0, 0.35] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: 'easeOut' }}
                    className="absolute inset-0 rounded-full bg-[#C83E55]/25"
                    aria-hidden="true"
                  />
                  <AnatomicalHeartEmblem className="relative w-8 h-8 shrink-0" />
                </div>
                <span>Livre d’or de promotion · Module de Cardiologie</span>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                className="font-serif font-semibold text-[#701D35] tracking-tight leading-[1.02] text-balance"
                style={{ fontSize: 'clamp(2.75rem, 5.5vw, 4.75rem)' }}
              >
                Cardio P2 vitalia
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="mt-5 font-serif italic text-2xl sm:text-3xl text-[#C83E55] leading-snug text-balance"
              >
                One module. A thousand memories. One heartbeat.
              </motion.p>

              <motion.p
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.26, ease: [0.16, 1, 0.3, 1] }}
                className="mt-5 max-w-xl text-base sm:text-lg text-[#1F1216]/80 leading-relaxed"
              >
                Déposez un mot pour nos enseignants, un éclat de rire partagé en amphithéâtre ou un
                souvenir de votre passage en cardiologie.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.34, ease: [0.16, 1, 0.3, 1] }}
                className="mt-8 flex flex-wrap items-center gap-4"
              >
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.025, y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={onLeaveMemory}
                  className="inline-flex items-center justify-center gap-2 px-7 py-3.5 text-sm font-semibold text-[#FFF9F5] bg-[#701D35] hover:bg-[#531326] rounded-md shadow-sm transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#701D35]"
                >
                  <span>Laisser mon souvenir</span>
                  <motion.span
                    animate={{ scale: [1, 1.22, 1] }}
                    transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
                    className="inline-flex"
                  >
                    <Heart className="w-4 h-4 fill-[#F5DDE2] text-[#F5DDE2]" aria-hidden="true" />
                  </motion.span>
                </motion.button>

                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02, y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={onDiscoverMemories}
                  className="inline-flex items-center justify-center px-6 py-3.5 text-sm font-medium text-[#701D35] bg-transparent border border-[#701D35]/30 hover:border-[#701D35] hover:bg-[#F5DDE2]/40 rounded-md transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#701D35]"
                >
                  Découvrir nos souvenirs
                </motion.button>
              </motion.div>
            </div>

            {/* Subtle QR projection trigger */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.44 }}
              className="mt-10 pt-6 border-t border-[#D9B98C]/40 flex flex-wrap items-center justify-between gap-4"
            >
              <button
                type="button"
                onClick={onOpenQr}
                className="inline-flex items-center gap-2.5 text-sm font-medium text-[#701D35] hover:text-[#C83E55] transition-colors cursor-pointer"
              >
                <QrCode className="w-4 h-4" aria-hidden="true" />
                <span>Afficher le QR Code pour la soirée</span>
              </button>

              <a
                href="#souvenirs"
                className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-[#1F1216]/60 hover:text-[#701D35] transition-colors"
              >
                <span>Explorer l’album</span>
                <ArrowDown className="w-3.5 h-3.5 animate-bounce" aria-hidden="true" />
              </a>
            </motion.div>
          </div>

          {/* Right Column: Sculptural Anatomical Heart Portrait */}
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.8, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
            whileHover={{ y: -3 }}
            className="lg:col-span-5"
          >
            <figure className="relative h-full min-h-[360px] lg:min-h-[500px] rounded-xl overflow-hidden border border-[#D9B98C]/50 bg-[#F5DDE2]/30 group">
              <EditorialImage
                src={heroPhotoUrl || '/src/assets/images/hero_sculptural_heart_1796073607970.jpg'}
                alt="Sculpture artistique de cœur anatomique en porcelaine ivoire et filigrane d'or champagne avec ruban bordeaux"
                className="w-full h-full lg:h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                fallbackTitle="Cardio P2 vitalia"
              />
              <div
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#360B18]/75 via-[#360B18]/10 to-transparent"
                aria-hidden="true"
              />
              <figcaption className="absolute bottom-0 inset-x-0 p-6 text-[#FFF9F5]">
                <p className="font-serif italic text-lg sm:text-xl leading-snug">
                  « Un module s’achève, une génération demeure. »
                </p>
              </figcaption>
            </figure>
          </motion.div>
        </div>

        {/* Full-width Monograph Summary Strip below split */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.5 }}
          className="mt-10 pt-6 border-t border-[#D9B98C]/40 grid grid-cols-1 sm:grid-cols-3 gap-6 text-sm"
        >
          <div className="flex items-baseline justify-between sm:justify-start sm:gap-3">
            <span className="font-mono tabular-nums text-2xl font-medium text-[#701D35]">
              {approvedCount}
            </span>
            <span className="text-[#1F1216]/70">Souvenirs publiés dans l’album</span>
          </div>
          <div className="flex items-baseline justify-between sm:justify-start sm:gap-3">
            <span className="font-mono tabular-nums text-2xl font-medium text-[#701D35]">
              {categoriesCount}
            </span>
            <span className="text-[#1F1216]/70">Catégories de souvenirs</span>
          </div>
          <div className="flex items-baseline justify-between sm:justify-start sm:gap-3">
            <span className="font-mono tabular-nums text-2xl font-medium text-[#C83E55]">
              72 <span className="text-xs uppercase tracking-wider">bpm</span>
            </span>
            <span className="text-[#1F1216]/70">Rythme sinusal de la promo</span>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
