export function parseChart(chart) {
  let tab = false;
  return chart.split(/\r?\n/).flatMap(line => {
    const label = line.match(/^\{(?:start_of_(verse|chorus|bridge)|(?:comment|c))(?::\s*(.*?))?\}$/i);
    if (label) return [{type:"section", text:label[2] || label[1]}];
    if (/^\{(?:start_of_tab|sot)\}$/i.test(line)) { tab = true; return []; }
    if (/^\{(?:end_of_tab|eot)\}$/i.test(line)) { tab = false; return []; }
    if (tab) return [{type:"tab", text:line}];
    if (/^\{[^}]+\}$/.test(line)) return [];
    const matches = [...line.matchAll(/\[([^\[\]\n]+)\]/g)];
    if (!matches.length) return [{type:"lyric", text:line}];
    const before = line.slice(0, matches[0].index);
    const segments = matches.map((match, index) => ({
      chord:match[1].trim(),
      text:line.slice(match.index + match[0].length, matches[index + 1]?.index)
    }));
    return [{type:"chords", before, segments}];
  });
}

const flats = {Db:"C#", Eb:"D#", Gb:"F#", Ab:"G#", Bb:"A#", Cb:"B", Fb:"E", "B#":"C", "E#":"F"};
export function chordKey(name) {
  return name.replaceAll("♭","b").replaceAll("♯","#")
    .replace(/(^|\/)([A-G][b#]?)/g, (_, prefix, note) => prefix + (flats[note] || note))
    .replace(/^([A-G]#?)min(?=\d|$)/, "$1m");
}

export function customShapes(chart) {
  return [...chart.matchAll(/^\{define:\s*(\S+)\s+frets\s+((?:[xX]|\d{1,2})(?:[ \t]+(?:[xX]|\d{1,2})){5})[ \t]*\}$/gm)]
    .map(([, name, raw]) => ({
      name:chordKey(name),
      frets:raw.split(/[ \t]+/).map(mark => /^x$/i.test(mark) ? -1 : Number(mark))
    }))
    .filter(({frets}) => {
      const pressed = frets.filter(fret=>fret>0);
      return frets.every(fret => fret<=24) && (!pressed.length || Math.max(...pressed)-Math.min(...pressed)<=3);
    });
}
