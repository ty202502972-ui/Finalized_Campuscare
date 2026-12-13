import { useState, useMemo, useEffect, useRef } from 'react';
import {
  Radio,
  Inbox,
  Building2,
  BarChart3,
  Users,
  MessageSquare,
  Settings,
  Search,
  Bell,
  Calendar,
  Clock,
  CheckCircle2,
  FileText,
  MoreVertical,
  MessageCircle,
  UserPlus,
  Check,
  LogOut,
  Menu,
  Sparkles,
  Send,
  X,
} from 'lucide-react';
import LogoutConfirmation from './LogoutConfirmation.jsx';
import PortalSkeleton from './PortalSkeleton.jsx';
import StudentPortalPreview from './StudentPortalPreview.jsx';
import CorPreviewModal from './CorPreviewModal.jsx';
import { apiRequest } from './apiClient.js';
import campusCareLogo from './assets/campuscare-logo-transparent.png';
import { compareOpenComplaintsFirst } from './complaintOrdering.js';
import {
  getComplaintProgress,
  getComplaintStepTone,
  PROGRESS_TONE_COLORS,
  PROGRESS_TONE_CLASSES,
} from './complaintProgress.js';
import { getUrgencyLevel } from './urgencyLevels.js';
import useScrollReveal from './useScrollReveal.js';
import './GrievanceQueue.css';
import WebAnalytics from './WebAnalytics.jsx';

const departmentList = [
  'CPPO Facilities & Plant',
  'Academic Affairs & Colleges',
  'UniFAST & Student Aid Unit',
  'Student Conduct & Grievance Desk',
  'CCICT IT Systems & Support',
  'University Registrar Desk',
];

const mapComplaintToCase = (complaint, slaSettings) => {
  const resolved = ['Resolved', 'Closed'].includes(complaint.status);
  const withdrawn = complaint.status === 'Withdrawn';
  const inactive = resolved || withdrawn || complaint.status === 'Rejected';
  const safetyCase = complaint.category === 'Safety and Security';
  const urgency = Number(complaint.urgency) || 1;
  const standardSla = Number(slaSettings.slaHours) || 48;
  const urgentSla = Math.min(standardSla, Number(slaSettings.urgentSlaHours) || 12);
  const interpolatedSla = Math.round(
    standardSla + ((urgentSla - standardSla) * (urgency - 1)) / 3,
  );
  const slaLimit = safetyCase ? Math.min(interpolatedSla, urgentSla) : interpolatedSla;
  const elapsedHours = Math.max(0, (Date.now() - Date.parse(complaint.submittedAt)) / 3600000);
  const overdue = !inactive && elapsedHours >= slaLimit;

  return {
    id: `#${complaint.id}`,
    grievanceId: complaint.id,
    recipientEmail: complaint.submittedBy || '',
    filer: complaint.submittedByName || complaint.submittedBy || 'Student',
    studentId: complaint.studentId || '',
    studentDepartment: complaint.studentDepartment || '',
    studentSubmissionBlocked: Boolean(complaint.studentSubmissionBlocked),
    description: complaint.description || '',
    location: complaint.location || '',
    attachment: complaint.attachment || null,
    avatar: (complaint.submittedByName || complaint.submittedBy || 'S').slice(0, 2).toUpperCase(),
    avatarBg: 'bg-rose-100 text-[#c50337]',
    category: complaint.category,
    urgency,
    urgencyLabel: getUrgencyLevel(urgency).label,
    assignedReviewerId: complaint.assignedReviewerId || '',
    assignedReviewerName: complaint.assignedReviewerName || '',
    reviewerAssigned: Boolean(complaint.reviewerAssigned || complaint.assignedReviewerId),
    slaDeadlineAt: Date.parse(complaint.submittedAt) + (slaLimit * 3600000),
    sla: resolved ? complaint.status : withdrawn ? 'Withdrawn' : complaint.status === 'Rejected' ? 'Rejected' : overdue ? `Overdue by ${Math.floor(elapsedHours - slaLimit)}h` : `Due in ${Math.ceil(slaLimit - elapsedHours)}h`,
    slaStatus: resolved ? 'resolved' : withdrawn ? 'withdrawn' : complaint.status === 'Rejected' ? 'rejected' : overdue ? 'urgent' : 'normal',
    assignedDesk: complaint.department || 'Awaiting assignment',
    status: complaint.status,
    statusColor: complaint.statusClass === 'withdrawn'
      ? 'text-slate-600 bg-slate-100'
      : complaint.statusClass === 'closed'
      ? 'text-emerald-600 bg-emerald-50'
      : complaint.statusClass === 'rejected'
        ? 'text-rose-700 bg-rose-50'
      : complaint.statusClass === 'needs-info'
        ? 'text-violet-700 bg-violet-50'
      : complaint.statusClass === 'progress'
        ? 'text-blue-600 bg-blue-50'
        : 'text-amber-600 bg-amber-50',
    dotColor: complaint.statusClass === 'withdrawn'
      ? 'bg-slate-500'
      : complaint.statusClass === 'closed'
      ? 'bg-emerald-600'
      : complaint.statusClass === 'rejected'
        ? 'bg-rose-600'
      : complaint.statusClass === 'needs-info'
        ? 'bg-violet-600'
      : complaint.statusClass === 'progress'
        ? 'bg-blue-600'
        : 'bg-amber-500',
    submittedAt: complaint.submittedAt,
    type: complaint.title,
  };
};

const isUrgentEscalation = (caseItem) => (
  caseItem.urgency >= 3
  || caseItem.slaStatus === 'urgent'
  || caseItem.status === 'Urgent Review'
);

const compareQueueCases = (left, right) => (
  compareOpenComplaintsFirst(left, right)
  || right.urgency - left.urgency
  || left.slaDeadlineAt - right.slaDeadlineAt
);

const resolveNoticeRecipient = (recipientValue) => {
  const recipient = recipientValue.trim();
  const email = recipient.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0]?.toLowerCase() || '';
  const studentId = recipient.match(/\b\d{4}-?\d{4,5}\b/)?.[0] || '';
  const recipientName = recipient.match(/\(([^)]+)\)/)?.[1]?.trim() || '';

  return { recipientEmail: email, recipientStudentId: studentId, recipientName };
};

const readSeenSidebarIds = (storageKey) => {
  try {
    const storedIds = JSON.parse(window.localStorage.getItem(storageKey) || '[]');
    return new Set(Array.isArray(storedIds) ? storedIds : []);
  } catch {
    return new Set();
  }
};

const saveSeenSidebarIds = (storageKey, existingIds, newIds, updateIds) => {
  const nextIds = new Set(existingIds);
  newIds.forEach((id) => nextIds.add(id));
  updateIds(nextIds);
  try {
    window.localStorage.setItem(storageKey, JSON.stringify([...nextIds]));
  } catch {
    // The current view still clears the badge if browser storage is unavailable.
  }
};

const getCorReviewNotificationId = (student) => (
  `${student.id}:${student.cor_submitted_at || student.cor_document?.submittedAt || ''}`
);

export default function GrievanceQueue({ user = {}, onLogout }) {
  const notificationScope = String(user.id || user.studentId || user.universityEmail || 'admin').toLowerCase();
  const seenGrievancesStorageKey = `campuscare:${notificationScope}:seen-grievances`;
  const seenReviewsStorageKey = `campuscare:${notificationScope}:seen-cor-reviews`;
  const [logoutConfirmationOpen, setLogoutConfirmationOpen] = useState(false);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [activeNav, setActiveNav] = useState('Grievance Queue');
  const [activeTab, setActiveTab] = useState('All Cases');
  const [openMenuId, setOpenMenuId] = useState(null);
  const [selectedCase, setSelectedCase] = useState(null);
  const [viewingStudentId, setViewingStudentId] = useState('');
  const [submissionBlockOverrides, setSubmissionBlockOverrides] = useState({});
  const [submissionBlockPendingId, setSubmissionBlockPendingId] = useState('');
  const [selectedCor, setSelectedCor] = useState(null);
  const [selectedDepartment, setSelectedDepartment] = useState(null);
  const [complaintActivity, setComplaintActivity] = useState({ complaintId: '', activity: [], error: '' });
  const [responseMessage, setResponseMessage] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');
  const [activitySaving, setActivitySaving] = useState(false);
  const [activityError, setActivityError] = useState('');
  const resolutionNoteFieldRef = useRef(null);
  const responseSubmissionRef = useRef(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notificationMsg, setNotificationMsg] = useState(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [readNotificationIds, setReadNotificationIds] = useState(() => new Set());
  const [seenSubmittedGrievanceIds, setSeenSubmittedGrievanceIds] = useState(
    () => readSeenSidebarIds(seenGrievancesStorageKey),
  );
  const [seenCorReviewIds, setSeenCorReviewIds] = useState(
    () => readSeenSidebarIds(seenReviewsStorageKey),
  );
  const notificationPanelRef = useRef(null);

  // Settings State
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [slaHours, setSlaHours] = useState('48');
  const [urgentSlaHours, setUrgentSlaHours] = useState('12');
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState('');
  const [settingsSaveError, setSettingsSaveError] = useState('');
  const [settingsLoadAttempt, setSettingsLoadAttempt] = useState(0);
  const [pendingStudents, setPendingStudents] = useState([]);
  const [verificationLoading, setVerificationLoading] = useState(false);
  const [verificationError, setVerificationError] = useState('');
  const [reviewers, setReviewers] = useState([]);
  const [reviewersLoading, setReviewersLoading] = useState(true);
  const [reviewerSaving, setReviewerSaving] = useState(false);
  const [reviewerError, setReviewerError] = useState('');

  // Direct Notices State
  const [notices, setNotices] = useState([]);
  const [noticeForm, setNoticeForm] = useState({
    recipient: '',
    subject: '',
    type: 'Official Notice',
    message: ''
  });

  const [cases, setCases] = useState([]);
  const [casesLoading, setCasesLoading] = useState(true);
  const [casesError, setCasesError] = useState('');
  useScrollReveal(`${activeNav}:${activeTab}`);
  const [analyticsNow, setAnalyticsNow] = useState(0);
  const adminName = user.fullName || user.universityEmail?.split('@')[0] || 'Administrator';
  const adminInitials = adminName
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  useEffect(() => {
    if (!adminMenuOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setAdminMenuOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [adminMenuOpen]);

  const showNotification = (message, type = 'success') => {
    setNotificationMsg({ message, type });
    setTimeout(() => setNotificationMsg(null), 3000);
  };

  useEffect(() => {
    let active = true;
    const loadSettings = async () => {
      try {
        const result = await apiRequest('/api/settings');
        if (!active) return;
        setIntakeOpen(result.settings.intakeOpen);
        setSlaHours(String(result.settings.slaHours));
        setUrgentSlaHours(String(result.settings.urgentSlaHours));
        setSettingsError('');
      } catch (error) {
        if (active) {
          setSettingsError(error instanceof Error ? error.message : 'Unable to load portal settings.');
          showNotification(`Unable to load settings: ${error.message}`, 'error');
        }
      } finally {
        if (active) setSettingsLoading(false);
      }
    };

    loadSettings();
    return () => {
      active = false;
    };
  }, [settingsLoadAttempt]);

  useEffect(() => {
    let active = true;
    const loadPendingStudents = async () => {
      if (document.hidden) return;
      if (activeNav === 'Verification Reviews') {
        setVerificationLoading(true);
        setVerificationError('');
      }
      try {
        const result = await apiRequest('/api/auth/students/pending');
        if (active) setPendingStudents(result.students);
      } catch (error) {
        if (active && activeNav === 'Verification Reviews') {
          setVerificationError(error instanceof Error ? error.message : 'Unable to load verification reviews.');
        }
      } finally {
        if (active && activeNav === 'Verification Reviews') setVerificationLoading(false);
      }
    };
    loadPendingStudents();
    const intervalId = window.setInterval(loadPendingStudents, 30000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [activeNav]);

  useEffect(() => {
    let active = true;
    const loadCases = async () => {
      if (document.hidden) return;
      try {
        const result = await apiRequest('/api/complaints');
        if (active) {
          const mappedCases = result.complaints.map((complaint) => (
            mapComplaintToCase(complaint, { slaHours, urgentSlaHours })
          ));
          setCases(mappedCases);
          setSelectedCase((current) => {
            if (!current) return null;
            const refreshed = mappedCases.find((caseItem) => caseItem.id === current.id);
            if (!refreshed) return current;
            // List payloads omit attachment data; keep any fetched data.
            const attachment = refreshed.attachment?.data || current.attachment?.data
              ? current.attachment?.data ? current.attachment : refreshed.attachment
              : refreshed.attachment;
            return { ...refreshed, attachment };
          });
          setAnalyticsNow(Date.now());
          setCasesError('');
        }
      } catch (error) {
        if (active) {
          setCasesError(error instanceof Error ? error.message : 'Unable to load complaints.');
        }
      } finally {
        if (active) setCasesLoading(false);
      }
    };

    loadCases();
    const intervalId = window.setInterval(loadCases, 15000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [slaHours, urgentSlaHours]);

  useEffect(() => {
    let active = true;
    const loadReviewers = async () => {
      try {
        const result = await apiRequest('/api/complaints/reviewers');
        if (active) setReviewers(result.reviewers);
      } catch (error) {
        if (active) setReviewerError(error instanceof Error ? error.message : 'Unable to load administrators.');
      } finally {
        if (active) setReviewersLoading(false);
      }
    };
    loadReviewers();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadNotices = async () => {
      if (document.hidden) return;
      try {
        const result = await apiRequest('/api/notices');
        if (active) setNotices(result.notices);
      } catch (error) {
        if (active) showNotification(`Unable to load notices: ${error.message}`, 'error');
      }
    };

    loadNotices();
    const intervalId = window.setInterval(loadNotices, 15000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  const adminNotifications = useMemo(
    () => cases
      .filter((caseItem) => !['Resolved', 'Rejected', 'Withdrawn', 'Closed'].includes(caseItem.status))
      .slice(0, 5)
      .map((caseItem) => ({
        id: caseItem.id,
        caseId: caseItem.id,
        title: caseItem.slaStatus === 'urgent' ? 'Urgent grievance needs review' : 'Grievance awaiting review',
        details: `${caseItem.id} · ${caseItem.category}`,
        status: caseItem.status,
        urgent: caseItem.slaStatus === 'urgent',
      })),
    [cases],
  );
  const studentFilers = useMemo(() => {
    const filers = new Map();
    cases.forEach((caseItem) => {
      const key = caseItem.recipientEmail || caseItem.studentId;
      if (!key) return;

      const existing = filers.get(key);
      if (existing) {
        existing.casesCount += 1;
        return;
      }

      filers.set(key, {
        name: caseItem.filer,
        id: caseItem.studentId,
        email: caseItem.recipientEmail,
        college: caseItem.studentDepartment || 'Not provided',
        casesCount: 1,
        submissionBlocked: Boolean(caseItem.studentSubmissionBlocked),
      });
    });
    return [...filers.values()];
  }, [cases]);
  const unreadNotificationCount = adminNotifications.filter(
    (item) => !readNotificationIds.has(item.id),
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

  useEffect(() => {
    if (!selectedCase && !selectedDepartment) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setSelectedCase(null);
        setSelectedDepartment(null);
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [selectedCase, selectedDepartment]);

  const selectedComplaintId = selectedCase?.grievanceId;
  useEffect(() => {
    if (!selectedComplaintId) return undefined;
    let active = true;
    apiRequest(
      `/api/complaints/${encodeURIComponent(selectedComplaintId)}/activity`,
    )
      .then((result) => {
        if (active) {
          setComplaintActivity({
            complaintId: selectedComplaintId,
            activity: result.activity,
            error: '',
          });
        }
      })
      .catch((error) => {
        if (active) {
          setComplaintActivity({
            complaintId: selectedComplaintId,
            activity: [],
            error: error instanceof Error ? error.message : 'Unable to load complaint activity.',
          });
        }
      });

    return () => {
      active = false;
    };
  }, [selectedComplaintId]);

  const openNotificationCase = (notification) => {
    setReadNotificationIds((previousIds) => new Set(previousIds).add(notification.id));
    setSearchQuery(notification.caseId);
    setActiveNav('Grievance Queue');
    setNotificationsOpen(false);
  };

  const handleToggleSubmissionBlock = async (student) => {
    const currentlyBlocked = submissionBlockOverrides[student.id] ?? student.submissionBlocked;
    setSubmissionBlockPendingId(student.id);
    try {
      const result = await apiRequest(
        `/api/auth/students/${encodeURIComponent(student.id)}/submission-blocked`,
        { method: 'PATCH', body: JSON.stringify({ isSubmissionBlocked: !currentlyBlocked }) },
      );
      setSubmissionBlockOverrides((previous) => ({
        ...previous,
        [student.id]: result.student.is_submission_blocked,
      }));
      showNotification(result.student.is_submission_blocked
        ? `New submissions blocked for ${student.name}.`
        : `New submissions allowed for ${student.name}.`);
    } catch (error) {
      showNotification(`Unable to update submission access: ${error.message}`, 'error');
    } finally {
      setSubmissionBlockPendingId('');
    }
  };

  const openCaseDetails = (caseItem) => {
    setSelectedCase(caseItem);
    setReviewerError('');
    setResponseMessage('');
    setResolutionNote('');
    setActivityError('');
    // List payloads omit attachment data; fetch the full complaint on demand.
    if (caseItem.attachment?.name && !caseItem.attachment?.data) {
      apiRequest(`/api/complaints/${encodeURIComponent(caseItem.grievanceId)}`)
        .then((result) => {
          const attachment = result.complaint?.attachment;
          if (!attachment?.data) return;
          setSelectedCase((current) => (
            current?.id === caseItem.id ? { ...current, attachment } : current
          ));
          setCases((previous) => previous.map((item) => (
            item.id === caseItem.id ? { ...item, attachment } : item
          )));
        })
        .catch(() => { /* leave metadata-only attachment; admin can retry by reopening */ });
    }
  };

  const handleViewAnalyticsComplaint = (ticket) => {
    const caseItem = cases.find((item) => (
      item.grievanceId === ticket
      || item.id === ticket
      || item.id.slice(1) === ticket
    ));
    if (!caseItem) {
      showNotification('This complaint is not available in the admin queue.', 'error');
      return;
    }

    setActiveNav('Grievance Queue');
    openCaseDetails(caseItem);
  };

  const submittedGrievanceCount = cases.filter((item) => (
    item.status === 'Submitted' && !seenSubmittedGrievanceIds.has(String(item.grievanceId))
  )).length;
  const pendingVerificationCount = pendingStudents.filter((student) => (
    student.cor_status === 'pending' && !seenCorReviewIds.has(getCorReviewNotificationId(student))
  )).length;
  const navItems = [
    { label: 'Live Grievances', icon: Radio },
    { label: 'Grievance Queue', icon: Inbox, badgeCount: submittedGrievanceCount },
    { label: 'Departments', icon: Building2 },
    { label: 'Web Analytics', icon: BarChart3 },
    { label: 'Student Filers', icon: Users },
    { label: 'Verification Reviews', icon: CheckCircle2, badgeCount: pendingVerificationCount },
    { label: 'Direct Notices', icon: MessageSquare },
    { label: 'Settings', icon: Settings }
  ];

  const handleUpdateComplaintStatus = async (caseId, status, note = '') => {
    const caseItem = cases.find((item) => item.id === caseId);
    if (!caseItem || caseItem.status === status) {
      setOpenMenuId(null);
      return;
    }

    let complaintToUpdate = caseItem;
    if (status === 'In Progress' && !caseItem.assignedReviewerId) {
      complaintToUpdate = await handleAssignReviewer(caseItem, user.studentId);
      if (!complaintToUpdate) {
        setOpenMenuId(null);
        return;
      }
    }

    let updatedComplaint;
    try {
      const result = await apiRequest(
        `/api/complaints/${encodeURIComponent(complaintToUpdate.grievanceId)}/status`,
        { method: 'PATCH', body: JSON.stringify({ status, statusNote: note }) },
      );
      updatedComplaint = mapComplaintToCase(result.complaint, { slaHours, urgentSlaHours });
    } catch (error) {
      showNotification(`Unable to update ${caseId}: ${error.message}`, 'error');
      setOpenMenuId(null);
      return;
    }

    setCases((prev) => prev.map((item) => (
      item.id === caseId
        ? updatedComplaint
        : item
    )));
    if (selectedCase?.id === caseId) {
      setSelectedCase(updatedComplaint);
    }
    setOpenMenuId(null);
    setResolutionNote('');
    if (['Resolved', 'Rejected', 'Closed', 'Withdrawn'].includes(status)) {
      setResponseMessage('');
    }
    showNotification(`Case ${caseId} marked ${status}.`);
    try {
      const activityResult = await apiRequest(
        `/api/complaints/${encodeURIComponent(caseItem.grievanceId)}/activity`,
      );
      setComplaintActivity({
        complaintId: caseItem.grievanceId,
        activity: activityResult.activity,
        error: '',
      });
    } catch (error) {
      setComplaintActivity({
        complaintId: caseItem.grievanceId,
        activity: [],
        error: error instanceof Error ? error.message : 'Unable to load complaint activity.',
      });
    }
  };

  const handleAssignReviewer = async (caseItem, reviewerId) => {
    if (!caseItem || !reviewerId) {
      const message = 'Choose an administrator before assigning this complaint.';
      setReviewerError(message);
      showNotification(message, 'error');
      return null;
    }

    setReviewerSaving(true);
    setReviewerError('');
    try {
      const result = await apiRequest(
        `/api/complaints/${encodeURIComponent(caseItem.grievanceId)}/reviewer`,
        { method: 'PATCH', body: JSON.stringify({ reviewerId }) },
      );
      const updatedComplaint = mapComplaintToCase(result.complaint, { slaHours, urgentSlaHours });
      setCases((previous) => previous.map((item) => (
        item.id === caseItem.id ? updatedComplaint : item
      )));
      setSelectedCase((current) => (
        current?.id === caseItem.id ? updatedComplaint : current
      ));
      showNotification(
        updatedComplaint.assignedReviewerId === user.studentId
          ? 'You are now reviewing this complaint.'
          : `Review assigned to ${updatedComplaint.assignedReviewerName}.`,
      );
      try {
        const activityResult = await apiRequest(
          `/api/complaints/${encodeURIComponent(caseItem.grievanceId)}/activity`,
        );
        setComplaintActivity({
          complaintId: caseItem.grievanceId,
          activity: activityResult.activity,
          error: '',
        });
      } catch (error) {
        setComplaintActivity({
          complaintId: caseItem.grievanceId,
          activity: [],
          error: error instanceof Error ? error.message : 'Unable to load complaint activity.',
        });
      }
      return updatedComplaint;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to assign this reviewer.';
      setReviewerError(message);
      showNotification(message, 'error');
      return null;
    } finally {
      setReviewerSaving(false);
    }
  };

  const handleResolveCase = (caseId) => {
    const caseItem = cases.find((item) => item.id === caseId);
    if (caseItem) openCaseDetails(caseItem);
    setOpenMenuId(null);
  };

  const showResolutionNote = () => {
    resolutionNoteFieldRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    resolutionNoteFieldRef.current?.focus();
  };

  const handleSendComplaintResponse = async () => {
    if (!selectedCase || !responseMessage.trim() || responseSubmissionRef.current) return;

    responseSubmissionRef.current = true;
    setActivitySaving(true);
    setActivityError('');
    try {
      const result = await apiRequest(
        `/api/complaints/${encodeURIComponent(selectedCase.grievanceId)}/responses`,
        {
          method: 'POST',
          body: JSON.stringify({ message: responseMessage }),
        },
      );
      setComplaintActivity((previous) => ({
        complaintId: selectedCase.grievanceId,
        activity: previous.complaintId === selectedCase.grievanceId
          ? [...previous.activity, result.activity]
          : [result.activity],
        error: '',
      }));
      setResponseMessage('');
      showNotification('Response added to the complaint activity log.');
    } catch (error) {
      setActivityError(error instanceof Error ? error.message : 'Unable to save complaint response.');
    } finally {
      responseSubmissionRef.current = false;
      setActivitySaving(false);
    }
  };

  const handleOpenDepartmentCases = (departmentName) => {
    const departmentCases = cases.filter((caseItem) => caseItem.assignedDesk === departmentName);
    if (departmentCases.length === 1) {
      openCaseDetails(departmentCases[0]);
      return;
    }

    setSelectedDepartment(departmentName);
  };

  const reviewStudentCor = async (studentId, status) => {
    try {
      await apiRequest(`/api/auth/students/${encodeURIComponent(studentId)}/cor`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setPendingStudents((previous) =>
        previous.map((student) =>
          student.id === studentId ? { ...student, cor_status: status } : student,
        ),
      );
      showNotification(`COR ${status}.`);
    } catch (error) {
      showNotification(
        error instanceof Error ? error.message : 'Unable to review the COR.',
        'error',
      );
    }
  };

  const handleSaveSettings = async () => {
    const standardHours = Number(slaHours);
    const urgentHours = Number(urgentSlaHours);
    if (
      !Number.isInteger(standardHours)
      || standardHours < 1
      || standardHours > 720
      || !Number.isInteger(urgentHours)
      || urgentHours < 1
      || urgentHours > 720
    ) {
      showNotification('SLA windows must be whole numbers from 1 to 720 hours.', 'error');
      return;
    }

    setSettingsSaving(true);
    setSettingsSaveError('');
    try {
      const result = await apiRequest('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          intakeOpen,
          slaHours: standardHours,
          urgentSlaHours: urgentHours,
        }),
      });
      setIntakeOpen(result.settings.intakeOpen);
      setSlaHours(String(result.settings.slaHours));
      setUrgentSlaHours(String(result.settings.urgentSlaHours));
      setSettingsError('');
      showNotification('Portal settings saved to the database.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      setSettingsSaveError(message);
      showNotification(`Unable to save settings: ${message}`, 'error');
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleReassignCase = async (caseId) => {
    const caseItem = cases.find((item) => item.id === caseId);
    if (!caseItem) return;

    const departments = departmentList;
    const currentIndex = departments.indexOf(caseItem.assignedDesk);
    const nextDepartment = departments[(currentIndex + 1) % departments.length];
    try {
      const result = await apiRequest(
        `/api/complaints/${encodeURIComponent(caseItem.grievanceId)}/department`,
        { method: 'PATCH', body: JSON.stringify({ department: nextDepartment }) },
      );
      const updatedComplaint = mapComplaintToCase(result.complaint, { slaHours, urgentSlaHours });
      setCases((previousCases) => previousCases.map((item) => (
        item.id === caseId ? updatedComplaint : item
      )));
    } catch (error) {
      showNotification(`Unable to reassign ${caseId}: ${error.message}`, 'error');
      setOpenMenuId(null);
      return;
    }

    setOpenMenuId(null);
    showNotification(`Case ${caseId} assigned to ${nextDepartment}.`);
  };

  const handleMessageFiler = (caseItem) => {
    setOpenMenuId(null);
    setNoticeForm((prev) => ({
      ...prev,
      recipient: caseItem.studentId
        ? `${caseItem.studentId} (${caseItem.filer})`
        : caseItem.recipientEmail || caseItem.filer,
      subject: `Regarding your grievance ${caseItem.id} [${caseItem.type}]`
    }));
    setActiveNav('Direct Notices');
    showNotification(`Opened official notice composer for ${caseItem.filer}.`);
  };

  const handleSendNotice = async (e) => {
    e.preventDefault();
    if (!noticeForm.recipient.trim() || !noticeForm.message.trim()) {
      showNotification('Please provide a recipient and notice message body.', 'error');
      return;
    }

    try {
      const recipient = resolveNoticeRecipient(noticeForm.recipient);
      const result = await apiRequest('/api/notices', {
        method: 'POST',
        body: JSON.stringify({
          ...recipient,
          subject: noticeForm.subject.trim() || 'Official Portal Notice',
          message: noticeForm.message.trim(),
          type: noticeForm.type,
        }),
      });
      setNotices((previousNotices) => [result.notice, ...previousNotices]);
    } catch (error) {
      showNotification(`Unable to send notice: ${error instanceof Error ? error.message : 'Please try again.'}`, 'error');
      return;
    }
    setNoticeForm({ recipient: '', subject: '', type: 'Official Notice', message: '' });
    showNotification('Official notice sent and added to the student notification inbox.');
  };

  // Filtered cases for Queue
  const filteredCases = useMemo(() => {
    return cases.filter((item) => {
      const matchesSearch =
        !searchQuery ||
        item.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.filer.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.type.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.assignedDesk.toLowerCase().includes(searchQuery.toLowerCase()) ||
        String(item.urgency).includes(searchQuery) ||
        item.urgencyLabel.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchesSearch) return false;

      if (activeTab === 'Submitted') return item.status === 'Submitted';
      if (activeTab === 'Under Review') return item.status === 'Under Review';
      if (activeTab === 'Need More Information') return item.status === 'Need More Information';
      if (activeTab === 'In Progress') return item.status === 'In Progress';
      if (activeTab === 'Urgent Escalations') return isUrgentEscalation(item);
      if (activeTab === 'Resolved') return item.status === 'Resolved';
      if (activeTab === 'Rejected') return item.status === 'Rejected';
      if (activeTab === 'Closed') return item.status === 'Closed';
      return true;
    }).sort(compareQueueCases);
  }, [cases, searchQuery, activeTab]);

  const tabs = [
    { label: 'All Cases', count: cases.length },
    { label: 'Submitted', count: cases.filter((c) => c.status === 'Submitted').length },
    { label: 'Under Review', count: cases.filter((c) => c.status === 'Under Review').length },
    { label: 'Need More Information', count: cases.filter((c) => c.status === 'Need More Information').length },
    { label: 'In Progress', count: cases.filter((c) => c.status === 'In Progress').length },
    { label: 'Urgent Escalations', count: cases.filter(isUrgentEscalation).length },
    { label: 'Resolved', count: cases.filter((c) => c.status === 'Resolved').length },
    { label: 'Rejected', count: cases.filter((c) => c.status === 'Rejected').length },
    { label: 'Closed', count: cases.filter((c) => c.status === 'Closed').length }
  ];

  const departmentStats = useMemo(() => {
    const stats = new Map();
    cases.forEach((caseItem) => {
      const current = stats.get(caseItem.assignedDesk) || { name: caseItem.assignedDesk, active: 0, resolved: 0 };
      if (['Resolved', 'Closed'].includes(caseItem.status)) current.resolved += 1;
      else if (!['Rejected', 'Withdrawn'].includes(caseItem.status)) current.active += 1;
      stats.set(caseItem.assignedDesk, current);
    });
    return [...stats.values()].sort((left, right) => left.name.localeCompare(right.name));
  }, [cases]);
  const startOfToday = new Date(analyticsNow);
  startOfToday.setHours(0, 0, 0, 0);
  const incomingTodayCount = cases.filter((caseItem) => (
    Date.parse(caseItem.submittedAt) >= startOfToday.getTime()
  )).length;
  const selectedCaseIndex = selectedCase
    ? cases.findIndex((caseItem) => caseItem.id === selectedCase.id)
    : -1;
  const selectedCaseSubmittedAt = selectedCase ? new Date(selectedCase.submittedAt) : null;
  const selectedCaseAllowsResponse = selectedCase
    && !['Resolved', 'Rejected', 'Withdrawn', 'Closed'].includes(selectedCase.status);
  const selectedCaseProgress = getComplaintProgress(selectedCase?.status);
  const selectedCaseProgressIndex = selectedCaseProgress.progressIndex;
  const selectedCaseTimeline = selectedCaseProgress.steps;
  const selectedCaseActiveTone = PROGRESS_TONE_CLASSES[selectedCaseProgress.tone];
  const getProgressStepClasses = (step, index) => {
    if (index > selectedCaseProgressIndex) return 'h-2 bg-slate-200';
    const toneClasses = PROGRESS_TONE_CLASSES[getComplaintStepTone(step)];
    return `${index === selectedCaseProgressIndex ? 'h-3' : 'h-2.5'} ${toneClasses.bar} ${
      index === selectedCaseProgressIndex ? `ring-2 ring-offset-2 ${toneClasses.ring}` : ''
    }`;
  };

  return (
    <div className="admin-dashboard app-viewport-shell flex bg-slate-100 text-slate-700 p-2 sm:p-4">
      {/* Container Card */}
      <div className="flex flex-1 bg-white rounded-2xl shadow-xl overflow-hidden border border-slate-100">
        
        {/* Sidebar */}
        <aside className={`admin-sidebar w-64 m-4 mr-0 rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between hidden md:flex shrink-0 text-slate-900${sidebarCollapsed ? ' admin-sidebar--collapsed' : ''}${adminMenuOpen ? ' mobile-open' : ''}`}>
          <div>
            {/* Logo */}
            <div className="admin-sidebar__brand">
              <div className="admin-sidebar__brand-lockup">
                <div className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                  <img src={campusCareLogo} alt="" aria-hidden="true" className="h-full w-full object-contain" />
                </div>
                <div className="admin-sidebar__wordmark">
                  <h1 className="font-bold text-slate-900 text-sm tracking-tight leading-tight">CampusCare</h1>
                  <p className="text-[10px] font-bold text-slate-500 tracking-wider uppercase">ADMIN PORTAL</p>
                </div>
              </div>
              <button
                type="button"
                className="admin-sidebar-toggle"
                aria-label={sidebarCollapsed ? 'Expand admin sidebar' : 'Collapse admin sidebar'}
                aria-expanded={!sidebarCollapsed}
                aria-controls="admin-sidebar-navigation"
                title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                onClick={() => setSidebarCollapsed((isCollapsed) => !isCollapsed)}
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Navigation Menu */}
            <nav id="admin-sidebar-navigation" className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeNav === item.label;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      if (item.label === 'Grievance Queue') {
                        saveSeenSidebarIds(
                          seenGrievancesStorageKey,
                          seenSubmittedGrievanceIds,
                          cases.filter((caseItem) => caseItem.status === 'Submitted')
                            .map((caseItem) => String(caseItem.grievanceId)),
                          setSeenSubmittedGrievanceIds,
                        );
                      }
                      if (item.label === 'Verification Reviews') {
                        saveSeenSidebarIds(
                          seenReviewsStorageKey,
                          seenCorReviewIds,
                          pendingStudents.filter((student) => student.cor_status === 'pending')
                            .map(getCorReviewNotificationId),
                          setSeenCorReviewIds,
                        );
                      }
                      setActiveNav(item.label);
                      setAdminMenuOpen(false);
                    }}
                    className={`relative w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-[color,background-color,border-color,box-shadow] cursor-pointer ${
                      isActive
                        ? 'bg-slate-100 text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-slate-900' : 'text-slate-500'}`} />
                    <span className="admin-sidebar__nav-label">{item.label}</span>
                    {item.badgeCount > 0 && (
                      <span
                        className="admin-sidebar__badge"
                        aria-label={`${item.badgeCount} ${item.label === 'Grievance Queue' ? 'new grievances' : 'pending verification reviews'}`}
                        title={`${item.badgeCount} ${item.label === 'Grievance Queue' ? 'new grievances' : 'pending verification reviews'}`}
                      >
                        {item.badgeCount > 99 ? '99+' : item.badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setLogoutConfirmationOpen(true)}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
              title="Log out of Admin Portal"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="admin-sidebar__nav-label">Log out</span>
            </button>
          </div>
        </aside>
        {adminMenuOpen && (
          <button
            type="button"
            className="admin-menu-backdrop"
            aria-label="Close admin navigation"
            onClick={() => setAdminMenuOpen(false)}
          />
        )}

        {/* Main Content Area */}
        <main className="flex-1 flex flex-col overflow-y-auto">
          
          {/* Top Bar Header */}
          <header className="sticky top-0 z-20 flex flex-col gap-3 bg-slate-50/95 px-4 py-4 sm:px-6 lg:px-8">
            <div className="flex min-h-14 items-center justify-between gap-3 rounded-full border border-slate-200/80 bg-white/95 px-4 py-2.5 shadow-sm backdrop-blur-md sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  className="admin-menu-toggle md:hidden"
                  aria-label={adminMenuOpen ? 'Close admin navigation' : 'Open admin navigation'}
                  aria-expanded={adminMenuOpen}
                  aria-controls="admin-sidebar-navigation"
                  onClick={() => setAdminMenuOpen((isOpen) => !isOpen)}
                >
                  {adminMenuOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
                </button>
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-rose-200 bg-rose-50 text-[#c50337]">
                  <img src={campusCareLogo} alt="" aria-hidden="true" className="h-full w-full rounded-full object-contain" />
                </span>
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-sm font-bold tracking-tight text-slate-900">CampusCare</span>
                  <span className="hidden rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[9px] font-semibold text-slate-500 sm:inline">ADMIN</span>
                  {user.role === 'superadmin' && (
                    <button
                      type="button"
                      onClick={() => { window.location.hash = '#superadmin'; }}
                      className="rounded-lg border border-[#c50337] bg-[#c50337] px-3 py-2 text-xs font-semibold text-white hover:bg-[#02060e]"
                    >
                      Superadmin console
                    </button>
                  )}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                <span className="hidden sm:grid h-8 w-8 place-items-center rounded-full border-2 border-[#c50337] bg-rose-50 text-[10px] font-extrabold text-[#c50337]" aria-label={adminName}>
                  {adminInitials || 'AD'}
                </span>
              <div className="relative" ref={notificationPanelRef}>
                <button
                  type="button"
                  className="relative grid h-9 w-9 place-items-center rounded-full bg-slate-50 text-slate-600 transition-colors hover:bg-rose-50 hover:text-[#c50337] cursor-pointer"
                  aria-label={`Notifications${unreadNotificationCount ? `, ${unreadNotificationCount} unread` : ''}`}
                  aria-haspopup="dialog"
                  aria-expanded={notificationsOpen}
                  aria-controls="admin-notification-panel"
                  onClick={() => setNotificationsOpen((isOpen) => !isOpen)}
                >
                  <Bell className="h-4 w-4" />
                  {unreadNotificationCount > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#c50337] px-1 text-[9px] font-bold text-white">
                      {unreadNotificationCount}
                    </span>
                  )}
                </button>

                {notificationsOpen && (
                  <section
                    id="admin-notification-panel"
                    role="dialog"
                    aria-label="Admin notifications"
                    className="absolute right-0 top-full z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                      <div>
                        <h2 className="text-sm font-bold text-slate-800">Notifications</h2>
                        <p className="text-[10px] text-slate-500">
                          {unreadNotificationCount ? `${unreadNotificationCount} unread` : 'All caught up'}
                        </p>
                      </div>
                      {unreadNotificationCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setReadNotificationIds(new Set(adminNotifications.map((item) => item.id)))}
                          className="text-[10px] font-semibold text-[#c50337] hover:underline"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>

                    {adminNotifications.length ? (
                      <ul className="max-h-80 overflow-y-auto">
                        {adminNotifications.map((item) => {
                          const isUnread = !readNotificationIds.has(item.id);
                          return (
                            <li key={item.id}>
                              <button
                                type="button"
                                onClick={() => openNotificationCase(item)}
                                className={`flex w-full items-start gap-3 border-b border-slate-100 px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-slate-50 ${
                                  isUnread ? 'bg-rose-50/40' : 'bg-white'
                                }`}
                              >
                                <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${item.urgent ? 'bg-rose-500' : isUnread ? 'bg-[#c50337]' : 'bg-slate-300'}`} />
                                <span className="min-w-0 flex-1">
                                  <span className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-semibold text-slate-800">{item.title}</span>
                                    {isUnread && <span className="shrink-0 text-[9px] font-semibold text-[#c50337]">NEW</span>}
                                  </span>
                                  <span className="mt-0.5 block truncate text-[10px] text-slate-500">{item.details}</span>
                                  <span className="mt-1 block text-[10px] text-slate-400">{item.status} · Open queue</span>
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="px-4 py-8 text-center text-xs text-slate-500">No open grievance notifications.</p>
                    )}
                  </section>
                )}
              </div>

            </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="truncate text-sm font-bold text-slate-800">{activeNav}</h2>
              <div className="flex min-w-0 items-center gap-3">
                <div className="relative min-w-0 flex-1 sm:w-72 sm:flex-none">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search ticket #, filer, desk..."
                    className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200/80 rounded-full pl-9 pr-3.5 py-2 text-[11px] focus:outline-none focus:ring-2 focus:ring-[#c50337]/20 transition-[border-color,box-shadow,background-color] placeholder:text-slate-400"
                  />
                </div>
              </div>
            </div>
          </header>

          {/* Mobile Navigation Tabs (when sidebar hidden) */}
          <div className="flex md:hidden items-center gap-2 overflow-x-auto p-3 border-b border-slate-100 bg-slate-50">
            {navItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => setActiveNav(item.label)}
                className={`px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                  activeNav === item.label
                    ? 'bg-[#c50337] text-white font-semibold'
                    : 'bg-white text-slate-600 border border-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Toast Notification Banner */}
          {notificationMsg && (
            <div
              role={notificationMsg.type === 'error' ? 'alert' : 'status'}
              className={`mx-6 sm:mx-8 mt-4 p-3 rounded-xl text-xs font-medium flex items-center gap-2 shadow-xs animate-in fade-in duration-200 ${
                notificationMsg.type === 'error'
                  ? 'bg-rose-50 border border-rose-200 text-rose-800'
                  : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              }`}
            >
              <Sparkles className={`w-4 h-4 shrink-0 ${notificationMsg.type === 'error' ? 'text-rose-600' : 'text-emerald-600'}`} />
              <span>{notificationMsg.message}</span>
            </div>
          )}

          {/* ACTIVE CONTENT VIEW SWITCHER */}
          <div className="p-6 sm:p-8 flex-1">
            
            {/* 1. GRIEVANCE QUEUE */}
            {activeNav === 'Grievance Queue' && (
              <section className="overflow-hidden rounded-[30px] border border-slate-200 bg-white shadow-[0_18px_45px_rgba(15,23,42,0.08)]">
                <div className="border-b border-rose-100 bg-gradient-to-r from-[#fff5f7] via-white to-[#fffaf7] p-5 sm:p-7">
                  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                    <div>
                      <div className="mb-2 flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-1 text-[9px] font-bold uppercase tracking-[0.18em] text-[#c50337]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#c50337]" />
                          Live queue
                        </span>
                      </div>
                      <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">Grievance Queue</h2>
                      <p className="mt-1 text-xs text-slate-500">Manage, review, and dispatch incoming student grievance cases.</p>
                    </div>

                    <div className="flex items-center gap-3 self-start rounded-2xl border border-slate-200 bg-white/80 px-3 py-2 text-xs text-slate-600 shadow-sm xl:self-auto">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                        <Calendar className="w-3.5 h-3.5" />
                      </span>
                      <div className="leading-tight">
                        <div className="font-semibold text-slate-700">AY 2025-2026</div>
                        <div className="text-[9px] font-bold uppercase tracking-[0.18em] text-slate-400">Term 1</div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Filter Tabs */}
                <div className="flex items-center gap-4 overflow-x-auto border-b border-slate-200 bg-white px-5 pt-4 sm:gap-6 sm:px-7">
                  {tabs.map((tab) => {
                    const isActive = activeTab === tab.label;
                    return (
                      <button
                        key={tab.label}
                        type="button"
                        onClick={() => setActiveTab(tab.label)}
                        className={`pb-3 text-xs sm:text-sm font-medium transition-[color,border-color] relative whitespace-nowrap cursor-pointer ${
                          isActive ? 'text-[#c50337] font-bold' : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        <span>{tab.label}</span> {typeof tab.count === 'number' && (
                          <span className={`text-xs ml-1 px-1.5 py-0.5 rounded-full ${isActive ? 'bg-rose-100 text-[#c50337]' : 'bg-slate-100 text-slate-500'}`}>
                            {tab.count}
                          </span>
                        )}
                        {isActive && (
                          <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#c50337] rounded-full" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Queue Table */}
                <div className="mx-3 mb-3 mt-4 overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-sm sm:mx-5 sm:mb-5" data-scroll-reveal>
                  <div className="flex flex-col gap-4 border-b border-slate-200 bg-gradient-to-r from-[#fff7f9] via-white to-white p-4 sm:p-5">
                    <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                      <div className="flex w-full max-w-md items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
                        <Search className="h-4 w-4 text-slate-400" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(event) => setSearchQuery(event.target.value)}
                          placeholder="Search student, ID, category…"
                          className="w-full border-0 bg-transparent text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#c50337]">
                          {cases.filter((caseItem) => !['Resolved', 'Rejected', 'Withdrawn', 'Closed'].includes(caseItem.status)).length} active
                        </span>
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
                          {cases.filter((caseItem) => caseItem.slaStatus === 'urgent').length} urgent SLA
                        </span>
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700">
                          {cases.filter((caseItem) => ['Resolved', 'Closed'].includes(caseItem.status)).length} resolved / closed
                        </span>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                      <div className="rounded-2xl border border-slate-200 bg-white p-3" data-scroll-reveal data-interactive-card>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Open cases</p>
                        <p className="mt-2 text-2xl font-extrabold text-slate-900">{cases.filter((caseItem) => !['Resolved', 'Rejected', 'Withdrawn', 'Closed'].includes(caseItem.status)).length}</p>
                      </div>
                      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3" data-scroll-reveal data-interactive-card>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-600">Awaiting review</p>
                        <p className="mt-2 text-2xl font-extrabold text-amber-700">{cases.filter((caseItem) => caseItem.status === 'Under Review').length}</p>
                      </div>
                      <div className="rounded-2xl border border-blue-200 bg-blue-50 p-3" data-scroll-reveal data-interactive-card>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-blue-600">In progress</p>
                        <p className="mt-2 text-2xl font-extrabold text-blue-700">{cases.filter((caseItem) => caseItem.status === 'In Progress').length}</p>
                      </div>
                      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3" data-scroll-reveal data-interactive-card>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-600">Resolved</p>
                        <p className="mt-2 text-2xl font-extrabold text-emerald-700">{cases.filter((caseItem) => caseItem.status === 'Resolved').length}</p>
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[1020px] border-separate border-spacing-y-2 p-3 text-left text-xs">
                      <thead>
                        <tr className="text-slate-400 font-semibold uppercase tracking-[0.14em] text-[10px]">
                          <th className="px-3 py-2">Id</th>
                          <th className="px-3 py-2">Filer Info</th>
                          <th className="px-3 py-2">Category</th>
                          <th className="px-3 py-2">Urgency</th>
                          <th className="px-3 py-2">SLA Time Remaining</th>
                          <th className="px-3 py-2">Assigned Desk</th>
                          <th className="px-3 py-2">Reviewer</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2">Type</th>
                          <th className="px-3 py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {casesLoading ? (
                          <tr>
                            <td colSpan="10" className="p-2">
                              <PortalSkeleton variant="table" label="Loading the grievance queue" />
                            </td>
                          </tr>
                        ) : filteredCases.length === 0 ? (
                          <tr>
                            <td colSpan="10" className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-12 text-center text-slate-400">
                              {casesLoading
                                ? 'Loading complaints…'
                                : casesError || 'No complaints found. Submitted complaints will appear here.'}
                            </td>
                          </tr>
                        ) : (
                          filteredCases.map((item) => (
                            <tr
                              key={item.id}
                              tabIndex={0}
                              aria-label={`View complaint ${item.id}: ${item.type}`}
                              onClick={(event) => {
                                if (event.target.closest('button, a, input, select, textarea')) return;
                                openCaseDetails(item);
                              }}
                              onKeyDown={(event) => {
                                if (
                                  event.target === event.currentTarget
                                  && (event.key === 'Enter' || event.key === ' ')
                                ) {
                                  event.preventDefault();
                                  openCaseDetails(item);
                                }
                              }}
                              className={`group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#c50337] focus-visible:ring-offset-2 transition-[transform,box-shadow,border-color] rounded-2xl border ${
                                item.slaStatus === 'urgent'
                                  ? 'border-rose-200 bg-gradient-to-r from-rose-50/90 to-white shadow-sm'
                                  : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm'
                              }`}
                            >
                              <td className="rounded-l-2xl px-3 py-3 font-bold text-slate-800 font-mono text-xs">{item.id}</td>
                              <td className="px-3 py-3">
                                <div className="flex items-center gap-2.5">
                                  <div className={`flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-bold shrink-0 ${item.avatarBg}`}>
                                    {item.avatar}
                                  </div>
                                  <div>
                                    <span className="block text-sm font-semibold text-slate-700 leading-tight">{item.filer}</span>
                                    <span className="text-[10px] text-slate-400">{item.studentId}</span>
                                  </div>
                                </div>
                              </td>
                              <td className="px-3 py-3 text-slate-600 font-semibold">{item.category}</td>
                              <td className="px-3 py-3">
                                <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold ${
                                  item.urgency >= 4
                                    ? 'bg-rose-100 text-rose-800'
                                    : item.urgency === 3
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-slate-100 text-slate-700'
                                }`}>
                                  {item.urgency} · {item.urgencyLabel}
                                </span>
                              </td>
                              <td className="px-3 py-3">
                                <div className="flex items-center gap-1.5 font-medium">
                                  {item.slaStatus === 'resolved' ? (
                                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                                  ) : (
                                    <Clock className={`w-4 h-4 shrink-0 ${item.slaStatus === 'urgent' ? 'text-rose-500' : 'text-slate-400'}`} />
                                  )}
                                  <span className={
                                    item.slaStatus === 'urgent'
                                      ? 'text-rose-600 font-bold'
                                      : item.slaStatus === 'resolved'
                                        ? 'text-emerald-600 font-semibold'
                                        : 'text-slate-600'
                                  }>
                                    {item.sla}
                                  </span>
                                </div>
                              </td>
                              <td className="px-3 py-3">
                                <span className={`font-semibold ${item.slaStatus === 'urgent' ? 'text-slate-700' : 'text-[#c50337]'}`}>
                                  {item.assignedDesk}
                                </span>
                              </td>
                              <td className="px-3 py-3 text-slate-600">
                                {item.assignedReviewerName || 'Unassigned'}
                              </td>
                              <td className="px-3 py-3">
                                <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-[11px]">
                                  <span className={`h-1.5 w-1.5 rounded-full ${item.dotColor}`}></span>
                                  <span className={item.statusColor.split(' ')[0]}>{item.status}</span>
                                </div>
                              </td>
                              <td className="px-3 py-3">
                                <button
                                  type="button"
                                  onClick={() => openCaseDetails(item)}
                                  className="text-left font-semibold text-slate-600 underline decoration-slate-300 underline-offset-2 transition-colors hover:text-[#c50337] hover:decoration-[#c50337]"
                                  aria-label={`View details for ${item.id}: ${item.type}`}
                                >
                                  {item.type}
                                </button>
                              </td>
                              <td className="rounded-r-2xl px-3 py-3 text-right relative">
                                <button
                                  type="button"
                                  onClick={() => setOpenMenuId(openMenuId === item.id ? null : item.id)}
                                  className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                                  aria-label="Actions"
                                >
                                  <MoreVertical className="h-4 w-4" />
                                </button>

                                {openMenuId === item.id && (
                                  <div className="absolute right-3 top-10 w-36 rounded-2xl border border-slate-200 bg-white p-1.5 text-left shadow-xl z-30 space-y-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        openCaseDetails(item);
                                        setOpenMenuId(null);
                                      }}
                                      className="w-full rounded-lg px-3 py-1.5 text-left text-xs text-slate-600 hover:bg-slate-50"
                                    >
                                      <span className="flex items-center gap-2"><FileText className="h-3.5 w-3.5 text-slate-400" />View details</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleMessageFiler(item)}
                                      className="w-full rounded-lg px-3 py-1.5 text-left text-xs text-[#c50337] hover:bg-rose-50"
                                    >
                                      <span className="flex items-center gap-2"><MessageCircle className="h-3.5 w-3.5" />Message</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleReassignCase(item.id)}
                                      className="w-full rounded-lg px-3 py-1.5 text-left text-xs text-slate-600 hover:bg-slate-50"
                                    >
                                      <span className="flex items-center gap-2"><UserPlus className="h-3.5 w-3.5 text-slate-400" />Reassign</span>
                                    </button>
                                    {item.status === 'Under Review' && (
                                      <button
                                        type="button"
                                        onClick={() => handleUpdateComplaintStatus(item.id, 'In Progress')}
                                        className="w-full rounded-lg px-3 py-1.5 text-left text-xs text-blue-600 hover:bg-blue-50"
                                      >
                                        <span className="flex items-center gap-2"><Clock className="h-3.5 w-3.5" />Mark In Progress</span>
                                      </button>
                                    )}
                                    {!['Resolved', 'Rejected', 'Withdrawn', 'Closed'].includes(item.status) && (
                                      <button
                                        type="button"
                                        onClick={() => handleResolveCase(item.id)}
                                        className="w-full rounded-lg px-3 py-1.5 text-left text-xs text-emerald-600 hover:bg-emerald-50"
                                      >
                                        <span className="flex items-center gap-2"><Check className="h-3.5 w-3.5" />Resolve</span>
                                      </button>
                                    )}
                                    {item.status === 'Resolved' && (
                                      <button
                                        type="button"
                                        onClick={() => handleUpdateComplaintStatus(item.id, 'Closed')}
                                        className="w-full rounded-lg px-3 py-1.5 text-left text-xs text-slate-600 hover:bg-slate-50"
                                      >
                                        <span className="flex items-center gap-2"><Check className="h-3.5 w-3.5" />Close case</span>
                                      </button>
                                    )}
                                    {['Rejected', 'Closed'].includes(item.status) && (
                                      <button
                                        type="button"
                                        onClick={() => handleUpdateComplaintStatus(item.id, 'In Progress', 'Complaint reopened for further review.')}
                                        className="w-full rounded-lg px-3 py-1.5 text-left text-xs text-blue-600 hover:bg-blue-50"
                                      >
                                        <span className="flex items-center gap-2"><Clock className="h-3.5 w-3.5" />Reopen complaint</span>
                                      </button>
                                    )}
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            )}

            {/* 2. LIVE GRIEVANCES */}
            {activeNav === 'Live Grievances' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 leading-tight">Live Grievance Monitor</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Complaint records refresh automatically every 15 seconds.</p>
                </div>

                {/* Key Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                    <span className="text-[11px] font-semibold text-slate-400 uppercase">Incoming Today</span>
                    <p className="text-2xl font-extrabold text-slate-800 mt-1">{incomingTodayCount}</p>
                    <span className="text-[10px] text-slate-500">From saved complaint records</span>
                  </div>
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                    <span className="text-[11px] font-semibold text-slate-400 uppercase">Under Review</span>
                    <p className="text-2xl font-extrabold text-amber-600 mt-1">{cases.filter((caseItem) => caseItem.status === 'Under Review').length}</p>
                    <span className="text-[10px] text-slate-500">Requires triage</span>
                  </div>
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                    <span className="text-[11px] font-semibold text-slate-400 uppercase">Overdue Cases</span>
                    <p className="text-2xl font-extrabold text-rose-600 mt-1">{cases.filter((caseItem) => caseItem.slaStatus === 'urgent').length}</p>
                    <span className="text-[10px] text-rose-600 font-semibold">Based on saved SLA settings</span>
                  </div>
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                    <span className="text-[11px] font-semibold text-slate-400 uppercase">Resolved Cases</span>
                    <p className="text-2xl font-extrabold text-[#c50337] mt-1">{cases.filter((caseItem) => caseItem.status === 'Resolved').length}</p>
                    <span className="text-[10px] text-slate-500">Total in the complaint database</span>
                  </div>
                </div>

              </div>
            )}

            {/* 3. DEPARTMENTS */}
            {activeNav === 'Departments' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 leading-tight">University Department Desks</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Departments and case counts derived from saved complaint assignments.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {departmentStats.map((dept) => (
                    <button
                      key={dept.name}
                      type="button"
                      onClick={() => handleOpenDepartmentCases(dept.name)}
                      data-scroll-reveal
                      data-interactive-card
                      className="w-full bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-left shadow-2xs hover:border-[#c50337]/40 hover:shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#c50337] transition-[transform,box-shadow,border-color]"
                      aria-label={`View ${dept.active + dept.resolved} complaint${dept.active + dept.resolved === 1 ? '' : 's'} assigned to ${dept.name}`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="font-bold text-slate-800 text-sm">{dept.name}</h3>
                          <p className="text-xs text-slate-500 mt-0.5">Case assignment summary</p>
                        </div>
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                          {dept.active} active
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-center">
                        <div className="p-2 bg-slate-50 rounded-lg">
                          <span className="text-[10px] text-slate-400 uppercase font-semibold block">Active</span>
                          <span className="font-bold text-slate-800 text-sm">{dept.active}</span>
                        </div>
                        <div className="p-2 bg-slate-50 rounded-lg">
                          <span className="text-[10px] text-slate-400 uppercase font-semibold block">Resolved</span>
                          <span className="font-bold text-emerald-600 text-sm">{dept.resolved}</span>
                        </div>
                        <div className="p-2 bg-slate-50 rounded-lg">
                          <span className="text-[10px] text-slate-400 uppercase font-semibold block">Total</span>
                          <span className="font-bold text-[#c50337] text-sm">{dept.active + dept.resolved}</span>
                        </div>
                      </div>

                    </button>
                  ))}
                  {!casesLoading && departmentStats.length === 0 && (
                    <p className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                      Department case counts will appear after complaints are assigned.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* 4. WEB ANALYTICS */}
            {activeNav === 'Web Analytics' && (
              <WebAnalytics onViewComplaint={handleViewAnalyticsComplaint} />
            )}

            {/* 5. STUDENT FILERS */}
            {activeNav === 'Student Filers' && (
              viewingStudentId ? (
                <StudentPortalPreview
                  studentId={viewingStudentId}
                  onBack={() => setViewingStudentId('')}
                />
              ) : <div className="space-y-6">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 leading-tight">Student Filer Directory</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Registered student filers and history of submitted grievances.</p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-separate border-spacing-y-1.5 min-w-[820px]">
                    <thead>
                      <tr className="text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                        <th className="py-2.5 px-3">Student Name</th>
                        <th className="py-2.5 px-3">Student ID</th>
                        <th className="py-2.5 px-3">College Department</th>
                        <th className="py-2.5 px-3">University Email</th>
                        <th className="py-2.5 px-3">Total Cases</th>
                        <th className="py-2.5 px-3">Account Status</th>
                        <th className="py-2.5 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {studentFilers.map((student) => (
                        <tr key={student.id} className="bg-white hover:bg-slate-50 border border-slate-100 rounded-xl">
                          <td className="py-3 px-3 font-semibold text-slate-800">{student.name}</td>
                          <td className="py-3 px-3 font-mono font-bold text-[#c50337]">{student.id}</td>
                          <td className="py-3 px-3 text-slate-600">{student.college}</td>
                          <td className="py-3 px-3 text-slate-400 font-mono">{student.email}</td>
                          <td className="py-3 px-3">
                            <span className="font-bold text-slate-700">{student.casesCount} filed</span>
                          </td>
                          <td className="py-3 px-3">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${(submissionBlockOverrides[student.id] ?? student.submissionBlocked) ? 'text-rose-700 bg-rose-50 border-rose-200' : 'text-emerald-700 bg-emerald-50 border-emerald-200'}`}>
                              {(submissionBlockOverrides[student.id] ?? student.submissionBlocked) ? 'Submissions blocked' : 'Registered student'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              disabled={!student.id}
                              onClick={() => setViewingStudentId(student.id)}
                              className="px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              View student page
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setNoticeForm({
                                  recipient: `${student.id} (${student.name})`,
                                  subject: '',
                                  type: 'Official Notice',
                                  message: ''
                                });
                                setActiveNav('Direct Notices');
                              }}
                              className="px-2.5 py-1 text-xs font-semibold text-[#c50337] hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            >
                              Send Notice
                            </button>
                            <button
                              type="button"
                              disabled={submissionBlockPendingId === student.id}
                              onClick={() => handleToggleSubmissionBlock(student)}
                              className="ml-2 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {submissionBlockPendingId === student.id
                                ? 'Updating…'
                                : (submissionBlockOverrides[student.id] ?? student.submissionBlocked) ? 'Unblock submissions' : 'Block submissions'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeNav === 'Verification Reviews' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900">Student Verification Reviews</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Approve or reject submitted Certificates of Registration.</p>
                </div>
                {verificationError && (
                  <p role="alert" className="rounded-lg bg-rose-50 p-3 text-xs text-rose-800">{verificationError}</p>
                )}
                {verificationLoading ? (
                  <p role="status" className="text-xs text-slate-500">Loading verification records…</p>
                ) : (
                  <div className="grid gap-3">
                    {pendingStudents.map((student) => (
                      <article key={student.id} className="rounded-xl border border-slate-200 bg-white p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-bold text-slate-900">{student.full_name}</p>
                            <p className="text-xs text-slate-500">{student.id} · {student.email}</p>
                            <p className="mt-1 text-[11px] text-slate-500">
                              Email: {student.email_verified_at ? 'Verified' : 'Not verified'} · COR: {student.cor_status}
                            </p>
                          </div>
                          {student.cor_document?.data && (
                            <button
                              type="button"
                              onClick={() => setSelectedCor(student.cor_document)}
                              className="text-xs font-bold text-[#c50337] underline"
                            >
                              View COR
                            </button>
                          )}
                        </div>
                        {student.cor_status === 'pending' && (
                          <div className="mt-4 flex gap-2">
                            <button
                              type="button"
                              onClick={() => reviewStudentCor(student.id, 'approved')}
                              className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => reviewStudentCor(student.id, 'rejected')}
                              className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </article>
                    ))}
                    {pendingStudents.length === 0 && (
                      <p className="rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-500">
                        No student verification records need review.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 6. DIRECT NOTICES */}
            {activeNav === 'Direct Notices' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 leading-tight">Office of WMSU Notices</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Dispatch formal notifications, hearing calls, and resolution summaries directly to filers.</p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Compose Form */}
                  <form onSubmit={handleSendNotice} className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                      <Send className="w-4 h-4 text-[#c50337]" />
                      <span>Compose Official Notice</span>
                    </h3>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase">Recipient (Student ID or WMSU email)</label>
                      <input
                        type="text"
                        value={noticeForm.recipient}
                        onChange={(e) => setNoticeForm({ ...noticeForm, recipient: e.target.value })}
                        placeholder="e.g. 2025-03461 or student@wmsu.edu.ph"
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#c50337]/20"
                        required
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase">Notice Classification</label>
                      <select
                        value={noticeForm.type}
                        onChange={(e) => setNoticeForm({ ...noticeForm, type: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#c50337]/20"
                      >
                        <option value="Official Notice">Official Notice</option>
                        <option value="Resolution Summary">Resolution Summary</option>
                        <option value="Hearing Schedule">Hearing Schedule</option>
                        <option value="Information Request">Information Request</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase">Subject</label>
                      <input
                        type="text"
                        value={noticeForm.subject}
                        onChange={(e) => setNoticeForm({ ...noticeForm, subject: e.target.value })}
                        placeholder="e.g. Redressal Findings for Case Ticket"
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#c50337]/20"
                        required
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase">Notice Message</label>
                      <textarea
                        rows={4}
                        value={noticeForm.message}
                        onChange={(e) => setNoticeForm({ ...noticeForm, message: e.target.value })}
                        placeholder="Write official grievance notice details here..."
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#c50337]/20"
                        required
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full py-2.5 bg-[#c50337] hover:bg-[#68001a] text-white font-semibold rounded-xl text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Dispatch Official Notice</span>
                    </button>
                  </form>

                  {/* Sent Notices History */}
                  <div className="lg:col-span-6 bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-3">
                    <h3 className="text-sm font-bold text-slate-800">Recent Dispatched Notices</h3>
                    <div className="space-y-2.5">
                      {notices.map((n) => (
                        <div key={n.id} className="p-3 bg-white rounded-lg border border-slate-200 space-y-1 shadow-2xs">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-800 text-xs">{n.subject}</span>
                            <span className="text-[10px] text-emerald-600 font-semibold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                              {n.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500">To: <span className="font-semibold text-slate-700">{n.recipient}</span> • {n.type}</p>
                          <span className="text-[10px] text-slate-400 block">{n.date}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 7. SETTINGS */}
            {activeNav === 'Settings' && (
              <div className="space-y-6 max-w-2xl">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 leading-tight">Admin System Settings</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Configure database-backed intake and complaint SLA deadlines.</p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5 shadow-2xs">
                  {settingsError && (
                  <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-rose-50 p-3 text-xs text-rose-800">
                    <span>Unable to load settings: {settingsError}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsError('');
                        setSettingsLoading(true);
                        setSettingsLoadAttempt((attempt) => attempt + 1);
                      }}
                      className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 font-semibold text-rose-800 hover:bg-rose-100"
                    >
                      Retry
                    </button>
                  </div>
                  )}
                  {/* Intake Gateway Control */}
                  <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                    <div>
                      <h4 className="text-xs font-bold text-slate-800">Public Grievance Intake Gateway</h4>
                      <p className="text-[11px] text-slate-500">Allow students to submit new grievance tickets via the student portal.</p>
                    </div>
                    <button
                      type="button"
                      disabled={settingsLoading || Boolean(settingsError)}
                      onClick={() => setIntakeOpen(!intakeOpen)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-[color,background-color,border-color] cursor-pointer ${
                        intakeOpen ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {intakeOpen ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>

                  {/* SLA Parameters */}
                  <div className="space-y-3 pb-4 border-b border-slate-100">
                    <h4 className="text-xs font-bold text-slate-800">SLA Enforcement Thresholds</h4>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Standard Case SLA</label>
                        <input
                          type="number"
                          min="1"
                          max="720"
                          step="1"
                          value={slaHours}
                          onChange={(e) => setSlaHours(e.target.value)}
                          disabled={settingsLoading || Boolean(settingsError)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold"
                        />
                        <span className="text-[10px] text-slate-400">Level 1 starts here; urgency levels shorten the SLA toward the safety setting (1–720 hours).</span>
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Safety Case SLA</label>
                        <input
                          type="number"
                          min="1"
                          max="720"
                          step="1"
                          value={urgentSlaHours}
                          onChange={(e) => setUrgentSlaHours(e.target.value)}
                          disabled={settingsLoading || Boolean(settingsError)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold"
                        />
                        <span className="text-[10px] text-slate-400">Level 4 ends here; Safety and Security complaints always use this SLA or shorter (1–720 hours).</span>
                      </div>
                    </div>
                  </div>

                  <p className="border-b border-slate-100 pb-4 text-[11px] text-slate-500">
                    Email delivery is not configured. Admin notices are delivered to students in their CampusCare portal inbox.
                  </p>

                  {settingsSaveError && (
                    <p role="alert" className="rounded-lg bg-rose-50 p-3 text-xs text-rose-800">
                      Settings were not saved: {settingsSaveError}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveSettings}
                    disabled={settingsLoading || settingsSaving || Boolean(settingsError)}
                    className="px-4 py-2 bg-[#c50337] hover:bg-[#68001a] text-white font-semibold rounded-xl text-xs transition-colors cursor-pointer shadow-xs disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {settingsSaving ? 'Saving…' : 'Save Configuration Changes'}
                  </button>
                </div>
              </div>
            )}

          </div>
        </main>
      </div>
      {selectedDepartment && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedDepartment(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="department-cases-title"
            className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7"
          >
            <div className="mb-4 flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#c50337]">Department complaints</p>
                <h2 id="department-cases-title" className="mt-1 text-xl font-bold text-slate-900">{selectedDepartment}</h2>
              </div>
              <button
                type="button"
                autoFocus
                onClick={() => setSelectedDepartment(null)}
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Close
              </button>
            </div>
            <p className="mb-4 text-xs text-slate-500">Select a complaint to view its full details.</p>
            <div className="space-y-2">
              {cases
                .filter((caseItem) => caseItem.assignedDesk === selectedDepartment)
                .map((caseItem) => (
                  <button
                    key={caseItem.grievanceId}
                    type="button"
                    onClick={() => {
                      setSelectedDepartment(null);
                      openCaseDetails(caseItem);
                    }}
                    className="flex w-full items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-rose-200 hover:bg-rose-50/50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-bold text-[#c50337]">{caseItem.grievanceId}</span>
                      <span className="mt-1 block truncate text-sm font-semibold text-slate-800">{caseItem.type}</span>
                      <span className="mt-1 block text-xs text-slate-500">{caseItem.filer} · {caseItem.category}</span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${caseItem.statusColor}`}>
                      {caseItem.status}
                    </span>
                  </button>
                ))}
            </div>
          </section>
        </div>
      )}
      {selectedCase && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-2 sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedCase(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="complaint-details-title"
            className="relative flex max-h-[94dvh] w-full max-w-[1360px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-[#f3f5f7] shadow-[0_30px_80px_rgba(15,23,42,0.35)] sm:rounded-[26px]"
          >
            <header className="flex shrink-0 items-center justify-between border-b border-slate-200/80 bg-white px-4 py-3 sm:px-7 sm:py-4">
              <div className="flex items-center gap-3">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-slate-800">
                  CampusCare<br />Admin Portal
                </div>
              </div>

              <div className="flex items-center gap-2 sm:gap-3">
                <div className="hidden text-right sm:block">
                  <p className="text-xs font-semibold text-slate-800">{adminName}</p>
                  <p className="text-[10px] text-slate-500">Administrator</p>
                </div>
                <div className="grid h-9 w-9 place-items-center rounded-full bg-[#f8e4d4] text-[10px] font-bold text-[#6b3f20]">
                  {adminInitials || 'AD'}
                </div>
                <button
                  type="button"
                  autoFocus
                  aria-label="Close complaint details"
                  onClick={() => setSelectedCase(null)}
                  className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c50337]"
                >
                  <span aria-hidden="true" className="text-lg leading-none">×</span>
                </button>
              </div>
            </header>

            <div className="min-h-0 overflow-y-auto px-3 pb-4 pt-3 sm:px-7 sm:pb-7 sm:pt-4">
              <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-500 shadow-sm sm:flex-nowrap">
                <button
                  type="button"
                  onClick={() => setSelectedCase(null)}
                  className="inline-flex items-center gap-2 rounded-lg px-2 py-1 text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c50337]"
                >
                  <span aria-hidden="true">←</span>
                  <span>Grievance Queue</span>
                </button>
                <span className="text-slate-300">›</span>
                <span className="min-w-0 truncate font-semibold text-slate-700">{selectedCase.grievanceId}</span>

                <div className="ml-auto flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1 text-[11px] text-slate-600">
                  <button
                    type="button"
                    aria-label="Previous complaint"
                    disabled={selectedCaseIndex <= 0}
                    onClick={() => {
                      if (selectedCaseIndex > 0) openCaseDetails(cases[selectedCaseIndex - 1]);
                    }}
                    className="grid h-7 w-7 place-items-center rounded-md bg-white transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <span aria-hidden="true">←</span>
                  </button>
                  <span className="min-w-[4rem] px-1 text-center font-medium">
                    {selectedCaseIndex >= 0 ? `${selectedCaseIndex + 1} of ${cases.length}` : `— of ${cases.length}`}
                  </span>
                  <button
                    type="button"
                    aria-label="Next complaint"
                    disabled={selectedCaseIndex < 0 || selectedCaseIndex >= cases.length - 1}
                    onClick={() => {
                      if (selectedCaseIndex >= 0 && selectedCaseIndex < cases.length - 1) {
                        openCaseDetails(cases[selectedCaseIndex + 1]);
                      }
                    }}
                    className="grid h-7 w-7 place-items-center rounded-md bg-white transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <span aria-hidden="true">→</span>
                  </button>
                </div>
              </div>

              <div className="rounded-[20px] border border-slate-200 bg-white p-4 shadow-sm sm:p-6 lg:p-7">
                <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                      Complaint · {selectedCase.grievanceId}
                    </p>
                    <h2 id="complaint-details-title" className="text-[clamp(1.4rem,2vw,2.2rem)] font-extrabold tracking-[-0.03em] text-slate-900">
                      {selectedCase.type}
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-600">
                      Submitted {selectedCaseSubmittedAt && !Number.isNaN(selectedCaseSubmittedAt.getTime())
                        ? selectedCaseSubmittedAt.toLocaleString()
                        : 'date unavailable'}
                    </span>
                    {selectedCase.status === 'Under Review' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateComplaintStatus(selectedCase.id, 'In Progress')}
                        className="rounded-full bg-[#c50337] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#02060e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c50337] focus-visible:ring-offset-2"
                      >
                        Mark in progress
                      </button>
                    )}
                    {!['Resolved', 'Withdrawn'].includes(selectedCase.status) && (
                      <button
                        type="button"
                        onClick={showResolutionNote}
                        className="rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
                      >
                        Resolve with note
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-5 border-b border-slate-200 pb-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <span className={`inline-flex items-center rounded-full border px-3 py-1.5 text-[11px] font-bold ${selectedCaseActiveTone.badge}`}>
                      {selectedCase.status}
                    </span>
                    <span className="text-right text-[11px] text-slate-500">
                      {selectedCase.status === 'Withdrawn'
                        ? 'This complaint was withdrawn.'
                        : selectedCaseProgressIndex >= 0
                          ? `Current stage: ${selectedCaseTimeline[selectedCaseProgressIndex]}`
                          : 'Progress unavailable'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3" aria-label={`Complaint status: ${selectedCase.status}`}>
                    {selectedCaseTimeline.map((step, index) => (
                      <span
                        key={step}
                        aria-hidden="true"
                        className={`rounded-full transition-all duration-300 ${getProgressStepClasses(step, index)}`}
                        style={index <= selectedCaseProgressIndex
                          ? { backgroundColor: PROGRESS_TONE_COLORS[getComplaintStepTone(step)] }
                          : undefined}
                      />
                    ))}
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-[11px] text-slate-600 sm:grid-cols-4">
                    {selectedCaseTimeline.map((step, index) => (
                      <span
                        key={step}
                        aria-current={index === selectedCaseProgressIndex ? 'step' : undefined}
                        className={`inline-flex min-w-0 items-center gap-1.5 ${
                          index > selectedCaseProgressIndex
                            ? 'text-slate-500'
                            : `${index === selectedCaseProgressIndex ? 'font-bold' : 'font-semibold'} ${PROGRESS_TONE_CLASSES[getComplaintStepTone(step)].label}`
                        }`}
                      >
                        <span
                          className={`h-3 w-3 shrink-0 rounded-full border-2 border-white shadow-sm ${
                            index > selectedCaseProgressIndex
                              ? 'bg-slate-300'
                              : PROGRESS_TONE_CLASSES[getComplaintStepTone(step)].bar
                          }`}
                          style={index <= selectedCaseProgressIndex
                            ? { backgroundColor: PROGRESS_TONE_COLORS[getComplaintStepTone(step)] }
                            : undefined}
                        />
                        <span className="truncate">{step}</span>
                      </span>
                    ))}
                  </div>
                </div>

                <section
                  className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4"
                  aria-labelledby="complaint-reviewer-title"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <h3 id="complaint-reviewer-title" className="text-sm font-bold text-slate-900">
                        Assigned reviewer
                      </h3>
                      <p className="mt-1 text-xs text-slate-600">
                        {selectedCase.assignedReviewerName || 'No reviewer assignment recorded.'}
                      </p>
                      <p className="mt-1 max-w-xl text-[11px] text-slate-500">
                        {selectedCase.assignedReviewerId
                          ? 'Choose another administrator to transfer the review; the student will be notified.'
                          : 'Claim or assign this complaint to start review. The student will be notified and editing will be locked.'}
                      </p>
                    </div>
                    {!['Resolved', 'Rejected', 'Withdrawn', 'Closed'].includes(selectedCase.status) ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="sr-only" htmlFor="complaint-reviewer-select">
                          Choose a reviewing administrator
                        </label>
                        <select
                          id="complaint-reviewer-select"
                          value={selectedCase.assignedReviewerId}
                          onChange={(event) => handleAssignReviewer(selectedCase, event.target.value)}
                          disabled={reviewersLoading || reviewerSaving}
                          className="min-w-[180px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c50337]"
                        >
                          <option value="">
                            {reviewersLoading ? 'Loading administrators…' : 'Choose administrator'}
                          </option>
                          {reviewers.map((reviewer) => (
                            <option key={reviewer.id} value={reviewer.id}>{reviewer.fullName}</option>
                          ))}
                        </select>
                        {!selectedCase.assignedReviewerId && (
                          <button
                            type="button"
                            onClick={() => handleAssignReviewer(selectedCase, user.studentId)}
                            disabled={reviewersLoading || reviewerSaving || !user.studentId}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Claim for me
                          </button>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs font-medium text-slate-500">Review assignment is closed.</p>
                    )}
                  </div>
                  {reviewerError && (
                    <p className="mt-2 text-xs text-rose-700" role="alert">{reviewerError}</p>
                  )}
                  {!reviewersLoading && reviewers.length === 0 && !reviewerError && (
                    <p className="mt-2 text-xs text-slate-500">No administrator accounts are available to assign.</p>
                  )}
                </section>

                <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(260px,0.78fr)_minmax(0,1.45fr)] lg:gap-8">
                  <aside className="min-w-0 lg:border-r lg:border-slate-200 lg:pr-7">
                    <h3 className="mb-2 text-sm font-bold text-slate-900">Filer &amp; case details</h3>
                    <dl className="divide-y divide-slate-200">
                      {[
                        ['Student', selectedCase.filer || 'Not provided'],
                        ['Student ID', selectedCase.studentId || 'Not provided'],
                        ['Email', selectedCase.recipientEmail || 'Not provided'],
                        ['Category', selectedCase.category || 'Not specified'],
                        ['Urgency', `${selectedCase.urgency} · ${selectedCase.urgencyLabel}`],
                        ['Assigned desk', selectedCase.assignedDesk || 'Awaiting assignment'],
                        ['Location', selectedCase.location || 'Not provided'],
                      ].map(([label, value]) => (
                        <div key={label} className="grid grid-cols-[minmax(92px,0.7fr)_minmax(0,1.3fr)] gap-3 py-3 text-sm">
                          <dt className="text-slate-500">{label}</dt>
                          <dd className="break-words font-semibold text-slate-700">{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </aside>

                  <div className="min-w-0">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900">Complaint description</h3>
                      <span className="rounded-full bg-rose-50 px-2.5 py-1 text-[10px] font-semibold text-[#c50337]">
                        {selectedCase.category || 'General concern'}
                      </span>
                    </div>

                    <p className="whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-4 text-sm leading-7 text-slate-700">
                      {selectedCase.description || 'No description was provided.'}
                    </p>

                    <div className="mt-6">
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <h4 className="text-sm font-bold text-slate-900">Attachments</h4>
                        {selectedCase.attachment?.name && (
                          <span className="text-[11px] text-slate-500">1 file</span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-3">
                        {selectedCase.attachment?.data ? (
                          <a
                            href={selectedCase.attachment.data}
                            target="_blank"
                            rel="noreferrer"
                            className="flex w-full max-w-sm items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 transition-colors hover:border-rose-300 hover:bg-rose-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c50337]"
                          >
                            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-rose-50 text-[#c50337]">
                              <FileText className="h-5 w-5" />
                            </div>
                            <span className="min-w-0">
                              <span className="block truncate text-xs font-semibold text-slate-800">{selectedCase.attachment.name || 'Complaint attachment'}</span>
                              <span className="mt-1 block text-[10px] text-slate-500">Open attachment</span>
                            </span>
                          </a>
                        ) : (
                          <p className="text-xs text-slate-500">No attachment was submitted with this complaint.</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <section className="mt-8 border-t border-slate-200 pt-6" aria-labelledby="complaint-activity-title">
                  <h3 id="complaint-activity-title" className="text-base font-bold text-slate-900">Responses &amp; activity</h3>
                  <ol className="mt-4 space-y-3">
                    {complaintActivity.complaintId !== selectedCase.grievanceId ? (
                      <li className="text-xs text-slate-500">Loading complaint activity…</li>
                    ) : complaintActivity.error ? (
                      <li role="alert" className="text-xs text-rose-700">{complaintActivity.error}</li>
                    ) : complaintActivity.activity.length ? (
                      complaintActivity.activity.map((activity) => (
                        <li key={activity.id} className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold capitalize text-slate-800">
                              {activity.type === 'resolution' ? 'Resolution note' : activity.type}
                              {' · '}{activity.actor}
                            </span>
                            <time className="text-[10px] text-slate-500" dateTime={activity.createdAt}>
                              {new Date(activity.createdAt).toLocaleString()}
                            </time>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-700">
                            {activity.message}
                          </p>
                        </li>
                      ))
                    ) : (
                      <li className="text-xs text-slate-500">No activity has been recorded yet.</li>
                    )}
                  </ol>

                  {!selectedCaseAllowsResponse && selectedCase.status !== 'Withdrawn' && (
                    <p className="mt-4 text-xs text-slate-500">
                      New responses are closed because this complaint is {selectedCase.status.toLowerCase()}.
                    </p>
                  )}

                  {selectedCase.status !== 'Withdrawn' && (
                    <div className="mt-5 space-y-3">
                      {selectedCaseAllowsResponse && (
                        <label className="block text-xs font-semibold text-slate-700" htmlFor="complaint-response">
                          Add a response for the student
                          <textarea
                            id="complaint-response"
                            value={responseMessage}
                            onChange={(event) => setResponseMessage(event.target.value)}
                            maxLength={3000}
                            rows={3}
                            placeholder="Write an update or response about this complaint…"
                            className="mt-1 w-full resize-y rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-800 focus:border-[#c50337] focus:outline-none focus:ring-2 focus:ring-[#c50337]/15"
                          />
                          <span className="mt-1 block text-right text-[10px] font-normal text-slate-500">{responseMessage.length}/3000</span>
                        </label>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        {selectedCaseAllowsResponse && (
                          <button
                            type="button"
                            disabled={activitySaving || !responseMessage.trim()}
                            onClick={handleSendComplaintResponse}
                            className="rounded-lg bg-[#c50337] px-3 py-2 text-xs font-semibold text-white hover:bg-[#02060e] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {activitySaving ? 'Saving…' : 'Add response'}
                          </button>
                        )}
                        {selectedCaseAllowsResponse && (
                          <button
                            type="button"
                            disabled={activitySaving || !resolutionNote.trim()}
                            onClick={() => handleUpdateComplaintStatus(selectedCase.id, 'Resolved', resolutionNote)}
                            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Resolve complaint
                          </button>
                        )}
                        {selectedCase.status === 'Under Review' && (
                          <button
                            type="button"
                            disabled={activitySaving}
                            onClick={() => handleUpdateComplaintStatus(selectedCase.id, 'In Progress')}
                            className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Mark in progress
                          </button>
                        )}
                        {!['Resolved', 'Rejected', 'Withdrawn', 'Closed', 'Need More Information'].includes(selectedCase.status) && (
                          <button
                            type="button"
                            disabled={activitySaving || !resolutionNote.trim()}
                            onClick={() => handleUpdateComplaintStatus(selectedCase.id, 'Need More Information', resolutionNote)}
                            className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-800 hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Request information
                          </button>
                        )}
                        {!['Resolved', 'Rejected', 'Withdrawn', 'Closed'].includes(selectedCase.status) && (
                          <button
                            type="button"
                            disabled={activitySaving || !resolutionNote.trim()}
                            onClick={() => handleUpdateComplaintStatus(selectedCase.id, 'Rejected', resolutionNote)}
                            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Reject complaint
                          </button>
                        )}
                        {selectedCase.status === 'Resolved' && (
                          <button
                            type="button"
                            disabled={activitySaving}
                            onClick={() => handleUpdateComplaintStatus(selectedCase.id, 'Closed')}
                            className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Close case
                          </button>
                        )}
                        {['Rejected', 'Closed'].includes(selectedCase.status) && (
                          <button
                            type="button"
                            disabled={activitySaving}
                            onClick={() => handleUpdateComplaintStatus(selectedCase.id, 'In Progress', 'Complaint reopened for further review.')}
                            className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Reopen complaint
                          </button>
                        )}
                      </div>

                      {!['Resolved', 'Rejected', 'Withdrawn', 'Closed'].includes(selectedCase.status) && (
                        <label className="block text-xs font-semibold text-slate-700" htmlFor="complaint-resolution-note">
                          Administrator note (required to resolve, reject, or request information)
                          <textarea
                            id="complaint-resolution-note"
                            ref={resolutionNoteFieldRef}
                            value={resolutionNote}
                            onChange={(event) => setResolutionNote(event.target.value)}
                            maxLength={3000}
                            rows={3}
                            placeholder="Describe the action taken and outcome…"
                            className="mt-1 w-full resize-y rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-800 focus:border-[#c50337] focus:outline-none focus:ring-2 focus:ring-[#c50337]/15"
                          />
                          <span className="mt-1 block text-right text-[10px] font-normal text-slate-500">{resolutionNote.length}/3000</span>
                        </label>
                      )}

                      {activityError && <p role="alert" className="text-xs text-rose-700">{activityError}</p>}
                    </div>
                  )}
                </section>
              </div>
            </div>
          </section>
        </div>
      )}
      {logoutConfirmationOpen && (
        <LogoutConfirmation
          onCancel={() => setLogoutConfirmationOpen(false)}
          onConfirm={onLogout}
        />
      )}
      {selectedCor && (
        <CorPreviewModal document={selectedCor} onClose={() => setSelectedCor(null)} />
      )}
    </div>
  );
}
