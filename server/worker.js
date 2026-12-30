import { rooms } from './rooms.js';
import { assets } from './assets.js';

const security = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer'
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/room' || url.pathname === '/api/peer') {
      const origin = request.headers.get('Origin');
      const type = request.headers.get('Content-Type')?.split(';', 1)[0];
      if ((origin && origin !== url.origin && request.headers.get('Sec-Fetch-Site') !== 'same-origin') || type !== 'application/json') {
        return Response.json({ error: '잘못된 요청입니다.' }, { status: 400 });
      }
      try {
        return await rooms(request, env.DB, ctx);
      } catch (error) {
        console.error(error);
        return Response.json({ error: '경기 서버에 연결할 수 없습니다.' }, { status: 503 });
      }
    }

    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 });
    const asset = assets[url.pathname];
    if (!Object.hasOwn(assets, url.pathname)) return new Response('페이지를 찾을 수 없습니다.', { status: 404 });
    const [mime, content] = asset;
    const body = request.method === 'HEAD' ? null : !mime.startsWith('text/') ? Uint8Array.from(atob(content), byte => byte.charCodeAt(0)) : content;
    return new Response(body, {
      headers: {
        ...security,
        'Content-Type': mime,
        'Cache-Control': !mime.startsWith('text/') ? 'public, max-age=3600' : 'no-cache'
      }
    });
  }
};
