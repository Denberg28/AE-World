import './styles/theme.css';
import { AEWorldApp } from './ui/appShell';

/* Bootstrap — Mount AE World into #app with clean fatal error recovery fallback */
const root = document.getElementById('app');
if (!root) {
  throw new Error('Missing #app root element.');
}

const app = new AEWorldApp(root);
app.mount().catch((err: unknown) => {
  root.innerHTML = `
    <div style="padding:24px;font-family:Segoe UI,sans-serif;color:#0B1F3A">
      <h2>AE World Startup Error</h2>
      <p>Unable to initialize local runtime: ${String(err)}</p>
    </div>
  `;
});
