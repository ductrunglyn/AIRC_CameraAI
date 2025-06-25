const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { execSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const FILLED_PATH = path.resolve(ROOT_DIR, 'env.config.json');

const TARGETS = {
  frontend: path.resolve(ROOT_DIR, 'frontend/.env'),
  backend: path.resolve(ROOT_DIR, 'backend/.env'),
  python: path.resolve(ROOT_DIR, 'modules/.env')
};

function generateContent(section, shared) {
  return Object.entries({ ...shared, ...section })
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
}

function confirm(message) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });
    rl.question(`${message} (y/N): `, (answer) => {
      rl.close();
      resolve(answer.trim().toLowerCase() === 'y');
    });
  });
}

function ensureDirExists(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

async function runNpmInstall(folderName) {
  const folderPath = path.resolve(ROOT_DIR, folderName);
  const pkgPath = path.join(folderPath, 'package.json');

  if (!fs.existsSync(pkgPath)) {
    console.warn(`⚠️ Skipping ${folderName}: package.json not found.`);
    return;
  }

  const ok = await confirm(`📦 Do you want to run "npm install" in ${folderName}?`);
  if (ok) {
    execSync('npm install', { cwd: folderPath, stdio: 'inherit' });
    console.log(`✅ Finished installing dependencies in ${folderName}.`);
  } else {
    console.log(`⏭ Skipped npm install for ${folderName}.`);
  }
}

async function main() {
  if (!fs.existsSync(FILLED_PATH)) {
    console.error('❌ Missing env.config.json. Please copy from env.config.template.json and fill in the values.');
    process.exit(1);
  }

  const config = JSON.parse(fs.readFileSync(FILLED_PATH, 'utf-8'));
  const { shared = {}, frontend = {}, backend = {}, python = {} } = config;

  const entries = [
    { path: TARGETS.frontend, section: frontend },
    { path: TARGETS.backend, section: backend },
    { path: TARGETS.python, section: python }
  ];

  for (const { path: targetPath, section } of entries) {
    const ok = await confirm(`⚠️ File ${targetPath} already exists. Overwrite?`);
    if (ok) {
      ensureDirExists(targetPath);
      fs.writeFileSync(targetPath, generateContent(section, shared), 'utf-8');
      console.log(`✅ Successfully wrote: ${targetPath}`);
    } else {
      console.log(`⏭ Skipped writing: ${targetPath}`);
    }
  }

  await runNpmInstall('frontend');
  await runNpmInstall('backend');
}

main();
