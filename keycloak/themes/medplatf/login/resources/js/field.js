// Particle field with a drifting ECG trace for the sign-in brand panel.
(function () {
  function beat(t) {
    var p = t % 1
    if (p < 0.08) return Math.sin((p / 0.08) * Math.PI) * 0.12
    if (p > 0.16 && p < 0.19) return -((p - 0.16) / 0.03) * 0.25
    if (p >= 0.19 && p < 0.22) return -0.25 + ((p - 0.19) / 0.03) * 1.25
    if (p >= 0.22 && p < 0.26) return 1 - ((p - 0.22) / 0.04) * 1.45
    if (p >= 0.26 && p < 0.29) return -0.45 + ((p - 0.26) / 0.03) * 0.45
    if (p > 0.4 && p < 0.55) return Math.sin(((p - 0.4) / 0.15) * Math.PI) * 0.22
    return 0
  }

  function start() {
    var canvas = document.querySelector('.mp-field')
    if (!canvas) return
    var ctx = canvas.getContext('2d')
    var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    var w = 0, h = 0, t = 0, particles = []
    var pointer = { x: -9999, y: -9999 }

    function resize() {
      var rect = canvas.getBoundingClientRect()
      var dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = rect.width
      h = rect.height
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      var count = Math.min(160, Math.round((w * h) / 7000))
      particles = []
      for (var i = 0; i < count; i++) {
        particles.push({ x: Math.random() * w, y: Math.random() * h, vx: 0, vy: 0, r: 0.6 + Math.random() * 1.8, a: 0.2 + Math.random() * 0.5 })
      }
    }

    function trace(baseY, amp, speed, period, color, alpha, width) {
      ctx.beginPath()
      for (var x = 0; x <= w; x += 3) {
        var d = Math.hypot(x - pointer.x, baseY - pointer.y)
        var swell = 1 + Math.max(0, 1 - d / 260) * 0.9
        var y = baseY - beat((x + t * speed) / period) * amp * swell
        if (x === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.strokeStyle = color
      ctx.globalAlpha = alpha
      ctx.lineWidth = width
      ctx.stroke()
      ctx.globalAlpha = 1
    }

    function draw() {
      ctx.clearRect(0, 0, w, h)
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i]
        var angle = Math.sin(p.x * 0.004 + t * 0.0004) * Math.cos(p.y * 0.005 - t * 0.0003) * Math.PI
        p.vx += Math.cos(angle) * 0.012
        p.vy += Math.sin(angle) * 0.012
        var dx = p.x - pointer.x, dy = p.y - pointer.y, dist = Math.hypot(dx, dy)
        if (dist < 150 && dist > 0.1) {
          var force = (1 - dist / 150) * 0.35
          p.vx += (dx / dist) * force
          p.vy += (dy / dist) * force
        }
        p.vx *= 0.94
        p.vy *= 0.94
        p.x += p.vx + 0.06
        p.y += p.vy
        if (p.x > w + 10) p.x = -10
        if (p.x < -10) p.x = w + 10
        if (p.y > h + 10) p.y = -10
        if (p.y < -10) p.y = h + 10
        ctx.globalAlpha = p.a
        ctx.fillStyle = p.r > 2 ? '#ff6b57' : p.r > 1.4 ? '#5fd0c6' : '#f6f3ec'
        if (p.r > 2) ctx.globalAlpha = p.a * 0.6
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      var at = h < 400 ? 0.5 : 0.42
      trace(h * at, Math.min(60, h * 0.16), 0.9, 520, '#5fd0c6', 0.7, 1.5)
      trace(h * (at + 0.08), Math.min(28, h * 0.07), 0.55, 380, '#f6f3ec', 0.14, 1)
    }

    function loop() {
      t += 16
      draw()
      if (!document.hidden) requestAnimationFrame(loop)
    }

    resize()
    window.addEventListener('resize', function () { resize(); if (reduced) draw() })
    canvas.parentElement.addEventListener('pointermove', function (event) {
      var rect = canvas.getBoundingClientRect()
      pointer.x = event.clientX - rect.left
      pointer.y = event.clientY - rect.top
    })
    canvas.parentElement.addEventListener('pointerleave', function () { pointer.x = pointer.y = -9999 })
    document.addEventListener('visibilitychange', function () { if (!document.hidden && !reduced) requestAnimationFrame(loop) })
    if (reduced) draw()
    else requestAnimationFrame(loop)
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start)
  else start()
})()
