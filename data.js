const starterCharts = {
  "Aagi Aagi": {chart: "{comment: Opening practice loop}\n[Am]    [D]    [Am]    [D]"},
  "Perfect": {capo:1, chart:"{comment: Basic practice loop}\n[G]    [Em]    [C]    [D]"},
  "Wonderwall": {capo:2, chart:"{comment: Intro practice loop}\n[Em7]    [G]    [Dsus4]    [A7sus4]"},
  "Romanza (Spanish Romance)": {chart: `{comment: Opening four bars · fingerstyle}
[Em]
{start_of_tab}
e|--7-----7-----7-----|--7-----5-----3-----|--3-----2-----0-----|--0-----3-----7-----|
B|----0-----0-----0---|----0-----0-----0---|----0-----0-----0---|----0-----0-----0---|
G|------0-----0-----0-|------0-----0-----0-|------0-----0-----0-|------0-----0-----0-|
D|--------------------|--------------------|--------------------|--------------------|
A|--------------------|--------------------|--------------------|--------------------|
E|--0-----------------|--0-----------------|--0-----------------|--0-----------------|
{end_of_tab}`},
  "Give Me Some Sunshine": {chart:"{comment: C–F–G practice loop}\n[C]    [F]    [G]"},
};
export const catalog = [
  ["Aagi Aagi","Vivek Sagar","https://tabs.ultimate-guitar.com/tab/vivek-sagar/aagi-aagi-chords-3163790"],
  ["Perfect","Ed Sheeran","https://tabs.ultimate-guitar.com/tab/ed-sheeran/perfect-chords-1956589"],
  ["Missing You","All Time Low"],
  ["Boulevard of Broken Dreams","Green Day","https://tabs.ultimate-guitar.com/tab/green-day/boulevard-of-broken-dreams-chords-971400"],
  ["Therapy","All Time Low","https://tabs.ultimate-guitar.com/tab/all-time-low/therapy-tabs-846753"],
  ["Remembering Sunday","All Time Low","https://tabs.ultimate-guitar.com/tab/all-time-low/remembering-sunday-chords-698704"],
  ["Stairway to Heaven","Led Zeppelin","https://tabs.ultimate-guitar.com/tab/led-zeppelin/stairway-to-heaven-chords-91487"],
  ["For Baltimore","All Time Low"],
  ["I Want It That Way","Backstreet Boys"],
  ["22","Taylor Swift"],
  ["I Knew You Were Trouble","Taylor Swift"],
  ["It Ain't Me","Kygo & Selena Gomez"],
  ["Love Story","Taylor Swift","https://tabs.ultimate-guitar.com/tab/taylor-swift/love-story-chords-748688"],
  ["Counting Stars","OneRepublic"],
  ["What Makes You Beautiful","One Direction"],
  ["La Da Dee","Cody Simpson"],
  ["Some Kind of Disaster","All Time Low"],
  ["Good Things Fall Apart","ILLENIUM & Jon Bellion"],
  ["Memories","Maroon 5"],
  ["Despacito","Luis Fonsi ft. Daddy Yankee"],
  ["Secret Base (Kimi ga Kureta Mono)","Zone",null,"Anohana Japanese ending"],
  ["Wonderwall","Oasis","https://tabs.ultimate-guitar.com/tab/oasis/wonderwall-chords-27596"],
  ["Romanza (Spanish Romance)","Traditional","https://imslp.org/wiki/Romanza_(Anonymous)","Romance Anónimo Spanish guitar"],
  ["Say You Won't Let Me Go","James Arthur"],
  ["Give Me Some Sunshine","Suraj Jagan & Sharman Joshi",null,"3 Idiots C F G"],
  ["Sweet Child O' Mine","Guns N' Roses"],
  ["Dumb Ways to Die","Tangerine Kitty"],
  ["Willow","Taylor Swift"],
  ["Back in Black","AC/DC"],
  ["Kabhi Kabhi Mere Dil Mein","Mukesh & Lata Mangeshkar",null,"Kabhi Kabhie"],
  ["Naaloney Pongenu","Harris Jayaraj",null,"Surya S/O Krishnan Vaaranam Aayiram"],
  ["Uppenantha","Devi Sri Prasad",null,"Arya 2 KK"],
  ["Jiya Re","Neeti Mohan & A. R. Rahman",null,"Jab Tak Hai Jaan"],
  ["Maa","Shankar Mahadevan",null,"Taare Zameen Par"],
  ["21 Guns","Green Day"],
  ["June Ponal","Harris Jayaraj",null,"Unnale Unnale"],
  ["Kholo Kholo","Raman Mahadevan",null,"Taare Zameen Par"],
].map(([title, artist, source, aliases = ""]) => ({
  id: title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, ""),
  title, artist, aliases, source: source || `https://www.ultimate-guitar.com/search.php?search_type=title&value=${encodeURIComponent(title + " " + artist)}`,
  sourceLabel: source?.includes("imslp.org") ? "IMSLP score" : source?.includes("-tabs-") ? "Ultimate Guitar tab" : source ? "Ultimate Guitar chart" : "Find on Ultimate Guitar",
  capo: starterCharts[title]?.capo || 0, chart: starterCharts[title]?.chart || ""
}));

const major = [
  [-1,3,2,0,1,0],[-1,4,6,6,6,4],[-1,-1,0,2,3,2],[-1,6,8,8,8,6],
  [0,2,2,1,0,0],[1,3,3,2,1,1],[2,4,4,3,2,2],[3,2,0,0,0,3],
  [4,6,6,5,4,4],[-1,0,2,2,2,0],[-1,1,3,3,3,1],[-1,2,4,4,4,2]
];
const minor = [
  [-1,3,5,5,4,3],[-1,4,6,6,5,4],[-1,-1,0,2,3,1],[-1,6,8,8,7,6],
  [0,2,2,0,0,0],[1,3,3,1,1,1],[2,4,4,2,2,2],[3,5,5,3,3,3],
  [4,6,6,4,4,4],[-1,0,2,2,1,0],[-1,1,3,3,2,1],[-1,2,4,4,3,2]
];
export const chords = "C C# D D# E F F# G G# A A# B".split(" ").flatMap((name, i) => [
  { name, frets: major[i] },
  { name: name + "m", frets: minor[i] },
]).concat(Object.entries({
  A7:[-1,0,2,0,2,0], B7:[-1,2,1,2,0,2], C7:[-1,3,2,3,1,0], D7:[-1,-1,0,2,1,2],
  E7:[0,2,0,1,0,0], F7:[1,3,1,2,1,1], G7:[3,2,0,0,0,1], Cadd9:[-1,3,2,0,3,3],
  Bm7:[-1,2,4,2,3,2], A7sus4:[-1,0,2,0,3,3], Dsus4:[-1,-1,0,2,3,3], Asus4:[-1,0,2,2,3,0], Em7:[0,2,2,0,3,3],
  Am7:[-1,0,2,0,1,0], Dm7:[-1,-1,0,2,1,1], Gmaj7:[3,2,0,0,0,2],
  Cmaj7:[-1,3,2,0,0,0], Fmaj7:[-1,-1,3,2,1,0], "D/F#":[2,-1,0,2,3,2],
  "G/B":[-1,2,0,0,0,3], G5:[3,5,5,-1,-1,-1], E5:[0,2,2,-1,-1,-1],
  A5:[-1,0,2,2,-1,-1], D5:[-1,-1,0,2,3,-1]
}).map(([name, frets]) => ({name, frets})));

export const demo = {
  id: "last-light", title: "Last Light", artist: "Fretbook original", aliases: "demo",
  capo: 2, source: null, sourceLabel: "", chart: `{start_of_verse: Verse 1}
[G]I left my jacket [D]on the chair
[Em]The room still held the [C]evening air
[G]Outside a train went [D]rolling by
[Em]One window caught the [C]last of the sky

{start_of_chorus: Chorus}
[C]Stay until the [G]last light fades
[D]Listen to the [Em]sound it makes
[C]Let the quiet [G]settle in
[D]We can start a[Em]gain

{start_of_verse: Verse 2}
[G]The corner store was [D]closing down
[Em]A single bike crossed [C]through the town
[G]I took the long way [D]home with you
[Em]The streetlights blinked and [C]we walked through

{start_of_chorus: Chorus}
[C]Stay until the [G]last light fades
[D]Listen to the [Em]sound it makes
[C]Let the quiet [G]settle in
[D]We can start a[Em]gain

{start_of_bridge: Bridge}
[Am]Every door we [C]passed was still
[G]Moonlight on the [D]windowsill
[Am]Take your time and [C]walk with me
[G]There's nowhere else we [D]have to be

{start_of_chorus: Chorus}
[C]Stay until the [G]last light fades
[D]Listen to the [Em]sound it makes
[C]Let the quiet [G]settle in
[D]We can start a[Em]gain`
};



