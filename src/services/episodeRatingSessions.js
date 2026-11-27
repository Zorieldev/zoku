export function createEpisodeRatingSessions() {
  const sessions = new Map();
  return {
    enter(key, owner, {
      rated,
      edit = false,
      policy
    } = {}) {
      const existing = sessions.get(key);
      if (existing?.policy === 'automatic') {
        existing.owners.add(owner);
        return 'automatic';
      }
      if (rated && !edit && !policy) return 'read';
      const next = existing || {
        policy: policy || (rated ? 'manual' : 'automatic'),
        owners: new Set()
      };
      next.owners.add(owner);
      sessions.set(key, next);
      return next.policy;
    },
    leave(key, owner) {
      const entry = sessions.get(key);
      if (!entry) return 0;
      entry.owners.delete(owner);
      if (!entry.owners.size) sessions.delete(key);
      return entry.owners.size;
    }
  };
}
