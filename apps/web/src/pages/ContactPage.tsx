import React, { useState } from 'react';
import { Mail, MessageSquare, Send } from 'lucide-react';
import { Footer } from '../components/Footer';
import { Navbar } from '../components/Navbar';
import { Button, Card, useToast } from '../components/ui';
import { useBrand } from '../context/BrandContext';
import { api } from '../lib/api';

export function ContactPage() {
  const { brand } = useBrand();
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.submitContact({ name, email, subject, message });
      toast(res.message);
      setSent(true);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to send message', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5]">
      <Navbar />
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5 space-y-5">
            <p
              className="text-xs font-semibold uppercase tracking-widest"
              style={{ color: brand.accentColor }}
            >
              Contact & Support
            </p>
            <h1 className="font-display text-4xl font-semibold text-[#181615]">
              We&apos;re here for your event day.
            </h1>
            <p className="text-sm text-[#5C5752] leading-relaxed">
              Questions about venue QR printing, bulk agency plans, or custom event
              branding? Send us a message and our team will respond promptly.
            </p>

            <Card className="p-5 space-y-3">
              <div className="flex items-center gap-3">
                <span className="h-9 w-9 rounded-xl bg-[#F3EFEA] flex items-center justify-center">
                  <Mail className="w-4 h-4 text-[#181615]" />
                </span>
                <div>
                  <p className="text-xs text-[#5C5752]">Direct Support Email</p>
                  <p className="text-sm font-medium text-[#181615]">
                    {brand.supportEmail}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="h-9 w-9 rounded-xl bg-[#F3EFEA] flex items-center justify-center">
                  <MessageSquare className="w-4 h-4 text-[#181615]" />
                </span>
                <div>
                  <p className="text-xs text-[#5C5752]">Agency Onboarding</p>
                  <p className="text-sm font-medium text-[#181615]">
                    Dedicated setup for high-volume planners
                  </p>
                </div>
              </div>
            </Card>
          </div>

          <div className="md:col-span-7">
            <Card className="p-6 sm:p-8">
              {sent ? (
                <div className="text-center py-8 space-y-3">
                  <h2 className="font-display text-3xl font-semibold">Message Received</h2>
                  <p className="text-sm text-[#5C5752]">
                    Thank you for contacting {brand.brandName}. We will reply to your
                    email shortly.
                  </p>
                  <Button variant="outline" onClick={() => setSent(false)}>
                    Send another message
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
                        Your Name
                      </label>
                      <input
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Adaeze Okafor"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600/30"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
                        Email Address
                      </label>
                      <input
                        required
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="adaeze@example.com"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600/30"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
                      Subject
                    </label>
                    <input
                      required
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Wedding QR pack / Agency inquiry"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600/30"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5C5752] mb-1.5">
                      Message
                    </label>
                    <textarea
                      required
                      rows={5}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Tell us about your upcoming event..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-black/12 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600/30"
                    />
                  </div>
                  <Button type="submit" disabled={submitting} className="w-full">
                    <Send className="w-4 h-4" />
                    {submitting ? 'Sending...' : 'Send Message'}
                  </Button>
                </form>
              )}
            </Card>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
