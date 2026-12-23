import React, { memo } from 'react';

interface AdSlotContainerProps {
  slotId: string;
  heightPx?: number;
  className?: string;
  children?: React.ReactNode;
}

/**
 * Isolated zero-CLS (Cumulative Layout Shift) slot container.
 * Reserves exact height/containment so future ad or sponsor widgets never jump the layout.
 */
export const AdSlotContainer: React.FC<AdSlotContainerProps> = memo(
  ({ slotId, heightPx = 0, className = '', children }) => {
    if (!children && heightPx <= 0) {
      return null;
    }

    return (
      <div
        data-ad-slot={slotId}
        className={`w-full shrink-0 overflow-hidden contain-layout ${className}`}
        style={{
          minHeight: heightPx > 0 ? `${heightPx}px` : undefined,
          contain: 'layout paint size',
        }}
      >
        {children}
      </div>
    );
  }
);

AdSlotContainer.displayName = 'AdSlotContainer';
