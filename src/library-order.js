export function orderedSongs(songs, order) {
  const positions = new Map(order.map((id,index)=>[id,index]));
  return [...songs].sort((a,b)=>(positions.get(a.id) ?? Infinity)-(positions.get(b.id) ?? Infinity));
}

export function moveSong(songs, visible, from, target, after) {
  if (from===target || !visible.some(song=>song.id===from) || !visible.some(song=>song.id===target)) return null;
  const visibleIds = new Set(visible.map(song=>song.id));
  const next = visible.map(song=>song.id).filter(id=>id!==from);
  next.splice(next.indexOf(target)+(after ? 1 : 0),0,from);
  let index=0;
  const order=songs.map(song=>visibleIds.has(song.id) ? next[index++] : song.id);
  return order.every((id,i)=>id===songs[i].id) ? null : order;
}
