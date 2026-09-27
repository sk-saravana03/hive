const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

function checkDir(d) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const full = path.join(d, f.name);
    if (f.isDirectory() && f.name !== 'node_modules') {
      checkDir(full);
    } else if (f.isFile() && f.name.endsWith('.js')) {
      try {
        execSync(`node -c "${full}"`);
      } catch (e) {
        console.log('INVALID:', full);
        console.log(e.stderr ? e.stderr.toString() : e.message);
      }
    }
  }
}

checkDir('server');
console.log('Done syntax check.');

