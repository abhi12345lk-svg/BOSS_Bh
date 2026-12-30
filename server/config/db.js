require('./loadEnv');

const mongoose = require('mongoose');

let cached = global.__workdeskMongoose;

if (!cached) {
  cached = global.__workdeskMongoose = { conn: null, promise: null };
}

const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_VERSION);

const connectOptions = {
  maxPoolSize: isServerless ? 5 : 10,
  minPoolSize: isServerless ? 0 : 1,
  serverSelectionTimeoutMS: 8000,
  socketTimeoutMS: 20000,
  connectTimeoutMS: 10000,
};

const connectDB = async () => {
  const uri = process.env.MONGO_URI;

  if (!uri || uri === 'your_mongodb_atlas_uri') {
    throw new Error('MONGO_URI is missing. Set your MongoDB Atlas URI in server/.env or Vercel env vars');
  }

  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is missing. Set it in server/.env or Vercel env vars');
  }

  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (mongoose.connection.readyState !== 0) {
    cached.conn = null;
    cached.promise = null;
  }

  if (!cached.promise) {
    cached.promise = mongoose.connect(uri, connectOptions).then((conn) => {
      console.log(`MongoDB connected: ${conn.connection.host}`);
      return conn;
    });
  }

  cached.conn = await cached.promise;
  return cached.conn;
};

module.exports = connectDB;
