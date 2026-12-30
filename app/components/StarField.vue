<script setup lang="ts">
const canvasEl = ref<HTMLCanvasElement | null>(null)
let cleanup: (() => void) | null = null

onMounted(() => {
  const canvas = canvasEl.value
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx) return

  const BASE = 0.05
  const GIANT_COLOR = '180,184,240'
  const STAR_COLOR = '226,225,142'
  const COMET_COLOR = '226,225,224'

  let width = 0
  let height = 0
  let starCount = 0
  let cometsAllowed = false
  let stars: Star[] = []
  let rafId = 0

  const rand = (min: number, max: number) => Math.random() * (max - min) + min
  const chance = (threshold: number) => Math.floor(1000 * Math.random()) + 1 < 10 * threshold

  class Star {
    x = 0
    y = 0
    r = 1
    dx = 0
    dy = 0
    opacity = 0
    opacityTresh = 0
    step = 0
    giant = false
    comet = false
    fadingIn = true
    fadingOut: boolean | null = null

    reset() {
      this.giant = chance(3)
      this.comet = !this.giant && !cometsAllowed && chance(10)
      this.x = rand(0, width - 10)
      this.y = rand(0, height)
      this.r = rand(1.1, 2.6)
      this.dx = rand(BASE, 6 * BASE) + (this.comet ? 1 : 0) * BASE * rand(50, 120) + 2 * BASE
      this.dy = -rand(BASE, 6 * BASE) - (this.comet ? 1 : 0) * BASE * rand(50, 120)
      this.fadingOut = null
      this.fadingIn = true
      this.opacity = 0
      this.opacityTresh = rand(0.2, this.comet ? 0.6 : 1)
      this.step = rand(0.0005, 0.002) + (this.comet ? 0.001 : 0)
    }

    fadeIn() {
      if (this.fadingIn) {
        this.fadingIn = !(this.opacity > this.opacityTresh)
        this.opacity += this.step
      }
    }

    fadeOut() {
      if (this.fadingOut) {
        this.fadingOut = !(this.opacity < 0)
        this.opacity -= this.step / 2
        if (this.x > width || this.y < 0) {
          this.fadingOut = null
          this.reset()
        }
      }
    }

    move() {
      this.x += this.dx
      this.y += this.dy
      if (this.fadingOut === false) this.reset()
      if (this.x > width - width / 4 || this.y < 0) this.fadingOut = true
    }

    draw() {
      ctx.beginPath()
      if (this.giant) {
        ctx.fillStyle = `rgba(${GIANT_COLOR},${this.opacity})`
        ctx.arc(this.x, this.y, 2, 0, 2 * Math.PI, false)
      } else if (this.comet) {
        ctx.fillStyle = `rgba(${COMET_COLOR},${this.opacity})`
        ctx.arc(this.x, this.y, 1.5, 0, 2 * Math.PI, false)
        for (let k = 0; k < 30; k++) {
          ctx.fillStyle = `rgba(${COMET_COLOR},${this.opacity - this.opacity / 20 * k})`
          ctx.rect(this.x - this.dx / 4 * k, this.y - this.dy / 4 * k - 2, 2, 2)
          ctx.fill()
        }
      } else {
        ctx.fillStyle = `rgba(${STAR_COLOR},${this.opacity})`
        ctx.rect(this.x, this.y, this.r, this.r)
      }
      ctx.closePath()
      ctx.fill()
    }
  }

  function resize() {
    width = window.innerWidth
    height = window.innerHeight
    starCount = Math.round(0.216 * width)
    canvas!.width = width
    canvas!.height = height
    stars = Array.from({ length: starCount }, () => {
      const s = new Star()
      s.reset()
      return s
    })
  }

  function render() {
    ctx!.clearRect(0, 0, width, height)
    for (const s of stars) {
      s.move()
      s.fadeIn()
      s.fadeOut()
      s.draw()
    }
  }

  function tick() {
    if (document.documentElement.classList.contains('dark') && !document.hidden) {
      render()
      rafId = requestAnimationFrame(tick)
    } else {
      rafId = 0
    }
  }

  function start() {
    if (!rafId) rafId = requestAnimationFrame(tick)
  }

  function stop() {
    if (rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
    ctx.clearRect(0, 0, width, height)
  }

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  resize()
  setTimeout(() => { cometsAllowed = true }, 50)

  const onResize = () => {
    resize()
    if (reduced.matches || !document.documentElement.classList.contains('dark')) stop()
  }
  const onVisibility = () => {
    if (document.hidden) stop()
    else if (document.documentElement.classList.contains('dark')) start()
  }
  const observer = new MutationObserver(() => {
    if (document.documentElement.classList.contains('dark') && !document.hidden) start()
    else stop()
  })

  window.addEventListener('resize', onResize)
  document.addEventListener('visibilitychange', onVisibility)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  if (!reduced.matches && document.documentElement.classList.contains('dark')) start()

  cleanup = () => {
    stop()
    window.removeEventListener('resize', onResize)
    document.removeEventListener('visibilitychange', onVisibility)
    observer.disconnect()
  }
})

onBeforeUnmount(() => cleanup?.())
</script>

<template>
  <canvas
    ref="canvasEl"
    aria-hidden="true"
    class="pointer-events-none fixed inset-0 -z-10 hidden h-full w-full dark:block"
  ></canvas>
</template>
