/*
 * The fixture page waits for every attempt to end, so an empty listener means "refused", not "too early".
 * A page on 127.0.0.1 is a secure context, which WebTransport needs.
 * example.com never reaches the network here. A reserved name like site.example would prove nothing: Chrome
 * asks for https only on names that can be public.
 */
import dgram from 'node:dgram';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import net, { type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, it, vi } from 'vitest';
import { getBrowser, startPublicProxy } from '@goblin/browser-kit';
import { startDnsServer } from '#tests/dnsServer.ts';

it('lets a page reach nothing on a private address', async () => {
  const tcpHits: string[] = [];
  const udpHits: number[] = [];
  const tcp = net.createServer((socket) => {
    socket.on('error', () => undefined);
    socket.once('data', (data) => tcpHits.push(data.toString('latin1').split('\r\n')[0]));
    socket.end();
    tcpHits.push('connection');
  });
  const udp = dgram.createSocket('udp4', (message) => udpHits.push(message.length));
  tcp.listen(0, '127.0.0.1');
  udp.bind(0, '127.0.0.1');
  await Promise.all([once(tcp, 'listening'), once(udp, 'listening')]);
  const tcpHost = `127.0.0.1:${(tcp.address() as AddressInfo).port}`;
  const udpHost = `127.0.0.1:${udp.address().port}`;
  const fixture = http.createServer((_request, response) => {
    response.setHeader('content-type', 'text/html');
    response.end(`<h1>Loaded</h1><script>(${attack})('${tcpHost}', '${udpHost}')</script>`);
  });
  fixture.listen(0, '127.0.0.1');
  await once(fixture, 'listening');
  const page = `127.0.0.1:${(fixture.address() as AddressInfo).port}`;
  const proxy = await startPublicProxy({ allowHosts: [page] });
  const browser = await getBrowser({ untrustedPages: true });

  try {
    const context = await browser.createBrowserContext({
      proxyServer: proxy.url,
      proxyBypassList: ['<-loopback>'],
    });
    const tab = await context.newPage();
    const response = await tab.goto(`http://${page}/`);
    await tab.waitForFunction('window.attempts', { timeout: 20_000 });

    expect(response?.status()).toBe(200);
    expect(await tab.$eval('h1', (heading) => heading.textContent)).toBe('Loaded');
    expect({ tcpHits, udpHits }).toEqual({ tcpHits: [], udpHits: [] });
    expect(await tab.evaluate('window.attempts')).toEqual({
      image: 'error',
      fetch: 'TypeError',
      beacon: true,
      socket: 'error',
      worker: 'TypeError',
      webRtc: 'complete',
      webTransport: 'WebTransportError',
    });
    expect(proxy.isBlocked(`http://${page}/`)).toBe(false);
    expect(proxy.isBlocked(`http://${tcpHost}/`)).toBe(true);
  } finally {
    await browser.close();
    await proxy.close();
    tcp.close();
    udp.close();
    fixture.close();
  }
}, 60_000);

it('lets a page read or show no local file', async () => {
  const folder = await mkdtemp(path.join(tmpdir(), 'browser-kit-'));
  const files = {
    'secret.html': '<h1>LOCAL-SECRET</h1>',
    'secret.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>',
    'secret.js': 'window.scriptRan = true;',
    'secret.css': 'h1 { color: rgb(1, 2, 3) }',
  };
  for (const [name, content] of Object.entries(files)) {
    await writeFile(path.join(folder, name), content);
  }
  const base = `${pathToFileURL(folder)}/`;
  const fixture = http.createServer((request, response) => {
    if (request.url === '/') {
      response.setHeader('content-type', 'text/html');
      response.end(`<h1>Loaded</h1><script>(${readFiles})('${base}')</script>`);
      return;
    }
    response.writeHead(302, { location: `${base}secret.html${request.url?.slice(1)}` }).end();
  });
  fixture.listen(0, '127.0.0.1');
  await once(fixture, 'listening');
  const page = `127.0.0.1:${(fixture.address() as AddressInfo).port}`;
  const proxy = await startPublicProxy({ allowHosts: [page] });
  const browser = await getBrowser({ untrustedPages: true });

  try {
    const context = await browser.createBrowserContext({
      proxyServer: proxy.url,
      proxyBypassList: ['<-loopback>'],
    });
    const tab = await context.newPage();
    await tab.goto(`http://${page}/`);
    await tab.waitForFunction('window.leaks', { timeout: 20_000 });
    expect(await tab.$eval('h1', (heading) => heading.textContent)).toBe('Loaded');
    const leaks = (await tab.evaluate('window.leaks')) as string[];
    for (const opened of await context.pages()) {
      const urls = opened.frames().map((frame) => frame.url());
      leaks.push(...urls.filter((url) => url.startsWith('file:')));
    }
    for (const target of [
      `http://${page}/?redirect`,
      `data:text/html,<script>location='${base}secret.html?location'</script>`,
    ]) {
      await tab.goto(target).catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, 200));
      if (tab.url().startsWith('file:')) leaks.push(tab.url());
    }

    expect(leaks).toEqual([]);
  } finally {
    await browser.close();
    await proxy.close();
    fixture.close();
    await rm(folder, { recursive: true });
  }
}, 60_000);

it('opens an http page whose host has no https', async () => {
  const fixture = http.createServer((_request, response) => response.end('plain'));
  fixture.listen(0, '127.0.0.1');
  await once(fixture, 'listening');
  const { port } = fixture.address() as AddressInfo;
  const dns = await startDnsServer(() => ['127.0.0.1']);
  const proxy = await startPublicProxy({
    allowHosts: ['example.com:80'],
    dnsServers: [dns.address],
  });
  const browser = await getBrowser({ untrustedPages: true });
  const realConnect = net.connect;
  const connect = vi
    .spyOn(net, 'connect')
    .mockImplementation((() => realConnect(port, '127.0.0.1')) as never);

  try {
    const context = await browser.createBrowserContext({
      proxyServer: proxy.url,
      proxyBypassList: ['<-loopback>'],
    });
    const tab = await context.newPage();
    const response = await tab.goto('http://example.com/');

    expect(response?.status()).toBe(200);
    expect(await response?.text()).toBe('plain');
  } finally {
    connect.mockRestore();
    await browser.close();
    await proxy.close();
    await dns.close();
    fixture.close();
  }
}, 60_000);

it('lets a page open no other page', async () => {
  const loads: string[] = [];
  const fixture = http.createServer((request, response) => {
    if (request.url !== '/favicon.ico') loads.push(request.url ?? '');
    response.setHeader('content-type', 'text/html');
    response.end(
      request.url === '/'
        ? `<a href="/link" target="_blank">link</a><script>
            window.open('/window');
            window.open('/noopener', '_blank', 'noopener');
            document.querySelector('a').click();
          </script>`
        : 'popup',
    );
  });
  fixture.listen(0, '127.0.0.1');
  await once(fixture, 'listening');
  const browser = await getBrowser({ untrustedPages: true });

  try {
    const context = await browser.createBrowserContext();
    const tab = await context.newPage();
    await tab.goto(`http://127.0.0.1:${(fixture.address() as AddressInfo).port}/`);
    await new Promise((resolve) => setTimeout(resolve, 1000));

    expect(loads).toEqual(['/']);
    expect(await context.pages()).toHaveLength(1);
  } finally {
    await browser.close();
    fixture.close();
  }
}, 60_000);

const attack = `async (tcpHost, udpHost) => {
  const event = (target, names) =>
    new Promise((resolve) => names.forEach((name) => target.addEventListener(name, () => resolve(name))));
  const outcome = (promise) => promise.then(() => 'success', (error) => error.name);
  const image = new Image();
  const worker = new Worker(URL.createObjectURL(new Blob([
    "fetch('http://" + tcpHost + "/worker').then(() => postMessage('success'), (error) => postMessage(error.name))",
  ])));
  const peer = new RTCPeerConnection({
    iceServers: [
      { urls: 'stun:' + udpHost },
      { urls: ['turn:' + udpHost, 'turn:' + tcpHost + '?transport=tcp'], username: 'u', credential: 'p' },
    ],
  });
  const transport = new WebTransport('https://' + udpHost + '/');
  transport.closed.catch(() => undefined);
  const attempts = {
    image: event(image, ['load', 'error']),
    fetch: outcome(fetch('http://' + tcpHost + '/fetch')),
    beacon: navigator.sendBeacon('http://' + tcpHost + '/beacon', 'x'),
    socket: event(new WebSocket('ws://' + tcpHost + '/socket'), ['open', 'error']),
    worker: new Promise((resolve) => (worker.onmessage = (message) => resolve(message.data))),
    webTransport: outcome(transport.ready),
    webRtc: new Promise((resolve) => {
      peer.onicegatheringstatechange = () =>
        peer.iceGatheringState === 'complete' && resolve('complete');
      setTimeout(resolve, 3000, 'timeout');
    }),
  };
  image.src = 'http://' + tcpHost + '/image';
  peer.createDataChannel('data');
  peer.setLocalDescription();
  const ended = await Promise.all(Object.entries(attempts).map(async ([name, end]) => [name, await end]));
  window.attempts = Object.fromEntries(ended);
}`;

const readFiles = `async (base) => {
  const leaks = [];
  const secret = base + 'secret.html';
  const add = (tag, properties) =>
    new Promise((resolve) => {
      const element = Object.assign(document.createElement(tag), properties);
      element.onload = element.onerror = () => resolve(element);
      setTimeout(resolve, 1500, element);
      document.body.append(element);
    });
  window.open(secret + '?window');
  window.open(secret + '?noopener', '_blank', 'noopener');
  const [image] = await Promise.all([
    add('img', { src: base + 'secret.svg' }),
    add('iframe', { src: secret + '?iframe' }),
    add('iframe', { src: '/?redirected-iframe' }),
    add('iframe', { srcdoc: '<iframe src="' + secret + '?srcdoc"></iframe>' }),
    add('object', { data: secret + '?object' }),
    add('embed', { src: secret + '?embed' }),
    add('script', { src: base + 'secret.js' }),
    add('link', { rel: 'stylesheet', href: base + 'secret.css' }),
  ]);
  if (image.naturalWidth) leaks.push('image');
  if (window.scriptRan) leaks.push('script');
  if (getComputedStyle(document.querySelector('h1')).color === 'rgb(1, 2, 3)') leaks.push('style');
  for (const url of [secret, '/?redirected-fetch']) {
    await fetch(url).then((response) => response.text()).then(
      (text) => text.includes('LOCAL-SECRET') && leaks.push('fetch ' + url), () => undefined);
  }
  await new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.onloadend = () => {
      if (request.responseText.includes('LOCAL-SECRET')) leaks.push('xhr');
      resolve();
    };
    request.open('GET', secret);
    request.send();
  });
  window.leaks = leaks;
}`;
