(() => {
  const messages = {
    en: 'English|31 days.|Just meat.|Join the map|I have questions|Join the map|Who’s in|What to eat|Questions|Resources|Sponsors',
    es: 'Español|31 días.|Solo carne.|Unirme al mapa|Tengo preguntas|Unirme|Participantes|Qué comer|Preguntas|Recursos|Patrocinadores',
    pt: 'Português|31 dias.|Só carne.|Entrar no mapa|Tenho dúvidas|Participar|Participantes|O que comer|Perguntas|Recursos|Patrocinadores',
    fr: 'Français|31 jours.|Rien que de la viande.|Rejoindre la carte|J’ai des questions|Rejoindre|Participants|Que manger|Questions|Ressources|Partenaires',
    de: 'Deutsch|31 Tage.|Nur Fleisch.|Mitmachen|Ich habe Fragen|Mitmachen|Wer ist dabei?|Was essen?|Fragen|Ressourcen|Sponsoren',
    it: 'Italiano|31 giorni.|Solo carne.|Aggiungimi alla mappa|Ho delle domande|Partecipa|Partecipanti|Cosa mangiare|Domande|Risorse|Sponsor',
    nl: 'Nederlands|31 dagen.|Alleen vlees.|Zet mij op de kaart|Ik heb vragen|Meedoen|Wie doet mee?|Wat eten?|Vragen|Bronnen|Sponsors',
    pl: 'Polski|31 dni.|Tylko mięso.|Dołącz do mapy|Mam pytania|Dołącz|Uczestnicy|Co jeść|Pytania|Materiały|Sponsorzy',
    sv: 'Svenska|31 dagar.|Bara kött.|Lägg till mig på kartan|Jag har frågor|Gå med|Vilka deltar?|Vad kan jag äta?|Frågor|Resurser|Sponsorer',
    ja: '日本語|31日間。|肉だけ。|地図に参加する|質問があります|参加する|参加者|食べるもの|よくある質問|関連情報|スポンサー',
    ko: '한국어|31일.|고기만.|지도에 참여하기|질문이 있어요|참여하기|참여자|먹을 음식|자주 묻는 질문|자료|후원사',
    'zh-Hans': '简体中文|31天。|只吃肉。|加入地图|我有问题|加入|参与者|吃什么|常见问题|资源|赞助商'
  };
  const picker = document.querySelector('#language');
  const key = 'livecarnivore.language';
  for (const [code, row] of Object.entries(messages)) {
    const option = new Option(row.split('|')[0], code);
    option.lang = code;
    picker.add(option);
  }
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  // Simplified Chinese only for zh, zh-CN, zh-SG and zh-Hans; Traditional (zh-TW, zh-HK, zh-Hant) falls back until it exists.
  const preferences = (navigator.languages || [navigator.language || '']).map(tag => {
    const t = String(tag).toLowerCase();
    if (t.startsWith('zh')) return /^zh(-hans|-cn|-sg)?(-|$)/.test(t) && !/hant|-tw|-hk|-mo/.test(t) ? 'zh-Hans' : '';
    return t.split('-')[0];
  });
  const has = code => Object.prototype.hasOwnProperty.call(messages, code); // Object.hasOwn breaks iOS < 15.4
  picker.value = [saved,...preferences,'en'].find(has);
  function render() {
    const code = picker.value;
    const [name,first,second,join,faq,headerJoin,...nav] = messages[code].split('|');
    const full = document.querySelector('#lang-full'), short = document.querySelector('#lang-code');
    if (full) full.textContent = name;
    if (short) short.textContent = code === 'zh-Hans' ? '中文' : code.toUpperCase();
    const heading = document.querySelector('h1');
    heading.lang = code;
    heading.firstChild.nodeValue = first;
    heading.querySelector('span').textContent = second;
    for (const [selector,label] of [['.bar a.btn[href="#join"]',headerJoin],['.hero-actions a[href="#join"]',join],['.hero-actions a[href="#faq"]',faq]]) {
      document.querySelectorAll(selector).forEach(el => { el.textContent = label; el.lang = code; });
    }
    document.querySelectorAll('.bar nav a').forEach((el,i) => { el.textContent = nav[i]; el.lang = code; });
  }
  picker.addEventListener('change', () => {
    try { localStorage.setItem(key,picker.value); } catch {}
    render();
  });
  render();
})();
