/** Sentinel's mark: three accounts in a loop, the simplest laundering cycle. */
export function Mark() {
  return (
    <svg className="c-mark" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" strokeWidth="1.2" opacity=".5" />
      <path d="M12 5.5 L18 16 L6 16 Z" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="12" cy="5.5" r="2" fill="currentColor" />
      <circle cx="18" cy="16" r="2" fill="currentColor" />
      <circle cx="6" cy="16" r="2" fill="#ff5c63" />
    </svg>
  );
}
