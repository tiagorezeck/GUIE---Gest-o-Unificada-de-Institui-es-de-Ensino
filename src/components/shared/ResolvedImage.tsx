import React from 'react';
import { useResolvedMediaUrl } from '../../services/offlineStorage';

interface ResolvedImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string;
  fallbackSrc?: string;
}

export const ResolvedImage: React.FC<ResolvedImageProps> = ({
  src,
  fallbackSrc,
  alt,
  ...rest
}) => {
  const resolved = useResolvedMediaUrl(src);
  const finalSrc = resolved || (!src?.startsWith('offline-media://') ? src : '') || fallbackSrc || '';
  return <img src={finalSrc} alt={alt || ''} {...rest} />;
};
