import React, { useState, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { Branding } from '../../types';
import { formatNepalTime } from '../../utils/nepalTime';
import { getCacheBustedImageUrl } from '../../services/firebase';
import { initialSocialLinks } from '../../data/initialData';
import {
  Menu,
  X,
  Globe,
  Stethoscope,
  Facebook,
  Instagram,
  Youtube,
  Search
} from 'lucide-react';

// Official TikTok Brand SVG Icon
const TikTokIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
  </svg>
);

// Official X (formerly Twitter) Brand SVG Icon
const XLogoIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

interface HeaderProps {
  branding: Branding;
  currentView: string;
  onNavigate: (view: string) => void;
}

export const Header: React.FC<HeaderProps> = ({ branding, currentView, onNavigate }) => {
  const { language, toggleLanguage, t } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [nptTime, setNptTime] = useState(() => formatNepalTime());

  // Real-time ticking clock
  useEffect(() => {
    const timer = setInterval(() => {
      setNptTime(formatNepalTime());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Dynamic favicon update (only set valid HTTPS or asset URLs, never base64 data: URLs)
  useEffect(() => {
    const favicon = document.getElementById('dynamic-favicon') as HTMLLinkElement | null;
    if (favicon && branding.logoUrl && !branding.logoUrl.trim().toLowerCase().startsWith('data:')) {
      favicon.href = branding.logoUrl.trim();
    }
  }, [branding.logoUrl]);

  // Main page navigation anchors
  const navLinks = [
    { label: language === 'np' ? 'गृहपृष्ठ' : 'Home', href: '#home' },
    { label: language === 'np' ? 'मेरो बारेमा' : 'About', href: '#about' },
    { label: language === 'np' ? 'शैक्षिक यात्रा' : 'Study', href: '#journey' },
    { label: language === 'np' ? 'कार्य अनुभव' : 'Work', href: '#experience' },
    { label: language === 'np' ? 'सञ्जाल' : 'Social Media', href: '#socialmedia' },
    { label: language === 'np' ? 'ग्यालरी' : 'Gallery', href: '#gallery' },
    { label: language === 'np' ? 'स्वास्थ्य लेख' : 'Blogs', href: '#blogs' },
    { label: language === 'np' ? 'प्राय सोधिने प्रश्न' : 'FAQ', href: '#faq' }
  ];

  const rawSocial = branding.socialLinks;
  const activeSocialLinks = {
    facebook: rawSocial?.facebook !== undefined ? rawSocial.facebook : initialSocialLinks.facebook,
    instagram: rawSocial?.instagram !== undefined ? rawSocial.instagram : initialSocialLinks.instagram,
    tiktok: rawSocial?.tiktok !== undefined ? rawSocial.tiktok : initialSocialLinks.tiktok,
    twitter: rawSocial?.twitter !== undefined ? rawSocial.twitter : initialSocialLinks.twitter,
    youtube: rawSocial?.youtube !== undefined ? rawSocial.youtube : initialSocialLinks.youtube
  };

  const hasAnySocial = Boolean(
    (activeSocialLinks.facebook && activeSocialLinks.facebook.trim()) ||
    (activeSocialLinks.tiktok && activeSocialLinks.tiktok.trim()) ||
    (activeSocialLinks.instagram && activeSocialLinks.instagram.trim()) ||
    (activeSocialLinks.twitter && activeSocialLinks.twitter.trim()) ||
    (activeSocialLinks.youtube && activeSocialLinks.youtube.trim())
  );

  return (
    <header className="sticky top-0 z-40 bg-white/98 backdrop-blur-md border-b border-neutral-200 shadow-2xs transition-colors">
      <div className="max-w-7xl mx-auto px-3 sm:px-5 lg:px-6 py-2 sm:py-2.5">
        <div className="flex items-center justify-between gap-2 xl:gap-4">
          {/* Brand Identity: Bold Doctor Name & Flickering Degree Title */}
          <div className="flex items-center min-w-0 flex-1 lg:flex-initial">
            <a
              href="#home"
              onClick={(e) => {
                if (currentView !== 'main') {
                  e.preventDefault();
                  onNavigate('main');
                }
              }}
              className="flex items-center gap-2 sm:gap-3 group min-w-0"
            >
              <div className="relative w-9 h-9 sm:w-11 sm:h-11 md:w-12 md:h-12 rounded-full overflow-hidden border-2 border-emerald-600 shadow-sm shrink-0">
                <img
                  src={getCacheBustedImageUrl(branding.logoUrl)}
                  alt={language === 'np' ? (branding.doctorName?.np || 'डा. प्रेम राज जोशी') : (branding.doctorName?.en || 'Dr. Prem Raj Joshi')}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  referrerPolicy="no-referrer"
                />
              </div>

              <div className="min-w-0">
                <h1 className="text-sm sm:text-lg md:text-xl xl:text-[22px] font-black tracking-tight text-neutral-950 font-editorial uppercase leading-tight truncate">
                  {language === 'np' ? (branding.doctorName?.np || 'डा. प्रेम राज जोशी') : (branding.doctorName?.en || 'DR. PREM RAJ JOSHI')}
                </h1>
                <div className="text-[9px] sm:text-[11px] xl:text-xs font-extrabold tracking-wide uppercase font-mono animate-flicker text-emerald-800 leading-tight mt-0.5 truncate">
                  {language === 'np' ? (branding.degreeTitle?.np || 'बीएएमएस, आइओएम, टियु · आयुर्वेदिक चिकित्सक') : (branding.degreeTitle?.en || 'BAMS, IOM, TU · AYURVEDIC PHYSICIAN')}
                </div>
              </div>
            </a>
          </div>

          {/* Center-Right on Desktop/PC: Social Media Icons with Bold Nepali Date & 12HRS Time Below */}
          <div className="hidden xl:flex flex-col items-center justify-center gap-1 px-2.5 py-1 bg-neutral-50/90 rounded-xl border border-neutral-200 shadow-2xs shrink-0">
            {/* Social Media Icons: Only rendered if active non-empty URLs exist */}
            {hasAnySocial && (
              <div className="flex items-center gap-1.5">
                {activeSocialLinks.facebook && activeSocialLinks.facebook.trim() && (
                  <a
                    href={activeSocialLinks.facebook}
                    target="_blank"
                    rel="noreferrer"
                    className="w-6 h-6 rounded-md bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white flex items-center justify-center transition-all shadow-2xs"
                    title="Facebook"
                  >
                    <Facebook className="w-3.5 h-3.5" />
                  </a>
                )}
                {activeSocialLinks.tiktok && activeSocialLinks.tiktok.trim() && (
                  <a
                    href={activeSocialLinks.tiktok}
                    target="_blank"
                    rel="noreferrer"
                    className="w-6 h-6 rounded-md bg-neutral-100 hover:bg-neutral-950 text-neutral-900 hover:text-white flex items-center justify-center transition-all shadow-2xs"
                    title="TikTok"
                  >
                    <TikTokIcon className="w-3.5 h-3.5" />
                  </a>
                )}
                {activeSocialLinks.instagram && activeSocialLinks.instagram.trim() && (
                  <a
                    href={activeSocialLinks.instagram}
                    target="_blank"
                    rel="noreferrer"
                    className="w-6 h-6 rounded-md bg-pink-50 hover:bg-pink-600 text-pink-700 hover:text-white flex items-center justify-center transition-all shadow-2xs"
                    title="Instagram"
                  >
                    <Instagram className="w-3.5 h-3.5" />
                  </a>
                )}
                {activeSocialLinks.twitter && activeSocialLinks.twitter.trim() && (
                  <a
                    href={activeSocialLinks.twitter}
                    target="_blank"
                    rel="noreferrer"
                    className="w-6 h-6 rounded-md bg-neutral-100 hover:bg-neutral-950 text-neutral-900 hover:text-white flex items-center justify-center transition-all shadow-2xs"
                    title="X (Twitter)"
                  >
                    <XLogoIcon className="w-3.5 h-3.5" />
                  </a>
                )}
                {activeSocialLinks.youtube && activeSocialLinks.youtube.trim() && (
                  <a
                    href={activeSocialLinks.youtube}
                    target="_blank"
                    rel="noreferrer"
                    className="w-6 h-6 rounded-md bg-red-50 hover:bg-red-600 text-red-700 hover:text-white flex items-center justify-center transition-all shadow-2xs"
                    title="YouTube"
                  >
                    <Youtube className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}

            {/* Nepali Date & Time in BOLD: 22 Asoj 2083 and 12-Hour Time */}
            <div className="flex items-center gap-1 text-[10px] font-mono leading-none tracking-tight whitespace-nowrap">
              <span className="font-extrabold text-neutral-900 bg-neutral-200/80 px-1.5 py-0.5 rounded" title="Nepali Bikram Sambat Date">
                {language === 'np' ? nptTime.asojDateNp : nptTime.asojDateEn}
              </span>
              <span className="font-extrabold text-emerald-900 bg-emerald-100/90 px-1.5 py-0.5 rounded" title="Nepal Standard Time (12-Hour format)">
                {language === 'np' ? nptTime.time12Np : nptTime.time12En}
              </span>
            </div>
          </div>

          {/* Navigation Links on Desktop */}
          <nav className="hidden lg:flex items-center gap-3 xl:gap-4 text-xs font-bold text-neutral-700 shrink-0">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => {
                  if (currentView !== 'main') {
                    e.preventDefault();
                    onNavigate('main');
                    setTimeout(() => {
                      window.location.hash = link.href;
                    }, 100);
                  }
                }}
                className="hover:text-emerald-700 transition-colors py-1 relative hover:after:w-full after:w-0 after:h-0.5 after:bg-emerald-600 after:absolute after:bottom-0 after:left-0 after:transition-all whitespace-nowrap"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Action Buttons: Language Switcher & Consultation CTA */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              onClick={toggleLanguage}
              className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 min-h-[36px] sm:min-h-[38px] rounded-lg border border-neutral-300 text-[11px] sm:text-xs font-bold text-neutral-800 hover:text-emerald-700 hover:border-emerald-500 bg-neutral-50 hover:bg-emerald-50/50 transition-all shadow-2xs whitespace-nowrap"
              aria-label="Switch Language"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>{language === 'en' ? 'नेपाली' : 'EN'}</span>
            </button>

            <a
              href="/track"
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState(null, '', '/track');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[38px] text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors shadow-2xs whitespace-nowrap cursor-pointer"
              title="Track your appointment status with Tracking ID or Phone"
            >
              <Search className="w-3.5 h-3.5 text-emerald-700" />
              <span>{language === 'np' ? 'ट्र्याक गर्नुहोस्' : 'Track Status'}</span>
            </a>

            <a
              href="/appointment"
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState(null, '', '/appointment');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[36px] sm:min-h-[38px] text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors shadow-xs whitespace-nowrap cursor-pointer"
            >
              <Stethoscope className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{language === 'np' ? 'परामर्श लिनुहोस्' : 'Appointment'}</span>
            </a>

            {/* Mobile hamburger menu */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-neutral-700 hover:text-neutral-900 hover:bg-neutral-100 transition-colors"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Tablet Sub-Bar: Nepali Date & Time (Shown on sm-lg, tucked into drawer on tiny phones to save vertical sticky height) */}
        <div className="hidden sm:flex xl:hidden mt-2 pt-1.5 border-t border-neutral-100 items-center justify-between text-[11px] font-mono">
          <div className="flex items-center gap-2.5">
            {activeSocialLinks.facebook && activeSocialLinks.facebook.trim() && (
              <a href={activeSocialLinks.facebook} target="_blank" rel="noreferrer" className="text-neutral-600 hover:text-blue-600" title="Facebook"><Facebook className="w-3.5 h-3.5" /></a>
            )}
            {activeSocialLinks.tiktok && activeSocialLinks.tiktok.trim() && (
              <a href={activeSocialLinks.tiktok} target="_blank" rel="noreferrer" className="text-neutral-600 hover:text-neutral-950" title="TikTok"><TikTokIcon className="w-3.5 h-3.5" /></a>
            )}
            {activeSocialLinks.instagram && activeSocialLinks.instagram.trim() && (
              <a href={activeSocialLinks.instagram} target="_blank" rel="noreferrer" className="text-neutral-600 hover:text-pink-600" title="Instagram"><Instagram className="w-3.5 h-3.5" /></a>
            )}
            {activeSocialLinks.twitter && activeSocialLinks.twitter.trim() && (
              <a href={activeSocialLinks.twitter} target="_blank" rel="noreferrer" className="text-neutral-600 hover:text-neutral-950" title="X (Twitter)"><XLogoIcon className="w-3.5 h-3.5" /></a>
            )}
            {activeSocialLinks.youtube && activeSocialLinks.youtube.trim() && (
              <a href={activeSocialLinks.youtube} target="_blank" rel="noreferrer" className="text-neutral-600 hover:text-red-600" title="YouTube"><Youtube className="w-3.5 h-3.5" /></a>
            )}
          </div>
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="text-neutral-500 font-semibold text-[10px]">NPT:</span>
            <span className="font-black text-neutral-900 bg-neutral-200/70 px-1.5 py-0.5 rounded text-[10px]">
              {language === 'np' ? nptTime.asojDateNp : nptTime.asojDateEn}
            </span>
            <span className="font-black text-emerald-800 bg-emerald-100/70 px-1.5 py-0.5 rounded text-[10px]">
              {language === 'np' ? nptTime.time12Np : nptTime.time12En}
            </span>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-b border-neutral-200 px-4 py-4 space-y-3 animate-in fade-in shadow-lg">
          {/* Mobile Nepal Date & Time + Social Strip */}
          <div className="sm:hidden flex items-center justify-between pb-3 border-b border-neutral-100 text-[10px] font-mono">
            <div className="flex items-center gap-2.5">
              {activeSocialLinks.facebook && activeSocialLinks.facebook.trim() && (
                <a href={activeSocialLinks.facebook} target="_blank" rel="noreferrer" className="p-1 text-neutral-600 hover:text-blue-600" title="Facebook"><Facebook className="w-4 h-4" /></a>
              )}
              {activeSocialLinks.tiktok && activeSocialLinks.tiktok.trim() && (
                <a href={activeSocialLinks.tiktok} target="_blank" rel="noreferrer" className="p-1 text-neutral-600 hover:text-neutral-950" title="TikTok"><TikTokIcon className="w-4 h-4" /></a>
              )}
              {activeSocialLinks.instagram && activeSocialLinks.instagram.trim() && (
                <a href={activeSocialLinks.instagram} target="_blank" rel="noreferrer" className="p-1 text-neutral-600 hover:text-pink-600" title="Instagram"><Instagram className="w-4 h-4" /></a>
              )}
              {activeSocialLinks.twitter && activeSocialLinks.twitter.trim() && (
                <a href={activeSocialLinks.twitter} target="_blank" rel="noreferrer" className="p-1 text-neutral-600 hover:text-neutral-950" title="X (Twitter)"><XLogoIcon className="w-4 h-4" /></a>
              )}
              {activeSocialLinks.youtube && activeSocialLinks.youtube.trim() && (
                <a href={activeSocialLinks.youtube} target="_blank" rel="noreferrer" className="p-1 text-neutral-600 hover:text-red-600" title="YouTube"><Youtube className="w-4 h-4" /></a>
              )}
            </div>
            <div className="flex items-center gap-1 whitespace-nowrap">
              <span className="font-black text-neutral-900 bg-neutral-200/70 px-1.5 py-0.5 rounded">
                {language === 'np' ? nptTime.asojDateNp : nptTime.asojDateEn}
              </span>
              <span className="font-black text-emerald-800 bg-emerald-100/70 px-1.5 py-0.5 rounded">
                {language === 'np' ? nptTime.time12Np : nptTime.time12En}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs font-bold">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (currentView !== 'main') {
                    onNavigate('main');
                    setTimeout(() => {
                      window.location.hash = link.href;
                    }, 100);
                  }
                }}
                className="py-2.5 px-3 rounded-xl text-neutral-700 bg-neutral-50 hover:bg-emerald-50 hover:text-emerald-700 transition-colors"
              >
                {link.label}
              </a>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <a
              href="/track"
              onClick={(e) => {
                e.preventDefault();
                setMobileMenuOpen(false);
                window.history.pushState(null, '', '/track');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="py-2.5 px-3 rounded-xl text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 font-bold text-xs transition-colors flex items-center justify-center gap-1.5"
            >
              <Search className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>{language === 'np' ? 'ट्र्याक गर्नुहोस्' : 'Track Status'}</span>
            </a>

            <a
              href="/appointment"
              onClick={(e) => {
                e.preventDefault();
                setMobileMenuOpen(false);
                window.history.pushState(null, '', '/appointment');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="py-2.5 px-3 rounded-xl text-white bg-emerald-700 hover:bg-emerald-800 font-bold text-xs transition-colors flex items-center justify-center gap-1.5"
            >
              <Stethoscope className="w-3.5 h-3.5 shrink-0" />
              <span>{language === 'np' ? 'परामर्श लिनुहोस्' : 'Appointment'}</span>
            </a>
          </div>
        </div>
      )}
    </header>
  );
};
