import { Link } from 'react-router-dom';
import { useBrand } from '../context/BrandContext';
import { BrandMark } from './ui';

export function Footer() {
  const { brand } = useBrand();
  return (
    <footer className="bg-[#181615] text-stone-300 border-t border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-4 gap-10">
        <div className="md:col-span-2 space-y-4">
          <BrandMark dark />
          <p className="text-sm text-stone-400 max-w-md leading-relaxed">
            {brand.footerNote}
          </p>
          <p className="text-xs text-stone-500">
            Support:{' '}
            <a
              href={`mailto:${brand.supportEmail}`}
              className="text-stone-300 hover:underline"
            >
              {brand.supportEmail}
            </a>
          </p>
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-400 mb-3">
            Platform
          </h4>
          <ul className="space-y-2.5 text-sm">
            <li>
              <a href="/#how-it-works" className="hover:text-white transition-colors">
                How it works
              </a>
            </li>
            <li>
              <a href="/#features" className="hover:text-white transition-colors">
                Features
              </a>
            </li>
            <li>
              <a href="/#pricing" className="hover:text-white transition-colors">
                Pricing plans
              </a>
            </li>
            <li>
              <a href="/#faq" className="hover:text-white transition-colors">
                FAQ
              </a>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-400 mb-3">
            Account & Help
          </h4>
          <ul className="space-y-2.5 text-sm">
            <li>
              <Link to="/register" className="hover:text-white transition-colors">
                Start an event
              </Link>
            </li>
            <li>
              <Link to="/login" className="hover:text-white transition-colors">
                Organiser sign in
              </Link>
            </li>
            <li>
              <Link to="/contact" className="hover:text-white transition-colors">
                Contact support
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10 py-5 px-4 text-center text-xs text-stone-500">
        © {new Date().getFullYear()} {brand.brandName}. All rights reserved.
      </div>
    </footer>
  );
}
