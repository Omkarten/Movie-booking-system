import { motion } from "framer-motion";

function RecommendationCard({ movie }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: 60 }}
      animate={{ opacity: 1, x: 0 }}
      whileHover={{ scale: 1.04 }}
      className="bg-slate-800 rounded-xl overflow-hidden shadow-lg"
    >
      <img
        src={movie.poster}
        alt={movie.title}
        className="w-full h-72 object-cover"
      />

      <div className="p-4">
        <h2 className="text-xl font-bold">
          {movie.title}
        </h2>

        <p className="text-gray-400">
          ⭐ {movie.rating}
        </p>

        <button className="bg-blue-600 mt-4 w-full py-2 rounded-lg">
          View Details
        </button>
      </div>
    </motion.div>
  );
}

export default RecommendationCard;