// Motion tokens aligned with CivicPulse design guidelines (B7)
export const CIVIC_EASE = [0.22, 1, 0.36, 1];
export const DURATION_LAYOUT = 0.5;
export const DURATION_HOVER = 0.3;

export const pageTransitionVariants = {
  initial: { opacity: 0, y: 12 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: DURATION_LAYOUT, ease: CIVIC_EASE },
  },
  exit: {
    opacity: 0,
    y: -8,
    transition: { duration: 0.25, ease: CIVIC_EASE },
  },
};

export const modalOverlayVariants = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: { duration: DURATION_HOVER, ease: CIVIC_EASE },
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.2, ease: CIVIC_EASE },
  },
};

export const modalContentVariants = {
  initial: { opacity: 0, scale: 0.96, y: 16 },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: DURATION_LAYOUT, ease: CIVIC_EASE },
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 8,
    transition: { duration: 0.25, ease: CIVIC_EASE },
  },
};

export const mobileMenuDrawerVariants = {
  initial: { opacity: 0, y: -16 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: DURATION_LAYOUT, ease: CIVIC_EASE },
  },
  exit: {
    opacity: 0,
    y: -12,
    transition: { duration: 0.25, ease: CIVIC_EASE },
  },
};

// Staggered item arrival: 24px (Spacing-300) up, 60ms step capped at 400ms total
export function getStaggeredItemProps(index, totalCount) {
  const step = totalCount > 1 ? Math.min(0.06, 0.34 / Math.max(1, totalCount - 1)) : 0;
  return {
    initial: { opacity: 0, y: 24 },
    animate: {
      opacity: 1,
      y: 0,
      transition: {
        duration: DURATION_LAYOUT,
        delay: Math.min(0.4, index * step),
        ease: CIVIC_EASE,
      },
    },
  };
}

export const toastVariants = {
  initial: { opacity: 0, y: 16, scale: 0.96 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: DURATION_LAYOUT, ease: CIVIC_EASE },
  },
  exit: {
    opacity: 0,
    y: 8,
    scale: 0.96,
    transition: { duration: 0.25, ease: CIVIC_EASE },
  },
};
