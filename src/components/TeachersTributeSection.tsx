import React from 'react';
import { motion } from 'motion/react';
import { Heart } from 'lucide-react';
import type { Memory } from '../types/cardiomania';
import { EditorialImage } from './EcgIllustrations';

interface TeachersTributeSectionProps {
  teacherMemories: Memory[];
  tributePhotoUrl?: string;
  onWriteForTeachers: () => void;
}

export function TeachersTributeSection({
  teacherMemories,
  tributePhotoUrl,
  onWriteForTeachers,
}: TeachersTributeSectionProps) {
  return (
    <section
      id="enseignants"
      className="py-20 sm:py-24 bg-[#F5DDE2]/25 border-b border-[#D9B98C]/35"
    >
      <div className="max-w-6xl mx-auto px-5 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Editorial Photo of the Lecture Amphitheater */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55 }}
            className="lg:col-span-6"
          >
            <figure className="h-full min-h-[300px] rounded-xl overflow-hidden border border-[#D9B98C]/50 bg-white">
              <EditorialImage
                src={tributePhotoUrl || '/src/assets/images/tribute_amphitheater_1796073608769.jpg'}
                alt="Amphithéâtre universitaire de médecine baigné de lumière dorée"
                className="w-full h-full lg:h-full object-cover"
                fallbackTitle="Hommage à nos enseignants"
              />
            </figure>
          </motion.div>

          {/* Warm Tribute Copy */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55, delay: 0.08 }}
            className="lg:col-span-6 flex flex-col justify-between py-2"
          >
            <div>
              <p className="text-xs uppercase tracking-widest text-[#701D35]/75 mb-2">
                03. Hommage &amp; gratitude
              </p>
              <h2 className="font-serif text-3xl sm:text-5xl font-semibold text-[#701D35] tracking-tight leading-tight text-balance">
                À ceux qui nous ont appris à écouter les cœurs.
              </h2>

              <p className="mt-5 text-base text-[#1F1216]/80 leading-relaxed">
                Derrière chaque auscultation assurée, chaque tracé interprété avec justesse et chaque
                doute dissipé après un cours, il y a la patience, la rigueur et la générosité de nos
                professeurs et encadrants cliniques.
              </p>

              <p className="mt-4 text-base text-[#1F1216]/80 leading-relaxed">
                Vous ne nous avez pas seulement transmis la physiologie cardiovasculaire : vous nous
                avez appris l’attention humaine qui accompagne chaque battement.
              </p>
            </div>

            <div className="mt-8 pt-6 border-t border-[#D9B98C]/40">
              <motion.button
                type="button"
                whileHover={{ scale: 1.02, y: -1 }}
                whileTap={{ scale: 0.98 }}
                onClick={onWriteForTeachers}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 text-sm font-semibold text-[#FFF9F5] bg-[#701D35] hover:bg-[#531326] rounded-md transition-colors cursor-pointer"
              >
                <span>Écrire un mot à nos enseignants</span>
                <Heart className="w-4 h-4 fill-[#F5DDE2] text-[#F5DDE2]" aria-hidden="true" />
              </motion.button>
            </div>
          </motion.div>
        </div>

        {/* Highlighted Approved Tribute Letters if present */}
        {teacherMemories.length > 0 && (
          <div className="mt-14 pt-10 border-t border-[#D9B98C]/40">
            <h3 className="font-serif text-2xl text-[#701D35] mb-6">
              Lettres de gratitude déposées par la promotion
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {teacherMemories.slice(0, 3).map((mem, idx) => (
                <motion.article
                  key={mem.id}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.4, delay: idx * 0.08 }}
                  whileHover={{ y: -3 }}
                  className="rounded-lg border border-[#D9B98C]/45 bg-white p-6 flex flex-col justify-between"
                >
                  <p className="text-sm sm:text-base text-[#1F1216]/85 leading-relaxed whitespace-pre-wrap">
                    « {mem.message} »
                  </p>
                  <p className="mt-5 font-serif italic text-base text-[#701D35]">
                    — {mem.is_anonymous || !mem.author_name ? 'Un(e) étudiant(e) reconnaissant(e)' : mem.author_name}
                  </p>
                </motion.article>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
