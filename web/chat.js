const chat = document.getElementById('chat');
const source = location.pathname.split('/')[2] || 'all';
const stream = new EventSource('/events?source=' + encodeURIComponent(source));
let last = 0;
// Duplicate bot message filter
const botNames = new Set(['streamlabs']);
const recentBotMessages = new Map();
const duplicateWindow = 60000;
stream.onmessage = ({data}) => {
  const msg = JSON.parse(data);
  if (msg.seq <= last) return;
  last = msg.seq;
  if (!['youtube','twitch'].includes(msg.source)) return;
  // Prevent duplicate bot messages across platforms
if (botNames.has(msg.name.trim().toLowerCase().replace(/^@/, ''))) {
    const key = msg.text.trim().replace(/\s+/g, ' ').toLowerCase();
    const now = Date.now();

    for (const [text, entry] of recentBotMessages) {
        if (now - entry.time >= duplicateWindow) {const botNames = new Set(['streamlabs']);
            recentBotMessages.delete(text);
        }
    }

    const previous = recentBotMessages.get(key);

    if (previous && previous.source !== msg.source) {
        return;
    }

    recentBotMessages.set(key, {
        source: msg.source,
        time: now
    });
}
  const card = document.createElement('article');
  card.className = 'card' + (msg.paid ? ' paid' : '');
  const header = document.createElement('header');
  const icon = document.createElement('span');
  icon.className = 'platform ' + msg.source;
  if (msg.source === 'youtube') {
  icon.textContent = '▶';
} else {
  icon.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24" width="14" height="14">
    <path fill="white" d="M11.571 4.714h1.715v5.143h-1.715zm4.715 0H18v5.143h-1.714zM6 0 1.714 4.286v15.428h5.143V24l4.286-4.286h3.428l7.715-7.714V0zm14.571 11.143-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714z"/>
  </svg>`;
}
  icon.title = msg.source;
  const name = document.createElement('span');
  name.className = 'name'; name.textContent = msg.name;
  header.append(icon, name);
  const body = document.createElement('div'); body.className = 'message'; body.textContent = msg.text;
  card.append(header, body); chat.append(card);
  while(chat.children.length > 4) chat.firstElementChild.remove();
  while(chat.children.length > 1 && chat.scrollHeight > window.innerHeight) chat.firstElementChild.remove();
};
window.addEventListener('resize', () => {while(chat.children.length > 1 && chat.scrollHeight > window.innerHeight) chat.firstElementChild.remove();});
// SSE reconnects automatically. A server restart resets its sequence counter.
stream.onerror = () => {last = 0; chat.replaceChildren();};
