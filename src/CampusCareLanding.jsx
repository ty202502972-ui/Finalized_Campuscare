import { useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown, Heart, HelpCircle, Mail, MapPin, Menu, MessageSquare, Moon, Phone, Send, ShieldAlert, Sparkles, Sun, ArrowUpRight, UserCheck, Users, X } from 'lucide-react';
// The login and landing hero backgrounds were byte-identical PNGs; both now
// share the single WebP copy (photos converted from PNG at quality 80).
import campusCareLogo from './assets/campuscare-logo-transparent.png';
import ladyJustice from './assets/lady-justice.png';
import ladyJusticeCutout from './assets/lady-justice-cutout.png';
import campusLawn from './assets/wmsu-campus-lawn.webp';
import engineeringBuilding from './assets/wmsu-engineering-building.webp';
import heritageBuilding from './assets/wmsu-heritage-building.webp';
import mainCampusBuilding from './assets/wmsu-main-campus-building.webp';
import registrarBuilding from './assets/wmsu-registrar-building.webp';
import studentCommunity from './assets/wmsu-student-community-palaro-2025.webp';
import CircularGallery from './CircularGallery.jsx';
import CircularCarousel from './CircularCarousel.jsx';
import FoldText from './FoldText.jsx';
import MaskedHeading from './MaskedHeading.jsx';
import ScrollVelocity from './ScrollVelocity.jsx';
import SideRays from './SideRays.jsx';

export default function CampusCareLanding({ isAuthenticated = false, onLogin, theme = 'light', onThemeChange = () => {} }) {
  const [contactStatus, setContactStatus] = useState('');
  const [isScrolled, setIsScrolled] = useState(() => window.scrollY > 24);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
    'Official & Transparent Process',
    'Real-Time Ticket Tracking',
    'Fair Institutional Process',
  ];
  const aboutCards = [
    {
      textOnly: true,
      title: 'Why CampusCare?',
      subtitle: 'A clear place to be heard',
      description: "WMSU's Student Complaint and Grievance Tracking System gives students a place to submit concerns and follow their progress.",
    },
    {
      textOnly: true,
      title: 'How it works',
      subtitle: 'From submission to review',
      description: 'Submit a concern through the portal so it can be reviewed by the appropriate university office.',
    },
    {
      textOnly: true,
      title: 'Track your case',
      subtitle: 'See the current stage',
      description: 'Follow available stages such as Submitted, Under Review, In Progress, and Resolved.',
    },
    {
      textOnly: true,
      title: 'Student verification',
      subtitle: 'For WMSU student accounts',
      description: 'Verify your WMSU email and submit your Certificate of Registration for administrator review before filing.',
    },
    {
      textOnly: true,
      title: 'Stay informed',
      subtitle: 'Updates in your portal',
      description: 'Check notices and messages related to your concern after signing in to CampusCare.',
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
  const tags = ['Student voice', 'Respect', 'Listening', 'Accountability', 'WMSU community'];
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
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
        <header className={`landing-header sticky top-4 z-40 flex items-center justify-between rounded-full border border-slate-200/80 bg-white/85 px-4 py-3.5 shadow-sm backdrop-blur-md sm:px-6${isScrolled ? ' is-scrolled' : ''}`}>
          <a href="#top" className="flex items-center gap-3" aria-label="CampusCare home">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-600">
              <img src={campusCareLogo} alt="" aria-hidden="true" className="h-full w-full object-contain" />
            </span>
            <span className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">CampusCare</span>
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
            onClick={() => onThemeChange(theme === 'dark' ? 'light' : 'dark')}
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

          <button type="button" onClick={() => { setMobileMenuOpen(false); onLogin(); }} className="rounded-full bg-[#c50337] px-3 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#02060e] sm:px-5 sm:text-sm">
            {isAuthenticated ? 'Open Portal' : 'Log In'}
          </button>
        </header>

        <main id="top">
          <section className="landing-hero" data-scroll-reveal>
            <div className="landing-hero-copy">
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
                align="left"
                brightness={1}
                saturation={1}
                outline={false}
                weight={900}
                tracking={-0.03}
                lineHeight={1.06}
                textScale={0.112}
              />
              <p className="landing-hero-description mb-8 max-w-2xl text-base leading-relaxed text-slate-600 md:text-lg">
                A simple and secure platform for students to submit and track their complaints and concerns. Every voice matters, and every concern deserves action.
              </p>
              <div className="landing-hero-actions mb-10 flex flex-wrap items-center gap-4">
                <button type="button" onClick={onLogin} className="flex items-center gap-2 rounded-full bg-[#c50337] px-5 py-3 text-sm font-medium text-white shadow-md transition-[transform,background-color,box-shadow] hover:bg-[#02060e] hover:shadow-lg sm:px-6 sm:text-base">
                  Submit a Concern <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => scrollToSection('about')} className="rounded-full border border-slate-200 bg-white px-5 py-3 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 sm:px-6 sm:text-base">
                  About Us
                </button>
              </div>
            </div>
            <div className="landing-hero-visual" aria-hidden="true">
              <img src={ladyJusticeCutout} alt="" />
            </div>
          </section>

          <section className="landing-feature-marquee mb-24" data-scroll-reveal aria-label="CampusCare features">
            <ScrollVelocity
              texts={[featureCards.join('   •   ')]}
              velocity={100}
              skewWithVelocity={0}
              scaleWithVelocity={0}
              draggable
              fontSize="clamp(1.125rem, 2.5vw, 2rem)"
              fontWeight={700}
              color="var(--campuscare-ink)"
              className="landing-feature-marquee__text"
              numCopies={6}
              damping={50}
              stiffness={400}
              separator=""
              fadeEdges={false}
              outlineAlternate={false}
              gap={40}
              pauseOnHover={false}
              parallaxClassName="landing-feature-marquee__parallax"
              scrollerClassName="landing-feature-marquee__scroller"
            />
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

          <section id="about" className="scroll-mt-24 py-16" data-scroll-reveal aria-labelledby="about-wmsu-title">
            <div className="about-content-grid">
              <div className="about-intro">
              <h2 id="about-wmsu-title" className="mb-5 text-slate-900">
                <FoldText
                  text="About WMSU CampusCare"
                  foldStyle="paper"
                  splitBy="char"
                  hinge="top"
                  trigger="mount"
                  foldAngle={92}
                  duration={0.65}
                  stagger={0.045}
                  staggerFrom="start"
                  ease="power3.out"
                  loopDelay={1.4}
                  hoverRefold
                  refoldRadius={140}
                  refoldAngle={45}
                  perspective={700}
                  creaseShading={0.55}
                    fontSize="clamp(3rem, 5vw, 4.5rem)"
                  fontWeight={800}
                />
              </h2>
              <p className="text-base leading-relaxed text-slate-600 sm:text-lg">
                Western Mindanao State University&apos;s official Student Complaint and Grievance Tracking System (SCGTS) — ensuring every Normalite has an impartial, safe, and transparent voice.
              </p>
              </div>
              <div className="about-circular-carousel">
              <CircularCarousel
                items={aboutCards}
                preset="cylinder"
                intro="rise"
                  cardWidth={280}
                aspectRatio={0.82}
                speed={14}
                captions={false}
                gap={25}
                tilt={-5}
                curve={0}
                perspective={2500}
                autoplay="drift"
                interval={3}
                direction="left"
                momentum={0.6}
                snap
                pauseOnHover
                focusOnClick
                draggable
                parallax={0.3}
                stretch={0.5}
                fadeColor={theme === 'dark' ? '#0b0302' : '#f8fafc'}
                depthFade={0.55}
                innerShade={0.6}
                cornerRadius={12}
                ariaLabel="About WMSU CampusCare"
              />
              </div>
            </div>
          </section>

          <section id="community" className="scroll-mt-24 py-16" data-scroll-reveal>
            <div className="community-highlight-grid mb-12">
              <div className="community-intro">
              <MaskedHeading
                text="A campus community where every voice matters."
                src={studentCommunity}
                align="left"
                className="text-slate-900"
                style={{ marginBottom: '1rem' }}
                reveal="scale"
                trigger="view"
                duration={1.1}
                stagger={0.09}
                drift={18}
                textScale={0.05}
                weight={800}
                lineHeight={1.1}
              />
              <p className="text-lg leading-relaxed text-slate-600 sm:text-xl">
                CampusCare gives WMSU students a clear way to raise concerns and follow updates. Listening respectfully and responding thoughtfully can help strengthen our campus community.
              </p>
              </div>
              <div className="community-compassion rounded-2xl border border-slate-200/80 bg-white/90 p-6 text-center shadow-sm">
                <span className="mb-3 inline-flex items-center gap-2 text-sm font-bold tracking-wide text-rose-600 sm:text-base"><Sparkles className="h-4 w-4" aria-hidden="true" /> OUR SHARED VALUES</span>
                <p className="mb-5 text-base font-semibold leading-relaxed text-slate-800 sm:text-lg">Respect every student&apos;s voice, handle concerns thoughtfully, and keep follow-up clear.</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {tags.map((tag) => <span key={tag} className="rounded-full border border-slate-200/60 bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-600 sm:text-base">{tag}</span>)}
                </div>
              </div>
            </div>
            <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-3">
              {communityCards.map(({ icon: Icon, title, description, note }, index) => (
                <article key={title} data-scroll-reveal data-interactive-card style={{ '--reveal-delay': `${index * 70}ms` }} className="landing-community-card flex flex-col justify-between p-2">
                  <div>
                    <span className="mb-4 flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700"><Icon className="h-4 w-4" aria-hidden="true" /></span>
                    <h3 className="mb-2 text-base font-bold text-slate-900 sm:text-lg">{title}</h3>
                    <p className="mb-6 text-sm leading-relaxed text-slate-500 sm:text-base">{description}</p>
                  </div>
                  <div className="flex items-center gap-1.5 border-t border-slate-100 pt-3 text-xs font-semibold text-slate-500 sm:text-sm">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> {note}
                  </div>
                </article>
              ))}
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
              <details className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold tracking-tight text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-600 sm:text-lg">
                  What is CampusCare?
                  <ChevronDown className="h-4 w-4 shrink-0 text-rose-600 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="pt-3 text-sm leading-7 text-slate-600 sm:text-base">
                  CampusCare is WMSU&apos;s Student Complaint and Grievance Tracking System. Students can submit concerns and follow their case status through the portal.
                </p>
              </details>
              <details className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold tracking-tight text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-600 sm:text-lg">
                  Can I browse the portal before my account is fully verified?
                  <ChevronDown className="h-4 w-4 shrink-0 text-rose-600 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="pt-3 text-sm leading-7 text-slate-600 sm:text-base">
                  Yes. You can sign in and browse while verification is pending, but you cannot file a grievance until your WMSU email is verified and an administrator approves your COR.
                </p>
              </details>
              <details className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold tracking-tight text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-600 sm:text-lg">
                  How do I complete verification?
                  <ChevronDown className="h-4 w-4 shrink-0 text-rose-600 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="pt-3 text-sm leading-7 text-slate-600 sm:text-base">
                  Sign in and open Account Verification. Verify your WMSU email using the code sent to you, then upload your COR for administrator review.
                </p>
              </details>
              <details className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold tracking-tight text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-600 sm:text-lg">
                  Where can I track a submitted grievance?
                  <ChevronDown className="h-4 w-4 shrink-0 text-rose-600 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="pt-3 text-sm leading-7 text-slate-600 sm:text-base">
                  Sign in and open My Grievances to see your case details and current status.
                </p>
              </details>
              <details className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold tracking-tight text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-600 sm:text-lg">
                  Can I edit or withdraw a grievance after submitting it?
                  <ChevronDown className="h-4 w-4 shrink-0 text-rose-600 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="pt-3 text-sm leading-7 text-slate-600 sm:text-base">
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
                <p className="landing-emergency-notice rounded-xl border border-rose-100 bg-rose-50/60 p-3 text-[11px] leading-relaxed text-rose-700">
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
