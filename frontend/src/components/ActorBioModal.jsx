import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FaTimes, FaTrophy } from "react-icons/fa";
import { getActorBio, getActorInitials } from "../utils/actorPhotos";

function ActorBioModal({ actorName, onClose }) {
  if (!actorName) return null;

  const actor = getActorBio(actorName);
  const initials = getActorInitials(actorName);

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-md">
        {/* Backdrop click to close */}
        <div className="absolute inset-0" onClick={onClose} />

        {/* Glassy Rectangle Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 20 }}
          transition={{ type: "spring", damping: 25, stiffness: 300 }}
          className="relative z-10 w-full max-w-lg bg-zinc-950/92 border border-zinc-800 rounded-3xl p-6 sm:p-8 backdrop-blur-3xl shadow-[0_25px_70px_rgba(0,0,0,0.95)] overflow-hidden text-zinc-100"
        >
          {/* Top Right Close Button */}
          <button
            onClick={onClose}
            className="absolute top-5 right-5 w-9 h-9 rounded-full bg-zinc-900 border border-zinc-700 flex items-center justify-center text-zinc-400 hover:text-white hover:bg-zinc-800 transition-all duration-150 z-20"
          >
            <FaTimes />
          </button>

          {/* Ambient Glow behind card */}
          <div className="absolute -top-20 -left-20 w-60 h-60 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-20 -right-20 w-60 h-60 bg-blue-500/15 rounded-full blur-3xl pointer-events-none" />

          {/* Layout Grid */}
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 relative z-10">
            {/* Actor Initials Badge */}
            <div className="relative shrink-0">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-gradient-to-br from-zinc-800 via-zinc-900 to-black border-2 border-emerald-500/50 shadow-xl flex items-center justify-center text-emerald-400 font-black text-3xl font-mono tracking-wider select-none">
                {initials}
              </div>
              <div className="absolute -bottom-2 -right-2 bg-emerald-500 text-black text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider shadow-md">
                Verified
              </div>
            </div>

            {/* Details */}
            <div className="space-y-3 text-center sm:text-left flex-1">
              <div>
                <h3 className="text-2xl font-black text-white tracking-tight leading-tight">
                  {actorName}
                </h3>
                <span className="text-xs font-bold text-emerald-400 font-mono block mt-0.5">
                  {actor.role}
                </span>
              </div>

              {/* Accolades Badge */}
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px] font-bold">
                <FaTrophy className="text-amber-400 text-xs shrink-0" />
                <span>{actor.accolades}</span>
              </div>

              {/* Bio Paragraph */}
              <p className="text-xs text-zinc-300 leading-relaxed font-normal">
                {actor.bio}
              </p>

              {/* Top Filmography */}
              {actor.topMovies && actor.topMovies.length > 0 && (
                <div className="pt-2">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 block mb-1.5">
                    Featured Filmography:
                  </span>
                  <div className="flex flex-wrap gap-1.5 justify-center sm:justify-start">
                    {actor.topMovies.map((m, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-0.5 rounded-md bg-zinc-900 border border-zinc-800 text-[11px] font-semibold text-zinc-200"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

export default ActorBioModal;
