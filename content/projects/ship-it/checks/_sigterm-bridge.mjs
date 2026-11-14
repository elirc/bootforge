// Loaded with `node --import` by the ship-it checks on Windows only. Not a check itself.
// Windows has no POSIX signals: child.kill('SIGTERM') there ends the process at once, so a SIGTERM
// handler can never be tested. Instead the check sends the message 'SIGTERM' over an IPC channel and
// this bridge emits the event your process.on('SIGTERM', ...) handler listens for. The channel is
// unref'd, so it never keeps your server's process alive on its own.
if (process.channel) {
  process.on('message', (message) => {
    if (message === 'SIGTERM') process.emit('SIGTERM', 'SIGTERM');
  });
  process.channel.unref();
}
