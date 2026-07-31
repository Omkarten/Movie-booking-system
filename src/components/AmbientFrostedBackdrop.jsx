import React from "react";
import { motion } from "framer-motion";

// Movie Ambient Color Palettes
const movieColorPalettes = {
  "Oppenheimer": { left: "#f97316", center: "#eab308", right: "#ef4444" },
  "Avengers: Endgame": { left: "#a855f7", center: "#3b82f6", right: "#ef4444" },
  "Interstellar": { left: "#0284c7", center: "#38bdf8", right: "#a855f7" },
  "Dune: Part Two": { left: "#ea580c", center: "#eab308", right: "#b45309" },
  "The Dark Knight": { left: "#1e3a8a", center: "#38bdf8", right: "#0284c7" },
  "Deadpool & Wolverine": { left: "#dc2626", center: "#eab308", right: "#2563eb" },
  "Alien: Romulus": { left: "#059669", center: "#0284c7", right: "#10b981" },
  "Inside Out 2": { left: "#f59e0b", center: "#ec4899", right: "#3b82f6" },
  "Gladiator II": { left: "#991b1b", center: "#d97706", right: "#b45309" },
  "Joker: Folie à Deux": { left: "#16a34a", center: "#dc2626", right: "#9333ea" },
  "Wicked": { left: "#16a34a", center: "#ec4899", right: "#059669" },
  "Moana 2": { left: "#0284c7", center: "#f59e0b", right: "#06b6d4" },
  "Spider-Man: Across the Spider-Verse": { left: "#dc2626", center: "#9333ea", right: "#2563eb" },
  "Top Gun: Maverick": { left: "#d97706", center: "#2563eb", right: "#dc2626" },
  "The Godfather": { left: "#78350f", center: "#d97706", right: "#b45309" },
  "Pulp Fiction": { left: "#eab308", center: "#dc2626", right: "#64748b" },
  "The Matrix": { left: "#16a34a", center: "#22c55e", right: "#15803d" },
  "Fight Club": { left: "#ec4899", center: "#6366f1", right: "#dc2626" },
  "The Shawshank Redemption": { left: "#0284c7", center: "#475569", right: "#38bdf8" },
  "Inception": { left: "#2563eb", center: "#475569", right: "#d97706" }
};

const defaultPalette = { left: "#3b82f6", center: "#a855f7", right: "#ec4899" };

function AmbientFrostedBackdrop({ movieTitle }) {
  const colors = movieColorPalettes[movieTitle] || defaultPalette;

  return (
    <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden select-none">
      {/* 1. Left Accent Glowing Orb */}
      <motion.div
        initial={{ opacity: 0.5, scale: 1 }}
        animate={{ opacity: [0.45, 0.65, 0.45], scale: [0.95, 1.15, 0.95] }}
        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -top-32 -left-32 w-[650px] h-[650px] rounded-full blur-[110px]"
        style={{ backgroundColor: colors.left }}
      />

      {/* 2. Center Accent Glowing Orb */}
      <motion.div
        initial={{ opacity: 0.4, scale: 1 }}
        animate={{ opacity: [0.4, 0.6, 0.4], scale: [1, 1.2, 1] }}
        transition={{ duration: 9, repeat: Infinity, ease: "easeInOut", delay: 1 }}
        className="absolute top-1/4 left-1/3 w-[700px] h-[700px] rounded-full blur-[130px]"
        style={{ backgroundColor: colors.center }}
      />

      {/* 3. Right Accent Glowing Orb */}
      <motion.div
        initial={{ opacity: 0.5, scale: 1 }}
        animate={{ opacity: [0.45, 0.65, 0.45], scale: [0.95, 1.15, 0.95] }}
        transition={{ duration: 8, repeat: Infinity, ease: "easeInOut", delay: 2 }}
        className="absolute -top-32 -right-32 w-[650px] h-[650px] rounded-full blur-[110px]"
        style={{ backgroundColor: colors.right }}
      />

      {/* Dark Frosted Glass Overlay (Permits Glow to Shine Through While Keeping Text Perfectly Crisp) */}
      <div className="absolute inset-0 bg-black/65 backdrop-blur-2xl" />
    </div>
  );
}

export default AmbientFrostedBackdrop;
