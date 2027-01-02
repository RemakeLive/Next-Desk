// Only the trusted parent obtains the short-lived upgrade credential.
// The opaque-origin frame gets data and may acknowledge or close the feed.
export function bridgeFeed(
  port: MessagePort,
  issue: () => Promise<{ ticket: string }>,
  disposed: () => void,
  rtc = false,
) {
  let socket: WebSocket | undefined
  let closed = false
  let expectingOffer = false
  let timer: ReturnType<typeof setTimeout>
  function close() {
    if (closed) return
    closed = true
    clearTimeout(timer)
    socket?.close()
    port.postMessage(null)
    port.close()
    disposed()
  }
  function guard() {
    clearTimeout(timer)
    timer = setTimeout(close, 4500)
  }
  guard()
  port.onmessage = ({ data }) => {
    const valid = expectingOffer
      ? typeof data === 'string' && data.length <= 32768 && data.startsWith('v=0')
      : data === 'next'
    if (!valid || socket?.readyState !== WebSocket.OPEN) {
      close()
      return
    }
    expectingOffer = false
    socket.send(data)
  }
  port.onmessageerror = close
  void issue()
    .then(({ ticket }) => {
      if (closed) return
      if (!/^[a-zA-Z0-9]{36}$/.test(ticket)) {
        close()
        return
      }
      const url = new URL('/channel', location.href)
      url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
      socket = new WebSocket(url, ['desk.v1', 'ticket.' + ticket])
      socket.binaryType = 'arraybuffer'
      socket.onclose = close
      socket.onerror = close
      socket.onmessage = ({ data }) => {
        if (closed) return
        expectingOffer = rtc && data === 'create'
        guard()
        port.postMessage(data, data instanceof ArrayBuffer ? [data] : [])
      }
    })
    .catch(close)
  return close
}
