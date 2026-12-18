export async function onRequest(context) {
  const request = context.request;
  const apiOriginValue = context.env.NOACARE_API_ORIGIN;

  if (!apiOriginValue) {
    return new Response("API service is not configured.", {
      status: 503,
      headers: { "Cache-Control": "no-store" }
    });
  }

  let apiOrigin;

  try {
    apiOrigin = new URL(apiOriginValue);

    if (
      apiOrigin.protocol !== "https:" ||
      !apiOrigin.hostname ||
      apiOrigin.username ||
      apiOrigin.password ||
      apiOrigin.pathname !== "/" ||
      apiOrigin.search ||
      apiOrigin.hash
    ) {
      throw new Error("Invalid API origin.");
    }
  } catch {
    return new Response("API service configuration is invalid.", {
      status: 503,
      headers: { "Cache-Control": "no-store" }
    });
  }

  const incomingUrl = new URL(request.url);

  if (
    incomingUrl.pathname !== "/api" &&
    !incomingUrl.pathname.startsWith("/api/")
  ) {
    return new Response("Not found.", {
      status: 404,
      headers: { "Cache-Control": "no-store" }
    });
  }

  const upstreamUrl = new URL(
    incomingUrl.pathname + incomingUrl.search,
    apiOrigin.origin
  );

  try {
    const upstreamRequest = new Request(upstreamUrl.toString(), request);

    const upstreamResponse = await fetch(upstreamRequest, {
      redirect: "manual"
    });

    // Never forward upstream redirects or backend Location headers to browsers.
    // 304 Not Modified is not a redirect and remains permitted.
    if (
      upstreamResponse.status >= 300 &&
      upstreamResponse.status < 400 &&
      upstreamResponse.status !== 304
    ) {
      return new Response("API service returned an unsupported redirect.", {
        status: 502,
        headers: { "Cache-Control": "no-store" }
      });
    }

    const responseHeaders = new Headers();

    for (const [name, value] of upstreamResponse.headers) {
      if (name.toLowerCase() !== "set-cookie") {
        responseHeaders.append(name, value);
      }
    }

    // Cloudflare Workers uses getAll(); Node.js uses getSetCookie().
    let cookies = [];

    if (typeof upstreamResponse.headers.getAll === "function") {
      cookies = upstreamResponse.headers.getAll("Set-Cookie");
    } else if (typeof upstreamResponse.headers.getSetCookie === "function") {
      cookies = upstreamResponse.headers.getSetCookie();
    }

    for (const cookie of cookies) {
      responseHeaders.append("Set-Cookie", cookie);
    }

    responseHeaders.set("Cache-Control", "no-store");

    return new Response(upstreamResponse.body, {
      status: upstreamResponse.status,
      statusText: upstreamResponse.statusText,
      headers: responseHeaders
    });
  } catch {
    return new Response("API service is temporarily unavailable.", {
      status: 502,
      headers: { "Cache-Control": "no-store" }
    });
  }
}