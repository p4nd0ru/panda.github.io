/* ==========================================================================
   Blackjack Multiplayer P2P — app.js
   Controla: navegación entre pantallas, conexión PeerJS, dificultad,
   y el motor de juego (reparto, turnos, apuestas, resultados).
   ========================================================================== */

(function () {
  "use strict";

  /* ---------------------------------------------------------------------
   * 0. Escalado responsive del tablero de 1920x1080
   * ------------------------------------------------------------------- */
  function ajustarEscala() {
    const wrapper = document.getElementById("app-scale-wrapper");
    if (!wrapper) return;
    const escala = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    wrapper.style.transform = `scale(${escala})`;
  }
  window.addEventListener("resize", ajustarEscala);
  ajustarEscala();

  /* ---------------------------------------------------------------------
   * 1. Referencias a elementos del DOM
   * ------------------------------------------------------------------- */
  const $ = (id) => document.getElementById(id);

  const pantallaLogin = $("pantalla-login");
  const pantallaJuego = $("pantalla-juego");

  const inputCodigo = $("input-codigo");
  const btnCrear = $("btn-crear");
  const btnUnirse = $("btn-unirse");
  const cantidadJugadores = $("cantidad-jugadores");
  const estadoSala = $("estado-sala");
  const valorDificultadSuperior = $("valor-dificultad-superior");
  const estadoDificultadActual = $("estado-dificultad-actual");
  const opcionesDificultad = {
    facil: $("dif-facil"),
    normal: $("dif-normal"),
    experto: $("dif-experto"),
  };

  const textoMesaId = $("texto-mesa-id");
  const turnoActualEl = $("turno-actual");
  const montoObjetivoEl = $("monto-objetivo");
  const textoRepartoEl = $("texto-reparto");
  const indicadorTurnoEl = $("indicador-turno");
  const cartasDealerEl = $("cartas-dealer");
  const cartaOcultaDealerEl = $("carta-oculta-dealer");

  const estadoJugador2 = $("estado-jugador2");
  const saldoJugador2 = $("saldo-jugador2");
  const apuestaJugador2 = $("apuesta-jugador2");
  const cartasJugador2 = $("cartas-jugador2");

  const estadoTu = $("estado-tu");
  const saldoTu = $("saldo-tu");
  const apuestaTu = $("apuesta-tu");
  const cartasTu = $("cartas-tu");
  const notaVisibilidad = $("nota-visibilidad");

  const panelApuesta = $("panel-apuesta");
  const inputApuesta = $("input-apuesta");
  const fichas = {
    10: $("ficha-10"),
    25: $("ficha-25"),
    50: $("ficha-50"),
    100: $("ficha-100"),
  };

  const panelAcciones = $("panel-acciones");
  const labelAcciones = $("label-acciones");
  const puntajeActualEl = $("puntaje-actual");
  const btnPedir = $("btn-pedir");
  const btnPlantarse = $("btn-plantarse");
  const btnDoblar = $("btn-doblar");
  const ayudaAcciones = $("ayuda-acciones");

  /* ---------------------------------------------------------------------
   * 2. Configuración de dificultad
   * ------------------------------------------------------------------- */
  const DIFICULTADES = {
    facil: { label: "Fácil", saldoInicial: 750, objetivo: 1000 },
    normal: { label: "Normal", saldoInicial: 500, objetivo: 2000 },
    experto: { label: "Experto", saldoInicial: 300, objetivo: 3000 },
  };

  let dificultadElegida = "normal";

  function seleccionarDificultad(clave) {
    dificultadElegida = clave;
    Object.entries(opcionesDificultad).forEach(([key, el]) => {
      if (!el) return;
      const textoInterno = el.querySelector('[data-pencil-name^="Texto dificultad"]');
      if (key === clave) {
        el.classList.remove("bg-[#00000000]");
        el.classList.add("bg-[#FFB23F]");
        if (textoInterno) {
          textoInterno.classList.remove("text-[#D5DBE6]");
          textoInterno.classList.add("text-[#111111]");
        }
      } else {
        el.classList.remove("bg-[#FFB23F]");
        el.classList.add("bg-[#00000000]");
        if (textoInterno) {
          textoInterno.classList.remove("text-[#111111]");
          textoInterno.classList.add("text-[#D5DBE6]");
        }
      }
    });
    const cfg = DIFICULTADES[clave];
    if (estadoDificultadActual) estadoDificultadActual.textContent = "Usando: " + cfg.label;
    if (valorDificultadSuperior) valorDificultadSuperior.textContent = cfg.label;
  }

  Object.entries(opcionesDificultad).forEach(([key, el]) => {
    if (!el) return;
    el.addEventListener("click", () => seleccionarDificultad(key));
  });
  seleccionarDificultad("normal");

  /* ---------------------------------------------------------------------
   * 3. Cartas / mazo
   * ------------------------------------------------------------------- */
  const PALOS = ["♠", "♥", "♦", "♣"];
  const VALORES = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
  const PALOS_ROJOS = new Set(["♥", "♦"]);

  function crearMazo() {
    const mazo = [];
    for (const palo of PALOS) {
      for (const valor of VALORES) {
        mazo.push({ valor, palo });
      }
    }
    // Fisher-Yates
    for (let i = mazo.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [mazo[i], mazo[j]] = [mazo[j], mazo[i]];
    }
    return mazo;
  }

  function valorCarta(valor) {
    if (valor === "A") return 11;
    if (["J", "Q", "K"].includes(valor)) return 10;
    return parseInt(valor, 10);
  }

  function puntajeMano(mano) {
    let total = 0;
    let ases = 0;
    for (const c of mano) {
      total += valorCarta(c.valor);
      if (c.valor === "A") ases++;
    }
    while (total > 21 && ases > 0) {
      total -= 10;
      ases--;
    }
    return total;
  }

  /* ---------------------------------------------------------------------
   * 4. Render de cartas en el DOM
   * ------------------------------------------------------------------- */
  function crearNodoCartaFaceUp(carta) {
    const div = document.createElement("div");
    const esRoja = PALOS_ROJOS.has(carta.palo);
    div.className =
      "box-border w-[64px] shrink-0 h-[88px] flex flex-col gap-0 justify-center items-center bg-[#F9F5EA] [border:1px_solid_#00000066] rounded-[6px]";
    const valorDiv = document.createElement("div");
    valorDiv.className =
      "text-[28px]/[normal] box-border font-[Anton,system-ui,sans-serif] font-normal text-left [white-space:nowrap] " +
      (esRoja ? "text-[#8F1D2C]" : "text-[#111111]");
    valorDiv.textContent = carta.valor;
    const paloDiv = document.createElement("div");
    paloDiv.className =
      "text-[20px]/[normal] box-border font-[Inter,system-ui,sans-serif] font-normal text-left [white-space:nowrap] " +
      (esRoja ? "text-[#8F1D2C]" : "text-[#111111]");
    paloDiv.textContent = carta.palo;
    div.appendChild(valorDiv);
    div.appendChild(paloDiv);
    return div;
  }

  function crearNodoCartaDorso(alto) {
    const div = document.createElement("div");
    div.className =
      "carta-dorso box-border w-[54px] shrink-0 flex flex-col gap-0 justify-center items-center bg-[#171923] [border:2px_solid_#F5CB8266] rounded-[6px]";
    div.style.height = (alto || 76) + "px";
    return div;
  }

  function renderManoJugador(contenedor, mano) {
    if (!contenedor) return;
    contenedor.innerHTML = "";
    for (const c of mano) contenedor.appendChild(crearNodoCartaFaceUp(c));
  }

  function renderManoRival(contenedor, cantidadCartas) {
    if (!contenedor) return;
    contenedor.innerHTML = "";
    const n = Math.max(cantidadCartas, 2);
    for (let i = 0; i < n; i++) contenedor.appendChild(crearNodoCartaDorso(76));
  }

  function renderDealer(mano, holeVisible) {
    if (!cartasDealerEl) return;
    // Deja el placeholder de "carta oculta" fuera; se re-agrega al final.
    cartasDealerEl.querySelectorAll(".carta-dealer-visible").forEach((n) => n.remove());
    const visibles = holeVisible ? mano : mano.slice(0, mano.length > 0 ? mano.length - 1 : 0);
    const hole = mano.length > 0 ? mano[mano.length - 1] : null;

    visibles.forEach((c) => {
      const nodo = crearNodoCartaFaceUp(c);
      nodo.classList.add("carta-dealer-visible");
      cartasDealerEl.insertBefore(nodo, cartaOcultaDealerEl);
    });

    if (cartaOcultaDealerEl) {
      if (!hole) {
        cartaOcultaDealerEl.classList.add("hidden-screen");
      } else if (holeVisible) {
        cartaOcultaDealerEl.classList.remove("hidden-screen");
        cartaOcultaDealerEl.innerHTML = "";
        cartaOcultaDealerEl.classList.remove("bg-[#171923]");
        cartaOcultaDealerEl.classList.add("bg-[#F9F5EA]");
        const esRoja = PALOS_ROJOS.has(hole.palo);
        const valorDiv = document.createElement("div");
        valorDiv.className =
          "text-[28px]/[normal] box-border font-[Anton,system-ui,sans-serif] font-normal text-left [white-space:nowrap] " +
          (esRoja ? "text-[#8F1D2C]" : "text-[#111111]");
        valorDiv.textContent = hole.valor;
        const paloDiv = document.createElement("div");
        paloDiv.className =
          "text-[20px]/[normal] box-border font-[Inter,system-ui,sans-serif] font-normal text-left [white-space:nowrap] " +
          (esRoja ? "text-[#8F1D2C]" : "text-[#111111]");
        paloDiv.textContent = hole.palo;
        cartaOcultaDealerEl.appendChild(valorDiv);
        cartaOcultaDealerEl.appendChild(paloDiv);
      } else {
        cartaOcultaDealerEl.classList.remove("hidden-screen");
        cartaOcultaDealerEl.innerHTML = "";
        cartaOcultaDealerEl.classList.add("bg-[#171923]");
        cartaOcultaDealerEl.classList.remove("bg-[#F9F5EA]");
      }
    }
  }

  /* ---------------------------------------------------------------------
   * 5. Estado del juego (autoridad = host)
   * ------------------------------------------------------------------- */
  let esHost = false;
  let peer = null;
  let conexion = null;
  let miRol = null; // 'host' | 'guest'

  let estado = null;
  /*
    estado = {
      codigo, dificultad, objetivo,
      ronda,
      fase: 'apostando' | 'jugando' | 'dealer' | 'fin' | 'gameover',
      turno: 'host' | 'guest' | null,
      mazo: [...],
      dealer: { mano: [], holeVisible: false },
      host: { saldo, apuesta, mano: [], estadoTexto, terminado, resultado },
      guest: { saldo, apuesta, mano: [], estadoTexto, terminado, resultado },
    }
  */

  function otroRol(rol) {
    return rol === "host" ? "guest" : "host";
  }

  function nuevoJugador(saldo) {
    return { saldo, apuesta: 0, mano: [], estadoTexto: "EN ESPERA", terminado: false, resultado: null };
  }

  function iniciarEstado(codigo) {
    const cfg = DIFICULTADES[dificultadElegida];
    estado = {
      codigo,
      dificultad: dificultadElegida,
      objetivo: cfg.objetivo,
      ronda: 1,
      fase: "apostando",
      turno: null,
      mazo: crearMazo(),
      dealer: { mano: [], holeVisible: false },
      host: nuevoJugador(cfg.saldoInicial),
      guest: nuevoJugador(cfg.saldoInicial),
    };
  }

  /* ---------------------------------------------------------------------
   * 6. Comunicación P2P
   * ------------------------------------------------------------------- */
  function enviar(tipo, payload) {
    if (conexion && conexion.open) {
      conexion.send({ tipo, payload });
    }
  }

  function difundirEstado() {
    if (esHost) enviar("estado", estado);
    pintarTodo();
  }

  function generarCodigoSala() {
    const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    let s = "";
    for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return "BJ-" + s;
  }

  function codigoAIdPeer(codigo) {
    return "bj-mesa-" + codigo.replace(/^BJ-/i, "").toLowerCase();
  }

  function configurarConexion(conn, comoHost) {
    conexion = conn;
    conn.on("open", () => {
      mostrarPantallaJuego();
      if (comoHost) {
        iniciarEstado(estado.codigo);
        enviar("bienvenida", { codigo: estado.codigo });
        actualizarSalaConectada();
        difundirEstado();
      }
    });
    conn.on("data", (msg) => manejarMensaje(msg));
    conn.on("close", () => {
      if (estadoSala) estadoSala.textContent = "El rival se desconectó";
      if (estadoJugador2) estadoJugador2.textContent = "DESCONECTADO";
    });
    conn.on("error", (err) => console.error("Error de conexión:", err));
  }

  function manejarMensaje(msg) {
    if (!msg || !msg.tipo) return;
    switch (msg.tipo) {
      case "estado":
        // Solo el guest confía en el estado que envía el host.
        if (!esHost) {
          estado = msg.payload;
          pintarTodo();
        }
        break;
      case "accion":
        if (esHost) manejarAccionRemota(msg.payload);
        break;
      default:
        break;
    }
  }

  function manejarAccionRemota(accion) {
    // Solo el host procesa acciones de juego (autoridad central).
    aplicarAccion("guest", accion);
  }

  /* ---------------------------------------------------------------------
   * 7. Pantalla de login: crear / unirse
   * ------------------------------------------------------------------- */
  function mostrarPantallaJuego() {
    pantallaLogin.classList.add("hidden-screen");
    pantallaJuego.classList.remove("hidden-screen");
  }

  function actualizarSalaConectada() {
    if (cantidadJugadores) cantidadJugadores.textContent = "Jugadores 2/2";
    if (estadoSala) estadoSala.textContent = "Sala privada · rival conectado";
  }

  if (btnCrear) {
    btnCrear.addEventListener("click", () => {
      if (peer) return;
      btnCrear.classList.add("disabled");
      const codigo = generarCodigoSala();
      const idPeer = codigoAIdPeer(codigo);
      if (inputCodigo) inputCodigo.textContent = codigo;
      if (estadoSala) estadoSala.textContent = "Creando sala…";

      peer = new Peer(idPeer);
      esHost = true;
      miRol = "host";
      estado = null;

      peer.on("open", () => {
        if (estadoSala) estadoSala.textContent = "Sala privada en espera · comparte el código";
        // Reservamos el código en el estado provisional para cuando se conecte el rival.
        estado = { codigo };
      });

      peer.on("connection", (conn) => {
        configurarConexion(conn, true);
      });

      peer.on("error", (err) => {
        console.error("PeerJS error:", err);
        if (estadoSala) estadoSala.textContent = "Error al crear la sala: " + err.type;
        btnCrear.classList.remove("disabled");
      });
    });
  }

  if (btnUnirse) {
    btnUnirse.addEventListener("click", () => {
      if (peer) return;
      const textoCodigo = (inputCodigo ? inputCodigo.textContent : "").trim().toUpperCase();
      if (!textoCodigo || textoCodigo.length < 3) {
        if (estadoSala) estadoSala.textContent = "Escribe un código de mesa válido";
        return;
      }
      btnUnirse.classList.add("disabled");
      if (estadoSala) estadoSala.textContent = "Conectando a la mesa " + textoCodigo + "…";

      const idHost = codigoAIdPeer(textoCodigo);
      peer = new Peer();
      esHost = false;
      miRol = "guest";

      peer.on("open", () => {
        const conn = peer.connect(idHost, { reliable: true });
        configurarConexion(conn, false);
      });

      peer.on("error", (err) => {
        console.error("PeerJS error:", err);
        if (estadoSala) estadoSala.textContent = "No se pudo conectar: " + err.type;
        btnUnirse.classList.remove("disabled");
      });
    });
  }

  /* ---------------------------------------------------------------------
   * 8. Apuestas
   * ------------------------------------------------------------------- */
  function leerMontoApuesta() {
    const texto = (inputApuesta ? inputApuesta.textContent : "").replace(/[^0-9]/g, "");
    return texto ? parseInt(texto, 10) : 0;
  }

  function fijarMontoApuesta(valor) {
    if (inputApuesta) inputApuesta.textContent = "$" + valor;
  }

  Object.entries(fichas).forEach(([valor, el]) => {
    if (!el) return;
    el.addEventListener("click", () => {
      Object.values(fichas).forEach((f) => f && f.classList.remove("ficha-activa"));
      el.classList.add("ficha-activa");
      fijarMontoApuesta(parseInt(valor, 10));
      // Un clic en una ficha rápida apuesta ese monto de inmediato.
      confirmarApuesta();
    });
  });

  if (inputApuesta) {
    inputApuesta.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        confirmarApuesta();
      }
    });
  }

  function confirmarApuesta() {
    if (!estado || !miRol) return;
    const jugador = estado[miRol];
    if (!jugador || jugador.apuesta > 0) return;
    const monto = leerMontoApuesta();
    if (!monto || monto <= 0 || monto > jugador.saldo) {
      if (textoRepartoEl) textoRepartoEl.textContent = "Apuesta inválida";
      return;
    }
    enviarAccion({ tipo: "apostar", monto });
  }

  if (panelApuesta) {
    panelApuesta.addEventListener("dblclick", confirmarApuesta);
  }
  // Doble click sobre el monto también confirma (atajo, ya que no hay botón dedicado).
  if (inputApuesta) inputApuesta.addEventListener("dblclick", confirmarApuesta);

  /* ---------------------------------------------------------------------
   * 9. Acciones de juego (pedir / plantarse / doblar)
   * ------------------------------------------------------------------- */
  function enviarAccion(accion) {
    if (esHost) {
      aplicarAccion(miRol, accion);
    } else {
      enviar("accion", accion);
    }
  }

  if (btnPedir) btnPedir.addEventListener("click", () => enviarAccion({ tipo: "pedir" }));
  if (btnPlantarse) btnPlantarse.addEventListener("click", () => enviarAccion({ tipo: "plantarse" }));
  if (btnDoblar) btnDoblar.addEventListener("click", () => enviarAccion({ tipo: "doblar" }));

  /* ---------------------------------------------------------------------
   * 10. Motor de juego (solo se ejecuta en el host)
   * ------------------------------------------------------------------- */
  function repartirCarta() {
    if (estado.mazo.length < 10) estado.mazo = crearMazo();
    return estado.mazo.pop();
  }

  function ambosApostaron() {
    return estado.host.apuesta > 0 && estado.guest.apuesta > 0;
  }

  function iniciarReparto() {
    estado.dealer.mano = [repartirCarta(), repartirCarta()];
    estado.dealer.holeVisible = false;
    estado.host.mano = [repartirCarta(), repartirCarta()];
    estado.guest.mano = [repartirCarta(), repartirCarta()];
    estado.host.terminado = false;
    estado.guest.terminado = false;
    estado.host.estadoTexto = "TU TURNO";
    estado.guest.estadoTexto = "EN ESPERA";
    estado.turno = "host";
    estado.fase = "jugando";
  }

  function pasarTurno() {
    const actual = estado.turno;
    const siguiente = otroRol(actual);
    if (!estado[siguiente].terminado) {
      estado.turno = siguiente;
      estado[actual].estadoTexto = estado[actual].terminado ? estado[actual].estadoTexto : "EN ESPERA";
      estado[siguiente].estadoTexto = "TU TURNO";
    } else {
      estado.turno = null;
      jugarDealerYResolver();
    }
  }

  function jugarDealerYResolver() {
    estado.fase = "dealer";
    estado.dealer.holeVisible = true;
    const hostVivo = puntajeMano(estado.host.mano) <= 21;
    const guestVivo = puntajeMano(estado.guest.mano) <= 21;

    if (hostVivo || guestVivo) {
      while (puntajeMano(estado.dealer.mano) < 17) {
        estado.dealer.mano.push(repartirCarta());
      }
    }

    const puntajeDealer = puntajeMano(estado.dealer.mano);
    const dealerSePasa = puntajeDealer > 21;

    for (const rol of ["host", "guest"]) {
      const j = estado[rol];
      const pj = puntajeMano(j.mano);
      if (pj > 21) {
        j.resultado = "pierde";
        j.saldo -= j.apuesta;
      } else if (dealerSePasa || pj > puntajeDealer) {
        j.resultado = "gana";
        j.saldo += j.apuesta;
      } else if (pj === puntajeDealer) {
        j.resultado = "empata";
      } else {
        j.resultado = "pierde";
        j.saldo -= j.apuesta;
      }
    }

    estado.fase = "fin";

    if (estado.host.saldo >= estado.objetivo || estado.guest.saldo >= estado.objetivo || estado.host.saldo <= 0 || estado.guest.saldo <= 0) {
      estado.fase = "gameover";
    }

    difundirEstado();

    if (estado.fase !== "gameover") {
      setTimeout(() => {
        nuevaRonda();
        difundirEstado();
      }, 4500);
    }
  }

  function nuevaRonda() {
    estado.ronda += 1;
    estado.fase = "apostando";
    estado.turno = null;
    estado.dealer = { mano: [], holeVisible: false };
    for (const rol of ["host", "guest"]) {
      estado[rol].apuesta = 0;
      estado[rol].mano = [];
      estado[rol].terminado = false;
      estado[rol].resultado = null;
      estado[rol].estadoTexto = "APOSTANDO";
    }
  }

  function aplicarAccion(rol, accion) {
    if (!estado || !estado[rol]) return;
    const j = estado[rol];

    switch (accion.tipo) {
      case "apostar": {
        if (estado.fase !== "apostando" || j.apuesta > 0) return;
        const monto = Math.max(0, Math.min(accion.monto, j.saldo));
        if (monto <= 0) return;
        j.apuesta = monto;
        j.estadoTexto = "LISTO";
        if (ambosApostaron()) iniciarReparto();
        break;
      }
      case "pedir": {
        if (estado.fase !== "jugando" || estado.turno !== rol || j.terminado) return;
        j.mano.push(repartirCarta());
        if (puntajeMano(j.mano) >= 21) {
          j.terminado = true;
          pasarTurno();
        }
        break;
      }
      case "plantarse": {
        if (estado.fase !== "jugando" || estado.turno !== rol || j.terminado) return;
        j.terminado = true;
        pasarTurno();
        break;
      }
      case "doblar": {
        if (estado.fase !== "jugando" || estado.turno !== rol || j.terminado) return;
        if (j.mano.length !== 2 || j.apuesta > j.saldo) return;
        j.apuesta *= 2;
        j.mano.push(repartirCarta());
        j.terminado = true;
        pasarTurno();
        break;
      }
      default:
        return;
    }
    difundirEstado();
  }

  /* ---------------------------------------------------------------------
   * 11. Pintado de la interfaz según `estado`
   * ------------------------------------------------------------------- */
  function pintarTodo() {
    if (!estado || !miRol) return;
    const yo = estado[miRol];
    const rival = estado[otroRol(miRol)];

    if (textoMesaId) textoMesaId.textContent = "Mesa " + estado.codigo;
    if (turnoActualEl) turnoActualEl.textContent = "Ronda " + String(estado.ronda).padStart(2, "0") + " · " + faseTexto();
    if (montoObjetivoEl) montoObjetivoEl.textContent = "$" + estado.objetivo.toLocaleString("es");

    if (saldoTu) saldoTu.textContent = "$" + yo.saldo;
    if (saldoJugador2) saldoJugador2.textContent = "$" + rival.saldo;
    if (apuestaTu) apuestaTu.textContent = yo.apuesta > 0 ? "$" + yo.apuesta : "Sin apostar";
    if (apuestaJugador2) apuestaJugador2.textContent = "Oculta"; // nunca se revela al rival
    if (estadoTu) estadoTu.textContent = textoEstadoJugador(yo, estado.turno === miRol);
    if (estadoJugador2) estadoJugador2.textContent = textoEstadoJugador(rival, estado.turno === otroRol(miRol));

    const repartoHecho = estado.fase !== "apostando";
    if (repartoHecho) {
      renderManoJugador(cartasTu, yo.mano);
      renderManoRival(cartasJugador2, rival.mano.length);
      if (notaVisibilidad) notaVisibilidad.classList.add("hidden-screen");
    } else {
      if (cartasTu) cartasTu.innerHTML = "";
      if (cartasJugador2) cartasJugador2.innerHTML = "";
      if (notaVisibilidad) notaVisibilidad.classList.remove("hidden-screen");
    }

    renderDealer(estado.dealer.mano, estado.dealer.holeVisible);

    if (indicadorTurnoEl) {
      indicadorTurnoEl.classList.toggle("bg-[#65E6A7]", estado.fase === "jugando");
      indicadorTurnoEl.classList.toggle("bg-[#FFB23F]", estado.fase !== "jugando");
    }
    if (textoRepartoEl) textoRepartoEl.textContent = textoRepartoGlobal();

    // Panel de apuestas
    const puedeApostar = estado.fase === "apostando" && yo.apuesta === 0;
    if (panelApuesta) panelApuesta.classList.toggle("accion-desactivada", !puedeApostar);
    if (puedeApostar && !leerMontoApuesta()) fijarMontoApuesta(50);

    // Panel de acciones
    const miTurno = estado.fase === "jugando" && estado.turno === miRol && !yo.terminado;
    if (panelAcciones) panelAcciones.classList.toggle("accion-desactivada", !miTurno);
    if (labelAcciones) labelAcciones.textContent = miTurno ? "TU TURNO" : estado.fase === "jugando" ? "ESPERANDO AL RIVAL" : "SIN ACCIONES";
    if (puntajeActualEl) puntajeActualEl.textContent = "Puntos: " + (yo.mano.length ? puntajeMano(yo.mano) : 0);
    if (btnDoblar) btnDoblar.classList.toggle("accion-desactivada", !(miTurno && yo.mano.length === 2 && yo.apuesta <= yo.saldo));
    if (ayudaAcciones) {
      ayudaAcciones.textContent =
        estado.fase === "apostando"
          ? "Escribe o elige una ficha y doble clic sobre el monto para confirmar tu apuesta."
          : "Las acciones se activan después de que el dealer termine el reparto inicial.";
    }

    if (estado.fase === "fin" || estado.fase === "gameover") {
      const resultadoTexto =
        yo.resultado === "gana" ? "¡Ganaste la ronda! 🎉" : yo.resultado === "pierde" ? "Perdiste la ronda." : "Empate (push).";
      if (labelAcciones) labelAcciones.textContent = resultadoTexto;
      if (estado.fase === "gameover") {
        const ganoElJuego = yo.saldo >= estado.objetivo && yo.saldo > rival.saldo;
        const perdioTodo = yo.saldo <= 0;
        if (textoRepartoEl) {
          textoRepartoEl.textContent = ganoElJuego
            ? "¡Alcanzaste la meta! Ganaste la partida."
            : perdioTodo
            ? "Te quedaste sin saldo. Partida terminada."
            : "Partida terminada.";
        }
      }
    }
  }

  function textoEstadoJugador(j, esSuTurno) {
    if (estado.fase === "apostando") return j.apuesta > 0 ? "LISTO" : "APOSTANDO";
    if (estado.fase === "jugando") return j.terminado ? "PLANTADO" : esSuTurno ? "TU TURNO" : "EN ESPERA";
    if (estado.fase === "fin" || estado.fase === "gameover") {
      if (j.resultado === "gana") return "GANÓ LA RONDA";
      if (j.resultado === "pierde") return "PERDIÓ LA RONDA";
      if (j.resultado === "empata") return "EMPATE";
    }
    return "EN ESPERA";
  }

  function faseTexto() {
    switch (estado.fase) {
      case "apostando":
        return "fase de apuestas";
      case "jugando":
        return "turno de " + (estado.turno === miRol ? "jugador" : "rival");
      case "dealer":
        return "turno del dealer";
      case "fin":
        return "ronda finalizada";
      case "gameover":
        return "partida finalizada";
      default:
        return "";
    }
  }

  function textoRepartoGlobal() {
    switch (estado.fase) {
      case "apostando":
        return "Esperando apuestas de ambos jugadores";
      case "jugando":
        return "Cartas visibles tras el reparto";
      case "dealer":
        return "El dealer está jugando su mano";
      case "fin":
        return "Resultado de la ronda disponible";
      case "gameover":
        return "Partida finalizada";
      default:
        return "";
    }
  }
})();
