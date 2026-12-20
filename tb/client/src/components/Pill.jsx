export default function Pill({ cls = 'muted', children }) {
  return <span className={`pill ${cls}`}>{children}</span>;
}
