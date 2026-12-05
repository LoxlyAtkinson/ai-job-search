const original = globalThis.fetch
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const url = input instanceof Request ? input.url : String(input)
  if (url.startsWith("http://127.0.0.1") || url.startsWith("http://localhost")) {
    return original(input, init)
  }
  throw new Error(`refusing network request to ${url}`)
}) as typeof fetch
