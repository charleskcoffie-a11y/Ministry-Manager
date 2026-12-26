import type { Sermon, ServiceHymnSlot, Song } from '../types';
import { formatDay } from './localDate';

export type ServiceItemKind = 'item' | 'hymn' | 'reading' | 'sermon';

export interface ServiceItem {
  id: string;
  key?: string;          // the part of the service this fills, so choices survive a change of order
  kind: ServiceItemKind;
  label: string;
  value: string;         // hymn, Bible passage, or a short note such as who is leading
  fromSermon?: boolean;  // filled from the chosen sermon, so another sermon may replace it
}

export interface ServicePlan {
  id: string;
  service_date: string;  // YYYY-MM-DD
  service_time: string;
  church: string;
  occasion: string;
  liturgist: string;
  preacher: string;
  sermon_id: string | null;
  sermon_title: string;
  sermon_text: string;
  order_id: string;
  items: ServiceItem[];
  notes: string;
  updated_at?: string;
}

type Row = [label: string, kind?: ServiceItemKind, key?: string, value?: string];

interface ServiceOrder {
  id: string;
  name: string;
  page: number; // printed page in the Liturgy and Book of Worship
  rows: Row[];
}

const READINGS: Row[] = [
  ['The Old Testament', 'reading', 'ot'],
  ['The Psalter', 'reading', 'psalm'],
  ['The Epistle', 'reading', 'epistle'],
];
const TE_DEUM: Row = ['Te Deum Laudamus', 'hymn', 'tedeum', 'Canticle 2'];
const VENITE: Row = ['Venite or canticle for the occasion', 'hymn', 'venite', 'Canticle 1'];
const GOSPEL: Row = ['The Gospel (all standing)', 'reading', 'gospel'];
const SERMON_HYMN: Row = ['Sermon hymn', 'hymn', 'sermon'];
const SERMON: Row = ['Sermon', 'sermon', 'sermon-title'];
const PRAISE: Row = ['Hymn of praise and adoration', 'hymn', 'opening'];
const CLOSING: Row = ['Closing hymn', 'hymn', 'closing'];

// Headings follow the Liturgy and Book of Worship bundled with the app (public/methodist_liturgy.pdf).
export const SERVICE_ORDERS: ServiceOrder[] = [
  {
    id: 'sunday', name: 'Order for Sunday Worship', page: 6, rows: [
      ['Procession', 'hymn', 'procession'], ['Brigade to present colours'], ['Introit'],
      ['Welcome courtesies and call to worship'], PRAISE,
      ['Prayer of confession and assurance of pardon'], ["The Lord's Prayer"],
      ['Sentences and responses: Lord, open our lips'], ['Choruses and renewal of fellowship (tithes)'],
      VENITE, ['Second sentences and responses: The Lord be with you'], ['Collect for grace'],
      ['Hymn of prayer', 'hymn', 'prayer'], ['Intercessory prayers'], ['Concluding prayers'],
      ['Lyric / hymn', 'hymn', 'scripture'], ['Ministry of the Word', 'item', 'word'],
      ...READINGS, TE_DEUM, GOSPEL, SERMON_HYMN, SERMON,
      ['Invitation to discipleship (altar call)'], ['Affirmation of faith'], ['Anthem by the choir'],
      ['Announcements'], ['The Church Anthem'], ['Offertory (songs by the singing band)'],
      CLOSING, ['Benediction and dismissal'], ['Recession'],
    ],
  },
  {
    id: 'alternative', name: 'Alternative Order for Sunday Service', page: 13, rows: [
      ['Procession', 'hymn', 'procession'], ['Presentation of brigade colours'], ['Introit'], ['Call to worship'],
      ['Opening sentences and responses'], PRAISE, ['Prayer'], ['The Commandments of our Lord Jesus Christ'],
      ['Prayer of confession and assurance of pardon'], ['Choruses and renewal of fellowship (tithes)'],
      ['Hymn of prayer', 'hymn', 'prayer'], ['Prayers of intercession and petition'], ['Concluding prayer'],
      ['Renewal of fellowship'], VENITE, ['Ministry of the Word', 'item', 'word'],
      ...READINGS, TE_DEUM, GOSPEL, SERMON_HYMN, SERMON,
      ['Affirmation of faith'], ['Invitation to discipleship (altar call)'], ['Anthem by the choir'],
      ['Announcements'], ['The Church Anthem'], ['Offertory (songs by the singing band)'],
      ['Presentation and dedication of offering'], CLOSING, ['Benediction'], ['Recession'],
    ],
  },
  {
    id: 'shorter', name: 'Shorter Order (First Service)', page: 18, rows: [
      ['Procession', 'hymn', 'procession'], ['Introit'], ['Welcome courtesies and call to worship'],
      ['Opening sentences and responses'], PRAISE, ['Prayer'], ['Call to confession'], ["The Lord's Prayer"],
      ['Choruses and renewal of fellowship (tithes)'], VENITE, ['Intercessory prayers'],
      ['Ministry of the Word', 'item', 'word'], ...READINGS, TE_DEUM, GOSPEL, SERMON_HYMN, SERMON,
      ['Affirmation of faith'], ['Invitation to discipleship'], ['Anthem by the choir'], ['Announcements'],
      ['Offertory (songs by the singing band)'], ['Presentation and dedication of offertory'],
      CLOSING, ['Dismissal with blessing'],
    ],
  },
  {
    id: 'communion', name: "The Lord's Supper or Holy Communion", page: 29, rows: [
      ['Opening hymn', 'hymn', 'opening'], ['Sentences from the Scriptures'], ['Prayer'], ["The Lord's Prayer"],
      ['Hymn (all standing)', 'hymn', 'scripture'], ['Reading of Scripture', 'reading', 'gospel'], SERMON,
      ['Offering for the poor and the needy'], ['Hymn (all standing)', 'hymn', 'sermon'], ['Self-examination'],
      ['Hymn of repentance', 'hymn', 'repentance'], ['General confession'], ['Hymn', 'hymn', 'communion'],
      ['The Thanksgiving'], ['The Bread and Wine', 'item', undefined, 'MHB 215 to the tune “Victory”'],
      ['Prayer of consecration'], ['Invitation and distribution'], ['Prayer of thanks'],
      CLOSING, ['Dismissal with blessing'], ['Greetings of peace: Shalom'],
    ],
  },
  {
    id: 'watchnight', name: 'Watch-Night Service (31 December)', page: 67, rows: [
      ['Introit'], ['Call to worship'], ['Hymn', 'hymn', 'opening'], ['Prayers, confession and thanksgiving'],
      ["The Lord's Prayer"], ['Hymn', 'hymn', 'prayer'], ['First Bible reading', 'reading', 'ot'],
      ['Anthem by the choir'], ['Second Bible reading', 'reading', 'gospel'], ['Hymn', 'hymn', 'sermon'],
      ['First address', 'sermon', 'sermon-title'], ['Lyric', 'hymn', 'lyric'], ['Second address'], ['Announcements'],
      ['Offering'], ['Hymn', 'hymn', 'scripture'], ['Third address'], ['Roll call of childbirth'],
      ['Roll call of the dead', 'hymn', 'roll-call', 'MHB 831'], ['Prayer'], ['Fourth address'],
      ['Midnight silent prayer'], ['Te Deum', 'hymn', 'tedeum', 'Canticle 2'], ['New Year courtesies and greetings'],
      ['New Year offering'], ['New Year prayer'], CLOSING, ['Benediction'],
    ],
  },
  {
    id: 'covenant', name: 'Covenant Sunday (first Sunday of the year)', page: 72, rows: [
      ['Procession', 'hymn', 'procession'], ['Introit'], ['Call to worship'], ['Hymn', 'hymn', 'opening'],
      ['Prayer of adoration'], ['Collect'], ["The Lord's Prayer"], ['Hymn', 'hymn', 'prayer'],
      ['Confession and Psalm 51'], ['Announcements'], ['Offertory'], ['Hymn', 'hymn', 'scripture'],
      ['Ministry of the Word', 'item', 'word'],
      ['Reading from the Law', 'reading', 'ot', 'Exodus 24:3-11'],
      ['Reading from the Prophets', 'reading', 'prophets', 'Jeremiah 31:31-34'],
      ['The Epistle', 'reading', 'epistle'], ['Te Deum', 'hymn', 'tedeum', 'Canticle 2'],
      ['The Gospel', 'reading', 'gospel', 'John 15:1-10'], ['Hymn', 'hymn', 'sermon'], SERMON,
      ['The Covenant'], ['The Peace (all stand)'], ["Hymn for the Lord's Supper", 'hymn', 'communion', 'MHB 758'],
      ['The Thanksgiving'], ['The Bread and Wine'], ['Concluding prayer'], CLOSING, ['Benediction'],
    ],
  },
  {
    id: 'christmas', name: 'Christmas Day Service', page: 64, rows: [
      ['Procession', 'hymn', 'procession'], ['Introit'], ['Welcome courtesies and call to worship'], PRAISE,
      ['Collect'], ['Prayer of confession'], ['Thanksgiving'], ['Concluding prayer'], ["The Lord's Prayer"],
      ['Choruses and renewal of fellowship (tithes)'], ['Hymn', 'hymn', 'scripture'],
      ['Ministry of the Word', 'item', 'word'], ...READINGS,
      ['Te Deum / Magnificat', 'hymn', 'tedeum'], GOSPEL, ['Hymn', 'hymn', 'sermon'], SERMON,
      ['The Nicene Creed'], ['Anthem by the choir'], ['The Church Anthem'], ['Intercessory prayers'],
      ['Announcements'], ['Offering (songs by the singing band)'], CLOSING, ['Benediction'],
    ],
  },
];

// "Shorter Order of the Lord's Supper", printed pages 40-42, added inside a Sunday order.
const COMMUNION_ROWS: Row[] = [
  ['Communion hymn and offering for the needy', 'hymn', 'communion'],
  ['Holy Communion: the Thanksgiving', 'item', 'communion-1'],
  ['The Bread and Wine', 'item', 'communion-2', 'MHB 215 to the tune “Victory”'],
  ['Prayer of consecration', 'item', 'communion-3'],
  ['Invitation and distribution', 'item', 'communion-4'],
  ['Prayer of thanks', 'item', 'communion-5'],
];

export const findOrder = (id: string) => SERVICE_ORDERS.find(order => order.id === id) ?? SERVICE_ORDERS[0];

const fromRow = ([label, kind = 'item', key, value = '']: Row): ServiceItem =>
  ({ id: crypto.randomUUID(), key, kind, label, value });

export const newItem = (kind: ServiceItemKind): ServiceItem => fromRow([
  { item: 'New item', hymn: 'Hymn', reading: 'Reading', sermon: 'Sermon' }[kind], kind]);

export const orderItems = (orderId: string) => findOrder(orderId).rows.map(fromRow);

export const defaultOrderFor = (date: string): string => {
  const [, month, day] = date.split('-').map(Number);
  if (month === 12 && day === 31) return 'watchnight';
  if (month === 12 && day === 25) return 'christmas';
  const isSunday = new Date(`${date}T12:00:00`).getDay() === 0;
  return month === 1 && day <= 7 && isSunday ? 'covenant' : 'sunday';
};

/** Swap the order of service, carrying over everything already filled in. */
export const changeOrder = (items: ServiceItem[], previousId: string, nextId: string): ServiceItem[] => {
  const printed = new Map(findOrder(previousId).rows.map(([label, , key, value = '']) => [key ?? label, value]));
  const result = orderItems(nextId);
  let previous = -1;
  for (const item of items) {
    const name = item.key ?? item.label;
    const match = result.findIndex(next => (next.key ?? next.label) === name);
    const changed = item.value.trim() !== '' && item.value !== printed.get(name);
    if (match >= 0) {
      previous = match;
      if (changed) result[match] = { ...result[match], value: item.value, fromSermon: item.fromSermon };
    } else if (!printed.has(name) || changed) {
      // Added by hand, or filled in with no place in the new order: keep it next to its old neighbour.
      previous += 1;
      result.splice(previous, 0, item);
    }
  }
  return result;
};

export const hasCommunion = (items: ServiceItem[]) => items.some(item => item.key === 'communion-1');

export const toggleCommunion = (items: ServiceItem[]): ServiceItem[] => {
  const keys = new Set(COMMUNION_ROWS.map(row => row[2]));
  if (hasCommunion(items)) return items.filter(item => !item.key || !keys.has(item.key));
  const closing = items.findIndex(item => item.key === 'closing');
  const at = closing < 0 ? items.length : closing;
  return [...items.slice(0, at), ...COMMUNION_ROWS.map(fromRow), ...items.slice(at)];
};

export const songLabel = (song: Pick<Song, 'collection' | 'number' | 'code' | 'title'>): string => {
  const collection = (song.collection || '').toUpperCase();
  const prefix = collection.startsWith('CANTICLE') ? 'Canticle'
    : ['HYMNS', 'GENERAL', 'SONGS'].includes(collection) ? 'MHB' : collection;
  const reference = song.number != null ? `${prefix} ${song.number}`.trim() : song.code;
  return [reference, song.title].filter(Boolean).join(' – ');
};

const OLD_TESTAMENT = /^(gen|ex|lev|num|deut|josh|judg|ruth|[12i]+ ?(sam|kin|chr)|ezra|neh|est|job|prov|eccl|song|isa|jer|lam|ezek|dan|hos|joel|amos|obad|jon|mic|nah|hab|zeph|hag|zech|mal)/i;

const readingKeyFor = (passage: string): string => {
  if (/^ps/i.test(passage)) return 'psalm';
  if (/^(matt|mark|luke|john\b)/i.test(passage)) return 'gospel';
  return OLD_TESTAMENT.test(passage) ? 'ot' : 'epistle';
};

/** Bring the sermon, its Bible text and its chosen hymns into the plan without replacing the minister's own entries. */
export const applySermon = (plan: ServicePlan, sermon: Sermon | null): ServicePlan => {
  let items = plan.items.map(item => (item.fromSermon ? { ...item, value: '', fromSermon: false } : item));
  if (!sermon) return { ...plan, items, sermon_id: null, sermon_title: '', sermon_text: '' };

  const fill = (key: string, value: string) => {
    items = items.map(item => (item.key === key && !item.value.trim() ? { ...item, value, fromSermon: true } : item));
  };
  for (const passage of (sermon.main_scripture || '').split(';').map(text => text.trim()).filter(Boolean)) {
    fill(readingKeyFor(passage), passage);
  }
  for (const hymn of sermon.service_hymns?.selections ?? []) {
    const slot: ServiceHymnSlot = hymn.slot;
    if (slot === 'scripture' && !items.some(item => item.key === slot)) {
      const word = items.findIndex(item => item.key === 'word');
      if (word >= 0) items = [...items.slice(0, word), fromRow(['Hymn before the readings', 'hymn', slot]), ...items.slice(word)];
    }
    fill(slot, songLabel(hymn));
  }
  return { ...plan, items, sermon_id: sermon.id, sermon_title: sermon.title, sermon_text: sermon.main_scripture || '' };
};

/** What an item shows beside its label on the printed page and in the message. */
export const itemDetail = (item: ServiceItem, plan: ServicePlan): string => {
  if (item.kind !== 'sermon') return item.value.trim();
  return [plan.sermon_title && `“${plan.sermon_title}”`, plan.sermon_text, item.value.trim()].filter(Boolean).join(' · ');
};

export const planDateLine = (plan: ServicePlan): string => {
  const date = formatDay(plan.service_date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  if (!plan.service_time) return date;
  const [hours, minutes] = plan.service_time.split(':').map(Number);
  const time = new Date(2000, 0, 1, hours, minutes).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `${date}, ${time}`;
};

export const planToText = (plan: ServicePlan): string => {
  const people = [
    plan.liturgist && `Liturgist: ${plan.liturgist}`,
    plan.preacher && `Preacher: ${plan.preacher}`,
  ].filter(Boolean);
  const lines = plan.items.map((item, index) => {
    const detail = itemDetail(item, plan);
    return `${index + 1}. ${item.label}${detail ? `: *${detail.replace(/\*/g, '')}*` : ''}`;
  });
  return [
    [`*${plan.occasion || 'Order of Service'}*`, plan.church, planDateLine(plan)].filter(Boolean).join('\n'),
    people.join('\n'),
    lines.join('\n'),
    plan.notes.trim(),
  ].filter(Boolean).join('\n\n');
};
