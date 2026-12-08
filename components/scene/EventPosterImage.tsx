import type { ComponentPropsWithoutRef } from 'react';

type Props = ComponentPropsWithoutRef<'img'> & {
  /** Natural detail-page sizing, or dimensions supplied by a thumbnail/picture. */
  layout?: 'natural' | 'fill';
};

/** Event artwork often contains text along every edge. Preserve the complete
 * source at its original proportions, regardless of upload shape or origin. */
export function EventPosterImage({ layout = 'natural', className = '', style, alt = '', ...props }: Props) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- uploaded/remote event origins are not limited to a fixed Next image allowlist
    <img
      decoding="async"
      {...props}
      alt={alt}
      data-event-poster
      className={`block object-contain ${layout === 'natural' ? 'h-auto max-h-[80svh] w-full' : ''} ${className}`.trim()}
      style={{ ...style, objectFit: 'contain', objectPosition: 'center' }}
    />
  );
}
