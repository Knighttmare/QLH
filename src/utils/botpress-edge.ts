const botpressHost = 'https://vdk-viber-runtime-prod.bot.botpress.host'
const botpressStylesheet = `${botpressHost}/edge/webchat.css`
const botpressScript = `${botpressHost}/edge/webchat.js`

type MountedWidget = { open?: () => void | Promise<void> }
type EdgeWebchat = { mount: (config: Record<string, unknown>) => MountedWidget | void | Promise<MountedWidget | void> }
type BotpressWebchatApi = {
  open?: () => void | Promise<void>
  on?: (event: string, callback: () => void) => void
}

declare global {
  interface Window {
    VdkEdgeWebchat?: EdgeWebchat
    botpress?: BotpressWebchatApi
    __qlhBotpressMounted?: boolean
  }
}

let scriptPromise: Promise<void> | null = null
let stylesheetPromise: Promise<void> | null = null
let mountPromise: Promise<void> | null = null
let mountedWidget: MountedWidget | void

function loadStylesheet() {
  if (stylesheetPromise) return stylesheetPromise
  stylesheetPromise = new Promise<void>((resolve, reject) => {
    if (document.querySelector(`link[href="${botpressStylesheet}"]`)) return resolve()
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = botpressStylesheet
    link.onload = () => resolve()
    link.onerror = () => reject(new Error('Could not load the Botpress Webchat stylesheet.'))
    document.head.appendChild(link)
  })
  return stylesheetPromise
}

function loadScript() {
  if (window.VdkEdgeWebchat) return Promise.resolve()
  if (scriptPromise) return scriptPromise
  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${botpressScript}"]`)
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('Could not load the Botpress Webchat script.')), { once: true })
      if (window.VdkEdgeWebchat) resolve()
      return
    }
    const script = document.createElement('script')
    script.src = botpressScript
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Could not load the Botpress Webchat script.'))
    document.head.appendChild(script)
  })
  return scriptPromise
}

function hideDefaultLauncher() {
  const styleId = 'qlh-botpress-custom-launcher'
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style')
    style.id = styleId
    style.textContent = '.bpFab, .bpFabContainer, .bpProactiveBubbleContainer { display: none !important; visibility: hidden !important; pointer-events: none !important; }'
    document.head.appendChild(style)
  }
  document.querySelectorAll<HTMLElement>('.bpFab, .bpFabContainer, .bpProactiveBubbleContainer').forEach((element) => {
    if (element.style.getPropertyValue('display') !== 'none') element.style.setProperty('display', 'none', 'important')
    if (element.style.getPropertyValue('visibility') !== 'hidden') element.style.setProperty('visibility', 'hidden', 'important')
    if (element.style.getPropertyValue('pointer-events') !== 'none') element.style.setProperty('pointer-events', 'none', 'important')
  })
  if (!window.__qlhBotpressMounted) {
    const observer = new MutationObserver(hideDefaultLauncher)
    observer.observe(document.documentElement, { childList: true, subtree: true })
    window.__qlhBotpressMounted = true
  }
}

const starters = [
  'Help me choose a wig for my budget',
  'Show me soft curls and waves',
  'What colors can I order?',
  'How does delivery work?',
]

async function mountBotpress(botId: string) {
  if (mountPromise) return mountPromise
  mountPromise = (async () => {
    await Promise.all([loadStylesheet(), loadScript()])
    const response = await fetch(`${botpressHost}/edge/bots/${encodeURIComponent(botId)}/config`)
    if (!response.ok) throw new Error('Botpress could not load the QLH chat settings.')
    const config = await response.json() as { webchat?: Record<string, unknown> }
    if (!config.webchat || !window.VdkEdgeWebchat) throw new Error('The Botpress Webchat setup could not be found.')

    window.botpress?.on?.('webchat:initialized', () => { void window.botpress?.open?.() })
    hideDefaultLauncher()
    mountedWidget = await window.VdkEdgeWebchat.mount({
      ...config.webchat,
      conversationStartersEnabled: true,
      conversationStarters: starters.map((text, index) => ({ id: `qlh-starter-${index + 1}`, text, title: text, enabled: true })),
      conversationStartersDisplayStyle: 'chips',
      mode: 'bubble',
      baseUrl: botpressHost,
      botId,
    })
    hideDefaultLauncher()
  })().catch((error) => {
    mountPromise = null
    throw error
  })
  return mountPromise
}

export async function openBotpressWebchat(botId: string) {
  await mountBotpress(botId)
  if (window.botpress?.open) {
    await window.botpress.open()
    return
  }
  if (mountedWidget && typeof mountedWidget.open === 'function') {
    await mountedWidget.open()
    return
  }
  const launcher = document.querySelector<HTMLElement>('.bpFab, .bpFabContainer button')
  if (launcher) {
    launcher.click()
    return
  }
  throw new Error('Botpress loaded, but its open control was unavailable. Check the Webchat embed settings.')
}
