import React, { useEffect, useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import SilverScreenLogo from "./SilverScreenLogo";

function SplashScreen({ onComplete }) {
  const [stage, setStage] = useState("logo-in"); // 'logo-in' -> 'logo-out' -> 'complete'
  const [isVideoReady, setIsVideoReady] = useState(false);
  const videoRef = useRef(null);

  // Auto-play Video on mount
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.play().catch(() => {
        setIsVideoReady(true);
      });
    }
  }, []);

  // Single Linear Master Timeline (3 Seconds Total)
  useEffect(() => {
    // 1.5s: Start fading out logo & video to black
    const t1 = setTimeout(() => {
      setStage("logo-out");
    }, 1500);

    // 2.7s: Stage complete (overlay blackout)
    const t2 = setTimeout(() => {
      setStage("complete");
    }, 2700);

    // 3.0s: Unmount splash overlay and reveal website
    const t3 = setTimeout(() => {
      if (onComplete) onComplete();
    }, 3000);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [onComplete]);

  const handleVideoReady = () => {
    setIsVideoReady(true);
  };

  const isVideoVisible = stage === "logo-in" && isVideoReady;

  return (
    <AnimatePresence>
      {stage !== "complete" && (
        <motion.div
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5, ease: "easeInOut" }}
          onClick={() => onComplete && onComplete()}
          className="fixed inset-0 z-[9999] bg-black flex flex-col items-center justify-center select-none overflow-hidden cursor-pointer"
          title="Click anywhere to skip intro"
        >
          {/* Topographic Video Layer */}
          <motion.video
            ref={videoRef}
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            onLoadedData={handleVideoReady}
            onCanPlay={handleVideoReady}
            initial={{ opacity: 0 }}
            animate={{ opacity: isVideoVisible ? 0.65 : 0 }}
            transition={{ duration: 1.0, ease: "easeInOut" }}
            className="absolute inset-0 w-full h-full object-cover mix-blend-screen pointer-events-none"
          >
            <source src="/assets/topographic-bg.mp4" type="video/mp4" />
          </motion.video>

          {/* Radial Ambient Dark Vignette Overlay */}
          <div className="absolute inset-0 bg-radial from-transparent via-black/40 to-black pointer-events-none" />

          {/* Extra Large Logo Container */}
          <motion.div
            initial={{ opacity: 0, scale: 0.75, filter: "blur(12px)" }}
            animate={
              stage === "logo-in"
                ? { opacity: 1, scale: 1.12, filter: "blur(0px)" }
                : { opacity: 0, scale: 1.22, filter: "blur(10px)" }
            }
            transition={{ duration: 1.0, ease: "easeInOut" }}
            className="flex flex-col items-center space-y-6 relative z-10"
          >
            <SilverScreenLogo size="xl" showTagline={true} />

            {/* Glowing Pulse Ring */}
            <motion.div
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: [0, 0.7, 0], scale: [0.8, 1.5, 2.0] }}
              transition={{ duration: 2.0, repeat: Infinity, ease: "easeOut" }}
              className="absolute w-72 h-72 rounded-full border border-white/30 blur-sm pointer-events-none"
            />
          </motion.div>

          {/* Skip Intro Badge */}
          <div className="absolute bottom-6 right-6 text-[10px] uppercase font-mono tracking-widest text-zinc-500 hover:text-white transition-colors">
            Click anywhere to skip intro →
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default SplashScreen;
