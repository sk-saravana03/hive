const mongoose = require('mongoose');
const dns = require('dns');

// Force Node.js on Windows to use Google & Cloudflare Public DNS to resolve MongoDB Atlas SRV records
try {
  dns.setServers(['8.8.8.8', '1.1.1.1', '8.8.4.4']);
} catch (e) {
  console.warn('[Hive DB DNS Warning] Could not set custom DNS servers:', e.message);
}

let isConnecting = false;

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return;
  } 
  if (isConnecting) {
    return;
  }

  const primaryURI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db';
  isConnecting = true;

  try {
    console.log(`[Hive DB] Connecting to MongoDB Atlas...`);
    const conn = await mongoose.connect(primaryURI, {
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      maxPoolSize: 20
    });
    console.log(`====================================================`);
    console.log(`✅ [Hive DB Success] Connected to MongoDB: ${conn.connection.host}`);
    console.log(`====================================================`);
  } catch (error) {
    console.error(`❌ [Hive DB Primary Error] ${error.message}`);

    // If Atlas SRV or IP whitelist blocked, attempt local fallback
    if (!primaryURI.includes('127.0.0.1') && !primaryURI.includes('localhost')) {
      console.warn(`🔄 [Hive DB Fallback] Attempting connection to local MongoDB (mongodb://127.0.0.1:27017/hive_college_db)...`);
      try {
        const localConn = await mongoose.connect('mongodb://127.0.0.1:27017/hive_college_db', {
          serverSelectionTimeoutMS: 3000
        });
        console.log(`✅ [Hive DB Fallback Success] Connected to Local MongoDB: ${localConn.connection.host}`);
      } catch (localError) {
        console.error(`❌ [Hive DB Local Fallback Failed] ${localError.message}`);
        console.warn(`💡 TIP: Make sure your IP is whitelisted (0.0.0.0/0) in MongoDB Atlas Network Access settings!`);
      }
    }
  } finally {
    isConnecting = false;
  }
};

// Auto-reconnect on disconnect
mongoose.connection.on('disconnected', () => {
  console.warn('⚠️ [Hive DB Warning] MongoDB disconnected. Attempting reconnect in 3s...');
  setTimeout(() => {
    connectDB();
  }, 3000);
});

module.exports = connectDB;
