import type { HTMLAttributes, MouseEventHandler, ReactNode } from 'react';

interface SurfaceProps extends HTMLAttributes<HTMLElement> {
  as?: 'div' | 'button';
  children: ReactNode;
  interactable?: boolean;
  selected?: boolean;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  onClick?: MouseEventHandler<HTMLElement>;
}

export default function Surface({
  as = 'div',
  children,
  className = '',
  interactable = false,
  selected = false,
  type = 'button',
  ...props
}: SurfaceProps) {
  const classes = [
    'haven-surface',
    interactable ? 'haven-surface--interactable' : '',
    selected ? 'haven-surface--selected' : '',
    className,
  ].filter(Boolean).join(' ');

  if (as === 'button') {
    return (
      <button
        {...props as React.ButtonHTMLAttributes<HTMLButtonElement>}
        type={type}
        className={classes}
        data-selected={selected || undefined}
        aria-pressed={selected || undefined}
      >
        {children}
      </button>
    );
  }

  return <div {...props as React.HTMLAttributes<HTMLDivElement>} className={classes}>{children}</div>;
}
