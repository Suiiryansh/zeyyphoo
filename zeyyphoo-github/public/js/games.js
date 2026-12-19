(() => {
  let activeCleanup = null;

  function stopActiveGame() {
    if (typeof activeCleanup === 'function') {
      try {
        activeCleanup();
      } catch {
        // ignore
      }
      activeCleanup = null;
    }
  }

  function saveHighScore(gameKey, score) {
    const scores = { ...(window.ZState.store?.highScores || {}) };
    if (score > (scores[gameKey] || 0)) {
      scores[gameKey] = score;
      window.ZState.store = { ...(window.ZState.store || {}), highScores: scores };
      window.ZApi.dispatch('store:setKey', { key: 'highScores', value: scores }).catch(() => {});
      return true;
    }
    return false;
  }

  function getHighScore(gameKey) {
    return window.ZState.store?.highScores?.[gameKey] || 0;
  }

  function mountSnake(container) {
    stopActiveGame();
    let score = 0;
    let best = getHighScore('snake');
    container.innerHTML = `
      <div class="game-stage">
        <div class="game-hud">
          <span>Score: <strong id="snScore">0</strong></span>
          <span>Best: <strong id="snBest">${best}</strong></span>
        </div>
        <canvas id="snakeCanvas" class="game-canvas" width="260" height="260"></canvas>
        <div class="dpad-row">
          <button class="btn-ghost btn-sm" data-dir="left">←</button>
          <button class="btn-ghost btn-sm" data-dir="up">↑</button>
          <button class="btn-ghost btn-sm" data-dir="down">↓</button>
          <button class="btn-ghost btn-sm" data-dir="right">→</button>
        </div>
        <button class="btn-primary btn-sm" id="snRestart">Restart</button>
      </div>
    `;
    const canvas = container.querySelector('#snakeCanvas');
    const ctx = canvas.getContext('2d');
    const grid = 20;
    const cell = canvas.width / grid;
    let snake = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
    let dir = { x: 1, y: 0 };
    let nextDir = { x: 1, y: 0 };
    let food = spawnFood();
    let dead = false;

    function spawnFood() {
      let pt;
      do {
        pt = { x: Math.floor(Math.random() * grid), y: Math.floor(Math.random() * grid) };
      } while (snake.some((s) => s.x === pt.x && s.y === pt.y));
      return pt;
    }

    function setDir(name) {
      if (name === 'up' && dir.y !== 1) nextDir = { x: 0, y: -1 };
      if (name === 'down' && dir.y !== -1) nextDir = { x: 0, y: 1 };
      if (name === 'left' && dir.x !== 1) nextDir = { x: -1, y: 0 };
      if (name === 'right' && dir.x !== -1) nextDir = { x: 1, y: 0 };
    }

    function reset() {
      snake = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
      dir = { x: 1, y: 0 };
      nextDir = { x: 1, y: 0 };
      food = spawnFood();
      score = 0;
      dead = false;
      const el = container.querySelector('#snScore');
      if (el) el.textContent = '0';
    }

    function tick() {
      if (!dead) {
        dir = nextDir;
        const head = { x: (snake[0].x + dir.x + grid) % grid, y: (snake[0].y + dir.y + grid) % grid };
        if (snake.some((s) => s.x === head.x && s.y === head.y)) {
          dead = true;
          window.ZSound.gameover();
          if (saveHighScore('snake', score)) {
            best = score;
            const bEl = container.querySelector('#snBest');
            if (bEl) bEl.textContent = String(best);
          }
        } else {
          snake.unshift(head);
          if (head.x === food.x && head.y === food.y) {
            score += 10;
            window.ZSound.score();
            const sEl = container.querySelector('#snScore');
            if (sEl) sEl.textContent = String(score);
            food = spawnFood();
          } else {
            snake.pop();
          }
        }
      }

      ctx.fillStyle = '#060b16';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Subtle grid dots
      ctx.fillStyle = 'rgba(148,163,184,0.12)';
      for (let y = 0; y < grid; y++) {
        for (let x = 0; x < grid; x++) {
          ctx.fillRect(x * cell + cell / 2, y * cell + cell / 2, 1.5, 1.5);
        }
      }

      // Food
      ctx.fillStyle = '#ec4899';
      ctx.beginPath();
      ctx.arc(food.x * cell + cell / 2, food.y * cell + cell / 2, cell * 0.42, 0, Math.PI * 2);
      ctx.fill();

      // Snake
      snake.forEach((seg, idx) => {
        ctx.fillStyle = idx === 0 ? '#67e8f9' : '#22d3ee';
        ctx.fillRect(seg.x * cell + 1, seg.y * cell + 1, cell - 2, cell - 2);
      });

      if (dead) {
        ctx.fillStyle = 'rgba(2,6,23,0.72)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 20px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('GAME OVER', canvas.width / 2, canvas.height / 2 - 4);
        ctx.font = '12px system-ui';
        ctx.fillStyle = '#67e8f9';
        ctx.fillText('Tap Restart to play again', canvas.width / 2, canvas.height / 2 + 18);
      }
    }

    const onKey = (e) => {
      if (['ArrowUp', 'w', 'W'].includes(e.key)) { setDir('up'); e.preventDefault(); }
      else if (['ArrowDown', 's', 'S'].includes(e.key)) { setDir('down'); e.preventDefault(); }
      else if (['ArrowLeft', 'a', 'A'].includes(e.key)) { setDir('left'); e.preventDefault(); }
      else if (['ArrowRight', 'd', 'D'].includes(e.key)) { setDir('right'); e.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    container.querySelectorAll('[data-dir]').forEach((b) => b.addEventListener('click', () => setDir(b.dataset.dir)));
    container.querySelector('#snRestart').addEventListener('click', reset);

    const timer = setInterval(tick, 115);
    tick();
    activeCleanup = () => {
      clearInterval(timer);
      window.removeEventListener('keydown', onKey);
    };
  }

  function mount2048(container) {
    stopActiveGame();
    let score = 0;
    let best = getHighScore('g2048');
    let board = Array.from({ length: 4 }, () => [0, 0, 0, 0]);

    const colorMap = {
      0: 'rgba(255,255,255,0.06)',
      2: '#1e293b',
      4: '#334155',
      8: '#0284c7',
      16: '#0891b2',
      32: '#4f46e5',
      64: '#7c3aed',
      128: '#9333ea',
      256: '#db2777',
      512: '#e11d48',
      1024: '#d97706',
      2048: '#10b981',
    };

    function addTile() {
      const empty = [];
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          if (board[r][c] === 0) empty.push([r, c]);
        }
      }
      if (!empty.length) return;
      const [r, c] = empty[Math.floor(Math.random() * empty.length)];
      board[r][c] = Math.random() < 0.9 ? 2 : 4;
    }

    function slideRow(row) {
      const arr = row.filter((v) => v !== 0);
      for (let i = 0; i < arr.length - 1; i++) {
        if (arr[i] === arr[i + 1]) {
          arr[i] *= 2;
          score += arr[i];
          arr.splice(i + 1, 1);
        }
      }
      while (arr.length < 4) arr.push(0);
      return arr;
    }

    function move(dir) {
      const before = JSON.stringify(board);
      if (dir === 'left') {
        board = board.map((r) => slideRow(r));
      } else if (dir === 'right') {
        board = board.map((r) => slideRow([...r].reverse()).reverse());
      } else if (dir === 'up') {
        for (let c = 0; c < 4; c++) {
          const col = slideRow([board[0][c], board[1][c], board[2][c], board[3][c]]);
          for (let r = 0; r < 4; r++) board[r][c] = col[r];
        }
      } else if (dir === 'down') {
        for (let c = 0; c < 4; c++) {
          const col = slideRow([board[3][c], board[2][c], board[1][c], board[0][c]]).reverse();
          for (let r = 0; r < 4; r++) board[r][c] = col[r];
        }
      }
      if (JSON.stringify(board) !== before) {
        addTile();
        window.ZSound.tap();
        if (saveHighScore('g2048', score)) best = score;
        render();
      }
    }

    function render() {
      container.innerHTML = `
        <div class="game-stage">
          <div class="game-hud">
            <span>Score: <strong>${score}</strong></span>
            <span>Best: <strong>${best}</strong></span>
          </div>
          <div class="g2048-board">
            ${board.flat().map((v) => `<div class="g2048-cell" style="background:${colorMap[v] || '#f59e0b'}">${v || ''}</div>`).join('')}
          </div>
          <div class="dpad-row">
            <button class="btn-ghost btn-sm" data-m="left">←</button>
            <button class="btn-ghost btn-sm" data-m="up">↑</button>
            <button class="btn-ghost btn-sm" data-m="down">↓</button>
            <button class="btn-ghost btn-sm" data-m="right">→</button>
          </div>
          <button class="btn-primary btn-sm" id="g2048Reset">New Game</button>
        </div>
      `;
      container.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => move(b.dataset.m)));
      container.querySelector('#g2048Reset').addEventListener('click', () => {
        score = 0;
        board = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
        addTile();
        addTile();
        render();
      });
    }

    const onKey = (e) => {
      if (['ArrowLeft', 'a', 'A'].includes(e.key)) { move('left'); e.preventDefault(); }
      else if (['ArrowRight', 'd', 'D'].includes(e.key)) { move('right'); e.preventDefault(); }
      else if (['ArrowUp', 'w', 'W'].includes(e.key)) { move('up'); e.preventDefault(); }
      else if (['ArrowDown', 's', 'S'].includes(e.key)) { move('down'); e.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    addTile();
    addTile();
    render();
    activeCleanup = () => window.removeEventListener('keydown', onKey);
  }

  function mountBrickBreaker(container) {
    stopActiveGame();
    let best = getHighScore('brick');
    container.innerHTML = `
      <div class="game-stage">
        <div class="game-hud">
          <span>Score: <strong id="brScore">0</strong></span>
          <span>Best: <strong id="brBest">${best}</strong></span>
        </div>
        <canvas id="brickCanvas" class="game-canvas" width="268" height="310"></canvas>
        <div class="li-sub">Move mouse/touch inside canvas or use ← → keys</div>
        <button class="btn-primary btn-sm" id="brRestart">Restart</button>
      </div>
    `;
    const canvas = container.querySelector('#brickCanvas');
    const ctx = canvas.getContext('2d');
    let paddleX = canvas.width / 2 - 34;
    let ball = { x: canvas.width / 2, y: 240, dx: 2.5, dy: -2.8, r: 6 };
    let score = 0;
    let dead = false;
    let bricks = [];

    function initBricks() {
      bricks = [];
      const colors = ['#22d3ee', '#818cf8', '#a855f7', '#ec4899'];
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 6; c++) {
          bricks.push({ x: 10 + c * 42, y: 24 + r * 20, w: 37, h: 14, alive: true, color: colors[r] });
        }
      }
    }

    function reset() {
      paddleX = canvas.width / 2 - 34;
      ball = { x: canvas.width / 2, y: 240, dx: 2.5, dy: -2.8, r: 6 };
      score = 0;
      dead = false;
      initBricks();
      const s = container.querySelector('#brScore');
      if (s) s.textContent = '0';
    }

    let raf;
    function frame() {
      ctx.fillStyle = '#060b16';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (!dead) {
        ball.x += ball.dx;
        ball.y += ball.dy;
        if (ball.x < ball.r || ball.x > canvas.width - ball.r) ball.dx *= -1;
        if (ball.y < ball.r) ball.dy *= -1;
        if (ball.y + ball.r >= canvas.height - 20 && ball.x >= paddleX && ball.x <= paddleX + 68 && ball.dy > 0) {
          ball.dy *= -1;
          ball.dx = ((ball.x - (paddleX + 34)) / 34) * 3.8;
          window.ZSound.tap();
        }
        if (ball.y > canvas.height) {
          dead = true;
          window.ZSound.gameover();
          if (saveHighScore('brick', score)) {
            best = score;
            const bEl = container.querySelector('#brBest');
            if (bEl) bEl.textContent = String(best);
          }
        }
        for (const b of bricks) {
          if (!b.alive) continue;
          if (ball.x > b.x && ball.x < b.x + b.w && ball.y > b.y && ball.y < b.y + b.h) {
            b.alive = false;
            ball.dy *= -1;
            score += 15;
            window.ZSound.score();
            const s = container.querySelector('#brScore');
            if (s) s.textContent = String(score);
          }
        }
        if (bricks.every((b) => !b.alive)) initBricks();
      }

      for (const b of bricks) {
        if (!b.alive) continue;
        ctx.fillStyle = b.color;
        ctx.fillRect(b.x, b.y, b.w, b.h);
      }

      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(paddleX, canvas.height - 20, 68, 8);

      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
      ctx.fill();

      if (dead) {
        ctx.fillStyle = 'rgba(2,6,23,0.72)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 18px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('Ball Dropped!', canvas.width / 2, canvas.height / 2);
      }

      raf = requestAnimationFrame(frame);
    }

    const onMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX ?? e.touches?.[0]?.clientX ?? 0) - rect.left;
      paddleX = Math.max(0, Math.min(canvas.width - 68, x * (canvas.width / rect.width) - 34));
    };
    const onKey = (e) => {
      if (e.key === 'ArrowLeft') paddleX = Math.max(0, paddleX - 20);
      if (e.key === 'ArrowRight') paddleX = Math.min(canvas.width - 68, paddleX + 20);
    };
    canvas.addEventListener('pointermove', onMove);
    window.addEventListener('keydown', onKey);
    container.querySelector('#brRestart').addEventListener('click', reset);

    initBricks();
    raf = requestAnimationFrame(frame);
    activeCleanup = () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointermove', onMove);
      window.removeEventListener('keydown', onKey);
    };
  }

  function mountFlappy(container) {
    stopActiveGame();
    let best = getHighScore('flappy');
    container.innerHTML = `
      <div class="game-stage">
        <div class="game-hud">
          <span>Score: <strong id="flScore">0</strong></span>
          <span>Best: <strong id="flBest">${best}</strong></span>
        </div>
        <canvas id="flappyCanvas" class="game-canvas" width="268" height="310"></canvas>
        <div class="li-sub">Tap canvas or press Space to boost</div>
        <button class="btn-primary btn-sm" id="flRestart">Restart</button>
      </div>
    `;
    const canvas = container.querySelector('#flappyCanvas');
    const ctx = canvas.getContext('2d');
    let y = 140;
    let vy = 0;
    let pipes = [];
    let tickCount = 0;
    let score = 0;
    let dead = false;

    function reset() {
      y = 140;
      vy = 0;
      pipes = [];
      tickCount = 0;
      score = 0;
      dead = false;
      const s = container.querySelector('#flScore');
      if (s) s.textContent = '0';
    }

    function flap() {
      if (dead) return reset();
      vy = -5.2;
      window.ZSound.tap();
    }

    let raf;
    function frame() {
      ctx.fillStyle = '#060b16';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (!dead) {
        tickCount++;
        if (tickCount % 95 === 0) {
          const gapY = 55 + Math.random() * 130;
          pipes.push({ x: canvas.width, gapY, gap: 94, passed: false });
        }
        vy += 0.25;
        y += vy;
        for (const p of pipes) {
          p.x -= 2.1;
          if (!p.passed && p.x + 36 < 62) {
            p.passed = true;
            score++;
            window.ZSound.score();
            const s = container.querySelector('#flScore');
            if (s) s.textContent = String(score);
          }
          if (62 + 10 > p.x && 62 - 10 < p.x + 36 && (y - 10 < p.gapY || y + 10 > p.gapY + p.gap)) {
            dead = true;
          }
        }
        pipes = pipes.filter((p) => p.x > -50);
        if (y < 0 || y > canvas.height) dead = true;
        if (dead) {
          window.ZSound.gameover();
          if (saveHighScore('flappy', score)) {
            best = score;
            const bEl = container.querySelector('#flBest');
            if (bEl) bEl.textContent = String(best);
          }
        }
      }

      ctx.fillStyle = '#6366f1';
      for (const p of pipes) {
        ctx.fillRect(p.x, 0, 36, p.gapY);
        ctx.fillRect(p.x, p.gapY + p.gap, 36, canvas.height);
      }

      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(62, y, 10, 0, Math.PI * 2);
      ctx.fill();

      if (dead) {
        ctx.fillStyle = 'rgba(2,6,23,0.72)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 18px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('Tap to Retry', canvas.width / 2, canvas.height / 2);
      }

      raf = requestAnimationFrame(frame);
    }

    const onKey = (e) => {
      if (e.code === 'Space') { flap(); e.preventDefault(); }
    };
    canvas.addEventListener('pointerdown', flap);
    window.addEventListener('keydown', onKey);
    container.querySelector('#flRestart').addEventListener('click', reset);

    raf = requestAnimationFrame(frame);
    activeCleanup = () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', flap);
      window.removeEventListener('keydown', onKey);
    };
  }

  window.ZGames = {
    stopActiveGame,
    getHighScore,
    mountSnake,
    mount2048,
    mountBrickBreaker,
    mountFlappy,
  };
})();
