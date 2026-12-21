/* Starts the dashboard once the server (or local demo) is ready. Kept as a file so the page needs no inline script. */
GBM.boot('dash').then(() => { const s = document.createElement('script'); s.src = 'dashboard.js'; document.body.appendChild(s); });
