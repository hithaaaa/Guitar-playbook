const marker="• ";

export function toggleBullets(text,start,end) {
  const lineStart=start>0 ? text.lastIndexOf("\n",start-1)+1 : 0;
  const selectionEnd=end>start && text[end-1]==="\n" ? end-1 : end;
  const newline=text.indexOf("\n",selectionEnd);
  const lineEnd=newline===-1 ? text.length : newline;
  const lines=text.slice(lineStart,lineEnd).split("\n");
  const remove=lines.every(line=>line.startsWith(marker));
  const updated=lines.map(line=>remove ? line.slice(marker.length) : line.startsWith(marker) ? line : marker+line).join("\n");
  const value=text.slice(0,lineStart)+updated+text.slice(lineEnd);
  if(start===end) {
    const delta=updated.length-lines[0].length;
    const caret=Math.max(lineStart,start+delta);
    return {value,start:caret,end:caret};
  }
  return {value,start:lineStart,end:lineStart+updated.length};
}

export function continueBullet(text,caret) {
  const start=caret>0 ? text.lastIndexOf("\n",caret-1)+1 : 0;
  const next=text.indexOf("\n",caret);
  const lineEnd=next===-1 ? text.length : next;
  const line=text.slice(start,lineEnd);
  if (!line.startsWith(marker) || caret<start+marker.length) return null;
  if (line.trim()===marker.trim()) return {value:text.slice(0,start)+text.slice(lineEnd),start,end:start};
  const inset="\n"+marker;
  const end=caret+inset.length;
  return {value:text.slice(0,caret)+inset+text.slice(caret),start:end,end};
}
