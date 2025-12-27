export default defineEventHandler(async (event) => {
  // handle cors, if applicable
  if (isPreflightRequest(event)) return handleCors(event, {});

  // parse target URL
  const targetUrl = getQuery<{ url?: string }>(event).url;
  if (!targetUrl)
    return await sendJson({
      event,
      status: 200,
      data: {
        message: `HLS Proxy is working (v${useRuntimeConfig(event).version})`,
      },
    });

  try {
    const headers = new Headers();
    headers.set('accept', '*/*');
    headers.set(
      'accept-language',
      'en-GB,en-US;q=0.9,en;q=0.8,zh-CN;q=0.7,zh-TW;q=0.6,zh;q=0.5,la;q=0.4,fr;q=0.3',
    );
    headers.set('cache-control', 'no-cache');
    headers.set('dnt', '1');
    headers.set('origin', 'https://flixer.sh');
    headers.set('pragma', 'no-cache');
    headers.set('priority', 'u=1, i');
    headers.set('referer', 'https://flixer.sh/');
    headers.set(
      'sec-ch-ua',
      '"Google Chrome";v="143", "Chromium";v="143", "Not A(Brand";v="24"',
    );
    headers.set('sec-ch-ua-mobile', '?0');
    headers.set('sec-ch-ua-platform', '"Windows"');
    headers.set('sec-fetch-dest', 'empty');
    headers.set('sec-fetch-mode', 'cors');
    headers.set('sec-fetch-site', 'cross-site');
    headers.set(
      'user-agent',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
    );

    const response = await fetch(targetUrl, {
      method: event.method,
      headers,
    });

    const contentType = response.headers.get('content-type') || '';

    if (
      (contentType.includes('application/vnd.apple.mpegurl') ||
        contentType.includes('text/')) &&
      response.status === 200
    ) {
      const text = await response.text();
      if (text.includes('#EXTM3U')) {
        // Rewrite playlist
        const baseUrl = new URL(targetUrl);
        const lines = text.split('\n');
        const rewritten = lines
          .map((line) => {
            line = line.trim();
            if (line.startsWith('#') || !line) {
              return line;
            } else {
              // URL
              const segmentUrl = new URL(line, baseUrl).href;
              const proxyUrl = new URL(event.url);
              proxyUrl.searchParams.set('url', segmentUrl);
              return proxyUrl.href;
            }
          })
          .join('\n');

        const respHeaders = new Headers();
        respHeaders.set('content-type', contentType);
        respHeaders.set('access-control-allow-origin', '*');
        respHeaders.set('access-control-allow-methods', 'GET, POST, OPTIONS');
        respHeaders.set('access-control-allow-headers', '*');
        return new Response(rewritten, {
          status: response.status,
          headers: respHeaders,
        });
      }
    }

    // For other responses
    const newHeaders = new Headers(response.headers);
    newHeaders.set('access-control-allow-origin', '*');
    newHeaders.set('access-control-allow-methods', 'GET, POST, OPTIONS');
    newHeaders.set('access-control-allow-headers', '*');

    return new Response(response.body, {
      status: response.status,
      headers: newHeaders,
    });
  } catch (e) {
    console.log('Error fetching', e);
    throw createError({
      statusCode: 500,
      statusMessage: 'Proxy error',
    });
  }
});
