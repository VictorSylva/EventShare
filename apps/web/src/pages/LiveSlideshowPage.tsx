import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Maximize2, Minimize2, Pause, Play, QrCode } from 'lucide-react';
import type { EventPhotoDTO } from '@eventshare/shared';
import { api } from '../lib/api';

export function LiveSlideshowPage() {
  const { slideshowToken } = useParams<{ slideshowToken: string }>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [config, setConfig] = useState<{
    title: string;
    eventType: string;
    eventDate: string;
    location: string;
    uploadToken: string;
    transition: 'fade' | 'slide' | 'zoom';
    intervalSec: number;
    accentColor: string;
    brandName: string;
  } | null>(null);
  const [photos, setPhotos] = useState<EventPhotoDTO[]>([]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!slideshowToken) return;
    let active = true;

    api
      .getSlideshow(slideshowToken)
      .then((res) => {
        if (!active) return;
        setConfig(res.slideshow);
        setPhotos(res.photos);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Slideshow unavailable.');
        setLoading(false);
      });

    const sse = new EventSource(`/api/slideshow/${encodeURIComponent(slideshowToken)}/stream`);
    sse.addEventListener('photo_added', (ev) => {
      try {
        const photo = JSON.parse(ev.data) as EventPhotoDTO;
        setPhotos((prev) => {
          if (prev.some((p) => p.id === photo.id)) return prev;
          return [photo, ...prev];
        });
        setIndex(0);
      } catch {
        // ignore malformed sse event
      }
    });

    sse.addEventListener('photo_removed', (ev) => {
      try {
        const { id } = JSON.parse(ev.data) as { id: string };
        setPhotos((prev) => prev.filter((p) => p.id !== id));
      } catch {
        // ignore
      }
    });

    return () => {
      active = false;
      sse.close();
    };
  }, [slideshowToken]);

  useEffect(() => {
    if (paused || photos.length <= 1 || !config) return;
    const timer = setInterval(() => {
      setIndex((i) => (i + 1) % photos.length);
    }, (config.intervalSec || 6) * 1000);
    return () => clearInterval(timer);
  }, [paused, photos.length, config]);

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  }

  if (loading) {
    return (
      <div className="h-screen bg-[#09090B] text-white flex items-center justify-center">
        <p className="text-sm text-stone-400">Connecting live slideshow...</p>
      </div>
    );
  }

  if (error || !config) {
    return (
      <div className="h-screen bg-[#09090B] text-white flex items-center justify-center p-6 text-center">
        <div>
          <h1 className="font-display text-3xl">Slideshow Unavailable</h1>
          <p className="text-sm text-stone-400 mt-2">{error}</p>
        </div>
      </div>
    );
  }

  const current = photos.length > 0 ? photos[index % photos.length] : null;
  const uploadLink = `${window.location.origin}/u/${config.uploadToken}`;

  return (
    <div className="h-screen w-screen bg-[#09090B] text-white relative overflow-hidden select-none">
      {/* Main Photo Stage */}
      {current ? (
        <div
          key={current.id}
          className={`absolute inset-0 flex items-center justify-center p-4 sm:p-10 ${
            config.transition === 'zoom' ? 'animate-ken-burns' : 'animate-fade-in'
          }`}
        >
          <img
            src={current.previewUrl}
            alt={current.originalFilename}
            className="max-h-full max-w-full object-contain rounded-xl shadow-2xl"
          />
        </div>
      ) : (
        <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-4">
          <div
            className="h-14 w-14 rounded-2xl flex items-center justify-center"
            style={{ backgroundColor: config.accentColor }}
          >
            <QrCode className="w-7 h-7 text-white" />
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold">
            {config.title}
          </h1>
          <p className="text-stone-400 max-w-md text-sm">
            Waiting for the first approved guest photographs. Scan the event QR code or
            visit <span className="text-white font-mono">{uploadLink}</span> to contribute!
          </p>
        </div>
      )}

      {/* Subtle Bottom Theater Overlay */}
      <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8 bg-gradient-to-t from-black/85 via-black/35 to-transparent flex items-end justify-between gap-4">
        <div>
          <p
            className="text-[11px] font-semibold uppercase tracking-[0.2em]"
            style={{ color: config.accentColor }}
          >
            {config.brandName} Live Gallery
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold mt-0.5">
            {config.title}
          </h2>
          {current?.guestName && (
            <p className="text-xs text-stone-300 mt-1">
              Captured by <span className="text-white font-medium">{current.guestName}</span>
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {photos.length > 0 && (
            <span className="text-xs text-stone-300 tabular-nums mr-2">
              {(index % photos.length) + 1} / {photos.length}
            </span>
          )}
          <button
            type="button"
            onClick={() => setPaused(!paused)}
            className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur cursor-pointer"
            title={paused ? 'Resume' : 'Pause'}
          >
            {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur cursor-pointer"
            title="Toggle fullscreen"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
