require('dotenv').config();
const { spawn } = require('child_process');

const port = process.env.PORT || 3000;

// console.log(`🚀 Starting Next.js dev server on port ${port}...`);

// Dùng spawn thay vì exec để kế thừa stdout/stderr
const child = spawn('npx', ['cross-env', `PORT=${port}`, 'next', 'start'], {
  stdio: 'inherit',
  shell: true,
});
