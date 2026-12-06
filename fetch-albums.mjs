// 앨범 정보를 Spotify에서 가져와 albums.js 로 저장해요.
//
// 사용법 (Node 18 이상)
//   macOS / Linux : SPOTIFY_CLIENT_ID=아이디 SPOTIFY_CLIENT_SECRET=시크릿 node fetch-albums.mjs
//   Windows (PowerShell) :
//     $env:SPOTIFY_CLIENT_ID="아이디"; $env:SPOTIFY_CLIENT_SECRET="시크릿"; node fetch-albums.mjs
//
// Client Secret 은 이 스크립트에서만 쓰고, 브라우저 코드(index.html)에는 절대 넣지 마세요.
// 결과로 만들어지는 albums.js 에는 공개되어도 되는 정보(제목, 커버 주소, 링크)만 들어가요.

import { writeFile } from 'node:fs/promises';

const CLIENT_ID = process.env.SPOTIFY_CLIENT_ID;
const CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET;

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error('SPOTIFY_CLIENT_ID 와 SPOTIFY_CLIENT_SECRET 환경 변수를 먼저 넣어 주세요.');
  process.exit(1);
}

// 보여주고 싶은 앨범 목록이에요. [앨범 이름, 아티스트] 로 자유롭게 바꾸세요.
const WANTED = [
  ['Blonde', 'Frank Ocean'],
  ['Currents', 'Tame Impala'],
  ['SOS', 'SZA'],
  ['To Pimp a Butterfly', 'Kendrick Lamar'],
  ['Punisher', 'Phoebe Bridgers'],
  ["Harry's House", 'Harry Styles'],
  ['Palette', 'IU'],
  ['Get Up', 'NewJeans'],
  ['Random Access Memories', 'Daft Punk'],
  ['After Hours', 'The Weeknd'],
  ['IGOR', 'Tyler, The Creator'],
  ['Future Nostalgia', 'Dua Lipa']
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getToken() {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(CLIENT_ID + ':' + CLIENT_SECRET).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: 'grant_type=client_credentials'
  });
  if (!res.ok) throw new Error('토큰을 받지 못했어요: ' + res.status + ' ' + (await res.text()));
  return (await res.json()).access_token;
}

async function api(token, url, retried = false) {
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
  if (res.status === 429 && !retried) {
    const wait = Number(res.headers.get('Retry-After') || 2);
    console.log('  요청이 많아서 ' + wait + '초 기다려요...');
    await sleep((wait + 1) * 1000);
    return api(token, url, true);
  }
  if (!res.ok) throw new Error(res.status + ' ' + (await res.text()));
  return res.json();
}

async function findAlbum(token, title, artist) {
  const url = new URL('https://api.spotify.com/v1/search');
  url.searchParams.set('q', 'album:' + title + ' artist:' + artist);
  url.searchParams.set('type', 'album');
  url.searchParams.set('limit', '5'); // 개발 모드에서는 한 번에 최대 10개까지예요
  const data = await api(token, url);
  const items = (data.albums && data.albums.items) || [];
  const exact = items.find((a) => a.name.toLowerCase() === title.toLowerCase());
  return exact || items[0] || null;
}

const token = await getToken();
const out = [];

for (const [title, artist] of WANTED) {
  process.stdout.write(title + ' - ' + artist + ' ... ');
  try {
    const a = await findAlbum(token, title, artist);
    if (!a) { console.log('찾지 못했어요'); continue; }
    out.push({
      id: a.id,
      title: a.name,
      artist: a.artists.map((x) => x.name).join(', '),
      year: (a.release_date || '').slice(0, 4),
      cover: a.images && a.images[0] ? a.images[0].url : '',
      uri: a.uri,
      url: a.external_urls && a.external_urls.spotify
    });
    console.log('ok');
  } catch (e) {
    console.log('실패: ' + e.message);
  }
  await sleep(250);
}

if (!out.length) {
  console.error('가져온 앨범이 없어서 파일을 만들지 않았어요.');
  process.exit(1);
}

await writeFile(
  new URL('./albums.js', import.meta.url),
  '/* fetch-albums.mjs 가 만든 파일이에요. 직접 고치지 말고 스크립트를 다시 실행하세요. */\n' +
  'window.SPINDLE_ALBUMS = ' + JSON.stringify(out, null, 2) + ';\n'
);
console.log('\nalbums.js 에 ' + out.length + '장을 저장했어요.');
