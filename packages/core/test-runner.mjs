import { spawn } from 'child_process';

const child = spawn('C:\\Program Files\\nodejs\\node.exe', [
    'C:\\Users\\glm7md\\Documents\\deepseek-harness\\default-workspace\\codegate\\packages\\core\\node_modules\\vitest\\vitest.mjs',
    'run'
], {
    cwd: 'C:\\Users\\glm7md\\Documents\\deepseek-harness\\default-workspace\\codegate\\packages\\core',
    stdio: 'inherit'
});

child.on('exit', (code) => {
    process.exit(code || 0);
});

child.on('error', (err) => {
    console.error('Error:', err);
    process.exit(1);
});