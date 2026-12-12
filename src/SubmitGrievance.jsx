import { useEffect, useRef, useState } from 'react';
import './SubmitGrievance.css';
import ConfirmationModal from './ConfirmationModal.jsx';
import { apiRequest } from './apiClient.js';
import { URGENCY_LEVELS } from './urgencyLevels.js';

const categories = [
  'Academic Affairs',
  'Campus Facilities',
  'Financial Aid',
  'Student Services',
  'Safety and Security',
  'Other',
];

export default function SubmitGrievance({
  editingGrievance = null,
  embedded = false,
  onCancel,
  onSubmit,
  onUpdateSuccess,
  onViewTickets,
}) {
  const isEditing = Boolean(editingGrievance);
  const attachmentInputRef = useRef(null);
  const categoryDropdownRef = useRef(null);
  const categoryTriggerRef = useRef(null);
  const [formData, setFormData] = useState(() => ({
    category: editingGrievance?.category ?? '',
    urgency: editingGrievance?.urgency ?? 1,
    title: editingGrievance?.title ?? '',
    location: editingGrievance?.location ?? '',
    description: editingGrievance?.description ?? '',
    attachment: editingGrievance?.attachment ?? null,
    confirmAccurate: false,
  }));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isReadingImage, setIsReadingImage] = useState(false);
  const [isSubmitConfirmationOpen, setIsSubmitConfirmationOpen] = useState(false);
  const [submittedGrievance, setSubmittedGrievance] = useState(null);
  const [submitError, setSubmitError] = useState('');
  const [intakeOpen, setIntakeOpen] = useState(isEditing ? true : null);
  const [settingsError, setSettingsError] = useState('');
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [activeCategoryIndex, setActiveCategoryIndex] = useState(() =>
    Math.max(0, categories.indexOf(editingGrievance?.category ?? '')),
  );
  const [categoryError, setCategoryError] = useState('');
  const PageContainer = embedded ? 'section' : 'main';

  useEffect(() => {
    if (isEditing) return undefined;

    let active = true;
    apiRequest('/api/settings')
      .then((result) => {
        if (typeof result.settings?.intakeOpen !== 'boolean') {
          throw new Error('The portal returned an invalid intake setting.');
        }
        if (active) setIntakeOpen(result.settings.intakeOpen);
      })
      .catch((error) => {
        if (active) {
          setIntakeOpen(false);
          setSettingsError(error instanceof Error ? error.message : 'Unable to check complaint intake.');
        }
      });

    return () => {
      active = false;
    };
  }, [isEditing]);

  useEffect(() => {
    if (!categoryDropdownOpen) return undefined;

    const handlePointerDown = (event) => {
      if (!categoryDropdownRef.current?.contains(event.target)) {
        setCategoryDropdownOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [categoryDropdownOpen]);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setFormData((previous) => ({
      ...previous,
      [name]: type === 'checkbox' ? checked : name === 'urgency' ? Number(value) : value,
    }));
  };

  const handleAttachmentChange = (event) => {
    const [file] = event.target.files ?? [];
    if (!file) {
      return;
    }

    const allowedImageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowedImageTypes.includes(file.type)) {
      setSubmitError('Choose a JPEG, PNG, WebP, or GIF image.');
      event.target.value = '';
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setSubmitError('The image must be 2 MB or smaller.');
      event.target.value = '';
      return;
    }

    setIsReadingImage(true);
    const reader = new FileReader();
    reader.onload = () => {
      setIsReadingImage(false);
      if (typeof reader.result !== 'string') {
        setSubmitError('Unable to read the selected image. Please try another image.');
        return;
      }

      setFormData((previous) => ({
        ...previous,
        attachment: {
          name: file.name,
          type: file.type,
          data: reader.result,
        },
      }));
      setSubmitError('');
    };
    reader.onerror = () => {
      setIsReadingImage(false);
      setSubmitError('Unable to read the selected image. Please try another image.');
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAttachment = () => {
    setFormData((previous) => ({ ...previous, attachment: null }));
    if (attachmentInputRef.current) {
      attachmentInputRef.current.value = '';
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!formData.category) {
      setCategoryError('Select a category before submitting.');
      categoryTriggerRef.current?.focus();
      return;
    }

    if (!isEditing && intakeOpen !== true) {
      setSubmitError(settingsError || 'Complaint submissions are temporarily paused. Please try again later.');
      return;
    }

    if (!isEditing) {
      setSubmitError('');
      setIsSubmitConfirmationOpen(true);
      return;
    }

    await saveGrievance();
  };

  const saveGrievance = async () => {
    setIsSubmitting(true);
    setSubmitError('');

    let savedGrievance;
    try {
      savedGrievance = await onSubmit?.(formData);
      if (!savedGrievance) {
        throw new Error(`Unable to ${isEditing ? 'update' : 'save'} your grievance. Please try again.`);
      }
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : 'Unable to save your grievance. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }

    if (savedGrievance && isEditing) {
      onUpdateSuccess?.(savedGrievance);
    } else if (savedGrievance) {
      setIsSubmitConfirmationOpen(false);
      setSubmittedGrievance(savedGrievance);
    }
  };

  const handleCategoryKeyDown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      if (!categoryDropdownOpen) {
        setActiveCategoryIndex(Math.max(0, categories.indexOf(formData.category)));
        setCategoryDropdownOpen(true);
      } else {
        setActiveCategoryIndex((current) =>
          (current + direction + categories.length) % categories.length,
        );
      }
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      setActiveCategoryIndex(event.key === 'Home' ? 0 : categories.length - 1);
      setCategoryDropdownOpen(true);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!categoryDropdownOpen) {
        setActiveCategoryIndex(Math.max(0, categories.indexOf(formData.category)));
        setCategoryDropdownOpen(true);
      } else {
        setFormData((previous) => ({
          ...previous,
          category: categories[activeCategoryIndex],
        }));
        setCategoryError('');
        setCategoryDropdownOpen(false);
      }
    } else if (event.key === 'Escape' && categoryDropdownOpen) {
      event.preventDefault();
      setCategoryDropdownOpen(false);
    }
  };

  const selectCategory = (category, index) => {
    setFormData((previous) => ({ ...previous, category }));
    setActiveCategoryIndex(index);
    setCategoryError('');
    setCategoryDropdownOpen(false);
  };

  return (
    <PageContainer
      className={`submit-grievance-page${embedded ? ' submit-grievance-page--embedded' : ''}`}
      aria-labelledby={embedded ? 'submit-grievance-title' : undefined}
    >
      {!embedded && (
      <header className="submit-grievance-header" data-scroll-reveal>
        <div>
          <span className="submit-grievance-brand">WMSU CampusCare</span>
          <span className="submit-grievance-subtitle">Student Grievance &amp; Redressal Portal</span>
        </div>
        <button type="button" className="submit-back-button" onClick={onCancel}>
          {isEditing ? 'Back to My Grievances' : 'Back to dashboard'}
        </button>
      </header>
      )}

      <section className="submit-grievance-card" data-scroll-reveal>
        <div className="submit-grievance-heading">
          <span className="submit-eyebrow">{isEditing ? 'UPDATE SUBMISSION' : 'NEW SUBMISSION'}</span>
          <h1 id="submit-grievance-title">{isEditing ? 'Edit your grievance' : 'File a grievance'}</h1>
          <p>{isEditing
            ? `Update the details for ${editingGrievance.id} while it is waiting in the queue.`
            : 'Share the details of your concern. Your submission will be handled confidentially.'}</p>
          {settingsError && (
            <p className="submit-error" role="alert">
              Unable to check whether complaint submissions are open: {settingsError}
            </p>
          )}
          {intakeOpen === false && !settingsError && (
            <p className="submit-error" role="status">
              Complaint submissions are temporarily paused. Please try again later.
            </p>
          )}
          {intakeOpen === null && <p className="submit-account" role="status">Checking complaint intake…</p>}
        </div>

        {submitError && (
          <div className="submit-error" role="alert">
            {submitError}
          </div>
        )}
        {isEditing && submittedGrievance && (
          <div className="submit-success" role="status">
            Your grievance was updated successfully.
          </div>
        )}

        <form className="submit-grievance-form" onSubmit={handleSubmit}>
          <div className="submit-form-grid">
            <div className="submit-field">
              <span id="submit-category-label">Category</span>
              <div className="submit-category-control" ref={categoryDropdownRef}>
                <button
                  type="button"
                  className={`submit-category-trigger${categoryDropdownOpen ? ' is-open' : ''}`}
                  ref={categoryTriggerRef}
                  role="combobox"
                  aria-labelledby="submit-category-label"
                  aria-haspopup="listbox"
                  aria-expanded={categoryDropdownOpen}
                  aria-controls={categoryDropdownOpen ? 'submit-category-options' : undefined}
                  aria-activedescendant={categoryDropdownOpen ? `submit-category-option-${activeCategoryIndex}` : undefined}
                  aria-required="true"
                  aria-invalid={Boolean(categoryError)}
                  aria-describedby={categoryError ? 'submit-category-error' : undefined}
                  onClick={() => {
                    if (!categoryDropdownOpen) {
                      setActiveCategoryIndex(Math.max(0, categories.indexOf(formData.category)));
                    }
                    setCategoryDropdownOpen((open) => !open);
                  }}
                  onKeyDown={handleCategoryKeyDown}
                >
                  <span>{formData.category || 'Select a category'}</span>
                  <svg
                    className="submit-category-chevron"
                    viewBox="0 0 20 20"
                    aria-hidden="true"
                  >
                    <path d="m5 7.5 5 5 5-5" />
                  </svg>
                </button>
                {categoryDropdownOpen && (
                  <div
                    className="submit-category-options"
                    id="submit-category-options"
                    role="listbox"
                    aria-label="Categories"
                  >
                    {categories.map((category, index) => (
                      <button
                        key={category}
                        type="button"
                        className={`submit-category-option${activeCategoryIndex === index ? ' is-active' : ''}`}
                        id={`submit-category-option-${index}`}
                        role="option"
                        aria-selected={formData.category === category}
                        onMouseMove={() => setActiveCategoryIndex(index)}
                        onClick={() => selectCategory(category, index)}
                      >
                       {category}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {categoryError && (
                <span className="submit-field-error" id="submit-category-error" role="alert">
                  {categoryError}
                </span>
              )}
            </div>

            <label className="submit-field submit-field-full">
              <span>Subject</span>
              <input
                name="title"
                value={formData.title}
                onChange={handleChange}
                maxLength={120}
                placeholder="Briefly describe your concern"
                required
              />
            </label>

            <div className="submit-field submit-field-full submit-urgency-field">
              <span>Urgency level</span>
              <div className="submit-urgency-options" role="group" aria-label="Choose an urgency level">
                {URGENCY_LEVELS.map((level) => (
                  <button
                    key={level.value}
                    type="button"
                    aria-pressed={formData.urgency === level.value}
                    aria-label={`${level.value}, ${level.label}: ${level.description}`}
                    className="submit-urgency-option"
                    onClick={() => setFormData((previous) => ({
                      ...previous,
                      urgency: level.value,
                    }))}
                  >
                    <span>{level.value} · {level.label}</span>
                    <small>{level.description}</small>
                  </button>
                ))}
              </div>
              <small>1 is least urgent; 4 is most urgent. Choose based on impact and time sensitivity.</small>
            </div>

            <label className="submit-field submit-field-full">
              <span>Location (optional)</span>
              <input
                name="location"
                value={formData.location}
                onChange={handleChange}
                maxLength={120}
                placeholder="Building, office, or campus area"
              />
            </label>

            <label className="submit-field submit-field-full">
              <span>Details</span>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleChange}
                rows={6}
                maxLength={3000}
                placeholder="Explain what happened, when it happened, and what support you need."
                required
              />
              <small>{formData.description.length}/3000 characters</small>
            </label>

            <div className="submit-field submit-field-full">
              <label htmlFor="grievance-attachment">Picture (optional)</label>
              <label className="submit-file-picker" htmlFor="grievance-attachment">
                <span className="submit-file-picker-button">
                  {formData.attachment ? 'Change picture' : 'Choose a picture'}
                </span>
                <span className="submit-file-picker-status" aria-live="polite">
                  {formData.attachment?.name || 'No picture selected'}
                </span>
                <input
                  ref={attachmentInputRef}
                  id="grievance-attachment"
                  className="submit-image-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  aria-describedby="grievance-attachment-help"
                  onChange={handleAttachmentChange}
                />
              </label>
              <small id="grievance-attachment-help">JPEG, PNG, WebP, or GIF. Maximum size: 2 MB.</small>
              {formData.attachment && (
                <div className="submit-image-preview">
                  <img
                    src={formData.attachment.data}
                    alt="Selected grievance attachment"
                    width="160"
                    height="160"
                  />
                  <div>
                    <span>{formData.attachment.name}</span>
                    <button type="button" onClick={handleRemoveAttachment}>
                      Remove picture
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {!isEditing && (
            <label className="submit-confirmation">
              <input
                type="checkbox"
                name="confirmAccurate"
                checked={formData.confirmAccurate}
                onChange={handleChange}
                required
              />
              <span>I confirm that the information provided is accurate to the best of my knowledge.</span>
            </label>
          )}

          <div className="submit-form-actions">
            <button type="button" className="submit-cancel-button" onClick={onCancel}>
              Cancel
            </button>
            <button
              type="submit"
              className="submit-send-button"
              disabled={(!isEditing && intakeOpen !== true) || isSubmitting || isReadingImage}
            >
              {(!isEditing && intakeOpen === false)
                ? 'Intake paused'
                : isReadingImage
                  ? 'Loading picture…'
                  : isSubmitting
                    ? isEditing ? 'Saving…' : 'Submitting…'
                    : isEditing ? 'Save changes' : 'Submit grievance'}
            </button>
          </div>
        </form>
      </section>
      {submittedGrievance && !isEditing && (
        <ConfirmationModal
          ticketId={`#${submittedGrievance.id}`}
          assignedDepartment={submittedGrievance.category}
          onClose={onCancel}
          onReturnDashboard={onCancel}
          onViewTickets={onViewTickets}
        />
      )}
      {isSubmitConfirmationOpen && !isEditing && (
        <ConfirmationModal
          mode="submit-confirmation"
          isSubmitting={isSubmitting}
          error={submitError}
          onClose={() => {
            if (!isSubmitting) setIsSubmitConfirmationOpen(false);
          }}
          onConfirm={saveGrievance}
        />
      )}
    </PageContainer>
  );
}
