/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { MemoryWall } from './components/MemoryWall';
import { LeaveMemorySection } from './components/LeaveMemorySection';
import { TeachersTributeSection } from './components/TeachersTributeSection';
import { FinalSurpriseFooter } from './components/FinalSurpriseFooter';
import { QrCodeModal } from './components/QrCodeModal';
import { AdminDashboardModal } from './components/AdminDashboardModal';
import type { Category, Memory, PublicConfig } from './types/cardiomania';

const PAGE_LIMIT = 12;
const PRIVATE_ADMIN_PATH = '/gestion-privee';

function isPrivateAdminLocation(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.pathname === PRIVATE_ADMIN_PATH ||
    window.location.pathname === `${PRIVATE_ADMIN_PATH}/` ||
    window.location.hash === '#gestion-privee'
  );
}

export default function App() {
  const [config, setConfig] = useState<PublicConfig>({
    storageMode: 'sqlite',
    autoApprove: false,
    appUrl: '',
    heroPhotoUrl: '/src/assets/images/hero_sculptural_heart_1796073607970.jpg',
    tributePhotoUrl: '/src/assets/images/tribute_amphitheater_1796073608769.jpg',
  });
  const [categories, setCategories] = useState<Category[]>([]);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [memoriesTotal, setMemoriesTotal] = useState(0);
  const [hasMoreMemories, setHasMoreMemories] = useState(false);
  const [loadingMemories, setLoadingMemories] = useState(true);

  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [teacherMemories, setTeacherMemories] = useState<Memory[]>([]);

  const [preselectedCategory, setPreselectedCategory] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(() => isPrivateAdminLocation());
  const [adminToken, setAdminToken] = useState<string | null>(null);

  useEffect(() => {
    const syncAdminFromUrl = () => {
      if (isPrivateAdminLocation()) {
        setAdminOpen(true);
      }
    };
    window.addEventListener('popstate', syncAdminFromUrl);
    window.addEventListener('hashchange', syncAdminFromUrl);
    return () => {
      window.removeEventListener('popstate', syncAdminFromUrl);
      window.removeEventListener('hashchange', syncAdminFromUrl);
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 260);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadStaticSections = useCallback(async () => {
    try {
      const [cfgRes, catRes, teachersRes] = await Promise.all([
        fetch('/api/config'),
        fetch('/api/categories'),
        fetch('/api/memories?category=teachers&limit=3'),
      ]);

      if (cfgRes.ok) {
        setConfig((await cfgRes.json()) as PublicConfig);
      }
      if (catRes.ok) {
        const d = (await catRes.json()) as { categories: Category[] };
        setCategories(d.categories);
      }
      if (teachersRes.ok) {
        const d = (await teachersRes.json()) as { memories: Memory[] };
        setTeacherMemories(d.memories);
      }
    } catch {
      // Network failure handled gracefully
    }
  }, []);

  const loadMemories = useCallback(
    async (offset = 0, append = false) => {
      setLoadingMemories(true);
      try {
        const params = new URLSearchParams({
          limit: String(PAGE_LIMIT),
          offset: String(offset),
        });
        if (activeCategory !== 'all') params.set('category', activeCategory);
        if (debouncedSearch) params.set('search', debouncedSearch);

        const res = await fetch(`/api/memories?${params.toString()}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          memories: Memory[];
          total: number;
          hasMore: boolean;
        };

        setMemories((prev) => (append ? [...prev, ...data.memories] : data.memories));
        setMemoriesTotal(data.total);
        setHasMoreMemories(data.hasMore);
      } finally {
        setLoadingMemories(false);
      }
    },
    [activeCategory, debouncedSearch],
  );

  useEffect(() => {
    loadStaticSections();
  }, [loadStaticSections]);

  useEffect(() => {
    loadMemories(0, false);
  }, [loadMemories]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleHeartMemory = async (id: string) => {
    const res = await fetch(`/api/memories/${id}/heart`, { method: 'POST' });
    if (!res.ok) return;
    const data = (await res.json()) as { id: string; likes_count: number };
    setMemories((prev) =>
      prev.map((m) => (m.id === id ? { ...m, likes_count: data.likes_count } : m)),
    );
  };

  const handleOpenAdmin = () => {
    setAdminOpen(true);
    if (typeof window !== 'undefined' && !isPrivateAdminLocation()) {
      window.history.pushState(null, '', PRIVATE_ADMIN_PATH);
    }
  };

  const handleCloseAdmin = () => {
    setAdminOpen(false);
    if (typeof window !== 'undefined' && isPrivateAdminLocation()) {
      window.history.replaceState(null, '', '/');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF9F5] text-[#1F1216]">
      <Navbar onScrollToLeave={() => scrollToSection('laisser-souvenir')} />

      <main className="flex-1">
        <HeroSection
          approvedCount={memoriesTotal}
          categoriesCount={categories.length}
          heroPhotoUrl={config.heroPhotoUrl}
          onLeaveMemory={() => scrollToSection('laisser-souvenir')}
          onDiscoverMemories={() => scrollToSection('souvenirs')}
          onOpenQr={() => setQrOpen(true)}
        />

        <MemoryWall
          memories={memories}
          categories={categories}
          total={memoriesTotal}
          hasMore={hasMoreMemories}
          loading={loadingMemories}
          activeCategory={activeCategory}
          searchQuery={searchQuery}
          onCategoryChange={setActiveCategory}
          onSearchChange={setSearchQuery}
          onLoadMore={() => loadMemories(memories.length, true)}
          onHeartMemory={handleHeartMemory}
          onLeaveMemoryClick={() => scrollToSection('laisser-souvenir')}
        />

        <LeaveMemorySection
          categories={categories}
          preselectedCategory={preselectedCategory}
          autoApprove={config.autoApprove}
          onMemorySubmitted={(_mem, autoApproved) => {
            if (autoApproved) {
              loadMemories(0, false);
              loadStaticSections();
            }
          }}
        />

        <TeachersTributeSection
          teacherMemories={teacherMemories}
          tributePhotoUrl={config.tributePhotoUrl}
          onWriteForTeachers={() => {
            setPreselectedCategory('teachers');
            scrollToSection('laisser-souvenir');
          }}
        />
      </main>

      <FinalSurpriseFooter
        onOpenQr={() => setQrOpen(true)}
        onOpenAdmin={handleOpenAdmin}
      />

      <QrCodeModal
        open={qrOpen}
        appUrl={config.appUrl}
        onClose={() => setQrOpen(false)}
      />

      <AdminDashboardModal
        open={adminOpen}
        adminToken={adminToken}
        onTokenChange={setAdminToken}
        onDataMutated={() => {
          loadMemories(0, false);
          loadStaticSections();
        }}
        onClose={handleCloseAdmin}
      />
    </div>
  );
}
