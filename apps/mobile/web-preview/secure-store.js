// Browser stand-in for expo-secure-store. Used only by the parity screenshots (scripts/parity).
exports.getItemAsync = async (key) => localStorage.getItem(key);
exports.setItemAsync = async (key, value) => localStorage.setItem(key, value);
exports.deleteItemAsync = async (key) => localStorage.removeItem(key);
