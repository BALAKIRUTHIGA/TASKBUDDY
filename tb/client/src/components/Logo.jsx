export function LogoMark({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="12" fill="#4F46E5" />
      <circle cx="24" cy="12.5" r="4.5" fill="#fff" />
      <path d="M11 27l9 9 17-17" fill="none" stroke="#5EEAD4" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
export default function Logo({ size = 32 }) {
  return (
    <span className="logo">
      <LogoMark size={size} />
      <span className="logo-word">Task Buddy</span>
    </span>
  );
}
