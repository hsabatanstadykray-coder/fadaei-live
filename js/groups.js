/* Fadaei Live — channel sections (brands, countries, genres). */
(() => {
  'use strict';

  const F = (window.Fadaei = window.Fadaei || {});
  const normalize = (value) => F.core.normalize(value);

  const rule = (id, title, type, icon, priority, re, ar) => ({
    id, title, type, icon, priority, re, ar: (ar || []).map((item) => normalize(item)),
  });

  const BRAND_RULES = [
    rule('mbc', 'مجموعة MBC', 'brand', 'tv', 1, /\bmbc\b/i, ['ام بي سي', 'إم بي سي']),
    rule('bein', 'beIN Sports', 'brand', 'trophy', 2, /\bbein\b/i, ['بي ان', 'بي إن']),
    rule('shahid', 'شاهد', 'brand', 'star', 5, /shahid/i, ['شاهد']),
    rule('alkass', 'الكاس', 'brand', 'trophy', 6, /alkass/i, ['الكاس']),
    rule('rotana', 'روتانا', 'brand', 'music', 10, /rotana/i, ['روتانا']),
    rule('ssc', 'SSC الرياضية', 'brand', 'trophy', 12, /\bssc\b/i, ['اس اس سي']),
    rule('thmanyah', 'ثمانية', 'brand', 'tv', 15, /thmanyah/i, ['ثمانيه', 'ثمانية']),
    rule('aljazeera', 'الجزيرة', 'brand', 'signal', 16, /al[\s-]?jazeera/i, ['الجزيره', 'الجزيرة']),
    rule('alarabiya', 'العربية', 'brand', 'signal', 17, /al[\s-]?arabiya/i, ['العربيه', 'العربية']),
    rule('skynews', 'سكاي نيوز', 'brand', 'signal', 18, /sky\s*news/i, ['سكاي نيوز']),
    rule('stc', 'STC TV', 'brand', 'tv', 19, /\bstc\b/i, ['اس تي سي']),
    rule('osn', 'OSN', 'brand', 'film', 20, /\bosn\b/i, ['او اس ان']),
    rule('alwan', 'ألوان', 'brand', 'palette', 21, /\balwan\b/i, ['الوان', 'ألوان']),
    rule('shasha', 'شاشا', 'brand', 'tv', 22, /\bshasha\b/i, ['شاشا']),
    rule('mplus', 'M+', 'brand', 'trophy', 23, /m\+|^m[\s-]|m[\s-]net/i, []),
    rule('mayadeen', 'الميادين', 'brand', 'signal', 24, /mayadeen/i, ['الميادين']),
    rule('art', 'ART', 'brand', 'film', 25, /\bart\b/i, ['ار تي']),
    rule('on', 'ON Sport', 'brand', 'trophy', 26, /\bon\b/i, ['اون']),
    rule('ci', 'Canal+', 'brand', 'film', 30, /canal\+/i, []),
    rule('azam', 'AZAM Sports', 'brand', 'trophy', 31, /azam/i, []),
    rule('dazn', 'DAZN', 'brand', 'trophy', 32, /\bdazn\b/i, []),
    rule('sky', 'Sky', 'brand', 'tv', 33, /\bsky\b/i, ['سكاي']),
    rule('eurosport', 'Eurosport', 'brand', 'trophy', 34, /eurosport/i, []),
    rule('espn', 'ESPN', 'brand', 'trophy', 35, /\bespn\b/i, []),
    rule('arena', 'Arena Sport', 'brand', 'trophy', 36, /\barena\b/i, []),
    rule('pluto', 'Pluto TV', 'brand', 'tv', 37, /\bpluto\b/i, []),
    rule('fox', 'FOX', 'brand', 'tv', 38, /\bfox\b/i, []),
    rule('tnt', 'TNT', 'brand', 'film', 39, /\btnt\b/i, []),
    rule('bbc', 'BBC', 'brand', 'tv', 40, /\bbbc\b/i, ['بي بي سي']),
    rule('trt', 'TRT', 'brand', 'tv', 41, /\btrt\b/i, []),
    rule('polsat', 'Polsat', 'brand', 'tv', 42, /\bpolsat\b/i, []),
    rule('movistar', 'Movistar', 'brand', 'trophy', 43, /\bmovistar\b/i, []),
    rule('supersport', 'SuperSport', 'brand', 'trophy', 44, /\bsupersport\b/i, []),
  ];

  const COUNTRY_RULES = [
    rule('saudi', 'السعودية', 'country', 'globe', 60, /\bksa\b|\bsaudi\b/i, ['السعوديه', 'السعودية']),
    rule('uae', 'الإمارات', 'country', 'globe', 61, /\buae\b|\bemirates\b/i, ['الامارات', 'الإمارات']),
    rule('dubai', 'دبي', 'country', 'globe', 62, /dubai/i, ['دبي']),
    rule('abudhabi', 'أبوظبي', 'country', 'globe', 63, /abu\s*dhabi|\bad sport\b/i, ['ابو ظبي', 'أبوظبي']),
    rule('sharjah', 'الشارقة', 'country', 'globe', 64, /sharjah/i, ['الشارقه', 'الشارقة']),
    rule('kuwait', 'الكويت', 'country', 'globe', 65, /\bktv\b|\bkuwait\b/i, ['الكويت']),
    rule('qatar', 'قطر', 'country', 'globe', 66, /\bqatar\b/i, ['قطر']),
    rule('bahrain', 'البحرين', 'country', 'globe', 67, /bahrain/i, ['البحرين']),
    rule('oman', 'عُمان', 'country', 'globe', 68, /\boman\b/i, ['عمان']),
    rule('jordan', 'الأردن', 'country', 'globe', 69, /jordan/i, ['الاردن', 'الأردن']),
    rule('iraq', 'العراق', 'country', 'globe', 70, /\biraq/i, ['العراق', 'العراقيه']),
    rule('syria', 'سوريا', 'country', 'globe', 71, /\bsyria/i, ['سوريا', 'السوريه']),
    rule('lebanon', 'لبنان', 'country', 'globe', 72, /\blebanon\b|\bmtv lebanon\b|al manar|al jadeed|lbci|\botv\b/i, ['لبنان', 'اللبنانيه', 'المنار', 'الجديد']),
    rule('palestine', 'فلسطين', 'country', 'globe', 73, /palestin/i, ['فلسطين']),
    rule('yemen', 'اليمن', 'country', 'globe', 74, /\byemen\b/i, ['اليمن']),
    rule('egypt', 'مصر', 'country', 'globe', 75, /\begypt\b|\bmasr\b|al ahly|al zamalek/i, ['مصر', 'الاهلي', 'الزمالك']),
    rule('morocco', 'المغرب', 'country', 'globe', 76, /morocco|arryadia|almaghribia|\b2m\b|al aoula|medi1/i, ['المغرب', 'المغربيه', 'الرياضيه المغربيه']),
    rule('algeria', 'الجزائر', 'country', 'globe', 77, /algeria|ennahar|echorouk|samira/i, ['الجزائر', 'النهار', 'الشروق', 'سميره']),
    rule('tunisia', 'تونس', 'country', 'globe', 78, /tunisia|watania/i, ['تونس', 'التونسيه', 'الوطنيه']),
    rule('libya', 'ليبيا', 'country', 'globe', 79, /libya/i, ['ليبيا']),
    rule('sudan', 'السودان', 'country', 'globe', 80, /sudan/i, ['السودان']),
    rule('mauritania', 'موريتانيا', 'country', 'globe', 81, /mauritania|chinguit/i, ['موريتانيا', 'شنقيط']),
  ];

  const GENRE_RULES = [
    rule('sport', 'القنوات الرياضية', 'sport', 'trophy', 3,
      /\b(sport|sports|football|soccer|nba|nfl|mlb|nhl|ufc|wwe|cricket|golf|tennis|racing|motogp|formula|fight|boxing|olympic|bein|ssc|alkass|arryadia|ssc)\b/i,
      ['رياض', 'رياضه', 'كوره', 'سبورت', 'ملاكمه', 'تنس', 'جولف', 'كريكت', 'الهداف', 'الكاس', 'اس اس سي', 'بي ان']),
    rule('news', 'القنوات الإخبارية', 'news', 'signal', 4,
      /\b(news|akhbar|cnn|france 24|dw news|trt world|sky news|al arabiya|aljazeera|al jazeera)\b/i,
      ['اخبار', 'نيوز', 'الجزيره', 'العربيه', 'الشرقيه', 'النهار', 'الميادين', 'المنار']),
    rule('kids', 'قنوات الأطفال', 'kids', 'sparkles', 7,
      /\b(kids?|cartoon|baby|junior|disney|nick|nickelodeon|spacetoon|majid|baraem|toyor|karameesh|dreamworks)\b/i,
      ['اطفال', 'كرتون', 'سبيس تون', 'ماجد', 'براعم', 'ديزني', 'طيور', 'كراميش']),
    rule('movies', 'قنوات الأفلام', 'movies', 'film', 8,
      /\b(cinema|movie|movies|film|films|aflam|bollywood|hbo|starz|amc|paramount|box office|action|max)\b/i,
      ['سينما', 'افلام', 'بوليود', 'اكشن', 'ماكس']),
    rule('music', 'قنوات الموسيقى', 'music', 'music', 11,
      /\b(music|vh1|trace|mazzika|nogoum|tarab|classic|fm)\b/i,
      ['موسيقي', 'مزيكا', 'نجوم', 'طرب', 'كلاسيك']),
    rule('religious', 'القنوات الدينية', 'religious', 'moon', 13,
      /\b(quran|quraan|sunnah|islam|mecca|madinah|haram|eman|risala|church|gospel)\b/i,
      ['قران', 'القران', 'سنه', 'مكه', 'المدينه', 'الحرم', 'ايمان', 'الرساله', 'ديني', 'اسلام', 'كربلاء']),
    rule('documentary', 'القنوات الوثائقية', 'documentary', 'eye', 14,
      /\b(discovery|national geographic|nat geo|documentary|history|dmax|animal planet)\b/i,
      ['وثائقي', 'الوثائقيه', 'ناشيونال', 'ديسكفري', 'التاريخ']),
    rule('series', 'المسلسلات والدراما', 'series', 'play', 9,
      /\b(drama|series|mosalsalat|comedy|variety|entertainment)\b/i,
      ['دراما', 'مسلسلات', 'كوميدي', 'ترفيه', 'باب الحاره']),
  ];

  const CATEGORY_GROUPS = {
    bein_sport: 'bein',
    shahid: 'shahid',
    alwan: 'alwan',
    hot_now: 'hot',
  };

  const HOT_GROUP = rule('hot', 'الأكثر مشاهدة', 'hot', 'flame', 27, null, []);
  const MISC_GROUP = rule('misc', 'قنوات منوعة', 'general', 'tv', 999, null, []);

  const GENERIC_TOKENS = new Set([
    'sport', 'sports', 'tv', 'live', 'channel', 'channels', 'one', 'world', 'the', 'al', 'el',
    'a', 'v', 'm', '5', '4', '3', '2', '1', 'red', 'blue', 'max', 'match', 'premier', 'premiere',
    'network', 'plus', 'extra', 'news', 'cinema', 'movies', 'kids', 'music', 'arabic', 'arabia',
    'usa', 'uk', 'france', 'spain', 'italy', 'germany', 'turkey', 'portugal', 'brazil', 'serbia',
    'croatia', 'poland', 'romania', 'greece', 'israel', 'canada', 'australia', 'hungary', 'denmark',
    'norway', 'sweden', 'finland', 'netherlands', 'belgium', 'switzerland', 'austria', 'ireland',
    'india', 'pakistan', 'malaysia', 'indonesia', 'philippines', 'mexico', 'argentina', 'chile',
    'colombia', 'peru', 'uruguay', 'panama', 'qatar', 'oman', 'bahrain', 'kuwait', 'jordan', 'iraq',
    'syria', 'lebanon', 'yemen', 'egypt', 'morocco', 'algeria', 'tunisia', 'libya', 'sudan',
  ]);
  const UPPER_TOKENS = new Set([
    'mbc', 'ssc', 'espn', 'dazn', 'fox', 'tnt', 'bbc', 'trt', 'tv2', 'tv4', 'tv3', 'cbs', 'cctv',
    'art', 'fifa', 'nba', 'nfl', 'mlb', 'nhl', 'ufc', 'wwe', 'osn', 'stc', 'mtv', 'rte', 'rds',
    'tsn', 'btn', 'yes', 'msg', 'nesn', 'sec', 'acc', 'masn', 'zdf', 'rtp', 'srf', 'rmc', 'rpc',
  ]);

  function cleanToken(token) {
    return String(token || '')
      .replace(/^[^a-z\u0600-\u06FF0-9]+/i, '')
      .replace(/[^a-z\u0600-\u06FF0-9]+$/i, '');
  }

  function formatToken(token) {
    if (/[\u0600-\u06FF]/.test(token)) return token;
    if (UPPER_TOKENS.has(token) || token.length <= 4) return token.toUpperCase();
    return token.charAt(0).toUpperCase() + token.slice(1);
  }

  function tokenFor(name) {
    const primary = String(name || '').split('|')[0].trim();
    const words = normalize(primary).split(' ').filter(Boolean);
    while (words.length > 1 && ['al', 'el', 'the'].includes(words[0])) words.shift();
    let token = cleanToken(words[0] || '');
    if (!token || /^\d+$/.test(token)) token = cleanToken(words[1] || '');
    if (GENERIC_TOKENS.has(token) || token.length < 2) {
      const next = words.find((word) => !GENERIC_TOKENS.has(word) && !/^\d+$/.test(word) && cleanToken(word).length >= 2);
      token = cleanToken(next || '');
    }
    return token;
  }

  function matches(definition, raw, arabic) {
    if (!definition) return false;
    if (definition.re && definition.re.test(raw)) return true;
    if (definition.ar && definition.ar.some((value) => arabic.includes(value))) return true;
    return false;
  }

  function build(channels) {
    const groups = new Map();
    const ensure = (definition) => {
      let group = groups.get(definition.id);
      if (!group) {
        group = {
          id: definition.id,
          title: definition.title,
          type: definition.type,
          icon: definition.icon,
          priority: definition.priority,
          channels: [],
          count: 0,
          available: 0,
        };
        groups.set(definition.id, group);
      }
      return group;
    };

    const autoCounts = new Map();
    const prepared = channels.map((channel) => {
      const raw = String(channel.name || '').toLowerCase();
      const arabic = normalize(channel.name);
      const memberships = new Set();
      let explicitBrand = false;

      for (const definition of BRAND_RULES) {
        if (matches(definition, raw, arabic)) {
          memberships.add(definition.id);
          explicitBrand = true;
        }
      }
      for (const key of channel.categories || []) {
        const groupId = CATEGORY_GROUPS[key];
        if (groupId) {
          memberships.add(groupId);
          if (groupId === 'bein' || groupId === 'shahid' || groupId === 'alwan') explicitBrand = true;
        }
      }
      for (const definition of GENRE_RULES) {
        if (matches(definition, raw, arabic)) memberships.add(definition.id);
      }
      for (const definition of COUNTRY_RULES) {
        if (matches(definition, raw, arabic)) memberships.add(definition.id);
      }

      let token = '';
      if (!explicitBrand) {
        token = tokenFor(channel.name);
        if (token && !GENERIC_TOKENS.has(token)) {
          autoCounts.set(token, (autoCounts.get(token) || 0) + 1);
        } else {
          token = '';
        }
      }
      return { channel, memberships, token };
    });

    const autoGroups = new Map();
    for (const [token, count] of autoCounts) {
      if (count < 5) continue;
      const id = `brand-${token}`;
      if (groups.has(id)) continue;
      autoGroups.set(token, {
        id,
        title: formatToken(token),
        type: 'brand',
        icon: 'tv',
        priority: 300 - Math.min(count, 120),
        channels: [],
        count: 0,
        available: 0,
      });
    }

    for (const item of prepared) {
      if (!item.memberships.size) {
        if (item.token && autoGroups.has(item.token)) item.memberships.add(autoGroups.get(item.token).id);
        else item.memberships.add(MISC_GROUP.id);
      } else if (item.token && autoGroups.has(item.token) && !item.memberships.has('misc')) {
        // Auto brands are additive only when the channel has no explicit brand group.
        item.memberships.add(autoGroups.get(item.token).id);
      }

      item.channel.groups = Array.from(item.memberships);
      for (const id of item.channel.groups) {
        let group;
        if (id === HOT_GROUP.id) group = ensure(HOT_GROUP);
        else if (id === MISC_GROUP.id) group = ensure(MISC_GROUP);
        else if (autoGroups.has(item.token) && autoGroups.get(item.token).id === id) {
          group = autoGroups.get(item.token);
          groups.set(id, group);
        } else {
          const definition = BRAND_RULES.find((value) => value.id === id)
            || COUNTRY_RULES.find((value) => value.id === id)
            || GENRE_RULES.find((value) => value.id === id);
          if (!definition) continue;
          group = ensure(definition);
        }
        if (!group) continue;
        if (group.channels[group.channels.length - 1] !== item.channel) group.channels.push(item.channel);
        group.count += 1;
        if ((item.channel.streams || []).length) group.available += 1;
      }
    }

    // Channels in the "hot_now" category are added explicitly because the category is not in the name.
    for (const channel of channels) {
      if (channel.categories?.includes('hot_now') && !channel.groups.includes('hot')) {
        channel.groups.push('hot');
        const group = ensure(HOT_GROUP);
        group.channels.push(channel);
        group.count += 1;
        if ((channel.streams || []).length) group.available += 1;
      }
    }

    const list = Array.from(groups.values())
      .filter((group) => group.count > 0)
      .map((group) => {
        group.channels.sort((a, b) => {
          const playable = Number(Boolean((b.streams || []).length)) - Number(Boolean((a.streams || []).length));
          return playable || (a._order || 0) - (b._order || 0);
        });
        const primary = group.channels[0];
        return { ...group, sample: primary || null };
      })
      .sort((a, b) => a.priority - b.priority || b.count - a.count || F.core.naturalCompare(a.title, b.title));

    F.core.state.groups = list;
    if (F.core.state.group && F.core.state.group !== 'all' && !list.some((group) => group.id === F.core.state.group)) {
      F.core.state.group = '';
    }
    return list;
  }

  function byId(id) {
    const state = F.core.state;
    if (!id || id === 'all') {
      const channels = state.channels || [];
      return {
        id: 'all',
        title: 'كل القنوات',
        type: 'all',
        icon: 'grid',
        priority: 0,
        count: channels.length,
        available: channels.filter((channel) => (channel.streams || []).length).length,
        channels,
      };
    }
    return state.groups.find((group) => group.id === id) || null;
  }

  function featured(limit = 6) {
    const preferred = ['mbc', 'bein', 'alkass', 'sport', 'news', 'kids', 'movies', 'rotana', 'shahid', 'series'];
    const state = F.core.state;
    const picked = [];
    for (const id of preferred) {
      const group = state.groups.find((item) => item.id === id);
      if (group && group.available >= 2 && !picked.includes(group)) picked.push(group);
      if (picked.length >= limit) break;
    }
    if (picked.length < limit) {
      for (const group of state.groups) {
        if (group.id === 'misc' || picked.includes(group) || group.available < 2) continue;
        picked.push(group);
        if (picked.length >= limit) break;
      }
    }
    return picked;
  }

  F.groups = { build, byId, featured, tokenFor };
})();
