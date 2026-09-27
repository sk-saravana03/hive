#!/usr/bin/env node
/**
 * HIVE DATABASE BACKUP UTILITY (Phase 20/21)
 * Cold and Live point-in-time snapshot generator
 */

const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../server/.env') });

const mongoose = require('../server/node_modules/mongoose');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db';
const BACKUP_ROOT = path.resolve(__dirname, '../backups');

async function runBackup() {
  console.log('====================================================');
  console.log('       HIVE DATABASE BACKUP & SNAPSHOT UTILITY      ');
  console.log('====================================================');

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const snapshotDir = path.join(BACKUP_ROOT, `snapshot-${timestamp}`);

  if (!fs.existsSync(BACKUP_ROOT)) {
    fs.mkdirSync(BACKUP_ROOT, { recursive: true });
  }
  fs.mkdirSync(snapshotDir, { recursive: true });

  console.log(`Connecting to MongoDB at: ${MONGO_URI}...`);
  await mongoose.connect(MONGO_URI);
  console.log('Connected. Enumerating database collections...');

  const db = mongoose.connection.db;
  const collections = await db.listCollections().toArray();
  const manifest = {
    version: '21.0.0',
    createdAt: new Date().toISOString(),
    mongoUriHost: mongoose.connection.host,
    collections: {}
  };

  let totalDocuments = 0;

  for (const colInfo of collections) {
    const colName = colInfo.name;
    if (colName.startsWith('system.')) continue;

    const col = db.collection(colName);
    const docs = await col.find({}).toArray();
    const filePath = path.join(snapshotDir, `${colName}.json`);

    fs.writeFileSync(filePath, JSON.stringify(docs, null, 2), 'utf8');
    manifest.collections[colName] = docs.length;
    totalDocuments += docs.length;

    console.log(`  ✓ Exported ${colName.padEnd(25, ' ')}: ${docs.length.toString().padStart(6, ' ')} records`);
  }

  manifest.totalDocuments = totalDocuments;
  fs.writeFileSync(path.join(snapshotDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

  console.log('\n====================================================');
  console.log(`✅ BACKUP COMPLETE: ${totalDocuments} documents saved to:`);
  console.log(`   ${snapshotDir}`);
  console.log('====================================================\n');

  await mongoose.disconnect();
  process.exit(0);
}

if (require.main === module) {
  runBackup().catch(err => {
    console.error('❌ Backup execution failed:', err);
    process.exit(1);
  });
}

module.exports = { runBackup };

