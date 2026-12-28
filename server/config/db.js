const mongoose = require('mongoose');

let cached = global.__workdeskMongoose;

if (!cached) {
  cached = global.__workdeskMongoose = { conn: null, promise: null };
}

const connectDB = async () => {
  const uri = process.env.MONGO_URI;

  if (!uri || uri === 'your_mongodb_atlas_uri') {
    throw new Error('MONGO_URI is missing. Set your MongoDB Atlas URI in server/.env or Vercel env vars');
  }

  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = mongoose.connect(uri).then((conn) => {
      console.log(`MongoDB connected: ${conn.connection.host}`);
      return conn;
    });
  }

  cached.conn = await cached.promise;
  return cached.conn;
};

module.exports = connectDB;
