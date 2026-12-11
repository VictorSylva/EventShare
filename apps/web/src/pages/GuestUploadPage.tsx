import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  Camera,
  CheckCircle2,
  ImagePlus,
  Lock,
  MapPin,
  RefreshCw,
  UploadCloud,
  X,
} from 'lucide-react';
import { formatBytes } from '@eventshare/shared';
import { Button, Card } from '../components/ui';
import { api } from '../lib/api';

interface QueuedFile {
  id: string;
  file: File;
  previewUrl: string;
}

export function GuestUploadPage() {
  const { uploadToken } = useParams<{ uploadToken: string }>();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [notFoundError, setNotFoundError] = useState<string | null>(null);
  const [event, setEvent] = useState<Awaited<
    ReturnType<typeof api.getPublicEvent>
  >['event'] | null>(null);

  const [guestName, setGuestName] = useState('');
  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    uploadedCount: number;
    rejected: Array<{ filename: string; reason: string }>;
    requireModeration: boolean;
  } | null>(null);

  const loadEvent = useCallback(async () => {
    if (!uploadToken) return;
    try {
      const res = await api.getPublicEvent(uploadToken);
      setEvent(res.event);
    } catch (err) {
      setNotFoundError(
        err instanceof Error ? err.message : 'This event link could not be found.',
      );
    } finally {
      setLoading(false);
    }
  }, [uploadToken]);

  useEffect(() => {
    void loadEvent();
  }, [loadEvent]);

  useEffect(() => {
    return () => {
      queue.forEach((q) => URL.revokeObjectURL(q.previewUrl));
    };
  }, [queue]);

  function handleSelectFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setResult(null);
    setUploadError(null);
    const additions: QueuedFile[] = [];
    for (const file of Array.from(files)) {
      additions.push({
        id: `${file.name}-${file.size}-${Math.random()}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }
    setQueue((prev) => [...prev, ...additions].slice(0, 15));
  }

  function removeQueued(id: string) {
    setQueue((prev) => {
      const target = prev.find((q) => q.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((q) => q.id !== id);
    });
  }

  async function handleUpload() {
    if (!uploadToken || queue.length === 0) return;
    setUploading(true);
    setProgress(0);
    setUploadError(null);
    try {
      const res = await api.uploadGuestPhotos(
        uploadToken,
        queue.map((q) => q.file),
        guestName,
        setProgress,
      );
      queue.forEach((q) => URL.revokeObjectURL(q.previewUrl));
      setQueue([]);
      setResult({
        uploadedCount: res.uploaded.length,
        rejected: res.rejected,
        requireModeration: res.requireModeration,
      });
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Upload interrupted. Check your connection and tap Retry.',
      );
    } finally {
      setUploading(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <p className="text-sm text-[#5C5752]">Opening event album...</p>
      </div>
    );
  }

  if (notFoundError || !event) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <Card className="max-w-sm w-full p-7 text-center space-y-3">
          <AlertTriangle className="w-10 h-10 text-amber-600 mx-auto" />
          <h1 className="font-display text-2xl font-semibold">Event Not Found</h1>
          <p className="text-sm text-[#5C5752]">
            {notFoundError || 'Please scan the QR code again or check with your host.'}
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] pb-12">
      {/* Mobile-First Cover Hero */}
      <div className="relative h-56 sm:h-72 bg-[#181615] overflow-hidden">
        {event.coverPhotoUrl ? (
          <img
            src={event.coverPhotoUrl}
            alt={event.title}
            className="w-full h-full object-cover opacity-85"
          />
        ) : (
          <div
            className="w-full h-full opacity-90"
            style={{
              background: `linear-gradient(135deg, #181615 0%, ${event.accentColor} 100%)`,
            }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 max-w-lg mx-auto px-5 pb-6 text-white">
          <p
            className="text-[11px] font-semibold uppercase tracking-[0.2em]"
            style={{ color: '#FDE68A' }}
          >
            {event.brandName} • {event.eventType}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold leading-tight mt-1">
            {event.title}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-200">
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" /> {event.eventDate}
            </span>
            {event.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" /> {event.location}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Main Mobile Action Card */}
      <div className="max-w-lg mx-auto px-4 -mt-3 relative z-10 space-y-4">
        <Card className="p-5 sm:p-6 space-y-5 shadow-lg">
          <p className="text-sm text-[#5C5752] leading-relaxed">{event.welcomeMessage}</p>

          {!event.canUpload ? (
            <div className="rounded-2xl bg-stone-100 border border-stone-200 p-5 text-center space-y-2">
              <Lock className="w-7 h-7 text-stone-500 mx-auto" />
              <p className="font-semibold text-sm text-[#181615]">Uploads Paused</p>
              <p className="text-xs text-[#5C5752]">{event.disabledReason}</p>
            </div>
          ) : (
            <>
              {event.allowGuestNames && (
                <div>
                  <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
                    Your Name (Optional)
                  </label>
                  <input
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="e.g. Tunde from Table 4"
                    maxLength={80}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600/30"
                  />
                </div>
              )}

              {/* Hidden native capture & multi-select gallery inputs */}
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => handleSelectFiles(e.target.files)}
                className="hidden"
              />
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
                multiple
                onChange={(e) => handleSelectFiles(e.target.files)}
                className="hidden"
              />

              {/* Prominent Tap Targets */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => cameraInputRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-2 py-5 px-3 rounded-2xl text-white font-medium text-sm shadow-sm active:scale-[0.98] transition-transform cursor-pointer"
                  style={{ backgroundColor: event.accentColor || '#B45309' }}
                >
                  <Camera className="w-6 h-6" />
                  <span>Take Photo</span>
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-2 py-5 px-3 rounded-2xl bg-[#181615] text-white font-medium text-sm shadow-sm active:scale-[0.98] transition-transform cursor-pointer"
                >
                  <ImagePlus className="w-6 h-6" />
                  <span>Choose Gallery</span>
                </button>
              </div>
              <p className="text-[11px] text-center text-stone-400">
                Supports JPEG, PNG, WebP &amp; HEIC • Up to 15 photos per batch • Full
                quality preserved
              </p>

              {/* Selected Queue */}
              {queue.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-black/8">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#181615]">
                      {queue.length} photo{queue.length === 1 ? '' : 's'} ready
                    </span>
                    <span className="text-stone-500 tabular-nums">
                      {formatBytes(queue.reduce((s, q) => s + q.file.size, 0))}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {queue.map((item) => (
                      <div
                        key={item.id}
                        className="relative aspect-square rounded-xl overflow-hidden bg-stone-100 border border-black/10"
                      >
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="w-full h-full object-cover"
                        />
                        {!uploading && (
                          <button
                            type="button"
                            onClick={() => removeQueued(item.id)}
                            className="absolute top-1 right-1 h-6 w-6 rounded-full bg-black/65 text-white flex items-center justify-center cursor-pointer"
                            aria-label="Remove"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {uploading && (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-medium">
                        <span>Uploading original photos...</span>
                        <span className="tabular-nums">{progress}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-stone-200 overflow-hidden">
                        <div
                          className="h-full bg-emerald-600 transition-all duration-150"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {uploadError && (
                    <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800 space-y-2">
                      <p>{uploadError}</p>
                      <Button
                        size="sm"
                        variant="danger"
                        className="w-full"
                        onClick={handleUpload}
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Retry Upload
                      </Button>
                    </div>
                  )}

                  {!uploadError && (
                    <Button
                      size="lg"
                      className="w-full"
                      disabled={uploading}
                      onClick={handleUpload}
                    >
                      <UploadCloud className="w-5 h-5" />
                      {uploading
                        ? `Uploading (${progress}%)...`
                        : `Upload ${queue.length} Photo${queue.length === 1 ? '' : 's'}`}
                    </Button>
                  )}
                </div>
              )}

              {/* Success Confirmation */}
              {result && (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 text-center space-y-2 animate-fade-in">
                  <CheckCircle2 className="w-9 h-9 text-emerald-700 mx-auto" />
                  <h2 className="font-semibold text-emerald-950">
                    {result.uploadedCount} Photo{result.uploadedCount === 1 ? '' : 's'}{' '}
                    Uploaded!
                  </h2>
                  <p className="text-xs text-emerald-800">
                    {result.requireModeration
                      ? 'Sent to the organiser for quick approval before joining the live screen.'
                      : 'Thank you for sharing your memories with the event gallery!'}
                  </p>
                  {result.rejected.length > 0 && (
                    <div className="mt-2 text-left text-[11px] text-amber-900 bg-amber-50 rounded-lg p-2.5 border border-amber-200">
                      {result.rejected.map((r) => (
                        <p key={r.filename}>
                          Skipped {r.filename}: {r.reason}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </Card>

        <p className="text-center text-[11px] text-stone-400">
          Powered by {event.brandName} • No sign-up required
        </p>
      </div>
    </div>
  );
}
