import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FaCheckCircle, FaExclamationTriangle, FaInfoCircle, FaTimesCircle, FaTimes } from "react-icons/fa";
import { useBooking } from "../context/BookingContext";

function EventToastContainer() {
  const { toasts, removeToast } = useBooking();

  const getIcon = (type) => {
    switch (type) {
      case "success":
        return <FaCheckCircle className="text-emerald-400 text-lg shrink-0" />;
      case "warning":
        return <FaExclamationTriangle className="text-amber-400 text-lg shrink-0" />;
      case "error":
        return <FaTimesCircle className="text-red-400 text-lg shrink-0" />;
      default:
        return <FaInfoCircle className="text-blue-400 text-lg shrink-0" />;
    }
  };

  const getBorder = (type) => {
    switch (type) {
      case "success":
        return "border-emerald-500/50 bg-emerald-950/80 shadow-emerald-950/50";
      case "warning":
        return "border-amber-500/50 bg-amber-950/80 shadow-amber-950/50";
      case "error":
        return "border-red-500/50 bg-red-950/80 shadow-red-950/50";
      default:
        return "border-blue-500/50 bg-slate-900/90 shadow-blue-950/50";
    }
  };

  return (
    <div className="fixed top-20 right-6 z-50 flex flex-col gap-3 max-w-sm w-full pointer-events-none">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, x: 50, scale: 0.9 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 50, scale: 0.8 }}
            transition={{ type: "spring", stiffness: 350, damping: 25 }}
            className={`pointer-events-auto p-4 rounded-2xl glass-panel border ${getBorder(
              toast.type
            )} shadow-xl flex items-start gap-3 relative overflow-hidden group`}
          >
            {/* Ambient Shimmer Light */}
            <div className="absolute -top-12 -left-12 w-24 h-24 rounded-full bg-white/10 blur-xl pointer-events-none" />

            {getIcon(toast.type)}

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-white tracking-wide truncate">
                  {toast.title}
                </h4>
                <span className="text-[10px] font-mono text-slate-400 shrink-0">
                  {toast.timestamp}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                {toast.message}
              </p>
            </div>

            <button
              onClick={() => removeToast(toast.id)}
              className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
            >
              <FaTimes className="text-xs" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export default EventToastContainer;
