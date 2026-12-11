import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'title'> {
  label: string;
  children: ReactNode;
}

export default function IconButton({ label, children, className = '', type = 'button', ...props }: IconButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className={`haven-icon-button ${className}`.trim()}
      aria-label={label}
      title={label}
    >
      {children}
    </button>
  );
}

