// ============================================================
// Offline Save Queue
// Stores pending upserts in localStorage, retries when online
// ============================================================

const QUEUE_KEY = 'sharp_offline_queue'

export function enqueueReport(payload) {
  try {
    const queue = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]')
    // Replace existing entry for same ID
    const filtered = queue.filter(p => p.id !== payload.id)
    filtered.push({ ...payload, _ts: Date.now() })
    localStorage.setItem(QUEUE_KEY, JSON.stringify(filtered))
  } catch (e) {
    console.warn('Offline queue error:', e)
  }
}

export function dequeueReport(id) {
  try {
    const queue = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]')
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue.filter(p => p.id !== id)))
  } catch {}
}

export function getPendingQueue() {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]')
  } catch { return [] }
}

export function clearQueue() {
  localStorage.removeItem(QUEUE_KEY)
}
