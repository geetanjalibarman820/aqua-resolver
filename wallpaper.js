/* =========================================================
   Aqua Resolver — Interactive Live Water Wallpaper (Canvas)
   Renders animated layered waves, glowing rising bubbles,
   and interactive mouse/click water ripples across all pages.
   ========================================================= */

(function () {
  const THEMES = {
    ocean: {
      label: "🌊 Deep Ocean",
      bgTop: "#061830",
      bgMid: "#0b2d52",
      bgBot: "#0e4d7a",
      wave1: "rgba(14, 165, 233, 0.22)",
      wave2: "rgba(56, 189, 248, 0.16)",
      wave3: "rgba(13, 148, 136, 0.18)",
      bubble: "rgba(186, 230, 253, 0.45)",
      ripple: "rgba(125, 211, 252, 0.55)",
    },
    crystal: {
      label: "💎 Crystal Aqua",
      bgTop: "#0a2e4d",
      bgMid: "#0284c7",
      bgBot: "#0d9488",
      wave1: "rgba(224, 242, 254, 0.22)",
      wave2: "rgba(103, 232, 249, 0.18)",
      wave3: "rgba(45, 212, 191, 0.18)",
      bubble: "rgba(255, 255, 255, 0.5)",
      ripple: "rgba(224, 242, 254, 0.65)",
    },
    aurora: {
      label: "🌌 Midnight Lagoon",
      bgTop: "#09152b",
      bgMid: "#1e295b",
      bgBot: "#0f4c6c",
      wave1: "rgba(99, 102, 241, 0.22)",
      wave2: "rgba(14, 165, 233, 0.18)",
      wave3: "rgba(20, 184, 166, 0.18)",
      bubble: "rgba(199, 210, 254, 0.42)",
      ripple: "rgba(165, 180, 252, 0.55)",
    },
  };

  let currentThemeKey = localStorage.getItem("aqua_wallpaper_theme") || "ocean";
  if (!THEMES[currentThemeKey]) currentThemeKey = "ocean";

  function initWallpaper() {
    if (document.getElementById("aquaLiveWallpaper")) return;

    const canvas = document.createElement("canvas");
    canvas.id = "aquaLiveWallpaper";
    canvas.setAttribute("aria-hidden", "true");
    document.body.prepend(canvas);

    const ctx = canvas.getContext("2d");
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    window.addEventListener("resize", () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    });

    // Floating water droplets / bubbles
    const bubbles = Array.from({ length: 34 }, () => createBubble(width, height, true));
    const ripples = [];

    function createBubble(w, h, randomY) {
      return {
        x: Math.random() * w,
        y: randomY ? Math.random() * h : h + 20,
        r: 2 + Math.random() * 6,
        speedY: 0.35 + Math.random() * 0.85,
        swayAmp: 0.4 + Math.random() * 0.8,
        swayFreq: 0.01 + Math.random() * 0.02,
        phase: Math.random() * Math.PI * 2,
      };
    }

    function addRipple(x, y, maxR = 95) {
      ripples.push({ x, y, r: 6, maxR, alpha: 0.7 });
      if (ripples.length > 18) ripples.shift();
    }

    let lastMove = 0;
    window.addEventListener("mousemove", (e) => {
      const now = Date.now();
      if (now - lastMove > 140) {
        addRipple(e.clientX, e.clientY, 55);
        lastMove = now;
      }
    });

    window.addEventListener("click", (e) => {
      addRipple(e.clientX, e.clientY, 120);
    });

    let t = 0;

    function drawWave(yBase, amp, freq, speed, color) {
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width; x += 18) {
        const y =
          yBase +
          Math.sin(x * freq + t * speed) * amp +
          Math.cos(x * freq * 0.5 - t * speed * 0.7) * (amp * 0.45);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }

    function animate() {
      const theme = THEMES[currentThemeKey];
      t += 0.02;

      // Gradient ocean sky/water backdrop
      const grad = ctx.createLinearGradient(0, 0, width * 0.3, height);
      grad.addColorStop(0, theme.bgTop);
      grad.addColorStop(0.55, theme.bgMid);
      grad.addColorStop(1, theme.bgBot);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Subtle glowing caustic light orbs
      for (let i = 0; i < 3; i++) {
        const cx = width * (0.2 + i * 0.3) + Math.sin(t * 0.4 + i) * 60;
        const cy = height * (0.25 + (i % 2) * 0.25) + Math.cos(t * 0.3 + i) * 40;
        const orb = ctx.createRadialGradient(cx, cy, 10, cx, cy, 240);
        orb.addColorStop(0, "rgba(56, 189, 248, 0.14)");
        orb.addColorStop(1, "rgba(56, 189, 248, 0)");
        ctx.fillStyle = orb;
        ctx.fillRect(0, 0, width, height);
      }

      // Layered animated waves
      drawWave(height * 0.62, 22, 0.0055, 1.0, theme.wave1);
      drawWave(height * 0.71, 28, 0.0042, 1.35, theme.wave2);
      drawWave(height * 0.80, 18, 0.0068, 0.8, theme.wave3);

      // Rising luminous bubbles
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        b.y -= b.speedY;
        b.x += Math.sin(b.y * b.swayFreq + b.phase) * b.swayAmp;

        if (b.y < -20) {
          bubbles[i] = createBubble(width, height, false);
        }

        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.strokeStyle = theme.bubble;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.25, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,0.65)";
        ctx.fill();
      }

      // Interactive water ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += 1.8;
        rp.alpha *= 0.965;
        if (rp.r >= rp.maxR || rp.alpha <= 0.03) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = theme.ripple;
        ctx.globalAlpha = rp.alpha;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      requestAnimationFrame(animate);
    }

    animate();
    injectThemeSwitcher();
  }

  function injectThemeSwitcher() {
    const navActions = document.querySelector(".nav-actions");
    if (!navActions || document.getElementById("wallpaperThemeSelect")) return;

    const select = document.createElement("select");
    select.id = "wallpaperThemeSelect";
    select.title = "Switch Live Wallpaper Theme";
    select.className = "wallpaper-select";

    Object.entries(THEMES).forEach(([key, val]) => {
      const opt = document.createElement("option");
      opt.value = key;
      opt.textContent = val.label;
      if (key === currentThemeKey) opt.selected = true;
      select.appendChild(opt);
    });

    select.addEventListener("change", () => {
      currentThemeKey = select.value;
      localStorage.setItem("aqua_wallpaper_theme", currentThemeKey);
    });

    navActions.prepend(select);
  }

  document.addEventListener("DOMContentLoaded", initWallpaper);
})();
