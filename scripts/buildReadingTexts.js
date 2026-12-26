// Writes data/readingTexts.json: the Bible text of every passage in the reading plan and special days.
// Run it after changing either list:
//   npm pack @bible-help/get-bible-verses   (then unpack the archive)
//   node scripts/buildReadingTexts.js <unpacked package folder>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const folder = process.argv[2];
if (!folder) throw new Error('Give the folder of the unpacked @bible-help/get-bible-verses package.');
const read = path => JSON.parse(readFileSync(join(folder, 'data', path), 'utf8'));
const { verses } = read('berean/berean_verses.json');
const { osisRef } = read('clarkson/index_conversions.json');

const osis = {
  Genesis: 'Gen', Exodus: 'Exod', Numbers: 'Num', Deuteronomy: 'Deut', Joshua: 'Josh', Judges: 'Judg', Ruth: 'Ruth',
  '1 Samuel': '1Sam', '2 Samuel': '2Sam', '1 Kings': '1Kgs', '2 Kings': '2Kgs', '1 Chronicles': '1Chr', Nehemiah: 'Neh',
  Esther: 'Esth', Job: 'Job', Psalm: 'Ps', Proverbs: 'Prov', Isaiah: 'Isa', Jeremiah: 'Jer', Lamentations: 'Lam',
  Ezekiel: 'Ezek', Daniel: 'Dan', Hosea: 'Hos', Joel: 'Joel', Amos: 'Amos', Jonah: 'Jonah', Micah: 'Mic',
  Habakkuk: 'Hab', Zephaniah: 'Zeph', Haggai: 'Hag', Zechariah: 'Zech', Malachi: 'Mal', Matthew: 'Matt', Mark: 'Mark',
  Luke: 'Luke', John: 'John', Acts: 'Acts', Romans: 'Rom', '1 Corinthians': '1Cor', '2 Corinthians': '2Cor',
  Galatians: 'Gal', Ephesians: 'Eph', Philippians: 'Phil', Colossians: 'Col', '1 Thessalonians': '1Thess',
  '1 Timothy': '1Tim', '2 Timothy': '2Tim', Titus: 'Titus', Hebrews: 'Heb', James: 'Jas', '1 Peter': '1Pet',
  '2 Peter': '2Pet', '1 John': '1John', Jude: 'Jude', Revelation: 'Rev',
};

const source = ['utils/readingPlan.ts', 'utils/churchCalendar.ts'].map(path => readFileSync(path, 'utf8')).join('\n');
const references = [...new Set(source.match(/(?<=')(?:[123] )?[A-Z][a-z]+ \d+:\d+(?:-\d+)?(?=['|])/g))];

const psalmHeading = /^(?:For the choirmaster|With stringed instruments|A Psalm|A song|A Maskil|Of David|Of Solomon|Of the sons of Korah|According to|When Nathan)[^.]*\.\s*/;

// Removes musical notes, and marks or closes a passage that starts or stops partway through a sentence or speech.
function tidy(passage) {
  let text = passage.replace(/\s+/g, ' ').replace(/ Selah\b/g, '')
    .replace(/ For the choirmaster\. With stringed instruments\.$/, '');
  while (psalmHeading.test(text)) text = text.replace(psalmHeading, '');
  text = text.replace(/[,;:—]$/, '…').replace(/^(?=[a-z])/, '…');
  let speaking = false;
  let opened = true;
  text = text.replace(/[“”]/g, mark => {
    if (mark === '“') {
      const continued = speaking;
      speaking = true;
      return continued ? '' : mark;
    }
    if (!speaking) opened = false;
    speaking = false;
    return mark;
  });
  return `${opened ? '' : '“'}${text}${speaking ? '”' : ''}`;
}

const texts = {};
for (const reference of references) {
  const [, book, chapter, first, last = first] = reference.match(/^(.+) (\d+):(\d+)(?:-(\d+))?$/);
  const passage = [];
  for (let verse = Number(first); verse <= Number(last); verse++) {
    const text = verses[osisRef[`${osis[book]}.${chapter}.${verse}`]];
    if (!text) throw new Error(`No text for ${reference}, verse ${verse}.`);
    passage.push(text.trim());
  }
  texts[reference] = tidy(passage.join(' '));
}
writeFileSync('data/readingTexts.json', `${JSON.stringify(texts, null, 1)}\n`);
console.log(`Wrote ${references.length} passages.`);
