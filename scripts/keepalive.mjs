const baseUrl = (process.env.CONTINUUM_HEALTH_URL || 'https://continuum-core.onrender.com').replace(/\/$/, '');
const healthUrl = new URL('/health', baseUrl);
const controller = new AbortController();
const timeout = setTimeout(() => controller.abort(), 20_000);

try {
  const response = await fetch(healthUrl, {
    method: 'GET',
    headers: { 'user-agent': 'Continuum-Keepalive/1.0' },
    signal: controller.signal
  });

  const body = await response.text();
  if (!response.ok) {
    throw new Error(`Health check failed: HTTP ${response.status} ${body.slice(0, 300)}`);
  }

  console.log(`Continuum health check passed: ${response.status} at ${new Date().toISOString()}`);
} catch (error) {
  console.error('Continuum health check failed:', error);
  process.exitCode = 1;
} finally {
  clearTimeout(timeout);
}
