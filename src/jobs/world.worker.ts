// Does the world's heaviest arithmetic away from the main thread.
import { pack, type Job } from './work'

onmessage = (e: MessageEvent<Job>) => {
  const { msg, move } = pack(e.data)
  ;(self as unknown as Worker).postMessage(msg, move)
}
