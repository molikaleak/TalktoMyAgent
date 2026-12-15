const role = String(process.env.SERVICE_ROLE || '').trim().toLowerCase();

if (role === 'mcp') {
  await import('./mcp-server.js');
} else {
  await import('./server.js');
}
