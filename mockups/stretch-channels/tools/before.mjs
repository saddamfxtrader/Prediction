/* The app as it was when the designs were drawn: a file of that commit. R is in the app since; the mockups go on drawing on the picture they were made for. */
import { execFileSync } from 'node:child_process';
const REPO = new URL('../../../', import.meta.url).pathname, COMMIT = 'a885673';
export const before = (path) => { try { return execFileSync('git', ['-C', REPO, 'show', `${COMMIT}:${path}`], { maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; } };
