import dotenv from 'dotenv';

dotenv.config({
  path: new URL('../.env', import.meta.url)
});

const PORT = process.env.PORT || 4000;

const startServer = async () => {
  const [{ default: app }, { connectDB }, { initializeRealtime }, httpModule] = await Promise.all([
    import('./app.js'),
    import('./config/db.js'),
    import('./realtime/socket.js'),
    import('http')
  ]);

  await connectDB();

  const server = httpModule.createServer(app);
  initializeRealtime(server);

  server.listen(PORT, () => {
    // Base server ready; funcionalidad de negocio se agregara despues.
    console.log(`Medical system server running on port ${PORT}`);
  });
};

startServer().catch((error) => {
  console.error('Unable to start server:', error);
  process.exit(1);
});
