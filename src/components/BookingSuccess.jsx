import { motion } from "framer-motion";
import { FaCheckCircle } from "react-icons/fa";

function BookingSuccess() {
  return (
    <div className="flex flex-col justify-center items-center h-screen">

      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ duration: 0.5 }}
      >
        <FaCheckCircle
          className="text-green-500"
          size={100}
        />
      </motion.div>

      <motion.h1
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="text-4xl font-bold mt-5"
      >
        Booking Successful!
      </motion.h1>

      <p className="mt-3 text-gray-300">
        Enjoy your movie.
      </p>

    </div>
  );
}

export default BookingSuccess;