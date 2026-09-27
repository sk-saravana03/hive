#!/usr/bin/env node
/**
 * HIVE DATABASE RESTORE UTILITY (Phase 20/21)
 * Restores database state from a timestamped snapshot
 */

const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../server/.env') });

const mongoose = require('../server/node_modules/mongoose');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db';
const BACKUP_ROOT = path.resolve(__dirname, '../backups');

async function runRestore() {
  console.log('====================================================');
  console.log('       HIVE DATABASE RESTORE & RECOVERY UTILITY     ');
  console.log('====================================================');

  // Determine target snapshot directory
  let targetDir = null;
  const snapshotArg = process.argv.find(arg => arg.startsWith('--snapshot='));
  if (snapshotArg) {
    targetDir = path.resolve(snapshotArg.split('=')[1]);
  } else if (fs.existsSync(BACKUP_ROOT)) {
    const entries = fs.readdirSync(BACKUP_ROOT)
      .filter(e => e.startsWith('snapshot-'))
      .sort()
      .reverse();
    if (entries.length > 0) {
      targetDir = path.join(BACKUP_ROOT, entries[0]);
    }
  }

  if (!targetDir || !fs.existsSync(targetDir)) {
    console.log('No snapshots found in backups/ directory to restore.');
    console.log('Run `node scripts/backup-db.js` first to generate a snapshot.');
    process.exit(0);
  }

  console.log(`Target Snapshot: ${targetDir}`);
  const manifestPath = path.join(targetDir, 'manifest.json');
  let manifest = {};
  if (fs.existsSync(manifestPath)) {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    console.log(`Snapshot Created At: ${manifest.createdAt} (v${manifest.version})`);
  }

  console.log(`Connecting to MongoDB at: ${MONGO_URI}...`);
  await mongoose.connect(MONGO_URI);
  console.log('Connected. Importing collections...');

  const db = mongoose.connection.db;
  const files = fs.readdirSync(targetDir).filter(f => f.endsWith('.json') && f !== 'manifest.json');

  let totalRestored = 0;

  for (const file of files) {
    const colName = path.basename(file, '.json');
    const filePath = path.join(targetDir, file);
    const docs = JSON.parse(fs.readFileSync(filePath, 'utf8'));

    if (Array.isArray(docs) && docs.length > 0) {
      const col = db.collection(colName);
      // Upsert or bulk insert
      for (const doc of docs) {
        if (doc._id && typeof doc._id === 'string' && doc._id.length === 24) {
          doc._id = new mongoose.Types.ObjectId(doc._id);
        }
        await col.replaceOne({ _id: doc._id }, doc, { upsert: true });
      }
      totalRestored += docs.length;
      console.log(`  ✓ Restored ${colName.padEnd(25, ' ')}: ${docs.length.toString().padStart(6, ' ')} records`);
    } else {
      console.log(`  - Skipped  ${colName.padEnd(25, ' ')}: 0 records`);
    }
  }

  console.log('\n====================================================');
  console.log(`✅ RESTORE COMPLETE: ${totalRestored} documents restored`);
  console.log('====================================================\n');

  await mongoose.disconnect();
  process.exit(0);
}

if (require.main === module) {
  runRestore().catch(err => {
    console.error('❌ Restore execution failed:', err);
    process.exit(1);
  });
}

module.exports = { runRestore };

