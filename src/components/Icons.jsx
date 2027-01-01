export function LilyMark({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M24 29C23 20 20 8 15 3c-1 9 2 19 8 26" fill="currentColor" fillOpacity="0.14" />
        <path d="M24 29c1-9 4-20 10-25 0 9-3 19-9 25" />
        <path d="M24 29c5-7 12-13 20-13-4 7-11 13-19 14" fill="currentColor" fillOpacity="0.12" />
        <path d="M24 29c-5-6-12-11-20-11 4 7 11 12 19 13" />
        <path d="M24 29c6-2 13-3 19-1-5 4-12 5-18 3" />
        <path d="M24 29c-6-1-13-1-19 2 5 3 12 3 18 1" />
      </g>
      <g stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
        <path d="M24 29v16" />
        <path d="M24 38c4-4 8-6 12-6" />
        <path d="M24 42c-4-3-7-4-11-4" />
      </g>
      <circle cx="24" cy="29" r="2.3" fill="currentColor" />
    </svg>
  );
}

export function SparkIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M11 2.5c.65 5.35 3.15 7.85 8.5 8.5-5.35.65-7.85 3.15-8.5 8.5-.65-5.35-3.15-7.85-8.5-8.5 5.35-.65 7.85-3.15 8.5-8.5Z"
        fill="currentColor"
      />
      <path
        d="M18.8 15.4c.3 1.9 1.1 2.7 3 3-1.9.3-2.7 1.1-3 3-.3-1.9-1.1-2.7-3-3 1.9-.3 2.7-1.1 3-3Z"
        fill="currentColor"
        opacity="0.65"
      />
    </svg>
  );
}

export function ArrowIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M7 17 17 7M9 7h8v8"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SoundIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 9.6v4.8h3.1l4.2 3.4V6.2L7.1 9.6H4Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M15 9.2c1.3 1.5 1.3 4.1 0 5.6M17.8 6.7c2.7 3 2.7 7.6 0 10.6"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function EqualizerIcon({ className = '' }) {
  return (
    <span className={`eq ${className}`} aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}

export function CloseIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="m6 6 12 12M18 6 6 18"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function OrbitIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="7.5" y="2.8" width="9" height="18.4" rx="4.5" stroke="currentColor" strokeWidth="1.3" />
      <path d="M12 6.6v3.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}
