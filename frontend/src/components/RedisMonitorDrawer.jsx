import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FaTimes, FaDatabase, FaLock, FaBolt, FaTrashAlt, FaClock } from "react-icons/fa";
import { useBooking } from "../context/BookingContext";
import { apiService } from "../services/api";

function RedisMonitorDrawer() {
  const { isRedisDrawerOpen, setIsRedisDrawerOpen, redisStats, refreshUserData, addToast } = useBooking();

  const handlePurge = () => {
    apiService.purgeRedisCache();
    refreshUserData();
    addToast("info", "Redis Memory Reset", "All Redis cache keys and distributed locks cleared.");
  };

  return (
    <AnimatePresence>
      {isRedisDrawerOpen && (
        <>
          {/* Dark Blurred Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsRedisDrawerOpen(false)}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md"
          />

          {/* Glassmorphic Slide-over Drawer */}
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 25, stiffness: 200 }}
            className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-lg glass-panel border-l border-emerald-500/30 p-6 flex flex-col justify-between shadow-2xl shadow-emerald-950/80 overflow-hidden"
          >
            {/* Header */}
            <div>
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 animate-pulse">
                    <FaBolt className="text-xl" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-white flex items-center gap-2">
                      Redis Concurrency Engine
                    </h2>
                    <p className="text-xs text-slate-400">Live In-Memory Cache & Distributed SETNX Locks</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsRedisDrawerOpen(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                >
                  <FaTimes />
                </button>
              </div>

              {/* Cache Stats Telemetry Grid */}
              <div className="grid grid-cols-3 gap-3 my-6">
                <div className="p-3.5 rounded-xl glass-card border border-emerald-500/20 text-center">
                  <div className="text-xs text-slate-400 font-medium">Cache Hits</div>
                  <div className="text-2xl font-black text-emerald-400 mt-1 font-mono">
                    {redisStats?.stats?.hits || 0}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl glass-card border border-amber-500/20 text-center">
                  <div className="text-xs text-slate-400 font-medium">Cache Misses</div>
                  <div className="text-2xl font-black text-amber-400 mt-1 font-mono">
                    {redisStats?.stats?.misses || 0}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl glass-card border border-blue-500/20 text-center">
                  <div className="text-xs text-slate-400 font-medium">Total Locks</div>
                  <div className="text-2xl font-black text-blue-400 mt-1 font-mono">
                    {redisStats?.stats?.locksCount || 0}
                  </div>
                </div>
              </div>

              {/* Active Redis Keys List */}
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center justify-between">
                <span>Active Redis Keys ({redisStats?.activeKeys?.length || 0})</span>
                <span className="text-[10px] text-emerald-400 font-mono">Status: ONLINE</span>
              </h3>

              <div className="space-y-2.5 max-h-[50vh] overflow-y-auto pr-1">
                {(!redisStats?.activeKeys || redisStats.activeKeys.length === 0) ? (
                  <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-white/10 rounded-xl">
                    No active Redis keys or seat locks in memory.
                  </div>
                ) : (
                  redisStats.activeKeys.map((item) => (
                    <motion.div
                      key={item.key}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`p-3 rounded-xl glass-card border text-xs ${
                        item.isLock
                          ? "border-amber-500/40 bg-amber-950/20"
                          : "border-blue-500/30 bg-slate-900/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-mono font-bold text-slate-200 truncate">
                          {item.isLock ? (
                            <FaLock className="text-amber-400 shrink-0 animate-pulse" />
                          ) : (
                            <FaDatabase className="text-blue-400 shrink-0" />
                          )}
                          <span className="truncate">{item.key}</span>
                        </div>
                        {item.ttlSeconds > 0 && (
                          <span className="flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-amber-300 border border-amber-500/30 shrink-0">
                            <FaClock className="text-[9px]" />
                            {item.ttlSeconds}s TTL
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 font-mono text-[11px] text-slate-400 truncate bg-slate-950/70 p-1.5 rounded-lg border border-white/5">
                        {item.valueSnippet}
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            </div>

            {/* Footer Action Controls */}
            <div className="border-t border-white/10 pt-4 mt-6">
              <button
                onClick={handlePurge}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-red-950/50 hover:bg-red-900/60 text-red-300 border border-red-500/30 text-xs font-semibold transition-all duration-300"
              >
                <FaTrashAlt />
                <span>Flush All Redis Keys & Purge Memory</span>
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

export default RedisMonitorDrawer;
