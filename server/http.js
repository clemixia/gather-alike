export function sendJson(response, status, body) {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.end(JSON.stringify(body));
}

export async function readJsonBody(request, maxBytes) {
  // Vercel parses the body before routing. Vite passes the Node request stream.
  const body = request.body;
  if (body !== undefined) return typeof body === 'string' ? JSON.parse(body) : body;

  const chunks = [];
  let bytes = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > maxBytes) return undefined;
    chunks.push(chunk);
  }

  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
