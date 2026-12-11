import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandMark, Button } from './ui';

export function Navbar() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-[#FAF8F5]/90 backdrop-blur-md border-b border-black/8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <Link to="/" className="shrink-0">
          <BrandMark />
        </Link>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5C5752]">
          <a href="/#how-it-works" className="hover:text-[#181615] transition-colors">
            How it works
          </a>
          <a href="/#features" className="hover:text-[#181615] transition-colors">
            Features
          </a>
          <a href="/#pricing" className="hover:text-[#181615] transition-colors">
            Pricing
          </a>
          <a href="/#faq" className="hover:text-[#181615] transition-colors">
            FAQ
          </a>
          <Link to="/contact" className="hover:text-[#181615] transition-colors">
            Contact
          </Link>
        </nav>

        <div className="hidden md:flex items-center gap-3">
          {user ? (
            <Link to={user.role === 'super_admin' ? '/admin' : '/dashboard'}>
              <Button size="sm">
                {user.role === 'super_admin' ? 'Admin Console' : 'Open Dashboard'}
              </Button>
            </Link>
          ) : (
            <>
              <Link to="/login">
                <Button variant="ghost" size="sm">
                  Sign in
                </Button>
              </Link>
              <Link to="/register">
                <Button size="sm">Create Event</Button>
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="md:hidden p-2 rounded-lg text-stone-700 hover:bg-black/5 cursor-pointer"
          aria-label="Toggle menu"
        >
          {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {open && (
        <div className="md:hidden border-t border-black/8 bg-[#FAF8F5] px-4 py-4 space-y-3">
          <a
            href="/#how-it-works"
            onClick={() => setOpen(false)}
            className="block py-1.5 text-sm font-medium text-[#5C5752]"
          >
            How it works
          </a>
          <a
            href="/#features"
            onClick={() => setOpen(false)}
            className="block py-1.5 text-sm font-medium text-[#5C5752]"
          >
            Features
          </a>
          <a
            href="/#pricing"
            onClick={() => setOpen(false)}
            className="block py-1.5 text-sm font-medium text-[#5C5752]"
          >
            Pricing
          </a>
          <Link
            to="/contact"
            onClick={() => setOpen(false)}
            className="block py-1.5 text-sm font-medium text-[#5C5752]"
          >
            Contact & Support
          </Link>
          <div className="pt-2 flex gap-2">
            {user ? (
              <Link
                to={user.role === 'super_admin' ? '/admin' : '/dashboard'}
                className="w-full"
                onClick={() => setOpen(false)}
              >
                <Button className="w-full">Go to Dashboard</Button>
              </Link>
            ) : (
              <>
                <Link to="/login" className="flex-1" onClick={() => setOpen(false)}>
                  <Button variant="outline" className="w-full">
                    Sign in
                  </Button>
                </Link>
                <Link to="/register" className="flex-1" onClick={() => setOpen(false)}>
                  <Button className="w-full">Get Started</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
