const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Keep startup state explicit until the bot publishes valid market data.
let latestDashboardData = {
  status: 'starting',
  healthy: false,
  live: false,
  error: 'En attente de données du bot',
  markets: {},
  positions: {}
};

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Endpoint pour récupérer l'état complet
app.get('/api/status', (req, res) => {
  res.json(latestDashboardData);
});

function emitData(data) {
  latestDashboardData = data;
  io.emit('bot-update', data);
  console.log(`[SOCKET] Emitted bot-update to ${io.engine.clientsCount} clients`);
}

io.on('connection', (socket) => {
  console.log(`[SOCKET] Client connected: ${socket.id}, total: ${io.engine.clientsCount}`);
  // Send latest data immediately on connect
  if (Object.keys(latestDashboardData).length > 0) {
    socket.emit('bot-update', latestDashboardData);
    console.log(`[SOCKET] Sent initial data to ${socket.id}`);
  }
  socket.on('disconnect', () => {
    console.log(`[SOCKET] Client disconnected: ${socket.id}, remaining: ${io.engine.clientsCount}`);
  });
});

const PORT = 3000;
server.listen(PORT, () => {
  console.log(`Interface Pro disponible sur http://localhost:${PORT}`);
});

module.exports = { emitData };