// ============================================
// JPID PUBLIC SCHOOL — Button Component
// ============================================

import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import './Button.css';

type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'outline' | 'outline-light' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonBaseProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  iconOnly?: boolean;
  children: ReactNode;
  className?: string;
  id?: string;
}

interface ButtonAsButton extends ButtonBaseProps {
  as?: 'button';
  href?: never;
  to?: never;
  type?: 'button' | 'submit' | 'reset';
  onClick?: () => void;
  disabled?: boolean;
}

interface ButtonAsLink extends ButtonBaseProps {
  as: 'link';
  to: string;
  href?: never;
  type?: never;
  onClick?: never;
  disabled?: never;
}

interface ButtonAsAnchor extends ButtonBaseProps {
  as: 'a';
  href: string;
  to?: never;
  type?: never;
  onClick?: never;
  disabled?: never;
}

type ButtonProps = ButtonAsButton | ButtonAsLink | ButtonAsAnchor;

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  iconOnly = false,
  children,
  className = '',
  id,
  ...props
}: ButtonProps) {
  const classes = [
    'btn',
    `btn--${variant}`,
    `btn--${size}`,
    fullWidth && 'btn--full',
    iconOnly && 'btn--icon',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (props.as === 'link') {
    return (
      <Link to={props.to} className={classes} id={id}>
        {children}
      </Link>
    );
  }

  if (props.as === 'a') {
    return (
      <a href={props.href} className={classes} id={id} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  }

  return (
    <button
      id={id}
      type={props.type ?? 'button'}
      className={classes}
      onClick={props.onClick}
      disabled={props.disabled}
    >
      {children}
    </button>
  );
}
