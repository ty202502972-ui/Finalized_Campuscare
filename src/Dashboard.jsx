import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  ClipboardList,
  FilePlus2,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  MapPin,
  MessageSquare,
  Send,
  ShieldCheck,
} from 'lucide-react';
import campusCareLogo from './assets/campuscare-logo-transparent.png';
import './Dashboard.css';
import MyGrievances from './MyGrievances.jsx';
import SubmitGrievance from './SubmitGrievance.jsx';
import StudentVerification from './StudentVerification.jsx';
import LogoutConfirmation from './LogoutConfirmation.jsx';
import PortalSkeleton from './PortalSkeleton.jsx';
import { apiRequest } from './apiClient.js';
import { compareOpenComplaintsFirst } from './complaintOrdering.js';
import useScrollReveal from './useScrollReveal.js';

const Dashboard = ({
  user: suppliedUser,
  grievances: savedGrievances = [],
  grievanceError = '',
  grievancesLoading = false,
  onSubmitGrievance,
  onVerificationStatusChange,
  onUpdateGrievance,
  onWithdrawGrievance,
  onComplaintStatusUpdate,
  onLogout,
  initialTab = 'Dashboard',
}) => {
  const user = suppliedUser ?? {};
  const [activeTab, setActiveTab] = useState(initialTab);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [logoutConfirmationOpen, setLogoutConfirmationOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [readNotificationIds, setReadNotificationIds] = useState(() => new Set());
  const [studentMessages, setStudentMessages] = useState([]);
  const [noticeError, setNoticeError] = useState('');
  const [informationRequestDetails, setInformationRequestDetails] = useState({});
  const [informationRequestRefresh, setInformationRequestRefresh] = useState(0);
  const [informationReplyDrafts, setInformationReplyDrafts] = useState({});
  const [informationReplyErrors, setInformationReplyErrors] = useState({});
  const [submittingInformationReplies, setSubmittingInformationReplies] = useState(() => new Set());
  const [informationReplyStatus, setInformationReplyStatus] = useState('');
  const notificationPanelRef = useRef(null);
  const rawName = user?.fullName
    || (user?.universityEmail ? user.universityEmail.split('@')[0].replace(/[._-]/g, ' ') : '');
  const cleanName = rawName?.trim().toLowerCase();

  const displayName = (!rawName || cleanName === 'student id' || cleanName === 'student')
    ? 'Student'
    : rawName
        .split(' ')
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');

  const studentId = user?.studentId || '';
  const studentInitials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
  const today = new Date().toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const grievances = savedGrievances;
  useScrollReveal(`${activeTab}:${grievances.length}`);
  const prioritizedGrievances = useMemo(
    () => [...grievances].sort((left, right) => (
      compareOpenComplaintsFirst(left, right)
      || Date.parse(right.submittedAt) - Date.parse(left.submittedAt)
    )),
    [grievances],
  );

  const resolvedGrievanceCount = grievances.filter(
    (grievance) => grievance.statusClass === 'closed',
  ).length;
  const underReviewCount = grievances.filter((grievance) => grievance.status === 'Under Review').length;
  const inProgressCount = grievances.filter((grievance) => grievance.status === 'In Progress').length;
  const needsInformationGrievances = useMemo(
    () => grievances.filter((grievance) => grievance.status === 'Need More Information'),
    [grievances],
  );
  const needsInformationCount = needsInformationGrievances.length;
  const rejectedCount = grievances.filter((grievance) => grievance.status === 'Rejected').length;
  const canFileGrievance = user?.emailVerified && user?.corStatus === 'approved';
  const missingVerificationSteps = [];
  if (!user?.emailVerified) missingVerificationSteps.push('verify your WMSU email');
  if (user?.corStatus !== 'approved') {
    if (user?.corSubmitted && user?.corStatus === 'rejected') {
      missingVerificationSteps.push('upload a corrected COR');
    } else if (user?.corSubmitted) {
      missingVerificationSteps.push('wait for an administrator to approve your COR');
    } else {
      missingVerificationSteps.push('submit your COR for administrator approval');
    }
  }
  const normalizedStudentId = (studentId || '').replace(/^ty/i, '').replace(/\D/g, '');
  const normalizedEmail = (user?.universityEmail || '').trim().toLowerCase();
  const normalizedName = displayName.trim().toLowerCase().replace(/\s+/g, ' ');
  const matchingMessages = studentMessages.filter((message) => {
    const emailMatches = message.recipientEmail
      && message.recipientEmail.trim().toLowerCase() === normalizedEmail;
    const idMatches = message.recipientStudentId
      && message.recipientStudentId.replace(/^ty/i, '').replace(/\D/g, '') === normalizedStudentId;
    const nameMatches = message.recipientName
      && message.recipientName.trim().toLowerCase().replace(/\s+/g, ' ') === normalizedName;
    return emailMatches || idMatches || nameMatches;
  });
  const studentNotifications = useMemo(
    () => [
      ...matchingMessages.map((message) => ({
        id: `message:${message.id}`,
        kind: 'message',
        title: message.subject,
        details: `${message.type || 'Official Notice'} · Message from CampusCare Administration`,
        body: message.message,
        status: message.sentAt ? new Date(message.sentAt).toLocaleString() : 'Just now',
      })),
      ...grievances.slice(0, 5).map((grievance) => ({
        id: `grievance:${grievance.id}:${grievance.status}`,
        kind: 'grievance',
        details: `${grievance.id} · ${grievance.title}`,
        status: grievance.status || 'Status update',
        title: grievance.status === 'Need More Information'
          ? 'Additional information requested'
          : grievance.status === 'Rejected'
            ? 'Grievance rejected'
            : grievance.status === 'Closed'
              ? 'Grievance closed'
              : grievance.statusClass === 'closed'
                ? 'Grievance resolved'
                : grievance.statusClass === 'withdrawn'
                  ? 'Grievance withdrawn'
                  : grievance.statusClass === 'progress'
                    ? 'Grievance in progress'
                    : 'Grievance under review',
      })),
    ],
    [matchingMessages, grievances],
  );
  const unreadNotificationCount = studentNotifications.filter(
    (notification) => !readNotificationIds.has(notification.id),
  ).length;

  useEffect(() => {
    if (!notificationsOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!notificationPanelRef.current?.contains(event.target)) {
        setNotificationsOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setNotificationsOpen(false);
    };

    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [notificationsOpen]);

  const openStudentGrievance = (notification) => {
    setReadNotificationIds((previousIds) => new Set(previousIds).add(notification.id));
    if (notification.kind === 'grievance' || notification.kind === 'message') {
      setActiveTab('My Grievances');
    }
    setNotificationsOpen(false);
  };

  const openSubmitCase = () => {
    setActiveTab('Submit Case');
  };

  const submitInformationReply = async (grievance) => {
    const message = (informationReplyDrafts[grievance.id] || '').trim();
    if (!message || submittingInformationReplies.has(grievance.id)) return;

    setInformationReplyErrors((previous) => ({ ...previous, [grievance.id]: '' }));
    setInformationReplyStatus('');
    setSubmittingInformationReplies((previous) => new Set(previous).add(grievance.id));
    try {
      const result = await apiRequest(
        `/api/complaints/${encodeURIComponent(grievance.id)}/responses`,
        {
          method: 'POST',
          body: JSON.stringify({ message }),
        },
      );
      onComplaintStatusUpdate?.(result.complaint);
      setInformationReplyDrafts((previous) => ({ ...previous, [grievance.id]: '' }));
      setInformationReplyStatus(`Your reply for ${grievance.id} was sent. The case is back under review.`);
    } catch (error) {
      setInformationReplyErrors((previous) => ({
        ...previous,
        [grievance.id]: error instanceof Error ? error.message : 'Unable to send your reply.',
      }));
    } finally {
      setSubmittingInformationReplies((previous) => {
        const next = new Set(previous);
        next.delete(grievance.id);
        return next;
      });
    }
  };

  useEffect(() => {
    let active = true;
    if (activeTab !== 'Dashboard' || !needsInformationGrievances.length) {
      setInformationRequestDetails({});
      return () => {
        active = false;
      };
    }

    setInformationRequestDetails(Object.fromEntries(
      needsInformationGrievances.map((grievance) => [
        grievance.id,
        { loading: true, request: null, error: '' },
      ]),
    ));

    Promise.all(needsInformationGrievances.map(async (grievance) => {
      try {
        const result = await apiRequest(
          `/api/complaints/${encodeURIComponent(grievance.id)}/activity`,
        );
        const request = [...result.activity].reverse().find((activity) => (
          activity.type === 'status'
          && activity.actorRole !== 'student'
          && activity.actorRole !== 'system'
        ));
        return { id: grievance.id, request: request || null, error: '' };
      } catch (error) {
        return {
          id: grievance.id,
          request: null,
          error: error instanceof Error ? error.message : 'Unable to load the administrator’s request.',
        };
      }
    })).then((details) => {
      if (!active) return;
      setInformationRequestDetails(Object.fromEntries(
        details.map(({ id, request, error }) => [id, { loading: false, request, error }]),
      ));
    });

    return () => {
      active = false;
    };
  }, [activeTab, needsInformationGrievances, informationRequestRefresh]);

  useEffect(() => {
    let active = true;
    const refreshMessages = async () => {
      if (document.hidden) return;
      try {
        const result = await apiRequest('/api/notices');
        if (active) {
          setStudentMessages(result.notices);
          setNoticeError('');
        }
      } catch (error) {
        if (active) {
          setNoticeError(error instanceof Error ? error.message : 'Unable to load notices.');
        }
      }
    };

    refreshMessages();
    const intervalId = window.setInterval(refreshMessages, 15000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  return (
    <div className="dashboard-container">
      <div className="student-portal-shell">
        <aside className={`student-sidebar${sidebarCollapsed ? ' student-sidebar--collapsed' : ''}`}>
          <div className="student-sidebar-top">
            <a className="student-sidebar-brand" href="#dashboard" aria-label="CampusCare dashboard">
              <span className="student-sidebar-logo">
                <img src={campusCareLogo} alt="" aria-hidden="true" />
              </span>
              <span>
                <strong>CampusCare</strong>
                <small>WMSU · SCGTS</small>
              </span>
            </a>
            <button
              type="button"
              className="student-sidebar-toggle"
              aria-label={sidebarCollapsed ? 'Expand student sidebar' : 'Collapse student sidebar'}
              aria-expanded={!sidebarCollapsed}
              aria-controls="student-sidebar-navigation"
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              onClick={() => setSidebarCollapsed((isCollapsed) => !isCollapsed)}
            >
              <Menu size={19} aria-hidden="true" />
            </button>
          </div>

          <nav id="student-sidebar-navigation" className="student-sidebar-nav" aria-label="Student navigation">
            {[
              { label: 'Dashboard', icon: LayoutDashboard },
              { label: 'Account Verification', icon: ShieldCheck },
              { label: 'My Grievances', icon: ClipboardList },
              { label: 'Submit Case', icon: FilePlus2 },
              { label: 'Help & Support', icon: HelpCircle },
            ].map(({ label, icon: Icon }) => (
              <button
                type="button"
                key={label}
                className={`student-sidebar-link${activeTab === label ? ' active' : ''}`}
                aria-label={label}
                title={sidebarCollapsed ? label : undefined}
                aria-current={activeTab === label ? 'page' : undefined}
                onClick={() => {
                  if (label === 'Submit Case') {
                    openSubmitCase();
                    return;
                  }
                  setActiveTab(label);
                }}
              >
                <Icon size={17} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </nav>

          <button
            type="button"
            className="student-sidebar-logout"
            aria-label="Log out"
            title={sidebarCollapsed ? 'Log out' : undefined}
            onClick={() => setLogoutConfirmationOpen(true)}
          >
            <LogOut size={17} aria-hidden="true" />
            <span>Log out</span>
          </button>
        </aside>

        <div className="student-workspace">
          <header className="student-topbar">
            <div className="student-topbar-title">
              <span>STUDENT PORTAL</span>
              <strong>{activeTab}</strong>
            </div>
            <div className="student-topbar-actions">
              <div className="student-profile">
                <span className="student-profile-avatar" aria-hidden="true">{studentInitials}</span>
                <span className="student-profile-copy">
                  <strong>{displayName}</strong>
                  <small>{user?.studentId || user?.universityEmail || 'WMSU Student'}</small>
                </span>
              </div>
              <div className="student-notifications" ref={notificationPanelRef}>
                <button
                  type="button"
                  className="student-notifications-button"
                  aria-label={`Notifications${unreadNotificationCount ? `, ${unreadNotificationCount} unread` : ''}`}
                  aria-haspopup="dialog"
                  aria-expanded={notificationsOpen}
                  aria-controls="student-notification-panel"
                  onClick={() => setNotificationsOpen((isOpen) => !isOpen)}
                >
                  <Bell size={18} aria-hidden="true" />
                  {unreadNotificationCount > 0 && (
                    <span className="student-notifications-count">{unreadNotificationCount}</span>
                  )}
                </button>

                {notificationsOpen && (
                  <section
                    id="student-notification-panel"
                    className="student-notifications-panel"
                    role="dialog"
                    aria-label="Student notifications"
                  >
                    <div className="student-notifications-heading">
                      <div>
                        <h2>Notifications</h2>
                        <p>{unreadNotificationCount ? `${unreadNotificationCount} unread` : 'All caught up'}</p>
                      </div>
                      {unreadNotificationCount > 0 && (
                        <button
                          type="button"
                          className="student-notifications-mark-read"
                          onClick={() => setReadNotificationIds(new Set(studentNotifications.map((item) => item.id)))}
                        >
                          Mark all read
                        </button>
                      )}
                    </div>

                    {studentNotifications.length > 0 ? (
                      <ul className="student-notifications-list">
                        {studentNotifications.map((notification) => {
                          const isUnread = !readNotificationIds.has(notification.id);
                          return (
                            <li key={notification.id}>
                              <button
                                type="button"
                                className={`student-notification-item${isUnread ? ' unread' : ''}`}
                                onClick={() => openStudentGrievance(notification)}
                              >
                                <span className={`student-notification-dot${isUnread ? ' unread' : ''}`} />
                                <span className="student-notification-content">
                                  <span className="student-notification-title">
                                    {notification.title}
                                    {isUnread && <span className="student-notification-new">NEW</span>}
                                  </span>
                                  <span className="student-notification-details">{notification.details}</span>
                                  {notification.body && (
                                    <span className="student-notification-message">{notification.body}</span>
                                  )}
                                  <span className="student-notification-status">{notification.status} · View grievances</span>
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="student-notifications-empty">No grievance notifications yet.</p>
                    )}
                  </section>
                )}
              </div>
            </div>
          </header>

      {/* Main Content */}
      <main className="main-content">
        {grievanceError && (
          <div className="dashboard-storage-error" role="alert">
            {grievanceError}
          </div>
        )}
        {!['Submit Case', 'Account Verification'].includes(activeTab) && (
        <section className="welcome-banner" data-scroll-reveal>
          <div className="welcome-info">
            {user?.college ? (
              <div className="tag-group">
                <span className="info-tag college-tag">{user.college}</span>
              </div>
            ) : null}
            <p className="welcome-date">{today}</p>
            <h1 className="welcome-heading">Welcome back, {displayName}</h1>
            {studentId && (
              <p className="welcome-student-id">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <rect x="3" y="4" width="18" height="16" rx="2" />
                  <circle cx="9" cy="10" r="2" />
                  <path d="M15 8h2M15 12h2M7 16h10" />
                </svg>
                <span>Student ID: <strong>{studentId}</strong></span>
              </p>
            )}
            <p className="welcome-sub">
              Track unresolved submissions, communicate with assigned liaisons, and view formal Redressal outcomes.
            </p>
          </div>

          <button type="button" className="file-case-btn" onClick={openSubmitCase}>
            <span className="file-case-icon-badge" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </span>
            <span>File New Grievance</span>
          </button>
          <div className="welcome-illustration" aria-hidden="true">
            <ShieldCheck size={116} strokeWidth={1.2} />
          </div>
        </section>
        )}

        {activeTab === 'Account Verification' ? (
          <StudentVerification
            embedded
            user={user}
            onStatusChange={onVerificationStatusChange}
            onComplete={() => setActiveTab('Submit Case')}
          />
        ) : activeTab === 'Help & Support' ? (
          <section className="student-help-page" aria-labelledby="student-help-title">
            <div className="student-help-intro" data-scroll-reveal>
              <span className="student-help-icon"><HelpCircle size={22} aria-hidden="true" /></span>
              <div>
                <h1 id="student-help-title">Help &amp; Support</h1>
                <p>Find guidance for submitting and tracking a grievance through CampusCare.</p>
              </div>
            </div>

            <div className="student-help-grid">
              <article className="student-help-card" data-scroll-reveal data-interactive-card>
                <span className="student-help-card-icon"><ClipboardList size={18} aria-hidden="true" /></span>
                <h2>Submitting a grievance</h2>
                <ol>
                  <li>Select <strong>Submit Case</strong> and choose the category that best fits your concern.</li>
                  <li>Describe what happened, when it happened, and what outcome or support you are requesting.</li>
                  <li>Attach relevant supporting documents, then submit and keep the case ID for your records.</li>
                </ol>
                <button type="button" className="student-help-action" onClick={openSubmitCase}>
                  Submit a case
                </button>
              </article>

              <article className="student-help-card" data-scroll-reveal data-interactive-card>
                <span className="student-help-card-icon"><ShieldCheck size={18} aria-hidden="true" /></span>
                <h2>Tracking your case</h2>
                <p>Open <strong>My Grievances</strong> to review case details and the latest status.</p>
                <ul>
                  <li><strong>Under Review:</strong> your submission has been received and is being assessed.</li>
                  <li><strong>In Progress:</strong> the assigned office is working on your concern.</li>
                  <li><strong>Resolved:</strong> a resolution has been recorded for your case.</li>
                </ul>
                <button type="button" className="student-help-action secondary" onClick={() => setActiveTab('My Grievances')}>
                  View my grievances
                </button>
              </article>

              <article className="student-help-card student-help-contact" data-scroll-reveal data-interactive-card>
                <span className="student-help-card-icon"><MapPin size={18} aria-hidden="true" /></span>
                <h2>Need more help?</h2>
                <p>For assistance with a submission or account issue, contact the Office of Student Affairs &amp; Grievances through official university channels. Include your case ID when asking about an existing grievance.</p>
                <address>
                  Western Mindanao State University<br />
                  Normal Road, Baliwasan<br />
                  Zamboanga City
                </address>
              </article>
            </div>

            <section className="student-help-faq" aria-labelledby="student-help-faq-title" data-scroll-reveal>
              <h2 id="student-help-faq-title">Frequently asked questions</h2>
              <details>
                <summary>What happens after I submit a case?</summary>
                <p>Your case appears in My Grievances with its case ID and current review status. Check back there for updates.</p>
              </details>
              <details>
                <summary>Can I update a submitted grievance?</summary>
                <p>If you need to add information, contact the Office of Student Affairs &amp; Grievances and provide your case ID. Do not submit a duplicate unless instructed.</p>
              </details>
              <details>
                <summary>Who can see the information I submit?</summary>
                <p>Grievance details are used by the university offices responsible for reviewing and addressing your concern. Avoid including passwords or unrelated sensitive information.</p>
              </details>
            </section>
          </section>
        ) : activeTab === 'My Grievances' ? (
          <MyGrievances
            grievances={grievances}
            onNewGrievance={openSubmitCase}
            onUpdateGrievance={onUpdateGrievance}
            onWithdrawGrievance={onWithdrawGrievance}
            onComplaintStatusUpdate={onComplaintStatusUpdate}
          />
        ) : activeTab === 'Submit Case' ? (
          canFileGrievance ? (
            <SubmitGrievance
              embedded
              onCancel={() => setActiveTab('Dashboard')}
              onSubmit={onSubmitGrievance}
              onViewTickets={() => setActiveTab('My Grievances')}
            />
          ) : (
            <section className="student-submit-blocked" aria-labelledby="student-submit-blocked-title">
              <div className="student-submit-blocked-copy">
                <span className="student-submit-blocked-icon" aria-hidden="true">
                  <ShieldCheck size={20} />
                </span>
                <div>
                  <h1 id="student-submit-blocked-title">Verify your account before filing</h1>
                  <p>
                    Before filing a grievance, please {missingVerificationSteps.join(' and ')}.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="student-submit-blocked-link"
                onClick={() => setActiveTab('Account Verification')}
              >
                Verify here
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </section>
          )
        ) : (
          <>
        {(needsInformationGrievances.length > 0 || informationReplyStatus) && (
          <section className="dashboard-action-needed" aria-label="Case action updates">
            {informationReplyStatus && (
              <p className="dashboard-action-needed-success" role="status" aria-live="polite">
                {informationReplyStatus}
              </p>
            )}
            {needsInformationGrievances.length > 0 && (
              <>
                <div className="dashboard-action-needed-heading">
                  <span><MessageSquare size={15} aria-hidden="true" /> Action needed</span>
                  <h2>An administrator needs more information</h2>
                  <p>Reply to the request below to continue your case review.</p>
                </div>
                <div className="dashboard-action-needed-list">
                  {needsInformationGrievances.map((grievance, index) => {
                    const details = informationRequestDetails[grievance.id];
                    const isSubmitting = submittingInformationReplies.has(grievance.id);
                    const replyError = informationReplyErrors[grievance.id];
                    const replyId = `dashboard-information-reply-${index}`;

                    return (
                      <article className="dashboard-action-needed-card" key={grievance.id}>
                        <div className="dashboard-action-needed-case">
                          <div>
                            <span className="dashboard-action-needed-case-id">{grievance.id}</span>
                            <h3>{grievance.title}</h3>
                          </div>
                          <span className="dashboard-action-needed-badge">Reply needed</span>
                        </div>

                        <div className="dashboard-action-needed-request">
                          {details?.loading ? (
                            <p role="status">Loading the administrator’s request…</p>
                          ) : details?.error ? (
                            <div>
                              <p role="alert">Unable to load the administrator’s request: {details.error}</p>
                              <button
                                type="button"
                                onClick={() => setInformationRequestRefresh((refresh) => refresh + 1)}
                              >
                                Retry loading request
                              </button>
                            </div>
                          ) : details?.request ? (
                            <>
                              <span>{details.request.actor} requested:</span>
                              <p>{details.request.message}</p>
                            </>
                          ) : (
                            <p>The administrator’s request note is not available in the case activity.</p>
                          )}
                        </div>

                        <form
                          className="dashboard-action-needed-form"
                          onSubmit={(event) => {
                            event.preventDefault();
                            submitInformationReply(grievance);
                          }}
                        >
                          <label htmlFor={replyId}>Reply to administrator</label>
                          <textarea
                            id={replyId}
                            value={informationReplyDrafts[grievance.id] || ''}
                            onChange={(event) => {
                              setInformationReplyDrafts((previous) => ({
                                ...previous,
                                [grievance.id]: event.target.value,
                              }));
                              setInformationReplyErrors((previous) => ({
                                ...previous,
                                [grievance.id]: '',
                              }));
                            }}
                            maxLength={3000}
                            rows={3}
                            required
                            placeholder="Enter the requested information…"
                          />
                          {replyError && <p className="dashboard-action-needed-error" role="alert">{replyError}</p>}
                          <button
                            type="submit"
                            disabled={isSubmitting || !informationReplyDrafts[grievance.id]?.trim()}
                          >
                            <Send size={15} aria-hidden="true" />
                            {isSubmitting ? 'Sending…' : 'Send reply'}
                          </button>
                        </form>
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        )}
        <div className="dashboard-columns">
          <div className="dashboard-primary">
            <section className="metrics-row" aria-label="Grievance summary" data-scroll-reveal>
              <article className="metric-box">
                <div className="metric-top">
                  <span className="metric-label">Total Cases</span>
                  <span className="summary-icon"><ClipboardList size={18} aria-hidden="true" /></span>
                </div>
                <div className="metric-num">{grievances.length}</div>
                <div className="metric-sub">Concerns submitted</div>
              </article>
              <article className="metric-box">
                <div className="metric-top">
                  <span className="metric-label">Under Review</span>
                  <span className="summary-icon"><Bell size={18} aria-hidden="true" /></span>
                </div>
                <div className="metric-num">{underReviewCount}</div>
                <div className="metric-sub">Awaiting assessment</div>
              </article>
              <article className="metric-box">
                <div className="metric-top">
                  <span className="metric-label">Need Information</span>
                  <span className="summary-icon"><HelpCircle size={18} aria-hidden="true" /></span>
                </div>
                <div className="metric-num">{needsInformationCount}</div>
                <div className="metric-sub">Reply requested</div>
              </article>
              <article className="metric-box">
                <div className="metric-top">
                  <span className="metric-label">In Progress</span>
                  <span className="summary-icon"><FilePlus2 size={18} aria-hidden="true" /></span>
                </div>
                <div className="metric-num">{inProgressCount}</div>
                <div className="metric-sub">Being addressed</div>
              </article>
              <article className="metric-box">
                <div className="metric-top">
                  <span className="metric-label">Resolved Cases</span>
                  <span className="summary-icon"><ShieldCheck size={18} aria-hidden="true" /></span>
                </div>
                <div className="metric-num">{resolvedGrievanceCount}</div>
                <div className="metric-sub">Completed concerns</div>
              </article>
              <article className="metric-box">
                <div className="metric-top">
                  <span className="metric-label">Rejected Cases</span>
                  <span className="summary-icon"><ShieldCheck size={18} aria-hidden="true" /></span>
                </div>
                <div className="metric-num">{rejectedCount}</div>
                <div className="metric-sub">See case history for reason</div>
              </article>
            </section>

        {/* Grievances Section */}
        <section className="grievance-section" data-scroll-reveal>
          <div className="section-head">
            <div className="title-wrap">
              <h2 className="section-title">Recent Grievances</h2>
              <span className="badge-count">{grievances.length}</span>
            </div>
            <button
              type="button"
              className="link-view"
              onClick={() => setActiveTab('My Grievances')}
            >
              View All &rarr;
            </button>
          </div>

          {grievancesLoading ? (
            <PortalSkeleton variant="student-cases" label="Loading your grievance history" />
          ) : grievances.length ? (
            <div className="cards-stack">
              {prioritizedGrievances.map((item) => (
              <div key={item.id} className="case-card" data-scroll-reveal data-interactive-card>
                <div className="card-header">
                  <div className="header-left">
                    <span className="case-code">{item.id}</span>
                  </div>
                  <span className="cat-pill">{item.category}</span>
                </div>

                <h3 className="case-heading">{item.title}</h3>
                <p className="case-body">{item.description}</p>

                <div className="card-footer">
                  <div className="meta-left">
                    <span className={`status-text ${item.statusClass}`}>
                      {item.statusClass === 'progress' && '• '}
                      {item.statusClass === 'review' && '• '}
                      {item.statusClass === 'closed' && '✓ '}
                      {item.status}
                    </span>
                    <span className="meta-split">• {item.department}</span>
                    {item.updated && <span className="meta-split">• {item.updated}</span>}
                  </div>

                  <button className={`action-link ${item.isDownload ? 'download-link' : ''}`}>
                    {item.isDownload && (
                      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                        <polyline points="7 10 12 15 17 10"/>
                        <line x1="12" y1="15" x2="12" y2="3"/>
                      </svg>
                    )}
                    {item.actionText}
                  </button>
                </div>
              </div>
              ))}
            </div>
          ) : (
            <div className="dashboard-empty-grievances">
              <h3>No grievance history yet</h3>
              <p>Your submitted grievances will appear here.</p>
            </div>
          )}
        </section>
          </div>

          <aside className="dashboard-aside">
            <section className="daily-notice-card" aria-labelledby="daily-notice-title">
              <div className="daily-notice-heading">
                <div>
                  <span className="daily-notice-eyebrow">CAMPUSCARE</span>
                  <h2 id="daily-notice-title">Recent updates</h2>
                </div>
                <button type="button" onClick={() => setNotificationsOpen(true)}>See all</button>
              </div>
              {studentNotifications.length ? (
                <ul className="daily-notice-list">
                  {studentNotifications.slice(0, 4).map((notification) => (
                    <li key={`notice:${notification.id}`}>
                      <button type="button" className="daily-notice-item" onClick={() => openStudentGrievance(notification)}>
                        <span className="daily-notice-dot" aria-hidden="true" />
                        <span>
                          <strong>{notification.title}</strong>
                          <small>{notification.details}</small>
                          <small className="daily-notice-status">{notification.status}</small>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="daily-notice-empty">
                  <Bell size={20} aria-hidden="true" />
                  <p>{noticeError || 'Updates about your submitted concerns will appear here.'}</p>
                </div>
              )}
              <button type="button" className="notice-submit-button" onClick={openSubmitCase}>
                <FilePlus2 size={16} aria-hidden="true" />
                <span>Submit a concern</span>
              </button>
            </section>
          </aside>
        </div>
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="footer">
        <div className="footer-left">
          <span>© Western Mindanao State University</span>
          <span>•</span>
          <span>Office of Student Affairs &amp; Grievances</span>
        </div>
      </footer>
        </div>
      </div>
      {logoutConfirmationOpen && (
        <LogoutConfirmation
          onCancel={() => setLogoutConfirmationOpen(false)}
          onConfirm={onLogout}
        />
      )}
    </div>
  );
};

export default Dashboard;
