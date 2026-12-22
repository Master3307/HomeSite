import RollingText from '../RollingText'

/** A whole number, written the visitor's way, that rolls when it changes. */
export default function RollingNumber({ value, locale = undefined, className = '' }) {
  return <RollingText text={Math.max(0, Math.round(Number(value) || 0)).toLocaleString(locale)} className={className} />
}
