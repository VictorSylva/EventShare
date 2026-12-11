import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  Check,
  ChevronDown,
  Download,
  Heart,
  MonitorPlay,
  QrCode,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import { formatNairaFromKobo } from '@eventshare/shared';
import { Footer } from '../components/Footer';
import { Navbar } from '../components/Navbar';
import { Badge, Button, Card } from '../components/ui';
import { useBrand } from '../context/BrandContext';

const steps = [
  {
    num: '01',
    title: 'Create your event',
    desc: 'Set up your wedding, birthday, or corporate event in under two minutes and upload a cover photo.',
    icon: Sparkles,
  },
  {
    num: '02',
    title: 'Print & display your QR',
    desc: 'Download print-ready A4 venue cards (PDF) or crisp PNG QR codes for reception tables and welcome boards.',
    icon: QrCode,
  },
  {
    num: '03',
    title: 'Guests scan & upload',
    desc: 'Guests scan with their phone camera and upload multiple full-resolution photos with zero app install or login.',
    icon: UploadCloud,
  },
  {
    num: '04',
    title: 'Curate, project & keep',
    desc: 'Browse every angle in your private gallery, project a live TV slideshow at the venue, and download originals.',
    icon: MonitorPlay,
  },
];

const features = [
  {
    icon: Camera,
    title: 'Original Quality Preserved',
    desc: 'We generate fast previews for browsing while storing every guest upload byte-for-byte in original quality for your archive.',
  },
  {
    icon: QrCode,
    title: 'Printable Venue Table Cards',
    desc: 'Export high-resolution PNG, SVG, or styled printable PDF cards ready for table tents, menus, and welcome easels.',
  },
  {
    icon: MonitorPlay,
    title: 'Live Event TV Slideshow',
    desc: 'Project newly uploaded photos onto venue screens in real time with smooth transitions and optional pre-approval moderation.',
  },
  {
    icon: ShieldCheck,
    title: 'Private & Moderated',
    desc: 'Every event uses an unguessable upload token. Pause uploads anytime or require approval before photos appear live.',
  },
  {
    icon: Download,
    title: 'One-Click Bulk ZIP Export',
    desc: 'Select favourites or download your entire wedding or conference gallery in a single original-quality ZIP archive.',
  },
  {
    icon: Heart,
    title: 'Built for Planners & Couples',
    desc: 'Manage a single wedding or twenty-five client events from one calm, organised workspace.',
  },
];

const faqs = [
  {
    q: 'Do guests need to download an app or create an account?',
    a: 'No. Guests simply point their phone camera at your event QR code, tap the link, and upload straight from their camera or photo library.',
  },
  {
    q: 'Are guest photos compressed when downloaded?',
    a: 'Never. EventShare generates lightweight WebP thumbnails for fast gallery browsing, while preserving the exact original uploaded file for organiser downloads.',
  },
  {
    q: 'Can I moderate photos before they appear on our venue screen?',
    a: 'Yes. Enable moderation in your event settings so every guest upload awaits your quick approval before showing on the live slideshow.',
  },
  {
    q: 'How do Paystack subscriptions work?',
    a: 'All plans are billed transparently in Nigerian Naira (NGN) via Paystack. Subscriptions activate immediately after server-side payment verification.',
  },
];

export function LandingPage() {
  const { brand, plans } = useBrand();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5]">
      <Navbar />

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-14 pb-20 lg:pt-20 lg:pb-28">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6 animate-fade-in">
            <Badge tone="accent">QR Event Photo Collection • Zero Guest Sign-up</Badge>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-[#181615] leading-[1.06]">
              Collect every candid moment from every guest&apos;s camera.
            </h1>
            <p className="text-base sm:text-lg text-[#5C5752] leading-relaxed max-w-xl">
              {brand.tagline} Give every wedding, celebration, or corporate event a
              dedicated QR code—guests scan and upload original-quality photos in seconds,
              no apps required.
            </p>
            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link to="/register">
                <Button size="lg">
                  Start Collecting Photos
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <a href="#pricing">
                <Button variant="outline" size="lg">
                  View Plans
                </Button>
              </a>
            </div>
            <div className="pt-4 flex flex-wrap items-center gap-6 text-xs text-[#5C5752]">
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-700" /> Original resolution retained
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-700" /> Printable PDF QR cards
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-700" /> Live venue slideshow
              </span>
            </div>
          </div>

          {/* Interactive Product Preview Stage */}
          <div className="lg:col-span-6">
            <div className="relative rounded-3xl bg-[#181615] p-6 sm:p-8 text-white shadow-2xl border border-black/10">
              <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
                <div>
                  <p className="text-[11px] uppercase tracking-widest text-amber-400 font-semibold">
                    Live Event Flow
                  </p>
                  <p className="font-display text-2xl mt-0.5">
                    Amaka &amp; Chidi&apos;s Wedding
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Accepting Uploads
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-stretch">
                {/* Mock Venue QR Tent Card */}
                <div className="rounded-2xl bg-[#FAF8F5] text-[#181615] p-5 flex flex-col items-center text-center justify-between">
                  <span
                    className="text-[10px] font-semibold uppercase tracking-[0.2em]"
                    style={{ color: brand.accentColor }}
                  >
                    {brand.brandName}
                  </span>
                  <div className="my-4 p-3 bg-white rounded-xl border border-black/10 shadow-sm">
                    <QrCode className="w-24 h-24 text-[#181615]" strokeWidth={1.5} />
                  </div>
                  <div>
                    <p className="font-semibold text-sm">Scan to Share Photos</p>
                    <p className="text-xs text-[#5C5752] mt-0.5">
                      Table 12 • No app needed
                    </p>
                  </div>
                </div>

                {/* Mock Mobile Guest Upload & Gallery */}
                <div className="rounded-2xl bg-white/8 border border-white/12 p-5 flex flex-col justify-between space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-stone-300 font-medium">
                      Guest Gallery Feed
                    </span>
                    <span className="text-xs text-amber-300 tabular-nums">
                      342 photos
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      'from-amber-200/30 to-rose-300/30',
                      'from-emerald-200/30 to-teal-300/30',
                      'from-sky-200/30 to-indigo-300/30',
                      'from-orange-200/30 to-amber-300/30',
                      'from-stone-200/30 to-stone-400/30',
                      'from-pink-200/30 to-amber-200/30',
                    ].map((grad, idx) => (
                      <div
                        key={idx}
                        className={`aspect-square rounded-lg bg-gradient-to-br ${grad} border border-white/10 flex items-end p-1.5`}
                      >
                        <span className="h-1.5 w-6 rounded-full bg-white/40" />
                      </div>
                    ))}
                  </div>
                  <div className="rounded-xl bg-white/10 px-3.5 py-2.5 flex items-center justify-between text-xs">
                    <span className="text-stone-200">Tunde just uploaded 6 photos</span>
                    <span className="text-emerald-300 font-medium">Live</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-20 bg-white border-y border-black/8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-14">
            <p
              className="text-xs font-semibold uppercase tracking-widest mb-2"
              style={{ color: brand.accentColor }}
            >
              How It Works
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#181615]">
              From venue tables to your private archive in four simple steps.
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {steps.map((step) => {
              const Icon = step.icon;
              return (
                <Card key={step.num} className="p-6 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-5">
                      <span className="h-10 w-10 rounded-xl bg-[#F3EFEA] flex items-center justify-center text-[#181615]">
                        <Icon className="w-5 h-5" />
                      </span>
                      <span className="font-display text-2xl font-semibold text-stone-300 tabular-nums">
                        {step.num}
                      </span>
                    </div>
                    <h3 className="text-lg font-semibold text-[#181615]">{step.title}</h3>
                    <p className="mt-2 text-sm text-[#5C5752] leading-relaxed">
                      {step.desc}
                    </p>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <p
              className="text-xs font-semibold uppercase tracking-widest mb-2"
              style={{ color: brand.accentColor }}
            >
              Designed for Real Events
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#181615]">
              Everything couples, hosts, and professional planners need.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feat) => {
              const Icon = feat.icon;
              return (
                <Card key={feat.title} className="p-6">
                  <div className="h-10 w-10 rounded-xl bg-[#F3EFEA] text-[#181615] flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-semibold text-[#181615]">{feat.title}</h3>
                  <p className="mt-2 text-sm text-[#5C5752] leading-relaxed">
                    {feat.desc}
                  </p>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-20 bg-white border-y border-black/8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <p
              className="text-xs font-semibold uppercase tracking-widest mb-2"
              style={{ color: brand.accentColor }}
            >
              Transparent Pricing
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#181615]">
              Plans sized for intimate weddings and busy agencies.
            </h2>
            <p className="mt-3 text-sm text-[#5C5752]">
              Secure Nigerian Naira payments powered by Paystack. Upgrade or renew anytime.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-7 items-stretch">
            {plans.map((plan) => {
              const highlighted = plan.slug === 'professional';
              return (
                <Card
                  key={plan.id}
                  className={`p-7 flex flex-col justify-between ${
                    highlighted
                      ? 'ring-2 ring-[#B45309] shadow-lg relative'
                      : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-2xl font-semibold text-[#181615]">
                        {plan.name}
                      </h3>
                      {highlighted && <Badge tone="accent">Most Popular</Badge>}
                    </div>
                    <p className="mt-2 text-sm text-[#5C5752]">{plan.description}</p>
                    <div className="mt-6 flex items-baseline gap-1.5">
                      <span className="text-3xl font-bold text-[#181615] tabular-nums">
                        {formatNairaFromKobo(plan.priceKobo)}
                      </span>
                      <span className="text-xs text-[#5C5752]">
                        / {plan.billingInterval}
                      </span>
                    </div>

                    <ul className="mt-6 space-y-2.5 text-sm text-[#3F3A36]">
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                        Up to {plan.maxActiveEvents} active event
                        {plan.maxActiveEvents > 1 ? 's' : ''}
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                        {(plan.storageLimitMb / 1024).toFixed(
                          plan.storageLimitMb % 1024 === 0 ? 0 : 1,
                        )}{' '}
                        GB original-quality storage
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                        {plan.eventDurationDays}-day event upload window
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                        {plan.allowBulkDownload
                          ? 'Bulk ZIP archive downloads'
                          : 'Individual original downloads'}
                      </li>
                      {plan.allowCustomBranding && (
                        <li className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                          Custom event accent branding
                        </li>
                      )}
                      {plan.allowMultiClient && (
                        <li className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                          Multi-client planner management
                        </li>
                      )}
                      {plan.prioritySupport && (
                        <li className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                          Priority event-day support
                        </li>
                      )}
                    </ul>
                  </div>

                  <Link to="/register" className="mt-8 block">
                    <Button
                      variant={highlighted ? 'primary' : 'outline'}
                      className="w-full"
                    >
                      Choose {plan.name}
                    </Button>
                  </Link>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-center text-[#181615] mb-10">
            Frequently Asked Questions
          </h2>
          <div className="space-y-3">
            {faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <Card key={item.q} className="overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <span className="font-medium text-[#181615]">{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-stone-500 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-sm text-[#5C5752] leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="py-16 bg-[#F3EFEA] border-t border-black/8">
        <div className="max-w-4xl mx-auto px-4 text-center space-y-5">
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#181615]">
            Ready to gather every memory in one private place?
          </h2>
          <p className="text-sm sm:text-base text-[#5C5752] max-w-xl mx-auto">
            Create your account in seconds, generate your venue QR code, and let your
            guests capture the moments photographers might miss.
          </p>
          <div className="pt-2 flex justify-center gap-3">
            <Link to="/register">
              <Button size="lg">Get Started Now</Button>
            </Link>
            <Link to="/contact">
              <Button variant="outline" size="lg">
                Talk to Sales
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
