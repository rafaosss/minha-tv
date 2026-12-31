'use strict'
const LISTA = 'https://iptv-org.github.io/iptv/index.m3u'
const PAGINA = 150
const $ = id => document.getElementById(id)
const video = $('video')
const paises = new Intl.DisplayNames(['pt-BR'], { type: 'region' })

const ler = (k, padrao) => { try { return JSON.parse(localStorage.getItem(k)) ?? padrao } catch { return padrao } }
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }

let canais = [], favoritos = new Set(ler('favoritos', [])), limite = PAGINA, falhas = new Set(ler('falhas', [])), hls = null, atual = null, espera = null

function nomePais(codigo) {
  if (!codigo) return 'Sem país'
  try { return paises.of(codigo === 'UK' ? 'GB' : codigo) } catch { return codigo }
}

function lerM3u(texto) {
  const saida = []
  let c = null
  for (const bruta of texto.split('\n')) {
    const linha = bruta.trim()
    if (linha.startsWith('#EXTINF')) {
      const attr = n => (linha.match(new RegExp(n + '="([^"]*)"')) || [])[1] || ''
      // o nome vem depois da primeira vírgula que está fora das aspas
      const nome = linha.replace(/="[^"]*"/g, '=""').split(',').slice(1).join(',')
      const pais = (attr('tvg-id').split('@')[0].match(/\.([a-z]{2})$/) || [])[1]
      c = {
        nome: nome || 'Sem nome',
        logo: attr('tvg-logo'),
        categorias: attr('group-title').split(';').filter(x => x && x !== 'Undefined'),
        pais: pais ? pais.toUpperCase() : ''
      }
    } else if (c && /^https?:\/\//.test(linha)) {
      saida.push({ ...c, url: linha })
      c = null
    }
  }
  return saida
}

function filtrados() {
  const termo = $('busca').value.trim().toLowerCase()
  const pais = $('pais').value, cat = $('categoria').value
  const soFav = $('soFav').checked, comHttp = $('comHttp').checked
  const seguro = location.protocol === 'https:'
  return canais.filter(c =>
    (!termo || c.nome.toLowerCase().includes(termo)) &&
    (pais === '*' || c.pais === pais) &&
    (!cat || c.categorias.includes(cat)) &&
    (!soFav || favoritos.has(c.url)) &&
    ($('comFalha').checked || !falhas.has(c.url)) &&
    (comHttp || !seguro || c.url.startsWith('https:')))
}

function item(c) {
  const div = document.createElement('div')
  div.className = 'canal' + (atual === c.url ? ' ativo' : '')
  let logo = document.createElement('span')
  logo.className = 'semlogo'
  if (c.logo.startsWith('https:')) {
    logo = document.createElement('img')
    logo.loading = 'lazy'
    logo.alt = ''
    logo.onerror = () => { logo.style.visibility = 'hidden' }
    logo.src = c.logo
  }
  const nome = document.createElement('button')
  nome.className = 'nome'
  nome.textContent = c.nome
  const info = document.createElement('small')
  info.textContent = [nomePais(c.pais), ...c.categorias].join(' · ')
  nome.append(info)
  nome.onclick = () => {
    tocar(c)
    document.querySelector('.canal.ativo')?.classList.remove('ativo')
    div.classList.add('ativo')
  }
  const fav = document.createElement('button')
  fav.className = 'fav' + (favoritos.has(c.url) ? ' on' : '')
  fav.textContent = '★'
  fav.setAttribute('aria-label', 'Favoritar ' + c.nome)
  fav.onclick = () => {
    favoritos.has(c.url) ? favoritos.delete(c.url) : favoritos.add(c.url)
    gravar('favoritos', [...favoritos])
    fav.classList.toggle('on')
    if ($('soFav').checked) desenhar()
  }
  div.append(logo, nome, fav)
  return div
}

function desenhar() {
  const achados = filtrados()
  $('lista').replaceChildren(...achados.slice(0, limite).map(item))
  if (achados.length > limite) {
    const mais = document.createElement('button')
    mais.id = 'mais'
    mais.textContent = `Mostrar mais (${achados.length - limite} restantes)`
    mais.onclick = () => { limite += PAGINA; desenhar() }
    $('lista').append(mais)
  }
  if (!atual) $('status').textContent = `${achados.length} de ${canais.length} canais`
}

function marcarFalha(url, falha) {
  if (falhas.has(url) === falha) return
  falha ? falhas.add(url) : falhas.delete(url)
  gravar('falhas', [...falhas])
  desenhar()
}

function falhou({ nome, url }) {
  clearTimeout(espera)
  marcarFalha(url, true)
  $('status').textContent = `${nome}: não abriu (fora do ar, bloqueado na sua região ou pelo navegador)`
}

function tocar(c) {
  atual = c.url
  clearTimeout(espera)
  hls?.destroy()
  hls = null
  video.removeAttribute('src')
  video.load()
  $('status').textContent = `Abrindo ${c.nome}…`
  espera = setTimeout(() => falhou(c), 20000)
  video.onplaying = () => { clearTimeout(espera); $('status').textContent = c.nome; marcarFalha(c.url, false) }
  video.onerror = () => falhou(c)
  const ehHls = /\.m3u8?($|\?)/i.test(c.url)
  if (window.Hls && Hls.isSupported() && ehHls) {
    let tentativas = 0
    hls = new Hls()
    hls.on(Hls.Events.ERROR, (_, e) => {
      if (!e.fatal) return
      if (e.type === Hls.ErrorTypes.MEDIA_ERROR && tentativas++ < 2) hls.recoverMediaError()
      else { hls.destroy(); hls = null; falhou(c) }
    })
    hls.loadSource(c.url)
    hls.attachMedia(video)
  } else {
    video.src = c.url
  }
  video.play().catch(() => {})
}

function preencher() {
  const opcao = (valor, texto) => new Option(texto, valor)
  const codigos = [...new Set(canais.map(c => c.pais))].sort((a, b) => nomePais(a).localeCompare(nomePais(b), 'pt-BR'))
  $('pais').replaceChildren(opcao('*', 'Todos os países'), ...codigos.map(p => opcao(p, nomePais(p))))
  const cats = [...new Set(canais.flatMap(c => c.categorias))].sort()
  $('categoria').replaceChildren(opcao('', 'Todas as categorias'), ...cats.map(x => opcao(x, x)))
}

for (const id of ['busca', 'pais', 'categoria', 'soFav', 'comHttp', 'comFalha']) {
  $(id).addEventListener('input', () => { limite = PAGINA; desenhar(); $('lista').scrollTop = 0 })
}

async function iniciar() {
  try {
    const r = await fetch(LISTA)
    if (!r.ok) throw new Error('HTTP ' + r.status)
    canais = lerM3u(await r.text())
    preencher()
    desenhar()
  } catch (e) {
    $('status').textContent = 'Não consegui baixar a lista: ' + e.message + '. Recarregue a página.'
  }
}

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js')
iniciar()
