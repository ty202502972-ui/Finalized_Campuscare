const STATUS_PROGRESS = {
  Submitted: { index: 0, tone: 'blue' },
  'Under Review': { index: 1, tone: 'amber' },
  'In Progress': { index: 2, tone: 'violet' },
  'Need More Information': { index: 3, tone: 'orange' },
  Resolved: { index: 3, tone: 'emerald' },
  Rejected: { index: 3, tone: 'rose' },
  Withdrawn: { index: 3, tone: 'slate' },
  Closed: { index: 3, tone: 'slate' },
};

const STEP_TONES = {
  Submitted: 'blue',
  'Under Review': 'amber',
  'In Progress': 'violet',
  'Need More Info': 'orange',
  Resolved: 'emerald',
  Rejected: 'rose',
  Withdrawn: 'slate',
  Closed: 'slate',
};

const TERMINAL_STEP = {
  'Need More Information': 'Need More Info',
  Rejected: 'Rejected',
  Withdrawn: 'Withdrawn',
  Closed: 'Closed',
};

export const getComplaintProgress = (status) => {
  const progress = STATUS_PROGRESS[status];
  return {
    steps: [
      'Submitted',
      'Under Review',
      'In Progress',
      TERMINAL_STEP[status] || 'Resolved',
    ],
    progressIndex: progress?.index ?? -1,
    tone: progress?.tone || 'slate',
  };
};

export const getComplaintStepTone = (step) => STEP_TONES[step] || 'slate';

export const PROGRESS_TONE_COLORS = {
  blue: '#2563eb',
  amber: '#d97706',
  violet: '#7c3aed',
  orange: '#ea580c',
  emerald: '#16a34a',
  rose: '#e11d48',
  slate: '#64748b',
};

export const PROGRESS_TONE_CLASSES = {
  blue: {
    bar: 'bg-blue-600',
    badge: 'border-blue-200 bg-blue-100 text-blue-800',
    label: 'text-blue-800',
    ring: 'ring-blue-300',
  },
  amber: {
    bar: 'bg-amber-500',
    badge: 'border-amber-200 bg-amber-100 text-amber-900',
    label: 'text-amber-900',
    ring: 'ring-amber-300',
  },
  violet: {
    bar: 'bg-violet-600',
    badge: 'border-violet-200 bg-violet-100 text-violet-800',
    label: 'text-violet-800',
    ring: 'ring-violet-300',
  },
  orange: {
    bar: 'bg-orange-600',
    badge: 'border-orange-200 bg-orange-100 text-orange-900',
    label: 'text-orange-900',
    ring: 'ring-orange-300',
  },
  emerald: {
    bar: 'bg-emerald-600',
    badge: 'border-emerald-200 bg-emerald-100 text-emerald-800',
    label: 'text-emerald-800',
    ring: 'ring-emerald-300',
  },
  rose: {
    bar: 'bg-rose-600',
    badge: 'border-rose-200 bg-rose-100 text-rose-800',
    label: 'text-rose-800',
    ring: 'ring-rose-300',
  },
  slate: {
    bar: 'bg-slate-600',
    badge: 'border-slate-200 bg-slate-100 text-slate-800',
    label: 'text-slate-700',
    ring: 'ring-slate-300',
  },
};
