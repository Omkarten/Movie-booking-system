import React from "react";
import { FaUser, FaCheck } from "react-icons/fa";

function Seat({ seat, isSelected, onToggle, currentUser }) {
  const isLockedByMe = seat.status === "locked" && seat.lockedBy === currentUser;
  const isLockedByOther = seat.status === "locked" && seat.lockedBy && seat.lockedBy !== currentUser;
  const isBooked = seat.status === "booked";

  // Strict 3 Color Rules:
  // ⚪ Pure Solid Opaque White = Available Seat (Ultra High Contrast, Crisp Black Text)
  // 🟢 Emerald Green = Selected or Locked by You (STRICTLY KEPT GREEN!)
  // 🔴 Crimson Red = Already Booked / Locked by Others

  const isUserSelected = isSelected || isLockedByMe;

  let styleClasses = "bg-white text-black border-2 border-white font-black opacity-100 shadow-[0_0_14px_rgba(255,255,255,0.9)] hover:bg-zinc-100";

  if (isBooked || isLockedByOther) {
    // Red for booked/locked by others
    styleClasses = "bg-red-600 text-white border-2 border-red-500 opacity-95 cursor-not-allowed font-bold shadow-[0_0_10px_rgba(239,68,68,0.7)]";
  } else if (isUserSelected) {
    // ALWAYS Emerald Green for seats selected/held by user!
    styleClasses = "bg-emerald-500 text-white border-2 border-emerald-400 font-black shadow-[0_0_18px_rgba(16,185,129,0.95)]";
  }

  return (
    <button
      onClick={() => onToggle(seat)}
      disabled={isBooked || isLockedByOther}
      className={`w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex flex-col items-center justify-center text-xs font-mono select-none relative z-10 focus:outline-none transition-none ${styleClasses}`}
      title={`${seat.id} (${seat.tier} - ₹${seat.price}) - ${isBooked ? "Booked (Red)" : isUserSelected ? "Selected (Green)" : "Available (White)"}`}
    >
      <span className="text-[11px] font-black tracking-tight">{seat.id}</span>

      {/* Icons */}
      {(isBooked || isLockedByOther) && <FaUser className="text-[9px] text-red-100 mt-0.5" />}
      {isUserSelected && <FaCheck className="text-[9px] text-emerald-100 mt-0.5" />}
    </button>
  );
}

export default Seat;