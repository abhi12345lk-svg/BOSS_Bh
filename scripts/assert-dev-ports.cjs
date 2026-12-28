const net = require('net');

const isPortListening = (port, host) =>
  new Promise((resolve) => {
    const socket = net.connect({ port, host });
    socket.setTimeout(500);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => resolve(false));
  });

const isClientUp = async () => {
  const checks = await Promise.all([
    isPortListening(5173, '127.0.0.1'),
    isPortListening(5173, '::1'),
  ]);
  return checks.some(Boolean);
};

(async () => {
  const [clientUp, apiUp] = await Promise.all([isClientUp(), isPortListening(5000, '127.0.0.1')]);

  if (clientUp && apiUp) {
    console.log('\nDev servers are already running locally.');
    console.log('  App: http://localhost:5173');
    console.log('  API: http://localhost:5000/api/health\n');
    process.exit(0);
  }

  if (clientUp) {
    console.error('\nPort 5173 is already in use — the React app is already running.');
    console.error('Open http://localhost:5173');
    console.error('Stop the other client terminal before starting another dev server.\n');
    process.exit(1);
  }

  if (apiUp) {
    console.error('\nPort 5000 is already in use — the API is already running.');
    console.error('Stop the other server terminal, or use it and run only `npm run dev:client`.\n');
    process.exit(1);
  }
})();