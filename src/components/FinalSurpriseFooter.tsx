import React from 'react';
import { motion } from 'motion/react';
import { QrCode, ShieldCheck } from 'lucide-react';
import { FinalEcgToHeart } from './EcgIllustrations';

interface FinalSurpriseFooterProps {
  onOpenQr: () => void;
  onOpenAdmin: () => void;
}

export function FinalSurpriseFooter({
  onOpenQr,
  onOpenAdmin,
}: FinalSurpriseFooterProps) {
  return (
    <footer className="bg-[#531326] text-[#FFF9F5] pt-20 pb-14 overflow-hidden">
      <div className="max-w-5xl mx-auto px-5 sm:px-8 text-center">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        >
          <p className="text-xs uppercase tracking-widest text-[#D9B98C] mb-5">
            Épilogue · Cardio P2 vitalia
          </p>

          <h2
            className="font-serif font-medium text-[#FFF9F5] leading-snug text-balance mx-auto max-w-4xl"
            style={{ fontSize: 'clamp(1.85rem, 3.6vw, 3.15rem)' }}
          >
            Les modules se terminent. Les souvenirs restent. Et certaines rencontres continuent de
            battre dans nos cœurs.
          </h2>
        </motion.div>

        {/* Animated ECG transforming into a heart */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.7, delay: 0.1 }}
          className="my-10 flex justify-center"
        >
          <FinalEcgToHeart className="w-full max-w-xl h-28" />
        </motion.div>

        <p className="font-serif italic text-xl text-[#F5DDE2]">
          Made with ❤️ by Cardio P2 vitalia.
        </p>

        {/* Footer actions: QR Code & Private Moderation Link */}
        <div className="mt-12 pt-8 border-t border-[#FFF9F5]/15 flex flex-wrap items-center justify-center gap-6 text-xs text-[#F5DDE2]/80">
          <button
            type="button"
            onClick={onOpenQr}
            className="inline-flex items-center gap-2 hover:text-[#FFF9F5] transition-colors cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-[#D9B98C]" aria-hidden="true" />
            <span>QR Code de la soirée</span>
          </button>

          <span aria-hidden="true" className="text-[#FFF9F5]/25">
            ·
          </span>

          <a
            href="/gestion-privee"
            onClick={(e) => {
              e.preventDefault();
              onOpenAdmin();
            }}
            className="inline-flex items-center gap-2 hover:text-[#FFF9F5] transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-[#D9B98C]" aria-hidden="true" />
            <span>Espace privé de modération</span>
          </a>
        </div>
      </div>
    </footer>
  );
}
