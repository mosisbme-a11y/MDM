const fs = require('fs');
const path = require('path');

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    file = path.join(dir, file);
    const stat = fs.statSync(file);
    if (stat && stat.isDirectory()) {
      if (!file.includes('node_modules') && !file.includes('dist') && !file.includes('.git')) {
        results = results.concat(walk(file));
      }
    } else {
      if (/\.(ts|tsx|js|mjs|cjs)$/.test(file)) {
        results.push(file);
      }
    }
  });
  return results;
}

const files = walk('.');
files.forEach(file => {
  let content = fs.readFileSync(file, 'utf8');
  let updated = content;
  updated = updated.replace(/System Admins/g, 'System Admins');
  updated = updated.replace(/system admins/g, 'system admins');
  updated = updated.replace(/System Admin/g, 'System Admin');
  updated = updated.replace(/system admin/g, 'system admin');
  if (content !== updated) {
    fs.writeFileSync(file, updated, 'utf8');
    console.log(`Updated: ${file}`);
  }
});
console.log('Done updating roles.');
