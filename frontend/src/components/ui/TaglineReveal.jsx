import React, { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CIVIC_EASE } from "../../utils/motion";

function RevealWord({ word, index, shouldReduceMotion }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(Boolean(shouldReduceMotion));

  useEffect(() => {
    if (shouldReduceMotion) {
      setVisible(true);
      return undefined;
    }

    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.unobserve(entry.target);
          }
        });
      },
      {
        rootMargin: "0px 0px -18% 0px",
        threshold: 0.6,
      }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [shouldReduceMotion]);

  if (shouldReduceMotion) {
    return <span className="inline-block text-civic-navy">{word}</span>;
  }

  return (
    <motion.span
      ref={ref}
      initial={false}
      animate={{
        opacity: visible ? 1 : 0.25,
      }}
      transition={{
        duration: 0.5,
        delay: Math.min(0.28, (index % 8) * 0.035),
        ease: CIVIC_EASE,
      }}
      className="inline-block text-civic-navy"
    >
      {word}
    </motion.span>
  );
}

export function TaglineReveal({ lines = [], className = "" }) {
  const shouldReduceMotion = useReducedMotion();
  let runningIndex = 0;

  return (
    <div className={`max-w-[680px] ${className}`}>
      <h2 className="heading-3 sm:heading-2 text-civic-navy">
        {lines.map((line, lineIdx) => {
          const words = line.trim().split(/\s+/);
          return (
            <span key={lineIdx} className="block">
              {words.map((word, wordIdx) => {
                const idx = runningIndex++;
                return (
                  <React.Fragment key={`${lineIdx}-${wordIdx}`}>
                    <RevealWord
                      word={word}
                      index={idx}
                      shouldReduceMotion={shouldReduceMotion}
                    />
                    {wordIdx < words.length - 1 ? " " : ""}
                  </React.Fragment>
                );
              })}
            </span>
          );
        })}
      </h2>
    </div>
  );
}
