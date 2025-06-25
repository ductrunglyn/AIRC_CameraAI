const fs = require('fs');
const path = require('path');
const os = require('os');
const readline = require('readline');
const { execSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const WORKING_DIR = ROOT_DIR;
const CONFIG_PATH = path.resolve(ROOT_DIR, 'env.config.json');

const TARGETS = {
  frontend: path.resolve(WORKING_DIR, 'frontend/.env'),
  backend: path.resolve(WORKING_DIR, 'backend/.env'),
  python: path.resolve(WORKING_DIR, 'modules/.env')
};

function getLocalIPAddress() {
  const interfaces = os.networkInterfaces();
  for (const name in interfaces) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

function confirm(message) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(`${message} (y/N): `, (answer) => {
      rl.close();
      resolve(answer.trim().toLowerCase() === 'y');
    });
  });
}

function prompt(message, defaultValue = '') {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(`${message}${defaultValue ? ` (default: ${defaultValue})` : ''}: `, (answer) => {
      rl.close();
      resolve(answer.trim() || defaultValue);
    });
  });
}

function ensureDirExists(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function generateContent(section, shared) {
  return Object.entries({ ...shared, ...section })
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
}

async function runNpmInstall(name, fullPath) {
  const pkgPath = path.join(fullPath, 'package.json');
  if (!fs.existsSync(pkgPath)) {
    console.warn(`⚠️ Skipping ${name}: package.json not found.`);
    return;
  }

  const ok = await confirm(`📦 Run "npm install" in ${name}?`);
  if (ok) {
    execSync('npm install', { cwd: fullPath, stdio: 'inherit' });
    console.log(`✅ Installed dependencies in ${name}`);
  } else {
    console.log(`⏭ Skipped npm install in ${name}`);
  }
}

function buildURL(ip, port, pathSuffix = '') {
  return `http://${ip}:${port}${pathSuffix}`;
}

async function main() {
  if (!fs.existsSync(CONFIG_PATH)) {
    console.error('❌ Missing env.config.json. Please copy from env.config.template.json and fill it out.');
    process.exit(1);
  }

  const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
  const { shared = {}, frontend = {}, backend = {}, python = {} } = config;

  // Luôn hỏi port mới
  frontend.PORT = await prompt('Enter frontend PORT', frontend.PORT || '3000');
  backend.PORT = await prompt('Enter backend PORT', backend.PORT || '8080');

  // Lấy IP và xác nhận có muốn dùng không
  const detectedIP = getLocalIPAddress();
  let selectedIP = 'localhost';
  const useDetectedIP = await confirm(`🌐 Detected IP: ${detectedIP}. Use this instead of localhost?`);
  if (useDetectedIP) {
    selectedIP = detectedIP;
  }

  // Cập nhật các URL theo IP và PORT mới
  shared.NEXT_PUBLIC_API_BASE_URL = buildURL(selectedIP, backend.PORT, '/api');
  backend.FE_BASE_URL = buildURL(selectedIP, frontend.PORT);

  const entries = [
    { name: 'frontend', path: TARGETS.frontend, section: frontend },
    { name: 'backend', path: TARGETS.backend, section: backend },
    { name: 'python', path: TARGETS.python, section: python }
  ];

  for (const { name, path: targetPath, section } of entries) {
    const relativePath = path.relative(path.dirname(WORKING_DIR), targetPath);
    const ok = await confirm(`⚠️ Overwrite ${relativePath}?`);
    if (ok) {
      ensureDirExists(targetPath);

      if (fs.existsSync(targetPath)) {
        const backupPath = targetPath + '.bak';
        if (fs.existsSync(backupPath)) {
          fs.unlinkSync(backupPath);
        }
        fs.copyFileSync(targetPath, backupPath);
        console.log(`🗂️  Backed up: ${path.relative(WORKING_DIR, backupPath)}`);
      }

      fs.writeFileSync(targetPath, generateContent(section, shared), 'utf-8');
      console.log(`✅ Wrote: ${relativePath}`);
    } else {
      console.log(`⏭ Skipped: ${relativePath}`);
    }
  }

  await runNpmInstall('frontend', path.resolve(WORKING_DIR, 'frontend'));
  await runNpmInstall('backend', path.resolve(WORKING_DIR, 'backend'));
}

main();
