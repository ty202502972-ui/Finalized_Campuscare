import { useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown, Clock, Heart, HelpCircle, Lock, Mail, MapPin, Menu, MessageSquare, Moon, Phone, Send, ShieldAlert, Sparkles, Sun, ArrowUpRight, UserCheck, Users, X } from 'lucide-react';
// The login and landing hero backgrounds were byte-identical PNGs; both now
// share the single WebP copy (photos converted from PNG at quality 80).
import campusCareLogo from './assets/campuscare-logo-transparent.png';
import ladyJustice from './assets/lady-justice.png';
import campusLawn from './assets/wmsu-campus-lawn.webp';
import engineeringBuilding from './assets/wmsu-engineering-building.webp';
import heritageBuilding from './assets/wmsu-heritage-building.webp';
import mainCampusBuilding from './assets/wmsu-main-campus-building.webp';
import registrarBuilding from './assets/wmsu-registrar-building.webp';
import studentCommunity from './assets/wmsu-student-community-palaro-2025.webp';
import CircularGallery from './CircularGallery.jsx';
import MaskedHeading from './MaskedHeading.jsx';
import SideRays from './SideRays.jsx';

const LANDING_THEME_STORAGE_KEY = 'campuscare-landing-theme';

const getInitialLandingTheme = () => {
  if (typeof window === 'undefined') return 'dark';
  try {
    return window.localStorage.getItem(LANDING_THEME_STORAGE_KEY) === 'light' ? 'light' : 'dark';
  } catch (error) {
    console.error('Unable to read the saved landing-page theme.', error);
    return 'dark';
  }
};

export default function CampusCareLanding({ isAuthenticated = false, onLogin }) {
  const [contactStatus, setContactStatus] = useState('');
  const [isScrolled, setIsScrolled] = useState(() => window.scrollY > 24);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState(getInitialLandingTheme);

  useEffect(() => {
    try {
      window.localStorage.setItem(LANDING_THEME_STORAGE_KEY, theme);
    } catch (error) {
      console.error('Unable to save the landing-page theme.', error);
    }
  }, [theme]);

  useEffect(() => {
    const updateScrollState = () => setIsScrolled(window.scrollY > 24);
    window.addEventListener('scroll', updateScrollState, { passive: true });
    return () => window.removeEventListener('scroll', updateScrollState);
  }, []);

  const scrollToSection = (id) => {
    setMobileMenuOpen(false);
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    const section = document.getElementById(id);
    if (!section) return;
    const top = Math.max(0, window.scrollY + section.getBoundingClientRect().top - 112);
    section.classList.add('is-visible');
    setIsScrolled(top > 24);
    window.scrollTo({ top, behavior });
  };

  const handleContactSubmit = (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const subject = String(formData.get('subject') || 'CampusCare inquiry');
    const body = [
      `Name: ${formData.get('name')}`,
      `Reply email: ${formData.get('email')}`,
      '',
      String(formData.get('message') || ''),
    ].join('\n');
    window.location.href = `mailto:osas@wmsu.edu.ph?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setContactStatus('Your email app should open with your message ready to send.');
  };

  const featureCards = [
    {
      icon: Lock,
      title: 'Official & Transparent Process',
      description: 'All submissions follow transparent institutional documentation and official grievance records to guarantee accountability and due process.',
    },
    {
      icon: Clock,
      title: 'Real-Time Ticket Tracking',
      description: 'Monitor investigation stages, desk review timestamps, and university resolution letters dynamically.',
    },
    {
      icon: UserCheck,
      title: 'Fair Institutional Process',
      description: 'Grievances are directed to the appropriate university reviewers to support impartial, fair resolution.',
    },
  ];
  const aboutCards = [
    {
      icon: HelpCircle,
      title: 'What is CampusCare?',
      description: 'Overseen by the University Ombudsman, CampusCare replaces slow paper-based grievances with secure digital tracking, structured triage, and direct communication.',
      note: 'Official WMSU Platform',
    },
    {
      icon: Lock,
      title: 'Protection for Official Complaints',
      description: 'Student rights and confidentiality are safeguarded under the WMSU Student Handbook and the Data Privacy Act of 2012 (RA 10173).',
      note: 'RA 10173 protected',
    },
    {
      icon: Clock,
      title: '48-Hour Acknowledgment',
      description: 'Follow the available case stages: Submitted, Under Review, In Progress, and Resolved.',
      note: 'Case status updates',
    },
  ];
  const communityCards = [
    {
      icon: Users,
      title: 'Empathy & Peer Solidarity',
      description: 'Find understanding, advice, and peer encouragement when facing campus challenges.',
      note: 'Peer support circles',
    },
    {
      icon: MessageSquare,
      title: 'Constructive Dialogues & Town Halls',
      description: 'Bring student feedback and university response together to help improve campus life.',
      note: 'Student and admin dialogue',
    },
    {
      icon: UserCheck,
      title: 'Student Wellness & Rights Network',
      description: 'Find guidance, wellness support, and information about student concerns.',
      note: 'Support for every student',
    },
  ];
  const tags = ['#CrimsonCares', '#NormaliteVoice', '#SafeSpacesWMSU', '#MentalWellness', '#StudentSolidarity'];
  const campusPhotos = [
    { src: mainCampusBuilding, alt: 'A main campus building at Western Mindanao State University', title: 'Main Campus', caption: 'WMSU began as a provincial secondary school in Zamboanga in 1904. Its Normal Hall in Baliwasan was ready for full occupation in 1921, and the institution became a university in 1978.' },
    { src: studentCommunity, alt: 'WMSU Gender Association students gathered at Palaro 2025', title: 'Student Community', caption: 'WMSU opened Palaro 2025 on October 20 at the Joaquin F. Enriquez Memorial Sports Complex. The week-long celebration brought students from different colleges together under the theme “One Spirit, One Goal, One WMSU.”' },
    { src: engineeringBuilding, alt: 'The WMSU College of Engineering building', title: 'Engineering', caption: 'WMSU’s College of Engineering prepares future engineers to apply mathematics, science, and technology to societal problems. It is part of a university whose roots date to 1904 and whose university status began in 1978.' },
    { src: registrarBuilding, alt: 'The University Registrar Building at WMSU', title: 'Registrar', caption: 'The University Registrar Building was turned over and blessed on September 2, 2025. WMSU says the new facility was designed to make academic services more efficient and student-centered.' },
    { src: heritageBuilding, alt: 'A heritage-style academic building surrounded by trees on campus', title: 'Heritage Landmark', caption: 'WMSU’s official history records that construction of Normal Hall began in 1917 under architect Juan Arellano, and the hall was ready for full occupation in 1921. The university reported restoration planning for the historic Zamboanga Normal School building and other campus heritage structures in 2025.' },
    { src: campusLawn, alt: 'The WMSU campus lawn and academic building', title: 'Campus Lawn', caption: 'WMSU’s story began in 1904 with 26 students at a secondary school in Zamboanga. More than a century later, its campus continues to serve generations of students as a state university.' },
  ];
  const campusGalleryItems = campusPhotos.map(({ src, title, caption }) => ({
    image: src,
    text: title,
    description: caption,
  }));

  return (
    <div data-theme={theme} className="campuscare-landing relative min-h-screen overflow-clip bg-[#02060e] text-slate-100 selection:bg-rose-100 selection:text-rose-600">
      <div className="landing-background-art absolute inset-0 z-0 pointer-events-none" aria-hidden="true">
        <SideRays
          className="landing-side-rays"
          rayColor1="#f59e0b"
          rayColor2="#60a5fa"
          origin="top-right"
          speed={2.5}
          intensity={2}
          spread={2}
          density={5}
          followMouse
          blend={0.6}
          sharpness={0.5}
          tilt={-20}
          falloff={1.6}
          glow={1}
          saturation={1}
          dust={0}
          mouseInfluence={0.5}
          intro
          lightMode
          opacity={1}
        />
        <div className="landing-background-justice landing-background-justice--lady" />
      </div>

      <div className="relative z-10 mx-auto max-w-6xl px-4 py-4 sm:px-6 lg:px-8">
        <header className={`landing-header sticky top-4 z-40 flex items-center justify-between rounded-full border border-slate-200/80 bg-white/85 px-4 py-3.5 shadow-sm backdrop-blur-md sm:px-6${isScrolled ? ' is-scrolled' : ''}`}>
          <a href="#top" className="flex items-center gap-3" aria-label="CampusCare home">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-600">
              <img src={campusCareLogo} alt="" aria-hidden="true" className="h-full w-full object-contain" />
            </span>
            <span className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-slate-900">CampusCare</span>
              <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">SCGTS</span>
            </span>
          </a>

          <nav id="landing-nav-menu" className={`landing-nav-links${mobileMenuOpen ? ' is-open' : ''}`} aria-label="Main navigation">
            <button type="button" onClick={() => scrollToSection('about')} className="landing-nav-link">About Us</button>
            <button type="button" onClick={() => scrollToSection('community')} className="landing-nav-link">Community</button>
            <button type="button" onClick={() => scrollToSection('faq')} className="landing-nav-link">FAQ</button>
            <button type="button" onClick={() => scrollToSection('contact')} className="landing-nav-link">Contact</button>
          </nav>

          <button
            type="button"
            className="landing-theme-toggle"
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            aria-pressed={theme === 'light'}
            onClick={() => setTheme(currentTheme => currentTheme === 'dark' ? 'light' : 'dark')}
          >
            {theme === 'dark' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
          </button>

          <button
            type="button"
            className="landing-menu-toggle"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls="landing-nav-menu"
            onClick={() => setMobileMenuOpen((isOpen) => !isOpen)}
          >
            {mobileMenuOpen ? <X size={19} aria-hidden="true" /> : <Menu size={19} aria-hidden="true" />}
          </button>

          <button type="button" onClick={() => { setMobileMenuOpen(false); onLogin(); }} className="rounded-full bg-[#c50337] px-5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#02060e]">
            {isAuthenticated ? 'Open Portal' : 'Log In'}
          </button>
        </header>

        <main id="top">
          <section className="mx-auto max-w-3xl pb-16 pt-20 text-center" data-scroll-reveal>
            <MaskedHeading
              tag="h1"
              text="Your voice, our commitment."
              src={ladyJustice}
              className="text-slate-900"
              style={{ marginBottom: '1.5rem' }}
              fillScale={1.25}
              parallax={26}
              reveal="scale"
              trigger="view"
              duration={1.1}
              stagger={0.09}
              drift={18}
              hoverZoom={0}
              align="center"
              brightness={1}
              saturation={1}
              outline={false}
              weight={900}
              tracking={-0.03}
              lineHeight={1.06}
              textScale={0.1}
            />
            <p className="mx-auto mb-8 max-w-2xl text-base leading-relaxed text-slate-600">
              A simple and secure platform for students to submit and track their complaints and concerns. Every voice matters, and every concern deserves action.
            </p>
            <div className="mb-10 flex flex-wrap items-center justify-center gap-4">
              <button type="button" onClick={onLogin} className="flex items-center gap-2 rounded-full bg-[#c50337] px-6 py-3 text-sm font-medium text-white shadow-md transition-[transform,background-color,box-shadow] hover:bg-[#02060e] hover:shadow-lg">
                Submit a Concern <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" onClick={() => scrollToSection('about')} className="rounded-full border border-slate-200 bg-white px-6 py-3 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50">
                About Us
              </button>
            </div>
          </section>

          <section className="mb-24 grid grid-cols-1 gap-6 md:grid-cols-3" aria-label="CampusCare features">
            {featureCards.map(({ icon: Icon, title, description }, index) => (
              <article key={title} data-scroll-reveal data-interactive-card style={{ '--reveal-delay': `${index * 70}ms` }} className="rounded-2xl border border-slate-100 bg-white/85 p-6 shadow-sm backdrop-blur-sm transition-shadow hover:shadow-md">
                <span className="mb-4 flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700"><Icon className="h-4 w-4" aria-hidden="true" /></span>
                <h2 className="mb-2 text-sm font-bold text-slate-900">{title}</h2>
                <p className="text-xs leading-relaxed text-slate-500">{description}</p>
              </article>
            ))}
          </section>

          <section className="campus-photo-section mb-20" data-scroll-reveal aria-labelledby="campus-photo-title">
            <div className="campus-photo-heading">
              <MaskedHeading
                id="campus-photo-title"
                text="A campus worth speaking up for."
                src={mainCampusBuilding}
                reveal="scale"
                trigger="view"
                duration={1.1}
                stagger={0.09}
                drift={18}
                textScale={0.11}
                weight={800}
                lineHeight={1.1}
              />
              <p>From the places we learn to the people who make WMSU feel like home, every Normalite deserves to be heard.</p>
            </div>
            <div className="campus-photo-gallery">
              <CircularGallery
                items={campusGalleryItems}
                bend={3}
                textColor="#f8fafc"
                borderRadius={0.05}
                font="600 20px system-ui, sans-serif"
                scrollEase={0.05}
                itemSize={1}
                itemAspect={0.78}
                gap={0.26}
                wave={1}
                fadeEdges={0.12}
                shadow={0.25}
                scrollSpeed={2}
                autoScroll={0}
                snap
                grayscale={false}
                showTitles
                openOnClick
                intro
                aria-label="WMSU campus photo gallery"
              />
            </div>
          </section>

          <section className="campus-video-section" data-scroll-reveal aria-labelledby="campus-video-title">
            <div className="campus-video-heading">
              <MaskedHeading
                id="campus-video-title"
                text="Welcome to Western Mindanao State University!"
                src={heritageBuilding}
                reveal="scale"
                trigger="view"
                duration={1.1}
                stagger={0.09}
                drift={18}
                textScale={0.038}
                weight={800}
                lineHeight={1.15}
              />
              <p>Watch the official video from WMSU Specials.</p>
            </div>
            <div className="campus-video-frame">
              <iframe
                src="https://www.youtube-nocookie.com/embed/JoimFFEafbE"
                title="Welcome to Western Mindanao State University! — WMSU Specials"
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>
            <a
              className="campus-video-link"
              href="https://www.youtube.com/watch?v=JoimFFEafbE"
              target="_blank"
              rel="noreferrer"
            >
              Open video on YouTube
            </a>
          </section>

          <section id="about" className="scroll-mt-24 py-16" data-scroll-reveal>
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-rose-100 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-600">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" /> Institutional Trust &amp; Mission
              </span>
              <MaskedHeading
                text="About WMSU CampusCare"
                src={mainCampusBuilding}
                className="text-slate-900"
                style={{ marginBottom: '1rem' }}
                reveal="scale"
                trigger="view"
                duration={1.1}
                stagger={0.09}
                drift={18}
                textScale={0.045}
                weight={800}
                lineHeight={1.1}
              />
              <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
                Western Mindanao State University&apos;s official Student Complaint and Grievance Tracking System (SCGTS) — ensuring every Normalite has an impartial, safe, and transparent voice.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {aboutCards.map(({ icon: Icon, title, description, note }, index) => (
                <article key={title} data-scroll-reveal data-interactive-card style={{ '--reveal-delay': `${index * 70}ms` }} className="flex flex-col justify-between rounded-2xl border border-slate-100 bg-white/90 p-6 shadow-sm">
                  <div>
                    <span className="mb-4 flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700"><Icon className="h-4 w-4" aria-hidden="true" /></span>
                    <h3 className="mb-2 text-sm font-bold text-slate-900">{title}</h3>
                    <p className="mb-6 text-xs leading-relaxed text-slate-500">{description}</p>
                  </div>
                  <div className="flex items-center gap-1.5 border-t border-slate-100 pt-3 text-[11px] font-semibold text-slate-500">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> {note}
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className="my-16 flex flex-col items-center justify-between gap-6 rounded-3xl border border-slate-200/80 bg-white/90 p-8 shadow-sm sm:p-10 md:flex-row" data-scroll-reveal>
            <div>
              <span className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-600">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" /> Student Rights &amp; Due Process
              </span>
              <h2 className="mb-1 text-xl font-bold text-slate-900">Ready to file or track a university inquiry?</h2>
              <p className="max-w-xl text-xs text-slate-500">Sign in to submit a concern or view the status of a case you have already filed.</p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <button type="button" onClick={onLogin} className="rounded-full bg-[#c50337] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#02060e]">Submit a Concern</button>
              <button type="button" onClick={onLogin} className="rounded-full bg-[#c50337] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#02060e]">Student Log In</button>
            </div>
          </section>

          <section id="community" className="scroll-mt-24 py-16" data-scroll-reveal>
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-rose-100 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-600">
                <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500" aria-hidden="true" /> Normalite Solidarity &amp; Care
              </span>
              <MaskedHeading
                text="A vibrant, caring community where every Normalite is heard."
                src={studentCommunity}
                className="text-slate-900"
                style={{ marginBottom: '1rem' }}
                reveal="scale"
                trigger="view"
                duration={1.1}
                stagger={0.09}
                drift={18}
                textScale={0.042}
                weight={800}
                lineHeight={1.1}
              />
              <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
                CampusCare connects students, peer advocates, and counselors to help build a safe, empathetic, and uplifting Western Mindanao State University.
              </p>
            </div>
            <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-3">
              {communityCards.map(({ icon: Icon, title, description, note }, index) => (
                <article key={title} data-scroll-reveal data-interactive-card style={{ '--reveal-delay': `${index * 70}ms` }} className="flex flex-col justify-between rounded-2xl border border-slate-100 bg-white/90 p-6 shadow-sm">
                  <div>
                    <span className="mb-4 flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700"><Icon className="h-4 w-4" aria-hidden="true" /></span>
                    <h3 className="mb-2 text-sm font-bold text-slate-900">{title}</h3>
                    <p className="mb-6 text-xs leading-relaxed text-slate-500">{description}</p>
                  </div>
                  <div className="flex items-center gap-1.5 border-t border-slate-100 pt-3 text-[11px] font-semibold text-slate-500">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> {note}
                  </div>
                </article>
              ))}
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-6 text-center shadow-sm">
              <span className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold text-rose-600"><Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> CRIMSON COMPASSION</span>
              <p className="mb-4 text-xs font-semibold text-slate-800">You are never alone on your journey at WMSU. Together, we foster empathy, respect, and mutual care.</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {tags.map((tag) => <span key={tag} className="rounded-full border border-slate-200/60 bg-slate-100 px-3 py-1 text-[11px] font-medium text-slate-600">{tag}</span>)}
              </div>
            </div>
          </section>

          <section id="faq" className="scroll-mt-24 py-16" data-scroll-reveal aria-labelledby="landing-faq-title">
            <div className="mx-auto mb-10 max-w-2xl text-center">
              <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-rose-100 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-600">
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" /> Helpful Information
              </span>
              <MaskedHeading
                id="landing-faq-title"
                text="Frequently Asked Questions"
                src={registrarBuilding}
                className="text-slate-900"
                style={{ marginBottom: '0.75rem' }}
                reveal="scale"
                trigger="view"
                duration={1.1}
                stagger={0.09}
                drift={18}
                textScale={0.045}
                weight={800}
                lineHeight={1.1}
              />
              <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
                Quick answers about getting started, verification, and tracking a concern.
              </p>
            </div>
            <div className="mx-auto max-w-3xl divide-y divide-slate-200 rounded-2xl border border-slate-200/80 bg-white/90 px-5 shadow-sm sm:px-7">
              <details className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-600">
                  What is CampusCare?
                  <ChevronDown className="h-4 w-4 shrink-0 text-rose-600 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="pt-3 text-xs leading-relaxed text-slate-600">
                  CampusCare is WMSU&apos;s Student Complaint and Grievance Tracking System. Students can submit concerns and follow their case status through the portal.
                </p>
              </details>
              <details className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-600">
                  Can I browse the portal before my account is fully verified?
                  <ChevronDown className="h-4 w-4 shrink-0 text-rose-600 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="pt-3 text-xs leading-relaxed text-slate-600">
                  Yes. You can sign in and browse while verification is pending, but you cannot file a grievance until your WMSU email is verified and an administrator approves your COR.
                </p>
              </details>
              <details className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-600">
                  How do I complete verification?
                  <ChevronDown className="h-4 w-4 shrink-0 text-rose-600 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="pt-3 text-xs leading-relaxed text-slate-600">
                  Sign in and open Account Verification. Verify your WMSU email using the code sent to you, then upload your COR for administrator review.
                </p>
              </details>
              <details className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-600">
                  Where can I track a submitted grievance?
                  <ChevronDown className="h-4 w-4 shrink-0 text-rose-600 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="pt-3 text-xs leading-relaxed text-slate-600">
                  Sign in and open My Grievances to see your case details and current status.
                </p>
              </details>
              <details className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-600">
                  Can I edit or withdraw a grievance after submitting it?
                  <ChevronDown className="h-4 w-4 shrink-0 text-rose-600 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="pt-3 text-xs leading-relaxed text-slate-600">
                  You can edit or withdraw your grievance while its status is Submitted and before an administrator begins reviewing it.
                </p>
              </details>
            </div>
          </section>

          <section id="contact" className="scroll-mt-24 py-16" data-scroll-reveal>
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-rose-100 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-600">
                <Mail className="h-3.5 w-3.5" aria-hidden="true" /> Get In Touch
              </span>
              <MaskedHeading
                text="Contact Support & Helpdesk"
                src={campusLawn}
                className="text-slate-900"
                style={{ marginBottom: '0.75rem' }}
                reveal="scale"
                trigger="view"
                duration={1.1}
                stagger={0.09}
                drift={18}
                textScale={0.045}
                weight={800}
                lineHeight={1.1}
              />
              <p className="text-xs text-slate-600 sm:text-sm">Have questions regarding system guidelines, ticket statuses, or general campus support? Send us a message directly.</p>
            </div>
            <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-3">
              <aside className="space-y-6 rounded-2xl border border-slate-200/80 bg-white/90 p-6 shadow-sm">
                <h3 className="border-b border-slate-100 pb-3 text-sm font-bold text-slate-900">Office of Student Affairs (OSAS)</h3>
                <div className="flex items-start gap-3 text-xs">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
                  <div><p className="font-semibold text-slate-800">Location</p><p className="text-slate-500">Normal Road, Baliwasan, Zamboanga City, 7000 Philippines</p></div>
                </div>
                <div className="flex items-start gap-3 text-xs">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
                  <div><p className="font-semibold text-slate-800">Email Inquiries</p><p className="text-slate-500">osas@wmsu.edu.ph / campuscare@wmsu.edu.ph</p></div>
                </div>
                <div className="flex items-start gap-3 text-xs">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
                  <div><p className="font-semibold text-slate-800">Hotline</p><p className="text-slate-500">(062) 991-1771 loc. 104</p></div>
                </div>
                <p className="rounded-xl border border-rose-100 bg-rose-50/60 p-3 text-[11px] leading-relaxed text-rose-700">
                  <strong>Emergency Notice:</strong> For immediate personal safety or urgent crisis response, contact campus security or the nearest guidance center immediately.
                </p>
              </aside>

              <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-6 shadow-sm lg:col-span-2">
                {contactStatus && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">{contactStatus}</p>}
                <form onSubmit={handleContactSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="block text-xs font-semibold text-slate-700">Your Name
                      <input name="name" type="text" required placeholder="Juan Dela Cruz" className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-normal focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20" />
                    </label>
                    <label className="block text-xs font-semibold text-slate-700">Email Address
                      <input name="email" type="email" required placeholder="student@wmsu.edu.ph" className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-normal focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20" />
                    </label>
                  </div>
                  <label className="block text-xs font-semibold text-slate-700">Subject
                    <input name="subject" type="text" required placeholder="Inquiry regarding ticket tracking process" className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-normal focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20" />
                  </label>
                  <label className="block text-xs font-semibold text-slate-700">Message
                    <textarea name="message" rows={4} required placeholder="Write your message here..." className="mt-1 w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-normal focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20" />
                  </label>
                  <button type="submit" className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-6 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 sm:w-auto">
                    <Send className="h-3.5 w-3.5" aria-hidden="true" /> Send Message
                  </button>
                </form>
              </div>
            </div>
          </section>
        </main>

        <footer className="mt-20 border-t border-slate-200/80 py-8 text-center text-xs text-slate-500 flex flex-col items-center justify-center gap-2 sm:flex-row sm:gap-4">
          <p>Western Mindanao State University SCGTS — © {new Date().getFullYear()} CampusCare. All rights reserved.</p>
          <a href="#privacy" className="font-medium text-slate-600 hover:text-rose-600 transition-colors">
            Data Privacy (RA 10173)
          </a>
        </footer>
      </div>
    </div>
  );
}
