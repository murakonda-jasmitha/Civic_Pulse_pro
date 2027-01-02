import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CIVIC_EASE } from "../../utils/motion";

export function ScrollReveal({
  children,
  delay = 0,
  className = "",
  as = "div",
}) {
  const shouldReduceMotion = useReducedMotion();
  const Component = motion[as] || motion.div;

  return (
    <Component
      initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 32 }}
      whileInView={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{
        duration: 0.7,
        delay,
        ease: CIVIC_EASE,
      }}
      className={className}
    >
      {children}
    </Component>
  );
}
