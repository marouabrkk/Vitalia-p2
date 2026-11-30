import React, { useState } from 'react';
import { motion, useScroll, useSpring } from 'motion/react';
import { Menu, X } from 'lucide-react';

interface NavbarProps {
  onScrollToLeave: () => void;
}

export function Navbar({ onScrollToLeave }: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });

  const navItems = [
    { label: 'Souvenirs', href: '#souvenirs' },
    { label: 'Participer', href: '#laisser-souvenir' },
    { label: 'Enseignants', href: '#enseignants' },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#FFF9F5]/92 backdrop-blur-md border-b border-[#D9B98C]/35">
      {/* Smooth reading progress hairline bar */}
      <motion.div
        style={{ scaleX, transformOrigin: '0% 50%' }}
        className="h-[2px] bg-gradient-to-r from-[#701D35] via-[#C83E55] to-[#D9B98C]"
        aria-hidden="true"
      />

      <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#top"
          className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-[#701D35] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#701D35]"
        >
          Cardio P2 vitalia
        </a>

        {/* Zone 2: Concise single-line navigation links (no public Admin button) */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#1F1216]/80" aria-label="Navigation principale">
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="hover:text-[#701D35] transition-colors duration-150 whitespace-nowrap shrink-0 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-[#701D35]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onScrollToLeave}
            className="hidden sm:inline-flex items-center justify-center px-5 py-2.5 text-xs font-semibold tracking-wide text-[#FFF9F5] bg-[#701D35] hover:bg-[#531326] rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#701D35]"
          >
            Laisser mon souvenir
          </motion.button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-md text-[#701D35] hover:bg-[#F5DDE2]/60 transition-colors cursor-pointer"
            aria-label={mobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#D9B98C]/35 bg-[#FFF9F5] px-5 py-4 space-y-2">
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2.5 text-sm font-medium text-[#1F1216] hover:text-[#701D35]"
            >
              {item.label}
            </a>
          ))}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onScrollToLeave();
              }}
              className="w-full py-3 px-4 text-sm font-semibold text-[#FFF9F5] bg-[#701D35] rounded-md cursor-pointer"
            >
              Laisser mon souvenir
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
