import './PortalSkeleton.css';

const SkeletonBar = ({ className = '' }) => (
  <span aria-hidden="true" className={`portal-skeleton__bar ${className}`} />
);

function SkeletonCards({ count = 4 }) {
  return (
    <div className="portal-skeleton__cards" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div className="portal-skeleton__card" key={index}>
          <SkeletonBar className="portal-skeleton__label" />
          <SkeletonBar className="portal-skeleton__value" />
          <SkeletonBar className="portal-skeleton__detail" />
        </div>
      ))}
    </div>
  );
}

function SkeletonRows({ count = 4 }) {
  return (
    <div className="portal-skeleton__rows" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div className="portal-skeleton__row" key={index}>
          <SkeletonBar className="portal-skeleton__avatar" />
          <div className="portal-skeleton__row-copy">
            <SkeletonBar className="portal-skeleton__row-title" />
            <SkeletonBar className="portal-skeleton__row-detail" />
          </div>
          <SkeletonBar className="portal-skeleton__tag" />
        </div>
      ))}
    </div>
  );
}

export default function PortalSkeleton({ variant = 'page', label = 'Loading CampusCare' }) {
  if (variant === 'cards') {
    return (
      <div className="portal-skeleton portal-skeleton--content" role="status" aria-label={label}>
        <span className="portal-skeleton__sr-only">{label}</span>
        <SkeletonCards />
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div className="portal-skeleton portal-skeleton--content" role="status" aria-label={label}>
        <span className="portal-skeleton__sr-only">{label}</span>
        <SkeletonRows count={5} />
      </div>
    );
  }

  if (variant === 'student-cases') {
    return (
      <div className="portal-skeleton portal-skeleton--content" role="status" aria-label={label}>
        <span className="portal-skeleton__sr-only">{label}</span>
        <SkeletonRows count={3} />
      </div>
    );
  }

  return (
    <div className="portal-skeleton portal-skeleton--page" role="status" aria-label={label}>
      <span className="portal-skeleton__sr-only">{label}</span>
      <aside className="portal-skeleton__sidebar" aria-hidden="true">
        <SkeletonBar className="portal-skeleton__brand" />
        <div className="portal-skeleton__nav">
          {Array.from({ length: 6 }, (_, index) => <SkeletonBar className="portal-skeleton__nav-item" key={index} />)}
        </div>
      </aside>
      <main className="portal-skeleton__main" aria-hidden="true">
        <div className="portal-skeleton__page-heading">
          <SkeletonBar className="portal-skeleton__heading" />
          <SkeletonBar className="portal-skeleton__subheading" />
        </div>
        <SkeletonCards />
        <SkeletonRows />
      </main>
    </div>
  );
}
