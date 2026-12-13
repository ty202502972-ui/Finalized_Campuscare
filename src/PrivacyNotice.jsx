import { ArrowLeft, Database, Lock, Mail, ShieldCheck, UserCheck } from 'lucide-react';
import campusCareLogo from './assets/campuscare-logo-transparent.png';

const privacySections = [
  {
    icon: Database,
    title: '1. Information We Collect',
    items: [
      'Student and administrator account details: university ID, full name, WMSU email address, and department assignment.',
      'Verification records: email verification timestamps and uploaded Certificate of Registration (COR) files used to verify enrollment.',
      'Grievance submissions: complaint category, title, description, location, urgency level, optional image attachments, and case activity history.',
      'Portal notices and security logs: official inbox notices, server-managed session tokens (stored as SHA-256 hashes), and authentication rate-limit counters.',
    ],
  },
  {
    icon: ShieldCheck,
    title: '2. Purpose and Legal Basis (RA 10173)',
    items: [
      'Personal data is processed strictly for legitimate university student support, grievance triage, investigation, and official communication under Western Mindanao State University policy and the Data Privacy Act of 2012 (Republic Act No. 10173).',
      'Information submitted through CampusCare is not used for commercial purposes and is never shared with unauthorized third parties.',
    ],
  },
  {
    icon: Lock,
    title: '3. Confidentiality, Security, and Retention',
    items: [
      'Passwords are protected with one-way bcrypt hashing, and browser sessions use HttpOnly, SameSite=Lax cookies backed by server-side session storage.',
      'Casework records and COR documents are restricted to authorized student-affairs administrators. Superadmin accounts view aggregate counts and account-management audit logs without access to individual grievance details.',
      'Students may edit or withdraw eligible complaints while their status remains Submitted and unassigned; withdrawn complaints remain archived for institutional audit integrity.',
    ],
  },
  {
    icon: UserCheck,
    title: '4. Your Rights as a Data Subject',
    items: [
      'Under RA 10173, you have the right to be informed, to access your personal records, to request correction of inaccurate information, and to raise privacy concerns with the university.',
      'You may view your submitted COR, track all status updates and administrator responses on your grievances, and end your active session at any time via Log Out.',
    ],
  },
];

export default function PrivacyNotice({ onBackToLogin, onGoToLanding }) {
  return (
    <div className="app-view-transition privacy-notice min-h-screen w-full bg-[#f3f4f6] px-4 py-8 sm:px-6 md:py-12 antialiased text-slate-800">
      <main className="mx-auto max-w-4xl rounded-3xl border border-gray-200/80 bg-white shadow-xl overflow-hidden">
        <header className="border-b border-gray-100 bg-gradient-to-r from-[#c50337] to-[#02060e] px-6 py-7 text-white sm:px-10">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <img
                src={campusCareLogo}
                alt="CampusCare logo"
                className="h-10 w-10 rounded-xl bg-rose-100/90 p-1 object-contain"
              />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-rose-100">
                  Western Mindanao State University
                </p>
                <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                  Data Privacy Notice (RA 10173)
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onBackToLogin}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#c50337] shadow-sm transition-colors hover:bg-rose-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to Log In
              </button>
              <button
                type="button"
                onClick={onGoToLanding}
                className="inline-flex items-center rounded-xl border border-white/30 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20"
              >
                Home
              </button>
            </div>
          </div>
        </header>

        <div className="space-y-6 p-6 sm:p-10">
          <p className="rounded-2xl border border-rose-100 bg-rose-50/70 px-4 py-3.5 text-xs leading-relaxed text-slate-700 sm:text-sm">
            CampusCare is committed to protecting the privacy and confidentiality of students and university personnel in compliance with the{' '}
            <strong className="font-semibold text-slate-900">Data Privacy Act of 2012 (Republic Act No. 10173)</strong>{' '}
            and its Implementing Rules and Regulations.
          </p>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {privacySections.map((section) => {
              const Icon = section.icon;
              return (
                <section
                  key={section.title}
                  className="rounded-2xl border border-gray-200/80 bg-slate-50/70 p-5 space-y-3"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#c50337]/10 text-[#c50337]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <h2 className="text-sm font-bold text-slate-900">{section.title}</h2>
                  </div>
                  <ul className="space-y-2 text-xs leading-relaxed text-slate-600 list-disc pl-4">
                    {section.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>

          <section className="rounded-2xl border border-gray-200/80 bg-white p-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#c50337]" aria-hidden="true" />
              <div className="text-xs text-slate-600">
                <p className="font-semibold text-slate-900">Data Privacy &amp; Grievance Support Contact</p>
                <p>
                  Office of Student Affairs (OSAS), Normal Road, Baliwasan, Zamboanga City ·{' '}
                  <a href="mailto:osas@wmsu.edu.ph" className="font-semibold text-[#c50337] hover:underline">
                    osas@wmsu.edu.ph
                  </a>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onBackToLogin}
              className="self-start rounded-xl bg-[#c50337] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#02060e] sm:self-center"
            >
              Return to Sign In
            </button>
          </section>
        </div>

        <footer className="border-t border-gray-100 bg-slate-50 px-6 py-4 text-center text-[11px] text-slate-500">
          © {new Date().getFullYear()} Western Mindanao State University · CampusCare Student Grievance Portal
        </footer>
      </main>
    </div>
  );
}
