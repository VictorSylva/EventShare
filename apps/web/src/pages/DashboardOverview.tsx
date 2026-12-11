import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Camera,
  ExternalLink,
  Image as ImageIcon,
  MapPin,
  Plus,
  QrCode,
  Sparkles,
} from 'lucide-react';
import { formatBytes, type EventDTO, type EventType } from '@eventshare/shared';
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

export function DashboardOverview() {
  const { refreshAuth } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<Awaited<
    ReturnType<typeof api.getDashboardOverview>
  > | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState<EventType>('wedding');
  const [eventDate, setEventDate] = useState(new Date().toISOString().slice(0, 10));
  const [location, setLocation] = useState('');
  const [clientName, setClientName] = useState('');
  const [description, setDescription] = useState('');
  const [welcomeMessage, setWelcomeMessage] = useState(
    'Welcome! Snap or select your favourite moments to share with us.',
  );
  const [requireModeration, setRequireModeration] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.getDashboardOverview();
      setData(res);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load dashboard', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreateEvent(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      await api.createEvent({
        title,
        eventType,
        eventDate,
        location,
        clientName: clientName || null,
        description,
        welcomeMessage,
        requireModeration,
      });
      toast('Event created! Generate your venue QR code inside the event workspace.');
      setCreateOpen(false);
      setTitle('');
      setLocation('');
      setDescription('');
      setClientName('');
      await Promise.all([load(), refreshAuth()]);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not create event', 'error');
    } finally {
      setCreating(false);
    }
  }

  function statusTone(status: EventDTO['status']) {
    if (status === 'active') return 'success';
    if (status === 'paused') return 'warning';
    if (status === 'suspended') return 'danger';
    return 'neutral';
  }

  return (
    <DashboardLayout>
      {loading || !data ? (
        <LoadingScreen label="Loading your organiser workspace..." />
      ) : (
        <div className="space-y-8 animate-fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#181615]">
                Organiser Workspace
              </h1>
              <p className="text-sm text-[#5C5752] mt-1">
                Create events, print QR table cards, and curate guest photographs.
              </p>
            </div>
            {data.subscription?.status === 'active' ? (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="w-4 h-4" />
                Create New Event
              </Button>
            ) : (
              <Link to="/dashboard/billing">
                <Button>
                  <Sparkles className="w-4 h-4" />
                  Activate a Plan to Start
                </Button>
              </Link>
            )}
          </div>

          {(!data.subscription || data.subscription.status !== 'active') && (
            <Card className="p-6 bg-amber-50/70 border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-semibold text-amber-950">
                  Choose a subscription plan to create events
                </h2>
                <p className="text-sm text-amber-900/80 mt-1">
                  Select Starter, Professional, or Business to unlock event QR codes,
                  guest uploads, and live venue slideshows.
                </p>
              </div>
              <Link to="/dashboard/billing" className="shrink-0">
                <Button>View Plans &amp; Subscribe</Button>
              </Link>
            </Card>
          )}

          {/* Overview Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-5">
              <p className="text-xs font-medium text-[#5C5752]">Total Events</p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold tabular-nums text-[#181615]">
                {data.stats.totalEvents}
              </p>
              <p className="mt-1 text-xs text-stone-500">
                {data.stats.activeEvents} active right now
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-medium text-[#5C5752]">Photos Collected</p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold tabular-nums text-[#181615]">
                {data.stats.totalPhotos}
              </p>
              <p className="mt-1 text-xs text-stone-500">Original quality stored</p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-medium text-[#5C5752]">Pending Review</p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold tabular-nums text-[#181615]">
                {data.stats.pendingModeration}
              </p>
              <p className="mt-1 text-xs text-stone-500">Awaiting moderation</p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-medium text-[#5C5752]">Storage Used</p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold tabular-nums text-[#181615]">
                {formatBytes(data.storage.usedBytes)}
              </p>
              <p className="mt-1 text-xs text-stone-500">
                {data.storage.limitBytes > 0
                  ? `${data.storage.percentUsed}% of ${formatBytes(data.storage.limitBytes)}`
                  : 'No quota active'}
              </p>
            </Card>
          </div>

          {/* Events List */}
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[#181615]">
              Your Events
            </h2>
            {data.events.length === 0 ? (
              <EmptyState
                icon={<QrCode className="w-6 h-6" />}
                title="No events yet"
                description={
                  data.subscription?.status === 'active'
                    ? 'Create your first wedding or event to generate a unique QR code and guest upload portal.'
                    : 'Subscribe to a plan first, then create your first event in seconds.'
                }
                action={
                  data.subscription?.status === 'active' ? (
                    <Button onClick={() => setCreateOpen(true)}>
                      <Plus className="w-4 h-4" />
                      Create First Event
                    </Button>
                  ) : (
                    <Link to="/dashboard/billing">
                      <Button>Choose a Plan</Button>
                    </Link>
                  )
                }
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {data.events.map((ev) => (
                  <Card key={ev.id} className="overflow-hidden flex flex-col">
                    <div className="h-36 bg-[#F3EFEA] relative overflow-hidden">
                      {ev.coverPhotoUrl ? (
                        <img
                          src={ev.coverPhotoUrl}
                          alt={ev.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-stone-400">
                          <Camera className="w-8 h-8" />
                        </div>
                      )}
                      <div className="absolute top-3 right-3">
                        <Badge tone={statusTone(ev.status)}>{ev.status}</Badge>
                      </div>
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                          {ev.eventType}
                          {ev.clientName ? ` • ${ev.clientName}` : ''}
                        </p>
                        <h3 className="font-display text-2xl font-semibold text-[#181615] mt-0.5 line-clamp-1">
                          {ev.title}
                        </h3>
                        <div className="mt-2 space-y-1 text-xs text-[#5C5752]">
                          <p className="flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5" /> {ev.eventDate}
                          </p>
                          {ev.location && (
                            <p className="flex items-center gap-1.5 truncate">
                              <MapPin className="w-3.5 h-3.5 shrink-0" /> {ev.location}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-black/8 flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#181615] tabular-nums">
                          {ev.photoCount} photo{ev.photoCount === 1 ? '' : 's'}
                        </span>
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/u/${ev.uploadToken}`}
                            target="_blank"
                            className="p-2 rounded-lg text-stone-600 hover:bg-stone-100"
                            title="Preview Guest Upload Page"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </Link>
                          <Link to={`/dashboard/events/${ev.id}`}>
                            <Button size="sm">Manage &amp; Gallery</Button>
                          </Link>
                        </div>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* Recent Uploads Strip */}
          {data.recentUploads.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-semibold text-[#181615]">
                  Recent Guest Uploads
                </h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                {data.recentUploads.map((item) => (
                  <Link
                    key={item.id}
                    to={`/dashboard/events/${item.eventId}`}
                    className="group relative aspect-square rounded-xl overflow-hidden bg-stone-200 border border-black/8"
                  >
                    <img
                      src={item.thumbUrl}
                      alt={item.originalFilename}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-2 text-white">
                      <p className="text-[11px] font-medium truncate">
                        {item.guestName || 'Guest'}
                      </p>
                      <p className="text-[10px] text-stone-300 truncate">
                        {item.eventTitle}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Create Event Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Event"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreateEvent} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
              Event Name
            </label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Amaka & Chidi Wedding Reception"
              className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
                Event Type
              </label>
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value as EventType)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm bg-white"
              >
                <option value="wedding">Wedding</option>
                <option value="birthday">Birthday</option>
                <option value="corporate">Corporate / Conference</option>
                <option value="graduation">Graduation</option>
                <option value="party">Party / Celebration</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
                Event Date
              </label>
              <input
                type="date"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
                Venue / Location
              </label>
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Landmark Centre, Lagos"
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm"
              />
            </div>
            {data?.subscription?.limits.allowMultiClient && (
              <div>
                <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
                  Client Name (Planner)
                </label>
                <input
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Optional client label"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm"
                />
              </div>
            )}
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
              Internal Description (Optional)
            </label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Notes for your event"
              className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm"
            />
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FAF8F5] border border-black/8 cursor-pointer">
            <input
              type="checkbox"
              checked={requireModeration}
              onChange={(e) => setRequireModeration(e.target.checked)}
              className="mt-1"
            />
            <span className="text-xs text-[#5C5752]">
              <strong className="text-[#181615] block">
                Moderate photos before live slideshow
              </strong>
              New guest uploads stay in &ldquo;Pending&rdquo; until you approve them.
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" type="button" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={creating}>
              <ImageIcon className="w-4 h-4" />
              {creating ? 'Creating...' : 'Create Event'}
            </Button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
