/**
 * Main Operating System Initialization & Background Particle Canvas
 */
document.addEventListener('DOMContentLoaded', () => {
  if (!window.location.pathname.endsWith('/login.html') && !window.location.pathname.endsWith('/boot.html')) {
    fetch('/api/auth/profile', { credentials: 'same-origin' })
      .then(response => {
        if (!response.ok) {
          window.location.replace('/pages/login.html');
        }
      })
      .catch(() => {
        window.location.replace('/pages/login.html');
      });
  }

  initParticleCanvas();
  initOrbitalGlobe();
  initLiveClock();

  // Audio Mute Button
  const muteBtn = document.getElementById('muteToggleBtn');
  if (muteBtn) {
    muteBtn.addEventListener('click', () => {
      const isMuted = audioSynth.toggleMute();
      muteBtn.setAttribute('aria-pressed', String(isMuted));
      muteBtn.style.color = isMuted ? 'var(--accent-red)' : 'var(--text-secondary)';
    });
  }

  // Initial Data Load
  if (window.loadDashboardData) {
    window.loadDashboardData();
  }

  // Telemetry Polling Loop every 4 seconds
  setInterval(() => {
    if (window.loadDashboardData) {
      window.loadDashboardData();
    }
  }, 4000);
});

// Live Sci-Fi Clock
function initLiveClock() {
  const clockEl = document.getElementById('hudLiveClock');
  const dateEl = document.getElementById('hudLiveDate');
  const uptimeEl = document.getElementById('hudUptime');

  let startTime = Date.now();

  function update() {
    const now = new Date();
    if (clockEl) clockEl.textContent = now.toLocaleTimeString('en-US', { hour12: false });
    if (dateEl) dateEl.textContent = now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

    if (uptimeEl) {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      const m = Math.floor(elapsed / 60);
      const s = elapsed % 60;
      uptimeEl.textContent = `UPTIME: ${m}m ${s}s`;
    }
  }

  update();
  setInterval(update, 1000);
}

// Particle Canvas Effect
function initParticleCanvas() {
  const canvas = document.getElementById('bgCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  let width = canvas.width = window.innerWidth;
  let height = canvas.height = window.innerHeight;

  window.addEventListener('resize', () => {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
  });

  const particles = [];
  const particleCount = 45;

  for (let i = 0; i < particleCount; i++) {
    particles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.4,
      vy: (Math.random() - 0.5) * 0.4,
      radius: Math.random() * 2 + 1,
      alpha: Math.random() * 0.5 + 0.1
    });
  }

  function render() {
    ctx.clearRect(0, 0, width, height);

    // Draw particle lines
    for (let i = 0; i < particleCount; i++) {
      for (let j = i + 1; j < particleCount; j++) {
        const dx = particles[i].x - particles[j].x;
        const dy = particles[i].y - particles[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < 130) {
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.strokeStyle = `rgba(239, 51, 51, ${0.12 * (1 - dist / 130)})`;
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }
    }

    // Draw particles
    particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;

      if (p.x < 0) p.x = width;
      if (p.x > width) p.x = 0;
      if (p.y < 0) p.y = height;
      if (p.y > height) p.y = 0;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(239, 51, 51, ${p.alpha * 0.65})`;
      ctx.fill();
    });

    requestAnimationFrame(render);
  }

  render();
}

// 3D Crimson Orbital Globe (Hero Centerpiece)
function initOrbitalGlobe() {
  const canvas = document.getElementById('globeCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = 460;
  const h = 360;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);

  const cx = w / 2;
  const cy = h / 2 + 12;
  const R = 122;

  const points = [];
  const count = 420;
  for (let i = 0; i < count; i++) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const isHot = Math.sin(theta * 2.3) * Math.cos(phi * 2.1) > 0.15;
    points.push({ phi, theta, isHot, size: isHot ? 1.6 : 1.0 });
  }

  let angle = 0;

  function drawRing(rx, ry, tilt, offsetAngle) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);

    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(239, 51, 51, 0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Orbiting light node
    const ox = Math.cos(offsetAngle) * rx;
    const oy = Math.sin(offsetAngle) * ry;
    ctx.beginPath();
    ctx.arc(ox, oy, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = '#ff6b6b';
    ctx.fill();

    ctx.restore();
  }

  function frame() {
    ctx.clearRect(0, 0, w, h);

    // Ambient sphere backdrop
    const aura = ctx.createRadialGradient(cx, cy, R * 0.3, cx, cy, R * 1.45);
    aura.addColorStop(0, 'rgba(180, 28, 28, 0.25)');
    aura.addColorStop(0.6, 'rgba(90, 12, 14, 0.12)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Base dark sphere
    const sphereGrad = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.1, cx, cy, R);
    sphereGrad.addColorStop(0, 'rgba(58, 16, 18, 0.95)');
    sphereGrad.addColorStop(0.55, 'rgba(20, 8, 10, 0.98)');
    sphereGrad.addColorStop(1, 'rgba(6, 4, 6, 1)');
    ctx.fillStyle = sphereGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(239, 51, 51, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Dotted surface nodes
    for (const pt of points) {
      const t = pt.theta + angle;
      const x3d = Math.sin(pt.phi) * Math.cos(t);
      const y3d = Math.cos(pt.phi);
      const z3d = Math.sin(pt.phi) * Math.sin(t);

      if (z3d > -0.15) {
        const px = cx + x3d * R;
        const py = cy + y3d * R;
        const depthAlpha = Math.max(0.1, (z3d + 0.15) / 1.15);
        ctx.beginPath();
        ctx.arc(px, py, pt.size, 0, Math.PI * 2);
        ctx.fillStyle = pt.isHot
          ? `rgba(255, 78, 78, ${0.85 * depthAlpha})`
          : `rgba(160, 45, 45, ${0.35 * depthAlpha})`;
        ctx.fill();
      }
    }

    // Orbital rings
    drawRing(R * 1.42, R * 0.38, -0.22, angle * 1.4);
    drawRing(R * 1.56, R * 0.46, 0.28, -angle * 1.1 + 1.8);

    angle += 0.0045;
    requestAnimationFrame(frame);
  }

  frame();
}
