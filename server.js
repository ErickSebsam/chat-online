const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const roomGames = {};

app.use(express.static('public'));

app.get('/', (req, res) => {
  res.sendFile(__dirname + '/public/index.html');
});

function getRoomCount(room) {
  const roomSet = io.sockets.adapter.rooms.get(room);
  return roomSet ? roomSet.size : 0;
}

function getRoomPlayers(room) {
  const roomSet = io.sockets.adapter.rooms.get(room);
  return roomSet ? Array.from(roomSet) : [];
}

function resolveWinner(moveA, moveB) {
  const beats = {
    piedra: 'tijeras',
    papel: 'piedra',
    tijeras: 'papel',
  };

  if (moveA === moveB) return null;
  return beats[moveA] === moveB ? 1 : 2;
}

io.on('connection', (socket) => {
  console.log('Usuario conectado:', socket.id);

  socket.on('room:join', ({ room }) => {
    if (!room || typeof room !== 'string') return;
    const normalizedRoom = room.trim();
    if (!normalizedRoom) return;

    const previousRoom = socket.data.room;
    if (previousRoom && previousRoom !== normalizedRoom) {
      socket.leave(previousRoom);
      if (roomGames[previousRoom]) {
        roomGames[previousRoom].moves.delete(socket.id);
      }
    }

    const currentCount = getRoomCount(normalizedRoom);
    if (currentCount >= 2) {
      socket.emit('room:error', { message: 'La sala está llena. Usa otro nombre.' });
      return;
    }

    socket.join(normalizedRoom);
    socket.data.room = normalizedRoom;

    const updatedCount = getRoomCount(normalizedRoom);
    socket.emit('room:joined', { room: normalizedRoom, players: updatedCount });
    io.to(normalizedRoom).emit('room:players', { room: normalizedRoom, count: updatedCount });
    io.to(normalizedRoom).emit('chat:mensaje', `Usuario ${socket.id} se unió a la sala "${normalizedRoom}"`);
  });

  socket.on('chat:mensaje', (payload) => {
    if (typeof payload === 'string') {
      io.emit('chat:mensaje', payload);
      return;
    }

    const { mensaje, room } = payload || {};
    if (room) {
      io.to(room).emit('chat:mensaje', mensaje);
    } else {
      io.emit('chat:mensaje', mensaje);
    }
  });

  socket.on('game:move', ({ move, room }) => {
    const validatedRoom = room && room.trim();
    const normalizedMove = typeof move === 'string' ? move.toLowerCase() : '';
    const allowedMoves = ['piedra', 'papel', 'tijeras'];

    if (!validatedRoom || !allowedMoves.includes(normalizedMove)) {
      socket.emit('room:error', { message: 'Jugada inválida.' });
      return;
    }

    if (!socket.rooms.has(validatedRoom)) {
      socket.emit('room:error', { message: 'Debes unirte a la sala antes de jugar.' });
      return;
    }

    const roomPlayers = getRoomPlayers(validatedRoom);
    if (roomPlayers.length > 2) {
      socket.emit('room:error', { message: 'Sala con más de 2 jugadores.' });
      return;
    }

    if (!roomGames[validatedRoom]) {
      roomGames[validatedRoom] = { moves: new Map() };
    }

    roomGames[validatedRoom].moves.set(socket.id, normalizedMove);

    if (roomPlayers.length < 2) {
      socket.emit('game:status', { message: 'Esperando a otro jugador en la sala...' });
      return;
    }

    if (roomGames[validatedRoom].moves.size < 2) {
      socket.emit('game:status', { message: 'Esperando la jugada del oponente...' });
      return;
    }

    const [playerA, playerB] = roomPlayers;
    const moveA = roomGames[validatedRoom].moves.get(playerA);
    const moveB = roomGames[validatedRoom].moves.get(playerB);

    if (!moveA || !moveB) {
      socket.emit('game:status', { message: 'Faltan jugadas para completar la ronda.' });
      return;
    }

    const winnerIndex = resolveWinner(moveA, moveB);
    const winnerId = winnerIndex === null ? null : winnerIndex === 1 ? playerA : playerB;
    const result = {
      room: validatedRoom,
      moves: {
        [playerA]: moveA,
        [playerB]: moveB,
      },
      winnerId,
      message: winnerId ? `Ganó ${winnerId}` : 'Empate',
    };

    io.to(validatedRoom).emit('game:result', result);
    roomGames[validatedRoom].moves.clear();
  });

  socket.on('disconnect', () => {
    console.log('Usuario desconectado:', socket.id);
    const room = socket.data.room;
    if (room) {
      if (roomGames[room]) {
        roomGames[room].moves.delete(socket.id);
        if (roomGames[room].moves.size === 0) {
          delete roomGames[room];
        }
      }

      const playersLeft = getRoomCount(room);
      if (playersLeft > 0) {
        io.to(room).emit('room:players', { room, count: playersLeft });
        io.to(room).emit('chat:mensaje', `Queda(n) ${playersLeft} jugador(es) en la sala "${room}"`);
      }
    }
  });
});

server.listen(3003, () => {
  console.log('Servidor en http://localhost:3003');
});