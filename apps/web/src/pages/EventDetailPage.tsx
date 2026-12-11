import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileDown,
  MonitorPlay,
  QrCode,
  Search,
  Settings,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { formatBytes, type EventDTO, type EventPhotoDTO } from '@eventshare/shared';
import { DashboardLayout } from '../components/DashboardLayout';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingScreen,
  Modal,
  useToast,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';

export function EventDetailPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const { subscription, refreshAuth } = useAuth();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [event, setEvent] = useState<EventDTO | null>(null);
  const [photos, setPhotos] = useState<EventPhotoDTO[]>([]);
  const [tab, setTab] = useState<'gallery' | 'qr' | 'settings'>('gallery');

  // Gallery Filters
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'pending' | 'hidden'>('all');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [downloadingZip, setDownloadingZip] = useState(false);

  // Lightbox
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  // QR Modal / Tab
  const [qrModalOpen, setQrModalOpen] = useState(false);

  // Settings Form
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [welcomeMessage, setWelcomeMessage] = useState('');
  const [uploadsEnabled, setUploadsEnabled] = useState(true);
  const [requireModeration, setRequireModeration] = useState(false);
  const [allowGuestNames, setAllowGuestNames] = useState(true);
  const [slideshowTransition, setSlideshowTransition] = useState<'fade' | 'slide' | 'zoom'>('fade');
  const [slideshowIntervalSec, setSlideshowIntervalSec] = useState(6);
  const [brandAccentColor, setBrandAccentColor] = useState('#B45309');
  const [savingSettings, setSavingSettings] = useState(false);

  const loadAll = useCallback(async () => {
    if (!eventId) return;
    try {
      const [evRes, phRes] = await Promise.all([
        api.getEvent(eventId),
        api.getEventPhotos(eventId, {
          status: statusFilter,
          search,
          dateFrom,
          dateTo,
        }),
      ]);
      setEvent(evRes.event);
      setPhotos(phRes.photos);

      setTitle(evRes.event.title);
      setLocation(evRes.event.location);
      setDescription(evRes.event.description);
      setWelcomeMessage(evRes.event.welcomeMessage);
      setUploadsEnabled(evRes.event.uploadsEnabled);
      setRequireModeration(evRes.event.requireModeration);
      setAllowGuestNames(evRes.event.allowGuestNames);
      setSlideshowTransition(evRes.event.slideshowTransition);
      setSlideshowIntervalSec(evRes.event.slideshowIntervalSec);
      setBrandAccentColor(evRes.event.brandAccentColor || '#B45309');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load event', 'error');
    } finally {
      setLoading(false);
    }
  }, [eventId, statusFilter, search, dateFrom, dateTo, toast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Keyboard navigation in Lightbox
  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight') {
        setLightboxIdx((i) => (i === null ? null : Math.min(photos.length - 1, i + 1)));
      }
      if (e.key === 'ArrowLeft') {
        setLightboxIdx((i) => (i === null ? null : Math.max(0, i - 1)));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, photos.length]);

  if (loading || !event) {
    return (
      <DashboardLayout>
        <LoadingScreen label="Loading event workspace..." />
      </DashboardLayout>
    );
  }

  const uploadUrl = `${window.location.origin}/u/${event.uploadToken}`;
  const slideshowUrl = `${window.location.origin}/live/${event.slideshowToken}`;

  function copyLink(url: string, label: string) {
    navigator.clipboard.writeText(url);
    toast(`${label} copied to clipboard.`);
  }

  function toggleSelect(photoId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(photoId)) next.delete(photoId);
      else next.add(photoId);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selectedIds.size === photos.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(photos.map((p) => p.id)));
    }
  }

  async function handleModerate(photoId: string, status: 'approved' | 'pending' | 'hidden') {
    if (!event) return;
    try {
      await api.moderatePhoto(event.id, photoId, status);
      toast(`Photo marked ${status}.`);
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  }

  async function handleDeletePhoto(photoId: string) {
    if (!event) return;
    if (!window.confirm('Delete this photograph permanently?')) return;
    try {
      await api.deletePhoto(event.id, photoId);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(photoId);
        return next;
      });
      if (lightboxIdx !== null) setLightboxIdx(null);
      toast('Photograph deleted.');
      await Promise.all([loadAll(), refreshAuth()]);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  }

  async function handleBulkZip(onlySelected: boolean) {
    if (!event) return;
    setDownloadingZip(true);
    try {
      const ids = onlySelected ? Array.from(selectedIds) : undefined;
      const blob = await api.downloadZip(event.id, ids);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${event.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-photos.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast('ZIP archive downloaded.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'ZIP download failed', 'error');
    } finally {
      setDownloadingZip(false);
    }
  }

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !event) return;
    try {
      const res = await api.uploadEventCover(event.id, file);
      setEvent(res.event);
      toast('Event cover photograph updated.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Cover upload failed', 'error');
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!event) return;
    setSavingSettings(true);
    try {
      const res = await api.updateEvent(event.id, {
        title,
        location,
        description,
        welcomeMessage,
        uploadsEnabled,
        requireModeration,
        allowGuestNames,
        slideshowTransition,
        slideshowIntervalSec,
        brandAccentColor: subscription?.limits.allowCustomBranding ? brandAccentColor : undefined,
      });
      setEvent(res.event);
      toast('Event settings saved.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleLifecycle(nextStatus: 'active' | 'paused' | 'archived') {
    if (!event) return;
    try {
      const res = await api.updateEvent(event.id, { status: nextStatus });
      setEvent(res.event);
      toast(`Event status changed to ${nextStatus}.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not change status', 'error');
    }
  }

  async function handleDeleteEvent() {
    if (!event) return;
    if (
      !window.confirm(
        `Delete "${event.title}" and ALL uploaded photographs permanently? This cannot be undone.`,
      )
    ) {
      return;
    }
    try {
      await api.deleteEvent(event.id);
      await refreshAuth();
      toast('Event deleted.');
      navigate('/dashboard');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not delete event', 'error');
    }
  }

  const lightboxPhoto = lightboxIdx !== null ? photos[lightboxIdx] : null;

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in">
        {/* Top Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C5752] hover:text-[#181615]"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Events
            </Link>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#181615]">
                {event.title}
              </h1>
              <Badge tone={event.status === 'active' ? 'success' : 'warning'}>
                {event.status}
              </Badge>
            </div>
            <p className="text-xs text-[#5C5752] tabular-nums">
              {event.eventDate} • {event.location || 'Venue TBD'} • {event.photoCount} photos (
              {formatBytes(event.totalBytes)})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="outline" size="sm" onClick={() => setQrModalOpen(true)}>
              <QrCode className="w-4 h-4" /> Quick QR
            </Button>
            <Link to={`/u/${event.uploadToken}`} target="_blank">
              <Button variant="outline" size="sm">
                <ExternalLink className="w-4 h-4" /> Guest Portal
              </Button>
            </Link>
            <Link to={`/live/${event.slideshowToken}`} target="_blank">
              <Button size="sm">
                <MonitorPlay className="w-4 h-4" /> Live Slideshow
              </Button>
            </Link>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-black/8 pb-3 overflow-x-auto">
          {[
            { id: 'gallery', label: `Gallery (${event.photoCount})` },
            { id: 'qr', label: 'QR Code & Sharing' },
            { id: 'settings', label: 'Event Settings' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? 'bg-[#181615] text-white'
                  : 'text-[#5C5752] hover:bg-black/5'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: GALLERY */}
        {tab === 'gallery' && (
          <div className="space-y-5">
            {/* Filters & Bulk Actions */}
            <Card className="p-4 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Guest name or file..."
                    className="pl-9 pr-3 py-2 rounded-xl border border-black/12 text-xs w-48"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as typeof statusFilter)
                  }
                  className="px-3 py-2 rounded-xl border border-black/12 text-xs bg-white"
                >
                  <option value="all">All Statuses</option>
                  <option value="approved">Approved ({event.approvedPhotoCount})</option>
                  <option value="pending">Pending ({event.pendingPhotoCount})</option>
                  <option value="hidden">Hidden</option>
                </select>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="px-2.5 py-2 rounded-xl border border-black/12 text-xs"
                  title="From date"
                />
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="px-2.5 py-2 rounded-xl border border-black/12 text-xs"
                  title="To date"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {photos.length > 0 && (
                  <Button variant="ghost" size="sm" onClick={toggleSelectAll}>
                    {selectedIds.size === photos.length ? (
                      <CheckSquare className="w-4 h-4" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                    {selectedIds.size > 0
                      ? `${selectedIds.size} selected`
                      : 'Select all'}
                  </Button>
                )}
                {selectedIds.size > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={downloadingZip}
                    onClick={() => handleBulkZip(true)}
                  >
                    <Download className="w-4 h-4" />
                    Download Selected ZIP
                  </Button>
                )}
                {photos.length > 0 && (
                  <Button
                    size="sm"
                    disabled={downloadingZip}
                    onClick={() => handleBulkZip(false)}
                  >
                    <FileDown className="w-4 h-4" />
                    {downloadingZip ? 'Packaging ZIP...' : 'Download All (ZIP)'}
                  </Button>
                )}
              </div>
            </Card>

            {photos.length === 0 ? (
              <EmptyState
                icon={<Upload className="w-6 h-6" />}
                title="No photographs matching filter"
                description="Share your event QR code with guests, or test uploading from the Guest Portal link."
                action={
                  <Button variant="outline" onClick={() => setTab('qr')}>
                    <QrCode className="w-4 h-4" /> Open QR Code &amp; Link
                  </Button>
                }
              />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {photos.map((photo, idx) => {
                  const selected = selectedIds.has(photo.id);
                  return (
                    <Card
                      key={photo.id}
                      className={`overflow-hidden group relative transition-all ${
                        selected ? 'ring-2 ring-amber-600' : ''
                      }`}
                    >
                      <div
                        className="aspect-[4/3] bg-stone-100 relative overflow-hidden cursor-pointer"
                        onClick={() => setLightboxIdx(idx)}
                      >
                        <img
                          src={photo.thumbUrl}
                          alt={photo.originalFilename}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          loading="lazy"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelect(photo.id);
                          }}
                          className={`absolute top-2.5 left-2.5 h-7 w-7 rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
                            selected
                              ? 'bg-amber-600 border-amber-600 text-white'
                              : 'bg-black/45 border-white/40 text-white opacity-90 hover:bg-black/70'
                          }`}
                          aria-label="Select photo"
                        >
                          {selected && <Check className="w-4 h-4" />}
                        </button>
                        <div className="absolute top-2.5 right-2.5">
                          <Badge
                            tone={
                              photo.moderationStatus === 'approved'
                                ? 'success'
                                : photo.moderationStatus === 'pending'
                                  ? 'warning'
                                  : 'neutral'
                            }
                          >
                            {photo.moderationStatus}
                          </Badge>
                        </div>
                      </div>

                      <div className="p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-[#181615] truncate">
                            {photo.guestName || 'Anonymous Guest'}
                          </span>
                          <span className="text-stone-400 tabular-nums shrink-0">
                            {formatBytes(photo.fileSizeBytes)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1 pt-1 border-t border-black/6">
                          <div className="flex items-center gap-1">
                            {photo.moderationStatus !== 'approved' ? (
                              <button
                                type="button"
                                onClick={() => handleModerate(photo.id, 'approved')}
                                className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                                title="Approve for slideshow"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleModerate(photo.id, 'hidden')}
                                className="p-1.5 rounded-lg text-stone-600 hover:bg-stone-100 cursor-pointer"
                                title="Hide from slideshow"
                              >
                                <EyeOff className="w-4 h-4" />
                              </button>
                            )}
                            <a
                              href={photo.originalUrl}
                              className="p-1.5 rounded-lg text-stone-700 hover:bg-stone-100"
                              title="Download original quality"
                            >
                              <Download className="w-4 h-4" />
                            </a>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeletePhoto(photo.id)}
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Delete photo"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: QR & SHARING */}
        {tab === 'qr' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-5 p-6 flex flex-col items-center text-center space-y-5">
              <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-black/8">
                <img
                  src={`/api/events/${event.id}/qr?format=png`}
                  alt="Event QR Code"
                  className="w-56 h-56 rounded-xl bg-white"
                />
              </div>
              <div>
                <h2 className="font-display text-2xl font-semibold">
                  Venue Print &amp; Share QR
                </h2>
                <p className="text-xs text-[#5C5752] mt-1">
                  Print the A4 PDF card for reception tables, or download high-res PNG/SVG
                  for custom stationery.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 w-full">
                <a
                  href={`/api/events/${event.id}/qr?format=pdf&download=1`}
                  className="w-full"
                >
                  <Button className="w-full" size="sm">
                    <FileDown className="w-4 h-4" /> Print PDF
                  </Button>
                </a>
                <a
                  href={`/api/events/${event.id}/qr?format=png&download=1`}
                  className="w-full"
                >
                  <Button variant="outline" className="w-full" size="sm">
                    PNG
                  </Button>
                </a>
                <a
                  href={`/api/events/${event.id}/qr?format=svg&download=1`}
                  className="w-full"
                >
                  <Button variant="outline" className="w-full" size="sm">
                    SVG
                  </Button>
                </a>
              </div>
            </Card>

            <Card className="lg:col-span-7 p-6 space-y-6">
              <div>
                <h3 className="font-semibold text-[#181615]">Guest Upload Link</h3>
                <p className="text-xs text-[#5C5752] mt-1">
                  Anyone with this link or QR code can upload photos directly without
                  signing up.
                </p>
                <div className="mt-3 flex gap-2">
                  <input
                    readOnly
                    value={uploadUrl}
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-black/10 text-xs font-mono"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => copyLink(uploadUrl, 'Guest upload link')}
                  >
                    <Copy className="w-4 h-4" /> Copy
                  </Button>
                </div>
              </div>

              <div className="pt-5 border-t border-black/8">
                <h3 className="font-semibold text-[#181615]">
                  Live Venue TV / Projector Slideshow
                </h3>
                <p className="text-xs text-[#5C5752] mt-1">
                  Open this URL on a venue laptop or smart TV browser. Approved guest
                  uploads appear automatically in real time.
                </p>
                <div className="mt-3 flex gap-2">
                  <input
                    readOnly
                    value={slideshowUrl}
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-black/10 text-xs font-mono"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => copyLink(slideshowUrl, 'Slideshow URL')}
                  >
                    <Copy className="w-4 h-4" /> Copy
                  </Button>
                  <Link to={`/live/${event.slideshowToken}`} target="_blank">
                    <Button size="sm">
                      <MonitorPlay className="w-4 h-4" /> Launch
                    </Button>
                  </Link>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* TAB 3: SETTINGS */}
        {tab === 'settings' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-8 p-6">
              <form onSubmit={handleSaveSettings} className="space-y-4">
                <div className="flex items-center gap-2 mb-2">
                  <Settings className="w-4 h-4 text-stone-600" />
                  <h2 className="font-display text-2xl font-semibold">Event Settings</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
                      Event Name
                    </label>
                    <input
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
                      Location
                    </label>
                    <input
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
                    Guest Welcome Message
                  </label>
                  <textarea
                    rows={2}
                    value={welcomeMessage}
                    onChange={(e) => setWelcomeMessage(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
                    Description
                  </label>
                  <input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                  <div>
                    <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
                      Slideshow Transition
                    </label>
                    <select
                      value={slideshowTransition}
                      onChange={(e) =>
                        setSlideshowTransition(e.target.value as 'fade' | 'slide' | 'zoom')
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-black/12 text-sm bg-white"
                    >
                      <option value="fade">Crossfade</option>
                      <option value="slide">Gentle Slide</option>
                      <option value="zoom">Ken Burns Zoom</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
                      Slide Interval (sec)
                    </label>
                    <input
                      type="number"
                      min={3}
                      max={30}
                      value={slideshowIntervalSec}
                      onChange={(e) => setSlideshowIntervalSec(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-xl border border-black/12 text-sm"
                    />
                  </div>
                  {subscription?.limits.allowCustomBranding && (
                    <div>
                      <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
                        Event Accent Color
                      </label>
                      <input
                        type="color"
                        value={brandAccentColor}
                        onChange={(e) => setBrandAccentColor(e.target.value)}
                        className="w-full h-10 rounded-xl border border-black/12 cursor-pointer"
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-2.5 pt-2">
                  <label className="flex items-center gap-2.5 text-sm">
                    <input
                      type="checkbox"
                      checked={uploadsEnabled}
                      onChange={(e) => setUploadsEnabled(e.target.checked)}
                    />
                    Allow guests to upload new photographs
                  </label>
                  <label className="flex items-center gap-2.5 text-sm">
                    <input
                      type="checkbox"
                      checked={requireModeration}
                      onChange={(e) => setRequireModeration(e.target.checked)}
                    />
                    Require organiser approval before photos show on Live Slideshow
                  </label>
                  <label className="flex items-center gap-2.5 text-sm">
                    <input
                      type="checkbox"
                      checked={allowGuestNames}
                      onChange={(e) => setAllowGuestNames(e.target.checked)}
                    />
                    Allow guests to attach their name to uploads
                  </label>
                </div>

                <Button type="submit" disabled={savingSettings}>
                  {savingSettings ? 'Saving...' : 'Save Changes'}
                </Button>
              </form>
            </Card>

            <div className="lg:col-span-4 space-y-5">
              <Card className="p-5 space-y-3">
                <h3 className="font-semibold text-sm">Cover Photograph</h3>
                <div className="h-32 rounded-xl bg-[#F3EFEA] overflow-hidden">
                  {event.coverPhotoUrl ? (
                    <img
                      src={event.coverPhotoUrl}
                      alt="Cover"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-stone-500">
                      No cover image uploaded
                    </div>
                  )}
                </div>
                <label className="block">
                  <span className="inline-flex w-full justify-center items-center gap-2 px-4 py-2 rounded-xl border border-black/12 text-xs font-medium cursor-pointer hover:bg-stone-50">
                    <Upload className="w-3.5 h-3.5" /> Upload Cover Photo
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleCoverUpload}
                    className="hidden"
                  />
                </label>
              </Card>

              <Card className="p-5 space-y-3">
                <h3 className="font-semibold text-sm">Event Lifecycle</h3>
                <div className="grid grid-cols-3 gap-2">
                  <Button
                    size="sm"
                    variant={event.status === 'active' ? 'primary' : 'outline'}
                    onClick={() => handleLifecycle('active')}
                  >
                    Active
                  </Button>
                  <Button
                    size="sm"
                    variant={event.status === 'paused' ? 'primary' : 'outline'}
                    onClick={() => handleLifecycle('paused')}
                  >
                    Pause
                  </Button>
                  <Button
                    size="sm"
                    variant={event.status === 'archived' ? 'primary' : 'outline'}
                    onClick={() => handleLifecycle('archived')}
                  >
                    Archive
                  </Button>
                </div>
                <div className="pt-3 border-t border-black/8">
                  <Button
                    variant="danger"
                    size="sm"
                    className="w-full"
                    onClick={handleDeleteEvent}
                  >
                    <Trash2 className="w-4 h-4" /> Delete Event Permanently
                  </Button>
                </div>
              </Card>
            </div>
          </div>
        )}
      </div>

      {/* Quick QR Modal */}
      <Modal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        title="Event QR Code"
        maxWidth="max-w-sm"
      >
        <div className="text-center space-y-4">
          <img
            src={`/api/events/${event.id}/qr?format=png`}
            alt="Event QR"
            className="w-56 h-56 mx-auto rounded-xl border border-black/10"
          />
          <p className="text-xs text-[#5C5752]">
            Guests scan this code to open {event.title}&apos;s mobile upload page.
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={() => copyLink(uploadUrl, 'Upload URL')}
            >
              <Copy className="w-4 h-4" /> Copy Link
            </Button>
            <a
              href={`/api/events/${event.id}/qr?format=pdf&download=1`}
              className="flex-1"
            >
              <Button size="sm" className="w-full">
                <FileDown className="w-4 h-4" /> Print PDF
              </Button>
            </a>
          </div>
        </div>
      </Modal>

      {/* Fullscreen Lightbox */}
      {lightboxPhoto && lightboxIdx !== null && (
        <div
          className="fixed inset-0 z-[70] bg-black/95 text-white flex flex-col justify-between p-4 sm:p-6"
          onClick={() => setLightboxIdx(null)}
        >
          <div
            className="flex items-center justify-between"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <p className="text-sm font-medium">
                {lightboxPhoto.guestName || 'Guest'} • {lightboxPhoto.originalFilename}
              </p>
              <p className="text-xs text-stone-400">
                {new Date(lightboxPhoto.createdAt).toLocaleString()} •{' '}
                {formatBytes(lightboxPhoto.fileSizeBytes)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={lightboxPhoto.originalUrl}
                className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" /> Download Original
              </a>
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                className="p-2 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div
            className="flex-1 flex items-center justify-center relative my-4 min-h-0"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              disabled={lightboxIdx === 0}
              onClick={() => setLightboxIdx(Math.max(0, lightboxIdx - 1))}
              className="p-3 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-20 cursor-pointer mr-2 sm:mr-6"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <img
              src={lightboxPhoto.previewUrl}
              alt={lightboxPhoto.originalFilename}
              className="max-h-full max-w-full object-contain rounded-lg"
            />
            <button
              type="button"
              disabled={lightboxIdx === photos.length - 1}
              onClick={() =>
                setLightboxIdx(Math.min(photos.length - 1, lightboxIdx + 1))
              }
              className="p-3 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-20 cursor-pointer ml-2 sm:ml-6"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>

          <div className="text-center text-xs text-stone-400 tabular-nums">
            {lightboxIdx + 1} of {photos.length}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
