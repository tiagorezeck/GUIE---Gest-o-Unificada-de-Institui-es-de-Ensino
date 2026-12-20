import React from 'react';
import { getColaboradorInitials } from '../../../utils/rhEngine';

interface RhAvatarProps {
  name: string;
  avatar?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<RhAvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[10px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

export const RhAvatar: React.FC<RhAvatarProps> = ({ name, avatar, size = 'md', className = '' }) => {
  const [imgError, setImgError] = React.useState(false);

  React.useEffect(() => {
    setImgError(false);
  }, [avatar]);

  if (avatar && !imgError) {
    return (
      <img
        src={avatar}
        alt={name}
        onError={() => setImgError(true)}
        className={`${SIZE_CLASSES[size]} rounded-full object-cover object-top border border-slate-200 bg-slate-100 shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      title={name}
      className={`${SIZE_CLASSES[size]} rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100 font-bold flex items-center justify-center shrink-0 select-none ${className}`}
    >
      {getColaboradorInitials(name)}
    </div>
  );
};
