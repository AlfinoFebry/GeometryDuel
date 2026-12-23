// A browser can allow session storage while denying persistent storage.
// If both are blocked, the game still keeps its current in-memory state.
const stores=['localStorage','sessionStorage']

export function readSetting(key) {
  for(const store of stores) {
    try {
      const value=window[store].getItem(key)
      if(value?.trim()) return value
    } catch { /* Try the next available store. */ }
  }
  return null
}

export function saveSetting(key,value) {
  for(const store of stores) {
    try {
      window[store].setItem(key,value)
      return
    } catch { /* Storage is disabled or full. */ }
  }
}
