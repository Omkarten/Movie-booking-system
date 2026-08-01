import React, { useState } from "react";
import Navbar from "../components/Navbar";
import RedisMonitorDrawer from "../components/RedisMonitorDrawer";
import EventToastContainer from "../components/EventToastContainer";
import TicketPassModal from "../components/TicketPassModal";
import { useBooking } from "../context/BookingContext";
import { motion } from "framer-motion";
import { FaTicketAlt, FaQrcode, FaBan, FaCalendarAlt, FaTv, FaClock } from "react-icons/fa";

function MyBookings() {
  const { userBookings, currentUser } = useBooking();
  const [selectedBooking, setSelectedBooking] = useState(null);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <Navbar />
      <RedisMonitorDrawer />
      <EventToastContainer />

      {/* Ticket Modal */}
      {selectedBooking && (
        <TicketPassModal booking={selectedBooking} onClose={() => setSelectedBooking(null)} />
      )}

      <main className="flex-1 max-w-4xl w-full mx-auto px-6 py-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <h1 className="text-3xl font-black text-white flex items-center gap-3">
              <FaTicketAlt className="text-blue-400" /> My Cinema Bookings
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Active tickets for user session: <span className="font-mono text-blue-300 font-bold">{currentUser}</span>
            </p>
          </div>
        </div>

        {/* Bookings List Grid */}
        {userBookings.length === 0 ? (
          <div className="p-12 text-center glass-panel rounded-3xl border border-white/10 space-y-3">
            <FaTicketAlt className="text-4xl text-slate-600 mx-auto" />
            <h3 className="text-lg font-bold text-white">No Bookings Found</h3>
            <p className="text-xs text-slate-400">Select a movie and book seats to view your digital tickets here.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {userBookings.map((booking, idx) => {
              const isCancelled = booking.status === "CANCELLED";

              return (
                <motion.div
                  key={booking.id}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.1 }}
                  className={`glass-panel p-6 rounded-3xl border transition-all duration-300 flex flex-col sm:flex-row sm:items-center justify-between gap-6 ${
                    isCancelled ? "border-red-500/20 bg-red-950/10 opacity-70" : "border-white/10 hover:border-blue-500/40"
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center gap-3">
                      <span className={`text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                        isCancelled ? "bg-red-900/40 text-red-400 border-red-500/30" : "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                      }`}>
                        {booking.status}
                      </span>
                      <span className="text-xs font-mono text-slate-400">ID: {booking.id}</span>
                    </div>

                    <h3 className="text-xl font-bold text-white">{booking.movieTitle}</h3>

                    <div className="flex flex-wrap gap-4 text-xs text-slate-400 font-medium">
                      <span className="flex items-center gap-1.5"><FaClock className="text-blue-400" /> {booking.showTime}</span>
                      <span className="flex items-center gap-1.5"><FaTv className="text-purple-400" /> {booking.screen}</span>
                      <span>Seats: <strong className="text-white font-mono">{booking.seats.join(", ")}</strong></span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 border-t sm:border-t-0 border-white/10 pt-4 sm:pt-0">
                    <div className="text-right">
                      <span className="text-xs text-slate-400 block font-mono">Total Paid</span>
                      <span className="text-lg font-black text-emerald-400">₹{booking.totalAmount}</span>
                    </div>

                    <button
                      onClick={() => setSelectedBooking(booking)}
                      className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold border border-white/10 flex items-center gap-2 transition-all duration-300"
                    >
                      <FaQrcode className="text-blue-400" />
                      <span>View Ticket Pass</span>
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

export default MyBookings;
