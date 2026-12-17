import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/index.js';

const runtimeRoot = path.join(os.tmpdir(), 'jalreport');

const app = createApp({
  dataFilePath: path.join(runtimeRoot, 'reports.json'),
  uploadDir: path.join(runtimeRoot, 'private_uploads'),
  serveStatic: false,
});

export default app;
