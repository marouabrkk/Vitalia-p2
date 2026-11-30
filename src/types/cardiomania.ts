export type MemoryStatus = 'pending' | 'approved' | 'rejected';

export interface Category {
  id: string;
  slug: string;
  label: string;
  description: string;
  sort_order: number;
  is_system: number;
}

export interface Memory {
  id: string;
  author_name: string | null;
  is_anonymous: number;
  category_slug: string;
  message: string;
  emoji: string | null;
  photo_url: string | null;
  status: MemoryStatus;
  likes_count: number;
  created_at: string;
}

export interface InsideJoke {
  id: string;
  quote: string;
  author_name: string | null;
  heart_beats: number;
  status: MemoryStatus;
  created_at: string;
}

export interface TimelineChapter {
  id: string;
  step_number: string;
  title: string;
  subtitle: string;
  date_label: string;
  description: string;
  sort_order: number;
}

export interface UploadedPhotoInfo {
  filename: string;
  url: string;
  sizeBytes: number;
  createdAt: string;
  referencedByCount: number;
}

export interface PublicConfig {
  storageMode: 'postgres' | 'sqlite' | 'tmp-sqlite';
  autoApprove: boolean;
  appUrl: string;
  heroPhotoUrl: string;
  tributePhotoUrl: string;
}

export interface AdminOverview {
  stats: {
    totalMemories: number;
    pendingMemories: number;
    approvedMemories: number;
    rejectedMemories: number;
    totalJokes: number;
    totalPhotos: number;
  };
  autoApprove: boolean;
  storageMode: 'postgres' | 'sqlite' | 'tmp-sqlite';
  heroPhotoUrl: string;
  tributePhotoUrl: string;
  memories: Memory[];
  categories: Category[];
  jokes: InsideJoke[];
  timeline: TimelineChapter[];
  photos: UploadedPhotoInfo[];
}
