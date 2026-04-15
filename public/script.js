const socket = io();

const input = document.getElementById('inputMensaje');
const mensajesDiv = document.getElementById('mensajes');
const inputSala = document.getElementById('inputSala');
const roomInfo = document.getElementById('roomInfo');
const playersCountDiv = document.getElementById('playersCount');
const gameStatusDiv = document.getElementById('gameStatus');
const miJugadaDiv = document.getElementById('miJugada');
const jugadaOponenteDiv = document.getElementById('jugadaOponente');
const resultadoJuegoDiv = document.getElementById('resultadoJuego');

let currentRoom = null;

function agregarMensaje(text, isSystem = false) {
  const p = document.createElement('p');
  p.textContent = text;
  if (isSystem) {
    p.classList.add('system-message');
  }
  mensajesDiv.appendChild(p);
}

function enviarMensaje() {
  const mensaje = input.value;
  if (mensaje.trim() === '') return;

  const payload = currentRoom ? { mensaje, room: currentRoom } : mensaje;
  socket.emit('chat:mensaje', payload);
  input.value = '';
}

function unirseSala() {
  const room = inputSala.value.trim();
  if (!room) return;
  socket.emit('room:join', { room });
}

function enviarJugada(move) {
  if (!currentRoom) {
    agregarMensaje('Debes unirte a una sala antes de jugar.', true);
    return;
  }

  socket.emit('game:move', { move, room: currentRoom });
  gameStatusDiv.textContent = `Tu jugada: ${move}. Esperando resultado...`;
  miJugadaDiv.textContent = `Tu jugada: ${move}`;
  jugadaOponenteDiv.textContent = '';
  resultadoJuegoDiv.textContent = '';
}

socket.on('chat:mensaje', (msg) => {
  agregarMensaje(msg);
});

socket.on('room:joined', (data) => {
  currentRoom = data.room;
  roomInfo.textContent = `Sala: ${data.room}`;
  playersCountDiv.textContent = `Jugadores en sala: ${data.players}`;
  agregarMensaje(`Te uniste a la sala "${data.room}"`, true);
});

socket.on('room:players', ({ count }) => {
  playersCountDiv.textContent = `Jugadores en sala: ${count}`;
});

socket.on('room:error', ({ message }) => {
  agregarMensaje(`Error de sala: ${message}`, true);
});

socket.on('game:status', ({ message }) => {
  gameStatusDiv.textContent = message;
});

socket.on('game:result', (data) => {
  const myMove = data.moves[socket.id];
  const opponentId = Object.keys(data.moves).find((id) => id !== socket.id);
  const opponentMove = opponentId ? data.moves[opponentId] : 'esperando';
  const resultadoTexto =
    data.winnerId === null
      ? 'Empate'
      : data.winnerId === socket.id
      ? 'Ganaste'
      : 'Perdiste';

  miJugadaDiv.textContent = `Tu jugada: ${myMove}`;
  jugadaOponenteDiv.textContent = `Jugada del oponente: ${opponentMove}`;
  resultadoJuegoDiv.textContent = `Resultado: ${resultadoTexto}`;
  gameStatusDiv.textContent = 'Ronda finalizada';
});
