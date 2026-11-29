import AuthMedia from '../AuthMedia';

interface AvatarProps {
  name: string;
  url?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

function fallbackInitial(name: string): string {
  return Array.from(name.trim())[0]?.toLocaleUpperCase() || '?';
}

export default function Avatar({ name, url, size = 'md', className = '' }: AvatarProps) {
  return (
    <span
      className={`haven-avatar haven-avatar--${size} ${className}`.trim()}
      role="img"
      aria-label={name}
    >
      <span className="haven-avatar__fallback" aria-hidden="true">{fallbackInitial(name)}</span>
      {url ? (
        <AuthMedia
          url={url}
          type="img"
          alt=""
          className="haven-avatar__media"
        />
      ) : null}
    </span>
  );
}

