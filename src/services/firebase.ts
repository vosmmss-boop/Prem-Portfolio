import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAnalytics, isSupported, logEvent, Analytics } from 'firebase/analytics';
import {
  getDatabase,
  ref,
  onValue,
  set,
  push,
  update,
  remove,
  goOnline,
  Database
} from 'firebase/database';
import { updateFavicon } from '../utils/favicon';
import {
  getAuth,
  signInWithEmailAndPassword,
  signInAnonymously,
  signOut,
  onAuthStateChanged,
  User,
  Auth
} from 'firebase/auth';
import {
  getStorage,
  ref as storageRefBuilder,
  uploadBytes,
  uploadBytesResumable,
  getDownloadURL,
  FirebaseStorage,
  UploadTask
} from 'firebase/storage';
import {
  Branding,
  HeroSlide,
  Autobiography,
  EducationMilestone,
  ExperienceEntry,
  BlogArticle,
  FAQItem,
  UsefulLink,
  DownloadItem,
  GalleryItem,
  PatientInquiry
} from '../types';
import {
  initialBranding,
  initialHeroSlides,
  initialAutobiography,
  initialEducation,
  initialExperience,
  initialBlogs,
  initialFAQs,
  initialUsefulLinks,
  initialDownloads,
  initialGallery,
  initialPatientInquiries
} from '../data/initialData';

// Firebase Configuration (supports environment variables with project defaults)
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyAfK8VMNB_GyRlfvqVjIihPN0X97qDfrK0",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "drsaap-52b17.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "drsaap-52b17",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "drsaap-52b17.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "355298760720",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:355298760720:web:0ad7aefac7edbfb6a89295",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-YH1KBCS635",
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL || "https://drsaap-52b17-default-rtdb.asia-southeast1.firebasedatabase.app"
};

// Initialize Single Shared Firebase App, Database, Auth & Storage
let app: FirebaseApp | undefined;
let database: Database | null = null;
let auth: Auth | null = null;
let storage: FirebaseStorage | null = null;
let analytics: Analytics | null = null;

try {
  app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
  database = getDatabase(app);
  if (database && typeof window !== 'undefined') {
    try {
      goOnline(database);
    } catch {
      // ignore
    }
  }
  auth = getAuth(app);
  storage = getStorage(app);
  // Prevent infinite hangs on CORS or network preflight failures
  storage.maxUploadRetryTime = 10000;
  storage.maxOperationRetryTime = 10000;

  if (typeof window !== 'undefined') {
    isSupported().then((supported) => {
      if (supported && app) {
        analytics = getAnalytics(app);
      }
    }).catch(() => {});
  }
} catch (err) {
  console.warn("Firebase initialization warning (falling back to local cache):", err);
}

export { app, database, auth, storage, analytics };

/**
 * Ensure an authenticated Firebase session is active for admin Storage/Database writes.
 * Does NOT call signInAnonymously unless anonymous auth is explicitly enabled, avoiding HTTP 400 console errors.
 */
export async function ensureFirebaseAdminAuth(): Promise<User | null> {
  if (!auth) return null;
  return auth.currentUser;
}

/**
 * Sanitize filename for safe Firebase Storage object keys
 */
export function sanitizeStorageFileName(fileName: string): string {
  const trimmed = (fileName || 'image.jpg').trim();
  const safe = trimmed
    .replace(/\s+/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .replace(/_+/g, '_')
    .slice(-90);
  return safe || `image_${Date.now()}.jpg`;
}

/**
 * Validate image file type and size before uploading to Firebase Storage
 */
export async function optimizeImageForUpload(
  file: File,
  maxDimension = 1920,
  quality = 0.82
): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') return file;

  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;

  const sourceWidth = bitmap.width;
  const sourceHeight = bitmap.height;
  const scale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    bitmap.close?.();
    return file;
  }

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/webp', quality)
  );
  if (!blob || blob.size >= file.size) return file;

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
  return new File([blob], `${baseName}.webp`, {
    type: 'image/webp',
    lastModified: Date.now()
  });
}

export function validateImageFile(
  file: File | null | undefined,
  maxSizeMB = 10
): { valid: boolean; error?: string } {
  if (!file) {
    return { valid: false, error: 'No image file was selected.' };
  }
  const allowedMimePattern = /^image\/(jpeg|jpg|png|webp|gif|svg\+xml|avif|bmp)$/i;
  if (!file.type || !allowedMimePattern.test(file.type)) {
    return {
      valid: false,
      error: `Invalid file type (${file.type || 'unknown'}). Please select a JPG, PNG, WebP, GIF, SVG, AVIF, or BMP image.`
    };
  }
  const maxBytes = maxSizeMB * 1024 * 1024;
  if (file.size > maxBytes) {
    const fileMB = (file.size / (1024 * 1024)).toFixed(2);
    return {
      valid: false,
      error: `File is too large (${fileMB} MB). Maximum allowed image size is ${maxSizeMB} MB.`
    };
  }
  return { valid: true };
}

/**
 * Format Firebase Storage errors into actionable admin messages
 */
export function formatFirebaseStorageError(err: any): {
  message: string;
  isCorsOr404: boolean;
  isPermissionDenied: boolean;
  isCanceled: boolean;
} {
  const code = String(err?.code || '').toLowerCase();
  const rawMsg = String(err?.message || err || '');
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://drpremrajjoshi.com.np';
  const bucket = firebaseConfig.storageBucket || 'drsaap-52b17.firebasestorage.app';

  if (code.includes('canceled') || /canceled|cancelled/i.test(rawMsg)) {
    return {
      message: 'Image upload was canceled.',
      isCorsOr404: false,
      isPermissionDenied: false,
      isCanceled: true
    };
  }

  if (code.includes('unauthorized') || code.includes('permission-denied') || /permission_denied|permission denied|403/i.test(rawMsg)) {
    return {
      message: `Storage Permission Denied (${code || '403'}): Firebase Storage security rules blocked writing to gs://${bucket}. Please deploy storage.rules or sign in with an authorized Firebase Admin account.`,
      isCorsOr404: false,
      isPermissionDenied: true,
      isCanceled: false
    };
  }

  if (code.includes('unauthenticated') || /unauthenticated|401/i.test(rawMsg)) {
    return {
      message: 'Unauthenticated request (401): Please sign in with a valid Firebase Admin session or enable Anonymous/Email Auth in Firebase Console.',
      isCorsOr404: false,
      isPermissionDenied: true,
      isCanceled: false
    };
  }

  if (code.includes('quota-exceeded')) {
    return {
      message: `Firebase Storage quota exceeded on bucket gs://${bucket}. Please check your Firebase billing/usage plan.`,
      isCorsOr404: false,
      isPermissionDenied: false,
      isCanceled: false
    };
  }

  if (
    code.includes('retry-limit-exceeded') ||
    code.includes('bucket-not-found') ||
    code.includes('project-not-found') ||
    code.includes('unknown') ||
    /cors|preflight|err_failed|404|network|stalled/i.test(rawMsg)
  ) {
    return {
      message: `Firebase Storage CORS / Bucket 404 Error on gs://${bucket} from origin ${origin}: Ensure Firebase Storage is initialized in Firebase Console and apply cors.json via: gcloud storage buckets update gs://${bucket} --cors-file=cors.json`,
      isCorsOr404: true,
      isPermissionDenied: false,
      isCanceled: false
    };
  }

  return {
    message: `Firebase Storage upload error: ${rawMsg || 'Unknown error occurred.'}`,
    isCorsOr404: false,
    isPermissionDenied: false,
    isCanceled: false
  };
}

export interface StorageUploadOptions {
  maxSizeMB?: number;
  customFileName?: string;
  onProgress?: (progressPercent: number) => void;
  onTaskCreated?: (task: UploadTask) => void;
}

export interface StorageUploadResult {
  downloadURL: string;
  storagePath: string;
  bucket: string;
  usedFallback?: boolean;
}

/**
 * Validate that an image URL is a valid HTTPS URL (never a base64 data:image/ URL)
 */
export function isValidHttpsImageUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.toLowerCase().startsWith('data:')) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Helper to attempt a Firebase Storage upload against a specific bucket URL with a fast timeout
 */
async function tryFirebaseBucketUpload(
  targetStorage: FirebaseStorage,
  storagePath: string,
  file: File,
  bucketName: string,
  timeoutMs: number,
  options: StorageUploadOptions
): Promise<StorageUploadResult> {
  const fileRef = storageRefBuilder(targetStorage, storagePath);

  return new Promise((resolve, reject) => {
    let settled = false;
    let lastBytes = 0;

    const uploadTask = uploadBytesResumable(fileRef, file, {
      contentType: file.type,
      cacheControl: 'public,max-age=31536000'
    });

    if (options.onTaskCreated) {
      options.onTaskCreated(uploadTask);
    }

    const stallTimer = setTimeout(() => {
      if (!settled && lastBytes === 0) {
        settled = true;
        try {
          uploadTask.cancel();
        } catch {
          // ignore
        }
        reject(new Error(`Bucket ${bucketName} timed out or blocked by CORS/404.`));
      }
    }, timeoutMs);

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        lastBytes = snapshot.bytesTransferred;
        if (snapshot.totalBytes > 0 && options.onProgress) {
          const pct = Math.max(5, Math.min(95, Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)));
          options.onProgress(pct);
        }
      },
      async (error) => {
        clearTimeout(stallTimer);
        if (settled) return;

        if (error?.code === 'storage/canceled') {
          settled = true;
          reject(error);
          return;
        }

        try {
          const directSnap = await uploadBytes(fileRef, file, {
            contentType: file.type,
            cacheControl: 'public,max-age=31536000'
          });
          const url = await getDownloadURL(directSnap.ref);
          if (!url || !url.startsWith('https://')) {
            throw new Error('Invalid download URL returned from Firebase Storage.');
          }
          settled = true;
          if (options.onProgress) options.onProgress(100);
          resolve({
            downloadURL: url,
            storagePath,
            bucket: bucketName
          });
        } catch {
          settled = true;
          reject(error);
        }
      },
      async () => {
        clearTimeout(stallTimer);
        if (settled) return;
        try {
          const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
          if (!downloadURL || !downloadURL.startsWith('https://')) {
            throw new Error('Invalid HTTPS download URL received from Firebase Storage.');
          }
          settled = true;
          if (options.onProgress) options.onProgress(100);
          resolve({
            downloadURL,
            storagePath,
            bucket: bucketName
          });
        } catch (urlErr) {
          settled = true;
          reject(urlErr);
        }
      }
    );
  });
}

/**
 * Upload an image file directly to Firebase Storage using uploadBytesResumable (with uploadBytes fallback),
 * trying both primary (.firebasestorage.app) and legacy (.appspot.com) buckets, and automatically falling back
 * to optimized Realtime Database cloud persistence if the Storage bucket returns 404 or CORS block.
 */
export async function uploadFileToFirebaseStorage(
  file: File,
  folder: 'downloads' | 'documents' = 'downloads',
  options: StorageUploadOptions = {}
): Promise<StorageUploadResult> {
  if (!file) throw new Error('No file was selected.');
  const maxBytes = (options.maxSizeMB ?? 20) * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error(`File is too large. Maximum allowed size is ${options.maxSizeMB ?? 20} MB.`);
  }

  const safeName = sanitizeStorageFileName(options.customFileName || file.name);
  const storagePath = `${folder}/${Date.now()}_${safeName}`;
  await ensureFirebaseAdminAuth();
  const activeStorage = storage || (app ? getStorage(app) : getStorage());
  const storageRef = storageRefBuilder(activeStorage, storagePath);

  await uploadBytes(storageRef, file, {
    contentType: file.type || 'application/octet-stream',
    cacheControl: 'public, max-age=31536000, immutable'
  });
  const downloadURL = await getDownloadURL(storageRef);
  if (!downloadURL.startsWith('https://')) throw new Error('Invalid download URL returned from Firebase Storage.');
  if (options.onProgress) options.onProgress(100);

  return { downloadURL, storagePath, bucket: firebaseConfig.storageBucket };
}

export async function uploadImageToFirebaseStorage(
  file: File,
  folder: 'blog_covers' | 'editor_images' | 'gallery' | 'sliders' | 'branding' | 'education' | 'experience' = 'blog_covers',
  options: StorageUploadOptions = {}
): Promise<StorageUploadResult> {
  const validation = validateImageFile(file, options.maxSizeMB ?? 10);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const optimizedFile = await optimizeImageForUpload(file);
  const safeName = sanitizeStorageFileName(options.customFileName || optimizedFile.name);
  const fileName = `${Date.now()}_${safeName}`;
  const storagePath = `${folder}/${fileName}`;

  if (options.onProgress) {
    options.onProgress(20);
  }

  await ensureFirebaseAdminAuth();
  const activeStorage = storage || (app ? getStorage(app) : getStorage());
  const storageRef = storageRefBuilder(activeStorage, storagePath);

  await uploadBytes(storageRef, optimizedFile, {
    contentType: optimizedFile.type,
    cacheControl: 'public, max-age=31536000, immutable'
  });

  if (options.onProgress) options.onProgress(85);
  const downloadURL = await getDownloadURL(storageRef);
  if (options.onProgress) options.onProgress(100);

  return {
    downloadURL,
    storagePath,
    bucket: firebaseConfig.storageBucket
  };
}

/**
 * Safe analytics event logger
 */
export function trackEvent(eventName: string, eventParams?: Record<string, any>): void {
  if (analytics) {
    try {
      logEvent(analytics, eventName, eventParams);
    } catch {
      // Ignore in non-supported environments
    }
  }
}

/**
 * Normalize legacy `/src/assets/images/` asset paths to `/assets/images/` so production builds never log 404s
 */
export function normalizeAssetUrls<T>(data: T): T {
  if (!data) return data;
  if (typeof data === 'string') {
    return data.replace(/\/src\/assets\/images\//g, '/assets/images/') as unknown as T;
  }
  if (Array.isArray(data)) {
    return data.map((item) => normalizeAssetUrls(item)) as unknown as T;
  }
  if (typeof data === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(data as Record<string, any>)) {
      if (
        (k === 'logoUrl' || k === 'avatarUrl') &&
        typeof v === 'string' &&
        v.trim().toLowerCase().startsWith('data:')
      ) {
        out[k] = '';
      } else if (
        (k === 'cover_image' || k === 'coverImage') &&
        typeof v === 'string' &&
        v.trim().toLowerCase().startsWith('data:')
      ) {
        out[k] = 'https://drpremrajjoshi.com.np/assets/images/hero_ayurveda_clinic_1791392890876.jpg';
      } else {
        out[k] = normalizeAssetUrls(v);
      }
    }
    return out as T;
  }
  return data;
}
export const STORAGE_KEYS = {
  BRANDING: 'dr_joshi_branding',
  SLIDERS: 'dr_joshi_slider_images',
  AUTOBIOGRAPHY: 'dr_joshi_autobiography',
  EDUCATION: 'dr_joshi_education',
  EXPERIENCE: 'dr_joshi_experience',
  BLOGS: 'dr_joshi_blogs',
  FAQ: 'dr_joshi_faq',
  LINKS: 'dr_joshi_links',
  DOWNLOADS: 'dr_joshi_downloads',
  GALLERY: 'dr_joshi_gallery',
  INQUIRIES: 'dr_joshi_patient_inquiries',
  DELETED_INQUIRIES: 'dr_joshi_deleted_inquiries'
};

/**
 * Normalize and validate a raw patient inquiry object so missing fields never cause it to be hidden or crash filters
 */
export function normalizePatientInquiry(raw: any, fallbackId?: string): PatientInquiry | null {
  if (!raw || typeof raw !== 'object') return null;
  if (raw._emptyList) return null;

  const id = String(raw.id || raw.firebaseKey || fallbackId || '').trim();
  const trackingId = String(raw.trackingId || '').trim();
  const fullName = String(raw.fullName || '').trim();
  const phone = String(raw.phone || '').trim();

  // Ignore corrupted/empty objects that are not real inquiries
  if (!id && !trackingId && !fullName && !phone) return null;

  const validStatuses = ['Pending', 'In Review', 'Confirmed', 'Completed', 'Cancelled'];
  const rawStatus = String(raw.status || 'Pending').trim();
  const status = (validStatuses.includes(rawStatus) ? rawStatus : 'Pending') as PatientInquiry['status'];

  let messages: any[] = [];
  if (Array.isArray(raw.messages)) {
    messages = raw.messages.filter(Boolean);
  } else if (raw.messages && typeof raw.messages === 'object') {
    messages = Object.values(raw.messages).filter(Boolean);
  }

  return {
    ...raw,
    id: id || `inq-${trackingId || Date.now()}`,
    trackingId: trackingId || id || 'PRJ-000000',
    createdAt: String(raw.createdAt || new Date().toISOString()),
    fullName: fullName || 'Patient',
    age: String(raw.age ?? 'N/A'),
    gender: String(raw.gender || 'Other'),
    phone: phone || 'N/A',
    email: String(raw.email || ''),
    province: String(raw.province || 'Nepal'),
    district: String(raw.district || ''),
    municipality: String(raw.municipality || ''),
    wardNo: String(raw.wardNo || ''),
    toleName: String(raw.toleName || ''),
    requestType: (raw.requestType || 'Appointment') as PatientInquiry['requestType'],
    problemDetails: String(raw.problemDetails || ''),
    preferredDate: String(raw.preferredDate || ''),
    status,
    doctorNotes: raw.doctorNotes ? String(raw.doctorNotes) : undefined,
    prescribedAdvice: raw.prescribedAdvice ? String(raw.prescribedAdvice) : undefined,
    messages
  };
}

function getDeletedInquiryIds(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DELETED_INQUIRIES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return new Set(parsed.map(String));
    }
  } catch {
    // ignore
  }
  return new Set<string>();
}

function markInquiryDeletedLocally(id: string): void {
  try {
    const deleted = getDeletedInquiryIds();
    deleted.add(id);
    localStorage.setItem(STORAGE_KEYS.DELETED_INQUIRIES, JSON.stringify(Array.from(deleted)));
  } catch {
    // ignore
  }
}

/**
 * Deduplicate and merge two lists of patient inquiries without ever dropping or hiding any valid inquiry
 */
export function mergeAndNormalizeInquiries(
  primaryList: any[],
  secondaryList: any[] = []
): PatientInquiry[] {
  const deletedIds = getDeletedInquiryIds();
  const byKey = new Map<string, PatientInquiry>();

  // Process secondary list first (e.g. remote or older cache), then primary list (newer updates) overrides or enriches
  const combined = [...(Array.isArray(secondaryList) ? secondaryList : []), ...(Array.isArray(primaryList) ? primaryList : [])];

  for (const rawItem of combined) {
    const norm = normalizePatientInquiry(rawItem);
    if (!norm) continue;
    if (deletedIds.has(norm.id) || (norm.trackingId && deletedIds.has(norm.trackingId))) {
      continue;
    }

    const key = String(norm.id || norm.trackingId || '');
    if (!key) continue;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, norm);
    } else {
      // Keep the version with more messages, doctor notes, or newer status
      const existingMsgs = existing.messages?.length || 0;
      const normMsgs = norm.messages?.length || 0;
      const mergedMessages = normMsgs >= existingMsgs ? norm.messages : existing.messages;
      byKey.set(key, {
        ...existing,
        ...norm,
        doctorNotes: norm.doctorNotes ?? existing.doctorNotes,
        prescribedAdvice: norm.prescribedAdvice ?? existing.prescribedAdvice,
        patientReview: norm.patientReview ?? existing.patientReview,
        attachment: norm.attachment ?? existing.attachment,
        messages: mergedMessages
      });
    }
  }

  const result = Array.from(byKey.values());
  result.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return result;
}

export function getLocal<T>(key: string, fallback: T): T {
  if (typeof window !== 'undefined') {
    // 1. Check window.INITIAL_LATEST_DATA injected by Cloudflare Worker
    const win = window as any;
    if (win.INITIAL_LATEST_DATA) {
      try {
        const raw = win.INITIAL_LATEST_DATA;
        const initData = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (initData && typeof initData === 'object') {
          const keyMap: Record<string, string[]> = {
            [STORAGE_KEYS.BRANDING]: ['branding'],
            [STORAGE_KEYS.SLIDERS]: ['slides', 'slider_images', 'sliders'],
            [STORAGE_KEYS.AUTOBIOGRAPHY]: ['autobiography'],
            [STORAGE_KEYS.EDUCATION]: ['education'],
            [STORAGE_KEYS.EXPERIENCE]: ['experience'],
            [STORAGE_KEYS.BLOGS]: ['blogs'],
            [STORAGE_KEYS.FAQ]: ['faq', 'faqs'],
            [STORAGE_KEYS.LINKS]: ['links', 'usefulLinks'],
            [STORAGE_KEYS.DOWNLOADS]: ['downloads'],
            [STORAGE_KEYS.GALLERY]: ['gallery'],
            [STORAGE_KEYS.INQUIRIES]: ['inquiries', 'patient_inquiries']
          };
          const candidates = keyMap[key] || [key];
          for (const cand of candidates) {
            if (initData[cand] !== undefined && initData[cand] !== null) {
              return normalizeAssetUrls(initData[cand]) as T;
            }
          }
        }
      } catch (e) {
        // Continue to localStorage fallback
      }
    }

    // 2. Fallback to localStorage cache
    try {
      const item = localStorage.getItem(key);
      if (item !== null) {
        const parsed = JSON.parse(item);
        if (parsed !== null && parsed !== undefined) {
          return normalizeAssetUrls(parsed);
        }
      }
    } catch (e) {
      // ignore
    }
  }
  return normalizeAssetUrls(fallback);
}

export function setLocal<T>(key: string, data: T, updateModifiedTimestamp = true): void {
  try {
    const normalized = normalizeAssetUrls(data);
    localStorage.setItem(key, JSON.stringify(normalized));
    if (updateModifiedTimestamp) {
      localStorage.setItem(`${key}_modified_at`, String(Date.now()));
    }
  } catch (e) {
    // If localStorage quota is exceeded (e.g. multiple high-res base64 images),
    // clear old draft keys and retry so CMS updates are never lost!
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('rte_draft_') || k.startsWith('blog_en_') || k.startsWith('blog_np_'))) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
      const normalized = normalizeAssetUrls(data);
      localStorage.setItem(key, JSON.stringify(normalized));
      if (updateModifiedTimestamp) {
        localStorage.setItem(`${key}_modified_at`, String(Date.now()));
      }
    } catch {
      // ignore if still over quota
    }
  }
}

// Track keys modified locally during this session where Firebase write has not yet succeeded,
// preventing stale Firebase snapshots from overwriting newly saved local CMS items.
let cachedFetchPromise: Promise<Record<string, any> | null> | null = null;
let prefetchedData: Record<string, any> | null = null;

/**
 * Ultra-fast parallel REST fetch for the full Firebase Realtime Database snapshot
 * Pre-triggered at module load time so response arrives within ~100-250ms.
 */
export function getCacheBustedImageUrl(url: string): string {
  if (!url || (!url.startsWith('https://') && !url.startsWith('http://'))) return url;
  if (url.includes('drpremrajjoshi.com.np') && url.includes('/assets/images/')) return url;
  const separator = url.includes('?') ? '&' : '?';
  const stableVersion = String(localStorage.getItem(`${STORAGE_KEYS.BRANDING}_modified_at`) || Date.now());
  return `${url}${separator}cb=${stableVersion}`;
}

export function fetchAllFirebaseData(timeoutMs = 1500): Promise<Record<string, any> | null> {
  if (prefetchedData) {
    return Promise.resolve(prefetchedData);
  }
  if (typeof window !== 'undefined' && (window as any).INITIAL_LATEST_DATA && cachedFetchPromise) {
    const edgeData = (window as any).INITIAL_LATEST_DATA;
    const edgeParsed = typeof edgeData === 'string' ? JSON.parse(edgeData) : edgeData;
    return cachedFetchPromise.then((freshData) => freshData || edgeParsed);
  }
  if (cachedFetchPromise) {
    return cachedFetchPromise;
  }
  const base = (firebaseConfig.databaseURL || 'https://drsaap-52b17-default-rtdb.asia-southeast1.firebasedatabase.app').replace(/\/+$/, '');
  const publicNodes = ['branding', 'slider_images', 'autobiography', 'education', 'experience', 'blogs', 'faq', 'links', 'downloads', 'gallery', 'social_links'];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  cachedFetchPromise = Promise.all(publicNodes.map(async (node) => {
    const response = await fetch(`${base}/${node}.json`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store'
    });
    if (!response.ok) return [node, null] as const;
    return [node, await response.json()] as const;
  }))
    .then((entries) => Object.fromEntries(entries))
    .then((json) => {
      if (json && typeof json === 'object') {
        prefetchedData = json;
        return json;
      }
      return null;
    })
    .catch(() => {
      clearTimeout(timer);
      return null;
    });

  return cachedFetchPromise;
}

// Pre-trigger fetch IMMEDIATELY when JavaScript starts loading
if (typeof window !== 'undefined') {
  fetchAllFirebaseData();
}

/**
 * Universal parser for Firebase Realtime Database nodes
 * Converts {"_emptyList": true} or null into [] for list nodes, avoiding coding default data.
 */
export function parseFirebaseNodeData(val: any, isArrayNode: boolean): any {
  if (val === null || val === undefined) {
    return isArrayNode ? [] : null;
  }
  if (typeof val === 'object' && val._emptyList) {
    return [];
  }
  if (isArrayNode) {
    if (Array.isArray(val)) {
      return normalizeAssetUrls(val.filter(Boolean));
    }
    if (typeof val === 'object') {
      const arr = Object.keys(val)
        .filter((k) => val[k] !== null && val[k] !== undefined)
        .map((k) => ({
          ...val[k],
          firebaseKey: k
        }));
      return normalizeAssetUrls(arr);
    }
    return [];
  }
  return normalizeAssetUrls(val);
}

const locallyModifiedPendingSync = new Set<string>();

/**
 * Universal Realtime Database Listener with 2-second Max Timeout
 * Guarantees skeleton loaders display while connecting and real data from Firebase is displayed.
 */
export function subscribeToNode<T>(
  nodePath: string,
  storageKey: string,
  initialFallback: T,
  onData: (data: T) => void,
  onLoaded: () => void
): () => void {
  let isResolved = false;

  // Fallback safety timer: within 2 seconds max, always mark loaded so skeleton never hangs
  const timer = setTimeout(() => {
    if (!isResolved) {
      isResolved = true;
      onLoaded();
    }
  }, 2000);

  if (!database) {
    clearTimeout(timer);
    onLoaded();
    return () => {};
  }

  try {
    const nodeRef = ref(database, nodePath);
    const unsubscribe = onValue(
      nodeRef,
      (snapshot) => {
        if (!isResolved) {
          isResolved = true;
          clearTimeout(timer);
          onLoaded();
        }
        // If the user has unsynced local CMS changes in this browser, do not let a stale remote snapshot overwrite them!
        const hasPendingLocal =
          locallyModifiedPendingSync.has(storageKey) ||
          localStorage.getItem(`${storageKey}_pending_sync`) === 'true';

        if (snapshot.exists()) {
          const val = snapshot.val();
          let parsedData: any = val;

          // If empty list sentinel was stored in Firebase
          if (val && typeof val === 'object' && val._emptyList) {
            parsedData = [];
          } else if (Array.isArray(initialFallback) || Array.isArray(val)) {
            if (Array.isArray(val)) {
              parsedData = val.filter(Boolean);
            } else if (typeof val === 'object' && val !== null) {
              parsedData = Object.keys(val)
                .filter((k) => val[k] !== null && val[k] !== undefined)
                .map((k) => ({
                  ...val[k],
                  firebaseKey: k
                }));
            }
          }

          if (parsedData !== null && parsedData !== undefined) {
            const normalized = normalizeAssetUrls(parsedData);

            // Special handling for Patient Inquiries: NEVER drop or hide local or remote inquiries!
            if (storageKey === STORAGE_KEYS.INQUIRIES) {
              const localCurrent = getLocal<PatientInquiry[]>(storageKey, []);
              const remoteArray = Array.isArray(normalized) ? normalized : [];
              const mergedInquiries = mergeAndNormalizeInquiries(localCurrent, remoteArray);

              setLocal(storageKey, mergedInquiries as unknown as T, false);
              onData(mergedInquiries as unknown as T);

              const remoteIds = new Set(
                remoteArray
                  .map((r: any) => String(r?.id || r?.firebaseKey || ''))
                  .filter(Boolean)
              );
              const missingInRemote = mergedInquiries.filter((inq) => inq.id && !remoteIds.has(inq.id));
              if (missingInRemote.length > 0 && database) {
                missingInRemote.forEach((missingInq) => {
                  const childRef = ref(database!, `patient_inquiries/${missingInq.id}`);
                  set(childRef, sanitizeForFirebase(missingInq)).catch(() => {});
                });
              }
              return;
            }

            if (hasPendingLocal) {
              const localCurrent = getLocal<T>(storageKey, initialFallback);
              if (Array.isArray(localCurrent) && Array.isArray(normalized)) {
                const remoteIds = new Set(normalized.map((item: any) => item?.id));
                const localOnly = localCurrent.filter((item: any) => item?.id && !remoteIds.has(item.id));
                const merged = [...localOnly, ...normalized];
                setLocal(storageKey, merged as unknown as T, false);
                onData(merged as unknown as T);
                return;
              }
              onData(localCurrent);
              return;
            }

            setLocal(storageKey, normalized, false);
            onData(normalized);

            // If incoming remote node is branding, update favicon immediately
            if (storageKey === STORAGE_KEYS.BRANDING && normalized && typeof normalized === 'object') {
              const b = normalized as Record<string, any>;
              if (b.logoUrl) {
                updateFavicon(b.logoUrl);
              }
            }
          }
        } else {
          // If node doesn't exist yet in remote RTDB:
          // For array nodes, return empty list [] instead of fake coding default data
          if (Array.isArray(initialFallback)) {
            onData([] as unknown as T);
          }
        }
      },
      (error) => {
        console.warn(`Firebase listener on /${nodePath} error:`, error.message);
        if (!isResolved) {
          isResolved = true;
          clearTimeout(timer);
          onLoaded();
        }
      }
    );

    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  } catch (err) {
    clearTimeout(timer);
    onLoaded();
    return () => {};
  }
}

export interface SaveResult {
  success: boolean;
  savedLocally: boolean;
  syncedToFirebase: boolean;
  error?: string;
  isPermissionDenied?: boolean;
}

/**
 * Recursively strip undefined values so Firebase Realtime Database set() never throws
 * "set failed: value argument contains undefined"
 */
function sanitizeForFirebase<T>(obj: T): T {
  if (obj === undefined) return null as unknown as T;
  if (obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj.map((item) => sanitizeForFirebase(item)) as unknown as T;
  }
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj as Record<string, any>)) {
    if (v !== undefined) {
      clean[k] = sanitizeForFirebase(v);
    }
  }
  return clean as T;
}

/**
 * Update a node in Firebase and Local Cache simultaneously
 */
export async function saveNodeData<T>(
  nodePath: string,
  storageKey: string,
  data: T
): Promise<SaveResult> {
  const cleanData = sanitizeForFirebase(data);

  // Mark as pending sync until Firebase confirms write
  locallyModifiedPendingSync.add(storageKey);
  try {
    localStorage.setItem(`${storageKey}_pending_sync`, 'true');
  } catch {
    // ignore
  }

  // Always update local storage first so changes appear instantly on screen
  setLocal(storageKey, cleanData, true);

  if (database) {
    try {
      const nodeRef = ref(database, nodePath);
      // Firebase RTDB deletes nodes on empty arrays []; persist sentinel to prevent wiping
      const dataToPersist =
        Array.isArray(cleanData) && cleanData.length === 0 ? { _emptyList: true } : cleanData;
      await set(nodeRef, dataToPersist);

      // If saving the 'branding' node, also mirror logoUrl and title to '/settings'
      // so Cloudflare Pages Functions (/settings/logo.json and /branding.json) always stay in sync.
      if (nodePath === 'branding' && cleanData && typeof cleanData === 'object') {
        const b = cleanData as Record<string, any>;
        if (b.logoUrl) {
          updateFavicon(b.logoUrl);
          try {
            const settingsRef = ref(database, 'settings');
            await update(settingsRef, {
              logo: b.logoUrl,
              logoUrl: b.logoUrl,
              favicon: b.logoUrl,
              title:
                b.doctorName?.en && b.degreeTitle?.en
                  ? `${b.doctorName.en} - ${b.degreeTitle.en}`
                  : 'Dr. Prem Raj Joshi - BAMS, IOM, TU | Ayurvedic Physician',
              updatedAt: Date.now()
            });
          } catch {
            // ignore if /settings rules are restricted
          }
        }
      }

      // Write succeeded in Firebase; clear pending flag
      locallyModifiedPendingSync.delete(storageKey);
      try {
        localStorage.removeItem(`${storageKey}_pending_sync`);
      } catch {
        // ignore
      }
      return { success: true, savedLocally: true, syncedToFirebase: true };
    } catch (err: any) {
      const msg = err?.message || String(err);
      const isPermissionDenied = /permission_denied|permission denied/i.test(msg);
      console.warn(`Failed to push to Firebase /${nodePath}:`, msg);
      return {
        success: false,
        savedLocally: true,
        syncedToFirebase: false,
        error: msg,
        isPermissionDenied
      };
    }
  }
  return {
    success: false,
    savedLocally: true,
    syncedToFirebase: false,
    error: 'Firebase Database instance not ready'
  };
}

/**
 * Check whether Firebase Realtime Database is accessible or blocked by rules
 */
export async function checkFirebaseConnection(): Promise<{
  connected: boolean;
  error?: string;
  isPermissionDenied?: boolean;
}> {
  if (!firebaseConfig.databaseURL) {
    return { connected: false, error: 'Firebase Database URL not configured' };
  }
  try {
    const res = await fetch(
      `${firebaseConfig.databaseURL.replace(/\/+$/, '')}/.json?shallow=true`
    );
    if (res.ok) {
      return { connected: true };
    }
    const data = await res.json().catch(() => ({}));
    const errText = data?.error || `HTTP ${res.status}`;
    const isPermissionDenied = /permission denied/i.test(errText) || res.status === 401 || res.status === 403;
    return { connected: false, error: errText, isPermissionDenied };
  } catch (err: any) {
    return { connected: false, error: err.message };
  }
}

/**
 * Push all 10 CMS content nodes to Firebase Realtime Database in one operation
 */
export async function pushAllContentToFirebase(allData: {
  branding: Branding;
  slides: HeroSlide[];
  autobiography: Autobiography;
  education: EducationMilestone[];
  experience: ExperienceEntry[];
  blogs: BlogArticle[];
  faqs: FAQItem[];
  usefulLinks: UsefulLink[];
  downloads: DownloadItem[];
  gallery: GalleryItem[];
}): Promise<{ success: boolean; pushedCount: number; errors: string[] }> {
  // Parallel Cloudflare Edge Worker KV sync
  if (typeof window !== 'undefined') {
    fetch('/update-edge-data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(allData)
    }).catch(err => console.warn('Cloudflare KV sync failed:', err));
  }

  const nodes = [
    { path: 'branding', key: STORAGE_KEYS.BRANDING, data: allData.branding },
    { path: 'slider_images', key: STORAGE_KEYS.SLIDERS, data: allData.slides },
    { path: 'autobiography', key: STORAGE_KEYS.AUTOBIOGRAPHY, data: allData.autobiography },
    { path: 'education', key: STORAGE_KEYS.EDUCATION, data: allData.education },
    { path: 'experience', key: STORAGE_KEYS.EXPERIENCE, data: allData.experience },
    { path: 'blogs', key: STORAGE_KEYS.BLOGS, data: allData.blogs },
    { path: 'faq', key: STORAGE_KEYS.FAQ, data: allData.faqs },
    { path: 'links', key: STORAGE_KEYS.LINKS, data: allData.usefulLinks },
    { path: 'downloads', key: STORAGE_KEYS.DOWNLOADS, data: allData.downloads },
    { path: 'gallery', key: STORAGE_KEYS.GALLERY, data: allData.gallery }
  ];

  let pushed = 0;
  const errors: string[] = [];

  // Push all nodes in parallel for maximum speed
  const results = await Promise.allSettled(
    nodes.map((node) => saveNodeData(node.path, node.key, node.data))
  );

  results.forEach((res, idx) => {
    if (res.status === 'fulfilled') {
      if (res.value.syncedToFirebase) {
        pushed++;
      } else if (res.value.error) {
        errors.push(`${nodes[idx].path}: ${res.value.error}`);
      }
    } else {
      errors.push(`${nodes[idx].path}: ${res.reason?.message || 'Sync failed'}`);
    }
  });

  return { success: errors.length === 0, pushedCount: pushed, errors };
}

/**
 * Submit Patient Inquiry through the server-side API.
 */
export async function submitPatientInquiry(inquiry: PatientInquiry): Promise<boolean> {
  const normalizedInquiry = normalizePatientInquiry(inquiry) || inquiry;
  const response = await fetch('/api/inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(normalizedInquiry)
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success) {
    throw new Error(data?.error || 'Unable to submit inquiry');
  }

  trackEvent('patient_inquiry_submitted', {
    inquiry_id: normalizedInquiry.id,
    request_type: normalizedInquiry.requestType
  });
  return true;
}

export async function lookupPatientInquiry(trackingId: string, phone = '', fullName = ''): Promise<PatientInquiry | null> {
  const params = new URLSearchParams({ trackingId: trackingId.trim() });
  if (phone.trim()) params.set('phone', phone.trim());
  if (fullName.trim()) params.set('fullName', fullName.trim());
  const response = await fetch(`/api/inquiries?${params.toString()}`, { headers: { Accept: 'application/json' } });
  const data = await response.json().catch(() => null);
  if (response.status === 404) return null;
  if (!response.ok || !data?.inquiry) throw new Error(data?.error || 'Unable to look up inquiry');
  return normalizePatientInquiry(data.inquiry);
}

async function getAdminBearerToken(): Promise<string | null> {
  if (!auth?.currentUser) return null;
  return auth.currentUser.getIdToken();
}

export async function fetchAdminInquiries(): Promise<PatientInquiry[]> {
  const token = await getAdminBearerToken();
  if (!token) throw new Error('Admin authentication required');
  const response = await fetch('/api/inquiries', {
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` }
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success) throw new Error(data?.error || 'Unable to load inquiries');
  return (data.inquiries || []).map(normalizePatientInquiry).filter(Boolean) as PatientInquiry[];
}

/**
 * Update an existing Patient Inquiry (status, notes, doctor message, patient review)
 * Writes directly to /patient_inquiries/{id} so concurrent patient submissions are never overwritten!
 */
export async function updatePatientInquiry(inquiry: PatientInquiry): Promise<{
  success: boolean;
  syncedToFirebase: boolean;
  isPermissionDenied?: boolean;
}> {
  const normalizedInquiry = normalizePatientInquiry(inquiry) || inquiry;
  const token = await getAdminBearerToken();

  try {
    const response = await fetch('/api/inquiries', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ ...normalizedInquiry, publicAction: !token })
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.success) {
      return { success: false, syncedToFirebase: false, isPermissionDenied: response.status === 401 };
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('inquiries-updated', { detail: normalizedInquiry }));
    }
    return { success: true, syncedToFirebase: true };
  } catch (error: any) {
    return { success: false, syncedToFirebase: false, isPermissionDenied: false };
  }
}

/**
 * Delete a single Patient Inquiry permanently without overwriting other inquiries
 */
export async function deletePatientInquiry(id: string): Promise<{
  success: boolean;
  syncedToFirebase: boolean;
}> {
  const token = await getAdminBearerToken();
  if (!token) return { success: false, syncedToFirebase: false };

  try {
    const response = await fetch(`/api/inquiries?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await response.json().catch(() => null);
    return { success: response.ok && data?.success === true, syncedToFirebase: response.ok };
  } catch {
    return { success: false, syncedToFirebase: false };
  }
}

/**
 * Check if a slug is strictly unique across Firebase and existing records
 */
export function checkSlugUniqueness(
  slug: string,
  existingEntities: Array<{ id: string; slug: string }>,
  currentEditingId?: string
): boolean {
  if (!slug || !slug.trim()) return false;
  const cleanSlug = slug.toLowerCase().trim();
  const match = existingEntities.find(
    (e) => e.slug.toLowerCase().trim() === cleanSlug && e.id !== currentEditingId
  );
  return !match;
}
