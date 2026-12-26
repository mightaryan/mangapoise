import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ChevronLeft, FileText, Mail, ShieldCheck, Scale } from 'lucide-react';

export type LegalTab = 'terms' | 'privacy' | 'dmca' | 'contact';

const TEST_PROJECT_NOTICE =
  'MangaPoise is strictly a non-commercial educational test website created solely to evaluate and demonstrate an automated multi-source indexing (Autopilot & Crawler) engine and Liquid Glass user interface. This site does NOT promote, encourage, or endorse piracy, does NOT host copyrighted manga files on its own servers, and is built strictly as a technical proof-of-concept test project.';

export const LegalPage: React.FC<{ page: LegalTab }> = ({ page }) => {
  const tabs: Array<{ id: LegalTab; label: string; to: string; icon: React.FC<any> }> = [
    { id: 'terms', label: 'Terms', to: '/terms', icon: FileText },
    { id: 'privacy', label: 'Privacy', to: '/privacy', icon: ShieldCheck },
    { id: 'dmca', label: 'DMCA', to: '/dmca', icon: Scale },
    { id: 'contact', label: 'Contact', to: '/contact', icon: Mail },
  ];

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-3 py-6 sm:px-6 sm:py-8">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--mp-text-muted)] transition hover:text-[var(--mp-text)]"
      >
        <ChevronLeft className="h-3.5 w-3.5" /> Back to Home
      </Link>

      {/* Prominent Explicit Disclaimer Banner */}
      <section className="rounded-3xl border border-amber-400/35 bg-amber-500/10 p-5 sm:p-6 liquid-glass">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-300">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-sm sm:text-base font-extrabold text-[var(--mp-text)]">
              Important Notice: Non-Commercial Test Project — Not Promoting Piracy
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-[var(--mp-text-muted)]">
              {TEST_PROJECT_NOTICE}
            </p>
          </div>
        </div>
      </section>

      {/* Page Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = page === t.id;
          return (
            <Link
              key={t.id}
              to={t.to}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition ${
                active
                  ? 'bg-[var(--mp-accent)] text-white shadow'
                  : 'liquid-glass-pill text-[var(--mp-text-muted)] hover:text-[var(--mp-text)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </Link>
          );
        })}
      </div>

      {/* Page Body */}
      <article className="rounded-3xl liquid-glass p-6 sm:p-8 space-y-5 text-sm leading-relaxed text-[var(--mp-text-muted)]">
        {page === 'terms' && (
          <>
            <h1 className="text-2xl font-extrabold text-[var(--mp-text)]">Terms of Service</h1>
            <p>{TEST_PROJECT_NOTICE}</p>
            <h2 className="text-base font-bold text-[var(--mp-text)]">
              1. Technical & Experimental Purpose Only
            </h2>
            <p>
              MangaPoise exists exclusively as a demonstration and testing environment for exploring
              background metadata crawling, title deduplication, multi-source failover logic, and
              modern responsive UI engineering. No commercial services, subscriptions, ads, or paid
              tiers are offered.
            </p>
            <h2 className="text-base font-bold text-[var(--mp-text)]">
              2. No Piracy & Third-Party Sources
            </h2>
            <p>
              We strongly support original creators, authors, and official manga publishers. If you
              enjoy any series, please support official licensed platforms (such as MANGA Plus, VIZ,
              Kodansha, Webtoon, Tapas, and official print releases). MangaPoise does not host or
              own any third-party manga assets.
            </p>
            <h2 className="text-base font-bold text-[var(--mp-text)]">3. Age & Content Filters</h2>
            <p>
              Optional adult/erotic content filters are disabled by default and require explicit
              user opt-in inside Settings as well as 18+ age confirmation before viewing.
            </p>
          </>
        )}

        {page === 'privacy' && (
          <>
            <h1 className="text-2xl font-extrabold text-[var(--mp-text)]">Privacy Policy</h1>
            <p>{TEST_PROJECT_NOTICE}</p>
            <h2 className="text-base font-bold text-[var(--mp-text)]">
              1. Zero Account & Zero Server Tracking
            </h2>
            <p>
              MangaPoise requires no sign-up, login, email address, or personal account. We do not
              collect, sell, or transmit personal reader profiles to external servers.
            </p>
            <h2 className="text-base font-bold text-[var(--mp-text)]">
              2. Local Storage, Cookies & Browser Cache
            </h2>
            <p>
              Your bookmarks, reading progress, queue, reactions, theme choices, and content
              filter preferences are stored solely on your own browser via{' '}
              <code>localStorage</code>, functional browser cookies (<code>mp_lib_*</code>,{' '}
              <code>mp_cfg_*</code>), and Cache Storage (<code>mangapulse-state-v1</code>) so you
              can resume seamlessly without an account. You can clear them anytime via your browser
              settings or the Reset button in Settings.
            </p>
          </>
        )}

        {page === 'dmca' && (
          <>
            <h1 className="text-2xl font-extrabold text-[var(--mp-text)]">
              DMCA & Copyright Notice
            </h1>
            <p>{TEST_PROJECT_NOTICE}</p>
            <h2 className="text-base font-bold text-[var(--mp-text)]">
              1. Automated Metadata Testing Only
            </h2>
            <p>
              MangaPoise operates strictly as a test prototype evaluating automated indexing and
              metadata aggregation. MangaPoise does not upload, store, or permanently host
              copyrighted chapters or artwork on its servers; any image previews are transiently
              fetched from publicly reachable upstream metadata endpoints during live engine tests.
            </p>
            <h2 className="text-base font-bold text-[var(--mp-text)]">
              2. Takedown & Exclusion Requests
            </h2>
            <p>
              Rights holders or upstream operators who wish to exclude any metadata or series entry
              from this test demonstration may submit a notice via the{' '}
              <Link to="/contact" className="font-semibold text-[var(--mp-accent)] underline">
                Contact page
              </Link>{' '}
              or GitHub repository issues, and affected entries will be promptly removed.
            </p>
          </>
        )}

        {page === 'contact' && (
          <>
            <h1 className="text-2xl font-extrabold text-[var(--mp-text)]">
              Contact & Project Info
            </h1>
            <p>{TEST_PROJECT_NOTICE}</p>
            <h2 className="text-base font-bold text-[var(--mp-text)]">Project Maintainer</h2>
            <p>
              This test prototype is maintained publicly as an open-source technical experiment to
              test autopilot crawling, multi-provider failover, and Liquid Glass web design.
            </p>
            <div className="rounded-2xl border border-[var(--mp-border)] bg-white/[0.03] p-4 space-y-2 text-xs sm:text-sm">
              <div>
                <strong className="text-[var(--mp-text)]">Source Repository:</strong>{' '}
                <a
                  href="https://github.com/mightaryan/manga-poise"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--mp-accent)] hover:underline"
                >
                  github.com/mightaryan/manga-poise
                </a>
              </div>
              <div>
                <strong className="text-[var(--mp-text)]">Inquiries / Removal Requests:</strong>{' '}
                Open an issue on the GitHub repository or email{' '}
                <span className="text-[var(--mp-text)]">mightaryan@gmail.com</span>.
              </div>
            </div>
          </>
        )}
      </article>
    </main>
  );
};
