import { useEffect, useState } from 'react';
import { ArrowLeft, Eye, ShieldCheck } from 'lucide-react';
import { apiRequest } from './apiClient.js';
import PortalSkeleton from './PortalSkeleton.jsx';
import './StudentPortalPreview.css';

const formatDate = (value) => {
  if (!value) return 'Not available';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Not available'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
};

const getStatusClass = (status = '') => {
  const normalizedStatus = status.toLowerCase();
  if (['resolved', 'closed'].includes(normalizedStatus)) return 'is-resolved';
  if (normalizedStatus === 'rejected') return 'is-rejected';
  if (normalizedStatus === 'in progress') return 'is-progress';
  if (normalizedStatus === 'withdrawn') return 'is-withdrawn';
  return 'is-review';
};

export default function StudentPortalPreview({ studentId, onBack }) {
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiRequest(`/api/auth/students/${encodeURIComponent(studentId)}/portal-view`)
      .then((result) => {
        if (active) setPreview(result);
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError instanceof Error
            ? requestError.message
            : 'Unable to load this student portal.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [studentId, reloadKey]);

  const student = preview?.student;
  const complaints = preview?.complaints || [];
  const summary = preview?.summary || { total: 0, open: 0, resolved: 0 };

  return (
    <section className="student-portal-preview" aria-labelledby="student-portal-preview-title">
      <button type="button" className="student-portal-preview__back" onClick={onBack}>
        <ArrowLeft size={17} aria-hidden="true" />
        Back to Student Filers
      </button>

      <header className="student-portal-preview__header">
        <div>
          <span className="student-portal-preview__eyebrow">Student account</span>
          <h2 id="student-portal-preview-title">{student?.full_name || `Student ${studentId}`}</h2>
          <p>Portal information and grievance history</p>
        </div>
        <span className="student-portal-preview__readonly">
          <Eye size={16} aria-hidden="true" />
          View only
        </span>
      </header>

      <p className="student-portal-preview__notice" role="note">
        <ShieldCheck size={17} aria-hidden="true" />
        This is a read-only view. Changes must be made through the appropriate admin tools.
      </p>

      {loading ? (
        <PortalSkeleton variant="cards" label="Loading student portal information" />
      ) : error ? (
        <div className="student-portal-preview__error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => setReloadKey((key) => key + 1)}>Try again</button>
        </div>
      ) : (
        <>
          <div className="student-portal-preview__metrics" aria-label="Student grievance summary">
            <article><span>Total cases</span><strong>{summary.total}</strong></article>
            <article><span>Open cases</span><strong>{summary.open}</strong></article>
            <article><span>Resolved cases</span><strong>{summary.resolved}</strong></article>
          </div>

          <section className="student-portal-preview__profile" aria-labelledby="student-preview-profile-title">
            <h3 id="student-preview-profile-title">Student profile</h3>
            <dl>
              <div><dt>Student ID</dt><dd>{student.id}</dd></div>
              <div><dt>WMSU email</dt><dd>{student.email}</dd></div>
              <div><dt>College / department</dt><dd>{student.department || 'Not provided'}</dd></div>
              <div><dt>Email verification</dt><dd>{student.email_verified_at ? 'Verified' : 'Not verified'}</dd></div>
              <div><dt>COR review</dt><dd>{student.cor_status || 'Pending'}</dd></div>
              <div><dt>Account</dt><dd>{student.is_active ? 'Active' : 'Inactive'}</dd></div>
              <div><dt>Grievance access</dt><dd>{student.is_submission_blocked ? 'Submissions blocked' : 'Submissions allowed'}</dd></div>
              {student.cor_file_name && <div><dt>COR file</dt><dd>{student.cor_file_name}</dd></div>}
            </dl>
          </section>

          <section className="student-portal-preview__cases" aria-labelledby="student-preview-cases-title">
            <div className="student-portal-preview__section-heading">
              <div>
                <h3 id="student-preview-cases-title">Grievances</h3>
                <p>Most recent submissions for this student.</p>
              </div>
              <span>{complaints.length === summary.total ? `${summary.total} shown` : `Most recent ${complaints.length} of ${summary.total}`}</span>
            </div>

            {complaints.length ? (
              <div className="student-portal-preview__case-list">
                {complaints.map((complaint) => (
                  <article className="student-portal-preview__case" key={complaint.public_id}>
                    <div className="student-portal-preview__case-topline">
                      <span className="student-portal-preview__case-id">{complaint.public_id}</span>
                      <span className={`student-portal-preview__status ${getStatusClass(complaint.status)}`}>
                        {complaint.status}
                      </span>
                    </div>
                    <h4>{complaint.title}</h4>
                    <p className="student-portal-preview__category">
                      {complaint.category} · Urgency {complaint.urgency || 1}
                    </p>
                    <p className="student-portal-preview__description">{complaint.description}</p>
                    <dl className="student-portal-preview__case-meta">
                      <div><dt>Submitted</dt><dd>{formatDate(complaint.created_at)}</dd></div>
                      <div><dt>Assigned office</dt><dd>{complaint.department || 'Awaiting assignment'}</dd></div>
                      {complaint.location && <div><dt>Location</dt><dd>{complaint.location}</dd></div>}
                      {complaint.attachment_name && <div><dt>Attachment</dt><dd>{complaint.attachment_name}</dd></div>}
                    </dl>
                  </article>
                ))}
              </div>
            ) : (
              <p className="student-portal-preview__empty">This student has not submitted a grievance.</p>
            )}
          </section>
        </>
      )}
    </section>
  );
}
