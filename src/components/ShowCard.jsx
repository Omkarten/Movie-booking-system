import { motion } from "framer-motion";

function ShowCard({ show, onSelect }) {
    return (
        <motion.div
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.98 }}
            className="bg-slate-800 p-5 rounded-xl shadow-lg"
        >
            <h2 className="text-2xl font-bold">
                {show.time}
            </h2>

            <p className="text-gray-400 mt-2">
                {show.language}
            </p>

            <p className="text-green-400">
                ₹{show.price}
            </p>

            <button
                onClick={() => onSelect(show)}
                className="mt-5 w-full bg-blue-600 py-2 rounded-lg hover:bg-blue-700"
            >
                Select Show
            </button>

        </motion.div>
    );
}

export default ShowCard;