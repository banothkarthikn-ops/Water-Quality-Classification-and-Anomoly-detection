const RIPPLE_LIFETIME_MS = 820; // Each glide ring expands and fades for about 0.8 seconds.
const WAKE_LIFETIME_MS = 360; // Wake arms fade sooner than the expanding ring.
const RIPPLE_SPACING_PX = 20; // Distance-based throttle keeps the wake smooth without event-count bursts.
const MAX_RIPPLES = 120; // Reused ring slots bound memory and drawing work.
const MIN_RIPPLE_ALPHA = 0.08;
const MAX_RIPPLE_ALPHA = 0.2;
const BASE_RING_RADIUS_PX = 3;
const MAX_RING_GROWTH_PX = 16;
const MAX_SPLASH_RIPPLES = 90; // Fixed splash-ring pool caps simultaneous click effects.
const MAX_DROPLETS = 60; // Fixed droplet pool caps simultaneous click particles.
const SPLASH_RING_COUNT = 3; // Concentric rings emitted by an ordinary pointer tap.
const CONTROL_SPLASH_RING_COUNT = 2; // Smaller ring set for buttons, links, and form controls.
const SPLASH_RING_STAGGER_MS = 90; // Delay between each expanding click ring.
const SPLASH_RING_LIFETIME_MS = 660; // Fade duration for each click ring.
const SPLASH_RING_RADIUS_PX = 34; // Base expansion distance before control scaling.
const DROPLET_COUNT = 8; // Glass-bead droplets emitted by an ordinary pointer tap.
const CONTROL_DROPLET_COUNT = 6; // Lighter splash count over interactive controls.
const DROPLET_LIFETIME_MS = 700; // Time before a droplet is removed from the drawing list.
const DROPLET_GRAVITY_PX_S2 = 420; // Downward acceleration used for each droplet's arc.
const CONTROL_SPLASH_SCALE = 0.62; // Shrinks ring radii, droplet size, and travel over controls.
const FALLBACK_AQUA = "#51e1d1"; // Used only if the active theme does not expose its aqua token.
const FALLBACK_BLUE = "#4aa8ff"; // Used only if the active theme does not expose its ocean-blue token.

export class WaterCursor {
  // Called once when the module creates the effect; prepares a fixed ring pool and stops drawing until pointer movement.
  constructor() {
    this.canvas = null;
    this.context = null;
    this.frameHandle = null;
    this.started = false;
    this.lastX = null;
    this.lastY = null;
    this.lastMoveAt = 0;
    this.distanceSinceRipple = 0;
    this.nextRipple = 0;
    this.nextSplashRipple = 0;
    this.nextDroplet = 0;
    this.colors = {
      aqua: FALLBACK_AQUA,
      blue: FALLBACK_BLUE,
      highlight: FALLBACK_AQUA,
      rim: FALLBACK_BLUE
    };
    // Called once per pool slot during construction; click effects reuse these objects until the app stops the effect.
    this.splashRipples = Array.from({ length: MAX_SPLASH_RIPPLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      startedAt: 0,
      lifetime: 0,
      maxRadius: 0,
      alpha: 0,
      color: ""
    }));
    this.droplets = Array.from({ length: MAX_DROPLETS }, () => ({
      active: false,
      x: 0,
      y: 0,
      velocityX: 0,
      velocityY: 0,
      createdAt: 0,
      lifetime: 0,
      size: 0,
      scale: 1
    }));
    // Called once per pool slot during construction; creates reusable ring state, not per-frame particles.
    this.ripples = Array.from({ length: MAX_RIPPLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      createdAt: 0,
      angle: 0,
      strength: 0
    }));

    // Passed to requestAnimationFrame; draws one frame and schedules another only while a ring is alive.
    this.frameCallback = (time) => this.drawFrame(time);
    // Triggered by pointermove; creates distance-spaced glide rings and stops immediately for touch pointers.
    this.pointerMoveCallback = (event) => this.handlePointerMove(event);
    // Triggered by pointerdown from mouse, touch, or pen; creates a compact splash at the contact point.
    this.pointerDownCallback = (event) => this.handlePointerDown(event);
    // Triggered by window resize; resizes the backing canvas without changing page layout.
    this.resizeCallback = () => this.resizeCanvas();
    // Triggered when the tab becomes hidden or visible; pauses or resumes active ring drawing.
    this.visibilityCallback = () => this.handleVisibilityChange();
    // Triggered by theme attribute changes; reloads the site's aqua and blue CSS tokens.
    this.themeCallback = () => this.updateThemeColors();
    this.themeObserver = new MutationObserver(this.themeCallback);
  }

  // Called once by the application at startup; creates the overlay and event listeners, with drawing idle until pointer movement.
  start() {
    if (this.started) return;

    this.canvas = document.createElement("canvas");
    this.canvas.className = "water-cursor-canvas";
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.setAttribute("role", "presentation");
    this.canvas.tabIndex = -1;
    this.context = this.canvas.getContext("2d");
    if (!this.context) {
      this.canvas = null;
      return;
    }

    document.body.append(this.canvas);
    this.started = true;
    this.resizeCanvas();
    this.updateThemeColors();
    window.addEventListener("pointermove", this.pointerMoveCallback, { passive: true });
    window.addEventListener("pointerdown", this.pointerDownCallback, { passive: true });
    window.addEventListener("resize", this.resizeCallback, { passive: true });
    document.addEventListener("visibilitychange", this.visibilityCallback);
    this.themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"]
    });
  }

  // Called when the app disables the effect; cancels drawing, removes listeners, and removes the overlay canvas.
  stop() {
    if (!this.started) return;

    this.cancelFrame();
    window.removeEventListener("pointermove", this.pointerMoveCallback);
    window.removeEventListener("pointerdown", this.pointerDownCallback);
    window.removeEventListener("resize", this.resizeCallback);
    document.removeEventListener("visibilitychange", this.visibilityCallback);
    this.themeObserver.disconnect();
    this.canvas.remove();
    this.canvas = null;
    this.context = null;
    this.started = false;
    this.lastX = null;
    this.lastY = null;
    this.distanceSinceRipple = 0;
    for (const ripple of this.ripples) {
      ripple.active = false;
    }
    for (const ripple of this.splashRipples) {
      ripple.active = false;
    }
    for (const droplet of this.droplets) {
      droplet.active = false;
    }
    this.nextRipple = 0;
    this.nextSplashRipple = 0;
    this.nextDroplet = 0;
  }

  // Triggered by window resize and startup; updates pixel density and CSS-pixel drawing coordinates.
  resizeCanvas() {
    if (!this.canvas || !this.context) return;

    const pixelRatio = window.devicePixelRatio || 1;
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.canvas.width = Math.round(width * pixelRatio);
    this.canvas.height = Math.round(height * pixelRatio);
    this.context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    this.context.clearRect(0, 0, width, height);
    this.requestFrame();
  }

  // Called on pointerdown; overwrites the next fixed splash-ring slot instead of growing the effect arrays.
  activateSplashRipple(x, y, startedAt, lifetime, maxRadius, alpha, color) {
    const ripple = this.splashRipples[this.nextSplashRipple];
    this.nextSplashRipple = (this.nextSplashRipple + 1) % MAX_SPLASH_RIPPLES;
    ripple.active = true;
    ripple.x = x;
    ripple.y = y;
    ripple.startedAt = startedAt;
    ripple.lifetime = lifetime;
    ripple.maxRadius = maxRadius;
    ripple.alpha = alpha;
    ripple.color = color;
  }

  // Called on pointerdown; overwrites the next fixed droplet slot instead of allocating a new particle object.
  activateDroplet(x, y, velocityX, velocityY, createdAt, lifetime, size, scale) {
    const droplet = this.droplets[this.nextDroplet];
    this.nextDroplet = (this.nextDroplet + 1) % MAX_DROPLETS;
    droplet.active = true;
    droplet.x = x;
    droplet.y = y;
    droplet.velocityX = velocityX;
    droplet.velocityY = velocityY;
    droplet.createdAt = createdAt;
    droplet.lifetime = lifetime;
    droplet.size = size;
    droplet.scale = scale;
  }

  // Triggered by the theme observer; reads existing design tokens so rings match dark and light themes.
  updateThemeColors() {
    const styles = getComputedStyle(document.documentElement);
    this.colors.aqua = styles.getPropertyValue("--aqua").trim() || FALLBACK_AQUA;
    this.colors.blue = styles.getPropertyValue("--blue").trim() || FALLBACK_BLUE;
    this.colors.highlight =
      document.documentElement.dataset.theme === "light" ? this.colors.blue : this.colors.aqua;
    this.colors.rim =
      document.documentElement.dataset.theme === "light" ? this.colors.aqua : this.colors.blue;
  }

  // Triggered by pointermove; interpolates rings along mouse or pen motion and skips touch glide trails.
  handlePointerMove(event) {
    if (!this.started) return;
    if (event.pointerType === "touch") {
      this.lastX = null;
      this.lastY = null;
      this.distanceSinceRipple = 0;
      return;
    }

    const x = event.clientX;
    const y = event.clientY;
    const now = performance.now();
    if (this.lastX === null || this.lastY === null) {
      this.lastX = x;
      this.lastY = y;
      this.lastMoveAt = now;
      return;
    }

    const dx = x - this.lastX;
    const dy = y - this.lastY;
    const distance = Math.hypot(dx, dy);
    if (distance === 0) return;

    const elapsed = Math.max(now - this.lastMoveAt, 1);
    const speed = distance / elapsed;
    this.emitAlongPath(this.lastX, this.lastY, dx, dy, distance, speed, now);
    this.lastX = x;
    this.lastY = y;
    this.lastMoveAt = now;
  }

  // Triggered by pointerdown on any device; shrinks the splash over controls while leaving their hit targets untouched.
  handlePointerDown(event) {
    if (!this.started) return;

    const target = event.target instanceof Element
      ? event.target.closest("button, a, input, select, textarea, label, [role='button'], [role='link']")
      : null;
    const scale = target ? CONTROL_SPLASH_SCALE : 1;
    const ringCount = target ? CONTROL_SPLASH_RING_COUNT : SPLASH_RING_COUNT;
    const dropletCount = target ? CONTROL_DROPLET_COUNT : DROPLET_COUNT;
    const now = performance.now();

    for (let index = 0; index < ringCount; index += 1) {
      this.activateSplashRipple(
        event.clientX,
        event.clientY,
        now + index * SPLASH_RING_STAGGER_MS,
        SPLASH_RING_LIFETIME_MS,
        (SPLASH_RING_RADIUS_PX + index * 6) * scale,
        index === 0 ? 0.32 : 0.24,
        index % 2 === 0 ? this.colors.aqua : this.colors.blue
      );
    }

    for (let index = 0; index < dropletCount; index += 1) {
      const angle = (Math.PI * 2 * index) / dropletCount + (Math.random() - 0.5) * 0.18;
      const speed = (55 + Math.random() * 45) * scale;
      this.activateDroplet(
        event.clientX,
        event.clientY,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 70 * scale,
        now,
        DROPLET_LIFETIME_MS,
        (1.8 + Math.random() * 1.1) * scale,
        scale
      );
    }

    this.requestFrame();
  }

  // Called for every non-zero pointer segment; places pooled rings at fixed path-distance intervals.
  emitAlongPath(startX, startY, dx, dy, distance, speed, now) {
    const firstOffset = RIPPLE_SPACING_PX - this.distanceSinceRipple;
    const angle = Math.atan2(dy, dx);
    const strength = 0.35 + 0.65 * Math.min(speed / 1.2, 1);

    for (let offset = firstOffset; offset <= distance; offset += RIPPLE_SPACING_PX) {
      const progress = offset / distance;
      this.activateRipple(
        startX + dx * progress,
        startY + dy * progress,
        angle,
        strength,
        now
      );
    }

    this.distanceSinceRipple = (this.distanceSinceRipple + distance) % RIPPLE_SPACING_PX;
    this.requestFrame();
  }

  // Called by emitAlongPath; reuses the next ring slot and lets the animation frame draw it.
  activateRipple(x, y, angle, strength, now) {
    const ripple = this.ripples[this.nextRipple];
    this.nextRipple = (this.nextRipple + 1) % MAX_RIPPLES;
    ripple.active = true;
    ripple.x = x;
    ripple.y = y;
    ripple.createdAt = now;
    ripple.angle = angle;
    ripple.strength = strength;
  }

  // Called after pointer movement or visibility changes; requests a frame only when drawing can proceed.
  requestFrame() {
    if (
      this.frameHandle !== null ||
      document.hidden ||
      !this.canvas ||
      !this.hasActiveEffects()
    ) {
      return;
    }
    this.frameHandle = window.requestAnimationFrame(this.frameCallback);
  }

  // Called once per requested animation frame; draws living rings and stops requesting frames when the pool is idle.
  drawFrame(now) {
    this.frameHandle = null;
    if (!this.context || !this.canvas || document.hidden) return;

    const context = this.context;
    context.clearRect(0, 0, window.innerWidth, window.innerHeight);
    let hasLivingEffect = false;

    for (const ripple of this.ripples) {
      if (!ripple.active) continue;

      const age = now - ripple.createdAt;
      if (age >= RIPPLE_LIFETIME_MS) {
        ripple.active = false;
        continue;
      }

      hasLivingEffect = true;
      const progress = age / RIPPLE_LIFETIME_MS;
      this.drawRipple(ripple, progress);
      this.drawWake(ripple, age);
    }

    for (const ripple of this.splashRipples) {
      if (!ripple.active) continue;

      const age = now - ripple.startedAt;
      if (age < 0) {
        hasLivingEffect = true;
        continue;
      }
      if (age >= ripple.lifetime) {
        ripple.active = false;
        continue;
      }

      hasLivingEffect = true;
      this.drawSplashRipple(ripple, age / ripple.lifetime);
    }

    for (const droplet of this.droplets) {
      if (!droplet.active) continue;

      const age = now - droplet.createdAt;
      if (age >= droplet.lifetime) {
        droplet.active = false;
        continue;
      }

      hasLivingEffect = true;
      this.drawDroplet(droplet, age / droplet.lifetime);
    }

    if (hasLivingEffect) this.requestFrame();
  }

  // Called from drawFrame for each live ring; draws its thin expanding translucent circle.
  drawRipple(ripple, progress) {
    const context = this.context;
    const fade = 1 - progress;
    const radius = BASE_RING_RADIUS_PX + MAX_RING_GROWTH_PX * progress * ripple.strength;
    const alpha = Math.min(
      MAX_RIPPLE_ALPHA,
      (MIN_RIPPLE_ALPHA + ripple.strength * 0.1) * fade
    );

    context.save();
    context.globalAlpha = alpha;
    context.strokeStyle = this.colors.aqua;
    context.lineWidth = 0.8;
    context.shadowColor = this.colors.aqua;
    context.shadowBlur = 5 * ripple.strength * fade;
    context.beginPath();
    context.arc(ripple.x, ripple.y, radius, 0, Math.PI * 2);
    context.stroke();
    context.restore();
  }

  // Called from drawFrame while a ring is young; draws two faint wake arms opposite the travel direction.
  drawWake(ripple, age) {
    if (age >= WAKE_LIFETIME_MS) return;

    const context = this.context;
    const fade = 1 - age / WAKE_LIFETIME_MS;
    const length = 8 + ripple.strength * 21;
    const halfWidth = length * 0.36;
    const directionX = Math.cos(ripple.angle);
    const directionY = Math.sin(ripple.angle);
    const normalX = -directionY;
    const normalY = directionX;
    const rearX = ripple.x - directionX * length;
    const rearY = ripple.y - directionY * length;
    const alpha = Math.min(MAX_RIPPLE_ALPHA, 0.08 + ripple.strength * 0.09) * fade;

    context.save();
    context.globalAlpha = alpha;
    context.strokeStyle = this.colors.blue;
    context.lineWidth = 0.75;
    context.shadowColor = this.colors.aqua;
    context.shadowBlur = 4 * fade;
    context.beginPath();
    context.moveTo(ripple.x, ripple.y);
    context.lineTo(rearX + normalX * halfWidth, rearY + normalY * halfWidth);
    context.moveTo(ripple.x, ripple.y);
    context.lineTo(rearX - normalX * halfWidth, rearY - normalY * halfWidth);
    context.stroke();
    context.restore();
  }

  // Called from drawFrame for each live click ring; draws a staggered, expanding outline with a soft fade.
  drawSplashRipple(ripple, progress) {
    const context = this.context;
    const easedGrowth = 1 - (1 - progress) ** 3;
    const radius = 3 + ripple.maxRadius * easedGrowth;

    context.save();
    context.globalAlpha = ripple.alpha * (1 - progress);
    context.strokeStyle = ripple.color;
    context.lineWidth = 0.9;
    context.shadowColor = ripple.color;
    context.shadowBlur = 7 * (1 - progress);
    context.beginPath();
    context.arc(ripple.x, ripple.y, radius, 0, Math.PI * 2);
    context.stroke();
    context.restore();
  }

  // Called from drawFrame for each live droplet; traces its gravity arc and translucent glass-bead highlights.
  drawDroplet(droplet, progress) {
    const context = this.context;
    const seconds = (progress * droplet.lifetime) / 1000;
    const x = droplet.x + droplet.velocityX * seconds;
    const y =
      droplet.y +
      droplet.velocityY * seconds +
      0.5 * DROPLET_GRAVITY_PX_S2 * seconds * seconds;
    const angle = Math.atan2(
      droplet.velocityY + DROPLET_GRAVITY_PX_S2 * seconds,
      droplet.velocityX
    ) + Math.PI / 2;
    const radius = droplet.size;
    const fade = (1 - progress) ** 1.2;

    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.globalAlpha = 0.12 * fade;
    context.fillStyle = this.colors.aqua;
    context.beginPath();
    context.ellipse(0, 0, radius * 0.68, radius, 0, 0, Math.PI * 2);
    context.fill();

    context.globalAlpha = 0.38 * fade;
    context.strokeStyle = this.colors.rim;
    context.lineWidth = 0.65 * droplet.scale;
    context.beginPath();
    context.ellipse(0, 0, radius * 0.68, radius, 0, 0, Math.PI * 2);
    context.stroke();

    context.globalAlpha = 0.65 * fade;
    context.strokeStyle = this.colors.highlight;
    context.lineWidth = 0.55 * droplet.scale;
    context.beginPath();
    context.arc(-radius * 0.1, -radius * 0.12, radius * 0.43, Math.PI * 1.12, Math.PI * 1.72);
    context.stroke();
    context.restore();
  }

  // Called by requestFrame; reports whether any glide ring, click ripple, or droplet remains active.
  hasActiveEffects() {
    for (const ripple of this.ripples) {
      if (ripple.active) return true;
    }
    for (const ripple of this.splashRipples) {
      if (ripple.active) return true;
    }
    for (const droplet of this.droplets) {
      if (droplet.active) return true;
    }
    return false;
  }

  // Triggered by visibilitychange; cancels frames while hidden and resumes only if a ring remains active.
  handleVisibilityChange() {
    if (document.hidden) {
      this.cancelFrame();
    } else {
      this.requestFrame();
    }
  }

  // Called when the tab is hidden or the effect stops; cancels any queued frame and clears its handle.
  cancelFrame() {
    if (this.frameHandle === null) return;
    window.cancelAnimationFrame(this.frameHandle);
    this.frameHandle = null;
  }
}
