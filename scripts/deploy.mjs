// Publishes dist/ to the gh-pages branch (GitHub Pages serves that branch).
import { execSync } from 'node:child_process';
import fs from 'node:fs';
const run = (cmd) => execSync(cmd, { cwd: 'dist', stdio: 'inherit' });
fs.copyFileSync('dist/index.html', 'dist/404.html');
fs.writeFileSync('dist/.nojekyll', '');
fs.rmSync('dist/.git', { recursive: true, force: true });
run('git init -q -b gh-pages');
run('git add -A');
run('git commit -qm "Deploy site"');
run('git push -f https://github.com/ZiegenF/petvitals.git gh-pages');
fs.rmSync('dist/.git', { recursive: true, force: true });
